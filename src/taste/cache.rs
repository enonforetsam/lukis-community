use super::*;
use resvg::tiny_skia::Pixmap;
use std::collections::VecDeque;
use std::rc::Rc;

struct Cached {
    layer: Layer,
    height: usize,
    accent: Option<String>,
    mask: Rc<Mask>,
    picture: Option<Rc<Pixmap>>,
    bytes: usize,
}

#[derive(Default)]
pub(super) struct Cache {
    layers: VecDeque<Cached>,
    bytes: usize,
    rows: Vec<Vec<(f32, i32)>>,
}

impl Cache {
    pub fn is_empty(&self) -> bool {
        self.layers.is_empty()
    }

    pub fn get(
        &mut self,
        board: &Board,
        layer: &Layer,
        height: usize,
        lookup: bool,
    ) -> Result<(Rc<Mask>, Option<Rc<Pixmap>>), String> {
        // Only café art draws with the board accent, falling back to its background.
        let accent = (layer.kind == "art").then(|| board.accent.as_ref().unwrap_or(&board.bg));
        if lookup {
            if let Some(idx) = self.layers.iter().position(|c| {
                c.layer.id == layer.id
                    && c.height == height
                    && c.layer == *layer
                    && c.accent.as_ref() == accent
            }) {
                let entry = self.layers.remove(idx).unwrap();
                let result = (entry.mask.clone(), entry.picture.clone());
                self.layers.push_back(entry);
                return Ok(result);
            }
        }
        let mask = Mask::new(layer, height, &mut self.rows);
        let picture = match layer.kind.as_str() {
            "text" | "button" | "rect" | "ellipse" => None,
            _ => Some(Rc::new(picture::render(board, layer, height)?)),
        };
        let mask = Rc::new(mask);
        let bytes = mask.pixels.capacity() * std::mem::size_of::<usize>()
            + layer.text.len()
            + picture.as_ref().map_or(0, |p| p.data().len());
        {
            self.bytes += bytes;
            self.layers.push_back(Cached {
                layer: layer.clone(),
                height,
                accent: accent.cloned(),
                bytes,
                mask: mask.clone(),
                picture: picture.clone(),
            });
            while self.bytes > 12 * 1024 * 1024 || self.layers.len() > 384 {
                self.bytes -= self.layers.pop_front().unwrap().bytes;
            }
        }
        Ok((mask, picture))
    }
}

// Reuse only unchanged slots from the last successful request on this instance.
// Recompose the grid: a moved object can change every overlapping label's contrast.
#[cfg(target_arch = "wasm32")]
pub(crate) fn live(mut board: Board, incremental: bool) -> Result<Report, String> {
    thread_local! {
        static LIVE: std::cell::RefCell<(Cache,Vec<Option<Item>>)> = Default::default();
    }
    LIVE.with_borrow_mut(|(cache, previous)| {
        if !incremental {
            *cache = Cache::default();
        }
        if !board.reuse.is_empty() {
            let mut input = std::mem::take(&mut board.layers).into_iter();
            let count = input.len() + board.reuse.len();
            if count > 300 {
                return Err("Too many layers".into());
            }
            for i in 0..count {
                let layer = if board.reuse.binary_search(&i).is_ok() {
                    previous.get_mut(i).and_then(Option::take)
                } else {
                    input.next()
                };
                board.layers.push(layer.ok_or("Missing cached layer")?);
            }
        }
        let report = evaluate(&board, cache)?;
        *previous = board.layers.into_iter().map(Some).collect();
        Ok(report)
    })
}
