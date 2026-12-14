#!/usr/bin/env python3
"""Rebuild assets/sprites/longneck.png and assets/sprites/longneck.json (Secão /
REFLUXO-MAN) from the three new transparent RGBA sprite sheets while preserving
special2 (Cabeçada Celeste), jump_kick (Voadora Seca), and throw frames from
the original atlas backup."""
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PNG = os.path.join(ROOT, "assets", "sprites", "longneck.png")
OUT_JSON = os.path.join(ROOT, "assets", "sprites", "longneck.json")

SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e54cb034-04b1-44cf-874c-552f73c976d5/scratch"
ORIG_PNG = os.path.join(SCRATCH, "longneck_orig.png")
ORIG_JSON = os.path.join(SCRATCH, "longneck_orig.json")

PNG_DIR = "/home/antigravity/upload/6862f693-adc6-49b9-bc7f-fabeb7295471"
SHEET_IDLE = os.path.join(PNG_DIR, "564080655_1797256864414905.png")
SHEET_MOVE = os.path.join(PNG_DIR, "203753122_1797256865987424.png")
SHEET_ATK = os.path.join(PNG_DIR, "287833746_1797256867746398.png")
SHEET_RUN = "/home/antigravity/upload/394bd143-8c76-44b4-8085-bedc7a0d9665/874491388_1797259007078634.png"

TARGET_SCALE = 83.0 / 118.0


def clean_alpha(im: Image.Image, min_a: int = 18) -> Image.Image:
    """Zero faint residual semi-transparent pixels without stripping intentional small FX."""
    out = im.convert("RGBA").copy()
    w, h = out.size
    p = out.load()
    for y in range(h):
        for x in range(w):
            if p[x, y][3] < min_a:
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


def extract_labeled_rows(im: Image.Image) -> list[list[Image.Image]]:
    """Split a 1024x576 sheet into 4 fixed 144px bands, mask only each band's
    top-left label text bbox, and extract sprite columns via alpha projection."""
    rgba = im.convert("RGBA")
    assert rgba.size == (1024, 576), f"Unexpected sheet size {rgba.size}"
    rows_out: list[list[Image.Image]] = []
    for r in range(4):
        band = rgba.crop((0, r * 144, 1024, (r + 1) * 144)).copy()
        bp = band.load()

        # Detect top-left text label inside y=0..21
        top_x_has = [any(bp[x, y][3] > 20 for y in range(21)) for x in range(1024)]
        top_x_runs = find_runs(top_x_has, min_gap=12)
        if top_x_runs and top_x_runs[0][0] < 30:
            lbl_x0, lbl_x1 = top_x_runs[0]
            lbl_y_has = [any(bp[x, y][3] > 20 for x in range(lbl_x0, lbl_x1)) for y in range(30)]
            lbl_y_runs = find_runs(lbl_y_has, min_gap=0)
            if lbl_y_runs:
                ly0, ly1 = lbl_y_runs[0]
                for y in range(ly0, min(144, ly1 + 2)):
                    for x in range(max(0, lbl_x0 - 2), min(1024, lbl_x1 + 2)):
                        bp[x, y] = (0, 0, 0, 0)

        col_has = [any(bp[x, y][3] > 20 for y in range(144)) for x in range(1024)]
        cols = find_runs(col_has, min_gap=4)
        row_imgs: list[Image.Image] = []
        for x0, x1 in cols:
            ys = [y for y in range(144) if any(bp[x, y][3] > 20 for x in range(x0, x1))]
            if not ys:
                continue
            crop = band.crop((x0, ys[0], x1, ys[-1] + 1))
            row_imgs.append(clean_alpha(crop, min_a=18))
        rows_out.append(row_imgs)
    return rows_out


def extract_run_strip(im: Image.Image) -> list[Image.Image]:
    """Extract the 6 running frames from y in [22, 144] of the 1024x168 strip,
    excluding both the top label and the bottom dash strip."""
    rgba = im.convert("RGBA")
    band = rgba.crop((0, 22, rgba.width, 144))
    bp = band.load()
    bw, bh = band.size
    col_has = [any(bp[x, y][3] > 20 for y in range(bh)) for x in range(bw)]
    cols = find_runs(col_has, min_gap=6)
    frames: list[Image.Image] = []
    for x0, x1 in cols:
        ys = [y for y in range(bh) if any(bp[x, y][3] > 20 for x in range(x0, x1))]
        if not ys:
            continue
        crop = band.crop((x0, ys[0], x1, ys[-1] + 1))
        frames.append(clean_alpha(crop, min_a=18))
    return frames


