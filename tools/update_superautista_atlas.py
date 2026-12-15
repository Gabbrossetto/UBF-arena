#!/usr/bin/env python3
"""Rebuild assets/sprites/superautista.png, assets/sprites/superautista.json,
and assets/portraits/superautista.png from the 5 uploaded sprite sheets + portrait."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "superautista.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "superautista.json")
OUT_PORTRAIT = os.path.join(ROOT, "assets", "portraits", "superautista.png")
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"

UP_MAIN = "/home/antigravity/upload/80915bcf-cf78-4983-a9e3-18ad434326e7"
UP_UP = "/home/antigravity/upload/7ea64d34-c49d-4a71-ac22-0b85ea3c972e"

S1_MOVE = os.path.join(UP_MAIN, "Pixel_art_character_sprite_sheet_6a03df09.png_b199e126.png")
S2_ATK = os.path.join(UP_MAIN, "Pixel_art_character_sprite_sheet_7978a279.png_0f6b47a8.png")
S3_SPEC = os.path.join(UP_MAIN, "Pixel_art_sprite_sheet_animation_174e6852.png_060ba5f0.png")
S4_BASE = os.path.join(UP_MAIN, "Pixel_art_character_sprite_sheet_65af4dd0.png_1d1035e4.png")
S5_UPPER = os.path.join(UP_UP, "Pixel_character_performing_upper…_448a09a8.png")
PORTRAIT_SRC = os.path.join(UP_MAIN, "adicione_ao_fundo_dessa_imagem_00c2c343.jpg")

TARGET_STAND_H = 85.0


def clean_alpha(im: Image.Image, min_a: int = 24) -> Image.Image:
    out = im.convert("RGBA").copy()
    w, h = out.size
    p = out.load()
    for y in range(h):
        for x in range(w):
            if p[x, y][3] < min_a:
                p[x, y] = (0, 0, 0, 0)
    return out


def remove_small_left_labels(im: Image.Image, max_x: int = 58, max_area: int = 260) -> Image.Image:
    """Remove small disconnected text-label components on the far-left margin."""
    out = im.copy()
    w, h = out.size
    p = out.load()
    visited = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(min(w, max_x + 12)):
            if visited[y][x] or p[x, y][3] == 0:
                continue
            q = deque([(x, y)])
            visited[y][x] = True
            comp = []
            max_cx = x
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                if cx > max_cx:
                    max_cx = cx
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and p[nx, ny][3] > 0:
                        visited[ny][nx] = True
                        q.append((nx, ny))
            if max_cx <= max_x and len(comp) <= max_area:
                for cx, cy in comp:
                    p[cx, cy] = (0, 0, 0, 0)
    return out


def strip_ground_shadow(im: Image.Image, bottom_band_frac: float = 0.14) -> Image.Image:
    """Strip flat dark navy/charcoal elliptical ground shadows under feet while preserving flip-flops."""
    out = im.copy()
    w, h = out.size
    p = out.load()
    y_start = max(0, int(h * (1.0 - bottom_band_frac)))
    # Identify dark purple/navy shadow pixels in bottom band: low brightness, slightly blueish/neutral
    # Remove only pixels that are part of a horizontal dark band below/around feet
    for y in range(y_start, h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if a == 0:
                continue
            # Typical flat shadow color on these sheets is around rgb(24..46, 24..44, 38..62)
            if r <= 48 and g <= 46 and b <= 68 and (b - r) >= 4:
                p[x, y] = (0, 0, 0, 0)
    bb = out.getbbox()
    return out.crop(bb) if bb else out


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


def split_row_into_6(row_im: Image.Image) -> list[Image.Image]:
    """Split a 1024px-wide row into 6 character frames using column density valleys."""
    w, h = row_im.size
    px = row_im.load()
    col_counts = [sum(1 for y in range(h) if px[x, y][3] > 24) for x in range(w)]

    # Find 5 cut x-positions near the 5 boundaries between 6 equal cells
    cuts = [0]
    cell_w = w / 6.0
    for k in range(1, 6):
        approx = int(round(k * cell_w))
        lo = max(cuts[-1] + 24, approx - 36)
        hi = min(w - 24, approx + 36)
        # Prefer exact zero-density columns closest to approx; else minimum count
        best_x = approx
        best_score = (10**9, 10**9)
        for x in range(lo, hi + 1):
            score = (col_counts[x], abs(x - approx))
            if score < best_score:
                best_score = score
                best_x = x
        cuts.append(best_x)
    cuts.append(w)

    frames = []
    for i in range(6):
        cell = row_im.crop((cuts[i], 0, cuts[i + 1], h))
        bb = cell.getbbox()
        frames.append(cell.crop(bb) if bb else cell)
    return frames


def extract_rows_6(sheet_path: str, expected_rows: int, strip_labels: bool = False) -> list[list[Image.Image]]:
    im = clean_alpha(Image.open(sheet_path), min_a=24)
    if strip_labels:
        im = remove_small_left_labels(im, max_x=58, max_area=260)
    w, h = im.size
    px = im.load()
    row_has = [any(px[x, y][3] > 24 for x in range(w)) for y in range(h)]
    r_runs = find_runs(row_has, min_gap=8)
    assert len(r_runs) == expected_rows, f"{sheet_path}: expected {expected_rows} rows, got {len(r_runs)}: {r_runs}"
    out = []
    for y0, y1 in r_runs:
        row_im = im.crop((0, y0, w, y1))
        out.append(split_row_into_6(row_im))
    return out


def compute_foot_anchor_x(im: Image.Image) -> float:
    """Compute horizontal center of mass of the bottom 18% (feet) so attacks/weapons don't shift body anchor."""
    w, h = im.size
    px = im.load()
    y0 = max(0, int(h * 0.82))
    xs = []
    for y in range(y0, h):
        for x in range(w):
            if px[x, y][3] > 40:
                xs.append(x)
    if not xs:
        return round(w * 0.5, 1)
    # Trim extreme outliers if a weapon touches the bottom
    xs.sort()
    lo = xs[int(len(xs) * 0.08)]
    hi = xs[int(len(xs) * 0.92)]
    return round((lo + hi) * 0.5, 1)


