//! Lukis' portable scene, CSV import and poster layout.
mod art;
pub mod brand;
pub mod brand_logo;
pub mod bulk;
#[cfg(any(target_arch = "wasm32", test))]
mod cutout;
pub mod dither;
mod motif;
pub mod motion;
mod outline;
pub mod resize;
#[cfg(feature = "site-layout")]
pub mod site;
mod symbols;
pub mod taste;
pub mod vector;
#[cfg(any(test, target_arch = "wasm32"))]
mod vid_gif;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::fmt::Write;

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub struct Product {
    pub sku: String,
    pub name_en: String,
    pub name_ms: String,
    pub price_myr: String,
    pub cta_en: String,
    pub cta_ms: String,
}

fn sku_ok(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 48
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}
fn price_ok(v: &str) -> bool {
    if let Some((whole, frac)) = v.split_once('.') {
        (1..=6).contains(&whole.len())
            && frac.len() == 2
            && whole
                .bytes()
                .chain(frac.bytes())
                .all(|b| b.is_ascii_digit())
    } else {
        false
    }
}
pub fn product_ok(p: &Product) -> Result<(), String> {
    if !sku_ok(&p.sku) {
        return Err("Use a product code of 1–48 letters, digits, dashes or underscores.".into());
    }
    if !price_ok(&p.price_myr) {
        return Err(format!(
            "{} needs a price with two decimals, e.g. 12.90.",
            p.sku
        ));
    }
    if [&p.name_en, &p.name_ms, &p.cta_en, &p.cta_ms]
        .iter()
        .any(|s| s.trim().is_empty() || s.len() > 240 || s.contains(char::is_control))
    {
        return Err(format!(
            "{} needs two names and two calls to action of 1–240 bytes each.",
            p.sku
        ));
    }
    Ok(())
}

