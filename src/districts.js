import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _box = new THREE.Box3();
const _dummy = new THREE.Object3D();

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function prepGeo(src, disposeSrc = true) {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  }
  if (disposeSrc) src.dispose();
  return g;
}

function mergeList(geos) {
  if (!geos.length) return null;
  if (geos.length === 1) return geos[0];
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

function createBatcher(mats) {
  const buckets = {};
  const push = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, disposeSrc = true) => {
    const g = prepGeo(geo, disposeSrc);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m4.compose(_p, _q, _s);
    g.applyMatrix4(_m4);
    (buckets[mat] || (buckets[mat] = [])).push(g);
  };
  return {
    addGeo: push,
    box: (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) =>
      push(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz),
    rbox: (mat, w, h, d, x, y, z, r = 0.025, rx = 0, ry = 0, rz = 0) => {
      const rr = Math.min(r, w * 0.34, h * 0.34, d * 0.34);
      push(mat, new RoundedBoxGeometry(w, h, d, 2, rr), x, y, z, rx, ry, rz);
    },
    cyl: (mat, rt, rb, h, seg, x, y, z, rx = 0, ry = 0, rz = 0) =>
      push(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz),
    torus: (mat, rad, tube, rs, ts, x, y, z, rx = 0, ry = 0, rz = 0) =>
      push(mat, new THREE.TorusGeometry(rad, tube, rs, ts), x, y, z, rx, ry, rz),
    flush(group) {
      for (const [k, list] of Object.entries(buckets)) {
        const g = mergeList(list);
        if (!g) continue;
        const m = new THREE.Mesh(g, mats[k]);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
      }
    },
  };
}

function makeMesh(parts, material) {
  const geos = parts.map(([geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    const g = prepGeo(geo, true);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m4.compose(_p, _q, _s);
    g.applyMatrix4(_m4);
    return g;
  });
  const m = new THREE.Mesh(mergeList(geos), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeCanvasTex(w, h, drawFn, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMaterials() {
  const plasterBump = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#888';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const v = 112 + ((i * 53) % 44);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
    }
  }, false);
  plasterBump.wrapS = plasterBump.wrapT = THREE.RepeatWrapping;
  plasterBump.repeat.set(3, 3);

  const brushedTex = makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = 104 + ((y * 37) % 48);
      ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      ctx.fillRect(0, y, w, 1);
    }
  }, false);
  brushedTex.wrapS = brushedTex.wrapT = THREE.RepeatWrapping;

  const vinylTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#121316';
    ctx.fillRect(0, 0, w, h);
    for (let r = 86; r < 244; r += 2) {
      ctx.strokeStyle = r % 18 === 0 ? '#2b2e35' : r % 6 === 0 ? '#1b1d22' : '#0b0c0e';
      ctx.lineWidth = r % 18 === 0 ? 1.5 : 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#d93824';
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5ede0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f5ede0';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VINYLDECK', cx, cy - 28);
    ctx.font = '11px monospace';
    ctx.fillText('33 1/3 RPM • MASTER', cx, cy + 40);
    ctx.fillStyle = '#191a1d';
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  }, true);

  const vinylBump = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let r = 86; r < 244; r += 2) {
      ctx.strokeStyle = r % 4 === 0 ? '#b8b8b8' : '#4a4a4a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, false);

  const serverTex = makeCanvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#14181e';
    ctx.fillRect(0, 0, w, h);
    for (let y = 10; y < h - 10; y += 16) {
      ctx.fillStyle = '#222832';
      ctx.fillRect(8, y, w - 16, 11);
      ctx.fillStyle = y % 32 === 10 ? '#4be4ec' : '#ff9f43';
      ctx.fillRect(14, y + 3, 12, 4);
      ctx.fillStyle = '#38d3e8';
      ctx.fillRect(w - 28, y + 3, 14, 4);
    }
  }, true);

  return {
    cream: new THREE.MeshStandardMaterial({
      color: 0xebe3d3, roughness: 0.62, metalness: 0.04, bumpMap: plasterBump, bumpScale: 0.004,
    }),
    creamLight: new THREE.MeshStandardMaterial({
      color: 0xf6f0e4, roughness: 0.48, metalness: 0.04, bumpMap: plasterBump, bumpScale: 0.002,
    }),
    plinth: new THREE.MeshStandardMaterial({
      color: 0xcfc4b0, roughness: 0.72, metalness: 0.03, bumpMap: plasterBump, bumpScale: 0.005,
    }),
    graphite: new THREE.MeshStandardMaterial({
      color: 0x26292f, roughness: 0.42, metalness: 0.32,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x18212b, roughness: 0.07, metalness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.04,
      transparent: true, opacity: 0.56,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xb68952, roughness: 0.28, metalness: 0.88, bumpMap: brushedTex, bumpScale: 0.003,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0xd4dae1, roughness: 0.2, metalness: 0.92, bumpMap: brushedTex, bumpScale: 0.0025,
    }),
    vermilion: new THREE.MeshPhysicalMaterial({
      color: 0xd93824, roughness: 0.24, metalness: 0.12, clearcoat: 0.75, clearcoatRoughness: 0.14,
    }),
    ivory: new THREE.MeshPhysicalMaterial({
      color: 0xf7f1e3, roughness: 0.32, metalness: 0.02, clearcoat: 0.3, clearcoatRoughness: 0.2,
    }),
    vinyl: new THREE.MeshPhysicalMaterial({
      map: vinylTex, bumpMap: vinylBump, bumpScale: 0.008, roughness: 0.24, metalness: 0.16, clearcoat: 0.8,
    }),
    server: new THREE.MeshStandardMaterial({
      map: serverTex, emissive: 0x1e606e, emissiveMap: serverTex, emissiveIntensity: 0.85, roughness: 0.35,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xffcc7a, emissive: 0xff9a36, emissiveIntensity: 1.55, roughness: 0.25,
    }),
    cyanGlow: new THREE.MeshStandardMaterial({
      color: 0x73eef2, emissive: 0x29cbe0, emissiveIntensity: 1.4, roughness: 0.22,
    }),
  };
}

function makeSignMesh(title, sub, w = 0.74, h = 0.16) {
  const tex = makeCanvasTex(512, 112, (ctx, cw, ch) => {
    ctx.fillStyle = '#1b1e24';
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = '#b68952';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, cw - 10, ch - 10);
    ctx.fillStyle = '#d93824';
    ctx.fillRect(16, 18, 10, ch - 36);
    ctx.fillStyle = '#f6f0e4';
    ctx.font = 'bold 42px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 40, ch * 0.42);
    ctx.fillStyle = '#b68952';
    ctx.font = '600 18px monospace';
    ctx.fillText(sub, 42, ch * 0.77);
  }, true);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.28 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.022), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function addSteps(b, x, zFront, w, count = 3, hStep = 0.032, dStep = 0.075) {
  for (let i = 0; i < count; i++) {
    const h = (count - i) * hStep;
    b.rbox('plinth', w, h, dStep, x, h / 2, zFront + i * dStep + dStep / 2, 0.008);
  }
  const railZ = zFront + (count * dStep) / 2;
  const railH = count * hStep + 0.07;
  for (const sx of [-1, 1]) {
    const rx = x + sx * (w / 2 - 0.02);
    b.cyl('bronze', 0.009, 0.009, 0.09, 8, rx, count * hStep + 0.045, zFront + 0.02);
    b.cyl('bronze', 0.009, 0.009, 0.09, 8, rx, 0.045, zFront + count * dStep - 0.02);
    b.box('bronze', 0.016, 0.016, count * dStep + 0.03, rx, railH - 0.02, railZ, 0.34, 0, 0);
  }
}

