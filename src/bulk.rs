use crate::Product;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};

const FIELDS: [&str; 6] = ["sku", "name_en", "name_ms", "price_myr", "cta_en", "cta_ms"];
const MAX_INPUT: usize = 4 * 1024 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request<'a> {
    v: u8,
    action: String,
    input: &'a str,
    delimiter: Option<String>,
    map: Option<BTreeMap<String, Option<i64>>>,
    #[serde(default)]
    base: Vec<Product>,
    #[serde(default)]
    board_ids: Vec<String>,
    #[serde(default)]
    allow_rm: bool,
    #[serde(default)]
    decimal_comma: bool,
    #[serde(default)]
    valid_only: bool,
    #[serde(default)]
    check_fit: bool,
    mode: Option<String>,
    base_digest: Option<String>,
}

#[derive(Clone, Serialize)]
struct Issue {
    record: usize,
    line: usize,
    column: Option<usize>,
    field: Option<&'static str>,
    code: &'static str,
    severity: &'static str,
    repair: &'static str,
    repair_ms: &'static str,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    metrics: Vec<FitMetric>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FitMetric {
    lang: &'static str,
    size: &'static str,
    requested_px: f32,
    fitted_px: Option<f32>,
    minimum_px: f32,
    fits: bool,
    reason: &'static str,
}

#[derive(Serialize)]
struct Row {
    record: usize,
    line: usize,
    cells: Vec<String>,
    sku: String,
    status: &'static str,
    product: Option<Product>,
    issues: Vec<Issue>,
}

fn issue(row: &mut Row, field: Option<usize>, map: &[Option<usize>; 6], code: &'static str) {
    let (repair, repair_ms) = match code {
        "sku" => ("Use 1–48 characters: A–Z, a–z, 0–9, dashes or underscores.", "Gunakan 1–48 aksara: A–Z, a–z, 0–9, sengkang atau garis bawah."),
        "duplicate" => ("Keep one row for each product code; letter case does not create a new code.", "Simpan satu baris bagi setiap kod produk; huruf besar atau kecil tidak menghasilkan kod baharu."),
        "board_collision" => ("Use a product code that is not used by an independent design.", "Gunakan kod produk yang tidak digunakan oleh reka bentuk bebas."),
        "price" => ("Enter a price with at most six whole digits and two decimal places, without separators for thousands.", "Masukkan harga dengan maksimum enam digit bulat dan dua tempat perpuluhan, tanpa pemisah ribu."),
        "missing" => ("Map this field for a new product; both languages are required.", "Padankan medan ini untuk produk baharu; kedua-dua bahasa diperlukan."),
        "blank" => ("Enter a value, or unmap this field to keep the existing value.", "Masukkan nilai, atau buang padanan medan ini untuk mengekalkan nilai sedia ada."),
        "text" => ("Use 1–240 UTF-8 bytes of text without control characters.", "Gunakan teks 1–240 bait UTF-8 tanpa aksara kawalan."),
        "columns" => ("Give this row the same number of cells as the header.", "Pastikan bilangan sel baris ini sama dengan pengepala."),
        "fit" => ("Shorten the text or choose a font supporting every character, then preview again.", "Pendekkan teks atau pilih fon yang menyokong setiap aksara, kemudian pratonton semula."),
        _ => unreachable!(),
    };
    row.issues.push(Issue {
        record: row.record,
        line: row.line,
        column: field.and_then(|f| map[f]),
        field: field.map(|f| FIELDS[f]),
        code,
        severity: "error",
        repair,
        repair_ms,
        metrics: Vec::new(),
    });
}

fn alias(header: &str) -> Option<usize> {
    let h = header.trim().to_ascii_lowercase().replace(['_', '-'], " ");
    let h = h.split_whitespace().collect::<Vec<_>>().join(" ");
    match h.as_str() {
        "sku" | "code" | "product code" | "kod" | "kod produk" => Some(0),
        "name" | "name en" | "english name" | "nama en" => Some(1),
        "name ms" | "name bm" | "nama" | "nama bm" | "nama ms" | "malay name" => Some(2),
        "price" | "price myr" | "price rm" | "harga" | "harga rm" | "harga myr" => Some(3),
        "cta en" | "english cta" | "action en" => Some(4),
        "cta ms" | "cta bm" | "malay cta" | "action ms" | "action bm" => Some(5),
        _ => None,
    }
}

