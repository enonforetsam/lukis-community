use std::collections::BTreeSet;
use std::path::Path;
use std::time::Instant;
use ttf_parser::{Face, GlyphId, OutlineBuilder, Tag};

#[allow(dead_code)]
#[path = "../build.rs"]
mod font_build;

const FONTS: [(&str, Option<(u16, u16)>); 21] = [
    ("AbrilFatface.ttf", None),
    ("AlfaSlabOne.ttf", None),
    ("Anton.ttf", None),
    ("Bangers.ttf", None),
    ("BebasNeue.ttf", None),
    ("Cinzel.ttf", Some((400, 900))),
    ("DMSans.ttf", Some((100, 1000))),
    ("DMSans-Italic.ttf", Some((100, 1000))),
    ("Fredoka.ttf", Some((300, 700))),
    ("GreatVibes.ttf", None),
    ("JetBrainsMono.ttf", Some((100, 800))),
    ("JetBrainsMono-Italic.ttf", Some((100, 800))),
    ("KaushanScript.ttf", None),
    ("LilitaOne.ttf", None),
    ("Monoton.ttf", None),
    ("Orbitron.ttf", Some((400, 900))),
    ("Outfit.ttf", Some((100, 900))),
    ("Pacifico.ttf", None),
    ("PlayfairDisplay.ttf", Some((400, 900))),
    ("PlayfairDisplay-Italic.ttf", Some((400, 900))),
    ("Righteous.ttf", None),
];

#[derive(Debug, PartialEq)]
enum Command {
    Move([u32; 2]),
    Line([u32; 2]),
    Quad([u32; 4]),
    Curve([u32; 6]),
    Close,
}

#[derive(Default)]
struct Outline(Vec<Command>);

impl OutlineBuilder for Outline {
    fn move_to(&mut self, x: f32, y: f32) {
        self.0.push(Command::Move([x.to_bits(), y.to_bits()]));
    }

    fn line_to(&mut self, x: f32, y: f32) {
        self.0.push(Command::Line([x.to_bits(), y.to_bits()]));
    }

    fn quad_to(&mut self, x1: f32, y1: f32, x: f32, y: f32) {
        self.0.push(Command::Quad([x1, y1, x, y].map(f32::to_bits)));
    }

    fn curve_to(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, x: f32, y: f32) {
        self.0
            .push(Command::Curve([x1, y1, x2, y2, x, y].map(f32::to_bits)));
    }

    fn close(&mut self) {
        self.0.push(Command::Close);
    }
}

fn compare_character_maps(name: &str, original: &Face<'_>, reduced: &Face<'_>) -> usize {
    let tag = Tag::from_bytes(b"cmap");
    // Raw equality also covers variation selectors and formats codepoints() cannot enumerate.
    assert!(
        original.raw_face().table(tag) == reduced.raw_face().table(tag),
        "{name}: cmap bytes changed"
    );
    let a = original.tables().cmap.expect("original cmap").subtables;
    let b = reduced.tables().cmap.expect("reduced cmap").subtables;
    assert_eq!(a.len(), b.len(), "{name}: cmap subtable count");
    let mut unicode = BTreeSet::new();
    for index in 0..a.len() {
        let a = a.get(index).expect("original cmap subtable");
        let b = b.get(index).expect("reduced cmap subtable");
        assert_eq!(a.platform_id, b.platform_id, "{name}: cmap platform");
        assert_eq!(a.encoding_id, b.encoding_id, "{name}: cmap encoding");
        assert_eq!(a.is_unicode(), b.is_unicode(), "{name}: cmap Unicode flag");
        let mut points = BTreeSet::new();
        a.codepoints(|point| {
            points.insert(point);
        });
        b.codepoints(|point| {
            points.insert(point);
        });
        for point in points {
            assert_eq!(
                a.glyph_index(point),
                b.glyph_index(point),
                "{name}: cmap {index}, codepoint U+{point:04X}"
            );
            if a.is_unicode() {
                unicode.insert(point);
            }
        }
    }
    assert!(!unicode.is_empty(), "{name}: no Unicode coverage exercised");
    for &point in &unicode {
        if let Some(character) = char::from_u32(point) {
            assert_eq!(
                original.glyph_index(character),
                reduced.glyph_index(character),
                "{name}: character U+{point:04X}"
            );
        }
    }
    unicode.len()
}

