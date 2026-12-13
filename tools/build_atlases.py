#!/usr/bin/env python3
"""Build clean, transparent-background sprite atlases using pixel-masked
connected-component extraction (zero neighbor bleed!), JSON animation manifests,
and character portraits for all 4 fighters."""
import json
import os
from collections import deque
from PIL import Image

UPLOAD_DIR = "/home/antigravity/upload/63b696b4-f6c3-46ce-a9ba-0dbdec3e9f4d"
ROOT_DIR = "/home/antigravity/kof-fighter"
SPRITE_OUT = os.path.join(ROOT_DIR, "assets", "sprites")
PORTRAIT_OUT = os.path.join(ROOT_DIR, "assets", "portraits")
os.makedirs(SPRITE_OUT, exist_ok=True)
os.makedirs(PORTRAIT_OUT, exist_ok=True)


def flood_remove_bg(img, thresh=238):
    """Remove exterior white background via border flood-fill, keeping interior whites."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q = deque()

    def is_bg(r, g, b):
        return r >= thresh and g >= thresh and b >= thresh

    def seed(x, y):
        idx = y * w + x
        if not visited[idx]:
            r, g, b, a = px[x, y]
            if a == 0 or is_bg(r, g, b):
                visited[idx] = 1
                q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    r, g, b, a = px[nx, ny]
                    if a == 0 or is_bg(r, g, b):
                        visited[nidx] = 1
                        q.append((nx, ny))

    # Soften 1px bright white halo adjacent to transparent
    to_edit = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and r >= 218 and g >= 218 and b >= 218:
                if (px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or
                        px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0):
                    lum = (r + g + b) // 3
                    if lum >= 232:
                        to_edit.append((x, y, 0))
                    else:
                        to_edit.append((x, y, max(0, (242 - lum) * 10)))
    for x, y, na in to_edit:
        if na == 0:
            px[x, y] = (0, 0, 0, 0)
        else:
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, na)
    return rgba


def mask_text_bands(rgba, bands):
    """Clear horizontal text label bands by setting alpha=0.
    Each band is (y0, y1) for full width or (y0, y1, x0, x1) for a specific region."""
    w, h = rgba.size
    px = rgba.load()
    for band in bands:
        if len(band) == 4:
            y0, y1, x0, x1 = band
            x_start, x_end = max(0, x0), min(w, x1)
        else:
            y0, y1 = band
            x_start, x_end = 0, w
        for y in range(max(0, y0), min(h, y1)):
            for x in range(x_start, x_end):
                px[x, y] = (0, 0, 0, 0)


def segment_row_masked(rgba, y0, y1, split_xs=None, text_top_margin=44):
    """Segment sprites in [y0..y1] using pixel-masked connected components so
    adjacent sprites NEVER bleed boots/hands into each other's bounding boxes."""
    w, h = rgba.size
    y0 = max(0, y0)
    y1 = min(h - 1, y1)
    px = rgba.load()
    cut_set = set(split_xs or [])

    rh = y1 - y0 + 1
    visited = bytearray(w * rh)
    comps = []  # each: {"box": [x0,y0,x1,y1], "pts": [(x,y), ...]}

    for y in range(y0, y1 + 1):
        for x in range(w):
            if x in cut_set:
                continue
            idx = (y - y0) * w + x
            if not visited[idx] and px[x, y][3] > 20:
                q = deque([(x, y)])
                visited[idx] = 1
                minx = maxx = x
                miny = maxy = y
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    if cx < minx: minx = cx
                    if cx > maxx: maxx = cx
                    if cy < miny: miny = cy
                    if cy > maxy: maxy = cy
                    for dy in (-1, 0, 1):
                        ny = cy + dy
                        if ny < y0 or ny > y1:
                            continue
                        for dx in (-1, 0, 1):
                            if dx == 0 and dy == 0:
                                continue
                            nx = cx + dx
                            if 0 <= nx < w and nx not in cut_set:
                                nidx = (ny - y0) * w + nx
                                if not visited[nidx] and px[nx, ny][3] > 20:
                                    visited[nidx] = 1
                                    q.append((nx, ny))
                comps.append({"box": [minx, miny, maxx + 1, maxy + 1], "pts": pts})

    majors = []
    particles = []
    for c in comps:
        bx0, by0, bx1, by1 = c["box"]
        ch = by1 - by0
        area = len(c["pts"])
        if ch >= 28 and area >= 320:
            majors.append(c)
        elif ch >= 5 and area >= 18:
            # Filter out residual text header letters near the top of the row
            if ch <= 16 and area <= 180 and by0 < y0 + text_top_margin:
                continue
            particles.append(c)

    majors.sort(key=lambda c: c["box"][0])

    # Merge strongly overlapping vertical halves of the same body (never across explicit cuts)
    merged = []
    for m in majors:
        if merged:
            prev = merged[-1]
            pb = prev["box"]
            mb = m["box"]
            crossed_cut = any(pb[2] <= cx <= mb[0] or pb[0] < cx < mb[2] for cx in cut_set)
            overlap = min(pb[2], mb[2]) - max(pb[0], mb[0])
            min_w = min(pb[2] - pb[0], mb[2] - mb[0])
            if not crossed_cut and overlap > min_w * 0.35:
                pb[0] = min(pb[0], mb[0])
                pb[1] = min(pb[1], mb[1])
                pb[2] = max(pb[2], mb[2])
                pb[3] = max(pb[3], mb[3])
                prev["pts"].extend(m["pts"])
                continue
        merged.append(m)

    # Attach satellite particles (dust, aura, sweat drops) to nearest major body
    for p in particles:
        pb = p["box"]
        pcx = (pb[0] + pb[2]) / 2
        best_m = None
        best_dist = 15
        for m in merged:
            mb = m["box"]
            mcx = (mb[0] + mb[2]) / 2
            crossed_cut = any(min(pcx, mcx) < cx < max(pcx, mcx) for cx in cut_set)
            if crossed_cut:
                continue
            dist = 0 if mb[0] <= pcx <= mb[2] else min(abs(pcx - mb[0]), abs(pcx - mb[2]))
            if dist < best_dist:
                best_dist = dist
                best_m = m
        if best_m is not None:
            mb = best_m["box"]
            mb[0] = min(mb[0], pb[0])
            mb[1] = min(mb[1], pb[1])
            mb[2] = max(mb[2], pb[2])
            mb[3] = max(mb[3], pb[3])
            best_m["pts"].extend(p["pts"])

    # Render each frame strictly from its own pixel mask (zero neighbor bleed!)
    out_imgs = []
    for m in merged:
        bx0, by0, bx1, by1 = m["box"]
        fw = bx1 - bx0
        fh = by1 - by0
        im = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        opx = im.load()
        for (px_x, px_y) in m["pts"]:
            opx[px_x - bx0, px_y - by0] = px[px_x, px_y]
        bbox = im.getbbox()
        out_imgs.append(im.crop(bbox) if bbox else im)

    return out_imgs


