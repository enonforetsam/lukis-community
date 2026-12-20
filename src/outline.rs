//! Outlined Latin text keeps native and browser layout independent of platform fonts.
use super::Layer;
use std::{
    cell::RefCell,
    collections::{HashMap, VecDeque},
    fmt::Write,
    rc::Rc,
};
use ttf_parser::{Face, OutlineBuilder, Tag};
struct Path(String);
impl OutlineBuilder for Path {
    fn move_to(&mut self, x: f32, y: f32) {
        write!(self.0, "M{x} {y}").unwrap()
    }
    fn line_to(&mut self, x: f32, y: f32) {
        write!(self.0, "L{x} {y}").unwrap()
    }
    fn quad_to(&mut self, x: f32, y: f32, u: f32, v: f32) {
        write!(self.0, "Q{x} {y} {u} {v}").unwrap()
    }
    fn curve_to(&mut self, x: f32, y: f32, u: f32, v: f32, a: f32, b: f32) {
        write!(self.0, "C{x} {y} {u} {v} {a} {b}").unwrap()
    }
    fn close(&mut self) {
        self.0.push('Z')
    }
}
// Each rendering thread (or Wasm instance) retains at most 1.5 MiB of path
// text. Only unscaled font geometry is cached. All synthetic styling and
// layout adjustments operate on copies of the metrics for the current layer.
const MAX_FACES: usize = 12;
const MAX_GLYPHS: usize = 256;
const MAX_PATH_BYTES: usize = 128 * 1024;

/// Shared with the optional site layout so the font is embedded only once.
pub(crate) static SANS: &[u8] =
    include_bytes!(concat!(env!("OUT_DIR"), "/renderer-fonts/DMSans.ttf"));

struct Font {
    data: &'static [u8],
    axis: u16,
    face: Box<Face<'static>>,
    glyphs: HashMap<char, Glyph>,
    path_bytes: usize,
}
thread_local! {
    static FONTS: RefCell<VecDeque<Font>> = const { RefCell::new(VecDeque::new()) };
}

impl Font {
    fn glyph(&mut self, ch: char) -> Result<Glyph, String> {
        if let Some(g) = self.glyphs.get(&ch) {
            return Ok(g.clone());
        }
        let g = glyph(&self.face, ch)?;
        if g.path.len() <= MAX_PATH_BYTES {
            if self.glyphs.len() >= MAX_GLYPHS || self.path_bytes + g.path.len() > MAX_PATH_BYTES {
                self.glyphs.clear();
                self.path_bytes = 0;
            }
            self.path_bytes += g.path.len();
            self.glyphs.insert(ch, g.clone());
        }
        Ok(g)
    }
}

