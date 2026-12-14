#!/usr/bin/env python3
"""Rebuild assets/sprites/jobson.png and assets/sprites/jobson.json from the
four transparent RGBA sprite sheets while keeping existing throw & Star of David
(super_proj) frames, creating ball-free super cast frames, and using the new
7-frame bouncing-ball dribble run."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "jobson.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "jobson.json")

SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e54cb034-04b1-44cf-874c-552f73c976d5/scratch"
ORIG_PNG = os.path.join(SCRATCH, "jobson_orig.png")
ORIG_JSON = os.path.join(SCRATCH, "jobson_orig.json")

PNG_DIR = "/home/antigravity/upload/2d38b671-0e50-421a-8b1c-9d58e6df6923"
SHEET_IDLE = os.path.join(PNG_DIR, "924256696_1797254435306161.png")
SHEET_RUN = os.path.join(PNG_DIR, "1020732432_1797255566465213.png")
SHEET_MOVE = os.path.join(PNG_DIR, "443703839_1797254429991691.png")
SHEET_ATK = os.path.join(PNG_DIR, "315374224_1797254429377759.png")


def clean_alpha(im: Image.Image, min_a: int = 18) -> Image.Image:
    """Zero faint residual semi-transparent pixels without removing small FX components."""
    out = im.convert("RGBA").copy()
    w, h = out.size
    p = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if a < min_a:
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
) -> list[list[Image.Image]]:
    """Extract sprite rows and columns from a transparent RGBA sheet using alpha projection."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    row_has = [any(px[x, y][3] > alpha_thresh for x in range(w)) for y in range(h)]
    rows = find_runs(row_has, min_gap=min_gap_y)
    result: list[list[Image.Image]] = []
    for y0, y1 in rows:
        col_has = [any(px[x, y][3] > alpha_thresh for y in range(y0, y1)) for x in range(w)]
        cols = find_runs(col_has, min_gap=min_gap_x)
        row_imgs: list[Image.Image] = []
        for x0, x1 in cols:
            ys = [y for y in range(y0, y1) if any(px[x, y][3] > alpha_thresh for x in range(x0, x1))]
            if not ys:
                continue
            ty0, ty1 = ys[0], ys[-1] + 1
            crop = rgba.crop((x0, ty0, x1, ty1))
            row_imgs.append(clean_alpha(crop, min_a=18))
        if row_imgs:
            result.append(row_imgs)
    return result


def split_projectile_cell2(cell: Image.Image) -> tuple[Image.Image, Image.Image]:
    """From PROJECTILE cell 2, cleanly separate fighter body (sp1_2) and flaming basketball (projectile_0)."""
    w, h = cell.size
    fighter = cell.copy()
    ball = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fp = fighter.load()
    bp = ball.load()

    for y in range(h):
        if y <= 29:
            cut_x = 68
        elif y <= 31:
            cut_x = 77
        elif y <= 33:
            cut_x = 82
        else:
            cut_x = 86
        for x in range(cut_x, w):
            px = fp[x, y]
            if px[3] > 0:
                bp[x, y] = px
                fp[x, y] = (0, 0, 0, 0)

    # Keep only the main connected fireball+flame in ball image
    vis = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            if not vis[y * w + x] and bp[x, y][3] > 0:
                q = deque([(x, y)])
                vis[y * w + x] = 1
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and not vis[ny * w + nx] and bp[nx, ny][3] > 0:
                                vis[ny * w + nx] = 1
                                q.append((nx, ny))
                comps.append(pts)
    if comps:
        comps.sort(key=len, reverse=True)
        for small in comps[1:]:
            if len(small) < 20:
                for cx, cy in small:
                    bp[cx, cy] = (0, 0, 0, 0)

    return fighter, ball


def keep_largest_component(cell: Image.Image) -> Image.Image:
    """Keep only the largest connected opaque component (removes detached ball in cell 3 or stray edge pixels)."""
    out = cell.copy()
    w, h = out.size
    p = out.load()
    vis = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            if not vis[y * w + x] and p[x, y][3] > 0:
                q = deque([(x, y)])
                vis[y * w + x] = 1
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and not vis[ny * w + nx] and p[nx, ny][3] > 0:
                                vis[ny * w + nx] = 1
                                q.append((nx, ny))
                comps.append(pts)
    if len(comps) > 1:
        comps.sort(key=len, reverse=True)
        for other in comps[1:]:
            for cx, cy in other:
                p[cx, cy] = (0, 0, 0, 0)
    return out


