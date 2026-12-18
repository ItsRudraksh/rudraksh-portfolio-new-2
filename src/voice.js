import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v2 = (x, y) => new THREE.Vector2(x, y);
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoother = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * t * (t * (t * 6 - 15) + 10); };

function safeMerge(list) {
  return mergeGeometries(list.map((geom) => {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    return g;
  }), false);
}

function createBrushedMetalTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#888'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = (112 + (Math.sin(y * 1.7) * 0.5 + 0.5) * 36 + (Math.random() * 24 - 12)) | 0;
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3);
  return tex;
}

function createWovenGrilleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  for (let i = -256; i < 512; i += 16) {
    ctx.strokeStyle = 'rgba(225,235,248,0.96)'; ctx.lineWidth = 5.2;
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
    ctx.strokeStyle = 'rgba(130,145,168,0.96)'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(7, 5);
  return map;
}

function createGlyphAtlasTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789§&';
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 44px Georgia, "Times New Roman", serif';
  for (let i = 0; i < 64; i++) ctx.fillText(glyphs[i], (i % 8) * 64 + 32, ((i / 8) | 0) * 64 + 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function createSchemaAtlasTex() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  const schemas = [
    { accent: '#38d6f0', rows: 6, bars: [0.8, 0.5, 0.9, 0.4, 0.7, 0.6] },
    { accent: '#6be5ff', rows: 7, bars: [0.6, 0.9, 0.7, 0.8, 0.5, 0.9, 0.4] },
    { accent: '#38d6f0', rows: 5, bars: [0.5, 0.8, 0.9, 0.6, 0.7] },
    { accent: '#8eeeff', rows: 6, bars: [0.9, 0.6, 0.5, 0.8, 0.7, 0.9] },
    { accent: '#ff4b2b', rows: 6, bars: [0.85, 0.7, 0.95, 0.6, 0.8, 0.5] },
    { accent: '#38d6f0', rows: 6, bars: [0.7, 0.95, 0.65, 0.85, 0.9, 0.75] },
  ];
  for (let i = 0; i < 6; i++) {
    const ox = (i % 2) * 512, oy = ((i / 2) | 0) * 341, s = schemas[i];
    ctx.fillStyle = '#071122'; ctx.fillRect(ox, oy, 512, 341);
    ctx.strokeStyle = s.accent; ctx.lineWidth = 3; ctx.strokeRect(ox + 28, oy + 24, 456, 293);
    ctx.fillStyle = s.accent; ctx.fillRect(ox + 28, oy + 24, 456, 42);
    ctx.fillStyle = '#040a16';
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(ox + 52 + k * 20, oy + 45, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(215,242,255,0.85)'; ctx.fillRect(ox + 128, oy + 40, 170, 10);
    const rowH = 210 / s.rows;
    for (let r = 0; r < s.rows; r++) {
      const ry = oy + 82 + r * rowH;
      ctx.strokeStyle = 'rgba(110,185,225,0.22)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ox + 44, ry + rowH - 4); ctx.lineTo(ox + 468, ry + rowH - 4); ctx.stroke();
      ctx.fillStyle = r === 0 ? s.accent : 'rgba(180,220,245,0.45)'; ctx.fillRect(ox + 48, ry + 8, 16, 12);
      ctx.fillStyle = 'rgba(220,240,255,0.72)'; ctx.fillRect(ox + 78, ry + 9, 110 * s.bars[r], 9);
      ctx.fillStyle = 'rgba(120,205,235,0.45)'; ctx.fillRect(ox + 215, ry + 9, 86, 9);
      ctx.fillStyle = s.accent; ctx.fillRect(ox + 330, ry + 9, 116 * (0.4 + 0.55 * s.bars[(r + 2) % s.rows]), 9);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function evalHermiteKeys(keys, u, outPos, outLook) {
  const n = keys.length, uc = clamp01(u);
  let k = 0;
  for (let i = 0; i < n - 1; i++) if (uc >= keys[i].u) k = i;
  const a = keys[k], b = keys[Math.min(n - 1, k + 1)];
  const h = Math.max(1e-5, b.u - a.u), s = clamp01((uc - a.u) / h), s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const tan = (idx, prop) => {
    if (idx === 0) return keys[1][prop] - keys[0][prop];
    if (idx === n - 1) return keys[n - 1][prop] - keys[n - 2][prop];
    const d1 = (keys[idx][prop] - keys[idx - 1][prop]) / Math.max(1e-4, keys[idx].u - keys[idx - 1].u);
    const d2 = (keys[idx + 1][prop] - keys[idx][prop]) / Math.max(1e-4, keys[idx + 1].u - keys[idx].u);
    return d1 * d2 <= 0 ? 0 : (2 * d1 * d2) / (d1 + d2);
  };
  for (let ax = 0; ax < 3; ax++) {
    const c = ax === 0 ? 'x' : ax === 1 ? 'y' : 'z';
    const kNext = Math.min(n - 1, k + 1), kPrev = Math.max(0, k - 1), kNext2 = Math.min(n - 1, k + 2);
    const pTA = k === 0 ? 0 : (keys[kNext].p[ax] - keys[kPrev].p[ax]) / Math.max(1e-4, keys[kNext].u - keys[kPrev].u);
    const pTB = k + 1 >= n - 1 ? 0 : (keys[kNext2].p[ax] - keys[k].p[ax]) / Math.max(1e-4, keys[kNext2].u - keys[k].u);
    outPos[c] = h00 * a.p[ax] + h10 * h * pTA + h01 * b.p[ax] + h11 * h * pTB;
    const lTA = k === 0 ? 0 : (keys[kNext].l[ax] - keys[kPrev].l[ax]) / Math.max(1e-4, keys[kNext].u - keys[kPrev].u);
    const lTB = k + 1 >= n - 1 ? 0 : (keys[kNext2].l[ax] - keys[k].l[ax]) / Math.max(1e-4, keys[kNext2].u - keys[k].u);
    outLook[c] = h00 * a.l[ax] + h10 * h * lTA + h01 * b.l[ax] + h11 * h * lTB;
  }
  const kn = Math.min(n - 1, k + 1);
  return {
    fov: h00 * a.fov + h10 * h * tan(k, 'fov') + h01 * b.fov + h11 * h * tan(kn, 'fov'),
    bank: h00 * a.bank + h10 * h * tan(k, 'bank') + h01 * b.bank + h11 * h * tan(kn, 'bank'),
  };
}

export function build(scene) {
  const bgDeep = new THREE.Color(0x040916), bgGlare = new THREE.Color(0xeef6ff), bgEnd = new THREE.Color(0xdaf4ff);
  scene.background = bgDeep.clone();
  const fog = new THREE.FogExp2(0x040916, 0.045);
  scene.fog = fog;

  // Lighting (5 total)
  const keyLight = new THREE.DirectionalLight(0xeef6ff, 2.75);
  keyLight.position.set(3.8, 5.2, 4.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  Object.assign(keyLight.shadow.camera, { near: 0.5, far: 24, left: -4.5, right: 4.5, top: 4.5, bottom: -3.0 });
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x46d8f5, 2.1);
  rimLight.position.set(-4.2, 3.6, -6.5);
  scene.add(rimLight);
  scene.add(new THREE.HemisphereLight(0x1b345c, 0x050811, 0.85));

  const micPoint = new THREE.PointLight(0x52e0ff, 1.6, 5.5, 1.8);
  micPoint.position.set(0, 0.96, 0.35);
  scene.add(micPoint);

  const nexusPoint = new THREE.PointLight(0x5fe8ff, 2.4, 9.5, 1.5);
  nexusPoint.position.set(0, 0.95, -10.4);
  scene.add(nexusPoint);

  const brushedTex = createBrushedMetalTex(), wovenTex = createWovenGrilleTex();
  const glyphAtlas = createGlyphAtlasTex(), schemaAtlas = createSchemaAtlasTex();

  const matChrome = new THREE.MeshStandardMaterial({ color: 0xd9e3ef, metalness: 0.96, roughness: 0.2, roughnessMap: brushedTex, bumpMap: brushedTex, bumpScale: 0.003 });
  const matAnodized = new THREE.MeshStandardMaterial({ color: 0x162033, metalness: 0.72, roughness: 0.38, roughnessMap: brushedTex });
  const matChamberDark = new THREE.MeshStandardMaterial({ color: 0x091121, metalness: 0.45, roughness: 0.56, roughnessMap: brushedTex });
  const matRubber = new THREE.MeshStandardMaterial({ color: 0x10131a, metalness: 0.04, roughness: 0.84 });
  const matTealTrim = new THREE.MeshStandardMaterial({ color: 0x2ecde8, emissive: 0x1cb4d6, emissiveIntensity: 1.35, roughness: 0.25, metalness: 0.3 });

  // 1. Acoustic Chamber Architecture & Studio Rack Grooves
  const chamberDark = [], chamberTrim = [], tealStrips = [];
  chamberDark.push(new THREE.BoxGeometry(15, 0.3, 28).translate(0, -1.3, -4.5));
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.82;
    chamberTrim.push(new THREE.BoxGeometry(0.08, 0.055, 24).translate(x, -1.14, -4.5));
    if (Math.abs(i) <= 2) tealStrips.push(new THREE.BoxGeometry(0.018, 0.012, 23.6).translate(x, -1.108, -4.5));
  }
  for (let z = 6.5; z >= -14.5; z -= 1.45) {
    for (const side of [-1, 1]) {
      chamberDark.push(new RoundedBoxGeometry(0.24, 5.4, 0.36, 2, 0.04).rotateZ(side * 0.14).translate(side * 5.2, 1.35, z));
      chamberTrim.push(new THREE.BoxGeometry(0.05, 4.4, 0.08).rotateZ(side * 0.14).translate(side * 5.05, 1.35, z));
    }
    chamberDark.push(new THREE.TorusGeometry(5.35, 0.085, 8, 28, Math.PI).translate(0, 1.65, z));
  }
  chamberDark.push(new THREE.CylinderGeometry(7.2, 7.2, 8.5, 24, 1, true, Math.PI * 0.65, Math.PI * 0.7).translate(0, 1.8, -10.5));

  const chamberMesh = new THREE.Mesh(safeMerge(chamberDark), matChamberDark);
  chamberMesh.receiveShadow = true;
  scene.add(chamberMesh);
  const rackMesh = new THREE.Mesh(safeMerge(chamberTrim), matAnodized);
  rackMesh.receiveShadow = true;
  scene.add(rackMesh);
  scene.add(new THREE.Mesh(safeMerge(tealStrips), matTealTrim));

  // 2. Upright Vintage Condenser Broadcast Microphone
  const micGroup = new THREE.Group();
  scene.add(micGroup);
  const micChrome = [], micDark = [], micRubber = [];

  micDark.push(new THREE.LatheGeometry([
    v2(0, -1.14), v2(0.68, -1.14), v2(0.68, -1.07), v2(0.62, -1.03), v2(0.56, -1.03),
    v2(0.53, -0.94), v2(0.32, -0.89), v2(0.24, -0.82), v2(0.11, -0.80), v2(0, -0.80),
  ], 48));
  micChrome.push(new THREE.TorusGeometry(0.545, 0.018, 12, 48).rotateX(Math.PI / 2).translate(0, -1.03, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    micChrome.push(new THREE.CylinderGeometry(0.022, 0.022, 0.032, 6).translate(Math.cos(a) * 0.44, -0.915, Math.sin(a) * 0.44));
  }
  micChrome.push(new THREE.CylinderGeometry(0.088, 0.105, 0.54, 28).translate(0, -0.54, 0));
  micDark.push(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 28).translate(0, -0.25, 0));
  micChrome.push(new THREE.CylinderGeometry(0.068, 0.075, 0.34, 24).translate(0, -0.02, 0));

  const yokeCurve = new THREE.CatmullRomCurve3([
    v3(-0.46, 0.72, 0), v3(-0.46, 0.25, 0), v3(-0.34, 0.06, 0), v3(0, 0.04, 0),
    v3(0.34, 0.06, 0), v3(0.46, 0.25, 0), v3(0.46, 0.72, 0),
  ]);
  micChrome.push(new THREE.TubeGeometry(yokeCurve, 44, 0.034, 14, false));

  for (const sgn of [-1, 1]) {
    micChrome.push(new THREE.CylinderGeometry(0.056, 0.056, 0.09, 24).rotateZ(Math.PI / 2).translate(sgn * 0.46, 0.72, 0));
    micDark.push(new THREE.CylinderGeometry(0.074, 0.074, 0.048, 24).rotateZ(Math.PI / 2).translate(sgn * 0.525, 0.72, 0));
    micChrome.push(new THREE.CylinderGeometry(0.022, 0.022, 0.21, 12).rotateZ(Math.PI / 2).translate(sgn * 0.35, 0.72, 0));
  }
  micChrome.push(new THREE.TorusGeometry(0.34, 0.022, 12, 48).rotateX(Math.PI / 2).translate(0, 0.42, 0));
  micDark.push(new THREE.TorusGeometry(0.245, 0.024, 12, 40).rotateX(Math.PI / 2).translate(0, 0.42, 0));

  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2, a1 = a0 + 0.34;
    micRubber.push(new THREE.TubeGeometry(
      new THREE.LineCurve3(v3(Math.cos(a0) * 0.34, 0.445, Math.sin(a0) * 0.34), v3(Math.cos(a1) * 0.245, 0.395, Math.sin(a1) * 0.245)),
      2, 0.0085, 8, false
    ));
  }

  micChrome.push(new THREE.LatheGeometry([
    v2(0, 0.14), v2(0.14, 0.14), v2(0.20, 0.19), v2(0.215, 0.24),
    v2(0.215, 0.56), v2(0.232, 0.59), v2(0.245, 0.62), v2(0, 0.62),
  ], 48));
  micDark.push(new THREE.CylinderGeometry(0.222, 0.222, 0.075, 40).translate(0, 0.31, 0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    micDark.push(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10).rotateX(Math.PI / 2).rotateY(a).translate(Math.sin(a) * 0.233, 0.60, Math.cos(a) * 0.233));
  }

  for (const sy of [0.68, 0.76, 0.84, 0.92, 1.00, 1.08, 1.16, 1.23, 1.29]) {
    const dy = Math.max(0, sy - 1.10);
    const r = dy > 0 ? Math.sqrt(Math.max(0.01, 0.242 * 0.242 - dy * dy)) : 0.242;
    micChrome.push(new THREE.TorusGeometry(r, 0.0085, 8, 44).rotateX(Math.PI / 2).translate(0, sy, 0));
  }
  const spinePts = [v3(0.242, 0.62, 0), v3(0.244, 1.08, 0), v3(0.175, 1.27, 0), v3(0, 1.345, 0), v3(-0.175, 1.27, 0), v3(-0.244, 1.08, 0), v3(-0.242, 0.62, 0)];
  for (let i = 0; i < 4; i++) micChrome.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spinePts), 36, 0.015, 10, false).rotateY((i / 4) * Math.PI));
  micChrome.push(new THREE.CylinderGeometry(0.075, 0.095, 0.032, 24).translate(0, 1.352, 0));

  micRubber.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    v3(0, 0.14, -0.02), v3(0, -0.15, -0.22), v3(-0.24, -0.68, -0.45), v3(-0.42, -1.12, -0.78), v3(-0.42, -1.14, -1.8),
  ]), 36, 0.024, 10, false));

  for (const [parts, mat, sh] of [[micChrome, matChrome, true], [micDark, matAnodized, true], [micRubber, matRubber, false]]) {
    const m = new THREE.Mesh(safeMerge(parts), mat);
    m.castShadow = true; m.receiveShadow = sh;
    micGroup.add(m);
  }

  // Woven inner grille mesh & glowing condenser diaphragm
  const weavePts = [];
  for (let i = 0; i <= 18; i++) {
    const f = i / 18;
    if (f < 0.65) weavePts.push(v2(0.224, 0.62 + (f / 0.65) * 0.48));
    else { const a = ((f - 0.65) / 0.35) * (Math.PI * 0.5); weavePts.push(v2(Math.cos(a) * 0.224, 1.10 + Math.sin(a) * 0.224)); }
  }
  micGroup.add(new THREE.Mesh(new THREE.LatheGeometry(weavePts, 40), new THREE.MeshStandardMaterial({
    map: wovenTex, bumpMap: wovenTex, bumpScale: 0.012, alphaTest: 0.32, metalness: 0.92, roughness: 0.26, side: THREE.DoubleSide,
  })));

  const diaphragmOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.036, 36), new THREE.MeshStandardMaterial({ color: 0xd8b46a, metalness: 0.95, roughness: 0.2 }));
  diaphragmOuter.rotation.x = Math.PI / 2; diaphragmOuter.position.set(0, 0.95, 0);
  micGroup.add(diaphragmOuter);

  const matDiaphragmGlow = new THREE.MeshStandardMaterial({ color: 0x9cf2ff, emissive: 0x3ad8f5, emissiveIntensity: 1.8, metalness: 0.5, roughness: 0.15 });
  const diaphragmCore = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.044, 32), matDiaphragmGlow);
  diaphragmCore.rotation.x = Math.PI / 2; diaphragmCore.position.set(0, 0.95, 0);
  micGroup.add(diaphragmCore);

  // Red tally lamp
  const tallyBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.025, 20), matChrome);
  tallyBezel.rotation.x = Math.PI / 2; tallyBezel.position.set(0, 0.585, 0.232);
  micGroup.add(tallyBezel);
  const matTally = new THREE.MeshStandardMaterial({ color: 0xff3b1f, emissive: 0xff2208, emissiveIntensity: 1.4, roughness: 0.12, metalness: 0.1 });
  const tallyDome = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), matTally);
  tallyDome.position.set(0, 0.585, 0.244);
  micGroup.add(tallyDome);

  // 3. Ghost Pages & 2,600 Swirling Serif Letters
  const pageTransforms = [
    { pos: v3(-1.35, 1.45, 3.65), rot: new THREE.Euler(0.18, 0.42, -0.14) },
    { pos: v3(1.25, 1.52, 3.45), rot: new THREE.Euler(-0.14, -0.45, 0.12) },
    { pos: v3(-0.75, 0.75, 2.35), rot: new THREE.Euler(0.24, 0.28, 0.08) },
    { pos: v3(0.92, 0.88, 2.15), rot: new THREE.Euler(0.16, -0.34, -0.11) },
    { pos: v3(0.05, 1.82, 2.85), rot: new THREE.Euler(0.32, 0.05, 0.06) },
    { pos: v3(-1.45, 0.48, 1.55), rot: new THREE.Euler(-0.12, 0.52, -0.06) },
    { pos: v3(1.38, 0.42, 1.42), rot: new THREE.Euler(-0.18, -0.48, 0.09) },
  ];
  const pagePts = [], tmpV = v3(0, 0, 0), tmpQ = new THREE.Quaternion();
  for (const pt of pageTransforms) {
    tmpQ.setFromEuler(pt.rot);
    for (const [cx, cy] of [[-0.62, -0.84], [0.62, -0.84], [0.62, -0.84], [0.62, 0.84], [0.62, 0.84], [-0.62, 0.84], [-0.62, 0.84], [-0.62, -0.84]]) {
      tmpV.set(cx, cy, 0).applyQuaternion(tmpQ).add(pt.pos);
      pagePts.push(tmpV.x, tmpV.y, tmpV.z);
    }
  }
  const pageFrameGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pagePts, 3));
  const matPageFrame = new THREE.LineBasicMaterial({ color: 0x6cd8f5, transparent: true, opacity: 0.35 });
  const pageFrames = new THREE.LineSegments(pageFrameGeo, matPageFrame);
  scene.add(pageFrames);

  const GLYPH_COUNT = 2600, basePlane = new THREE.PlaneGeometry(0.068, 0.068);
  const glyphGeo = new THREE.InstancedBufferGeometry();
  glyphGeo.index = basePlane.index;
  glyphGeo.attributes.position = basePlane.attributes.position;
  glyphGeo.attributes.uv = basePlane.attributes.uv;
  glyphGeo.instanceCount = GLYPH_COUNT;

  const aPagePos = new Float32Array(GLYPH_COUNT * 3), aPageQuat = new Float32Array(GLYPH_COUNT * 4);
  const aSwirl = new Float32Array(GLYPH_COUNT * 4), aGlyph = new Float32Array(GLYPH_COUNT * 2), aScale = new Float32Array(GLYPH_COUNT);
  let seed = 1337;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  for (let i = 0; i < GLYPH_COUNT; i++) {
    const pt = pageTransforms[i % pageTransforms.length];
    tmpQ.setFromEuler(pt.rot);
    const lIdx = (i / pageTransforms.length) | 0, row = (lIdx / 22) | 0, col = lIdx % 22;
    tmpV.set(-0.52 + col * 0.048 + (rand() - 0.5) * 0.006, 0.72 - (row % 18) * 0.082 + (rand() - 0.5) * 0.005, (rand() - 0.5) * 0.03)
      .applyQuaternion(tmpQ).add(pt.pos);
    aPagePos.set([tmpV.x, tmpV.y, tmpV.z], i * 3);
    aPageQuat.set([tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w], i * 4);
    aSwirl.set([0.35 + rand() * 0.95, rand() * Math.PI * 2, 0.75 + rand() * 0.8, 0.02 + rand() * 0.14], i * 4);
    const gId = (rand() * 64) | 0;
    aGlyph.set([gId % 8, (gId / 8) | 0], i * 2);
    aScale[i] = row % 18 === 0 && col === 0 ? 1.85 : 0.78 + rand() * 0.48;
  }
  glyphGeo.setAttribute('aPagePos', new THREE.InstancedBufferAttribute(aPagePos, 3));
  glyphGeo.setAttribute('aPageQuat', new THREE.InstancedBufferAttribute(aPageQuat, 4));
  glyphGeo.setAttribute('aSwirl', new THREE.InstancedBufferAttribute(aSwirl, 4));
  glyphGeo.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(aGlyph, 2));
  glyphGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 1));

  const glyphUniforms = { uProgress: { value: 0 }, uTime: { value: 0 }, uAtlas: { value: glyphAtlas } };
  const glyphMesh = new THREE.Mesh(glyphGeo, new THREE.ShaderMaterial({
    uniforms: glyphUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 aPagePos; attribute vec4 aPageQuat; attribute vec4 aSwirl; attribute vec2 aGlyph; attribute float aScale;
      uniform float uProgress; uniform float uTime;
      varying vec2 vUv; varying float vAlpha; varying float vTint;
      vec3 rotQ(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() {
        float lift = smoothstep(aSwirl.w, aSwirl.w + 0.17, uProgress);
        float absorb = smoothstep(0.84, 1.0, lift);
        vec3 basePos = mix(aPagePos, vec3(0.0, 0.95, 0.06), lift * lift);
        float swirlAmp = sin(lift * 3.14159265) * aSwirl.x;
        float ang = aSwirl.y + lift * 9.5 * aSwirl.z + uTime * 0.35;
        vec3 off = vec3(cos(ang) * swirlAmp, sin(ang * 0.8) * swirlAmp * 0.55 + sin(uTime * 1.4 + aSwirl.y) * 0.025 * (1.0 - lift), sin(ang) * swirlAmp * 0.7);
        vec3 wc = basePos + off;
        vec3 lv = position * aScale * (1.0 - absorb * 0.92);
        vec4 mvPos = viewMatrix * vec4(wc, 1.0);
        mvPos.xyz += mix(rotQ(lv, aPageQuat), lv, lift);
        gl_Position = projectionMatrix * mix(viewMatrix * vec4(wc + rotQ(lv, aPageQuat), 1.0), mvPos, lift);
        vUv = (uv + vec2(aGlyph.x, 7.0 - aGlyph.y)) / 8.0;
        vAlpha = (1.0 - absorb) * smoothstep(0.0, 0.02, uProgress + 0.02);
        vTint = lift;
      }`,
    fragmentShader: `
      uniform sampler2D uAtlas; varying vec2 vUv; varying float vAlpha; varying float vTint;
      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < 0.08) discard;
        vec3 col = mix(vec3(0.92, 0.97, 1.0), vec3(0.32, 0.88, 1.0), vTint * 0.75) * 1.35;
        gl_FragColor = vec4(col, tex.a * vAlpha * 0.92);
      }`,
  }));
  glyphMesh.frustumCulled = false;
  scene.add(glyphMesh);

  // 4. Audio-Reactive 3D Waveform Corridor (z = -0.75 to -7.55)
  const FIN_COUNT = 192;
  const finMat = new THREE.MeshStandardMaterial({ color: 0xd0e4f2, emissive: 0x2bc6e8, emissiveIntensity: 0.75, metalness: 0.86, roughness: 0.22 });
  const finMesh = new THREE.InstancedMesh(new RoundedBoxGeometry(0.042, 0.24, 0.055, 2, 0.01), finMat, FIN_COUNT);
  finMesh.frustumCulled = false;
  const fc = new THREE.Color();
  for (let i = 0; i < FIN_COUNT; i++) { fc.setHex(i % 16 === 0 ? 0xff4b2b : 0x56dcfa); finMesh.setColorAt(i, fc); }
  finMesh.instanceColor.needsUpdate = true;
  scene.add(finMesh);

  const ribbonUniforms = { uTime: { value: 0 }, uLevel: { value: 0 }, uSpeaking: { value: 0 } };
  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: ribbonUniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime; uniform float uLevel; uniform float uSpeaking;
      varying vec2 vUv; varying float vEnergy;
      void main() {
        vUv = uv; vec3 p = position;
        float env = sin(uv.x * 3.14159265);
        float amp = (0.08 + uLevel * 0.42 + uSpeaking * 0.22) * env;
        float w = sin(uv.x * 26.0 - uTime * 5.2) * amp + cos(uv.x * 54.0 - uTime * 8.4) * amp * 0.36 * (0.4 + uLevel);
        p.y += w; p.x += sin(uv.x * 14.0 - uTime * 3.1) * amp * 0.35;
        vEnergy = clamp(abs(w) * 2.2 + 0.35 * uSpeaking * env, 0.0, 1.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying float vEnergy;
      void main() {
        float core = pow(max(0.,1.0 - abs(vUv.y - 0.5) * 2.0), 2.2);
        vec3 col = mix(vec3(0.24, 0.86, 1.0), vec3(0.95, 0.99, 1.0), clamp(vEnergy * 0.65, 0.0, 1.0)) * (0.75 + vEnergy * 1.45);
        float fade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
        gl_FragColor = vec4(col, core * fade * 0.82);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(7.0, 0.20, 160, 1).rotateY(Math.PI / 2).translate(-0.98, 0.76, -4.2), ribbonMat));
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(7.0, 0.20, 160, 1).rotateY(Math.PI / 2).translate(0.98, 0.76, -4.2), ribbonMat));

  // 5. Bank of 6 Levitating Octagonal Data Modules, Sockets & Conduits
  const dataBankGroup = new THREE.Group();
  scene.add(dataBankGroup);

  const moduleSpecs = [
    { pos: v3(-1.35, 1.48, -10.85), rotY: 0.24, color: 0x38d6f0, tile: 0 },
    { pos: v3(-0.48, 1.74, -11.22), rotY: 0.09, color: 0x5be3ff, tile: 1 },
    { pos: v3(0.48, 1.74, -11.22), rotY: -0.09, color: 0x38d6f0, tile: 2 },
    { pos: v3(1.35, 1.48, -10.85), rotY: -0.24, color: 0x6eeeff, tile: 3 },
    { pos: v3(-0.62, 0.42, -9.85), rotY: 0.14, color: 0xff4526, tile: 4 },
    { pos: v3(0.62, 0.42, -9.85), rotY: -0.14, color: 0x38d6f0, tile: 5 },
  ];

  const makeOct = (r) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return s.closePath();
  };
  const octShape = makeOct(0.36); octShape.holes.push(makeOct(0.27));
  const octBezelGeo = new THREE.ExtrudeGeometry(octShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 2 }).translate(0, 0, -0.07);
  const octBodyGeo = new THREE.CylinderGeometry(0.30, 0.31, 0.14, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8).translate(0, 0, -0.03);
  const glassGeo = new THREE.CircleGeometry(0.285, 8).rotateZ(Math.PI / 8).translate(0, 0, 0.068);
  const matGlass = new THREE.MeshPhysicalMaterial({ color: 0xb6e8ff, metalness: 0.1, roughness: 0.08, transmission: 0.55, transparent: true, opacity: 0.42, clearcoat: 1.0, clearcoatRoughness: 0.05 });

  const moduleGroups = [], moduleLedMats = [], moduleSchemaMats = [];
  moduleSpecs.forEach((spec) => {
    const mg = new THREE.Group();
    mg.position.copy(spec.pos); mg.rotation.y = spec.rotY;
    dataBankGroup.add(mg); moduleGroups.push(mg);

    const bezel = new THREE.Mesh(octBezelGeo, matChrome);
    bezel.castShadow = bezel.receiveShadow = true;
    mg.add(bezel, new THREE.Mesh(octBodyGeo, matAnodized), new THREE.Mesh(glassGeo, matGlass));

    const sPlane = new THREE.PlaneGeometry(0.42, 0.30), uvA = sPlane.attributes.uv;
    const u0 = (spec.tile % 2) * 0.5, v1 = 1.0 - ((spec.tile / 2) | 0) * (1 / 3);
    uvA.setXY(0, u0, v1); uvA.setXY(1, u0 + 0.5, v1); uvA.setXY(2, u0, v1 - 1 / 3); uvA.setXY(3, u0 + 0.5, v1 - 1 / 3);

    const sMat = new THREE.MeshStandardMaterial({ map: schemaAtlas, emissiveMap: schemaAtlas, emissive: new THREE.Color(spec.color), emissiveIntensity: 0.95, roughness: 0.32, metalness: 0.25 });
    moduleSchemaMats.push(sMat);
    const schemaMesh = new THREE.Mesh(sPlane, sMat); schemaMesh.position.z = 0.045;
    mg.add(schemaMesh);

    const ledMat = new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 1.5, roughness: 0.2 });
    moduleLedMats.push(ledMat);
    const ledRing = new THREE.Mesh(new THREE.RingGeometry(0.268, 0.282, 8), ledMat);
    ledRing.rotation.z = Math.PI / 8; ledRing.position.z = 0.088;
    mg.add(ledRing);
  });

  const buildSocket = (parent, localPos, accentHex) => {
    const sg = new THREE.Group(); sg.position.copy(localPos); parent.add(sg);
    sg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.07, 20).rotateX(Math.PI / 2), matChrome));
    sg.add(new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 10, 24).translate(0, 0, 0.036), new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 2.2, roughness: 0.15 })));
    const pin = new THREE.Object3D(); pin.position.set(0, 0, 0.042); sg.add(pin);
    return pin;
  };
  const sourceSocketObj = buildSocket(moduleGroups[4], v3(0.21, -0.02, 0.095), 0xff4526);
  const destSocketObj = buildSocket(moduleGroups[5], v3(-0.21, -0.02, 0.095), 0x38d6f0);
  dataBankGroup.updateMatrixWorld(true);
  const srcWorld0 = v3(0, 0, 0), dstWorld0 = v3(0, 0, 0);
  sourceSocketObj.getWorldPosition(srcWorld0); destSocketObj.getWorldPosition(dstWorld0);

  // Dynamic structural conduits + instanced chrome collars (recompute live when nodes are dragged!)
  const conduitEdges = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 5], [3, 5]];
  const nodeOffsets = moduleSpecs.map(() => new THREE.Vector3());
  const nodeTargets = moduleSpecs.map(() => new THREE.Vector3());
  let activeNodeIdx = -1;
  let cablesDirty = true;

  const conduitUniforms = { uTime: { value: 0 }, uConnect: { value: 0 } };
  const conduitMat = new THREE.ShaderMaterial({
    uniforms: conduitUniforms,
    vertexShader: `varying vec2 vUv; varying vec3 vNW; void main(){ vUv = uv; vNW = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uConnect; varying vec2 vUv; varying vec3 vNW;
      void main() {
        float fres = pow(max(0.,1.0 - abs(vNW.z)), 1.8);
        float baseP = smoothstep(0.75, 1.0, sin(vUv.x * 18.0 - uTime * 3.5) * 0.5 + 0.5);
        float surge = smoothstep(0.35, 1.0, uConnect);
        float fastP = smoothstep(0.5, 1.0, sin(vUv.x * 32.0 - uTime * 9.0) * 0.5 + 0.5);
        gl_FragColor = vec4(vec3(0.16, 0.24, 0.34) + fres * vec3(0.25, 0.45, 0.6) + vec3(0.22, 0.88, 1.0) * (baseP * 0.55 + fastP * surge * 2.1 + surge * 0.45), 1.0);
      }`,
  });

  const conduitMeshes = conduitEdges.map(() => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), conduitMat);
    dataBankGroup.add(m);
    return m;
  });

  const collarGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.048, 12);
  const collarInst = new THREE.InstancedMesh(collarGeo, matChrome, conduitEdges.length * 3);
  collarInst.frustumCulled = false;
  dataBankGroup.add(collarInst);

  // Final Lit Cable (materializes on s.connect 0..1 and dynamically follows dragged source/dest nodes)
  const finalCableUniforms = { uTime: { value: 0 }, uConnect: { value: 0 } };
  const finalCableMat = new THREE.ShaderMaterial({
    uniforms: finalCableUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uConnect; varying vec2 vUv;
      void main() {
        if (uConnect <= 0.005) discard;
        float rev = smoothstep(0.0, 0.82, uConnect);
        float edge = 1.0 - smoothstep(rev - 0.06, rev + 0.01, vUv.x);
        if (edge <= 0.01) discard;
        float tip = exp(-pow(abs(vUv.x - rev) * 18.0, 2.0)) * (1.0 - smoothstep(0.82, 0.98, uConnect));
        float pulse = smoothstep(0.55, 1.0, sin(vUv.x * 26.0 - uTime * 10.0) * 0.5 + 0.5);
        float full = smoothstep(0.75, 1.0, uConnect);
        vec3 col = mix(vec3(1.0, 0.28, 0.14), vec3(0.22, 0.88, 1.0), vUv.x) + vec3(0.85, 0.98, 1.0) * (tip * 2.4 + pulse * full * 1.6);
        gl_FragColor = vec4(col * (1.1 + full * 0.7), edge * 0.95);
      }`,
  });
  const finalCableMesh = new THREE.Mesh(new THREE.BufferGeometry(), finalCableMat);
  dataBankGroup.add(finalCableMesh);

  const _pa = v3(0, 0, 0), _pb = v3(0, 0, 0), _pm = v3(0, 0, 0);
  const _colDummy = new THREE.Object3D(), _colUp = v3(0, 1, 0), _colQuat = new THREE.Quaternion();
  const _srcW = v3(0, 0, 0), _dstW = v3(0, 0, 0);

  function rebuildDynamicCables() {
    let cIdx = 0;
    for (let e = 0; e < conduitEdges.length; e++) {
      const [ia, ib] = conduitEdges[e];
      _pa.copy(moduleGroups[ia].position); _pa.z -= 0.08;
      _pb.copy(moduleGroups[ib].position); _pb.z -= 0.08;
      const dist = _pa.distanceTo(_pb);
      const sag = 0.14 + Math.min(0.26, dist * 0.08);
      _pm.copy(_pa).lerp(_pb, 0.5);
      _pm.y -= sag;
      _pm.z -= 0.24;
      const curve = new THREE.CatmullRomCurve3([_pa.clone(), _pm.clone(), _pb.clone()]);
      const oldGeo = conduitMeshes[e].geometry;
      conduitMeshes[e].geometry = new THREE.TubeGeometry(curve, 22, 0.026, 8, false);
      oldGeo.dispose();

      for (const f of [0.22, 0.5, 0.78]) {
        const pt = curve.getPoint(f);
        const tan = curve.getTangent(f).normalize();
        _colQuat.setFromUnitVectors(_colUp, tan);
        _colDummy.position.copy(pt);
        _colDummy.quaternion.copy(_colQuat);
        _colDummy.scale.set(1, 1, 1);
        _colDummy.updateMatrix();
        collarInst.setMatrixAt(cIdx++, _colDummy.matrix);
      }
    }
    collarInst.instanceMatrix.needsUpdate = true;

    dataBankGroup.updateMatrixWorld(true);
    sourceSocketObj.getWorldPosition(_srcW);
    destSocketObj.getWorldPosition(_dstW);
    const midX = (_srcW.x + _dstW.x) * 0.5;
    const midY = (_srcW.y + _dstW.y) * 0.5;
    const midZ = (_srcW.z + _dstW.z) * 0.5;
    const span = _srcW.distanceTo(_dstW);
    const droop = 0.14 + Math.min(0.28, span * 0.08);
    const finalCurve = new THREE.CatmullRomCurve3([
      _srcW.clone(),
      v3(THREE.MathUtils.lerp(_srcW.x, midX, 0.5), midY - droop * 0.72, midZ + 0.18),
      v3(midX, midY - droop, midZ + 0.24),
      v3(THREE.MathUtils.lerp(_dstW.x, midX, 0.5), midY - droop * 0.72, midZ + 0.18),
      _dstW.clone(),
    ]);
    const oldFinal = finalCableMesh.geometry;
    finalCableMesh.geometry = new THREE.TubeGeometry(finalCurve, 44, 0.024, 10, false);
    oldFinal.dispose();
    cablesDirty = false;
  }
  rebuildDynamicCables();

  // 6. Atmospheric Particles, Opening White Glare & End Network Core
  const pPos = new Float32Array(750 * 3);
  for (let i = 0; i < 750; i++) { pPos[i * 3] = (rand() - 0.5) * 9.0; pPos[i * 3 + 1] = -0.8 + rand() * 4.4; pPos[i * 3 + 2] = 6.0 - rand() * 19.5; }
  const dustPoints = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pPos, 3)),
    new THREE.PointsMaterial({ color: 0x9ce8ff, size: 0.028, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(dustPoints);

  const glareMat = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uFade; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * 1.9, exp(-d * d * 2.2) * uFade); }`,
  });
  const glarePlane = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 5.5), glareMat);
  glarePlane.position.set(0.25, 1.38, 4.75);
  scene.add(glarePlane);

  const endCore = new THREE.Mesh(new THREE.SphereGeometry(0.65, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  endCore.position.set(0, 0.85, -12.7);
  scene.add(endCore);

  const endHaloMat = new THREE.ShaderMaterial({
    uniforms: { uBoost: { value: 0.35 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uBoost; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.78, 0.96, 1.0) * 1.75, exp(-d * d * 3.2) * uBoost); }`,
  });
  const endHalo = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 7.0), endHaloMat);
  endHalo.position.set(0, 0.85, -12.55);
  scene.add(endHalo);

  // 7. Camera Keyframes (Desktop vs Portrait aspect < 0.85)
  const desktopKeys = [
    { u: 0.00, p: [0.34, 1.44, 5.75], l: [0.0, 0.92, 1.8], fov: 48, bank: -0.035 },
    { u: 0.14, p: [0.92, 1.28, 4.35], l: [0.0, 0.80, 0.4], fov: 43, bank: -0.025 },
    { u: 0.30, p: [0.76, 0.72, 2.75], l: [0.0, 0.46, 0.0], fov: 38, bank: 0.015 },
    { u: 0.38, p: [0.46, 0.64, 2.66], l: [0.0, 0.44, 0.0], fov: 37, bank: 0.008 },
    { u: 0.46, p: [0.88, 0.80, 2.32], l: [0.0, 0.52, -0.3], fov: 39, bank: -0.016 },
    { u: 0.55, p: [0.16, 1.12, -0.68], l: [0.0, 0.74, -4.6], fov: 36, bank: -0.022 },
    { u: 0.66, p: [-0.10, 0.88, -4.35], l: [0.0, 0.78, -9.8], fov: 42, bank: 0.018 },
    { u: 0.71, p: [0.08, 0.94, -5.82], l: [0.0, 0.86, -10.35], fov: 38, bank: 0.006 },
    { u: 0.76, p: [0.00, 0.90, -5.92], l: [0.0, 0.84, -10.35], fov: 38, bank: 0.0 },
    { u: 0.84, p: [-0.07, 0.88, -6.22], l: [0.0, 0.84, -10.45], fov: 38, bank: -0.006 },
    { u: 0.93, p: [0.0, 0.76, -9.35], l: [0.0, 0.85, -12.6], fov: 46, bank: 0.0 },
    { u: 1.00, p: [0.0, 0.85, -11.55], l: [0.0, 0.85, -13.6], fov: 55, bank: 0.0 },
  ];
  const portraitKeys = [
    { u: 0.00, p: [0.28, 1.48, 5.85], l: [0.0, 0.92, 1.8], fov: 54, bank: -0.025 },
    { u: 0.14, p: [0.85, 1.32, 4.55], l: [0.0, 0.80, 0.4], fov: 50, bank: -0.018 },
    { u: 0.30, p: [0.72, 0.68, 3.35], l: [0.0, 0.42, 0.0], fov: 45, bank: 0.012 },
    { u: 0.38, p: [0.42, 0.62, 3.25], l: [0.0, 0.40, 0.0], fov: 44, bank: 0.006 },
    { u: 0.46, p: [0.82, 0.80, 2.75], l: [0.0, 0.50, -0.3], fov: 46, bank: -0.014 },
    { u: 0.55, p: [0.10, 1.08, -0.28], l: [0.0, 0.74, -4.6], fov: 52, bank: -0.016 },
    { u: 0.66, p: [-0.08, 0.88, -4.15], l: [0.0, 0.80, -9.8], fov: 48, bank: 0.014 },
    { u: 0.71, p: [0.06, 0.96, -4.65], l: [0.0, 0.90, -10.35], fov: 46, bank: 0.005 },
    { u: 0.76, p: [0.00, 0.94, -4.70], l: [0.0, 0.90, -10.35], fov: 46, bank: 0.0 },
    { u: 0.84, p: [-0.06, 0.92, -5.05], l: [0.0, 0.88, -10.45], fov: 46, bank: -0.005 },
    { u: 0.93, p: [0.0, 0.78, -9.25], l: [0.0, 0.85, -12.6], fov: 50, bank: 0.0 },
    { u: 1.00, p: [0.0, 0.85, -11.55], l: [0.0, 0.85, -13.6], fov: 56, bank: 0.0 },
  ];

  const _camPos = v3(0, 0, 0), _camLook = v3(0, 0, 0), _dummy = new THREE.Object3D();

  function update(camera, u, t, s) {
    const uc = clamp01(u);
    const level = clamp01(s && s.level !== undefined ? s.level : 0);
    const speaking = clamp01(s && s.speaking !== undefined ? s.speaking : 0);
    const connect = clamp01(s && s.connect !== undefined ? s.connect : 0);
    const isPortrait = camera.aspect < 0.85;

    const { fov, bank } = evalHermiteKeys(isPortrait ? portraitKeys : desktopKeys, uc, _camPos, _camLook);
    const bankPlateau=smoother(.54,.71,uc)*(1-smoother(.81,.97,uc));
    const micPlateau=smoother(.12,.32,uc)*(1-smoother(.41,.55,uc));
    _camPos.z+=micPlateau*(isPortrait?1.04:1.46)+bankPlateau*(isPortrait?3.6:1.25);
    _camLook.y+=micPlateau*.08;
    _camPos.x += Math.sin(t * 0.42) * 0.016;
    _camPos.y += Math.cos(t * 0.55) * 0.012;

    camera.up.set(0, 1, 0);
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);
    camera.rotateZ(bank + Math.sin(t * 0.31) * 0.004);
    camera.fov = fov + (isPortrait?21:0)*bankPlateau;
    camera.updateProjectionMatrix();

    const startGlare = 1.0 - smoother(0.0, 0.09, uc), endGlare = smoother(0.88, 1.0, uc);
    scene.background.copy(bgDeep).lerp(bgGlare, startGlare * 0.85).lerp(bgEnd, endGlare * 0.92);
    fog.color.copy(scene.background);
    fog.density = 0.045 - startGlare * 0.018 + endGlare * 0.01;

    glarePlane.visible = startGlare > 0.01;
    glareMat.uniforms.uFade.value = startGlare;
    endHaloMat.uniforms.uBoost.value = .016 + endGlare * 2.2 + connect * 0.12;
    endCore.scale.setScalar(.045 + endGlare * 3.8 + Math.sin(t * 2.6) * 0.009);

    glyphMesh.visible = uc <= 0.36;
    pageFrames.visible = uc <= 0.28;
    glyphUniforms.uProgress.value = uc;
    glyphUniforms.uTime.value = t;
    matPageFrame.opacity = (1.0 - smoother(0.08, 0.26, uc)) * 0.38;

    matDiaphragmGlow.emissiveIntensity = 1.15 + (0.5 + 0.5 * Math.sin(t * 3.8)) * 0.35 + level * 2.6 + speaking * 1.4;
    matTally.emissiveIntensity = 1.05 + Math.sin(t * 2.4) * 0.25 + speaking * 2.4 + level * 1.1;
    micPoint.intensity = 1.4 + level * 2.0 + speaking * 1.1;

    ribbonUniforms.uTime.value = t; ribbonUniforms.uLevel.value = level; ribbonUniforms.uSpeaking.value = speaking;
    finMat.emissiveIntensity = 0.55 + level * 1.35 + speaking * 0.6;

    const stations = FIN_COUNT / 2;
    for (let i = 0; i < stations; i++) {
      const f = i / (stations - 1), z = -0.75 - f * 6.8, env = Math.sin(f * Math.PI);
      const wave = Math.sin(f * 20.0 - t * 4.8) * (0.12 + level * 0.42 + speaking * 0.18) + Math.cos(f * 38.0 - t * 7.6) * (0.04 + level * 0.24);
      const radius = 0.86 + Math.abs(wave) * 0.82 * env, bladeScaleY = 0.65 + (0.35 + Math.abs(wave) * 2.4) * env;
      const roll = ((i % 2 === 0 ? 1 : -1) * 0.62) + wave * 0.22;
      for (let side = 0; side < 2; side++) {
        const ang = (side === 0 ? 0 : Math.PI) + roll;
        _dummy.position.set(Math.sin(ang) * radius, 0.76 + Math.cos(ang) * radius, z);
        _dummy.rotation.set(wave * 0.32 * (side === 0 ? 1 : -1), 0, -ang);
        _dummy.scale.set(1.0, bladeScaleY, 1.0);
        _dummy.updateMatrix();
        finMesh.setMatrixAt(i * 2 + side, _dummy.matrix);
      }
    }
    finMesh.instanceMatrix.needsUpdate = true;

    const frontHover = Math.sin(t * 1.15 + 4.2) * 0.022;
    let movedAny = false;
    for (let i = 0; i < moduleGroups.length; i++) {
      const off = nodeOffsets[i], tgt = nodeTargets[i];
      const dx = tgt.x - off.x, dy = tgt.y - off.y;
      if (Math.abs(dx) > 0.0004 || Math.abs(dy) > 0.0004) {
        off.x += dx * 0.22;
        off.y += dy * 0.22;
        movedAny = true;
      } else if (dx !== 0 || dy !== 0) {
        off.x = tgt.x; off.y = tgt.y;
        movedAny = true;
      }
      const hoverY = i >= 4 ? frontHover : Math.sin(t * 1.15 + i * 1.05) * 0.024;
      moduleGroups[i].position.set(
        moduleSpecs[i].pos.x + off.x,
        moduleSpecs[i].pos.y + off.y + hoverY,
        moduleSpecs[i].pos.z
      );
      const isAct = activeNodeIdx === i;
      moduleLedMats[i].emissiveIntensity = (isAct ? 2.4 : 0.85) + 0.25 * Math.sin(t * 2.8 - i * 0.7) + connect * 1.65;
      moduleSchemaMats[i].emissiveIntensity = (isAct ? 1.35 : 0.75) + connect * 1.1 + level * 0.25;
    }
    if (movedAny || cablesDirty) rebuildDynamicCables();
    else finalCableMesh.position.y = 0;

    conduitUniforms.uTime.value = t; conduitUniforms.uConnect.value = connect;
    finalCableUniforms.uTime.value = t; finalCableUniforms.uConnect.value = connect;
    nexusPoint.intensity = 2.1 + connect * 1.9 + endGlare * 1.6;
    dustPoints.rotation.y = Math.sin(t * 0.05) * 0.03;

    dataBankGroup.updateMatrixWorld(true);
    sourceSocketObj.getWorldPosition(update.source);
    destSocketObj.getWorldPosition(update.destination);

    return Math.max(0.05, _camPos.distanceTo(_camLook));
  }

  // Rubber patch cord. Project the pointer onto the socket plane in world space.
  const cord = new THREE.InstancedMesh(new THREE.CylinderGeometry(.026,.026,1,10),new THREE.MeshStandardMaterial({color:0xff7640,emissive:0xfb4211,emissiveIntensity:1.65,metalness:.45,roughness:.28}),32)
  const plug=new THREE.Mesh(new THREE.SphereGeometry(.058,16,12),new THREE.MeshStandardMaterial({color:0xffdfb3,emissive:0xff531a,emissiveIntensity:2}))
  cord.visible=plug.visible=false;cord.frustumCulled=false;scene.add(cord,plug)
  const a=new THREE.Vector3(),b=new THREE.Vector3(),direction=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),joint=new THREE.Object3D()
  update.patch=(camera,wire)=>{
    cord.visible=plug.visible=!!wire
    if(!wire)return
    const source=wire.from===0?update.source:update.destination
    const z=source.clone().project(camera).z
    plug.position.set(wire.x,wire.y,z).unproject(camera)
    a.copy(source)
    for(let j=0;j<32;j++){
      const u=(j+1)/32
      b.copy(source).lerp(plug.position,u)
      b.y-=.18*Math.sin(Math.PI*u);b.z+=.21*Math.sin(Math.PI*u)
      direction.subVectors(b,a)
      joint.scale.set(1,direction.length()+.002,1)
      joint.quaternion.setFromUnitVectors(up,direction.normalize())
      joint.position.copy(a).lerp(b,.5);joint.updateMatrix()
      cord.setMatrixAt(j,joint.matrix);a.copy(b)
    }
    cord.instanceMatrix.needsUpdate=true
  }
  update.source = new THREE.Vector3();
  update.destination = new THREE.Vector3();
  update.modules = moduleGroups.map((group, index) => ({ group, index, basePos: moduleSpecs[index].pos }));
  update.setNodeOffset = (index, dx, dy) => {
    if (index < 0 || index >= nodeTargets.length) return;
    nodeTargets[index].x = THREE.MathUtils.clamp(dx, -1.65, 1.65);
    nodeTargets[index].y = THREE.MathUtils.clamp(dy, -0.95, 1.15);
    cablesDirty = true;
  };
  update.getNodeOffset = (index) => ({ x: nodeTargets[index]?.x || 0, y: nodeTargets[index]?.y || 0 });
  update.resetNodes = () => {
    for (let i = 0; i < nodeTargets.length; i++) nodeTargets[i].set(0, 0, 0);
    cablesDirty = true;
  };
  update.hasMovedNodes = () => nodeTargets.some((v) => Math.abs(v.x) > 0.01 || Math.abs(v.y) > 0.01);
  update.setActiveNode = (index) => { activeNodeIdx = index; };
  return update;
}