def pack_atlas(char_id, named_frames, anchor_modes=None):
    """Pack list of (frame_name, PIL.Image) into a clean row-packed PNG atlas."""
    anchor_modes = anchor_modes or {}
    pad = 4
    max_row_w = 1024
    placements = []
    x = pad
    y = pad
    row_h = 0

    for fname, im in named_frames:
        fw, fh = im.size
        if x + fw + pad > max_row_w and x > pad:
            x = pad
            y += row_h + pad
            row_h = 0
        placements.append((fname, im, x, y, fw, fh))
        x += fw + pad
        if fh > row_h:
            row_h = fh

    atlas_w = max_row_w
    atlas_h = y + row_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    meta_frames = {}

    for fname, im, px_x, px_y, fw, fh in placements:
        atlas.paste(im, (px_x, px_y))
        mode = anchor_modes.get(fname, "center")
        if mode == "left_body":
            ax = min(fw * 0.28, 22)
        elif mode == "left_wide":
            ax = min(fw * 0.18, 28)
        elif mode == "right_body":
            ax = fw - min(fw * 0.28, 22)
        else:
            ax = fw * 0.5
        meta_frames[fname] = {
            "x": px_x,
            "y": px_y,
            "w": fw,
            "h": fh,
            "ax": round(ax, 1),
            "ay": fh,
        }

    atlas_path = os.path.join(SPRITE_OUT, f"{char_id}.png")
    atlas.save(atlas_path, optimize=True)
    return meta_frames, atlas_w, atlas_h


def build_portraits():
    """Extract clean portraits from turnaround sheets."""
    turnarounds = {
        "stinky": ("/home/antigravity/upload/04bf7d4d-79d4-4ead-9c4c-f79a29ad508d/Character_sprite_sheet_turnaround_9f7fe5e0.png", (42, 95, 290, 355)),
        "kazan": (os.path.join(UPLOAD_DIR, "Pixel_character_sprite_sheet_Kazan_d4a5d66f.png"), (72, 38, 305, 295)),
        "ratmaster": (os.path.join(UPLOAD_DIR, "Fighter_character_sprite_sheet_t…_49d76f2e.png"), (92, 22, 280, 250)),
        "longneck": (os.path.join(UPLOAD_DIR, "Fighter_character_sprite_sheet_t…_6414a691.png"), (125, 32, 310, 260)),
        "jobson": ("/home/antigravity/upload/e10d5631-f3be-43f4-a1f9-8520dc0c9f72/Character_holding_basketball_015c2e18.png", (335, 16, 655, 336)),
        "superautista": ("/home/antigravity/upload/a1696f87-df9a-4035-8bd9-9900c775a93a/Fighting_game_character_selectio…_25d26dad.png", (345, 20, 655, 330)),
        "kadu": ("/home/antigravity/upload/d272ba2e-6991-4418-93a7-d4c0e23f7bc6/Creating_16-bit_character_35c2f927.png", (392, 30, 635, 292)),
    }
    for cid, (fpath, box) in turnarounds.items():
        img = Image.open(fpath)
        rgba = flood_remove_bg(img, thresh=236)
        crop = rgba.crop(box)
        if cid == "kazan":
            cpx = crop.load()
            for cy in range(min(70, crop.height)):
                for cx in range(min(60, crop.width)):
                    cpx[cx, cy] = (0, 0, 0, 0)
        crop.thumbnail((160, 160), Image.Resampling.LANCZOS)
        out = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
        ox = (160 - crop.width) // 2
        oy = 160 - crop.height
        out.paste(crop, (ox, oy))
        out.save(os.path.join(PORTRAIT_OUT, f"{cid}.png"), optimize=True)
        print(f"Saved portrait: {cid}.png ({crop.size})")


