#!/usr/bin/env python3
"""Build Supreme move assets (pure Python + Pillow, no numpy/scipy):
  - assets/fx/rps_fx.png + assets/fx/rps_fx.json
  - assets/supreme/sky_bg.jpg
  - assets/supreme/jobson_supreme.png + assets/supreme/jobson_supreme.json
And a visual contact-sheet preview at <scratch>/supreme_preview.png.
"""
import glob
import json
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UP_DIR = os.environ.get("SUP_UPLOADS") or glob.glob("/home/antigravity/upload/ea7ed22b-*")[0]
SCRATCH = os.environ.get(
    "SUP_SCRATCH",
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/0d7152d7-54d4-4f1d-aed4-94d2e5fd5a16/scratch",
)

OUT_FX_DIR = os.path.join(ROOT, "assets", "fx")
OUT_SUP_DIR = os.path.join(ROOT, "assets", "supreme")
os.makedirs(OUT_FX_DIR, exist_ok=True)
os.makedirs(OUT_SUP_DIR, exist_ok=True)
os.makedirs(SCRATCH, exist_ok=True)

F_SKY = "Pixel_art_sky_arena_background_2fd0e43e.jpg"
F_RPS = "Pixel_art_sprite_sheet_5cf4cdb9.png"
F_CNT = "Pixel_art_countdown_numbers_sprite_f554c793.png_2fa115c9.png"
F_PORT = "Character_adjusting_sunglasses_p…_9ef63d75.png"
F_SLAM = "Pixel_art_fighting_sprite_sheet_13afdb3b.png"
F_MENORAH = "Pixel_art_menorah_animation_frames_18252ca9.png"
F_AURA = "Pixel_art_energy_aura_fea45451.png"
F_DUNK = "Pixel_art_basketball_attack_sprite_b0a1b513.png"

RAT_UP_DIR = os.environ.get("RAT_UPLOADS") or glob.glob("/home/antigravity/upload/dfcb80ea-*")[0]
F_RAT_COMBO = "Pixel_art_fighting_sprite_sheet_8dee2448.png"
F_RAT_SKY = "Pixel_art_fighting_sprite_sheet_01138534.png"
F_RAT_PORT = "Pixel_art_fighting_sprite_sheet_6e15fe34.png"

LN_UP_DIR = os.environ.get("LN_UPLOADS") or glob.glob("/home/antigravity/upload/a42db217-*")[0]
F_LN_PORT = "Pixel_art_farmer_charging_attack_d7d21af9.png"
F_LN_NECK = "Farmer_attacking_with_extended_neck_ae0ee175.png"
F_LN_WHISTLE = "Farmer_whistling_to_summon_stampede_a1ef508e.png"
F_LN_CHARGE = "Farmer_attacking_in_pixel_art_c7e1d528.png"
F_LN_HERD = "Bulls_and_horses_running_sprite_02dedc3a.png"

SA_B1 = os.environ.get("SA_B1") or glob.glob("/home/antigravity/upload/e3e57202-*")[0]
SA_B2 = os.environ.get("SA_B2") or glob.glob("/home/antigravity/upload/36823206-*")[0]
F_SA_PORT = os.path.join(SA_B2, "Character_pixel_art_sprite_sheet_1ca3b00c.png")
F_SA_THROW = os.path.join(SA_B1, "Pixel_art_character_sprite_sheet_f4457f41.png")

KADU_DIR = os.environ.get("KADU_UPLOADS") or glob.glob("/home/antigravity/upload/e09942ac-*")[0]
F_KADU_PORT = os.path.join(KADU_DIR, "Pixel_art_duo_fighting_animation_eb4e3171.png")
F_KADU_SUMMON = os.path.join(KADU_DIR, "Pixel_art_fighting_sprite_sheet_092bef00.png")
F_KADU_EXTRACT = os.path.join(KADU_DIR, "Pixel_art_fighting_sprite_sheet_62ba0ed4.png")
F_KADU_EXPLODE = os.path.join(KADU_DIR, "Pixel_art_fighting_sprite_sheet_e849828b.png")

KAZAN_DIR = os.environ.get("KAZAN_UPLOADS") or glob.glob("/home/antigravity/upload/6892fda7-*")[0]
F_KAZAN_PORT = os.path.join(KAZAN_DIR, "Pixel_art_fighting_game_sprite_041ee6cd.png")
F_KAZAN_GRAB = os.path.join(KAZAN_DIR, "Pixel_art_fighting_sprite_sheet_561015ed.png")
F_KAZAN_DIVE = os.path.join(KAZAN_DIR, "Character_belly-flop_attack_spri…_74edbaf9.png")
F_KAZAN_SLAM = os.path.join(KAZAN_DIR, "Character_belly_flop_sprite_sheet_3c4f7875.png")
F_KAZAN_CRATER = os.path.join(KAZAN_DIR, "meteor.jpg")