fn column_map(
    headers: &[String],
    provided: &Option<BTreeMap<String, Option<i64>>>,
) -> Result<[Option<usize>; 6], String> {
    let mut map = [None; 6];
    if let Some(provided) = provided {
        for (field, value) in provided {
            let index = FIELDS
                .iter()
                .position(|f| f == field)
                .ok_or_else(|| format!("Unknown mapped field: {field}."))?;
            if let Some(value) = value {
                if *value == -1 {
                    continue;
                }
                if *value < 0 || *value >= headers.len() as i64 {
                    return Err(format!("Column for {field} is outside the table."));
                }
                map[index] = Some(*value as usize);
            }
        }
    } else {
        for (index, header) in headers.iter().enumerate() {
            if let Some(field) = alias(header) {
                if map[field].replace(index).is_some() {
                    return Err(format!(
                        "More than one header maps to {}. Choose columns explicitly.",
                        FIELDS[field]
                    ));
                }
            }
        }
    }
    let mut used = BTreeSet::new();
    for col in map.iter().flatten() {
        if !used.insert(*col) {
            return Err("Map each column to only one field.".into());
        }
    }
    Ok(map)
}

fn delimiter(input: &str, requested: Option<&str>) -> Result<u8, String> {
    match requested {
        Some("csv" | ",") => return Ok(b','),
        Some("tsv" | "\t") => return Ok(b'\t'),
        Some(_) => return Err("Choose CSV or TSV.".into()),
        None => (),
    }
    let mut quoted = false;
    let (mut comma, mut tab) = (false, false);
    for b in input.trim_start_matches(['\r', '\n']).bytes() {
        match b {
            b'"' => quoted = !quoted,
            b'\r' | b'\n' if !quoted => break,
            b',' if !quoted => comma = true,
            b'\t' if !quoted => tab = true,
            _ => (),
        }
    }
    match (comma, tab) {
        (true, false) => Ok(b','),
        (false, true) => Ok(b'\t'),
        (false, false) => Ok(b','),
        _ => Err("The header contains commas and tabs. Choose CSV or TSV explicitly.".into()),
    }
}

// csv intentionally accepts malformed quotes, so bound and validate the raw grammar first.
fn scan(input: &str, delimiter: u8) -> Result<Vec<usize>, String> {
    let bytes = input.as_bytes();
    let (mut i, mut state, mut cell, mut columns) = (0, 0u8, 0usize, 1usize);
    let (mut line, mut start, mut record_bytes) = (1, 1, 0usize);
    let mut starts = Vec::new();
    while i < bytes.len() {
        let b = bytes[i];
        let newline = b == b'\n' || b == b'\r';
        if state != 2 && (b == delimiter || newline) {
            if newline {
                if record_bytes > 0 {
                    starts.push(start);
                    if starts.len() > 1001 {
                        return Err("Import up to 1,000 product rows.".into());
                    }
                }
                columns = 1;
                record_bytes = 0;
                if b == b'\r' && bytes.get(i + 1) == Some(&b'\n') {
                    i += 1;
                }
                line += 1;
                start = line;
            } else {
                columns += 1;
                record_bytes += 1;
                if columns > 64 {
                    return Err("Use at most 64 columns.".into());
                }
            }
            state = 0;
            cell = 0;
        } else {
            match (state, b) {
                (0, b'"') => state = 2,
                (0, _) => state = 1,
                (1, b'"') => {
                    return Err(format!(
                        "Unexpected quote on line {line}. Quote the whole cell."
                    ))
                }
                (2, b'"') => state = 3,
                (3, b'"') => state = 2,
                (3, _) => {
                    return Err(format!(
                        "Unexpected text after a closing quote on line {line}."
                    ))
                }
                _ => (),
            }
            cell += 1;
            record_bytes += 1;
            if newline {
                if b == b'\r' && bytes.get(i + 1) == Some(&b'\n') {
                    i += 1;
                    cell += 1;
                    record_bytes += 1;
                }
                line += 1;
            }
            if cell > 8192 {
                return Err(format!("A cell on line {start} exceeds 8 KiB."));
            }
        }
        i += 1;
    }
    if state == 2 {
        return Err(format!("Unclosed quoted cell starting on line {start}."));
    }
    if record_bytes > 0 {
        starts.push(start);
    }
    if starts.len() > 1001 {
        return Err("Import up to 1,000 product rows.".into());
    }
    Ok(starts)
}

