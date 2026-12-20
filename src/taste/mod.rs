mod cache;
mod glance;
mod mask;
mod picture;
#[cfg(test)]
mod tests;

use crate::{Layer, PAPER};
#[cfg(target_arch = "wasm32")]
pub(crate) use cache::live;
use mask::{Mask, W};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Deserialize, Clone)]
pub struct Board {
    pub size: String,
    pub bg: String,
    pub layers: Vec<Item>,
    #[serde(default)]
    intent: Option<String>,
    #[serde(default)]
    accent: Option<String>,
    #[serde(default)]
    bg_paint: Option<Value>,
    #[cfg(target_arch = "wasm32")]
    #[serde(default)]
    reuse: Vec<usize>,
}

#[derive(Deserialize, Clone)]
pub struct Item {
    #[serde(flatten)]
    layer: Layer,
    #[serde(default)]
    role: Option<String>,
    #[serde(default)]
    paint: Option<Value>,
    #[serde(default)]
    locked: bool,
}

impl std::ops::Deref for Item {
    type Target = Layer;

    fn deref(&self) -> &Layer {
        &self.layer
    }
}

#[derive(Serialize)]
pub struct Issue {
    code: &'static str,
    id: String,
    detail: String,
    cost: u8,
    fix: Value,
}

#[derive(Serialize)]
pub struct Report {
    attention: Vec<(String, f32)>,
    ratios: Vec<(String, String)>,
    #[cfg(target_arch = "wasm32")]
    contrast_warnings: Vec<(String, f32)>,
    pub(crate) anchors: Vec<(String, [f32; 4])>,
    score: u8,
    issues: Vec<Issue>,
    order: Vec<String>,
    heat: Vec<u8>,
    signature: Vec<i32>,
}

impl Report {
    pub fn similar(&self, other: &Self) -> bool {
        self.signature.len() > 1 && self.signature == other.signature
    }
}

fn rgb(fill: &str) -> [u8; 3] {
    let c = u32::from_str_radix(fill.trim_start_matches('#'), 16).unwrap_or_default();
    [(c >> 16) as u8, (c >> 8) as u8, c as u8]
}

fn distance(a: [u8; 3], b: [u8; 3]) -> f32 {
    a.into_iter()
        .zip(b)
        .map(|(x, y)| (x as f32 - y as f32).powi(2))
        .sum::<f32>()
        .sqrt()
}

fn lum(color: [u8; 3]) -> f32 {
    let [r, g, b] = color.map(|x| {
        let v = x as f32 / 255.0;
        if v <= 0.04045 {
            v / 12.92
        } else {
            ((v + 0.055) / 1.055).powf(2.4)
        }
    });
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

fn ratio(a: f32, b: f32) -> f32 {
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

fn action(layer: &Layer) -> bool {
    let label = layer.text.to_lowercase();
    layer.id == "cta"
        || layer.kind == "button"
        || [
            "order ", "pesan ", "tempah ", "whatsapp", "shop now", "beli ",
        ]
        .iter()
        .any(|prefix| label.starts_with(prefix))
}

fn offer(layer: &Layer) -> bool {
    layer.id == "price"
        || layer.text.contains('%')
        || layer.text.starts_with("RM")
        || layer.text.parse::<f32>().is_ok()
}

fn text(layer: &Layer) -> bool {
    matches!(layer.kind.as_str(), "text" | "button")
}

fn matches_intent(item: &Item, intent: &str) -> bool {
    let role = item.role.as_deref().unwrap_or(&item.id);
    text(item)
        && matches!(
            (intent, role),
            ("product", "title" | "product")
                | ("price", "price")
                | ("offer", "offer" | "cta")
                | ("date", "date" | "event_date")
        )
}

struct Entry<'a> {
    l: &'a Item,
    rect: [f32; 4],
    px: f32,
    area: f32,
}

impl Entry<'_> {
    fn x(&self) -> f32 {
        match self.l.align.as_str() {
            "left" => self.rect[0],
            "right" => self.rect[2],
            _ => (self.rect[0] + self.rect[2]) / 2.0,
        }
    }
}

pub fn check(board: &Board) -> Result<Report, String> {
    evaluate(board, &mut cache::Cache::default())
}

