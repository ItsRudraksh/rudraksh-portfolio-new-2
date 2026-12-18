import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const U = 0.635;
const KEY_GAP = 0.036;
const KB_W = 15 * U;
const KB_D = 5 * U;

// Standard 60% ANSI layout: [code, widthU, legend, role] ('a'=ivory, 'm'=graphite, 'v'=vermilion)
const ROWS = [
  [
    ['Escape', 1, 'ESC', 'v'], ['Digit1', 1, '1', 'a'], ['Digit2', 1, '2', 'a'],
    ['Digit3', 1, '3', 'a'], ['Digit4', 1, '4', 'a'], ['Digit5', 1, '5', 'a'],
    ['Digit6', 1, '6', 'a'], ['Digit7', 1, '7', 'a'], ['Digit8', 1, '8', 'a'],
    ['Digit9', 1, '9', 'a'], ['Digit0', 1, '0', 'a'], ['Minus', 1, '-', 'a'],
    ['Equal', 1, '=', 'a'], ['Backspace', 2, '← BACK', 'm'],
  ],
  [
    ['Tab', 1.5, 'TAB', 'm'], ['KeyQ', 1, 'Q', 'a'], ['KeyW', 1, 'W', 'a'],
    ['KeyE', 1, 'E', 'a'], ['KeyR', 1, 'R', 'v'], ['KeyT', 1, 'T', 'a'],
    ['KeyY', 1, 'Y', 'a'], ['KeyU', 1, 'U', 'a'], ['KeyI', 1, 'I', 'a'],
    ['KeyO', 1, 'O', 'a'], ['KeyP', 1, 'P', 'a'], ['BracketLeft', 1, '[', 'a'],
    ['BracketRight', 1, ']', 'a'], ['Backslash', 1.5, '\\', 'm'],
  ],
  [
    ['CapsLock', 1.75, 'CAPS', 'm'], ['KeyA', 1, 'A', 'a'], ['KeyS', 1, 'S', 'a'],
    ['KeyD', 1, 'D', 'a'], ['KeyF', 1, 'F', 'a'], ['KeyG', 1, 'G', 'a'],
    ['KeyH', 1, 'H', 'a'], ['KeyJ', 1, 'J', 'a'], ['KeyK', 1, 'K', 'a'],
    ['KeyL', 1, 'L', 'a'], ['Semicolon', 1, ';', 'a'], ['Quote', 1, "'", 'a'],
    ['Enter', 2.25, 'RETURN ↵', 'v'],
  ],
  [
    ['ShiftLeft', 2.25, 'SHIFT', 'm'], ['KeyZ', 1, 'Z', 'a'], ['KeyX', 1, 'X', 'a'],
    ['KeyC', 1, 'C', 'a'], ['KeyV', 1, 'V', 'a'], ['KeyB', 1, 'B', 'a'],
    ['KeyN', 1, 'N', 'a'], ['KeyM', 1, 'M', 'a'], ['Comma', 1, ',', 'a'],
    ['Period', 1, '.', 'a'], ['Slash', 1, '/', 'a'], ['ShiftRight', 2.75, 'SHIFT', 'm'],
  ],
  [
    ['ControlLeft', 1.25, 'CTRL', 'm'], ['MetaLeft', 1.25, 'CMD', 'm'], ['AltLeft', 1.25, 'ALT', 'm'],
    ['Space', 6.25, '', 'a'], ['AltRight', 1.25, 'ALT', 'm'], ['MetaRight', 1.25, 'FN', 'm'],
    ['ContextMenu', 1.25, 'OPT', 'm'], ['ControlRight', 1.25, 'CTRL', 'm'],
  ],
];

function prepGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  return g;
}

function makeRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function addRectHole(shape, cx, cy, w, h, r = 0.02) {
  const p = new THREE.Path();
  const x0 = cx - w * 0.5;
  const x1 = cx + w * 0.5;
  const y0 = cy - h * 0.5;
  const y1 = cy + h * 0.5;
  const cr = Math.min(r, w * 0.45, h * 0.45);
  // Clockwise hole path
  p.moveTo(x0 + cr, y0);
  p.quadraticCurveTo(x0, y0, x0, y0 + cr);
  p.lineTo(x0, y1 - cr);
  p.quadraticCurveTo(x0, y1, x0 + cr, y1);
  p.lineTo(x1 - cr, y1);
  p.quadraticCurveTo(x1, y1, x1, y1 - cr);
  p.lineTo(x1, y0 + cr);
  p.quadraticCurveTo(x1, y0, x1 - cr, y0);
  p.closePath();
  shape.holes.push(p);
}

