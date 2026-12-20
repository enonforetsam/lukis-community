use std::cell::RefCell;

// Separate from the JSON request buffer: JS needs aligned doubles and reuses
// the same storage synchronously for input and output.
thread_local! {
    static DATA: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn hit_buffer(len: usize) -> *mut f64 {
    DATA.with(|data| {
        let mut buf = data.borrow_mut();
        if len > buf.len() {
            buf.resize(len, 0.0);
        }
        buf.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn hit_stack(count: usize, x: f64, y: f64) -> usize {
    DATA.with(|data| {
        let mut buf = data.borrow_mut();
        let mut hits = 0;
        // Frontmost first, so compacting indices never overwrites unread rows.
        for i in 0..count.min(buf.len() / 6) {
            let row = &buf[i * 6..][..6];
            let (w, h) = (row[2] / 2.0, row[3] / 2.0);
            let (dx, dy) = (x - row[0] - w, y - row[1] - h);
            let (s, c) = if row[4] == 0.0 {
                (0.0, 1.0)
            } else {
                (row[4] * std::f64::consts::PI / 180.0).sin_cos()
            };
            let eps = 8.0 * f64::EPSILON * (w + h);
            if (dx * c + dy * s).abs() <= w + eps && (dy * c - dx * s).abs() <= h + eps {
                let index = row[5];
                buf[hits] = index;
                hits += 1;
            }
        }
        hits
    })
}

#[no_mangle]
pub extern "C" fn hit_nearest(points: usize, refs: usize, tolerance: f64) -> bool {
    DATA.with(|data| {
        let mut buf = data.borrow_mut();
        if points > buf.len() || refs > buf.len() - points {
            return false;
        }
        let (moving, rest) = buf.split_at(points);
        let mut nearest = tolerance;
        let mut result = None;
        for &p in moving {
            for &q in &rest[..refs] {
                let delta = q - p;
                // Strict comparison preserves the first guide on ties.
                if delta.abs() < nearest {
                    nearest = delta.abs();
                    result = Some((q, delta));
                }
            }
        }
        if let Some((target, delta)) = result {
            buf[0] = target;
            buf[1] = delta;
        }
        result.is_some()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rotated_edge_and_stack_order() {
        DATA.with(|data| {
            *data.borrow_mut() = vec![
                0., 0., 10., 2., 90., 4., 0., 0., 10., 2., 0., 3., 0., 0., 5., 6., 0., 1.,
            ];
        });
        assert_eq!(hit_stack(3, 5., 6.), 2);
        DATA.with(|data| assert_eq!(&data.borrow()[..2], &[4., 1.]));
    }

    #[test]
    fn strict_tolerance_and_first_match() {
        DATA.with(|data| *data.borrow_mut() = vec![5., 9., 6., 4., 8.]);
        assert!(!hit_nearest(2, 3, 1.));
        assert!(hit_nearest(2, 3, 2.));
        DATA.with(|data| assert_eq!(&data.borrow()[..2], &[6., 1.]));
    }
}
