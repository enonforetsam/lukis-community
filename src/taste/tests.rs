use super::*;

use resvg::tiny_skia::Color;

fn png_photo(color: Color) -> Layer {
    use base64::Engine;
    use resvg::tiny_skia::Pixmap;
    let mut photo = panel("photo", [0., 0., 1080., 1080.], "#111111");
    photo.kind = "image".into();
    let mut pixels = Pixmap::new(64, 64).unwrap();
    pixels.fill(color);
    photo.text = format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(pixels.encode_png().unwrap())
    );
    photo
}

#[test]
fn photo_cache_ignores_accent_but_invalidates_changed_pixels() {
    use std::rc::Rc;
    let mut cache = cache::Cache::default();
    let mut page = board(&[png_photo(Color::WHITE)]);
    let mut picture = |page: &Board| {
        cache
            .get(page, &page.layers[0], mask::W, true)
            .unwrap()
            .1
            .unwrap()
    };
    let original = picture(&page);
    page.accent = Some("#00624D".into());
    let reused = picture(&page);
    assert!(Rc::ptr_eq(&original, &reused));
    page.layers[0].layer = png_photo(Color::BLACK);
    assert!(!Rc::ptr_eq(&reused, &picture(&page)));
}

#[test]
fn embedded_picture_pixels_determine_contrast_and_attention() {
    for (color, visible) in [(Color::WHITE, false), (Color::BLACK, true)] {
        let report = inspect(&[png_photo(color), label("title", "Kopi", 360., 140.)]);
        assert_eq!(report.order.contains(&"photo".into()), visible);
        assert_eq!(has(&report, "contrast", "title"), visible);
    }
}

fn label(id: &str, words: &str, y: f32, px: f32) -> Layer {
    crate::layer(
        id,
        "text",
        words,
        [240., y, 600., px],
        "#000000",
        "sans",
        "center",
        px,
    )
}

fn panel(id: &str, rect: [f32; 4], fill: &str) -> Layer {
    crate::layer(id, "rect", "", rect, fill, "sans", "center", 0.)
}

fn board(layers: &[Layer]) -> Board {
    serde_json::from_value(json!({"size":"square", "bg":"#FFFFFF", "layers":layers})).unwrap()
}

fn inspect(layers: &[Layer]) -> Report {
    check(&board(layers)).unwrap()
}

fn has(report: &Report, code: &str, id: &str) -> bool {
    report.issues.iter().any(|i| i.code == code && i.id == id)
}

fn fix<'a>(report: &'a Report, code: &str, id: &str) -> &'a Value {
    &report
        .issues
        .iter()
        .find(|i| i.code == code && i.id == id)
        .unwrap_or_else(|| panic!("missing {code} on {id}"))
        .fix
}

#[test]
fn reused_text_mask_rows_match_fresh_reports_across_rotations_and_heights() {
    let mut cache = cache::Cache::default();
    for (size, words, y, px, angle) in [
        ("story", "O", 520., 400., 32.),
        ("square", "Kopi", 640., 80., 0.),
        ("portrait", "88", 540., 280., -24.),
        ("square", "Teh", 600., 110., 0.),
    ] {
        let mut title = label("title", words, y, px);
        title.rotation = angle;
        let mut page = board(&[panel("band", [0., 620., 1080., 60.], "#000000"), title]);
        page.size = size.into();
        let reused = evaluate(&page, &mut cache).unwrap();
        assert_eq!(
            json!(reused),
            json!(check(&page).unwrap()),
            "{size}: {words}"
        );
    }
}

#[test]
fn contrast_samples_the_stroke_not_the_counter_of_an_o() {
    let mut layers = [
        panel("dot", [528., 528., 24., 24.], "#000000"),
        label("title", "O", 340., 400.),
    ];
    let clear = inspect(&layers);
    assert!(!has(&clear, "contrast", "title"));
    assert!(clear.order.iter().any(|id| id == "dot"));

    // Extend from the counter across the right stroke, leaving the other side on white.
    layers[0].w = 220.;
    let mixed = inspect(&layers);
    assert!(fix(&mixed, "contrast", "title").is_null());
    assert!(mixed.score < clear.score);
}

#[test]
fn rotated_ellipse_excludes_its_bounding_box_corners() {
    let mut oval = panel("oval", [240., 440., 600., 200.], "#000000");
    oval.kind = "ellipse".into();
    let mut layers = [
        oval,
        label("inside", "I", 322., 36.),
        label("corner", "I", 262., 36.),
    ];
    layers[2].x += 80.;
    assert!(!has(&inspect(&layers), "contrast", "inside"));
    layers[0].rotation = 90.;
    let rotated = inspect(&layers);
    assert_eq!(fix(&rotated, "contrast", "inside")["fill"], "#FFFFFF");
    assert!(!has(&rotated, "contrast", "corner"));
}

