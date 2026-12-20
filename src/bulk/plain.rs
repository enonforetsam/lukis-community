use crate::Product;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Deserialize)]
struct Request<'a> {
    v: u8,
    input: &'a str,
    #[serde(default)]
    base: Vec<Product>,
}

#[derive(Clone, Serialize)]
struct Issue {
    record: usize,
    line: usize,
    code: &'static str,
    repair: &'static str,
    repair_ms: &'static str,
}

#[derive(Clone, Serialize)]
struct Candidate {
    sku: String,
    name_en: String,
    name_ms: String,
    distance: usize,
    kind: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Row {
    record: usize,
    line: usize,
    raw: String,
    name: String,
    price: Option<String>,
    matched_sku: Option<String>,
    candidates: Vec<Candidate>,
    candidate_count: usize,
    status: &'static str,
    issues: Vec<Issue>,
}

fn issue(row: &mut Row, code: &'static str) {
    let (repair, repair_ms) = match code {
        "price" => ("End this line with one price, such as RM 3.50. Do not use signs or thousands separators.", "Akhiri baris ini dengan satu harga, seperti RM 3.50. Jangan gunakan tanda positif, negatif atau pemisah ribu."),
        "multiple_numbers" => ("This line contains more than one number. Confirm the product and its selling price in the table.", "Baris ini mengandungi lebih daripada satu nombor. Sahkan produk dan harga jualannya dalam jadual."),
        "name" => ("Add a product name before the price, without formulas or control characters.", "Tambah nama produk sebelum harga, tanpa formula atau aksara kawalan."),
        "unmatched" => ("No existing product matches. Supply a code, both names and both button texts in the table.", "Tiada produk sedia ada yang sepadan. Isi kod, kedua-dua nama dan kedua-dua teks butang dalam jadual."),
        "ambiguous" => ("More than one product may match. Choose the correct product in the table.", "Lebih daripada satu produk mungkin sepadan. Pilih produk yang betul dalam jadual."),
        "suggestion" => ("A similar name was found. Confirm the product; this suggestion has not been selected.", "Nama yang hampir sama ditemui. Sahkan produk; cadangan ini belum dipilih."),
        "duplicate" => ("Several lines refer to the same product code. Keep one confirmed price per product.", "Beberapa baris merujuk kod produk yang sama. Simpan satu harga yang disahkan bagi setiap produk."),
        _ => unreachable!(),
    };
    row.issues.push(Issue {
        record: row.record,
        line: row.line,
        code,
        repair,
        repair_ms,
    });
}

fn normalize(name: &str) -> String {
    let mut normalized = String::new();
    let mut gap = false;
    for c in name.chars().flat_map(char::to_lowercase) {
        if c.is_alphanumeric() {
            if gap && !normalized.is_empty() {
                normalized.push(' ');
            }
            normalized.push(c);
            gap = false;
        } else {
            gap = true;
        }
    }
    normalized
}

fn one_edit(a: &[char], b: &[char]) -> bool {
    if a.len().abs_diff(b.len()) > 1 {
        return false;
    }
    let (mut i, mut j, mut edits) = (0, 0, 0);
    while i < a.len() && j < b.len() {
        if a[i] == b[j] {
            i += 1;
            j += 1;
            continue;
        }
        edits += 1;
        if edits > 1 {
            return false;
        }
        if a.len() >= b.len() {
            i += 1;
        }
        if b.len() >= a.len() {
            j += 1;
        }
    }
    edits + usize::from(i < a.len() || j < b.len()) <= 1
}

fn split(line: &str) -> Result<(String, String), &'static str> {
    let text = line.trim().trim_start_matches(['•', '·']).trim();
    if text.starts_with(['=', '+', '-', '@']) || text.chars().any(|c| c.is_control() && c != '\t') {
        return Err("name");
    }
    let start = text
        .char_indices()
        .rev()
        .take_while(|(_, c)| c.is_ascii_digit() || matches!(c, '.' | ','))
        .last()
        .map(|(i, _)| i)
        .ok_or("price")?;
    let amount = &text[start..];
    let price = super::price(amount, false, amount.contains(',')).ok_or("price")?;
    let mut name = text[..start].trim_end();
    let mut currency = false;
    if name.len() >= 2
        && name
            .get(name.len() - 2..)
            .is_some_and(|s| s.eq_ignore_ascii_case("rm"))
    {
        let before = &name[..name.len() - 2];
        if before.is_empty()
            || before
                .chars()
                .last()
                .is_some_and(|c| c.is_whitespace() || matches!(c, ':' | '=' | '-' | '–' | '—'))
        {
            name = before.trim_end();
            currency = true;
        }
    }
    if name.ends_with(['-', '–', '—']) {
        let (position, _) = name.char_indices().last().unwrap();
        let before = &name[..position];
        if !currency
            || !before.chars().last().is_some_and(char::is_whitespace)
            || !text[name.len()..start].starts_with(char::is_whitespace)
        {
            return Err("price");
        }
        name = before.trim_end();
    }
    name = name.trim_end_matches([':', '=']).trim();
    if name.is_empty()
        || name.len() > 240
        || normalize(name).is_empty()
        || name.ends_with(['+', '-', '/', '*', '%', '@'])
    {
        return Err("name");
    }
    if name.chars().any(char::is_numeric) {
        return Err("multiple_numbers");
    }
    Ok((name.to_owned(), price))
}

