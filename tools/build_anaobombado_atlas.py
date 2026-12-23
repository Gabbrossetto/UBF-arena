#!/usr/bin/env python3
"""Rebuild all sprite, portrait, and Supreme assets for ANÃO BOMBADO (anaobombado).
Fixes:
  - crouch = actual squat animation (63ef2661 frames 6..9, numbers cropped off), NOT pull-up bar
  - retreat + block = holding dumbbells in front of face (dc62c196 frames 6..11)
  - light = quick dumbbell bicep curl (6961cdc1 frames 0..5)
  - heavy = fierce heavy dumbbell curl/smash (6961cdc1 frames 6..11)
  - super = throwing syringe dart (288cb50b full unclipped 4x3 cells, frames 0..8)
  - supreme lift = 4b73042a is 3 cols x 4 rows (NOT 4x3!) — zero clipping/bleeding!
  - supreme projectile = giant earth/grass slab (Anão_jogando_rocha_gigante_0fed0a5d.png, 5 frames)
"""
import glob
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from build_supreme_assets import clean_alpha_bbox, split_grid_cells, scale_by_factor, scale_to_height, pack_atlas

B1 = glob.glob("/home/antigravity/upload/9002c339-*")[0]
B2 = glob.glob("/home/antigravity/upload/9f6f9d2b-*")[0]
SLAB_PATH = glob.glob("/home/antigravity/upload/ebbcbd31-*/Anão_jogando_rocha_gigante_*.png")[0]
SQUAT_PATH = "/home/antigravity/upload/d093bd1a-2fea-4073-af4f-fb3a6e59ee61/photo-20261223-082244-417y43.png"
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/0d7152d7-54d4-4f1d-aed4-94d2e5fd5a16/scratch"
os.makedirs(SCRATCH, exist_ok=True)


def flat_grid(path, y_bands, cols):
    im = Image.open(path).convert("RGBA")
    rows = split_grid_cells(im, y_bands, cols)
    return [c for r in rows for c in r]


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


