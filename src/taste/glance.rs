use super::*;

// Nearby pieces of the same illustration share attention. Keep the strongest
// member as a pointer back to an editable layer, not a synthetic layer ID.
fn connected(a: &Entry, b: &Entry) -> bool {
    let [x, y, r, d] = a.rect;
    let [u, v, s, t] = b.rect;
    if text(a.l) || text(b.l) {
        return a.px > 0.
            && b.px > 0.
            && a.l.font == b.l.font
            && (0.8..1.25).contains(&(a.px / b.px))
            && a.px > 100.
            && x.max(u) < r.min(s)
            && y.max(v) - d.min(t) < a.px * 0.6
            && offer(a.l) == offer(b.l);
    }
    a.area < 0.4 && b.area < 0.4 && x.max(u) <= r.min(s) && y.max(v) <= d.min(t)
}

pub(super) fn rank(
    entries: &[Entry],
    canvas: &[usize],
    energy: &[f32],
    surface: &[[u8; 3]],
    h: usize,
) -> (Vec<usize>, Vec<u8>, Vec<usize>, Vec<f32>) {
    let mut weights = vec![0.; entries.len()];
    let mut heat = vec![0f32; 27 * h.div_ceil(10)];
    for (i, &owner) in canvas.iter().enumerate() {
        if owner == 0 {
            continue;
        }
        let e = &entries[owner - 1];
        let (x, y) = (i % W, i / W);
        let edge = x >= 3 && canvas[i - 3] != owner
            || y >= 3 && canvas[i - W * 3] != owner
            || x + 3 < W && canvas[i + 3] != owner
            || y + 3 < h && canvas[i + W * 3] != owner;
        let bias =
            1. - 0.4 * ((x as f32 / W as f32 - 0.5).abs() + (y as f32 / h as f32 - 0.5).abs());
        let picture = matches!(
            e.l.kind.as_str(),
            "art" | "image" | "icon" | "vector" | "motif"
        );
        let power = if picture {
            let mut local = 0.;
            for step in [2, 8] {
                // A caption above a photo must not give its own edges to the photo.
                if x >= step && canvas[i - step] <= owner {
                    local += picture::contrast(surface[i], surface[i - step]);
                }
                if y >= step && canvas[i - W * step] <= owner {
                    local += picture::contrast(surface[i], surface[i - W * step]);
                }
            }
            // Four directional samples contribute to local contrast. Average
            // them, rather than giving one photo four votes against a word.
            bias * (0.3 * energy[i] + local) * 0.25
        } else {
            energy[i] * bias * if edge || text(e.l) { 1. } else { 0.06 }
        };
        weights[owner - 1] += power;
        heat[y / 10 * 27 + x / 10] += power;
    }
    let peak = heat.iter().copied().fold(0.001, f32::max);
    let heat = heat
        .into_iter()
        .map(|v| ((v / peak).sqrt() * 255.) as u8)
        .collect();
    let mut groups: Vec<_> = (0..entries.len()).collect();
    for (i, a) in entries.iter().enumerate() {
        if weights[i] == 0. {
            continue;
        }
        for (j, b) in entries[..i].iter().enumerate() {
            if weights[j] == 0. || groups[i] == groups[j] || !connected(a, b) {
                continue;
            }
            let (from, to) = if weights[groups[i]] > weights[groups[j]] {
                (groups[j], groups[i])
            } else {
                (groups[i], groups[j])
            };
            for id in &mut groups {
                if *id == from {
                    *id = to;
                }
            }
        }
    }
    let mut sums = vec![0f32; entries.len()];
    for (i, &g) in groups.iter().enumerate() {
        sums[g] += weights[i];
    }
    let mut ranked: Vec<_> = (0..entries.len())
        .filter(|&i| {
            sums[i] > 0.
                && (!matches!(entries[i].l.kind.as_str(), "rect" | "ellipse")
                    || entries[i].area < 0.7)
        })
        .collect();
    ranked.sort_by(|&a, &b| sums[b].total_cmp(&sums[a]));
    (ranked, heat, groups, sums)
}