def scale_frame(im: Image.Image, scale: float) -> Image.Image:
    nw = max(1, int(round(im.width * scale)))
    nh = max(1, int(round(im.height * scale)))
    return im.resize((nw, nh), Image.Resampling.LANCZOS)


def extract_lanyard_projectile(frame_im: Image.Image) -> Image.Image:
    """Extract the floating lanyard boomerang on the right side of special1 frame 4."""
    w, h = frame_im.size
    px = frame_im.load()
    visited = [[False] * w for _ in range(h)]
    comps = []
    for y in range(h):
        for x in range(w):
            if visited[y][x] or px[x, y][3] <= 24:
                continue
            q = deque([(x, y)])
            visited[y][x] = True
            pts = []
            while q:
                cx, cy = q.popleft()
                pts.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny][3] > 24:
                        visited[ny][nx] = True
                        q.append((nx, ny))
            if len(pts) >= 40:
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                comps.append((max(xs), len(pts), min(xs), min(ys), max(xs) + 1, max(ys) + 1, pts))
    # Sort by rightmost x; the flying lanyard is a separate rightmost component!
    comps.sort(key=lambda c: c[0], reverse=True)
    if len(comps) >= 2:
        _, _, x0, y0, x1, y1, pts = comps[0]
        proj = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
        p_out = proj.load()
        for cx, cy in pts:
            p_out[cx - x0, cy - y0] = px[cx, cy]
        return proj
    # Fallback: crop right 38% upper half
    crop = frame_im.crop((int(w * 0.62), 0, w, int(h * 0.62)))
    bb = crop.getbbox()
    return crop.crop(bb) if bb else crop


def pack_atlas(items: list[tuple[str, Image.Image, float, float]], atlas_w: int = 1024, pad: int = 4):
    # Sort tallest first for compact shelf packing
    sorted_items = sorted(items, key=lambda it: (-it[1].height, it[0]))
    x, y, shelf_h = pad, pad, 0
    placements = []
    for key, img, ax, ay in sorted_items:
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
            "ax": round(ax, 1),
            "ay": round(ay, 1),
        }
    return atlas, frames_meta


