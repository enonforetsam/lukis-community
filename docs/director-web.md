# Art Director on lukis.io

Open [Art Director](https://lukis.io/editor#director) or choose **Connect AI → Art Director**. Connect an assistant before starting a campaign. You can still use the regular editor without AI.

## Connect an assistant

1. Choose **Copy MCP URL**. Keep the editor open. Copying the link starts pairing and shares nothing on its own.
2. Add `https://lukis.io/mcp` in your assistant's MCP settings. In Claude choose **Plugins → Add → Add custom connector**. If you already have Lukis, choose **Reconnect**. In Codex choose **MCP servers** and **Streamable HTTP**.
3. Check the project and scope on lukis.io before approving. For a different browser, expand **Using another browser?** in Lukis and enter the code on the Lukis approval page within five minutes.
4. Once the connection is active, Art Director opens automatically. Enter a public product address such as `mycitysim.app` and choose **Design ad**. Inspect the logo and headline before using the result. Lukis draws the illustration in your browser.
5. Choose **Add to canvas** to keep your selected version. Pairing lasts up to 30 minutes. If you disconnect or the connection expires, you can save the current version or reconnect in the same tab to continue.

## One assistant per session

An Art Director MCP connection exposes only the session revision, the Art Director preview tool and live chat. The connected assistant plans and revises. Lukis renders artwork inside the editor. No fallback AI, quotes or transfers to an external image generator are requested. Other tools installed in the assistant remain under its own permissions. Disable unrelated connectors there before working with private material. If you had a session open before this update, save the current board and reconnect from a new editor tab.

The plan starts as an ordered list. Use the graph button for dependencies. Choose a step to see its controls. A suggested question fills in the chat box for review. Choose Send to submit it. Expand the preview to hide the side panels, then restore them to continue editing.

## Optional desktop image generation

1. Download [Lukis Connect](https://lukis.io/Lukis-Connect.zip). Extract the folder. Use Node.js 22 or later, Google Chrome and one signed-in AI, either Claude Code or Codex CLI.
2. Run **Start Lukis Connect.command** on Mac or follow README.txt to install Playwright and run **node start.cjs**. The connector listens on this computer only. Keep the terminal open.
3. In Art Director choose **More ways to connect → Connect this computer**. Review the connection window at 127.0.0.1 and choose Codex or Claude Code. Claude can direct illustrations drawn by Lukis. Use the latest connector package. A session accepts one account. Options depend on installed tools. An installed CLI still needs a valid sign-in and model permissions.
4. Send the product URL by itself. Your selected assistant checks the public views and candidate logo. If the brand or scene is unclear, provide context, try a direct public link, or use your own approved assets in AI Studio.
5. **Auto-render** uses Lukis by default. Only if you connected Codex on desktop and selected **Codex images** can an illustration use native Codex image generation and your allowance. With Lukis illustration it draws an original scene locally from the assistant’s palette, subject, lighting and composition choices. A saved illustration includes a recipe for future lighting changes. The hero is a single editable image layer. Turn it off before sending to inspect the brief first. Generation uses your account limits. A failed or cancelled request may still count. Lukis never silently switches to a paid API.
6. Select **Illustration** and describe new lighting or a scene. Select **Typography** to change type without generating another image. Check the proof, lock steps as needed and save the versions you want to keep.

The local connector opens the public site in an isolated browser and shares two rendered public views and a candidate logo with the chosen assistant. For an explicitly selected native Codex render, the brief and two reference frames go to Codex for generation. It returns a new PNG from that turn to your tab. The shared context includes recent messages, the brief and design previews. Provider credentials stay in the local CLI. Closing the connection window or disconnecting revokes access. Reconnect after 30 minutes. Codex may retain local images. Use assets you have permission to use.

## Invite a chat instead

Choose Invite Codex or Invite Claude Code. Send the invitation to your running chat. Compare the six digits and approve only if they match. Keep the chat active so it can check for jobs. The assistant may submit two original public screenshots and the source logo with its planning decisions. Lukis rejects generated artwork jobs and art uploads from invited chats. Disable unrelated tools in the chat before you begin.

The invited assistant uses its approved cookie to get one pending task at a time. The Worker relays job-scoped image bytes and chat through the editor connection. Each asset must be a PNG, JPEG or WebP up to 6 MiB. Old, unrequested and cross-session jobs are refused. If the chat stops polling, ask it to resume Art Director or choose the local connector.

## Working offline

Choose **Use current design** or **Open versions**. The latter reads the active board from each saved file in file order. The plan holds up to 24 previews in this tab. **Save .lukis** saves the selected board with editable layers. Save every version you want before starting over or leaving the tab. Reopened files start at their own saved text size, without a chat, reference browser session or discarded layouts.

## Chat about a step in Lukis

1. Pair Claude and open an ad. Select a step, for example **Illustration**.
2. Choose **Start in Claude** and send the opening message. If Claude opens a blank chat, type “Start live chat in Lukis” there. Allow the Lukis tool if Claude asks. Return to your design.
3. When **Claude is listening** appears, type in Lukis, for example “Change the light to blue hour.” Select **Typography** and try “Make the type 30% larger.” Use Enter to send and Shift+Enter for a new line. A message queued before the session starts stays in this tab until the connected assistant is listening.
4. Switch versions to compare. Your canvas changes only when you choose **Add to canvas**. **End chat** stops the conversation. **Disconnect** ends the grant.

Each Send shares the comment, step, current design details and a small preview with the paired assistant for a design reply. Unsent text stays in the editor. Edits are limited to one supported change per message. Lock a step or use **Phone proof** for feedback without edits. There is no automatic polling. The assistant pauses after 90 seconds without a message. Choose **Start in Claude** again to resume if the grant is still active. After 30 minutes, pair again. Claude usage counts against the connected account.