function addDock(b, x, z, side = 1, w = 0.44) {
  // Loading dock platform + roll-up shutter + bumper pads + human-scale bollards
  b.rbox('plinth', w, 0.14, 0.26, x, 0.07, z + side * 0.13, 0.012);
  b.box('graphite', w * 0.8, 0.28, 0.04, x, 0.28, z, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    b.box('steel', w * 0.74, 0.038, 0.02, x, 0.19 + i * 0.056, z + side * 0.022);
  }
  b.box('bronze', w + 0.06, 0.035, 0.18, x, 0.46, z + side * 0.09);
  for (const bx of [-w * 0.36, w * 0.36]) {
    b.box('vermilion', 0.045, 0.06, 0.03, x + bx, 0.11, z + side * 0.26);
    b.cyl('vermilion', 0.016, 0.018, 0.095, 10, x + bx * 1.15, 0.0475, z + side * 0.31);
  }
}

function addRibbonWindows(b, y, h, zFront, spanW, mullions = 5, depth = 0.024) {
  const s = zFront < 0 ? -1 : 1;
  b.box('graphite', spanW, h, 0.01, 0, y, zFront + s * 0.005);
  b.box('glass', spanW, h, depth, 0, y, zFront + s * (0.022 + depth * 0.5));
  b.rbox('creamLight', spanW + 0.08, 0.034, depth + 0.044, 0, y + h / 2 + 0.018, zFront + s * 0.028, 0.01);
  b.rbox('creamLight', spanW + 0.08, 0.034, depth + 0.044, 0, y - h / 2 - 0.018, zFront + s * 0.028, 0.01);
  for (let i = 0; i < mullions; i++) {
    const mx = -spanW / 2 + (spanW / (mullions - 1)) * i;
    b.box('bronze', 0.024, h + 0.01, depth + 0.018, mx, y, zFront + s * 0.034);
  }
}

function addRailings(b, y, x0, x1, z0, z1, skipFrontCenter = 0) {
  const posts = (ax, az, bx, bz, n) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      b.cyl('bronze', 0.008, 0.008, 0.085, 6, px, y + 0.0425, pz);
    }
    const len = Math.hypot(bx - ax, bz - az);
    const ang = Math.atan2(bx - ax, bz - az);
    b.box('bronze', 0.014, 0.012, len, (ax + bx) / 2, y + 0.085, (az + bz) / 2, 0, ang, 0);
  };
  posts(x0, z0, x0, z1, 4);
  posts(x1, z0, x1, z1, 4);
  posts(x0, z0, x1, z0, 5);
  if (skipFrontCenter > 0) {
    posts(x0, z1, -skipFrontCenter, z1, 2);
    posts(skipFrontCenter, z1, x1, z1, 2);
  } else {
    posts(x0, z1, x1, z1, 5);
  }
}

function addPipeRun(b, pts, r = 0.022, mat = 'bronze') {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.15);
  b.addGeo(mat, new THREE.TubeGeometry(curve, 24, r, 8, false));
  for (const p of pts) {
    b.cyl('steel', r * 1.45, r * 1.45, 0.02, 10, p[0], p[1], p[2]);
  }
}

function makeKeycapGeo(w, h, d) {
  const g = new RoundedBoxGeometry(w, h, d, 3, 0.032);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = clamp01((y + h / 2) / h);
    const taper = 1 - t * 0.22;
    const dish = t > 0.85 ? -0.026 * Math.max(0, 1 - ((x / (w * 0.42)) ** 2 + (z / (d * 0.42)) ** 2)) : 0;
    pos.setXYZ(i, x * taper, y + dish, z * taper);
  }
  g.computeVertexNormals();
  return g;
}

function makeHelixSpringGeo(r = 0.105, h = 0.34, turns = 4.5, tube = 0.02) {
  const pts = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const a = f * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, f * h, Math.sin(a) * r));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, tube, 8, false);
}

