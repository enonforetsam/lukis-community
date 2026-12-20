use super::*;

const HEADER: &str = "sku,name_en,name_ms,price_myr,cta_en,cta_ms\n";

fn product(sku: &str) -> Product {
    Product {
        sku: sku.into(),
        name_en: "Kaya Toast".into(),
        name_ms: "Roti Kaya".into(),
        price_myr: "12.90".into(),
        cta_en: "Order now".into(),
        cta_ms: "Pesan sekarang".into(),
    }
}

fn request(input: &str) -> Value {
    json!({"v":1,"action":"inspect","input":input})
}
fn inspect(input: &str) -> Value {
    handle(request(input)).unwrap()
}
fn csv(sku: &str, price: &str) -> String {
    format!("{HEADER}{sku},Kaya Toast,Roti Kaya,{price},Order now,Pesan sekarang\n")
}
fn codes(result: &Value) -> Vec<&str> {
    result["issues"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["code"].as_str().unwrap())
        .collect()
}

#[test]
fn canonical_bom_crlf_aliases_and_leading_zero() {
    let out = inspect("\u{feff}Kod,Name,Nama BM,Harga,CTA EN,CTA BM\r\n001,Kaya Toast,Roti Kaya,12.9,Order now,Pesan sekarang\r\n");
    assert_eq!(out["products"][0]["sku"], "001");
    assert_eq!(out["products"][0]["price_myr"], "12.90");
    assert_eq!(out["rows"][0]["line"], 2);
    assert_eq!(out["canApply"], true);
    assert_eq!(out["affected"].as_array().unwrap().len(), 6);
}

#[test]
fn strict_prices_use_integer_sen() {
    for (input, expected) in [
        ("0", "0.00"),
        ("00012.9", "12.90"),
        ("999999.99", "999999.99"),
        (" 12.90 ", "12.90"),
    ] {
        assert_eq!(price(input, false, false).as_deref(), Some(expected));
    }
    for input in [
        "+1", "-1", "1e2", "NaN", "1000000", "1.234", "1.", ".90", "1,299.00", "RM12.90", "12,90",
        "1 299", "١٢",
    ] {
        assert_eq!(price(input, false, false), None, "{input}");
    }
    assert_eq!(price("rm 12.90", true, false).as_deref(), Some("12.90"));
    assert_eq!(price("RM 12,9", true, true).as_deref(), Some("12.90"));
    for input in ["1.299,00", "1,299", "12.90", "RM RM 12,90"] {
        assert_eq!(price(input, true, true), None);
    }
    let mut req = request(
        "Kod\tName\tNama BM\tHarga\tCTA EN\tCTA BM\nK17\tToast\tRoti\tRM 12,90\tOrder\tPesan",
    );
    req["allowRm"] = json!(true);
    req["decimalComma"] = json!(true);
    let out = handle(req).unwrap();
    assert_eq!(out["delimiter"], "tsv");
    assert_eq!(out["products"][0]["price_myr"], "12.90");
}

#[test]
fn non_destructive_partial_updates_preserve_order_and_casing() {
    let mut req = request("Kod,Harga\nk17,10.90\n");
    req["base"] = json!([product("K01"), product("K17"), product("K30")]);
    let out = handle(req).unwrap();
    let products = out["products"].as_array().unwrap();
    assert_eq!(products.len(), 3);
    assert_eq!(products[1]["sku"], "K17");
    assert_eq!(products[1]["price_myr"], "10.90");
    assert_eq!(products[1]["cta_ms"], "Pesan sekarang");
    assert_eq!(out["changes"][0]["fields"], json!(["price_myr"]));
    assert_eq!(out["affected"].as_array().unwrap().len(), 6);
    assert_eq!(out["affected"][0], "K17-en-square");
}

#[test]
fn locale_only_changes_three_and_reorder_changes_nothing() {
    let mut req = request("sku,cta_ms\nK17,Jom pesan\n");
    req["base"] = json!([product("K17")]);
    let out = handle(req).unwrap();
    assert_eq!(
        out["affected"],
        json!(["K17-ms-square", "K17-ms-portrait", "K17-ms-story"])
    );
    let mut req = request("sku,price_myr\nK30,12.90\nK17,12.90\n");
    req["base"] = json!([product("K17"), product("K30")]);
    let out = handle(req).unwrap();
    assert_eq!(out["affected"], json!([]));
    assert_eq!(out["summary"]["unchanged"], 2);
    assert_eq!(out["products"][0]["sku"], "K17");
}