/// One bundled family. `wght` is (automatic, lowest, highest) for a variable
/// weight axis. A family without an italic file or a weight axis gets a
/// measured synthetic slant or stroke when the layer asks for one.
pub(crate) struct Typeface {
    pub id: &'static str,
    regular: &'static [u8],
    italic: Option<&'static [u8]>,
    wght: Option<(u16, u16, u16)>,
}
// build.rs writes renderer copies without OpenType shaping tables.
macro_rules! bundled {
    ($file:literal) => {
        include_bytes!(concat!(env!("OUT_DIR"), "/renderer-fonts/", $file, ".ttf"))
    };
}
// Hinted family defaults match the original café campaign. Variable display
// families default to a heavy poster weight.
pub(crate) static TYPEFACES: &[Typeface] = &[
    Typeface {
        id: "sans",
        regular: SANS,
        italic: Some(bundled!("DMSans-Italic")),
        wght: Some((850, 100, 1000)),
    },
    Typeface {
        id: "geometric",
        regular: bundled!("Outfit"),
        italic: None,
        wght: Some((700, 100, 900)),
    },
    Typeface {
        id: "rounded",
        regular: bundled!("Fredoka"),
        italic: None,
        wght: Some((600, 300, 700)),
    },
    Typeface {
        id: "serif",
        regular: bundled!("PlayfairDisplay"),
        italic: Some(bundled!("PlayfairDisplay-Italic")),
        wght: Some((650, 400, 900)),
    },
    Typeface {
        id: "fatface",
        regular: bundled!("AbrilFatface"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "inscription",
        regular: bundled!("Cinzel"),
        italic: None,
        wght: Some((700, 400, 900)),
    },
    Typeface {
        id: "slab",
        regular: bundled!("AlfaSlabOne"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "poster",
        regular: bundled!("LilitaOne"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "condensed",
        regular: bundled!("Anton"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "caps",
        regular: bundled!("BebasNeue"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "retro",
        regular: bundled!("Righteous"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "comic",
        regular: bundled!("Bangers"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "tech",
        regular: bundled!("Orbitron"),
        italic: None,
        wght: Some((800, 400, 900)),
    },
    Typeface {
        id: "neon",
        regular: bundled!("Monoton"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "script",
        regular: bundled!("Pacifico"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "brush",
        regular: bundled!("KaushanScript"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "calligraphy",
        regular: bundled!("GreatVibes"),
        italic: None,
        wght: None,
    },
    Typeface {
        id: "mono",
        regular: bundled!("JetBrainsMono"),
        italic: Some(bundled!("JetBrainsMono-Italic")),
        wght: Some((500, 100, 800)),
    },
];

pub(crate) fn typeface(id: &str) -> Result<&'static Typeface, String> {
    TYPEFACES
        .iter()
        .find(|t| t.id == id)
        .ok_or_else(|| "Choose a bundled typeface.".into())
}

// The editor's full themes borrow these upright faces for interface type.
// They come from TYPEFACES, so each one is stored once and shared with the
// artwork renderer. With the site-layout feature build.rs keeps these three
// complete, so browser text keeps its shaping tables.
#[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
pub fn interface_face(id: u32) -> &'static [u8] {
    let id = match id {
        0 => "mono",
        1 => "serif",
        2 => "condensed",
        _ => return &[],
    };
    typeface(id).map(|face| face.regular).unwrap_or(&[])
}

fn font<'a>(layer: &Layer, fonts: &'a mut VecDeque<Font>) -> Result<&'a mut Font, String> {
    let face = typeface(&layer.font)?;
    let data = match face.italic {
        Some(italic) if layer.italic => italic,
        _ => face.regular,
    };
    let axis = match face.wght {
        None => 0,
        Some((default, _, _)) if layer.weight == 0 => default,
        Some((_, low, high)) => layer.weight.clamp(low, high),
    };
    // Bundled bytes have a static address. The weight axis is the only
    // additional setting that can affect their outlines.
    if let Some(i) = fonts
        .iter()
        .position(|f| std::ptr::eq(f.data, data) && f.axis == axis)
    {
        if i != 0 {
            let recent = fonts.remove(i).unwrap();
            fonts.push_front(recent);
        }
    } else {
        let mut face = Box::new(Face::parse(data, 0).map_err(|_| "Invalid bundled font.")?);
        if axis != 0 {
            face.set_variation(Tag::from_bytes(b"wght"), axis as f32);
        }
        if fonts.len() >= MAX_FACES {
            fonts.pop_back();
        }
        fonts.push_front(Font {
            data,
            axis,
            face,
            glyphs: HashMap::new(),
            path_bytes: 0,
        });
    }
    Ok(fonts.front_mut().unwrap())
}

#[derive(Clone)]
struct Glyph {
    ch: char,
    id: u16,
    w: f32,
    path: Rc<str>,
    top: f32,
    bottom: f32,
    l: f32,
    r: f32,
}
fn glyph(face: &Face, ch: char) -> Result<Glyph, String> {
    let id = face
        .glyph_index(ch)
        .ok_or_else(|| format!("Unsupported character “{ch}”. Try a different font."))?;
    let mut path = Path(String::new());
    let bb = face.outline_glyph(id, &mut path);
    let w = face.glyph_hor_advance(id).unwrap_or(0) as f32;
    Ok(Glyph {
        ch,
        id: id.0,
        w,
        path: path.0.into(),
        top: bb.map_or(0., |b| b.y_max as f32),
        bottom: bb.map_or(0., |b| b.y_min as f32),
        l: bb.map_or(0., |b| b.x_min as f32),
        r: bb.map_or(w, |b| b.x_max as f32),
    })
}
/// Layout and rendering use exactly the same advances. Negative tracking
/// cannot push the pen backwards even when a long title needs shrinking.
fn advance(g: &Glyph, tracking: f32) -> f32 {
    (g.w + tracking).max(g.w * 0.18)
}

fn width(line: &[Glyph], tracking: f32) -> (f32, f32) {
    let mut pen = 0f32;
    let (mut lo, mut hi) = (0f32, 0f32);
    for g in line {
        lo = lo.min(pen + g.l);
        hi = hi.max(pen + g.r);
        pen += advance(g, tracking);
    }
    (lo, hi - lo)
}

fn wrap<'a>(paragraphs: &'a [Vec<Glyph>], limit: f32, tracking: f32) -> Option<Vec<&'a [Glyph]>> {
    let mut rows = vec![];
    for gs in paragraphs {
        if gs.is_empty() {
            rows.push(&gs[..]); // a deliberate blank line
            continue;
        }
        let mut start = 0;
        while start < gs.len() {
            let mut end = start;
            let mut last = None;
            let mut adv = 0.;
            while end < gs.len() {
                if gs[end].path.is_empty() {
                    last = Some(end)
                }
                if adv + gs[end].r > limit {
                    break;
                }
                adv += advance(&gs[end], tracking);
                end += 1;
            }
            if end < gs.len() {
                end = last?
            }
            if end <= start {
                return None;
            }
            rows.push(&gs[start..end]);
            start = end + 1;
        }
    }
    Some(rows)
}

// Translation, opacity and rotation belong to the outer group. Price is the
// only ID that affects wrapping. Keep at most eight 32 KiB short labels.
struct Run {
    layer: Layer,
    fill: String,
    button: bool,
    paths: String,
    fits: bool,
}

impl Run {
    fn matches(&self, l: &Layer, fill: &str, button: bool) -> bool {
        let a = &self.layer;
        self.button == button
            && self.fill == fill
            && a.text == l.text
            && a.font == l.font
            && a.align == l.align
            && (a.id == "price") == (l.id == "price")
            && a.w == l.w
            && a.h == l.h
            && a.px == l.px
            && a.weight == l.weight
            && a.italic == l.italic
            && a.underline == l.underline
            && a.leading == l.leading
            && a.tracking == l.tracking
    }
}

thread_local! {
    static RUNS: RefCell<VecDeque<Run>> = const { RefCell::new(VecDeque::new()) };
}

pub(crate) fn with_face<T>(
    id: &str,
    italic: bool,
    inspect: impl FnOnce(&Face<'static>) -> T,
) -> Result<T, String> {
    let mut layer = crate::layer(
        "coverage",
        "text",
        "",
        [0., 0., 1., 1.],
        "#000000",
        id,
        "left",
        1.,
    );
    layer.italic = italic;
    FONTS.with_borrow_mut(|fonts| Ok(inspect(&font(&layer, fonts)?.face)))
}

#[derive(Default)]
pub(crate) struct Measurement {
    pub fits: bool,
    pub px: f32,
    pub ink: Vec<[f64; 4]>,
}

pub(crate) fn measure_brand(l: &Layer) -> Result<Measurement, String> {
    let mut measured = Measurement::default();
    if !l.text.trim().is_empty() {
        measured.fits = FONTS.with_borrow_mut(|fonts| {
            layout(
                None,
                l,
                &l.fill,
                l.kind == "button",
                font(l, fonts)?,
                None,
                Some(&mut measured),
                None,
                None,
            )
        })?;
    }
    Ok(measured)
}

pub fn typeset(svg: &mut String, l: &Layer, fill: &str, button: bool) -> Result<bool, String> {
    if l.text.trim().is_empty() {
        return Ok(false);
    }
    let short = l.text.len() <= 64 && l.align.len() <= 16 && l.font.len() <= 32;
    if short {
        let hit = RUNS.with_borrow(|runs| {
            runs.iter().find(|r| r.matches(l, fill, button)).map(|r| {
                svg.push_str(&r.paths);
                r.fits
            })
        });
        if let Some(fits) = hit {
            return Ok(fits);
        }
    }
    let start = svg.len();
    let fits = FONTS.with_borrow_mut(|fonts| {
        layout(
            Some(svg),
            l,
            fill,
            button,
            font(l, fonts)?,
            None,
            None,
            None,
            None,
        )
    })?;
    if short && svg.len() - start <= 32 * 1024 {
        RUNS.with_borrow_mut(|runs| {
            if runs.len() == 8 {
                runs.pop_back();
            }
            runs.push_front(Run {
                layer: l.clone(),
                fill: fill.into(),
                button,
                paths: svg[start..].into(),
                fits,
            });
        });
    }
    Ok(fits)
}

pub(crate) trait Ink {
    fn glyph(&mut self, face: &Face, ch: char, origin: [f32; 2], scale: f32, slant: f32);
    fn bounds(&mut self, px: f32, rect: [f32; 4]);
}

pub(crate) fn measure(l: &Layer, ink: &mut dyn Ink) -> Result<bool, String> {
    FONTS.with_borrow_mut(|fonts| {
        layout(
            None,
            l,
            "",
            l.kind == "button",
            font(l, fonts)?,
            Some(ink),
            None,
            None,
            None,
        )
    })
}

#[derive(Default)]
pub(crate) struct Compact {
    glyphs: HashMap<(usize, u16, u16), usize>,
    defs: String,
    groups: HashMap<TextKey, (usize, bool)>,
    group_defs: String,
}

#[derive(Hash, PartialEq, Eq)]
struct TextKey {
    text: String,
    font: String,
    face: usize,
    axis: u16,
    metrics: [u32; 5],
    align: String,
    weight: u16,
    italic: bool,
    underline: bool,
    button: bool,
    price: bool,
    fill: String,
}

impl Compact {
    fn glyph(&mut self, font: &Font, glyph: &Glyph) -> usize {
        // Font bytes are static even when the bounded font cache evicts a face.
        let key = (font.data.as_ptr() as usize, font.axis, glyph.id);
        let next = self.glyphs.len();
        *self.glyphs.entry(key).or_insert_with(|| {
            write!(
                self.defs,
                r#"<path id="lkGlyph{next}" d="{}"/>"#,
                glyph.path
            )
            .unwrap();
            next
        })
    }

    pub(crate) fn append_defs(&self, svg: &mut String) {
        if !self.defs.is_empty() || !self.group_defs.is_empty() {
            svg.push_str("<defs>");
            svg.push_str(&self.defs);
            svg.push_str(&self.group_defs);
            svg.push_str("</defs>");
        }
    }
}

pub(crate) fn typeset_compact(
    svg: &mut String,
    l: &Layer,
    fill: &str,
    button: bool,
    compact: &mut Compact,
) -> Result<bool, String> {
    if l.text.trim().is_empty() {
        return Ok(false);
    }
    FONTS.with_borrow_mut(|fonts| {
        let f = font(l, fonts)?;
        // Position, rotation and opacity live on the layer wrapper. Only ink
        // measurement reads x/y; emitted typesetting uses local coordinates.
        // The legacy price ID independently restricts layout to one line.
        let key = TextKey {
            text: l.text.clone(),
            font: l.font.clone(),
            face: f.data.as_ptr() as usize,
            axis: f.axis,
            metrics: [l.px, l.w, l.h, l.tracking, l.leading].map(f32::to_bits),
            align: l.align.clone(),
            weight: l.weight,
            italic: l.italic,
            underline: l.underline,
            button,
            price: l.id == "price",
            fill: fill.into(),
        };
        if let Some(&(id, fits)) = compact.groups.get(&key) {
            write!(svg, r##"<use xlink:href="#lkText{id}"/>"##).unwrap();
            return Ok(fits);
        }
        if compact.groups.len() >= 100 {
            return layout(
                Some(svg),
                l,
                fill,
                button,
                f,
                None,
                None,
                None,
                Some(compact),
            );
        }
        let id = compact.groups.len();
        // Move the definition buffer instead of cloning potentially long text.
        let mut defs = std::mem::take(&mut compact.group_defs);
        write!(defs, r#"<g id="lkText{id}">"#).unwrap();
        let result = layout(
            Some(&mut defs),
            l,
            fill,
            button,
            f,
            None,
            None,
            None,
            Some(compact),
        );
        defs.push_str("</g>");
        compact.group_defs = defs;
        let fits = result?;
        compact.groups.insert(key, (id, fits));
        write!(svg, r##"<use xlink:href="#lkText{id}"/>"##).unwrap();
        Ok(fits)
    })
}

pub(crate) fn validate(l: &Layer) -> Result<(), String> {
    if l.text.trim().is_empty() {
        return Ok(());
    }
    FONTS.with_borrow_mut(|fonts| {
        let f = font(l, fonts)?;
        // Layout collapses whitespace; all other characters must have glyphs.
        for ch in l.text.chars().filter(|ch| !ch.is_whitespace()) {
            f.glyph(ch)?;
        }
        Ok(())
    })
}

#[derive(Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Metrics {
    pub fitted_px: f32,
    pub minimum_px: f32,
    pub fits: bool,
    pub lines: usize,
    pub bounds: [f32; 4],
}

pub(crate) fn measure_bulk(l: &Layer, button: bool) -> Result<Metrics, String> {
    let mut metrics = Metrics {
        minimum_px: l.px.min(26.),
        ..Metrics::default()
    };
    if !l.text.trim().is_empty() {
        FONTS.with_borrow_mut(|fonts| {
            layout(
                None,
                l,
                &l.fill,
                button,
                font(l, fonts)?,
                None,
                None,
                Some(&mut metrics),
                None,
            )
        })?;
    }
    Ok(metrics)
}

fn layout(
    mut svg: Option<&mut String>,
    l: &Layer,
    fill: &str,
    button: bool,
    f: &mut Font,
    mut ink: Option<&mut dyn Ink>,
    mut measured: Option<&mut Measurement>,
    bulk: Option<&mut Metrics>,
    mut compact: Option<&mut Compact>,
) -> Result<bool, String> {
    let face = typeface(&l.font)?;
    let units = f.face.units_per_em() as f32;
    let slant = if face.italic.is_none() && l.italic {
        0.18f32
    } else {
        0.
    };
    let stroke = if face.wght.is_none() && l.weight > 600 {
        units * (l.weight - 600) as f32 * 0.00009
    } else {
        0.
    };
    let mut paragraphs = vec![];
    for paragraph in l.text.split('\n') {
        let line = paragraph.split_whitespace().collect::<Vec<_>>().join(" ");
        let mut glyphs = Vec::new();
        for ch in line.chars() {
            let mut g = f.glyph(ch)?;
            if !g.path.is_empty() {
                g.l += slant * g.bottom - stroke / 2.;
                g.r += slant * g.top + stroke / 2.;
                g.top += stroke / 2.;
                g.bottom -= stroke / 2.;
            }
            glyphs.push(g)
        }
        paragraphs.push(glyphs);
    }
    let max_width = l.w * if button { 0.82 } else { 0.995 };
    let max_height = l.h * if button { 0.74 } else { 0.995 };
    let top = paragraphs
        .iter()
        .flatten()
        .map(|g| g.top)
        .fold(0f32, f32::max);
    let mut bottom = paragraphs
        .iter()
        .flatten()
        .map(|g| g.bottom)
        .fold(0f32, f32::min);
    let underline_y = (bottom - units * 0.04).min(-units * 0.1);
    let thickness = units * 0.045;
    if l.underline {
        bottom = underline_y - thickness
    }
    let pitch = if l.leading > 0. {
        units * l.leading
    } else {
        (units * 0.96).max(top - bottom + units * 0.045)
    };
    let try_fit = |px: f32| {
        let scale = px / units;
        let tracking = l.tracking / scale;
        let rows = wrap(&paragraphs, max_width / scale, tracking)?;
        if rows.len() > if button || l.id == "price" { 1 } else { 32 } {
            return None;
        }
        let height = (rows.len() - 1) as f32 * pitch + top - bottom;
        if height * scale > max_height
            || rows
                .iter()
                .any(|r| width(r, tracking).1 * scale > max_width)
        {
            return None;
        }
        Some((rows, height))
    };
    let mut lo = 0.01;
    let mut hi = l.px.max(1.);
    for _ in 0..14 {
        let mid = (lo + hi) / 2.;
        if try_fit(mid).is_some() {
            lo = mid
        } else {
            hi = mid
        }
    }
    let Some((rows, height)) = try_fit(lo) else {
        return Ok(false);
    };
    let scale = lo / units;
    if let Some(m) = measured.as_deref_mut() {
        m.px = lo;
    }
    let tracking = l.tracking / scale;
    if let Some(metrics) = bulk {
        metrics.fitted_px = lo;
        metrics.minimum_px = l.px.min(26.);
        metrics.fits = lo >= metrics.minimum_px - 0.05;
        metrics.lines = rows.len();
        let widest = rows
            .iter()
            .map(|row| width(row, tracking).1 * scale)
            .fold(0f32, f32::max);
        let left = match l.align.as_str() {
            "left" => 0.,
            "right" => l.w - widest,
            _ => (l.w - widest) / 2.,
        };
        metrics.bounds = [left, (l.h - height * scale) / 2., widest, height * scale];
        return Ok(metrics.fits);
    }
    let mut y = (l.h - height * scale) / 2. + top * scale;
    for row in rows {
        let (left, advance_width) = width(row, tracking);
        let gap = l.w - advance_width * scale;
        let x = match l.align.as_str() {
            "left" => 0.,
            "right" => gap,
            _ => gap / 2.,
        } - left * scale;
        if let Some(sink) = ink.as_deref_mut() {
            let mut pen = 0.;
            for g in row {
                if !g.path.is_empty() {
                    let u = x + pen * scale;
                    sink.bounds(
                        lo,
                        [
                            u + g.l * scale,
                            y - g.top * scale,
                            u + g.r * scale,
                            y - g.bottom * scale,
                        ],
                    );
                    sink.glyph(&f.face, g.ch, [u, y], scale, slant);
                }
                pen += advance(g, tracking);
            }
            if l.underline {
                sink.bounds(
                    lo,
                    [
                        x + left * scale,
                        y - underline_y * scale,
                        x + (left + advance_width) * scale,
                        y - bottom * scale,
                    ],
                );
            }
            y += pitch * scale;
            continue;
        }
        if let Some(svg) = svg.as_deref_mut() {
            write!(
                svg,
                r#"<g fill="{fill}" transform="translate({x} {y}) scale({scale} -{scale})">"#
            )
            .unwrap();
        }
        if l.underline && advance_width > 0. {
            if let Some(m) = measured.as_deref_mut() {
                m.ink.push([
                    (l.x + x + left * scale) as f64,
                    (l.y + y - (bottom + thickness) * scale) as f64,
                    (l.x + x + (left + advance_width) * scale) as f64,
                    (l.y + y - bottom * scale) as f64,
                ]);
            }
            if let Some(svg) = svg.as_deref_mut() {
                write!(
                svg,
                r#"<rect x="{left}" y="{bottom}" width="{advance_width}" height="{thickness}"/>"#
            )
            .unwrap()
            }
        }
        let styled = slant != 0. || stroke != 0.;
        if styled {
            if let Some(svg) = svg.as_deref_mut() {
                write!(svg,r#"<g transform="matrix(1 0 {slant} 1 0 0)" stroke="{fill}" stroke-width="{stroke}" stroke-linejoin="round">"#).unwrap()
            }
        }
        let mut pen = 0.;
        for g in row {
            if !g.path.is_empty() {
                if let Some(m) = measured.as_deref_mut() {
                    m.ink.push([
                        (l.x + x + (pen + g.l) * scale) as f64,
                        (l.y + y - g.top * scale) as f64,
                        (l.x + x + (pen + g.r) * scale) as f64,
                        (l.y + y - g.bottom * scale) as f64,
                    ]);
                }
                if let Some(svg) = svg.as_deref_mut() {
                    if let Some(compact) = compact.as_deref_mut() {
                        let id = compact.glyph(f, g);
                        write!(
                            svg,
                            r##"<use transform="translate({pen} 0)" xlink:href="#lkGlyph{id}"/>"##
                        )
                        .unwrap();
                    } else {
                        write!(
                            svg,
                            r#"<path transform="translate({pen} 0)" d="{}"/>"#,
                            g.path
                        )
                        .unwrap();
                    }
                }
            }
            pen += advance(g, tracking);
        }
        if let Some(svg) = svg.as_deref_mut() {
            if styled {
                svg.push_str("</g>")
            }
            svg.push_str("</g>");
        }
        y += pitch * scale;
    }
    Ok(lo >= l.px.min(26.) - 0.05)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(name: &str) -> Layer {
        crate::layer(
            "title",
            "text",
            "Kopi café 12.90",
            [0., 0., 900., 180.],
            "#000000",
            name,
            "center",
            90.,
        )
    }

    #[test]
    fn cached_runs_match_fresh_layout() {
        let mut l = sample("poster");
        for i in 0..12 {
            match i {
                1 => l.x += 80.,
                2 => l.tracking = -2.,
                3 => l.align = "right".into(),
                4 => l.w = 85.,
                5 => l.id = "price".into(),
                6 => l.font = "sans".into(),
                7 => l.underline = true,
                8 => l.leading = 1.4,
                9 => l.h = 20.,
                _ => (),
            }
            let fill = if i >= 10 { "#123456" } else { "#000000" };
            let button = i == 11;
            let mut expected = String::new();
            let mut fonts = VecDeque::new();
            let ok = layout(
                Some(&mut expected),
                &l,
                fill,
                button,
                font(&l, &mut fonts).unwrap(),
                None,
                None,
                None,
                None,
            )
            .unwrap();
            for _ in 0..2 {
                let mut svg = String::new();
                assert_eq!(typeset(&mut svg, &l, fill, button).unwrap(), ok);
                assert_eq!(svg, expected);
            }
        }
        RUNS.with_borrow(|runs| assert!(runs.len() <= 8));
    }

    #[test]
    fn paths_are_shared_only_for_the_same_face_and_axis() {
        let mut fonts = VecDeque::new();
        let mut l = sample("sans");
        let first = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        l.weight = 850; // default
        l.px = 30.;
        let again = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        assert!(Rc::ptr_eq(&first.path, &again.path));
        l.weight = 200;
        let light = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        assert_ne!(first.path, light.path);
        l.italic = true;
        let italic = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        assert_ne!(italic.path, light.path);
    }

    #[test]
    fn measurement_matches_emitted_layout_for_every_style() {
        for name in TYPEFACES.iter().map(|t| t.id) {
            for (weight, italic, underline, tracking, leading) in [
                (0, false, false, 0., 0.),
                (900, true, true, -3., 1.2),
                (100, false, true, 4., 0.6),
            ] {
                for kind in ["text", "button"] {
                    let mut l = sample(name);
                    l.kind = kind.into();
                    l.text = "Pesan café sekarang\n\nSarapan segar setiap pagi".into();
                    l.weight = weight;
                    l.italic = italic;
                    l.underline = underline;
                    l.tracking = tracking;
                    l.leading = leading;
                    l.w = 310.;
                    l.h = 90.;
                    let measured = measure_brand(&l).unwrap();
                    let mut emitted = Measurement::default();
                    let mut svg = String::new();
                    emitted.fits = FONTS
                        .with_borrow_mut(|fonts| {
                            layout(
                                Some(&mut svg),
                                &l,
                                &l.fill,
                                kind == "button",
                                font(&l, fonts).unwrap(),
                                None,
                                Some(&mut emitted),
                                None,
                                None,
                            )
                        })
                        .unwrap();
                    assert_eq!(measured.fits, emitted.fits);
                    assert_eq!(measured.px, emitted.px);
                    assert_eq!(measured.ink, emitted.ink);
                    let mut rendered = String::new();
                    assert_eq!(
                        typeset(&mut rendered, &l, &l.fill, kind == "button").unwrap(),
                        measured.fits
                    );
                    assert_eq!(svg, rendered);
                    let mut compact = Compact::default();
                    let mut compact_svg = String::new();
                    let mut compact_measurement = Measurement::default();
                    compact_measurement.fits = FONTS
                        .with_borrow_mut(|fonts| {
                            layout(
                                Some(&mut compact_svg),
                                &l,
                                &l.fill,
                                kind == "button",
                                font(&l, fonts).unwrap(),
                                None,
                                Some(&mut compact_measurement),
                                None,
                                Some(&mut compact),
                            )
                        })
                        .unwrap();
                    assert_eq!(measured.fits, compact_measurement.fits);
                    assert_eq!(measured.px, compact_measurement.px);
                    assert_eq!(measured.ink, compact_measurement.ink);
                }
            }
        }
    }

    #[test]
    fn compact_registry_tracks_only_rendered_glyphs_and_survives_face_eviction() {
        let mut compact = Compact::default();
        let mut svg = String::new();
        let mut l = sample("sans");
        l.text = "AAA AAA".into();
        typeset_compact(&mut svg, &l, "#000000", false, &mut compact).unwrap();
        assert_eq!(compact.glyphs.len(), 1);
        assert_eq!(svg.matches("<use ").count(), 1);
        assert_eq!(compact.group_defs.matches("<use ").count(), 6);
        let first = svg.clone();
        let defs = compact.defs.clone();
        for weight in 100..125 {
            let mut other = l.clone();
            other.weight = weight;
            typeset(&mut String::new(), &other, "#000000", false).unwrap();
        }
        svg.clear();
        typeset_compact(&mut svg, &l, "#000000", false, &mut compact).unwrap();
        assert_eq!(svg, first);
        assert_eq!(compact.defs, defs);
        l.italic = true;
        typeset_compact(&mut svg, &l, "#000000", false, &mut compact).unwrap();
        assert_eq!(compact.glyphs.len(), 2);
        l.weight = 200;
        typeset_compact(&mut svg, &l, "#000000", false, &mut compact).unwrap();
        assert_eq!(compact.glyphs.len(), 3);
        let mut fresh = Compact::default();
        svg.clear();
        typeset_compact(&mut svg, &l, "#000000", false, &mut fresh).unwrap();
        assert_eq!(fresh.glyphs.len(), 1);
        assert!(svg.contains("#lkText0"));
        assert!(fresh.group_defs.contains("#lkGlyph0"));
    }

    #[test]
    fn text_groups_reuse_local_layout_and_remain_bounded() {
        let mut compact = Compact::default();
        let mut l = sample("poster");
        l.italic = true;
        l.weight = 900;
        l.underline = true;
        let mut first = String::new();
        let fits = typeset_compact(&mut first, &l, "#000000", false, &mut compact).unwrap();
        let defs = compact.group_defs.clone();
        l.x = -120.;
        l.y = 749.;
        l.rotation = 71.;
        l.opacity = 32.;
        let mut moved = String::new();
        assert_eq!(
            typeset_compact(&mut moved, &l, "#000000", false, &mut compact).unwrap(),
            fits
        );
        assert_eq!(first, moved);
        assert_eq!(defs, compact.group_defs);
        assert_eq!(compact.groups.len(), 1);
        for i in 0..110 {
            l.text = format!("Kopi {i}");
            typeset_compact(&mut String::new(), &l, "#000000", false, &mut compact).unwrap();
            assert!(compact.groups.len() <= 100);
        }
        assert_eq!(compact.groups.len(), 100);
        assert_eq!(compact.group_defs.matches("<g id=\"lkText").count(), 100);
    }

    #[test]
    fn every_face_sets_malay_prices_and_styles_what_it_lacks() {
        let text = "Kopi café 12.90 RM5 50% & ‘Selamat’ — “Hari Raya” àéîöü ÀÉÑÜ € £ ° ×";
        for face in TYPEFACES {
            let mut l = sample(face.id);
            l.text = text.into();
            let mut plain = String::new();
            assert!(
                typeset(&mut plain, &l, "#000000", false).is_ok(),
                "{}",
                face.id
            );
            assert!(plain.contains("<path"), "{}", face.id);
            l.italic = true;
            let mut italic = String::new();
            typeset(&mut italic, &l, "#000000", false).unwrap();
            assert_ne!(italic, plain, "{} italic", face.id);
            assert_eq!(
                italic.contains("matrix(1 0 0.18 1 0 0)"),
                face.italic.is_none(),
                "{} slant",
                face.id
            );
            l.italic = false;
            l.weight = 900;
            let mut bold = String::new();
            typeset(&mut bold, &l, "#000000", false).unwrap();
            assert_ne!(bold, plain, "{} bold", face.id);
            assert_eq!(
                bold.contains("stroke-width"),
                face.wght.is_none(),
                "{} stroke",
                face.id
            );
        }
        assert!(typeset(&mut String::new(), &sample("comic sans"), "#000000", false).is_err());
    }

    #[test]
    fn synthetic_styles_do_not_change_cached_metrics() {
        let mut l = sample("poster");
        let mut first = String::new();
        let mut second = String::new();
        let mut styled = String::new();
        typeset(&mut first, &l, "#000000", false).unwrap();
        l.italic = true;
        l.weight = 900;
        typeset(&mut styled, &l, "#000000", false).unwrap();
        assert_ne!(styled, first);
        l.italic = false;
        l.weight = 0;
        typeset(&mut second, &l, "#000000", false).unwrap();
        assert_eq!(first, second);
    }

    #[test]
    fn outlines_stay_bounded_and_survive_eviction() {
        let mut fonts = VecDeque::new();
        let mut l = sample("sans");
        let face = font(&l, &mut fonts).unwrap();
        let original = face.glyph('A').unwrap();
        assert!(face.glyph('\u{10ffff}').is_err());
        for c in ' '..='\u{02ff}' {
            let _ = face.glyph(c);
            assert!(face.glyphs.len() <= MAX_GLYPHS && face.path_bytes <= MAX_PATH_BYTES);
        }
        for w in 100..125 {
            l.weight = w;
            font(&l, &mut fonts).unwrap();
            assert!(fonts.len() <= MAX_FACES);
        }
        l.weight = 0;
        let refreshed = font(&l, &mut fonts).unwrap().glyph('A').unwrap();
        assert_eq!(original.path, refreshed.path);
        assert!(!Rc::ptr_eq(&original.path, &refreshed.path));
    }
}
