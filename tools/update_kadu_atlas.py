#!/usr/bin/env python3
"""Rebuild assets/sprites/kadu.png, assets/sprites/kadu.json, and assets/portraits/kadu.png
from the 5 uploaded Kadu + Angry Wife sprite sheets and beach portrait."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "kadu.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "kadu.json")
OUT_PORTRAIT = os.path.join(ROOT, "assets", "portraits", "kadu.png")
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"

UP_MAIN = "/home/antigravity/upload/57b07582-431e-47e8-be8a-07f5328eb0b6"
UP_UPHV = "/home/antigravity/upload/e1e54017-2d1f-406d-85e9-85cd5976926a"

S1_MOVE = os.path.join(UP_MAIN, "Pixel_art_sprite_sheet_animation_9c736d15.png")
S2_COMB = os.path.join(UP_MAIN, "Pixel_art_sprite_sheet_animation_bb2594b2.png")
S3_BASE = os.path.join(UP_MAIN, "Pixel_art_character_sprite_sheet_96ab8ba6.png")
S4_KO = os.path.join(UP_MAIN, "Wife_dragging_defeated_husband_7e600af6.png")
S5_UPHV = os.path.join(UP_UPHV, "Pixel_art_character_sprite_sheet_5c8f0f7b.png")
S6_HIT = "/home/antigravity/upload/38c7769d-c678-4e67-b6d7-970117103dd0/Male_character_taking_hit_caba3f41.png"
PORTRAIT_SRC = os.path.join(UP_MAIN, "Pixel_art_fighting_character_sprite_b471fc1e.jpg")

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


def split_row_into_n(row_im: Image.Image, n: int = 6) -> list[Image.Image]:
    w, h = row_im.size
    px = row_im.load()
    col_counts = [sum(1 for y in range(h) if px[x, y][3] > 24) for x in range(w)]
    cuts = [0]
    cell_w = w / float(n)
    for k in range(1, n):
        approx = int(round(k * cell_w))
        lo = max(cuts[-1] + 24, approx - 36)
        hi = min(w - 24, approx + 36)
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
    for i in range(n):
        cell = row_im.crop((cuts[i], 0, cuts[i + 1], h))
        bb = cell.getbbox()
        frames.append(cell.crop(bb) if bb else cell)
    return frames


def extract_rows_6(sheet_path: str, expected_rows: int) -> list[list[Image.Image]]:
    im = clean_alpha(Image.open(sheet_path), min_a=24)
    w, h = im.size
    px = im.load()
    row_has = [any(px[x, y][3] > 24 for x in range(w)) for y in range(h)]
    r_runs = find_runs(row_has, min_gap=8)
    assert len(r_runs) == expected_rows, f"{sheet_path}: expected {expected_rows} rows, got {len(r_runs)}"
    return [split_row_into_n(im.crop((0, y0, w, y1)), 6) for y0, y1 in r_runs]


def scale_frame(im: Image.Image, scale: float) -> Image.Image:
    nw = max(1, int(round(im.width * scale)))
    nh = max(1, int(round(im.height * scale)))
    return im.resize((nw, nh), Image.Resampling.LANCZOS)


def compute_kadu_anchor_x(im: Image.Image, mode: str = "front") -> float:
    """Anchor x on Kadu's own feet so the standard medium hurtbox sits strictly on Kadu!
    mode='front': Kadu is on the right half of the pair (idle, walk, retreat, dash, crouch, jump, sp1, sp2, heavy, slap).
    mode='back':  Kadu is on the left half while wife kicks in front (kick).
    mode='center': center of sprite (super, win, ko).
    """
    w, h = im.size
    if mode == "center":
        return round(w * 0.50, 1)
    px = im.load()
    y0 = max(0, int(h * 0.80))
    xs = [x for y in range(y0, h) for x in range(w) if px[x, y][3] > 40]
    if not xs:
        return round(w * (0.68 if mode == "front" else 0.32), 1)
    xs.sort()
    if mode == "front":
        # Take the rightmost 48% of foot pixels (Kadu's two feet in front of his wife)
        sub = xs[int(len(xs) * 0.52):]
        return round((sub[0] + sub[-1]) * 0.5, 1) if sub else round(w * 0.68, 1)
    else:
        # Take the leftmost 45% of foot pixels (Kadu standing behind wife during her kick)
        sub = xs[:max(1, int(len(xs) * 0.45))]
        return round((sub[0] + sub[-1]) * 0.5, 1) if sub else round(w * 0.32, 1)


def extract_curse_projectile(cell_im: Image.Image) -> Image.Image:
    """Extract the '@#$%!' curse bubble from the left side of S3 row 2 col 5."""
    w, h = cell_im.size
    px = cell_im.load()
    # Split col 5 into its 2 separate sub-sprites (curse bubble on left, star burst on right)
    has_x = [any(px[x, y][3] > 24 for y in range(h)) for x in range(w)]
    runs = find_runs(has_x, min_gap=4)
    if len(runs) >= 1:
        x0, x1 = runs[0]
        crop = cell_im.crop((x0, 0, x1, h))
        bb = crop.getbbox()
        return crop.crop(bb) if bb else crop
    return cell_im


def strip_floating_right_bubble(frame_im: Image.Image) -> Image.Image:
    """Strip the detached curse projectile bubble floating to the right of Kadu in special1 frames 2-4
    so the engine's actual fading projectile doesn't double up with a baked-in sprite bubble."""
    out = frame_im.copy()
    w, h = out.size
    px = out.load()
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
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            comps.append((len(pts), min(xs), max(xs), max(ys), pts))
    # Largest component is Kadu + Wife; remove smaller detached components floating in upper-right
    comps.sort(key=lambda c: c[0], reverse=True)
    if len(comps) >= 2:
        main_max_x = comps[0][2]
        for area, min_x, max_x, max_y, pts in comps[1:]:
            if min_x >= main_max_x - 10 and max_y < h * 0.72:
                for cx, cy in pts:
                    px[cx, cy] = (0, 0, 0, 0)
    bb = out.getbbox()
    return out.crop(bb) if bb else out


def pack_atlas(items: list[tuple[str, Image.Image, float, float]], atlas_w: int = 1024, pad: int = 4):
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
    s1 = extract_rows_6(S1_MOVE, 4)
    s2 = extract_rows_6(S2_COMB, 3)
    s3 = extract_rows_6(S3_BASE, 4)
    s4 = extract_rows_6(S4_KO, 2)
    s5 = extract_rows_6(S5_UPHV, 2)
    s6 = extract_rows_6(S6_HIT, 1)

    # Consistent standing height reference across all 6 sheets (TARGET_STAND_H = 85px)
    s1_scale = TARGET_STAND_H / ((s1[0][0].height + s1[1][0].height) * 0.5)
    s2_scale = TARGET_STAND_H / ((s2[0][0].height + s2[1][0].height) * 0.5)
    s3_scale = TARGET_STAND_H / ((s3[1][0].height + s3[1][4].height) * 0.5)
    s4_scale = TARGET_STAND_H / ((s4[0][3].height + s4[1][3].height) * 0.5)
    s5_scale = TARGET_STAND_H / ((s5[0][0].height + s5[1][0].height) * 0.5)
    s6_scale = TARGET_STAND_H / ((s6[0][0].height + s6[0][1].height) * 0.5)

    print(
        f"Kadu sheet scales -> S1:{s1_scale:.3f} S2:{s2_scale:.3f} S3:{s3_scale:.3f} S4:{s4_scale:.3f} S5:{s5_scale:.3f} S6:{s6_scale:.3f}"
    )

    items = []

    def add_row(prefix: str, frames: list[Image.Image], scale: float, anchor_mode: str = "front"):
        keys = []
        for i, f in enumerate(frames):
            sf = scale_frame(f, scale)
            ax = compute_kadu_anchor_x(sf, mode=anchor_mode)
            ay = float(sf.height)
            key = f"{prefix}_{i}"
            items.append((key, sf, ax, ay))
            keys.append(key)
        return keys

    # Sheet 1: walk, retreat, dash, crouch
    walk_keys = add_row("walk", s1[0], s1_scale, "front")
    retreat_keys = add_row("retreat", s1[1], s1_scale, "front")
    dash_keys = add_row("dash", s1[2], s1_scale, "front")
    crouch_keys = add_row("crouch", s1[3], s1_scale, "front")

    # Sheet 2: kick (wife kicks in front), win (hug + hearts), super (wife swings Kadu like a club!)
    kick_keys = add_row("kick", s2[0], s2_scale, "back")
    win_keys = add_row("win", s2[1], s2_scale, "center")
    super_keys = add_row("super", s2[2], s2_scale, "center")

    # Sheet 3: jump (6), idle (first 5), special1 (first 5, strip floating bubble from 1..4), light/Slap (first 5)
    jump_keys = add_row("jump", s3[0], s3_scale, "front")
    idle_keys = add_row("idle", s3[1][:5], s3_scale, "front")
    sp1_clean = [s3[2][0]] + [strip_floating_right_bubble(f) for f in s3[2][1:5]]
    sp1_keys = add_row("sp1", sp1_clean, s3_scale, "front")
    light_keys = add_row("light", s3[3][:5], s3_scale, "front")

    # Curse projectile extracted from S3 row 2 col 5
    proj_raw = extract_curse_projectile(s3[2][5])
    proj_scale = 52.0 / max(proj_raw.width, proj_raw.height)
    proj_im = scale_frame(proj_raw, proj_scale)
    items.append(("curse_proj", proj_im, round(proj_im.width * 0.5, 1), round(proj_im.height * 0.5, 1)))

    # Sheet 4: KO — use consistent right-side ear-grab + walking-right drag frames (0,1,2,9,10,11)
    # so the wife never flips back and forth from left to right!
    ko_frames = [s4[0][0], s4[0][1], s4[0][2], s4[1][3], s4[1][4], s4[1][5]]
    ko_keys = add_row("ko", ko_frames, s4_scale, "center")

    # Sheet 5: special2 (anti-air uppercut, 6 frames) + heavy (drunk high kick w/ facepalm, 6 frames)
    sp2_keys = add_row("sp2", s5[0], s5_scale, "front")
    heavy_keys = add_row("heavy", s5[1], s5_scale, "front")

    # Sheet 6: hit (6 frames taking damage while beer flies out!)
    hit_keys = add_row("hit", s6[0], s6_scale, "front")

    atlas, frames_meta = pack_atlas(items, atlas_w=1024, pad=4)
    atlas.save(OUT_PNG, format="PNG", optimize=True)

    animations = {
        "idle":      {"frames": idle_keys, "fps": 5, "loop": True},
        "walk":      {"frames": walk_keys, "fps": 11, "loop": True},
        "retreat":   {"frames": retreat_keys, "fps": 10, "loop": True},
        "dash":      {"frames": dash_keys, "fps": 16, "loop": True},
        "crouch":    {"frames": crouch_keys, "fps": 12, "loop": False},
        "jump":      {"frames": jump_keys, "fps": 10, "loop": False},
        "jump_kick": {"frames": [jump_keys[2], kick_keys[3], kick_keys[4], jump_keys[4]], "fps": 12, "loop": False},
        "light":     {"frames": light_keys, "fps": 16, "loop": False},
        "heavy":     {"frames": heavy_keys, "fps": 13, "loop": False},
        "kick":      {"frames": kick_keys, "fps": 13, "loop": False},
        "special1":  {"frames": sp1_keys, "fps": 12, "loop": False},
        "projectile":{"frames": ["curse_proj"], "fps": 10, "loop": True},
        "special2":  {"frames": sp2_keys, "fps": 13, "loop": False},
        "super":     {"frames": [super_keys[0], super_keys[1], super_keys[2], super_keys[3], super_keys[4], super_keys[3], super_keys[4], super_keys[5]], "fps": 11, "loop": False},
        "hit":       {"frames": hit_keys, "fps": 14, "loop": False},
        "ko":        {"frames": ko_keys, "fps": 8, "loop": False},
        "win":       {"frames": win_keys, "fps": 6, "loop": True},
    }

    manifest = {
        "id": "kadu",
        "atlas": "assets/sprites/kadu.png",
        "atlasWidth": atlas.width,
        "atlasHeight": atlas.height,
        "frames": frames_meta,
        "animations": animations,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    # Update beach portrait: 160x160 waist-up close-up matching rest of roster
    port = Image.open(PORTRAIT_SRC).convert("RGB")
    # Kadu stands centered around x=512, straw hat top ~y=68, waist ~y=330 -> 288x288 crop y=46..334, x=368..656
    port.crop((368, 46, 656, 334)).resize((160, 160), Image.Resampling.LANCZOS).save(OUT_PORTRAIT, format="PNG", optimize=True)

    # Diagnostic contact sheet in scratch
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
        ("hit", hit_keys),
        ("ko", ko_keys),
        ("win", win_keys),
        ("proj", ["curse_proj"]),
    ]
    cell_w, cell_h = 152, 126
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
            draw.line([(cx, ri * cell_h + 18), (cx, base_y)], fill=(239, 68, 68, 65), width=1)
            px = int(round(cx - fm["ax"]))
            py = int(round(base_y - fm["ay"]))
            prev.paste(crop, (px, py), crop)
    prev.save(os.path.join(SCRATCH, "kadu_preview.png"))
    print(f"Built {OUT_PNG}: {atlas.size} ({len(items)} frames, {os.path.getsize(OUT_PNG)} bytes)")
    print(f"Updated portrait: {OUT_PORTRAIT} (160x160)")


if __name__ == "__main__":
    build()
