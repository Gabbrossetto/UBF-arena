#!/usr/bin/env python3
"""Rebuild assets/sprites/ratmaster.png and assets/sprites/ratmaster.json from
the five transparent RGBA sprite sheets for Danilo (O Domador de Ratos)."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "ratmaster.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "ratmaster.json")

UP_DIR = "/home/antigravity/upload/70dc966c-7369-42e1-844c-3931abb92ccf"
SHEET_ATK = os.path.join(UP_DIR, "Pixel_art_character_sprite_sheet_8ca3586b.png")
SHEET_MOVE = os.path.join(UP_DIR, "Pixel_art_character_sprite_sheet_ea34da1f.png")
SHEET_IDLE_KO = os.path.join(UP_DIR, "Pixel_art_character_sprite_sheet_cb242ad8.png")
SHEET_SUPER = os.path.join(UP_DIR, "Pixel_art_sprite_sheet_animation_a832f0b5.png")
SHEET_WIN = os.path.join(UP_DIR, "Character_celebrating_victory_wi\u2026_e6534bb8.png")

SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"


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


def extract_rows_by_alpha(
    im: Image.Image,
    alpha_thresh: int = 20,
    min_gap_y: int = 3,
    min_gap_x: int = 6,
    x_min: int = 0,
) -> list[list[Image.Image]]:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    row_has = [any(px[x, y][3] > alpha_thresh for x in range(x_min, w)) for y in range(h)]
    rows = find_runs(row_has, min_gap=min_gap_y)
    result: list[list[Image.Image]] = []
    for y0, y1 in rows:
        col_has = [any(px[x, y][3] > alpha_thresh for y in range(y0, y1)) for x in range(x_min, w)]
        cols = find_runs(col_has, min_gap=min_gap_x)
        row_imgs: list[Image.Image] = []
        for x0, x1 in cols:
            ax0, ax1 = x0 + x_min, x1 + x_min
            ys = [y for y in range(y0, y1) if any(px[x, y][3] > alpha_thresh for x in range(ax0, ax1))]
            if not ys:
                continue
            ty0, ty1 = ys[0], ys[-1] + 1
            crop = rgba.crop((ax0, ty0, ax1, ty1))
            row_imgs.append(clean_alpha(crop, min_a=18))
        if row_imgs:
            result.append(row_imgs)
    return result


def keep_largest_component(cell: Image.Image) -> Image.Image:
    out = cell.copy()
    w, h = out.size
    p = out.load()
    vis = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            if not vis[y * w + x] and p[x, y][3] > 0:
                q = deque([(x, y)])
                vis[y * w + x] = 1
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and not vis[ny * w + nx] and p[nx, ny][3] > 0:
                                vis[ny * w + nx] = 1
                                q.append((nx, ny))
                comps.append(pts)
    if len(comps) > 1:
        comps.sort(key=len, reverse=True)
        for other in comps[1:]:
            for cx, cy in other:
                p[cx, cy] = (0, 0, 0, 0)
    return out


def fix_head_proportion(
    cell: Image.Image,
    neck_frac: float = 0.31,
    head_scale: float = 0.80,
    body_scale: float = 1.06,
) -> Image.Image:
    """Proportionally shrink an oversized head/neck region while slightly lengthening the body."""
    bbox = cell.getbbox()
    raw = cell.crop(bbox) if bbox else cell
    w, h = raw.size
    ny = max(2, min(h - 2, int(round(h * neck_frac))))
    top = raw.crop((0, 0, w, ny))
    bot = raw.crop((0, ny, w, h))

    tw = max(1, int(round(top.width * head_scale)))
    th = max(1, int(round(top.height * head_scale)))
    bw = max(1, int(round(bot.width * body_scale)))
    bh = max(1, int(round(bot.height * body_scale)))
    top_r = top.resize((tw, th), Image.Resampling.LANCZOS)
    bot_r = bot.resize((bw, bh), Image.Resampling.LANCZOS)

    px_t = top_r.load()
    px_b = bot_r.load()
    xs_t = [x for x in range(tw) if px_t[x, th - 1][3] > 40]
    xs_b = [x for x in range(bw) if px_b[x, 0][3] > 40]
    cx_t = (min(xs_t) + max(xs_t)) / 2.0 if xs_t else tw / 2.0
    cx_b = (min(xs_b) + max(xs_b)) / 2.0 if xs_b else bw / 2.0
    dx = int(round(cx_b - cx_t))

    cw = max(bw, tw + abs(dx) + 4)
    ox_b = max(0, -dx)
    ox_t = ox_b + dx
    canvas = Image.new("RGBA", (cw, th + bh), (0, 0, 0, 0))
    canvas.paste(bot_r, (ox_b, th), bot_r)
    canvas.paste(top_r, (ox_t, 0), top_r)
    out_bbox = canvas.getbbox()
    return canvas.crop(out_bbox) if out_bbox else canvas


def scale_sprite(cell: Image.Image, scale: float, crop_tight: bool = True) -> Image.Image:
    if crop_tight:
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
    if bbox:
        resized = resized.crop(bbox)
    return resized


def compute_anchor(img: Image.Image, mode: str) -> tuple[float, int]:
    w, h = img.size
    ay = h
    if mode == "center":
        return round(w / 2.0, 1), ay

    p = img.load()
    if mode == "head":
        y_end = max(1, int(h * 0.25))
        xs = [x for y in range(y_end) for x in range(w) if p[x, y][3] >= 60]
        if xs:
            mid = (min(xs) + max(xs) + 1) / 2.0
            return round(max(w * 0.25, min(w * 0.75, mid)), 1), ay
        return round(w / 2.0, 1), ay

    # Grounded foot-stance anchor from bottom 20% opaque pixels
    y_start = max(0, int(h * 0.80))
    xs = [x for y in range(y_start, h) for x in range(w) if p[x, y][3] >= 60]
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        return round(max(w * 0.25, min(w * 0.75, mid)), 1), ay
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


def make_preview(entries: list[tuple[str, Image.Image, str]], out_path: str, zoom: int = 1, cols: int = 6):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    cell_w = 140 * zoom
    cell_h = 120 * zoom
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
        show_img = img.resize((img.width * zoom, img.height * zoom), Image.Resampling.NEAREST) if zoom > 1 else img
        ground_y = by + cell_h - 14 * zoom
        center_x = bx + cell_w // 2
        px = int(round(center_x - ax * zoom))
        py = int(round(ground_y - ay * zoom))
        canvas.paste(show_img, (px, py), show_img)
        draw.line([(center_x - 6, ground_y), (center_x + 6, ground_y)], fill=(34, 211, 238, 255), width=2)
        draw.line([(center_x, ground_y - 6), (center_x, ground_y + 2)], fill=(34, 211, 238, 255), width=2)
        draw.text((bx + 4, by + 3), key, fill=(226, 232, 240, 255))
    canvas.save(out_path)


def build():
    im_atk = Image.open(SHEET_ATK).convert("RGBA")
    im_move = Image.open(SHEET_MOVE).convert("RGBA")
    im_idle_ko = Image.open(SHEET_IDLE_KO).convert("RGBA")
    im_super = Image.open(SHEET_SUPER).convert("RGBA")
    im_win = Image.open(SHEET_WIN).convert("RGBA")

    entries: list[tuple[str, Image.Image, str]] = []

    # 1. Idle, KO, Special1 (Rato Teleguiado cast), Projectile (Rato Teleguiado)
    rows_ik = extract_rows_by_alpha(im_idle_ko)
    assert len(rows_ik) == 4, f"Expected 4 rows in SHEET_IDLE_KO, got {len(rows_ik)}"
    s_ik = 83.0 / 125.0
    for ci, raw in enumerate(rows_ik[0]):
        fixed = fix_head_proportion(raw, neck_frac=0.31, head_scale=0.80, body_scale=1.06)
        entries.append((f"idle_{ci}", scale_sprite(fixed, s_ik), "feet"))
    for ci, raw in enumerate(rows_ik[1]):
        entries.append((f"ko_{ci}", scale_sprite(raw, s_ik), "center"))
    for ci, raw in enumerate(rows_ik[2]):
        cleaned = keep_largest_component(raw) if ci == 4 else raw
        fixed = fix_head_proportion(cleaned, neck_frac=0.30, head_scale=0.82, body_scale=1.05)
        entries.append((f"sp1_{ci}", scale_sprite(fixed, s_ik), "feet"))
    for ci, raw in enumerate(rows_ik[3]):
        entries.append((f"projectile_{ci}", scale_sprite(raw, 0.50), "center"))

    # 2. Movement sheet (skip left text column x < 115): Row 0 walk, Row 1 dash, Row 3 jump
    rows_mv = extract_rows_by_alpha(im_move, x_min=115)
    assert len(rows_mv) == 4, f"Expected 4 rows in SHEET_MOVE, got {len(rows_mv)}"
    s_mv = 83.0 / 128.0
    for ci, raw in enumerate(rows_mv[0]):
        entries.append((f"walk_{ci}", scale_sprite(raw, s_mv), "feet"))

    # Dash: first 3 forward-facing dash frames (col 1 & 2 split cleanly at x=399)
    dash_windows = [(128, 256), (264, 399), (399, 562)]
    for ci, (x0, x1) in enumerate(dash_windows):
        crop = clean_alpha(im_move.crop((x0, 159, x1, 282)), min_a=18)
        entries.append((f"dash_{ci}", scale_sprite(crop, s_mv), "head"))

    for ci, raw in enumerate(rows_mv[3]):
        entries.append((f"jump_{ci}", scale_sprite(raw, s_mv), "center"))

    # 3. Attacks sheet: Row 0 light, Row 1 kick (Rabada), Row 2 special2 (Gancho), Row 3 heavy (Ratada)
    rows_atk = extract_rows_by_alpha(im_atk)
    assert len(rows_atk) == 4, f"Expected 4 rows in SHEET_ATK, got {len(rows_atk)}"
    s_atk = 83.0 / 129.0
    atk_map = [
        (0, "light", "feet"),
        (1, "kick", "feet"),
        (2, "sp2", "center"),
        (3, "heavy", "feet"),
    ]
    for ri, prefix, amode in atk_map:
        for ci, raw in enumerate(rows_atk[ri]):
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, s_atk), amode))

    # 4. Super & Throw & Crouch sheet
    rows_sup = extract_rows_by_alpha(im_super)
    assert len(rows_sup) == 4, f"Expected 4 rows in SHEET_SUPER, got {len(rows_sup)}"
    s_sup = 83.0 / 124.0
    for ci, raw in enumerate(rows_sup[0]):
        entries.append((f"super_proj_{ci}", scale_sprite(raw, 0.95), "center"))
    for ci in range(3):
        fixed = fix_head_proportion(rows_sup[1][ci], neck_frac=0.30, head_scale=0.86, body_scale=1.04)
        entries.append((f"super_{ci}", scale_sprite(fixed, s_sup), "feet"))
    for ci, raw in enumerate(rows_sup[2]):
        fixed = fix_head_proportion(raw, neck_frac=0.30, head_scale=0.86, body_scale=1.04)
        entries.append((f"throw_{ci}", scale_sprite(fixed, s_sup), "feet"))
    for ci, raw in enumerate(rows_sup[3]):
        entries.append((f"crouch_{ci}", scale_sprite(raw, s_sup), "feet"))

    # 5. Victory sheet
    rows_win = extract_rows_by_alpha(im_win)
    assert len(rows_win) == 1, f"Expected 1 row in SHEET_WIN, got {len(rows_win)}"
    s_win = 84.0 / 366.0
    for ci, raw in enumerate(rows_win[0]):
        entries.append((f"win_{ci}", scale_sprite(raw, s_win), "feet"))

    atlas_img, frames_meta = pack_atlas(entries, atlas_w=1024, pad=4)
    atlas_img.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "id": "ratmaster",
        "atlas": "assets/sprites/ratmaster.png",
        "atlasWidth": atlas_img.width,
        "atlasHeight": atlas_img.height,
        "frames": frames_meta,
        "animations": {
            "idle":       {"frames": [f"idle_{i}" for i in range(6)], "fps": 8, "loop": True},
            "crouch":     {"frames": [f"crouch_{i}" for i in range(6)], "fps": 14, "loop": False},
            "walk":       {"frames": [f"walk_{i}" for i in range(6)], "fps": 10, "loop": True},
            "retreat":    {"frames": [f"walk_{i}" for i in range(5, -1, -1)], "fps": 9, "loop": True},
            "dash":       {"frames": ["dash_0", "dash_1", "dash_2"], "fps": 12, "loop": True},
            "jump":       {"frames": [f"jump_{i}" for i in range(6)], "fps": 11, "loop": False},
            "light":      {"frames": [f"light_{i}" for i in range(6)], "fps": 16, "loop": False},
            "heavy":      {"frames": [f"heavy_{i}" for i in range(6)], "fps": 13, "loop": False},
            "kick":       {"frames": [f"kick_{i}" for i in range(6)], "fps": 14, "loop": False},
            "jump_kick":  {"frames": ["kick_1", "kick_2", "kick_3", "kick_4"], "fps": 13, "loop": False},
            "special1":   {"frames": [f"sp1_{i}" for i in range(6)], "fps": 12, "loop": False},
            "projectile": {"frames": [f"projectile_{i}" for i in range(1, 6)], "fps": 12, "loop": True},
            "special2":   {"frames": [f"sp2_{i}" for i in range(6)], "fps": 12, "loop": False},
            "super":      {"frames": ["super_0", "super_1", "super_2"], "fps": 8, "loop": False},
            "super_proj": {"frames": [f"super_proj_{i}" for i in range(6)], "fps": 10, "loop": True},
            "throw":      {"frames": [f"throw_{i}" for i in range(6)], "fps": 12, "loop": False},
            "hit":        {"frames": ["ko_0", "ko_1"], "fps": 9, "loop": False},
            "ko":         {"frames": [f"ko_{i}" for i in range(6)], "fps": 8, "loop": False},
            "win":        {"frames": [f"win_{i}" for i in range(6)], "fps": 6, "loop": True},
        },
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    make_preview(entries, os.path.join(SCRATCH, "ratmaster_preview.png"), zoom=1, cols=6)
    print(f"Built {OUT_PNG}: {atlas_img.size} ({len(entries)} frames, {os.path.getsize(OUT_PNG)} bytes)")


if __name__ == "__main__":
    build()