// 0. CADENCE MECHANICAL WORKSHOP
function buildCadence(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.rbox('plinth', 2.52, 0.11, 2.02, 0, 0.055, 0, 0.02);
  b.rbox('cream', 2.32, 0.72, 1.78, 0, 0.47, 0, 0.03);
  b.rbox('creamLight', 2.4, 0.08, 1.86, 0, 0.84, 0, 0.02);
  b.rbox('graphite', 2.08, 0.08, 1.5, 0, 0.88, 0, 0.015);
  addRibbonWindows(b, 0.52, 0.22, 0.89, 1.38, 6);
  addRibbonWindows(b, 0.52, 0.22, -0.89, 1.72, 6);
  // Entrance portal & steps
  b.box('glass', 0.32, 0.36, 0.05, 0.76, 0.29, 0.88);
  b.box('warmGlow', 0.24, 0.3, 0.02, 0.76, 0.27, 0.855);
  b.box('bronze', 0.44, 0.035, 0.24, 0.76, 0.5, 0.99);
  addSteps(b, 0.76, 0.89, 0.42, 3);
  addDock(b, -0.76, 0.89, 1, 0.46);
  addPipeRun(b, [[-1.18, 0.22, -0.5], [-1.22, 0.52, -0.5], [-1.18, 0.8, -0.25]], 0.024);
  addRailings(b, 0.88, -1.12, 1.12, -0.85, 0.85);
  b.flush(group);

  const sign = makeSignMesh('CADENCE', 'KEYWORKS • NO. 01', 0.7, 0.14);
  sign.position.set(-0.08, 0.72, 0.915);
  group.add(sign);

  // Side flywheel
  const flywheel = makeMesh([
    [new THREE.CylinderGeometry(0.18, 0.18, 0.045, 20), 0, 0, 0, 0, 0, Math.PI / 2],
    [new THREE.TorusGeometry(0.16, 0.024, 8, 20), 0.015, 0, 0, 0, Math.PI / 2, 0],
    [new THREE.BoxGeometry(0.05, 0.32, 0.035), 0.01, 0, 0],
    [new THREE.BoxGeometry(0.05, 0.035, 0.32), 0.01, 0, 0],
  ], mats.bronze);
  flywheel.position.set(-1.19, 0.56, 0.22);
  group.add(flywheel);

  // Sliding roof switch deck cowls + exposed PCB glow
  const pcbGlow = makeMesh([[new THREE.BoxGeometry(1.88, 0.025, 0.72)]], mats.warmGlow);
  pcbGlow.position.set(0, 0.915, 0.02);
  group.add(pcbGlow);

  const cowlL = makeMesh([
    [new RoundedBoxGeometry(0.96, 0.06, 1.38, 2, 0.015), 0, 0, 0],
    [new THREE.BoxGeometry(0.84, 0.03, 0.12), 0, 0.035, 0.56],
  ], mats.steel);
  cowlL.position.set(-0.5, 0.94, 0);
  const cowlR = cowlL.clone();
  cowlR.position.set(0.5, 0.94, 0);
  group.add(cowlL, cowlR);

  // Three giant mechanical keys + rising helical brass springs
  const keySpecs = [
    { x: -0.66, w: 0.48, d: 0.48, h: 0.24, mat: mats.vermilion, phase: 0.0 },
    { x: 0.0, w: 0.66, d: 0.52, h: 0.26, mat: mats.ivory, phase: 1.7 },
    { x: 0.66, w: 0.48, d: 0.48, h: 0.24, mat: mats.ivory, phase: 3.4 },
  ];
  const springGeo = makeHelixSpringGeo(0.11, 0.36, 4.5, 0.022);
  const keys = keySpecs.map((k) => {
    const spring = new THREE.Mesh(springGeo, mats.bronze);
    spring.castShadow = true;
    spring.position.set(k.x, 0.93, 0.02);
    group.add(spring);

    const capGroup = new THREE.Group();
    const cap = makeMesh([
      [makeKeycapGeo(k.w, k.h, k.d), 0, k.h / 2 + 0.04, 0],
    ], k.mat);
    const stem = makeMesh([
      [new THREE.CylinderGeometry(0.055, 0.065, 0.16, 12), 0, -0.02, 0],
      [new THREE.BoxGeometry(0.022, 0.09, 0.075), 0, -0.07, 0],
    ], mats.steel);
    capGroup.add(cap, stem);
    capGroup.position.set(k.x, 1.29, 0.02);
    group.add(capGroup);
    return { spring, capGroup, phase: k.phase };
  });

  const animate = (t, open) => {
    const e = ease(open);
    flywheel.rotation.x = t * 2.4;
    cowlL.position.x = -0.5 - e * 0.25;
    cowlR.position.x = 0.5 + e * 0.25;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const stroke = Math.pow(Math.max(0, Math.sin(t * 2.6 + k.phase)), 8) * 0.11 * (1 - e * 0.6);
      const lift = e * (0.28 + i * 0.04);
      const topY = 1.29 - stroke + lift;
      k.capGroup.position.y = topY;
      k.spring.scale.y = Math.max(0.45, (topY - 0.93) / 0.36);
      k.spring.rotation.y = e * 0.8 + t * 0.25;
    }
  };

  return { group, animate, height: 1.59 };
}

// 1. VINYLDECK RECORD PLANT
function buildVinylDeck(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.cyl('plinth', 1.18, 1.22, 0.1, 36, 0, 0.05, 0);
  b.cyl('cream', 1.06, 1.08, 1.02, 36, 0, 0.61, 0);
  b.cyl('glass', 1.07, 1.07, 0.24, 32, 0, 0.76, 0);
  b.cyl('creamLight', 1.12, 1.1, 0.09, 36, 0, 1.165, 0);
  b.cyl('graphite', 1.0, 1.0, 0.08, 32, 0, 1.21, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    if (Math.sin(a) > 0.88) continue;
    b.rbox('creamLight', 0.09, 1.04, 0.14, Math.sin(a) * 1.06, 0.62, Math.cos(a) * 1.06, 0.015, 0, a, 0);
  }
  // Front portico + steps + rear-left dock
  b.rbox('cream', 0.64, 0.56, 0.32, 0, 0.38, 0.98, 0.02);
  b.box('glass', 0.34, 0.34, 0.05, 0, 0.28, 1.13);
  b.box('warmGlow', 0.26, 0.28, 0.02, 0, 0.27, 1.095);
  b.box('bronze', 0.52, 0.035, 0.24, 0, 0.54, 1.18);
  addSteps(b, 0, 1.08, 0.48, 3, 0.032, 0.065);
  addDock(b, -0.54, -0.9, -1, 0.4);
  b.torus('bronze', 1.08, 0.012, 8, 36, 0, 1.29, 0, Math.PI / 2, 0, 0);
  b.flush(group);

  const sign = makeSignMesh('VINYLDECK', 'PRESSING PLANT', 0.68, 0.13);
  sign.position.set(0, 0.92, 1.09);
  group.add(sign);

  // Inner hidden stamper chamber pistons + copper ring
  const chamberRing = makeMesh([
    [new THREE.TorusGeometry(0.62, 0.035, 10, 28), 0, 0, 0, Math.PI / 2, 0, 0],
  ], mats.warmGlow);
  chamberRing.position.set(0, 1.19, 0);
  group.add(chamberRing);

  const pistons = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = makeMesh([[new THREE.CylinderGeometry(0.055, 0.065, 0.26, 12)]], mats.bronze);
    p.position.set(Math.cos(a) * 0.52, 1.16, Math.sin(a) * 0.52);
    group.add(p);
    pistons.push(p);
  }

  // Hydraulic spindle column + giant vinyl record roof
  const spindleLift = makeMesh([[new THREE.CylinderGeometry(0.08, 0.11, 0.52, 16)]], mats.steel);
  spindleLift.position.set(0, 1.16, 0);
  group.add(spindleLift);

  const recordGroup = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.055, 48), mats.vinyl);
  disc.castShadow = true;
  disc.receiveShadow = true;
  const puck = makeMesh([
    [new THREE.CylinderGeometry(0.09, 0.11, 0.09, 20), 0, 0.06, 0],
    [new THREE.CylinderGeometry(0.022, 0.022, 0.14, 12), 0, 0.11, 0],
  ], mats.steel);
  recordGroup.add(disc, puck);
  recordGroup.position.set(0, 1.27, 0);
  group.add(recordGroup);

  // Articulated S-shaped tonearm & vermilion headshell
  const armBase = makeMesh([
    [new THREE.CylinderGeometry(0.14, 0.16, 0.14, 16), 0, 0.07, 0],
    [new THREE.BoxGeometry(0.12, 0.14, 0.12), 0, 0.16, 0],
  ], mats.bronze);
  armBase.position.set(0.84, 1.22, -0.58);
  group.add(armBase);

  const armPivot = new THREE.Group();
  armPivot.position.set(0.84, 1.4, -0.58);
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.14),
    new THREE.Vector3(0, 0, 0.12),
    new THREE.Vector3(-0.18, 0, 0.44),
    new THREE.Vector3(-0.4, -0.04, 0.72),
  ]);
  const armSteel = makeMesh([
    [new THREE.TubeGeometry(armCurve, 24, 0.02, 8, false)],
    [new THREE.CylinderGeometry(0.055, 0.055, 0.11, 14), 0, 0, -0.16, Math.PI / 2, 0, 0],
  ], mats.steel);
  const headshell = makeMesh([
    [new THREE.BoxGeometry(0.08, 0.045, 0.15), -0.43, -0.045, 0.77, 0, -0.48, 0],
    [new THREE.ConeGeometry(0.015, 0.055, 8), -0.46, -0.085, 0.81, Math.PI, 0, 0],
  ], mats.vermilion);
  armPivot.add(armSteel, headshell);
  group.add(armPivot);

  const animate = (t, open) => {
    const e = ease(open);
    recordGroup.rotation.y = -t * 1.15;
    recordGroup.position.y = 1.27 + e * 0.36;
    spindleLift.position.y = 1.12 + e * 0.28;
    armPivot.rotation.y = -0.06 * Math.sin(t * 0.5) * (1 - e) - e * 0.62;
    armPivot.rotation.x = -e * 0.22;
    for (let i = 0; i < pistons.length; i++) {
      pistons[i].position.y = 1.12 + e * (0.14 + 0.07 * Math.sin(t * 4.5 + i * 0.9));
    }
  };

  return { group, animate, height: 1.46 };
}

