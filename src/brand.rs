//! Read-only brand planning. Materialized scenes retain their existing format.
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, BTreeSet};

const TYPE_FIELDS: [&str; 7] = [
    "font",
    "px",
    "weight",
    "tracking",
    "leading",
    "italic",
    "underline",
];
const MALAY: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 éÉèÈêÊëËáÁàÀâÂäÄíÍìÌîÎïÏóÓòÒôÔöÖúÚùÙûÛüÜ";

pub fn request(input: &Value) -> Result<Value, String> {
    if input.get("v").is_some_and(|v| v != 2) {
        return Err("Unsupported brand version.".into());
    }
    match string(input, "action")? {
        "palette" => palette(input),
        "contrast" => contrast(input),
        "fonts" => fonts(input),
        "preview" => preview(input),
        "audit" => audit(input),
        _ => Err("Unknown brand action.".into()),
    }
}

fn string<'a>(v: &'a Value, key: &str) -> Result<&'a str, String> {
    v.get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| format!("Missing or invalid {key}."))
}

fn array<'a>(v: &'a Value, key: &str, max: usize) -> Result<&'a Vec<Value>, String> {
    let a = v
        .get(key)
        .and_then(Value::as_array)
        .ok_or_else(|| format!("Missing or invalid {key}."))?;
    if a.len() > max {
        return Err(format!("Too many {key}."));
    }
    Ok(a)
}

#[derive(Clone, Copy, Debug)]
struct Colour([f64; 3], f64);

fn colour(s: &str) -> Result<Colour, String> {
    if !matches!(s.len(), 7 | 9)
        || !s.starts_with('#')
        || !s.bytes().skip(1).all(|c| c.is_ascii_hexdigit())
    {
        return Err("Use a six- or eight-digit hex colour.".into());
    }
    let byte = |i| u8::from_str_radix(&s[i..i + 2], 16).unwrap() as f64 / 255.;
    Ok(Colour(
        [byte(1), byte(3), byte(5)],
        if s.len() == 9 { byte(7) } else { 1. },
    ))
}

fn over(fg: Colour, bg: Colour) -> Colour {
    let a = fg.1 + bg.1 * (1. - fg.1);
    if a == 0. {
        return Colour([0.; 3], 0.);
    }
    Colour(
        std::array::from_fn(|i| (fg.0[i] * fg.1 + bg.0[i] * bg.1 * (1. - fg.1)) / a),
        a,
    )
}

fn linear(x: f64) -> f64 {
    if x <= 0.04045 {
        x / 12.92
    } else {
        ((x + 0.055) / 1.055).powf(2.4)
    }
}

fn luminance(c: Colour) -> f64 {
    c.0.iter()
        .zip([0.2126, 0.7152, 0.0722])
        .map(|(&c, w)| linear(c) * w)
        .sum()
}

fn ratio(a: Colour, b: Colour) -> f64 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

fn opacity(v: &Value, key: &str) -> Result<f64, String> {
    let n = match v.get(key) {
        None => 100.,
        Some(v) => v.as_f64().ok_or("Invalid opacity.")?,
    };
    if !(0. ..=100.).contains(&n) {
        return Err("Opacity must be between 0 and 100.".into());
    }
    Ok(n / 100.)
}

fn contrast(v: &Value) -> Result<Value, String> {
    let required = if v["large"] == true { 3. } else { 4.5 };
    let unsupported = |reason| json!({"supported":false,"pass":false,"ratio":null,"required":required,"reason":reason});
    if v.get("backgroundKind").is_some_and(|kind| kind != "solid") {
        return Ok(unsupported("unsupportedBackground"));
    }
    let mut bg = colour(string(v, "background")?)?;
    bg.1 *= opacity(v, "backgroundOpacity")?;
    if bg.1 < 1. {
        let Some(base) = v.get("backdrop").and_then(Value::as_str) else {
            return Ok(unsupported("transparentBackground"));
        };
        let base = colour(base)?;
        if base.1 != 1. {
            return Ok(unsupported("transparentBackground"));
        }
        bg = over(bg, base);
    }
    let mut fg = colour(string(v, "foreground")?)?;
    fg.1 *= opacity(v, "opacity")?;
    let r = ratio(over(fg, bg), bg);
    Ok(
        json!({"supported":true,"pass":r >= required,"ratio":r,"required":required,"reason":if r >= required {"ok"} else {"lowContrast"}}),
    )
}

fn lab(c: Colour) -> [f64; 3] {
    let [r, g, b] = c.0.map(linear);
    let f = |x: f64| {
        if x > 216. / 24389. {
            x.cbrt()
        } else {
            x * (24389. / 27.) / 116. + 16. / 116.
        }
    };
    let x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
    let y = f(0.2126729 * r + 0.7151522 * g + 0.0721750 * b);
    let z = f((0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883);
    [116. * y - 16., 500. * (x - y), 200. * (y - z)]
}

fn distance(a: [f64; 3], b: [f64; 3]) -> f64 {
    a.iter().zip(b).map(|(a, b)| (a - b).powi(2)).sum()
}

fn hex(c: Colour) -> String {
    let [r, g, b] = c.0.map(|x| (x.clamp(0., 1.) * 255.).round() as u8);
    format!("#{r:02X}{g:02X}{b:02X}")
}

fn safest_ink(bg: Colour) -> Colour {
    let black = Colour([0.; 3], 1.);
    let white = Colour([1.; 3], 1.);
    if ratio(black, bg) >= ratio(white, bg) {
        black
    } else {
        white
    }
}

fn palette(v: &Value) -> Result<Value, String> {
    let dimension = |key: &str| {
        v[key]
            .as_u64()
            .filter(|n| (1..=256).contains(n))
            .ok_or("Use an image up to 256 × 256 pixels.")
    };
    let (w, h) = (dimension("width")?, dimension("height")?);
    let pixels = array(v, "pixels", 256 * 256 * 4)?;
    if pixels.len() != (w * h * 4) as usize {
        return Err("RGBA pixel count does not match dimensions.".into());
    }
    let mut bins = BTreeMap::<u16, ([f64; 3], usize)>::new();
    let mut sample_count = 0;
    for p in pixels.chunks_exact(4) {
        let mut bytes = [0u8; 4];
        for (i, value) in p.iter().enumerate() {
            bytes[i] = value
                .as_u64()
                .filter(|n| *n <= 255)
                .ok_or("RGBA values must be bytes.")? as u8;
        }
        if bytes[3] == 0 {
            continue;
        }
        sample_count += 1;
        let c = over(
            Colour(
                [bytes[0], bytes[1], bytes[2]].map(|n| n as f64 / 255.),
                bytes[3] as f64 / 255.,
            ),
            Colour([1.; 3], 1.),
        );
        let rgb = c.0.map(|n| (n * 255.).round() as u16);
        let key = ((rgb[0] >> 4) << 8) | ((rgb[1] >> 4) << 4) | (rgb[2] >> 4);
        let entry = bins.entry(key).or_insert(([0.; 3], 0));
        for i in 0..3 {
            entry.0[i] += c.0[i];
        }
        entry.1 += 1;
    }
    let points: Vec<_> = bins
        .values()
        .map(|(sum, n)| {
            let c = Colour(sum.map(|s| s / *n as f64), 1.);
            (c, lab(c), *n)
        })
        .collect();
    let mut swatches = vec![];
    if !points.is_empty() {
        let mut centres = vec![points.iter().max_by_key(|p| p.2).unwrap().1];
        while centres.len() < points.len().min(6) {
            let next = points
                .iter()
                .max_by(|a, b| {
                    let d = |p: &(Colour, [f64; 3], usize)| {
                        centres
                            .iter()
                            .map(|c| distance(p.1, *c))
                            .fold(f64::INFINITY, f64::min)
                    };
                    d(a).total_cmp(&d(b))
                })
                .unwrap();
            if centres.iter().any(|c| distance(*c, next.1) < 0.0001) {
                break;
            }
            centres.push(next.1);
        }
        let mut groups = vec![0usize; points.len()];
        for _ in 0..10 {
            let mut sums = vec![([0.; 3], 0usize); centres.len()];
            for (i, (_, p, n)) in points.iter().enumerate() {
                let k = centres
                    .iter()
                    .enumerate()
                    .min_by(|(_, a), (_, b)| distance(*p, **a).total_cmp(&distance(*p, **b)))
                    .unwrap()
                    .0;
                groups[i] = k;
                for j in 0..3 {
                    sums[k].0[j] += p[j] * *n as f64;
                }
                sums[k].1 += n;
            }
            for (i, (sum, n)) in sums.iter().enumerate() {
                if *n > 0 {
                    centres[i] = sum.map(|s| s / *n as f64);
                }
            }
        }
        let mut samples = vec![([0.; 3], 0usize); centres.len()];
        for (i, (c, _, n)) in points.iter().enumerate() {
            for j in 0..3 {
                samples[groups[i]].0[j] += c.0[j] * *n as f64;
            }
            samples[groups[i]].1 += n;
        }
        samples.sort_by_key(|(_, n)| std::cmp::Reverse(*n));
        for (sum, n) in samples {
            if n > 0 {
                let s = hex(Colour(sum.map(|s| s / n as f64), 1.));
                if !swatches.contains(&s) {
                    swatches.push(s);
                }
            }
        }
    }
    let colours: Vec<_> = swatches.iter().map(|s| colour(s).unwrap()).collect();
    let mut candidates = vec![];
    for i in 0..3 {
        let paper = match i {
            0 => colour("#FFFDF5")?,
            1 => colour("#10372E")?,
            _ => colours.first().copied().unwrap_or(colour("#FFFFFF")?),
        };
        let from_image = colours
            .iter()
            .copied()
            .filter(|c| ratio(*c, paper) >= 4.5)
            .max_by(|a, b| ratio(*a, paper).total_cmp(&ratio(*b, paper)));
        let ink = from_image.unwrap_or_else(|| safest_ink(paper));
        let image_accent = colours
            .iter()
            .copied()
            .filter(|c| ratio(*c, paper) >= 4.5)
            .max_by(|a, b| {
                let chroma = |c| {
                    let p = lab(c);
                    p[1] * p[1] + p[2] * p[2]
                };
                chroma(*a).total_cmp(&chroma(*b))
            });
        let accent = image_accent.unwrap_or_else(|| safest_ink(paper));
        let on_accent = safest_ink(accent);
        let fallback = sample_count == 0 || from_image.is_none() || i < 2;
        let mut reasons = vec![];
        if sample_count == 0 {
            reasons.push("noVisiblePixels");
        }
        if from_image.is_none() {
            reasons.push("neutralInkForContrast");
        }
        if image_accent.is_none() {
            reasons.push("neutralAccentForContrast");
        }
        if i < 2 {
            reasons.push("neutralPaperForContrast");
        }
        if reasons.is_empty() {
            reasons.push("imageColours");
        }
        candidates.push(json!({"paper":hex(paper),"ink":hex(ink),"accent":hex(accent),"onAccent":hex(on_accent),"contrast":ratio(paper,ink),"accentContrast":ratio(accent,paper),"onAccentContrast":ratio(accent,on_accent),"fallback":fallback,"reason":reasons[0],"reasons":reasons}));
    }
    Ok(json!({"swatches":swatches,"candidates":candidates,"sampleCount":sample_count}))
}

fn face(font: &str, italic: bool) -> Result<ttf_parser::Face<'static>, String> {
    crate::outline::with_face(font, italic, |f| f.clone())
}

