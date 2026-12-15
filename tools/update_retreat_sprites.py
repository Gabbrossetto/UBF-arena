#!/usr/bin/env python3
"""Update retreat (backward guard) animations in existing atlases for
stinky, ratmaster, jobson, kazan, and longneck while preserving all other frames."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UP_DIR = "/home/antigravity/upload/288190c3-ce83-4ec1-a812-fbf95673b179"
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"

SPECS = [
    {
        "id": "stinky",
        "sheet": os.path.join(UP_DIR, "886935391_1797336727404187.png"),
        "target_h": 77.0,
        "x_min": 0,
        "y_min": 0,
        "flip_cols": {0, 1, 2, 3, 4, 5},  # sheet faces left -> flip all to face right
        "fps": 9,
    },
    {
        "id": "ratmaster",
        "sheet": os.path.join(UP_DIR, "627933143_1797336987096615.png"),
        "target_h": 82.0,
        "x_min": 100,  # skip "BACKWARD GUARD" text on left
        "y_min": 0,
        "flip_cols": set(),
        "use_components": True,
        "fps": 9,
    },
    {
        "id": "jobson",
        "sheet": os.path.join(UP_DIR, "441536311_1797336981632262.png"),
        "target_h": 77.0,
        "x_min": 0,
        "y_min": 0,
        "flip_cols": {0, 1, 2},  # cols 0..2 face left, cols 3..5 face right -> unify facing right
        "fps": 9,
    },
    {
        "id": "kazan",
        "sheet": os.path.join(UP_DIR, "257026494_1797336985378697.png"),
        "target_h": 88.0,
        "x_min": 0,
        "y_min": 0,
        "flip_cols": set(),
        "fps": 8,
    },
    {
        "id": "longneck",
        "sheet": os.path.join(UP_DIR, "509769590_1797336983353896.png"),
        "target_h": 83.0,
        "x_min": 0,
        "y_min": 80,  # skip "WALKING BACKWARD (DEFENSIVE GUARD)" header at top
        "flip_cols": set(),
        "fps": 10,
    },
]


def clean_alpha(im: Image.Image, min_a: int = 18) -> Image.Image:
    out = im.convert("RGBA").copy()
    w, h = out.size
    p = out.load()
    for y in range(h):
        for x in range(w):
            if p[x, y][3] < min_a:
                p[x, y] = (0, 0, 0, 0)
    return out


def find_runs(arr: list[bool], min_gap: int) -> list[list[int]]:
    runs: list[list[int]] = []
    start = None
    for i, v in enumerate(arr):
        if v and start is None:
            start = i
        elif not v and start is not None:
            runs.append([start, i])
            start = None
    if start is not None:
        runs.append([start, len(arr)])
    merged: list[list[int]] = []
    for r in runs:
        if merged and r[0] - merged[-1][1] <= min_gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return merged


def extract_single_row(im: Image.Image, x_min: int = 0, y_min: int = 0) -> list[Image.Image]:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    col_has = [any(px[x, y][3] > 20 for y in range(y_min, h)) for x in range(x_min, w)]
    cols = find_runs(col_has, min_gap=6)
    frames: list[Image.Image] = []
    for x0, x1 in cols:
        ax0, ax1 = x0 + x_min, x1 + x_min
        ys = [y for y in range(y_min, h) if any(px[x, y][3] > 20 for x in range(ax0, ax1))]
        if not ys:
            continue
        crop = rgba.crop((ax0, ys[0], ax1, ys[-1] + 1))
        frames.append(clean_alpha(crop, min_a=18))
    return frames


def extract_by_components(im: Image.Image, x_min: int = 0, y_min: int = 0, min_pixels: int = 500) -> list[Image.Image]:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    vis = bytearray(w * h)
    comps = []
    for y in range(y_min, h):
        for x in range(x_min, w):
            if not vis[y * w + x] and px[x, y][3] > 20:
                q = deque([(x, y)])
                vis[y * w + x] = 1
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if x_min <= nx < w and y_min <= ny < h and not vis[ny * w + nx] and px[nx, ny][3] > 20:
                                vis[ny * w + nx] = 1
                                q.append((nx, ny))
                if len(pts) >= min_pixels:
                    xs = [p[0] for p in pts]
                    ys = [p[1] for p in pts]
                    comps.append((min(xs), min(ys), max(xs) + 1, max(ys) + 1, pts))
    comps.sort(key=lambda c: c[0])
    frames: list[Image.Image] = []
    for x0, y0, x1, y1, pts in comps:
        out = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
        op = out.load()
        for cx, cy in pts:
            op[cx - x0, cy - y0] = px[cx, cy]
        frames.append(clean_alpha(out, min_a=18))
    return frames


def scale_sprite(cell: Image.Image, scale: float) -> Image.Image:
    bbox = cell.getbbox()
    if bbox:
        cell = cell.crop(bbox)
    nw = max(1, int(round(cell.width * scale)))
    nh = max(1, int(round(cell.height * scale)))
    resized = cell.resize((nw, nh), Image.Resampling.LANCZOS)
    p = resized.load()
    for y in range(nh):
        for x in range(nw):
            if p[x, y][3] < 24:
                p[x, y] = (0, 0, 0, 0)
    bbox = resized.getbbox()
    return resized.crop(bbox) if bbox else resized


def compute_feet_anchor(img: Image.Image) -> tuple[float, int]:
    w, h = img.size
    p = img.load()
    y_start = max(0, int(h * 0.80))
    xs = [x for y in range(y_start, h) for x in range(w) if p[x, y][3] >= 60]
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        return round(max(w * 0.22, min(w * 0.78, mid)), 1), h
    return round(w / 2.0, 1), h


def pack_atlas(items: list[tuple[str, Image.Image, float, int]], atlas_w: int = 1024, pad: int = 4):
    x = pad
    y = pad
    shelf_h = 0
    placements = []
    for key, img, ax, ay in items:
        fw, fh = img.size
        if x + fw + pad > atlas_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        placements.append((key, img, x, y, ax, ay))
        x += fw + pad
        if fh > shelf_h:
            shelf_h = fh
    atlas_h = y + shelf_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames_meta = {}
    for key, img, px, py, ax, ay in placements:
        atlas.paste(img, (px, py))
        frames_meta[key] = {
            "x": px,
            "y": py,
            "w": img.width,
            "h": img.height,
            "ax": ax,
            "ay": ay,
        }
    return atlas, frames_meta


def update_one(spec: dict):
    cid = spec["id"]
    png_path = os.path.join(ROOT, "assets", "sprites", f"{cid}.png")
    json_path = os.path.join(ROOT, "assets", "sprites", f"{cid}.json")

    orig_atlas = Image.open(png_path).convert("RGBA")
    with open(json_path) as f:
        data = json.load(f)

    # Extract new retreat frames
    sheet = Image.open(spec["sheet"]).convert("RGBA")
    if spec.get("use_components"):
        raw_frames = extract_by_components(sheet, x_min=spec["x_min"], y_min=spec["y_min"])
    else:
        raw_frames = extract_single_row(sheet, x_min=spec["x_min"], y_min=spec["y_min"])
    assert len(raw_frames) == 6, f"{cid}: expected 6 retreat frames, got {len(raw_frames)}"

    # Uniform scale across the 6 frames using median raw height -> target_h
    heights = sorted(im.height for im in raw_frames)
    ref_h = heights[len(heights) // 2]
    scale = spec["target_h"] / float(ref_h)

    new_retreats: list[tuple[str, Image.Image, float, int]] = []
    for ci, raw in enumerate(raw_frames):
        if ci in spec["flip_cols"]:
            raw = raw.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        img = scale_sprite(raw, scale)
        ax, ay = compute_feet_anchor(img)
        new_retreats.append((f"retreat_{ci}", img, ax, ay))

    # Preserve all existing frames except old retreat_* frames
    items: list[tuple[str, Image.Image, float, int]] = []
    for k, fr in data["frames"].items():
        if k.startswith("retreat_"):
            continue
        crop = orig_atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
        items.append((k, crop, fr["ax"], fr["ay"]))
    items.extend(new_retreats)

    atlas_img, frames_meta = pack_atlas(items, atlas_w=1024, pad=4)
    atlas_img.save(png_path, format="PNG", optimize=True)

    data["atlasWidth"] = atlas_img.width
    data["atlasHeight"] = atlas_img.height
    data["frames"] = frames_meta
    data["animations"]["retreat"] = {
        "frames": [f"retreat_{i}" for i in range(6)],
        "fps": spec["fps"],
        "loop": True,
    }
    with open(json_path, "w") as f:
        json.dump(data, f, indent=2)

    print(f"Updated {cid:10s}: {atlas_img.size} ({len(items)} frames), retreat_0={frames_meta['retreat_0']['w']}x{frames_meta['retreat_0']['h']}")
    return cid, data, atlas_img


def make_combined_preview(results):
    os.makedirs(SCRATCH, exist_ok=True)
    zoom = 2
    cw, ch = 88 * zoom, 106 * zoom
    cols = 7  # idle_0 + retreat_0..5
    rows = len(results)
    canvas = Image.new("RGBA", (cols * cw, rows * ch), (17, 24, 39, 255))
    draw = ImageDraw.Draw(canvas)
    for ri, (cid, data, atlas) in enumerate(results):
        idle_fk = data["animations"]["idle"]["frames"][0]
        keys = [idle_fk] + [f"retreat_{i}" for i in range(6)]
        for ci, fk in enumerate(keys):
            fr = data["frames"][fk]
            crop = atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
            z = crop.resize((fr["w"] * zoom, fr["h"] * zoom), Image.Resampling.NEAREST)
            bx = ci * cw
            by = ri * ch
            draw.rectangle([bx, by, bx + cw - 1, by + ch - 1], outline=(51, 65, 85, 255))
            ground_y = by + ch - 10 * zoom
            center_x = bx + cw // 2
            canvas.paste(z, (int(round(center_x - fr["ax"] * zoom)), int(round(ground_y - fr["ay"] * zoom))), z)
            draw.line([(center_x - 6, ground_y), (center_x + 6, ground_y)], fill=(34, 211, 238, 255), width=2)
            draw.text((bx + 4, by + 3), f"{cid}:{fk}", fill=(226, 232, 240, 255))
    out_path = os.path.join(SCRATCH, "retreat_all_preview.png")
    canvas.save(out_path)
    print(f"Saved preview: {out_path}")


def main():
    results = [update_one(spec) for spec in SPECS]
    make_combined_preview(results)


if __name__ == "__main__":
    main()