// Sculpted chamfered PBT keycap geometry: top face mapped [0..1] upright from +Z, skirt mapped to safe blank corner
function makeKeycapGeo(wU, isSpace) {
  const wb = wU * U - KEY_GAP;
  const db = U - KEY_GAP;
  const wt = wb - 0.135;
  const dt = db - 0.135;
  const h = isSpace ? 0.235 : 0.255;

  const pos = [];
  const uv = [];
  const idx = [];

  const rings = [
    { w: wb, d: db, y: 0.0 },
    { w: wb * 0.88 + wt * 0.12, d: db * 0.88 + dt * 0.12, y: h * 0.64 },
    { w: wt + 0.042, d: dt + 0.042, y: h * 0.91 },
  ];

  const ringCount = rings.length;
  const ringVerts = 8;

  for (let r = 0; r < ringCount; r++) {
    const { w, d, y } = rings[r];
    const hw = w * 0.5;
    const hd = d * 0.5;
    const ch = Math.min(0.032, hw * 0.15, hd * 0.15);
    const pts = [
      [-hw + ch, -hd], [hw - ch, -hd],
      [hw, -hd + ch], [hw, hd - ch],
      [hw - ch, hd], [-hw + ch, hd],
      [-hw, hd - ch], [-hw, -hd + ch],
    ];
    for (let i = 0; i < ringVerts; i++) {
      pos.push(pts[i][0], y, pts[i][1]);
      uv.push(0.03, 0.03);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    const a0 = r * ringVerts;
    const b0 = (r + 1) * ringVerts;
    for (let i = 0; i < ringVerts; i++) {
      const iNext = (i + 1) % ringVerts;
      const a = a0 + i;
      const b = a0 + iNext;
      const c = b0 + iNext;
      const d = b0 + i;
      idx.push(a, c, b, a, d, c);
    }
  }

  // Top sculpted dish grid (separate vertices so top UV [0..1] stays crisp & upright from +Z)
  const nx = isSpace ? 8 : 6;
  const nz = 4;
  const topStart = pos.length / 3;
  const dishDepth = isSpace ? -0.015 : 0.018;

  for (let iz = 0; iz <= nz; iz++) {
    const tz = iz / nz; // 0 = rear (-Z), 1 = front (+Z)
    const z = (-0.5 + tz) * dt;
    for (let ix = 0; ix <= nx; ix++) {
      const tx = ix / nx; // 0 = left (-X), 1 = right (+X)
      const x = (-0.5 + tx) * wt;
      const cx = (tx - 0.5) * 2;
      const cz = (tz - 0.5) * 2;
      const dish = dishDepth * (1 - cx * cx) * (1 - 0.35 * cz * cz);
      pos.push(x, h - dish, z);
      uv.push(tx, 1 - tz);
    }
  }

  const stride = nx + 1;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = topStart + iz * stride + ix;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      idx.push(a, d, c, a, c, b);
    }
  }

  // Stitch shoulder ring 2 directly to every perimeter vertex of the top dish grid (zero slivers)
  const sh = 2 * ringVerts;
  const rearEdge = Array.from({ length: nx + 1 }, (_, i) => topStart + i);
  const rightEdge = Array.from({ length: nz + 1 }, (_, i) => topStart + i * stride + nx);
  const frontEdge = Array.from({ length: nx + 1 }, (_, i) => topStart + nz * stride + (nx - i));
  const leftEdge = Array.from({ length: nz + 1 }, (_, i) => topStart + (nz - i) * stride);
  const sideEdges = [
    { s0: sh + 0, s1: sh + 1, sNext: sh + 2, verts: rearEdge },
    { s0: sh + 2, s1: sh + 3, sNext: sh + 4, verts: rightEdge },
    { s0: sh + 4, s1: sh + 5, sNext: sh + 6, verts: frontEdge },
    { s0: sh + 6, s1: sh + 7, sNext: sh + 0, verts: leftEdge },
  ];
  for (const edge of sideEdges) {
    const v = edge.verts;
    const mid = Math.floor(v.length / 2);
    for (let i = 0; i < mid; i++) idx.push(edge.s0, v[i], v[i + 1]);
    idx.push(edge.s0, v[mid], edge.s1);
    for (let i = mid; i < v.length - 1; i++) idx.push(edge.s1, v[i], v[i + 1]);
    idx.push(edge.s1, v[v.length - 1], edge.sNext);
  }

  // Add subtle homing bar on F and J? Handled cleanly as small bar mesh or dish detail
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeAtlasTexture(keyDefs) {
  const size = 2048;
  const cells = 8;
  const cell = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  keyDefs.forEach((k, i) => {
    if (!k.legend) return;
    const col = i % cells;
    const row = Math.floor(i / cells);
    const x0 = col * cell;
    const y0 = row * cell;
    const pad = cell * 0.14;
    const cx = x0 + cell * 0.5;
    const cy = y0 + cell * 0.5;

    ctx.save();
    const isMod = k.role === 'm';
    const isAccent = k.role === 'v';
    ctx.fillStyle = isAccent ? '#fff4eb' : (isMod ? '#d6d2c8' : '#1b1d22');
    ctx.textBaseline = 'middle';

    if (k.legend.length === 1) {
      ctx.font = '700 84px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(k.legend, x0 + pad + 10, y0 + pad + 44);
    } else {
      const fSize = k.w >= 2 ? 38 : 42;
      ctx.font = `700 ${fSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(k.legend, cx, cy);
    }

    // Subtle secondary sub-legend accent dot on Esc / Return / R
    if (isAccent) {
      ctx.fillStyle = 'rgba(255, 224, 180, 0.72)';
      ctx.fillRect(x0 + pad + 10, y0 + cell - pad - 14, 28, 4);
    }
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makePbtGrainTexture() {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(s, s);
  let seed = 1337;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = 128 + ((seed >>> 24) & 63) - 31;
    img.data[i] = n;
    img.data[i + 1] = n;
    img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeBrushedMetalTexture() {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, s, s);
  let seed = 9001;
  for (let y = 0; y < s; y++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = 115 + ((seed >>> 24) & 47);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, s, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function makePcbTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0a0c10';
  ctx.fillRect(0, 0, w, h);

  // Subtle fiberglass weave grid
  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // Gold ENIG matrix trace buses
  ctx.strokeStyle = '#c89b44';
  ctx.lineWidth = 2;
  for (let r = 0; r < 5; r++) {
    const ry = 56 + r * 98;
    ctx.beginPath();
    ctx.moveTo(32, ry);
    ctx.lineTo(w - 32, ry);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,155,68,0.45)';
    ctx.beginPath();
    ctx.moveTo(32, ry + 12);
    ctx.lineTo(w - 48, ry + 12);
    ctx.stroke();
    ctx.strokeStyle = '#c89b44';
  }

  for (let c = 0; c < 15; c++) {
    const cx = 42 + c * 65;
    ctx.beginPath();
    ctx.moveTo(cx, 32);
    ctx.lineTo(cx, 220);
    ctx.lineTo(cx + 14, 240);
    ctx.lineTo(cx + 14, h - 32);
    ctx.stroke();
  }

  // Gold pads & vias
  ctx.fillStyle = '#dfb55c';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 15; c++) {
      const px = 42 + c * 65;
      const py = 56 + r * 98;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + 22, py - 14, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle gold silkscreen RK emblem near MCU
  ctx.strokeStyle = '#e2b857';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(452, 220, 120, 72);
  ctx.fillStyle = '#e2b857';
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RK-60 // REV.II', 512, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeStudioGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(256, 148, 12, 256, 148, 250);
  g.addColorStop(0, '#5a2d0a');
  g.addColorStop(0.38, '#281307');
  g.addColorStop(0.75, '#0d090a');
  g.addColorStop(1, '#060608');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Damped C1 Catmull-Rom / cubic Hermite evaluator with arbitrary sorted u knots
function evalSplineVec3(knots, u, out) {
  const n = knots.length;
  if (u <= knots[0].u) return out.copy(knots[0].v);
  if (u >= knots[n - 1].u) return out.copy(knots[n - 1].v);
  let i = 0;
  while (i < n - 2 && u > knots[i + 1].u) i++;
  const k0 = knots[Math.max(0, i - 1)];
  const k1 = knots[i];
  const k2 = knots[i + 1];
  const k3 = knots[Math.min(n - 1, i + 2)];
  const h = k2.u - k1.u;
  const t = (u - k1.u) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  for (let c = 0; c < 3; c++) {
    const p0 = k0.v.getComponent(c);
    const p1 = k1.v.getComponent(c);
    const p2 = k2.v.getComponent(c);
    const p3 = k3.v.getComponent(c);
    const m1 = i === 0 ? (p2 - p1) / h : 0.5 * ((p2 - p0) / (k2.u - k0.u));
    const m2 = i === n - 2 ? (p2 - p1) / h : 0.5 * ((p3 - p1) / (k3.u - k1.u));
    out.setComponent(c, h00 * p1 + h10 * h * m1 + h01 * p2 + h11 * h * m2);
  }
  return out;
}

function evalSplineScalar(knots, u, field) {
  const n = knots.length;
  if (u <= knots[0].u) return knots[0][field];
  if (u >= knots[n - 1].u) return knots[n - 1][field];
  let i = 0;
  while (i < n - 2 && u > knots[i + 1].u) i++;
  const k0 = knots[Math.max(0, i - 1)];
  const k1 = knots[i];
  const k2 = knots[i + 1];
  const k3 = knots[Math.min(n - 1, i + 2)];
  const h = k2.u - k1.u;
  const t = (u - k1.u) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const p0 = k0[field];
  const p1 = k1[field];
  const p2 = k2[field];
  const p3 = k3[field];
  const m1 = i === 0 ? (p2 - p1) / h : 0.5 * ((p2 - p0) / (k2.u - k0.u));
  const m2 = i === n - 2 ? (p2 - p1) / h : 0.5 * ((p3 - p1) / (k3.u - k1.u));
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * h * m1 +
         (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * h * m2;
}

function buildBenchAndStudio(scene, brushedTex) {
  const group = new THREE.Group();
  const studioTex = makeStudioGlowTexture();

  // Curved dark-amber backlit studio cyclorama
  const cycGeo = new THREE.CylinderGeometry(32, 32, 24, 36, 1, true, Math.PI * 0.65, Math.PI * 0.7);
  const cycMat = new THREE.MeshBasicMaterial({
    map: studioTex,
    side: THREE.BackSide,
    fog: false,
  });
  const cyc = new THREE.Mesh(cycGeo, cycMat);
  cyc.position.set(0, 3.5, 4);
  group.add(cyc);

  // Architectural engineering bench slab at y = -2.85
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    metalness: 0.55,
    roughness: 0.42,
    roughnessMap: brushedTex,
  });
  const slab = new THREE.Mesh(new RoundedBoxGeometry(36, 0.7, 16, 3, 0.08), slabMat);
  slab.position.set(0, -3.2, -0.5);
  slab.receiveShadow = true;
  group.add(slab);

  // Machined datum rails & brass vernier calibration ticks (merged)
  const railGeos = [];
  const tickGeos = [];
  for (const rz of [-2.45, 2.45]) {
    const r = new RoundedBoxGeometry(19.5, 0.14, 0.22, 2, 0.03);
    r.translate(0, -2.79, rz);
    railGeos.push(prepGeo(r));
  }
  for (let i = -24; i <= 24; i++) {
    const isMajor = i % 4 === 0;
    const t = new THREE.BoxGeometry(isMajor ? 0.035 : 0.018, 0.025, isMajor ? 0.28 : 0.15);
    t.translate(i * 0.36, -2.84, 2.15);
    tickGeos.push(prepGeo(t));
  }
  // Architectural optical riser pylons framing bench depth
  for (const px of [-8.2, 8.2]) {
    for (const pz of [-3.8, 3.2]) {
      const p = new THREE.CylinderGeometry(0.14, 0.22, 0.65, 16);
      p.translate(px, -2.55, pz);
      railGeos.push(prepGeo(p));
    }
  }
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    metalness: 0.88,
    roughness: 0.28,
    roughnessMap: brushedTex,
  });
  const rails = new THREE.Mesh(mergeGeometries(railGeos), gunmetalMat);
  rails.receiveShadow = true;
  group.add(rails);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdba948,
    metalness: 0.94,
    roughness: 0.2,
    roughnessMap: brushedTex,
  });
  group.add(new THREE.Mesh(mergeGeometries(tickGeos), brassMat));

  // Recessed warm amber under-bench light strips
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xff8a24 });
  const stripGeos = [];
  for (const sz of [-2.45, 2.45]) {
    const sg = new THREE.BoxGeometry(18.6, 0.025, 0.05);
    sg.translate(0, -2.72, sz > 0 ? sz - 0.12 : sz + 0.12);
    stripGeos.push(prepGeo(sg));
  }
  group.add(new THREE.Mesh(mergeGeometries(stripGeos), stripMat));

  // Atmospheric micro-dust motes
  const pCount = 260;
  const pPos = new Float32Array(pCount * 3);
  let seed = 4242;
  for (let i = 0; i < pCount; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const rx = ((seed >>> 16) / 65536 - 0.5) * 20;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const ry = ((seed >>> 16) / 65536) * 7.5 - 2.4;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const rz = ((seed >>> 16) / 65536 - 0.5) * 11;
    pPos[i * 3] = rx;
    pPos[i * 3 + 1] = ry;
    pPos[i * 3 + 2] = rz;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pts = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0xffbe66, size: 0.032, transparent: true, opacity: 0.45, depthWrite: false })
  );
  group.add(pts);

  scene.add(group);
  return { pts };
}

function buildFlywheelModule(scene, brushedTex) {
  const root = new THREE.Group();
  root.position.set(-6.3, -1.75, 0.3);

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4c45a,
    metalness: 0.98,
    roughness: 0.14,
    clearcoat: 0.35,
    roughnessMap: brushedTex,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    metalness: 0.85,
    roughness: 0.34,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xc86432,
    metalness: 0.92,
    roughness: 0.22,
  });

  // Machined pedestal base seated on bench
  const baseGeos = [];
  const ped = new RoundedBoxGeometry(1.35, 0.95, 1.1, 3, 0.06);
  ped.translate(0, -0.62, 0);
  baseGeos.push(prepGeo(ped));
  const stanchionL = new RoundedBoxGeometry(0.14, 0.62, 0.24, 2, 0.03);
  stanchionL.translate(0, -0.05, -0.26);
  baseGeos.push(prepGeo(stanchionL));
  const stanchionR = new RoundedBoxGeometry(0.14, 0.62, 0.24, 2, 0.03);
  stanchionR.translate(0, -0.05, 0.26);
  baseGeos.push(prepGeo(stanchionR));
  const baseMesh = new THREE.Mesh(mergeGeometries(baseGeos), darkMetalMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Rotating golden balance flywheel (axis along Z so spokes & cam teeth face camera cleanly)
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 0.1, 0);
  const wheelGeos = [];
  const outerRim = new THREE.TorusGeometry(0.42, 0.062, 16, 48);
  wheelGeos.push(prepGeo(outerRim));
  const innerHub = new THREE.CylinderGeometry(0.12, 0.12, 0.14, 24);
  innerHub.rotateX(Math.PI * 0.5);
  wheelGeos.push(prepGeo(innerHub));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.BoxGeometry(0.36, 0.045, 0.045);
    spoke.translate(0.2, 0, 0);
    spoke.rotateZ(a);
    wheelGeos.push(prepGeo(spoke));
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const tooth = new THREE.BoxGeometry(0.032, 0.028, 0.08);
    tooth.translate(0.485, 0, 0);
    tooth.rotateZ(a);
    wheelGeos.push(prepGeo(tooth));
  }
  // Eccentric gold cam lobe on shaft to actuate contact leaf
  const cam = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20);
  cam.rotateX(Math.PI * 0.5);
  cam.translate(0.035, 0, 0.13);
  wheelGeos.push(prepGeo(cam));

  const wheelMesh = new THREE.Mesh(mergeGeometries(wheelGeos), goldMat);
  wheelMesh.castShadow = true;
  wheelGroup.add(wheelMesh);

  // Ruby jewel bearing center
  const jewel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.165, 16).rotateX(Math.PI * 0.5),
    new THREE.MeshPhysicalMaterial({ color: 0xb81428, metalness: 0.1, roughness: 0.08, clearcoat: 1.0 })
  );
  wheelGroup.add(jewel);
  root.add(wheelGroup);

  // Electrical contact leaf spring + pulsing contact spark bead
  const leafPivot = new THREE.Group();
  leafPivot.position.set(0.42, -0.05, 0.13);
  const leafGeo = new THREE.BoxGeometry(0.48, 0.014, 0.065);
  leafGeo.translate(-0.22, 0, 0);
  const leafMesh = new THREE.Mesh(leafGeo, goldMat);
  leafPivot.add(leafMesh);
  const tipContact = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), goldMat);
  tipContact.position.set(-0.44, 0.018, 0);
  leafPivot.add(tipContact);
  root.add(leafPivot);

  const staticContact = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.06, 14), goldMat);
  staticContact.position.set(-0.02, 0.06, 0.13);
  root.add(staticContact);

  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc866, transparent: true, opacity: 0.85 });
  const sparkBead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), sparkMat);
  sparkBead.position.set(-0.02, 0.02, 0.13);
  root.add(sparkBead);

  // Wound copper solenoid coil beside flywheel
  const coilGeos = [];
  for (let i = 0; i < 9; i++) {
    const t = new THREE.TorusGeometry(0.11, 0.018, 10, 24);
    t.rotateY(Math.PI * 0.5);
    t.translate(0.32 + i * 0.034, -0.14, -0.04);
    coilGeos.push(prepGeo(t));
  }
  root.add(new THREE.Mesh(mergeGeometries(coilGeos), copperMat));

  scene.add(root);

  return {
    update(t) {
      wheelGroup.rotation.z = -t * 2.2;
      const pulse = Math.max(0, Math.sin(t * 2.2));
      leafPivot.rotation.z = -0.06 + pulse * 0.09;
      const arc = Math.pow(Math.max(0, Math.cos(t * 2.2)), 6);
      sparkBead.scale.setScalar(0.6 + arc * 1.4);
      sparkMat.opacity = 0.25 + arc * 0.75;
    },
  };
}

function buildMotorSpindle(scene, brushedTex) {
  const root = new THREE.Group();
  root.position.set(6.3, -1.65, 0.1);

  const glossyGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffcf63,
    metalness: 1.0,
    roughness: 0.055,
    clearcoat: 0.85,
    clearcoatRoughness: 0.05,
  });
  const brushedBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd19f42,
    metalness: 0.92,
    roughness: 0.26,
    roughnessMap: brushedTex,
  });
  const statorMat = new THREE.MeshStandardMaterial({
    color: 0x191c22,
    metalness: 0.82,
    roughness: 0.36,
  });

  // Gunmetal motor housing & stator fins seated onto bench
  const housingGeos = [];
  const drum = new THREE.CylinderGeometry(0.62, 0.68, 1.08, 36);
  drum.translate(0, -0.66, 0);
  housingGeos.push(prepGeo(drum));
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.TorusGeometry(0.64, 0.02, 8, 36);
    fin.rotateX(Math.PI * 0.5);
    fin.translate(0, -0.95 + i * 0.13, 0);
    housingGeos.push(prepGeo(fin));
  }
  const housingMesh = new THREE.Mesh(mergeGeometries(housingGeos), statorMat);
  housingMesh.castShadow = true;
  housingMesh.receiveShadow = true;
  root.add(housingMesh);

  // Brass bearing collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 32), brushedBrassMat);
  collar.position.set(0, -0.05, 0);
  root.add(collar);

  // Glossy gold rotating spindle shaft + strobe platter hub (matches vinyl turntable spindle)
  const spindleGroup = new THREE.Group();
  const shaftGeos = [];
  const hub = new THREE.CylinderGeometry(0.28, 0.28, 0.09, 36);
  hub.translate(0, 0.06, 0);
  shaftGeos.push(prepGeo(hub));
  const neck = new THREE.CylinderGeometry(0.115, 0.14, 0.22, 32);
  neck.translate(0, 0.21, 0);
  shaftGeos.push(prepGeo(neck));
  const stem = new THREE.CylinderGeometry(0.082, 0.09, 0.52, 32);
  stem.translate(0, 0.56, 0);
  shaftGeos.push(prepGeo(stem));
  const crown = new THREE.SphereGeometry(0.082, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  crown.scale(1, 0.85, 1);
  crown.translate(0, 0.82, 0);
  shaftGeos.push(prepGeo(crown));

  const shaftMesh = new THREE.Mesh(mergeGeometries(shaftGeos), glossyGoldMat);
  shaftMesh.castShadow = true;
  spindleGroup.add(shaftMesh);

  // Subtle knurled strobe notches on the rotating hub so rotation is visibly legible at macro
  const notchGeos = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.02, 0.05, 0.025);
    g.translate(0.282, 0.06, 0);
    g.rotateY(a);
    notchGeos.push(prepGeo(g));
  }
  spindleGroup.add(new THREE.Mesh(mergeGeometries(notchGeos), brushedBrassMat));
  root.add(spindleGroup);

  scene.add(root);

  return {
    update(t) {
      spindleGroup.rotation.y = t * 1.9;
    },
  };
}

function buildKeyboardAssembly(scene, brushedTex) {
  const kbStage = new THREE.Group();
  scene.add(kbStage);

  // Flatten key list with exact ANSI 60% positions
  const keyDefs = [];
  for (let r = 0; r < ROWS.length; r++) {
    let cx = -KB_W * 0.5;
    const z = (r - 2) * U;
    for (const [code, w, legend, role] of ROWS[r]) {
      const x = cx + w * 0.5 * U;
      cx += w * U;
      keyDefs.push({ code, w, legend, role, x, z, row: r });
    }
  }

  const atlasTex = makeAtlasTexture(keyDefs);
  const pbtGrain = makePbtGrainTexture();
  pbtGrain.repeat.set(1, 1);

  // Layers
  const keycapLayer = new THREE.Group();
  const topCaseLayer = new THREE.Group();
  const switchLayer = new THREE.Group();
  const plateLayer = new THREE.Group();
  const pcbLayer = new THREE.Group();
  const foamLayer = new THREE.Group();
  const bottomCaseLayer = new THREE.Group();
  kbStage.add(bottomCaseLayer, foamLayer, pcbLayer, plateLayer, switchLayer, topCaseLayer, keycapLayer);

  // --- 1. KEYCAPS (8 width-grouped InstancedMeshes with custom atlas & press glow) ---
  const keycapMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.44,
    metalness: 0.04,
    roughnessMap: pbtGrain,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
  });
  keycapMat.customProgramCacheKey = () => 'cadence_keycap_v1';
  keycapMat.onBeforeCompile = (shader) => {
    shader.uniforms.uAtlasTex = { value: atlasTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aAtlasRect;
attribute float aKeyGlow;
varying vec4 vAtlasRect;
varying float vKeyGlow;
varying vec2 vKeyUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vAtlasRect = aAtlasRect;
vKeyGlow = aKeyGlow;
vKeyUv = uv;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uAtlasTex;
varying vec4 vAtlasRect;
varying float vKeyGlow;
varying vec2 vKeyUv;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec2 aUv = vAtlasRect.xy + clamp(vKeyUv, 0.0, 1.0) * vAtlasRect.zw;
vec4 leg = texture2D(uAtlasTex, aUv);
diffuseColor.rgb = mix(diffuseColor.rgb, leg.rgb, leg.a);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float skirtGlow = (1.0 - smoothstep(0.15, 0.85, vKeyUv.y)) * 0.25;
totalEmissiveRadiance += vec3(1.0, 0.62, 0.16) * vKeyGlow * (0.28 + skirtGlow + 1.5 * leg.a);`);
  };

  const byWidth = new Map();
  keyDefs.forEach((k, idx) => {
    const key = k.w.toFixed(2);
    if (!byWidth.has(key)) byWidth.set(key, []);
    byWidth.get(key).push({ k, idx });
  });

  const roleColors = {
    a: new THREE.Color(0xe6dfd3), // ivory PBT
    m: new THREE.Color(0x282b33), // graphite mod
    v: new THREE.Color(0xd63922), // vermilion Esc, R, Return
  };

  const keyBindings = new Array(keyDefs.length);
  const keyTargets = keyDefs.map((k) => ({ code: k.code, position: new THREE.Vector3() }));
  const keycapMeshes = [];

  for (const [, items] of byWidth.entries()) {
    const wU = items[0].k.w;
    const geo = makeKeycapGeo(wU, wU > 4);
    const count = items.length;
    const rectArr = new Float32Array(count * 4);
    const glowArr = new Float32Array(count);
    const rectAttr = new THREE.InstancedBufferAttribute(rectArr, 4);
    const glowAttr = new THREE.InstancedBufferAttribute(glowArr, 1);
    glowAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAtlasRect', rectAttr);
    geo.setAttribute('aKeyGlow', glowAttr);

    const mesh = new THREE.InstancedMesh(geo, keycapMat, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    items.forEach(({ k, idx }, localIdx) => {
      const col = idx % 8;
      const row = Math.floor(idx / 8);
      rectArr[localIdx * 4] = col / 8;
      rectArr[localIdx * 4 + 1] = 1 - (row + 1) / 8;
      rectArr[localIdx * 4 + 2] = 1 / 8;
      rectArr[localIdx * 4 + 3] = 1 / 8;
      mesh.setColorAt(localIdx, roleColors[k.role]);
      keyBindings[idx] = { k, mesh, localIdx, glowArr, glowAttr };
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    rectAttr.needsUpdate = true;
    keycapLayer.add(mesh);
    keycapMeshes.push(mesh);
  }

  // --- 2. TOP CNC GUNMETAL ALUMINUM FRAME ---
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f38,
    metalness: 0.9,
    roughness: 0.26,
    roughnessMap: brushedTex,
  });
  const topFrameShape = makeRoundedRectShape(KB_W + 0.48, KB_D + 0.52, 0.14);
  addRectHole(topFrameShape, 0, 0, KB_W + 0.05, KB_D + 0.05, 0.04);
  const topFrameGeo = new THREE.ExtrudeGeometry(topFrameShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  topFrameGeo.rotateX(-Math.PI * 0.5);
  topFrameGeo.translate(0, -0.08, 0);
  const topFrame = new THREE.Mesh(topFrameGeo, gunmetalMat);
  topFrame.castShadow = true;
  topFrame.receiveShadow = true;
  topCaseLayer.add(topFrame);

  // Brass corner accent screws on top frame
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe0b250,
    metalness: 0.95,
    roughness: 0.18,
    roughnessMap: brushedTex,
  });
  const screwGeos = [];
  for (const sx of [-KB_W * 0.5 - 0.12, KB_W * 0.5 + 0.12]) {
    for (const sz of [-KB_D * 0.5 - 0.14, KB_D * 0.5 + 0.14]) {
      const s = new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12);
      s.translate(sx, 0.19, sz);
      screwGeos.push(prepGeo(s));
    }
  }
  topCaseLayer.add(new THREE.Mesh(mergeGeometries(screwGeos), brassMat));

  // --- 3. MECHANICAL SWITCH ARRAYS & UNDER-KEY DIFFUSED GLOW ---
  const housingMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b404c,
    roughness: 0.2,
    metalness: 0.05,
    transmission: 0.45,
    transparent: true,
    opacity: 0.85,
  });
  const housingInst = new THREE.InstancedMesh(new RoundedBoxGeometry(0.36, 0.22, 0.36, 2, 0.03), housingMat, keyDefs.length);
  const stemGeo = mergeGeometries([
    prepGeo(new THREE.BoxGeometry(0.14, 0.12, 0.045)),
    prepGeo(new THREE.BoxGeometry(0.045, 0.12, 0.14)),
    prepGeo(new THREE.BoxGeometry(0.18, 0.06, 0.18).translate(0, -0.05, 0)),
  ]);
  const stemInst = new THREE.InstancedMesh(stemGeo, brassMat, keyDefs.length);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloGeo = new THREE.PlaneGeometry(0.56, 0.56).rotateX(-Math.PI * 0.5);
  const haloInst = new THREE.InstancedMesh(haloGeo, glowMat, keyDefs.length);
  haloInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stemInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  switchLayer.add(housingInst, stemInst, haloInst);

  // Gold stabilizer wires for wide keys
  const stabGeos = [];
  for (const k of keyDefs) {
    if (k.w >= 2) {
      const span = k.w * U * 0.65;
      const bar = new THREE.CylinderGeometry(0.016, 0.016, span, 8);
      bar.rotateZ(Math.PI * 0.5);
      bar.translate(k.x, 0.03, k.z - 0.16);
      stabGeos.push(prepGeo(bar));
    }
  }
  switchLayer.add(new THREE.Mesh(mergeGeometries(stabGeos), brassMat));

  // --- 4. BRUSHED BRASS SWITCH PLATE & GASKETS ---
  const plateShape = makeRoundedRectShape(KB_W + 0.18, KB_D + 0.18, 0.05);
  for (let r = 0; r < 5; r++) {
    addRectHole(plateShape, 0, -(r - 2) * U, KB_W - 0.3, U - 0.18, 0.02);
  }
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  plateGeo.rotateX(-Math.PI * 0.5);
  const plateMesh = new THREE.Mesh(plateGeo, brassMat);
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  plateLayer.add(plateMesh);

  const gasketMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88, metalness: 0.02 });
  const gasketGeos = [];
  for (const gx of [-3.6, 0, 3.6]) {
    for (const gz of [-KB_D * 0.5 - 0.08, KB_D * 0.5 + 0.08]) {
      const g = new THREE.BoxGeometry(1.1, 0.045, 0.12);
      g.translate(gx, 0.06, gz);
      gasketGeos.push(prepGeo(g));
    }
  }
  plateLayer.add(new THREE.Mesh(mergeGeometries(gasketGeos), gasketMat));

  // --- 5. PCB WITH TRACES, HOT-SWAP SOCKETS, SMD COMPONENTS ---
  const pcbTex = makePcbTexture();
  const pcbMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    roughness: 0.42,
    metalness: 0.25,
  });
  const pcbBoard = new THREE.Mesh(new RoundedBoxGeometry(KB_W + 0.16, 0.06, KB_D + 0.16, 2, 0.02), pcbMat);
  pcbBoard.receiveShadow = true;
  pcbLayer.add(pcbBoard);

  const socketInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.05, 0.09), brassMat, keyDefs.length);
  const smdLedMat = new THREE.MeshBasicMaterial({ color: 0xff9f38 });
  const ledInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.025, 0.06), smdLedMat, keyDefs.length);
  const mcu = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.06, 0.42, 2, 0.015), gasketMat);
  mcu.position.set(0, 0.05, 0.1);
  const usbPort = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.11, 0.34, 2, 0.02), brassMat);
  usbPort.position.set(-KB_W * 0.42, 0.06, -KB_D * 0.5 + 0.08);
  pcbLayer.add(socketInst, ledInst, mcu, usbPort);

  // --- 6. ACOUSTIC FOAM LAYER ---
  const foam = new THREE.Mesh(new RoundedBoxGeometry(KB_W + 0.12, 0.07, KB_D + 0.12, 2, 0.02), gasketMat);
  foamLayer.add(foam);

  // --- 7. BOTTOM GUNMETAL CASE & BRASS WEIGHT + COILED AVIATOR CABLE ---
  const bottomCase = new THREE.Mesh(
    new RoundedBoxGeometry(KB_W + 0.48, 0.34, KB_D + 0.52, 4, 0.09),
    gunmetalMat
  );
  bottomCase.castShadow = true;
  bottomCase.receiveShadow = true;
  const weight = new THREE.Mesh(new RoundedBoxGeometry(5.6, 0.06, 1.4, 2, 0.02), brassMat);
  weight.position.set(0, -0.17, 0);
  bottomCaseLayer.add(bottomCase, weight);

  // Helical coiled cable + machined aviator push-pull connector
  const cablePts = [];
  cablePts.push(new THREE.Vector3(-KB_W * 0.42, -0.2, -KB_D * 0.5 - 0.25));
  cablePts.push(new THREE.Vector3(-KB_W * 0.42, -0.6, -KB_D * 0.5 - 0.9));
  const coilStart = -KB_W * 0.42;
  const coilLen = 3.2;
  for (let i = 0; i <= 140; i++) {
    const f = i / 140;
    const ang = f * Math.PI * 2 * 18;
    cablePts.push(new THREE.Vector3(
      coilStart + f * coilLen,
      -0.85 + Math.sin(ang) * 0.19,
      -KB_D * 0.5 - 1.15 + Math.cos(ang) * 0.19
    ));
  }
  cablePts.push(new THREE.Vector3(coilStart + coilLen + 0.9, -1.25, -KB_D * 0.5 - 1.15));
  cablePts.push(new THREE.Vector3(5.6, -1.8, -1.6));
  const cableGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 260, 0.046, 8, false);
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x2b2826, roughness: 0.78, metalness: 0.12 });
  kbStage.add(new THREE.Mesh(cableGeo, cableMat));

  const aviator = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.62, 18).rotateZ(Math.PI * 0.5), brassMat);
  aviator.position.set(coilStart + coilLen + 0.45, -1.04, -KB_D * 0.5 - 1.15);
  kbStage.add(aviator);

  // Static per-key placement for switches, sockets, LEDs
  const mTmp = new THREE.Matrix4();
  const qTmp = new THREE.Quaternion();
  const pTmp = new THREE.Vector3();
  const sTmp = new THREE.Vector3(1, 1, 1);
  const cTmp = new THREE.Color();
  const eTmp = new THREE.Euler();

  keyDefs.forEach((k, idx) => {
    mTmp.compose(pTmp.set(k.x, 0, k.z), qTmp.identity(), sTmp);
    housingInst.setMatrixAt(idx, mTmp);
    mTmp.compose(pTmp.set(k.x, -0.04, k.z), qTmp.identity(), sTmp);
    socketInst.setMatrixAt(idx, mTmp);
    mTmp.compose(pTmp.set(k.x, 0.04, k.z - 0.12), qTmp.identity(), sTmp);
    ledInst.setMatrixAt(idx, mTmp);
  });
  housingInst.instanceMatrix.needsUpdate = true;
  socketInst.instanceMatrix.needsUpdate = true;
  ledInst.instanceMatrix.needsUpdate = true;

  const topLocal = new THREE.Vector3(0, 0.255, 0);
  const wPosTmp = new THREE.Vector3();

  return {
    kbStage,
    keyTargets,
    update(u, t, split, keysState, isPortrait) {
      // Pose keyboard: horizontal on bench for desktop, vertical diagonal for portrait
      if (isPortrait) {
        kbStage.position.set(0, 2.85, 0);
        kbStage.rotation.set(0.92, 0.08, THREE.MathUtils.degToRad(69),'ZXY');
      } else {
        kbStage.position.set(0, 0.25, 0);
        kbStage.rotation.set(.16,-.10,0,'XYZ');
      }

      // Precision watch-commercial vertical exploded separation
      keycapLayer.position.y = 0.24 + 2.15 * split;
      topCaseLayer.position.y = 0.02 + 1.42 * split;
      switchLayer.position.y = 0.04 + 0.78 * split;
      plateLayer.position.y = 0.0 + 0.18 * split;
      pcbLayer.position.y = -0.14 - 0.48 * split;
      foamLayer.position.y = -0.22 - 1.04 * split;
      bottomCaseLayer.position.y = -0.34 - 1.65 * split;

      // Update dynamic key press positions, stem travel, and under-key golden/colored diffusion
      for (let i = 0; i < keyBindings.length; i++) {
        const b = keyBindings[i];
        const raw = keysState && keysState[b.k.code];
        const hit = typeof raw === 'number' ? THREE.MathUtils.clamp(raw, 0, 1) : 0;
        const travel = hit * 0.095;
        const rowPitch = (b.k.row - 2) * 0.04;

        qTmp.setFromEuler(eTmp.set(rowPitch, 0, 0));
        pTmp.set(b.k.x, -travel, b.k.z);
        mTmp.compose(pTmp, qTmp, sTmp.set(1, 1, 1));
        b.mesh.setMatrixAt(b.localIdx, mTmp);
        b.glowArr[b.localIdx] = hit;

        pTmp.set(b.k.x, 0.14 - travel, b.k.z);
        mTmp.compose(pTmp, qTmp.identity(), sTmp.set(1, 1, 1));
        stemInst.setMatrixAt(i, mTmp);

        const haloScale = 0.4 + hit * 0.95;
        pTmp.set(b.k.x, 0.025, b.k.z);
        mTmp.compose(pTmp, qTmp.identity(), sTmp.set(haloScale, 1, haloScale));
        haloInst.setMatrixAt(i, mTmp);

        // Warm golden highlight + vermilion/amber colored diffusion on press
        if (b.k.role === 'v') {
          cTmp.setRGB(0.28 + hit * 1.4, 0.08 + hit * 0.35, 0.03 + hit * 0.08);
        } else {
          cTmp.setRGB(0.18 + hit * 1.35, 0.11 + hit * 0.78, 0.03 + hit * 0.16);
        }
        haloInst.setColorAt(i, cTmp);
      }

      for (const m of keycapMeshes) {
        m.instanceMatrix.needsUpdate = true;
        m.geometry.attributes.aKeyGlow.needsUpdate = true;
      }
      stemInst.instanceMatrix.needsUpdate = true;
      haloInst.instanceMatrix.needsUpdate = true;
      if (haloInst.instanceColor) haloInst.instanceColor.needsUpdate = true;

      kbStage.updateMatrixWorld(true);

      // Output world-space top center of every key for external ray/proximity hit testing
      for (let i = 0; i < keyBindings.length; i++) {
        const b = keyBindings[i];
        b.mesh.getMatrixAt(b.localIdx, mTmp);
        wPosTmp.copy(topLocal).applyMatrix4(mTmp).applyMatrix4(b.mesh.matrixWorld);
        keyTargets[i].position.copy(wPosTmp);
      }
    },
  };
}