#[test]
fn mapped_blank_is_not_inheritance_and_missing_locales_block_new() {
    let mut req = request("sku,price_myr\nK17,\n");
    req["base"] = json!([product("K17")]);
    let out = handle(req).unwrap();
    assert!(codes(&out).contains(&"blank"));
    assert_eq!(out["canApply"], false);
    assert_eq!(out["products"][0]["price_myr"], "12.90");
    let out = inspect("sku,price_myr\nK18,10.90\n");
    assert_eq!(
        codes(&out),
        vec!["missing", "missing", "missing", "missing"]
    );
    assert_eq!(out["canApply"], false);
}

#[test]
fn explicit_mapping_and_duplicate_mappings() {
    let mut req = request("a,b,c,d,e,f\nK17,Toast,Roti,12.90,Order,Pesan\n");
    req["map"] = json!({"sku":0,"name_en":1,"name_ms":2,"price_myr":3,"cta_en":4,"cta_ms":5});
    assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
    req["map"]["cta_ms"] = json!(4);
    assert!(handle(req.clone()).is_err());
    req["map"]["cta_ms"] = json!(6);
    assert!(handle(req.clone()).is_err());
    req["map"]["cta_ms"] = json!(4294967296i64);
    assert!(handle(req.clone()).is_err());
    req["map"]["cta_ms"] = json!(-2);
    assert!(handle(req).is_err());
    assert!(handle(request("sku,Kod\nK17,K18")).is_err());
}

#[test]
fn explicit_unmapped_price_inherits_even_in_decimal_comma_mode() {
    let mut req = request("sku,ignored\nK17,\n");
    req["map"] = json!({"sku":0,"price_myr":null,"name_en":-1});
    req["base"] = json!([product("K17")]);
    req["decimalComma"] = json!(true);
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["summary"]["unchanged"], 1);
}