def make_super0_ball_free(cell0: Image.Image) -> Image.Image:
    """Surgically remove the basketball and its outer ring from PROJECTILE cell 0
    while keeping the fighter's hands, head, arm, and blue jersey stripes crisp."""
    out = cell0.copy()
    w, h = out.size
    p = out.load()

    for y in range(14, min(h, 46)):
        if y <= 23:
            x_end = 47  # empty gap before head at x=50
        elif y == 24:
            x_end = 44  # arm outline starts at x=45
        elif y <= 27:
            x_end = 45  # arm/jersey outline starts at x=47
        elif y <= 33:
            x_end = 42  # hands/jersey start at x=43
        elif y <= 36:
            x_end = 41  # blue jersey starts at x=42..43
        elif y == 37:
            x_end = 43
        elif y == 38:
            x_end = 44
        elif y == 39:
            x_end = 45
        else:
            x_end = 46  # empty gap before torso at x=48
        for x in range(0, min(w, x_end + 1)):
            p[x, y] = (0, 0, 0, 0)

    # Remove any leftover orange ball rim pixels along the hand seam (x=41..46, y=24..38)
    for y in range(24, min(h, 39)):
        for x in range(41, min(w, 47)):
            r, g, b, a = p[x, y]
            if a > 0 and r > 125 and (r - b) > 70 and g < 155:
                p[x, y] = (0, 0, 0, 0)

    return keep_largest_component(out)