export function build(scene) {
  scene.background = new THREE.Color(0x070709);
  scene.fog = new THREE.FogExp2(0x08070a, 0.021);

  // Studio 5-light rig (<= 5 lights, one 1024 shadow caster)
  const keyLight = new THREE.DirectionalLight(0xfff0da, 2.75);
  keyLight.position.set(-5.5, 11.5, 7.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -9.5;
  keyLight.shadow.camera.right = 9.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -7.5;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff9436, 2.45);
  rimLight.position.set(1.5, 3.2, -11.5);
  scene.add(rimLight);

  const coolFill = new THREE.DirectionalLight(0x7ba3d8, 1.0);
  coolFill.position.set(9.0, 4.5, 8.5);
  scene.add(coolFill);

  const flywheelAccent = new THREE.PointLight(0xffad3b, 3.4, 7.5, 1.7);
  flywheelAccent.position.set(-6.1, -1.25, 1.1);
  scene.add(flywheelAccent);

  const spindleAccent = new THREE.PointLight(0xffc35e, 2.8, 7.5, 1.7);
  spindleAccent.position.set(6.4, -0.75, 1.2);
  scene.add(spindleAccent);

  const brushedTex = makeBrushedMetalTexture();
  const studio = buildBenchAndStudio(scene, brushedTex);
  const flywheel = buildFlywheelModule(scene, brushedTex);
  const spindle = buildMotorSpindle(scene, brushedTex);
  const kb = buildKeyboardAssembly(scene, brushedTex);

  // Pre-allocated spline knots & scratch math objects (zero per-frame allocations)
  const desktopPosKnots = [
    { u: 0.00, v: new THREE.Vector3(-5.65, -1.18, 1.38), fov: 30, bank: -0.035 },
    { u: 0.16, v: new THREE.Vector3(-4.60, 1.75, 5.40), fov: 33, bank: -0.022 },
    { u: 0.36, v: new THREE.Vector3(-2.40, 6.20, 11.40), fov: 35, bank: -0.012 },
    { u: 0.50, v: new THREE.Vector3(0.45, 7.80, 15.20), fov: 34, bank: 0.0 },
    { u: 0.55, v: new THREE.Vector3(2.20, 8.20, 15.20), fov: 34, bank: 0.0 },
    { u: 0.72, v: new THREE.Vector3(4.10, 7.10, 14.10), fov: 34, bank: 0.012 },
    { u: 0.84, v: new THREE.Vector3(6.85, 2.15, 5.60), fov: 31, bank: 0.022 },
    { u: 1.00, v: new THREE.Vector3(6.85, -0.45, 1.45), fov: 28, bank: 0.0 },
  ];
  const desktopAimKnots = [
    { u: 0.00, v: new THREE.Vector3(-6.30, -1.65, 0.30) },
    { u: 0.16, v: new THREE.Vector3(-4.00, -0.55, 0.10) },
    { u: 0.36, v: new THREE.Vector3(-1.05, 0.25, 0.05) },
    { u: 0.50, v: new THREE.Vector3(-0.15, 0.25, 0.0) },
    { u: 0.55, v: new THREE.Vector3(0.0, 0.25, 0.0) },
    { u: 0.72, v: new THREE.Vector3(0.35, 0.20, 0.0) },
    { u: 0.84, v: new THREE.Vector3(4.80, -0.65, 0.05) },
    { u: 1.00, v: new THREE.Vector3(6.30, -1.15, 0.10) },
  ];

  const portraitPosKnots = [
    { u: 0.00, v: new THREE.Vector3(-5.65, -1.15, 1.42), fov: 32, bank: -0.028 },
    { u: 0.20, v: new THREE.Vector3(-3.60, 1.50, 8.60), fov: 36, bank: -0.018 },
    { u: 0.50, v: new THREE.Vector3(1.40, 3.80, 26.80), fov: 38, bank: 0.0 },
    { u: 0.55, v: new THREE.Vector3(1.90, 3.60, 27.10), fov: 38, bank: 0.0 },
    { u: 0.72, v: new THREE.Vector3(2.80, 3.20, 26.00), fov: 38, bank: 0.01 },
    { u: 0.85, v: new THREE.Vector3(5.88, 2.4, 7.55), fov: 34, bank: 0.018 },
    { u: 1.00, v: new THREE.Vector3(6.82, -0.45, 1.48), fov: 32, bank: 0.0 },
  ];
  const portraitAimKnots = [
    { u: 0.00, v: new THREE.Vector3(-6.30, -1.65, 0.30) },
    { u: 0.20, v: new THREE.Vector3(-3.1, 0.34, 0.10) },
    { u: 0.50, v: new THREE.Vector3(0.0, 2.85, 0.0) },
    { u: 0.55, v: new THREE.Vector3(0.0, 2.85, 0.0) },
    { u: 0.72, v: new THREE.Vector3(0.20, 2.60, 0.0) },
    { u: 0.85, v: new THREE.Vector3(5.85, -1.04, 0.10) },
    { u: 1.00, v: new THREE.Vector3(6.30, -1.15, 0.10) },
  ];

  const camPos = new THREE.Vector3();
  const camAim = new THREE.Vector3();
  const dirVec = new THREE.Vector3();

  function update(camera, u, t, s) {
    const cu = THREE.MathUtils.clamp(typeof u === 'number' ? u : 0, 0, 1);
    const split = s && typeof s.split === 'number' ? THREE.MathUtils.clamp(s.split, 0, 1) : 0;
    const isPortrait = camera.aspect < 0.85;
    let bank = 0;

    flywheel.update(t);
    spindle.update(t);
    kb.update(cu, t, split, s && s.keys, isPortrait);
    studio.pts.rotation.y = Math.sin(t * 0.08) * 0.04;
    flywheelAccent.intensity = 2.8 + 1.4 * Math.pow(Math.max(0, Math.cos(t * 2.2)), 6);

    // Adjust hero distance knots cleanly for exact aspect fit & any split value
    if (!isPortrait) {
      const effAsp = THREE.MathUtils.clamp(camera.aspect, 1.05, 2.05);
      const d55 = (10.4 / 0.55) / (2 * Math.tan(THREE.MathUtils.degToRad(17)) * effAsp) + 0.8 * split;
      const scale55 = d55 / 17.34;
      desktopPosKnots[3].v.set(0.45 * scale55, 7.8 * scale55 + 0.8 * split, 15.2 * scale55);
      desktopPosKnots[4].v.set(2.2 * scale55, 8.2 * scale55 + 0.8 * split, 15.2 * scale55);
      desktopPosKnots[5].v.set(4.1 * scale55, 7.1 * scale55 + 0.7 * split, 14.1 * scale55);
      for (let k = 2; k <= 5; k++) desktopAimKnots[k].v.y = 0.25 + 0.18 * split;

      evalSplineVec3(desktopPosKnots, cu, camPos);
      evalSplineVec3(desktopAimKnots, cu, camAim);
      camera.fov = evalSplineScalar(desktopPosKnots, cu, 'fov');
      bank = evalSplineScalar(desktopPosKnots, cu, 'bank');
    } else {
      const effAsp = THREE.MathUtils.clamp(camera.aspect, 0.45, 0.85);
      const dPort = Math.max(19.0,10.7/effAsp)+2.5*split;
      portraitPosKnots[2].v.set(1.4, 3.8, dPort);
      portraitPosKnots[3].v.set(1.9, 3.6, dPort + 0.3);
      portraitPosKnots[4].v.set(2.8, 3.2, dPort * 0.96);

      evalSplineVec3(portraitPosKnots, cu, camPos);
      evalSplineVec3(portraitAimKnots, cu, camAim);
      camera.fov = evalSplineScalar(portraitPosKnots, cu, 'fov') + 26*(1-THREE.MathUtils.smoothstep(cu,.08,.41)+THREE.MathUtils.smoothstep(cu,.72,.98));
      bank = evalSplineScalar(portraitPosKnots, cu, 'bank');
    }

    if(isPortrait){
      // The drive motor rolls into the path of the portrait dolly.
      const side=THREE.MathUtils.smoothstep(cu,.7,.87)
      camAim.x-=.36*Math.sin(Math.PI*side)
      camAim.y-=.36*Math.sin(Math.PI*side)
    }
    // Subtle organic breathing & C1 camera pose reset
    if(isPortrait){camAim.x-=.22*(1-THREE.MathUtils.smoothstep(cu,.03,.17));camAim.y-=.17*(1-THREE.MathUtils.smoothstep(cu,.03,.17));}
    const breath = Math.sin(t * 0.75) * 0.015;
    camPos.y += breath;

    camera.up.set(0, 1, 0);
    camera.position.copy(camPos);
    camera.lookAt(camAim);
    camera.rotateZ(bank);
    camera.updateProjectionMatrix();

    return Math.max(0.05, dirVec.copy(camPos).distanceTo(camAim));
  }

  update.keys = kb.keyTargets;
  return update;
}
