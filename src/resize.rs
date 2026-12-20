//! Lightweight layout pass shared by the native core and the offline editor.
//! Only frame geometry crosses the boundary. Photos and binding data stay put.
use crate::{Scene, Surface};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Debug, Clone)]
pub struct Item {
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    #[serde(default)]
    pub rotation: f64,
    /// Members of an Auto Layout or component move as a single rigid frame.
    #[serde(default)]
    pub cluster: u16,
}

#[derive(Serialize, Debug, Clone, Copy)]
pub struct Placement {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub scale: f64,
}

#[derive(Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Method {
    Adapt,
    Fit,
}

impl Item {
    fn bounds(&self) -> [f64; 4] {
        let (sin, cos) = self.rotation.to_radians().sin_cos();
        let w = self.w * cos.abs() + self.h * sin.abs();
        let h = self.w * sin.abs() + self.h * cos.abs();
        let x = self.x + (self.w - w) / 2.;
        let y = self.y + (self.h - h) / 2.;
        [x, y, x + w, y + h]
    }
}

pub fn fit_flow(size: &str, frame: [f64; 4]) -> Result<[f64; 3], String> {
    let [x, y, w, h] = frame;
    let height = f64::from(crate::height(size));
    if height == 0. || w <= 0. || h <= 0. || !frame.iter().all(|n| n.is_finite()) {
        return Err("Invalid layout frame".into());
    }
    let scale = (1080. / w).min(height / h).min(1.);
    Ok([
        x.max(0.).min((1080. - w * scale).max(0.)),
        y.max(0.).min((height - h * scale).max(0.)),
        scale,
    ])
}

pub fn plan(
    from: &str,
    to: &str,
    method: Method,
    items: &[Item],
) -> Result<Vec<Placement>, String> {
    match (Surface::preset(from), Surface::preset(to)) {
        (Some(a), Some(b)) => plan_surface(a, b, method, items),
        _ => Err("Choose a supported format with at most 100 layers.".into()),
    }
}

/// Presets are 1080 px wide; any `Surface` is allowed. In Adapt, vertical centres keep
/// their relative locations. A circle, picture or component never stretches.
/// Fit applies a single centred transform, including the margins between items.
pub fn plan_surface(
    from: Surface,
    to: Surface,
    method: Method,
    items: &[Item],
) -> Result<Vec<Placement>, String> {
    let old = f64::from(from.h);
    let new = f64::from(to.h);
    let (old_w, new_w) = (f64::from(from.w), f64::from(to.w));
    if old == 0. || new == 0. || old_w == 0. || new_w == 0. || items.len() > 100 {
        return Err("Choose a supported format with at most 100 layers.".into());
    }
    for item in items {
        if ![item.x, item.y, item.w, item.h]
            .iter()
            .all(|v| v.is_finite() && v.abs() <= 8192.)
            || item.w < 1.
            || item.h < 1.
            || !item.rotation.is_finite()
            || item.rotation.abs() > 36000.
        {
            return Err("Check the position and size of the selected artwork.".into());
        }
    }
    let ratio = new / old;
    // Horizontal factor. Exactly 1 for any preset pair, so legacy maths is unchanged.
    let sx = new_w / old_w;
    let uniform = if sx == 1. {
        ratio.min(1.)
    } else {
        ratio.min(sx).min(1.)
    };
    Ok(items
        .iter()
        .map(|l| {
            let mut out = Placement {
                x: l.x,
                y: l.y,
                w: l.w,
                h: l.h,
                scale: 1.,
            };
            if from == to {
                return out;
            }
            if method == Method::Fit {
                out.scale = uniform;
                out.x = new_w / 2. + (l.x - old_w / 2.) * uniform;
                out.y = new / 2. + (l.y - old / 2.) * uniform;
                out.w = (l.w * uniform).max(1.);
                out.h = (l.h * uniform).max(1.);
                return out;
            }
            let mut rect = l.bounds();
            if l.cluster != 0 {
                for other in items.iter().filter(|a| a.cluster == l.cluster) {
                    let [x, y, r, b] = other.bounds();
                    rect = [
                        rect[0].min(x),
                        rect[1].min(y),
                        rect[2].max(r),
                        rect[3].max(b),
                    ];
                }
            }
            let [left, top, right, bottom] = rect;
            let cx = (left + right) / 2.;
            let cy = (top + bottom) / 2.;
            if l.cluster == 0 && l.rotation == 0. {
                match l.kind.as_str() {
                    "text" | "button" | "rect" => {
                        // Keep full-width rules, backgrounds and text columns.
                        out.y = l.y * ratio;
                        out.h = (l.h * ratio).max(1.);
                        out.scale = ratio.min(1.22);
                        if sx != 1. {
                            out.x = l.x * sx;
                            out.w = (l.w * sx).max(1.);
                            out.scale = out.scale.min(sx);
                            if l.kind == "button" {
                                // Keep the pill shape when the width changes.
                                out.h = (l.h * out.scale).max(1.);
                                out.y = l.y * ratio + (l.h * ratio - out.h) / 2.;
                            }
                        }
                        return out;
                    }
                    "checks" => {
                        out.h = (l.h * uniform).max(1.);
                        if sx != 1. {
                            out.x = l.x * sx;
                            out.w = (l.w * sx).max(1.);
                        }
                        out.y = if (bottom - old).abs() < 1. {
                            new - out.h
                        } else {
                            cy * ratio - out.h / 2.
                        };
                        return out;
                    }
                    _ => {}
                }
            }
            // Allow illustrations to grow into extra height if the horizontal
            // edges have room. Keep intentional bleed on artwork outside the page.
            let ncx = cx * sx;
            let room = (2. * ncx.min(new_w - ncx) / (right - left)).max(sx.min(1.));
            let scale = if l.cluster == 0 {
                ratio.min(room).min(1.3)
            } else {
                uniform
            };
            out.scale = scale;
            out.x = ncx + (l.x - cx) * scale;
            out.y = cy * ratio + (l.y - cy) * scale;
            out.w = (l.w * scale).max(1.);
            out.h = (l.h * scale).max(1.);
            out
        })
        .collect())
}