// 2. KINEMA GRAND CINEMA
function buildKinema(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.rbox('plinth', 2.42, 0.1, 2.16, 0, 0.05, 0, 0.02);
  // Art Deco symmetrical setback wings + central tower
  b.rbox('cream', 2.26, 0.84, 1.82, 0, 0.52, -0.04, 0.025);
  b.rbox('cream', 1.48, 0.48, 1.46, 0, 1.16, -0.06, 0.025);
  b.rbox('creamLight', 1.58, 0.08, 1.54, 0, 1.38, -0.06, 0.02);
  // Fluted Art Deco vertical pilasters
  for (const px of [-0.94, -0.62, 0.62, 0.94]) {
    b.rbox('creamLight', 0.1, 0.92, 0.1, px, 0.56, 0.87, 0.015);
    b.box('bronze', 0.04, 0.86, 0.03, px, 0.56, 0.925);
  }
  addRibbonWindows(b, 0.94, 0.16, 0.66, 1.18, 5);
  // Illuminated projecting Art Deco marquee
  b.rbox('graphite', 1.02, 0.18, 0.42, 0, 0.56, 1.06, 0.02);
  b.box('bronze', 1.08, 0.03, 0.46, 0, 0.65, 1.06);
  b.box('warmGlow', 0.96, 0.03, 0.36, 0, 0.46, 1.06);
  b.box('glass', 0.56, 0.34, 0.05, 0, 0.27, 0.87);
  b.box('warmGlow', 0.46, 0.28, 0.02, 0, 0.26, 0.845);
  b.box('vermilion', 0.48, 0.018, 0.36, 0, 0.105, 1.03);
  addSteps(b, 0, 0.9, 0.54, 3);
  addDock(b, 0.86, -0.95, -1, 0.42);
  addRailings(b, 0.94, -1.1, -0.76, -0.92, 0.84);
  addRailings(b, 0.94, 0.76, 1.1, -0.92, 0.84);
  b.flush(group);

  const sign = makeSignMesh('KINEMA', 'GRAND PALACE', 0.86, 0.14);
  sign.position.set(0, 0.56, 1.275);
  group.add(sign);

  // Sliding roof projection cowls
  const cowlL = makeMesh([
    [new RoundedBoxGeometry(0.68, 0.16, 1.16, 2, 0.02), 0, 0, 0],
    [new THREE.BoxGeometry(0.56, 0.08, 0.96), 0, 0.1, 0],
  ], mats.creamLight);
  cowlL.position.set(-0.36, 1.44, -0.06);
  const cowlR = cowlL.clone();
  cowlR.position.set(0.36, 1.44, -0.06);
  group.add(cowlL, cowlR);

  // Projector housing + lens + carbon-arc glow core
  const arcCore = makeMesh([[new THREE.BoxGeometry(0.34, 0.2, 0.34)]], mats.warmGlow);
  arcCore.position.set(0, 1.48, 0.16);
  group.add(arcCore);

  const lensRig = new THREE.Group();
  const lens = makeMesh([
    [new THREE.CylinderGeometry(0.11, 0.13, 0.26, 18), 0, 0, 0, Math.PI / 2, 0, 0],
    [new THREE.TorusGeometry(0.11, 0.018, 8, 18), 0, 0, 0.13],
  ], mats.bronze);
  const glassEye = makeMesh([[new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), 0, 0, 0.125, Math.PI / 2, 0, 0]], mats.cyanGlow);
  lensRig.add(lens, glassEye);
  lensRig.position.set(0, 1.56, 0.44);
  group.add(lensRig);

  // Giant spoked turning film reels + celluloid loop
  const reelGantry = new THREE.Group();
  reelGantry.position.set(0, 1.62, -0.04);
  reelGantry.rotation.x = -0.22;
  const cradle = makeMesh([
    [new THREE.BoxGeometry(1.18, 0.12, 0.18), 0, -0.22, 0],
    [new THREE.CylinderGeometry(0.045, 0.055, 0.34, 10), -0.46, -0.06, 0],
    [new THREE.CylinderGeometry(0.045, 0.055, 0.34, 10), 0.46, -0.06, 0],
  ], mats.bronze);
  const filmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 0.34, 0),
    new THREE.Vector3(-0.14, 0.1, 0.14),
    new THREE.Vector3(0.14, 0.1, 0.14),
    new THREE.Vector3(0.46, 0.34, 0),
  ]);
  const filmStrip = makeMesh([[new THREE.TubeGeometry(filmCurve, 24, 0.016, 6, false)]], mats.graphite);
  reelGantry.add(cradle, filmStrip);

  const makeReel = (x) => {
    const g = new THREE.Group();
    const parts = [
      [new THREE.TorusGeometry(0.41, 0.025, 8, 28), 0, 0, 0.05],
      [new THREE.TorusGeometry(0.41, 0.025, 8, 28), 0, 0, -0.05],
      [new THREE.CylinderGeometry(0.14, 0.14, 0.11, 16), 0, 0, 0, Math.PI / 2, 0, 0],
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      parts.push([new THREE.BoxGeometry(0.045, 0.78, 0.02), 0, 0, 0.05, 0, 0, a]);
      parts.push([new THREE.BoxGeometry(0.045, 0.78, 0.02), 0, 0, -0.05, 0, 0, a]);
    }
    const steelMesh = makeMesh(parts, mats.steel);
    const hub = makeMesh([[new THREE.CylinderGeometry(0.08, 0.08, 0.14, 14), 0, 0, 0, Math.PI / 2, 0, 0]], mats.vermilion);
    g.add(steelMesh, hub);
    g.position.set(x, 0.08, 0);
    return g;
  };
  const reelL = makeReel(-0.46);
  const reelR = makeReel(0.46);
  reelGantry.add(reelL, reelR);
  group.add(reelGantry);

  const animate = (t, open) => {
    const e = ease(open);
    reelL.rotation.z = -t * 1.4;
    reelR.rotation.z = -t * 1.4;
    cowlL.position.x = -0.36 - e * 0.28;
    cowlR.position.x = 0.36 + e * 0.28;
    reelGantry.position.y = 1.62 + e * 0.28;
    lensRig.position.z = 0.44 + e * 0.18;
  };

  return { group, animate, height: 2.13 };
}

