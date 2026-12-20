use crate::{outline, Layer};
use ttf_parser::{Face, OutlineBuilder};

pub(super) const W: usize = 270;

type Point = [f32; 2];
type Rect = [f32; 4];
const EMPTY_RECT: Rect = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];

#[derive(Clone, Copy)]
struct Transform {
    center: Point,
    half: Point,
    sin: f32,
    cos: f32,
}

impl Transform {
    fn new(layer: &Layer) -> Self {
        let (sin, cos) = layer.rotation.to_radians().sin_cos();
        let half = [layer.w / 2.0, layer.h / 2.0];
        Self {
            center: [layer.x + half[0], layer.y + half[1]],
            half,
            sin,
            cos,
        }
    }

    fn map(self, [x, y]: Point) -> Point {
        let dx = x - self.half[0];
        let dy = y - self.half[1];
        [
            self.center[0] + dx * self.cos - dy * self.sin,
            self.center[1] + dx * self.sin + dy * self.cos,
        ]
    }

    fn expand(self, bounds: &mut Rect, [left, top, right, bottom]: Rect) {
        for corner in [[left, top], [right, top], [left, bottom], [right, bottom]] {
            let [x, y] = self.map(corner);
            bounds[0] = bounds[0].min(x);
            bounds[1] = bounds[1].min(y);
            bounds[2] = bounds[2].max(x);
            bounds[3] = bounds[3].max(y);
        }
    }
}

pub(super) struct Mask {
    pub rect: Rect,
    pub px: f32,
    pub pixels: Vec<usize>,
    transform: Transform,
    rows: Vec<Vec<(f32, i32)>>,
}

impl Mask {
    pub fn new(layer: &Layer, height: usize, scratch: &mut Vec<Vec<(f32, i32)>>) -> Self {
        let mut mask = Self {
            rect: EMPTY_RECT,
            px: 0.0,
            pixels: Vec::new(),
            transform: Transform::new(layer),
            rows: Vec::new(),
        };
        if matches!(layer.kind.as_str(), "text" | "button") {
            mask.rows = std::mem::take(scratch);
            mask.rows.resize_with(height, Vec::new);
            let _ = outline::measure(layer, &mut mask);
            mask.fill_rows();
            *scratch = std::mem::take(&mut mask.rows);
            if mask.px > 0.0 {
                return mask;
            }
        }
        mask.transform
            .expand(&mut mask.rect, [0.0, 0.0, layer.w, layer.h]);
        mask
    }

    fn fill_rows(&mut self) {
        // Nonzero winding preserves glyph counters even when contours overlap.
        for (y, row) in self.rows.iter_mut().enumerate() {
            if row.is_empty() {
                continue;
            }
            row.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
            let mut winding = 0;
            let mut start = 0;
            for &(x, sign) in row.iter() {
                let end = ((x - 0.5).ceil() as usize).min(W);
                if winding != 0 {
                    self.pixels.extend(y * W + start..y * W + end);
                }
                winding += sign;
                start = end;
            }
            row.clear();
            // Don't retain pathological contours in the live cache between edits.
            if row.capacity() > 128 {
                *row = Vec::new();
            }
        }
    }

    pub fn shape(&self, layer: &Layer, height: usize, mut paint: impl FnMut(usize)) {
        let transform = self.transform;
        let [rx, ry] = transform.half;
        let is_button = layer.kind == "button";
        let is_ellipse = layer.kind == "ellipse";
        // A button's measured bounds describe its label, not the whole pill.
        let [left, top, right, bottom] = if is_button {
            let mut bounds = EMPTY_RECT;
            transform.expand(&mut bounds, [0.0, 0.0, layer.w, layer.h]);
            bounds
        } else {
            self.rect
        };

        let end_y = ((bottom / 4.0).ceil() as usize).min(height);
        let end_x = ((right / 4.0).ceil() as usize).min(W);
        for y in (top / 4.0) as usize..end_y {
            let dy = (y * 4 + 2) as f32 - transform.center[1];
            for x in (left / 4.0) as usize..end_x {
                let dx = (x * 4 + 2) as f32 - transform.center[0];
                let u = (dx * transform.cos + dy * transform.sin).abs();
                let v = (dy * transform.cos - dx * transform.sin).abs();
                if u > rx || v > ry {
                    continue;
                }
                if is_ellipse && (u / rx).powi(2) + (v / ry).powi(2) > 1.0 {
                    continue;
                }
                if is_button && (u - rx + ry).max(0.0).powi(2) + v * v > ry * ry {
                    continue;
                }
                paint(y * W + x);
            }
        }
    }
}