#[test]
fn case_folded_duplicates_flag_every_occurrence_even_if_other_cells_invalid() {
    let out = inspect(&format!("{HEADER}K17,Toast,Roti,12.90,Order,Pesan\nk17,Toast,Roti,no,Order,Pesan\nK17,Toast,Roti,12.90,Order,Pesan\n"));
    assert_eq!(out["summary"]["invalid"], 3);
    assert_eq!(out["products"], json!([]));
    for row in out["rows"].as_array().unwrap() {
        assert!(row["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["code"] == "duplicate"));
        assert_eq!(row["product"], Value::Null);
    }
}

#[test]
fn independent_board_collision_and_invalid_base_are_rejected() {
    let mut req = request(&csv("K17", "12.90"));
    req["boardIds"] = json!(["k17"]);
    let out = handle(req).unwrap();
    assert!(codes(&out).contains(&"board_collision"));
    let mut req = request(&csv("K17", "12.90"));
    req["base"] = json!([product("K17"), product("k17")]);
    assert!(handle(req).is_err());
}

#[test]
fn quoted_commas_literal_formulas_and_multiline_source_positions() {
    let out = inspect(&format!("{HEADER}K17,\"Tea, hot\",Roti,12.90,=SUM(A1),Pesan\nK18,\"two\nlines\",Roti,12.90,Order,Pesan\nK19,Tea,Roti,no,Order,Pesan\n"));
    assert_eq!(out["rows"][0]["product"]["name_en"], "Tea, hot");
    assert_eq!(out["rows"][0]["product"]["cta_en"], "=SUM(A1)");
    assert_eq!(out["rows"][1]["line"], 3);
    assert_eq!(out["rows"][2]["line"], 5);
    assert_eq!(out["rows"][2]["record"], 3);
    assert_eq!(out["rows"][1]["issues"][0]["code"], "text");
    assert_eq!(out["rows"][2]["issues"][0]["column"], 3);
}

#[test]
fn malformed_quotes_are_file_faults_including_final_record() {
    for row in ["K17,\"unclosed", "K17,ab\"cd", "K17,\"closed\"junk"] {
        assert!(
            handle(request(&format!("sku,name_en\n{row}"))).is_err(),
            "{row}"
        );
    }
    let out = inspect("sku,name_en\nK17,\"say \"\"hello\"\"\"\n");
    assert_eq!(out["rows"][0]["cells"][1], "say \"hello\"");
    assert!(handle(request("sku,name_en\tprice\nK17,Tea\t12")).is_err());
}

#[test]
fn blank_lines_crlf_and_missing_cells_have_true_physical_lines() {
    let out = inspect("\r\nsku,name_en\r\n\r\nK17,Tea\r\nK18\r\n");
    assert_eq!(out["rows"][0]["line"], 4);
    assert_eq!(out["rows"][1]["line"], 5);
    assert_eq!(out["rows"][1]["issues"][0]["code"], "columns");
    let out = inspect("\r\nsku\tprice_myr\r\nK17\t12.90\r\n");
    assert_eq!(out["delimiter"], "tsv");
    assert_eq!(out["rows"][0]["line"], 3);
}

#[test]
fn valid_only_is_explicit_and_never_deletes() {
    let mut req = request("sku,price_myr\nK17,10.90\nK30,broken\n");
    req["base"] = json!([product("K17"), product("K30"), product("K40")]);
    assert_eq!(handle(req.clone()).unwrap()["canApply"], false);
    req["validOnly"] = json!(true);
    let out = handle(req.clone()).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["summary"]["excluded"], 1);
    assert_eq!(out["products"].as_array().unwrap().len(), 3);
    assert_eq!(out["products"][1]["price_myr"], "12.90");
    req["mode"] = json!("replace");
    assert!(handle(req).is_err());
}

#[test]
fn valid_only_excludes_all_duplicate_occurrences() {
    let mut req = request("sku,price_myr\nK17,10.90\nk17,broken\nK17,9.90\nK30,8.90\n");
    req["base"] = json!([product("K17"), product("K30"), product("K40")]);
    req["validOnly"] = json!(true);
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["summary"]["excluded"], 3);
    assert_eq!(out["summary"]["ready"], 1);
    assert_eq!(out["products"][0], json!(product("K17")));
    assert_eq!(out["products"][2], json!(product("K40")));
    assert_eq!(out["changes"].as_array().unwrap().len(), 1);
    assert_eq!(out["changes"][0]["sku"], "K30");
    assert_eq!(
        out["affected"],
        json!(affected(&product("K30"), &["price_myr"]))
    );
    for (index, row) in out["rows"].as_array().unwrap()[..3].iter().enumerate() {
        assert_eq!(row["record"], index + 1);
        assert_eq!(row["status"], "error");
        assert!(row["product"].is_null());
        assert!(row["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["code"] == "duplicate"));
    }
}

#[test]
fn valid_only_preserves_invalid_existing_product_and_reorder_changes_no_art() {
    let base = json!([product("K17"), product("K30"), product("K40")]);
    let mut req = request("sku,price_myr\nK40,12.90\nK17,broken\nK30,12.90\n");
    req["base"] = base.clone();
    req["validOnly"] = json!(true);
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["products"], base);
    assert_eq!(out["summary"]["excluded"], 1);
    assert_eq!(out["summary"]["unchanged"], 2);
    assert_eq!(out["affected"], json!([]));
    assert_eq!(out["approvedKeysToClear"], json!([]));
    assert!(out["changes"]
        .as_array()
        .unwrap()
        .iter()
        .all(|c| c["kind"] == "unchanged" && c["fields"] == json!([])));
}

#[test]
fn valid_only_all_invalid_stays_blocked() {
    for input in [
        "sku,price_myr\nK17,broken\nK30,\n",
        "sku,price_myr\nK17,10.90\nk17,9.90\n",
    ] {
        let mut req = request(input);
        let base = json!([product("K17"), product("K30")]);
        req["base"] = base.clone();
        req["validOnly"] = json!(true);
        let out = handle(req).unwrap();
        assert_eq!(out["canApply"], false);
        assert_eq!(out["summary"]["ready"], 0);
        assert_eq!(out["summary"]["excluded"], 2);
        assert_eq!(out["products"], base);
        assert_eq!(out["changes"], json!([]));
        assert_eq!(out["affected"], json!([]));
    }
}

#[test]
fn valid_only_still_enforces_merged_thousand_product_limit() {
    let input = format!("{HEADER}NEW,Kaya Toast,Roti Kaya,1,Order now,Pesan sekarang\nK0,,,,,\n");
    let mut req = request(&input);
    req["base"] = json!((0..1000)
        .map(|i| product(&format!("K{i}")))
        .collect::<Vec<_>>());
    req["validOnly"] = json!(true);
    assert!(handle(req.clone())
        .unwrap_err()
        .contains("merged catalogue exceeds 1,000"));
    req["base"].as_array_mut().unwrap().pop();
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["summary"]["excluded"], 1);
    assert_eq!(out["summary"]["total"], 1000);
    assert_eq!(out["summary"]["added"], 1);
    assert_eq!(out["products"][0], json!(product("K0")));
    assert_eq!(out["products"][999]["sku"], "NEW");
}