// 3. VOXA BROADCAST TOWER
function buildVoxa(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.rbox('plinth', 2.16, 0.1, 1.98, 0, 0.05, 0, 0.02);
  b.rbox('cream', 1.94, 0.82, 1.72, 0, 0.51, 0, 0.03);
  b.rbox('creamLight', 2.04, 0.08, 1.82, 0, 0.94, 0, 0.02);
  addRibbonWindows(b, 0.58, 0.26, 0.86, 1.48, 6);
  b.box('warmGlow', 1.32, 0.16, 0.04, 0, 0.56, 0.82);
  b.box('glass', 0.34, 0.34, 0.05, 0, 0.26, 0.86);
  b.box('bronze', 0.48, 0.035, 0.24, 0, 0.46, 0.97);
  addSteps(b, 0, 0.87, 0.46, 3);
  addDock(b, -0.72, -0.86, -1, 0.42);
  addRailings(b, 0.98, -0.96, 0.96, -0.85, 0.85);
  // Shock-mount U-yoke cradle
  b.rbox('bronze', 0.92, 0.08, 0.32, 0, 1.04, 0, 0.02);
  b.rbox('bronze', 0.08, 0.64, 0.22, -0.44, 1.38, 0, 0.02);
  b.rbox('bronze', 0.08, 0.64, 0.22, 0.44, 1.38, 0, 0.02);
  b.cyl('vermilion', 0.045, 0.045, 0.14, 12, -0.37, 1.62, 0, 0, 0, Math.PI / 2);
  b.cyl('vermilion', 0.045, 0.045, 0.14, 12, 0.37, 1.62, 0, 0, 0, Math.PI / 2);
  b.flush(group);

  const sign = makeSignMesh('VOXA', 'BROADCAST • FM', 0.64, 0.13);
  sign.position.set(0, 0.83, 0.89);
  group.add(sign);

  // Inner golden ribbon transducer + vacuum tube core
  const coreGroup = new THREE.Group();
  const coreFrame = makeMesh([
    [new THREE.CylinderGeometry(0.18, 0.18, 0.46, 16), 0, 1.64, 0],
    [new THREE.TorusGeometry(0.24, 0.022, 8, 24), 0, 1.64, 0, Math.PI / 2, 0, 0],
  ], mats.bronze);
  const coreGlow = makeMesh([
    [new THREE.BoxGeometry(0.06, 0.38, 0.04), 0, 1.64, 0],
    [new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12), -0.1, 1.56, 0.06],
    [new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12), 0.1, 1.56, 0.06],
  ], mats.warmGlow);
  coreGroup.add(coreFrame, coreGlow);
  group.add(coreGroup);

  // Split-able steel mesh microphone grille halves
  const buildHalfGrille = (side) => {
    const g = new THREE.Group();
    const parts = [];
    const domeGeo = new THREE.SphereGeometry(0.34, 24, 16, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 0, Math.PI);
    parts.push([domeGeo, 0, 1.68, 0, 0, 0, 0, 1, 1.38, 1]);
    for (let i = -2; i <= 2; i++) {
      parts.push([new THREE.BoxGeometry(0.025, 0.028, 0.66), side * 0.12, 1.68 + i * 0.12, 0]);
    }
    const mesh = makeMesh(parts, mats.steel);
    const band = makeMesh([
      [new THREE.CylinderGeometry(0.355, 0.355, 0.06, 20, 1, false, side > 0 ? 0 : Math.PI, Math.PI), 0, 1.64, 0],
    ], mats.graphite);
    g.add(mesh, band);
    return g;
  };
  const grilleL = buildHalfGrille(-1);
  const grilleR = buildHalfGrille(1);
  group.add(grilleL, grilleR);

  // Animated broadcast aerial mast + rotating dipoles + beacon
  const aerialGroup = new THREE.Group();
  aerialGroup.position.set(0, 2.08, 0);
  const mast = makeMesh([
    [new THREE.CylinderGeometry(0.024, 0.05, 0.52, 12), 0, 0.26, 0],
    [new THREE.TorusGeometry(0.14, 0.012, 6, 18), 0, 0.22, 0, Math.PI / 2, 0, 0],
  ], mats.steel);
  const dipoleRotor = makeMesh([
    [new THREE.BoxGeometry(0.56, 0.02, 0.02), 0, 0.38, 0],
    [new THREE.BoxGeometry(0.02, 0.02, 0.44), 0, 0.44, 0],
    [new THREE.SphereGeometry(0.032, 10, 10), 0.28, 0.38, 0],
    [new THREE.SphereGeometry(0.032, 10, 10), -0.28, 0.38, 0],
  ], mats.bronze);
  const beacon = makeMesh([[new THREE.SphereGeometry(0.055, 14, 14), 0, 0.54, 0]], mats.vermilion);
  aerialGroup.add(mast, dipoleRotor, beacon);
  group.add(aerialGroup);

  const animate = (t, open) => {
    const e = ease(open);
    const pulse = Math.sin(t * 2.5) * 0.008;
    grilleL.position.x = -e * 0.32;
    grilleR.position.x = e * 0.32;
    grilleL.rotation.z = e * 0.16;
    grilleR.rotation.z = -e * 0.16;
    coreGroup.position.y = e * 0.12 + pulse;
    aerialGroup.position.y = 2.08 + e * 0.26;
    dipoleRotor.rotation.y = t * 1.6;
    beacon.scale.setScalar(1 + 0.14 * Math.sin(t * 4.2));
  };

  return { group, animate, height: 2.68 };
}