STINKY_DIR = os.environ.get("STINKY_UPLOADS") or glob.glob("/home/antigravity/upload/8a2bec30-*")[0]
F_STINKY_PORT = os.path.join(STINKY_DIR, "Mechanic_sprite_sheet_animation_1cb8dd18.png")
F_STINKY_SHOCK = os.path.join(STINKY_DIR, "Pixel_art_fighting_sprite_sheet_0082efa6.png")
F_STINKY_CLOTH = os.path.join(STINKY_DIR, "Mechanic_pixel_art_sprite_sheet_c2d70a3f.png")
F_STINKY_VFX = os.path.join(STINKY_DIR, "Pixel_art_game_VFX_sprite_6c12ff9e.png")

TP_DIR = os.environ.get("TP_UPLOADS") or glob.glob("/home/antigravity/upload/e935b1dc-*")[0]
F_TP_PORT = os.path.join(TP_DIR, "Character_activating_super_move_…_e9dd6fd7.png")
F_TP_LEAP = os.path.join(TP_DIR, "Character_performing_meteor_leap…_9c76ac83.png")
F_TP_DIVE = os.path.join(TP_DIR, "Character_performing_brutal_mete…_f2c77367.png")
F_TP_SLAM = os.path.join(TP_DIR, "Character_finishing_meteor_leap_…_7e187465.png")

MH_DIR = os.environ.get("MH_UPLOADS") or glob.glob("/home/antigravity/upload/5c1de7fb-*")[0]
F_MH_S1 = os.path.join(MH_DIR, "Motoboys_invadem_cenário_após_li…_6eb897e8.png")
F_MH_S2 = os.path.join(MH_DIR, "Motoboys_invadem_cenário_após_li…_ae7b1ae8.png")


def clean_alpha_bbox(cell: Image.Image, thresh: int = 24) -> Image.Image:
    rgba = cell.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    min_x, min_y = w, h
    max_x, max_y = -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < thresh:
                if a != 0:
                    px[x, y] = (0, 0, 0, 0)
            else:
                if x < min_x: min_x = x
                if x > max_x: max_x = x
                if y < min_y: min_y = y
                if y > max_y: max_y = y
    if max_x < min_x:
        return rgba
    return rgba.crop((min_x, min_y, max_x + 1, max_y + 1))


def find_runs(flags, min_len=8):
    out = []
    st = None
    for i, f in enumerate(flags):
        if f and st is None:
            st = i
        elif not f and st is not None:
            if i - st >= min_len:
                out.append((st, i))
            st = None
    if st is not None and len(flags) - st >= min_len:
        out.append((st, len(flags)))
    return out


def split_band_cols(img: Image.Image, y0: int, y1: int, thresh: int = 24, min_len: int = 12, pad: int = 4):
    w = img.width
    a = img.getchannel("A").load()
    has = [any(a[x, y] > thresh for y in range(y0, y1, 2)) for x in range(w)]
    xb = find_runs(has, min_len)
    out = []
    for x0, x1 in xb:
        cx0 = max(0, x0 - pad)
        cx1 = min(w, x1 + pad)
        out.append(clean_alpha_bbox(img.crop((cx0, y0, cx1, y1)), thresh))
    return out


def split_grid_cells(img: Image.Image, y_bands, cols: int, thresh: int = 24):
    """Split each y-band into `cols` equal-ish slots using min-alpha valleys."""
    w = img.width
    alpha = img.getchannel("A").load()
    rows = []
    for y0, y1 in y_bands:
        col_sum = [sum(1 for y in range(y0, y1, 2) if alpha[x, y] > thresh) for x in range(w)]
        cuts = [0]
        for c in range(1, cols):
            nom = int(round(w * c / cols))
            lo = max(1, nom - int(w / cols * 0.22))
            hi = min(w - 1, nom + int(w / cols * 0.22))
            best = min(range(lo, hi + 1), key=lambda x: (col_sum[x], abs(x - nom)))
            cuts.append(best)
        cuts.append(w)
        row = []
        for i in range(cols):
            cell = clean_alpha_bbox(img.crop((cuts[i], y0, cuts[i + 1], y1)), thresh)
            row.append(cell)
        rows.append(row)
    return rows


def scale_to_height(img: Image.Image, target_h: int) -> Image.Image:
    s = target_h / max(1, img.height)
    nw = max(1, int(round(img.width * s)))
    nh = max(1, int(round(img.height * s)))
    return clean_alpha_bbox(img.resize((nw, nh), Image.Resampling.LANCZOS), 20)


def scale_by_factor(img: Image.Image, factor: float) -> Image.Image:
    nw = max(1, int(round(img.width * factor)))
    nh = max(1, int(round(img.height * factor)))
    return clean_alpha_bbox(img.resize((nw, nh), Image.Resampling.LANCZOS), 20)


