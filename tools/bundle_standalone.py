#!/usr/bin/env python3
"""Bundle the modular KOF Arena project into a single offline-playable HTML file
with all sprites, portraits, CSS, and JS inlined."""
import base64
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
os.makedirs(DIST, exist_ok=True)

CHAR_IDS = ["stinky", "kazan", "ratmaster", "longneck", "jobson", "superautista", "kadu", "trespernas", "motohacker", "anaobombado", "bruxo", "demonio"]
STAGE_IDS = ["garage", "dojo", "sewer", "soybean", "gym", "market", "tratores"]
MUSIC_IDS = ["select", "story", "garage", "dojo", "sewer", "soybean", "gym", "market", "tratores"]
AUDIO_MIMES = {
    "m4a": "audio/mp4",
    "mp3": "audio/mpeg",
    "ogg": "audio/ogg",
    "wav": "audio/wav",
}


def b64_file(path, mime):
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode("ascii")


def strip_esm(js_code):
    # Remove import statements and 'export ' keywords so modules concatenate cleanly in an IIFE
    code = re.sub(r'^\s*import\s+.*?;\s*$', '', js_code, flags=re.MULTILINE)
    code = re.sub(r'\bexport\s+(?=(const|let|var|class|function)\b)', '', code)
    return code


def build():
    embedded = {"sprites": {}, "portraits": {}, "stages": {}, "music": {}, "story": {}, "ui": {}}
    ui_dir = os.path.join(ROOT, "assets", "ui")
    if os.path.isdir(ui_dir):
        for fname in sorted(os.listdir(ui_dir)):
            if fname.endswith(".png"):
                embedded["ui"][fname] = b64_file(os.path.join(ui_dir, fname), "image/png")
            elif fname.endswith(".jpg") or fname.endswith(".jpeg"):
                embedded["ui"][fname] = b64_file(os.path.join(ui_dir, fname), "image/jpeg")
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
    story_dir = os.path.join(ROOT, "assets", "story")
    if os.path.isdir(story_dir):
        for fname in sorted(os.listdir(story_dir)):
            if fname.endswith(".jpg"):
                key = os.path.splitext(fname)[0]
                embedded["story"][key] = b64_file(os.path.join(story_dir, fname), "image/jpeg")
    music_dir = os.path.join(ROOT, "assets", "music")
    for mid in MUSIC_IDS:
        for ext, mime in AUDIO_MIMES.items():
            mpath = os.path.join(music_dir, f"{mid}.{ext}")
            if os.path.isfile(mpath):
                embedded["music"][mid] = b64_file(mpath, mime)
                print(f"  Embedded music: {mid}.{ext}")
                break

    fx_json_path = os.path.join(ROOT, "assets", "fx", "hit_fx.json")
    fx_png_path = os.path.join(ROOT, "assets", "fx", "hit_fx.png")
    if os.path.isfile(fx_json_path) and os.path.isfile(fx_png_path):
        with open(fx_json_path) as f:
            fx_j = json.load(f)
        embedded["hitFx"] = {"json": fx_j, "png": b64_file(fx_png_path, "image/png")}

    gore_json_path = os.path.join(ROOT, "assets", "fx", "gore_fx.json")
    gore_png_path = os.path.join(ROOT, "assets", "fx", "gore_fx.png")
    if os.path.isfile(gore_json_path) and os.path.isfile(gore_png_path):
        with open(gore_json_path) as f:
            gore_j = json.load(f)
        embedded["goreFx"] = {"json": gore_j, "png": b64_file(gore_png_path, "image/png")}

    clash_json_path = os.path.join(ROOT, "assets", "fx", "clash_fx.json")
    clash_png_path = os.path.join(ROOT, "assets", "fx", "clash_fx.png")
    if os.path.isfile(clash_json_path) and os.path.isfile(clash_png_path):
        with open(clash_json_path) as f:
            clash_j = json.load(f)
        embedded["clashFx"] = {"json": clash_j, "png": b64_file(clash_png_path, "image/png")}

    sub_json_path = os.path.join(ROOT, "assets", "fx", "sub_fx.json")
    sub_png_path = os.path.join(ROOT, "assets", "fx", "sub_fx.png")
    if os.path.isfile(sub_json_path) and os.path.isfile(sub_png_path):
        with open(sub_json_path) as f:
            sub_j = json.load(f)
        embedded["subFx"] = {"json": sub_j, "png": b64_file(sub_png_path, "image/png")}

    rps_json_path = os.path.join(ROOT, "assets", "fx", "rps_fx.json")
    rps_png_path = os.path.join(ROOT, "assets", "fx", "rps_fx.png")
    if os.path.isfile(rps_json_path) and os.path.isfile(rps_png_path):
        with open(rps_json_path) as f:
            rps_j = json.load(f)
        embedded["rpsFx"] = {"json": rps_j, "png": b64_file(rps_png_path, "image/png")}

    sky_path = os.path.join(ROOT, "assets", "supreme", "sky_bg.jpg")
    if os.path.isfile(sky_path):
        embedded["supremeSky"] = b64_file(sky_path, "image/jpeg")

    embedded["supremeAtlases"] = {}
    for sid in ["jobson", "ratmaster", "longneck", "superautista", "kadu", "kazan", "stinky", "trespernas", "motohacker", "anaobombado", "bruxo"]:
        sj = os.path.join(ROOT, "assets", "supreme", f"{sid}_supreme.json")
        sp = os.path.join(ROOT, "assets", "supreme", f"{sid}_supreme.png")
        if os.path.isfile(sj) and os.path.isfile(sp):
            with open(sj) as f:
                embedded["supremeAtlases"][sid] = {"json": json.load(f), "png": b64_file(sp, "image/png")}

    chess_dest = os.path.join(ROOT, "assets", "supreme", "chess_destroyed.jpg")
    if os.path.isfile(chess_dest):
        embedded["stages"]["chess_destroyed"] = b64_file(chess_dest, "image/jpeg")

    meteor_dest = os.path.join(ROOT, "assets", "supreme", "meteor_crater.jpg")
    if os.path.isfile(meteor_dest):
        embedded["stages"]["meteor_crater"] = b64_file(meteor_dest, "image/jpeg")

    book_dest = os.path.join(ROOT, "assets", "supreme", "illuminati_book.jpg")
    if os.path.isfile(book_dest):
        embedded["stages"]["illuminati_book"] = b64_file(book_dest, "image/jpeg")

    embedded["chessSeq"] = []
    for i in range(12):
        cp = os.path.join(ROOT, "assets", "supreme", f"chess_seq_{i:02d}.jpg")
        if os.path.isfile(cp):
            embedded["chessSeq"].append(b64_file(cp, "image/jpeg"))

    sfx_dir = os.path.join(ROOT, "assets", "sfx")
    embedded["sfx"] = {}
    for ext, mime in AUDIO_MIMES.items():
        spath = os.path.join(sfx_dir, f"super_ko.{ext}")
        if os.path.isfile(spath):
            embedded["sfx"]["super_ko"] = b64_file(spath, mime)
            print(f"  Embedded sfx: super_ko.{ext}")
            break

    with open(os.path.join(ROOT, "index.html")) as f:
        html = f.read()
    with open(os.path.join(ROOT, "styles.css")) as f:
        css = f.read()

    js_order = ["audio.js", "bgm.js", "roster.js", "stage.js", "palette.js", "fighter.js", "ai.js", "tutorial.js", "engine.js", "net.js", "touch.js", "pwa.js", "main.js"]
    bundled_js_parts = [f"window.__EMBEDDED_ASSETS__ = {json.dumps(embedded)};"]
    for jf in js_order:
        with open(os.path.join(ROOT, "src", jf)) as f:
            bundled_js_parts.append(f"// --- {jf} ---\n" + strip_esm(f.read()))

    bundled_js = "(function(){\n" + "\n".join(bundled_js_parts) + "\n})();"

    favicon_path = os.path.join(ROOT, "assets", "icons", "favicon-32.png")
    favicon_tag = f'<link rel="icon" type="image/png" sizes="32x32" href="{b64_file(favicon_path, "image/png")}" />' if os.path.isfile(favicon_path) else ""

    html = re.sub(r'\s*<link rel="manifest"[^>]*>\s*', "\n", html)
    html = re.sub(r'\s*<link rel="apple-touch-icon"[^>]*>\s*', "\n", html)
    html = re.sub(r'<link rel="icon"[^>]*>', lambda m: favicon_tag if "32x32" in m.group(0) else "", html)
    html = re.sub(r'\n{3,}', "\n", html)

    html = re.sub(r'<link rel="stylesheet" href="styles\.css[^"]*"\s*/>', lambda _: f"<style>\n{css}\n</style>", html)
    html = re.sub(r'<script type="module" src="src/main\.js[^"]*"></script>', lambda _: f"<script>\n{bundled_js}\n</script>", html)

    out_path = os.path.join(DIST, "kof-arena-standalone.html")
    with open(out_path, "w") as f:
        f.write(html)
    size_kb = os.path.getsize(out_path) / 1024
    print(f"Built standalone bundle: {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