// 4. SKETCHSQL DATA FOUNDRY
function buildSketchSQL(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.rbox('plinth', 2.46, 0.1, 2.24, 0, 0.05, 0, 0.02);
  b.rbox('cream', 2.24, 0.74, 1.94, 0, 0.47, 0, 0.025);
  b.rbox('creamLight', 2.34, 0.07, 2.04, 0, 0.84, 0, 0.02);
  addRibbonWindows(b, 0.52, 0.24, 0.97, 1.24, 5);
  b.box('server', 1.16, 0.18, 0.008, 0, 0.52, 0.986);
  b.box('glass', 0.36, 0.34, 0.05, 0.8, 0.27, 0.97);
  b.box('bronze', 0.48, 0.035, 0.22, 0.8, 0.46, 1.07);
  addSteps(b, 0.8, 0.98, 0.44, 3);
  addDock(b, -0.76, 0.98, 1, 0.44);
  // 4 corner linked server monoliths + bronze conduit bridges
  const corners = [[-0.84, -0.72], [0.84, -0.72], [-0.84, 0.72], [0.84, 0.72]];
  for (const [cx, cz] of corners) {
    b.rbox('graphite', 0.32, 0.82, 0.32, cx, 1.28, cz, 0.02);
    b.box('server', 0.24, 0.68, 0.33, cx, 1.28, cz);
    b.box('server', 0.33, 0.68, 0.24, cx, 1.28, cz);
    b.rbox('creamLight', 0.36, 0.06, 0.36, cx, 1.71, cz, 0.015);
    addPipeRun(b, [[cx * 0.78, 1.02, cz * 0.78], [cx * 0.44, 0.94, cz * 0.44], [cx * 0.2, 0.9, cz * 0.2]], 0.02, 'bronze');
  }
  b.cyl('bronze', 0.14, 0.16, 0.96, 18, 0, 1.35, 0);
  b.flush(group);

  const sign = makeSignMesh('SKETCHSQL', 'RELATIONAL ENGINE', 0.72, 0.13);
  sign.position.set(-0.08, 0.74, 0.986);
  group.add(sign);

  // Optical laser core inside platter spindle
  const laserCore = makeMesh([[new THREE.CylinderGeometry(0.11, 0.11, 0.88, 16)]], mats.cyanGlow);
  laserCore.position.set(0, 1.38, 0);
  group.add(laserCore);

  // Instanced 5 silver data platters + 5 cyan optical spacer rings
  const platterGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.028, 36);
  const ringGeo = new THREE.TorusGeometry(0.22, 0.016, 6, 20);
  ringGeo.rotateX(Math.PI / 2);
  const platters = new THREE.InstancedMesh(platterGeo, mats.steel, 5);
  const rings = new THREE.InstancedMesh(ringGeo, mats.cyanGlow, 5);
  platters.castShadow = true;
  platters.receiveShadow = true;
  group.add(platters, rings);

  // Twin articulated read/write actuator arms
  const makeActuator = (x, mirror) => {
    const g = new THREE.Group();
    g.position.set(x, 1.3, 0.48);
    const arm = makeMesh([
      [new THREE.CylinderGeometry(0.08, 0.09, 0.58, 14), 0, 0, 0],
      [new THREE.BoxGeometry(0.36, 0.035, 0.07), -mirror * 0.18, 0.14, -0.1, 0, mirror * 0.3, 0],
      [new THREE.BoxGeometry(0.36, 0.035, 0.07), -mirror * 0.18, -0.02, -0.1, 0, mirror * 0.3, 0],
    ], mats.bronze);
    const tip = makeMesh([[new THREE.BoxGeometry(0.08, 0.04, 0.05), -mirror * 0.35, 0.14, -0.16]], mats.vermilion);
    g.add(arm, tip);
    return g;
  };
  const armL = makeActuator(-0.62, -1);
  const armR = makeActuator(0.62, 1);
  group.add(armL, armR);

  // Instanced corner server lift caps
  const capGeo = new RoundedBoxGeometry(0.28, 0.1, 0.28, 2, 0.015);
  const caps = new THREE.InstancedMesh(capGeo, mats.vermilion, 4);
  caps.castShadow = true;
  group.add(caps);

  const animate = (t, open) => {
    const e = ease(open);
    const step = 0.135 + e * 0.09;
    for (let i = 0; i < 5; i++) {
      const py = 0.98 + i * step;
      _dummy.position.set(0, py, 0);
      _dummy.rotation.set(0, t * (1.2 + i * 0.22), 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      platters.setMatrixAt(i, _dummy.matrix);
      _dummy.position.set(0, py - 0.03, 0);
      _dummy.updateMatrix();
      rings.setMatrixAt(i, _dummy.matrix);
    }
    platters.instanceMatrix.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true;

    const seek = 0.22 * Math.sin(t * 3.1) + 0.08 * Math.sin(t * 7.4);
    armL.rotation.y = seek - e * 0.42;
    armR.rotation.y = -seek + e * 0.42;
    armL.position.y = 1.3 + e * 0.18;
    armR.position.y = 1.3 + e * 0.18;

    laserCore.position.y = 1.38 + e * 0.22;
    laserCore.scale.y = 1 + e * 0.45;

    for (let i = 0; i < 4; i++) {
      const [cx, cz] = corners[i];
      _dummy.position.set(cx, 1.77 + e * 0.18, cz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      caps.setMatrixAt(i, _dummy.matrix);
    }
    caps.instanceMatrix.needsUpdate = true;
  };

  return { group, animate, height: 1.82 };
}

// 5. SARV BIO LABS
function buildSarvBio(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.rbox('plinth', 2.52, 0.1, 2.2, 0, 0.05, 0, 0.06);
  // Sleek clinical horizontal slabs + sweeping glass curtain wall
  b.rbox('creamLight', 2.34, 0.14, 1.94, 0, 0.17, 0, 0.04);
  b.rbox('glass', 2.22, 0.56, 1.82, 0, 0.52, 0, 0.04);
  b.box('cyanGlow', 1.76, 0.18, 1.36, 0, 0.42, 0);
  b.rbox('creamLight', 2.36, 0.12, 1.96, 0, 0.86, 0, 0.04);
  for (let i = -3; i <= 3; i++) {
    b.box('steel', 0.025, 0.58, 1.88, i * 0.31, 0.52, 0);
  }
  // Front cleanroom vestibule + steps + side cryo dock
  b.rbox('cream', 0.58, 0.52, 0.32, -0.58, 0.36, 0.96, 0.02);
  b.box('glass', 0.34, 0.32, 0.05, -0.58, 0.28, 1.11);
  addSteps(b, -0.58, 1.05, 0.44, 3, 0.03, 0.06);
  addDock(b, 0.66, 0.96, 1, 0.44);
  // Flanking bioreactor tanks on roof
  for (const tx of [-0.74, 0.74]) {
    b.cyl('steel', 0.22, 0.22, 0.56, 20, tx, 1.2, -0.14);
    b.cyl('cyanGlow', 0.226, 0.226, 0.14, 20, tx, 1.18, -0.14);
    b.addGeo('steel', new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), tx, 1.48, -0.14);
    b.cyl('bronze', 0.24, 0.24, 0.035, 20, tx, 1.47, -0.14);
    b.cyl('vermilion', 0.04, 0.04, 0.08, 10, tx, 1.71, -0.14);
  }
  // Overhead silver manifold piping
  addPipeRun(b, [[-0.74, 1.62, -0.14], [-0.74, 1.78, -0.14], [0.74, 1.78, -0.14], [0.74, 1.62, -0.14]], 0.028, 'steel');
  addPipeRun(b, [[-0.74, 1.14, 0.08], [-0.4, 1.14, 0.38], [0, 1.08, 0.52]], 0.02, 'bronze');
  addRailings(b, 0.92, -1.1, 1.1, -0.9, 0.9);
  b.flush(group);

  const sign = makeSignMesh('SARV BIO', 'SYNTHESIS LABS', 0.66, 0.13);
  sign.position.set(0.22, 0.86, 1.0);
  group.add(sign);

  // Sliding glass skylight wings
  const skyL = makeMesh([
    [new RoundedBoxGeometry(0.76, 0.05, 1.18, 2, 0.015), 0, 0, 0],
  ], mats.glass);
  skyL.position.set(-0.38, 0.94, 0.1);
  const skyR = skyL.clone();
  skyR.position.set(0.38, 0.94, 0.1);
  group.add(skyL, skyR);

  // Central hero bioreactor column (lifts on open)
  const heroTank = new THREE.Group();
  const tankSteel = makeMesh([
    [new THREE.CylinderGeometry(0.31, 0.31, 0.64, 24), 0, 1.24, -0.1],
    [new THREE.SphereGeometry(0.31, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.56, -0.1],
    [new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), 0, 1.88, -0.1],
  ], mats.steel);
  const tankFluid = makeMesh([
    [new THREE.CylinderGeometry(0.316, 0.316, 0.22, 24), 0, 1.24, -0.1],
    [new THREE.TorusGeometry(0.09, 0.018, 8, 16), 0, 1.88, -0.1, Math.PI / 2, 0, 0],
  ], mats.cyanGlow);
  const tankValve = makeMesh([
    [new THREE.TorusGeometry(0.08, 0.018, 8, 16), 0, 1.94, -0.1, Math.PI / 2, 0, 0],
  ], mats.vermilion);
  heroTank.add(tankSteel, tankFluid, tankValve);
  group.add(heroTank);

  // Centrifuge carousel at front deck
  const centrifuge = new THREE.Group();
  centrifuge.position.set(0, 0.98, 0.54);
  const rotor = makeMesh([
    [new THREE.CylinderGeometry(0.24, 0.26, 0.06, 18), 0, 0, 0],
    [new THREE.CylinderGeometry(0.05, 0.06, 0.12, 12), 0, 0.06, 0],
  ], mats.bronze);
  const vialParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    vialParts.push([new THREE.CylinderGeometry(0.028, 0.028, 0.12, 8), Math.cos(a) * 0.17, 0.04, Math.sin(a) * 0.17, Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]);
  }
  const vials = makeMesh(vialParts, mats.cyanGlow);
  centrifuge.add(rotor, vials);
  group.add(centrifuge);

  const animate = (t, open) => {
    const e = ease(open);
    centrifuge.rotation.y = t * 4.4;
    skyL.position.x = -0.38 - e * 0.28;
    skyR.position.x = 0.38 + e * 0.28;
    heroTank.position.y = e * 0.32;
  };

  return { group, animate, height: 1.96 };
}