pub fn load_csv(input: &str) -> Result<Vec<Product>, String> {
    let mut rdr = csv::ReaderBuilder::new()
        .trim(csv::Trim::All)
        .from_reader(input.as_bytes());
    let mut keys = BTreeSet::new();
    let mut products = Vec::new();
    for (i, r) in rdr.deserialize::<Product>().enumerate() {
        let mut p = r.map_err(|e| format!("CSV row {}: {}", i + 2, e))?;
        if !p.price_myr.is_empty() && p.price_myr.bytes().all(|b| b.is_ascii_digit()) {
            p.price_myr.push_str(".00")
        }
        if p.price_myr
            .split_once('.')
            .is_some_and(|(_, c)| c.len() == 1)
        {
            p.price_myr.push('0')
        }
        product_ok(&p)?;
        if !keys.insert(p.sku.to_ascii_lowercase()) {
            return Err(format!("Duplicate product code {}.", p.sku));
        }
        products.push(p);
        if products.len() > 1000 {
            return Err("Import up to 1,000 products at a time.".into());
        }
    }
    if products.is_empty() {
        return Err("Add at least one product row to the CSV.".into());
    }
    Ok(products)
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Layer {
    pub id: String,
    pub kind: String,
    pub text: String,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub fill: String,
    pub font: String,
    pub align: String,
    pub px: f32,
    pub hidden: bool,
    // Zero weight and leading select the original automatic metrics.
    #[serde(default)]
    pub weight: u16,
    #[serde(default)]
    pub italic: bool,
    #[serde(default)]
    pub underline: bool,
    #[serde(default)]
    pub tracking: f32,
    #[serde(default)]
    pub leading: f32,
    #[serde(default)]
    pub rotation: f32,
    #[serde(default = "opaque")]
    pub opacity: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub radius: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stroke: Option<String>,
}
fn opaque() -> f32 {
    100.
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Scene {
    pub version: u8,
    pub sku: String,
    pub lang: String,
    pub size: String,
    pub name: String,
    pub price: String,
    pub cta: String,
    pub bg: String,
    pub accent: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dither: Option<dither::Dither>,
    /// Explicit surface size. Absent in every legacy scene: `size` then selects a preset.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
    pub layers: Vec<Layer>,
}
/// Pixel size of a board. The three presets are 1080 wide.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Surface {
    pub w: u32,
    pub h: u32,
}
impl Surface {
    pub fn preset(size: &str) -> Option<Self> {
        match height(size) {
            0 => None,
            h => Some(Surface { w: 1080, h }),
        }
    }
    pub fn custom(w: u32, h: u32) -> Result<Self, String> {
        if !(1..=8192).contains(&w)
            || !(1..=8192).contains(&h)
            || u64::from(w) * u64::from(h) > 32_000_000
        {
            return Err("Surface must be 1 to 8192 px per side and at most 32 megapixels.".into());
        }
        Ok(Surface { w, h })
    }
}
impl Scene {
    pub fn surface(&self) -> Result<Surface, String> {
        match (self.width, self.height) {
            (None, None) => Surface::preset(&self.size).ok_or_else(|| "Unknown size.".to_string()),
            (Some(w), Some(h))
                if self.size == "custom" || Surface::preset(&self.size).is_some() =>
            {
                Surface::custom(w, h)
            }
            _ => Err("A scene needs both width and height, and size custom or a preset.".into()),
        }
    }
}
pub fn height(size: &str) -> u32 {
    match size {
        "square" | "product" => 1080,
        "cover" => 474,
        "event" => 565,
        "post" => 810,
        "banner" => 540,
        "header" => 360,
        "portrait" => 1350,
        "story" => 1920,
        _ => 0,
    }
}
fn layer(
    id: &str,
    kind: &str,
    text: &str,
    rect: [f32; 4],
    fill: &str,
    font: &str,
    align: &str,
    px: f32,
) -> Layer {
    let [x, y, w, h] = rect;
    Layer {
        id: id.into(),
        kind: kind.into(),
        text: text.into(),
        x,
        y,
        w,
        h,
        fill: fill.into(),
        font: font.into(),
        align: align.into(),
        px,
        hidden: false,
        weight: 0,
        italic: false,
        underline: false,
        tracking: 0.,
        leading: 0.,
        rotation: 0.,
        opacity: opaque(),
        radius: None,
        stroke: None,
    }
}
const INK: &str = "#271913";
const PAPER: &str = "#FFF6DF";
const THEMES: [(&str, &str); 6] = [
    ("#FFD35C", "#FF5426"),
    ("#FFBABA", "#E74622"),
    ("#9DE1CA", "#107261"),
    ("#FFC08A", "#DB4420"),
    ("#C8B7FF", "#7152BB"),
    ("#A8D8F6", "#2777AE"),
];
pub fn make_scene(p: &Product, lang: &str, size: &str) -> Scene {
    let name = if lang == "ms" { &p.name_ms } else { &p.name_en };
    let cta = if lang == "ms" { &p.cta_ms } else { &p.cta_en };
    let n = p
        .sku
        .trim_start_matches(|c: char| !c.is_ascii_digit())
        .parse::<usize>()
        .unwrap_or_else(|_| p.sku.bytes().map(|b| b as usize).sum());
    let (bg, accent) = THEMES[n.saturating_sub(1) % THEMES.len()];
    let kind = match n {
        21 => "pastry",
        23 => "cake",
        24 | 29 => "cookie",
        25 | 26 => "pie",
        22 | 27 | 28 | 30 => "bake",
        14 | 15 | 18 | 20 => "fruit",
        3 | 9 | 10 | 12 | 17 | 19 => "cold",
        _ => "cup",
    };
    let (ty, th, sz, ay, aw, py, ph) = match size {
        "square" => (119., 238., 222., 365., 706., 878., 128.),
        "story" => (206., 448., 246., 736., 1020., 1530., 200.),
        _ => (140., 291., 244., 446., 886., 1116., 146.),
    };
    let h = height(size) as f32;
    let sw = 1080_f32; // preset boards are 1080 wide; custom surfaces come from resize
    let top = if size == "story" { 102. } else { 48. };
    let mut layers = vec![
        layer(
            "brand",
            "text",
            "KOPI CLUB",
            [67., top, 420., 54.],
            INK,
            "sans",
            "left",
            49.,
        ),
        layer(
            "origin",
            "text",
            "KUALA LUMPUR",
            [567., top + 4., 443., 46.],
            INK,
            "sans",
            "right",
            34.,
        ),
        layer(
            "title",
            "text",
            name,
            [51., ty, 978., th],
            INK,
            "poster",
            "center",
            sz,
        ),
        layer(
            "art",
            "art",
            kind,
            [(sw - aw) / 2., ay, aw, aw * 0.7],
            INK,
            "poster",
            "center",
            0.,
        ),
        layer(
            "price",
            "text",
            &format!("RM {}", p.price_myr),
            [62., py, 500., ph],
            INK,
            "poster",
            "left",
            ph * 0.91,
        ),
        layer(
            "cta",
            "button",
            cta,
            [608., py + ph * 0.08, 410., ph * 0.84],
            INK,
            "sans",
            "center",
            52.,
        ),
        layer(
            "trim",
            "checks",
            "",
            [0., h - 54., sw, 54.],
            INK,
            "sans",
            "center",
            0.,
        ),
    ];
    if size == "story" {
        layers.push(layer(
            "rule",
            "rect",
            "",
            [68., 169., 944., 5.],
            INK,
            "sans",
            "center",
            0.,
        ));
    }
    Scene {
        version: 1,
        sku: p.sku.clone(),
        lang: lang.into(),
        size: size.into(),
        name: name.into(),
        price: p.price_myr.clone(),
        cta: cta.into(),
        bg: bg.into(),
        accent: accent.into(),
        dither: None,
        width: None,
        height: None,
        layers,
    }
}
fn esc(t: &str) -> String {
    t.replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}
fn color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s.bytes().skip(1).all(|v| v.is_ascii_hexdigit())
}
fn photo(src: &str) -> bool {
    use base64::Engine;
    let Some((data, body)) = src.split_once(',') else {
        return false;
    };
    if body.len() > 4_000_000 || data != "data:image/png;base64" {
        return false;
    }
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(body) else {
        return false;
    };
    bytes.len() > 24
        && bytes.starts_with(b"\x89PNG\r\n\x1a\n")
        && bytes[16..24]
            .chunks_exact(4)
            .all(|a| (1..=4096).contains(&u32::from_be_bytes(a.try_into().unwrap())))
}
const MAX_LAYERS: usize = if cfg!(feature = "perf-boards") {
    1500
} else {
    100
};

