#!/usr/bin/env python3
"""Build the 3 PERNAS sprite atlas (assets/sprites/trespernas.png + .json) and
portrait (assets/portraits/trespernas.png) from the uploaded transparent sheets.

Sheets are split into frames with connected-component grouping (stray pixels are
dropped) and each frame is assigned to a column slot by its horizontal centre."""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "trespernas.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "trespernas.json")
OUT_PORTRAIT = os.path.join(ROOT, "assets", "portraits", "trespernas.png")
UP_DIR = os.environ.get("TP_UPLOADS") or glob.glob("/home/antigravity/upload/2a342e79-*")[0]
PREVIEW = os.environ.get("TP_PREVIEW", "/tmp/w/trespernas_preview.png")

# name -> (file, [(y0, y1), ...] row bands, columns)
SHEETS = {
    "hitdash": ("Pixel_art_fighting_game_sprite_86659ad7.png", [(0, 288), (288, 568), (568, 847), (847, 1125)], 6),
    "winko": ("Pixel_art_fighting_game_sprites_122ad2e1.png", [(0, 560), (600, 1125)], 6),
    "sp2super": ("Pixel_art_fighting_sprite_sheet_2129324f.png", [(0, 560), (560, 1125)], 6),
    "move": ("Pixel_art_fighting_sprite_sheet_756ec749.png", [(0, 285), (285, 565), (565, 850), (850, 1125)], 6),
    "punch": ("Pixel_art_fighting_sprite_sheet_9ba5b7ee.png", [(0, 565), (565, 1125)], 6),
    "kick": ("Character_sprite_sheet_attack_an…_0dbcaa7b.png", [(0, 541)], 6),
    "sp1": ("Character_sprite_sheet_attack_an…_0dbcaa7b2.png", [(0, 584)], 6),
    "retreat": ("RETREAT:Pixel_art_fighting_game_sprite_86659ad7.png", [(0, 1125)], 6),
}

# Head-to-feet pixel height of the neutral stance in each source sheet -> 88 px in atlas
REF_H = {
    "hitdash": 262, "winko": 440, "sp2super": 405, "move": 262, "punch": 465, "kick": 375, "sp1": 370, "retreat": 262,
}
TARGET_H = 88.0


