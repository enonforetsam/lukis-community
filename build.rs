use std::{env, fs, path::PathBuf};

const FONTS: [&str; 21] = [
    "AbrilFatface.ttf",
    "AlfaSlabOne.ttf",
    "Anton.ttf",
    "Bangers.ttf",
    "BebasNeue.ttf",
    "Cinzel.ttf",
    "DMSans.ttf",
    "DMSans-Italic.ttf",
    "Fredoka.ttf",
    "GreatVibes.ttf",
    "JetBrainsMono.ttf",
    "JetBrainsMono-Italic.ttf",
    "KaushanScript.ttf",
    "LilitaOne.ttf",
    "Monoton.ttf",
    "Orbitron.ttf",
    "Outfit.ttf",
    "Pacifico.ttf",
    "PlayfairDisplay.ttf",
    "PlayfairDisplay-Italic.ttf",
    "Righteous.ttf",
];

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    let root = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap());
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("renderer-fonts");
    fs::create_dir_all(&out).expect("create renderer font directory");
    let site = env::var_os("CARGO_FEATURE_SITE_LAYOUT").is_some();
    println!("cargo:rustc-env=LUKIS_SHARED_SITE_FONTS={}", u8::from(site));
    for name in FONTS {
        println!("cargo:rerun-if-changed=fonts/{name}");
        let original = fs::read(root.join("fonts").join(name)).expect("read bundled font");
        // Site exports these complete faces to browser text. Reuse their original
        // bytes so the linker can deduplicate them and shaping stays intact.
        let renderer = if site
            && matches!(
                name,
                "Anton.ttf" | "PlayfairDisplay.ttf" | "JetBrainsMono.ttf"
            ) {
            original
        } else {
            renderer_font(&original)
                .unwrap_or_else(|error| panic!("invalid bundled font {name}: {error}"))
        };
        fs::write(out.join(name), renderer).expect("write renderer font");
    }
}

#[derive(Debug)]
struct Table<'a> {
    tag: [u8; 4],
    data: &'a [u8],
}

fn tables(data: &[u8]) -> Result<Vec<Table<'_>>, &'static str> {
    if data.len() < 12 || data[..4] != [0, 1, 0, 0] {
        return Err("expected a TrueType sfnt");
    }
    let count = u16::from_be_bytes(data[4..6].try_into().unwrap()) as usize;
    let directory_end = 12 + count * 16;
    let directory = data.get(12..directory_end).ok_or("truncated directory")?;
    let mut tables = Vec::with_capacity(count);
    for record in directory.chunks_exact(16) {
        let tag = record[..4].try_into().unwrap();
        if tables
            .last()
            .is_some_and(|prev: &Table<'_>| prev.tag >= tag)
        {
            return Err("table tags must be unique and sorted");
        }
        let offset = u32::from_be_bytes(record[8..12].try_into().unwrap()) as usize;
        let len = u32::from_be_bytes(record[12..16].try_into().unwrap()) as usize;
        let end = offset.checked_add(len).ok_or("table length overflow")?;
        if offset < directory_end {
            return Err("table overlaps directory");
        }
        tables.push(Table {
            tag,
            data: data.get(offset..end).ok_or("truncated table")?,
        });
    }
    Ok(tables)
}

fn checksum(data: &[u8]) -> u32 {
    data.chunks(4).fold(0u32, |sum, bytes| {
        let mut word = [0; 4];
        word[..bytes.len()].copy_from_slice(bytes);
        sum.wrapping_add(u32::from_be_bytes(word))
    })
}

fn renderer_post(data: &[u8]) -> Result<[u8; 32], &'static str> {
    let mut header: [u8; 32] = data
        .get(..32)
        .ok_or("truncated post header")?
        .try_into()
        .unwrap();
    match u32::from_be_bytes(header[..4].try_into().unwrap()) {
        0x00020000 => {
            let count = u16::from_be_bytes(
                data.get(32..34)
                    .ok_or("truncated post glyph count")?
                    .try_into()
                    .unwrap(),
            ) as usize;
            let end = 34 + count * 2;
            let indexes = data.get(34..end).ok_or("truncated post glyph indexes")?;
            let mut names = 0;
            for index in indexes.chunks_exact(2) {
                let index = u16::from_be_bytes(index.try_into().unwrap());
                if index > 32767 {
                    return Err("reserved post glyph name index");
                }
                if index >= 258 {
                    names = names.max(usize::from(index) - 257);
                }
            }
            let mut offset = end;
            for _ in 0..names {
                let len = usize::from(*data.get(offset).ok_or("truncated post glyph name")?);
                offset += 1;
                data.get(offset..offset + len)
                    .ok_or("truncated post glyph name")?;
                offset += len;
            }
        }
        0x00030000 if data.len() == 32 => {}
        0x00030000 => return Err("unexpected post version 3 payload"),
        _ => return Err("unsupported post version"),
    }
    // Brand style checks use the italic angle; only glyph names are disposable.
    header[..4].copy_from_slice(&0x00030000u32.to_be_bytes());
    Ok(header)
}

