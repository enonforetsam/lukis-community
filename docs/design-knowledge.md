# Designing from a blank page

Lukis ships a design guide, six editable poster systems and a small experiment that can improve their defaults. All of the design decisions live in this repository. Opening the editor does not start a training job or upload projects. An assistant uses its own existing connection.

![Six native poster examples in Swiss, Editorial, Gig, Playful, Minimal and Art Deco styles](design-styles.png)

## Try it

Open **AI Studio** in a build of this revision. Enter a short headline and supporting copy, choose **Poster styles → Lukis Swiss**, leave the artwork automatic and select **Update designs**. The first draft uses the chosen style. Text, symbols, rules and shapes remain editable. Try **Lukis Editorial**, **Lukis Gig**, **Lukis Playful**, **Lukis Minimal** or **Lukis Deco** on the same brief.

In a connected chat with permission to create drafts, try this prompt.

> Make a square poster for City Ride. Use GEAR CLUB as the label, KL · 7 am as the subtitle, RM 16.00 as the price and Book now as the action. Use the bicycle icon. Try Lukis Swiss and Lukis Playful as separate art directions. Compare the reading order at phone size. Keep everything editable.

The exact style name goes in the `style` field. Each preset accepts a headline up to 19 characters, label up to 23, subtitle up to 38, price up to 10 and call to action up to 16. Longer briefs, brand kits, sampled palettes, page artwork and specified non-icon assets keep the regular Studio workflow. A short brief still needs a proof, especially with wide glyphs or unfamiliar copy.

## One source for people and assistants

- [Design knowledge](../tools/design-knowledge.json) contains the five design principles, six style descriptions, paired choices and active settings. [The guide formatter](../tools/design-guide.cjs) turns that data into text. Print it with `node -p "require('./tools/design-guide.cjs')"`.
- [The native composer](../web/compose.js) starts with page identity, dimensions and language. It builds fresh editable layers. The styles change grid, focal placement, type, palette, gaps and emphasis. A setting selects a treatment within a style. These are authored options.
- [The product lessons](../web/product-lessons.json) contain six original vector illustrations, English and Malay terms and reviewed placements. They apply to unambiguous product titles in the automatic Playful draft without supplied artwork, brand kit or sampled colours.
- The same guide reaches the browser Art Director, local Claude Code and Codex adapters, chat invitation instructions and web MCP. The saved-file MCP carries the five core rules within its edit-only scope. Connection permissions and review steps still apply. A model may interpret the guide differently.
- Rebuild the editor and connector from the same revision. A previously downloaded HTML file, an existing chat or a separately hosted service keeps its old version until updated. A fresh session with this build requires no model fine-tune, private lab, data download or custom instruction paste.

## What the daily experiment measures

The bilingual [brief bank](../tools/design-lab/briefs.cjs) uses fictional events, food and products. Each day it rotates language, copy details and square, portrait or story formats. Training and evaluation campaign families stay separate. The 48 campaigns recur over time. The reserved set is a regression check, with possible overfitting through repeated use. Keep an additional fresh set and ask designers to compare results before making claims about people’s preferences.

For each style, the experiment varies one of five controls per day. Every day covers all five controls across the six styles. Each style sees every control in five days. A treatment can change related properties together, such as both the display and supporting type.

| Control | What changes | What to inspect |
| --- | --- | --- |
| Composition | Order, focal placement, alignment | Does the eye land on the right thing first? |
| Typography | Font pairing and weight | Can people read the exact words without awkward breaks? |
| Colour | Paper, ink, accent and tint | Is the offer legible against its background? |
| Spacing | Margins and internal gaps | Do related details group together and clear the edges? |
| Visual hierarchy | Headline, price and action scale | Does the viewer understand the message and next step? |

The renderer checks the native scene, required text, symbol, proof warnings, minimum gap between text frames, fitted headline size relative to supporting text and nominal foreground contrast on flat backgrounds. These measurements catch technical defects. They cannot establish visual quality on their own.

The reviewer sees 240-pixel proofs and a goal with the sides randomised. Three training pairs per style get one pass. Five reserved pairs get two passes with the sides reversed. Only agreement counts as a win or loss. A split or tie contributes no win. Both passes use the same reviewer, so they can repeat its bias.

A change needs **2 of 3 training wins** and **4 of 5 reserved wins**, with no agreed loss or rejection of both options on the reserved set. A proof failure blocks the run. The scorer can flip only the tested binary choice. Reviewer prose never becomes a model instruction. The [first published scorecard](../tools/design-lab/results.json) records the baseline and aggregate counts. A day with zero changes is valid.

## Reproduce and review a change

Use a built editor, Node 22 with Playwright and Chromium, and Python 3. For optional visual judging, this example uses Linux with Pillow, DejaVu fonts and a signed-in Codex CLI at `/usr/bin/codex`. The judge sends synthetic proof sheets to the connected model and consumes account usage. Rendering and the standard tests work without that login.

```sh
python3 build.py
node tests/design-knowledge.cjs
python3 -B tools/design-lab/test_score.py
day=2026-12-20
trial=$(mktemp -d)
node tools/design-lab/render.cjs "$day" "$trial"
# Optional model review, followed by local scoring
python3 -B tools/design-lab/judge.py "$trial"
python3 -B tools/design-lab/score.py "$trial" "$day"
diff -u tools/design-knowledge.json "$trial/design-knowledge.json"
```

Review the comparison PNGs, editable files, vote counts and the settings diff. Repeated AI ballots can differ. To adopt a reviewed change, copy only the approved settings and aggregate scorecard into their tracked paths, then rebuild and replay.

```sh
cp "$trial/design-knowledge.json" tools/design-knowledge.json
cp "$trial/results.json" tools/design-lab/results.json
python3 build.py
node tools/design-lab/render.cjs "$day" "$trial" dist/Lukis.html tools/design-knowledge.json verify
node tests/design-knowledge.cjs
git diff -- tools/design-knowledge.json tools/design-lab/results.json
```

Keep raw ballots, private briefs, client assets and credentials outside Git. Publish the small reviewed change through normal repository review. Roll back by reverting that commit and rebuilding. A release assembled from another source tree must carry these files and tests forward.