pub fn render(s: &Scene) -> Result<String, String> {
    render_scene(s, true, None)
}

pub(crate) fn validate_scene(s: &Scene) -> Result<(), String> {
    render_scene(s, false, None).map(|_| ())
}

#[cfg(any(target_arch = "wasm32", test))]
fn render_preview(s: &Scene) -> Result<String, String> {
    render_scene(s, true, Some(&mut outline::Compact::default()))
}

struct RenderOutput {
    svg: String,
    emit: bool,
}

impl RenderOutput {
    fn push_str(&mut self, text: &str) {
        if self.emit {
            self.svg.push_str(text);
        }
    }
}

impl std::fmt::Write for RenderOutput {
    fn write_str(&mut self, text: &str) -> std::fmt::Result {
        self.push_str(text);
        Ok(())
    }

    fn write_fmt(&mut self, args: std::fmt::Arguments<'_>) -> std::fmt::Result {
        if self.emit {
            self.svg.write_fmt(args)
        } else {
            Ok(())
        }
    }
}

fn render_scene(
    s: &Scene,
    emit: bool,
    mut compact: Option<&mut outline::Compact>,
) -> Result<String, String> {
    let (width, height) = s.surface().map(|v| (v.w, v.h)).unwrap_or((0, 0));
    if s.version != 1
        || !sku_ok(&s.sku)
        || !matches!(s.lang.as_str(), "ms" | "en")
        || height == 0
        || width == 0
        || !price_ok(&s.price)
        || !color(&s.bg)
        || !color(&s.accent)
        || s.layers.len() > MAX_LAYERS
        || [&s.name, &s.cta]
            .iter()
            .any(|t| t.len() > 512 || t.contains(char::is_control))
    {
        return Err("Invalid Lukis document or colour.".into());
    }
    let mut out = RenderOutput {
        svg: String::new(),
        emit,
    };
    write!(
        out,
        r#"<rect width="{width}" height="{height}" fill="{}"/>"#,
        s.bg
    )
    .unwrap();
    let body_start = out.svg.len();
    let mut ids = BTreeSet::new();
    let mut overflow = false;
    for l in &s.layers {
        if !sku_ok(&l.id)
            || !ids.insert(l.id.as_str())
            || !color(&l.fill)
            || ![l.x, l.y, l.w, l.h, l.px]
                .iter()
                .all(|v| v.is_finite() && v.abs() <= 8192.)
            || l.w < 1.
            || l.h < 1.
            || l.px < 0.
            || l.px > 1600.
            || l.weight > 1000
            || !(-200.0..=500.0).contains(&l.tracking)
            || !(l.leading == 0. || (0.4..=5.0).contains(&l.leading))
            || !(-36000.0..=36000.0).contains(&l.rotation)
            || !(0.0..=100.0).contains(&l.opacity)
            || l.radius.is_some_and(|r| !(0.0..=4096.0).contains(&r))
            || l.stroke.as_ref().is_some_and(|s| !color(s))
            || (!matches!(l.kind.as_str(), "image" | "vector") && l.text.len() > 512)
        {
            return Err("Invalid layer, position or colour.".into());
        }
        let vector = (l.kind == "vector")
            .then(|| vector::render(l))
            .transpose()?;
        if l.hidden {
            continue;
        }
        let (x, y, w, h, fill) = (l.x, l.y, l.w, l.h, &l.fill);

        // Rotations use the same centre as the editor handle. Omit the new
        // attributes at default values to preserve 0.1 SVG checksums.
        write!(
            out,
            r#"<g data-layer="{}" transform="translate({x} {y})"#,
            l.id
        )
        .unwrap();
        if l.rotation != 0. {
            write!(out, " rotate({} {} {})", l.rotation, w / 2., h / 2.).unwrap();
        }
        if l.opacity != opaque() {
            write!(out, r#"" opacity="{}"#, l.opacity / 100.).unwrap();
        }
        write!(out, r#"" fill="{fill}">"#).unwrap();
        let stroke = l
            .stroke
            .as_ref()
            .map(|s| format!(r#" stroke="{s}" stroke-width="4""#))
            .unwrap_or_default();
        if matches!(l.kind.as_str(), "rect" | "button") {
            write!(out, r#"<rect width="{w}" height="{h}""#).unwrap();
            if let Some(r) = l.radius {
                write!(out, r#" rx="{}""#, r.min(w.min(h) / 2.)).unwrap();
            } else if l.kind == "button" {
                write!(out, r#" rx="{}""#, h / 2.).unwrap();
            }
            write!(out, "{stroke}/>").unwrap();
        }
        match l.kind.as_str(){
            "text" | "button" => {
                let button = l.kind == "button";
                let ok = if emit {
                    if let Some(compact) = compact.as_deref_mut() {
                        outline::typeset_compact(&mut out.svg,l,if button {PAPER} else {fill},button,compact)?
                    } else {
                        outline::typeset(&mut out.svg,l,if button {PAPER} else {fill},button)?
                    }
                } else {
                    outline::validate(l)?;
                    true
                };
                overflow|= !ok || x<0. || y<0. || x+w>width as f32+0.01 || y+h>height as f32+0.01;
            }
            "rect"=>{},
            "ellipse"=>write!(out,r#"<ellipse cx="{0}" cy="{1}" rx="{0}" ry="{1}"{stroke}/>"#,w/2.,h/2.).unwrap(),
            "art"=>{
                if !matches!(l.text.as_str(),"cup"|"cold"|"bake"|"fruit"|"pastry"|"pie"|"cookie"|"cake"|"bao"|"toast"|"kopi"|"breakfast"|"carton") {
                    return Err("Unknown illustration.".into())
                }
                write!(out,r#"<g transform="scale({} {})">{}</g>"#,w/600.,h/420.,art::draw(&l.text,fill,&s.accent,PAPER)).unwrap()
            }
            "motif" => write!(out,r#"<g transform="scale({} {})">{}</g>"#,w/100.,h/100.,motif::draw(&l.text)?).unwrap(),
            "icon" => write!(out,r#"<g transform="scale({} {})">{}</g>"#,w/256.,h/256.,symbols::draw(&l.text,fill)?).unwrap(),
            "checks"=>for k in 0..40 {
                write!(out,r#"<rect x="{}" y="{}" width="{}" height="{}"/>"#,k as f32*w/40.,(k%2) as f32*h/2.,w/40.,h/2.).unwrap()
            },
            "vector"=>out.push_str(vector.as_deref().ok_or("Invalid vector.")?),
            "image" if photo(&l.text)=>write!(out,r#"<image width="{w}" height="{h}" preserveAspectRatio="xMidYMid meet" xlink:href="{}"/>"#,l.text).unwrap(),
            _=>return Err("Unknown layer or invalid image. Use an embedded PNG up to 3 MB.".into())
        }
        out.push_str("</g>");
        if s.layers.len() > 100 && out.svg.len() - body_start > 32 * 1024 * 1024 {
            return Err("Rendered artwork is too large.".into());
        }
    }
    if !emit {
        if let Some(effect) = &s.dither {
            effect.wrap("", width, height)?;
        }
        return Ok(String::new());
    }
    if let Some(compact) = compact {
        compact.append_defs(&mut out.svg);
    }
    let out = out.svg;
    let art = match &s.dither {
        Some(effect) => effect.wrap(&out, width, height)?,
        None => out,
    };
    let mut svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{width}" height="{height}" viewBox="0 0 {width} {height}" data-sku="{}" data-size="{}" data-lang="{}" data-name="{}" data-price="{}" data-cta="{}" data-overflow="{overflow}">"#,
        s.sku,
        s.size,
        s.lang,
        esc(&s.name),
        s.price,
        esc(&s.cta)
    );
    svg.reserve(art.len() + "</svg>".len());
    svg.push_str(&art);
    svg.push_str("</svg>");
    Ok(svg)
}

// The WebAssembly boundary owns input/output slices. No network or JS runtime required.
#[cfg(any(test, target_arch = "wasm32"))]
mod hit;
#[cfg(any(test, target_arch = "wasm32"))]
mod tidy;
#[cfg(target_arch = "wasm32")]
mod web {
    use super::*;
    #[derive(Deserialize)]
    #[serde(tag = "op", rename_all = "lowercase")]
    enum Request {
        Taste {
            scene: taste::Board,
            #[serde(default)]
            incremental: bool,
        },
        Grid {
            rects: Vec<[f32; 4]>,
            key: Option<usize>,
        },
        Brand {
            #[serde(flatten)]
            input: serde_json::Value,
        },
        Bulk {
            #[serde(flatten)]
            value: serde_json::Value,
        },
        Vector {
            input: String,
        },
        Csv {
            input: String,
        },
        Make {
            product: Product,
            lang: String,
            size: String,
        },
        FlowFit {
            size: String,
            frame: [f64; 4],
        },
        Resize {
            from: String,
            to: String,
            method: resize::Method,
            items: Vec<resize::Item>,
        },
        Render {
            scene: Scene,
        },
        #[cfg(feature = "site-layout")]
        Site {
            input: site::Page,
        },
    }
    fn dispatch(input: &[u8]) -> Result<serde_json::Value, String> {
        let req: Request = serde_json::from_slice(input)
            .map_err(|_| "Invalid file. Choose a Lukis project or design.")?;
        Ok(match req {
            Request::Taste { scene, incremental } => {
                serde_json::json!(taste::live(scene, incremental)?)
            }
            Request::Grid { rects, key } => serde_json::json!(tidy::grid(rects, key)),
            Request::Brand { input } => {
                if input["action"] == "renderPreview" && input["v"] == 2 {
                    let scene: Scene = serde_json::from_value(input["scene"].clone())
                        .map_err(|_| "Invalid Lukis document or colour.")?;
                    serde_json::Value::String(render_preview(&scene)?)
                } else if input["action"] == "logo" && input["v"] == 2 {
                    brand_logo::request(&input)?
                } else {
                    brand::request(&input)?
                }
            }
            Request::Bulk { value } => bulk::handle(value)?,
            Request::Vector { input } => serde_json::Value::String(vector::import(&input)?),
            Request::Csv { input } => serde_json::json!(load_csv(&input)?),
            Request::Make {
                product,
                lang,
                size,
            } => {
                product_ok(&product)?;
                if height(&size) == 0 || !matches!(lang.as_str(), "ms" | "en") {
                    return Err("Invalid format".into());
                }
                serde_json::json!(make_scene(&product, &lang, &size))
            }
            Request::FlowFit { size, frame } => serde_json::json!(resize::fit_flow(&size, frame)?),
            Request::Resize {
                from,
                to,
                method,
                items,
            } => {
                serde_json::json!(resize::plan(&from, &to, method, &items)?)
            }
            Request::Render { scene } => serde_json::Value::String(render(&scene)?),
            #[cfg(feature = "site-layout")]
            Request::Site { input } => serde_json::json!(site::layout(&input)?),
        })
    }
    #[no_mangle]
    pub extern "C" fn layer_limit() -> usize {
        super::MAX_LAYERS
    }
    // Expose the same immutable table used by the renderer. The browser
    // takes a fresh memory view only when the user first browses icons.
    const ICONS: &str = include_str!("../assets/icons.json");
    #[no_mangle]
    pub extern "C" fn icons_ptr() -> *const u8 {
        ICONS.as_ptr()
    }
    #[no_mangle]
    pub extern "C" fn icons_len() -> usize {
        ICONS.len()
    }
    // Reuse the bundled renderer faces instead of embedding a second copy in HTML.
    #[cfg(feature = "site-layout")]
    #[no_mangle]
    pub extern "C" fn site_font(face: u8, length: bool) -> usize {
        let bytes: &[u8] = match face {
            1 => include_bytes!("../fonts/Anton.ttf"),
            2 => include_bytes!("../fonts/PlayfairDisplay.ttf"),
            3 => include_bytes!("../fonts/JetBrainsMono.ttf"),
            _ => return 0,
        };
        if length {
            bytes.len()
        } else {
            bytes.as_ptr() as usize
        }
    }
    // Full editor themes read a bundled typeface without a second copy.
    #[no_mangle]
    pub extern "C" fn face_ptr(id: u32) -> *const u8 {
        crate::outline::interface_face(id).as_ptr()
    }
    #[no_mangle]
    pub extern "C" fn face_len(id: u32) -> usize {
        crate::outline::interface_face(id).len()
    }
    // One synchronous call at a time. The caller borrows each buffer until the next call.
    thread_local! {
      static INPUT: std::cell::RefCell<Vec<u8>> = const {std::cell::RefCell::new(Vec::new())};
      static OUTPUT: std::cell::RefCell<Vec<u8>> = const {std::cell::RefCell::new(Vec::new())};
    }
    #[no_mangle]
    pub extern "C" fn allocate(n: usize) -> *mut u8 {
        INPUT.with(|v| {
            let mut buf = v.borrow_mut();
            buf.resize(n, 0);
            buf.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn output_len() -> usize {
        OUTPUT.with(|v| v.borrow().len())
    }
    #[no_mangle]
    pub extern "C" fn refine_mask(w: usize, h: usize) -> *const u8 {
        INPUT.with(|input| {
            OUTPUT.with(|output| {
                let mut buf = output.borrow_mut();
                cutout::refine(&input.borrow(), w, h, &mut buf);
                buf.as_ptr()
            })
        })
    }
    #[no_mangle]
    pub extern "C" fn request() -> *const u8 {
        let result = INPUT.with(|v| dispatch(&v.borrow()));
        OUTPUT.with(|v| {
            let mut buf = v.borrow_mut();
            buf.clear();
            serde_json::to_writer(&mut *buf, &result).unwrap();
            buf.as_ptr()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const DATA: &str = include_str!("../fixtures/products.csv");
    #[test]
    fn svg_assembly_preserves_background_metadata_and_dither() {
        let mut s = make_scene(&load_csv(DATA).unwrap()[0], "en", "portrait");
        s.sku = "TEST".into();
        s.name = "A & B <C> \"D\"".into();
        s.cta = "Go > now".into();
        s.price = "1.00".into();
        s.bg = "#123456".into();
        s.layers.clear();
        let header = r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1350" viewBox="0 0 1080 1350" data-sku="TEST" data-size="portrait" data-lang="en" data-name="A &amp; B &lt;C&gt; &quot;D&quot;" data-price="1.00" data-cta="Go &gt; now" data-overflow="false">"#;
        let background = r##"<rect width="1080" height="1350" fill="#123456"/>"##;
        assert_eq!(render(&s).unwrap(), format!("{header}{background}</svg>"));
        s.layers.push(layer(
            "box",
            "rect",
            "",
            [1., 2., 3., 4.],
            "#abcdef",
            "sans",
            "left",
            0.,
        ));
        let body = r##"<g data-layer="box" transform="translate(1 2)" fill="#abcdef"><rect width="3" height="4"/></g>"##;
        assert_eq!(
            render(&s).unwrap(),
            format!("{header}{background}{body}</svg>")
        );
        for mode in [
            dither::Mode::Colour,
            dither::Mode::Mono,
            dither::Mode::Duotone,
        ] {
            s.dither = Some(dither::Dither {
                mode,
                cell: 6,
                amount: 50,
                ink: "#10372e".into(),
                paper: "#ffdb8f".into(),
            });
            let art = s
                .dither
                .as_ref()
                .unwrap()
                .wrap(&format!("{background}{body}"), 1080, 1350)
                .unwrap();
            assert_eq!(render(&s).unwrap(), format!("{header}{art}</svg>"));
        }
        s.dither = None;
        s.layers[0].hidden = true;
        assert_eq!(render(&s).unwrap(), format!("{header}{background}</svg>"));
    }
    #[cfg(not(feature = "perf-boards"))]
    #[test]
    fn production_layer_limit() {
        let mut s = make_scene(&load_csv(DATA).unwrap()[0], "en", "portrait");
        let mut a = s.layers[0].clone();
        a.kind = "rect".into();
        s.layers.clear();
        for i in 0..100 {
            a.id = format!("L{i}");
            s.layers.push(a.clone());
        }
        assert!(render(&s).is_ok());
        a.id = "L100".into();
        s.layers.push(a);
        assert!(render(&s).is_err());
    }
    #[test]
    fn all_variants_fit() {
        let products = load_csv(DATA).unwrap();
        assert_eq!(products.len(), 30);
        for p in products {
            for lang in ["en", "ms"] {
                for size in ["square", "portrait", "story"] {
                    let s = make_scene(&p, lang, size);
                    let svg = render(&s).unwrap();
                    assert!(
                        svg.contains("data-overflow=\"false\""),
                        "{} {} {}",
                        p.sku,
                        lang,
                        size
                    );
                    assert!(!svg.contains("<text"));
                    let read: Scene =
                        serde_json::from_str(&serde_json::to_string(&s).unwrap()).unwrap();
                    assert_eq!(render(&read).unwrap(), svg);
                }
            }
        }
    }
    #[test]
    fn compact_preview_does_not_change_ordinary_rendering() {
        let p = &load_csv(DATA).unwrap()[0];
        let mut scene = make_scene(p, "en", "portrait");
        let original = render(&scene).unwrap();
        let compact = render_preview(&scene).unwrap();
        assert!(compact.contains("<defs><path id=\"lkGlyph0\""));
        assert!(compact.contains("xlink:href=\"#lkGlyph0\""));
        assert!(compact.len() < original.len());
        assert_eq!(render_preview(&scene).unwrap(), compact);
        assert_eq!(render(&scene).unwrap(), original);
        scene.layers.iter_mut().for_each(|l| l.hidden = true);
        assert_eq!(render_preview(&scene).unwrap(), render(&scene).unwrap());
        scene.bg = "invalid".into();
        assert_eq!(render_preview(&scene), render(&scene));
    }

    #[test]
    fn rejects_ambiguous_data() {
        for bad in ["", "-2", "12.999", "RM 1", "NaN"] {
            assert!(load_csv(&DATA.replace("12.90", bad)).is_err())
        }
        assert!(load_csv(&DATA.replace("K02", "k01")).is_err());
        assert!(load_csv(&DATA.replace("K02", "../")).is_err())
    }
    #[test]
    fn inert_inputs() {
        let p = &load_csv(DATA).unwrap()[0];
        let mut s = make_scene(p, "en", "portrait");
        s.name = "a\" onload=\"".into();
        assert!(!render(&s).unwrap().contains(" onload=\""));
        s.layers[0].fill = "url(http://example.org)".into();
        assert!(render(&s).is_err());
    }
    #[test]
    fn layout_warnings() {
        let p = &load_csv(DATA).unwrap()[0];
        let mut s = make_scene(p, "en", "portrait");
        s.layers[2].text = "ABCDEFGH".repeat(55);
        assert!(render(&s).unwrap().contains("data-overflow=\"true\""));
    }
}

#[cfg(test)]
mod studio_tests {
    use super::*;
    fn sample() -> Scene {
        let mut s = make_scene(
            &load_csv(include_str!("../fixtures/products.csv")).unwrap()[0],
            "en",
            "square",
        );
        s.layers = vec![layer(
            "hero",
            "text",
            "Kuala Lumpur\nKopi Club",
            [40., 20., 1000., 620.],
            INK,
            "serif",
            "center",
            110.,
        )];
        s
    }
    #[test]
    fn legacy_scene_loads_without_style_fields() {
        let s = sample();
        let mut val = serde_json::to_value(&s).unwrap();
        let first = val["layers"][0].as_object_mut().unwrap();
        for k in [
            "weight",
            "italic",
            "tracking",
            "leading",
            "underline",
            "rotation",
            "opacity",
        ] {
            first.remove(k);
        }
        let restored: Scene = serde_json::from_value(val).unwrap();
        assert_eq!(render(&restored), render(&s));
        assert_eq!(restored.layers[0].opacity, 100.);
    }
    #[test]
    fn styled_outlines_and_explicit_lines() {
        assert_eq!(outline::TYPEFACES.len(), 18);
        for face in outline::TYPEFACES.iter().map(|t| t.id) {
            let mut s = sample();
            s.layers[0].font = face.into();
            let base = render(&s).unwrap();
            let l = &mut s.layers[0];
            l.italic = true;
            l.underline = true;
            l.weight = 750;
            l.tracking = 3.5;
            l.leading = 1.32;
            l.rotation = -15.;
            l.opacity = 62.5;
            let styled = render(&s).unwrap();
            assert_ne!(base, styled);
            assert!(styled.contains(r#"rotate(-15 500 310)" opacity="0.625""#));
            assert!(styled.contains(r#"data-overflow="false""#));
            // Wide faces such as Monoton wrap the first line, so count rows.
            let rows = styled.matches(" scale(").count();
            assert!(rows >= 2, "{face}");
            assert_eq!(
                styled.matches("<rect").count(),
                rows + 1,
                "{face}: one underline per row and one background"
            );
            assert!(!styled.contains("<text"));
            #[cfg(not(target_arch = "wasm32"))]
            resvg::usvg::Tree::from_str(&styled, &resvg::usvg::Options::default()).unwrap();
        }
    }
    #[test]
    fn axes_and_spacing_are_not_cosmetic_metadata() {
        for face in [
            "sans",
            "mono",
            "serif",
            "geometric",
            "rounded",
            "inscription",
            "tech",
        ] {
            let mut s = sample();
            s.layers[0].font = face.into();
            let a = render(&s).unwrap();
            s.layers[0].weight = 400;
            let b = render(&s).unwrap();
            s.layers[0].tracking = 7.;
            let c = render(&s).unwrap();
            s.layers[0].leading = 1.7;
            let d = render(&s).unwrap();
            assert!(a != b && b != c && c != d);
        }
    }
    #[test]
    fn rejects_untrusted_style_and_motif_data() {
        let mut s = sample();
        s.layers[0].opacity = 100.1;
        assert!(render(&s).is_err());
        s.layers[0].opacity = 32.;
        s.layers[0].rotation = f32::NAN;
        assert!(render(&s).is_err());
        s.layers[0].rotation = 45.;
        s.layers[0].kind = "motif".into();
        for m in ["burst", "spark", "flower", "arch", "grid", "wave"] {
            s.layers[0].text = m.into();
            let svg = render(&s).unwrap();
            assert!(svg.contains("scale(10 6.2)"));
            #[cfg(not(target_arch = "wasm32"))]
            resvg::usvg::Tree::from_str(&svg, &resvg::usvg::Options::default()).unwrap();
        }
        s.layers[0].text = "<script/>".into();
        assert!(render(&s).is_err());
    }
}
