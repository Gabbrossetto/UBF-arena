#!/usr/bin/env python3
"""Build the O MOTOHACKER sprite atlas (assets/sprites/motohacker.png + .json)
and temporary placeholder portrait (assets/portraits/motohacker.png) from the
uploaded transparent sprite sheets.

Pure Python + Pillow (no numpy/scipy required). Rows with touching dust clouds
are split along the minimum-alpha vertical valley inside each slot window.
"""
import glob
import json
import os

from PIL import Image, ImageDraw, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "motohacker.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "motohacker.json")
OUT_PORTRAIT = os.path.join(ROOT, "assets", "portraits", "motohacker.png")
UP_DIR = os.environ.get("MH_UPLOADS") or glob.glob("/home/antigravity/upload/6d12bb08-*")[0]
PREVIEW = os.environ.get(
    "MH_PREVIEW",
    os.path.join(ROOT, "..", "..", ".gemini", "jetski", "brain", "v1", "default",
                 "jetski_remote_agents_3p_devbox", "0d7152d7-54d4-4f1d-aed4-94d2e5fd5a16",
                 "scratch", "motohacker_preview.png"),
)

# tag -> (filename, [(y0, y1), ...], cols, ref_height_px, flip_rows)
SHEETS = {
    "adjusting":   ("Adjusting_frame_detail_settings_97ded159.png",    [(20, 240), (260, 495), (520, 756)], 6, 192.0, ()),
    "soco":        ("Criando_animação_de_soco_e_41ff4da5.png",         [(170, 520), (620, 1010)],           6, 280.0, ()),
    "stunts_edit": ("Editing_animation_frames_and_motion_f817d1d5.png",[(100, 560), (620, 1110)],           5, 362.0, ()),
    "pizza":       ("Editing_video_frames_of_motorcyc…_25304494.png",  [(100, 560), (630, 1090)],           6, 354.0, ()),
    "super":       ("Motoqueiro_executa_golpe_super_t…_8fb0951b.png",  [(0, 380), (460, 823)],              6, 275.0, (1,)),
    "stunts3":     ("Motorcycle_stunts_animation_frames_37c6c202.png", [(0, 560), (560, 1125)],             3, 452.0, ()),
    "defend":      ("Motorcyclist_defending_with_bag_…_e361c5da.png",  [(340, 840)],                        6, 406.0, ()),
    "stunts_sol":  ("Soliciting_animation_frames_7e754c3f.png",        [(80, 560), (610, 1100)],            5, 353.0, ()),
    "ko":          ("remove_o_fundo_dessa_imagem_674636fe.png",        [(40, 560), (570, 1120)],            3, 447.0, ()),
}

TARGET_H = 88.0


def find_row_cuts(img: Image.Image, y0: int, y1: int, cols: int):
    w = img.width
    alpha = img.getchannel("A")
    px = alpha.load()
    col_sum = [sum(1 for y in range(y0, y1, 2) if px[x, y] > 30) for x in range(w)]
    cuts = [0]
    for c in range(1, cols):
        nom = int(round(w * c / cols))
        lo = max(1, nom - int(w / cols * 0.24))
        hi = min(w - 1, nom + int(w / cols * 0.24))
        best = min(range(lo, hi + 1), key=lambda x: (col_sum[x], abs(x - nom)))
        cuts.append(best)
    cuts.append(w)
    return cuts


def clean_alpha_bbox(cell: Image.Image, threshold: int = 24):
    """Zero out faint alpha noise and crop tightly."""
    rgba = cell.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    min_x, min_y = w, h
    max_x, max_y = -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < threshold:
                if a != 0:
                    px[x, y] = (0, 0, 0, 0)
            else:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
    if max_x < min_x:
        return rgba
    return rgba.crop((min_x, min_y, max_x + 1, max_y + 1))


def extract_row(img: Image.Image, band, cols: int, flip: bool = False):
    y0, y1 = band
    cuts = find_row_cuts(img, y0, y1, cols)
    frames = []
    for i in range(cols):
        cell = img.crop((cuts[i], y0, cuts[i + 1], y1))
        cell = clean_alpha_bbox(cell, threshold=24)
        if flip:
            cell = ImageOps.mirror(cell)
        frames.append(cell)
    return frames