#[test]
fn valid_only_never_excludes_fit_or_unsupported_glyph_failures() {
    for (copy, reason) in [
        ("W".repeat(240), "text_fit"),
        ("Pesan\u{10ffff}".into(), "unsupported_glyph"),
    ] {
        let input = format!("{HEADER}K17,Kaya Toast,Roti Kaya,10.90,Order now,{copy}\nK30,Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang\n");
        let mut req = request(&input);
        req["base"] = json!([product("K17"), product("K30"), product("K40")]);
        req["checkFit"] = json!(true);
        req["validOnly"] = json!(true);
        let out = handle(req).unwrap();
        assert_eq!(
            out["canApply"], false,
            "{reason}: fit faults must block valid-only"
        );
        assert_eq!(out["summary"]["excluded"], 0);
        assert_eq!(out["summary"]["invalid"], 1);
        assert_eq!(out["summary"]["ready"], 1);
        assert_eq!(out["rows"][0]["status"], "error");
        assert!(out["rows"][0]["product"].is_null());
        assert!(out["rows"][0]["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["code"] == "fit"
                && i["metrics"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|m| m["reason"] == reason)));
        assert_eq!(out["products"][0], json!(product("K17")));
        assert_eq!(out["products"][2], json!(product("K40")));
        assert_eq!(out["products"][1]["price_myr"], "10.90");
        assert_eq!(
            out["affected"],
            json!(affected(&product("K30"), &["price_myr"]))
        );
    }
}

#[test]
fn valid_only_mixed_source_and_fit_faults_count_only_source_exclusions() {
    let input = format!("{HEADER}K17,Kaya Toast,Roti Kaya,10.90,Order now,{}\nK30,Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang\nK40,Kaya Toast,Roti Kaya,broken,Order now,Pesan sekarang\n", "W".repeat(240));
    let mut req = request(&input);
    req["base"] = json!([product("K17"), product("K30"), product("K40")]);
    req["checkFit"] = json!(true);
    req["validOnly"] = json!(true);
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], false);
    assert_eq!(out["summary"]["excluded"], 1);
    assert_eq!(out["summary"]["invalid"], 2);
    assert_eq!(out["summary"]["ready"], 1);
    assert_eq!(out["products"][0], json!(product("K17")));
    assert_eq!(out["products"][2], json!(product("K40")));
}