def make_super1_ball_free(cell1: Image.Image) -> Image.Image:
    """Surgically remove the overhead basketball and its outer ring from PROJECTILE cell 1
    while keeping the fighter's raised palm/fingertips and hair crisp."""
    out = cell1.copy()
    w, h = out.size
    p = out.load()

    for y in range(0, min(h, 16)):
        if y <= 7:
            x_end = 55
        elif y == 8:
            x_end = 53  # hair starts at x=54
        elif y == 9:
            x_end = 55  # hair starts at x=56
        elif y == 10:
            x_end = 54  # hair starts at x=55
        elif y <= 12:
            x_end = 53  # hair starts at x=54
        elif y == 13:
            x_end = 52  # hair starts at x=53
        else:
            x_end = 50  # empty gap before hair at x=51..52
        for x in range(0, min(w, x_end + 1)):
            p[x, y] = (0, 0, 0, 0)

    # Preserve raised fingertips/palm/wrist (x=36..42) while clearing surrounding ball halves
    if 16 < h:
        for x in list(range(0, min(w, 36))) + list(range(42, min(w, 51))):
            p[x, 16] = (0, 0, 0, 0)
    if 17 < h:
        for x in list(range(0, min(w, 37))) + list(range(42, min(w, 50))):
            p[x, 17] = (0, 0, 0, 0)
    if 18 < h:
        for x in list(range(0, min(w, 37))) + list(range(43, min(w, 49))):
            p[x, 18] = (0, 0, 0, 0)

    # Remove vivid-orange ball edge pixels along palm top (y=15..19, x=36..47) without touching skin
    for y in range(15, min(h, 20)):
        for x in range(36, min(w, 48)):
            r, g, b, a = p[x, y]
            if a > 0 and r > 125 and (r - b) > 75 and g < 150:
                p[x, y] = (0, 0, 0, 0)

    return keep_largest_component(out)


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
            r, g, b, a = p[x, y]
            if a < 28:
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
        # Horizontal midpoint of opaque pixels in top 25% of frame (head/torso line)
        y_end = max(1, int(h * 0.25))
        xs = [
            x
            for y in range(y_end)
            for x in range(w)
            if p[x, y][3] >= 60
        ]
        if xs:
            mid = (min(xs) + max(xs) + 1) / 2.0
            clamped = max(w * 0.25, min(w * 0.75, mid))
            return round(clamped, 1), ay
        return round(w / 2.0, 1), ay

    # Grounded foot-stance anchor from bottom 20% non-orange opaque pixels
    y_start = max(0, int(h * 0.80))
    xs = []
    for y in range(y_start, h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if a < 60:
                continue
            # Exclude vivid orange basketball near floor in dribble frames
            if r > 120 and (r - b) > 70 and g < 155:
                continue
            xs.append(x)
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        clamped = max(w * 0.25, min(w * 0.75, mid))
        return round(clamped, 1), ay
    return round(w / 2.0, 1), ay


def pack_atlas(entries: list[tuple[str, Image.Image, str]], atlas_w: int = 1024, pad: int = 4):
    """Pack frames in deterministic shelf order and return (atlas_img, frames_meta)."""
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
        # Cyan anchor tick
        draw.line([(center_x - 6, ground_y), (center_x + 6, ground_y)], fill=(34, 211, 238, 255), width=2)
        draw.line([(center_x, ground_y - 6), (center_x, ground_y + 2)], fill=(34, 211, 238, 255), width=2)
        draw.text((bx + 4, by + 3), key, fill=(226, 232, 240, 255))
    canvas.save(out_path)


def build():
    im_idle = Image.open(SHEET_IDLE).convert("RGBA")
    im_run = Image.open(SHEET_RUN).convert("RGBA")
    im_move = Image.open(SHEET_MOVE).convert("RGBA")
    im_atk = Image.open(SHEET_ATK).convert("RGBA")
    orig_atlas = Image.open(ORIG_PNG).convert("RGBA")
    with open(ORIG_JSON) as f:
        orig_data = json.load(f)

    entries: list[tuple[str, Image.Image, str]] = []

    # 1. Sheet IDLE (idle, crouch, retreat: 3 rows x 5 cols)
    rows_idle = extract_rows_by_alpha(im_idle)
    assert len(rows_idle) == 3, f"Expected 3 rows in SHEET_IDLE, got {len(rows_idle)}"
    for ri, row in enumerate(rows_idle):
        assert len(row) == 5, f"Expected 5 frames in SHEET_IDLE row {ri}, got {len(row)}"
    s_idle = 78.0 / 141.0
    for ri, prefix in enumerate(("idle", "crouch", "retreat")):
        for ci, raw in enumerate(rows_idle[ri]):
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, s_idle), "feet"))

    # 2. Sheet RUN Row 3 (7-frame bouncing-ball dribble run)
    rows_run = extract_rows_by_alpha(im_run)
    assert len(rows_run) >= 4, f"Expected >= 4 rows in SHEET_RUN, got {len(rows_run)}"
    run_frames = rows_run[3]
    assert len(run_frames) == 7, f"Expected 7 frames in SHEET_RUN row 3, got {len(run_frames)}"
    s_run = 78.0 / 115.0
    for ci, raw in enumerate(run_frames):
        entries.append((f"run_{ci}", scale_sprite(raw, s_run), "head"))

    # 3. Sheet MOVE (Row 1 jump=6, Row 2 win=5, Row 3 ko=5)
    rows_move = extract_rows_by_alpha(im_move)
    assert len(rows_move) == 4, f"Expected 4 rows in SHEET_MOVE, got {len(rows_move)}"
    move_specs = [
        (1, "jump", 6, "center"),
        (2, "win", 5, "feet"),
        (3, "ko", 5, "center"),
    ]
    s_move = 78.0 / 116.0
    for ri, prefix, cnt, amode in move_specs:
        assert len(rows_move[ri]) == cnt, f"Expected {cnt} frames in SHEET_MOVE row {ri}, got {len(rows_move[ri])}"
        for ci, raw in enumerate(rows_move[ri]):
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, s_move), amode))

    # 4. Sheet ATK (Rows 0..3: light, heavy, kick, sp2=uppercut)
    rows_atk = extract_rows_by_alpha(im_atk)
    assert len(rows_atk) == 5, f"Expected 5 rows in SHEET_ATK, got {len(rows_atk)}"
    for ri, row in enumerate(rows_atk):
        assert len(row) == 5, f"Expected 5 frames in SHEET_ATK row {ri}, got {len(row)}"
    atk_specs = [
        ("light", 78.0 / 108.0, "feet"),
        ("heavy", 78.0 / 97.0, "feet"),
        ("kick", 78.0 / 90.0, "feet"),
        ("sp2", 78.0 / 86.0, "center"),
    ]
    for ri, (prefix, sc, amode) in enumerate(atk_specs):
        for ci, raw in enumerate(rows_atk[ri]):
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, sc), amode))

    # 5. Sheet ATK Row 4 (PROJECTILE) using fixed sheet windows -> sp1_0..3, projectile_0, ball-free super_0..1
    v_atk = [170, 300, 431, 561, 692, 822]
    s_proj = 78.0 / 85.0
    proj_cells = [
        clean_alpha(im_atk.crop((v_atk[ci] + 5, 462, v_atk[ci + 1] - 5, 558)), min_a=18)
        for ci in range(5)
    ]

    sp1_2_raw, fireball_raw = split_projectile_cell2(proj_cells[2])
    sp1_3_raw = keep_largest_component(proj_cells[3])

    entries.append(("sp1_0", scale_sprite(proj_cells[0], s_proj), "feet"))
    entries.append(("sp1_1", scale_sprite(proj_cells[1], s_proj), "feet"))
    entries.append(("sp1_2", scale_sprite(sp1_2_raw, s_proj), "feet"))
    entries.append(("sp1_3", scale_sprite(sp1_3_raw, s_proj), "feet"))
    entries.append(("projectile_0", scale_sprite(fireball_raw, 1.10), "center"))

    # Ball-free super_0 and super_1 (sp1_2 and sp1_3 are reused in animations["super"])
    super_0_raw = make_super0_ball_free(proj_cells[0])
    super_1_raw = make_super1_ball_free(proj_cells[1])
    entries.append(("super_0", scale_sprite(super_0_raw, s_proj), "feet"))
    entries.append(("super_1", scale_sprite(super_1_raw, s_proj), "feet"))

    # 6. Preserved throw_0..throw_5 and super_proj_0 (Star of David) from original atlas
    for i in range(6):
        k = f"throw_{i}"
        fr = orig_data["frames"][k]
        crop = orig_atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
        entries.append((k, scale_sprite(crop, 0.94, crop_tight=True), "center"))

    star_fr = orig_data["frames"]["r3_f5"]
    star_crop = orig_atlas.crop((star_fr["x"], star_fr["y"], star_fr["x"] + star_fr["w"], star_fr["y"] + star_fr["h"]))
    entries.append(("super_proj_0", star_crop, "center"))

    atlas_img, frames_meta = pack_atlas(entries, atlas_w=1024, pad=4)
    atlas_img.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "id": "jobson",
        "atlas": "assets/sprites/jobson.png",
        "atlasWidth": atlas_img.width,
        "atlasHeight": atlas_img.height,
        "frames": frames_meta,
        "animations": {
            "idle":       {"frames": ["idle_0", "idle_1", "idle_2", "idle_3", "idle_4"], "fps": 7, "loop": True},
            "crouch":     {"frames": ["crouch_0", "crouch_1", "crouch_2", "crouch_3", "crouch_4"], "fps": 12, "loop": False},
            "walk":       {"frames": ["run_0", "run_1", "run_2", "run_3", "run_4", "run_5", "run_6"], "fps": 11, "loop": True},
            "dash":       {"frames": ["run_0", "run_1", "run_2", "run_3", "run_4", "run_5", "run_6"], "fps": 17, "loop": True},
            "retreat":    {"frames": ["retreat_0", "retreat_1", "retreat_2", "retreat_3", "retreat_4"], "fps": 9, "loop": True},
            "jump":       {"frames": ["jump_0", "jump_1", "jump_2", "jump_3", "jump_4", "jump_5"], "fps": 11, "loop": False},
            "light":      {"frames": ["light_0", "light_1", "light_2", "light_3", "light_4"], "fps": 16, "loop": False},
            "heavy":      {"frames": ["heavy_0", "heavy_1", "heavy_2", "heavy_3", "heavy_4"], "fps": 12, "loop": False},
            "kick":       {"frames": ["kick_0", "kick_1", "kick_2", "kick_3", "kick_4"], "fps": 13, "loop": False},
            "jump_kick":  {"frames": ["kick_1", "kick_2", "kick_3", "kick_4"], "fps": 12, "loop": False},
            "special1":   {"frames": ["sp1_0", "sp1_1", "sp1_2", "sp1_3"], "fps": 10, "loop": False},
            "projectile": {"frames": ["projectile_0"], "fps": 8, "loop": True},
            "special2":   {"frames": ["sp2_0", "sp2_1", "sp2_2", "sp2_3", "sp2_4"], "fps": 11, "loop": False},
            "super":      {"frames": ["super_0", "super_1", "sp1_2", "sp1_3", "sp1_3"], "fps": 9, "loop": False},
            "super_proj": {"frames": ["super_proj_0"], "fps": 8, "loop": True},
            "throw":      {"frames": ["throw_0", "throw_1", "throw_2", "throw_3", "throw_4", "throw_5"], "fps": 13, "loop": False},
            "hit":        {"frames": ["ko_0", "ko_1"], "fps": 9, "loop": False},
            "ko":         {"frames": ["ko_0", "ko_1", "ko_2", "ko_3", "ko_4"], "fps": 8, "loop": False},
            "win":        {"frames": ["win_0", "win_1", "win_2", "win_3", "win_4"], "fps": 6, "loop": True},
        },
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    # Diagnostic previews in scratch/
    make_preview(entries, os.path.join(SCRATCH, "jobson_preview.png"), zoom=1, cols=6)
    super_keys = {"sp1_0", "sp1_1", "sp1_2", "sp1_3", "super_0", "super_1", "projectile_0", "super_proj_0"}
    super_entries = [e for e in entries if e[0] in super_keys]
    make_preview(super_entries, os.path.join(SCRATCH, "jobson_super_preview.png"), zoom=4, cols=6)
    run_entries = [e for e in entries if e[0].startswith("run_")]
    make_preview(run_entries, os.path.join(SCRATCH, "jobson_run_preview.png"), zoom=4, cols=7)

    print(f"Built {OUT_PNG}: {atlas_img.size} ({len(entries)} frames, {os.path.getsize(OUT_PNG)} bytes)")
    print(f"Projectile_0 size: {frames_meta['projectile_0']['w']}x{frames_meta['projectile_0']['h']}")
    print(f"Super_proj_0 size: {frames_meta['super_proj_0']['w']}x{frames_meta['super_proj_0']['h']}")


if __name__ == "__main__":
    build()