fn missing(face: &ttf_parser::Face, text: &str) -> Vec<String> {
    text.chars()
        .filter(|c| !c.is_whitespace() && face.glyph_index(*c).is_none())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .map(|c| c.to_string())
        .collect()
}

fn fonts(v: &Value) -> Result<Value, String> {
    let text = v.get("text").and_then(Value::as_str).unwrap_or("");
    if text.len() > 65536 {
        return Err("Keep font samples under 64 KiB.".into());
    }
    let all = [
        ("sans", "DM Sans"),
        ("poster", "Lilita One"),
        ("serif", "Playfair Display"),
        ("mono", "JetBrains Mono"),
        ("condensed", "Anton"),
    ];
    if let Some(font) = v.get("font") {
        face(font.as_str().ok_or("Invalid font.")?, v["italic"] == true)?;
    }
    let mut out = vec![];
    for (id, name) in all {
        if v.get("font").is_some_and(|f| f != id) {
            continue;
        }
        let f = face(id, v["italic"] == true)?;
        let missing = missing(&f, text);
        let malay_missing = self::missing(&f, MALAY);
        out.push(json!({"font":id,"name":name,"supported":missing.is_empty(),"missing":missing,"malaySupported":malay_missing.is_empty(),"malayMissing":malay_missing}));
    }
    Ok(json!({"fonts":out}))
}

fn role_kind(role: &str) -> Option<&'static str> {
    match role {
        "paper" | "ink" | "accent" | "onAccent" | "muted" => Some("colour"),
        "display" | "body" | "price" | "ctaType" => Some("type"),
        "logoLight" | "logoDark" => Some("logo"),
        _ => None,
    }
}

fn type_valid(v: &Value) -> bool {
    let number = |k: &str, lo: f64, hi: f64| v[k].as_f64().is_some_and(|n| (lo..=hi).contains(&n));
    v.as_object().is_some_and(|o| o.len() == TYPE_FIELDS.len())
        && v["font"].as_str().is_some_and(|s| face(s, false).is_ok())
        && number("px", 1., 1600.)
        && v["weight"].as_u64().is_some_and(|n| n <= 1000)
        && number("tracking", -200., 500.)
        && (v["leading"].as_f64() == Some(0.) || number("leading", 0.4, 5.))
        && v["italic"].is_boolean()
        && v["underline"].is_boolean()
}

fn identifier(v: &str) -> bool {
    !v.is_empty() && v.len() <= 128 && !v.chars().any(char::is_control)
}