#[test]
fn valid_only_duplicate_fit_fault_remains_blocking_not_excluded() {
    let input = format!("{HEADER}K17,Kaya Toast,Roti Kaya,10.90,Order now,{}\nk17,Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang\nK30,Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang\n", "W".repeat(240));
    let mut req = request(&input);
    req["base"] = json!([product("K17"), product("K30")]);
    req["checkFit"] = json!(true);
    req["validOnly"] = json!(true);
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], false);
    assert_eq!(out["summary"]["excluded"], 1);
    assert_eq!(out["summary"]["invalid"], 2);
    assert_eq!(out["products"][0], json!(product("K17")));
    for row in &out["rows"].as_array().unwrap()[..2] {
        assert!(row["product"].is_null());
        assert!(row["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["code"] == "duplicate"));
    }
}

#[test]
fn digest_binds_base_projection_mapping_choices_and_source() {
    let mut req = request(&csv("K17", "10.90"));
    req["base"] = json!([product("K17")]);
    let first = handle(req.clone()).unwrap();
    req["baseDigest"] = first["baseDigest"].clone();
    req["action"] = json!("plan");
    req["seq"] = json!(22);
    assert_eq!(handle(req.clone()).unwrap()["digest"], first["digest"]);
    req["allowRm"] = json!(true);
    assert_ne!(handle(req.clone()).unwrap()["digest"], first["digest"]);
    req["base"][0]["price_myr"] = json!("11.90");
    assert!(handle(req).is_err());
}

#[test]
fn file_cell_column_record_and_merged_limits() {
    assert!(handle(request(&"a".repeat(MAX_INPUT + 1))).is_err());
    assert!(handle(request(&format!("sku,name\nK17,{}", "a".repeat(8193)))).is_err());
    assert!(handle(request(&format!(
        "{}\n{}",
        vec!["h"; 65].join(","),
        vec!["v"; 65].join(",")
    )))
    .is_err());
    let mut input = HEADER.to_owned();
    for i in 0..1001 {
        input.push_str(&format!("K{i},Tea,Teh,1,Order,Pesan\n"));
    }
    assert!(handle(request(&input)).is_err());
    let mut req = request(&csv("NEW", "1"));
    req["base"] = json!((0..1000)
        .map(|i| product(&format!("K{i}")))
        .collect::<Vec<_>>());
    assert!(handle(req).is_err());
    for input in ["", HEADER, "\n\n"] {
        assert!(handle(request(input)).is_err());
    }
}

#[test]
fn all_field_errors_are_collected_and_utf8_is_byte_bounded() {
    let out = inspect(&format!("{HEADER}bad code,{},,1e3,,\n", "é".repeat(121)));
    assert_eq!(out["issues"].as_array().unwrap().len(), 6);
    assert!(codes(&out).contains(&"text"));
    assert!(codes(&out).contains(&"sku"));
}

#[test]
fn new_products_append_in_source_order_without_moving_existing_rows() {
    let mut req = request(&format!("{HEADER}NEW2,Tea,Teh,1,Order,Pesan\nK17,Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang\nNEW1,Tea,Teh,2,Order,Pesan\n"));
    req["base"] = json!([product("K17"), product("K30")]);
    let out = handle(req).unwrap();
    let skus: Vec<_> = out["products"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["sku"].as_str().unwrap())
        .collect();
    assert_eq!(skus, vec!["K17", "K30", "NEW2", "NEW1"]);
    assert_eq!(out["summary"]["added"], 2);
}

#[test]
fn exact_limits_accept_1000_rows_64_columns_and_an_8192_byte_ignored_cell() {
    let mut input = HEADER.to_owned();
    for i in 0..1000 {
        input.push_str(&format!("K{i},Tea,Teh,1,Order,Pesan\n"));
    }
    assert_eq!(inspect(&input)["summary"]["ready"], 1000);
    let mut headers: Vec<_> = HEADER.trim_end().split(',').collect();
    headers.extend(vec!["ignored"; 58]);
    let mut cells = vec![
        "K17".to_owned(),
        "Tea".into(),
        "Teh".into(),
        "1".into(),
        "Order".into(),
        "Pesan".into(),
    ];
    cells.extend(vec![String::new(); 58]);
    cells[63] = "x".repeat(8192);
    assert_eq!(
        inspect(&format!("{}\n{}", headers.join(","), cells.join(",")))["canApply"],
        true
    );
}

#[test]
fn long_malay_copy_validates_bytes_but_renderer_blocks_unreadable_cta() {
    let title = "Set sarapan keluarga dengan roti bakar dan kopi dari Bandar Baru Bangi";
    let mut req = request(&format!(
        "{HEADER}K17,Kaya Toast,{title},12.90,Order now,Pesan sekarang\n"
    ));
    req["checkFit"] = json!(true);
    assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
    req["input"] = json!(format!(
        "{HEADER}K17,Toast,Roti,12.90,Order,{}\n",
        "W".repeat(240)
    ));
    let out = handle(req).unwrap();
    assert!(codes(&out).contains(&"fit"));
    assert_eq!(out["canApply"], false);
}

#[test]
fn optional_fit_uses_the_real_renderer_and_blocks_missing_glyphs() {
    let mut req = request(&csv("K17", "12.90"));
    req["checkFit"] = json!(true);
    let out = handle(req.clone()).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["fitChecked"], true);
    req["input"] = json!(format!(
        "{HEADER}K17,Toast\u{10ffff},Roti,12.90,Order,Pesan\n"
    ));
    let out = handle(req).unwrap();
    assert!(codes(&out).contains(&"fit"));
    assert_eq!(out["canApply"], false);
}

#[test]
#[ignore = "release timing: cargo test --release --lib bulk::tests::timing -- --ignored --nocapture"]
fn timing() {
    for count in [500, 1000] {
        let mut input = HEADER.to_owned();
        for i in 0..count {
            input.push_str(&format!(
                "K{i},Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang\n"
            ));
        }
        let mut req = request(&input);
        req["base"] = json!((0..count)
            .map(|i| product(&format!("K{i}")))
            .collect::<Vec<_>>());
        for _ in 0..3 {
            assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
        }
        let mut millis = Vec::new();
        for _ in 0..30 {
            let start = std::time::Instant::now();
            let out = handle(req.clone()).unwrap();
            millis.push(start.elapsed().as_secs_f64() * 1000.);
            assert_eq!(out["summary"]["changed"], count);
        }
        millis.sort_by(f64::total_cmp);
        eprintln!("bulk {count} rows, parse+diff, 30 warm runs: p50={:.2}ms p95={:.2}ms max={:.2}ms; fit excluded", millis[14], millis[28], millis[29]);
    }
}

