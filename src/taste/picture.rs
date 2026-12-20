use super::*;
use resvg::tiny_skia::{Pixmap, Transform};

pub(super) fn render(board: &Board, layer: &Layer, h: usize) -> Result<Pixmap, String> {
    let mut pixels = Pixmap::new(W as u32, h as u32).ok_or("Image size")?;
    // The editor accepts embedded PNG only. Decode directly so wasm doesn't
    // need resvg's GIF, JPEG and WebP codecs or a second copy of the data URL.
    if layer.kind == "image" {
        use base64::Engine;
        use resvg::tiny_skia::{FilterQuality, PixmapPaint};
        if !crate::photo(&layer.text) {
            return Err("Invalid embedded photo".into());
        }
        let data = base64::engine::general_purpose::STANDARD
            .decode(layer.text.split_once(',').unwrap().1)
            .map_err(|_| "Invalid PNG")?;
        let image = Pixmap::decode_png(&data).map_err(|_| "Invalid PNG")?;
        let scale = (layer.w / image.width() as f32).min(layer.h / image.height() as f32) / 4.;
        let (sin, cos) = layer.rotation.to_radians().sin_cos();
        let (x, y) = (image.width() as f32 / 2., image.height() as f32 / 2.);
        let transform = Transform::from_row(
            scale * cos,
            scale * sin,
            -scale * sin,
            scale * cos,
            (layer.x + layer.w / 2.) / 4. - scale * (x * cos - y * sin),
            (layer.y + layer.h / 2.) / 4. - scale * (y * cos + x * sin),
        );
        let paint = PixmapPaint {
            opacity: layer.opacity / 100.,
            quality: FilterQuality::Bilinear,
            ..Default::default()
        };
        pixels.draw_pixmap(0, 0, image.as_ref(), &paint, transform, None);
        return Ok(pixels);
    }
    let scene = crate::Scene {
        version: 1,
        sku: "proof".into(),
        lang: "en".into(),
        size: board.size.clone(),
        name: String::new(),
        price: "0.00".into(),
        cta: String::new(),
        bg: board.bg.clone(),
        accent: board.accent.clone().unwrap_or_else(|| board.bg.clone()),
        width: None,
        height: None,
        dither: None,
        layers: vec![layer.clone()],
    };
    let svg = crate::render(&scene)?;
    // Keep transparent holes: only the layer, not the page background, belongs to this mask.
    let start = svg.find("<g data-layer=").ok_or("Missing image layer")?;
    let svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="{}">{}"#,
        crate::height(&board.size),
        &svg[start..]
    );
    let mut opts = usvg::Options::default();
    opts.image_href_resolver.resolve_string = Box::new(|_, _| None);
    let tree = usvg::Tree::from_str(&svg, &opts).map_err(|_| "Invalid artwork")?;
    resvg::render(
        &tree,
        Transform::from_scale(0.25, 0.25),
        &mut pixels.as_mut(),
    );
    Ok(pixels)
}

pub(super) fn contrast(a: [u8; 3], b: [u8; 3]) -> f32 {
    let [r, g, b] = [0, 1, 2].map(|i| a[i] as f32 - b[i] as f32);
    ((0.213 * r + 0.715 * g + 0.072 * b).abs() + 0.36 * (r * r + g * g + b * b).sqrt()) / 255.
}

pub(super) fn blend(before: [u8; 3], color: [u8; 3], opacity: f32) -> [u8; 3] {
    if opacity >= 1. {
        return color;
    }
    [0, 1, 2].map(|k| (before[k] as f32 * (1. - opacity) + color[k] as f32 * opacity + 0.5) as u8)
}

// One attention owner per sample: faint overlays must not erase visible lettering.
pub(super) fn attribute(
    owner: &mut usize,
    energy: &mut f32,
    index: usize,
    power: f32,
    opacity: f32,
) {
    let remaining = *energy * (1. - opacity);
    if opacity >= 1. || power > remaining {
        *owner = index;
        *energy = power;
    } else {
        *energy = remaining;
    }
}

pub(super) fn paint(
    pixels: &Pixmap,
    index: usize,
    surface: &mut [[u8; 3]],
    canvas: &mut [usize],
    energy: &mut [f32],
    manual: &mut [bool],
    uncertain: bool,
) -> usize {
    let mut area = 0;
    for (i, p) in pixels.pixels().iter().enumerate() {
        if p.alpha() == 0 {
            continue;
        }
        let before = surface[i];
        let channels = [p.red(), p.green(), p.blue()];
        surface[i] = [0, 1, 2].map(|k| {
            channels[k] + ((before[k] as u16 * (255 - p.alpha()) as u16 + 127) / 255) as u8
        });
        attribute(
            &mut canvas[i],
            &mut energy[i],
            index,
            contrast(surface[i], before),
            p.alpha() as f32 / 255.,
        );
        manual[i] = uncertain || (p.alpha() < 255 && manual[i]);
        area += 1;
    }
    area
}