fn preview(v: &Value) -> Result<Value, String> {
    let mut kit = BTreeMap::new();
    for item in array(v, "kit", 128)? {
        let id = string(item, "id")?;
        if !(2..=32).contains(&id.len())
            || !id.starts_with('u')
            || !id
                .bytes()
                .skip(1)
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
            || kit.insert(id, item).is_some()
        {
            return Err("Invalid or duplicate brand item ID.".into());
        }
        let valid = match string(item, "kind")? {
            "colour" => item["value"].as_str().is_some_and(crate::color),
            "type" => type_valid(&item["value"]),
            "logo" | "text" => true,
            _ => false,
        };
        if !valid {
            return Err("Invalid brand item value.".into());
        }
    }
    let roles = v["roles"].as_object().ok_or("Missing brand roles.")?;
    for (role, target) in roles {
        let expected = role_kind(role).ok_or("Unknown brand role.")?;
        if target.is_null() {
            continue;
        }
        let id = target
            .as_str()
            .or_else(|| target["id"].as_str())
            .ok_or("Invalid role reference.")?;
        let item = kit.get(id).ok_or("Missing role target.")?;
        if item["kind"] != expected {
            return Err("Brand role and item kinds do not match.".into());
        }
    }
    let mut boards = BTreeMap::new();
    for scene in array(v, "scenes", 100)? {
        let id = string(scene, "boardId")?;
        if !identifier(id) || boards.insert(id, scene).is_some() {
            return Err("Invalid or duplicate board ID.".into());
        }
        let mut ids = BTreeSet::new();
        for l in array(scene, "layers", 100)? {
            let id = string(l, "id")?;
            if !identifier(id) || id == "$background" || !ids.insert(id) {
                return Err("Invalid or duplicate layer ID.".into());
            }
        }
    }
    if let Some(channels) = v.get("channels") {
        if !channels.as_array().is_some_and(|a| {
            a.iter()
                .all(|c| matches!(c.as_str(), Some("colour" | "type")))
        }) {
            return Err("Invalid brand channels.".into());
        }
    }
    let mut patches = vec![];
    let mut unknown = vec![];
    let mut locked = vec![];
    let mut preserved = vec![];
    let mut claimed = BTreeSet::new();
    let mut changed = BTreeSet::new();
    for a in array(v, "assignments", 100 * (100 * 2 + 1))? {
        let (bid, lid, role) = (
            string(a, "boardId")?,
            string(a, "layerId")?,
            string(a, "role")?,
        );
        let issue = |reason: &str| json!({"boardId":bid,"layerId":lid,"role":role,"reason":reason});
        if a.get("source")
            .is_some_and(|s| !matches!(s.as_str(), Some("manual" | "template")))
        {
            unknown.push(issue("mappingNeedsConfirmation"));
            continue;
        }
        let Some(scene) = boards.get(bid) else {
            unknown.push(issue("unknownBoard"));
            continue;
        };
        let background = lid == "$background";
        let layer = if background {
            Some(*scene)
        } else {
            scene["layers"]
                .as_array()
                .unwrap()
                .iter()
                .find(|l| l["id"] == lid)
        };
        let Some(layer) = layer else {
            unknown.push(issue("unknownLayer"));
            continue;
        };
        let Some(target) = roles.get(role).filter(|t| !t.is_null()) else {
            unknown.push(issue("unassignedRole"));
            continue;
        };
        let id = target.as_str().or_else(|| target["id"].as_str()).unwrap();
        let item = kit[id];
        let kind = item["kind"].as_str().unwrap();
        if let Some(channels) = v.get("channels") {
            if !channels.as_array().unwrap().iter().any(|c| c == kind) {
                continue;
            }
        }
        if scene["locked"] == true || layer["locked"] == true || layer["inheritedLocked"] == true {
            locked.push(issue("locked"));
            continue;
        }
        if layer["component"].is_object() {
            let instance = layer["component"]["id"].is_null()
                || layer["component"]["group"] != layer["component"]["id"];
            locked.push(issue(if instance {
                "componentInstance"
            } else {
                "component"
            }));
            continue;
        }
        if layer["hidden"] == true {
            locked.push(issue("hidden"));
            continue;
        }
        if layer["assetKind"] == "certificationMark" {
            locked.push(issue("controlledAsset"));
            continue;
        }
        let acceptable = match kind {
            "colour" => {
                background
                    || matches!(
                        layer["kind"].as_str(),
                        Some("text" | "rect" | "ellipse" | "button" | "icon")
                    )
            }
            "type" => !background && matches!(layer["kind"].as_str(), Some("text" | "button")),
            _ => false,
        };
        if !acceptable {
            unknown.push(issue("unsupportedLayer"));
            continue;
        }
        let default_field = if kind == "type" {
            "font"
        } else if background {
            "bg"
        } else {
            "fill"
        };
        let fields = if let Some(channels) = a.get("channels") {
            channels
                .as_array()
                .ok_or("Invalid assignment channels.")?
                .iter()
                .map(|c| c.as_str().ok_or("Invalid assignment channel."))
                .collect::<Result<Vec<_>, _>>()?
        } else {
            vec![default_field]
        };
        if fields.is_empty()
            || fields.iter().any(|f| {
                if kind == "type" {
                    !TYPE_FIELDS.contains(f)
                } else {
                    *f != default_field
                }
            })
        {
            unknown.push(issue("unsupportedChannel"));
            continue;
        }
        let mut changes = Map::new();
        let mut skipped = false;
        for field in &fields {
            if !claimed.insert((bid, lid, *field)) {
                return Err("Duplicate field assignments need review.".into());
            }
            let field_locked = layer["lockedChannels"][*field] == true
                || layer["lockedChannels"]
                    .as_array()
                    .is_some_and(|a| a.iter().any(|c| c == field));
            if field_locked {
                locked.push(json!({"boardId":bid,"layerId":lid,"role":role,"field":field,"reason":"lockedChannel"}));
                skipped = true;
                continue;
            }
            let override_set =
                layer["brandOverrides"][*field] == true || v["overrides"][bid][lid][*field] == true;
            if override_set && v["resetOverrides"] != true {
                preserved.push(json!({"boardId":bid,"layerId":lid,"role":role,"field":field,"reason":"localOverride"}));
                skipped = true;
                continue;
            }
            let value = if kind == "type" {
                item["value"][*field].clone()
            } else {
                Value::String(item["value"].as_str().unwrap().to_uppercase())
            };
            let same = layer.get(*field).is_some_and(|old| {
                old == &value
                    || (kind == "colour"
                        && old
                            .as_str()
                            .is_some_and(|s| s.eq_ignore_ascii_case(value.as_str().unwrap())))
            });
            if !same {
                changes.insert(field.to_string(), value);
            }
        }
        let mut links = Map::new();
        // A font-only assignment is not a legacy full-type-style binding.
        if !skipped && (kind == "colour" || TYPE_FIELDS.iter().all(|f| fields.contains(f))) {
            let old = if background {
                &layer["brandBackground"]
            } else {
                &layer["brandLinks"][kind]
            };
            if old != id {
                links.insert(kind.into(), json!(id));
            }
        }
        if !changes.is_empty() || !links.is_empty() {
            changed.insert((bid, lid));
            patches.push(
                json!({"boardId":bid,"layerId":lid,"role":role,"changes":changes,"links":links}),
            );
        }
    }
    Ok(
        json!({"noop":patches.is_empty(),"changedLayers":changed.len(),"patches":patches,"unknown":unknown,"locked":locked,"preserved":preserved}),
    )
}

fn bounds(l: &crate::Layer) -> [f64; 4] {
    let a = (l.rotation as f64).to_radians();
    let w = l.w as f64 * a.cos().abs() + l.h as f64 * a.sin().abs();
    let h = l.w as f64 * a.sin().abs() + l.h as f64 * a.cos().abs();
    let x = l.x as f64 + l.w as f64 / 2.;
    let y = l.y as f64 + l.h as f64 / 2.;
    [x - w / 2., y - h / 2., x + w / 2., y + h / 2.]
}

fn intersects(a: [f64; 4], b: [f64; 4]) -> bool {
    a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
}
fn contains(a: [f64; 4], b: [f64; 4]) -> bool {
    a[0] <= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] >= b[3]
}

fn rect_contains(layer: &crate::Layer, ink: [f64; 4]) -> bool {
    let b = bounds(layer);
    if !contains(b, ink) {
        return false;
    }
    let r = layer
        .radius
        .unwrap_or_default()
        .min(layer.w.min(layer.h) / 2.) as f64;
    // The farthest ink corner from the inset rectangle must lie within the arc.
    let dx = (b[0] + r - ink[0]).max(ink[2] - (b[2] - r)).max(0.);
    let dy = (b[1] + r - ink[1]).max(ink[3] - (b[3] - r)).max(0.);
    dx * dx + dy * dy <= r * r
}

fn ellipse_contains(layer: &crate::Layer, ink: [f64; 4]) -> bool {
    let rx = layer.w as f64 / 2.;
    let ry = layer.h as f64 / 2.;
    let cx = layer.x as f64 + rx;
    let cy = layer.y as f64 + ry;
    // An ellipse is convex: containing all four corners contains the whole ink box.
    [ink[0], ink[2]].iter().all(|x| {
        [ink[1], ink[3]]
            .iter()
            .all(|y| ((x - cx) / rx).powi(2) + ((y - cy) / ry).powi(2) <= 1.)
    })
}

fn authentic_style(l: &crate::Layer) -> Result<bool, String> {
    let f = face(&l.font, l.italic)?;
    let axis = f
        .variation_axes()
        .into_iter()
        .find(|a| a.tag == ttf_parser::Tag::from_bytes(b"wght"));
    let weight_ok = if l.weight == 0 {
        true
    } else if let Some(a) = axis {
        (a.min_value..=a.max_value).contains(&(l.weight as f32))
    } else {
        l.weight == f.weight().to_number()
    };
    Ok(weight_ok && (!l.italic || f.is_italic()))
}