#[test]
fn inspect_digest_matches_legacy_json_bytes() {
    for input in [
        csv("K17", "10.90"),
        "sku,price_myr\nK17,invalid\n".into(),
        format!("{HEADER}K17,\"Tea \\\"\",Teh,12.90,Order,Pesan\n").replace("\\\"", "\"\""),
    ] {
        let mut req = request(&input);
        req["base"] = json!([product("K17")]);
        req["seq"] = json!(7);
        req["extra"] = json!({"unicode":"é\t\n","nested":[1,true,null]});
        let out = handle(req.clone()).unwrap();
        for key in ["op", "action", "seq", "baseDigest"] {
            req.as_object_mut().unwrap().remove(key);
        }
        let old =
            json!({"request":req,"products":out["products"],"issues":out["issues"]}).to_string();
        let hash = old.bytes().fold(0xcbf29ce484222325u64, |h, b| {
            (h ^ b as u64).wrapping_mul(0x100000001b3)
        });
        assert_eq!(out["digest"], format!("bulk1-{hash:016x}"));
    }
}

#[test]
#[ignore = "native release worst-case 4MiB table timing"]
fn worst_input_timing() {
    let mut input = "sku,name_en,name_ms,price_myr,cta_en,cta_ms,padding,extra\n".to_owned();
    for i in 0..500 {
        input.push_str(&format!(
            "K{i},Kaya Toast,Roti Kaya,10.90,Order now,Pesan sekarang,{},{}\n",
            "x".repeat(8192),
            "y".repeat(100)
        ));
    }
    let remaining = MAX_INPUT - input.len();
    input = input
        .split_inclusive('\n')
        .enumerate()
        .map(|(i, line)| {
            if i == 0 {
                line.to_owned()
            } else {
                format!(
                    "{}{}\n",
                    line.trim_end_matches('\n'),
                    "y".repeat(remaining / 500 + usize::from(i <= remaining % 500))
                )
            }
        })
        .collect();
    assert_eq!(input.len(), MAX_INPUT);
    let mut req = request(&input);
    req["base"] = json!((0..500)
        .map(|i| product(&format!("K{i}")))
        .collect::<Vec<_>>());
    let mut times = Vec::new();
    for _ in 0..31 {
        let owned = req.clone();
        let start = std::time::Instant::now();
        let out = handle(owned).unwrap();
        times.push(start.elapsed().as_secs_f64() * 1000.);
        assert_eq!(out["canApply"], true);
    }
    let cold = times.remove(0);
    times.sort_by(f64::total_cmp);
    eprintln!("4MiB/500-row handle, excludes caller Value clone: first={cold:.2}ms p50={:.2}ms p95={:.2}ms max={:.2}ms",times[14],times[28],times[29]);
}

#[test]
#[cfg(not(target_arch = "wasm32"))]
fn default_render_bytes_are_unchanged() {
    let mut hash = blake3::Hasher::new();
    for product in crate::load_csv(include_str!("../../fixtures/products.csv")).unwrap() {
        for lang in ["en", "ms"] {
            for size in ["square", "portrait", "story"] {
                hash.update(
                    crate::render(&crate::make_scene(&product, lang, size))
                        .unwrap()
                        .as_bytes(),
                );
            }
        }
    }
    assert_eq!(
        hash.finalize().to_hex().as_str(),
        "beafca9c439b6fb6734f9b893cb5715188eecafa376fc7eed2a2cba76a3d9ecd"
    );
}

fn scene_request() -> Value {
    let p = product("K17");
    json!({"v":1,"action":"fit","scene":crate::make_scene(&p,"en","square"),"product":p})
}

#[test]
fn fast_fit_all_defaults_match_renderer_metrics_and_threshold() {
    for p in crate::load_csv(include_str!("../../fixtures/products.csv")).unwrap() {
        for lang in ["en", "ms"] {
            for size in ["square", "portrait", "story"] {
                let scene = crate::make_scene(&p, lang, size);
                let out = handle(json!({"v":1,"action":"fit","scene":scene,"product":p})).unwrap();
                assert_eq!(out["canApply"], true, "{}: {}", out["key"], out["issues"]);
                assert!(out["smallestPx"].as_f64().unwrap() >= 25.95);
                for layer in scene
                    .layers
                    .iter()
                    .filter(|l| matches!(l.id.as_str(), "title" | "price" | "cta"))
                {
                    let m = crate::outline::measure_bulk(layer, layer.kind == "button").unwrap();
                    let mut svg = String::new();
                    assert_eq!(
                        crate::outline::typeset(
                            &mut svg,
                            layer,
                            &layer.fill,
                            layer.kind == "button"
                        )
                        .unwrap(),
                        m.fits
                    );
                    assert!(svg.len() > 100);
                }
            }
        }
    }
}

