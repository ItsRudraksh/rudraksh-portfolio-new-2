import * as THREE from 'three';

export const VINYL_COVER_URL = './vinyl-cover.jpg';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function rgbHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function colorDist(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** Extracts vibrant primary, secondary, accent, and deep base colors from album cover pixels. */
function extractPaletteFromImage(img) {
  const size = 48;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const buckets = new Map();
  let rSum = 0, gSum = 0, bSum = 0, count = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 180) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    rSum += r; gSum += g; bSum += b; count++;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let entry = buckets.get(key);
    if (!entry) {
      entry = { r: 0, g: 0, b: 0, n: 0 };
      buckets.set(key, entry);
    }
    entry.r += r; entry.g += g; entry.b += b; entry.n++;
  }

  const swatches = [];
  for (const e of buckets.values()) {
    const rgb = [e.r / e.n, e.g / e.n, e.b / e.n];
    const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    // Favor saturated, rich mid-tone colors (VinylDeck color extraction scoring)
    const lumScore = 1 - Math.abs(l - 0.52) * 1.45;
    const score = (s * s * 2.2 + 0.15) * Math.max(0.15, lumScore) * Math.pow(e.n, 0.35);
    swatches.push({ rgb, h, s, l, n: e.n, score });
  }
  swatches.sort((a, b) => b.score - a.score);

  const primary = swatches[0]?.rgb || [255, 118, 66];
  const secondary = swatches.find((w) => colorDist(w.rgb, primary) > 95)?.rgb || [36, 214, 242];
  const accent = swatches.find(
    (w) => colorDist(w.rgb, primary) > 85 && colorDist(w.rgb, secondary) > 85
  )?.rgb || [255, 64, 168];
  const average = count > 0 ? [rSum / count, gSum / count, bSum / count] : [32, 24, 56];

  // Deepen average slightly for rich vinyl substrate
  const deepBase = [
    clamp(average[0] * 0.32 + 10, 8, 64),
    clamp(average[1] * 0.30 + 10, 8, 64),
    clamp(average[2] * 0.42 + 18, 16, 92),
  ];

  return {
    primary,
    secondary,
    accent,
    deepBase,
    average,
    hex: {
      primary: rgbHex(primary),
      secondary: rgbHex(secondary),
      accent: rgbHex(accent),
      deepBase: rgbHex(deepBase),
    },
  };
}

