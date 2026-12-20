use serde_json::{json, Value};

pub(super) fn handle(mut value: Value) -> Result<Value, String> {
    if value["v"] != 1 {
        return Err("Unsupported bulk preflight batch version.".into());
    }
    let items = value
        .get_mut("items")
        .ok_or("Provide 1–60 scene items.")?
        .take();
    let Value::Array(items) = items else {
        return Err("Provide 1–60 scene items.".into());
    };
    if items.is_empty() || items.len() > 60 {
        return Err("Preflight 1–60 scenes per call.".into());
    }
    let mut results = Vec::with_capacity(items.len());
    let mut issues = Vec::new();
    let mut can_apply = true;
    let mut requires_render = false;
    let mut smallest: Option<f64> = None;
    for (index, mut item) in items.into_iter().enumerate() {
        let key = ["sku", "lang", "size"]
            .map(|field| item["scene"][field].as_str().unwrap_or("?"))
            .join("-");
        let prefix = format!("Bulk preflight item {index} ({key})");
        let object = item
            .as_object_mut()
            .ok_or_else(|| format!("{prefix}: expected an object."))?;
        if !object.get("product").is_some_and(Value::is_object) {
            return Err(format!("{prefix}: provide a product."));
        }
        for (field, expected) in [
            ("op", json!("bulk")),
            ("action", json!("fit")),
            ("v", json!(1)),
        ] {
            if object.get(field).is_some_and(|actual| actual != &expected) {
                return Err(format!("{prefix}: invalid {field}."));
            }
            object.insert(field.into(), expected);
        }
        let result =
            super::preflight::handle(item).map_err(|error| format!("{prefix}: {error}"))?;
        for issue in result["issues"]
            .as_array()
            .expect("fit issues are an array")
        {
            let mut bound = issue.clone();
            bound["boardId"] = result["key"].clone();
            bound["index"] = json!(index);
            issues.push(bound);
        }
        can_apply &= result["canApply"] == true;
        requires_render |= result["requiresRender"] == true;
        if let Some(px) = result["smallestPx"].as_f64() {
            smallest = Some(smallest.map_or(px, |v| v.min(px)));
        }
        results.push(result);
    }
    Ok(
        json!({"v":1,"action":"preflightbatch","results":results,"issues":issues,"canApply":can_apply,"requiresRender":requires_render,"smallestPx":smallest}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    fn item(sku: &str) -> Value {
        let p = crate::Product {
            sku: sku.into(),
            name_en: "Kaya Toast".into(),
            name_ms: "Roti Kaya".into(),
            price_myr: "12.90".into(),
            cta_en: "Order now".into(),
            cta_ms: "Pesan sekarang".into(),
        };
        json!({"scene":crate::make_scene(&p,"en","square"),"product":p})
    }
    fn batch(items: Vec<Value>) -> Value {
        json!({"v":1,"action":"preflightbatch","items":items})
    }

    #[test]
    fn batch_results_equal_individual_checker_outputs() {
        let items = vec![item("K17"), item("K30")];
        let result = crate::bulk::handle(batch(items.clone())).unwrap();
        for (index, mut item) in items.into_iter().enumerate() {
            item["op"] = json!("bulk");
            item["v"] = json!(1);
            item["action"] = json!("fit");
            assert_eq!(result["results"][index], crate::bulk::handle(item).unwrap());
        }
        assert_eq!(result["canApply"], true);
        assert_eq!(result["issues"], json!([]));
    }

    #[test]
    fn blocked_items_are_board_bound_and_unknown_covers_remain_blocked() {
        let mut hidden = item("K17");
        hidden["scene"]["layers"][4]["hidden"] = json!(true);
        let mut overlap = item("K30");
        let mut cover = overlap["scene"]["layers"][4].clone();
        cover["id"] = json!("cover");
        cover["kind"] = json!("rect");
        cover["opacity"] = json!(50);
        overlap["scene"]["layers"]
            .as_array_mut()
            .unwrap()
            .push(cover);
        let result = handle(batch(vec![hidden, overlap])).unwrap();
        assert_eq!(result["canApply"], false);
        assert_eq!(result["requiresRender"], true);
        assert!(result["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["code"] == "hidden" && i["index"] == 0 && i["boardId"] == "K17-en-square"));
        assert!(result["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["code"] == "occlusion_unknown"
                && i["index"] == 1
                && i["boardId"] == "K30-en-square"));
    }

    #[test]
    fn malformed_item_rejects_whole_batch_with_identity() {
        let mut bad = item("K30");
        bad["scene"]["layers"][4]["w"] = json!(-1);
        let error = handle(batch(vec![item("K17"), bad])).unwrap_err();
        assert!(error.contains("item 1 (K30-en-square)"));
        for bad in [
            Value::Null,
            json!({}),
            json!({"product":{},"v":2}),
            json!({"product":{},"action":"apply"}),
        ] {
            assert!(handle(batch(vec![bad])).is_err());
        }
        assert!(handle(batch(vec![])).is_err());
        assert!(handle(batch(vec![item("K17"); 61])).is_err());
        assert_eq!(
            handle(batch(vec![item("K17"); 60])).unwrap()["results"]
                .as_array()
                .unwrap()
                .len(),
            60
        );
    }

    #[test]
    fn original_copy_and_changed_lock_checks_are_preserved() {
        let mut req = item("K17");
        req["previous"] = req["product"].clone();
        req["originalScene"] = req["scene"].clone();
        req["product"]["price_myr"] = json!("10.90");
        req["scene"]["layers"][4]["text"] = json!("RM 10.90");
        req["originalScene"]["layers"][4]["locked"] = json!(true);
        req["originalScene"]["layers"][2]["text"] = json!("My headline");
        let result = handle(batch(vec![req])).unwrap();
        for code in ["locked", "detached_previous"] {
            assert!(result["issues"]
                .as_array()
                .unwrap()
                .iter()
                .any(|i| i["code"] == code && i["boardId"] == "K17-en-square"));
        }
        assert_eq!(result["canApply"], false);
    }

    #[test]
    #[ignore = "native adapter throughput comparison"]
    fn timing() {
        let items: Vec<_> = (0..12).map(|n| item(&format!("K{n}"))).collect();
        let mut direct = items.clone();
        for item in &mut direct {
            item["op"] = json!("bulk");
            item["v"] = json!(1);
            item["action"] = json!("fit");
        }
        let request = batch(items);
        for mode in ["individual", "batch"] {
            let mut times = Vec::new();
            for _ in 0..31 {
                let start = std::time::Instant::now();
                if mode == "batch" {
                    assert_eq!(
                        crate::bulk::handle(request.clone()).unwrap()["canApply"],
                        true
                    );
                } else {
                    for item in &direct {
                        assert_eq!(crate::bulk::handle(item.clone()).unwrap()["canApply"], true);
                    }
                }
                times.push(start.elapsed().as_secs_f64() * 1000.);
            }
            let first = times.remove(0);
            times.sort_by(f64::total_cmp);
            eprintln!(
                "12 scenes {mode}: first={first:.3}ms p50={:.3}ms p95={:.3}ms max={:.3}ms",
                times[14], times[28], times[29]
            );
        }
    }
}