pub(super) fn detect(value: Value) -> Result<Value, String> {
    #[derive(Deserialize)]
    struct DetectRequest<'a> {
        v: u8,
        input: &'a str,
    }
    let req = DetectRequest::deserialize(&value)
        .map_err(|e| format!("Invalid source detection request: {e}"))?;
    if req.v != 1 {
        return Err("Unsupported source detection version.".into());
    }
    if req.input.len() > super::MAX_INPUT {
        return Err("Paste at most 4 MiB of UTF-8 text.".into());
    }
    let input = req.input.strip_prefix('\u{feff}').unwrap_or(req.input);
    let first = input
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or("");
    let table_syntax = first.contains([',', '\t', '"']);
    if table_syntax {
        // Header aliases take precedence so malformed tables still reach strict table validation.
        for delimiter in [b',', b'\t'] {
            let mut reader = csv::ReaderBuilder::new()
                .delimiter(delimiter)
                .has_headers(false)
                .flexible(true)
                .from_reader(first.as_bytes());
            if let Some(Ok(record)) = reader.records().next() {
                if record.iter().any(|cell| super::alias(cell).is_some()) {
                    return Ok(json!({"kind":"table"}));
                }
            }
        }
        if first.contains('"') || split(first).is_err() {
            return Ok(json!({"kind":"table"}));
        }
    }
    Ok(json!({"kind":"plain"}))
}

