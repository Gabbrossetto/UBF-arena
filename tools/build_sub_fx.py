#!/usr/bin/env python3
"""Build assets/fx/sub_fx.png and assets/fx/sub_fx.json for the Substitution Escape
mechanic: 6-frame smoke puff animation + extensible pool of 26 random decoy sprites."""
import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "fx", "sub_fx.png")
OUT_JSON = os.path.join(ROOT, "assets", "fx", "sub_fx.json")
UP_DIR = "/home/antigravity/upload/492c93d9-702b-40d2-9faf-949c23b8aee4"
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"

SMOKE_PATH = os.path.join(UP_DIR, "714239181_1797354460208940.png")
ROSTER_SCARED_PATH = os.path.join(UP_DIR, "563750323_1797354521878976.png")
KADU_SCARED_PATH = os.path.join(UP_DIR, "675800446_1797354900698214.png")
LOG_PATH = os.path.join(UP_DIR, "671162345_1797354977191842.png")
ITEMS_GRID_PATH = os.path.join(UP_DIR, "714239181_1797354909385521.png")


def clean_alpha(im: Image.Image, min_a: int = 18) -> Image.Image:
    out = im.convert("RGBA").copy()
    w, h = out.size
    p = out.load()
    for y in range(h):
        for x in range(w):
            if p[x, y][3] < min_a:
                p[x, y] = (0, 0, 0, 0)
    return out


def find_runs(arr: list[bool], min_gap: int = 8) -> list[list[int]]:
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


def extract_row_sprites(im: Image.Image, min_gap: int = 10, min_w: int = 20) -> list[Image.Image]:
    w, h = im.size
    px = im.load()
    has_x = [any(px[x, y][3] > 18 for y in range(h)) for x in range(w)]
    cols = [r for r in find_runs(has_x, min_gap=min_gap) if (r[1] - r[0]) >= min_w]
    out = []
    for x0, x1 in cols:
        crop = im.crop((x0, 0, x1, h))
        bb = crop.getbbox()
        if bb:
            out.append(crop.crop(bb))
    return out


def extract_grid_sprites(im: Image.Image, expected_rows: int, min_gap_y: int = 8, min_gap_x: int = 10) -> list[Image.Image]:
    w, h = im.size
    px = im.load()
    has_y = [any(px[x, y][3] > 18 for x in range(w)) for y in range(h)]
    rows = find_runs(has_y, min_gap=min_gap_y)
    assert len(rows) == expected_rows, f"Expected {expected_rows} rows, got {len(rows)}: {rows}"
    out = []
    for y0, y1 in rows:
        row_im = im.crop((0, y0, w, y1))
        out.extend(extract_row_sprites(row_im, min_gap=min_gap_x))
    return out


def fit_box(im: Image.Image, max_w: int, max_h: int) -> Image.Image:
    s = min(max_w / max(1, im.width), max_h / max(1, im.height))
    nw = max(1, int(round(im.width * s)))
    nh = max(1, int(round(im.height * s)))
    return im.resize((nw, nh), Image.Resampling.LANCZOS)


def pack_atlas(items: list[tuple[str, Image.Image]], atlas_w: int = 1024, pad: int = 4):
    sorted_items = sorted(items, key=lambda it: (-it[1].height, it[0]))
    x, y, shelf_h = pad, pad, 0
    placements = []
    for key, img in sorted_items:
        fw, fh = img.size
        if x + fw + pad > atlas_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        placements.append((key, img, x, y))
        x += fw + pad
        if fh > shelf_h:
            shelf_h = fh
    atlas_h = y + shelf_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    meta = {}
    for key, img, px, py in placements:
        atlas.paste(img, (px, py))
        meta[key] = {"x": px, "y": py, "w": img.width, "h": img.height}
    return atlas, meta