#[test]
fn renderer_fonts_preserve_every_glyph_and_character_mapping() {
    let started = Instant::now();
    let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("fonts");
    let generated = Path::new(env!("OUT_DIR")).join("renderer-fonts");
    let actual: BTreeSet<_> = std::fs::read_dir(&source)
        .expect("bundled font directory")
        .map(|entry| entry.expect("font directory entry").path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "ttf"))
        .map(|path| path.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    let expected = FONTS.iter().map(|(name, _)| name.to_string()).collect();
    assert_eq!(
        actual, expected,
        "every bundled font must have parity coverage"
    );
    let mut glyph_instances = 0;
    let mut commands = 0;
    for (name, range) in FONTS {
        let original_bytes = std::fs::read(source.join(name)).expect("original bundled font");
        let reduced_bytes = std::fs::read(generated.join(name))
            .unwrap_or_else(|error| panic!("{}: {error}", generated.join(name).display()));
        let shared = env!("LUKIS_SHARED_SITE_FONTS") == "1"
            && matches!(
                name,
                "Anton.ttf" | "PlayfairDisplay.ttf" | "JetBrainsMono.ttf"
            );
        if shared {
            assert_eq!(
                reduced_bytes, original_bytes,
                "{name}: shared browser font changed"
            );
        }
        assert!(
            shared || reduced_bytes.len() < original_bytes.len(),
            "{name}: font was not reduced"
        );
        let mut original = Face::parse(&original_bytes, 0).expect("original face");
        let mut reduced = Face::parse(&reduced_bytes, 0).expect("reduced face");
        let post_tag = Tag::from_bytes(b"post");
        let original_post = original.raw_face().table(post_tag).expect("original post");
        let reduced_post = reduced.raw_face().table(post_tag).expect("reduced post");
        if shared {
            assert_eq!(original_post, reduced_post, "{name}: shared post changed");
        } else {
            assert_eq!(reduced_post.len(), 32, "{name}: post length");
            assert_eq!(
                &reduced_post[..4],
                &0x00030000u32.to_be_bytes(),
                "{name}: post version"
            );
            assert_eq!(
                &original_post[4..32],
                &reduced_post[4..32],
                "{name}: post metadata"
            );
        }
        for bytes in [b"GPOS", b"GSUB", b"GDEF"] {
            assert!(
                shared || reduced.raw_face().table(Tag::from_bytes(bytes)).is_none(),
                "{name}: {:?} was not removed",
                Tag::from_bytes(bytes)
            );
        }
        assert_eq!(
            original.units_per_em(),
            reduced.units_per_em(),
            "{name}: units per em"
        );
        assert_eq!(
            original.number_of_glyphs(),
            reduced.number_of_glyphs(),
            "{name}: glyph count"
        );
        assert!(original.number_of_glyphs() > 0, "{name}: empty font");
        let characters = compare_character_maps(name, &original, &reduced);
        let original_axes: Vec<_> = original.variation_axes().into_iter().collect();
        let reduced_axes: Vec<_> = reduced.variation_axes().into_iter().collect();
        assert_eq!(original_axes, reduced_axes, "{name}: variation axes");
        let weight_tag = Tag::from_bytes(b"wght");
        let weight_axis = original_axes.iter().find(|axis| axis.tag == weight_tag);
        let mut weights = vec![None];
        if let Some((minimum, maximum)) = range {
            let axis = weight_axis.expect("UI variable font must expose a weight axis");
            assert_eq!(
                axis.min_value,
                f32::from(minimum),
                "{name}: minimum UI weight"
            );
            assert_eq!(
                axis.max_value,
                f32::from(maximum),
                "{name}: maximum UI weight"
            );
            weights.extend(
                (minimum..=maximum)
                    .step_by(50)
                    .map(|weight| Some(f32::from(weight))),
            );
            weights.push(Some(axis.def_value));
        } else {
            assert!(
                weight_axis.is_none(),
                "{name}: static font gained a weight axis"
            );
        }
        let mut a = Outline::default();
        let mut b = Outline::default();
        for weight in &weights {
            if let Some(weight) = weight {
                assert!(original.set_variation(weight_tag, *weight).is_some());
                assert!(reduced.set_variation(weight_tag, *weight).is_some());
            }
            assert_eq!(
                original.variation_coordinates(),
                reduced.variation_coordinates(),
                "{name}: weight {weight:?}"
            );
            assert_eq!(
                original.ascender(),
                reduced.ascender(),
                "{name}: ascender at {weight:?}"
            );
            assert_eq!(
                original.descender(),
                reduced.descender(),
                "{name}: descender at {weight:?}"
            );
            assert_eq!(
                original.line_gap(),
                reduced.line_gap(),
                "{name}: line gap at {weight:?}"
            );
            assert_eq!(
                original.italic_angle().to_bits(),
                reduced.italic_angle().to_bits(),
                "{name}: italic angle at {weight:?}"
            );
            assert_eq!(
                original.is_italic(),
                reduced.is_italic(),
                "{name}: italic flag at {weight:?}"
            );
            assert_eq!(
                original.is_monospaced(),
                reduced.is_monospaced(),
                "{name}: fixed pitch at {weight:?}"
            );
            assert_eq!(
                original.underline_metrics(),
                reduced.underline_metrics(),
                "{name}: underline at {weight:?}"
            );
            assert_eq!(
                original.strikeout_metrics(),
                reduced.strikeout_metrics(),
                "{name}: strikeout at {weight:?}"
            );
            assert_eq!(
                original.weight(),
                reduced.weight(),
                "{name}: weight at {weight:?}"
            );
            assert_eq!(
                original.width(),
                reduced.width(),
                "{name}: width at {weight:?}"
            );
            assert_eq!(
                original.style(),
                reduced.style(),
                "{name}: style at {weight:?}"
            );
            assert_eq!(
                original.is_regular(),
                reduced.is_regular(),
                "{name}: regular flag at {weight:?}"
            );
            assert_eq!(
                original.is_bold(),
                reduced.is_bold(),
                "{name}: bold flag at {weight:?}"
            );
            assert_eq!(
                original.is_oblique(),
                reduced.is_oblique(),
                "{name}: oblique flag at {weight:?}"
            );
            for id in 0..original.number_of_glyphs() {
                let glyph = GlyphId(id);
                a.0.clear();
                b.0.clear();
                let original_bbox = original.outline_glyph(glyph, &mut a);
                let reduced_bbox = reduced.outline_glyph(glyph, &mut b);
                assert_eq!(
                    original_bbox, reduced_bbox,
                    "{name}: outline bbox, glyph {id}, weight {weight:?}"
                );
                assert_eq!(
                    a.0.len(),
                    b.0.len(),
                    "{name}: command count, glyph {id}, weight {weight:?}"
                );
                for (index, (a, b)) in a.0.iter().zip(&b.0).enumerate() {
                    assert_eq!(
                        a, b,
                        "{name}: command {index}, glyph {id}, weight {weight:?}"
                    );
                }
                assert_eq!(
                    original.glyph_bounding_box(glyph),
                    reduced.glyph_bounding_box(glyph),
                    "{name}: glyph bbox, glyph {id}, weight {weight:?}"
                );
                assert_eq!(
                    original.glyph_hor_advance(glyph),
                    reduced.glyph_hor_advance(glyph),
                    "{name}: advance, glyph {id}, weight {weight:?}"
                );
                assert_eq!(
                    original.glyph_hor_side_bearing(glyph),
                    reduced.glyph_hor_side_bearing(glyph),
                    "{name}: bearing, glyph {id}, weight {weight:?}"
                );
                glyph_instances += 1;
                commands += a.0.len();
            }
        }
        eprintln!(
            "{name}: {} glyphs x {} weight states; {characters} Unicode codepoints",
            original.number_of_glyphs(),
            weights.len()
        );
    }
    eprintln!("Font parity: {} fonts, {glyph_instances} glyph instances, {commands} bit-exact path commands in {:?}", FONTS.len(), started.elapsed());
}