// 6. WATERR AI COMMUNICATIONS LABORATORY
function buildWaterrAI(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  b.rbox('plinth', 2.4, 0.1, 2.16, 0, 0.05, 0, 0.03);
  b.rbox('cream', 2.16, 0.78, 1.9, 0, 0.49, 0, 0.04);
  b.cyl('creamLight', 0.92, 0.98, 0.14, 8, 0, 0.95, 0, 0, Math.PI / 8, 0);
  addRibbonWindows(b, 0.54, 0.24, 0.95, 1.44, 5);
  b.box('glass', 0.34, 0.34, 0.05, -0.74, 0.26, 0.95);
  b.box('warmGlow', 0.26, 0.28, 0.02, -0.74, 0.25, 0.925);
  addSteps(b, -0.74, 0.96, 0.44, 3);
  addDock(b, 0.7, 0.95, 1, 0.44);
  addRailings(b, 0.88, -1.02, 1.02, -0.9, 0.9);
  b.flush(group);

  const sign = makeSignMesh('WATERR AI', 'COMMS ARRAY • 07', 0.72, 0.13);
  sign.position.set(0.14, 0.78, 0.975);
  group.add(sign);

  // Sliding octagonal hatch doors + glowing transceiver core
  const hatchL = makeMesh([[new RoundedBoxGeometry(0.6, 0.06, 1.06, 2, 0.015)]], mats.graphite);
  hatchL.position.set(-0.31, 1.02, 0);
  const hatchR = hatchL.clone();
  hatchR.position.set(0.31, 1.02, 0);
  const coreGlow = makeMesh([[new THREE.CylinderGeometry(0.28, 0.32, 0.18, 16)]], mats.cyanGlow);
  coreGlow.position.set(0, 0.98, 0);
  group.add(hatchL, hatchR, coreGlow);

  // Azimuth / elevation tracking parabolic dish
  const dishPedestal = new THREE.Group();
  dishPedestal.position.set(0, 1.05, -0.06);
  const azBase = makeMesh([
    [new THREE.CylinderGeometry(0.24, 0.32, 0.24, 16), 0, 0.12, 0],
    [new THREE.BoxGeometry(0.34, 0.32, 0.16), 0, 0.34, 0],
  ], mats.bronze);
  dishPedestal.add(azBase);

  const dishElev = new THREE.Group();
  dishElev.position.set(0, 0.44, 0);
  const dishPts = [];
  for (let i = 0; i <= 10; i++) {
    const r = (i / 10) * 0.62;
    dishPts.push(new THREE.Vector2(r, 0.28 * r * r));
  }
  const dishGeo = new THREE.LatheGeometry(dishPts, 32);
  const dishMesh = makeMesh([
    [dishGeo, 0, 0, 0],
    [new THREE.TorusGeometry(0.62, 0.022, 8, 32), 0, 0.11, 0, Math.PI / 2, 0, 0],
  ], mats.creamLight);
  const trussParts = [
    [new THREE.CylinderGeometry(0.22, 0.24, 0.1, 16), 0, -0.05, 0],
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    trussParts.push([new THREE.CylinderGeometry(0.014, 0.016, 0.62, 8), Math.cos(a) * 0.24, 0.32, Math.sin(a) * 0.24, -Math.sin(a) * 0.48, 0, Math.cos(a) * 0.48]);
  }
  const feedStruts = makeMesh(trussParts, mats.steel);
  const feedHorn = makeMesh([
    [new THREE.ConeGeometry(0.08, 0.16, 14), 0, 0.56, 0, Math.PI, 0, 0],
    [new THREE.SphereGeometry(0.045, 12, 12), 0, 0.64, 0],
  ], mats.vermilion);
  dishElev.add(dishMesh, feedStruts, feedHorn);
  dishPedestal.add(dishElev);
  group.add(dishPedestal);

  // Flanking phased-array telemetry wings + lidar radar bar
  const makeArrayWing = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.86, 1.18, 0.26);
    const panel = makeMesh([
      [new RoundedBoxGeometry(0.32, 0.42, 0.06, 2, 0.012), 0, 0, 0],
      [new THREE.BoxGeometry(0.26, 0.34, 0.075), 0, 0, 0.008],
    ], mats.graphite);
    const frame = makeMesh([[new THREE.BoxGeometry(0.36, 0.04, 0.1), 0, -0.22, 0]], mats.bronze);
    g.add(panel, frame);
    return g;
  };
  const wingL = makeArrayWing(-1);
  const wingR = makeArrayWing(1);
  group.add(wingL, wingR);

  const lidarBar = makeMesh([
    [new THREE.CylinderGeometry(0.03, 0.04, 0.34, 10), 0, 0.17, 0],
    [new THREE.BoxGeometry(0.38, 0.055, 0.07), 0, 0.35, 0],
  ], mats.steel);
  lidarBar.position.set(-0.78, 0.9, -0.64);
  group.add(lidarBar);

  const animate = (t, open) => {
    const e = ease(open);
    dishPedestal.rotation.y = Math.sin(t * 0.55) * 0.42 * (1 - e * 0.5);
    dishPedestal.position.y = 1.05 + e * 0.28;
    dishElev.rotation.x = 0.62 + 0.14 * Math.sin(t * 0.9) - e * 0.42;
    hatchL.position.x = -0.31 - e * 0.25;
    hatchR.position.x = 0.31 + e * 0.25;
    wingL.rotation.set(-0.32, 0.38 + e * 0.4, e * 0.25);
    wingR.rotation.set(-0.32, -0.38 - e * 0.4, -e * 0.25);
    lidarBar.rotation.y = t * 2.8;
  };

  return { group, animate, height: 2.31 };
}

