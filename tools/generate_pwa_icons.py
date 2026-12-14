#!/usr/bin/env python3
"""Generate standard, Apple Touch, favicon, and maskable PWA icons from the manga splash art."""
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "icons")
SRC_IMAGE = "/home/antigravity/upload/00d00657-08e7-4f28-8f2d-f30718b9ca2f/520630484_1797249022249602.jpg"

FONT_PRIMARY = "/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf"
FONT_FALLBACK = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for path in (FONT_PRIMARY, FONT_FALLBACK):
        if os.path.isfile(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def make_radial_bg(size: int = 512) -> Image.Image:
    """Create an opaque dark arcade radial vignette (#181e2c center -> #090b10 edges)."""
    img = Image.new("RGB", (size, size), (9, 11, 16))
    px = img.load()
    cx = (size - 1) / 2.0
    cy = size * 0.42
    max_r = math.hypot(size * 0.62, size * 0.62)
    c_in = (24, 30, 44)     # #181e2c
    c_out = (9, 11, 16)     # #090b10
    for y in range(size):
        dy = y - cy
        for x in range(size):
            d = math.hypot(x - cx, dy)
            t = min(1.0, d / max_r)
            # Smoothstep-like ease
            t = t * t * (3.0 - 2.0 * t)
            r = int(c_in[0] + (c_out[0] - c_in[0]) * t)
            g = int(c_in[1] + (c_out[1] - c_in[1]) * t)
            b = int(c_in[2] + (c_out[2] - c_in[2]) * t)
            px[x, y] = (r, g, b)
    return img


def draw_centered_badge_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, cx: float, cy: float):
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = cx - tw / 2.0 - bbox[0]
    ty = cy - th / 2.0 - bbox[1]
    # 3px drop shadow in #9a3412
    draw.text((tx + 3, ty + 3), text, font=font, fill=(154, 52, 18))
    draw.text((tx, ty), text, font=font, fill=(250, 204, 21))


def build_any_master(src: Image.Image) -> Image.Image:
    bg = make_radial_bg(512)
    art = src.resize((512, 286), Image.Resampling.LANCZOS)
    bg.paste(art, (0, 82))

    draw = ImageDraw.Draw(bg)
    gold = (245, 185, 34)  # #f5b922
    draw.rectangle([0, 78, 511, 81], fill=gold)
    draw.rectangle([0, 368, 511, 371], fill=gold)

    font = load_font(74)
    draw_centered_badge_text(draw, "UBF 98", font, 256, 440)
    return bg


def build_maskable_master(src: Image.Image) -> Image.Image:
    bg = make_radial_bg(512)
    art = src.resize((408, 228), Image.Resampling.LANCZOS)
    bg.paste(art, (52, 114))

    draw = ImageDraw.Draw(bg)
    gold = (245, 185, 34)  # #f5b922
    draw.rectangle([52, 111, 459, 113], fill=gold)
    draw.rectangle([52, 342, 459, 344], fill=gold)

    font = load_font(54)
    draw_centered_badge_text(draw, "UBF 98", font, 256, 386)
    return bg


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    src = Image.open(SRC_IMAGE).convert("RGB")

    any_master = build_any_master(src)
    any_master.save(os.path.join(OUT_DIR, "icon-512.png"), format="PNG", optimize=True)
    any_master.resize((192, 192), Image.Resampling.LANCZOS).save(
        os.path.join(OUT_DIR, "icon-192.png"), format="PNG", optimize=True
    )
    any_master.resize((180, 180), Image.Resampling.LANCZOS).save(
        os.path.join(OUT_DIR, "apple-touch-icon.png"), format="PNG", optimize=True
    )
    any_master.resize((32, 32), Image.Resampling.LANCZOS).save(
        os.path.join(OUT_DIR, "favicon-32.png"), format="PNG", optimize=True
    )

    mask_master = build_maskable_master(src)
    mask_master.save(os.path.join(OUT_DIR, "icon-maskable-512.png"), format="PNG", optimize=True)
    mask_master.resize((192, 192), Image.Resampling.LANCZOS).save(
        os.path.join(OUT_DIR, "icon-maskable-192.png"), format="PNG", optimize=True
    )

    print("Generated icons in", OUT_DIR)
    for fn in sorted(os.listdir(OUT_DIR)):
        p = os.path.join(OUT_DIR, fn)
        im = Image.open(p)
        print(f"  {fn}: {im.size} {im.mode} ({os.path.getsize(p)} bytes)")


if __name__ == "__main__":
    main()