def build():
    # Extract all rows from the 5 sheets
    s1 = extract_rows_6(S1_MOVE, 4, strip_labels=False)
    s2 = extract_rows_6(S2_ATK, 3, strip_labels=False)
    s3 = extract_rows_6(S3_SPEC, 3, strip_labels=True)
    s4 = extract_rows_6(S4_BASE, 4, strip_labels=True)
    s5 = extract_rows_6(S5_UPPER, 1, strip_labels=False)

    # Strip ground shadow on S4 (idle, kick, special1) and S5 (uppercut)
    s4[0] = [strip_ground_shadow(f, 0.14) for f in s4[0]]
    s4[2] = [strip_ground_shadow(f, 0.14) for f in s4[2]]
    s4[3] = [strip_ground_shadow(f, 0.14) for f in s4[3]]
    s5[0] = [strip_ground_shadow(f, 0.14) for f in s5[0]]

    # Compute per-sheet standing scale factors so body proportions match 100% across all sheets!
    # S1: standing reference is row 1 (retreat) frame 0 & row 0 (walk)
    s1_ref_h = sum(f.height for f in s1[1]) / len(s1[1])
    s1_scale = TARGET_STAND_H / s1_ref_h

    # S2: standing reference is row 1 (light punch) frame 0 & 5
    s2_ref_h = (s2[1][0].height + s2[1][5].height) * 0.5
    s2_scale = TARGET_STAND_H / s2_ref_h

    # S3: standing reference is row 0 (win) average height (note: super_5 has huge head, so use s3 row 0 / super_0..4!)
    s3_ref_h = (s3[0][0].height + s3[0][1].height + s3[1][2].height + s3[1][3].height) / 4.0
    s3_scale = TARGET_STAND_H / s3_ref_h

    # S4: standing reference is row 0 (idle) average height
    s4_ref_h = sum(f.height for f in s4[0]) / len(s4[0])
    s4_scale = TARGET_STAND_H / s4_ref_h

    # S5: standing reference is frame 0 (before jumping up for uppercut!)
    s5_ref_h = s5[0][0].height
    s5_scale = TARGET_STAND_H / s5_ref_h

    print(
        f"Sheet scales -> S1:{s1_scale:.3f} S2:{s2_scale:.3f} S3:{s3_scale:.3f} S4:{s4_scale:.3f} S5:{s5_scale:.3f}"
    )

    items = []

    def add_row(prefix: str, frames: list[Image.Image], scale: float, center_anchor: bool = False):
        keys = []
        for i, f in enumerate(frames):
            sf = scale_frame(f, scale)
            ax = round(sf.width * 0.5, 1) if center_anchor else compute_foot_anchor_x(sf)
            ay = float(sf.height)
            key = f"{prefix}_{i}"
            items.append((key, sf, ax, ay))
            keys.append(key)
        return keys

    walk_keys = add_row("walk", s1[0], s1_scale)
    retreat_keys = add_row("retreat", s1[1], s1_scale)
    dash_keys = add_row("dash", s1[2], s1_scale)
    crouch_keys = add_row("crouch", s1[3], s1_scale)

    jump_keys = add_row("jump", s2[0], s2_scale, center_anchor=True)
    light_keys = add_row("light", s2[1], s2_scale)
    heavy_keys = add_row("heavy", s2[2], s2_scale)

    win_keys = add_row("win", s3[0], s3_scale)
    super_keys = add_row("super", s3[1], s3_scale)
    throw_keys = add_row("throw", s3[2], s3_scale)

    idle_keys = add_row("idle", s4[0], s4_scale)
    ko_keys = add_row("ko", s4[1], s4_scale, center_anchor=True)
    kick_keys = add_row("kick", s4[2], s4_scale)
    sp1_keys = add_row("sp1", s4[3], s4_scale)

    sp2_keys = add_row("sp2", s5[0], s5_scale)

    # Extract flying lanyard boomerang from S4 row 3 frame 4
    proj_raw = extract_lanyard_projectile(s4[3][4])
    proj_scale = 36.0 / max(proj_raw.width, proj_raw.height)
    proj_im = scale_frame(proj_raw, proj_scale)
    items.append(("lanyard_spin", proj_im, round(proj_im.width * 0.5, 1), round(proj_im.height * 0.5, 1)))

    atlas, frames_meta = pack_atlas(items, atlas_w=1024, pad=4)
    atlas.save(OUT_PNG, format="PNG", optimize=True)

    animations = {
        "idle":      {"frames": idle_keys, "fps": 6, "loop": True},
        "walk":      {"frames": walk_keys, "fps": 11, "loop": True},
        "retreat":   {"frames": retreat_keys, "fps": 10, "loop": True},
        "dash":      {"frames": dash_keys, "fps": 16, "loop": True},
        "crouch":    {"frames": crouch_keys, "fps": 12, "loop": False},
        "jump":      {"frames": jump_keys, "fps": 11, "loop": False},
        "jump_kick": {"frames": [jump_keys[2], kick_keys[2], kick_keys[3], jump_keys[4]], "fps": 12, "loop": False},
        "light":     {"frames": light_keys, "fps": 18, "loop": False},
        "heavy":     {"frames": heavy_keys, "fps": 13, "loop": False},
        "kick":      {"frames": kick_keys, "fps": 13, "loop": False},
        "special1":  {"frames": sp1_keys, "fps": 13, "loop": False},
        "projectile":{"frames": ["lanyard_spin"], "fps": 12, "loop": True},
        "special2":  {"frames": sp2_keys, "fps": 13, "loop": False},
        "super":     {"frames": [super_keys[0], super_keys[1], super_keys[2], super_keys[3], super_keys[4], super_keys[5], super_keys[5], super_keys[5]], "fps": 8, "loop": False},
        "throw":     {"frames": throw_keys, "fps": 13, "loop": False},
        "hit":       {"frames": [retreat_keys[3], retreat_keys[4]], "fps": 10, "loop": False},
        "ko":        {"frames": ko_keys, "fps": 8, "loop": False},
        "win":       {"frames": win_keys, "fps": 7, "loop": True},
    }

    manifest = {
        "id": "superautista",
        "atlas": "assets/sprites/superautista.png",
        "atlasWidth": atlas.width,
        "atlasHeight": atlas.height,
        "frames": frames_meta,
        "animations": animations,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    # Update portrait (save crisp PNG at 360px height preserving aspect ratio)
    port = Image.open(PORTRAIT_SRC).convert("RGB")
    pw, ph = port.size
    target_pw = 360
    target_ph = int(round(ph * (target_pw / pw)))
    port.resize((target_pw, target_ph), Image.Resampling.LANCZOS).save(OUT_PORTRAIT, format="PNG", optimize=True)

    # Build visual diagnostic contact sheet in scratch
    os.makedirs(SCRATCH, exist_ok=True)
    rows_prev = [
        ("idle", idle_keys),
        ("walk", walk_keys),
        ("retreat", retreat_keys),
        ("dash", dash_keys),
        ("crouch", crouch_keys),
        ("jump", jump_keys),
        ("light", light_keys),
        ("heavy", heavy_keys),
        ("kick", kick_keys),
        ("sp1", sp1_keys),
        ("sp2", sp2_keys),
        ("super", super_keys),
        ("throw", throw_keys),
        ("ko", ko_keys),
        ("win", win_keys),
        ("proj", ["lanyard_spin"]),
    ]
    cell_w, cell_h = 128, 128
    prev = Image.new("RGBA", (80 + 6 * cell_w, len(rows_prev) * cell_h), (18, 24, 38, 255))
    draw = ImageDraw.Draw(prev)
    for ri, (label, keys) in enumerate(rows_prev):
        base_y = (ri + 1) * cell_h - 14
        draw.line([(0, base_y), (prev.width, base_y)], fill=(56, 189, 248, 90), width=1)
        draw.text((8, ri * cell_h + 10), label, fill=(250, 204, 21, 255))
        for ci, k in enumerate(keys[:6]):
            fm = frames_meta[k]
            crop = atlas.crop((fm["x"], fm["y"], fm["x"] + fm["w"], fm["y"] + fm["h"]))
            cx = 80 + ci * cell_w + cell_w // 2
            px = int(round(cx - fm["ax"]))
            py = int(round(base_y - fm["ay"]))
            prev.paste(crop, (px, py), crop)
    prev.save(os.path.join(SCRATCH, "superautista_preview.png"))
    print(f"Built {OUT_PNG}: {atlas.size} ({len(items)} frames, {os.path.getsize(OUT_PNG)} bytes)")
    print(f"Updated portrait: {OUT_PORTRAIT} ({target_pw}x{target_ph})")


if __name__ == "__main__":
    build()