def extract_row(img: Image.Image, band, cols, min_area=250):
    a = np.array(img)
    y0, y1 = band
    sub = a[y0:y1]
    alpha = sub[..., 3] > 20
    lab, n = ndimage.label(ndimage.binary_dilation(alpha, iterations=3))
    slot_w = img.width / cols
    groups = {}
    for i in range(1, n + 1):
        m = (lab == i) & alpha
        if m.sum() < min_area:
            continue
        xs = np.where(m.any(axis=0))[0]
        slot = min(cols - 1, int(((xs.min() + xs.max()) / 2) // slot_w))
        groups.setdefault(slot, []).append(i)
    frames = []
    for slot in range(cols):
        ids = groups.get(slot, [])
        assert ids, f"empty slot {slot} in band {band}"
        keep = np.isin(lab, ids) & alpha
        ys, xs = np.where(keep)
        crop = sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
        crop[..., 3] = np.where(keep[ys.min():ys.max() + 1, xs.min():xs.max() + 1], crop[..., 3], 0)
        frames.append(Image.fromarray(crop))
    return frames


def scale_sprite(cell, scale):
    nw = max(1, int(round(cell.width * scale)))
    nh = max(1, int(round(cell.height * scale)))
    r = cell.resize((nw, nh), Image.Resampling.LANCZOS)
    p = r.load()
    for y in range(nh):
        for x in range(nw):
            if p[x, y][3] < 24:
                p[x, y] = (0, 0, 0, 0)
    bb = r.getbbox()
    return r.crop(bb) if bb else r


def compute_anchor(img, mode):
    w, h = img.size
    if mode == "center":
        return round(w / 2.0, 1), h
    p = img.load()
    xs = []
    for y in range(max(0, int(h * 0.85)), h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if a >= 120 and (r + g + b) / 3.0 < 115:
                xs.append(x)
    if not xs:
        for y in range(max(0, int(h * 0.82)), h):
            for x in range(w):
                if p[x, y][3] >= 60:
                    xs.append(x)
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        return round(max(w * 0.18, min(w * 0.80, mid)), 1), h
    return round(w / 2.0, 1), h


def pack_atlas(entries, atlas_w=1024, pad=4):
    x = y = pad
    shelf = 0
    place = []
    for key, img, mode in entries:
        if x + img.width + pad > atlas_w:
            x = pad
            y += shelf + pad
            shelf = 0
        place.append((key, img, mode, x, y))
        x += img.width + pad
        shelf = max(shelf, img.height)
    atlas = Image.new("RGBA", (atlas_w, y + shelf + pad), (0, 0, 0, 0))
    meta = {}
    for key, img, mode, px, py in place:
        atlas.paste(img, (px, py))
        ax, ay = compute_anchor(img, mode)
        meta[key] = {"x": px, "y": py, "w": img.width, "h": img.height, "ax": ax, "ay": ay}
    return atlas, meta


def make_preview(entries):
    cols, cw, ch = 8, 150, 130
    rows = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows * ch), (17, 24, 39, 255))
    d = ImageDraw.Draw(cv)
    for i, (key, img, mode) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        ax, ay = compute_anchor(img, mode)
        gy, cx = by + ch - 14, bx + cw // 2
        cv.paste(img, (int(round(cx - ax)), int(round(gy - ay))), img)
        d.line([(cx - 6, gy), (cx + 6, gy)], fill=(34, 211, 238, 255), width=2)
        d.text((bx + 4, by + 3), key, fill=(226, 232, 240, 255))
    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    cv.save(PREVIEW)


def build_portrait():
    src = Image.open(os.path.join(UP_DIR, "Pixel_art_character_selection_sheet_eb588082.jpg")).convert("RGB")
    crop = src.crop((190, 90, 790, 690))
    out = crop.resize((160, 160), Image.Resampling.LANCZOS)
    out.save(OUT_PORTRAIT, optimize=True)


def build():
    build_portrait()
    rows = {}
    for name, (fn, bands, cols) in SHEETS.items():
        if fn.startswith("RETREAT:"):
            fn = fn[8:]
            path = os.environ.get("TP_RETREAT") or glob.glob("/home/antigravity/upload/8154b31a-*/" + fn)[0]
        else:
            path = os.path.join(UP_DIR, fn)
        img = Image.open(path).convert("RGBA")
        rows[name] = [extract_row(img, b, cols) for b in bands]
        print(name, [len(r) for r in rows[name]])

    entries = []

    def add(prefix, sheet, row, mode, frames=None):
        s = TARGET_H / REF_H[sheet]
        cells = rows[sheet][row]
        for i, c in enumerate(cells):
            if frames is not None and i not in frames:
                continue
            entries.append((f"{prefix}_{i}", scale_sprite(c, s), mode))

    add("hit", "hitdash", 0, "shoes")
    add("dash", "hitdash", 2, "center")
    add("jkick", "hitdash", 3, "center")
    add("win", "winko", 0, "shoes")
    add("ko", "winko", 1, "center")
    add("sp2", "sp2super", 0, "shoes")
    add("super", "sp2super", 1, "shoes")
    add("idle", "move", 0, "shoes")
    add("walk", "move", 1, "shoes")
    add("retreat", "retreat", 0, "shoes")
    add("jump", "move", 2, "center")
    add("crouch", "move", 3, "center")
    add("light", "punch", 0, "shoes")
    add("heavy", "punch", 1, "shoes")
    add("kick", "kick", 0, "shoes")
    add("sp1", "sp1", 0, "shoes")

    # Projectile art cropped from the move frames
    def crop_ball(sheet, row, idx, x_min_frac, y_max_frac=1.0):
        c = rows[sheet][row][idx]
        c = c.crop((int(c.width * x_min_frac), 0, c.width, int(c.height * y_max_frac)))
        bb = c.getbbox()
        return c.crop(bb) if bb else c

    ball = crop_ball("sp1", 0, 4, 0.72)
    fire = crop_ball("sp2super", 1, 5, 0.58, 0.55)
    entries.append(("ball", scale_sprite(ball, 1.6 * TARGET_H / REF_H["sp1"]), "center"))
    entries.append(("fireball", scale_sprite(fire, TARGET_H / REF_H["sp2super"]), "center"))

    atlas, meta = pack_atlas(entries)
    atlas.save(OUT_PNG, optimize=True)

    def fr(prefix, idxs):
        return [f"{prefix}_{i}" for i in idxs]

    anims = {
        "idle": {"frames": fr("idle", range(6)), "fps": 7, "loop": True},
        "walk": {"frames": fr("walk", range(6)), "fps": 9, "loop": True},
        "retreat": {"frames": fr("retreat", range(6)), "fps": 8, "loop": True},
        "dash": {"frames": fr("dash", range(6)), "fps": 13, "loop": True},
        "crouch": {"frames": fr("crouch", range(6)), "fps": 14, "loop": False},
        "jump": {"frames": fr("jump", range(6)), "fps": 10, "loop": False},
        "light": {"frames": fr("light", range(6)), "fps": 18, "loop": False},
        "heavy": {"frames": fr("heavy", range(6)), "fps": 13, "loop": False},
        "kick": {"frames": fr("kick", range(6)), "fps": 13, "loop": False},
        "jump_kick": {"frames": fr("jkick", [1, 2, 3, 4]), "fps": 10, "loop": False},
        "special1": {"frames": fr("sp1", range(6)), "fps": 12, "loop": False},
        "special2": {"frames": fr("sp2", range(6)), "fps": 14, "loop": False},
        "super": {"frames": fr("super", [0, 1, 2, 3, 4, 5, 5]), "fps": 9, "loop": False},
        "throw": {"frames": fr("heavy", range(6)), "fps": 13, "loop": False},
        "hit": {"frames": fr("hit", [0, 1]), "fps": 9, "loop": False},
        "ko": {"frames": fr("ko", range(6)), "fps": 9, "loop": False},
        "win": {"frames": fr("win", range(6)), "fps": 7, "loop": True},
        "projectile": {"frames": ["ball"], "fps": 8, "loop": True},
        "super_proj": {"frames": ["fireball"], "fps": 8, "loop": True},
    }
    manifest = {
        "id": "trespernas",
        "atlas": "assets/sprites/trespernas.png",
        "atlasWidth": atlas.width,
        "atlasHeight": atlas.height,
        "frames": meta,
        "animations": anims,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)
    make_preview(entries)
    print(f"Built {OUT_PNG}: {atlas.size}, {len(entries)} frames")


if __name__ == "__main__":
    build()
