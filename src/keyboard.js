import * as THREE from 'three';

const PITCH = 2.0;
const BOT_Y = 1.87;
const WALL_THICK = 0.14;

// Cherry profile row parameters: all top surfaces stay within y = 2.60 +/- 0.08
const ROW_PROFILES = {
  '-2': { yTop: 2.62, tilt: 0.062, dish: 0.032 },
  '-1': { yTop: 2.61, tilt: 0.056, dish: 0.032 },
  '0': { yTop: 2.60, tilt: 0.038, dish: 0.034 },
  '1': { yTop: 2.57, tilt: 0.012, dish: 0.032 },
  '2': { yTop: 2.59, tilt: -0.020, dish: 0.030 },
  '3': { yTop: 2.60, tilt: -0.026, dish: 0.026 },
};

// Staggered 6-row custom ANSI layout centered so R sits at x = 0, z = 0
function createLayout() {
  const keys = [];
  const pushRow = (row, defs) => {
    let cursorU = -5.0; // 15u span (-5u .. +10u)
    for (const d of defs) {
      const w = d.w || 1;
      keys.push({ label: d.l, sub: d.s || '', w, row, xU: cursorU + w * 0.5, zU: row, theme: d.t || 'ivory', accent: !!d.a });
      cursorU += w;
    }
  };
  pushRow(-2, [{ l: 'ESC', t: 'graphite', a: true }, { l: 'F1' }, { l: 'F2' }, { l: 'F3' }, { l: 'F4' }, { l: 'F5', t: 'graphite' }, { l: 'F6', t: 'graphite' }, { l: 'F7', t: 'graphite' }, { l: 'F8', t: 'graphite' }, { l: 'F9' }, { l: 'F10' }, { l: 'F11' }, { l: 'F12' }, { l: 'INS' }, { l: 'DEL', t: 'graphite' }]);
  pushRow(-1, [{ l: '~', s: '`' }, { l: '1', s: '!' }, { l: '2', s: '@' }, { l: '3', s: '#' }, { l: '4', s: '$' }, { l: '5', s: '%' }, { l: '6', s: '^' }, { l: '7', s: '&' }, { l: '8', s: '*' }, { l: '9', s: '(' }, { l: '0', s: ')' }, { l: '-', s: '_' }, { l: '=', s: '+' }, { l: 'BACK', w: 2, t: 'graphite' }]);
  pushRow(0, [{ l: 'TAB', w: 1.5, t: 'graphite' }, { l: 'Q' }, { l: 'W' }, { l: 'E' }, { l: 'R', t: 'hero' }, { l: 'T' }, { l: 'Y' }, { l: 'U' }, { l: 'I' }, { l: 'O' }, { l: 'P' }, { l: '[', s: '{' }, { l: ']', s: '}' }, { l: '\\', s: '|', w: 1.5, t: 'graphite' }]);
  pushRow(1, [{ l: 'CAPS', w: 1.75, t: 'graphite' }, { l: 'A' }, { l: 'S' }, { l: 'D' }, { l: 'F' }, { l: 'G' }, { l: 'H' }, { l: 'J' }, { l: 'K' }, { l: 'L' }, { l: ';', s: ':' }, { l: "'", s: '"' }, { l: 'RETURN', w: 2.25, t: 'graphite', a: true }]);
  pushRow(2, [{ l: 'SHIFT', w: 2.25, t: 'graphite' }, { l: 'Z' }, { l: 'X' }, { l: 'C' }, { l: 'V' }, { l: 'B' }, { l: 'N' }, { l: 'M' }, { l: ',', s: '<' }, { l: '.', s: '>' }, { l: '/', s: '?' }, { l: 'SHIFT', w: 2.75, t: 'graphite' }]);
  pushRow(3, [{ l: 'CTRL', w: 1.25, t: 'graphite' }, { l: 'OPT', w: 1.25, t: 'graphite' }, { l: 'CMD', w: 1.25, t: 'graphite' }, { l: 'SPACE', w: 6.25, t: 'ivory' }, { l: 'CMD', w: 1.25, t: 'graphite' }, { l: 'FN', w: 1.25, t: 'graphite' }, { l: 'MENU', w: 1.25, t: 'graphite' }, { l: 'CTRL', w: 1.25, t: 'graphite' }]);
  return keys;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function createMicroNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.floor(110 + (hash2(x, y) * 0.65 + hash2(x >> 1, y >> 1) * 0.35) * 48);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  return tex;
}

