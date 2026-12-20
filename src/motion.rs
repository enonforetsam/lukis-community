/// Evaluate the incoming curve of a key, with exact endpoints for long holds.
#[no_mangle]
pub extern "C" fn motion_mix(curve: u32, t: f64, from: f64, to: f64) -> f64 {
    if t <= 0.0 {
        return from;
    }
    if t >= 1.0 {
        return to;
    }
    let u = 1.0 - t;
    let k = match curve {
        1 => t * t * t,
        2 => 1.0 - u * u * u,
        3 if t < 0.5 => 4.0 * t * t * t,
        3 => 1.0 - 4.0 * u * u * u,
        4 => 1.0 + u * u * (1.70158 - 2.70158 * u),
        5 => {
            let w = std::f64::consts::TAU * 1.6 * t;
            let (sin, cos) = (0.6 * w).sin_cos();
            1.0 - (-0.8 * w).exp() * (cos + 4.0 / 3.0 * sin)
        }
        _ => t,
    };
    from + (to - from) * k
}

fn luminance(rgb: u32) -> f64 {
    let linear = |shift: u32| {
        let c = ((rgb >> shift) & 255) as f64 / 255.0;
        if c <= 0.04045 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * linear(16) + 0.7152 * linear(8) + 0.0722 * linear(0)
}

/// Return an opaque 0xRRGGBB accent with at least 4.5:1 contrast on a solid background.
#[no_mangle]
pub extern "C" fn motion_accent(accent: u32, background: u32) -> u32 {
    let bg = luminance(background);
    let passes = |rgb| {
        let fg = luminance(rgb);
        (fg.max(bg) + 0.05) / (fg.min(bg) + 0.05) >= 4.5
    };
    if passes(accent) {
        return accent;
    }

    // Search both tint and shade: on mid-tones either endpoint can pass.
    // Check rounded bytes so the stored colour never falls just below the threshold.
    [0u32, 255]
        .into_iter()
        .filter_map(|target| {
            let mix = |amount: u32| {
                let channel = |shift: u32| {
                    let c = (accent >> shift) & 255;
                    (c * (255 - amount) + target * amount + 127) / 255
                };
                (channel(16) << 16) | (channel(8) << 8) | channel(0)
            };
            if !passes(mix(255)) {
                return None;
            }
            let (mut lo, mut hi) = (0, 255);
            while hi - lo > 1 {
                let mid = (lo + hi) / 2;
                if passes(mix(mid)) {
                    hi = mid;
                } else {
                    lo = mid;
                }
            }
            Some((hi, mix(hi)))
        })
        .min_by_key(|&(amount, _)| amount)
        .unwrap()
        .1
}

#[test]
fn price_accent_preserves_passing_colours_and_hue() {
    assert_eq!(motion_accent(0x00624d, 0xfffdf5), 0x00624d);
    assert_eq!(motion_accent(0xcdff24, 0x1532db), 0xcdff24);
    assert_eq!(motion_accent(0xffffff, 0xffffff), 0x767676);
    assert_eq!(motion_accent(0, 0), 0x757575);
    let shade = motion_accent(0xff8000, 0xffffff);
    assert_eq!(shade & 255, 0);
    assert_eq!((shade >> 8) & 255, ((shade >> 16) + 1) / 2);
}

#[test]
fn price_accent_passes_across_solid_backgrounds() {
    for bg in (0..=255)
        .map(|v| v * 0x010101)
        .chain([0x1532db, 0xfff6df, 0xd23712])
    {
        for accent in [bg, 0x00624d, 0xcdff24, 0xff8000] {
            let fg = luminance(motion_accent(accent, bg));
            let back = luminance(bg);
            assert!(
                fg.max(back) + 0.05 >= 4.5 * (fg.min(back) + 0.05),
                "{accent:06x} on {bg:06x}"
            );
        }
    }
}

// Canvas applies this 2D affine transform in one call, including squash/stretch.
#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn motion_matrix(
    x: f64,
    y: f64,
    angle: f64,
    scale: f64,
    art_frame: f64,
    density: f64,
) -> *const f64 {
    thread_local! {
        static MATRIX: std::cell::RefCell<[f64; 6]> = const {std::cell::RefCell::new([0.;6])};
    }
    let squash = if (0.0..28.0).contains(&art_frame) {
        0.13 * (art_frame * 0.38).sin() * (1.0 - art_frame / 28.0)
    } else {
        0.0
    };
    let (sin, cos) = angle.to_radians().sin_cos();
    let sx = density * scale * (1.0 - squash);
    let sy = density * scale * (1.0 + squash);
    MATRIX.with(|m| {
        let mut matrix = m.borrow_mut();
        *matrix = [
            cos * sx,
            sin * sx,
            -sin * sy,
            cos * sy,
            density * x,
            density * y,
        ];
        matrix.as_ptr()
    })
}

#[test]
fn direct_seek_matches_playback() {
    for curve in 0..=5 {
        let sample = |f| motion_mix(curve, f as f64 / 150., -30., 120.);
        let direct = sample(120);
        let played = (0..=120).map(sample).collect::<Vec<_>>();
        assert_eq!(played[0], -30.);
        assert_eq!(played[120].to_bits(), direct.to_bits());
        assert_eq!(sample(150), 120.);
    }
    assert!(motion_mix(4, 0.6, 0., 1.) > 1.);
    assert!(motion_mix(5, 0.5, 0., 1.) > 1.);
}
