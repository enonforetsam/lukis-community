use crate::{Layer, Product, Scene};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeSet;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request {
    v: u8,
    scene: Value,
    product: Option<Product>,
    previous: Option<Product>,
    original_scene: Option<Value>,
}

fn expected(product: &Product, lang: &str, id: &str) -> String {
    match id {
        "title" if lang == "ms" => product.name_ms.clone(),
        "title" => product.name_en.clone(),
        "price" => format!("RM {}", product.price_myr),
        _ if lang == "ms" => product.cta_ms.clone(),
        _ => product.cta_en.clone(),
    }
}

fn fault(issues: &mut Vec<Value>, layer: &str, code: &str, repair: &str, repair_ms: &str) {
    issues.push(
        json!({"layer":layer,"code":code,"severity":"error","repair":repair,"repair_ms":repair_ms}),
    );
}

fn locked(raw: &Value, id: &str) -> Result<bool, String> {
    let mut result = false;
    for layer in raw["layers"].as_array().ok_or("Invalid scene layers.")? {
        if layer["id"] == id {
            for key in ["locked", "lock"] {
                if let Some(value) = layer.get(key) {
                    result |= value.as_bool().ok_or("Layer lock must be true or false.")?;
                }
            }
        }
    }
    Ok(result)
}

fn validate(scene: &Scene) -> Result<(), String> {
    if scene.version != 1
        || !crate::sku_ok(&scene.sku)
        || !matches!(scene.lang.as_str(), "en" | "ms")
        || crate::height(&scene.size) == 0
        || scene.layers.len() > 100
        || !crate::color(&scene.bg)
        || !crate::color(&scene.accent)
    {
        return Err("Invalid bulk scene version, code, locale, size or layer count.".into());
    }
    for layer in &scene.layers {
        if !crate::sku_ok(&layer.id)
            || !crate::color(&layer.fill)
            || ![layer.x, layer.y, layer.w, layer.h, layer.px]
                .iter()
                .all(|v| v.is_finite() && v.abs() <= 8192.)
            || layer.w < 1.
            || layer.h < 1.
            || !(0. ..=1600.).contains(&layer.px)
            || layer.weight > 1000
            || !(-200. ..=500.).contains(&layer.tracking)
            || !(layer.leading == 0. || (0.4..=5.).contains(&layer.leading))
            || !(-36000. ..=36000.).contains(&layer.rotation)
            || !(0. ..=100.).contains(&layer.opacity)
            || (!matches!(layer.kind.as_str(), "image" | "vector") && layer.text.len() > 512)
        {
            return Err("Invalid bulk scene layer or geometry.".into());
        }
    }
    Ok(())
}

fn bounds(layer: &Layer, rect: [f32; 4]) -> [f32; 4] {
    let [x, y, w, h] = rect;
    let (cx, cy) = (layer.w / 2., layer.h / 2.);
    let (sin, cos) = layer.rotation.rem_euclid(360.).to_radians().sin_cos();
    let (mut left, mut top, mut right, mut bottom) = (
        f32::INFINITY,
        f32::INFINITY,
        f32::NEG_INFINITY,
        f32::NEG_INFINITY,
    );
    for (x, y) in [(x, y), (x + w, y), (x + w, y + h), (x, y + h)] {
        let rx = layer.x + cx + (x - cx) * cos - (y - cy) * sin;
        let ry = layer.y + cy + (x - cx) * sin + (y - cy) * cos;
        left = left.min(rx);
        top = top.min(ry);
        right = right.max(rx);
        bottom = bottom.max(ry);
    }
    [left, top, right, bottom]
}

fn intersects(a: [f32; 4], b: [f32; 4]) -> bool {
    a[0] < b[2] - 0.01 && a[2] > b[0] + 0.01 && a[1] < b[3] - 0.01 && a[3] > b[1] + 0.01
}

fn contains(a: [f32; 4], b: [f32; 4]) -> bool {
    a[0] <= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] >= b[3]
}