#[test]
fn fast_fit_missing_hidden_transparent_detached_and_unsupported() {
    for (field, val, code) in [
        ("hidden", json!(true), "hidden"),
        ("opacity", json!(0), "invisible"),
        ("text", json!("wrong"), "detached"),
        ("text", json!("\u{10ffff}"), "unsupported_glyph"),
        ("w", json!(1), "text_fit"),
    ] {
        let mut req = scene_request();
        req["scene"]["layers"][4][field] = val;
        let out = handle(req).unwrap();
        assert!(codes(&out).contains(&code), "{code}: {out}");
        assert_eq!(out["canApply"], false);
    }
    let mut req = scene_request();
    req["scene"]["layers"].as_array_mut().unwrap().remove(4);
    assert!(codes(&handle(req).unwrap()).contains(&"missing_layer"));
}

#[test]
fn fast_fit_changed_locks_and_original_detachment_are_scoped() {
    let mut req = scene_request();
    req["previous"] = json!(product("K17"));
    req["scene"]["layers"][4]["locked"] = json!(true);
    assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
    req["originalScene"] = req["scene"].clone();
    req["product"]["price_myr"] = json!("10.90");
    req["scene"]["layers"][4]["text"] = json!("RM 10.90");
    let out = handle(req.clone()).unwrap();
    assert!(codes(&out).contains(&"locked"));
    assert!(!codes(&out).contains(&"detached"));
    req["originalScene"]["layers"][4]["locked"] = json!(false);
    req["originalScene"]["layers"][4]["text"] = json!("Special price");
    assert!(codes(&handle(req.clone()).unwrap()).contains(&"detached_previous"));
    req["originalScene"]["layers"][4]["text"] = json!("RM 12.90");
    req["originalScene"]["layers"][2]["text"] = json!("Custom headline");
    let out = handle(req.clone()).unwrap();
    assert_eq!(out["canApply"], false);
    assert!(out["issues"]
        .as_array()
        .unwrap()
        .iter()
        .any(|i| i["code"] == "detached_previous" && i["layer"] == "title"));
    req["originalScene"]["layers"][2]["text"] = json!("Kaya Toast");
    req["originalScene"]["layers"][2]["locked"] = json!(true);
    assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
    req["originalScene"]["layers"][5]["text"] = json!("Custom CTA");
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], false);
    assert!(out["issues"]
        .as_array()
        .unwrap()
        .iter()
        .any(|i| i["code"] == "detached_previous" && i["layer"] == "cta"));
}

#[test]
fn five_hundred_partial_price_rows_do_not_expand_scope() {
    let base: Vec<_> = (0..600).map(|i| product(&format!("P{i}"))).collect();
    let input = format!(
        "sku,price_myr\n{}",
        (0..500)
            .map(|i| format!("P{i},10.90\n"))
            .collect::<String>()
    );
    let mut req = request(&input);
    req["base"] = json!(base);
    let out = handle(req).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["products"].as_array().unwrap().len(), 600);
    assert_eq!(out["affected"].as_array().unwrap().len(), 3000);
    let actual: BTreeSet<_> = out["affected"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap().to_owned())
        .collect();
    let expected: BTreeSet<_> = (0..500)
        .flat_map(|i| affected(&base[i], &["price_myr"]))
        .collect();
    assert_eq!(actual, expected);
    for i in 500..600 {
        assert_eq!(out["products"][i], json!(base[i]));
    }
}

#[test]
fn fast_fit_rotation_checks_corners_without_blocking_safe_rotations() {
    let mut req = scene_request();
    req["scene"]["layers"][4]["rotation"] = json!(5);
    assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
    req["scene"]["layers"][4]["rotation"] = json!(90);
    assert!(codes(&handle(req.clone()).unwrap()).contains(&"clipped"));
    req["scene"]["layers"][4]["rotation"] = json!(0);
    req["scene"]["layers"][4]["x"] = json!(-1);
    assert!(codes(&handle(req).unwrap()).contains(&"clipped"));
}

#[test]
fn fast_fit_full_rect_cover_blocks_partial_and_arbitrary_overlap_require_render() {
    let mut req = scene_request();
    let mut upper = req["scene"]["layers"][4].clone();
    upper["id"] = json!("cover");
    upper["kind"] = json!("rect");
    req["scene"]["layers"].as_array_mut().unwrap().push(upper);
    assert!(codes(&handle(req.clone()).unwrap()).contains(&"covered"));
    req["scene"]["layers"][7]["w"] = json!(200);
    assert_eq!(handle(req.clone()).unwrap()["requiresRender"], true);
    req["scene"]["layers"][7]["w"] = json!(500);
    req["scene"]["layers"][7]["kind"] = json!("image");
    let out = handle(req.clone()).unwrap();
    assert!(codes(&out).contains(&"occlusion_unknown"));
    assert_eq!(out["requiresRender"], true);
    assert_eq!(out["canApply"], false);
    req["scene"]["layers"][7]["hidden"] = json!(true);
    assert_eq!(handle(req).unwrap()["canApply"], true);
}

