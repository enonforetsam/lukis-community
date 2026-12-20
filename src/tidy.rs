pub fn grid(rects: Vec<[f32; 4]>, key: Option<usize>) -> Vec<[f32; 2]> {
    let Some(&[mut left, mut top, _, _]) = rects.first() else {
        return Vec::new();
    };
    let (mut width, mut height) = (0.0_f32, 0.0_f32);
    for &[x, y, w, h] in &rects {
        left = left.min(x);
        top = top.min(y);
        width = width.max(w);
        height = height.max(h);
    }

    let columns = (rects.len() as f64).sqrt().ceil() as usize;
    let mut order: Vec<_> = (0..rects.len()).collect();
    order.sort_unstable_by(|&a, &b| {
        rects[a][1]
            .total_cmp(&rects[b][1])
            .then_with(|| rects[a][0].total_cmp(&rects[b][0]))
            .then(a.cmp(&b))
    });

    let mut anchor = [left, top];
    let mut origin = [0.0, 0.0];
    let mut positions = vec![[0.0; 2]; rects.len()];
    for (slot, i) in order.into_iter().enumerate() {
        positions[i] = [
            (slot % columns) as f32 * (width + 24.0),
            (slot / columns) as f32 * (height + 24.0),
        ];
        if key == Some(i) {
            anchor = [rects[i][0], rects[i][1]];
            origin = positions[i];
        }
    }
    for [x, y] in &mut positions {
        // Subtract before adding so the key keeps even subpixel coordinates.
        *x = anchor[0] + (*x - origin[0]);
        *y = anchor[1] + (*y - origin[1]);
    }
    positions
}

#[cfg(test)]
mod tests {
    use super::grid;

    #[test]
    fn reading_order_uses_max_dimensions_and_returns_input_order() {
        let rects = vec![
            [10., 80., 6., 10.],
            [50., 5., 12., 4.],
            [20., 5., 1., 16.],
            [-5., 80., 4., 8.],
            [70., 5., 5., 5.],
        ];
        assert_eq!(
            grid(rects, None),
            [[31., 45.], [31., 5.], [-5., 5.], [-5., 45.], [67., 5.]]
        );
    }

    #[test]
    fn key_anchors_its_sorted_slot_and_ties_keep_input_order() {
        let rects = vec![[0.1, 0.2, 8., 8.]; 4];
        assert_eq!(
            grid(rects, Some(3)),
            [[-31.9, -31.8], [0.1, -31.8], [-31.9, 0.2], [0.1, 0.2]]
        );
    }

    #[test]
    fn empty_and_single_selections_are_unchanged() {
        assert!(grid(vec![], None).is_empty());
        assert_eq!(grid(vec![[-2., 3., 4., 5.]], Some(9)), [[-2., 3.]]);
    }
}
