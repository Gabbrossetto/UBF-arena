#!/usr/bin/env python3
"""Build all sprite, portrait, stage, and Supreme assets for BRUXO ILLUMINATTI (bruxo)
and his NPC-only Phase 2 transformation DEMÔNIO (demonio).
Pure Python + Pillow (no numpy/scipy).
Outputs:
  - assets/portraits/bruxo.png
  - assets/portraits/demonio.png
  - assets/sprites/bruxo.png + .json
  - assets/sprites/demonio.png + .json
  - assets/supreme/bruxo_supreme.png + .json
  - assets/supreme/illuminati_book.jpg
  - <scratch>/bruxo_preview.png
  - <scratch>/demonio_preview.png
  - <scratch>/bruxo_supreme_preview.png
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


def flat_grid(path, cols, rows, **kwargs):
    return [c for r in crop_grid(path, cols, rows, **kwargs) for c in r]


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


def split_row_by_alpha(img, expected_n=6, min_alpha=24):
    """Split a horizontal sprite strip into `expected_n` sprites using empty columns (or fall back to uniform)."""
    w, h = img.size
    px = img.load()
    # Build column occupancy
    col_occ = [False] * w
    for x in range(w):
        for y in range(h):
            if px[x, y][3] >= min_alpha:
                col_occ[x] = True
                break
    # Find contiguous segments
    segs = []
    in_seg = False
    start = 0
    for x in range(w):
        if col_occ[x] and not in_seg:
            in_seg = True
            start = x
        elif not col_occ[x] and in_seg:
            in_seg = False
            if x - start >= 18:
                segs.append((start, x))
    if in_seg and w - start >= 18:
        segs.append((start, w))
    # Merge tiny gaps inside a single pose if there are more segments than expected
    while len(segs) > expected_n:
        best_i = min(range(len(segs) - 1), key=lambda i: segs[i + 1][0] - segs[i][1])
        segs[best_i] = (segs[best_i][0], segs[best_i + 1][1])
        segs.pop(best_i + 1)
    if len(segs) != expected_n:
        cw = w / expected_n
        return [clean_alpha_bbox(img.crop((int(c * cw), 0, int((c + 1) * cw), h))) for c in range(expected_n)]
    return [clean_alpha_bbox(img.crop((max(0, x0 - 2), 0, min(w, x1 + 2), h))) for x0, x1 in segs]


def smart_grid(path, cols, row_bands, x0=0, x1=None):
    im = Image.open(path).convert("RGBA")
    W, H = im.size
    if x1 is None:
        x1 = W
    out_rows = []
    # Quick helper: remove white background per row strip
    for ry0, ry1 in row_bands:
        strip = im.crop((x0, ry0, x1, ry1))
        # Flood-like white cleanup using build_supreme_assets logic on the strip
        s_px = strip.load()
        sw, sh = strip.size
        for y in range(sh):
            for x in range(sw):
                r, g, b, a = s_px[x, y]
                if a > 0 and r > 240 and g > 240 and b > 240:
                    s_px[x, y] = (r, g, b, 0)
        out_rows.append(split_row_by_alpha(strip, expected_n=cols))
    return out_rows


def build_bruxo():
    # 1. Portrait (crop out the "FRONT" label on the right)
    p_im = Image.open(os.path.join(B1, "Aproximar_rosto_de_pessoa_79c1a910.png")).convert("RGBA")
    p_crop = clean_alpha_bbox(p_im.crop((0, 10, 468, 448)))
    port_out = os.path.join(ROOT, "assets", "portraits", "bruxo.png")
    port_img = scale_to_height(p_crop, 320)
    port_img.save(port_out, optimize=True)
    print(f"Saved bruxo portrait: {port_out} ({port_img.size})")

    entries, anims = [], {}
    STD_H = 88.0  # normal light wizard height

    # idle (idle_28a47af6.png: 2000x1125, 6x2)
    idle_rows = smart_grid(os.path.join(B2, "idle_28a47af6.png"), 6, [(20, 555), (575, 1110)])
    idle_cells = idle_rows[0] + idle_rows[1][:2]
    add_anim_to(entries, anims, "idle", idle_cells, idle_cells[0].height, STD_H, fps=6, loop=True)

    # walk / dash / jump (Creating_basic_movement_frames_e7ceb20c.png: labels left x0=235)
    mv_rows = smart_grid(
        os.path.join(B1, "Creating_basic_movement_frames_e7ceb20c.png"),
        6, [(10, 365), (390, 740), (755, 1115)], x0=235, x1=1990
    )
    add_anim_to(entries, anims, "walk", mv_rows[0], mv_rows[0][0].height, STD_H, fps=9, loop=True)
    add_anim_to(entries, anims, "dash", mv_rows[1], mv_rows[1][0].height, STD_H, fps=13, loop=True)
    add_anim_to(entries, anims, "jump", mv_rows[2][1:], mv_rows[2][0].height, STD_H, fps=10, loop=False)
    add_anim_to(entries, anims, "crouch", [mv_rows[2][1]], mv_rows[2][0].height, STD_H, fps=1, loop=True)

    # block / hit / heavy (book strike) (defesa_hit_golpe_K_7414e68c.png: labels left x0=235)
    dh_rows = smart_grid(
        os.path.join(B1, "defesa_hit_golpe_K_7414e68c.png"),
        6, [(10, 370), (390, 745), (755, 1115)], x0=235, x1=1990
    )
    add_anim_to(entries, anims, "block", dh_rows[0], dh_rows[0][0].height, STD_H, fps=8, loop=True)
    add_anim_to(entries, anims, "hit", dh_rows[1][:5], dh_rows[1][0].height, STD_H, fps=11, loop=False)
    add_anim_to(entries, anims, "heavy", dh_rows[2], dh_rows[2][5].height, STD_H, fps=13, loop=False)

    # light (J: fireball cast, golpe_J_06d63564.png: 2000x1125, 6x1)
    j_rows = smart_grid(os.path.join(B2, "golpe_J_06d63564.png"), 6, [(180, 940)])
    add_anim_to(entries, anims, "light", j_rows[0], j_rows[0][0].height, STD_H, fps=14, loop=False)

    # kick (K: golden sword materialized, Golpe_K_0da06223.png: 2000x1125, exact manual cuts)
    k_im = Image.open(os.path.join(B2, "Golpe_K_0da06223.png")).convert("RGBA")
    k_xs = [0, 310, 625, 930, 1265, 1665, 2000]
    k_cells = [clean_alpha_bbox(k_im.crop((k_xs[i], 200, k_xs[i + 1], 930))) for i in range(6)]
    add_anim_to(entries, anims, "kick", k_cells, k_cells[0].height, STD_H, fps=13, loop=False)
    add_anim_to(entries, anims, "jump_kick", k_cells[2:6], k_cells[0].height, STD_H, fps=12, loop=False)

    # special1 (U: flaming goat head + projectile, especial_1_U_f28e5200.png: 2000x1125, 6x2 with top headers)
    sp1_rows = smart_grid(
        os.path.join(B1, "especial_1_U_f28e5200.png"),
        6, [(115, 585), (710, 1085)], x0=10, x1=1990
    )
    add_anim_to(entries, anims, "special1", sp1_rows[0], sp1_rows[0][0].height, STD_H, fps=12, loop=False)
    add_anim_to(entries, anims, "projectile", sp1_rows[1][:5], sp1_rows[1][2].height, 58, fps=12, loop=True, center_y=True)

    # special2 (I: portal punch + rising blue fist, especial_2_I_ba8a4600.png: 2000x1125, 6x2)
    sp2_rows = smart_grid(os.path.join(B2, "especial_2_I_ba8a4600.png"), 6, [(12, 540), (575, 1110)])
    add_anim_to(entries, anims, "special2", sp2_rows[0], sp2_rows[0][0].height, STD_H, fps=9, loop=False)
    add_anim_to(entries, anims, "portal_fist", sp2_rows[1], sp2_rows[1][4].height, 130, fps=11, loop=False)

    # super (riding demonic goat dash, SUPER_DASH_BODE_8a3cdf6b.png: 2000x1125, 6x2)
    sup_rows = smart_grid(os.path.join(B3, "SUPER_DASH_BODE_8a3cdf6b.png"), 6, [(40, 560), (565, 1085)])
    sup_cells = sup_rows[0] + sup_rows[1]
    add_anim_to(entries, anims, "super", sup_cells, sup_cells[0].height, STD_H + 14, fps=12, loop=False)

    # ko & win (derrota_e_comemoração_e25eab72.png: 2000x1125, 6x2 — tighter row split to avoid demon horns leaking into ko!)
    kw_rows = smart_grid(os.path.join(B1, "derrota_e_comemoração_e25eab72.png"), 6, [(20, 445), (470, 1115)])
    add_anim_to(entries, anims, "ko", kw_rows[0], kw_rows[0][0].height, STD_H, fps=7, loop=False)
    add_anim_to(entries, anims, "win", kw_rows[1], kw_rows[1][0].height, STD_H + 46, fps=6, loop=False)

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
    STD_H = 104.0  # imposing heavy demon height

    # Basic sheets (all 1344x756, 6x3)
    s_base = crop_grid(os.path.join(B1, "Demonic_goat_sprite_sheet_b374ca91.png"), 6, 3, y0=6, y1=750)
    s_claw = crop_grid(os.path.join(B1, "Demonic_goat_sprite_sheet_combat…_6a63b0d8.png"), 6, 3, y0=6, y1=750)
    s_spin = crop_grid(os.path.join(B1, "Demonic_goat_fighting_sprite_sheet_c3d5cc16.png"), 6, 3, y0=6, y1=750)
    s_jump = crop_grid(os.path.join(B2, "Pixel_art_goat_sprite_sheet_cd42ebb5.png"), 6, 3, y0=6, y1=750)
    s_kick = crop_grid(os.path.join(B2, "Pixel_art_goat_fighting_sprite_9f1cd83f.png"), 6, 3, y0=6, y1=750)
    s_slam = crop_grid(os.path.join(B2, "Pixel_art_goat_fighting_sprite_f6af0572.png"), 6, 3, y0=6, y1=750)
    s_jab  = crop_grid(os.path.join(B2, "Pixel_art_goat_fighting_sprite_77ecb4c3.png"), 6, 3, y0=6, y1=750)

    # Portrait (roaring demonic goat)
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

    # Heavy physical attacks
    add_anim_to(entries, anims, "light", s_jab[0], ref_h, STD_H, fps=13, loop=False)      # heavy jab
    add_anim_to(entries, anims, "kick", s_kick[0], ref_h, STD_H, fps=12, loop=False)      # front hoof kick
    add_anim_to(entries, anims, "heavy", s_claw[0], ref_h, STD_H, fps=12, loop=False)     # furious claw combo
    add_anim_to(entries, anims, "special1", s_slam[2], ref_h, STD_H + 8, fps=11, loop=False)  # earthquake ground slam
    add_anim_to(entries, anims, "special2", s_claw[2], ref_h, STD_H + 10, fps=12, loop=False) # brutal uppercut
    add_anim_to(entries, anims, "super", s_spin[1] + s_jab[1], ref_h, STD_H + 10, fps=13, loop=False) # demon rampage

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
    # Illuminati book interior stage background
    bg_src = Image.open(os.path.join(B2, "Illuminati_summoning_circle_igni…_bf9eaabb.jpg")).convert("RGB")
    bg_out = bg_src.resize((1280, 720), Image.Resampling.LANCZOS)
    bg_path = os.path.join(ROOT, "assets", "supreme", "illuminati_book.jpg")
    bg_out.save(bg_path, quality=88, optimize=True)
    print(f"Saved illuminati_book stage: {bg_path} ({bg_out.size}, {os.path.getsize(bg_path)} bytes)")

    entries, anims = [], {}

    # 1. Portrait cut-in (Wizard_casting_spell_sprite_sheet_f96eb0cc.png: 2000x1125, 6x2)
    port_cells = flat_grid(os.path.join(B3, "Wizard_casting_spell_sprite_sheet_f96eb0cc.png"), 6, 2, y0=12, y1=1112, clean=True)
    for i, c in enumerate(port_cells):
        img = scale_to_height(c, 190)
        k = f"portrait_{i}"
        entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
    anims["portrait"] = {"frames": [f"portrait_{i}" for i in range(len(port_cells))], "fps": 11, "loop": False}

    # 2. Portal suck (Pixel_art_wizard_summoning_portal_81a9c0d5.png: 2000x1125, 6x2)
    portal_cells = flat_grid(os.path.join(B3, "Pixel_art_wizard_summoning_portal_81a9c0d5.png"), 6, 2, y0=12, y1=1112)
    add_anim_to(entries, anims, "portal", portal_cells, portal_cells[0].height, 118, fps=11, loop=False)

    # 3. Book burst inside the grimoire (Pixel_art_wizard_spell_sheet_c71fb47b.png: 2000x1125, 6x2)
    burst_cells = flat_grid(os.path.join(B2, "Pixel_art_wizard_spell_sheet_c71fb47b.png"), 6, 2, y0=12, y1=1112)
    add_anim_to(entries, anims, "book_burst", burst_cells, burst_cells[0].height, 128, fps=10, loop=False)

    # 4. Closing spellbook (Wizard_closing_spellbook_in_victory_764bb136.png: 2000x1125, 6x2)
    close_cells = flat_grid(os.path.join(B3, "Wizard_closing_spellbook_in_victory_764bb136.png"), 6, 2, y0=12, y1=1112)
    add_anim_to(entries, anims, "close", close_cells, close_cells[0].height, 118, fps=11, loop=False)

    # 5. Boss Phase 2 Transformation (Wizard_transforms_into_demonic_goat_044ed254.png: 1344x756, 6x2)
    tf_cells = flat_grid(os.path.join(B3, "Wizard_transforms_into_demonic_goat_044ed254.png"), 6, 2, y0=6, y1=750)
    add_anim_to(entries, anims, "transform", tf_cells, tf_cells[0].height, 126, fps=8, loop=False)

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
