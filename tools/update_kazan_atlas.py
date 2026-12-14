#!/usr/bin/env python3
"""Rebuild Kazan-sama's sprite atlas (assets/sprites/kazan.png + .json) and
portrait (assets/portraits/kazan.png) from the 5 newly uploaded transparent sheets
and portrait artwork while keeping all moves/stats in src/roster.js intact."""
import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "kazan.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "kazan.json")
OUT_PORTRAIT = os.path.join(ROOT, "assets", "portraits", "kazan.png")

SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e54cb034-04b1-44cf-874c-552f73c976d5/scratch"
UP_DIR = "/home/antigravity/upload/c82c1dd7-5760-489a-9062-16f4a030c7d6"

PORTRAIT_SRC = os.path.join(UP_DIR, "388011930_1797253950075469.jpg")
SHEET_IDLE = os.path.join(UP_DIR, "208688506_1797254634864235.png")
SHEET_WALK = os.path.join(UP_DIR, "464932521_1797254631658002.png")
SHEET_KO = os.path.join(UP_DIR, "846713844_1797254633212179.png")
SHEET_ATK = os.path.join(UP_DIR, "780920436_1797254636612360.png")


def segment_sheet_rows(img: Image.Image, expected_cols: list[int], alpha_thresh: int = 20):
    """Segment transparent RGBA sprite sheet into rows and columns via alpha projection."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    ap = rgba.getchannel("A").load()

    y_occ = [any(ap[x, y] > alpha_thresh for x in range(w)) for y in range(h)]
    rows = []
    in_r = False
    start = 0
    for y, occ in enumerate(y_occ):
        if occ and not in_r:
            start = y
            in_r = True
        elif not occ and in_r:
            rows.append((start, y))
            in_r = False
    if in_r:
        rows.append((start, h))

    assert len(rows) == len(expected_cols), f"Expected {len(expected_cols)} rows, found {len(rows)}: {rows}"

    out_rows = []
    for ri, (y0, y1) in enumerate(rows):
        x_occ = [any(ap[x, y] > alpha_thresh for y in range(y0, y1)) for x in range(w)]
        cols = []
        in_c = False
        xs = 0
        for x, occ in enumerate(x_occ):
            if occ and not in_c:
                xs = x
                in_c = True
            elif not occ and in_c:
                cols.append((xs, x))
                in_c = False
        if in_c:
            cols.append((xs, w))

        assert len(cols) == expected_cols[ri], (
            f"Row {ri}: expected {expected_cols[ri]} cols, found {len(cols)}: {cols}"
        )
        out_rows.append((y0, y1, [rgba.crop((cx0, y0, cx1, y1)) for cx0, cx1 in cols]))

    return out_rows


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
            r, g, b, a = p[x, y]
            if a < 24:
                p[x, y] = (0, 0, 0, 0)
    bbox = resized.getbbox()
    if bbox:
        resized = resized.crop(bbox)
    return resized


def compute_anchor(img: Image.Image, mode: str) -> tuple[float, int]:
    w, h = img.size
    ay = h
    if mode == "center":
        return round(w / 2.0, 1), ay

    p = img.load()
    y_start = max(0, int(h * 0.85))
    xs = []
    for y in range(y_start, h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if a >= 120 and (r + g + b) / 3.0 < 115:
                xs.append(x)

    if not xs:
        y_fb = max(0, int(h * 0.82))
        for y in range(y_fb, h):
            for x in range(w):
                if p[x, y][3] >= 60:
                    xs.append(x)

    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        clamped = max(w * 0.18, min(w * 0.80, mid))
        return round(clamped, 1), ay
    return round(w / 2.0, 1), ay


def pack_atlas(entries: list[tuple[str, Image.Image, str]], atlas_w: int = 1024, pad: int = 4):
    x = pad
    y = pad
    shelf_h = 0
    placements = []
    for key, img, _ in entries:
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
    frames_meta = {}
    for (key, img, px, py), (_, _, anchor_mode) in zip(placements, entries):
        atlas.paste(img, (px, py))
        ax, ay = compute_anchor(img, anchor_mode)
        frames_meta[key] = {
            "x": px,
            "y": py,
            "w": img.width,
            "h": img.height,
            "ax": ax,
            "ay": ay,
        }
    return atlas, frames_meta


def make_preview(entries: list[tuple[str, Image.Image, str]], out_path: str):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    cols = 7
    cell_w = 148
    cell_h = 128
    rows = (len(entries) + cols - 1) // cols
    canvas = Image.new("RGBA", (cols * cell_w, rows * cell_h), (17, 24, 39, 255))
    draw = ImageDraw.Draw(canvas)
    for idx, (key, img, anchor_mode) in enumerate(entries):
        c = idx % cols
        r = idx // cols
        bx = c * cell_w
        by = r * cell_h
        draw.rectangle([bx, by, bx + cell_w - 1, by + cell_h - 1], outline=(51, 65, 85, 255))
        ax, ay = compute_anchor(img, anchor_mode)
        ground_y = by + cell_h - 14
        center_x = bx + cell_w // 2
        px = int(round(center_x - ax))
        py = int(round(ground_y - ay))
        canvas.paste(img, (px, py), img)
        draw.line([(center_x - 6, ground_y), (center_x + 6, ground_y)], fill=(34, 211, 238, 255), width=2)
        draw.line([(center_x, ground_y - 6), (center_x, ground_y + 2)], fill=(34, 211, 238, 255), width=2)
        draw.text((bx + 4, by + 3), key, fill=(226, 232, 240, 255))
    canvas.save(out_path)


def build_portrait():
    src = Image.open(PORTRAIT_SRC).convert("RGB")
    crop = src.crop((224, 16, 776, 568))
    out = crop.resize((160, 160), Image.Resampling.LANCZOS)
    out.save(OUT_PORTRAIT, format="PNG", optimize=True)
    print(f"Built {OUT_PORTRAIT}: {out.size} ({os.path.getsize(OUT_PORTRAIT)} bytes)")


def build():
    build_portrait()

    idle_rows = segment_sheet_rows(Image.open(SHEET_IDLE), [6, 6, 6, 7])
    walk_rows = segment_sheet_rows(Image.open(SHEET_WALK), [6, 6, 6, 6])
    ko_rows = segment_sheet_rows(Image.open(SHEET_KO), [6, 6, 7])
    atk_rows = segment_sheet_rows(Image.open(SHEET_ATK), [6, 6, 6, 7])

    entries: list[tuple[str, Image.Image, str]] = []

    def add_row(cells, prefix, scale, anchor_mode, erase_sp1_3_shadow=False):
        for ci, raw in enumerate(cells):
            cell = raw.copy()
            if erase_sp1_3_shadow and ci == 3:
                p = cell.load()
                cw, ch = cell.size
                for y in range(min(94, ch), ch):
                    for x in range(cw):
                        p[x, y] = (0, 0, 0, 0)
            entries.append((f"{prefix}_{ci}", scale_sprite(cell, scale), anchor_mode))

    # sheet_idle: idle, jump, crouch, win
    add_row(idle_rows[0][2], "idle", 88.0 / 107.0, "shoes")
    add_row(idle_rows[1][2], "jump", 88.0 / 107.0, "center")
    add_row(idle_rows[2][2], "crouch", 88.0 / 105.0, "shoes")
    add_row(idle_rows[3][2], "win", 88.0 / 105.0, "center")

    # sheet_walk: throw, (skip row 1), walk, dash
    add_row(walk_rows[0][2], "throw", 88.0 / 112.0, "shoes")
    add_row(walk_rows[2][2], "walk", 88.0 / 81.0, "center")
    add_row(walk_rows[3][2], "dash", 88.0 / 80.0, "center")

    # sheet_ko: retreat, super, ko
    add_row(ko_rows[0][2], "retreat", 88.0 / 121.0, "shoes")
    add_row(ko_rows[1][2], "super", 88.0 / 121.0, "center")
    add_row(ko_rows[2][2], "ko", 88.0 / 116.0, "center")

    # sheet_atk: light, heavy, kick, sp1
    add_row(atk_rows[0][2], "light", 88.0 / 106.0, "shoes")
    add_row(atk_rows[1][2], "heavy", 88.0 / 107.0, "shoes")
    add_row(atk_rows[2][2], "kick", 88.0 / 108.0, "shoes")
    add_row(atk_rows[3][2], "sp1", 88.0 / 106.0, "center", erase_sp1_3_shadow=True)

    atlas_img, frames_meta = pack_atlas(entries, atlas_w=1024, pad=4)
    atlas_img.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "id": "kazan",
        "atlas": "assets/sprites/kazan.png",
        "atlasWidth": atlas_img.width,
        "atlasHeight": atlas_img.height,
        "frames": frames_meta,
        "animations": {
            "idle":      {"frames": ["idle_0", "idle_1", "idle_2", "idle_3", "idle_4", "idle_5"], "fps": 7, "loop": True},
            "walk":      {"frames": ["walk_0", "walk_1", "walk_2", "walk_3", "walk_4", "walk_5"], "fps": 9, "loop": True},
            "retreat":   {"frames": ["retreat_0", "retreat_1", "retreat_2", "retreat_3", "retreat_4", "retreat_5"], "fps": 8, "loop": True},
            "dash":      {"frames": ["dash_0", "dash_1", "dash_2", "dash_3", "dash_4", "dash_5"], "fps": 13, "loop": True},
            "crouch":    {"frames": ["crouch_0", "crouch_1", "crouch_2", "crouch_3"], "fps": 11, "loop": False},
            "jump":      {"frames": ["jump_0", "jump_1", "jump_2", "jump_3", "jump_4", "jump_5"], "fps": 10, "loop": False},
            "light":     {"frames": ["light_0", "light_1", "light_2", "light_3", "light_4", "light_5"], "fps": 18, "loop": False},
            "heavy":     {"frames": ["heavy_0", "heavy_1", "heavy_2", "heavy_3", "heavy_4", "heavy_5"], "fps": 13, "loop": False},
            "kick":      {"frames": ["kick_0", "kick_1", "kick_2", "kick_3", "kick_4", "kick_5"], "fps": 13, "loop": False},
            "jump_kick": {"frames": ["jump_1", "super_2", "super_2", "jump_4"], "fps": 10, "loop": False},
            "special1":  {"frames": ["sp1_0", "sp1_1", "sp1_2", "sp1_3", "sp1_4", "sp1_2", "sp1_3", "sp1_4", "sp1_2", "sp1_3", "sp1_4", "sp1_5", "sp1_6"], "fps": 16, "loop": False},
            "special2":  {"frames": ["jump_0", "jump_1", "jump_2", "kick_2", "kick_3", "kick_4"], "fps": 10, "loop": False},
            "super":     {"frames": ["super_0", "super_1", "super_2", "super_2", "super_3", "super_4", "super_4", "super_5"], "fps": 9, "loop": False},
            "throw":     {"frames": ["throw_0", "throw_1", "throw_2", "throw_3", "throw_4", "throw_5"], "fps": 13, "loop": False},
            "hit":       {"frames": ["ko_0", "ko_1"], "fps": 9, "loop": False},
            "ko":        {"frames": ["ko_0", "ko_1", "ko_2", "ko_3", "ko_4", "ko_5", "ko_6"], "fps": 9, "loop": False},
            "win":       {"frames": ["win_0", "win_1", "win_2", "win_3", "win_4", "win_5", "win_6"], "fps": 7, "loop": True},
        },
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    make_preview(entries, os.path.join(SCRATCH, "kazan_preview.png"))
    print(f"Built {OUT_PNG}: {atlas_img.size} ({len(entries)} frames, {os.path.getsize(OUT_PNG)} bytes)")


if __name__ == "__main__":
    build()
