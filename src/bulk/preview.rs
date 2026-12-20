use crate::{Layer, Product, Scene};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::BTreeSet, fmt::Write};

#[derive(Deserialize)]
struct Request {
    v: u8,
    scene: Scene,
    layers: Vec<String>,
    product: Option<Product>,
}

fn clipped_text(layer: &Layer, clip: &str) -> Result<(String, bool), String> {
    let mut layout = layer.clone();
    layout.px = layer.px.min(26.).max(1.);
    layout.w = 1_048_576.;
    layout.h = 65_536.;
    layout.align = "left".into();
    let mut unsupported = false;
    if crate::outline::measure_bulk(&layout, false).is_err() {
        let mut probe = layout.clone();
        probe.text = "?".into();
        crate::outline::measure_bulk(&probe, false)?;
        let mut text = String::new();
        for ch in layout.text.chars() {
            probe.text = ch.to_string();
            if ch.is_whitespace() || crate::outline::measure_bulk(&probe, false).is_ok() {
                text.push(ch);
            } else {
                text.push('?');
                unsupported = true;
            }
        }
        layout.text = text;
    }
    let metrics = crate::outline::measure_bulk(&layout, false)?;
    let fill = if layer.kind == "button" {
        crate::PAPER
    } else {
        &layer.fill
    };
    let mut outlines = String::new();
    crate::outline::typeset(&mut outlines, &layout, fill, false)?;
    let [left, top, width, height] = metrics.bounds;
    let x = match layer.align.as_str() {
        "left" => -left,
        "right" => layer.w - width - left,
        _ => (layer.w - width) / 2. - left,
    };
    let y = (layer.h - height) / 2. - top;
    let (w, h) = (layer.w, layer.h);
    let mut svg = String::new();
    write!(svg, r#"<defs><clipPath id="{clip}" clipPathUnits="userSpaceOnUse"><rect width="{w}" height="{h}"/></clipPath></defs><g data-preview-overflow="true" clip-path="url(#{clip})"><g transform="translate({x} {y})">{outlines}</g></g>"#).unwrap();
    Ok((svg, unsupported))
}

fn frame(layer: &Layer) -> String {
    let (x, y, w, h) = (layer.x, layer.y, layer.w, layer.h);
    let stroke = 4f32.min(w).min(h);
    let inset = stroke / 2.;
    format!(
        r##"<g data-preview-frame="{}" transform="translate({x} {y}) rotate({} {} {})"><rect x="{inset}" y="{inset}" width="{}" height="{}" fill="none" stroke="#AC233B" stroke-width="{stroke}"/></g>"##,
        layer.id,
        layer.rotation,
        w / 2.,
        h / 2.,
        w - stroke,
        h - stroke
    )
}

pub(super) fn handle(value: Value) -> Result<Value, String> {
    let req: Request = serde_json::from_value(value)
        .map_err(|e| format!("Invalid overflow preview request: {e}"))?;
    if req.v != 1 {
        return Err("Unsupported overflow preview version.".into());
    }
    if req.layers.len() > 3 {
        return Err("Preview at most three product text fields.".into());
    }
    let mut ids = BTreeSet::new();
    for id in &req.layers {
        if !matches!(id.as_str(), "title" | "price" | "cta") || !ids.insert(id.as_str()) {
            return Err("Choose unique title, price or cta fields.".into());
        }
    }
    if let Some(product) = &req.product {
        crate::product_ok(product)?;
        if !product.sku.eq_ignore_ascii_case(&req.scene.sku) {
            return Err("Product and preview scene codes must match.".into());
        }
    }
    let mut base = req.scene.clone();
    for id in &req.layers {
        let layer = base
            .layers
            .iter_mut()
            .find(|layer| &layer.id == id)
            .ok_or("Preview text field is missing.")?;
        if !matches!(layer.kind.as_str(), "text" | "button") || layer.text.len() > 512 {
            return Err(
                "Preview fields must be text or buttons with at most 512 UTF-8 bytes.".into(),
            );
        }
        layer.text.clear();
    }
    // Keep the renderer's original group, paint order and transforms; only its text is replaced.
    let mut svg = crate::render(&base)?;
    let token = super::digest(&req.scene);
    let mut unsupported = Vec::new();
    let mut frames = String::new();
    for layer in req
        .scene
        .layers
        .iter()
        .filter(|layer| ids.contains(layer.id.as_str()) && !layer.hidden)
    {
        let clip = format!("bulk-preview-{token}-{}", layer.id);
        let (replacement, missing) = clipped_text(layer, &clip)?;
        let marker = format!(r#"<g data-layer="{}" "#, layer.id);
        let start = svg.find(&marker).ok_or("Preview layer group is missing.")?;
        // Blanked text groups contain only the optional button rectangle, never nested groups.
        let end = start
            + svg[start..]
                .find("</g>")
                .ok_or("Preview layer group is incomplete.")?;
        svg.insert_str(end, &replacement);
        frames.push_str(&frame(layer));
        if missing {
            unsupported.push(layer.id.clone());
        }
    }
    // Diagnostic frames stay red above the artwork, including dither filters and covering layers.
    let end = svg.rfind("</svg>").ok_or("Preview SVG is incomplete.")?;
    svg.insert_str(end, &frames);
    Ok(json!({"svg":svg,"previewOnly":true,"layers":req.layers,"unsupportedLayers":unsupported}))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scene() -> Scene {
        crate::make_scene(
            &Product {
                sku: "K17".into(),
                name_en: "Tea".into(),
                name_ms: "Teh".into(),
                price_myr: "2.50".into(),
                cta_en: "Order now".into(),
                cta_ms: "Pesan sekarang".into(),
            },
            "en",
            "square",
        )
    }

    fn preview(scene: &Scene, layers: &[&str]) -> Value {
        handle(json!({"v":1,"scene":scene,"layers":layers})).unwrap()
    }

    #[test]
    fn overflow_button_has_clipped_outlines_and_frame_without_changing_export() {
        let mut scene = scene();
        let button = scene.layers.iter_mut().find(|l| l.id == "cta").unwrap();
        button.text = "W".repeat(240);
        button.w = 160.;
        button.h = 48.;
        let before = serde_json::to_string(&scene).unwrap();
        let export = crate::render(&scene).unwrap();
        let out = preview(&scene, &["cta"]);
        let svg = out["svg"].as_str().unwrap();
        assert_eq!(out["previewOnly"], true);
        assert!(svg.contains("clipPathUnits=\"userSpaceOnUse\""));
        assert!(svg.contains("<rect width=\"160\" height=\"48\"/>"));
        let start = svg.find("data-preview-overflow").unwrap();
        assert!(svg[start..].contains("<path "));
        assert!(svg.contains("stroke=\"#AC233B\""));
        assert!(!export.contains("data-preview-overflow"));
        assert_eq!(crate::render(&scene).unwrap(), export);
        assert_eq!(serde_json::to_string(&scene).unwrap(), before);
    }

    #[test]
    fn rotation_opacity_and_paint_order_stay_on_the_original_group() {
        let mut scene = scene();
        let title = scene.layers.iter_mut().find(|l| l.id == "title").unwrap();
        title.x = 123.;
        title.y = 234.;
        title.w = 200.;
        title.h = 80.;
        title.rotation = 37.;
        title.opacity = 65.;
        title.text = "Long title ".repeat(20);
        let svg = preview(&scene, &["title"])["svg"]
            .as_str()
            .unwrap()
            .to_owned();
        assert!(svg.contains("data-layer=\"title\" transform=\"translate(123 234) rotate(37 100 40)\" opacity=\"0.65\""));
        let title = svg.find("data-layer=\"title\"").unwrap();
        let next = svg[title + 1..]
            .find("data-layer=")
            .map(|i| title + 1 + i)
            .unwrap_or(svg.len());
        assert!(svg[title..next].contains("data-preview-overflow"));
        assert!(svg.contains(
            "data-preview-frame=\"title\" transform=\"translate(123 234) rotate(37 100 40)\""
        ));
    }

    #[test]
    fn unsupported_characters_preserve_supported_outlines_and_never_inject_markup() {
        let mut scene = scene();
        scene.name = "Tea <script>&\"".into();
        scene
            .layers
            .iter_mut()
            .find(|l| l.id == "title")
            .unwrap()
            .text = "Tea <script>&\"\u{10ffff}".into();
        let before = serde_json::to_string(&scene).unwrap();
        let out = preview(&scene, &["title"]);
        let svg = out["svg"].as_str().unwrap();
        assert_eq!(out["unsupportedLayers"], json!(["title"]));
        assert!(svg.contains("Tea &lt;script&gt;&amp;&quot;"));
        assert!(!svg.contains("<script>"));
        assert!(!svg.contains("<foreignObject"));
        assert!(!svg.contains("<text"));
        assert!(svg[svg.find("data-preview-overflow").unwrap()..].contains("<path "));
        assert_eq!(serde_json::to_string(&scene).unwrap(), before);
    }

    #[test]
    fn minimum_size_policy_and_supported_text_are_preserved() {
        let mut layer = scene().layers.into_iter().find(|l| l.id == "cta").unwrap();
        layer.text = "W".repeat(240);
        layer.w = 160.;
        for px in [18., 90.] {
            layer.px = px;
            let (svg, missing) = clipped_text(&layer, "preview-test").unwrap();
            assert!(!missing);
            assert_eq!(svg.matches("<path ").count(), 240);
            let mut expanded = layer.clone();
            expanded.w = 1_048_576.;
            expanded.h = 65_536.;
            expanded.px = px.min(26.);
            let metrics = crate::outline::measure_bulk(&expanded, false).unwrap();
            assert!((metrics.fitted_px - px.min(26.)).abs() < 0.05);
        }
    }

    #[test]
    fn empty_selection_matches_export_and_hidden_fields_stay_hidden() {
        let mut scene = scene();
        assert_eq!(preview(&scene, &[])["svg"], crate::render(&scene).unwrap());
        scene
            .layers
            .iter_mut()
            .find(|l| l.id == "cta")
            .unwrap()
            .hidden = true;
        assert_eq!(
            preview(&scene, &["cta"])["svg"],
            crate::render(&scene).unwrap()
        );
    }

    #[test]
    fn bounds_ids_kinds_and_versions_are_validated() {
        for layers in [
            json!(["title", "title"]),
            json!(["title", "price", "cta", "title"]),
            json!(["title\"/><script>"]),
            json!(["other"]),
        ] {
            assert!(handle(json!({"v":1,"scene":scene(),"layers":layers})).is_err());
        }
        assert!(handle(json!({"v":2,"scene":scene(),"layers":[]})).is_err());
        for (field, value) in [
            ("text", json!("W".repeat(513))),
            ("w", json!(9000)),
            ("rotation", json!(36001)),
            ("kind", json!("rect")),
            ("fill", json!("url(https://example.com)")),
        ] {
            let mut scene = serde_json::to_value(scene()).unwrap();
            let title = scene["layers"]
                .as_array_mut()
                .unwrap()
                .iter_mut()
                .find(|l| l["id"] == "title")
                .unwrap();
            title[field] = value;
            assert!(handle(json!({"v":1,"scene":scene,"layers":["title"]})).is_err());
        }
    }
}