fn evaluate(board: &Board, cache: &mut cache::Cache) -> Result<Report, String> {
    let height = crate::height(&board.size) as f32;
    if height == 0.0 || board.layers.len() > 300 || !crate::color(&board.bg) {
        return Err("Invalid board".into());
    }

    let mut issues = vec![];
    let mut ratios = vec![];
    let mut readings = vec![];
    #[cfg(target_arch = "wasm32")]
    let mut contrast_warnings = vec![];
    let mut add = |code: &'static str, layer: &Item, detail: String, cost: u8, fix: Value| {
        issues.push(Issue {
            code,
            id: layer.id.clone(),
            detail,
            cost,
            fix: if layer.locked || layer.paint.is_some() {
                Value::Null
            } else {
                fix
            },
        });
    };

    let h = (height / 4.0).ceil() as usize;
    // A cold board has no previous layers to reuse. Seed the next edit without
    // scanning every earlier layer of this board for every new ID.
    let lookup = !cache.is_empty();
    let mut entries = vec![];
    let mut surface = vec![rgb(&board.bg); W * h];
    let mut canvas = vec![0usize; W * h];
    let mut energy = vec![0f32; W * h];
    // The dominant attention owner need not be the topmost paint.
    let mut unknown = vec![board.bg_paint.is_some(); W * h];
    let mut palette: Vec<&str> = vec![&board.bg];

    for l in board
        .layers
        .iter()
        .filter(|l| !l.hidden && l.opacity > 0.0 && l.w > 0.0 && l.h > 0.0)
    {
        if !crate::color(&l.fill)
            || [l.x, l.y, l.w, l.h, l.px, l.tracking, l.leading]
                .iter()
                .any(|v| !v.is_finite() || v.abs() > 8192.0)
            || !l.rotation.is_finite()
            || (text(l) && l.text.len() > 512)
        {
            return Err("Invalid layer".into());
        }

        let (mask, raster) = cache.get(board, l, h, lookup)?;
        let [left, top, right, bottom] = mask.rect;
        let px = mask.px;
        let mut area = (right.min(1080.0) - left.max(0.0)).max(0.0)
            * (bottom.min(height) - top.max(0.0)).max(0.0)
            / (1080.0 * height);
        let color = rgb(&l.fill);
        let index = entries.len() + 1;
        let shape = matches!(l.kind.as_str(), "rect" | "ellipse");
        let uncertain = l.paint.is_some() || l.opacity < 100.0;
        let opacity = (l.opacity / 100.).min(1.);

        if !shape && !text(l) {
            area = picture::paint(
                raster.as_ref().unwrap(),
                index,
                &mut surface,
                &mut canvas,
                &mut energy,
                &mut unknown,
                uncertain,
            ) as f32
                / (W * h) as f32;
        } else if l.kind != "text" {
            // Button lettering is measured against the button's own fill.
            mask.shape(l, h, |i| {
                // SVG applies opacity to the whole group, not twice where glyphs cover the fill.
                if opacity < 1. && l.kind == "button" && mask.pixels.binary_search(&i).is_ok() {
                    return;
                }
                let result = picture::blend(surface[i], color, opacity);
                let power = picture::contrast(surface[i], result);
                picture::attribute(&mut canvas[i], &mut energy[i], index, power, opacity);
                surface[i] = result;
                unknown[i] = uncertain;
            });
        }

        if text(l) {
            let button = l.kind == "button";
            let ink = if button { rgb(PAPER) } else { color };
            let fg = lum(ink);
            let need = if px < 47.99 { 4.5 } else { 3.0 };
            let mut worst = 21f32;
            let mut white = 21f32;
            let mut black = 21f32;
            let mut manual = uncertain;

            for &i in &mask.pixels {
                manual |= unknown[i];
                let bg = lum(surface[i]);
                worst = worst.min(ratio(fg, bg));
                white = white.min(ratio(1.0, bg));
                black = black.min(ratio(0.0, bg));
                let result = picture::blend(surface[i], ink, opacity);
                let power = if button && opacity < 1. {
                    let under = picture::blend(surface[i], color, opacity);
                    picture::contrast(surface[i], result) + 1.5 * picture::contrast(under, result)
                } else {
                    picture::contrast(surface[i], result) * 2.5
                };
                picture::attribute(&mut canvas[i], &mut energy[i], index, power, opacity);
                surface[i] = result;
                unknown[i] = uncertain;
            }

            if px == 0.0 {
                add("fit", l, String::new(), 16, Value::Null);
            } else if manual || mask.pixels.is_empty() {
                add("review", l, String::new(), 0, Value::Null);
            } else {
                readings.push((
                    index,
                    l,
                    std::rc::Rc::downgrade(&mask),
                    worst,
                    need,
                    black,
                    white,
                ));
            }

            let min = if action(l) { 48.0 } else { 28.0 };
            if px + 0.01 < min {
                add(
                    "small",
                    l,
                    format!("{:.2} → {min} px", px),
                    if px < 28.0 { 20 } else { 7 },
                    json!({"px": min}),
                );
            }

            let story = height == 1920.0 && (top < 240.0 || bottom > 1600.0);
            let bleed = px >= 150.0 && right - left >= 918.0;
            let dx = if bleed {
                0.0
            } else if left < 24.0 {
                72.0 - left
            } else if right > 1056.0 {
                1008.0 - right
            } else {
                0.0
            };
            let dy = if story {
                if top < 240.0 {
                    240.0 - top
                } else {
                    1600.0 - bottom
                }
            } else if top < 24.0 {
                72.0 - top
            } else if bottom > height - 24.0 {
                height - 72.0 - bottom
            } else {
                0.0
            };
            if dx != 0.0 || dy != 0.0 {
                add(
                    if story { "story" } else { "margin" },
                    l,
                    format!("{:.0} px", dx.abs().max(dy.abs())),
                    if story { 5 } else { 10 },
                    json!({"x": l.x + dx, "y": l.y + dy}),
                );
            }
        } else if shape && l.rotation == 0.0 && color != rgb(&board.bg) {
            for (gap, key, pos) in [
                (left, "x", 0.0),
                (top, "y", 0.0),
                (1080.0 - right, "x", 1080.0 - l.w),
                (height - bottom, "y", height - l.h),
            ] {
                if gap > 0.0 && gap < 16.0 {
                    add("edge", l, format!("{gap:.0} px"), 3, json!({(key): pos}));
                    break;
                }
            }
        }

        if (shape || text(l)) && l.paint.is_none() && !palette.contains(&l.fill.as_str()) {
            if let Some(fill) = palette
                .iter()
                .find(|s| distance(rgb(s), color) < 10.0 && rgb(s) != color)
            {
                add(
                    "merge",
                    l,
                    format!("{} → {fill}", l.fill),
                    3,
                    if text(l) && rgb(fill) == rgb(&board.bg) {
                        Value::Null
                    } else {
                        json!({"fill": fill})
                    },
                );
            } else if area >= 0.01 || text(l) {
                palette.push(&l.fill);
                if palette.len() > 5 {
                    add(
                        "palette",
                        l,
                        palette.len().to_string(),
                        3,
                        json!({"fill": palette[1]}),
                    );
                }
            }
        }
        entries.push(Entry {
            l,
            px,
            rect: mask.rect,
            area,
        });
    }

    // Only the final stack can tell whether a colour change would even be visible.
    for (index, l, mask, worst, need, black, white) in readings {
        // A large page can evict earlier masks. Don't pin them past the cache budget.
        let mask = match mask.upgrade() {
            Some(mask) => mask,
            None => cache.get(board, l, h, true)?.0,
        };
        if !mask.pixels.iter().any(|&i| canvas[i] == index) {
            add("review", l, "covered".into(), 0, Value::Null);
            continue;
        }
        ratios.push((l.id.clone(), format!("{worst:.1}")));
        if worst < need {
            #[cfg(target_arch = "wasm32")]
            contrast_warnings.push((l.id.clone(), worst));
            let fix = if l.kind == "button" || black >= need {
                json!({"fill": "#000000"})
            } else if white >= need {
                json!({"fill": "#FFFFFF"})
            } else {
                Value::Null
            };
            add("contrast", l, format!("{worst:.1}:1 / {need}:1"), 16, fix);
        }
    }

    let mut type_layers: Vec<_> = entries.iter().filter(|e| e.px > 0.0).collect();
    type_layers.sort_by(|a, b| b.px.total_cmp(&a.px));
    let mut signature = vec![height as i32];
    if let Some(&hero) = type_layers.first() {
        let smallest = type_layers.last().unwrap().px;
        if hero.px < smallest * 2.5
            && !entries
                .iter()
                .any(|e| e.l.opacity == 100.0 && (0.08..0.85).contains(&e.area))
        {
            add(
                "hero",
                hero.l,
                format!("{:.1}× / 2.5×", hero.px / smallest),
                10,
                json!({"px": (smallest * 2.5).ceil()}),
            );
        }

        let mut faces: Vec<&str> = vec![];
        let mut level = hero;
        for (i, &e) in type_layers.iter().enumerate() {
            let l = e.l;
            let small_mono = l.font == "mono" && e.px <= 40.0;
            if !small_mono && !faces.contains(&l.font.as_str()) {
                if faces.len() >= 2 {
                    add("faces", l, l.font.clone(), 4, json!({"font": faces[1]}));
                } else {
                    faces.push(&l.font);
                }
            }

            let step = level.px / e.px;
            if step >= 1.06 {
                if step < 1.249 {
                    let target = (level.px / 1.25).floor();
                    add(
                        "step",
                        l,
                        format!("{:.0} / {:.0} px", e.px, level.px),
                        3,
                        json!({"px": target}),
                    );
                }
                level = e;
            } else if i == 1
                && (hero.l.y - l.y).abs() > hero.l.h.max(l.h) + 0.6 * hero.px
                && hero.l.text != l.text
            {
                add(
                    "compete",
                    l,
                    format!("{:.0} px", e.px),
                    5,
                    json!({"px": (hero.px / 1.25).floor()}),
                );
            }

            if l.rotation != 0.0 {
                continue;
            }
            let peers: Vec<_> = type_layers
                .iter()
                .filter(|p| {
                    p.l.align == l.align
                        && p.l.rotation == 0.0
                        && (p.x() - e.x()).abs() <= 6.0
                        && (0.625..=1.6).contains(&(p.px / e.px))
                })
                .collect();
            if peers.len() > 1 {
                let grid = match l.align.as_str() {
                    "left" => 72.0,
                    "right" => 208.0,
                    _ => 540.0,
                };
                let nearest = grid + ((e.x() - grid) / 160.0).round() * 160.0;
                let target = if l.align != "center"
                    && peers.iter().all(|p| (p.x() - nearest).abs() <= 6.0)
                {
                    nearest
                } else {
                    peers[0].x()
                };
                let dx = target - e.x();
                if dx.abs() > 0.5 {
                    add(
                        "align",
                        l,
                        format!("{dx:+.0} px"),
                        3,
                        json!({"x": l.x + dx}),
                    );
                }
            }
        }
        signature.extend([
            (hero.x() / 360.0) as i32,
            ((hero.rect[1] + hero.rect[3]) * 1.5 / height) as i32,
            (hero.px / height * 10.0) as i32,
            offer(hero.l) as i32,
        ]);
    }

    let (ranked, heat, groups, sums) = glance::rank(&entries, &canvas, &energy, &surface, h);
    let attention = ranked
        .iter()
        .map(|&i| (entries[i].l.id.clone(), sums[i]))
        .collect();
    let anchors = entries.iter().map(|e| (e.l.id.clone(), e.rect)).collect();
    if let Some(&first) = ranked.first() {
        let e = &entries[first];
        let area: f32 = entries
            .iter()
            .zip(&groups)
            .filter(|(_, g)| **g == first)
            .map(|(e, _)| e.area)
            .sum();
        if !type_layers.is_empty()
            && matches!(e.l.kind.as_str(), "rect" | "ellipse" | "motif" | "checks")
            && area < 0.08
        {
            add("distract", e.l, String::new(), 5, json!({"opacity": 40}));
        }
    }

    if let Some(intent) = board.intent.as_deref() {
        if let Some(pos) = ranked
            .iter()
            .position(|&i| matches_intent(entries[i].l, intent))
        {
            if pos > 0 {
                add(
                    "intent",
                    entries[ranked[pos]].l,
                    (pos + 1).to_string(),
                    15,
                    json!({"intent": true}),
                );
            }
        }
    }

    let price = ranked
        .iter()
        .position(|&i| text(entries[i].l) && offer(entries[i].l));
    let cta = ranked.iter().position(|&i| action(entries[i].l));
    if let (Some(p), Some(c)) = (price, cta) {
        if c < p {
            let e = &entries[ranked[p]];
            add(
                "sequence",
                e.l,
                format!("{} → {}", p + 1, c + 1),
                2,
                json!({"px": (e.px * 1.25).ceil()}),
            );
        }
    }

    let order = ranked
        .iter()
        .take(5)
        .map(|&i| entries[i].l.id.clone())
        .collect();
    issues.sort_by_key(|i| (i.code != "intent", std::cmp::Reverse(i.cost)));
    let score = issues.iter().fold(100u8, |s, i| s.saturating_sub(i.cost));
    Ok(Report {
        issues,
        score,
        order,
        heat,
        signature,
        attention,
        ratios,
        #[cfg(target_arch = "wasm32")]
        contrast_warnings,
        anchors,
    })
}