def shorten_neck_stretch(raw: Image.Image) -> Image.Image:
    """Shorten only the middle elongated neck tube of sp1_2 (raw ~444px wide)
    so forward reach fits range=360 naturally while keeping body & head crisp."""
    w, h = raw.size
    neck_x0 = 76
    neck_x1 = 352
    mid_w = 130
    left = raw.crop((0, 0, neck_x0, h))
    mid = raw.crop((neck_x0, 0, neck_x1, h)).resize((mid_w, h), Image.Resampling.LANCZOS)
    right = raw.crop((neck_x1, 0, w, h))
    out = Image.new("RGBA", (neck_x0 + mid_w + (w - neck_x1), h), (0, 0, 0, 0))
    out.paste(left, (0, 0))
    out.paste(mid, (neck_x0, 0))
    out.paste(right, (neck_x0 + mid_w, 0))
    return clean_alpha(out, min_a=18)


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
            if p[x, y][3] < 28:
                p[x, y] = (0, 0, 0, 0)
    bbox = resized.getbbox()
    if bbox:
        resized = resized.crop(bbox)
    return resized


def compute_anchor(img: Image.Image, anchor_spec) -> tuple[float, int]:
    if isinstance(anchor_spec, tuple):
        return round(float(anchor_spec[0]), 1), int(anchor_spec[1])

    w, h = img.size
    ay = h
    if anchor_spec == "center":
        return round(w / 2.0, 1), ay

    # "torso": find largest 8-connected component of white-shirt pixels
    p = img.load()

    def largest_shirt_xs(y_start: int, y_end: int) -> list[int]:
        vis = bytearray(w * h)
        best: list[int] = []
        for y in range(max(0, y_start), min(h, y_end)):
            for x in range(w):
                if vis[y * w + x]:
                    continue
                r, g, b, a = p[x, y]
                if not (a >= 120 and r > 185 and g > 185 and b > 190 and (max(r, g, b) - min(r, g, b)) < 35):
                    continue
                q = deque([(x, y)])
                vis[y * w + x] = 1
                xs = []
                while q:
                    cx, cy = q.popleft()
                    xs.append(cx)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if (
                                0 <= nx < w
                                and max(0, y_start) <= ny < min(h, y_end)
                                and not vis[ny * w + nx]
                            ):
                                nr, ng, nb, na = p[nx, ny]
                                if na >= 120 and nr > 185 and ng > 185 and nb > 190 and (max(nr, ng, nb) - min(nr, ng, nb)) < 35:
                                    vis[ny * w + nx] = 1
                                    q.append((nx, ny))
                if len(xs) > len(best):
                    best = xs
        return best

    xs = largest_shirt_xs(int(h * 0.15), int(h * 0.75))
    if not xs:
        xs = largest_shirt_xs(0, h)
    if xs:
        mid = (min(xs) + max(xs) + 1) / 2.0
        return round(mid, 1), ay
    return round(w / 2.0, 1), ay


def pack_atlas(entries: list[tuple[str, Image.Image, object]], atlas_w: int = 1024, pad: int = 4):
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
    for (key, img, px, py), (_, _, anchor_spec) in zip(placements, entries):
        atlas.paste(img, (px, py))
        ax, ay = compute_anchor(img, anchor_spec)
        frames_meta[key] = {
            "x": px,
            "y": py,
            "w": img.width,
            "h": img.height,
            "ax": ax,
            "ay": ay,
        }
    return atlas, frames_meta