def pack_atlas(entries, atlas_w: int = 1024, pad: int = 4):
    """entries: list of (key, img, extra_dict)"""
    ordered = sorted(entries, key=lambda e: (-e[1].height, e[0]))
    x = y = pad
    shelf = 0
    place = []
    for key, img, extra in ordered:
        if x + img.width + pad > atlas_w:
            x = pad
            y += shelf + pad
            shelf = 0
        place.append((key, img, extra, x, y))
        x += img.width + pad
        shelf = max(shelf, img.height)
    atlas = Image.new("RGBA", (atlas_w, y + shelf + pad), (0, 0, 0, 0))
    meta = {}
    for key, img, extra, px, py in place:
        atlas.paste(img, (px, py))
        entry = {"x": px, "y": py, "w": img.width, "h": img.height}
        if extra:
            entry.update(extra)
        meta[key] = entry
    return atlas, meta


def build_sky():
    sky = Image.open(os.path.join(UP_DIR, F_SKY)).convert("RGB")
    sky = sky.resize((1280, 720), Image.Resampling.LANCZOS)
    out = os.path.join(OUT_SUP_DIR, "sky_bg.jpg")
    sky.save(out, "JPEG", quality=88, optimize=True)
    print(f"Saved {out} ({sky.size}, {os.path.getsize(out)} bytes)")