#[test]
fn opaque_cover_suppresses_text_contrast_until_removed() {
    let mut title = label("title", "Kopi", 360., 140.);
    title.fill = "#FAFAFA".into();
    let layers = [title, panel("cover", [0., 0., 1080., 1080.], "#FFFFFF")];
    let covered = inspect(&layers);
    assert!(fix(&covered, "review", "title").is_null());
    assert!(!has(&covered, "contrast", "title"));
    assert!(!covered.ratios.iter().any(|(id, _)| id == "title"));

    let visible = inspect(&layers[..1]);
    assert_eq!(fix(&visible, "contrast", "title")["fill"], "#000000");
}

#[test]
fn invisible_layers_are_ignored_and_partial_opacity_needs_review() {
    let mut layers = [
        panel("panel", [100., 100., 880., 400.], "#000000"),
        label("title", "Kopi", 200., 120.),
    ];
    let baseline = inspect(&layers[1..]);
    layers[0].hidden = true;
    let hidden = inspect(&layers);
    assert_eq!(hidden.order, baseline.order);
    assert_eq!(hidden.heat, baseline.heat);
    layers[0].hidden = false;
    layers[0].opacity = 0.;
    assert_eq!(inspect(&layers).heat, baseline.heat);
    layers[0].opacity = 50.;
    let translucent = inspect(&layers);
    assert!(fix(&translucent, "review", "title").is_null());
    assert!(!has(&translucent, "contrast", "title"));
    assert_eq!(translucent.score, baseline.score);
}

#[test]
fn hierarchy_distinguishes_competing_titles_from_a_narrow_type_step() {
    let mut layers = [
        label("title", "Tea", 120., 100.),
        label("other", "Milk", 600., 100.),
    ];
    let equal = inspect(&layers);
    assert!(has(&equal, "hero", "title"));
    assert!(has(&equal, "compete", "other"));
    layers[1].px = 90.;
    let close = inspect(&layers);
    assert!(has(&close, "step", "other"));
    assert!(!has(&close, "compete", "other"));
    layers[1].px = 36.;
    let distinct = inspect(&layers);
    assert!(!has(&distinct, "hero", "title"));
    assert!(!has(&distinct, "step", "other"));
    assert!(distinct.score > equal.score);
}

#[test]
fn merging_text_into_the_board_background_is_review_only() {
    let mut title = label("title", "Tea", 240., 80.);
    title.fill = "#FAFAFA".into();
    let report = inspect(&[title]);
    assert!(fix(&report, "merge", "title").is_null());
}

#[test]
fn near_duplicates_do_not_consume_an_extra_palette_slot() {
    let layers = [
        panel("ink", [100., 100., 140., 140.], "#000000"),
        panel("near", [260., 100., 140., 140.], "#010203"),
        panel("red", [420., 100., 140., 140.], "#FF0000"),
        panel("blue", [580., 100., 140., 140.], "#0000FF"),
        panel("green", [740., 100., 140., 140.], "#00FF00"),
        panel("extra", [100., 260., 140., 140.], "#FFFF00"),
    ];
    let report = inspect(&layers);
    assert_eq!(fix(&report, "merge", "near")["fill"], "#000000");
    assert!(!has(&report, "palette", "green"));
    assert!(has(&report, "palette", "extra"));
}

#[test]
fn story_overlays_and_print_margins_use_different_safe_zones() {
    let mut b = board(&[
        label("top", "Tea", 80., 80.),
        label("bottom", "Milk", 1700., 60.),
    ]);
    b.size = "story".into();
    let report = check(&b).unwrap();
    for item in &mut b.layers {
        item.layer.y = fix(&report, "story", &item.id)["y"].as_f64().unwrap() as f32;
    }
    let moved = check(&b).unwrap();
    assert!(!moved.issues.iter().any(|i| i.code == "story"));
    assert!(!has(
        &inspect(&[label("top", "Tea", 80., 80.)]),
        "margin",
        "top"
    ));
    assert!(has(
        &inspect(&[label("top", "Tea", 0., 80.)]),
        "margin",
        "top"
    ));
}

#[test]
fn alignment_corrects_small_drift_but_not_distinct_columns() {
    let mut layers = [label("a", "Tea", 100., 80.), label("b", "Tea", 300., 80.)];
    layers[1].x += 4.;
    let report = inspect(&layers);
    let target = fix(&report, "align", "b")["x"].as_f64().unwrap();
    assert!((target - 240.).abs() < 0.01);
    layers[1].x += 160.;
    assert!(!has(&inspect(&layers), "align", "b"));
}

#[test]
fn small_mono_captions_are_exempt_from_the_two_face_limit() {
    let mut layers = [
        label("a", "Tea", 100., 120.),
        label("b", "Milk", 300., 80.),
        label("c", "Hot", 500., 60.),
        label("d", "01", 700., 32.),
    ];
    layers[0].font = "poster".into();
    layers[2].font = "serif".into();
    layers[3].font = "mono".into();
    let report = inspect(&layers);
    assert_eq!(fix(&report, "faces", "c")["font"], "sans");
    assert!(!has(&report, "faces", "d"));
}

