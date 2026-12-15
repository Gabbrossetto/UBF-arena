#!/usr/bin/env python3
"""Rebuild assets/sprites/stinky.png and assets/sprites/stinky.json from the
four transparent RGBA sprite sheets for Pano de Pia (stinky)."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "stinky.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "stinky.json")

UP_DIR = "/home/antigravity/upload/16256edb-c0e5-4a18-9de3-02fddc317f72"
SHEET_MOVE = os.path.join(UP_DIR, "52453573_1797291950511356.png")
SHEET_JMP_ATK = os.path.join(UP_DIR, "290637303_1797291958682626.png")
SHEET_IDLE_BAT = os.path.join(UP_DIR, "917047532_1797291954674389.png")
SHEET_WIN_SUP = os.path.join(UP_DIR, "910874008_1797291944921390.png")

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


def split_largest_two_components(cell: Image.Image) -> tuple[Image.Image, Image.Image]:
    """Return (largest_component_img, second_largest_component_img) from a cell."""
    w, h = cell.size
    p = cell.load()
    vis = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            if not vis[y * w + x] and p[x, y][3] > 20:
                q = deque([(x, y)])
                vis[y * w + x] = 1
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and not vis[ny * w + nx] and p[nx, ny][3] > 20:
                                vis[ny * w + nx] = 1
                                q.append((nx, ny))
                comps.append(pts)
    comps.sort(key=len, reverse=True)

    def make_img(pts):
        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        op = out.load()
        for cx, cy in pts:
            op[cx, cy] = p[cx, cy]
        bb = out.getbbox()
        return out.crop(bb) if bb else out

    first = make_img(comps[0]) if len(comps) >= 1 else cell.copy()
    second = make_img(comps[1]) if len(comps) >= 2 else Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    return first, second


def fix_head_proportion(
    cell: Image.Image,
    neck_frac: float = 0.36,
    head_scale: float = 0.72,
    body_scale: float = 1.08,
    head_x_window: tuple[float, float] | None = None,
) -> Image.Image:
    """Proportionally shrink only the head region while keeping raised hands/props intact."""
    bbox = cell.getbbox()
    raw = cell.crop(bbox) if bbox else cell
    w, h = raw.size
    ny = max(2, min(h - 2, int(round(h * neck_frac))))

    # Separate head pixels (y < ny and within head_x_window) from body+arms+props
    hx0 = int(round(w * head_x_window[0])) if head_x_window else 0
    hx1 = int(round(w * head_x_window[1])) if head_x_window else w

    head_layer = Image.new("RGBA", (w, ny), (0, 0, 0, 0))
    body_layer = raw.copy()
    rp = raw.load()
    hp = head_layer.load()
    bp = body_layer.load()
    for y in range(ny):
        for x in range(hx0, hx1):
            if rp[x, y][3] > 0:
                hp[x, y] = rp[x, y]
                bp[x, y] = (0, 0, 0, 0)

    h_bb = head_layer.getbbox()
    if not h_bb:
        return raw
    head_crop = head_layer.crop(h_bb)
    tw = max(1, int(round(head_crop.width * head_scale)))
    th = max(1, int(round(head_crop.height * head_scale)))
    head_r = head_crop.resize((tw, th), Image.Resampling.LANCZOS)

    bw = max(1, int(round(w * body_scale)))
    bh = max(1, int(round(h * body_scale)))
    body_r = body_layer.resize((bw, bh), Image.Resampling.LANCZOS)

    # Anchor resized head centered horizontally on original head center, resting on scaled neck line
    orig_cx = (h_bb[0] + h_bb[2]) * 0.5
    target_cx = orig_cx * body_scale
    target_neck_y = ny * body_scale
    ox = int(round(target_cx - tw * 0.5))
    oy = int(round(target_neck_y - th)) + 1

    pad_top = max(0, -oy)
    pad_left = max(0, -ox)
    cw = max(bw + pad_left, ox + pad_left + tw)
    ch = max(bh + pad_top, oy + pad_top + th)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    canvas.paste(body_r, (pad_left, pad_top), body_r)
    canvas.paste(head_r, (ox + pad_left, oy + pad_top), head_r)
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
        y_end = max(1, int(h * 0.28))
        xs = [x for y in range(y_end) for x in range(w) if p[x, y][3] >= 60]
        if xs:
            mid = (min(xs) + max(xs) + 1) / 2.0
            return round(max(w * 0.20, min(w * 0.80, mid)), 1), ay
        return round(w / 2.0, 1), ay

    if mode == "body_left":
        # Anchor strictly on the fighter body on the left side (x < 50% of width)
        # so wide/tall forward FX (like super_5 lightning) never shift ax or ay!
        x_lim = max(1, min(w, 48))
        ys = [y for y in range(h) for x in range(x_lim) if p[x, y][3] >= 80]
        body_ay = (max(ys) + 1) if ys else h
        y_start = max(0, body_ay - max(1, int(body_ay * 0.16)))
        xs = [x for y in range(y_start, body_ay) for x in range(x_lim) if p[x, y][3] >= 80]
        if xs:
            mid = (min(xs) + max(xs) + 1) / 2.0
            return round(mid, 1), body_ay
        return round(x_lim / 2.0, 1), body_ay

    if mode == "feet_tight":
        # Useful when wide forward FX (lightning/cables/whip/burp) extend far to the right
        y_start = max(0, int(h * 0.84))
        xs = [x for y in range(y_start, h) for x in range(w) if p[x, y][3] >= 80]
        if xs:
            mid = (min(xs) + max(xs) + 1) / 2.0
            return round(max(w * 0.14, min(w * 0.78, mid)), 1), ay
        return round(w / 2.0, 1), ay

    # Grounded foot-stance anchor from bottom 20% opaque pixels
    y_start = max(0, int(h * 0.80))
    xs = [x for y in range(y_start, h) for x in range(w) if p[x, y][3] >= 60]
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        return round(max(w * 0.22, min(w * 0.78, mid)), 1), ay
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
    cell_w = 130 * zoom
    cell_h = 115 * zoom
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
    im_move = Image.open(SHEET_MOVE).convert("RGBA")
    im_ja = Image.open(SHEET_JMP_ATK).convert("RGBA")
    im_ib = Image.open(SHEET_IDLE_BAT).convert("RGBA")
    im_ws = Image.open(SHEET_WIN_SUP).convert("RGBA")

    entries: list[tuple[str, Image.Image, str]] = []

    # Target standing body height = 76px (matches original stinky.json with scale 2.35 -> ~179px on screen)
    # 1. Idle, KO, Heavy (Pano Envenenado), Special1 (Bateria Aérea) + Battery Projectile
    rows_ib = extract_rows_by_alpha(im_ib)
    assert len(rows_ib) == 4, f"Expected 4 rows in SHEET_IDLE_BAT, got {len(rows_ib)}"
    s_ib = 76.0 / 126.0
    for ci, raw in enumerate(rows_ib[0]):
        entries.append((f"idle_{ci}", scale_sprite(raw, s_ib), "feet"))
    for ci, raw in enumerate(rows_ib[1]):
        entries.append((f"ko_{ci}", scale_sprite(raw, s_ib), "center"))
    for ci, raw in enumerate(rows_ib[2]):
        entries.append((f"heavy_{ci}", scale_sprite(raw, s_ib), "feet_tight"))

    proj_raws = []
    for ci, raw in enumerate(rows_ib[3]):
        if ci in (3, 4):
            body, bat = split_largest_two_components(raw)
            entries.append((f"sp1_{ci}", scale_sprite(body, s_ib), "feet_tight"))
            proj_raws.append(bat)
        else:
            entries.append((f"sp1_{ci}", scale_sprite(raw, s_ib), "feet_tight"))
    for pi, bat in enumerate(proj_raws):
        entries.append((f"projectile_{pi}", scale_sprite(bat, 0.72), "center"))

    # 2. Movement sheet: Row 0 walk, Row 2 dash, Row 3 crouch
    rows_mv = extract_rows_by_alpha(im_move)
    assert len(rows_mv) == 4, f"Expected 4 rows in SHEET_MOVE, got {len(rows_mv)}"
    s_mv = 76.0 / 130.0
    for ci, raw in enumerate(rows_mv[0]):
        entries.append((f"walk_{ci}", scale_sprite(raw, s_mv), "feet"))
    for ci, raw in enumerate(rows_mv[2]):
        entries.append((f"dash_{ci}", scale_sprite(raw, s_mv), "feet"))
    for ci, raw in enumerate(rows_mv[3]):
        entries.append((f"crouch_{ci}", scale_sprite(raw, s_mv), "feet"))

    # 3. Jump (Fart Propulsion), Light Punch, Special2 (Burp Attack / Sobras do Almoço)
    rows_ja = extract_rows_by_alpha(im_ja, x_min=105)
    assert len(rows_ja) == 3, f"Expected 3 rows in SHEET_JMP_ATK, got {len(rows_ja)}"
    s_ja = 76.0 / 150.0
    # Split Row 0 jump col 2 & 3 cleanly at x=516
    jump_windows = [(110, 225), (235, 370), (372, 516), (516, 685), (700, 840), (850, 1000)]
    for ci, (x0, x1) in enumerate(jump_windows):
        crop = clean_alpha(im_ja.crop((x0, 15, x1, 212)), min_a=18)
        amode = "head" if ci in (1, 2, 3) else "feet"
        entries.append((f"jump_{ci}", scale_sprite(crop, s_ja), amode))
    for ci, raw in enumerate(rows_ja[1]):
        entries.append((f"light_{ci}", scale_sprite(raw, s_ja), "feet_tight"))
    for ci, raw in enumerate(rows_ja[2]):
        entries.append((f"sp2_{ci}", scale_sprite(raw, s_ja), "feet_tight"))

    # 4. Win (Row 0), Super (Row 1 - Vai uma chupeta?), Throw (Row 2 - cabos), Kick (Row 3 - arroto pra frente)
    rows_ws = extract_rows_by_alpha(im_ws)
    assert len(rows_ws) == 4, f"Expected 4 rows in SHEET_WIN_SUP, got {len(rows_ws)}"
    s_ws = 76.0 / 120.0
    win_specs = [
        (0.36, (0.0, 1.0)),   # win_0: arms down
        (0.36, (0.0, 0.72)),  # win_1: keep raised fist on right intact
        (0.36, (0.0, 0.68)),  # win_2: keep thumbs-up on right intact
        (0.38, (0.0, 0.62)),  # win_3: keep raised battery on right intact
        (0.36, (0.0, 1.0)),   # win_4: laughing with stink lines
        (0.42, (0.28, 0.72)), # win_5: hands on hips + keep outer green aura seamless
    ]
    for ci, raw in enumerate(rows_ws[0]):
        nf, hwin = win_specs[ci] if ci < len(win_specs) else (0.36, (0.0, 1.0))
        fixed = fix_head_proportion(raw, neck_frac=nf, head_scale=0.72, body_scale=1.08, head_x_window=hwin)
        entries.append((f"win_{ci}", scale_sprite(fixed, s_ws), "feet"))
    for ci, raw in enumerate(rows_ws[1]):
        img = scale_sprite(raw, s_ws)
        if ci in (2, 3, 4):
            # Feather the right edge of lightning arcs so they blend smoothly into the canvas beam with zero hard cut
            img = img.copy()
            iw, ih = img.size
            fade_w = min(20, max(10, iw // 5))
            px = img.load()
            for x in range(iw - fade_w, iw):
                factor = max(0.0, (iw - 1 - x) / float(fade_w))
                for y in range(ih):
                    r, g, b, a = px[x, y]
                    if a > 0:
                        px[x, y] = (r, g, b, int(round(a * factor)))
        entries.append((f"super_{ci}", img, "body_left"))
    for ci, raw in enumerate(rows_ws[2]):
        entries.append((f"throw_{ci}", scale_sprite(raw, s_ws), "body_left"))
    for ci, raw in enumerate(rows_ws[3]):
        entries.append((f"kick_{ci}", scale_sprite(raw, s_ws), "body_left"))

    atlas_img, frames_meta = pack_atlas(entries, atlas_w=1024, pad=4)
    atlas_img.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "id": "stinky",
        "atlas": "assets/sprites/stinky.png",
        "atlasWidth": atlas_img.width,
        "atlasHeight": atlas_img.height,
        "frames": frames_meta,
        "animations": {
            "idle":       {"frames": [f"idle_{i}" for i in range(6)], "fps": 8, "loop": True},
            "crouch":     {"frames": [f"crouch_{i}" for i in range(6)], "fps": 14, "loop": False},
            "walk":       {"frames": [f"walk_{i}" for i in range(6)], "fps": 10, "loop": True},
            "retreat":    {"frames": [f"walk_{i}" for i in range(5, -1, -1)], "fps": 9, "loop": True},
            "dash":       {"frames": [f"dash_{i}" for i in range(6)], "fps": 14, "loop": True},
            "jump":       {"frames": [f"jump_{i}" for i in range(6)], "fps": 10, "loop": False},
            "light":      {"frames": [f"light_{i}" for i in range(6)], "fps": 16, "loop": False},
            "heavy":      {"frames": [f"heavy_{i}" for i in range(6)], "fps": 13, "loop": False},
            "kick":       {"frames": [f"kick_{i}" for i in range(6)], "fps": 13, "loop": False},
            "jump_kick":  {"frames": ["heavy_2", "heavy_3", "heavy_4", "heavy_5"], "fps": 13, "loop": False},
            "special1":   {"frames": [f"sp1_{i}" for i in range(6)], "fps": 12, "loop": False},
            "projectile": {"frames": ["projectile_0", "projectile_1"], "fps": 10, "loop": True},
            "special2":   {"frames": [f"sp2_{i}" for i in range(6)], "fps": 12, "loop": False},
            "super":      {"frames": ["super_0", "super_1", "super_2", "super_3", "super_4", "super_2", "super_1", "super_0"], "fps": 10, "loop": False},
            "throw":      {"frames": [f"throw_{i}" for i in range(6)], "fps": 12, "loop": False},
            "hit":        {"frames": ["ko_0", "ko_1"], "fps": 9, "loop": False},
            "ko":         {"frames": [f"ko_{i}" for i in range(6)], "fps": 8, "loop": False},
            "win":        {"frames": [f"win_{i}" for i in range(6)], "fps": 6, "loop": True},
        },
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    make_preview(entries, os.path.join(SCRATCH, "stinky_preview.png"), zoom=1, cols=6)
    print(f"Built {OUT_PNG}: {atlas_img.size} ({len(entries)} frames, {os.path.getsize(OUT_PNG)} bytes)")


if __name__ == "__main__":
    build()
