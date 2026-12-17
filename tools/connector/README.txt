LUKIS CONNECT
Use the AI you have signed in to on this computer

You need Node.js 22 or newer, Google Chrome and a signed-in Claude Code or Codex CLI. Each connection uses exactly one assistant.

These steps use the extracted Lukis Connect package. If you cloned the source repository, download https://lukis.io/Lukis-Connect.zip and open the extracted folder first. The package includes the server files beside the launcher.

On a Mac, double-click Start Lukis Connect.command and approve the local install of Playwright on first use. Alternatively, in Terminal, open this folder, then run the following two commands.

npm install --ignore-scripts
node start.cjs

Open https://lukis.io/editor#director and choose More ways to connect, then Connect this computer.
Check that the connection window points to http://127.0.0.1:18945/pair.
Select one assistant. Leave the connector and the approval window open.
Send a public product link on its own. Choose Illustration for a new scene.
Use Typography to adjust readability while preserving the illustration.
Save the versions you like. Only Add to canvas inserts a new editable board.

Claude Code directs the composition. Lukis draws it on your computer. A Codex connection can also use its own native image tool. Native image requests count toward your Codex allowance. If that tool is unavailable, choose Lukis illustration or import artwork. The connector cannot use a second provider, external image API or image worker. Disconnect before choosing a different assistant.

The connector runs only on this computer. Do not expose its port. Approval links one tab for at most 30 minutes. Lukis sends your selected request, recent messages, brief, previews and public product views to your chosen assistant. It uses disposable browser contexts and local CLI sign-ins. Your local Codex image directory may retain generated PNGs. Closing the connection window revokes access. Press Control-C to stop the local process.

If the site requires login, redirects, blocks the browser or has no identifiable logo, try a direct public URL or use AI Studio with approved assets. Use only images you have permission to use.
