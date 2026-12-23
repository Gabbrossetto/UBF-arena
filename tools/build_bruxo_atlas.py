#!/usr/bin/env python3
"""Rebuild sprite, portrait, stage, and Supreme assets for BRUXO ILLUMINATTI (bruxo)
and his NPC-only Phase 2 transformation DEMÔNIO (demonio).
Fixes:
  - Transparent alpha-valley splitting eliminates clipped neighbor pixels in U (special1), L (kick), and supreme
  - Uniform body scaling during supreme (portal / book_burst / close) so Bruxo no longer resizes awkwardly
  - Slightly tighter portal_fist height so special2 hand is well-proportioned
"""
import glob
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from build_supreme_assets import clean_alpha_bbox, scale_by_factor, scale_to_height, pack_atlas

B1 = glob.glob("/home/antigravity/upload/ea466aef-*")[0]
B2 = glob.glob("/home/antigravity/upload/13117b18-*")[0]
B3 = glob.glob("/home/antigravity/upload/a939ed23-*")[0]
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/0d7152d7-54d4-4f1d-aed4-94d2e5fd5a16/scratch"
os.makedirs(SCRATCH, exist_ok=True)


def crop_grid(path, cols, rows, x0=0, x1=None, y0=0, y1=None, clean=True, pad=0, row_bands=None):
    im = Image.open(path).convert("RGBA")
    W, H = im.size
    if x1 is None:
        x1 = W
    if y1 is None:
        y1 = H
    cw = (x1 - x0) / cols
    cells = []
    if row_bands is None:
        rh = (y1 - y0) / rows
        row_bands = [(y0 + r * rh, y0 + (r + 1) * rh) for r in range(rows)]
    for ry0, ry1 in row_bands:
        row_cells = []
        for c in range(cols):
            cx0 = max(0, int(round(x0 + c * cw)) - pad)
            cx1 = min(W, int(round(x0 + (c + 1) * cw)) + pad)
            cy0 = max(0, int(round(ry0)) - pad)
            cy1 = min(H, int(round(ry1)) + pad)
            sub = im.crop((cx0, cy0, cx1, cy1))
            if clean:
                sub = clean_alpha_bbox(sub)
            row_cells.append(sub)
        cells.append(row_cells)
    return cells


def find_alpha_valleys(im, y0, y1, n_cols, x0=0, x1=None, search_frac=0.45):
    """Split a horizontal strip of `n_cols` sprites on transparent background using minimum alpha valleys."""
    W, H = im.size
    if x1 is None:
        x1 = W
    px = im.load()
    counts = [0] * (x1 - x0)
    for x in range(x0, x1):
        c = 0
        for y in range(y0, y1, 2):
            if px[x, y][3] > 28:
                c += 1
        counts[x - x0] = c
    span = x1 - x0
    cuts = [x0]
    for i in range(1, n_cols):
        est = (span * i) / n_cols
        lo = max(1, int(est - span * search_frac / n_cols))
        hi = min(span - 1, int(est + span * search_frac / n_cols))
        best_x = min(range(lo, hi + 1), key=lambda k: (counts[k], abs(k - est)))
        cuts.append(x0 + best_x)
    cuts.append(x1)
    cells = []
    for i in range(n_cols):
        sub = im.crop((cuts[i], y0, cuts[i + 1], y1))
        cells.append(clean_alpha_bbox(sub))
    return cells


def smart_grid(path, cols, row_bands, x0=0, x1=None, search_frac=0.45):
    im = Image.open(path).convert("RGBA")
    return [find_alpha_valleys(im, ry0, ry1, cols, x0=x0, x1=x1, search_frac=search_frac) for ry0, ry1 in row_bands]


