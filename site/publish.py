"""Assemble the public site from the built editor and real poster previews."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import base64
import hashlib
import subprocess
import sys

from branding import BACKGROUND_COLOR, BRAND, FILES, THEME_COLOR, asset_url, public_head

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
OUT = ROOT / "dist"
PUBLIC = OUT / "public"
SOURCE = "Lukis-0.4-source.zip"
EDITOR = "Lukis-0.4.html"
# Keep working notes, QA captures, git history and deployment metadata out of downloads.
sources = ["Cargo.toml", "Cargo.lock", "LICENSE", "build.rs", "build.py", "fixtures/products.csv",
           "tests/font-table-parity.rs", "tests/templates.cjs", "tests/template-export.cjs",
           "docs/templates.md", "docs/social-templates.md", "docs/brand-once.md",
           "tools/serve-studio.mjs", "tests/ai-benchmark.cjs", "tests/ai-proof.cjs", "tests/directions.cjs", "tests/gallery.cjs",
           "tools/catalogue.py", "tests/catalogue.cjs", "tests/elements.cjs", "tools/icons.py", "tools/brand.cjs", "site/branding.py", "docs/MCP.md", "docs/studio.md", "docs/review.md",
           "fixtures/Stereo-Nights.lukis", "tests/components.cjs", "tests/precision.cjs",
           "tests/brand-kit.cjs", "tests/resize.cjs",
           "fixtures/Campaign-review.lukis-history", "tests/versions.cjs", "tests/review.cjs",
           "tests/inspect.cjs", "tests/studio-tools.cjs", "tests/production.cjs",
           "tests/asset-loading.cjs", "tests/autosave.cjs", "tests/camera.cjs", "tests/fast-edit.cjs",
           "tests/drag.cjs", "tests/worker.cjs", "tests/batch-cache.py", "tests/perf",
           "tests/controls.cjs", "tests/brand-demo.cjs", "tests/dropdowns.cjs", "tests/language.cjs", "tests/template-categories.cjs", "tests/appearance.cjs", "tests/stars.cjs", "tests/picker.cjs", "tests/dither.cjs", "tests/palettes.cjs", "tests/themes.cjs", "tests/loading.cjs", "tests/motion.cjs", "tests/check-production.py", "site/build.py", "site/site.js", "site/page.css", "site/motion.js",
           "site/index.html", "site/render.cjs", "site/publish.py", "site/edge.mjs", "site/sw.js", "tests/offline.cjs", "site/ai-invite.mjs", "site/invite-help.mjs", "site/ai-auth.mjs", "site/ai-link.mjs", "site/ai-mcp.mjs", "wrangler.jsonc",
           "tests/activity.cjs", "tests/guest-hello.cjs", "tests/ai-invite.mjs", "tests/ai-create.cjs", "tests/invite-web.cjs", "tests/invite-home.cjs", "tests/ai-design.cjs", "tests/ai-auth.mjs", "tests/ai-web.cjs", "docs/connect.md",
           "tests/mcp-sdk.cjs", "tests/mcp.py", "tests/assets.cjs", "tests/elements.cjs", "tests/uploads.cjs",
           "tests/check-assets.py", "tests/export-render.cjs", "src", "assets", "fonts", "web"]
downloads = ['Campaign-review.lukis-history', 'Lukis-Reactions-Pack.zip', 'Lukis-exports.zip']
sources.extend(['tests/art-brief.cjs', 'tests/creative-brief.mjs', 'tests/subject-directions.cjs'])
sources.extend(['tools/cutout.py','site/cutout-worker.js','tests/cutout.cjs',
                'tests/icon-categories.cjs','tests/layer-groups.cjs','tests/layer-hover.cjs','tests/sidebars.cjs'])
sources.extend(['site/community.md', 'site/community.gitignore', 'site/tour.html', 'site/tour.css', 'site/tour.js',
                'docs/showcase/compare.png', 'docs/showcase/inspect.png', 'docs/showcase/pack.png',
                'docs/showcase/hero.png', 'docs/showcase/ai-studio.png', 'docs/showcase/dither.png',
                *[f'docs/showcase/button-{b}.png' for b in ('editor', 'tour', 'ai', 'source')],
                *[f'docs/showcase/tile-{t}.png' for t in ('campaign', 'versions', 'inspect', 'ai', 'elements', 'export')],
                'fixtures/Lukis-Reactions-Pack.zip', 'fixtures/Lukis-exports.zip', 'tests/tour.cjs'])
CONNECTOR='Lukis-Connect.zip'
connector_files=['tools/'+f for f in ('campaign-browser.cjs','campaign-logo.cjs','serve-director.cjs',
  'director-codex.cjs','director-image.cjs','director-claude.cjs','director-pair.html',
  'design-guide.cjs','design-knowledge.json')]
connector_files.extend(['tools/connector/'+f for f in ['start.cjs','start.command','README.txt','package.json','package-lock.json']])
sources.extend(connector_files+['docs/director-web.md','tests/director-guest.cjs','tests/director-invite.mjs',
  'tests/director-engine.mjs','tests/director-ui.cjs','tests/director-codex.cjs','tests/director-image.cjs',
  'tests/director-claude.cjs','tests/director-edit.cjs','tests/director-server.cjs','tests/director-chat.cjs','tests/director-vector.cjs'])
sources.extend(['tools/design-lab', 'docs/design-knowledge.md', 'docs/design-styles.png', 'tests/design-knowledge.cjs'])
# build.py bundles the Mediabunny video muxer and its licence into the editor.
sources.extend(['spikes/s3/vendor/mediabunny.min.mjs', 'spikes/s3/vendor/MEDIABUNNY-LICENSE-MPL-2.0.txt'])
sources.extend(['site/brand-read.mjs','tests/brand-read.mjs','tests/mcp-director.mjs','tests/mcp-browser.cjs'])

# The public repository repackages its own workflow on subsequent builds.
PUBLIC_CI = '.github/workflows/verify.yml'
CI_SOURCE = PUBLIC_CI


def public_source(name, data):
    """The bytes the public source ZIP carries for a tracked file, or None to leave it out."""
    return data

def source_entries():
    """Public paths, contents and executable bits from tracked build inputs."""
    files = subprocess.check_output(["git", "ls-files", "-z", "--", *sources, CI_SOURCE]).decode().split("\0")
    if CI_SOURCE not in files:
        raise SystemExit(f"Track {CI_SOURCE} before packaging")
    for name in sorted(filter(bool, files), key=lambda path: PUBLIC_CI if path == CI_SOURCE else path):
        path = Path(name)
        if not path.is_file() or path.is_symlink() or path.resolve() != ROOT / name:
            raise SystemExit(f"Unexpected source path {name}")
        data = public_source(name, path.read_bytes())
        if data is None:
            continue
        if name == CI_SOURCE:
            yield PUBLIC_CI, data, False
        else:
            yield name, data, bool(path.stat().st_mode & 0o111)
    for name, source in (("README.md", "site/community.md"), (".gitignore", "site/community.gitignore")):
        if source not in files:
            raise SystemExit(f"Track {source}")
        yield name, Path(source).read_bytes(), False


def write_source_archive(archive):
    """Use one public archive for both the offline landing page and the hosted site."""
    with ZipFile(archive, "w") as output:
        for name, data, executable in source_entries():
            # A fixed timestamp and explicit Unix modes keep the two builds reproducible.
            info = ZipInfo("lukis/" + name)
            info.create_system = 3
            info.external_attr = (0o100755 if executable else 0o100644) << 16
            output.writestr(info, data, compress_type=ZIP_DEFLATED)


def main():
    # Use the same explicit public target as the Worker. Never inherit a developer's LUKIS_GITHUB.
    settings = Path('wrangler.jsonc')
    config = json.loads(settings.read_text()) if settings.is_file() else {}
    slug = config.get('vars', {}).get('LUKIS_PUBLIC_REPO', '')
    repo = 'https://github.com/' + slug if slug else ''
    PUBLIC.mkdir(exist_ok=True)
    allowed = {CONNECTOR,"cutout-v1", "index.html", "editor.html", "404.html", "robots.txt", "sw.js", "manifest.webmanifest", SOURCE, "_headers", *FILES, *downloads}
    extra = {p.name for p in PUBLIC.iterdir()} - allowed
    if extra or any(p.is_symlink() for p in PUBLIC.iterdir()):
        raise SystemExit("Use a clean dist/public directory")
    sys.path.insert(0, str(ROOT))
    from tools.cutout import package
    package(PUBLIC)
    with TemporaryDirectory() as tmp:
        archive = Path(tmp) / SOURCE
        write_source_archive(archive)
        # Run in isolation to keep the private offline package intact.
        scratch = Path(tmp)/"out"
        scratch.mkdir()
        (scratch/"Lukis.html").write_bytes((OUT/"Lukis.html").read_bytes())
        if (OUT/"site-previews.json").exists():
            (scratch/"site-previews.json").write_bytes((OUT/"site-previews.json").read_bytes())
        subprocess.run([sys.executable, "site/build.py", "--source-archive", str(archive),
                        "--reuse-previews", "--hosted-samples", "--output", str(scratch)], check=True,
                       env={**os.environ, "LUKIS_GITHUB": repo})
        page = (scratch/"index.html").read_text()
        (PUBLIC/SOURCE).write_bytes(archive.read_bytes())
    with ZipFile(PUBLIC/SOURCE) as kit, ZipFile(PUBLIC/CONNECTOR, "w", compression=ZIP_DEFLATED) as output:
        for filename in connector_files:
            path=Path(filename)
            if path.is_symlink() or not path.is_file() or "lukis/" + filename not in kit.namelist():
                raise SystemExit(f"Check connector source {filename}")
            name=filename.removeprefix('tools/connector/').replace('start.command','Start Lukis Connect.command')
            output.write(path, "Lukis Connect/"+name)
    for filename in downloads:
        (PUBLIC/filename).write_bytes((ROOT/'fixtures'/filename).read_bytes())
    page = page.replace('download href="' + EDITOR + '"', 'download="' + EDITOR + '" href="/editor"')
    page = page.replace('href="'+EDITOR,'href="/editor').replace("'"+EDITOR+"'", "'/editor'")
    page = public_head(page)
    for name in FILES:
        (PUBLIC/name).write_bytes((BRAND/name).read_bytes())
    if repo:
        page = page.replace('id="github-star"', 'id="github-star" data-live', 1)
        page = page.replace("default-src 'none';", "default-src 'none'; connect-src 'self';", 1)
    check = page.replace('href="' + repo + '"','') if repo else page
    assert 'href="https://github.com/' not in check and "Lukis-0.4.html#" not in page
    (PUBLIC/"index.html").write_text(page)
    (PUBLIC/"editor.html").write_text(public_head((OUT/"Lukis.html").read_text(), editor=True))
    # The service worker pins the exact editor bytes, so it changes whenever the editor does.
    editor_bytes = (PUBLIC/"editor.html").read_bytes()
    digest = hashlib.sha256(editor_bytes)
    worker = (ROOT/"site/sw.js").read_text()
    assert worker.count("__VERSION__") == 1 and worker.count("__INTEGRITY__") == 1
    worker = worker.replace("__VERSION__", digest.hexdigest()[:16])
    worker = worker.replace("__INTEGRITY__", "sha256-" + base64.b64encode(digest.digest()).decode("ascii"))
    (PUBLIC/"sw.js").write_text(worker)
    icon = lambda name, size, purpose: {"src": asset_url(name), "sizes": f"{size}x{size}",
                                         "type": "image/png", "purpose": purpose}
    (PUBLIC/"manifest.webmanifest").write_text(json.dumps({
        "id": "/editor", "name": "Lukis", "short_name": "Lukis",
        "description": "Design posters, social posts and campaigns. Works offline.",
        "start_url": "/editor", "scope": "/editor", "display": "standalone",
        "background_color": BACKGROUND_COLOR, "theme_color": THEME_COLOR,
        "categories": ["design", "graphics", "productivity"],
        "launch_handler": {"client_mode": "focus-existing"},
        "icons": [icon("icon-192.png", 192, "any"), icon("icon-512.png", 512, "any"),
                  icon("icon-maskable-512.png", 512, "maskable")],
        "file_handlers": [{"action": "/editor", "accept": {"application/x-lukis": [".lukis"]}}],
    }, indent=2) + "\n")
    (PUBLIC/"404.html").write_text(f'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page missing · Lukis</title><link rel="icon" type="image/svg+xml" href="{asset_url("favicon.svg")}"><body style="font:18px system-ui;padding:10vw;color:#10372e;background:#fff6df"><h1>Page not found</h1><a href="/">Lukis home</a> · <a href="/editor">Open editor</a></body></html>')
    (PUBLIC/"robots.txt").write_text("User-agent: *\nAllow: /\n")
    (PUBLIC/"_headers").write_text("""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: public, max-age=0, must-revalidate, no-transform
/cutout-v1/model-*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/cutout-v1/vision*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/editor
  X-Robots-Tag: noindex
/manifest.webmanifest
  Content-Type: application/manifest+json
/Campaign-review.lukis-history
  Content-Type: application/octet-stream
  Content-Disposition: attachment; filename="Campaign-review.lukis-history"
/Lukis-Reactions-Pack.zip
  Content-Disposition: attachment; filename="Lukis-Reactions-Pack.zip"
/Lukis-Connect.zip
  Content-Disposition: attachment; filename="Lukis-Connect.zip"
/Lukis-exports.zip
  Content-Disposition: attachment; filename="Lukis-exports.zip"
/Lukis-0.4-source.zip
  Content-Disposition: attachment; filename="Lukis-0.4-source.zip"
""")
    print("Public files", sorted(p.name for p in PUBLIC.iterdir()))

if __name__ == "__main__":
    main()