pub(super) fn handle(value: Value) -> Result<Value, String> {
    let req: Request = serde_json::from_value(value.clone())
        .map_err(|e| format!("Invalid bulk fit request: {e}"))?;
    if req.v != 1 {
        return Err("Unsupported bulk fit version.".into());
    }
    let scene: Scene = serde_json::from_value(req.scene.clone())
        .map_err(|e| format!("Invalid bulk scene: {e}"))?;
    validate(&scene)?;
    for p in [&req.product, &req.previous].into_iter().flatten() {
        crate::product_ok(p)?;
        if !p.sku.eq_ignore_ascii_case(&scene.sku) {
            return Err("Product and scene codes must match.".into());
        }
    }
    let original: Option<Scene> = req
        .original_scene
        .as_ref()
        .map(|s| serde_json::from_value(s.clone()))
        .transpose()
        .map_err(|e| format!("Invalid original scene: {e}"))?;
    if let Some(original) = &original {
        validate(original)?;
        if original.sku != scene.sku || original.lang != scene.lang || original.size != scene.size {
            return Err("Original scene must identify the same design.".into());
        }
    }
    let fallback = Product {
        sku: scene.sku.clone(),
        name_en: scene.name.clone(),
        name_ms: scene.name.clone(),
        price_myr: scene.price.clone(),
        cta_en: scene.cta.clone(),
        cta_ms: scene.cta.clone(),
    };
    let product = req.product.as_ref().unwrap_or(&fallback);
    crate::product_ok(product)?;
    let key = format!("{}-{}-{}", scene.sku, scene.lang, scene.size);
    let mut issues = Vec::new();
    let mut measurements = Vec::new();
    let mut smallest: Option<f32> = None;
    let mut unknown = false;
    let mut ids = BTreeSet::new();
    for layer in &scene.layers {
        if !ids.insert(&layer.id) {
            fault(
                &mut issues,
                &layer.id,
                "duplicate_layer",
                "Give each layer a unique ID.",
                "Berikan ID unik kepada setiap lapisan.",
            );
        }
        locked(&req.scene, &layer.id)?;
    }
    for id in ["title", "price", "cta"] {
        let Some((index, layer)) = scene.layers.iter().enumerate().find(|(_, l)| l.id == id) else {
            fault(
                &mut issues,
                id,
                "missing_layer",
                "Restore the product name, price or button text that is missing.",
                "Pulihkan nama produk, harga atau teks butang yang hilang.",
            );
            continue;
        };
        let want = expected(product, &scene.lang, id);
        let changed = req
            .previous
            .as_ref()
            .is_some_and(|previous| expected(previous, &scene.lang, id) != want);
        if layer.text != want {
            fault(
                &mut issues,
                id,
                "detached",
                "Restore this layer's text from the product before applying.",
                "Pulihkan teks lapisan ini daripada produk sebelum menggunakan perubahan.",
            );
        }
        if changed {
            let is_locked = locked(req.original_scene.as_ref().unwrap_or(&req.scene), id)?;
            if is_locked {
                fault(
                    &mut issues,
                    id,
                    "locked",
                    "Unlock this text in the design before applying the change.",
                    "Buka kunci teks ini dalam reka bentuk sebelum menggunakan perubahan.",
                );
            }
        }
        // Catalogue sync replaces all three linked strings even when only one field changed.
        if let (Some(original), Some(previous)) = (&original, &req.previous) {
            let old = expected(previous, &scene.lang, id);
            if !original.layers.iter().any(|l| l.id == id && l.text == old) {
                fault(&mut issues, id, "detached_previous", "Set this text back to the product’s current wording before applying the update.", "Kembalikan teks ini kepada teks produk semasa sebelum menggunakan kemas kini.");
            }
        }
        if !matches!(layer.kind.as_str(), "text" | "button") {
            fault(
                &mut issues,
                id,
                "invalid_kind",
                "Restore this field as editable text.",
                "Pulihkan medan ini sebagai teks yang boleh disunting.",
            );
            continue;
        }
        if layer.hidden {
            fault(
                &mut issues,
                id,
                "hidden",
                "Show this required field.",
                "Paparkan medan yang diperlukan ini.",
            );
        }
        if layer.opacity == 0. {
            fault(
                &mut issues,
                id,
                "invisible",
                "Increase this required field's opacity.",
                "Tingkatkan kelegapan medan yang diperlukan ini.",
            );
        }
        let box_bounds = bounds(layer, [0., 0., layer.w, layer.h]);
        let page = [0., 0., 1080., crate::height(&scene.size) as f32];
        if box_bounds[0] < -0.01
            || box_bounds[1] < -0.01
            || box_bounds[2] > page[2] + 0.01
            || box_bounds[3] > page[3] + 0.01
        {
            fault(
                &mut issues,
                id,
                "clipped",
                "Move the whole field inside the design, including its rotated corners.",
                "Alihkan seluruh medan ke dalam reka bentuk, termasuk sudut yang diputar.",
            );
        }
        let metrics = match crate::outline::measure_bulk(layer, layer.kind == "button") {
            Ok(metrics) => metrics,
            Err(error) => {
                fault(
                    &mut issues,
                    id,
                    "unsupported_glyph",
                    "Choose a font supporting every character in this field.",
                    "Pilih fon yang menyokong setiap aksara dalam medan ini.",
                );
                issues.last_mut().unwrap()["detail"] = json!(error);
                continue;
            }
        };
        smallest = Some(smallest.map_or(metrics.fitted_px, |v| v.min(metrics.fitted_px)));
        if !metrics.fits {
            fault(
                &mut issues,
                id,
                "text_fit",
                "Enlarge the text box or shorten the text to keep it readable.",
                "Besarkan kotak teks atau pendekkan teks agar mudah dibaca.",
            );
        }
        let text_bounds = bounds(layer, metrics.bounds);
        for upper in scene
            .layers
            .iter()
            .skip(index + 1)
            .filter(|l| !l.hidden && l.opacity > 0.)
        {
            let upper_bounds = bounds(upper, [0., 0., upper.w, upper.h]);
            if !intersects(text_bounds, upper_bounds) {
                continue;
            }
            if upper.kind == "rect"
                && upper.opacity == 100.
                && upper.rotation.rem_euclid(180.) == 0.
                && contains(upper_bounds, box_bounds)
            {
                fault(
                    &mut issues,
                    id,
                    "covered",
                    "Move the covering rectangle behind this field.",
                    "Alihkan segi empat tepat yang menutupi medan ini ke belakangnya.",
                );
            } else {
                unknown = true;
                fault(
                    &mut issues,
                    id,
                    "occlusion_unknown",
                    "Check this overlap in the full preview before continuing.",
                    "Semak pertindihan ini dalam pratonton penuh sebelum meneruskan.",
                );
                issues.last_mut().unwrap()["severity"] = json!("warning");
            }
            issues.last_mut().unwrap()["coveringLayer"] = json!(upper.id);
        }
        measurements.push(json!({"layer":id,"changed":changed,"requestedPx":layer.px,"fittedPx":metrics.fitted_px,"minimumPx":metrics.minimum_px,"fits":metrics.fits,"lines":metrics.lines,"bounds":text_bounds,"boxBounds":box_bounds,"rotation":layer.rotation}));
    }
    let ready = !issues.iter().any(|issue| issue["severity"] == "error");
    Ok(
        json!({"v":1,"action":"fit","key":key,"issues":issues,"metrics":measurements,
        "smallestPx":smallest,"minimumPolicy":"min(requestedPx,26), tolerance 0.05px",
        "canApply":ready && !unknown,"fits":ready,"occlusionUnknown":unknown,"requiresRender":unknown,
        "originalChecked":original.is_some(),"digest":super::digest(&value)}),
    )
}