def build():
    items = []

    # 1. 6-frame smoke puff animation (split evenly into 6 cells so the faint 6th frame is preserved!)
    smoke_sheet = clean_alpha(Image.open(SMOKE_PATH), min_a=12)
    sw, sh = smoke_sheet.size
    cell_w = sw / 6.0
    smoke_keys = []
    for i in range(6):
        cell = smoke_sheet.crop((int(round(i * cell_w)), 0, int(round((i + 1) * cell_w)), sh))
        bb = cell.getbbox()
        crop = cell.crop(bb) if bb else cell
        scaled = fit_box(crop, 118, 118)
        k = f"smoke_{i}"
        items.append((k, scaled))
        smoke_keys.append(k)

    # 2. Gather all decoys (extensible list!)
    raw_decoys = []

    # 6 scared crouching roster characters
    roster_im = clean_alpha(Image.open(ROSTER_SCARED_PATH), min_a=20)
    roster_decoys = extract_row_sprites(roster_im, min_gap=10, min_w=30)
    assert len(roster_decoys) == 6, f"Expected 6 roster decoys, got {len(roster_decoys)}"
    raw_decoys.extend(roster_decoys)

    # 1 scared crouching straw-hat character
    kadu_im = clean_alpha(Image.open(KADU_SCARED_PATH), min_a=20)
    kadu_bb = kadu_im.getbbox()
    raw_decoys.append(kadu_im.crop(kadu_bb))

    # 1 classic substitution wooden log with shurikens
    log_im = clean_alpha(Image.open(LOG_PATH), min_a=20)
    log_bb = log_im.getbbox()
    raw_decoys.append(log_im.crop(log_bb))

    # 18 hilarious items & characters (3 rows x 6 cols)
    grid_im = clean_alpha(Image.open(ITEMS_GRID_PATH), min_a=20)
    grid_decoys = extract_grid_sprites(grid_im, expected_rows=3, min_gap_y=8, min_gap_x=10)
    assert len(grid_decoys) == 18, f"Expected 18 grid decoys, got {len(grid_decoys)}"
    raw_decoys.extend(grid_decoys)

    decoy_keys = []
    for idx, d_im in enumerate(raw_decoys):
        scaled = fit_box(d_im, 88, 86)
        k = f"decoy_{idx}"
        items.append((k, scaled))
        decoy_keys.append(k)

    atlas, frames_meta = pack_atlas(items, atlas_w=1024, pad=4)
    atlas.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "atlas": "assets/fx/sub_fx.png",
        "atlasWidth": atlas.width,
        "atlasHeight": atlas.height,
        "smokeFrames": smoke_keys,
        "hudIcon": "smoke_2",
        "decoys": decoy_keys,
        "frames": frames_meta,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    # Diagnostic contact sheet in scratch
    os.makedirs(SCRATCH, exist_ok=True)
    prev = Image.new("RGBA", (860, 480), (15, 23, 42, 255))
    draw = ImageDraw.Draw(prev)
    draw.text((8, 4), f"Smoke ({len(smoke_keys)}) + Decoys ({len(decoy_keys)})", fill=(250, 204, 21, 255))
    for i, k in enumerate(smoke_keys):
        fm = frames_meta[k]
        crop = atlas.crop((fm["x"], fm["y"], fm["x"] + fm["w"], fm["y"] + fm["h"]))
        prev.paste(crop, (12 + i * 138, 24), crop)
    for i, k in enumerate(decoy_keys):
        fm = frames_meta[k]
        crop = atlas.crop((fm["x"], fm["y"], fm["x"] + fm["w"], fm["y"] + fm["h"]))
        col = i % 9
        row = i // 9
        prev.paste(crop, (12 + col * 94, 160 + row * 104), crop)
    prev.save(os.path.join(SCRATCH, "sub_fx_preview.png"))
    print(f"Built {OUT_PNG}: {atlas.size} ({len(smoke_keys)} smoke + {len(decoy_keys)} decoys, {os.path.getsize(OUT_PNG)} bytes)")


if __name__ == "__main__":
    build()