def build_rps_fx():
    rps = Image.open(os.path.join(UP_DIR, F_RPS)).convert("RGBA")
    entries = []

    # Row 0 (y: 40..260): rock_idle, paper_idle, scissors_idle, orb_empty, orb_win
    r0 = split_band_cols(rps, 40, 260, thresh=24, min_len=12)
    assert len(r0) == 5, f"Expected 5 items in RPS row 0, got {len(r0)}"
    entries.append(("rock_idle", scale_to_height(r0[0], 96), {}))
    entries.append(("paper_idle", scale_to_height(r0[1], 96), {}))
    entries.append(("scissors_idle", scale_to_height(r0[2], 96), {}))
    entries.append(("orb_empty", scale_to_height(r0[3], 42), {}))
    entries.append(("orb_win", scale_to_height(r0[4], 42), {}))

    # Row 1 (y: 275..575): rock_glow, paper_glow, scissors_glow, orb_pair (split into empty & win)
    r1 = split_band_cols(rps, 275, 575, thresh=24, min_len=12)
    assert len(r1) == 4, f"Expected 4 items in RPS row 1, got {len(r1)}"
    entries.append(("rock_glow", scale_to_height(r1[0], 116), {}))
    entries.append(("paper_glow", scale_to_height(r1[1], 116), {}))
    entries.append(("scissors_glow", scale_to_height(r1[2], 116), {}))
    pair = r1[3]
    pw, ph = pair.size
    orb_empty_g = clean_alpha_bbox(pair.crop((0, 0, pw // 2, ph)), 24)
    orb_win_g = clean_alpha_bbox(pair.crop((pw // 2, 0, pw, ph)), 24)
    entries.append(("orb_empty_glow", scale_to_height(orb_empty_g, 52), {}))
    entries.append(("orb_win_glow", scale_to_height(orb_win_g, 52), {}))

    # Row 2 (y: 575..850): card_rock, card_paper, card_scissors, round_box
    r2 = split_band_cols(rps, 575, 850, thresh=24, min_len=12)
    assert len(r2) == 4, f"Expected 4 items in RPS row 2, got {len(r2)}"
    entries.append(("card_rock", scale_to_height(r2[0], 140), {}))
    entries.append(("card_paper", scale_to_height(r2[1], 140), {}))
    entries.append(("card_scissors", scale_to_height(r2[2], 140), {}))
    entries.append(("round_box", scale_to_height(r2[3], 118), {}))

    # Row 3 (y: 890..1080): hand_rock, hand_paper, hand_scissors (skip duplicate orbs)
    r3 = split_band_cols(rps, 890, 1080, thresh=24, min_len=12)
    assert len(r3) >= 3, f"Expected >=3 items in RPS row 3, got {len(r3)}"
    entries.append(("hand_rock", scale_by_factor(r3[0], 135.0 / r3[0].width), {}))
    entries.append(("hand_paper", scale_by_factor(r3[1], 150.0 / r3[1].width), {}))
    entries.append(("hand_scissors", scale_by_factor(r3[2], 150.0 / r3[2].width), {}))

    # Countdown 3, 2, 1
    cnt = Image.open(os.path.join(UP_DIR, F_CNT)).convert("RGBA")
    rc = split_band_cols(cnt, 180, 950, thresh=24, min_len=40)
    assert len(rc) == 3, f"Expected 3 countdown digits, got {len(rc)}"
    entries.append(("count_3", scale_to_height(rc[0], 160), {}))
    entries.append(("count_2", scale_to_height(rc[1], 160), {}))
    entries.append(("count_1", scale_to_height(rc[2], 160), {}))

    atlas, meta = pack_atlas(entries, atlas_w=1024, pad=4)
    out_png = os.path.join(OUT_FX_DIR, "rps_fx.png")
    out_json = os.path.join(OUT_FX_DIR, "rps_fx.json")
    atlas.save(out_png, optimize=True)
    with open(out_json, "w") as f:
        json.dump({
            "atlas": "assets/fx/rps_fx.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")
    return entries


def build_jobson_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(os.path.join(UP_DIR, F_PORT)).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(95, 562), (563, 1065)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Basketball dunk sequence (2x6) -> uniform scale 82 / 370
    dunk_im = Image.open(os.path.join(UP_DIR, F_DUNK)).convert("RGBA")
    dunk_rows = split_grid_cells(dunk_im, [(70, 480), (500, 1105)], 6)
    dunk_scale = 82.0 / 370.0
    idx = 0
    for row in dunk_rows:
        for cell in row:
            img = scale_by_factor(cell, dunk_scale)
            entries.append((f"dunk_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Slam & sky lightning aura sequence (2x6) -> uniform scale 82 / 310
    slam_im = Image.open(os.path.join(UP_DIR, F_SLAM)).convert("RGBA")
    slam_rows = split_grid_cells(slam_im, [(0, 560), (565, 1100)], 6)
    slam_scale = 82.0 / 310.0
    idx = 0
    for row in slam_rows:
        for cell in row:
            img = scale_by_factor(cell, slam_scale)
            ax = round(img.width / 2, 1)
            ay = img.height if idx >= 2 else round(img.height * 0.85, 1)
            entries.append((f"slam_{idx}", img, {"ax": ax, "ay": ay}))
            idx += 1

    # 4. Blue menorah animation (2x6) -> ~250px tall
    men_im = Image.open(os.path.join(UP_DIR, F_MENORAH)).convert("RGBA")
    men_rows = split_grid_cells(men_im, [(80, 540), (640, 1085)], 6)
    idx = 0
    for row in men_rows:
        for cell in row:
            img = scale_to_height(cell, 250)
            entries.append((f"menorah_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 5. Climax energy aura menorah peak (1 frame) -> ~440px tall
    aura_im = clean_alpha_bbox(Image.open(os.path.join(UP_DIR, F_AURA)).convert("RGBA"), 20)
    aura_scaled = scale_to_height(aura_im, 440)
    entries.append(("menorah_peak", aura_scaled, {"ax": round(aura_scaled.width / 2, 1), "ay": aura_scaled.height}))

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "jobson_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "jobson_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "dunk":     {"frames": [f"dunk_{i}" for i in range(12)],     "fps": 13, "loop": False},
        "slam":     {"frames": [f"slam_{i}" for i in range(12)],     "fps": 10, "loop": False},
        "menorah":  {"frames": [f"menorah_{i}" for i in range(12)],  "fps": 11, "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "jobson",
            "atlas": "assets/supreme/jobson_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")
    return entries


def build_ratmaster_supreme():
    entries = []

    # 1. Fiery-eyes portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(os.path.join(RAT_UP_DIR, F_RAT_PORT)).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(115, 560), (565, 1030)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Ground combo & launch uppercut (3x6 = 18 frames) -> uniform scale 84/215
    combo_im = Image.open(os.path.join(RAT_UP_DIR, F_RAT_COMBO)).convert("RGBA")
    combo_rows = split_grid_cells(combo_im, [(0, 252), (260, 502), (504, 756)], 6)
    combo_scale = 84.0 / 215.0
    idx = 0
    for row in combo_rows:
        for cell in row:
            img = scale_by_factor(cell, combo_scale)
            entries.append((f"combo_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Sky aerial combo + meteor dive (frames 0..9) & crater slam + spirit rat + pose (frames 10..17)
    sky_im = Image.open(os.path.join(RAT_UP_DIR, F_RAT_SKY)).convert("RGBA")
    sky_rows = split_grid_cells(sky_im, [(10, 250), (252, 506), (506, 756)], 6)
    all_sky = [cell for row in sky_rows for cell in row]
    sky_scale = 86.0 / 220.0
    for i in range(10):
        img = scale_by_factor(all_sky[i], sky_scale)
        entries.append((f"sky_{i}", img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
    for i in range(8):
        img = scale_by_factor(all_sky[10 + i], sky_scale)
        entries.append((f"land_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "ratmaster_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "ratmaster_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "combo":    {"frames": [f"combo_{i}" for i in range(18)],    "fps": 12, "loop": False},
        "sky":      {"frames": [f"sky_{i}" for i in range(10)],      "fps": 8,  "loop": False},
        "land":     {"frames": [f"land_{i}" for i in range(8)],      "fps": 8,  "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "ratmaster",
            "atlas": "assets/supreme/ratmaster_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 8, 175, 160
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "ratmaster_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_longneck_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(os.path.join(LN_UP_DIR, F_LN_PORT)).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(55, 385), (392, 715)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Extended neck whip attack (2x6 = 12 frames) -> uniform scale 84/299
    neck_im = Image.open(os.path.join(LN_UP_DIR, F_LN_NECK)).convert("RGBA")
    neck_rows = split_grid_cells(neck_im, [(50, 365), (415, 735)], 6)
    neck_scale = 84.0 / 299.0
    idx = 0
    for row in neck_rows:
        for cell in row:
            img = scale_by_factor(cell, neck_scale)
            entries.append((f"neck_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Whistling to summon stampede (1x6) -> y: 48..365 excludes top text
    wh_im = Image.open(os.path.join(LN_UP_DIR, F_LN_WHISTLE)).convert("RGBA")
    wh_rows = split_grid_cells(wh_im, [(48, 365)], 6)
    for i, cell in enumerate(wh_rows[0]):
        img = scale_by_factor(cell, 84.0 / 299.0)
        entries.append((f"whistle_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    # 4. Charge (row 0) & Victory Pose (row 1) -> y-bands exclude both text headers
    ch_im = Image.open(os.path.join(LN_UP_DIR, F_LN_CHARGE)).convert("RGBA")
    ch_rows = split_grid_cells(ch_im, [(84, 366), (432, 738)], 6)
    ch_scale = 84.0 / 280.0
    for i, cell in enumerate(ch_rows[0]):
        img = scale_by_factor(cell, ch_scale)
        entries.append((f"charge_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
    for i, cell in enumerate(ch_rows[1]):
        img = scale_by_factor(cell, ch_scale)
        entries.append((f"pose_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    # 5. Galloping bulls & horses herd (2x6 = 12 frames) -> y-bands exclude 01..12 labels
    herd_im = Image.open(os.path.join(LN_UP_DIR, F_LN_HERD)).convert("RGBA")
    herd_rows = split_grid_cells(herd_im, [(208, 360), (430, 585)], 6)
    idx = 0
    for row in herd_rows:
        for cell in row:
            img = scale_to_height(cell, 110)
            entries.append((f"herd_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "longneck_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "longneck_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "neck":     {"frames": [f"neck_{i}" for i in range(12)],     "fps": 12, "loop": False},
        "whistle":  {"frames": [f"whistle_{i}" for i in range(6)],   "fps": 8,  "loop": False},
        "charge":   {"frames": [f"charge_{i}" for i in range(6)],    "fps": 8,  "loop": True},
        "pose":     {"frames": [f"pose_{i}" for i in range(6)],      "fps": 8,  "loop": False},
        "herd":     {"frames": [f"herd_{i}" for i in range(12)],     "fps": 15, "loop": True},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "longneck",
            "atlas": "assets/supreme/longneck_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    cols, cw, ch = 8, 175, 160
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "longneck_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_superautista_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(F_SA_PORT).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(70, 515), (605, 1075)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Chess piece throw & command pose (2x6 = 12 frames) -> uniform scale 86/450
    throw_im = Image.open(F_SA_THROW).convert("RGBA")
    throw_rows = split_grid_cells(throw_im, [(70, 550), (615, 1090)], 6)
    throw_scale = 86.0 / 450.0
    idx = 0
    for row in throw_rows:
        for cell in row:
            img = scale_by_factor(cell, throw_scale)
            entries.append((f"throw_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "superautista_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "superautista_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "throw":    {"frames": [f"throw_{i}" for i in range(12)],    "fps": 9,  "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "superautista",
            "atlas": "assets/supreme/superautista_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # 3. 12-frame Chess Dimension sequence (960x540 JPEG q76)
    chess_seq_paths = [
        os.path.join(SA_B1, "Pixel_art_fighting_game_stage_36325beb.jpg"),
        os.path.join(SA_B2, "Chess_pieces_descend_onto_arena_945d1d9a.jpg"),
        os.path.join(SA_B1, "Giant_chess_rook_descending_arena_1c927f7a.jpg"),
        os.path.join(SA_B1, "Giant_rook_slams_into_chessboard_ba85ae36.jpg"),
        os.path.join(SA_B2, "Chess_rooks_slam_into_floor_35ae9319.jpg"),
        os.path.join(SA_B1, "Pixel_art_fighting_game_stage_296b6dc6.jpg"),
        os.path.join(SA_B1, "Shockwave_expands_on_chessboard_…_e500f159.jpg"),
        os.path.join(SA_B1, "Exploding_arena_with_chess_pieces_5b38ef58.jpg"),
        os.path.join(SA_B1, "Embers_floating_over_chess_board_fe4897a1.jpg"),
        os.path.join(SA_B1, "Dust_clouds_thinning_in_arena_41f8bf2a.jpg"),
        os.path.join(SA_B2, "Chessboard_stage_destruction_ani…_ce47df97.jpg"),
        os.path.join(SA_B2, "Chess_pieces_dissolving_into_pixels_d62e196a.jpg"),
    ]
    total_seq_bytes = 0
    for i, sp in enumerate(chess_seq_paths):
        im = Image.open(sp).convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
        out_seq = os.path.join(OUT_SUP_DIR, f"chess_seq_{i:02d}.jpg")
        im.save(out_seq, "JPEG", quality=76, optimize=True)
        total_seq_bytes += os.path.getsize(out_seq)
    print(f"Saved 12 chess_seq frames ({total_seq_bytes / 1024:.1f} KB total)")

    # 4. Permanent destroyed chess arena (1280x720 JPEG q86)
    dest_src = os.path.join(SA_B1, "Golden_sparks_fading_in_arena_78d30799.jpg")
    dest_im = Image.open(dest_src).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
    dest_out = os.path.join(OUT_SUP_DIR, "chess_destroyed.jpg")
    dest_im.save(dest_out, "JPEG", quality=86, optimize=True)
    print(f"Saved {dest_out} ({dest_im.size}, {os.path.getsize(dest_out)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 6, 175, 165
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "superautista_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_kadu_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(F_KADU_PORT).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(135, 545), (605, 1060)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Wife steps forward & pulls out giant dental pliers (2x6 = 12 frames)
    summon_im = Image.open(F_KADU_SUMMON).convert("RGBA")
    summon_rows = split_grid_cells(summon_im, [(120, 545), (580, 1075)], 6)
    summon_scale = 92.0 / 398.0
    idx = 0
    for row in summon_rows:
        for cell in row:
            img = scale_by_factor(cell, summon_scale)
            entries.append((f"summon_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Wife grips & yanks giant glowing tooth out (2x6 = 12 frames)
    extract_im = Image.open(F_KADU_EXTRACT).convert("RGBA")
    extract_rows = split_grid_cells(extract_im, [(155, 460), (640, 1020)], 6)
    extract_scale = 92.0 / 282.0
    idx = 0
    for row in extract_rows:
        for cell in row:
            img = scale_by_factor(cell, extract_scale)
            entries.append((f"extract_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 4. Wife tosses tooth -> huge red explosion -> victory pose with red can (2x6 = 12 frames)
    explode_im = Image.open(F_KADU_EXPLODE).convert("RGBA")
    explode_rows = split_grid_cells(explode_im, [(10, 555), (595, 1110)], 6)
    ref_cell = explode_rows[1][3]
    ref_h = float(ref_cell.height) if ref_cell and ref_cell.height > 100 else 338.0
    explode_scale = 92.0 / ref_h
    print(f"Kadu explode ref_h={ref_h:.1f}, explode_scale={explode_scale:.4f}")
    idx = 0
    for row in explode_rows:
        for cell in row:
            img = scale_by_factor(cell, explode_scale)
            entries.append((f"explode_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "kadu_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "kadu_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "summon":   {"frames": [f"summon_{i}" for i in range(12)],   "fps": 9,  "loop": False},
        "extract":  {"frames": [f"extract_{i}" for i in range(12)],  "fps": 9,  "loop": False},
        "explode":  {"frames": [f"explode_{i}" for i in range(12)],  "fps": 10, "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "kadu",
            "atlas": "assets/supreme/kadu_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 6, 175, 165
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "kadu_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_kazan_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(F_KAZAN_PORT).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(80, 350), (410, 685)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Grab, inflate & leap skyward (2x6 = 12 frames)
    grab_im = Image.open(F_KAZAN_GRAB).convert("RGBA")
    grab_rows = split_grid_cells(grab_im, [(85, 355), (395, 690)], 6)
    ref_grab = grab_rows[0][4]  # upright leaping Kazan (no ground dust)
    grab_scale = 104.0 / (float(ref_grab.height) if ref_grab and ref_grab.height > 100 else 255.0)
    print(f"Kazan grab ref_h={ref_grab.height}, grab_scale={grab_scale:.4f}")
    idx = 0
    for row in grab_rows:
        for cell in row:
            img = scale_by_factor(cell, grab_scale)
            entries.append((f"grab_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Belly-flop meteor dive in the sky (2x6 = 12 frames)
    dive_im = Image.open(F_KAZAN_DIVE).convert("RGBA")
    dive_rows = split_grid_cells(dive_im, [(135, 360), (410, 650)], 6)
    ref_dive = dive_rows[0][0]
    dive_scale = 92.0 / (float(ref_dive.height) if ref_dive and ref_dive.height > 100 else 190.0)
    print(f"Kazan dive ref_h={ref_dive.height}, dive_scale={dive_scale:.4f}")
    idx = 0
    for row in dive_rows:
        for cell in row:
            img = scale_by_factor(cell, dive_scale)
            entries.append((f"dive_{idx}", img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
            idx += 1

    # 4. Crater slam & boss cane victory pose (2x6 = 12 frames)
    slam_im = Image.open(F_KAZAN_SLAM).convert("RGBA")
    slam_rows = split_grid_cells(slam_im, [(165, 370), (390, 600)], 6)
    ref_slam = slam_rows[1][4]  # standing boss pose with cane
    slam_scale = 90.0 / (float(ref_slam.height) if ref_slam and ref_slam.height > 100 else 185.0)
    print(f"Kazan slam ref_h={ref_slam.height}, slam_scale={slam_scale:.4f}")
    idx = 0
    for row in slam_rows:
        for cell in row:
            img = scale_by_factor(cell, slam_scale)
            entries.append((f"slam_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "kazan_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "kazan_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "grab":     {"frames": [f"grab_{i}" for i in range(12)],     "fps": 9,  "loop": False},
        "dive":     {"frames": [f"dive_{i}" for i in range(12)],     "fps": 10, "loop": False},
        "slam":     {"frames": [f"slam_{i}" for i in range(12)],     "fps": 9,  "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "kazan",
            "atlas": "assets/supreme/kazan_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # 5. Permanent meteor crater arena (1280x720 JPEG q86)
    crater_im = Image.open(F_KAZAN_CRATER).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
    crater_out = os.path.join(OUT_SUP_DIR, "meteor_crater.jpg")
    crater_im.save(crater_out, "JPEG", quality=86, optimize=True)
    print(f"Saved {crater_out} ({crater_im.size}, {os.path.getsize(crater_out)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 6, 175, 165
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "kazan_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_stinky_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> crop inside borders to exclude 01..12 labels
    port_im = Image.open(F_STINKY_PORT).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(32, 354), (404, 726)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Battery dash + jumper cable electrocution (3x6 = 18 frames)
    shock_im = Image.open(F_STINKY_SHOCK).convert("RGBA")
    shock_rows = split_grid_cells(shock_im, [(50, 355), (422, 728), (745, 1105)], 6)
    ref_shock = shock_rows[0][0]
    shock_scale = 80.0 / (float(ref_shock.height) if ref_shock and ref_shock.height > 100 else 290.0)
    print(f"Stinky shock ref_h={ref_shock.height}, shock_scale={shock_scale:.4f}")
    idx = 0
    for row in shock_rows:
        for cell in row:
            img = scale_by_factor(cell, shock_scale)
            entries.append((f"shock_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Stinky dishcloth combo -> atomic green mushroom explosion -> victory flex (3x6 = 18 frames)
    cloth_im = Image.open(F_STINKY_CLOTH).convert("RGBA")
    cloth_rows = split_grid_cells(cloth_im, [(50, 360), (426, 745), (815, 1115)], 6)
    ref_cloth = cloth_rows[2][2]  # standing stinky laughing pose (no raised arm)
    cloth_scale = 80.0 / (float(ref_cloth.height) if ref_cloth and ref_cloth.height > 100 else 270.0)
    print(f"Stinky cloth ref_h={ref_cloth.height}, cloth_scale={cloth_scale:.4f}")
    idx = 0
    for row in cloth_rows:
        for cell in row:
            img = scale_by_factor(cell, cloth_scale)
            entries.append((f"cloth_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 4. VFX sheet: row 0 = electric bursts, row 1 = green stink cloud, row 2 = flies swarm
    vfx_im = Image.open(F_STINKY_VFX).convert("RGBA")
    vfx_rows = split_grid_cells(vfx_im, [(30, 355), (395, 728), (802, 1086)], 6)
    vfx_names = ["vfx_elec", "vfx_stink", "vfx_flies"]
    for ri, row in enumerate(vfx_rows):
        vname = vfx_names[ri]
        for ci, cell in enumerate(row):
            # Keep uniform scale per VFX row (110px max for peak frame)
            img = scale_by_factor(cell, 0.36)
            entries.append((f"{vname}_{ci}", img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "stinky_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "stinky_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait":  {"frames": [f"portrait_{i}" for i in range(12)],  "fps": 10, "loop": False},
        "shock":     {"frames": [f"shock_{i}" for i in range(18)],     "fps": 11, "loop": False},
        "cloth":     {"frames": [f"cloth_{i}" for i in range(18)],     "fps": 10, "loop": False},
        "vfx_elec":  {"frames": [f"vfx_elec_{i}" for i in range(6)],   "fps": 12, "loop": True},
        "vfx_stink": {"frames": [f"vfx_stink_{i}" for i in range(6)],  "fps": 10, "loop": False},
        "vfx_flies": {"frames": [f"vfx_flies_{i}" for i in range(6)],  "fps": 10, "loop": True},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "stinky",
            "atlas": "assets/supreme/stinky_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 6, 175, 165
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "stinky_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_trespernas_supreme():
    entries = []

    # 1. Portrait cut-in (2x6) -> ~220px tall
    port_im = Image.open(F_TP_PORT).convert("RGBA")
    port_rows = split_grid_cells(port_im, [(36, 362), (394, 720)], 6)
    idx = 0
    for row in port_rows:
        for cell in row:
            img = scale_to_height(cell, 220)
            entries.append((f"portrait_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 2. Charge golden aura & launch skyward (3x4 = 12 frames) — stored in F_TP_DIVE
    leap_im = Image.open(F_TP_DIVE).convert("RGBA")
    leap_rows = split_grid_cells(leap_im, [(58, 368), (390, 745), (768, 1125)], 4)
    ref_leap = leap_rows[0][0]
    leap_scale = 84.0 / (float(ref_leap.height) if ref_leap and ref_leap.height > 100 else 280.0)
    print(f"3 Pernas leap ref_h={ref_leap.height}, leap_scale={leap_scale:.4f}")
    idx = 0
    for row in leap_rows:
        for cell in row:
            img = scale_by_factor(cell, leap_scale)
            entries.append((f"leap_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    # 3. Flip upside down & blazing comet dive (3x4 = 12 frames) — stored in F_TP_LEAP
    dive_im = Image.open(F_TP_LEAP).convert("RGBA")
    dive_rows = split_grid_cells(dive_im, [(48, 358), (390, 728), (764, 1124)], 4)
    ref_dive = dive_rows[0][0]
    dive_scale = 86.0 / (float(ref_dive.height) if ref_dive and ref_dive.height > 100 else 280.0)
    print(f"3 Pernas dive ref_h={ref_dive.height}, dive_scale={dive_scale:.4f}")
    idx = 0
    for row in dive_rows:
        for cell in row:
            img = scale_by_factor(cell, dive_scale)
            entries.append((f"dive_{idx}", img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
            idx += 1

    # 4. Explosive crater slam & kneeling rise (3x4 = 12 frames)
    slam_im = Image.open(F_TP_SLAM).convert("RGBA")
    slam_rows = split_grid_cells(slam_im, [(0, 380), (410, 755), (826, 1120)], 4)
    ref_slam = slam_rows[2][2]  # standing recovery stance
    slam_scale = 84.0 / (float(ref_slam.height) if ref_slam and ref_slam.height > 100 else 270.0)
    print(f"3 Pernas slam ref_h={ref_slam.height}, slam_scale={slam_scale:.4f}")
    idx = 0
    for row in slam_rows:
        for cell in row:
            img = scale_by_factor(cell, slam_scale)
            entries.append((f"slam_{idx}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))
            idx += 1

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "trespernas_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "trespernas_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "leap":     {"frames": [f"leap_{i}" for i in range(12)],     "fps": 10, "loop": False},
        "dive":     {"frames": [f"dive_{i}" for i in range(12)],     "fps": 10, "loop": False},
        "slam":     {"frames": [f"slam_{i}" for i in range(12)],     "fps": 9,  "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "trespernas",
            "atlas": "assets/supreme/trespernas_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 6, 175, 165
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "trespernas_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def build_motohacker_supreme():
    entries = []

    # 1. Sheet 1 (3x4 = 12 frames): first 5 are phone call poses, last 7 are biker gang waves
    s1 = Image.open(F_MH_S1).convert("RGBA")
    s1_rows = split_grid_cells(s1, [(20, 368), (400, 745), (778, 1122)], 4)
    flat_s1 = [cell for row in s1_rows for cell in row]

    ref_call = flat_s1[0]
    call_scale = 88.0 / (float(ref_call.height) if ref_call and ref_call.height > 100 else 320.0)
    print(f"Motohacker call ref_h={ref_call.height}, call_scale={call_scale:.4f}")
    for i in range(5):
        img = scale_by_factor(flat_s1[i], call_scale)
        entries.append((f"call_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    # Biker gang wave frames (larger for sweeping impact across the map!)
    gang_scale = 138.0 / 320.0
    for i in range(7):
        img = scale_by_factor(flat_s1[5 + i], gang_scale)
        entries.append((f"gang_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    # 2. Sheet 2 rows 2 & 3: panoramic biker swarm waves (clean transparent RGBA!)
    s2 = Image.open(F_MH_S2).convert("RGBA")
    for wi, (y0, y1) in enumerate([(575, 850), (860, 1120)]):
        strip = clean_alpha_bbox(s2.crop((0, y0, s2.width, y1)))
        img = scale_to_height(strip, 160)
        entries.append((f"wave_{wi}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(OUT_SUP_DIR, "motohacker_supreme.png")
    out_json = os.path.join(OUT_SUP_DIR, "motohacker_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "call": {"frames": [f"call_{i}" for i in range(5)], "fps": 8,  "loop": False},
        "gang": {"frames": [f"gang_{i}" for i in range(7)], "fps": 10, "loop": True},
        "wave": {"frames": ["wave_0", "wave_1"],            "fps": 6,  "loop": True},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "motohacker",
            "atlas": "assets/supreme/motohacker_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    # Preview contact sheet
    cols, cw, ch = 5, 220, 175
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    p_out = os.path.join(SCRATCH, "motohacker_supreme_preview.png")
    cv.save(p_out)
    print(f"Saved preview: {p_out} ({cv.size})")
    return entries


def make_preview(rps_entries, sup_entries):
    all_items = [(f"rps:{k}", im) for k, im, _ in rps_entries] + [(k, im) for k, im, _ in sup_entries]
    cols, cw, ch = 9, 175, 165
    rows = (len(all_items) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img) in enumerate(all_items):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 12, ch - 26), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 8 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    out = os.path.join(SCRATCH, "supreme_preview.png")
    cv.save(out)
    print(f"Saved preview: {out} ({cv.size})")


if __name__ == "__main__":
    build_sky()
    rps_e = build_rps_fx()
    sup_e = build_jobson_supreme()
    build_ratmaster_supreme()
    build_longneck_supreme()
    build_superautista_supreme()
    build_kadu_supreme()
    build_kazan_supreme()
    build_stinky_supreme()
    build_trespernas_supreme()
    build_motohacker_supreme()
    make_preview(rps_e, sup_e)
