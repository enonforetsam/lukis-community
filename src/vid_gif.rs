//! Opaque, looping GIF89a for composited Vid frames.

const EDGE: usize = 432;

struct Gif {
    width: usize,
    rgba: Vec<u8>,
    previous: Vec<u8>,
    bytes: Vec<u8>,
}

fn word(out: &mut Vec<u8>, value: usize) {
    out.extend_from_slice(&(value as u16).to_le_bytes());
}

impl Gif {
    fn new(width: usize, height: usize) -> Option<Self> {
        if !(1..=EDGE).contains(&width) || !(1..=EDGE).contains(&height) {
            return None;
        }
        let mut bytes = b"GIF89a".to_vec();
        word(&mut bytes, width);
        word(&mut bytes, height);
        bytes.extend_from_slice(b"\x70\0\0\x21\xff\x0bNETSCAPE2.0\x03\x01\0\0\0");
        Some(Self {
            width,
            rgba: vec![0; width * height * 4],
            previous: Vec::new(),
            bytes,
        })
    }

    fn frame(&mut self, delay: u16) {
        let w = self.width;
        let h = self.rgba.len() / (4 * w);
        let (mut left, mut top, mut right, mut bottom) = (w, h, 0, 0);
        if self.previous.is_empty() {
            (left, top, right, bottom) = (0, 0, w, h);
        } else {
            for (i, (a, b)) in self
                .rgba
                .chunks_exact(4)
                .zip(self.previous.chunks_exact(4))
                .enumerate()
            {
                if a != b {
                    left = left.min(i % w);
                    top = top.min(i / w);
                    right = right.max(i % w + 1);
                    bottom = bottom.max(i / w + 1);
                }
            }
            // Keep a timed image for every sample, even during a static hold.
            if right == 0 {
                (left, top, right, bottom) = (0, 0, 1, 1);
            }
        }
        self.previous.clone_from(&self.rgba);
        let out = &mut self.bytes;
        // Disposal 1 retains pixels outside the next changed rectangle.
        out.extend_from_slice(&[0x21, 0xf9, 4, 4]);
        out.extend_from_slice(&delay.to_le_bytes());
        out.extend_from_slice(&[0, 0, 0x2c]);
        for v in [left, top, right - left, bottom - top] {
            word(out, v);
        }
        out.push(0x87);
        let rows = self.rgba.chunks_exact(w * 4).take(bottom).skip(top);
        let pixels = rows.flat_map(|row| row[left * 4..right * 4].chunks_exact(4));
        let indices = palette(pixels, out);
        lzw(&indices, out);
    }
}

// Reserve local entries for high-coverage poster colours (including exact
// brand fills). Map less frequent edge shades once per occupied RGB555 bin.
fn palette<'a>(pixels: impl Iterator<Item = &'a [u8]> + Clone, out: &mut Vec<u8>) -> Vec<u8> {
    fn bin(p: &[u8]) -> usize {
        ((p[0] as usize >> 3) << 10) | ((p[1] as usize >> 3) << 5) | (p[2] as usize >> 3)
    }
    let mut sums = vec![[0u32; 4]; 32768];
    let mut used = Vec::new();
    for p in pixels.clone() {
        let key = bin(p);
        let s = &mut sums[key];
        if s[3] == 0 {
            used.push(key);
        }
        for c in 0..3 {
            s[c] += p[c] as u32;
        }
        s[3] += 1;
    }
    used.sort_unstable_by_key(|&k| (std::cmp::Reverse(sums[k][3]), k));
    let mut colours = [[0u8; 3]; 256];
    let mut map = vec![0u8; 32768];
    for (i, key) in used.into_iter().enumerate() {
        let [r, g, b, n] = sums[key];
        let rgb = [r, g, b].map(|v| ((v + n / 2) / n) as u8);
        map[key] = if i < 256 {
            colours[i] = rgb;
            i as u8
        } else {
            let distance = |a: u8, b: u8| (a as i32 - b as i32).pow(2);
            colours
                .iter()
                .enumerate()
                .min_by_key(|(_, p)| {
                    2 * distance(rgb[0], p[0]) + 3 * distance(rgb[1], p[1]) + distance(rgb[2], p[2])
                })
                .unwrap()
                .0 as u8
        };
    }
    out.extend_from_slice(colours.as_flattened());
    pixels.map(|p| map[bin(p)]).collect()
}