impl outline::Ink for Mask {
    fn bounds(&mut self, px: f32, rect: Rect) {
        self.px = px;
        self.transform.expand(&mut self.rect, rect);
    }

    fn glyph(&mut self, face: &Face, ch: char, origin: Point, scale: f32, slant: f32) {
        if let Some(id) = face.glyph_index(ch) {
            let mut pen = Pen {
                mask: self,
                origin,
                scale,
                slant,
                last: [0.0; 2],
                first: [0.0; 2],
            };
            face.outline_glyph(id, &mut pen);
        }
    }
}

struct Pen<'a> {
    mask: &'a mut Mask,
    origin: Point,
    scale: f32,
    slant: f32,
    last: Point,
    first: Point,
}

impl Pen<'_> {
    fn map(&self, x: f32, y: f32) -> Point {
        let local = [
            self.origin[0] + (x + y * self.slant) * self.scale,
            self.origin[1] - y * self.scale,
        ];
        self.mask.transform.map(local).map(|coord| coord / 4.0)
    }

    fn line(&mut self, point: Point) {
        let [x0, y0] = self.last;
        let [x1, y1] = point;
        self.last = point;

        // A half-open interval counts a shared vertex once and skips horizontal edges.
        let sign = if y0 < y1 { 1 } else { -1 };
        let start = (y0.min(y1) - 0.5).ceil() as usize;
        let end = ((y0.max(y1) - 0.5).ceil() as usize).min(self.mask.rows.len());
        for row in start..end {
            let x = x0 + (row as f32 + 0.5 - y0) * (x1 - x0) / (y1 - y0);
            self.mask.rows[row].push((x, sign));
        }
    }
}

impl OutlineBuilder for Pen<'_> {
    fn move_to(&mut self, x: f32, y: f32) {
        self.first = self.map(x, y);
        self.last = self.first;
    }

    fn line_to(&mut self, x: f32, y: f32) {
        self.line(self.map(x, y));
    }

    fn close(&mut self) {
        self.line(self.first);
    }

    fn quad_to(&mut self, cx: f32, cy: f32, x: f32, y: f32) {
        let a = self.last;
        let b = self.map(cx, cy);
        let c = self.map(x, y);
        let curvature = (0..2)
            .map(|k| (a[k] - 2.0 * b[k] + c[k]).abs())
            .fold(0.0, f32::max);
        let steps = (curvature.sqrt().ceil() as usize).clamp(1, 32);
        for i in 1..=steps {
            let t = i as f32 / steps as f32;
            let s = 1.0 - t;
            self.line([0, 1].map(|k| s * s * a[k] + 2.0 * s * t * b[k] + t * t * c[k]));
        }
    }

    fn curve_to(&mut self, cx1: f32, cy1: f32, cx2: f32, cy2: f32, x: f32, y: f32) {
        let a = self.last;
        let b = self.map(cx1, cy1);
        let c = self.map(cx2, cy2);
        let d = self.map(x, y);
        for i in 1..=12 {
            let t = i as f32 / 12.0;
            let s = 1.0 - t;
            self.line([0, 1].map(|k| {
                s * s * s * a[k]
                    + 3.0 * s * s * t * b[k]
                    + 3.0 * s * t * t * c[k]
                    + t * t * t * d[k]
            }));
        }
    }
}