def build_hit_fx():
    """Extract compact, transparent blood & saliva splash sprites from dark-bg sheet."""
    fx_dir = os.path.join(ROOT_DIR, "assets", "fx")
    os.makedirs(fx_dir, exist_ok=True)
    src_path = "/home/antigravity/upload/b3070caf-6b06-4e6b-aa95-f4a3ebd65e33/Blood_and_saliva_sprites_8a3d3ac4.jpg"
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    px = img.load()

    # Sample dark background color from corner (~22, 24, 29) and key smoothly by distance
    bg_r, bg_g, bg_b = px[4, 4][:3]
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            dist = max(abs(r - bg_r), abs(g - bg_g), abs(b - bg_b))
            if dist <= 14:
                px[x, y] = (0, 0, 0, 0)
            elif dist < 44:
                a = int((dist - 14) / 30.0 * 255)
                px[x, y] = (r, g, b, a)

    # Pick 12 clean, varied cells from the 12x7 grid (blood, saliva, mixed)
    # Grid cell size is ~85x82
    picks = [
        # Blood (rows 0-2)
        ("blood_0", 2, 0), ("blood_1", 3, 0), ("blood_2", 10, 0), ("blood_3", 4, 2),
        # Saliva (rows 3-4)
        ("saliva_0", 2, 3), ("saliva_1", 3, 3), ("saliva_2", 10, 3), ("saliva_3", 6, 4),
        # Mixed blood + saliva (rows 5-6)
        ("mixed_0", 2, 5), ("mixed_1", 3, 5), ("mixed_2", 9, 5), ("mixed_3", 3, 6),
    ]
    cw = w / 12.0
    ch = h / 7.0
    tile = 56
    atlas = Image.new("RGBA", (tile * len(picks), tile), (0, 0, 0, 0))
    meta = {"atlas": "assets/fx/hit_fx.png", "blood": [], "saliva": [], "mixed": [], "frames": {}}

    for idx, (name, col, row) in enumerate(picks):
        x0 = int(col * cw)
        y0 = int(row * ch)
        x1 = int((col + 1) * cw)
        y1 = int((row + 1) * ch)
        crop = img.crop((x0, y0, x1, y1))
        bbox = crop.getbbox()
        if bbox:
            crop = crop.crop(bbox)
        crop.thumbnail((tile - 4, tile - 4), Image.Resampling.LANCZOS)
        ox = idx * tile + (tile - crop.width) // 2
        oy = (tile - crop.height) // 2
        atlas.paste(crop, (ox, oy))
        meta["frames"][name] = {"x": ox, "y": oy, "w": crop.width, "h": crop.height}
        cat = name.split("_")[0]
        meta[cat].append(name)

    atlas.save(os.path.join(fx_dir, "hit_fx.png"), optimize=True)
    with open(os.path.join(fx_dir, "hit_fx.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"Built hit_fx: {len(picks)} sprites -> {atlas.size}")


def build_gore_fx():
    """Extract transparent skull, ribcage, organs, bones, blood bursts, and ground remains."""
    fx_dir = os.path.join(ROOT_DIR, "assets", "fx")
    os.makedirs(fx_dir, exist_ok=True)
    src_path = "/home/antigravity/upload/aedd0779-4dd4-4710-977a-761e72de68bc/Human_bones_exploding_and_falling_d3ea04f6_2K.png"
    rgba = flood_remove_bg(Image.open(src_path), thresh=238)
    w, h = rgba.size
    row_h = h // 5
    rows = [segment_row_masked(rgba, r * row_h, (r + 1) * row_h - 1, text_top_margin=0) for r in range(5)]

    picks = [
        ("skull",       0, 1, "giblet", 64),
        ("skull_crack", 0, 2, "giblet", 64),
        ("ribcage",     1, 0, "giblet", 76),
        ("heart",       1, 3, "giblet", 66),
        ("organ_1",     1, 6, "giblet", 54),
        ("organ_2",     1, 7, "giblet", 56),
        ("organ_3",     1, 8, "giblet", 58),
        ("spine",       2, 0, "giblet", 68),
        ("femur",       2, 2, "giblet", 66),
        ("bone_arm",    2, 5, "giblet", 64),
        ("pelvis",      2, 7, "giblet", 66),
        ("burst_0",     3, 0, "burst",  92),
        ("burst_1",     3, 1, "burst",  92),
        ("pile",        4, 5, "ground", 110),
        ("puddle",      4, 7, "ground", 96),
    ]

    pad = 4
    max_w = 512
    x = pad; y = pad; rh = 0
    placements = []
    for name, r_idx, c_idx, cat, max_dim in picks:
        if r_idx >= len(rows) or c_idx >= len(rows[r_idx]):
            continue
        im = rows[r_idx][c_idx].copy()
        im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        fw, fh = im.size
        if x + fw + pad > max_w and x > pad:
            x = pad; y += rh + pad; rh = 0
        placements.append((name, cat, im, x, y, fw, fh))
        x += fw + pad
        if fh > rh: rh = fh

    atlas = Image.new("RGBA", (max_w, y + rh + pad), (0, 0, 0, 0))
    meta = {"atlas": "assets/fx/gore_fx.png", "giblets": [], "bursts": [], "frames": {}}
    for name, cat, im, px_x, px_y, fw, fh in placements:
        atlas.paste(im, (px_x, px_y))
        meta["frames"][name] = {"x": px_x, "y": px_y, "w": fw, "h": fh}
        if cat == "giblet": meta["giblets"].append(name)
        elif cat == "burst": meta["bursts"].append(name)

    atlas.save(os.path.join(fx_dir, "gore_fx.png"), optimize=True)
    with open(os.path.join(fx_dir, "gore_fx.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"Built gore_fx: {len(placements)} sprites -> {atlas.size}")


def build_character(char_id, filename, row_defs, anim_map, anchor_rules=None, text_bands=None, row_scales=None, frame_scales=None, extra_crops=None, extra_sheets=None):
    full_path = filename if os.path.isabs(filename) else os.path.join(UPLOAD_DIR, filename)
    img = Image.open(full_path)
    rgba = flood_remove_bg(img, thresh=238)
    if text_bands:
        mask_text_bands(rgba, text_bands)
    row_scales = row_scales or {}
    frame_scales = frame_scales or {}
    extra_crops = extra_crops or {}
    extra_sheets = extra_sheets or []

    row_frames = []
    for (ry0, ry1, splits) in row_defs:
        imgs = segment_row_masked(rgba, ry0, ry1, splits)
        row_frames.append(imgs)
        print(f"  {char_id} row {len(row_frames)-1}: {len(imgs)} frames")

    named_frames = []
    anchor_modes = {}
    animations = {}
    used = {}

    # Cache loaded extra source sheets so repeated crops/rows only flood-fill once
    extra_src_cache = {}
    def get_extra_rgba(path, tb=None):
        key = (path, tuple(tb) if tb else None)
        if key not in extra_src_cache:
            im_rgba = flood_remove_bg(Image.open(path), thresh=238)
            if tb:
                mask_text_bands(im_rgba, tb)
            extra_src_cache[key] = im_rgba
        return extra_src_cache[key]

    # Extract frames from any additional sprite sheet or row (e.g. Kazan win pose, Super Autista fallback rows)
    for es in extra_sheets:
        es_rgba = get_extra_rgba(es["path"], es.get("text_bands"))
        ey0 = es.get("y0", 0)
        ey1 = es.get("y1", es_rgba.height - 1)
        es_imgs = segment_row_masked(es_rgba, ey0, ey1, es.get("splits"))
        prefix = es["prefix"]
        target_h = es.get("target_h", 92)
        base_h = max(im.height for im in es_imgs) if es_imgs else target_h
        scale = target_h / base_h
        for i, im in enumerate(es_imgs):
            nw = max(1, int(round(im.width * scale)))
            nh = max(1, int(round(im.height * scale)))
            im = im.resize((nw, nh), Image.Resampling.LANCZOS)
            key = f"{prefix}_{i}"
            used[key] = True
            named_frames.append((key, im))
            if "anchor" in es:
                anchor_modes[key] = es["anchor"]
        print(f"  {char_id} extra sheet '{prefix}': {len(es_imgs)} frames (scale={scale:.2f})")

    # Extract any custom named crops (e.g. individual tool projectiles, full barrage composite)
    for cname, cspec in extra_crops.items():
        src_rgba = get_extra_rgba(cspec["source"]) if "source" in cspec else rgba
        x0, y0, x1, y1 = cspec["box"]
        crop = src_rgba.crop((x0, y0, x1, y1))
        bbox = crop.getbbox()
        if bbox:
            crop = crop.crop(bbox)
        sc = cspec.get("scale", 1.0)
        if abs(sc - 1.0) > 0.01:
            crop = crop.resize((max(1, int(round(crop.width * sc))), max(1, int(round(crop.height * sc)))), Image.Resampling.LANCZOS)
        used[cname] = True
        named_frames.append((cname, crop))
        if "anchor" in cspec:
            anchor_modes[cname] = cspec["anchor"]

    for anim_name, spec in anim_map.items():
        frame_refs = spec["frames"]
        anim_frame_names = []
        for ref in frame_refs:
            if isinstance(ref, str):
                if ref in used:
                    anim_frame_names.append(ref)
                else:
                    print(f"  WARNING: {char_id} missing extra crop '{ref}' for {anim_name}")
                continue
            r_idx, f_idx = ref
            key = f"r{r_idx}_f{f_idx}"
            if key not in used:
                if r_idx < len(row_frames) and f_idx < len(row_frames[r_idx]):
                    im = row_frames[r_idx][f_idx]
                    sc = frame_scales.get((r_idx, f_idx), row_scales.get(r_idx, 1.0))
                    if abs(sc - 1.0) > 0.01:
                        nw = max(1, int(round(im.width * sc)))
                        nh = max(1, int(round(im.height * sc)))
                        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
                    used[key] = True
                    named_frames.append((key, im))
                    if anchor_rules and (r_idx, f_idx) in anchor_rules:
                        anchor_modes[key] = anchor_rules[(r_idx, f_idx)]
                else:
                    print(f"  WARNING: {char_id} missing frame ({r_idx},{f_idx}) for {anim_name}")
                    continue
            anim_frame_names.append(key)
        animations[anim_name] = {
            "frames": anim_frame_names,
            "fps": spec.get("fps", 10),
            "loop": spec.get("loop", True),
        }

    meta_frames, aw, ah = pack_atlas(char_id, named_frames, anchor_modes)
    manifest = {
        "id": char_id,
        "atlas": f"assets/sprites/{char_id}.png",
        "atlasWidth": aw,
        "atlasHeight": ah,
        "frames": meta_frames,
        "animations": animations,
    }
    json_path = os.path.join(SPRITE_OUT, f"{char_id}.json")
    with open(json_path, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"Built {char_id}: {len(named_frames)} unique frames -> {aw}x{ah}")


if __name__ == "__main__":
    build_portraits()
    build_hit_fx()
    build_gore_fx()

    _THROW_DIR = "/home/antigravity/upload/f06dd639-c8d4-4859-80a4-bcd8a176006d"

    # 1. KAZAN
    build_character(
        "kazan",
        "Kazan_pixel_art_sprite_sheet_5922fb07.png",
        row_defs=[
            (35, 130, None),   # 0..3 idle, 4..7 walk
            (138, 245, None),  # 0..3 run, 4..6 crouch, 7..11 jump
            (255, 340, None),  # 0..5 rolling ball
            (350, 460, None),  # 0..5 leap & heavy stomp
            (475, 565, None),  # 0..5 belly flop
        ],
        text_bands=[(0, 34), (128, 140), (242, 256), (336, 351), (455, 478)],
        extra_sheets=[
            {
                "path": "/home/antigravity/upload/b3070caf-6b06-4e6b-aa95-f4a3ebd65e33/imagem_997f005a.png",
                "prefix": "win",
                "target_h": 98,
                "anchor": "center",
            },
            {
                "path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_87d53640.png",
                "y0": 150, "y1": 420,
                "prefix": "throw",
                "target_h": 112,
                "anchor": "center",
            },
        ],
        anim_map={
            "idle":       {"frames": [(0,0),(0,1),(0,2),(0,3)], "fps": 8, "loop": True},
            "walk":       {"frames": [(0,4),(0,5),(0,6),(0,7)], "fps": 9, "loop": True},
            "retreat":    {"frames": [(0,7),(0,6),(0,5),(0,4)], "fps": 8, "loop": True},
            "dash":       {"frames": [(1,0),(1,1),(1,2),(1,3)], "fps": 12, "loop": True},
            "crouch":     {"frames": [(1,4),(1,5),(1,6)], "fps": 10, "loop": False},
            "jump":       {"frames": [(1,7),(1,8),(1,9),(1,10),(1,11)], "fps": 10, "loop": False},
            "light":      {"frames": [(0,0),(4,0),(4,0),(0,1)], "fps": 14, "loop": False},
            "heavy":      {"frames": [(3,0),(3,1),(4,0),(0,0)], "fps": 11, "loop": False},
            "kick":       {"frames": [(3,0),(3,3),(3,4),(3,5)], "fps": 11, "loop": False},
            "jump_kick":  {"frames": [(1,8),(4,1),(4,2),(3,3)], "fps": 12, "loop": False},
            "special1":   {"frames": [(2,0),(2,1),(2,2),(2,3),(2,1),(2,2),(2,3),(2,1),(2,2),(2,3),(2,4),(2,5)], "fps": 16, "loop": False},
            "special2":   {"frames": [(3,0),(3,1),(3,2),(3,3),(3,4),(3,5)], "fps": 11, "loop": False},
            "super":      {"frames": [(4,0),(4,1),(4,1),(4,2),(4,3),(4,4),(4,5)], "fps": 10, "loop": False},
            "throw":      {"frames": ["throw_0","throw_1","throw_2","throw_3","throw_4","throw_5","throw_6","throw_7"], "fps": 15, "loop": False},
            "hit":        {"frames": [(1,10),(1,5)], "fps": 8, "loop": False},
            "ko":         {"frames": [(4,2),(4,3),(4,4)], "fps": 7, "loop": False},
            "win":        {"frames": ["win_0","win_1","win_2","win_3","win_4","win_3","win_4"], "fps": 6, "loop": True},
        },
    )

    # 2. PANO DE PIA — MECÂNICO (stinky)
    build_character(
        "stinky",
        "/home/antigravity/upload/04bf7d4d-79d4-4ead-9c4c-f79a29ad508d/Sprite_sheet_of_fighting_character_094b4a8d.png",
        row_defs=[
            (54, 145, None),
            (190, 280, None),
            (292, 422, None),
            (462, 558, [962]),  # split win pair
        ],
        text_bands=[(0, 54), (144, 190), (278, 319), (420, 468)],
        row_scales={
            2: 0.92,
            3: 0.90,
        },
        frame_scales={
            (0, 7): 1.12, (0, 8): 1.12, (0, 9): 1.12,
            (0, 10): 1.08, (0, 11): 1.08,
            (2, 4): 0.98, (2, 5): 1.0,
        },
        anchor_rules={
            (1, 1): "left_body",
            (1, 2): "left_body",
            (1, 4): "left_body",
            (1, 5): "left_body",
            (1, 12): "left_body",
            (2, 4): "left_wide",   # Exhaust Blast
            (3, 2): "left_wide",   # Releasing Soot Fury
            (3, 3): "left_wide",   # Tool Barrage
        },
        extra_sheets=[
            {
                "path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_b8e13306.png",
                "text_bands": [(385, 430)],
                "y0": 425, "y1": 572,
                "prefix": "throw",
                "target_h": 96,
                "anchor": "center",
            },
        ],
        extra_crops={
            "tool_barrage_full": {"box": (405, 462, 567, 557), "scale": 0.90, "anchor": "left_wide"},
            "tool_throw_body":   {"box": (405, 469, 476, 556), "scale": 0.90, "anchor": "left_body"},
            "tool_wrench_big":   {"box": (487, 476, 527, 495), "scale": 1.0,  "anchor": "center"},
            "tool_wrench_mid":   {"box": (484, 508, 521, 524), "scale": 1.0,  "anchor": "center"},
            "tool_oilcan":       {"box": (527, 504, 556, 528), "scale": 1.0,  "anchor": "center"},
            "tool_gear":         {"box": (545, 487, 566, 507), "scale": 1.0,  "anchor": "center"},
            "tool_bolt":         {"box": (494, 521, 513, 540), "scale": 1.0,  "anchor": "center"},
        },
        anim_map={
            "idle":       {"frames": [(0,0),(0,1),(0,2),(0,3)], "fps": 7, "loop": True},
            "crouch":     {"frames": [(0,4),(0,5),(0,6)], "fps": 10, "loop": False},
            "walk":       {"frames": [(0,7),(0,8),(0,9)], "fps": 7, "loop": True},
            "dash":       {"frames": [(0,7),(0,8),(0,9)], "fps": 13, "loop": True},
            "retreat":    {"frames": [(0,10),(0,11)], "fps": 7, "loop": True},
            "jump":       {"frames": [(0,13),(0,14),(0,15),(0,16),(0,17)], "fps": 10, "loop": False},
            "light":      {"frames": [(1,0),(1,1),(1,2)], "fps": 14, "loop": False},
            "heavy":      {"frames": [(1,3),(1,4),(1,5)], "fps": 12, "loop": False},
            "jump_kick":  {"frames": [(1,7),(1,8),(1,9),(1,10)], "fps": 12, "loop": False},
            "kick":       {"frames": [(1,11),(1,12),(1,13)], "fps": 13, "loop": False},
            "spin_kick":  {"frames": [(1,15),(1,16),(1,17)], "fps": 12, "loop": False},
            "charge":     {"frames": [(2,0),(2,1),(2,2),(2,3)], "fps": 9, "loop": False},
            "special1":   {"frames": [(1,3),"tool_throw_body",(2,5)], "fps": 10, "loop": False},
            "tools":      {"frames": ["tool_wrench_big","tool_wrench_mid","tool_oilcan","tool_gear","tool_bolt"], "fps": 8, "loop": True},
            "special2":   {"frames": [(2,7),(2,8),(2,9),(2,10)], "fps": 11, "loop": False},
            "super":      {"frames": [(3,0),(3,1),"tool_barrage_full","tool_barrage_full",(2,5)], "fps": 7, "loop": False},
            "throw":      {"frames": ["throw_0","throw_1","throw_2","throw_3","throw_3","throw_4"], "fps": 12, "loop": False},
            "hit":        {"frames": [(3,4),(3,5)], "fps": 9, "loop": False},
            "ko":         {"frames": [(3,5),(3,6),(3,7)], "fps": 7, "loop": False},
            "win":        {"frames": [(3,8),(3,9),(3,10)], "fps": 5, "loop": True},
        },
    )

    # 3. DANILO FIM-DO-RATO (ratmaster)
    build_character(
        "ratmaster",
        "Character_sprite_sheet_attack_poses_43a19280.png",
        row_defs=[
            (54, 140, None),
            (188, 278, [148]),       # split light jab end
            (315, 420, [154, 621]),  # start below ROWING/RISING/UPPERCUT text!
            (464, 560, [160, 840]),  # split summon pair & full KO lying frame!
        ],
        text_bands=[(0, 52), (140, 188), (277, 315), (420, 464)],
        row_scales={
            1: 1.06,  # match idle body height (~82px) during basic attacks
            2: 1.06,  # match idle body height during specials
            3: 1.06,  # match idle body height during super/hit/ko
        },
        frame_scales={
            (0, 1): 1.09, (0, 2): 1.03,            # keep all 4 idle frames locked at ~82-83px!
            (0, 7): 1.14, (0, 8): 1.14, (0, 10): 1.12, # match dash body height to idle
            (0, 11): 1.06, (0, 12): 1.08, (0, 13): 1.05, (0, 14): 1.06, # match walk/retreat height
            (2, 7): 1.0,  # Spirit Rat projectile
            (2, 11): 1.0, # Rising Uppercut (tall with spirit rat)
            (3, 3): 1.0,  # Epic Summon aura
            (3, 4): 1.0,  # Giant Spirit Rat Beast
            (3, 12): 1.0, (3, 13): 1.0, (3, 14): 1.0, # Win frames already 81-84px
        },
        anchor_rules={
            (1, 1): "left_body",
            (1, 5): "left_body",
            (1, 6): "left_body",
            (1, 13): "left_body",
            (2, 6): "left_body",     # Throw motion
            (2, 7): "center",        # Spirit Rat projectile
            (3, 4): "center",        # Spirit Rat Beast
            (3, 5): "left_body",     # Rat Swarm cast
        },
        extra_sheets=[
            {
                "path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_481b785b.png",
                "text_bands": [(395, 445)],
                "y0": 440, "y1": 570,
                "prefix": "throw",
                "target_h": 88,
                "anchor": "left_body",
            },
        ],
        anim_map={
            "idle":       {"frames": [(0,0),(0,1),(0,2),(0,3)], "fps": 7, "loop": True},
            "crouch":     {"frames": [(0,4),(0,5),(0,6)], "fps": 10, "loop": False},
            "dash":       {"frames": [(0,7),(0,8),(0,10)], "fps": 12, "loop": True}, # exclude squeezed (0,9)
            "walk":       {"frames": [(0,11),(0,12),(0,13),(0,14)], "fps": 9, "loop": True},
            "retreat":    {"frames": [(0,14),(0,13),(0,12),(0,11)], "fps": 8, "loop": True},
            "jump":       {"frames": [(0,15),(0,16),(0,17),(0,18),(0,19)], "fps": 10, "loop": False},
            "light":      {"frames": [(1,0),(1,1),(1,3)], "fps": 14, "loop": False}, # clean jab without sliced (1,2)
            "heavy":      {"frames": [(1,4),(1,5),(1,6)], "fps": 12, "loop": False},
            "jump_kick":  {"frames": [(1,8),(1,9),(1,10),(1,11)], "fps": 12, "loop": False},
            "kick":       {"frames": [(1,12),(1,13),(1,14),(1,15)], "fps": 13, "loop": False},
            "spin_kick":  {"frames": [(1,16),(1,17),(1,18)], "fps": 12, "loop": False},
            "special1":   {"frames": [(2,5),(2,6),(2,8)], "fps": 10, "loop": False},
            "projectile": {"frames": [(2,7)], "fps": 8, "loop": True},
            "special2":   {"frames": [(2,9),(2,10),(2,11),(2,12),(2,13)], "fps": 12, "loop": False},
            "super":      {"frames": [(3,1),(3,2),(3,3),(3,5)], "fps": 8, "loop": False},
            "super_proj": {"frames": [(3,4)], "fps": 8, "loop": True},
            "throw":      {"frames": ["throw_0","throw_1","throw_2","throw_2"], "fps": 10, "loop": False},
            "hit":        {"frames": [(3,7),(3,8)], "fps": 9, "loop": False},
            "ko":         {"frames": [(3,8),(3,9),(3,10)], "fps": 7, "loop": False},
            "win":        {"frames": [(3,12),(3,13),(3,14)], "fps": 5, "loop": True},
        },
    )

    # 4. SECÃO (longneck)
    build_character(
        "longneck",
        "/home/antigravity/upload/560c97d7-484c-424d-b222-2875e43204d2/Character_sprite_sheet_pixel_art_16d08adc.png",
        row_defs=[
            (45, 140, [459]),        # clean dash split
            (185, 276, None),
            (295, 418, [108]),       # split power charge aura pair
            (442, 556, [104]),       # split epic summoning lightning pair
        ],
        text_bands=[
            (0, 45),
            (140, 184),
            (276, 315, 0, 610),      # SPECIAL MOVES / POWER CHARGE / LONG NECK STRIKE headers
            (276, 315, 670, 1024),   # 08 GROUND SLAM header (leaves tall uppercut headbutt untouched!)
            (420, 441),              # GOLPE SUPER title
            (440, 458, 0, 100),      # EPIC SUMMONING label on left (leaves lightning aura untouched!)
            (440, 458, 550, 1024),   # HIT-STUN / KNOCKOUT / 08 WIN labels
            (555, 576),
        ],
        anchor_rules={
            (1, 1): "left_body",
            (1, 4): "left_body",
            (1, 5): "left_body",
            (1, 13): "left_body",
            (2, 4): "left_wide",     # Long Neck Strike extended neck
            (2, 8): "center",        # Rising elongated-neck headbutt
            (2, 10): "left_body",    # Vomit attack forward stream
            (3, 3): "left_wide",     # Super Lightning Dragon Neck Strike
        },
        extra_sheets=[
            {
                "path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_f62ef224.png",
                "y0": 80, "y1": 310,
                "prefix": "throwa",
                "target_h": 92,
                "anchor": "left_body",
            },
            {
                "path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_f62ef224.png",
                "y0": 315, "y1": 570,
                "prefix": "throwb",
                "target_h": 92,
                "anchor": "left_body",
            },
        ],
        anim_map={
            "idle":       {"frames": [(0,0),(0,1),(0,2),(0,3)], "fps": 7, "loop": True},
            "crouch":     {"frames": [(0,4),(0,5),(0,6)], "fps": 10, "loop": False},
            "dash":       {"frames": [(0,7),(0,8),(0,9),(0,10)], "fps": 12, "loop": True},
            "walk":       {"frames": [(0,11),(0,12),(0,13)], "fps": 9, "loop": True},
            "retreat":    {"frames": [(0,13),(0,12),(0,11)], "fps": 8, "loop": True},
            "jump":       {"frames": [(0,14),(0,15),(0,16),(0,17),(0,18)], "fps": 10, "loop": False},
            "light":      {"frames": [(1,0),(1,1),(1,2)], "fps": 14, "loop": False},
            "heavy":      {"frames": [(1,3),(1,4),(1,5),(1,6)], "fps": 12, "loop": False},
            "jump_kick":  {"frames": [(1,7),(1,8),(1,9),(1,10)], "fps": 12, "loop": False},
            "kick":       {"frames": [(2,9),(2,10),(2,10),(2,11)], "fps": 10, "loop": False},
            "spin_kick":  {"frames": [(1,15),(1,16),(1,17),(1,18)], "fps": 12, "loop": False},
            "special1":   {"frames": [(2,3),(2,4),(2,4),(2,5)], "fps": 9, "loop": False},
            "special2":   {"frames": [(2,6),(2,7),(2,8),(2,8)], "fps": 11, "loop": False},
            "super":      {"frames": [(3,0),(3,1),(3,2),(3,3),(3,3),(3,3)], "fps": 10, "loop": False},
            "throw":      {"frames": ["throwa_0","throwa_2","throwa_3","throwb_0","throwb_1","throwb_2","throwb_3"], "fps": 14, "loop": False},
            "hit":        {"frames": [(3,4),(3,5),(3,6)], "fps": 10, "loop": False},
            "ko":         {"frames": [(3,7),(3,8)], "fps": 6, "loop": False},
            "win":        {"frames": [(3,9),(3,10),(3,11)], "fps": 5, "loop": True},
        },
    )

    # 5. JOBSON (Craque do Basquete Tricolor)
    build_character(
        "jobson",
        "/home/antigravity/upload/560c97d7-484c-424d-b222-2875e43204d2/Sprite_sheet_de_personagem_jogando_072a546e.png",
        row_defs=[
            (54, 145, [446]),        # split touching dash frames
            (190, 280, None),
            (305, 420, None),
            (455, 560, [560]),       # split touching hit-stun frames
        ],
        text_bands=[
            (0, 54),
            (144, 190),
            (278, 322, 0, 620),      # SPECIAL MOVES / 07 UPPERCUT labels (leaves raised fist intact)
            (420, 442),              # DESPERATION MOVE title
            (440, 463, 0, 260),      # 08 EPIC FINAL MOVE label
            (440, 456, 500, 1024),   # HIT-STUN & WIN labels (leaves Star of David top peak intact!)
        ],
        row_scales={
            2: 0.90,
            3: 0.90,
        },
        frame_scales={
            (0, 7): 1.12, (0, 8): 1.12, (0, 9): 1.12,
            (0, 10): 1.08, (0, 11): 1.08,
            (1, 16): 1.0,  # flaming basketball projectile
            (3, 5): 1.0,   # giant Star of David projectile
        },
        anchor_rules={
            (1, 1): "left_body",
            (1, 2): "left_body",
            (1, 4): "left_body",
            (1, 5): "left_body",
            (1, 9): "left_body",
            (1, 14): "left_body",
            (1, 15): "left_body",
            (1, 16): "center",
            (3, 4): "left_body",
            (3, 5): "center",
        },
        extra_sheets=[
            {
                "path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_ba3dbd21.png",
                "y0": 180, "y1": 430,
                "prefix": "throw",
                "target_h": 88,
                "anchor": "center",
            },
        ],
        anim_map={
            "idle":       {"frames": [(0,0),(0,1),(0,2),(0,3)], "fps": 7, "loop": True},
            "crouch":     {"frames": [(0,4),(0,5),(0,6)], "fps": 10, "loop": False},
            "walk":       {"frames": [(0,7),(0,8),(0,9)], "fps": 7, "loop": True},
            "dash":       {"frames": [(0,7),(0,8),(0,9)], "fps": 13, "loop": True},
            "retreat":    {"frames": [(0,10),(0,11)], "fps": 7, "loop": True},
            "jump":       {"frames": [(0,13),(0,14),(0,15),(0,16),(0,17)], "fps": 10, "loop": False},
            "light":      {"frames": [(1,0),(1,1),(1,2)], "fps": 14, "loop": False},
            "heavy":      {"frames": [(1,3),(1,4),(1,5)], "fps": 12, "loop": False},
            "kick":       {"frames": [(1,7),(1,8),(1,9),(1,10)], "fps": 13, "loop": False},
            "jump_kick":  {"frames": [(1,7),(1,8),(1,9),(1,10)], "fps": 12, "loop": False},
            "special1":   {"frames": [(1,11),(1,12),(1,13),(1,14),(1,15)], "fps": 13, "loop": False},
            "projectile": {"frames": [(1,16)], "fps": 8, "loop": True},
            "special2":   {"frames": [(2,0),(2,1),(2,2),(2,3)], "fps": 11, "loop": False},
            "super":      {"frames": [(3,0),(3,1),(3,2),(3,3),(3,4),(3,4)], "fps": 10, "loop": False},
            "super_proj": {"frames": [(3,5)], "fps": 8, "loop": True},
            "throw":      {"frames": ["throw_0","throw_1","throw_2","throw_3","throw_4","throw_5"], "fps": 13, "loop": False},
            "hit":        {"frames": [(3,6),(3,7)], "fps": 9, "loop": False},
            "ko":         {"frames": [(3,8),(3,9),(3,10)], "fps": 7, "loop": False},
            "win":        {"frames": [(3,11),(3,12),(3,13),(3,14)], "fps": 6, "loop": True},
        },
    )

    # 6. SUPER AUTISTA (Cordão Bumerangue & Impulso Sensorial)
    _SA_PREV = "/home/antigravity/upload/3248f7a0-1d3e-4851-8d75-5d6955edc8f4/Character_animations_for_game_de…_84634a63.png"
    _SA_PREV_TB = [
        (0, 21), (73, 85), (137, 150), (201, 213),
        (264, 276), (325, 337),
        (389, 401, 0, 80),
        (451, 463, 0, 90),
        (512, 526),
    ]
    build_character(
        "superautista",
        "/home/antigravity/upload/d9047d8c-1d97-468e-9e40-ce209fb2b7ce/Character_attack_sheet_sprites_a…_8c7f46d4.png",
        row_defs=[
            (12, 125, None),  # 0..2 movimentacao, 3..5 pulo
            (132, 240, None), # 0..2 soco, 3..5 soco forte
            (248, 358, None), # 0..3 cordao de autismo bumerangue
            (362, 463, None), # 0..3 dash sensorial
            (468, 568, None), # 0..2 derrotado
        ],
        text_bands=[
            (0, 60, 0, 190),      # MOVIMENTAÇÃO
            (0, 60, 500, 590),    # PULO
            (125, 175, 0, 140),   # SOCO
            (125, 175, 500, 620), # SOCO FORTE
            (245, 315, 0, 240),   # CORDÃO DE AUTISMO BUMERANGUE
            (360, 410, 0, 210),   # DASH SENSORIAL
            (465, 520, 0, 210),   # DERROTADO
        ],
        row_scales={
            0: 0.82,
            1: 0.82,
            2: 0.82,
            3: 0.82,
            4: 0.82,
        },
        anchor_rules={
            (1, 1): "left_body",
            (1, 4): "left_body",
            (1, 5): "left_body",
            (2, 1): "left_wide",
            (2, 2): "center",
            (3, 1): "center",
            (3, 2): "center",
            (3, 3): "center",
        },
        extra_sheets=[
            {"path": "/home/antigravity/upload/1c57bb35-dd93-45c0-80d0-fa8f7db5c9aa/Sprite_tossing_hair_and_smiling_b1ac9586.png", "text_bands": [(0, 82)], "y0": 82, "y1": 575, "prefix": "win", "target_h": 88, "anchor": "center"},
            {"path": "/home/antigravity/upload/aa0636ca-f5c6-4e67-a451-7a1e4a9cf733/Sprites_executing_uppercut_and_kick_963f575f.png", "text_bands": [(0, 52, 0, 210), (315, 355, 0, 180)], "y0": 318, "y1": 565, "prefix": "kick", "target_h": 106, "anchor": "left_body"},
            {"path": "/home/antigravity/upload/aa0636ca-f5c6-4e67-a451-7a1e4a9cf733/Sprites_executing_uppercut_and_kick_963f575f.png", "text_bands": [(0, 52, 0, 210), (315, 355, 0, 180)], "y0": 12, "y1": 308, "prefix": "uppercut", "target_h": 127, "anchor": "center"},
            {"path": f"{_THROW_DIR}/Sprites_de_golpe_de_agarrão_33e65c82.png", "y0": 150, "y1": 450, "prefix": "throw", "target_h": 92, "anchor": "center"},
        ],
        extra_crops={
            "lanyard_spin": {"source": _SA_PREV, "box": (515, 86, 588, 129), "scale": 1.0, "anchor": "center"},
        },
        anim_map={
            "idle":       {"frames": [(0,0),(0,2)], "fps": 5, "loop": True},
            "walk":       {"frames": [(0,0),(0,1),(0,2)], "fps": 8, "loop": True},
            "retreat":    {"frames": [(0,2),(0,1)], "fps": 7, "loop": True},
            "dash":       {"frames": [(3,1),(3,3)], "fps": 12, "loop": True},
            "crouch":     {"frames": [(0,3)], "fps": 10, "loop": False},
            "jump":       {"frames": [(0,3),(0,4),(0,4),(0,5)], "fps": 10, "loop": False},
            "light":      {"frames": [(1,0),(1,1),(1,2)], "fps": 14, "loop": False},
            "heavy":      {"frames": [(1,3),(1,4),(1,5),(1,0)], "fps": 12, "loop": False},
            "kick":       {"frames": ["kick_0","kick_1","kick_2","kick_3","kick_4","kick_5"], "fps": 15, "loop": False},
            "jump_kick":  {"frames": [(0,4),"kick_2","kick_3",(0,5)], "fps": 12, "loop": False},
            "special1":   {"frames": [(2,0),(2,1),(2,2),(2,3)], "fps": 11, "loop": False},
            "projectile": {"frames": ["lanyard_spin"], "fps": 8, "loop": True},
            "special2":   {"frames": ["uppercut_0","uppercut_1","uppercut_2","uppercut_3","uppercut_4","uppercut_5"], "fps": 12, "loop": False},
            "super":      {"frames": [(3,0),(3,1),(3,2),(3,2),(3,2),(3,3)], "fps": 10, "loop": False},
            "throw":      {"frames": ["throw_0","throw_1","throw_2","throw_3","throw_4","throw_5"], "fps": 13, "loop": False},
            "hit":        {"frames": [(4,0),(4,1)], "fps": 9, "loop": False},
            "ko":         {"frames": [(4,0),(4,1),(4,2)], "fps": 7, "loop": False},
            "win":        {"frames": ["win_0","win_1","win_2","win_3","win_2","win_3"], "fps": 6, "loop": True},
        },
    )

    # 7. KADU (Fúria do Estresse — Xingo Explosivo & Surto Total)
    _KADU_MOVE = "/home/antigravity/upload/d272ba2e-6991-4418-93a7-d4c0e23f7bc6/Spreadsheet_of_animations_moving…_0608f28f.png"
    _KADU_MOVE_TB = [(0, 576, 0, 232)]
    build_character(
        "kadu",
        "/home/antigravity/upload/d272ba2e-6991-4418-93a7-d4c0e23f7bc6/Criar_spreadsheet_de_golpes_espe…_5b806d4f.png",
        row_defs=[
            (10, 125, None),  # 0..4 soco
            (125, 235, None), # 0..3, 5 soco forte (4 is detached burst)
            (235, 348, None), # 0..4 uppercut preocupado
            (348, 460, None), # 0..3 golpe a distancia
            (460, 572, None), # 0..4 golpe super (surto total)
        ],
        text_bands=[
            (0, 576, 0, 235), # All left-column Portuguese labels
        ],
        row_scales={
            0: 0.85,
            1: 0.85,
            2: 0.85,
            3: 0.85,
            4: 0.85,
        },
        anchor_rules={
            (0, 2): "left_body",
            (0, 3): "left_body",
            (1, 1): "left_body",
            (1, 2): "left_body",
            (1, 3): "left_body",
            (4, 2): "center",
            (4, 3): "center",
        },
        extra_sheets=[
            {"path": _KADU_MOVE, "text_bands": _KADU_MOVE_TB, "y0": 10,  "y1": 150, "prefix": "move",   "target_h": 85, "anchor": "center"},
            {"path": _KADU_MOVE, "text_bands": _KADU_MOVE_TB, "y0": 150, "y1": 290, "prefix": "jump",   "target_h": 82, "anchor": "center"},
            {"path": _KADU_MOVE, "text_bands": _KADU_MOVE_TB, "y0": 290, "y1": 425, "prefix": "defeat", "target_h": 85, "anchor": "center"},
            {"path": _KADU_MOVE, "text_bands": _KADU_MOVE_TB, "y0": 425, "y1": 570, "prefix": "win",    "target_h": 88, "anchor": "center"},
            {"path": f"{_THROW_DIR}/Grapple_punch_sprite_fighting_game_f5da94c4.png", "text_bands": [(150, 200)], "y0": 200, "y1": 420, "prefix": "throw", "target_h": 92, "anchor": "center"},
        ],
        extra_crops={
            "rage_cast":  {"box": (465, 350, 563, 456), "scale": 0.85, "anchor": "left_body"},
            "rage_blast": {"box": (558, 348, 690, 456), "scale": 0.90, "anchor": "center"},
        },
        anim_map={
            "idle":       {"frames": ["move_0",(0,0),"move_0",(0,4)], "fps": 5, "loop": True},
            "walk":       {"frames": ["move_0","move_1","move_4"], "fps": 8, "loop": True},
            "retreat":    {"frames": ["move_1","move_0"], "fps": 7, "loop": True},
            "dash":       {"frames": ["move_2","move_3","move_4"], "fps": 13, "loop": True},
            "crouch":     {"frames": ["jump_0","jump_4"], "fps": 10, "loop": False},
            "jump":       {"frames": ["jump_0","jump_1","jump_2","jump_3","jump_4"], "fps": 10, "loop": False},
            "light":      {"frames": [(0,0),(0,2),(0,3),(0,4)], "fps": 14, "loop": False},
            "heavy":      {"frames": [(1,0),(1,2),(1,3),(1,5)], "fps": 12, "loop": False},
            "kick":       {"frames": [(1,0),(1,1),(1,2),(1,5)], "fps": 13, "loop": False},
            "jump_kick":  {"frames": ["jump_1",(1,2),(1,3),"jump_3"], "fps": 12, "loop": False},
            "special1":   {"frames": [(3,0),(3,1),"rage_cast","rage_cast","rage_cast",(3,3)], "fps": 12, "loop": False},
            "projectile": {"frames": ["rage_blast"], "fps": 8, "loop": True},
            "special2":   {"frames": [(2,0),(2,1),(2,2),(2,3),(2,4)], "fps": 12, "loop": False},
            "super":      {"frames": [(4,0),(4,1),(4,2),(4,3),(4,3),(4,4)], "fps": 9, "loop": False},
            "throw":      {"frames": ["throw_0","throw_1","throw_2","throw_3","throw_4","throw_5","throw_6"], "fps": 14, "loop": False},
            "hit":        {"frames": ["defeat_0","defeat_1"], "fps": 9, "loop": False},
            "ko":         {"frames": ["defeat_1","defeat_2","defeat_3","defeat_4"], "fps": 7, "loop": False},
            "win":        {"frames": ["win_0","win_1","win_2","win_3","win_4","win_3","win_4"], "fps": 6, "loop": True},
        },
    )