impl Scene {
    /// Re-lay-out this scene on another surface using `plan_surface`.
    /// Spike helper: text size scales with `Placement::scale`, like the editor does.
    pub fn resized(&self, to: Surface, method: Method) -> Result<Scene, String> {
        let items: Vec<Item> = self
            .layers
            .iter()
            .map(|l| Item {
                kind: l.kind.clone(),
                x: l.x as f64,
                y: l.y as f64,
                w: l.w as f64,
                h: l.h as f64,
                rotation: l.rotation as f64,
                cluster: 0,
            })
            .collect();
        let plan = plan_surface(self.surface()?, to, method, &items)?;
        let mut out = self.clone();
        for (l, p) in out.layers.iter_mut().zip(plan) {
            l.x = p.x as f32;
            l.y = p.y as f32;
            l.w = p.w as f32;
            l.h = p.h as f32;
            l.px = (l.px as f64 * p.scale) as f32;
        }
        out.size = "custom".into();
        out.width = Some(to.w);
        out.height = Some(to.h);
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flow_moves_before_shrinking_and_never_enlarges() {
        assert_eq!(
            fit_flow("square", [-8., 900., 200., 300.]).unwrap(),
            [0., 780., 1.]
        );
        assert_eq!(
            fit_flow("portrait", [20., 40., 1080., 2700.]).unwrap(),
            [20., 0., 0.5]
        );
        assert!(fit_flow("square", [0.; 4]).is_err());
    }

    fn item(kind: &str, x: f64, y: f64, w: f64, h: f64) -> Item {
        Item {
            kind: kind.into(),
            x,
            y,
            w,
            h,
            rotation: 0.,
            cluster: 0,
        }
    }
    #[test]
    fn art_stays_round_and_footer_stays_flush() {
        let layers = [
            item("ellipse", 10., 350., 300., 300.),
            item("checks", 0., 1026., 1080., 54.),
        ];
        let p = plan("square", "story", Method::Adapt, &layers).unwrap();
        assert_eq!(p[0].w, p[0].h);
        assert!(p[0].x >= 0.);
        assert_eq!(p[1].y + p[1].h, 1920.);
        assert_eq!(p[1].w, 1080.);
    }
    #[test]
    fn groups_keep_spacing_and_aspect_ratio() {
        let mut group = [
            item("rect", 180., 200., 400., 200.),
            item("image", 180., 440., 200., 200.),
        ];
        for l in &mut group {
            l.cluster = 1;
        }
        let p = plan("story", "square", Method::Adapt, &group).unwrap();
        assert_eq!(p[0].x, p[1].x);
        assert_eq!(p[1].y - p[0].y - p[0].h, 40. * p[0].scale);
        assert_eq!(p[0].w, 2. * p[0].h);
    }
    #[test]
    fn fit_remains_centred_and_rejects_invalid_inputs() {
        let layers = [item("text", 0., 0., 1080., 1920.)];
        let p = plan("story", "square", Method::Fit, &layers).unwrap()[0];
        assert_eq!(p.x + p.w / 2., 540.);
        assert_eq!(p.h, 1080.);
        assert!(plan("unknown", "portrait", Method::Fit, &layers).is_err());
        assert!(plan(
            "square",
            "portrait",
            Method::Fit,
            &vec![layers[0].clone(); 101]
        )
        .is_err());
        assert!(plan(
            "square",
            "portrait",
            Method::Adapt,
            &[item("rect", 0., 0., 0., 20.)]
        )
        .is_err());
    }
    #[test]
    fn free_surfaces_render_and_legacy_json_is_unchanged() {
        let data = include_str!("../fixtures/products.csv");
        let products = crate::load_csv(data).unwrap();
        let legacy = crate::make_scene(&products[0], "en", "portrait");
        let json = serde_json::to_string(&legacy).unwrap();
        assert!(!json.contains("width") && !json.contains("\"height\""));
        assert_eq!(legacy.surface().unwrap(), Surface { w: 1080, h: 1350 });
        let out = std::env::var("LUKIS_SPIKE_OUT").ok();
        for (sku, lang, size) in [
            ("K01", "en", "portrait"),
            ("K17", "ms", "story"),
            ("K30", "en", "square"),
        ] {
            let p = products.iter().find(|p| p.sku == sku).unwrap();
            let base = crate::make_scene(p, lang, size);
            for (w, h) in [(1920, 1080), (390, 3000)] {
                for (m, tag) in [(Method::Adapt, "adapt"), (Method::Fit, "fit")] {
                    let s = base.resized(Surface::custom(w, h).unwrap(), m).unwrap();
                    let svg = crate::render(&s).unwrap();
                    assert!(svg.contains(&format!(
                        r#"width="{w}" height="{h}" viewBox="0 0 {w} {h}""#
                    )));
                    // Round trip
                    let back: Scene =
                        serde_json::from_str(&serde_json::to_string(&s).unwrap()).unwrap();
                    assert_eq!(crate::render(&back).unwrap(), svg);
                    if let Some(dir) = &out {
                        std::fs::write(
                            format!("{dir}/{sku}-{lang}-{size}-{w}x{h}-{tag}.json"),
                            serde_json::to_string(&s).unwrap(),
                        )
                        .unwrap();
                    }
                }
            }
        }
        assert!(Surface::custom(0, 10).is_err() && Surface::custom(8192, 8192).is_err());
    }
}