fn audit(v: &Value) -> Result<Value, String> {
    let scenes = array(v, "scenes", 100)?;
    let mut before = BTreeMap::new();
    if v.get("beforeScenes").is_some() {
        for raw in array(v, "beforeScenes", 100)? {
            let bid = string(raw, "boardId")?;
            let scene: crate::Scene =
                serde_json::from_value(raw.clone()).map_err(|_| "Invalid previous brand scene.")?;
            crate::validate_scene(&scene).map_err(|_| "Invalid previous brand scene.")?;
            if before.insert(bid, scene).is_some() {
                return Err("Duplicate previous board ID.".into());
            }
        }
    }
    let mut issues = vec![];
    let mut checked = 0;
    let mut ids = BTreeSet::new();
    for raw in scenes {
        let bid = string(raw, "boardId")?;
        if !identifier(bid) || !ids.insert(bid) {
            return Err("Invalid or duplicate board ID.".into());
        }
        let scene: crate::Scene =
            serde_json::from_value(raw.clone()).map_err(|_| "Invalid brand scene.")?;
        let mut missing_glyphs = false;
        for l in &scene.layers {
            if l.hidden || l.opacity == 0. || !matches!(l.kind.as_str(), "text" | "button") {
                continue;
            }
            if let Ok(f) = face(&l.font, l.italic) {
                let missing = missing(&f, &l.text);
                if !missing.is_empty() {
                    missing_glyphs = true;
                    issues.push(json!({"boardId":bid,"layerId":l.id,"reason":"missingGlyphs","missing":missing,"ratio":null,"required":4.5}));
                }
            }
        }
        if let Err(e) = crate::validate_scene(&scene) {
            issues.push(json!({"boardId":bid,"layerId":null,"reason":"invalidScene","detail":e,"ratio":null,"required":4.5}));
            continue;
        }
        if missing_glyphs {
            continue;
        }
        let surface = scene.surface()?;
        for (index, l) in scene.layers.iter().enumerate() {
            if l.hidden || l.opacity == 0. || !matches!(l.kind.as_str(), "text" | "button") {
                continue;
            }
            checked += 1;
            let measured = crate::outline::measure_brand(l)?;
            let body = raw["brandBodyIds"]
                .as_array()
                .is_some_and(|ids| ids.iter().any(|id| id == &l.id));
            let required = if !body && measured.px >= 24. { 3. } else { 4.5 };
            let issue = |reason: &str, r: Option<f64>| json!({"boardId":bid,"layerId":l.id,"reason":reason,"ratio":r,"required":required});
            let rect = bounds(l);
            if !measured.fits
                || rect[0] < 0.
                || rect[1] < 0.
                || rect[2] > surface.w as f64 + 0.01
                || rect[3] > surface.h as f64 + 0.01
            {
                issues.push(issue("textOverflow", None));
            }
            if let Some(old) = before
                .get(bid)
                .and_then(|s| s.layers.iter().find(|old| old.id == l.id))
            {
                if old.font != l.font || old.weight != l.weight || old.italic != l.italic {
                    if !authentic_style(l)? {
                        issues.push(issue("unsupportedFontStyle", None));
                    }
                    if measured.px + 0.1 < crate::outline::measure_brand(old)?.px {
                        issues.push(issue("textShrunk", None));
                    }
                }
            }
            if scene.dither.is_some()
                || l.rotation != 0.
                || raw.get("backgroundKind").is_some_and(|k| k != "solid")
            {
                issues.push(issue("unsupportedBackground", None));
                continue;
            }
            let touches_ink = |layer: &crate::Layer| {
                let [x, y, right, bottom] = bounds(layer);
                // Project the centered 4px stroke's outer corners onto both axes.
                let pad = if layer.stroke.is_some()
                    && matches!(layer.kind.as_str(), "rect" | "button" | "ellipse")
                {
                    let a = (layer.rotation as f64).to_radians();
                    2. * (a.cos().abs() + a.sin().abs())
                } else {
                    0.
                };
                measured
                    .ink
                    .iter()
                    .any(|ink| intersects([x - pad, y - pad, right + pad, bottom + pad], *ink))
            };
            let covers_ink = |layer: &crate::Layer| {
                layer.stroke.is_none()
                    && measured.ink.iter().all(|ink| match layer.kind.as_str() {
                        "rect" => rect_contains(layer, *ink),
                        "ellipse" => ellipse_contains(layer, *ink),
                        _ => false,
                    })
            };
            let mut bg = Some(colour(&scene.bg)?);
            for under in &scene.layers[..index] {
                if under.hidden || under.opacity == 0. || !touches_ink(under) {
                    continue;
                }
                if under.rotation == 0. && covers_ink(under) {
                    let mut fill = colour(&under.fill)?;
                    fill.1 = under.opacity as f64 / 100.;
                    bg = if fill.1 == 1. {
                        Some(fill)
                    } else {
                        bg.map(|b| over(fill, b))
                    };
                } else {
                    bg = None;
                }
            }
            if scene.layers[index + 1..]
                .iter()
                .any(|above| !above.hidden && above.opacity > 0. && touches_ink(above))
            {
                issues.push(issue("foregroundOverlap", None));
                continue;
            }
            let Some(bg) = bg else {
                issues.push(issue("unsupportedBackground", None));
                continue;
            };
            let mut fill = colour(&l.fill)?;
            fill.1 = l.opacity as f64 / 100.;
            let (fg, surface) = if l.kind == "button" {
                let mut paper = colour(crate::PAPER)?;
                paper.1 = fill.1;
                (over(paper, bg), over(fill, bg))
            } else {
                (over(fill, bg), bg)
            };
            let r = ratio(fg, surface);
            if r < required {
                issues.push(issue(
                    if l.kind == "button" {
                        "derivedButtonContrast"
                    } else {
                        "lowContrast"
                    },
                    Some(r),
                ));
            }
        }
    }
    Ok(json!({"pass":issues.is_empty(),"checked":checked,"issues":issues}))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(v: Value) -> Value {
        request(&v).unwrap()
    }
    fn text_scene() -> Value {
        let product = crate::Product {
            sku: "test".into(),
            name_en: "Kedai".into(),
            name_ms: "Kedai".into(),
            price_myr: "12.90".into(),
            cta_en: "Order now".into(),
            cta_ms: "Pesan sekarang".into(),
        };
        let mut scene = crate::make_scene(&product, "ms", "portrait");
        scene.bg = "#FFFFFF".into();
        scene.layers = vec![crate::layer(
            "title",
            "text",
            "Kedai",
            [100., 100., 600., 120.],
            "#000000",
            "sans",
            "left",
            80.,
        )];
        let mut v = serde_json::to_value(scene).unwrap();
        v["boardId"] = json!("board");
        v
    }
    #[test]
    fn audit_rounded_rect_rejects_unpainted_corner_but_accepts_center() {
        let mut scene = text_scene();
        let mut rect = crate::layer(
            "panel",
            "rect",
            "",
            [0., 0., 1000., 900.],
            "#000000",
            "sans",
            "left",
            0.,
        );
        rect.radius = Some(400.);
        let title = crate::layer(
            "title",
            "text",
            "H",
            [10., 10., 80., 80.],
            "#FFFFFF",
            "sans",
            "left",
            48.,
        );
        scene["layers"] = json!([rect, title]);
        let svg = crate::render(&serde_json::from_value(scene.clone()).unwrap()).unwrap();
        assert!(svg.contains(r#"rx="400""#));
        // Even (90, 90), the nearest frame corner to (400, 400), lies outside the arc.
        let corner = run(json!({"action":"audit","scenes":[scene.clone()]}));
        assert_eq!(corner["checked"], 1);
        assert_eq!(corner["pass"], false);
        assert!(
            has_issue(&corner, "unsupportedBackground") || has_issue(&corner, "lowContrast"),
            "{corner}"
        );

        scene["layers"][1]["x"] = json!(460);
        scene["layers"][1]["y"] = json!(410);
        let center = run(json!({"action":"audit","scenes":[scene]}));
        assert_eq!(center["checked"], 1);
        assert_eq!(center["pass"], true, "{center}");
    }

    #[test]
    fn audit_foreground_stroke_crosses_ink_beyond_fill_bounds() {
        let mut scene = text_scene();
        let title = crate::layer(
            "title",
            "text",
            "H",
            [100., 100., 120., 120.],
            "#000000",
            "sans",
            "left",
            80.,
        );
        // The SVG stroke extends two pixels past the fill. Leave a one-pixel gap.
        let right = crate::outline::measure_brand(&title).unwrap().ink[0][2];
        let panel = crate::layer(
            "panel",
            "rect",
            "",
            [right as f32 + 1., 50., 100., 220.],
            "#FFFFFF",
            "sans",
            "left",
            0.,
        );
        scene["layers"] = json!([title, panel]);
        let plain = run(json!({"action":"audit","scenes":[scene.clone()]}));
        assert_eq!(plain["pass"], true, "{plain}");

        scene["layers"][1]["stroke"] = json!("#FFFFFF");
        let svg = crate::render(&serde_json::from_value(scene.clone()).unwrap()).unwrap();
        assert!(svg.contains(r##"stroke="#FFFFFF" stroke-width="4""##));
        let covered = run(json!({"action":"audit","scenes":[scene]}));
        assert_eq!(covered["checked"], 1);
        assert!(has_issue(&covered, "foregroundOverlap"), "{covered}");
    }

    fn audit_surface(size: &str, w: u32, h: u32, x: u32, y: u32) -> Value {
        let mut scene = text_scene();
        scene["size"] = json!(size);
        scene["width"] = json!(w);
        scene["height"] = json!(h);
        scene["layers"][0]["x"] = json!(x);
        scene["layers"][0]["y"] = json!(y);
        let result = run(json!({"action":"audit", "scenes":[scene]}));
        assert_eq!(result["checked"], 1, "{result}");
        result
    }

    #[test]
    fn audit_accepts_text_beyond_preset_limits_on_wide_and_tall_custom_boards() {
        for (w, h, x, y) in [(2000, 400, 1200, 100), (800, 2400, 100, 2100)] {
            let result = audit_surface("custom", w, h, x, y);
            assert_eq!(result["pass"], true, "{w}x{h}: {result}");
        }
    }

    #[test]
    fn audit_explicit_dimensions_override_both_preset_edges() {
        let inside = audit_surface("portrait", 800, 300, 100, 100);
        assert_eq!(inside["pass"], true, "{inside}");
        for (w, h) in [(160, 300), (800, 140)] {
            let result = audit_surface("portrait", w, h, 100, 100);
            assert!(has_issue(&result, "textOverflow"), "{w}x{h}: {result}");
        }
    }

    fn plan() -> Value {
        json!({"action":"preview","kit":[{"id":"uink","kind":"colour","value":"#123456"},{"id":"utype","kind":"type","value":{"font":"serif","px":99,"weight":500,"tracking":0,"leading":0,"italic":false,"underline":false}}],"roles":{"ink":"uink","display":"utype"},"scenes":[text_scene()],"assignments":[{"boardId":"board","layerId":"title","role":"ink","source":"manual"}]})
    }
    fn has_issue(v: &Value, reason: &str) -> bool {
        v["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["reason"] == reason)
    }

    #[test]
    fn audit_validation_preserves_renderer_asset_and_text_errors() {
        let base: crate::Scene = serde_json::from_value(text_scene()).unwrap();
        let mut cases = vec![base.clone()];
        for kind in [
            "text", "button", "image", "vector", "motif", "icon", "art", "unknown",
        ] {
            for hidden in [false, true] {
                for opacity in [0., 100.] {
                    let mut scene = base.clone();
                    scene.layers[0].kind = kind.into();
                    scene.layers[0].text = "invalid 🦄".into();
                    scene.layers[0].hidden = hidden;
                    scene.layers[0].opacity = opacity;
                    cases.push(scene);
                }
            }
        }
        for text in ["", " \t\n", "Kedai\t\u{a0}café\nPesan sekarang", "Kedai\0"] {
            let mut scene = base.clone();
            scene.layers[0].text = text.into();
            cases.push(scene);
        }
        let mut invalid_font = base.clone();
        invalid_font.layers[0].font = "unknown".into();
        cases.push(invalid_font);
        let mut invalid_geometry = base.clone();
        invalid_geometry.layers[0].w = 0.;
        cases.push(invalid_geometry);
        let mut duplicate = base.clone();
        duplicate.layers.push(duplicate.layers[0].clone());
        cases.push(duplicate);
        let mut dither = base.clone();
        dither.dither = Some(crate::dither::Dither {
            mode: crate::dither::Mode::Colour,
            cell: 1,
            amount: 50,
            ink: "#000000".into(),
            paper: "#FFFFFF".into(),
        });
        cases.push(dither);
        for scene in cases {
            let expected = crate::render(&scene).map(|_| ());
            assert_eq!(crate::validate_scene(&scene), expected);
            let mut raw = serde_json::to_value(&scene).unwrap();
            raw["boardId"] = json!("board");
            let result = run(json!({"action":"audit", "scenes":[raw.clone()]}));
            assert_eq!(has_issue(&result, "invalidScene"), expected.is_err());
            assert_eq!(
                request(&json!({"action":"audit", "beforeScenes":[raw], "scenes":[]})).is_err(),
                expected.is_err()
            );
        }
    }

    #[test]
    fn contrast_composites_foreground_background_and_group_opacity() {
        let white = run(json!({"action":"contrast","foreground":"#000000","background":"#FFFFFF"}));
        assert_eq!(white["ratio"], 21.);
        let faded = run(
            json!({"action":"contrast","foreground":"#00000080","opacity":50,"background":"#FFFFFF"}),
        );
        assert_eq!(faded["pass"], false);
        let expected = ratio(
            Colour([1. - (128. / 255.) * 0.5; 3], 1.),
            Colour([1.; 3], 1.),
        );
        assert!((faded["ratio"].as_f64().unwrap() - expected).abs() < 1e-10);
        let bg = run(
            json!({"action":"contrast","foreground":"#FFFFFF","background":"#00000080","backdrop":"#FFFFFF"}),
        );
        assert!(
            (bg["ratio"].as_f64().unwrap()
                - ratio(Colour([1.; 3], 1.), Colour([127. / 255.; 3], 1.)))
            .abs()
                < 1e-10
        );
        assert!(request(&json!({"action":"contrast","foreground":"#000000","background":"#FFFFFF","opacity":101})).is_err());
    }

    #[test]
    fn contrast_is_conservative_and_respects_thresholds() {
        for kind in ["image", "gradient", "derived"] {
            let v = run(
                json!({"action":"contrast","foreground":"#000000","background":"#FFFFFF","backgroundKind":kind}),
            );
            assert_eq!(v["supported"], false);
            assert_eq!(v["pass"], false);
        }
        assert_eq!(
            run(json!({"action":"contrast","foreground":"#000000","background":"#FFFFFF00"}))
                ["pass"],
            false
        );
        let v = json!({"action":"contrast","foreground":"#888888","background":"#FFFFFF"});
        assert_eq!(run(v.clone())["pass"], false);
        let mut large = v;
        large["large"] = json!(true);
        assert_eq!(run(large)["pass"], true);
    }

    #[test]
    fn palette_is_deterministic_safe_and_has_light_and_dark_choices() {
        let input = json!({"action":"palette","width":4,"height":1,"pixels":[255,0,0,255,250,20,20,255,0,0,0,255,255,255,255,255]});
        let a = run(input.clone());
        assert_eq!(a, run(input));
        assert_eq!(a["candidates"].as_array().unwrap().len(), 3);
        for c in a["candidates"].as_array().unwrap() {
            assert!(c["contrast"].as_f64().unwrap() >= 4.5);
            assert!(c["onAccentContrast"].as_f64().unwrap() >= 4.5);
        }
        assert!(luminance(colour(a["candidates"][0]["paper"].as_str().unwrap()).unwrap()) > 0.8);
        assert!(luminance(colour(a["candidates"][1]["paper"].as_str().unwrap()).unwrap()) < 0.1);
    }

    #[test]
    fn palette_accent_and_ink_pass_independent_contrast_and_preserve_safe_colour() {
        let independent_luminance = |hex: &str| {
            [1, 3, 5]
                .iter()
                .zip([0.2126, 0.7152, 0.0722])
                .map(|(i, coefficient)| {
                    let channel = u8::from_str_radix(&hex[*i..*i + 2], 16).unwrap() as f64 / 255.;
                    coefficient
                        * if channel <= 0.04045 {
                            channel / 12.92
                        } else {
                            ((channel + 0.055) / 1.055).powf(2.4)
                        }
                })
                .sum::<f64>()
        };
        for rgb in [
            [255, 255, 0],
            [0, 98, 77],
            [255, 0, 0],
            [128, 128, 128],
            [255, 255, 255],
        ] {
            let result = run(
                json!({"action":"palette","width":1,"height":1,"pixels":[rgb[0],rgb[1],rgb[2],255]}),
            );
            for candidate in result["candidates"].as_array().unwrap() {
                let paper = independent_luminance(candidate["paper"].as_str().unwrap());
                for field in ["ink", "accent"] {
                    let ink = independent_luminance(candidate[field].as_str().unwrap());
                    assert!(
                        (paper.max(ink) + 0.05) / (paper.min(ink) + 0.05) >= 4.5,
                        "{candidate}"
                    );
                }
            }
            if rgb == [0, 98, 77] {
                assert_eq!(result["candidates"][0]["accent"], "#00624D");
            }
            if rgb == [255, 255, 0] {
                assert_eq!(result["candidates"][1]["accent"], "#FFFF00");
                assert!(result["candidates"][0]["reasons"]
                    .as_array()
                    .unwrap()
                    .contains(&json!("neutralAccentForContrast")));
            }
        }
    }

    #[test]
    fn palette_bounds_transparency_and_neutral_fallback() {
        let transparent =
            run(json!({"action":"palette","width":1,"height":1,"pixels":[255,0,0,0]}));
        assert_eq!(transparent["sampleCount"], 0);
        assert_eq!(transparent["candidates"][0]["reason"], "noVisiblePixels");
        let alpha = run(json!({"action":"palette","width":1,"height":1,"pixels":[0,0,0,128]}));
        assert_eq!(alpha["swatches"][0], "#7F7F7F");
        for pixels in [
            json!([0, 0, 0]),
            json!([0, 0, 0, 256]),
            json!([0, 0, 0, -1]),
            json!([0, 0, 0, 1.5]),
        ] {
            assert!(
                request(&json!({"action":"palette","width":1,"height":1,"pixels":pixels})).is_err()
            );
        }
        assert!(request(&json!({"action":"palette","width":257,"height":1,"pixels":[]})).is_err());
    }

    #[test]
    fn glyph_coverage_uses_real_cmaps() {
        let v = run(json!({"action":"fonts","text":"Pesan sekarang — café éèê", "italic":true}));
        assert_eq!(v["fonts"].as_array().unwrap().len(), 5);
        for f in v["fonts"].as_array().unwrap() {
            assert_eq!(f["supported"], true, "{f}");
        }
        let missing = run(json!({"action":"fonts","text":"Kedai 🦄", "font":"sans"}));
        assert_eq!(missing["fonts"][0]["supported"], false);
        assert_eq!(missing["fonts"][0]["missing"], json!(["🦄"]));
        assert!(request(&json!({"action":"fonts","font":"unknown"})).is_err());
    }

    #[test]
    fn preview_never_guesses_hex_or_changes_copy() {
        let mut p = plan();
        let mut unknown = p["scenes"][0]["layers"][0].clone();
        unknown["id"] = json!("decoration");
        p["scenes"][0]["layers"]
            .as_array_mut()
            .unwrap()
            .push(unknown);
        let out = run(p.clone());
        assert_eq!(out["patches"].as_array().unwrap().len(), 1);
        assert_eq!(out["patches"][0]["changes"], json!({"fill":"#123456"}));
        assert_eq!(p["scenes"][0]["layers"][0]["text"], "Kedai");
        p["assignments"][0]["role"] = json!("unknown");
        let out = run(p);
        assert_eq!(out["noop"], true);
        assert_eq!(out["unknown"][0]["reason"], "unassignedRole");
    }

    #[test]
    fn preview_preserves_overrides_and_skips_locks_instances_inferences() {
        let mut p = plan();
        p["overrides"] = json!({"board":{"title":{"fill":true}}});
        let out = run(p.clone());
        assert_eq!(out["noop"], true);
        assert_eq!(out["preserved"].as_array().unwrap().len(), 1);
        p["resetOverrides"] = json!(true);
        assert_eq!(run(p)["noop"], false);
        for metadata in [
            json!({"locked":true}),
            json!({"component":{"group":"instance","id":"master"}}),
            json!({"inheritedLocked":true}),
        ] {
            let mut p = plan();
            for (k, v) in metadata.as_object().unwrap() {
                p["scenes"][0]["layers"][0][k] = v.clone();
            }
            let out = run(p);
            assert_eq!(out["noop"], true);
            assert_eq!(out["locked"].as_array().unwrap().len(), 1);
        }
        let mut p = plan();
        p["assignments"][0]["source"] = json!("inferred");
        assert_eq!(run(p)["unknown"][0]["reason"], "mappingNeedsConfirmation");
    }

    #[test]
    fn preview_font_only_preserves_metrics_and_noop_reapply() {
        let mut p = plan();
        p["assignments"][0]["role"] = json!("display");
        let out = run(p.clone());
        assert_eq!(out["patches"][0]["changes"], json!({"font":"serif"}));
        assert_eq!(out["patches"][0]["links"], json!({}));
        p["scenes"][0]["layers"][0]["font"] = json!("serif");
        assert_eq!(run(p)["noop"], true);
        let mut p = plan();
        p["scenes"][0]["layers"][0]["fill"] = json!("#123456");
        p["scenes"][0]["layers"][0]["brandLinks"] = json!({"colour":"uink"});
        assert_eq!(run(p)["noop"], true);
    }

    #[test]
    fn preview_protection_layer_matrix() {
        for (metadata, reason) in [
            (json!({"locked":true}), "locked"),
            (json!({"inheritedLocked":true}), "locked"),
            (json!({"hidden":true}), "hidden"),
            (json!({"assetKind":"certificationMark"}), "controlledAsset"),
            (
                json!({"component":{"id":"master","group":"master"}}),
                "component",
            ),
            (
                json!({"component":{"id":"master","group":"instance"}}),
                "componentInstance",
            ),
            (json!({"component":{}}), "componentInstance"),
        ] {
            for role in ["ink", "display"] {
                for reset in [false, true] {
                    let mut p = plan();
                    p["assignments"][0]["role"] = json!(role);
                    p["resetOverrides"] = json!(reset);
                    for (key, value) in metadata.as_object().unwrap() {
                        p["scenes"][0]["layers"][0][key] = value.clone();
                    }
                    let before = p.clone();
                    let out = request(&p).unwrap();
                    assert_eq!(p, before);
                    assert_eq!(
                        out,
                        json!({"noop":true,"changedLayers":0,"patches":[],"unknown":[],
                        "locked":[{"boardId":"board","layerId":"title","role":role,"reason":reason}],"preserved":[]}),
                        "{metadata}, {role}, reset={reset}"
                    );
                }
            }
        }
        for layer_id in ["title", "$background"] {
            let mut p = plan();
            p["scenes"][0]["locked"] = json!(true);
            p["assignments"][0]["layerId"] = json!(layer_id);
            let out = run(p);
            assert_eq!(out["patches"], json!([]));
            assert_eq!(out["locked"][0]["reason"], "locked");
        }
    }

    #[test]
    fn preview_protection_field_locks_preserve_same_value_overrides() {
        for (layer_id, field, role, value) in [
            ("title", "fill", "ink", "#123456"),
            ("title", "font", "display", "serif"),
            ("$background", "bg", "ink", "#123456"),
        ] {
            for locks in [json!([field]), json!({field:true})] {
                for reset in [false, true] {
                    let mut p = plan();
                    p["assignments"][0] = json!({"boardId":"board","layerId":layer_id,"role":role,"channels":[field]});
                    p["resetOverrides"] = json!(reset);
                    let layer = if layer_id == "$background" {
                        &mut p["scenes"][0]
                    } else {
                        &mut p["scenes"][0]["layers"][0]
                    };
                    layer[field] = json!(value);
                    layer["brandOverrides"] = json!({field:true});
                    layer["lockedChannels"] = locks.clone();
                    let before = p.clone();
                    let out = request(&p).unwrap();
                    assert_eq!(p, before);
                    assert_eq!(
                        out,
                        json!({"noop":true,"changedLayers":0,"patches":[],"unknown":[],
                        "locked":[{"boardId":"board","layerId":layer_id,"role":role,"field":field,"reason":"lockedChannel"}],"preserved":[]})
                    );
                    if layer_id == "title" {
                        let (other_role, other_field, other_value) = if field == "fill" {
                            ("display", "font", "serif")
                        } else {
                            ("ink", "fill", "#123456")
                        };
                        p["scenes"][0]["layers"][0][other_field] =
                            json!(if other_field == "font" {
                                "sans"
                            } else {
                                "#000000"
                            });
                        p["assignments"].as_array_mut().unwrap().push(json!({"boardId":"board","layerId":"title","role":other_role,"channels":[other_field]}));
                        let out = run(p);
                        assert_eq!(out["patches"].as_array().unwrap().len(), 1);
                        assert_eq!(
                            out["patches"][0]["changes"],
                            json!({other_field:other_value})
                        );
                        assert_eq!(out["locked"][0]["field"], field);
                    }
                }
            }
        }
    }

    #[test]
    fn preview_protection_explicit_overrides_and_allowed_control() {
        for local in [false, true] {
            for (field, role, value) in [("fill", "ink", "#123456"), ("font", "display", "serif")] {
                let mut p = plan();
                p["assignments"][0]["role"] = json!(role);
                p["scenes"][0]["layers"][0][field] = json!(value);
                if local {
                    p["scenes"][0]["layers"][0]["brandOverrides"] = json!({field:true});
                } else {
                    p["overrides"] = json!({"board":{"title":{field:true}}});
                }
                let out = run(p.clone());
                assert_eq!(out["noop"], true);
                assert_eq!(
                    out["preserved"],
                    json!([{"boardId":"board","layerId":"title","role":role,"field":field,"reason":"localOverride"}])
                );
                p["resetOverrides"] = json!(true);
                assert_eq!(run(p)["preserved"], json!([]));
            }
        }
        let mut p = plan();
        p["scenes"][0]["layers"][0]["lockedChannels"] = json!({"fill":false});
        p["scenes"][0]["layers"][0]["brandOverrides"] = json!({"fill":false});
        let before = p.clone();
        assert_eq!(
            request(&p).unwrap(),
            json!({"noop":false,"changedLayers":1,
            "patches":[{"boardId":"board","layerId":"title","role":"ink","changes":{"fill":"#123456"},"links":{"colour":"uink"}}],
            "locked":[],"unknown":[],"preserved":[]})
        );
        assert_eq!(p, before);
    }

    #[test]
    fn preview_accepts_colour_and_font_for_every_supported_layer() {
        let mut p = plan();
        p["scenes"] = json!([]);
        p["assignments"] = json!([]);
        for board in 0..100 {
            let id = format!("board{board}");
            let mut scene = text_scene();
            scene["boardId"] = json!(id);
            scene["layers"] = json!([]);
            for index in 0..100 {
                let layer_id = format!("layer{index}");
                let mut layer = text_scene()["layers"][0].clone();
                layer["id"] = json!(layer_id);
                scene["layers"].as_array_mut().unwrap().push(layer);
                for (role, field) in [("ink", "fill"), ("display", "font")] {
                    p["assignments"].as_array_mut().unwrap().push(
                        json!({"boardId":id,"layerId":layer_id,"role":role,"channels":[field]}),
                    );
                }
            }
            p["assignments"]
                .as_array_mut()
                .unwrap()
                .push(json!({"boardId":id,"layerId":"$background","role":"ink","channels":["bg"]}));
            p["scenes"].as_array_mut().unwrap().push(scene);
        }
        let out = run(p);
        assert_eq!(out["patches"].as_array().unwrap().len(), 20100);
        assert!(out["unknown"].as_array().unwrap().is_empty());
    }

    #[test]
    fn preview_rejects_ambiguous_ids_kinds_and_fields() {
        let mut p = plan();
        let duplicate = p["kit"][0].clone();
        p["kit"].as_array_mut().unwrap().push(duplicate);
        assert!(request(&p).is_err());
        let mut p = plan();
        p["roles"]["ink"] = json!("utype");
        assert!(request(&p).is_err());
        let mut p = plan();
        p["roles"]["ink"] = json!("umissing");
        assert!(request(&p).is_err());
        let mut p = plan();
        let duplicate = p["assignments"][0].clone();
        p["assignments"].as_array_mut().unwrap().push(duplicate);
        assert!(request(&p).is_err());
        let mut p = plan();
        p["assignments"][0]["channels"] = json!(["text"]);
        assert_eq!(run(p)["unknown"][0]["reason"], "unsupportedChannel");
    }

    #[test]
    fn audit_checks_locked_unchanged_text_against_changed_paper() {
        let mut scene = text_scene();
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["bg"] = json!("#000000");
        scene["layers"][0]["locked"] = json!(true);
        let out = run(json!({"action":"audit","scenes":[scene]}));
        assert_eq!(out["pass"], false);
        assert_eq!(out["checked"], 1);
        assert!(has_issue(&out, "lowContrast"));
    }

    #[test]
    fn audit_composites_rectangles_and_rejects_partial_and_art_backdrops() {
        let mut scene = text_scene();
        let mut rect = scene["layers"][0].clone();
        rect["id"] = json!("backdrop");
        rect["kind"] = json!("rect");
        rect["fill"] = json!("#000000");
        rect["opacity"] = json!(20);
        scene["layers"]
            .as_array_mut()
            .unwrap()
            .insert(0, rect.clone());
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["layers"][0]["w"] = json!(30);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene.clone()]})),
            "unsupportedBackground"
        ));
        scene["layers"][0]["kind"] = json!("art");
        scene["layers"][0]["text"] = json!("cup");
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene.clone()]})),
            "unsupportedBackground"
        ));
        rect["fill"] = json!("#FFFFFF");
        rect["opacity"] = json!(100);
        rect["id"] = json!("cover");
        scene["layers"].as_array_mut().unwrap().insert(1, rect);
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene]}))["pass"],
            true
        );
    }

    #[test]
    fn audit_ellipse_requires_all_ink_corners_and_composites_alpha() {
        let mut scene = text_scene();
        let mut disk = scene["layers"][0].clone();
        disk["id"] = json!("disk");
        disk["kind"] = json!("ellipse");
        disk["x"] = json!(0);
        disk["y"] = json!(0);
        disk["w"] = json!(1000);
        disk["h"] = json!(1000);
        disk["fill"] = json!("#000000");
        disk["opacity"] = json!(80);
        scene["layers"][0]["x"] = json!(400);
        scene["layers"][0]["y"] = json!(450);
        scene["layers"][0]["w"] = json!(200);
        scene["layers"][0]["h"] = json!(100);
        scene["layers"][0]["px"] = json!(40);
        scene["layers"].as_array_mut().unwrap().insert(0, disk);
        let result = run(json!({"action":"audit","scenes":[scene.clone()]}));
        let issue = result["issues"]
            .as_array()
            .unwrap()
            .iter()
            .find(|i| i["reason"] == "lowContrast")
            .unwrap();
        let grey_luminance = ((0.2_f64 + 0.055) / 1.055).powf(2.4);
        assert!((issue["ratio"].as_f64().unwrap() - (grey_luminance + 0.05) / 0.05).abs() < 1e-10);
        scene["layers"][0]["opacity"] = json!(20);
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["layers"][1]["x"] = json!(0);
        scene["layers"][1]["y"] = json!(0);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "unsupportedBackground"
        ));
        let ellipse = crate::layer(
            "ellipse",
            "ellipse",
            "",
            [0., 0., 100., 100.],
            "#000000",
            "sans",
            "left",
            0.,
        );
        assert!(ellipse_contains(&ellipse, [40., 40., 60., 60.]));
        assert!(!ellipse_contains(&ellipse, [0., 0., 10., 10.]));
        assert!(!ellipse_contains(&ellipse, [40., 0., 60., 10.]));
    }

    #[test]
    fn audit_checks_renderer_cream_button_and_actual_group_opacity() {
        let mut scene = text_scene();
        scene["layers"][0]["kind"] = json!("button");
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["layers"][0]["fill"] = json!("#FFFFFF");
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene.clone()]})),
            "derivedButtonContrast"
        ));
        scene["layers"][0]["fill"] = json!("#000000");
        scene["layers"][0]["opacity"] = json!(20);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "derivedButtonContrast"
        ));
    }

    #[test]
    fn audit_detects_font_shrink_from_actual_fitted_outlines() {
        let mut old = text_scene();
        old["layers"][0]["font"] = json!("condensed");
        old["layers"][0]["text"] = json!("iiiiiiiiiiiiiiii");
        old["layers"][0]["h"] = json!(70);
        let mut new = old.clone();
        new["layers"][0]["font"] = json!("mono");
        let out = run(json!({"action":"audit","beforeScenes":[old],"scenes":[new]}));
        assert!(has_issue(&out, "textShrunk"), "{out}");
    }

    #[test]
    fn audit_body_role_requires_four_point_five_even_when_large() {
        let mut scene = text_scene();
        scene["layers"][0]["fill"] = json!("#888888");
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["brandBodyIds"] = json!(["title"]);
        let result = run(json!({"action":"audit","scenes":[scene]}));
        assert!(has_issue(&result, "lowContrast"));
        assert_eq!(result["issues"][0]["required"], 4.5);
    }

    #[test]
    fn audit_large_threshold_uses_fitted_size_not_requested_size() {
        let mut scene = text_scene();
        scene["layers"][0]["fill"] = json!("#888888");
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["layers"][0]["px"] = json!(20);
        let body = run(json!({"action":"audit","scenes":[scene.clone()]}));
        assert_eq!(body["issues"][0]["required"], 4.5);
        assert!(has_issue(&body, "lowContrast"));
        scene["layers"][0]["px"] = json!(80);
        scene["layers"][0]["h"] = json!(14);
        let shrunk = run(json!({"action":"audit","scenes":[scene]}));
        assert!(has_issue(&shrunk, "lowContrast"));
        assert!(shrunk["issues"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|i| i["reason"] == "lowContrast")
            .all(|i| i["required"] == 4.5));
    }

    #[test]
    fn audit_ignores_empty_frame_space_but_never_glyph_occlusion() {
        let mut scene = text_scene();
        let l: crate::Layer = serde_json::from_value(scene["layers"][0].clone()).unwrap();
        let ink = crate::outline::measure_brand(&l).unwrap().ink;
        let mut decoration = scene["layers"][0].clone();
        decoration["kind"] = json!("rect");
        decoration["id"] = json!("ribbon-tail");
        decoration["x"] = json!(650);
        decoration["w"] = json!(40);
        scene["layers"].as_array_mut().unwrap().push(decoration);
        assert_eq!(
            run(json!({"action":"audit","scenes":[scene.clone()]}))["pass"],
            true
        );
        scene["layers"][1]["x"] = json!(ink[0][0]);
        scene["layers"][1]["y"] = json!(ink[0][1]);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "foregroundOverlap"
        ));
    }

    #[test]
    fn audit_rejects_image_backdrops_at_ink() {
        use base64::Engine;
        let mut scene = text_scene();
        let mut image = scene["layers"][0].clone();
        image["id"] = json!("photo");
        image["kind"] = json!("image");
        let png = [
            137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 0,
        ];
        image["text"] = json!(format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(png)
        ));
        scene["layers"].as_array_mut().unwrap().insert(0, image);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "unsupportedBackground"
        ));
    }

    #[test]
    fn audit_rejects_synthetic_styles_on_new_font_and_reports_missing_glyphs() {
        for (font, weight, italic) in [
            ("poster", 0, true),
            ("serif", 100, false),
            ("mono", 900, false),
            ("condensed", 700, false),
        ] {
            let mut old = text_scene();
            old["layers"][0]["weight"] = json!(weight);
            old["layers"][0]["italic"] = json!(italic);
            let mut new = old.clone();
            new["layers"][0]["font"] = json!(font);
            assert!(has_issue(
                &run(json!({"action":"audit","beforeScenes":[old],"scenes":[new]})),
                "unsupportedFontStyle"
            ));
        }
        let old = text_scene();
        let mut new = old.clone();
        new["layers"][0]["font"] = json!("serif");
        assert!(!has_issue(
            &run(json!({"action":"audit","beforeScenes":[old],"scenes":[new]})),
            "unsupportedFontStyle"
        ));
        let mut scene = text_scene();
        scene["layers"][0]["text"] = json!("Kedai 🦄");
        let result = run(json!({"action":"audit","scenes":[scene]}));
        let issue = result["issues"]
            .as_array()
            .unwrap()
            .iter()
            .find(|i| i["reason"] == "missingGlyphs")
            .unwrap();
        assert_eq!(issue["layerId"], "title");
        assert_eq!(issue["missing"], json!(["🦄"]));
    }

    #[test]
    #[ignore = "release performance measurement"]
    fn warm_release_timings() {
        use std::time::Instant;
        let mut p = plan();
        let template = p["scenes"][0]["layers"][0].clone();
        p["scenes"][0]["layers"] = json!([]);
        p["assignments"] = json!([]);
        for i in 0..100 {
            let id = format!("layer{i}");
            let mut layer = template.clone();
            layer["id"] = json!(id);
            p["scenes"][0]["layers"].as_array_mut().unwrap().push(layer);
            p["assignments"]
                .as_array_mut()
                .unwrap()
                .push(json!({"boardId":"board","layerId":id,"role":"ink"}));
        }
        let pixels: Vec<u8> = (0..256 * 256)
            .flat_map(|n| {
                [
                    (n % 256) as u8,
                    (n / 256) as u8,
                    ((n * 31) % 256) as u8,
                    255,
                ]
            })
            .collect();
        let palette = json!({"action":"palette","width":256,"height":256,"pixels":pixels});
        let mut board = text_scene();
        let text = board["layers"][0].clone();
        board["layers"] = json!([]);
        for i in 0..100 {
            let mut l = text.clone();
            l["id"] = json!(format!("text{i}"));
            l["x"] = json!((i % 10) * 105);
            l["y"] = json!((i / 10) * 130);
            l["w"] = json!(100);
            l["h"] = json!(120);
            l["px"] = json!(26);
            board["layers"].as_array_mut().unwrap().push(l);
        }
        let audit = json!({"action":"audit","scenes":[board]});
        for (label, input) in [
            ("preview100", p),
            ("palette256", palette),
            ("audit100", audit),
        ] {
            run(input.clone());
            let mut times = vec![];
            for _ in 0..30 {
                let start = Instant::now();
                let out = request(&input).unwrap();
                std::hint::black_box(out);
                times.push(start.elapsed().as_secs_f64() * 1000.);
            }
            times.sort_by(f64::total_cmp);
            eprintln!(
                "{label} warm p95={:.3}ms median={:.3}ms",
                times[28], times[15]
            );
        }
    }

    #[test]
    fn audit_rejects_clipping_missing_glyphs_rotations_and_occlusion() {
        let mut scene = text_scene();
        scene["layers"][0]["x"] = json!(-1);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "textOverflow"
        ));
        let mut scene = text_scene();
        scene["layers"][0]["text"] = json!("🦄");
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "invalidScene"
        ));
        let mut scene = text_scene();
        scene["layers"][0]["rotation"] = json!(10);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "unsupportedBackground"
        ));
        let mut scene = text_scene();
        let mut above = scene["layers"][0].clone();
        above["id"] = json!("above");
        above["kind"] = json!("rect");
        scene["layers"].as_array_mut().unwrap().push(above);
        assert!(has_issue(
            &run(json!({"action":"audit","scenes":[scene]})),
            "foregroundOverlap"
        ));
    }
}