#[test]
fn fast_fit_reports_original_small_font_policy_and_rejects_invalid_geometry() {
    let mut req = scene_request();
    req["scene"]["layers"][4]["px"] = json!(18);
    let out = handle(req.clone()).unwrap();
    assert_eq!(out["canApply"], true);
    assert_eq!(out["metrics"][1]["minimumPx"].as_f64(), Some(18.));
    assert!(out["smallestPx"].as_f64().unwrap() < 18.);
    req["scene"]["layers"][4]["w"] = json!(-1);
    assert!(handle(req).is_err());
}

#[test]
#[ignore = "native release scene fit throughput"]
fn scene_fit_timing() {
    let requests: Vec<_> = crate::load_csv(include_str!("../../fixtures/products.csv")).unwrap().iter().flat_map(|p| {
        ["en","ms"].into_iter().flat_map(move |lang| ["square","portrait","story"].into_iter().map(move |size| json!({"v":1,"action":"fit","scene":crate::make_scene(p,lang,size),"product":p})))
    }).collect();
    for req in &requests {
        assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
    }
    let mut times = Vec::new();
    for _ in 0..30 {
        let start = std::time::Instant::now();
        for req in &requests {
            assert_eq!(handle(req.clone()).unwrap()["canApply"], true);
        }
        times.push(start.elapsed().as_secs_f64() * 1000.);
    }
    times.sort_by(f64::total_cmp);
    eprintln!(
        "180 fast scene checks: p50={:.2}ms p95={:.2}ms max={:.2}ms",
        times[14], times[28], times[29]
    );
}

#[test]
#[ignore = "native 500-row inspect checkFit pilot"]
fn inspect_fit_timing() {
    let mut input = HEADER.to_owned();
    for i in 0..500 {
        input.push_str(&format!(
            "K{i},Kaya Toast {i},Roti Kaya {i},10.90,Order now,Pesan sekarang\n"
        ));
    }
    let mut req = request(&input);
    req["checkFit"] = json!(true);
    let mut times = Vec::new();
    for _ in 0..31 {
        let start = std::time::Instant::now();
        let out = handle(req.clone()).unwrap();
        times.push(start.elapsed().as_secs_f64() * 1000.);
        assert_eq!(out["canApply"], true);
        assert_eq!(out["fitChecked"], true);
    }
    let first = times.remove(0);
    times.sort_by(f64::total_cmp);
    eprintln!(
        "500-row inspect checkFit: first={first:.2}ms p50={:.2}ms p95={:.2}ms max={:.2}ms",
        times[14], times[28], times[29]
    );
}

#[test]
fn inspect_fit_faults_keep_source_record_field_and_variant_metrics() {
    let input = format!("{HEADER}K01,Tea,Teh,1,Order,Pesan\n\nK02,Tea,Teh,1,Order,{}\nK03,Tea,Teh{},1,Order,Pesan\n", "W".repeat(240), '\u{10ffff}');
    let mut req = request(&input);
    req["checkFit"] = json!(true);
    let out = handle(req).unwrap();
    let issues = out["issues"].as_array().unwrap();
    let cta = issues
        .iter()
        .find(|i| i["record"] == 2 && i["field"] == "cta_ms")
        .unwrap();
    assert_eq!(cta["line"], 4);
    assert_eq!(cta["column"], 5);
    assert_eq!(cta["code"], "fit");
    assert_eq!(cta["metrics"].as_array().unwrap().len(), 3);
    for metric in cta["metrics"].as_array().unwrap() {
        assert_eq!(metric["lang"], "ms");
        assert_eq!(metric["reason"], "text_fit");
        assert!(
            metric["fittedPx"].as_f64().unwrap() < metric["minimumPx"].as_f64().unwrap() - 0.05
        );
    }
    let glyph = issues
        .iter()
        .find(|i| i["record"] == 3 && i["field"] == "name_ms")
        .unwrap();
    assert_eq!(glyph["line"], 5);
    assert_eq!(glyph["column"], 2);
    for metric in glyph["metrics"].as_array().unwrap() {
        assert_eq!(metric["reason"], "unsupported_glyph");
        assert!(metric["fittedPx"].is_null());
    }
    assert_eq!(out["rows"][0]["status"], "ready");
    assert_eq!(out["canApply"], false);
}