fn price(raw: &str, allow_rm: bool, comma: bool) -> Option<String> {
    let mut raw = raw.trim();
    if allow_rm
        && raw
            .get(..2)
            .is_some_and(|prefix| prefix.eq_ignore_ascii_case("rm"))
    {
        raw = raw[2..].trim();
    }
    let separator = if comma { ',' } else { '.' };
    let (whole, fraction) = raw
        .split_once(separator)
        .map_or((raw, None), |(w, f)| (w, Some(f)));
    if whole.is_empty() || whole.len() > 6 || !whole.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let fraction = match fraction {
        None => 0,
        Some(f) if (1..=2).contains(&f.len()) && f.bytes().all(|b| b.is_ascii_digit()) => {
            f.parse::<u32>().ok()? * if f.len() == 1 { 10 } else { 1 }
        }
        _ => return None,
    };
    let sen = whole.parse::<u32>().ok()? * 100 + fraction;
    Some(format!("{}.{:02}", sen / 100, sen % 100))
}

fn values(p: &Product) -> [&str; 6] {
    [
        &p.sku,
        &p.name_en,
        &p.name_ms,
        &p.price_myr,
        &p.cta_en,
        &p.cta_ms,
    ]
}

fn digest<T: Serialize>(value: &T) -> String {
    // A versioned deterministic stale-preview token, not an authentication hash.
    struct HashWriter(u64);
    impl std::io::Write for HashWriter {
        fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
            for &b in bytes {
                self.0 = (self.0 ^ b as u64).wrapping_mul(0x100000001b3);
            }
            Ok(bytes.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }
    let mut writer = HashWriter(0xcbf29ce484222325u64);
    serde_json::to_writer(&mut writer, value)
        .expect("JSON values serialize to the infallible digest writer");
    format!("bulk1-{:016x}", writer.0)
}

fn affected(p: &Product, fields: &[&str]) -> Vec<String> {
    let mut keys = Vec::new();
    for lang in ["en", "ms"] {
        if fields
            .iter()
            .any(|f| *f == "price_myr" || f.ends_with(lang))
        {
            for size in ["square", "portrait", "story"] {
                keys.push(format!("{}-{lang}-{size}", p.sku));
            }
        }
    }
    keys
}

fn fit(p: &Product) -> BTreeMap<usize, Vec<FitMetric>> {
    let mut errors = BTreeMap::<usize, Vec<FitMetric>>::new();
    for lang in ["en", "ms"] {
        for size in ["square", "portrait", "story"] {
            let scene = crate::make_scene(p, lang, size);
            for layer in scene
                .layers
                .iter()
                .filter(|l| matches!(l.id.as_str(), "title" | "price" | "cta"))
            {
                let (fitted_px, minimum_px, reason) =
                    match crate::outline::measure_bulk(layer, layer.kind == "button") {
                        Ok(m) if m.fits => continue,
                        Ok(m) => (Some(m.fitted_px), m.minimum_px, "text_fit"),
                        Err(_) => (None, layer.px.min(26.), "unsupported_glyph"),
                    };
                let field = match layer.id.as_str() {
                    "price" => 3,
                    "title" if lang == "en" => 1,
                    "title" => 2,
                    "cta" if lang == "en" => 4,
                    _ => 5,
                };
                errors.entry(field).or_default().push(FitMetric {
                    lang,
                    size,
                    requested_px: layer.px,
                    fitted_px,
                    minimum_px,
                    fits: false,
                    reason,
                });
            }
        }
    }
    errors
}

pub fn handle(value: Value) -> Result<Value, String> {
    if value["action"] == "detect" {
        return plain::detect(value);
    }
    if value["action"] == "preview" {
        return preview::handle(value);
    }
    if value["action"] == "plain" {
        return plain::handle(value);
    }
    if value["action"] == "preflightbatch" {
        return review::handle(value);
    }
    if value["action"] == "fit" {
        return preflight::handle(value);
    }
    let req = Request::deserialize(&value).map_err(|e| format!("Invalid bulk request: {e}"))?;
    if req.v != 1 || !matches!(req.action.as_str(), "inspect" | "plan") {
        return Err("Unsupported bulk request version or action.".into());
    }
    if req.mode.as_deref().is_some_and(|mode| mode != "upsert") {
        return Err("Only non-destructive upsert is supported.".into());
    }
    if req.input.len() > MAX_INPUT {
        return Err("Choose a UTF-8 table of at most 4 MiB.".into());
    }
    if req.base.len() > 1000 || req.board_ids.len() > 1000 {
        return Err("Use at most 1,000 products or independent boards.".into());
    }
    let mut base_keys = BTreeMap::new();
    for (index, p) in req.base.iter().enumerate() {
        crate::product_ok(p).map_err(|e| format!("Invalid existing catalogue: {e}"))?;
        if base_keys
            .insert(p.sku.to_ascii_lowercase(), index)
            .is_some()
        {
            return Err("The existing catalogue has duplicate product codes.".into());
        }
    }
    let board_keys: BTreeSet<_> = req
        .board_ids
        .iter()
        .map(|id| id.to_ascii_lowercase())
        .collect();
    let base_digest = digest(&json!({"base":req.base,"boardIds":board_keys}));
    if req
        .base_digest
        .as_ref()
        .is_some_and(|expected| *expected != base_digest)
    {
        return Err("The catalogue changed. Review a fresh preview.".into());
    }
    let input = req.input.strip_prefix('\u{feff}').unwrap_or(req.input);
    let delim = delimiter(input, req.delimiter.as_deref())?;
    let starts = scan(input, delim)?;
    if starts.len() < 2 {
        return Err("Add a header and at least one product row.".into());
    }
    let mut reader = csv::ReaderBuilder::new()
        .delimiter(delim)
        .has_headers(false)
        .flexible(true)
        .from_reader(input.as_bytes());
    let mut records = reader.records();
    let header = records
        .next()
        .ok_or("Add a header row.")?
        .map_err(|e| format!("Invalid table: {e}"))?;
    let headers: Vec<_> = header.iter().map(|s| s.trim().to_owned()).collect();
    let map = column_map(&headers, &req.map)?;
    let mut rows = Vec::new();
    for (index, record) in records.enumerate() {
        let record = record.map_err(|e| format!("Invalid table: {e}"))?;
        let cells: Vec<String> = record.iter().map(str::to_owned).collect();
        let mut row = Row {
            record: index + 1,
            line: *starts
                .get(index + 1)
                .ok_or("Invalid table record boundaries.")?,
            cells,
            sku: String::new(),
            status: "ready",
            product: None,
            issues: Vec::new(),
        };
        if row.cells.len() != headers.len() {
            issue(&mut row, None, &map, "columns");
        }
        row.sku = map[0]
            .and_then(|col| row.cells.get(col))
            .map(|s| s.trim().to_owned())
            .unwrap_or_default();
        let key = row.sku.to_ascii_lowercase();
        let old = base_keys.get(&key).map(|&i| &req.base[i]);
        let mut vals: [String; 6] = std::array::from_fn(|_| String::new());
        for f in 0..6 {
            if let Some(col) = map[f] {
                vals[f] = row
                    .cells
                    .get(col)
                    .map(|s| s.trim().to_owned())
                    .unwrap_or_default();
                if vals[f].is_empty() {
                    issue(&mut row, Some(f), &map, "blank");
                    continue;
                }
            } else if f != 0 && old.is_some() {
                vals[f] = values(old.unwrap())[f].to_owned();
                continue;
            } else {
                issue(&mut row, Some(f), &map, "missing");
                continue;
            }
            if f == 0 {
                if !crate::sku_ok(&vals[f]) {
                    issue(&mut row, Some(f), &map, "sku");
                }
            } else if f == 3 {
                match price(&vals[f], req.allow_rm, req.decimal_comma) {
                    Some(v) => vals[f] = v,
                    None => issue(&mut row, Some(f), &map, "price"),
                }
            } else if vals[f].len() > 240 || vals[f].contains(char::is_control) {
                issue(&mut row, Some(f), &map, "text");
            }
        }
        if board_keys.contains(&key) {
            issue(&mut row, Some(0), &map, "board_collision");
        }
        if let Some(old) = old {
            vals[0] = old.sku.clone();
        }
        let [sku, name_en, name_ms, price_myr, cta_en, cta_ms] = vals;
        let product = Product {
            sku,
            name_en,
            name_ms,
            price_myr,
            cta_en,
            cta_ms,
        };
        if row.issues.is_empty() && req.check_fit {
            for (field, metrics) in fit(&product) {
                issue(&mut row, Some(field), &map, "fit");
                row.issues.last_mut().unwrap().metrics = metrics;
            }
        }
        if row.issues.is_empty() {
            row.product = Some(product);
        }
        rows.push(row);
    }
    let mut occurrences = BTreeMap::<String, Vec<usize>>::new();
    for (index, row) in rows.iter().enumerate() {
        if !row.sku.is_empty() {
            occurrences
                .entry(row.sku.to_ascii_lowercase())
                .or_default()
                .push(index);
        }
    }
    for indexes in occurrences.values().filter(|v| v.len() > 1) {
        for &index in indexes {
            issue(&mut rows[index], Some(0), &map, "duplicate");
            rows[index].product = None;
        }
    }
    let mut products = req.base.clone();
    let mut changes = Vec::new();
    let mut all_affected = Vec::new();
    let (mut added, mut changed, mut unchanged, mut invalid) = (0, 0, 0, 0);
    for row in &mut rows {
        let Some(p) = &row.product else {
            row.status = "error";
            invalid += 1;
            continue;
        };
        let old_index = base_keys.get(&p.sku.to_ascii_lowercase());
        let before = old_index.map(|&i| &req.base[i]);
        let fields: Vec<_> = (1..6)
            .filter(|&f| before.is_none_or(|old| values(old)[f] != values(p)[f]))
            .map(|f| FIELDS[f])
            .collect();
        let kind = if let Some(&i) = old_index {
            products[i] = p.clone();
            if fields.is_empty() {
                unchanged += 1;
                "unchanged"
            } else {
                changed += 1;
                "changed"
            }
        } else {
            products.push(p.clone());
            added += 1;
            "added"
        };
        let affected = affected(p, &fields);
        all_affected.extend(affected.clone());
        changes.push(json!({"sku":p.sku,"kind":kind,"fields":fields,"before":before,"after":p,"affected":affected}));
    }
    if products.len() > 1000 {
        return Err(
            "The merged catalogue exceeds 1,000 products. No products were removed.".into(),
        );
    }
    let issues: Vec<_> = rows.iter().flat_map(|r| r.issues.iter().cloned()).collect();
    let ready = rows.len() - invalid;
    let fit_invalid = rows
        .iter()
        .filter(|row| row.issues.iter().any(|issue| issue.code == "fit"))
        .count();
    let map: BTreeMap<_, _> = FIELDS.into_iter().zip(map).collect();
    let mut result = json!({
        "v":1,"headers":headers,"map":map,"delimiter":if delim == b',' {"csv"} else {"tsv"},
        "products":products,"changes":changes,"issues":issues,"baseDigest":base_digest,
        "canApply":ready > 0 && fit_invalid == 0 && (invalid == 0 || req.valid_only),"fitChecked":req.check_fit,
        "summary":{"ready":ready,"invalid":invalid,"added":added,"changed":changed,"unchanged":unchanged,"excluded":if req.valid_only { invalid - fit_invalid } else { 0 },"total":products.len()},
        "affected":all_affected,"approvedKeysToClear":all_affected
    });
    result["rows"] = Value::Array(
        rows.into_iter()
            .map(|mut row| {
                let cells = std::mem::take(&mut row.cells);
                let mut value =
                    serde_json::to_value(row).expect("validated row metadata serializes to JSON");
                value["cells"] = Value::Array(cells.into_iter().map(Value::String).collect());
                value
            })
            .collect(),
    );
    drop(req);
    let mut digest_input = value;
    if let Some(object) = digest_input.as_object_mut() {
        object.remove("op");
        object.remove("action");
        object.remove("seq");
        object.remove("baseDigest");
    }
    // Reuse canonical Value ordering without copying the source or serializing products twice.
    let payload = BTreeMap::from([
        ("issues", &result["issues"]),
        ("products", &result["products"]),
        ("request", &digest_input),
    ]);
    result["digest"] = json!(digest(&payload));
    Ok(result)
}

#[cfg(test)]
mod tests;

mod plain;
mod preflight;
mod preview;
mod review;