#[test]
fn edge_fix_closes_a_sliver_but_respects_a_lock() {
    let mut b = board(&[panel("bar", [872., 120., 200., 80.], "#000000")]);
    let report = check(&b).unwrap();
    let x = fix(&report, "edge", "bar")["x"].as_f64().unwrap();
    assert_eq!(x, 880.);
    b.layers[0].locked = true;
    assert!(fix(&check(&b).unwrap(), "edge", "bar").is_null());
    b.layers[0].layer.x = x as f32;
    assert!(!has(&check(&b).unwrap(), "edge", "bar"));
}

#[test]
fn glance_ranks_title_under_faint_but_not_opaque_white_rect() {
    let mut layers = [
        label("title", "KOPI", 360., 140.),
        panel("cover", [0., 0., 1080., 1080.], "#FFFFFF"),
    ];
    layers[1].opacity = 1.;
    assert_eq!(inspect(&layers).order, ["title"]);
    layers[1].opacity = 100.;
    assert!(inspect(&layers).order.is_empty());
}

#[test]
fn translucent_button_applies_opacity_once_to_fill_and_ink() {
    let mut button = label("cta", "KOPI", 360., 80.);
    button.kind = "button".into();
    button.fill = PAPER.into();
    button.opacity = 50.;
    let mut page = board(&[button]);
    page.bg = "#000000".into();
    let with_word = check(&page).unwrap();
    page.layers[0].layer.text = "KL".into();
    assert!(has(&with_word, "review", "cta"));
    assert!(with_word.heat.iter().any(|&v| v > 0));
    assert!(with_word.heat == check(&page).unwrap().heat);
}

#[test]
fn glance_ranks_title_under_faint_white_png() {
    let mut cover = png_photo(Color::WHITE);
    cover.opacity = 1.;
    assert_eq!(
        inspect(&[label("title", "KOPI", 360., 140.), cover]).order,
        ["title"]
    );
}

#[test]
fn intent_prioritises_the_requested_role_without_changing_glance_order() {
    let mut b = board(&[
        label("title", "KOPI", 260., 200.),
        label("price", "12", 800., 40.),
    ]);
    let original = check(&b).unwrap();
    assert_eq!(original.order, ["title", "price"]);
    assert!(!original.issues.iter().any(|i| i.code == "intent"));
    for intent in ["product", "date", "unknown"] {
        b.intent = Some(intent.into());
        assert_eq!(check(&b).unwrap().score, original.score);
    }
    b.intent = Some("price".into());
    let report = check(&b).unwrap();
    assert_eq!(report.order, original.order);
    let issue = &report.issues[0];
    assert_eq!(
        (
            issue.code,
            issue.id.as_str(),
            issue.detail.as_str(),
            issue.cost
        ),
        ("intent", "price", "2", 15)
    );
    assert_eq!(issue.fix, json!({"intent":true}));
    assert_eq!(report.score, original.score.saturating_sub(15));
    b.layers[1].locked = true;
    assert!(fix(&check(&b).unwrap(), "intent", "price").is_null());
}

#[test]
fn intent_uses_explicit_roles_on_custom_layers() {
    let mut b = board(&[
        label("hero", "KOPI", 260., 200.),
        label("note", "KL", 800., 40.),
    ]);
    for (intent, role) in [
        ("offer", "cta"),
        ("date", "event_date"),
        ("product", "title"),
    ] {
        b.intent = Some(intent.into());
        b.layers[1].role = Some(role.into());
        assert!(has(&check(&b).unwrap(), "intent", "note"));
    }
}

#[test]
fn glance_ranks_visible_ink_not_layer_order() {
    let layers = [
        label("hero", "KOPI", 260., 200.),
        label("note", "KL", 800., 40.),
        panel("cover", [180., 200., 720., 320.], "#FFFFFF"),
    ];
    let visible = inspect(&layers[..2]);
    assert_eq!(visible.order, ["hero", "note"]);
    assert_eq!(visible.heat.len(), 27 * 27);
    assert!(visible.heat.contains(&255));
    let covered = inspect(&layers);
    assert!(!covered.order.iter().any(|id| id == "hero"));
    assert!(covered.order.iter().any(|id| id == "note"));
}

#[test]
fn variety_distinguishes_repositioning_and_offer_led_layouts_from_recolouring() {
    let mut layers = [label("title", "Tea", 100., 140.)];
    let original = inspect(&layers);
    layers[0].fill = "#003366".into();
    assert!(original.similar(&inspect(&layers)));
    layers[0].y = 800.;
    assert!(!original.similar(&inspect(&layers)));
    layers[0].y = 100.;
    layers[0].text = "RM10".into();
    assert!(!original.similar(&inspect(&layers)));
    let empty = inspect(&[]);
    assert!(!empty.similar(&empty));
}