// Precision Swiss Grotesk R vector silhouette centered at (cx, cy)
function traceSwissR(ctx, cx, cy, scale) {
  const s = scale / 500;
  const X = (v) => cx + (v - 512) * s;
  const Y = (v) => cy + (v - 512) * s;
  ctx.beginPath();
  ctx.moveTo(X(338), Y(262));
  ctx.lineTo(X(545), Y(262));
  ctx.bezierCurveTo(X(658), Y(262), X(708), Y(322), X(708), Y(405));
  ctx.bezierCurveTo(X(708), Y(476), X(666), Y(526), X(596), Y(542));
  ctx.lineTo(X(718), Y(762));
  ctx.lineTo(X(624), Y(762));
  ctx.lineTo(X(512), Y(550));
  ctx.lineTo(X(422), Y(550));
  ctx.lineTo(X(422), Y(762));
  ctx.lineTo(X(338), Y(762));
  ctx.closePath();
  ctx.moveTo(X(422), Y(334));
  ctx.lineTo(X(422), Y(478));
  ctx.lineTo(X(534), Y(478));
  ctx.bezierCurveTo(X(596), Y(478), X(624), Y(448), X(624), Y(406));
  ctx.bezierCurveTo(X(624), Y(364), X(596), Y(334), X(534), Y(334));
  ctx.closePath();
}