def make_preview(
    entries: list[tuple[str, Image.Image, object]],
    out_path: str,
    zoom: int = 1,
    cols: int = 6,
    cell_w_base: int = 140,
    cell_h_base: int = 120,
):
    cell_w = cell_w_base * zoom
    cell_h = cell_h_base * zoom
    rows = (len(entries) + cols - 1) // cols
    canvas = Image.new("RGBA", (cols * cell_w, rows * cell_h), (17, 24, 39, 255))
    draw = ImageDraw.Draw(canvas)
    for idx, (key, img, anchor_spec) in enumerate(entries):
        c = idx % cols
        r = idx // cols
        bx = c * cell_w
        by = r * cell_h
        draw.rectangle([bx, by, bx + cell_w - 1, by + cell_h - 1], outline=(51, 65, 85, 255))
        ax, ay = compute_anchor(img, anchor_spec)
        show_img = img.resize((img.width * zoom, img.height * zoom), Image.Resampling.NEAREST) if zoom > 1 else img
        ground_y = by + cell_h - 14 * zoom
        center_x = bx + cell_w // 2
        if show_img.width > cell_w - 12 and ax < img.width * 0.3:
            # Place wide forward-reaching attacks with torso left of center so nothing clips
            center_x = bx + int(cell_w * 0.22)
        px = int(round(center_x - ax * zoom))
        py = int(round(ground_y - ay * zoom))
        canvas.paste(show_img, (px, py), show_img)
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

    rows_idle = extract_labeled_rows(im_idle)
    run_frames = extract_run_strip(im_run)
    rows_move = extract_labeled_rows(im_move)
    rows_atk = extract_labeled_rows(im_atk)

    assert [len(r) for r in rows_idle] == [6, 6, 6, 6], f"Unexpected IDLE counts: {[len(r) for r in rows_idle]}"
    assert len(run_frames) == 6, f"Unexpected RUN strip count: {len(run_frames)}"
    assert [len(r) for r in rows_move] == [6, 6, 6, 6], f"Unexpected MOVE counts: {[len(r) for r in rows_move]}"
    assert [len(r) for r in rows_atk] == [6, 6, 6, 4], f"Unexpected ATK counts: {[len(r) for r in rows_atk]}"

    entries: list[tuple[str, Image.Image, object]] = []

    # 1. SHEET_IDLE: idle (6), crouch (frames 0..3), jump (6), win (6)
    for ci, raw in enumerate(rows_idle[0]):
        entries.append((f"idle_{ci}", scale_sprite(raw, TARGET_SCALE), "torso"))
    for ci in range(4):
        entries.append((f"crouch_{ci}", scale_sprite(rows_idle[1][ci], TARGET_SCALE), "torso"))
    for ci, raw in enumerate(rows_idle[2]):
        entries.append((f"jump_{ci}", scale_sprite(raw, TARGET_SCALE), "center"))
    for ci, raw in enumerate(rows_idle[3]):
        entries.append((f"win_{ci}", scale_sprite(raw, TARGET_SCALE), "torso"))

    # 2. SHEET_RUN -> walk (6); SHEET_MOVE rows 1..3 -> dash (6), super (6), ko (6)
    for ci, raw in enumerate(run_frames):
        entries.append((f"walk_{ci}", scale_sprite(raw, TARGET_SCALE), "torso"))
    for ci, raw in enumerate(rows_move[1]):
        entries.append((f"dash_{ci}", scale_sprite(raw, TARGET_SCALE), "torso"))
    for ci, raw in enumerate(rows_move[2]):
        entries.append((f"super_{ci}", scale_sprite(raw, TARGET_SCALE), "torso"))
    for ci, raw in enumerate(rows_move[3]):
        entries.append((f"ko_{ci}", scale_sprite(raw, TARGET_SCALE), "center"))

    # 3. SHEET_ATK: light (6), heavy (6), current nausea frames from kick (kick_1, kick_2, kick_4), sp1 (4)
    for ri, prefix in enumerate(("light", "heavy")):
        for ci, raw in enumerate(rows_atk[ri]):
            entries.append((f"{prefix}_{ci}", scale_sprite(raw, TARGET_SCALE), "torso"))

    for ci in (1, 2, 4):
        entries.append((f"kick_{ci}", scale_sprite(rows_atk[2][ci], TARGET_SCALE), "torso"))

    for ci, raw in enumerate(rows_atk[3]):
        src = shorten_neck_stretch(raw) if ci == 2 else raw
        entries.append((f"sp1_{ci}", scale_sprite(src, TARGET_SCALE), "torso"))

    # 4. Preserved frames verbatim from original atlas: kick_vomit (r2_f10), special2, jump_kick, throw
    def add_preserved(orig_key: str, new_key: str):
        fr = orig_data["frames"][orig_key]
        crop = orig_atlas.crop((fr["x"], fr["y"], fr["x"] + fr["w"], fr["y"] + fr["h"]))
        entries.append((new_key, crop, (fr["ax"], fr["ay"])))

    add_preserved("r2_f10", "kick_vomit")
    for i, ok in enumerate(("r2_f6", "r2_f7", "r2_f8")):
        add_preserved(ok, f"sp2_{i}")
    for i, ok in enumerate(("r1_f7", "r1_f8", "r1_f9", "r1_f10")):
        add_preserved(ok, f"jk_{i}")
    for ok in ("throwa_0", "throwa_2", "throwa_3", "throwb_0", "throwb_1", "throwb_2", "throwb_3"):
        add_preserved(ok, ok)

    atlas_img, frames_meta = pack_atlas(entries, atlas_w=1024, pad=4)
    atlas_img.save(OUT_PNG, format="PNG", optimize=True)

    manifest = {
        "id": "longneck",
        "atlas": "assets/sprites/longneck.png",
        "atlasWidth": atlas_img.width,
        "atlasHeight": atlas_img.height,
        "frames": frames_meta,
        "animations": {
            "idle":      {"frames": ["idle_0", "idle_1", "idle_2", "idle_3", "idle_4", "idle_5"], "fps": 7, "loop": True},
            "crouch":    {"frames": ["crouch_0", "crouch_1", "crouch_2", "crouch_3"], "fps": 14, "loop": False},
            "walk":      {"frames": ["walk_1", "walk_2", "walk_3", "walk_4"], "fps": 11, "loop": True},
            "dash":      {"frames": ["dash_0", "dash_1", "dash_2", "dash_3", "dash_4"], "fps": 18, "loop": True},
            "retreat":   {"frames": ["walk_4", "walk_3", "walk_2", "walk_1"], "fps": 10, "loop": True},
            "jump":      {"frames": ["jump_0", "jump_1", "jump_2", "jump_3", "jump_4", "jump_5"], "fps": 11, "loop": False},
            "jump_kick": {"frames": ["jk_0", "jk_1", "jk_2", "jk_3"], "fps": 12, "loop": False},
            "light":     {"frames": ["light_0", "light_1", "light_2", "light_3", "light_4", "light_5"], "fps": 18, "loop": False},
            "heavy":     {"frames": ["heavy_0", "heavy_1", "heavy_2", "heavy_3", "heavy_4", "heavy_5"], "fps": 14, "loop": False},
            "kick":      {"frames": ["kick_1", "kick_2", "kick_vomit", "kick_vomit", "kick_4"], "fps": 11, "loop": False},
            "special1":  {"frames": ["sp1_0", "sp1_1", "sp1_2", "sp1_2", "sp1_1", "sp1_3"], "fps": 10, "loop": False},
            "special2":  {"frames": ["sp2_0", "sp2_1", "sp2_2", "sp2_2"], "fps": 11, "loop": False},
            "super":     {"frames": ["super_0", "super_1", "super_2", "super_3", "super_3", "super_4", "super_5"], "fps": 9, "loop": False},
            "throw":     {"frames": ["throwa_0", "throwa_2", "throwa_3", "throwb_0", "throwb_1", "throwb_2", "throwb_3"], "fps": 14, "loop": False},
            "hit":       {"frames": ["ko_0", "ko_0"], "fps": 9, "loop": False},
            "ko":        {"frames": ["ko_0", "ko_1", "ko_2", "ko_3", "ko_4", "ko_5"], "fps": 9, "loop": False},
            "win":       {"frames": ["win_0", "win_1", "win_2", "win_3", "win_4", "win_5"], "fps": 7, "loop": True},
        },
    }
    with open(OUT_JSON, "w") as f:
        json.dump(manifest, f, indent=2)

    make_preview(entries, os.path.join(SCRATCH, "longneck_preview.png"), zoom=1, cols=6, cell_w_base=240, cell_h_base=130)
    entry_map = {k: e for k, *rest in entries for e in [(k, *rest)]}
    run_vomit_keys = ["walk_1", "walk_2", "walk_3", "walk_4", "kick_1", "kick_2", "kick_vomit", "kick_4"]
    make_preview(
        [entry_map[k] for k in run_vomit_keys],
        os.path.join(SCRATCH, "longneck_run_vomit_preview.png"),
        zoom=3,
        cols=5,
        cell_w_base=140,
        cell_h_base=120,
    )
    special_keys = (
        [f"sp1_{i}" for i in range(4)]
        + [f"sp2_{i}" for i in range(3)]
        + [f"super_{i}" for i in range(6)]
        + [f"walk_{i}" for i in range(1, 5)]
        + [f"dash_{i}" for i in range(5)]
    )
    special_entries = [entry_map[k] for k in special_keys]
    make_preview(special_entries, os.path.join(SCRATCH, "longneck_specials_preview.png"), zoom=2, cols=5, cell_w_base=240, cell_h_base=130)

    print(f"Built {OUT_PNG}: {atlas_img.size} ({len(entries)} frames, {os.path.getsize(OUT_PNG)} bytes)")
    for k in ("idle_0", "crouch_3", "walk_2", "kick_1", "kick_vomit", "kick_4", "sp1_2", "sp2_2", "super_3"):
        fm = frames_meta[k]
        print(f"  {k}: {fm['w']}x{fm['h']} ax={fm['ax']} ay={fm['ay']}")


if __name__ == "__main__":
    build()