// 7. CENTRAL ENGINEERING OFFICE (RK MONOLITH)
function buildRKMonolith(mats) {
  const group = new THREE.Group();
  const b = createBatcher(mats);
  // Monumental civic plaza + wide steps
  b.rbox('plinth', 2.62, 0.12, 2.38, 0, 0.06, 0, 0.025);
  addSteps(b, 0, 0.96, 1.08, 4, 0.03, 0.065);
  // Sculpted stepped modernist tower podium + vertical curtain fins
  b.rbox('cream', 2.28, 1.12, 1.76, 0, 0.68, -0.04, 0.03);
  b.rbox('cream', 1.62, 1.14, 1.38, -0.14, 1.78, -0.06, 0.03);
  b.rbox('creamLight', 1.72, 0.08, 1.46, -0.14, 2.35, -0.06, 0.02);
  // Front vertical smoked-glass atrium shaft
  b.box('graphite', 0.44, 1.72, 0.016, -0.14, 1.08, 0.64);
  b.box('glass', 0.44, 1.72, 0.022, -0.14, 1.08, 0.695);
  for (const fx of [-0.42, -0.14, 0.14]) {
    b.box('bronze', 0.032, 1.76, 0.056, fx, 1.08, 0.69);
  }
  addRibbonWindows(b, 0.66, 0.24, 0.84, 1.88, 7);
  addDock(b, -0.82, -0.92, -1, 0.44);
  addRailings(b, 1.24, -1.12, 1.12, -0.88, 0.8, 0.44);
  // Sculpted "RK" 3D monogram relief on upper tower front
  b.box('graphite', 0.56, 0.26, 0.036, -0.14, 2.13, 0.642);
  // R
  b.box('bronze', 0.035, 0.18, 0.026, -0.3, 2.13, 0.675);
  b.box('bronze', 0.09, 0.032, 0.026, -0.25, 2.205, 0.675);
  b.box('bronze', 0.09, 0.032, 0.026, -0.25, 2.13, 0.675);
  b.box('bronze', 0.032, 0.08, 0.026, -0.205, 2.17, 0.675);
  b.box('bronze', 0.032, 0.11, 0.026, -0.22, 2.085, 0.675, 0, 0, 0.42);
  // K
  b.box('bronze', 0.035, 0.18, 0.026, -0.08, 2.13, 0.675);
  b.box('bronze', 0.032, 0.12, 0.026, -0.02, 2.175, 0.675, 0, 0, -0.62);
  b.box('bronze', 0.032, 0.12, 0.026, -0.02, 2.085, 0.675, 0, 0, 0.62);
  b.flush(group);

  const sign = makeSignMesh('RK CENTRAL', 'ENGINEERING HQ', 0.66, 0.13);
  sign.position.set(0.56, 1.02, 0.865);
  group.add(sign);

  // Illuminated elevator carriage in front glass atrium
  const elevator = makeMesh([[new THREE.BoxGeometry(0.22, 0.14, 0.026)]], mats.warmGlow);
  elevator.position.set(-0.14, 0.85, 0.665);
  group.add(elevator);

  // Signature Vermilion Red Cantilever Observation Deck
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0.66, 1.54, 0.58);
  const deckSlab = makeMesh([
    [new RoundedBoxGeometry(1.0, 0.12, 0.96, 2, 0.02), 0, 0, 0],
    [new THREE.BoxGeometry(0.16, 0.09, 0.16), -0.24, 0.1, 0.18],
    [new THREE.BoxGeometry(0.16, 0.09, 0.16), 0.24, 0.1, 0.18],
  ], mats.vermilion);
  const deckGlass = makeMesh([
    [new THREE.BoxGeometry(0.96, 0.11, 0.02), 0, 0.115, 0.46],
    [new THREE.BoxGeometry(0.02, 0.11, 0.92), 0.48, 0.115, 0],
  ], mats.glass);
  const deckTruss = makeMesh([
    [new THREE.BoxGeometry(0.08, 0.08, 0.76), -0.32, -0.09, -0.08],
    [new THREE.BoxGeometry(0.08, 0.08, 0.76), 0.32, -0.09, -0.08],
  ], mats.bronze);
  deckGroup.add(deckSlab, deckGlass, deckTruss);
  group.add(deckGroup);

  // Split crown penthouse + rising brass gyroscopic clockwork orrery
  const crownL = makeMesh([[new RoundedBoxGeometry(0.76, 0.22, 1.18, 2, 0.02)]], mats.creamLight);
  crownL.position.set(-0.52, 2.48, -0.06);
  const crownR = crownL.clone();
  crownR.position.set(0.24, 2.48, -0.06);
  group.add(crownL, crownR);

  const orrery = new THREE.Group();
  orrery.position.set(-0.14, 2.48, -0.06);
  const ringOuter = makeMesh([[new THREE.TorusGeometry(0.23, 0.018, 8, 24)]], mats.bronze);
  const ringInner = makeMesh([[new THREE.TorusGeometry(0.16, 0.016, 8, 20)]], mats.steel);
  const coreSun = makeMesh([[new THREE.SphereGeometry(0.065, 14, 14)]], mats.vermilion);
  orrery.add(ringOuter, ringInner, coreSun);
  group.add(orrery);

  const animate = (t, open) => {
    const e = ease(open);
    elevator.position.y = 0.85 + 0.56 * Math.sin(t * 0.65);
    deckGroup.position.z = 0.58 + e * 0.16;
    crownL.position.x = -0.52 - e * 0.24;
    crownR.position.x = 0.24 + e * 0.24;
    orrery.position.y = 2.48 + e * 0.34;
    ringOuter.rotation.set(t * 0.7, t * 0.9, 0);
    ringInner.rotation.set(-t * 1.1, 0, t * 0.8);
  };

  return { group, animate, height: 2.72 };
}

export function makeDistricts() {
  const mats = createMaterials();
  const builders = [
    buildCadence,
    buildVinylDeck,
    buildKinema,
    buildVoxa,
    buildSketchSQL,
    buildSarvBio,
    buildWaterrAI,
    buildRKMonolith,
  ];
  return builders.map((fn) => {
    const d = fn(mats);
    d.animate(0, 0);
    d.group.updateMatrixWorld(true);
    _box.setFromObject(d.group);
    const measuredH = Number(_box.max.y.toFixed(3));
    d.height = THREE.MathUtils.clamp(measuredH, 1.3, 2.75);
    return d;
  });
}
