#!/usr/bin/env python3
"""Process uploaded UI art (wall background, stone logo, menu cards, stone buttons)
and regenerate all PWA icons with the new Ultimate Beradeiros Fighters logo."""
import os
from collections import deque
from PIL import Image, ImageDraw, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UP = "/home/antigravity/upload/bece1413-3f7c-4354-b698-af6c21942bab"
UI_DIR = os.path.join(ROOT, "assets", "ui")
ICONS_DIR = os.path.join(ROOT, "assets", "icons")
SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ffefe65f-5f9e-421e-945d-f64476fe00cb/scratch"

WALL_SRC = os.path.join(UP, "Creating_pixel_art_background_a7c86424.jpg")
LOGO_SRC = os.path.join(UP, "ULTIMATE_BERADEIROS_FIGHTERS_log\u2026_fa55f568.png")
CARDS_SRC = os.path.join(UP, "image.png_b070760f.png")
BTNS_SRC = os.path.join(UP, "image.png_6c78626a_(1).png")


def remove_black_bg(img_rgb, thresh=18, feather=26):
    """Flood-fill exterior near-black pixels to transparent, with soft anti-aliased edge."""
    im = img_rgb.convert("RGBA")
    w, h = im.size
    px = im.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg(r, g, b):
        return r <= thresh and g <= thresh and b <= thresh

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Soften 1px fringe adjacent to transparent pixels
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = max(r, g, b)
            if lum <= feather:
                # Check if touches transparent
                touches = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches = True
                        break
                if touches:
                    na = int(255 * max(0, lum - thresh * 0.5) / max(1, feather - thresh * 0.5))
                    px[x, y] = (r, g, b, min(255, max(0, na)))
    return im


def find_row_col_boxes(rgba_img, min_row_h=20, min_col_w=30, pad=2):
    """Detect rows and columns of non-transparent sprites cleanly."""
    w, h = rgba_img.size
    alpha = rgba_img.getchannel("A")
    apx = alpha.load()

    # Horizontal projection -> rows
    row_has = [any(apx[x, y] > 16 for x in range(w)) for y in range(h)]
    rows = []
    y = 0
    while y < h:
        if row_has[y]:
            y0 = y
            while y < h and row_has[y]:
                y += 1
            if y - y0 >= min_row_h:
                rows.append((y0, y))
        else:
            y += 1

    grid = []
    for y0, y1 in rows:
        col_has = [any(apx[x, y] > 16 for y in range(y0, y1)) for x in range(w)]
        cols = []
        x = 0
        while x < w:
            if col_has[x]:
                x0 = x
                while x < w and col_has[x]:
                    x += 1
                if x - x0 >= min_col_w:
                    # Tighten vertical bounds inside this cell
                    sub = rgba_img.crop((x0, y0, x, y1))
                    bb = sub.getbbox()
                    if bb:
                        bx0 = max(0, x0 + bb[0] - pad)
                        by0 = max(0, y0 + bb[1] - pad)
                        bx1 = min(w, x0 + bb[2] + pad)
                        by1 = min(h, y0 + bb[3] + pad)
                        cols.append((bx0, by0, bx1, by1))
            else:
                x += 1
        grid.append(cols)
    return grid


def build_pwa_icon(wall_im, logo_im, size, maskable=False):
    """Compose a crisp square PWA icon: brick wall bg + centered stone logo."""
    # Center-crop wall to square
    ww, wh = wall_im.size
    crop_x0 = (ww - wh) // 2
    sq = wall_im.crop((crop_x0, 0, crop_x0 + wh, wh)).resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")

    # Subtle dark vignette so the logo pops cleanly at small sizes
    vignette = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vignette)
    vd.rectangle([0, 0, size, size], fill=(10, 8, 6, 48))
    sq = Image.alpha_composite(sq, vignette)

    # Maskable safe zone is inner ~72% width; standard icon uses ~88% width
    target_w = int(size * (0.74 if maskable else 0.90))
    lw, lh = logo_im.size
    scale = target_w / lw
    new_w = max(1, int(round(lw * scale)))
    new_h = max(1, int(round(lh * scale)))
    resized_logo = logo_im.resize((new_w, new_h), Image.Resampling.LANCZOS)

    ox = (size - new_w) // 2
    oy = (size - new_h) // 2
    sq.alpha_composite(resized_logo, (ox, oy))
    return sq.convert("RGB")