fn renderer_font(data: &[u8]) -> Result<Vec<u8>, &'static str> {
    // outline.rs maps cmap directly and reads glyf/gvar plus hmtx/HVAR,
    // never OpenType shaping. Keep browser fonts intact: these copies are
    // only for that renderer, not a shaping engine or CSS @font-face.
    let tables: Vec<_> = tables(data)?
        .into_iter()
        .filter(|table| !matches!(&table.tag, b"GPOS" | b"GSUB" | b"GDEF"))
        .collect();
    let count = tables.len();
    if count == 0 || count > 4095 {
        return Err("invalid table count");
    }
    let power = 1usize << count.ilog2();
    let mut out = vec![0; 12 + count * 16];
    out[..4].copy_from_slice(&data[..4]);
    for (offset, value) in [
        (4, count as u16),
        (6, (power * 16) as u16),
        (8, count.ilog2() as u16),
        (10, ((count - power) * 16) as u16),
    ] {
        out[offset..offset + 2].copy_from_slice(&value.to_be_bytes());
    }
    let mut head = None;
    for (index, table) in tables.iter().enumerate() {
        let offset = out.len();
        if table.tag == *b"post" {
            out.extend_from_slice(&renderer_post(table.data)?);
        } else {
            out.extend_from_slice(table.data);
        }
        let len = out.len() - offset;
        if table.tag == *b"head" {
            if table.data.len() < 54 {
                return Err("truncated head table");
            }
            // The directory checksum treats checkSumAdjustment as zero;
            // only the final whole-font checksum includes its new value.
            out[offset + 8..offset + 12].fill(0);
            head = Some(offset);
        }
        let sum = checksum(&out[offset..]);
        let record = 12 + index * 16;
        out[record..record + 4].copy_from_slice(&table.tag);
        for (field, value) in [
            (4, sum),
            (8, u32::try_from(offset).map_err(|_| "font too large")?),
            (12, len as u32),
        ] {
            out[record + field..record + field + 4].copy_from_slice(&value.to_be_bytes());
        }
        out.resize(out.len().next_multiple_of(4), 0);
    }
    let head = head.ok_or("missing head table")?;
    let adjustment = 0xb1b0_afba_u32.wrapping_sub(checksum(&out));
    out[head + 8..head + 12].copy_from_slice(&adjustment.to_be_bytes());
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_fonts_keep_every_other_table_and_valid_checksums() {
        for name in FONTS {
            let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("fonts")
                .join(name);
            let original = fs::read(path).unwrap();
            let renderer = renderer_font(&original).unwrap();
            assert!(renderer.len() < original.len(), "{name}");
            assert_eq!(checksum(&renderer), 0xb1b0_afba, "{name}");
            assert_eq!(renderer_font(&renderer).unwrap(), renderer, "{name}");
            let old = tables(&original).unwrap();
            let new = tables(&renderer).unwrap();
            for before in &old {
                let after = new.iter().find(|table| table.tag == before.tag);
                if matches!(&before.tag, b"GPOS" | b"GSUB" | b"GDEF") {
                    assert!(after.is_none(), "{name}");
                } else if before.tag == *b"post" {
                    let after = after.unwrap().data;
                    assert_eq!(after.len(), 32, "{name}: post length");
                    assert_eq!(
                        &after[..4],
                        &0x00030000u32.to_be_bytes(),
                        "{name}: post version"
                    );
                    assert_eq!(&before.data[4..32], &after[4..32], "{name}: post metadata");
                } else {
                    let mut before_bytes = before.data.to_vec();
                    let mut after_bytes = after.unwrap().data.to_vec();
                    if before.tag == *b"head" {
                        before_bytes[8..12].fill(0);
                        after_bytes[8..12].fill(0);
                    }
                    assert_eq!(before_bytes, after_bytes, "{name}: {:?}", before.tag);
                }
            }
            for (i, table) in new.iter().enumerate() {
                let record = 12 + i * 16;
                let expected =
                    u32::from_be_bytes(renderer[record + 4..record + 8].try_into().unwrap());
                let offset =
                    u32::from_be_bytes(renderer[record + 8..record + 12].try_into().unwrap());
                assert_eq!(offset % 4, 0, "{name}");
                let mut bytes = table.data.to_vec();
                if table.tag == *b"head" {
                    bytes[8..12].fill(0);
                }
                assert_eq!(checksum(&bytes), expected, "{name}: {:?}", table.tag);
            }
            println!(
                "{name}: {} -> {} (saved {})",
                original.len(),
                renderer.len(),
                original.len() - renderer.len()
            );
        }
    }

    #[test]
    fn post_conversion_preserves_header_and_is_idempotent() {
        let mut post: Vec<u8> = (0..32).collect();
        post[..4].copy_from_slice(&0x00020000u32.to_be_bytes());
        post.extend_from_slice(&[0, 3, 0, 0, 1, 2, 1, 3, 1, b'A', 2, b'B', b'C']);
        let reduced = renderer_post(&post).unwrap();
        assert_eq!(&reduced[..4], &0x00030000u32.to_be_bytes());
        assert_eq!(&reduced[4..], &post[4..32]);
        assert_eq!(renderer_post(&reduced).unwrap(), reduced);

        let mut standard_only = post[..32].to_vec();
        standard_only.extend_from_slice(&[0, 2, 0, 0, 1, 1]);
        assert_eq!(renderer_post(&standard_only).unwrap(), reduced);
        let mut empty = post[..32].to_vec();
        empty.extend_from_slice(&[0, 0]);
        assert_eq!(renderer_post(&empty).unwrap(), reduced);
    }

    #[test]
    fn rejects_malformed_post_before_discarding_names() {
        let mut post = vec![0; 32];
        post[..4].copy_from_slice(&0x00020000u32.to_be_bytes());
        post.extend_from_slice(&[0, 2, 1, 2, 1, 3, 1, b'A', 2, b'B', b'C']);
        for end in 0..post.len() {
            assert!(
                renderer_post(&post[..end]).is_err(),
                "accepted truncated post at {end}"
            );
        }
        assert!(renderer_post(&post).is_ok());
        let mut reserved = post.clone();
        reserved[34..36].copy_from_slice(&32768u16.to_be_bytes());
        assert!(renderer_post(&reserved).is_err());
        for version in [0, 0x00010000, 0x00025000, 0x00040000, u32::MAX] {
            let mut unsupported = post.clone();
            unsupported[..4].copy_from_slice(&version.to_be_bytes());
            assert!(renderer_post(&unsupported).is_err());
        }
        let mut extra = renderer_post(&post).unwrap().to_vec();
        extra.push(0);
        assert!(renderer_post(&extra).is_err());
    }

    #[test]
    fn rejects_invalid_sfnt_and_directory() {
        for data in [
            &[][..],
            &[0; 12][..],
            &[0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0][..],
        ] {
            assert!(renderer_font(data).is_err());
        }
        let mut data = vec![0; 28];
        data[..6].copy_from_slice(&[0, 1, 0, 0, 0, 1]);
        data[12..16].copy_from_slice(b"head");
        assert!(renderer_font(&data).is_err());
        data[20..24].copy_from_slice(&28u32.to_be_bytes());
        assert!(renderer_font(&data).is_err());
        data[24..28].copy_from_slice(&54u32.to_be_bytes());
        assert!(renderer_font(&data).is_err());
    }
}