function createHeroTextures() {
  const size = 1024;
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return [c, c.getContext('2d')];
  };

  // Color: Hot Vermilion #f13a0a + crisp warm-white #f4efe6 inset R
  const [colCanvas, cCtx] = makeCanvas();
  cCtx.fillStyle = '#f13a0a';
  cCtx.fillRect(0, 0, size, size);
  const grad = cCtx.createRadialGradient(512, 512, 160, 512, 512, 620);
  grad.addColorStop(0, 'rgba(255,255,255,0.03)');
  grad.addColorStop(1, 'rgba(30,4,0,0.08)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);
  cCtx.fillStyle = '#f4efe6';
  traceSwissR(cCtx, 512, 512, 490);
  cCtx.fill('evenodd');
  const colorMap = new THREE.CanvasTexture(colCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;

  // Bump: microfine plastic grain + recessed debossed R groove
  const [bmpCanvas, bCtx] = makeCanvas();
  const img = bCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.floor(150 + (hash2(x * 0.7, y * 0.7) * 0.6 + hash2(x >> 2, y >> 2) * 0.4) * 45);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  bCtx.putImageData(img, 0, 0);
  bCtx.save();
  bCtx.filter = 'blur(2.5px)';
  bCtx.fillStyle = '#484848';
  traceSwissR(bCtx, 512, 512, 490);
  bCtx.fill('evenodd');
  bCtx.restore();
  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  bumpMap.anisotropy = 8;

  // Roughness: satin cap (~0.36) vs recessed legend (~0.48)
  const [rghCanvas, rCtx] = makeCanvas();
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7c7c7c';
  traceSwissR(rCtx, 512, 512, 490);
  rCtx.fill('evenodd');
  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  roughnessMap.anisotropy = 4;

  return { colorMap, bumpMap, roughnessMap };
}

function createAtlasTexture(keys) {
  const size = 2048;
  const cols = 9;
  const cell = size / cols;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e8e1d3';
  ctx.fillRect(0, 0, size, size);

  const slotMap = new Map();
  let slotIdx = 0;

  for (const k of keys) {
    if (k.theme === 'hero') continue;
    const signature = `${k.theme}|${k.w}|${k.label}|${k.sub}|${k.accent}`;
    if (slotMap.has(signature)) {
      k.atlasRect = slotMap.get(signature);
      continue;
    }

    const col = slotIdx % cols;
    const row = Math.floor(slotIdx / cols);
    slotIdx++;
    const x0 = col * cell;
    const y0 = row * cell;
    const isGraphite = k.theme === 'graphite';
    ctx.fillStyle = isGraphite ? '#202227' : '#e8e1d3';
    ctx.fillRect(x0, y0, cell + 1, cell + 1);

    const aspect = (k.w * PITCH - 0.44) / (PITCH - 0.44);
    ctx.save();
    ctx.translate(x0 + cell * 0.5, y0 + cell * 0.5);
    ctx.scale(1 / aspect, 1);
    ctx.fillStyle = k.accent ? '#cbb27c' : (isGraphite ? '#dfd7c8' : '#1b1d22');
    ctx.textBaseline = 'middle';

    if (k.label === 'SPACE') {
      ctx.globalAlpha = 0.28;
      ctx.fillRect(-cell * 0.32, -2, cell * 0.64, 4);
    } else if (k.sub) {
      ctx.textAlign = 'left';
      ctx.font = '600 40px "Helvetica Neue", "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.sub, -cell * 0.30, -cell * 0.17);
      ctx.font = '600 46px "Helvetica Neue", "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.label, -cell * 0.30, cell * 0.15);
    } else if (k.label.length > 1) {
      ctx.textAlign = 'center';
      const fs = k.label.length >= 5 ? 36 : (k.label.length >= 3 ? 40 : 48);
      ctx.font = `600 ${fs}px "Helvetica Neue", "Segoe UI", Arial, sans-serif`;
      ctx.fillText(k.label, 0, 0);
    } else {
      ctx.textAlign = 'left';
      ctx.font = '600 66px "Helvetica Neue", "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.label, -cell * 0.29, -cell * 0.11);
    }
    ctx.restore();

    const rect = [x0 / size, 1.0 - (y0 + cell) / size, cell / size, cell / size];
    slotMap.set(signature, rect);
    k.atlasRect = rect;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function mergeGeos(geos, asMultiMaterial = false) {
  let vertCount = 0;
  let idxCount = 0;
  for (const g of geos) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const col = new Float32Array(vertCount * 3);
  const idx = new Uint32Array(idxCount);
  const merged = new THREE.BufferGeometry();
  let vOff = 0, iOff = 0, gIdx = 0;

  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
    const count = p.count;
    pos.set(p.array, vOff * 3);
    if (n) norm.set(n.array, vOff * 3);
    if (u) uv.set(u.array, vOff * 2);
    if (c) col.set(c.array, vOff * 3);
    else col.fill(1, vOff * 3, (vOff + count) * 3);
    const startIdx = iOff;
    if (g.index) {
      for (let i = 0; i < g.index.array.length; i++) idx[iOff++] = g.index.array[i] + vOff;
    } else {
      for (let i = 0; i < count; i++) idx[iOff++] = i + vOff;
    }
    if (asMultiMaterial) merged.addGroup(startIdx, iOff - startIdx, gIdx++);
    vOff += count;
    g.dispose();
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function roundedRectRing(hw, hd, r, segs) {
  const pts = [];
  const rc = Math.min(r, hw * 0.45, hd * 0.45);
  const cx = hw - rc, cz = hd - rc;
  const corners = [[cx, cz, 0, Math.PI * 0.5], [-cx, cz, Math.PI * 0.5, Math.PI], [-cx, -cz, Math.PI, Math.PI * 1.5], [cx, -cz, Math.PI * 1.5, Math.PI * 2]];
  for (let c = 0; c < 4; c++) {
    const [ox, oz, a0, a1] = corners[c];
    for (let i = 0; i < segs; i++) {
      const a = a0 + (a1 - a0) * (i / segs);
      pts.push([ox + Math.cos(a) * rc, oz + Math.sin(a) * rc]);
    }
    const [nx, nz, na0] = corners[(c + 1) % 4];
    const pA = [ox + Math.cos(a1) * rc, oz + Math.sin(a1) * rc];
    const pB = [nx + Math.cos(na0) * rc, nz + Math.sin(na0) * rc];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push([pA[0] + (pB[0] - pA[0]) * t, pA[1] + (pB[1] - pA[1]) * t]);
    }
  }
  return pts;
}

function buildLoftedRings(rings, closedCenter = null, topUVScale = null) {
  const P = rings[0].pts.length, R = rings.length;
  const totalV = R * P + (closedCenter ? 1 : 0);
  const pos = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  const col = new Float32Array(totalV * 3);
  const indices = [];

  for (let r = 0; r < R; r++) {
    const ring = rings[r];
    const ao = ring.ao ?? 1.0;
    for (let p = 0; p < P; p++) {
      const vi = r * P + p;
      const [x, y, z] = ring.pts[p];
      pos[vi * 3] = x; pos[vi * 3 + 1] = y; pos[vi * 3 + 2] = z;
      if (ring.isTop && topUVScale) {
        const [hw, hd, margin] = topUVScale;
        const span = 0.5 - margin;
        uv[vi * 2] = 0.5 + span * (x / hw);
        uv[vi * 2 + 1] = 0.5 - span * (z / hd);
      } else {
        uv[vi * 2] = uv[vi * 2 + 1] = 0.02;
      }
      col[vi * 3] = col[vi * 3 + 1] = col[vi * 3 + 2] = ao;
    }
  }
  for (let r = 0; r < R - 1; r++) {
    for (let p = 0; p < P; p++) {
      const pn = (p + 1) % P;
      const a = r * P + p, b = r * P + pn, c = (r + 1) * P + pn, d = (r + 1) * P + p;
      indices.push(a, d, b, b, d, c);
    }
  }
  if (closedCenter) {
    const ci = R * P;
    pos[ci * 3] = closedCenter[0]; pos[ci * 3 + 1] = closedCenter[1]; pos[ci * 3 + 2] = closedCenter[2];
    uv[ci * 2] = closedCenter[3] ?? 0.5; uv[ci * 2 + 1] = closedCenter[4] ?? 0.5;
    col[ci * 3] = col[ci * 3 + 1] = col[ci * 3 + 2] = closedCenter[5] ?? 1.0;
    const last = (R - 1) * P;
    for (let p = 0; p < P; p++) indices.push(last + p, ci, last + ((p + 1) % P));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted Cherry-profile keycap with bevels, concave dish, plastic wall thickness & AO
function buildKeycapGeometry(uWidth, profile, isHero) {
  const segs = isHero ? 7 : 5;
  const botHW = (uWidth * PITCH - 0.14) * 0.5;
  const botHD = (PITCH - 0.14) * 0.5;
  const topHW = (uWidth * PITCH - 0.44) * 0.5;
  const topHD = (PITCH - 0.44) * 0.5;
  const tanTilt = Math.tan(profile.tilt);

  const dishY = (x, z, edgeBlend = 1.0) => {
    const nx = Math.min(1.0, Math.abs(x) / topHW);
    return profile.yTop - z * tanTilt + profile.dish * nx * nx * edgeBlend;
  };
  const makeRing = (hw, hd, rad, yFn, isTop = false, ao = 1.0) => ({
    isTop,
    ao,
    pts: roundedRectRing(hw, hd, rad, segs).map(([x, z]) => [x, yFn(x, z), z]),
  });

  const outerRings = [
    makeRing(botHW - WALL_THICK, botHD - WALL_THICK, 0.06, () => BOT_Y + 0.022, false, 0.65),
    makeRing(botHW - WALL_THICK + 0.022, botHD - WALL_THICK + 0.022, 0.07, () => BOT_Y, false, 0.76),
    makeRing(botHW - 0.018, botHD - 0.018, 0.10, () => BOT_Y, false, 0.80),
    makeRing(botHW, botHD, 0.11, () => BOT_Y + 0.018, false, 0.84),
    makeRing(botHW * 0.96, botHD * 0.96, 0.11, () => BOT_Y + 0.18, false, 0.90),
    makeRing((botHW + topHW) * 0.51, (botHD + topHD) * 0.51, 0.115, (x, z) => BOT_Y + 0.44 - z * tanTilt * 0.5, false, 0.95),
    makeRing(topHW + 0.055, topHD + 0.055, 0.125, (x, z) => dishY(x, z, 0.8) - 0.048, false, 0.98),
    makeRing(topHW + 0.026, topHD + 0.026, 0.12, (x, z) => dishY(x, z, 0.95) - 0.018, false, 1.0),
    makeRing(topHW, topHD, 0.115, (x, z) => dishY(x, z, 1.0), true, 1.0),
    ...[0.85, 0.66, 0.46, 0.26, 0.10].map((s) => makeRing(topHW * s, topHD * s, 0.115 * s, (x, z) => dishY(x, z, 1.0), true, 1.0)),
  ];

  const shellGeo = buildLoftedRings(outerRings, [0, profile.yTop, 0, 0.5, 0.5, 1.0], [topHW, topHD, isHero ? 0.0 : 0.06]);

  const innerHW = botHW - WALL_THICK, innerHD = botHD - WALL_THICK;
  const innerCeilY = profile.yTop - 0.26;
  const innerGeo = buildLoftedRings([
    makeRing(0.008, 0.008, 0.002, () => innerCeilY, false, 0.46),
    makeRing(innerHW * 0.72, innerHD * 0.72, 0.05, () => innerCeilY, false, 0.52),
    makeRing(innerHW * 0.88, innerHD * 0.88, 0.06, () => innerCeilY - 0.03, false, 0.56),
    makeRing(innerHW * 0.94, innerHD * 0.94, 0.06, () => BOT_Y + 0.18, false, 0.60),
    makeRing(innerHW, innerHD, 0.06, () => BOT_Y + 0.022, false, 0.65),
  ]);

  if (!isHero) return mergeGeos([shellGeo, innerGeo], false);

  // Hero R dual-shot dark inner core + physical 3D '+' cross mounting socket & ribs
  const parts = [innerGeo];
  const stemR = 0.265, stemBot = BOT_Y + 0.02, stemTop = innerCeilY + 0.02, slotTop = innerCeilY - 0.05;
  const cylSegs = 28;
  parts.push(buildLoftedRings([0, 1].map((idx) => ({
    ao: idx === 0 ? 0.62 : 0.48,
    pts: Array.from({ length: cylSegs }, (_, i) => {
      const a = (i / cylSegs) * Math.PI * 2;
      return [Math.cos(a) * stemR, idx === 0 ? stemBot : stemTop, Math.sin(a) * stemR];
    }),
  }))));

  const armW = 0.062, armL = 0.205;
  for (let q = 0; q < 4; q++) {
    const sx = q === 0 || q === 3 ? 1 : -1;
    const sz = q < 2 ? 1 : -1;
    const wedge = new THREE.BoxGeometry(0.21, slotTop - stemBot, 0.21);
    wedge.translate(sx * (armW + 0.105), (stemBot + slotTop) * 0.5, sz * (armW + 0.105));
    const wp = wedge.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const dist = Math.hypot(wp.getX(i), wp.getZ(i));
      if (dist > stemR - 0.002) {
        const sc = (stemR - 0.002) / dist;
        wp.setX(i, wp.getX(i) * sc);
        wp.setZ(i, wp.getZ(i) * sc);
      }
    }
    wedge.computeVertexNormals();
    parts.push(wedge);
  }

  const cap = new THREE.CylinderGeometry(stemR - 0.004, stemR - 0.004, stemTop - slotTop, 24);
  cap.translate(0, (stemTop + slotTop) * 0.5, 0);
  parts.push(cap);

  const tipRing = new THREE.RingGeometry(armL, stemR, 24);
  tipRing.rotateX(Math.PI * 0.5);
  tipRing.translate(0, stemBot, 0);
  parts.push(tipRing);

  const ribH = 0.20, ribY = innerCeilY - ribH * 0.5;
  for (const [rx, rz, rw, rd] of [[-0.51, 0, 0.48, 0.055], [0.51, 0, 0.48, 0.055], [0, -0.51, 0.055, 0.48], [0, 0.51, 0.055, 0.48]]) {
    const rib = new THREE.BoxGeometry(rw, ribH, rd);
    rib.translate(rx, ribY, rz);
    parts.push(rib);
  }

  return mergeGeos([shellGeo, mergeGeos(parts, false)], true);
}

function boxPart(w, h, d, yCenter, x = 0, z = 0, aoBot = 0.75, aoTop = 1.0, topScale = 1.0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const isTop = p.getY(i) > 0;
    if (topScale !== 1.0 && isTop) {
      p.setX(i, p.getX(i) * topScale);
      p.setZ(i, p.getZ(i) * topScale);
    }
    const ao = isTop ? aoTop : aoBot;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(x, yCenter, z);
  g.computeVertexNormals();
  return g;
}

function buildSwitchGeometries() {
  const plinthGeo = mergeGeos([
    boxPart(1.98, 0.58, 1.98, 0.29, 0, 0, 0.50, 0.88),
    boxPart(1.97, 0.12, 1.97, 0.64, 0, 0, 0.82, 0.96),
  ]);
  const housingGeo = mergeGeos([
    boxPart(1.62, 0.10, 1.62, 0.75, 0, 0, 0.55, 0.85, 0.96),
    boxPart(1.44, 0.44, 1.44, 1.02, 0, 0, 0.70, 0.92, 0.97),
    boxPart(1.40, 0.44, 1.40, 1.46, 0, 0, 0.88, 0.98, 0.66),
    boxPart(0.92, 0.08, 0.92, 1.71, 0, 0, 0.85, 0.70, 0.92),
    boxPart(0.28, 0.42, 0.12, 1.44, 0, -0.58, 0.65, 0.85, 0.8),
  ]);
  const goldGeo = mergeGeos([
    boxPart(1.66, 0.045, 1.66, 0.81, 0, 0, 0.85, 1.0, 0.98),
    boxPart(0.08, 0.36, 0.46, 1.38, -0.68, 0, 0.8, 1.0, 0.85),
    boxPart(0.08, 0.36, 0.46, 1.38, 0.68, 0, 0.8, 1.0, 0.85),
    boxPart(0.46, 0.10, 0.14, 1.68, 0, -0.36, 0.8, 1.0),
    boxPart(0.68, 0.05, 0.68, 1.74, 0, 0, 0.9, 1.0, 0.95),
  ]);
  const stemGeo = mergeGeos([
    boxPart(0.54, 0.22, 0.54, 1.77, 0, 0, 0.75, 0.95),
    boxPart(0.115, 0.22, 0.40, 1.94, 0, 0, 0.85, 1.0),
    boxPart(0.40, 0.22, 0.115, 1.94, 0, 0, 0.85, 1.0),
  ]);
  const stabHousingGeo = mergeGeos([
    boxPart(0.56, 0.92, 0.96, 1.18, 0, 0, 0.60, 0.92, 0.90),
    boxPart(0.32, 0.26, 0.32, 1.76, 0, 0, 0.80, 0.98),
  ]);
  const stabWireGeo = boxPart(1.0, 0.075, 0.075, 1.02, 0, -0.46, 0.9, 1.0);
  return { plinthGeo, housingGeo, goldGeo, stemGeo, stabHousingGeo, stabWireGeo };
}

function applyAtlasShader(mat) {
  mat.customProgramCacheKey = () => 'keycap-atlas-v1';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aAtlasRect;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vMapUv * aAtlasRect.zw + aAtlasRect.xy;\n#endif');
  };
  return mat;
}

export function buildKeyboard(scene) {
  const keys = createLayout();
  const microNoise = createMicroNoiseTexture();
  const heroTex = createHeroTextures();
  const atlasTex = createAtlasTexture(keys);

  const root = new THREE.Group();
  root.name = 'CustomKeyboard';
  scene.add(root);

  const heroShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: heroTex.colorMap, bumpMap: heroTex.bumpMap, bumpScale: 0.065,
    roughnessMap: heroTex.roughnessMap, roughness: 1.0, metalness: 0.0,
    clearcoat: 0.14, clearcoatRoughness: 0.28, ior: 1.50, specularIntensity: 0.55,
    vertexColors: true, envMapIntensity: 0.95,
  });
  const heroCoreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#18191c'), roughness: 0.52, metalness: 0.05, vertexColors: true, envMapIntensity: 0.85,
  });
  const ivoryMat = applyAtlasShader(new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: atlasTex, bumpMap: microNoise, bumpScale: 0.022,
    roughness: 0.24, metalness: 0.0, clearcoat: 0.32, clearcoatRoughness: 0.16,
    ior: 1.54, specularIntensity: 0.65, vertexColors: true, envMapIntensity: 0.95,
  }));
  const graphiteMat = applyAtlasShader(new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: atlasTex, bumpMap: microNoise, bumpScale: 0.009,
    roughness: 0.44, metalness: 0.04, clearcoat: 0.10, clearcoatRoughness: 0.36,
    ior: 1.48, vertexColors: true, envMapIntensity: 0.9,
  }));
  const plinthMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#141519'), roughness: 0.66, metalness: 0.16, vertexColors: true, envMapIntensity: 0.8 });
  const housingMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#1d1f24'), roughness: 0.46, metalness: 0.06, vertexColors: true, envMapIntensity: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#c5aa76'), roughness: 0.28, metalness: 0.88, vertexColors: true, envMapIntensity: 1.15 });
  const stemMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#16181c'), roughness: 0.28, metalness: 0.04, vertexColors: true, envMapIntensity: 0.9 });

  // Hero Vermilion R Key at (0, 0)
  const heroGroup = new THREE.Group();
  heroGroup.name = 'HeroRKey';
  const heroMesh = new THREE.Mesh(buildKeycapGeometry(1, ROW_PROFILES['0'], true), [heroShellMat, heroCoreMat]);
  heroMesh.castShadow = true;
  heroMesh.receiveShadow = true;
  heroGroup.add(heroMesh);
  root.add(heroGroup);

  // Surrounding keycaps instanced by (theme, width, row)
  const surrounding = keys.filter((k) => k.theme !== 'hero');
  const capBatches = new Map();
  for (const k of surrounding) {
    const key = `${k.theme}|${k.w}|${k.row}`;
    if (!capBatches.has(key)) capBatches.set(key, []);
    capBatches.get(key).push(k);
  }
  const makeInstanced = (geo, mat, n) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    root.add(im);
    return im;
  };
  const capInstanced = [];
  for (const list of capBatches.values()) {
    const sample = list[0];
    const geo = buildKeycapGeometry(sample.w, ROW_PROFILES[sample.row], false);
    const rects = new Float32Array(list.length * 4);
    for (let i = 0; i < list.length; i++) rects.set(list[i].atlasRect, i * 4);
    geo.setAttribute('aAtlasRect', new THREE.InstancedBufferAttribute(rects, 4));
    capInstanced.push({ im: makeInstanced(geo, sample.theme === 'graphite' ? graphiteMat : ivoryMat, list.length), list });
  }

  // Surrounding switch assemblies, base plinths & stabilizers
  const { plinthGeo, housingGeo, goldGeo, stemGeo, stabHousingGeo, stabWireGeo } = buildSwitchGeometries();
  const count = surrounding.length;
  const plinthIM = makeInstanced(plinthGeo, plinthMat, count);
  const housingIM = makeInstanced(housingGeo, housingMat, count);
  const goldIM = makeInstanced(goldGeo, goldMat, count);
  const stemIM = makeInstanced(stemGeo, stemMat, count);
  const wideKeys = surrounding.filter((k) => k.w >= 2);
  const stabHousingIM = makeInstanced(stabHousingGeo, housingMat, wideKeys.length * 2);
  const stabWireIM = makeInstanced(stabWireGeo, goldMat, wideKeys.length);

  let maxR = 1;
  for (const k of surrounding) {
    k.wx = k.xU * PITCH;
    k.wz = k.zU * PITCH;
    k.r = Math.hypot(k.wx, k.wz);
    if (k.r > maxR) maxR = k.r;
    k.dx = k.r > 1e-4 ? k.wx / k.r : 1;
    k.dz = k.r > 1e-4 ? k.wz / k.r : 0;
  }

  const dummy = new THREE.Matrix4();
  const scaleVec = new THREE.Vector3();
  const posVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const smoothstep = (x) => x * x * (3 - 2 * x);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function update(t, press, spread) {
    const p = clamp01(press);
    const sp = clamp01(spread);
    const time = Number.isFinite(t) ? t : 0;

    root.visible = time < 8.55;
    if(!root.visible)return;
    heroGroup.position.set(0, -0.24 * p, 0);

    for (let i = 0; i < count; i++) {
      const k = surrounding[i];
      const normR = k.r / maxR;
      const delay = (1.0 - normR) * 0.16;
      const localS = clamp01((sp - delay) / (1.0 - delay));
      const eRad = smoothstep(localS);
      const eUp = smoothstep(clamp01(localS * 1.15));
      const radDist = (7.5 + normR * 1.4) * eRad;
      const waveFloat = 0.06 * Math.sin(time * 2.1 - normR * 4.0) * Math.sin(localS * Math.PI);

      // Split the two front banks around the camera dolly before it descends.
      const split = k.wz > 0 ? (k.wx < k.wz*.53 ? -1 : 1) * 4.3 * smoothstep(clamp01(localS*1.73)) : 0;
      const ox = k.wx + k.dx * radDist + split;
      const oz = k.wz + k.dz * radDist;
      const oyBase = 2.0 * (k.wz > 0 ? smoothstep(clamp01((localS-.5)*2)) : eUp) + waveFloat + 24*smoothstep(clamp01((time-5.1)/3.4));
      k._ox = ox; k._oz = oz; k._oyBase = oyBase; k._eUp = eUp;

      posVec.set(ox, oyBase - 0.16 * eUp, oz);
      scaleVec.set(k.w, 1, 1);
      dummy.compose(posVec, quat, scaleVec);
      plinthIM.setMatrixAt(i, dummy);

      scaleVec.set(1, 1, 1);
      posVec.set(ox, oyBase + 0.02 * eUp, oz);
      dummy.compose(posVec, quat, scaleVec);
      housingIM.setMatrixAt(i, dummy);

      posVec.set(ox, oyBase + 0.06 * eUp, oz);
      dummy.compose(posVec, quat, scaleVec);
      goldIM.setMatrixAt(i, dummy);

      posVec.set(ox, oyBase + 0.14 * eUp, oz);
      dummy.compose(posVec, quat, scaleVec);
      stemIM.setMatrixAt(i, dummy);
    }

    plinthIM.instanceMatrix.needsUpdate = true;
    housingIM.instanceMatrix.needsUpdate = true;
    goldIM.instanceMatrix.needsUpdate = true;
    stemIM.instanceMatrix.needsUpdate = true;

    for (let b = 0; b < capInstanced.length; b++) {
      const { im, list } = capInstanced[b];
      for (let i = 0; i < list.length; i++) {
        const k = list[i];
        posVec.set(k._ox, k._oyBase + 0.32 * k._eUp, k._oz);
        scaleVec.set(1, 1, 1);
        dummy.compose(posVec, quat, scaleVec);
        im.setMatrixAt(i, dummy);
      }
      im.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < wideKeys.length; i++) {
      const k = wideKeys[i];
      const span = k.w >= 6 ? 5.0 : 1.2;
      scaleVec.set(1, 1, 1);
      posVec.set(k._ox - span, k._oyBase + 0.02 * k._eUp, k._oz);
      dummy.compose(posVec, quat, scaleVec);
      stabHousingIM.setMatrixAt(i * 2, dummy);

      posVec.set(k._ox + span, k._oyBase + 0.02 * k._eUp, k._oz);
      dummy.compose(posVec, quat, scaleVec);
      stabHousingIM.setMatrixAt(i * 2 + 1, dummy);

      posVec.set(k._ox, k._oyBase + 0.04 * k._eUp, k._oz);
      scaleVec.set(span * 2.0, 1, 1);
      dummy.compose(posVec, quat, scaleVec);
      stabWireIM.setMatrixAt(i, dummy);
    }
    stabHousingIM.instanceMatrix.needsUpdate = true;
    stabWireIM.instanceMatrix.needsUpdate = true;
  }

  update(0, 0, 0);
  return update;
}
