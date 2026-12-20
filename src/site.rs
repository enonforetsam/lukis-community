//! A flow is a vertical stack of bands. Within a band, equal tracks wrap
//! children in reading order. Heights are minima so large text can reflow.
use serde::{Deserialize, Serialize};
use taffy::prelude::*;

#[derive(Deserialize)]
pub struct Page {
    width: u16,
    bands: Vec<Band>,
}

#[derive(Deserialize)]
struct Band {
    #[serde(default)]
    picks: u16,
    #[serde(default)]
    groups: Vec<u16>,
    #[serde(default)]
    row_heights: Vec<u16>,
    padding: u16,
    gap: u16,
    heading: u16,
    count: u16,
    columns: u16,
    row: u16,
}

#[derive(Serialize)]
pub struct Bounds {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

pub fn layout(page: &Page) -> Result<Vec<Bounds>, String> {
    if !(320..=2560).contains(&page.width) || page.bands.len() > 64 {
        return Err("Invalid page size".into());
    }
    let mut tree = TaffyTree::<()>::new();
    tree.disable_rounding();
    let mut bands = Vec::new();
    let error = |_| "Cannot lay out this page".to_owned();
    let stack = Style {
        display: Display::Flex,
        flex_direction: FlexDirection::Column,
        ..Default::default()
    };
    for b in &page.bands {
        if !(1..=12).contains(&b.columns) || b.count > 1000 || b.padding > page.width / 2 {
            return Err("Invalid band".into());
        }
        let mut children = Vec::new();
        let leaf = |height: u16| Style {
            size: Size {
                width: auto(),
                height: length(height as f32),
            },
            ..Default::default()
        };
        if b.heading > 0 {
            children.push(tree.new_leaf(leaf(b.heading)).map_err(error)?);
        }
        let gap = Size {
            width: length(b.gap as f32),
            height: length(b.gap as f32),
        };
        if b.picks > 3 || b.groups.len() > 12 {
            return Err("Invalid menu".into());
        }
        let item_count = b.groups.iter().map(|&n| usize::from(n)).sum::<usize>();
        if item_count > 1000 || (!b.row_heights.is_empty() && b.row_heights.len() != item_count) {
            return Err("Invalid menu".into());
        }
        if b.picks > 0 {
            let cards = (0..b.picks)
                .map(|_| tree.new_leaf(leaf(if page.width < 768 { 112 } else { 236 })))
                .collect::<Result<Vec<_>, _>>()
                .map_err(error)?;
            let columns: u16 = if page.width < 768 { 1 } else { b.picks };
            let grid = Style {
                display: Display::Grid,
                grid_template_columns: vec![repeat(columns, vec![minmax(length(0.), fr(1.))])],
                gap,
                ..Default::default()
            };
            children.push(tree.new_with_children(grid, &cards).map_err(error)?);
        }
        if !b.groups.is_empty() && page.width < 768 {
            children.push(tree.new_leaf(leaf(56)).map_err(error)?);
        }
        if b.count > 0 {
            let mut items = Vec::new();
            if b.groups.is_empty() {
                for _ in 0..b.count {
                    items.push(tree.new_leaf(leaf(b.row)).map_err(error)?);
                }
            } else {
                let mut heights = b.row_heights.iter().copied();
                for count in &b.groups {
                    let mut rows = vec![tree.new_leaf(leaf(64)).map_err(error)?];
                    for _ in 0..*count {
                        let height = b.row.max(heights.next().unwrap_or_default());
                        rows.push(tree.new_leaf(leaf(height)).map_err(error)?);
                    }
                    items.push(
                        tree.new_with_children(stack.clone(), &rows)
                            .map_err(error)?,
                    );
                }
                if b.columns == 2 {
                    // Contiguous halves keep the same reading order when the columns collapse.
                    let column = Style {
                        gap: Size {
                            width: length(0.),
                            height: length(32.),
                        },
                        ..stack.clone()
                    };
                    items = items
                        .chunks(items.len().div_ceil(2))
                        .map(|groups| tree.new_with_children(column.clone(), groups))
                        .collect::<Result<Vec<_>, _>>()
                        .map_err(error)?;
                }
            }
            let grid = Style {
                display: Display::Grid,
                grid_template_columns: vec![repeat(b.columns, vec![minmax(length(0.), fr(1.))])],
                gap,
                ..Default::default()
            };
            children.push(tree.new_with_children(grid, &items).map_err(error)?);
        }
        let pad = length(b.padding as f32);
        let style = Style {
            gap,
            padding: Rect {
                left: pad,
                right: pad,
                top: pad,
                bottom: pad,
            },
            ..stack.clone()
        };
        bands.push(tree.new_with_children(style, &children).map_err(error)?);
    }
    let style = Style {
        size: Size {
            width: length(page.width as f32),
            height: auto(),
        },
        ..stack
    };
    let root = tree.new_with_children(style, &bands).map_err(error)?;
    tree.compute_layout(root, Size::MAX_CONTENT)
        .map_err(error)?;
    if tree.layout(root).map_err(error)?.size.height > 20000. {
        return Err("Page exceeds 20,000 px / Halaman melebihi 20,000 px".into());
    }
    let mut boxes = Vec::new();
    let mut pending = vec![(root, 0., 0.)];
    while let Some((node, left, top)) = pending.pop() {
        let l = tree.layout(node).map_err(error)?;
        let x = left + l.location.x;
        let y = top + l.location.y;
        boxes.push(Bounds {
            x,
            y,
            w: l.size.width,
            h: l.size.height,
        });
        for child in tree.children(node).map_err(error)?.into_iter().rev() {
            pending.push((child, x, y));
        }
    }
    Ok(boxes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn menu() -> Page {
        serde_json::from_str(
            r#"{
            "width": 960, "bands": [{
                "padding": 0, "gap": 16, "heading": 0, "count": 3,
                "columns": 2, "row": 80, "groups": [2, 1, 1]
            }]
        }"#,
        )
        .unwrap()
    }

    #[test]
    fn measured_rows_follow_groups_across_columns() {
        let mut page = menu();
        page.bands[0].row_heights = vec![100, 40, 120, 160];
        let boxes = layout(&page).unwrap();
        assert_eq!(
            [boxes[6].h, boxes[7].h, boxes[10].h, boxes[14].h],
            [100., 80., 120., 160.]
        );
        assert_eq!(boxes[8].y, 64. + 100. + 80. + 32.);
        assert_eq!(boxes[0].h, boxes[8].y + 64. + 120.);
    }

    #[test]
    fn omitted_heights_use_the_band_row() {
        let boxes = layout(&menu()).unwrap();
        assert_eq!(boxes[0].h, 2. * 64. + 3. * 80. + 32.);
    }

    #[test]
    fn reject_mismatched_heights_and_oversized_menus() {
        let mut page = menu();
        for len in [3, 5] {
            page.bands[0].row_heights = vec![80; len];
            assert_eq!(layout(&page).err().as_deref(), Some("Invalid menu"));
        }
        page.bands[0].row_heights = vec![7000; 4];
        assert!(layout(&page).is_err());
        page.bands[0].groups = vec![1001];
        page.bands[0].row_heights = vec![1; 1001];
        assert_eq!(layout(&page).err().as_deref(), Some("Invalid menu"));
    }

    #[test]
    fn incomplete_rows_and_page_limit() {
        let mut page = Page {
            width: 768,
            bands: vec![Band {
                padding: 32,
                gap: 16,
                heading: 64,
                count: 3,
                columns: 2,
                row: 80,
                picks: 0,
                groups: vec![],
                row_heights: vec![],
            }],
        };
        let boxes = layout(&page).unwrap();
        assert_eq!(boxes[0].h, 320.);
        assert_eq!(boxes[5].x, 392.);
        assert_eq!(boxes[6].y, 208.);
        page.bands[0].count = 500;
        assert!(layout(&page).is_err());
    }
}