def make_contact_sheet(entries, out_path, cols=6, cw=140, ch=130):
    rows_n = (len(entries) + cols - 1) // cols
    cv = Image.new("RGBA", (cols * cw, rows_n * ch), (15, 23, 42, 255))
    d = ImageDraw.Draw(cv)
    for i, (label, img, _) in enumerate(entries):
        bx, by = (i % cols) * cw, (i // cols) * ch
        fit = img.copy()
        fit.thumbnail((cw - 10, ch - 24), Image.Resampling.LANCZOS)
        ox = bx + (cw - fit.width) // 2
        oy = by + ch - 6 - fit.height
        cv.paste(fit, (ox, oy), fit)
        d.text((bx + 4, by + 3), f"{label} ({img.width}x{img.height})", fill=(226, 232, 240, 255))
    cv.save(out_path)
    print(f"Saved preview: {out_path} ({cv.size})")


def make_preview_from_atlas(atlas, meta, anims, out_path):
    sample = []
    for aname, adata in anims.items():
        frames = adata["frames"]
        picks = [0]
        if len(frames) > 2:
            picks = [0, len(frames) // 2, len(frames) - 1]
        elif len(frames) == 2:
            picks = [0, 1]
        for idx in picks:
            fk = frames[idx]
            fr = meta[fk]
            crop = atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
            sample.append((fk, crop, None))
    make_contact_sheet(sample, out_path, cols=6)


def add_anim_to(entries, anims, name, cells, ref_h, target_h, fps=10, loop=True, center_y=False):
    sc = float(target_h) / max(1.0, float(ref_h))
    keys = []
    for i, c in enumerate(cells):
        img = scale_by_factor(c, sc)
        k = f"{name}_{i}"
        ay = round(img.height / 2, 1) if center_y else img.height
        entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": ay}))
        keys.append(k)
    anims[name] = {"frames": keys, "fps": fps, "loop": loop}


def build_bruxo():
    p_im = Image.open(os.path.join(B1, "Aproximar_rosto_de_pessoa_79c1a910.png")).convert("RGBA")
    p_crop = clean_alpha_bbox(p_im.crop((0, 10, 468, 448)))
    port_out = os.path.join(ROOT, "assets", "portraits", "bruxo.png")
    port_img = scale_to_height(p_crop, 320)
    port_img.save(port_out, optimize=True)
    print(f"Saved bruxo portrait: {port_out} ({port_img.size})")

    entries, anims = [], {}
    STD_H = 88.0

    # idle
    idle_rows = smart_grid(os.path.join(B2, "idle_28a47af6.png"), 6, [(20, 555), (575, 1110)])
    idle_cells = idle_rows[0] + idle_rows[1][:2]
    add_anim_to(entries, anims, "idle", idle_cells, idle_cells[0].height, STD_H, fps=6, loop=True)

    # walk / dash / jump / crouch — all scaled by standing walk reference so body size never changes!
    mv_rows = smart_grid(
        os.path.join(B1, "Creating_basic_movement_frames_e7ceb20c.png"),
        6, [(10, 365), (390, 740), (755, 1115)], x0=235, x1=1990
    )
    mv_ref = mv_rows[0][0].height
    add_anim_to(entries, anims, "walk", mv_rows[0], mv_ref, STD_H, fps=9, loop=True)
    add_anim_to(entries, anims, "dash", mv_rows[1], mv_ref, STD_H, fps=13, loop=True)
    add_anim_to(entries, anims, "jump", mv_rows[2][1:], mv_ref, STD_H, fps=10, loop=False)
    add_anim_to(entries, anims, "crouch", [mv_rows[2][1]], mv_ref, STD_H, fps=1, loop=True)

    # retreat & block (Illuminati golden triangle shield!), hit, heavy (book strike)
    dh_rows = smart_grid(
        os.path.join(B1, "defesa_hit_golpe_K_7414e68c.png"),
        6, [(10, 370), (390, 745), (755, 1115)], x0=235, x1=1990
    )
    dh_ref = dh_rows[0][0].height
    add_anim_to(entries, anims, "retreat", dh_rows[0][2:6], dh_ref, STD_H, fps=8, loop=True)
    add_anim_to(entries, anims, "block", dh_rows[0][2:6], dh_ref, STD_H, fps=8, loop=True)
    add_anim_to(entries, anims, "hit", dh_rows[1][:5], dh_ref, STD_H, fps=11, loop=False)
    add_anim_to(entries, anims, "heavy", dh_rows[2], dh_ref, STD_H, fps=13, loop=False)

    # light (J: fast close-range flames)
    j_rows = smart_grid(os.path.join(B2, "golpe_J_06d63564.png"), 6, [(180, 940)])
    add_anim_to(entries, anims, "light", j_rows[0], j_rows[0][0].height, STD_H, fps=16, loop=False)

    # kick (L: golden sword materialized) — exact alpha segments + clean separation of frame 4 sword tip & frame 5 boot!
    k_im = Image.open(os.path.join(B2, "Golpe_K_0da06223.png")).convert("RGBA")
    k_cells = [
        clean_alpha_bbox(k_im.crop((24, 190, 290, 940))),
        clean_alpha_bbox(k_im.crop((292, 190, 610, 940))),
        clean_alpha_bbox(k_im.crop((620, 190, 920, 940))),
        clean_alpha_bbox(k_im.crop((925, 190, 1222, 940))),
    ]
    # Frame 4 (1224..1650): clear frame 5's dark robe/boot in bottom-right (x>=1594, y>=612)
    f4 = k_im.crop((1224, 190, 1650, 940)).copy()
    f4_px = f4.load()
    for y in range(612 - 190, f4.height):
        for x in range(1594 - 1224, f4.width):
            f4_px[x, y] = (0, 0, 0, 0)
    k_cells.append(clean_alpha_bbox(f4))
    # Frame 5 (1592..1990): clear frame 4's golden sword tip in top-left (x<=1650, y<=615)
    f5 = k_im.crop((1592, 190, 1990, 940)).copy()
    f5_px = f5.load()
    for y in range(0, 616 - 190):
        for x in range(0, 1651 - 1592):
            f5_px[x, y] = (0, 0, 0, 0)
    k_cells.append(clean_alpha_bbox(f5))
    add_anim_to(entries, anims, "kick", k_cells, k_cells[0].height, STD_H, fps=13, loop=False)
    add_anim_to(entries, anims, "jump_kick", k_cells[2:6], k_cells[0].height, STD_H, fps=12, loop=False)

    # special1 (U: flaming goat head + projectile) — exact alpha-valley cuts!
    sp1_im = Image.open(os.path.join(B1, "especial_1_U_f28e5200.png")).convert("RGBA")
    sp1_top = find_alpha_valleys(sp1_im, 120, 585, 6, x0=10, x1=1990, search_frac=0.55)
    sp1_bot_segs = [(76, 278), (333, 597), (632, 946), (980, 1300), (1334, 1626), (1663, 1942)]
    sp1_bot = [clean_alpha_bbox(sp1_im.crop((a, 715, b, 1085))) for a, b in sp1_bot_segs]
    add_anim_to(entries, anims, "special1", sp1_top, sp1_top[0].height, STD_H, fps=12, loop=False)
    add_anim_to(entries, anims, "projectile", sp1_bot[:5], sp1_bot[2].height, 56, fps=12, loop=True, center_y=True)

    # special2 (I: portal punch + rising blue fist)
    sp2_rows = smart_grid(os.path.join(B2, "especial_2_I_ba8a4600.png"), 6, [(12, 540), (575, 1110)])
    add_anim_to(entries, anims, "special2", sp2_rows[0], sp2_rows[0][0].height, STD_H, fps=9, loop=False)
    add_anim_to(entries, anims, "portal_fist", sp2_rows[1], sp2_rows[1][4].height, 102, fps=11, loop=False)

    # super (riding demonic goat dash) — normalized by standing Bruxo in frame 0 to STD_H!
    sup_rows = smart_grid(os.path.join(B3, "SUPER_DASH_BODE_8a3cdf6b.png"), 6, [(40, 560), (565, 1085)])
    sup_cells = sup_rows[0] + sup_rows[1]
    add_anim_to(entries, anims, "super", sup_cells, sup_cells[0].height, STD_H, fps=12, loop=False)

    # ko & win — normalized by standing Bruxo in frame 0 to STD_H (aura expands above naturally!)
    kw_rows = smart_grid(os.path.join(B1, "derrota_e_comemoração_e25eab72.png"), 6, [(20, 445), (470, 1115)])
    add_anim_to(entries, anims, "ko", kw_rows[0], kw_rows[0][0].height, STD_H, fps=7, loop=False)
    add_anim_to(entries, anims, "win", kw_rows[1], kw_rows[1][0].height, STD_H, fps=6, loop=False)

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(ROOT, "assets", "sprites", "bruxo.png")
    out_json = os.path.join(ROOT, "assets", "sprites", "bruxo.json")
    atlas.save(out_png, optimize=True)
    with open(out_json, "w") as f:
        json.dump({
            "id": "bruxo",
            "atlas": "assets/sprites/bruxo.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved bruxo atlas: {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")
    make_preview_from_atlas(atlas, meta, anims, os.path.join(SCRATCH, "bruxo_preview.png"))


def build_demonio():
    STD_H = 104.0
    s_base = crop_grid(os.path.join(B1, "Demonic_goat_sprite_sheet_b374ca91.png"), 6, 3, y0=6, y1=750)
    s_claw = crop_grid(os.path.join(B1, "Demonic_goat_sprite_sheet_combat…_6a63b0d8.png"), 6, 3, y0=6, y1=750)
    s_spin = crop_grid(os.path.join(B1, "Demonic_goat_fighting_sprite_sheet_c3d5cc16.png"), 6, 3, y0=6, y1=750)
    s_jump = crop_grid(os.path.join(B2, "Pixel_art_goat_sprite_sheet_cd42ebb5.png"), 6, 3, y0=6, y1=750)
    s_kick = crop_grid(os.path.join(B2, "Pixel_art_goat_fighting_sprite_9f1cd83f.png"), 6, 3, y0=6, y1=750)
    s_slam = crop_grid(os.path.join(B2, "Pixel_art_goat_fighting_sprite_f6af0572.png"), 6, 3, y0=6, y1=750)
    s_jab  = crop_grid(os.path.join(B2, "Pixel_art_goat_fighting_sprite_77ecb4c3.png"), 6, 3, y0=6, y1=750)

    port_out = os.path.join(ROOT, "assets", "portraits", "demonio.png")
    port_img = scale_to_height(s_base[2][4], 320)
    port_img.save(port_out, optimize=True)
    print(f"Saved demonio portrait: {port_out} ({port_img.size})")

    entries, anims = [], {}
    ref_h = s_base[0][0].height
    add_anim_to(entries, anims, "idle", s_base[0], ref_h, STD_H, fps=6, loop=True)
    add_anim_to(entries, anims, "walk", s_base[1], ref_h, STD_H, fps=9, loop=True)
    add_anim_to(entries, anims, "block", s_base[2][:3], ref_h, STD_H, fps=6, loop=True)
    add_anim_to(entries, anims, "win", s_base[2][3:6] + s_jump[2][:3], ref_h, STD_H + 4, fps=7, loop=False)
    add_anim_to(entries, anims, "dash", s_claw[1], ref_h, STD_H, fps=13, loop=True)
    add_anim_to(entries, anims, "crouch", [s_spin[2][0], s_spin[2][5]], ref_h, STD_H, fps=3, loop=True)
    add_anim_to(entries, anims, "jump", s_jump[0], ref_h, STD_H + 8, fps=10, loop=False)
    add_anim_to(entries, anims, "jump_kick", s_spin[2][1:6], ref_h, STD_H + 6, fps=11, loop=False)
    add_anim_to(entries, anims, "hit", s_jump[1][3:6], ref_h, STD_H, fps=9, loop=False)
    add_anim_to(entries, anims, "ko", s_jump[2][3:6], ref_h, STD_H, fps=6, loop=False)
    add_anim_to(entries, anims, "light", s_jab[0], ref_h, STD_H, fps=13, loop=False)
    add_anim_to(entries, anims, "kick", s_kick[0], ref_h, STD_H, fps=12, loop=False)
    add_anim_to(entries, anims, "heavy", s_claw[0], ref_h, STD_H, fps=12, loop=False)
    add_anim_to(entries, anims, "special1", s_slam[2], ref_h, STD_H + 8, fps=11, loop=False)
    add_anim_to(entries, anims, "special2", s_claw[2], ref_h, STD_H + 10, fps=12, loop=False)
    add_anim_to(entries, anims, "super", s_spin[1] + s_jab[1], ref_h, STD_H + 10, fps=13, loop=False)

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(ROOT, "assets", "sprites", "demonio.png")
    out_json = os.path.join(ROOT, "assets", "sprites", "demonio.json")
    atlas.save(out_png, optimize=True)
    with open(out_json, "w") as f:
        json.dump({
            "id": "demonio",
            "atlas": "assets/sprites/demonio.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved demonio atlas: {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")
    make_preview_from_atlas(atlas, meta, anims, os.path.join(SCRATCH, "demonio_preview.png"))


def build_supreme_and_stage():
    bg_src = Image.open(os.path.join(B2, "Illuminati_summoning_circle_igni…_bf9eaabb.jpg")).convert("RGB")
    bg_out = bg_src.resize((1280, 720), Image.Resampling.LANCZOS)
    bg_path = os.path.join(ROOT, "assets", "supreme", "illuminati_book.jpg")
    bg_out.save(bg_path, quality=88, optimize=True)
    print(f"Saved illuminati_book stage: {bg_path} ({bg_out.size}, {os.path.getsize(bg_path)} bytes)")

    entries, anims = [], {}

    # 1. Portrait cut-in (12 clean frames)
    port_rows = smart_grid(os.path.join(B3, "Wizard_casting_spell_sprite_sheet_f96eb0cc.png"), 6, [(12, 550), (575, 1110)])
    port_cells = port_rows[0] + port_rows[1]
    for i, c in enumerate(port_cells):
        img = scale_to_height(c, 190)
        k = f"portrait_{i}"
        entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
    anims["portrait"] = {"frames": [f"portrait_{i}" for i in range(len(port_cells))], "fps": 11, "loop": False}

    # Consistent supreme character height matching normal Bruxo STD_H = 88!
    SUP_H = 88.0

    # 2. Portal suck (alpha-valley cuts so NO clipped neighbor edges, scaled uniformly by standing body height!)
    p_rows = smart_grid(os.path.join(B3, "Pixel_art_wizard_summoning_portal_81a9c0d5.png"), 6, [(12, 550), (575, 1110)], search_frac=0.50)
    portal_cells = p_rows[0] + p_rows[1]
    add_anim_to(entries, anims, "portal", portal_cells, portal_cells[0].height, SUP_H, fps=11, loop=False)

    # 3. Book burst (exact clean segments, uniform scale matching Bruxo!)
    b_rows = smart_grid(os.path.join(B2, "Pixel_art_wizard_spell_sheet_c71fb47b.png"), 6, [(12, 550), (575, 1110)], search_frac=0.45)
    burst_cells = b_rows[0] + b_rows[1]
    add_anim_to(entries, anims, "book_burst", burst_cells, burst_cells[0].height, SUP_H, fps=10, loop=False)

    # 4. Closing spellbook (exact clean segments, uniform scale matching Bruxo!)
    c_rows = smart_grid(os.path.join(B3, "Wizard_closing_spellbook_in_victory_764bb136.png"), 6, [(12, 550), (575, 1110)], search_frac=0.45)
    close_cells = c_rows[0] + c_rows[1]
    add_anim_to(entries, anims, "close", close_cells, close_cells[11].height, SUP_H, fps=11, loop=False)

    # 5. Boss Phase 2 Transformation
    tf_rows = smart_grid(os.path.join(B3, "Wizard_transforms_into_demonic_goat_044ed254.png"), 6, [(6, 375), (385, 750)], search_frac=0.45)
    tf_cells = tf_rows[0] + tf_rows[1]
    add_anim_to(entries, anims, "transform", tf_cells, tf_cells[0].height, 110, fps=8, loop=False)

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(ROOT, "assets", "supreme", "bruxo_supreme.png")
    out_json = os.path.join(ROOT, "assets", "supreme", "bruxo_supreme.json")
    atlas.save(out_png, optimize=True)
    with open(out_json, "w") as f:
        json.dump({
            "id": "bruxo_supreme",
            "atlas": "assets/supreme/bruxo_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved bruxo supreme atlas: {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")
    make_preview_from_atlas(atlas, meta, anims, os.path.join(SCRATCH, "bruxo_supreme_preview.png"))


if __name__ == "__main__":
    build_bruxo()
    build_demonio()
    build_supreme_and_stage()
    print("DONE!")