pub(super) fn handle(value: Value) -> Result<Value, String> {
    let req = Request::deserialize(&value)
        .map_err(|e| format!("Invalid plain price-list request: {e}"))?;
    if req.v != 1 {
        return Err("Unsupported plain price-list version.".into());
    }
    if req.input.len() > super::MAX_INPUT {
        return Err("Paste at most 4 MiB of UTF-8 text.".into());
    }
    if req.base.len() > 1000 {
        return Err("Use at most 1,000 existing products.".into());
    }
    let mut keys = BTreeSet::new();
    let mut index = BTreeMap::<String, BTreeSet<usize>>::new();
    for (i, p) in req.base.iter().enumerate() {
        crate::product_ok(p)?;
        if !keys.insert(p.sku.to_ascii_lowercase()) {
            return Err("The existing catalogue has duplicate product codes.".into());
        }
        for name in [&p.name_en, &p.name_ms] {
            let name = normalize(name);
            if !name.is_empty() {
                index.entry(name).or_default().insert(i);
            }
        }
    }
    let fuzzy: Vec<_> = index
        .iter()
        .map(|(name, ids)| (name.chars().collect::<Vec<_>>(), ids))
        .collect();
    let input = req.input.strip_prefix('\u{feff}').unwrap_or(req.input);
    let mut lines = Vec::new();
    for (line, raw) in input.split_terminator('\n').enumerate() {
        if line >= 1000 {
            return Err("Paste at most 1,000 physical lines.".into());
        }
        let raw = raw.strip_suffix('\r').unwrap_or(raw);
        if raw.len() > 8192 {
            return Err(format!("Line {} exceeds 8 KiB.", line + 1));
        }
        if !raw.trim().is_empty() {
            lines.push((line + 1, raw));
        }
    }
    if lines.is_empty() {
        return Err("Add at least one product name and price.".into());
    }
    let mut rows = Vec::with_capacity(lines.len());
    let mut matched = Vec::with_capacity(lines.len());
    let mut matches = BTreeMap::<String, (bool, usize, Vec<usize>)>::new();
    for (line, raw) in lines {
        let mut row = Row {
            record: rows.len() + 1,
            line,
            raw: raw.into(),
            name: String::new(),
            price: None,
            matched_sku: None,
            candidates: Vec::new(),
            candidate_count: 0,
            status: "invalid",
            issues: Vec::new(),
        };
        let mut chosen = None;
        match split(raw) {
            Err(code) => issue(&mut row, code),
            Ok((name, price)) => {
                row.name = name;
                row.price = Some(price);
                let normalized = normalize(&row.name);
                let (exact, total, candidates) =
                    matches.entry(normalized.clone()).or_insert_with(|| {
                        let mut candidates = BTreeSet::<usize>::new();
                        let exact = index.get(&normalized);
                        if let Some(ids) = exact {
                            candidates.extend(ids.iter().copied());
                        } else {
                            let chars: Vec<_> = normalized.chars().collect();
                            if chars.len() >= 6 {
                                for (candidate, ids) in &fuzzy {
                                    if candidate.len() >= 6
                                        && candidate.first() == chars.first()
                                        && one_edit(&chars, candidate)
                                    {
                                        candidates.extend(ids.iter().copied());
                                    }
                                }
                            }
                        }
                        (
                            exact.is_some(),
                            candidates.len(),
                            candidates.into_iter().take(16).collect(),
                        )
                    });
                row.candidate_count = *total;
                for &i in candidates.iter() {
                    let p = &req.base[i];
                    row.candidates.push(Candidate {
                        sku: p.sku.clone(),
                        name_en: p.name_en.clone(),
                        name_ms: p.name_ms.clone(),
                        distance: usize::from(!*exact),
                        kind: if *exact { "exact" } else { "fuzzy" },
                    });
                }
                if *total == 1 && *exact {
                    let i = *candidates.first().unwrap();
                    chosen = Some(i);
                    row.matched_sku = Some(req.base[i].sku.clone());
                    row.status = "matched";
                } else if *total > 1 {
                    row.status = "ambiguous";
                    issue(&mut row, "ambiguous");
                } else {
                    row.status = "unmatched";
                    issue(
                        &mut row,
                        if candidates.is_empty() {
                            "unmatched"
                        } else {
                            "suggestion"
                        },
                    );
                }
            }
        }
        matched.push(chosen);
        rows.push(row);
    }
    let mut duplicates = BTreeMap::<usize, Vec<usize>>::new();
    for (row, chosen) in matched.iter().enumerate() {
        if let Some(i) = chosen {
            duplicates.entry(*i).or_default().push(row);
        }
    }
    for group in duplicates.values().filter(|g| g.len() > 1) {
        for &i in group {
            rows[i].status = "invalid";
            issue(&mut rows[i], "duplicate");
        }
    }
    let mut writer = csv::WriterBuilder::new()
        .delimiter(b'\t')
        .from_writer(Vec::new());
    writer
        .write_record(super::FIELDS)
        .map_err(|e| e.to_string())?;
    for (row, chosen) in rows.iter().zip(matched) {
        let mut fields = [""; 6];
        fields[3] = row.price.as_deref().unwrap_or("");
        if let Some(i) = chosen {
            fields = super::values(&req.base[i]);
            fields[3] = row.price.as_deref().unwrap_or("");
        }
        writer.write_record(fields).map_err(|e| e.to_string())?;
    }
    let tsv = String::from_utf8(writer.into_inner().map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    let issues: Vec<_> = rows.iter().flat_map(|r| r.issues.iter().cloned()).collect();
    let count = |status| rows.iter().filter(|r| r.status == status).count();
    Ok(
        json!({"v":1,"action":"plain","rows":rows,"issues":issues,"inputTSV":tsv,
        "summary":{"matched":count("matched"),"unmatched":count("unmatched"),"ambiguous":count("ambiguous"),"invalid":count("invalid"),"total":rows.len()},
        "needsConfirmation":true,"canApply":false,"digest":super::digest(&value)}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    fn p(sku: &str, en: &str, ms: &str) -> Product {
        Product {
            sku: sku.into(),
            name_en: en.into(),
            name_ms: ms.into(),
            price_myr: "1.00".into(),
            cta_en: "Order now".into(),
            cta_ms: "Pesan sekarang".into(),
        }
    }
    fn run(input: &str, base: Vec<Product>) -> Value {
        crate::bulk::handle(json!({"v":1,"action":"plain","input":input,"base":base})).unwrap()
    }

    #[test]
    fn twenty_messy_english_malay_lines_are_conservative() {
        let base = vec![
            p("A", "Black coffee", "Kopi O"),
            p("B", "Pulled tea", "Teh tarik"),
            p("C", "Chicken rice", "Nasi lemak ayam"),
        ];
        for (text, sku, amount) in [
            ("Kopi O2.50", "A", "2.50"),
            ("Teh tarik - RM3", "B", "3.00"),
            ("Nasi lemak ayam8.90", "C", "8.90"),
            ("  kopi-o  RM 2.5  ", "A", "2.50"),
            ("BLACK COFFEE: 3", "A", "3.00"),
            ("Pulled tea\t4.20", "B", "4.20"),
            ("teh tarik = RM 3,50", "B", "3.50"),
            ("• Kopi O 0.90", "A", "0.90"),
            ("Kopi O — RM 2.90", "A", "2.90"),
            ("Nasi lemak ayam : 0008.9", "C", "8.90"),
            ("Teh tarik rm3", "B", "3.00"),
            ("Kopi O 2,50", "A", "2.50"),
            ("Chicken rice 9.00", "C", "9.00"),
            ("black   coffee 4", "A", "4.00"),
            ("Teh-tarik 3.00", "B", "3.00"),
            ("Kopi O = 2.00", "A", "2.00"),
            ("TEH TARIK RM0", "B", "0.00"),
            ("Nasi lemak ayam RM 999999.99", "C", "999999.99"),
            ("\u{feff}Kopi O 3.90\r\n", "A", "3.90"),
            ("\nTeh tarik 3.9\n", "B", "3.90"),
        ] {
            let out = run(text, base.clone());
            assert_eq!(out["rows"][0]["matchedSku"], sku, "{text}: {out}");
            assert_eq!(out["rows"][0]["price"], amount, "{text}");
            assert_eq!(out["canApply"], false);
        }
    }

    #[test]
    fn suspicious_amounts_formulas_and_units_never_match() {
        for text in [
            "Tea -3",
            "Tea - 3",
            "Tea RM-3",
            "Tea +3",
            "Tea 1,299.00",
            "Tea 1.299,00",
            "Tea 1,299",
            "Tea 1e3",
            "Tea 3.50 each",
            "Tea RM 2 RM 3",
            "Tea 2 for 5",
            "Tea 2.50 / 3.50",
            "=Tea 3",
            "+Tea 3",
            "@Tea 3",
            "Tea 3%",
            "Tea 1000000",
            "Tea .50",
            "Tea 2..50",
            "Tea 3.000",
            "Tea /3",
            "Tea + RM3",
        ] {
            let out = run(text, vec![p("A", "Tea", "Teh")]);
            assert_eq!(out["rows"][0]["status"], "invalid", "{text}: {out}");
            assert!(out["rows"][0]["matchedSku"].is_null());
        }
    }

    #[test]
    fn no_invented_translation_exact_ties_and_fuzzy_require_confirmation() {
        let base = vec![
            p("A", "Kaya toast", "Roti kaya"),
            p("B", "Kaya-toast", "Roti bakar"),
        ];
        let out = run("Kaya toast 3\nKaya toas 4\nCendol 5", base);
        assert_eq!(out["rows"][0]["status"], "ambiguous");
        assert_eq!(out["rows"][1]["status"], "ambiguous");
        assert_eq!(out["rows"][2]["status"], "unmatched");
        for row in out["rows"].as_array().unwrap() {
            assert!(row["matchedSku"].is_null());
        }
        let mut reader = csv::ReaderBuilder::new()
            .delimiter(b'\t')
            .from_reader(out["inputTSV"].as_str().unwrap().as_bytes());
        for row in reader.records() {
            let row = row.unwrap();
            for i in [0, 1, 2, 4, 5] {
                assert_eq!(&row[i], "");
            }
        }
        let out = run("Kaya toas 3", vec![p("A", "Kaya toast", "Roti kaya")]);
        assert_eq!(out["rows"][0]["status"], "unmatched");
        assert_eq!(out["rows"][0]["candidates"][0]["kind"], "fuzzy");
    }

    #[test]
    fn duplicates_and_generated_tsv_preserve_exact_catalogue_copy() {
        let base = vec![p("001", "Black coffee", "Kopi O")];
        let out = run("Kopi O2.50\n\nBLACK COFFEE RM3", base.clone());
        assert_eq!(out["summary"]["invalid"], 2);
        assert_eq!(out["rows"][1]["line"], 3);
        assert!(out["rows"]
            .as_array()
            .unwrap()
            .iter()
            .all(|r| r["issues"][0]["code"] == "duplicate"));
        let inspected = crate::bulk::handle(
            json!({"v":1,"action":"inspect","input":out["inputTSV"],"base":base}),
        )
        .unwrap();
        assert_eq!(inspected["canApply"], false);
        let out = run("Kopi O2.50", vec![p("001", "Black coffee", "Kopi O")]);
        let inspected =
            crate::bulk::handle(json!({"v":1,"action":"inspect","input":out["inputTSV"]})).unwrap();
        assert_eq!(inspected["products"][0]["name_en"], "Black coffee");
        assert_eq!(inspected["products"][0]["price_myr"], "2.50");
    }

    #[test]
    fn bounds_and_short_names_prevent_unsafe_guesses() {
        for input in [
            "x".repeat(super::super::MAX_INPUT + 1),
            "x".repeat(8193),
            "Tea 1\n".repeat(1001),
            format!("{}\nTea 2", "Tea 1\n".repeat(1000)),
            String::new(),
        ] {
            assert!(handle(json!({"v":1,"input":input})).is_err());
        }
        let out = run("Teh 3", vec![p("A", "Tea", "Teh ais")]);
        assert_eq!(out["rows"][0]["status"], "unmatched");
        assert_eq!(out["rows"][0]["candidates"], json!([]));
        assert_eq!(
            run(&"Tea 1\n".repeat(1000), vec![])["summary"]["total"],
            1000
        );
    }

    #[test]
    fn ambiguous_candidate_payload_is_bounded_without_hiding_total() {
        let out = run(
            "Kopi O2.50",
            (0..1000)
                .map(|i| p(&format!("K{i}"), "Black coffee", "Kopi O"))
                .collect(),
        );
        assert_eq!(out["rows"][0]["status"], "ambiguous");
        assert_eq!(out["rows"][0]["candidateCount"], 1000);
        assert_eq!(out["rows"][0]["candidates"].as_array().unwrap().len(), 16);
        assert!(out["rows"][0]["matchedSku"].is_null());
    }

    #[test]
    #[cfg(not(target_arch = "wasm32"))]
    #[ignore = "bounded native 1000-line / 1000-product fuzzy stress pilot"]
    fn worst_fuzzy_timing() {
        let prefix = "a".repeat(237);
        let name = |n: usize| {
            format!(
                "{prefix}{}{}{}",
                (b'a' + (n / 676) as u8) as char,
                (b'a' + ((n / 26) % 26) as u8) as char,
                (b'a' + (n % 26) as u8) as char
            )
        };
        for mode in [
            "2000-distinct-long-names",
            "1000-candidates-per-line",
            "1000-distinct-queries",
        ] {
            let query = if mode == "1000-distinct-queries" {
                (4000..5000)
                    .map(|i| format!("{} 3.50\n", name(i)))
                    .collect::<String>()
            } else {
                format!("{prefix}zzz 3.50\n").repeat(1000)
            };
            let base: Vec<_> = (0..1000)
                .map(|i| {
                    if mode != "1000-candidates-per-line" {
                        p(&format!("K{i}"), &name(i * 2), &name(i * 2 + 1))
                    } else {
                        p(
                            &format!("K{i}"),
                            &format!("{prefix}zzy"),
                            &format!("{prefix}zzx"),
                        )
                    }
                })
                .collect();
            let request = json!({"v":1,"action":"plain","input":query,"base":base});
            let started = std::time::Instant::now();
            let result = crate::bulk::handle(request).unwrap();
            let elapsed = started.elapsed();
            assert_eq!(result["rows"].as_array().unwrap().len(), 1000);
            let max_candidates = result["rows"]
                .as_array()
                .unwrap()
                .iter()
                .map(|r| r["candidates"].as_array().unwrap().len())
                .max()
                .unwrap();
            assert!(max_candidates <= 16);
            if mode == "1000-candidates-per-line" {
                assert_eq!(result["rows"][0]["candidateCount"], 1000);
                assert_eq!(max_candidates, 16);
            }
            let bytes = serde_json::to_vec(&result).unwrap();
            let expected = match mode {
                "2000-distinct-long-names" => {
                    "ab1788149d4f000a1e5c8f890452f29f381b058e7edb355c7c864dcca114906a"
                }
                "1000-candidates-per-line" => {
                    "9d7839860e2191f46bc0685be9fed7409bd7ab7f94638bf4af0e70afb4b1c311"
                }
                _ => "a52384e523d10e2c5e58f84e609e77e7748cd00137b1bae1bcb97b538219c312",
            };
            assert_eq!(blake3::hash(&bytes).to_hex().as_str(), expected);
            eprintln!("plain stress {mode}: {:.2}ms, input={} bytes, output={} bytes, max listed candidates={max_candidates}, output_hash={}",elapsed.as_secs_f64()*1000.,query.len(),bytes.len(),blake3::hash(&bytes));
        }
    }

    #[test]
    fn cache_reuses_only_normalized_matching_not_prices_rows_or_duplicate_state() {
        let base = vec![
            p("A", "Black coffee", "Kopi O"),
            p("B", "Kaya toast", "Roti kaya"),
        ];
        let out = run("Kopi O2.50\nKOPI-O 4\nKaya toas 3\nKAYA-TOAS 5", base);
        assert_eq!(out["rows"][0]["price"], "2.50");
        assert_eq!(out["rows"][1]["price"], "4.00");
        assert_eq!(out["rows"][0]["status"], "invalid");
        assert_eq!(out["rows"][1]["status"], "invalid");
        assert_eq!(out["rows"][2]["candidates"], out["rows"][3]["candidates"]);
        assert_eq!(out["rows"][2]["price"], "3.00");
        assert_eq!(out["rows"][3]["price"], "5.00");
        assert_eq!(out["rows"][2]["issues"][0]["record"], 3);
        assert_eq!(out["rows"][3]["issues"][0]["record"], 4);
        let fresh = run("Kopi O2.50", vec![p("OTHER", "Black coffee", "Kopi O")]);
        assert_eq!(fresh["rows"][0]["matchedSku"], "OTHER");
        assert_eq!(fresh["rows"][0]["status"], "matched");
    }

    #[test]
    fn detection_preserves_headers_and_recognizes_punctuated_price_lines() {
        for input in [
            "Kopi O\t2.50\nTeh tarik\t3.00",
            "Kopi O, ais RM2.50",
            "Kopi O2.50",
            "Teh tarik - RM3",
            "Kopi O 2,50",
            "\n\r\nKopi O\tRM 2.50",
            "Tea -3",
            "",
        ] {
            assert_eq!(
                detect(json!({"v":1,"input":input})).unwrap()["kind"],
                "plain",
                "{input}"
            );
        }
        for input in [
            "\n\r\nsku,price_myr\nK17,3",
            "\u{feff}\nCode,Amount\nK17,3",
            "\"sku\",\"price_myr\"\nK17,3",
            "\"Code\",\"Amount\"\nK17,3",
            "Product,Cost\nTea,3",
            "Kod\tHarga\nK17\t3",
            "sku,\"price_myr\nK17,3",
            "\"Code,Amount\nK17,3",
            "sku,price_myr,3",
            "Tea,Teh,3,Order,Pesan",
        ] {
            assert_eq!(
                detect(json!({"v":1,"input":input})).unwrap()["kind"],
                "table",
                "{input}"
            );
        }
    }

    #[test]
    fn detection_enforces_request_version_type_and_input_bound() {
        for request in [
            json!({"v":2,"input":"Tea 3"}),
            json!({"v":1,"input":false}),
            json!({"v":1,"input":"x".repeat(super::super::MAX_INPUT+1)}),
        ] {
            assert!(detect(request).is_err());
        }
        assert_eq!(
            detect(json!({"v":1,"input":"x".repeat(super::super::MAX_INPUT)})).unwrap()["kind"],
            "plain"
        );
    }
}
