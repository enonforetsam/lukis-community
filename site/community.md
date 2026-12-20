<a href="https://lukis.io"><img src="docs/showcase/hero.png" width="100%" alt="Lukis. One design. Every version. The open-source design studio for posters, icon packs and bilingual campaigns, shown open on a Kopi Club espresso poster."></a>

<p align="center">
  <a href="https://lukis.io/editor"><img src="docs/showcase/button-editor.png" height="52" alt="Open the editor"></a>
  <a href="https://lukis.io/#studio"><img src="docs/showcase/button-tour.png" height="52" alt="Studio tour"></a>
  <a href="#connect-claude-code-or-codex"><img src="docs/showcase/button-ai.png" height="52" alt="Connect AI"></a>
  <a href="https://lukis.io/Lukis-0.4-source.zip"><img src="docs/showcase/button-source.png" height="52" alt="Download the source ZIP"></a>
</p>

**Lukis** is an open-source design editor for posters, icon packs and bilingual campaigns. Change one price across six English and Malay designs, then move a headline on just one. It runs in your browser with WebAssembly. Editing and export work offline, and there is no account to create.

<p align="center">
  <a href="#what-you-can-do">Features</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#art-director">Art Director</a> ·
  <a href="#walkthroughs">Walkthroughs</a> ·
  <a href="#connect-claude-code-or-codex">Connect AI</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="#licences">Licences</a>
</p>

## What you can do

<table>
<tr>
<td width="50%" valign="top">
<a href="https://lukis.io/editor"><img src="docs/showcase/tile-campaign.png" alt="Six versions of a Kopi Club espresso poster in English and Malay, all showing the new RM 4.90 price"></a>
<h3>Change once, update every version</h3>
<p>Edit a price and all six designs follow, in three sizes and two languages. Move a headline on one design and the others keep their layout.</p>
</td>
<td width="50%" valign="top">
<a href="https://lukis.io/#design-git"><img src="docs/showcase/tile-versions.png" alt="Design Git comparing a clipped Malay headline with its approved position"></a>
<h3>Design Git</h3>
<p>Save versions, branch and compare. Restore a single layer from an approved version and keep everything else you changed since.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://lukis.io/#inspect"><img src="docs/showcase/tile-inspect.png" alt="Inspect showing six clean previews of one product in English and Malay"></a>
<h3>Inspect before you export</h3>
<p>Lukis flags clipped text, overlaps, uneven spacing, invalid assets and prices that don't match your product list.</p>
</td>
<td width="50%" valign="top">
<a href="https://lukis.io/editor"><img src="docs/showcase/tile-ai.png" alt="AI Studio showing playful, editorial and electric drafts of the Kopi Pagi brief"></a>
<h3>Draft with AI, edit by hand</h3>
<p>AI Studio lays out drafts from a brief, offline and without a model. Connect Claude Code or Codex over MCP and approve their changes in the editor. Every layer stays editable.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://lukis.io/editor"><img src="docs/showcase/tile-elements.png" alt="The Elements panel showing search results for pasar malam"></a>
<h3>6,521 ready-made elements</h3>
<p>Icons, stickers, backgrounds, photos and Malaysian collections. Try searching <b>kucing</b>, <b>pasar malam</b> or <b>kedai mamak</b>.</p>
</td>
<td width="50%" valign="top">
<a href="https://lukis.io/#asset-packs"><img src="docs/showcase/tile-export.png" alt="Asset pack studio previewing twelve emoji icons"></a>
<h3>Export everything at once</h3>
<p>PNG, SVG, JPG, WebP and PDF in one ZIP. Turn a selection into an icon pack with a sprite, React components and a JSON manifest.</p>
</td>
</tr>
</table>

Choose from 90 templates, including [Malaysian small-business designs](docs/templates.md) and [seller templates](docs/social-templates.md). Add an independent artboard for a one-off design or work on a linked campaign to change all six prices together.

Choose **EN** or **BM** from the flag menu on the homepage or editor toolbar. Lukis remembers your choice in this browser. To switch the text on a campaign design, use **Artwork language** under **Campaign** or in **Quick edit** on your phone.

For a Malaysian design, search **Elements** for **wau** or **jubin Peranakan**, try a **Songket**, **Peranakan** or **Batik** palette, and preview the 18 typefaces on a headline. Use [Brand](docs/brand-once.md) to review and apply colours, type and logos across designs.