function rgbaStr(rgb, a = 1) {
  return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${a})`;
}

/** Bakes a custom collector-edition vinyl wax texture (marble galaxy + radial splatter) in milliseconds. */
function bakeCustomWaxTexture(palette, seedStr, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5, cy = size * 0.5, R = size * 0.5;
  const rng = makeRng(hashString(seedStr));

  // 1. Rich translucent deep base gradient
  const baseGrad = ctx.createRadialGradient(cx, cy, R * 0.14, cx, cy, R);
  baseGrad.addColorStop(0.0, rgbaStr(palette.primary, 0.92));
  baseGrad.addColorStop(0.32, rgbaStr(palette.deepBase, 1.0));
  baseGrad.addColorStop(0.76, rgbaStr([palette.deepBase[0] * 0.72, palette.deepBase[1] * 0.72, palette.deepBase[2] * 0.85], 1.0));
  baseGrad.addColorStop(1.0, rgbaStr(palette.secondary, 0.78));
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Color-in-color / Galaxy nebula clouds pressed into the wax
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const swirlColors = [palette.primary, palette.secondary, palette.accent];
  for (let i = 0; i < 26; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = R * (0.28 + rng() * 0.58);
    const rx = cx + Math.cos(ang) * dist;
    const ry = cy + Math.sin(ang) * dist;
    const rad = R * (0.14 + rng() * 0.24);
    const col = swirlColors[i % swirlColors.length];
    const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
    g.addColorStop(0, rgbaStr(col, 0.44));
    g.addColorStop(0.55, rgbaStr(col, 0.14));
    g.addColorStop(1, rgbaStr(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Marbled rotational wisps (pressed vinyl flow streaks)
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 72; i++) {
    const col = swirlColors[i % 3];
    const r0 = R * (0.30 + rng() * 0.64);
    const a0 = rng() * Math.PI * 2;
    const span = 0.25 + rng() * 1.15;
    ctx.strokeStyle = rgbaStr(col, 0.18 + rng() * 0.26);
    ctx.lineWidth = (2.5 + rng() * 11) * (size / 1024);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r0, a0, a0 + span);
    ctx.stroke();
  }

  // 4. Signature collector vinyl splatter streaks radiating outward from pressing puck
  for (let i = 0; i < 110; i++) {
    const ang = rng() * Math.PI * 2;
    const col = i % 3 === 0 ? palette.primary : i % 3 === 1 ? palette.secondary : palette.accent;
    const rStart = R * (0.31 + rng() * 0.35);
    const len = R * (0.08 + rng() * 0.29);
    const rEnd = Math.min(R * 0.985, rStart + len);
    const w0 = (1.6 + rng() * 5.2) * (size / 1024);
    const bend = (rng() - 0.5) * 0.08;

    ctx.strokeStyle = rgbaStr(col, 0.52 + rng() * 0.38);
    ctx.lineWidth = w0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * rStart, Math.sin(ang) * rStart);
    ctx.quadraticCurveTo(
      Math.cos(ang + bend) * (rStart + len * 0.55),
      Math.sin(ang + bend) * (rStart + len * 0.55),
      Math.cos(ang + bend * 1.6) * rEnd,
      Math.sin(ang + bend * 1.6) * rEnd
    );
    ctx.stroke();

    // Terminal wax droplet
    if (rng() > 0.35) {
      ctx.fillStyle = rgbaStr(col, 0.72);
      ctx.beginPath();
      ctx.arc(
        Math.cos(ang + bend * 1.6) * (rEnd + w0 * 1.1),
        Math.sin(ang + bend * 1.6) * (rEnd + w0 * 1.1),
        w0 * (0.55 + rng() * 0.5),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }
  ctx.restore();

  // 5. Subtle concentric groove sheen modulation baked into wax albedo
  ctx.save();
  ctx.translate(cx, cy);
  for (let r = R * 0.38; r < R * 0.97; r += 3.2 * (size / 1024)) {
    const band = Math.sin(r * 0.32) * 0.5 + 0.5;
    ctx.strokeStyle = band > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.09)';
    ctx.lineWidth = 1.2 * (size / 1024);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Bakes a circular center record label directly from the vibrant album cover art. */
function bakeCoverLabelTexture(img, palette, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5, cy = size * 0.5, R = size * 0.5;

  // Clip to disc label circle and draw cover artwork
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, 0, 0, size, size);

  // Subtle vignette so edge typography pops
  const vig = ctx.createRadialGradient(cx, cy, R * 0.42, cx, cy, R);
  vig.addColorStop(0, 'rgba(0,0,0,0.05)');
  vig.addColorStop(0.75, 'rgba(8,6,14,0.28)');
  vig.addColorStop(1, 'rgba(6,4,12,0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);

  // Elegant gold/cream audiophile label rings
  const ring = (r, color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(R * 0.94, '#f6e4bc', 5);
  ring(R * 0.905, rgbaStr(palette.primary, 0.85), 2.5);
  ring(R * 0.24, '#f6e4bc', 3);

  // Crisp track & pressing credits
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.78)';
  ctx.shadowBlur = 10;

  ctx.fillStyle = '#fff5e2';
  ctx.font = '700 42px Georgia, serif';
  ctx.fillText('MIDNIGHT PACIFIC', cx, size * 0.16);
  ctx.font = '600 22px sans-serif';
  ctx.fillStyle = '#f6dfba';
  ctx.fillText('VELVET HORIZON  •  SIDE A', cx, size * 0.84);
  ctx.font = '600 18px monospace';
  ctx.fillStyle = '#ffd7a8';
  ctx.fillText('CUSTOM PRESSED BY VINYLDECK', cx, size * 0.895);

  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Loads the cover art and runs VinylDeck's millisecond custom pressing pipeline. */
export function loadVinylPressing(onReady) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    const t0 = performance.now();
    const palette = extractPaletteFromImage(img);
    const waxTexture = bakeCustomWaxTexture(palette, 'midnight-pacific-drive-velvet-horizon', 1024);
    const labelTexture = bakeCoverLabelTexture(img, palette, 1024);
    const coverTexture = new THREE.Texture(img);
    coverTexture.colorSpace = THREE.SRGBColorSpace;
    coverTexture.anisotropy = 8;
    coverTexture.needsUpdate = true;
    const pressMs = Math.max(0.8, performance.now() - t0);

    onReady({
      waxTexture,
      labelTexture,
      coverTexture,
      palette,
      trackTitle: 'Midnight Pacific Drive',
      albumTitle: 'Velvet Horizon',
      pressingName: 'Solar Coral & Cyan Splatter',
      pressMs: Number(pressMs.toFixed(1)),
    });
  };
  img.src = VINYL_COVER_URL;
}
