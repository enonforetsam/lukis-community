use serde_json::{json, Value};

fn number(value: &Value, key: &str) -> Result<f64, String> {
    value
        .get(key)
        .and_then(Value::as_f64)
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("Invalid logo {key}."))
}

fn dimension(value: &Value, key: &str) -> Result<f64, String> {
    let n = number(value, key)?;
    if n <= 0. || n > 10000. {
        return Err(format!(
            "Logo {key} must be greater than zero and at most 10000."
        ));
    }
    Ok(n)
}

pub fn request(input: &Value) -> Result<Value, String> {
    let slot = input.get("slot").ok_or("Missing logo slot.")?;
    let x = number(slot, "x")?;
    let y = number(slot, "y")?;
    let slot_w = dimension(slot, "w")?;
    let slot_h = dimension(slot, "h")?;
    let width = dimension(input, "width")?;
    let height = dimension(input, "height")?;
    let padding = if input.get("padding").is_some() {
        number(input, "padding")?
    } else {
        0.
    };
    if !(0. ..=0.4).contains(&padding) {
        return Err("Logo padding must be between zero and 0.4.".into());
    }
    // The reserved slot is immutable: clear space is padding × fitted logo
    // height on each side, so repeated replacement never shrinks the slot.
    let scale =
        (slot_w / (width + 2. * padding * height)).min(slot_h / (height * (1. + 2. * padding)));
    let w = width * scale;
    let h = height * scale;
    let fitted_x = x + (slot_w - w) / 2.;
    let fitted_y = y + (slot_h - h) / 2.;
    if ![w, h, fitted_x, fitted_y].iter().all(|n| n.is_finite()) || w <= 0. || h <= 0. {
        return Err("Logo dimensions cannot be fitted safely.".into());
    }
    Ok(json!({ "x": fitted_x, "y": fitted_y, "w": w, "h": h }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn near(a: f64, b: f64) {
        assert!(
            (a - b).abs() <= 1e-9 * a.abs().max(b.abs()).max(1.),
            "{a} != {b}"
        );
    }

    #[test]
    fn wide_tall_and_square_fit_without_crop() {
        for (width, height) in [(400., 100.), (100., 400.), (44., 44.)] {
            for padding in [0., 0.1, 0.4] {
                let input = json!({"slot":{"x":17,"y":23,"w":44,"h":44},"width":width,"height":height,"padding":padding});
                let original = input.clone();
                let result = request(&input).unwrap();
                let x = result["x"].as_f64().unwrap();
                let y = result["y"].as_f64().unwrap();
                let w = result["w"].as_f64().unwrap();
                let h = result["h"].as_f64().unwrap();
                let gap = padding * h;
                near(w / h, width / height);
                near(x + w / 2., 39.);
                near(y + h / 2., 45.);
                assert!(x - gap >= 17. - 1e-9 && x + w + gap <= 61. + 1e-9);
                assert!(y - gap >= 23. - 1e-9 && y + h + gap <= 67. + 1e-9);
                assert_eq!(request(&input).unwrap(), result);
                assert_eq!(input, original);
            }
        }
    }

    #[test]
    fn zero_padding_fills_square_exactly() {
        let input = json!({"slot":{"x":0,"y":0,"w":44,"h":44},"width":44,"height":44});
        assert_eq!(
            request(&input).unwrap(),
            json!({"x":0.,"y":0.,"w":44.,"h":44.})
        );
    }

    #[test]
    fn preserves_original_slot_across_different_logos() {
        let mut input =
            json!({"slot":{"x":10,"y":20,"w":300,"h":100},"width":400,"height":100,"padding":0.2});
        let wide = request(&input).unwrap();
        input["width"] = json!(100);
        input["height"] = json!(400);
        assert_ne!(request(&input).unwrap(), wide);
        input["width"] = json!(400);
        input["height"] = json!(100);
        assert_eq!(request(&input).unwrap(), wide);
    }

    #[test]
    fn rejects_invalid_numbers_and_dimensions() {
        let base = json!({"slot":{"x":0,"y":0,"w":100,"h":100},"width":100,"height":100});
        for key in ["width", "height"] {
            for value in [
                json!(0),
                json!(-1),
                json!(10001),
                Value::Null,
                json!("100"),
                json!(true),
            ] {
                let mut input = base.clone();
                input[key] = value;
                assert!(request(&input).is_err());
            }
        }
        for key in ["w", "h"] {
            for value in [json!(0), json!(-1), json!(10001), Value::Null] {
                let mut input = base.clone();
                input["slot"][key] = value;
                assert!(request(&input).is_err());
            }
        }
        for key in ["x", "y"] {
            let mut input = base.clone();
            input["slot"][key] = Value::Null;
            assert!(request(&input).is_err());
        }
        for value in [json!(-0.01), json!(0.401), Value::Null, json!("0.1")] {
            let mut input = base.clone();
            input["padding"] = value;
            assert!(request(&input).is_err());
        }
        for value in [json!({}), Value::Null, json!({"slot":[]})] {
            assert!(request(&value).is_err());
        }
    }
}
