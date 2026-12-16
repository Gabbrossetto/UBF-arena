// Automatic Player 2 Mirror-Match Palette Swap
// Generates and caches recolored offscreen sprite atlases so P1 and P2 are
// unmistakably distinct whenever both players pick the same fighter.

const altAtlasCache = new Map();

function rgbToHslChroma(r, g, b) {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const chroma = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (chroma > 0) {
    s = l > 0.5 ? chroma / (2 - max - min) : chroma / (max + min);
    if (max === rf) {
      h = ((gf - bf) / chroma + (gf < bf ? 6 : 0)) * 60;
    } else if (max === gf) {
      h = ((bf - rf) / chroma + 2) * 60;
    } else {
      h = ((rf - gf) / chroma + 4) * 60;
    }
  }
  return [h, s, l, chroma];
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

// Per-character outfit color remapping (preserves skin tones, hair, and props)
function remapOutfitPixel(charId, r, g, b) {
  const [h, s, l, chroma] = rgbToHslChroma(r, g, b);

  switch (charId) {
    case 'jobson': {
      // Tricolor blue stripes & trim -> Vibrant Red (white/black stripes & orange basketball untouched)
      if (h >= 175 && h <= 255 && s >= 0.16 && l >= 0.12 && chroma >= 0.05) {
        const nh = (358 + (h - 205) * 0.25 + 360) % 360;
        return hslToRgb(nh, Math.min(1, s * 1.12), l * 0.94);
      }
      return null;
    }

    case 'stinky': {
      // Blue mechanic shirt & jeans -> Crimson Red; red collar/cuffs -> Cobalt Blue
      if (h >= 180 && h <= 250 && s >= 0.18 && l >= 0.10 && chroma >= 0.05) {
        const nh = (355 + (h - 210) * 0.25 + 360) % 360;
        return hslToRgb(nh, Math.min(1, s * 1.08), l * 0.96);
      }
      if ((h <= 14 || h >= 340) && s >= 0.42 && l >= 0.18 && l <= 0.65) {
        return hslToRgb(212, Math.min(1, s * 0.95), l);
      }
      return null;
    }

    case 'kazan': {
      // Dark slate-blue coat & vest -> Deep Burgundy / Crimson Red (cream fur & gold cane untouched)
      if (h >= 185 && h <= 255 && s >= 0.08 && l >= 0.10 && l <= 0.72 && chroma >= 0.03) {
        return hslToRgb(352, Math.min(0.85, Math.max(0.32, s * 1.9)), l * 0.95);
      }
      return null;
    }

    case 'longneck': {
      // Pure white t-shirt -> Crimson Red; blue denim shorts -> Dark Charcoal
      const isWarmSkin = h >= 12 && h <= 45 && chroma >= 0.10;
      if (chroma <= 0.18 && l >= 0.52 && !isWarmSkin) {
        const t = Math.max(0, Math.min(1, (l - 0.52) / 0.48));
        return hslToRgb(356, 0.78 - t * 0.08, 0.24 + t * 0.34);
      }
      if (h >= 185 && h <= 250 && s >= 0.16 && l >= 0.12 && chroma >= 0.05) {
        return hslToRgb(220, s * 0.25, l * 0.65);
      }
      return null;
    }

    case 'ratmaster': {
      // Blue denim shorts -> Crimson Red; dark charcoal shirt -> Deep Wine/Crimson
      if (h >= 185 && h <= 250 && s >= 0.18 && l >= 0.12 && chroma >= 0.05) {
        return hslToRgb(356, Math.min(1, s * 1.15), l);
      }
      if (chroma <= 0.10 && l >= 0.13 && l <= 0.36) {
        return hslToRgb(352, 0.62, l * 1.08);
      }
      return null;
    }

    case 'superautista': {
      // Beige/cream t-shirt -> Royal Blue; dark charcoal shorts -> Burgundy
      if (h >= 29 && h <= 68 && chroma >= 0.05 && chroma <= 0.36 && l >= 0.38 && l <= 0.96) {
        const t = Math.max(0, Math.min(1, (l - 0.38) / 0.58));
        return hslToRgb(212, 0.76 - t * 0.10, 0.22 + t * 0.38);
      }
      if (chroma <= 0.09 && l >= 0.13 && l <= 0.36) {
        return hslToRgb(354, 0.55, l * 1.05);
      }
      return null;
    }

    case 'kadu': {
      // Blue swim shorts & gloves -> Crimson Red; dark shirt -> Deep Red; white lab coat -> Rose/Crimson
      if (h >= 175 && h <= 250 && s >= 0.18 && l >= 0.15 && chroma >= 0.05) {
        return hslToRgb(356, Math.min(1, s * 1.12), l * 0.92);
      }
      if (chroma <= 0.12 && l >= 0.16 && l <= 0.40) {
        return hslToRgb(355, 0.68, l * 1.12);
      }
      const isWarmSkin = h >= 12 && h <= 45 && chroma >= 0.09;
      if (chroma <= 0.16 && l >= 0.56 && !isWarmSkin) {
        const t = Math.max(0, Math.min(1, (l - 0.56) / 0.44));
        return hslToRgb(352, 0.56, 0.36 + t * 0.34);
      }
      return null;
    }

    default: {
      // Generic fallback for any future characters: shift non-skin saturated clothes by +145°
      const isSkin = h >= 8 && h <= 46 && s >= 0.22 && l >= 0.22 && l <= 0.85;
      if (!isSkin && chroma >= 0.12 && l >= 0.12 && l <= 0.88) {
        return hslToRgb((h + 145) % 360, s, l);
      }
      return null;
    }
  }
}

export const ALT_PALETTE_INFO = {
  jobson:       { label: 'Camisa Vermelha', color: '#ef4444' },
  stinky:       { label: 'Uniforme Vermelho', color: '#ef4444' },
  kazan:        { label: 'Terno Bordô', color: '#dc2626' },
  longneck:     { label: 'Camisa Vermelha', color: '#ef4444' },
  ratmaster:    { label: 'Camisa Vinho', color: '#e11d48' },
  superautista: { label: 'Camisa Azul', color: '#3b82f6' },
  kadu:         { label: 'Camisa Vermelha', color: '#ef4444' },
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
