#!/usr/bin/env python3
"""Rebuild assets/sprites/jobson.png and assets/sprites/jobson.json from the
three new pixel-art sprite sheets while keeping existing throw & Star of David
(super_proj) frames and creating ball-free super cast frames."""
import json
import math
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "jobson.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "jobson.json")

SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e54cb034-04b1-44cf-874c-552f73c976d5/scratch"
ORIG_PNG = os.path.join(SCRATCH, "jobson_orig.png")
ORIG_JSON = os.path.join(SCRATCH, "jobson_orig.json")

SHEET_IDLE = "/home/antigravity/upload/d469ca34-1021-4899-a840-ff8ecaf30204/153513512_1797251571000751.jpg"
SHEET_MOVE = "/home/antigravity/upload/fa4b9d2f-717a-4af6-8acc-9bf751bbc65d/259488537_1797251049651637.jpg"
SHEET_ATK = "/home/antigravity/upload/fa4b9d2f-717a-4af6-8acc-9bf751bbc65d/541056789_1797251051024996.jpg"


def clean_cell(
    im: Image.Image,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    margin: int = 5,
    extra_seeds: list[tuple[int, int]] | None = None,
) -> Image.Image:
    """Extract cell inside grid borders and remove exterior gray background cleanly
    without touching enclosed white stripes on the jersey."""
    crop = im.crop((x0 + margin, y0 + margin, x1 - margin, y1 - margin)).convert("RGBA")
    w, h = crop.size
    p = crop.load()

    border = (
        [p[x, 0][:3] for x in range(w)]
        + [p[x, h - 1][:3] for x in range(w)]
        + [p[0, y][:3] for y in range(h)]
        + [p[w - 1, y][:3] for y in range(h)]
    )
    br = sorted(c[0] for c in border)[len(border) // 2]
    bg = sorted(c[1] for c in border)[len(border) // 2]
    bb = sorted(c[2] for c in border)[len(border) // 2]

    def is_bg(r: int, g: int, b: int) -> bool:
        return (
            abs(r - br) <= 24
            and abs(g - bg) <= 24
            and abs(b - bb) <= 24
            and (max(r, g, b) - min(r, g, b)) <= 18
        )

    # Pass 1: Exterior 4-connected flood-fill from borders (plus explicit enclosed pocket seeds)
    vis = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not vis[y * w + x] and is_bg(*p[x, y][:3]):
                vis[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not vis[y * w + x] and is_bg(*p[x, y][:3]):
                vis[y * w + x] = 1
                q.append((x, y))
    for sx, sy in (extra_seeds or []):
        if 0 <= sx < w and 0 <= sy < h and not vis[sy * w + sx] and is_bg(*p[sx, sy][:3]):
            vis[sy * w + sx] = 1
            q.append((sx, sy))

    while q:
        cx, cy = q.popleft()
        p[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not vis[ny * w + nx]:
                if is_bg(*p[nx, ny][:3]):
                    vis[ny * w + nx] = 1
                    q.append((nx, ny))

    # Pass 2: Gentle 1px exterior JPEG halo cleanup adjacent to transparent
    for _ in range(2):
        edits = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = p[x, y]
                if a == 0:
                    continue
                if not (
                    p[x - 1, y][3] == 0
                    or p[x + 1, y][3] == 0
                    or p[x, y - 1][3] == 0
                    or p[x, y + 1][3] == 0
                ):
                    continue
                if (max(r, g, b) - min(r, g, b)) <= 16 and abs(r - br) <= 30 and abs(g - bg) <= 30 and abs(b - bb) <= 30:
                    lum = (r + g + b) // 3
                    if lum >= 196:
                        edits.append((x, y, 0))
                    elif lum >= 178:
                        na = min(a, max(0, int((202 - lum) * 9)))
                        edits.append((x, y, na))
        for x, y, na in edits:
            if na == 0:
                p[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = p[x, y]
                p[x, y] = (r, g, b, na)

    # Pass 3: Remove tiny JPEG dust (< 10 px), preserving intentional saturated FX (e.g. yellow sparkle)
    vis2 = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            if not vis2[y * w + x] and p[x, y][3] > 0:
                q2 = deque([(x, y)])
                vis2[y * w + x] = 1
                pts = []
                max_sat_fx = False
                while q2:
                    cx, cy = q2.popleft()
                    pts.append((cx, cy))
                    r, g, b, _ = p[cx, cy]
                    if (r - b) > 35 or (b - r) > 35:
                        max_sat_fx = True
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            if dx == 0 and dy == 0:
                                continue
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and not vis2[ny * w + nx] and p[nx, ny][3] > 0:
                                vis2[ny * w + nx] = 1
                                q2.append((nx, ny))
                if len(pts) < 10 and not max_sat_fx:
                    for cx, cy in pts:
                        p[cx, cy] = (0, 0, 0, 0)

    return crop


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
    """Keep only the largest connected opaque component (removes detached ball in cell 3)."""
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
    while keeping the fighter's hands, head, and torso crisp."""
    out = cell0.copy()
    w, h = out.size
    p = out.load()

    for y in range(14, 48):
        if y <= 24:
            x_end = 47  # top half of ball (empty gap before head at x=50)
        elif y <= 33:
            x_end = 42  # left side of ball (hands/fingers sit at x >= 43)
        else:
            x_end = 46  # lower half of ball (empty gap before torso at x=48)
        for x in range(0, min(w, x_end + 1)):
            p[x, y] = (0, 0, 0, 0)

    # Remove any leftover orange ball rim pixels along the hand seam (x=42..46, y=24..36)
    for y in range(24, 37):
        for x in range(42, 47):
            r, g, b, a = p[x, y]
            if a > 0 and r > 125 and (r - b) > 70 and g < 155:
                p[x, y] = (0, 0, 0, 0)

    return keep_largest_component(out)


def make_super1_ball_free(cell1: Image.Image) -> Image.Image:
    """Surgically remove the overhead basketball and its outer ring from PROJECTILE cell 1
    while keeping the fighter's raised palm/arm and hair crisp."""
    out = cell1.copy()
    w, h = out.size
    p = out.load()

    for y in range(0, 22):
        if y <= 15:
            x_end = 55  # ball + upper-right rim (hair starts at x=56)
        elif y <= 17:
            x_end = 46  # upper-left rim above hand
        else:
            x_end = 41  # lower-left rim beside wrist (y=18..21)
        for x in range(0, min(w, x_end + 1)):
            p[x, y] = (0, 0, 0, 0)

    # Remove any leftover vivid-orange ball edge pixels along palm top (x=41..54, y=14..21)
    for y in range(14, 22):
        for x in range(41, 55):
            r, g, b, a = p[x, y]
            if a > 0 and r > 125 and (r - b) > 70 and g < 155:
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
            if a < 36:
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

    # Grounded foot-stance anchor from bottom 20% non-orange opaque pixels
    p = img.load()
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


def make_preview(entries: list[tuple[str, Image.Image, str]], out_path: str, zoom: int = 1):
    cols = 6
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
    im_idle = Image.open(SHEET_IDLE).convert("RGB")
    im_move = Image.open(SHEET_MOVE).convert("RGB")
    im_atk = Image.open(SHEET_ATK).convert("RGB")
    orig_atlas = Image.open(ORIG_PNG).convert("RGBA")
    with open(ORIG_JSON) as f:
        orig_data = json.load(f)

    entries: list[tuple[str, Image.Image, str]] = []

    pocket_seeds = {
        ("idle", 3): [(78, 96)],
        ("crouch", 3): [(76, 107)],
        ("jump", 3): [(37, 50)],
        ("jump", 5): [(72, 85)],
        ("proj", 1): [(49, 20)],
    }

    # 1. Sheet IDLE (idle, crouch, retreat)
    h_idle = [18, 198, 377, 556]
    v_idle = [170, 300, 431, 561, 692, 822]
    s_idle = 78.0 / 140.0
    for ri, prefix in enumerate(("idle", "crouch", "retreat")):
        for ci in range(5):
            raw = clean_cell(
                im_idle,
                v_idle[ci],
                h_idle[ri],
                v_idle[ci + 1],
                h_idle[ri + 1],
                extra_seeds=pocket_seeds.get((prefix, ci)),
            )
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, s_idle), "feet"))

    # 2. Sheet MOVE (run, jump, win, ko)
    h_move = [18, 153, 287, 422, 556]
    v_move = [170, 300, 431, 561, 692, 822, 952]
    s_move = 78.0 / 116.0
    move_specs = [
        ("run", 6, "center"),
        ("jump", 6, "center"),
        ("win", 5, "center"),
        ("ko", 5, "center"),
    ]
    for ri, (prefix, cnt, amode) in enumerate(move_specs):
        for ci in range(cnt):
            raw = clean_cell(
                im_move,
                v_move[ci],
                h_move[ri],
                v_move[ci + 1],
                h_move[ri + 1],
                extra_seeds=pocket_seeds.get((prefix, ci)),
            )
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, s_move), amode))

    # 3. Sheet ATK (light, heavy, kick, sp2=uppercut)
    h_atk = [18, 145, 258, 357, 457, 556]
    v_atk = [170, 300, 431, 561, 692, 822]
    atk_specs = [
        ("light", 78.0 / 108.0, "feet"),
        ("heavy", 78.0 / 96.0, "feet"),
        ("kick", 78.0 / 87.0, "feet"),
        ("sp2", 78.0 / 85.0, "center"),
    ]
    for ri, (prefix, sc, amode) in enumerate(atk_specs):
        for ci in range(5):
            raw = clean_cell(im_atk, v_atk[ci], h_atk[ri], v_atk[ci + 1], h_atk[ri + 1])
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, sc), amode))

    # 4. PROJECTILE row -> sp1_0..3, projectile_0, and ball-free super_0..1
    s_proj = 78.0 / 82.0
    proj_cells = [
        clean_cell(
            im_atk,
            v_atk[ci],
            h_atk[4],
            v_atk[ci + 1],
            h_atk[5],
            extra_seeds=pocket_seeds.get(("proj", ci)),
        )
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

    # 5. Preserved throw_0..throw_5 and super_proj_0 (Star of David) from original atlas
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
            "walk":       {"frames": ["run_0", "run_1", "run_2", "run_3", "run_4", "run_5"], "fps": 9, "loop": True},
            "dash":       {"frames": ["run_0", "run_1", "run_2", "run_3", "run_4", "run_5"], "fps": 15, "loop": True},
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
    make_preview(entries, os.path.join(SCRATCH, "jobson_preview.png"), zoom=1)
    super_keys = {"sp1_0", "sp1_1", "sp1_2", "sp1_3", "super_0", "super_1", "projectile_0", "super_proj_0"}
    super_entries = [e for e in entries if e[0] in super_keys]
    make_preview(super_entries, os.path.join(SCRATCH, "jobson_super_preview.png"), zoom=4)

    print(f"Built {OUT_PNG}: {atlas_img.size} ({len(entries)} frames, {os.path.getsize(OUT_PNG)} bytes)")
    print(f"Projectile_0 size: {frames_meta['projectile_0']['w']}x{frames_meta['projectile_0']['h']}")
    print(f"Super_proj_0 size: {frames_meta['super_proj_0']['w']}x{frames_meta['super_proj_0']['h']}")


if __name__ == "__main__":
    build()
