#!/usr/bin/env python3
"""Build all sprite, portrait, and Supreme assets for ANÃO BOMBADO (anaobombado).
Pure Python + Pillow (no numpy/scipy).
Outputs:
  - assets/sprites/anaobombado.png + .json
  - assets/portraits/anaobombado.png
  - assets/supreme/anaobombado_supreme.png + .json
  - <scratch>/anaobombado_preview.png
  - <scratch>/anaobombado_supreme_preview.png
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

    # Base standing dwarf height target ~72px (stocky & short at scale 2.05!)
    STD_H = 72.0

    # 2. idle: flexing/breathing pose (176e1c32 rows 0 & 1 col 0..1)
    flex_cells = flat_grid(os.path.join(B1, "Dwarf_flexing_sprite_sheet_176e1c32.png"), [(9, 248), (269, 499), (512, 752)], 4)
    add_anim("idle", flex_cells[0:4] + flex_cells[4:6], flex_cells[0].height, STD_H, fps=6, loop=True)

    # 3. block: sturdy arms-crossed guard (flex row 2)
    add_anim("block", flex_cells[8:12], flex_cells[10].height, STD_H, fps=6, loop=True)

    # 4. walk: clean 4-frame walk cycle (dc62c196 row 0)
    walk_cells = flat_grid(os.path.join(B2, "Muscular_dwarf_walking_cycle_spr…_dc62c196.png"), [(14, 245), (267, 497), (522, 749)], 4)
    add_anim("walk", walk_cells[0:4], walk_cells[0].height, STD_H, fps=9, loop=True)

    # 5. heavy: double-dumbbell smash/swing (dc62c196 row 1 & 2)
    add_anim("heavy", walk_cells[4:12], walk_cells[4].height, STD_H, fps=12, loop=False)

    # 6. crouch: barbell squat (0bb820fb)
    squat_cells = flat_grid(os.path.join(B1, "Dwarf_doing_pull-up_sprites_0bb820fb.png"), [(17, 249), (264, 488), (524, 749)], 4)
    add_anim("crouch", [squat_cells[4], squat_cells[5], squat_cells[6], squat_cells[7]], squat_cells[4].height, STD_H, fps=6, loop=True)

    # 7. special1: Barbell Overhead Press Slam (0bb820fb row 0 -> row 2)
    add_anim("special1", squat_cells[0:4] + squat_cells[8:12], squat_cells[4].height, STD_H + 8, fps=11, loop=False)

    # 8. dash: Gym Rowing Machine dash (e96d79bb, 4x3)
    row_cells = flat_grid(os.path.join(B2, "Dwarf_using_gym_rowing_machine_e96d79bb.png"), [(9, 185), (197, 374), (388, 563), (576, 754)], 3)
    add_anim("dash", row_cells[0:9], row_cells[0].height, STD_H + 4, fps=14, loop=True)

    # 9. jump + jump_kick (9c5beb9b)
    jump_cells = flat_grid(os.path.join(B2, "Muscular_dwarf_jumping_sprite_sheet_9c5beb9b.png"), [(17, 242), (267, 496), (523, 739)], 4)
    add_anim("jump", jump_cells[0:8], jump_cells[0].height, STD_H + 4, fps=10, loop=False)
    add_anim("jump_kick", jump_cells[8:12], jump_cells[0].height, STD_H + 4, fps=11, loop=False)

    # 10. hit: hurt frames from 9dfdac88 (row 1 col 2..3 + row 2 col 0..1)
    fight_cells = flat_grid(os.path.join(B1, "Dwarf_fighting_game_sprite_sheet_9dfdac88.png"), [(12, 244), (276, 496), (527, 747)], 4)
    add_anim("hit", fight_cells[6:10], fight_cells[6].height, STD_H, fps=10, loop=False)

    # 11. ko: defeat animation (e6240a48, loop: false!)
    ko_cells = flat_grid(os.path.join(B1, "Dwarf_defeat_animation_sprite_sheet_e6240a48.png"), [(27, 293), (336, 515), (595, 724)], 4)
    add_anim("ko", ko_cells, ko_cells[0].height, STD_H + 2, fps=8, loop=False)

    # 12. win: injecting steroid syringe & getting HUGE (1b249933, loop: false!)
    win_cells = flat_grid(os.path.join(B1, "Dwarf_injecting_syringe_victory_…_1b249933.png"), [(27, 245), (265, 498), (510, 751)], 4)
    add_anim("win", win_cells, win_cells[0].height, STD_H + 4, fps=7, loop=False)

    # 13. light: dumbbell bicep curls (6961cdc1)
    curl_cells = flat_grid(os.path.join(B1, "Dwarf_performing_dumbbell_bicep_…_6961cdc1.png"), [(17, 245), (268, 497), (519, 749)], 4)
    add_anim("light", curl_cells[0:8], curl_cells[0].height, STD_H, fps=16, loop=False)

    # 14. kick: leg extension machine (396670fc)
    kick_cells = flat_grid(os.path.join(B1, "Dwarf_kicking_fighting_game_sprites_396670fc.png"), [(16, 246), (269, 496), (520, 750)], 4)
    add_anim("kick", kick_cells[0:10], kick_cells[0].height, STD_H + 2, fps=14, loop=False)

    # 15. special2: anti-air Leg Press (a43bab74)
    leg_cells = flat_grid(os.path.join(B1, "Dwarf_performing_leg_press_attack_a43bab74.png"), [(44, 236), (244, 491), (534, 748)], 4)
    add_anim("special2", leg_cells[0:10], leg_cells[0].height, STD_H + 6, fps=14, loop=False)

    # 16. super: throwing glowing syringe dart (288cb50b)
    throw_cells = flat_grid(os.path.join(B2, "Dwarf_throwing_syringe_dart_sprite_288cb50b.png"), [(23, 244), (275, 496), (526, 748)], 4)
    add_anim("super", throw_cells[0:8], throw_cells[0].height, STD_H, fps=11, loop=False)

    # 17. projectile: glowing green steroid syringe dart (4dced508)
    proj_raw = clean_alpha_bbox(Image.open(os.path.join(B2, "Glowing_syringe_dart_projectile_…_4dced508.png")).convert("RGBA"))
    proj_img = scale_to_height(proj_raw, 36)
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

    # Preview contact sheet of first frame of each anim + sample frames
    sample = []
    for aname, adata in anims.items():
        fk = adata["frames"][0]
        fr = meta[fk]
        crop = atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
        sample.append((f"{aname}({len(adata['frames'])})", crop, {}))
        if len(adata["frames"]) >= 4:
            mk = adata["frames"][len(adata["frames"]) // 2]
            mfr = meta[mk]
            mcrop = atlas.crop((mfr["x"], mfr["y"], mfr["x"] + mfr["w"], mfr["y"] + mfr["h"]))
            sample.append((f"{aname}[mid]", mcrop, {}))
    make_contact_sheet(sample, os.path.join(SCRATCH, "anaobombado_preview.png"), cols=6, cw=150, ch=130)


def build_supreme():
    entries = []

    # 1. Animated powering-up portrait cut-in (165c82e8, 3x4 = 12 frames)
    port_cells = flat_grid(os.path.join(B1, "Dwarf_powering_up_sprite_sheet_165c82e8.png"), [(19, 253), (256, 506), (506, 756)], 4)
    for i, c in enumerate(port_cells):
        img = scale_to_height(c, 220)
        entries.append((f"portrait_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    # 2. Ripping up the ground & throwing a massive arena chunk (4b73042a, 4x3 = 12 frames)
    lift_cells = flat_grid(os.path.join(B2, "Muscular_dwarf_performing_seismi…_4b73042a.png"), [(25, 178), (200, 374), (410, 570), (586, 744)], 3)
    ref_h = float(lift_cells[3].height) if lift_cells[3].height > 80 else 135.0
    lift_scale = 76.0 / ref_h
    print(f"Anão lift ref_h={ref_h:.1f}, lift_scale={lift_scale:.4f}")
    for i, c in enumerate(lift_cells):
        img = scale_by_factor(c, lift_scale)
        entries.append((f"lift_{i}", img, {"ax": round(img.width / 2, 1), "ay": img.height}))

    atlas, meta = pack_atlas(entries, atlas_w=2048, pad=4)
    out_png = os.path.join(ROOT, "assets", "supreme", "anaobombado_supreme.png")
    out_json = os.path.join(ROOT, "assets", "supreme", "anaobombado_supreme.json")
    atlas.save(out_png, optimize=True)
    anims = {
        "portrait": {"frames": [f"portrait_{i}" for i in range(12)], "fps": 10, "loop": False},
        "lift":     {"frames": [f"lift_{i}" for i in range(12)],     "fps": 9,  "loop": False},
    }
    with open(out_json, "w") as f:
        json.dump({
            "id": "anaobombado",
            "atlas": "assets/supreme/anaobombado_supreme.png",
            "atlasWidth": atlas.width,
            "atlasHeight": atlas.height,
            "frames": meta,
            "animations": anims,
        }, f, indent=2)
    print(f"Saved supreme atlas: {out_png} ({atlas.size}, {len(entries)} frames, {os.path.getsize(out_png)} bytes)")
    make_contact_sheet(entries, os.path.join(SCRATCH, "anaobombado_supreme_preview.png"), cols=6, cw=170, ch=150)


if __name__ == "__main__":
    build_fighter_and_portrait()
    build_supreme()
