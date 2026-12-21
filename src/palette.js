// Automatic Player 2 Mirror-Match Palette Swap
// Generates and caches recolored offscreen sprite atlases with surgical
// per-character rules that preserve skin tones, outlines, hair, and props.

const altAtlasCache = new Map();

function rgbInfo(r, g, b) {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const chroma = max - min;
  const l = (max + min) / 2;
  const sHsv = max > 0 ? chroma / max : 0;
  let h = 0;
  let sHsl = 0;

  if (chroma > 0) {
    sHsl = l > 0.5 ? chroma / (2 - max - min) : chroma / (max + min);
    if (max === rf) {
      h = ((gf - bf) / chroma + (gf < bf ? 6 : 0)) * 60;
    } else if (max === gf) {
      h = ((bf - rf) / chroma + 2) * 60;
    } else {
      h = ((rf - gf) / chroma + 4) * 60;
    }
  }
  return [h, sHsl, l, chroma, sHsv, max];
}

function hue2rgb(p, q, t) {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = Math.max(0, Math.min(1, s));
  const ll = Math.max(0, Math.min(1, l));

  if (ss === 0) {
    const v = Math.round(ll * 255);
    return [v, v, v];
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  return [
    Math.round(hue2rgb(p, q, hh + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hh) * 255),
    Math.round(hue2rgb(p, q, hh - 1 / 3) * 255),
  ];
}

// Per-character surgical outfit remapping (varied colors, zero outline/skin artifacts)
function remapOutfitPixel(charId, r, g, b) {
  const [h, sHsl, l, chroma, sHsv, v] = rgbInfo(r, g, b);

  switch (charId) {
    case 'jobson': {
      // Tricolor blue stripes & trim -> Vibrant Red (white/black stripes & orange basketball untouched)
      if (h >= 175 && h <= 255 && sHsl >= 0.16 && l >= 0.12 && chroma >= 0.05) {
        const nh = (358 + (h - 205) * 0.25 + 360) % 360;
        return hslToRgb(nh, Math.min(1, sHsl * 1.12), l * 0.94);
      }
      return null;
    }

    case 'stinky': {
      // Blue mechanic uniform -> Forest/Emerald Green; red collar/cuffs -> Gold
      if (h >= 180 && h <= 250 && sHsl >= 0.18 && l >= 0.10 && chroma >= 0.06) {
        const nh = (138 + (h - 210) * 0.22 + 360) % 360;
        return hslToRgb(nh, Math.min(1, sHsl * 0.95), l * 0.96);
      }
      if ((h <= 14 || h >= 340) && sHsl >= 0.42 && l >= 0.18 && l <= 0.65 && chroma >= 0.16) {
        return hslToRgb(42, Math.min(1, sHsl * 0.95), Math.min(0.65, l * 1.15));
      }
      return null;
    }

    case 'kazan': {
      // Dark slate-blue suit & overcoat -> Royal Purple (cream fur, white shirt & gold cane untouched)
      if (h >= 190 && h <= 255 && sHsl >= 0.10 && l >= 0.12 && l <= 0.70 && chroma >= 0.04) {
        return hslToRgb(282, Math.min(0.75, Math.max(0.30, sHsl * 1.85)), l * 0.96);
      }
      return null;
    }

    case 'ratmaster': {
      // Only clean details: blue denim shorts -> Crimson Red & yellow cheese badges -> Cyan (dark shirt/outlines untouched)
      if (h >= 185 && h <= 250 && sHsl >= 0.18 && l >= 0.14 && chroma >= 0.06) {
        const nh = (354 + (h - 210) * 0.2 + 360) % 360;
        return hslToRgb(nh, Math.min(1, sHsl * 1.2), l * 0.96);
      }
      if (h >= 38 && h <= 64 && sHsl >= 0.50 && l >= 0.35 && chroma >= 0.22) {
        return hslToRgb(168, Math.min(1, sHsl * 0.95), l);
      }
      return null;
    }

    case 'longneck': {
      // New Secão red flannel plaid shirt -> Emerald/Forest Green plaid; blue jeans -> Dark Charcoal
      if ((h <= 18 || h >= 338) && sHsl >= 0.24 && l >= 0.14 && l <= 0.72 && chroma >= 0.08) {
        return hslToRgb(138, Math.min(1, sHsl * 0.95), l * 0.96);
      }
      if (h >= 185 && h <= 250 && sHsl >= 0.16 && l >= 0.12 && chroma >= 0.06) {
        return hslToRgb(220, sHsl * 0.22, l * 0.62);
      }
      return null;
    }

    case 'superautista': {
      // Beige t-shirt using HSV saturation so eyes, skin, and bright highlights stay spotless -> Royal Blue
      if (h >= 27 && h <= 62 && sHsv >= 0.12 && sHsv <= 0.45 && v >= 0.42) {
        const t = Math.max(0, Math.min(1, (l - 0.36) / 0.58));
        return hslToRgb(214, 0.70 - t * 0.10, 0.24 + t * 0.34);
      }
      return null;
    }

    case 'trespernas': {
      // Teal towel -> Crimson (camo hat, skin and outlines untouched)
      if (h >= 160 && h <= 205 && sHsl >= 0.25 && l >= 0.22 && chroma >= 0.12) {
        return hslToRgb(352, Math.min(0.85, sHsl * 1.05), l * 0.92);
      }
      return null;
    }

    case 'motohacker': {
      // Blue motorcycle & jacket -> Emerald Green; red delivery bag -> Gold (skin/tires/pizza untouched)
      if (h >= 195 && h <= 250 && sHsl >= 0.20 && l >= 0.10 && chroma >= 0.06) {
        const nh = (140 + (h - 220) * 0.25 + 360) % 360;
        return hslToRgb(nh, Math.min(0.95, sHsl * 1.05), l * 0.98);
      }
      if ((h <= 14 || h >= 344) && sHsl >= 0.42 && l >= 0.18 && l <= 0.68 && chroma >= 0.16) {
        return hslToRgb(42, Math.min(0.95, sHsl * 0.95), Math.min(0.65, l * 1.12));
      }
      return null;
    }

    case 'kadu': {
      // Only clean blue/cyan details (Carl's swim shorts + wife's mask & gloves) -> Vibrant Purple
      // Leaves white lab coat, "NEW YORK" shirt, straw hat, hair, and skin 100% crisp & untouched
      if (h >= 175 && h <= 250 && sHsl >= 0.20 && l >= 0.16 && chroma >= 0.08) {
        const nh = (292 + (h - 205) * 0.25 + 360) % 360;
        return hslToRgb(nh, Math.min(1, sHsl * 1.05), l * 0.94);
      }
      return null;
    }

    default: {
      // Generic fallback for any future characters: shift saturated non-skin clothes only
      const isSkin = h >= 8 && h <= 46 && sHsv >= 0.22 && l >= 0.22 && l <= 0.85;
      if (!isSkin && chroma >= 0.16 && l >= 0.14 && l <= 0.85) {
        return hslToRgb((h + 145) % 360, sHsl, l);
      }
      return null;
    }
  }
}

export const ALT_PALETTE_INFO = {
  jobson:       { label: 'Camisa Vermelha', color: '#ef4444' },
  stinky:       { label: 'Uniforme Verde',  color: '#22c55e' },
  kazan:        { label: 'Terno Roxo',      color: '#a855f7' },
  longneck:     { label: 'Camisa Verde',    color: '#22c55e' },
  ratmaster:    { label: 'Bermuda Vermelha',color: '#ef4444' },
  superautista: { label: 'Camisa Azul',     color: '#3b82f6' },
  kadu:         { label: 'Detalhes Roxos',  color: '#c026d3' },
  trespernas:   { label: 'Toalha Vermelha', color: '#ef4444' },
  motohacker:   { label: 'Moto Verde',      color: '#22c55e' },
};

export function getAltPaletteInfo(charId) {
  return ALT_PALETTE_INFO[charId] || { label: 'Cor Alternativa', color: '#ef4444' };
}

/**
 * Returns a cached offscreen <canvas> containing the character's sprite atlas
 * with Player 2's alternate outfit palette applied.
 */
export function getAltSpriteAtlas(charId, baseAtlasImg) {
  if (!baseAtlasImg) return baseAtlasImg;
  const cached = altAtlasCache.get(charId);
  if (cached && cached.source === baseAtlasImg) {
    return cached.canvas;
  }

  const w = baseAtlasImg.naturalWidth || baseAtlasImg.width;
  const h = baseAtlasImg.naturalHeight || baseAtlasImg.height;
  if (!w || !h) return baseAtlasImg;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(baseAtlasImg, 0, 0);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue;
      const mapped = remapOutfitPixel(charId, data[i], data[i + 1], data[i + 2]);
      if (mapped) {
        data[i] = mapped[0];
        data[i + 1] = mapped[1];
        data[i + 2] = mapped[2];
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (_) {
    // Fallback if canvas is tainted (e.g. file:// without CORS)
    return baseAtlasImg;
  }

  altAtlasCache.set(charId, { source: baseAtlasImg, canvas });
  return canvas;
}