def build_fighter_and_portrait():
    # 1. Portrait (center figure holding dumbbell & syringe)
    sel = Image.open(os.path.join(B2, "Holding_dumbbell_and_syringe_bcf46f62.png")).convert("RGBA")
    mid = clean_alpha_bbox(sel.crop((660, 40, 1400, 1110)))
    port_out = os.path.join(ROOT, "assets", "portraits", "anaobombado.png")
    port_img = scale_to_height(mid, 320)
    port_img.save(port_out, optimize=True)
    print(f"Saved portrait: {port_out} ({port_img.size})")

    entries = []
    anims = {}

    def add_anim(name, cells, ref_h, target_h, fps=10, loop=True, center_y=False):
        sc = float(target_h) / max(1.0, float(ref_h))
        keys = []
        for i, c in enumerate(cells):
            img = scale_by_factor(c, sc)
            k = f"{name}_{i}"
            ay = round(img.height / 2, 1) if center_y else img.height
            entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": ay}))
            keys.append(k)
        anims[name] = {"frames": keys, "fps": fps, "loop": loop}

    # Short stocky dwarf height (70px * scale 2.0 = 140px on screen vs ~185-205px normal fighters!)
    STD_H = 70.0

    # 2. idle: flexing/breathing pose
    flex_cells = flat_grid(os.path.join(B1, "Dwarf_flexing_sprite_sheet_176e1c32.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("idle", flex_cells[0:4] + flex_cells[4:6], flex_cells[0].height, STD_H, fps=6, loop=True)

    # 3. walk + retreat + block (dc62c196: row 0 = walk forward, frames 6..11 = dumbbells in front of face!)
    walk_cells = flat_grid(os.path.join(B2, "Muscular_dwarf_walking_cycle_spr…_dc62c196.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("walk", walk_cells[0:4], walk_cells[0].height, STD_H, fps=9, loop=True)
    add_anim("retreat", walk_cells[6:12], walk_cells[0].height, STD_H, fps=8, loop=True)
    add_anim("block", walk_cells[6:10], walk_cells[0].height, STD_H, fps=6, loop=True)

    # 4. crouch: USER-UPLOADED BARBELL SQUAT (photo-20261223-082244-417y43.png, 1024x576, 4x3, numbers cropped off!)
    squat_cells = flat_grid(SQUAT_PATH, [(0, 174), (192, 366), (384, 558)], 4)
    add_anim("crouch", [squat_cells[5], squat_cells[6], squat_cells[7], squat_cells[8]], squat_cells[0].height, STD_H, fps=7, loop=True)

    # 5. light + heavy: dumbbell bicep curls (6961cdc1: frames 0..5 quick curl, frames 6..11 fierce heavy smash!)
    curl_cells = flat_grid(os.path.join(B1, "Dwarf_performing_dumbbell_bicep_…_6961cdc1.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("light", curl_cells[0:6], curl_cells[0].height, STD_H, fps=16, loop=False)
    add_anim("heavy", curl_cells[6:12], curl_cells[0].height, STD_H, fps=13, loop=False)

    # 6. special1: Barbell Pull-up / Overhead Slam (0bb820fb — barbell rises above head so +10px preserves dwarf body!)
    bar_cells = flat_grid(os.path.join(B1, "Dwarf_doing_pull-up_sprites_0bb820fb.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("special1", bar_cells[0:4] + bar_cells[8:12], bar_cells[4].height, STD_H + 10, fps=11, loop=False)

    # 7. dash: Gym Rowing Machine dash (seated body ~86% of standing height so head/torso match!)
    row_cells = flat_grid(os.path.join(B2, "Dwarf_using_gym_rowing_machine_e96d79bb.png"), [(0, 189), (189, 378), (378, 567), (567, 756)], 3)
    add_anim("dash", row_cells[0:9], row_cells[0].height, STD_H * 0.86, fps=14, loop=True)

    # 8. jump + jump_kick (9c5beb9b)
    jump_cells = flat_grid(os.path.join(B2, "Muscular_dwarf_jumping_sprite_sheet_9c5beb9b.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("jump", jump_cells[0:8], jump_cells[0].height, STD_H, fps=10, loop=False)
    add_anim("jump_kick", jump_cells[8:12], jump_cells[0].height, STD_H, fps=11, loop=False)

    # 9. hit: hurt frames from 9dfdac88 (frames 6..9, normalized by standing frame 0)
    hurt_cells = flat_grid(os.path.join(B1, "Dwarf_fighting_game_sprite_sheet_9dfdac88.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("hit", hurt_cells[6:10], hurt_cells[0].height, STD_H, fps=10, loop=False)

    # 10. ko: defeat animation (e6240a48, loop: false!)
    ko_cells = flat_grid(os.path.join(B1, "Dwarf_defeat_animation_sprite_sheet_e6240a48.png"), [(0, 298), (298, 535), (535, 756)], 4)
    add_anim("ko", ko_cells, ko_cells[0].height, STD_H, fps=8, loop=False)

    # 11. win: injecting steroid syringe & getting HUGE (1b249933, loop: false!)
    win_cells = flat_grid(os.path.join(B1, "Dwarf_injecting_syringe_victory_…_1b249933.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("win", win_cells, win_cells[0].height, STD_H, fps=7, loop=False)

    # 12. kick: leg extension machine (seated body ~90% of standing height)
    kick_cells = flat_grid(os.path.join(B1, "Dwarf_kicking_fighting_game_sprites_396670fc.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("kick", kick_cells[0:10], kick_cells[0].height, STD_H * 0.90, fps=14, loop=False)

    # 13. special2: anti-air Leg Press (seated machine ~96% of standing height)
    leg_cells = flat_grid(os.path.join(B1, "Dwarf_performing_leg_press_attack_a43bab74.png"), [(0, 240), (240, 502), (502, 756)], 4)
    add_anim("special2", leg_cells[0:10], leg_cells[0].height, STD_H * 0.96, fps=14, loop=False)

    # 14. super: throwing glowing syringe dart (288cb50b — full unclipped 4x3 cells!)
    throw_cells = flat_grid(os.path.join(B2, "Dwarf_throwing_syringe_dart_sprite_288cb50b.png"), [(0, 252), (252, 504), (504, 756)], 4)
    add_anim("super", throw_cells[0:8], throw_cells[0].height, STD_H, fps=12, loop=False)

    # 15. projectile: glowing green steroid syringe dart (4dced508)
    proj_raw = clean_alpha_bbox(Image.open(os.path.join(B2, "Glowing_syringe_dart_projectile_…_4dced508.png")).convert("RGBA"))
    proj_img = scale_to_height(proj_raw, 30)
    entries.append(("projectile_0", proj_img, {"ax": round(proj_img.width / 2, 1), "ay": round(proj_img.height / 2, 1)}))
    anims["projectile"] = {"frames": ["projectile_0"], "fps": 1, "loop": True}

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(ROOT, "assets", "sprites", "anaobombado.png")
    out_json = os.path.join(ROOT, "assets", "sprites", "anaobombado.json")
    atlas.save(out_png, optimize=True)
    with open(out_json, "w") as f:
        json.dump({
            "id": "anaobombado",
            "atlas": "assets/sprites/anaobombado.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved fighter atlas: {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    sample = []
    for aname, adata in anims.items():
        fk = adata["frames"][0]
        fr = meta[fk]
        crop = atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
        sample.append((f"{aname}({len(adata['frames'])})", crop, None))
        if len(adata["frames"]) > 2:
            fk2 = adata["frames"][len(adata["frames"]) // 2]
            fr2 = meta[fk2]
            crop2 = atlas.crop((fr2["x"], fr2["y"], fr2["x"] + fr2["w"], fr2["y"] + fr2["h"]))
            sample.append((f"{aname}[mid]", crop2, None))
    make_contact_sheet(sample, os.path.join(SCRATCH, "anaobombado_preview.png"))


def build_supreme():
    entries, anims = [], {}

    # 1. Portrait cut-in (165c82e8, 4x3)
    p_cells = flat_grid(os.path.join(B1, "Dwarf_powering_up_sprite_sheet_165c82e8.png"), [(0, 252), (252, 504), (504, 756)], 4)
    p_ref = float(p_cells[0].height)
    for i, c in enumerate(p_cells):
        img = scale_by_factor(c, 180.0 / p_ref)
        k = f"portrait_{i}"
        entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
    anims["portrait"] = {"frames": [f"portrait_{i}" for i in range(len(p_cells))], "fps": 11, "loop": False}

    # 2. Lifting & throwing chunk of arena (4b73042a is 3 COLS x 4 ROWS = 12 frames!)
    l_cells = flat_grid(os.path.join(B2, "Muscular_dwarf_performing_seismi…_4b73042a.png"), [(0, 189), (189, 378), (378, 567), (567, 756)], 3)
    l_ref = float(l_cells[4].height)  # standing height reference matching STD_H = 70!
    for i, c in enumerate(l_cells):
        img = scale_by_factor(c, 70.0 / l_ref)
        k = f"lift_{i}"
        entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": img.height}))
    anims["lift"] = {"frames": [f"lift_{i}" for i in range(len(l_cells))], "fps": 9, "loop": False}

    # 3. User-provided GIANT EARTH SLAB projectile (5 horizontal frames, bottom text cropped off!)
    slab_im = Image.open(SLAB_PATH).convert("RGBA")
    sw, sh = slab_im.size
    col_w = sw / 5.0
    slab_keys = []
    for i in range(5):
        cell = slab_im.crop((int(round(i * col_w)), int(sh * 0.16), int(round((i + 1) * col_w)), int(sh * 0.70)))
        cleaned = clean_alpha_bbox(cell)
        img = scale_to_height(cleaned, 152)
        k = f"slab_{i}"
        entries.append((k, img, {"ax": round(img.width / 2, 1), "ay": round(img.height / 2, 1)}))
        slab_keys.append(k)
    anims["slab"] = {"frames": slab_keys, "fps": 8, "loop": False}

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(ROOT, "assets", "supreme", "anaobombado_supreme.png")
    out_json = os.path.join(ROOT, "assets", "supreme", "anaobombado_supreme.json")
    atlas.save(out_png, optimize=True)
    with open(out_json, "w") as f:
        json.dump({
            "id": "anaobombado_supreme",
            "atlas": "assets/supreme/anaobombado_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved supreme atlas: {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")

    sample = []
    for k in ["portrait_0", "portrait_6", "portrait_11", "lift_0", "lift_5", "lift_8", "lift_11", "slab_0", "slab_2", "slab_4"]:
        fr = meta[k]
        crop = atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
        sample.append((k, crop, None))
    make_contact_sheet(sample, os.path.join(SCRATCH, "anaobombado_supreme_preview.png"), cols=5)


if __name__ == "__main__":
    build_fighter_and_portrait()
    build_supreme()
    print("DONE!")
