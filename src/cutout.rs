pub fn refine(input: &[u8], w: usize, h: usize, output: &mut Vec<u8>) {
    output.clear();
    if !(1..=4096).contains(&w) || !(1..=4096).contains(&h) || input.len() != w * h * 5 {
        return;
    }
    let (photo, mask) = input.split_at(w * h * 4);
    output.extend_from_slice(mask);
    // Preserve the original Float32 colour table and double-precision accumulation.
    let weights: [f32; 766] = std::array::from_fn(|d| {
        let x = d as f64 / 55.;
        (1. / (1. + x * x)) as f32
    });
    for y in 1..h - 1 {
        for x in 1..w - 1 {
            let p = y * w + x;
            let center = mask[p];
            if matches!(center, 0 | 255)
                && [p - 1, p + 1, p - w, p + w]
                    .iter()
                    .all(|&q| mask[q] == center)
            {
                continue;
            }
            let mut total = 0.;
            let mut alpha = 0.;
            for row in [p - w, p, p + w] {
                for q in [row - 1, row, row + 1] {
                    let diff: usize = (0..3)
                        .map(|i| photo[p * 4 + i].abs_diff(photo[q * 4 + i]) as usize)
                        .sum();
                    let distance = 1 + usize::from(row != p) + usize::from(q != row);
                    let weight = f64::from(weights[diff]) / distance as f64;
                    total += weight;
                    alpha += f64::from(mask[q]) * weight;
                }
            }
            output[p] = ((alpha / total - 128.) * 1.12 + 128.).round_ties_even() as u8;
        }
    }
}

#[test]
fn edge_preserves_borders_and_contrast() {
    let mut input = vec![0; 125];
    for y in 0..5 {
        input[20 * y + 12..20 * y + 20].fill(255);
    }
    input[112] = 255;
    let mut out = vec![];
    refine(&input, 5, 5, &mut out);
    assert_eq!(
        &out[5..20],
        &[0, 0, 30, 0, 0, 0, 18, 75, 0, 0, 0, 0, 30, 0, 0]
    );
    refine(&input, 0, 1, &mut out);
    assert!(out.is_empty());
}