def scale_sprite(cell: Image.Image, scale: float):
    nw = max(1, int(round(cell.width * scale)))
    nh = max(1, int(round(cell.height * scale)))
    r = cell.resize((nw, nh), Image.Resampling.LANCZOS)
    return clean_alpha_bbox(r, threshold=24)


def compute_anchor(img: Image.Image, mode: str):
    w, h = img.size
    if mode == "center":
        return round(w / 2.0, 1), h
    px = img.load()
    xs = []
    # Find dark tire pixels in the bottom 16%
    for y in range(max(0, int(h * 0.84)), h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a >= 120 and (r + g + b) / 3.0 < 120:
                xs.append(x)
    if not xs:
        for y in range(max(0, int(h * 0.82)), h):
            for x in range(w):
                if px[x, y][3] >= 60:
                    xs.append(x)
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        return round(max(w * 0.22, min(w * 0.78, mid)), 1), h
    return round(w / 2.0, 1), h


def pack_atlas(entries, atlas_w: int = 1024, pad: int = 4):
    # Shelf pack entries sorted slightly by height? Keep insertion order for readability like other atlases,
    # or pack efficiently by height descending so atlas stays compact!
    ordered = sorted(entries, key=lambda e: (-e[1].height, e[0]))
    x = y = pad
    shelf = 0
    place = []
    for key, img, mode in ordered:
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
    cols, cw, ch = 8, 155, 130
    rows = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (key, img, mode) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        ax, ay = compute_anchor(img, mode)
        gy, cx = by + ch - 14, bx + cw // 2
        cv.paste(img, (int(round(cx - ax)), int(round(gy - ay))), img)
        d.line([(cx - 10, gy), (cx + 10, gy)], fill=(34, 211, 238, 255), width=2)
        d.line([(cx, gy - 6), (cx, gy + 2)], fill=(34, 211, 238, 255), width=1)
        d.text((bx + 4, by + 3), f"{key} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    os.makedirs(os.path.dirname(os.path.abspath(PREVIEW)), exist_ok=True)
    cv.save(PREVIEW)
    print(f"Saved preview: {PREVIEW} ({cv.size})")


def build_placeholder_portrait(idle_cell: Image.Image):
    """Temporary portrait cropped cleanly around the rider's head & red bag until
    the user provides the official portrait image."""
    w, h = idle_cell.size
    # Crop upper rider area centered on head/glasses/shoulders
    crop_box = (int(w * 0.16), 0, int(w * 0.84), int(h * 0.62))
    crop = idle_cell.crop(crop_box)
    bg = Image.new("RGBA", (160, 160), (15, 23, 42, 255))
    # Subtle cyber radial backdrop tint
    d = ImageDraw.Draw(bg)
    d.rectangle([(0, 0), (160, 160)], fill=(15, 23, 42, 255))
    d.ellipse([(10, 10), (150, 150)], fill=(30, 58, 138, 160))
    crop_fit = crop.copy()
    crop_fit.thumbnail((156, 156), Image.Resampling.LANCZOS)
    ox = (160 - crop_fit.width) // 2
    oy = 160 - crop_fit.height
    bg.paste(crop_fit, (ox, oy), crop_fit)
    bg.convert("RGB").save(OUT_PORTRAIT, optimize=True)
    print(f"Saved placeholder portrait: {OUT_PORTRAIT}")


def build():
    rows = {}
    for name, (fn, bands, cols, ref_h, flip_rows) in SHEETS.items():
        path = os.path.join(UP_DIR, fn)
        img = Image.open(path).convert("RGBA")
        rows[name] = [
            extract_row(img, b, cols, flip=(ri in flip_rows))
            for ri, b in enumerate(bands)
        ]
        print(f"Extracted {name:12s}: rows={[len(r) for r in rows[name]]}")

    # Build temporary portrait from pizza row 0 frame 0 (rider WITH red bag & motorcycle!)
    build_placeholder_portrait(rows["pizza"][0][0])

    entries = []

    def add(prefix, sheet, row, mode, frames=None, start_idx=0):
        s = TARGET_H / SHEETS[sheet][3]
        cells = rows[sheet][row]
        out_i = start_idx
        for i, c in enumerate(cells):
            if frames is not None and i not in frames:
                continue
            entries.append((f"{prefix}_{out_i}", scale_sprite(c, s), mode))
            out_i += 1

    # Core movement (note: adjusting has no bag; stunts/attacks/defend have the red delivery bag)
    add("idle", "adjusting", 0, "tires")
    add("walk", "adjusting", 1, "tires")
    add("crouch", "adjusting", 1, "tires", frames=[2, 3, 4, 5])
    add("jump", "adjusting", 2, "center")
    add("dash", "stunts_sol", 1, "center")
    add("retreat", "defend", 0, "tires")

    # Attacks
    add("light", "soco", 0, "tires")
    add("heavy", "soco", 1, "tires")
    add("kick", "stunts_edit", 1, "center")
    add("jump_kick", "stunts3", 1, "center")
    add("sp1", "pizza", 0, "tires")
    add("sp2", "stunts_edit", 0, "center")
    add("throw", "pizza", 1, "tires")

    # Super: glitch out (row 0) -> flipped rush + cyber punch (row 1)
    add("super", "super", 0, "tires", start_idx=0)
    add("super", "super", 1, "tires", start_idx=6)

    # Hit / KO / Win
    add("hit", "ko", 0, "center", frames=[0, 1])
    add("ko", "ko", 0, "center", start_idx=0)
    add("ko", "ko", 1, "center", start_idx=3)
    add("win", "stunts_sol", 0, "center")

    # Pure flying pizza box projectile cropped cleanly from pizza row 0 frame 5 (zero hand/mirror pixels)
    pbox_src = rows["pizza"][0][5]
    pw, ph = pbox_src.size
    pbox = pbox_src.crop((int(pw * 0.60), 0, pw, int(ph * 0.19)))
    pbox = clean_alpha_bbox(pbox, threshold=30)
    entries.append(("pizza_proj", scale_sprite(pbox, 1.35 * TARGET_H / SHEETS["pizza"][3]), "center"))

    atlas, meta = pack_atlas(entries, atlas_w=1024, pad=4)
    atlas.save(OUT_PNG, optimize=True)

    def fr(prefix, idxs):
        return [f"{prefix}_{i}" for i in idxs]

    anims = {
        "idle":       {"frames": fr("idle", range(6)),      "fps": 7,  "loop": True},
        "walk":       {"frames": fr("walk", range(6)),      "fps": 10, "loop": True},
        "retreat":    {"frames": fr("retreat", range(6)),   "fps": 10, "loop": True},
        "block":      {"frames": fr("retreat", range(6)),   "fps": 10, "loop": True},
        "dash":       {"frames": fr("dash", range(5)),      "fps": 12, "loop": True},
        "crouch":     {"frames": fr("crouch", range(4)),    "fps": 12, "loop": False},
        "jump":       {"frames": fr("jump", range(6)),      "fps": 10, "loop": False},
        "light":      {"frames": fr("light", range(6)),     "fps": 18, "loop": False},
        "heavy":      {"frames": fr("heavy", range(6)),     "fps": 13, "loop": False},
        "kick":       {"frames": fr("kick", range(5)),      "fps": 12, "loop": False},
        "jump_kick":  {"frames": fr("jump_kick", range(3)), "fps": 9,  "loop": False},
        "special1":   {"frames": fr("sp1", range(6)),       "fps": 12, "loop": False},
        "special2":   {"frames": fr("sp2", range(5)),       "fps": 12, "loop": False},
        "super":      {"frames": fr("super", range(12)),    "fps": 12, "loop": False},
        "throw":      {"frames": fr("throw", range(6)),     "fps": 13, "loop": False},
        "hit":        {"frames": fr("hit", [0, 1]),         "fps": 9,  "loop": False},
        "ko":         {"frames": fr("ko", range(6)),        "fps": 8,  "loop": False},
        "win":        {"frames": fr("win", range(5)),       "fps": 8,  "loop": True},
        "projectile": {"frames": ["pizza_proj"],            "fps": 8,  "loop": True},
    }
    manifest = {
        "id": "motohacker",
        "atlas": "assets/sprites/motohacker.png",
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