def main():
    os.makedirs(UI_DIR, exist_ok=True)
    os.makedirs(ICONS_DIR, exist_ok=True)
    os.makedirs(SCRATCH, exist_ok=True)

    # 1. Brick wall background
    wall = Image.open(WALL_SRC).convert("RGB")
    wall.save(os.path.join(UI_DIR, "wall_bg.jpg"), format="JPEG", quality=88, optimize=True)
    print(f"Saved wall_bg.jpg: {wall.size}")

    def tight_bbox(rgba, thresh=16):
        a = rgba.getchannel("A").point(lambda v: 255 if v >= thresh else 0)
        return a.getbbox() or (0, 0, rgba.width, rgba.height)

    # 2. Isolated stone logo (tight crop for flexible placement in intro, menu, header)
    logo_raw = Image.open(LOGO_SRC).convert("RGBA")
    lbb = tight_bbox(logo_raw, thresh=16)
    logo_trim = logo_raw.crop(lbb)
    logo_trim.save(os.path.join(UI_DIR, "logo.png"), format="PNG", optimize=True)
    print(f"Saved logo.png: {logo_trim.size} (bbox={lbb})")

    # 3. 4 Main Menu cards (split along minimum-alpha valleys between top/bottom & left/right)
    cards_raw = Image.open(CARDS_SRC).convert("RGBA")
    cw, ch = cards_raw.size
    calpha = cards_raw.getchannel("A").load()
    mid_y = min(range(int(ch * 0.44), int(ch * 0.58)), key=lambda y: sum(1 for x in range(cw) if calpha[x, y] > 30))
    mid_x = min(range(int(cw * 0.45), int(cw * 0.55)), key=lambda x: sum(1 for y in range(ch) if calpha[x, y] > 30))
    quads = [
        ("card_arcade",   (0, 0, mid_x, mid_y)),
        ("card_versus",   (mid_x, 0, cw, mid_y)),
        ("card_online",   (0, mid_y, mid_x, ch)),
        ("card_training", (mid_x, mid_y, cw, ch)),
    ]
    for cname, qbox in quads:
        sub = cards_raw.crop(qbox)
        bb = tight_bbox(sub, thresh=16)
        card_im = sub.crop(bb)
        card_im.save(os.path.join(UI_DIR, f"{cname}.png"), format="PNG", optimize=True)
        print(f"  {cname}.png: {card_im.size}")

    # 4. Stylized stone buttons
    btns_raw = Image.open(BTNS_SRC).convert("RGB")
    btns_rgba = remove_black_bg(btns_raw, thresh=16, feather=24)
    btn_grid = find_row_col_boxes(btns_rgba, min_row_h=24, min_col_w=40, pad=2)

    expected_rows = [
        ["lutar", "menu"],
        ["mode_cpu", "mode_pvp", "mode_3v3", "brutal_on"],
        ["mode_arcade", "mode_treino", "mode_online", "golpes"],
        ["musica_on", "som_on", "touch_off", "controles"],
        ["diff_facil", "diff_normal", "diff_snk", "stage_auto"],
        ["stage_0", "stage_1", "stage_2", "stage_3", "stage_4", "stage_5", "stage_6"],
        ["sel_p1", "sel_cpu", "mapas"],
        ["class_all", "class_light", "class_medium", "class_heavy", "stage_random"],
    ]
    print(f"Detected {len(btn_grid)} button rows: {[len(r) for r in btn_grid]}")
    assert len(btn_grid) == len(expected_rows), f"Row count mismatch: {len(btn_grid)} vs {len(expected_rows)}"

    extracted = []
    for r_idx, (row_boxes, row_names) in enumerate(zip(btn_grid, expected_rows)):
        assert len(row_boxes) == len(row_names), f"Row {r_idx} col mismatch: {len(row_boxes)} vs {len(row_names)}"
        for box, bname in zip(row_boxes, row_names):
            bim = btns_rgba.crop(box)
            bim.save(os.path.join(UI_DIR, f"btn_{bname}.png"), format="PNG", optimize=True)
            extracted.append((bname, bim))
    print(f"Extracted {len(extracted)} stylized stone buttons to {UI_DIR}")

    # Diagnostic preview of extracted buttons on checkerboard/dark slate
    prev = Image.new("RGBA", (1100, 860), (24, 34, 48, 255))
    pd = ImageDraw.Draw(prev)
    y_cur = 12
    for r_idx, row_names in enumerate(expected_rows):
        x_cur = 12
        row_h = 0
        for bname in row_names:
            bim = Image.open(os.path.join(UI_DIR, f"btn_{bname}.png"))
            prev.alpha_composite(bim, (x_cur, y_cur))
            pd.text((x_cur + 4, y_cur + bim.height + 2), bname, fill=(250, 210, 90, 255))
            x_cur += bim.width + 12
            row_h = max(row_h, bim.height + 18)
        y_cur += row_h + 6
    prev.save(os.path.join(SCRATCH, "ui_buttons_preview.png"))

    # 5. Regenerate all PWA icons with the new stone logo
    icon_specs = [
        ("icon-512.png", 512, False),
        ("icon-192.png", 192, False),
        ("icon-maskable-512.png", 512, True),
        ("icon-maskable-192.png", 192, True),
        ("apple-touch-icon.png", 180, False),
        ("favicon-32.png", 32, False),
    ]
    for fname, sz, maskable in icon_specs:
        ic = build_pwa_icon(wall, logo_trim, sz, maskable=maskable)
        ic.save(os.path.join(ICONS_DIR, fname), format="PNG", optimize=True)
        print(f"  PWA icon {fname}: {sz}x{sz} (maskable={maskable})")


if __name__ == "__main__":
    main()
