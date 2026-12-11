#!/usr/bin/env python3
"""Bundle the modular KOF Arena project into a single offline-playable HTML file
with all sprites, portraits, CSS, and JS inlined."""
import base64
import json
import os
import re

ROOT = "/home/antigravity/kof-fighter"
DIST = os.path.join(ROOT, "dist")
os.makedirs(DIST, exist_ok=True)

CHAR_IDS = ["stinky", "kazan", "ratmaster", "longneck"]
STAGE_IDS = ["garage", "dojo", "sewer", "soybean"]


def b64_file(path, mime):
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode("ascii")


def strip_esm(js_code):
    # Remove import statements and 'export ' keywords so modules concatenate cleanly in an IIFE
    code = re.sub(r'^\s*import\s+.*?;\s*$', '', js_code, flags=re.MULTILINE)
    code = re.sub(r'\bexport\s+(?=(const|let|var|class|function)\b)', '', code)
    return code


def build():
    embedded = {"sprites": {}, "portraits": {}, "stages": {}}
    for cid in CHAR_IDS:
        with open(os.path.join(ROOT, "assets", "sprites", f"{cid}.json")) as f:
            j = json.load(f)
        embedded["sprites"][cid] = {
            "json": j,
            "png": b64_file(os.path.join(ROOT, "assets", "sprites", f"{cid}.png"), "image/png"),
        }
        embedded["portraits"][cid] = b64_file(
            os.path.join(ROOT, "assets", "portraits", f"{cid}.png"), "image/png"
        )
    for sid in STAGE_IDS:
        embedded["stages"][sid] = b64_file(
            os.path.join(ROOT, "assets", "stages", f"{sid}.jpg"), "image/jpeg"
        )

    with open(os.path.join(ROOT, "index.html")) as f:
        html = f.read()
    with open(os.path.join(ROOT, "styles.css")) as f:
        css = f.read()

    js_order = ["audio.js", "bgm.js", "roster.js", "stage.js", "fighter.js", "ai.js", "engine.js", "main.js"]
    bundled_js_parts = [f"window.__EMBEDDED_ASSETS__ = {json.dumps(embedded)};"]
    for jf in js_order:
        with open(os.path.join(ROOT, "src", jf)) as f:
            bundled_js_parts.append(f"// --- {jf} ---\n" + strip_esm(f.read()))

    bundled_js = "(function(){\n" + "\n".join(bundled_js_parts) + "\n})();"

    html = html.replace('<link rel="stylesheet" href="styles.css" />', f"<style>\n{css}\n</style>")
    html = html.replace('<script type="module" src="src/main.js"></script>', f"<script>\n{bundled_js}\n</script>")

    out_path = os.path.join(DIST, "kof-arena-standalone.html")
    with open(out_path, "w") as f:
        f.write(html)
    size_kb = os.path.getsize(out_path) / 1024
    print(f"Built standalone bundle: {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
