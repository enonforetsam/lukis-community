"""Loop icon and connected wordmark for the portable studio and the public Lukis pages."""
import base64
from hashlib import sha256
from html import escape
from pathlib import Path
from xml.etree import ElementTree as ET

BRAND = Path(__file__).resolve().parents[1] / "assets/brand"
FILES = ("favicon.svg", "favicon.ico", "apple-touch-icon.png", "lukis-share.png",
         "icon-192.png", "icon-512.png", "icon-maskable-512.png")
ORIGIN = "https://lukis.io"
# Editor header colour in the default (volt) theme, web/themes.css --themeTop.
THEME_COLOR = "#11145e"
# Editor page background in the default (volt) theme, web/themes.css --paper. Used for the launch splash.
BACKGROUND_COLOR = "#11248b"


def asset_url(filename):
    """New content gets a fresh URL even when shared by a crawler with a cached preview."""
    digest = sha256((BRAND / filename).read_bytes()).hexdigest()[:12]
    return f"/{filename}?v={digest}"


def favicon_data():
    svg = (BRAND / "favicon.svg").read_bytes()
    return "data:image/svg+xml;base64," + base64.b64encode(svg).decode("ascii")


def portable(html):
    """Embed the artwork and the tab icon. Local files never fetch a branding asset."""
    logo = ET.parse(BRAND / "loop.svg").getroot()
    path = logo.find("{http://www.w3.org/2000/svg}path")
    mark = f'<path fill="currentColor" fill-rule="evenodd" stroke="none" d="{path.attrib["d"]}"/>'
    lettering = ET.parse(BRAND / "wordmark.svg").getroot()
    outline = lettering.find("{http://www.w3.org/2000/svg}path")
    wordmark = (f'<svg class="wordmark" role="img" aria-label="Lukis" viewBox="{lettering.attrib["viewBox"]}">'
                f'<path fill="currentColor" fill-rule="evenodd" stroke="none" d="{outline.attrib["d"]}"/></svg>')
    theme = (BRAND.parents[1] / 'web' / 'theme.css').read_text()
    return (html.replace("__LOOP_PATH__", mark)
            .replace("__WORDMARK__", wordmark)
            .replace("__THEME__", theme)
            .replace("__FAVICON__", favicon_data()))


def public_head(page, *, editor=False):
    """Emit static social tags before fonts, inline script or other large payloads."""
    url = ORIGIN + ("/editor" if editor else "/")
    title = "Lukis — Design editor" if editor else "Lukis — Open-source design studio"
    description = ("Create and edit posters, social posts and campaigns in your browser. "
                   "Work offline and save your designs on your device." if editor else
                   "Design posters, social posts and bilingual campaigns in a free, open-source "
                   "studio. Work offline without an account.")
    image = ORIGIN + asset_url("lukis-share.png")
    alt = "Lukis open-source design studio in lime on blue, between the Stereo Nights and Flower Market posters."
    og = {
        "type": "website", "site_name": "Lukis", "url": url, "title": title,
        "description": description, "image": image, "image:type": "image/png",
        "image:width": "1200", "image:height": "630", "image:alt": alt,
    }
    twitter = {"card": "summary_large_image", "title": title, "description": description,
               "image": image, "image:alt": alt}
    tags = [f'<link rel="canonical" href="{url}">']
    tags.extend(f'<meta property="og:{key}" content="{escape(value)}">' for key, value in og.items())
    tags.extend(f'<meta name="twitter:{key}" content="{escape(value)}">' for key, value in twitter.items())
    if editor:
        # This response is also the standalone download. Keep its data icon and offline CSP.
        tags.append(f'<meta name="description" content="{escape(description)}">')
        # Hosted-only app tags. The portable dist/Lukis.html never carries a manifest.
        tags.extend(['<link rel="manifest" href="/manifest.webmanifest">',
                     f'<meta name="theme-color" content="{THEME_COLOR}">',
                     f'<link rel="apple-touch-icon" sizes="180x180" href="{asset_url("apple-touch-icon.png")}">',
                     '<meta name="apple-mobile-web-app-title" content="Lukis">',
                     '<meta name="mobile-web-app-capable" content="yes">',
                     '<meta name="apple-mobile-web-app-capable" content="yes">'])
        # Only the editor's own CSP meta changes (the same strings occur in generated exports).
        csp = ("worker-src 'self' blob:; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; connect-src 'self' ",
               "worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'unsafe-inline'; font-src data:; manifest-src 'self'; connect-src 'self' ")
        assert page.count(csp[0]) == 1
        page = page.replace(*csp)
    else:
        page = page.replace("img-src data:", "img-src 'self' data:", 1)
        page = page.replace(favicon_data(), asset_url("favicon.svg"), 1)
        tags.extend([f'<link rel="icon" href="{asset_url("favicon.ico")}" sizes="16x16 32x32 48x48">',
                     f'<link rel="apple-touch-icon" sizes="180x180" href="{asset_url("apple-touch-icon.png")}">'])
    return page.replace("</title>", "</title>\n" + "\n".join(tags), 1)