The editor also includes on-device background removal, Smart resize, linked components, Auto Layout, dithering and 13 editor themes.

## Get started

**Try it now.** Open [lukis.io/editor](https://lukis.io/editor). The Kopi Club campaign is already loaded. Under **Campaign** on the right, change **Price (RM)**, then choose **Compare 6**. All six versions show the new price.

| How | What to do |
| --- | --- |
| **In your browser** | Open [the editor](https://lukis.io/editor). Nothing to install. Your work stays in this browser until you save or share it. |
| **Offline** | Open the [editor](https://lukis.io/editor) once online, then choose **Project › Install Lukis app** to open it from your Home Screen, Dock or Start menu without internet. Or download the offline editor from the [FAQ](https://lukis.io/#faq). It is a single HTML file. |
| **With an assistant** | [Open Art Director](https://lukis.io/editor#director) to turn a public product link into an editable ad. [See the steps](#art-director). |
| **From source** | Use stable Rust and Python 3.10 or newer. See [Build from source](#build-from-source). |

## Art Director

Start with a product page. Review the original logo, headline and illustration together, then change one part of the ad at a time.

1. Open [Art Director](https://lukis.io/editor#director) and choose **Copy MCP URL**. Add `https://lukis.io/mcp` in Claude or Codex, keep the editor tab open and approve the connection in Lukis.
2. Paste a public link such as `mycitysim.app` and choose **Design ad**. Check the brand against the source page.
3. Select a step in the list or graph. To edit with Claude, choose **Start in Claude** and follow the prompt. When **Claude is listening** appears, select **Typography** and try “Make the headline 20% larger.”
4. Compare versions at phone size. Choose **Add to canvas** to keep the one you like.

Lukis draws illustrations in your browser by default. Art Director uses one connected assistant per session. The [Art Director guide](docs/director-web.md) covers chat, permissions and optional desktop rendering.

## Walkthroughs

Each takes a few minutes and uses a sample project. Click a title to open it.

<details>
<summary><b>Restore a headline and keep the new price</b> · Design Git</summary>

In the sample campaign, a café dropped its latte price from RM 12.90 to RM 10.90. The headline on its Malay story slipped off the page. Try restoring that layer from the approved version.

1. [Download the sample history](https://lukis.io/Campaign-review.lukis-history) or use [the repository copy](fixtures/Campaign-review.lukis-history).
2. Choose **Design Git → Import history** and open **Weekend promo · RM 10.90**. On phones, open **Project → Studio tools** to find Design Git.
3. In **Design Git**, click **Compare** beside **Approved · RM 12.90**. Select the K17 Malay story.
4. Check only **Product name** with X changing from −180 to 51. Click **Apply selected**.

![Design Git comparing the clipped Malay headline with its approved position](docs/showcase/compare.png)

All six K17 designs keep the promotional price. The other 174 keep their approvals. Choose **Save version** to record the fix or **New branch** to try another layout.

</details>

<details>
<summary><b>Change a venue on six posters at once</b> · Brand Kit links</summary>

Open [Stereo Nights](fixtures/Stereo-Nights.lukis) from the project menu. In **Tools → Brand Kit → Text**, choose **Venue**, change the text and select **Update links**. The venue changes on all six posters. **Undo** restores them together. Reopen the original project to keep working on your campaign.

</details>

<details>
<summary><b>Inspect a campaign before export</b> · Inspect</summary>

[Try the layout check](https://lukis.io/#inspect) or open **Inspect** in the editor. Choose **Entire project** or **Since checkpoint**. Compare up to six previews, edit text or positions and choose **Export approved**.

![Inspect showing six clean previews of one product in English and Malay, with the product name field open](docs/showcase/inspect.png)

Lukis flags clipping, text overlap, uneven spacing and invalid assets. It checks prices against your [product list](fixtures/products.csv). Contrast estimates use solid backgrounds. Review text over photos yourself.

**More studio tools**

- [Try the brand demo](https://lukis.io/#campaign). Choose a restaurant, barbershop, school or event. Change the name, symbol and colours, then open all three designs together in the editor.
- [Try a bilingual campaign](https://lukis.io/#bilingual). Use **Master layouts** to sync matching layers while keeping local overrides. Open **English & Malay** to enter translations or review offline glossary suggestions.
- [Try the client form](https://lukis.io/#client-editor). Open **Client editor** for one product. Pick editable fields, download the HTML and save your designer project. Share the HTML and source ZIP. Review the returned `.lukis-changes` file in that project.
- [Switch between crops](https://lukis.io/#previews). Use **Real-world preview** to simulate story overlays, WhatsApp compression, print or a distant billboard.

</details>

<details>
<summary><b>Draft a poster with AI Studio</b> · AI Studio</summary>

Open **AI Studio** and try the Kopi Pagi brief. Compare the illustrated, photographic and typographic versions. Choose **Inspect** to check the layout, then **Replay** to see how the layers fit together. Add one or more designs to the canvas. Each layer remains editable. To reuse a design with a title, price and call to action, choose **Use for campaign**, review the sample and confirm the count. One undo removes the batch.

![AI Studio showing playful, editorial and electric drafts of the Kopi Pagi brief](docs/showcase/ai-studio.png)

The offline studio uses layout rules, bundled artwork and the Rust renderer. It works without a model or account. To have an assistant create, critique and remix drafts, follow the [AI Studio setup for HTTP MCP](docs/connect.md#ai-studio-over-http-mcp). The separate saved-file MCP server keeps its original commands.

</details>

<details>
<summary><b>Cut out a subject</b> · Remove background</summary>

Select a photo and choose **Remove background** to start with the centre, or open **Edit image → Cut out subject** to pick the first point yourself. Tap **Keep** inside the subject and **Remove** on unwanted areas. Switch between the grid, white and dark previews to check the result. Refine edges smooths the mask using nearby colours. Use Erase and Restore for final touch-ups. Starting another selection replaces brush edits. Undo brings them back.

The first smart selection downloads the 30.5 MB [MagicTouch model](https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch) and MediaPipe Tasks Vision 1.4.0 from this site. Inference runs in a browser worker. Cutout processing never uploads the photo. Manual editing works in the standalone file. Select **Apply** to save a reversible mask in the project. Export the layer as PNG for transparency. The project retains the source image, so share the PNG when the background is private.

For hosted builds, run `python3 site/publish.py` from a Git checkout after building the site. The packaging script in `tools/cutout.py` checks SHA-256 fingerprints and splits the model for static hosting. The runtime and model use the [Apache 2.0 licence](assets/MagicTouch-LICENSE.txt).

</details>

<details>
<summary><b>Find, edit and share elements</b> · Elements</summary>

Open **Elements** to search 6,521 items across icons, stickers, graphics, backgrounds, events, Malaysian collections and photos. Try **kucing**, **pasar malam**, **kedai mamak**, **bazar Ramadan**, **wau**, **jubin Peranakan** or **wedding**. Warisan dan permainan adds wau, kenyalang, gasing, congkak and other heritage icons as icons, badges, stamps, tiles and stickers. Jubin Peranakan has ten repeatable tiles with patterns, borders, medallions and corners. Pick a type and visual style to narrow the results. Select to centre artwork or drag to position it.

Open the **…** menu on a tile, or switch on **ⓘ** beside the filters and then choose a tile. Save a favourite, see similar artwork or explore the matching collection. Saved items and recent additions are local to this browser. Select a vector on the canvas and use **SVG colours** to change its fills, strokes and gradient stops, or **Ungroup** to edit its parts. Artwork palettes leave SVG vectors unchanged.

**Try the five original studio packs**

Search in English or Malay, or browse the named collection under **Elements → Packs**.

| Collection | Search examples (English / Malay) | Try it |
| --- | --- | --- |
| **Photo cutouts / Bingkai foto** | **guava cutout** / **potongan jambu** | Place a cropped photo behind the frame. Its opening is transparent; the frame does not crop or mask the photo for you. Keep the photo edges under the border. |
| **Shop lettering / Tulisan kedai** | **let's go** / **jom** | Add a ready-drawn phrase and change its colours. Ungroup separates the phrase from its shadow or decoration, not individual letters. The letters are vector paths, not editable text; add a separate text layer for your own wording. |
| **Studio swatches / Sampel corak studio** | **peacock eyes** / **mata merak** | Duplicate a swatch at the same size and place copies edge to edge for a repeating background. Inserting one swatch does not automatically fill the page. |
| **Poster accents / Hiasan poster** | **relay arrow** / **anak panah berganti** | Place an arrow beside a price or call to action, then recolour it to match the design. |
| **Malaysian travel prints / Cetakan kembara Malaysia** | **village house** / **rumah kampung** | Add a local scene to a poster or postcard and keep your title on a separate text layer. |

**Fit a photo behind a frame**

Add the photo first, then the frame. Select the photo in **Layers** and choose **Edit image**. Start with a **4:5** crop for Guava or Fan arch, or **9:16** for Pocket phone. Position the subject, then select **Apply**. Resize and position the photo on the canvas until it fills the opening without extending beyond the frame. Crop **Zoom** changes which part of the photo is visible; use the canvas resize handles to fit the photo behind the frame.

For curved frames, a rectangular photo may still show outside the border. Select the photo, open **Design → Remove background → Erase**, and trim the exposed edges manually. Choose **Apply**, then check the photo and frame together. Use **Edit cutout** to refine a saved mask. The cutout view shows only the photo, not the frame; it does not clip to a frame automatically. On a keyboard, focus the cutout canvas, move with arrow keys and press Enter or Space to erase a dab.

The full build contains 6,163 additional vectors across 126 packs. These include Malaysian food, heritage motifs, places, hand-lettered Malay words, festive decorations and shop signs. Try **nasi kerabu**, **wau bulan**, **rumah panjang**, **Percuma** or **ambil sendiri**. The lettering consists of vector paths, not fonts or editable text. Shop status signs use visual cues, and the QR payment stand is a non-scannable design placeholder, not a payment code.

The browser decodes artwork only for the packs you use. **Lukis-Starter.html** has the same editor with 358 built-in items and accepts individual packs. Both editors work offline. Keep the same browser profile and file location to retain locally installed packs. Export important packs and save your designs as files.

To move a collection from Full to Starter, open **Elements → Packs** in **Lukis.html**, choose a collection and click **Pack file**. In **Lukis-Starter.html**, choose **Elements → Packs → Import** and select the downloaded `.lukis-pack.json`. This transfers the collection through a file, without an account or network.

**Share and review a collection**

1. Under **Elements → Packs**, open a collection and use **Get SVGs** for a ZIP with credits, licence and artwork. **Pack file** downloads an installable `.lukis-pack.json`.
2. To share your own artwork, use **Create pack** with 1–100 static SVGs. Name the files clearly, enter keywords, credit the author and include the original source and written licence notice. Review the previews and permissions before saving the submission.
3. Share that file with the reviewer yourself. **Import** checks the declared fields and parses every SVG. The reviewer checks authorship, source and usage rights before adding the collection. The app does not verify legal ownership or publish submissions to a server.
4. Imported packs are local to your browser. Removing one keeps existing artwork on the canvas.

Pack files preserve the collection keywords as well as each element’s names, keywords, artwork and credits. If a collection with the same name and creator is already present, the review stays open. Choose **Save submission** to keep your version before closing it. Built-in collections cannot be replaced; an imported collection can be removed under **Packs** before importing the saved version. If browser storage fails, retry **Add to library** or save the submission file instead.

</details>

<details>
<summary><b>Export SVGs and icon packs</b> · Export</summary>

[Preview the icon pack](https://lukis.io/#asset-packs) or [see the export formats](https://lukis.io/#export).

Drop several SVG, PNG, JPG or WebP files onto the canvas. Each becomes a named layer. Select a static SVG to edit colours or **Ungroup** parts. Outline text and expand effects first. Remove embedded images and external dependencies.

![Asset pack studio with icon previews, padding and colour controls](docs/showcase/pack.png)

| Choose | Result |
| --- | --- |
| **Tools → Asset pack studio** | Set size, padding and colours. Download SVGs, transparent PNGs, a sprite, React components and a JSON manifest. |
| **Export → Selected layers** | Choose PNG and SVG together and name files `{n}-{name}`. Ten layers produce 20 files in one ZIP. JPG, WebP, flattened PDF and editable JSON are also available. |
| **Export → Presets & editable copies** | Save settings or embed visible layers in PNG and SVG. Reopen the original file through **Tools → Recover artwork**. Recipients can read embedded data. |

Limits are 2 MiB per SVG upload, 100 layers per design, 60 MiB per project and 300 MB of file data per export batch.

[Download the 50-icon pack](https://lukis.io/Lukis-Reactions-Pack.zip) · [Download one poster in six formats](https://lukis.io/Lukis-exports.zip)

</details>

<details>
<summary><b>Choose colours, themes and dither</b> · Colours</summary>

Lukis opens in **Volt**, with lime lettering on cobalt blue. Pick **Sorbet** in the homepage header for bright pink and tangerine. You can switch back to **Volt** at any time. Both appear first in the editor’s colour themes and artwork palettes.

- **Tools → Editor themes** offers nine colour themes and four full themes. **Terminal**, **Broadsheet**, **Billboard** and **Arcade** also change interface type and corners. On desktop, **Themes** in the left rail opens the same picker. This browser remembers the choice when storage is available. Project files and exports keep their own colours.
- Click a colour swatch to preview a new paint. Drag in the picker, enter a hex or RGB value, or reuse a colour from this page. Choose **Apply** to keep it or **Cancel** to restore the original.
- **Design → Colours → Palettes** previews the current design in twelve palettes, including Songket, Peranakan and Batik. Deselect any layers first, or search for **Artwork palettes** in Quick actions. Choose **Original** to compare, then **Preview** to return. **Apply palette** changes only this design and clears its approval. One Undo restores the previous colours and approval. SVG vectors, photos and locked layers keep their colours.
- **Tools → Editor themes → Dithered desk** toggles the texture around the artwork. It starts on and stays local to this browser.
- **Design → Colours → Dither** applies an ordered pixel pattern to the current artboard. Click off any selected layers or search for **Dither** in Quick actions. Choose Colour, Mono or Duotone, set Pixel size and Strength, and use **Original** to compare. Duotone lets you choose the ink and paper colours. **Apply** or **Remove** counts as one edit. The layers stay editable.

![The Dither dialog previewing a colour halftone on the Kopi Club espresso poster](docs/showcase/dither.png)

Full-design exports include the effect. Individual layer exports keep the original colours. Use the Dither dialog to check the print at a reduced size. At low zoom, small dots on the live canvas can appear uneven. Inspect measures the original flat colours, so check lettering in the finished design.

</details>

<details>
<summary><b>Editing tips</b> · Select, type, resize, reuse and arrange</summary>

- **Select and align.** Shift-click to select several objects. Drag for alignment and equal-gap measurements, or hold Alt / Option to bypass snapping. Ctrl / Cmd-click cycles through overlapping layers. Double-click a group to select one member.
- **Preview type.** Select a headline and open **Typeface** in the inspector. The headline shows each of the 18 faces as you hover over a name or move with the arrow keys. The font changes only when you choose one. Press **Aa** to try a font, weight, tracking and line height against your artwork. Apply once or press Esc to cancel. Ctrl / Cmd+K also finds tools, fonts, designs and assets.
- **Resize.** Use **Design → Smart resize**. Choose one or both formats. **Adapt** uses the template's layout where possible. **Fit** centres the composition at a uniform scale. Check the previews, then create editable copies. Copies keep Brand Kit links and detach component and CSV bindings. The original stays intact.
- **Reuse artwork.** Select one or more layers and open **Tools → Components**. Create a source, insert a linked copy on another board, then edit the source. A local style override stays with that copy. Duplicate live catalogue fields first to freeze their current values.
- **Arrange.** Select multiple layers and press **Shift+A** to set row or column direction, gap, padding and alignment. Resizing a frame reflows its neighbours. Auto Layout uses fixed-size boxes with one layout per component. Nested layouts and content-based sizing are outside this version.
- **Keep an identity consistent.** Save colours, type styles, text variables and logos in **Brand Kit**. Link a property explicitly to receive updates. Editing that property locally detaches its link. Locked artwork stays unchanged and inserted logos are independent copies. Save the full `.lukis` project to keep all links and sources.

</details>

<details>
<summary><b>Back up your work</b> · Save and history</summary>

**Save** downloads the current `.lukis` project. Named versions and branches stay in this browser. Save a version and choose **Design Git → Export history** before changing devices. Projects and history can include original photos behind crops.

</details>

More detail: [Studio walkthrough and tests](docs/studio.md) · [Review someone else’s project](docs/review.md)

## Connect Claude Code or Codex

This source build includes a [shared design guide and six editable poster styles](docs/design-knowledge.md). Open **AI Studio → Poster styles** or ask a connected assistant for “Lukis Swiss” or “Lukis Editorial”. The guide ships with the editor and connector. No training service is required to use it.

Use [Art Director](#art-director) for a new ad. For other tasks, choose what to share with your assistant. Review proposed changes in the editor before applying them.

| Way in | Best for | Start |
| --- | --- | --- |
| **Invite a chat** | Request editable drafts from an existing chat. | **Connect AI → Invite via prompt** on the homepage |
| **Open canvas** | Live edits on one shared page, or across all six versions, for up to 30 minutes. | [Connect AI](https://lukis.io/editor#connect) → **Share from this canvas** → **Get pairing code** |
| **Saved files** | Editing `.lukis` files in a folder from the command line. Edits are saved as new files. | [MCP setup guide](docs/MCP.md) |

<details>
<summary><b>Invite a chat</b>, step by step</summary>

Go to **Connect AI → Invite via prompt** on the homepage, select your assistant and choose **Copy prompt**. Send it from a chat with terminal and network access. Match the number and approve in Lukis. Try asking for three café posters with different colours. Review the editable drafts, add them to the canvas and undo a group in one step. To invite the other assistant, select the chat count. Existing pages stay private until you explicitly share one. A glow shows which shared page a guest is working on. Minimise the guest sticker to keep the canvas clear.

</details>

<details>
<summary><b>Open canvas</b>, step by step</summary>

In [Connect AI](https://lukis.io/editor#connect), choose **This page** or **All 6 versions** under **Share from this canvas**. The second option links prices across all six designs and copy across three sizes in one language. Choose an assistant and select **Get pairing code**. Add `https://lukis.io/mcp` in the client. Enter the code only on the Lukis approval page. Keep the editor open and review each proposal. See the [Connect AI guide](docs/connect.md).

</details>

<details>
<summary><b>Saved files</b>, step by step</summary>

Follow the [MCP setup guide](docs/MCP.md) to register the CLI with a dedicated folder of saved designs. Start a new client session and try

> Preview a price of RM 10.90 for K17 in the sample. Show the Malay story and list the affected designs. Wait before writing files.

</details>

Your client may send text, metadata and preview images to its model provider.

## Build from source

Use stable Rust with Cargo and Python 3.10 or newer. From the project root, run

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --locked
python3 build.py
cargo test --release --locked
```

Open `dist/Lukis.html` in a browser. For older browsers without gzip decompression, build with `python3 build.py --uncompressed-wasm`. Large drafts use IndexedDB in the current browser. Wait for **Saved** before closing the tab. Use **Save project** to keep a portable copy before switching projects.

<details>
<summary>Build the landing page</summary>

Install Node.js 22 or newer and Pillow with WebP support. From a Git checkout, run

```sh
python3 -m pip install "Pillow>=10"
python3 site/build.py
```

For the [Lukis source ZIP](https://lukis.io/Lukis-0.4-source.zip), keep the archive one directory above the project root and replace the last command with

```sh
python3 site/build.py --source-archive ../Lukis-0.4-source.zip
```

Open `dist/index.html`. For the hosted features, follow the [local Worker setup](docs/connect.md#local-development).

</details>

## Licences

Lukis 0.4.0, its CLI, templates and original illustrations use [AGPL-3.0-only](LICENSE). The bundled [fonts](fonts/) use the SIL Open Font License, [Phosphor icons](assets/Phosphor-LICENSE.txt) use MIT and [photographs](assets/photos/CREDITS.md) use CC0. The added icon and sticker packs use MIT artwork from [Phosphor](assets/Phosphor-LICENSE.txt), [Tabler](assets/Tabler-LICENSE.txt) and [Microsoft Fluent Emoji](assets/Fluent-LICENSE.txt) distributed through Iconify. See the [source versions and checksums](assets/pack-sources.json). Each pack includes its credits and licence on export. The ChatGPT, Claude and DeepSeek marks on the sample cursor come from [Lobe Icons](assets/assistants/LICENSE.txt). The café sample is fictional.

<br>

<p align="center">
  <a href="https://lukis.io"><img src="assets/brand/favicon.svg" width="44" alt="Lukis"></a><br>
  <sub><i>Lukis</i> means “draw” in Malay. Made with Rust, WebAssembly and SVG.</sub>
</p>