fn lzw(indices: &[u8], out: &mut Vec<u8>) {
    const CLEAR: u32 = 256;
    const END: u32 = 257;
    let mut data = Vec::new();
    let (mut bits, mut count) = (0u32, 0u32);
    let mut emit = |code: u32, width: u32| {
        bits |= code << count;
        count += width;
        while count >= 8 {
            data.push(bits as u8);
            bits >>= 8;
            count -= 8;
        }
    };
    let mut table = vec![0u32; 8192];
    let (mut next, mut width) = (258, 9);
    emit(CLEAR, width);
    let mut prefix = indices[0] as u32;
    for &pixel in &indices[1..] {
        // A 12-bit prefix and an 8-bit suffix leave 12 bits for the code.
        let key = (prefix << 8) | pixel as u32;
        let mut slot = (key.wrapping_mul(0x9e3779b1) >> 19) as usize;
        while table[slot] != 0 && table[slot] >> 12 != key {
            slot = (slot + 1) & 8191;
        }
        if table[slot] != 0 {
            prefix = table[slot] & 4095;
            continue;
        }
        emit(prefix, width);
        // The decoder adds each entry one emitted code later than we do.
        if next == 4096 {
            emit(CLEAR, width);
            table.fill(0);
            (next, width) = (258, 9);
        } else {
            if next == 1 << width {
                width += 1;
            }
            table[slot] = (key << 12) | next;
            next += 1;
        }
        prefix = pixel as u32;
    }
    emit(prefix, width);
    if next == 1 << width && width < 12 {
        width += 1;
    }
    emit(END, width);
    if count != 0 {
        data.push(bits as u8);
    }
    out.push(8);
    for block in data.chunks(255) {
        out.push(block.len() as u8);
        out.extend_from_slice(block);
    }
    out.push(0);
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::Gif;
    use std::cell::RefCell;

    thread_local! {
        static JOB: RefCell<Option<Gif>> = const { RefCell::new(None) };
    }

    #[no_mangle]
    pub extern "C" fn vid_gif_begin(w: usize, h: usize) -> *mut u8 {
        JOB.with_borrow_mut(|job| {
            if job.is_some() {
                return std::ptr::null_mut();
            }
            *job = Gif::new(w, h);
            job.as_mut()
                .map_or(std::ptr::null_mut(), |g| g.rgba.as_mut_ptr())
        })
    }

    #[no_mangle]
    pub extern "C" fn vid_gif_frame(delay: u16) {
        JOB.with_borrow_mut(|job| job.as_mut().unwrap().frame(delay));
    }

    #[no_mangle]
    pub extern "C" fn vid_gif_finish() -> *const u8 {
        JOB.with_borrow_mut(|job| {
            let out = &mut job.as_mut().unwrap().bytes;
            out.push(0x3b);
            out.as_ptr()
        })
    }

    #[no_mangle]
    pub extern "C" fn vid_gif_len() -> usize {
        JOB.with_borrow(|job| job.as_ref().unwrap().bytes.len())
    }

    #[no_mangle]
    pub extern "C" fn vid_gif_free() {
        JOB.set(None);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loop_timing_palette_and_dirty_rectangle() {
        assert!(Gif::new(0, 1).is_none());
        assert!(Gif::new(1, EDGE + 1).is_none());
        let mut gif = Gif::new(2, 2).unwrap();
        gif.rgba = [21, 50, 219, 255].repeat(4);
        gif.frame(10);
        assert_eq!(&gif.bytes[..10], b"GIF89a\x02\0\x02\0");
        assert_eq!(&gif.bytes[16..32], b"NETSCAPE2.0\x03\x01\0\0\0");
        assert_eq!(&gif.bytes[50..53], &[21, 50, 219]);
        let start = gif.bytes.len();
        gif.rgba[12..15].copy_from_slice(&[205, 255, 36]);
        gif.frame(7);
        assert_eq!(&gif.bytes[start..start + 8], &[33, 249, 4, 4, 7, 0, 0, 0]);
        assert_eq!(
            &gif.bytes[start + 8..start + 18],
            &[44, 1, 0, 1, 0, 1, 0, 1, 0, 135]
        );
        assert_eq!(&gif.bytes[start + 18..start + 21], &[205, 255, 36]);
    }

    #[test]
    fn lzw_round_trip_across_width_changes_and_clears() {
        let mut seed = 42u32;
        let noise: Vec<u8> = (0..32000)
            .map(|_| {
                seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                (seed >> 24) as u8
            })
            .collect();
        for input in [vec![0; 30000], (0..255).collect(), noise] {
            let mut encoded = Vec::new();
            lzw(&input, &mut encoded);
            assert_eq!(encoded[0], 8);
            let mut blocks = &encoded[1..];
            let mut data = Vec::new();
            while blocks[0] != 0 {
                let n = blocks[0] as usize;
                data.extend_from_slice(&blocks[1..=n]);
                blocks = &blocks[n + 1..];
            }
            assert_eq!(blocks, &[0]);
            let mut dict: Vec<Vec<u8>> = (0..258).map(|i| vec![i as u8]).collect();
            let mut last = Vec::new();
            let mut decoded = Vec::new();
            let mut bit = 0;
            loop {
                let width = match dict.len() {
                    0..512 => 9,
                    512..1024 => 10,
                    1024..2048 => 11,
                    _ => 12,
                };
                let mut code = 0usize;
                for i in 0..width {
                    code |= (((data[bit / 8] >> (bit % 8)) & 1) as usize) << i;
                    bit += 1;
                }
                match code {
                    256 => {
                        dict.truncate(258);
                        last.clear();
                    }
                    257 => break,
                    _ => {
                        if !last.is_empty() && dict.len() < 4096 {
                            let first = if code == dict.len() {
                                last[0]
                            } else {
                                dict[code][0]
                            };
                            last.push(first);
                            dict.push(last);
                        }
                        last = dict[code].clone();
                        decoded.extend_from_slice(&last);
                    }
                }
            }
            assert_eq!(decoded, input);
        }
    }
}
