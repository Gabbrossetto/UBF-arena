#!/usr/bin/env python3
"""Build assets/fx/clash_fx.png and assets/fx/clash_fx.json from the uploaded
Super Clash reflex roulette sprites (wheel, pointer, 4 colored fists, 4 colored bars)."""
import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "fx", "clash_fx.png")
OUT_JSON = os.path.join(ROOT, "assets", "fx", "clash_fx.json")
UP_DIR = "/home/antigravity/upload/a94dcb80-5362-445c-8648-41d5d36281f7"
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"

UP_DIR_NEW = "/home/antigravity/upload/e6921f46-614b-46b9-881f-90548bc5b068"
WHEEL_PATH = os.path.join(UP_DIR_NEW, "760898377_1797337900939814.png")
PTR_PATH = os.path.join(UP_DIR_NEW, "824824806_1797337908303390.png")
FISTS_PATH = os.path.join(UP_DIR_NEW, "286650359_1797337918977181.png")
BARS_PATH = os.path.join(UP_DIR, "632134267_1797337931528236.png")


def clean_alpha(im: Image.Image, min_a: int = 20) -> Image.Image:
    out = im.convert("RGBA").copy()
    w, h = out.size
    p = out.load()
    for y in range(h):
        for x in range(w):
            if p[x, y][3] < min_a:
                p[x, y] = (0, 0, 0, 0)
    bb = out.getbbox()
    return out.crop(bb) if bb else out


def find_runs(arr: list[bool], min_gap: int) -> list[list[int]]:
    runs = []
    s = None
    for i, v in enumerate(arr):
        if v and s is None:
            s = i
        elif not v and s is not None:
            runs.append([s, i])
            s = None
    if s is not None:
        runs.append([s, len(arr)])
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] <= min_gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return merged


def extract_cols(im: Image.Image, thresh: int = 25, min_gap: int = 8) -> list[Image.Image]:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    has = [any(px[x, y][3] > thresh for y in range(h)) for x in range(w)]
    cols = find_runs(has, min_gap)
    out = []
    for x0, x1 in cols:
        crop = rgba.crop((x0, 0, x1, h))
        out.append(clean_alpha(crop, min_a=20))
    return out


def extract_rows(im: Image.Image, thresh: int = 25, min_gap: int = 8) -> list[Image.Image]:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    has = [any(px[x, y][3] > thresh for x in range(w)) for y in range(h)]
    rows = find_runs(has, min_gap)
    out = []
    for y0, y1 in rows:
        crop = rgba.crop((0, y0, w, y1))
        out.append(clean_alpha(crop, min_a=20))
    return out


def resize_im(im: Image.Image, target_w: int, target_h: int) -> Image.Image:
    return im.resize((target_w, target_h), Image.Resampling.LANCZOS)


def pack(entries: list[tuple[str, Image.Image, dict]], atlas_w: int = 512, pad: int = 4):
    x, y, shelf_h = pad, pad, 0
    placements = []
    for key, img, extra in entries:
        fw, fh = img.size
        if x + fw + pad > atlas_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        placements.append((key, img, x, y, extra))
        x += fw + pad
        if fh > shelf_h:
            shelf_h = fh
    atlas_h = y + shelf_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    meta = {}
    for key, img, px, py, extra in placements:
        atlas.paste(img, (px, py))
        entry = {"x": px, "y": py, "w": img.width, "h": img.height}
        entry.update(extra)
        meta[key] = entry
    return atlas, meta


def build():
    # 1. Wheel (356x413 -> scale to 220x255)
    wheel_raw = clean_alpha(Image.open(WHEEL_PATH), min_a=25)
    ws = 220.0 / wheel_raw.width
    wheel = resize_im(wheel_raw, int(round(wheel_raw.width * ws)), int(round(wheel_raw.height * ws)))
    # Measure exact ring center & radii on the scaled wheel:
    # In the original 356x413 tight crop: ring center is horizontally centered (0.50*w)
    # and vertically at ~0.505*h (between top "CLICK!" tab and bottom "CLICK IN THE ZONE" plate).
    # Track inner radius ~ 0.345*w, outer radius ~ 0.448*w.
    wheel_meta = {
        "cx": round(wheel.width * 0.50, 1),
        "cy": round(wheel.height * 0.490, 1),
        "innerR": round(wheel.width * 0.388, 1),
        "outerR": round(wheel.width * 0.445, 1),
    }

    # 2. Pointer (690x138 -> scale to 120x24)
    ptr_raw = clean_alpha(Image.open(PTR_PATH), min_a=25)
    ps = 120.0 / ptr_raw.width
    ptr = resize_im(ptr_raw, int(round(ptr_raw.width * ps)), int(round(ptr_raw.height * ps)))
    # Pivot is at the center of the circular hub on the left (radius ~ h/2)
    ptr_meta = {
        "pivotX": round(ptr.height * 0.50, 1),
        "pivotY": round(ptr.height * 0.50, 1),
    }

    # 3. 4 Colored Fists (left to right: red, yellow, green, blue)
    fists = extract_cols(Image.open(FISTS_PATH), thresh=25, min_gap=8)
    assert len(fists) == 4, f"Expected 4 fists, got {len(fists)}"
    fist_names = ["fist_red", "fist_yellow", "fist_green", "fist_blue"]
    fist_entries = []
    for name, f_im in zip(fist_names, fists):
        fs = 64.0 / max(f_im.width, f_im.height)
        f_r = resize_im(f_im, max(1, int(round(f_im.width * fs))), max(1, int(round(f_im.height * fs))))
        fist_entries.append((name, f_r, {}))

    # 4. 4 Colored Zone Rectangles (top to bottom: red, yellow, green, blue)
    bars = extract_rows(Image.open(BARS_PATH), thresh=25, min_gap=8)
    assert len(bars) == 4, f"Expected 4 zone bars, got {len(bars)}"
    bar_names = ["zone_red", "zone_yellow", "zone_green", "zone_blue"]
    bar_entries = []
    for name, b_im in zip(bar_names, bars):
        bs = 64.0 / b_im.width
        b_r = resize_im(b_im, 64, max(1, int(round(b_im.height * bs))))
        bar_entries.append((name, b_r, {}))

    entries = [("wheel", wheel, wheel_meta), ("pointer", ptr, ptr_meta)] + fist_entries + bar_entries
    atlas, frames_meta = pack(entries, atlas_w=512, pad=4)
    atlas.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "atlas": "assets/fx/clash_fx.png",
        "atlasWidth": atlas.width,
        "atlasHeight": atlas.height,
        "frames": frames_meta,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    # Diagnostic preview showing wheel + ring guides + pointer
    os.makedirs(SCRATCH, exist_ok=True)
    prev = Image.new("RGBA", (320, 320), (15, 23, 42, 255))
    ox, oy = (320 - wheel.width) // 2, (320 - wheel.height) // 2
    prev.paste(wheel, (ox, oy), wheel)
    draw = ImageDraw.Draw(prev)
    cx, cy = ox + wheel_meta["cx"], oy + wheel_meta["cy"]
    for r, col in [(wheel_meta["innerR"], (56, 189, 248, 255)), (wheel_meta["outerR"], (250, 204, 21, 255))]:
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=1)
    prev.paste(ptr, (int(cx - ptr_meta["pivotX"]), int(cy - ptr_meta["pivotY"])), ptr)
    prev.save(os.path.join(SCRATCH, "clash_fx_preview.png"))
    print(f"Built {OUT_PNG}: {atlas.size} ({len(entries)} items, {os.path.getsize(OUT_PNG)} bytes)")


if __name__ == "__main__":
    build()
