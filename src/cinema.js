import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GLOBE_POS = new THREE.Vector3(0.55, 0.10, 0.0);
const PROJ_POS = new THREE.Vector3(-2.10, 0.25, -0.50);
const FLOOR_Y = -2.20;

function prepGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
  }
  return g;
}

function mergeParts(parts) {
  const prepared = [];
  for (const item of parts) {
    const g = prepGeo(item.geo || item);
    if (item.matrix) g.applyMatrix4(item.matrix);
    prepared.push(g);
  }
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

function createBrushedTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 115 + Math.sin(y * 0.7) * 14 + ((y * 73) % 31);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 420; i++) {
    const y = (i * 19) % 256;
    const x = (i * 53) % 256;
    const w = 24 + (i % 70);
    const v = 90 + (i % 75);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, w, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#150d0b';
  ctx.fillRect(0, 0, 512, 512);
  const plankW = 64, plankH = 128;
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const x = gx * plankW;
      const y = gy * plankH + (gx % 2) * (plankH * 0.5);
      const shade = 16 + ((gx * 7 + gy * 13) % 12);
      ctx.fillStyle = `rgb(${shade + 7},${shade},${shade - 2})`;
      ctx.fillRect(x + 1, (y % 512) + 1, plankW - 2, plankH - 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, (y % 512) + 0.5, plankW - 1, plankH - 1);
      for (let s = 0; s < 14; s++) {
        ctx.fillStyle = 'rgba(255,210,165,0.025)';
        ctx.fillRect(x + 4 + ((s * 17) % (plankW - 8)), (y % 512) + 4, 2, plankH - 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = 4;
  return tex;
}

function createPosterAtlasTexture() {
  const cols = 4, rows = 4, pw = 256, ph = 384;
  const c = document.createElement('canvas');
  c.width = cols * pw;
  c.height = rows * ph;
  const ctx = c.getContext('2d');

  const specs = [
    { title: 'VELVET', sub: 'NOCTURNE', bg: ['#190b18', '#681a38'], acc: '#f4b860', ink: '#fbe8c6', motif: 'curtain' },
    { title: 'THE GLASS', sub: 'HORIZON', bg: ['#0b1e2d', '#24586e'], acc: '#f29f58', ink: '#f8f0dc', motif: 'lighthouse' },
    { title: 'SOLSTICE', sub: 'EXPRESS', bg: ['#1e120c', '#8a3a1b'], acc: '#ffd166', ink: '#fff3d6', motif: 'train' },
    { title: 'AMBER', sub: 'TIDE', bg: ['#131b26', '#2e4e5c'], acc: '#e88d4f', ink: '#f5e6cc', motif: 'cliff' },
    { title: 'CLOCKWORK', sub: 'HARBOR', bg: ['#1b1510', '#5a4122'], acc: '#e0a94f', ink: '#faeccf', motif: 'gears' },
    { title: 'RED', sub: 'MERIDIAN', bg: ['#2b090e', '#8e1c24'], acc: '#f5c77e', ink: '#fff0db', motif: 'sunburst' },
    { title: 'SILVER', sub: 'MONSOON', bg: ['#101824', '#394f6b'], acc: '#9fd3e8', ink: '#eef6fa', motif: 'umbrella' },
    { title: 'THE LAST', sub: 'LANTERN', bg: ['#140f1c', '#432759'], acc: '#ffbf5e', ink: '#ffeed1', motif: 'lantern' },
    { title: 'IRON', sub: 'CATHEDRAL', bg: ['#111317', '#38404d'], acc: '#d98c45', ink: '#f2e6d5', motif: 'arch' },
    { title: 'PAPER', sub: 'ECLIPSE', bg: ['#17111a', '#4d2036'], acc: '#f6d27a', ink: '#fff4de', motif: 'eclipse' },
    { title: 'MIDNIGHT', sub: 'ASTORIA', bg: ['#09121e', '#1d3b5c'], acc: '#f7b267', ink: '#fff1d9', motif: 'skyline' },
    { title: 'COPPER', sub: 'SKY', bg: ['#26120c', '#8c3f21'], acc: '#f4c06f', ink: '#fff0d8', motif: 'biplane' },
    { title: 'WINTER', sub: 'SIGNAL', bg: ['#0f1d24', '#355c69'], acc: '#ef7b57', ink: '#f7f1e3', motif: 'tower' },
    { title: 'SUNKEN', sub: 'OPERA', bg: ['#091f21', '#1a5c54'], acc: '#f0b65b', ink: '#f7edd4', motif: 'diver' },
    { title: 'ECHO', sub: 'CANYON', bg: ['#2a130b', '#9c4b24'], acc: '#ffd27d', ink: '#fff2d9', motif: 'mesa' },
    { title: 'GOLDEN', sub: 'TREMOR', bg: ['#1d140a', '#6b4714'], acc: '#ffd978', ink: '#fff6e0', motif: 'stair' }
  ];

  specs.forEach((sp, idx) => {
    const gx = (idx % cols) * pw;
    const gy = Math.floor(idx / cols) * ph;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.beginPath();
    ctx.rect(0, 0, pw, ph);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, 0, 0, ph);
    grad.addColorStop(0, sp.bg[0]);
    grad.addColorStop(0.68, sp.bg[1]);
    grad.addColorStop(1, '#0c0809');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, pw, ph);

    // Painterly geometric art motif per poster
    ctx.fillStyle = sp.acc;
    ctx.strokeStyle = sp.acc;
    if (sp.motif === 'lighthouse' || sp.motif === 'tower') {
      ctx.globalAlpha = 0.25;
      ctx.beginPath(); ctx.moveTo(128, 125); ctx.lineTo(260, 40); ctx.lineTo(260, 175); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(128, 125); ctx.lineTo(-10, 60); ctx.lineTo(-10, 165); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(116, 260); ctx.lineTo(123, 118); ctx.lineTo(133, 118); ctx.lineTo(140, 260); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sp.ink;
      ctx.beginPath(); ctx.arc(128, 116, 10, 0, Math.PI * 2); ctx.fill();
    } else if (sp.motif === 'sunburst' || sp.motif === 'eclipse') {
      ctx.globalAlpha = 0.22;
      for (let r = 0; r < 14; r++) {
        const a = (r / 14) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(128, 152);
        ctx.lineTo(128 + Math.cos(a) * 190, 152 + Math.sin(a) * 190);
        ctx.lineTo(128 + Math.cos(a + 0.14) * 190, 152 + Math.sin(a + 0.14) * 190);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(128, 152, 54, 0, Math.PI * 2); ctx.fill();
      if (sp.motif === 'eclipse') {
        ctx.fillStyle = sp.bg[0];
        ctx.beginPath(); ctx.arc(140, 146, 46, 0, Math.PI * 2); ctx.fill();
      }
    } else if (sp.motif === 'skyline' || sp.motif === 'arch') {
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(128, 130, 62, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#0d0a0c';
      const hs = [120, 165, 195, 145, 210, 160, 130];
      hs.forEach((h, bi) => ctx.fillRect(26 + bi * 30, 275 - h * 0.6, 26, h * 0.6));
      ctx.fillStyle = sp.acc;
      for (let w = 0; w < 18; w++) ctx.fillRect(36 + ((w * 29) % 180), 165 + ((w * 17) % 90), 5, 8);
    } else if (sp.motif === 'train' || sp.motif === 'biplane') {
      ctx.globalAlpha = 0.3;
      ctx.beginPath(); ctx.arc(170, 120, 56, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#110c0b';
      ctx.beginPath(); ctx.moveTo(28, 250); ctx.lineTo(135, 162); ctx.lineTo(225, 250); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sp.acc;
      ctx.beginPath(); ctx.arc(134, 178, 14, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.28;
      ctx.beginPath(); ctx.moveTo(134, 178); ctx.lineTo(35, 260); ctx.lineTo(230, 260); ctx.closePath(); ctx.fill();
    } else if (sp.motif === 'gears' || sp.motif === 'lantern') {
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(128, 155, 58, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(128, 155, 34, 0, Math.PI * 2); ctx.stroke();
      for (let t = 0; t < 12; t++) {
        const a = (t / 12) * Math.PI * 2;
        ctx.fillRect(128 + Math.cos(a) * 60 - 5, 155 + Math.sin(a) * 60 - 5, 10, 10);
      }
      ctx.fillStyle = sp.ink;
      ctx.beginPath(); ctx.arc(128, 155, 14, 0, Math.PI * 2); ctx.fill();
    } else {
      // Sweeping horizon curves / mesa / cliff / stair / umbrella / diver / curtain
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(128, 118, 52, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#0e0a0b';
      ctx.beginPath();
      ctx.moveTo(0, 265);
      ctx.quadraticCurveTo(70, 170 + (idx % 3) * 18, 132, 210);
      ctx.quadraticCurveTo(190, 240, 256, 175);
      ctx.lineTo(256, 285); ctx.lineTo(0, 285); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = sp.acc;
      ctx.fillRect(58, 222, 140, 4);
    }

    // Archival paper grain + vignette
    ctx.globalAlpha = 0.14;
    for (let g = 0; g < 160; g++) {
      ctx.fillStyle = g % 2 ? '#ffffff' : '#000000';
      ctx.fillRect((g * 67 + idx * 13) % pw, (g * 97 + idx * 29) % ph, 2, 2);
    }
    ctx.globalAlpha = 1;
    const vig = ctx.createRadialGradient(pw * 0.5, ph * 0.45, 45, pw * 0.5, ph * 0.5, 220);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, pw, ph);

    // Cream poster border
    ctx.strokeStyle = sp.ink;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, pw - 20, ph - 20);

    // Fictional typography block
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = sp.ink;
    ctx.textAlign = 'center';
    ctx.font = idx % 2 === 0 ? 'bold 21px Georgia, serif' : 'bold 22px Impact, sans-serif';
    ctx.fillText(sp.title, pw * 0.5, 314);
    ctx.fillStyle = sp.acc;
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(sp.sub, pw * 0.5, 343);

    // Micro credit bars
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = sp.ink;
    ctx.fillRect(46, 355, 164, 2);
    ctx.font = '8px monospace';
    ctx.fillText('KINEMA PICTURES  •  MCMXXVIII', pw * 0.5, 368);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createFilmStripTextures() {
  const w = 1024, h = 256;
  const col = document.createElement('canvas');
  col.width = w; col.height = h;
  const cCtx = col.getContext('2d');

  const alp = document.createElement('canvas');
  alp.width = w; alp.height = h;
  const aCtx = alp.getContext('2d');

  // Solid celluloid base (alpha white = opaque)
  cCtx.fillStyle = '#090707';
  cCtx.fillRect(0, 0, w, h);
  aCtx.fillStyle = '#ffffff';
  aCtx.fillRect(0, 0, w, h);

  // 4 backlit photographic frames across 1024px
  const frameW = 256;
  const palettes = [
    ['#2b160c', '#d8823c', '#ffd796'],
    ['#101d28', '#42768c', '#f5b873'],
    ['#241118', '#9c3648', '#f6c37f'],
    ['#17150e', '#7a5c28', '#ffe3a3']
  ];

  for (let f = 0; f < 4; f++) {
    const fx = f * frameW;
    const [dark, mid, bright] = palettes[f];
    const g = cCtx.createRadialGradient(fx + 128, 128, 16, fx + 128, 128, 120);
    g.addColorStop(0, bright);
    g.addColorStop(0.5, mid);
    g.addColorStop(1, dark);
    cCtx.fillStyle = g;
    cCtx.fillRect(fx + 12, 50, frameW - 24, 156);

    // Silhouette subject inside each backlit frame
    cCtx.fillStyle = '#0c0807';
    if (f === 0) {
      cCtx.fillRect(fx + 96, 102, 64, 104);
      cCtx.fillStyle = bright;
      cCtx.fillRect(fx + 114, 114, 28, 55);
    } else if (f === 1) {
      cCtx.beginPath();
      cCtx.arc(fx + 128, 128, 34, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.fillStyle = bright;
      cCtx.beginPath();
      cCtx.arc(fx + 128, 128, 16, 0, Math.PI * 2);
      cCtx.fill();
    } else if (f === 2) {
      cCtx.beginPath();
      cCtx.moveTo(fx + 20, 206); cCtx.lineTo(fx + 90, 112); cCtx.lineTo(fx + 166, 206);
      cCtx.fill();
    } else {
      for (let b = 0; b < 5; b++) cCtx.fillRect(fx + 38 + b * 36, 128 - (b % 3) * 18, 22, 80 + (b % 3) * 18);
    }

    // Subtle film code markings
    cCtx.fillStyle = '#b97b3e';
    cCtx.font = 'bold 11px monospace';
    cCtx.fillText(`KINEMA 35  ${34 + f}A`, fx + 24, 42);
    cCtx.fillText(`► ${104 + f}`, fx + 190, 222);

    // 8 sprocket perforations per frame top & bottom -> punched black alpha holes
    for (let p = 0; p < 8; p++) {
      const px = fx + 8 + p * 32;
      for (const py of [10, 222]) {
        cCtx.fillStyle = '#000000';
        cCtx.fillRect(px, py, 18, 24);
        aCtx.fillStyle = '#000000';
        aCtx.fillRect(px, py, 18, 24);
      }
    }
  }

  const colorMap = new THREE.CanvasTexture(col);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.anisotropy = 8;

  const alphaMap = new THREE.CanvasTexture(alp);
  alphaMap.wrapS = THREE.RepeatWrapping;
  alphaMap.wrapT = THREE.ClampToEdgeWrapping;
  alphaMap.anisotropy = 8;

  return { colorMap, alphaMap };
}

function createSpokedReel(silverMat, brassMat, filmCoilMat) {
  const group = new THREE.Group();
  const outerR = 0.50, hubR = 0.125;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.045, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const spokes = 5;
  for (let i = 0; i < spokes; i++) {
    const a0 = (i / spokes) * Math.PI * 2 + 0.16;
    const a1 = ((i + 1) / spokes) * Math.PI * 2 - 0.16;
    const p = new THREE.Path();
    p.absarc(0, 0, 0.425, a0, a1, false);
    p.absarc(0, 0, 0.155, a1, a0, true);
    p.closePath();
    shape.holes.push(p);
  }

  const flangeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 36
  });
  const rimGeo = new THREE.TorusGeometry(0.508, 0.015, 12, 56);
  const hubGeo = new THREE.CylinderGeometry(hubR, hubR, 0.15, 28);
  hubGeo.rotateX(Math.PI * 0.5);

  const mFront = new THREE.Matrix4().makeTranslation(0, 0, 0.062);
  const mBack = new THREE.Matrix4().makeTranslation(0, 0, -0.074);
  const mRimF = new THREE.Matrix4().makeTranslation(0, 0, 0.068);
  const mRimB = new THREE.Matrix4().makeTranslation(0, 0, -0.068);

  const silverMerged = mergeParts([
    { geo: flangeGeo, matrix: mFront },
    { geo: flangeGeo, matrix: mBack },
    { geo: rimGeo, matrix: mRimF },
    { geo: rimGeo, matrix: mRimB },
    { geo: hubGeo }
  ]);
  flangeGeo.dispose(); rimGeo.dispose(); hubGeo.dispose();
  const reelMetal = new THREE.Mesh(silverMerged, silverMat);
  reelMetal.castShadow = true;
  reelMetal.receiveShadow = true;
  group.add(reelMetal);

  const nut = new THREE.CylinderGeometry(0.055, 0.065, 0.185, 12);
  nut.rotateX(Math.PI * 0.5);
  const nutMesh = new THREE.Mesh(nut, brassMat);
  group.add(nutMesh);

  const coilGeo = new THREE.CylinderGeometry(0.355, 0.355, 0.115, 44);
  coilGeo.rotateX(Math.PI * 0.5);
  const coilMesh = new THREE.Mesh(coilGeo, filmCoilMat);
  coilMesh.castShadow = true;
  group.add(coilMesh);

  return group;
}

function createProjector(mats) {
  const root = new THREE.Group();
  root.position.copy(PROJ_POS);
  root.lookAt(GLOBE_POS);

  const gunmetalParts = [];
  const brassParts = [];

  // Main stepped housing
  const body = new RoundedBoxGeometry(0.56, 0.66, 0.78, 4, 0.04);
  gunmetalParts.push({ geo: body, matrix: new THREE.Matrix4().makeTranslation(0, 0, 0) });

  // Lamp-house rear turret & cooling louver fins
  const lampHouse = new RoundedBoxGeometry(0.46, 0.54, 0.52, 3, 0.035);
  gunmetalParts.push({ geo: lampHouse, matrix: new THREE.Matrix4().makeTranslation(0, -0.02, -0.58) });

  const chimney = new THREE.CylinderGeometry(0.14, 0.18, 0.24, 24);
  gunmetalParts.push({ geo: chimney, matrix: new THREE.Matrix4().makeTranslation(0, 0.35, -0.58) });
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.CylinderGeometry(0.19 - i * 0.008, 0.19 - i * 0.008, 0.014, 24);
    gunmetalParts.push({ geo: fin, matrix: new THREE.Matrix4().makeTranslation(0, 0.27 + i * 0.034, -0.58) });
  }

  // Side cooling louvers & reel support arms
  for (let i = 0; i < 7; i++) {
    const louver = new THREE.BoxGeometry(0.025, 0.28, 0.03);
    gunmetalParts.push({ geo: louver, matrix: new THREE.Matrix4().makeTranslation(0.285, 0.0, -0.74 + i * 0.055) });
  }
  const upperArm = new RoundedBoxGeometry(0.09, 0.62, 0.14, 2, 0.015);
  gunmetalParts.push({
    geo: upperArm,
    matrix: new THREE.Matrix4().makeTranslation(-0.29, 0.45, -0.20).multiply(new THREE.Matrix4().makeRotationX(-0.35))
  });
  const lowerArm = new RoundedBoxGeometry(0.09, 0.58, 0.14, 2, 0.015);
  gunmetalParts.push({
    geo: lowerArm,
    matrix: new THREE.Matrix4().makeTranslation(-0.29, -0.45, 0.14).multiply(new THREE.Matrix4().makeRotationX(-0.35))
  });

  // Cradle yoke & pedestal stem
  const yoke = new RoundedBoxGeometry(0.68, 0.11, 0.46, 3, 0.02);
  gunmetalParts.push({ geo: yoke, matrix: new THREE.Matrix4().makeTranslation(0, -0.39, -0.06) });

  // Stepped lens barrel (along +Z)
  const barrelPoints = [
    new THREE.Vector2(0.20, 0.36),
    new THREE.Vector2(0.20, 0.48),
    new THREE.Vector2(0.17, 0.50),
    new THREE.Vector2(0.17, 0.72),
    new THREE.Vector2(0.155, 0.74),
    new THREE.Vector2(0.155, 0.90),
    new THREE.Vector2(0.195, 0.99),
    new THREE.Vector2(0.185, 1.00),
    new THREE.Vector2(0.145, 0.91),
    new THREE.Vector2(0.145, 0.36)
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPoints, 40);
  barrelGeo.rotateX(Math.PI * 0.5);
  gunmetalParts.push({ geo: barrelGeo });

  // Brass accents: lens bezel rings, knobs, gate plate, rivets
  for (const rz of [0.49, 0.73, 0.95]) {
    const r = rz > 0.9 ? 0.198 : rz > 0.7 ? 0.176 : 0.206;
    const ring = new THREE.TorusGeometry(r, 0.012, 10, 40);
    brassParts.push({ geo: ring, matrix: new THREE.Matrix4().makeTranslation(0, 0, rz) });
  }
  const gatePlate = new RoundedBoxGeometry(0.03, 0.36, 0.26, 2, 0.008);
  brassParts.push({ geo: gatePlate, matrix: new THREE.Matrix4().makeTranslation(-0.295, -0.04, 0.18) });

  for (const [kx, ky, kz] of [[-0.31, 0.18, 0.04], [-0.31, -0.22, 0.26], [0.30, 0.12, 0.14]]) {
    const knob = new THREE.CylinderGeometry(0.042, 0.046, 0.05, 16);
    knob.rotateZ(Math.PI * 0.5);
    brassParts.push({ geo: knob, matrix: new THREE.Matrix4().makeTranslation(kx, ky, kz) });
  }

  const bodyMesh = new THREE.Mesh(mergeParts(gunmetalParts), mats.gunmetal);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  const brassMesh = new THREE.Mesh(mergeParts(brassParts), mats.brass);
  brassMesh.castShadow = true;
  root.add(brassMesh);

  // Twin spinning spoked reels facing -X (camera side)
  const reelUpper = createSpokedReel(mats.silver, mats.brass, mats.filmCoil);
  reelUpper.position.set(-0.37, 0.73, -0.32);
  reelUpper.rotation.y = Math.PI * 0.5;
  root.add(reelUpper);

  const reelLower = createSpokedReel(mats.silver, mats.brass, mats.filmCoil);
  reelLower.position.set(-0.37, -0.71, 0.24);
  reelLower.rotation.y = Math.PI * 0.5;
  root.add(reelLower);

  // Toothed brass sprockets along the gate path
  const sprockets = [];
  const spGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16);
  spGeo.rotateZ(Math.PI * 0.5);
  for (const [sx, sy, sz] of [[-0.32, 0.10, 0.22], [-0.32, -0.14, 0.22], [-0.32, 0.22, -0.02]]) {
    const sp = new THREE.Mesh(spGeo, mats.brass);
    sp.position.set(sx, sy, sz);
    root.add(sp);
    sprockets.push(sp);
  }

  // Multi-coated optical lens elements inside barrel
  const frontGlass = new THREE.Mesh(new THREE.SphereGeometry(0.146, 32, 20), mats.lensGlass);
  frontGlass.scale.set(1, 1, 0.22);
  frontGlass.position.set(0, 0, 0.90);
  root.add(frontGlass);

  const rearGlass = new THREE.Mesh(new THREE.SphereGeometry(0.142, 28, 18), mats.lensGlass);
  rearGlass.scale.set(1, 1, 0.25);
  rearGlass.position.set(0, 0, 0.68);
  root.add(rearGlass);

  // Coiled glowing tungsten filament + lamp core deep in barrel
  const coilPts = [];
  for (let i = 0; i <= 80; i++) {
    const p = i / 80;
    const ang = p * Math.PI * 10;
    const r = 0.036 * Math.sin(p * Math.PI * 0.8 + 0.3);
    coilPts.push(new THREE.Vector3((p - 0.5) * 0.11, Math.cos(ang) * r, 0.50 + Math.sin(ang) * r));
  }
  const filamentGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 80, 0.0042, 8, false);
  const filamentMesh = new THREE.Mesh(filamentGeo, mats.filament);
  root.add(filamentMesh);

  const lampCore = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 16), mats.lampCore);
  lampCore.position.set(0, 0, 0.46);
  root.add(lampCore);

  // Volumetric projection beam (additive custom shader cones)
  const beamUniforms = {
    uShutter: { value: 0.4 },
    uTime: { value: 0 }
  };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uShutter;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float along = 1.0 - vUv.y;
        float axial = smoothstep(0.0, 0.08, along) * pow(1.0 - along, 1.45);
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.75);
        float flicker = 0.94 + 0.06 * sin(uTime * 19.0 + along * 5.0);
        float rays = 0.85 + 0.15 * sin(vUv.x * 37.699 + uTime * 0.45);
        float strength = (0.14 + 0.58 * uShutter) * axial * edge * flicker * rays;
        vec3 col = mix(vec3(1.0, 0.62, 0.25), vec3(1.0, 0.86, 0.62), 1.0 - along * 0.7);
        gl_FragColor = vec4(col * strength, strength);
      }
    `
  });

  const beamLen = 5.4;
  const outerBeamGeo = new THREE.CylinderGeometry(0.145, 1.72, beamLen, 44, 1, true);
  outerBeamGeo.translate(0, -beamLen * 0.5, 0);
  outerBeamGeo.rotateX(-Math.PI * 0.5);
  const outerBeam = new THREE.Mesh(outerBeamGeo, beamMat);
  outerBeam.position.set(0, 0, 0.93);
  root.add(outerBeam);

  const innerBeamGeo = new THREE.CylinderGeometry(0.09, 0.92, beamLen * 0.9, 32, 1, true);
  innerBeamGeo.translate(0, -beamLen * 0.45, 0);
  innerBeamGeo.rotateX(-Math.PI * 0.5);
  const innerBeam = new THREE.Mesh(innerBeamGeo, beamMat);
  innerBeam.position.set(0, 0, 0.93);
  root.add(innerBeam);

  // Pedestal base directly under projector
  const pedParts = [];
  const p1 = new RoundedBoxGeometry(0.95, 0.18, 0.95, 3, 0.03);
  pedParts.push({ geo: p1, matrix: new THREE.Matrix4().makeTranslation(PROJ_POS.x, FLOOR_Y + 0.09, PROJ_POS.z) });
  const p2 = new RoundedBoxGeometry(0.68, 0.22, 0.68, 3, 0.025);
  pedParts.push({ geo: p2, matrix: new THREE.Matrix4().makeTranslation(PROJ_POS.x, FLOOR_Y + 0.29, PROJ_POS.z) });
  const col = new THREE.CylinderGeometry(0.16, 0.22, 1.72, 24);
  pedParts.push({ geo: col, matrix: new THREE.Matrix4().makeTranslation(PROJ_POS.x, FLOOR_Y + 1.24, PROJ_POS.z) });
  const pedMesh = new THREE.Mesh(mergeParts(pedParts), mats.gunmetal);
  pedMesh.castShadow = true;
  pedMesh.receiveShadow = true;

  const pedCollar = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 10, 32), mats.brass);
  pedCollar.rotation.x = Math.PI * 0.5;
  pedCollar.position.set(PROJ_POS.x, FLOOR_Y + 0.44, PROJ_POS.z);

  return { root, pedMesh, pedCollar, reelUpper, reelLower, sprockets, beamUniforms };
}

function createPosterGlobe(mats, posterAtlas) {
  const root = new THREE.Group();
  root.position.copy(GLOBE_POS);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = THREE.MathUtils.degToRad(18.5);
  root.add(tiltGroup);

  const spinGroup = new THREE.Group();
  tiltGroup.add(spinGroup);

  // Luminous translucent inner core
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.96, 40, 28), mats.globeCore);
  spinGroup.add(coreMesh);

  // Individual rectangular 3D poster tiles arranged in latitude rings
  const R = 1.12;
  const tileW = 0.168, tileH = 0.252;
  const lats = [-66, -50, -34, -17, 0, 17, 34, 50, 66];
  const frameProto = new RoundedBoxGeometry(tileW + 0.016, tileH + 0.016, 0.016, 1, 0.004);
  const quadProto = new THREE.PlaneGeometry(tileW, tileH);

  const frameParts = [];
  const quadParts = [];
  const dummy = new THREE.Object3D();
  const outward = new THREE.Vector3();
  let tileIdx = 0;

  for (let r = 0; r < lats.length; r++) {
    const phi = THREE.MathUtils.degToRad(lats[r]);
    const ringR = R * Math.cos(phi);
    const nTiles = Math.max(6, Math.floor((2 * Math.PI * ringR) / (tileW + 0.044)));
    const phase = (r % 2) * (Math.PI / nTiles);

    for (let c = 0; c < nTiles; c++) {
      const theta = (c / nTiles) * Math.PI * 2 + phase;
      dummy.position.set(
        ringR * Math.sin(theta),
        R * Math.sin(phi),
        ringR * Math.cos(theta)
      );
      outward.copy(dummy.position).multiplyScalar(2);
      dummy.lookAt(outward);
      dummy.updateMatrix();

      frameParts.push({ geo: frameProto, matrix: dummy.matrix.clone() });

      // UV-mapped poster face offset slightly proud of backing frame
      const q = prepGeo(quadProto);
      const posterId = (tileIdx * 5 + r * 3) % 16;
      const ax = posterId % 4;
      const ay = 3 - Math.floor(posterId / 4);
      const u0 = ax * 0.25, v0 = ay * 0.25;
      const uvAttr = q.attributes.uv;
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, u0 + uvAttr.getX(i) * 0.25, v0 + uvAttr.getY(i) * 0.25);
      }
      const qMat = dummy.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.011));
      q.applyMatrix4(qMat);
      quadParts.push(q);
      tileIdx++;
    }
  }
  frameProto.dispose();
  quadProto.dispose();

  const framesMesh = new THREE.Mesh(mergeParts(frameParts), mats.brassDark);
  framesMesh.castShadow = true;
  framesMesh.receiveShadow = true;
  spinGroup.add(framesMesh);

  const posterMat = new THREE.MeshStandardMaterial({
    map: posterAtlas,
    emissiveMap: posterAtlas,
    emissive: new THREE.Color(0xffcfa0),
    emissiveIntensity: 0.92,
    roughness: 0.36,
    metalness: 0.08
  });
  const postersMesh = new THREE.Mesh(mergeParts(quadParts), posterMat);
  spinGroup.add(postersMesh);

  // Inner spinning gold equatorial & meridian bands
  const innerRingParts = [];
  for (const rx of [Math.PI * 0.5, 0]) {
    const band = new THREE.TorusGeometry(1.185, 0.010, 10, 72);
    innerRingParts.push({ geo: band, matrix: new THREE.Matrix4().makeRotationX(rx) });
  }
  const innerRingsMesh = new THREE.Mesh(mergeParts(innerRingParts), mats.brass);
  spinGroup.add(innerRingsMesh);

  // Stationary outer meridian cradle, polar finials, and floor pedestal
  const cradleParts = [];
  const meridian = new THREE.TorusGeometry(1.27, 0.024, 14, 96, Math.PI * 1.28);
  meridian.rotateZ(Math.PI * 0.36);
  cradleParts.push({ geo: meridian });

  const axisRod = new THREE.CylinderGeometry(0.014, 0.014, 2.58, 12);
  cradleParts.push({ geo: axisRod });

  for (const py of [1.29, -1.29]) {
    const cap = new THREE.ConeGeometry(0.045, 0.14, 16);
    if (py < 0) cap.rotateX(Math.PI);
    cradleParts.push({ geo: cap, matrix: new THREE.Matrix4().makeTranslation(0, py, 0) });
  }
  const cradleMesh = new THREE.Mesh(mergeParts(cradleParts), mats.brass);
  cradleMesh.castShadow = true;
  tiltGroup.add(cradleMesh);

  // Pedestal base under globe
  const standParts = [];
  const stem = new THREE.CylinderGeometry(0.065, 0.13, 1.08, 20);
  standParts.push({ geo: stem, matrix: new THREE.Matrix4().makeTranslation(0, FLOOR_Y - GLOBE_POS.y + 0.54, 0) });
  const base1 = new THREE.CylinderGeometry(0.46, 0.56, 0.14, 32);
  standParts.push({ geo: base1, matrix: new THREE.Matrix4().makeTranslation(0, FLOOR_Y - GLOBE_POS.y + 0.07, 0) });
  const base2 = new THREE.CylinderGeometry(0.26, 0.34, 0.12, 28);
  standParts.push({ geo: base2, matrix: new THREE.Matrix4().makeTranslation(0, FLOOR_Y - GLOBE_POS.y + 0.18, 0) });
  const standMesh = new THREE.Mesh(mergeParts(standParts), mats.brassDark);
  standMesh.castShadow = true;
  standMesh.receiveShadow = true;
  root.add(standMesh);

  return { root, spinGroup, posterMat };
}

function createFilmRibbon(filmTextures) {
  const pts = [
    new THREE.Vector3(2.65, -0.92, 4.10),
    new THREE.Vector3(1.45, -0.58, 2.75),
    new THREE.Vector3(0.05, -0.18, 1.55),
    new THREE.Vector3(-1.25, 0.10, 0.75),
    new THREE.Vector3(-1.82, 0.34, 0.05),
    new THREE.Vector3(-1.55, 0.92, -0.82),
    new THREE.Vector3(-0.45, 1.18, -1.32),
    new THREE.Vector3(0.85, 0.84, -1.25),
    new THREE.Vector3(1.96, 0.28, -0.12),
    new THREE.Vector3(1.42, -0.45, 1.18),
    new THREE.Vector3(-0.15, -0.78, 1.22),
    new THREE.Vector3(-0.98, -0.42, 0.25)
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const segs = 320;
  const halfW = 0.135;

  const positions = new Float32Array((segs + 1) * 2 * 3);
  const normals = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices = [];

  let prevTan = curve.getTangentAt(0).normalize();
  const side = new THREE.Vector3(0, 1, 0).cross(prevTan).normalize();
  const qRot = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tan).normalize();
    qRot.setFromUnitVectors(prevTan, tan);
    side.applyQuaternion(qRot).normalize();
    prevTan.copy(tan);

    // Gentle spiral twist around the globe region so frames catch the light
    const twist = Math.sin(t * Math.PI * 2.5) * 0.45;
    nrm.crossVectors(tan, side).normalize();
    offset.copy(side).multiplyScalar(Math.cos(twist)).addScaledVector(nrm, Math.sin(twist)).normalize();

    const pL = p.clone().addScaledVector(offset, -halfW);
    const pR = p.clone().addScaledVector(offset, halfW);
    const faceN = nrm.crossVectors(tan, offset).normalize();

    const vIdx = i * 2;
    positions.set([pL.x, pL.y, pL.z, pR.x, pR.y, pR.z], vIdx * 3);
    normals.set([faceN.x, faceN.y, faceN.z, faceN.x, faceN.y, faceN.z], vIdx * 3);
    uvs.set([t * 14.0, 0, t * 14.0, 1], vIdx * 2);

    if (i < segs) {
      const a = vIdx, b = vIdx + 1, c = vIdx + 2, d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.MeshStandardMaterial({
    map: filmTextures.colorMap,
    emissiveMap: filmTextures.colorMap,
    emissive: new THREE.Color(0xffb56b),
    emissiveIntensity: 1.05,
    alphaMap: filmTextures.alphaMap,
    alphaTest: 0.45,
    roughness: 0.22,
    metalness: 0.08,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return { mesh, mat };
}

function createTheaterShell(mats, floorTex) {
  const group = new THREE.Group();

  // Dark parquet stage floor + brass inlay rings
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.34,
    metalness: 0.08
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  group.add(floor);

  const inlayParts = [];
  for (const r of [1.85, 3.65, 6.20]) {
    const ring = new THREE.RingGeometry(r, r + 0.035, 72);
    ring.rotateX(-Math.PI * 0.5);
    inlayParts.push({ geo: ring, matrix: new THREE.Matrix4().makeTranslation(0, FLOOR_Y + 0.004, 0) });
  }
  group.add(new THREE.Mesh(mergeParts(inlayParts), mats.brass));

  // Deep burgundy pleated velvet curtains surrounding the apse (open at front +Z)
  const radSegs = 180, hSegs = 14;
  const curtainGeo = new THREE.CylinderGeometry(8.6, 8.8, 9.2, radSegs, hSegs, true, Math.PI * 0.42, Math.PI * 1.46);
  const pos = curtainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const wave = Math.sin(angle * 48) * 0.24 + Math.sin(angle * 24 + y * 0.25) * 0.09;
    const flare = (4.6 - y) * 0.015;
    pos.setX(i, (x / r) * (r + wave + flare));
    pos.setZ(i, (z / r) * (r + wave + flare));
  }
  curtainGeo.computeVertexNormals();
  const curtainMesh = new THREE.Mesh(curtainGeo, mats.velvet);
  curtainMesh.position.y = FLOOR_Y + 4.55;
  curtainMesh.receiveShadow = true;
  group.add(curtainMesh);

  // Gilded pelmet & Art-Deco fluted wall pilasters
  const archParts = [];
  const pelmet = new THREE.TorusGeometry(8.5, 0.14, 12, 84);
  pelmet.rotateX(Math.PI * 0.5);
  archParts.push({ geo: pelmet, matrix: new THREE.Matrix4().makeTranslation(0, FLOOR_Y + 8.6, 0) });

  for (let i = 0; i < 8; i++) {
    const a = Math.PI * 0.55 + (i / 7) * Math.PI * 1.25;
    const px = Math.cos(a) * 8.15;
    const pz = Math.sin(a) * 8.15;
    const pilaster = new THREE.CylinderGeometry(0.16, 0.20, 9.0, 12);
    archParts.push({ geo: pilaster, matrix: new THREE.Matrix4().makeTranslation(px, FLOOR_Y + 4.5, pz) });
  }
  group.add(new THREE.Mesh(mergeParts(archParts), mats.brassDark));

  return group;
}

function createDustParticles() {
  const count = 420;
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const t = (i * 0.6180339) % 1;
    const r = 0.25 + Math.pow(((i * 37) % 100) / 100, 0.6) * 1.8;
    const a = i * 2.39996;
    pos[i * 3] = -1.1 + t * 3.4 + Math.cos(a) * 0.25;
    pos[i * 3 + 1] = 0.15 + Math.sin(a) * r * 0.55;
    pos[i * 3 + 2] = -0.25 + t * 0.45 + Math.cos(a) * r * 0.65;
    seeds[i * 2] = (i % 97) / 97;
    seeds[i * 2 + 1] = 0.5 + ((i * 19) % 50) / 50;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));

  const uniforms = { uTime: { value: 0 }, uShutter: { value: 0.4 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.45 + aSeed.x * 6.283) * 0.18;
        p.x += cos(uTime * 0.32 + aSeed.y * 6.283) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((24.0 * aSeed.y) / -mv.z, 1.5, 9.0);
        vAlpha = 0.35 + 0.65 * sin(uTime * 1.3 + aSeed.x * 12.0) * 0.5 + 0.5;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uShutter;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float soft = smoothstep(0.5, 0.05, d);
        vec3 col = vec3(1.0, 0.80, 0.52);
        gl_FragColor = vec4(col, soft * vAlpha * (0.28 + 0.55 * uShutter));
      }
    `
  });

  return { points: new THREE.Points(geo, mat), uniforms };
}

function mapUtoCurveT(u) {
  // Smooth strictly-monotonic C1 PCHIP mapping:
  // u = 0 -> 0, 0.23 -> 1/3 (projector), 0.55 -> 2/3 (hero), 1.0 -> 1.0 (lens)
  const knotsX = [0.0, 0.23, 0.55, 1.0];
  const knotsY = [0.0, 1 / 3, 2 / 3, 1.0];
  const slopes = [1.4493, 1.2116, 0.8658, 0.7407];
  const uc = THREE.MathUtils.clamp(u, 0, 1);
  let seg = 2;
  if (uc < knotsX[1]) seg = 0;
  else if (uc < knotsX[2]) seg = 1;

  const h = knotsX[seg + 1] - knotsX[seg];
  const t = (uc - knotsX[seg]) / h;
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * knotsY[seg] + h10 * h * slopes[seg] + h01 * knotsY[seg + 1] + h11 * h * slopes[seg + 1];
}

export function build(scene) {
  scene.background = new THREE.Color(0x070305);
  scene.fog = new THREE.FogExp2(0x090407, 0.048);

  const brushedTex = createBrushedTexture();
  const floorTex = createFloorTexture();
  const posterAtlas = createPosterAtlasTexture();
  const filmTextures = createFilmStripTextures();

  const mats = {
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x1b1d21, roughness: 0.34, metalness: 0.82, roughnessMap: brushedTex
    }),
    silver: new THREE.MeshStandardMaterial({
      color: 0xd0d4dc, roughness: 0.20, metalness: 0.94, roughnessMap: brushedTex
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd4a455, roughness: 0.26, metalness: 0.88, roughnessMap: brushedTex
    }),
    brassDark: new THREE.MeshStandardMaterial({
      color: 0x5c4424, roughness: 0.38, metalness: 0.84, roughnessMap: brushedTex
    }),
    filmCoil: new THREE.MeshStandardMaterial({
      color: 0x160f0d, roughness: 0.16, metalness: 0.24
    }),
    velvet: new THREE.MeshPhysicalMaterial({
      color: 0x3b0915, roughness: 0.84, metalness: 0.04, sheen: 0.95,
      sheenColor: new THREE.Color(0x9c1e38), sheenRoughness: 0.55, side: THREE.DoubleSide
    }),
    lensGlass: new THREE.MeshPhysicalMaterial({
      color: 0xe6f2ff, roughness: 0.04, metalness: 0.0, transmission: 0.86,
      ior: 1.54, thickness: 0.22, iridescence: 1.0, iridescenceIOR: 1.35,
      iridescenceThicknessRange: [180, 480], transparent: true
    }),
    filament: new THREE.MeshStandardMaterial({
      color: 0xffd28a, emissive: new THREE.Color(0xffaa44), emissiveIntensity: 4.5, roughness: 0.2
    }),
    lampCore: new THREE.MeshStandardMaterial({
      color: 0xffe4b8, emissive: new THREE.Color(0xff9b38), emissiveIntensity: 3.2, roughness: 0.4
    }),
    globeCore: new THREE.MeshPhysicalMaterial({
      color: 0x3b2010, emissive: new THREE.Color(0xff8c32), emissiveIntensity: 0.85,
      roughness: 0.35, transmission: 0.35, thickness: 0.8
    })
  };

  scene.add(createTheaterShell(mats, floorTex));
  const projector = createProjector(mats);
  scene.add(projector.root, projector.pedMesh, projector.pedCollar);

  const globe = createPosterGlobe(mats, posterAtlas);
  scene.add(globe.root);

  const ribbon = createFilmRibbon(filmTextures);
  scene.add(ribbon.mesh);

  const dust = createDustParticles();
  scene.add(dust.points);

  // Lighting (4 lights total: <= 5, one 1024 shadow caster)
  const keySpot = new THREE.SpotLight(0xffb968, 28, 16, Math.PI * 0.22, 0.55, 1.4);
  keySpot.position.copy(PROJ_POS).add(new THREE.Vector3(0.85, 0.05, 0.16));
  keySpot.target = globe.root;
  keySpot.castShadow = true;
  keySpot.shadow.mapSize.set(1024, 1024);
  keySpot.shadow.camera.near = 0.4;
  keySpot.shadow.camera.far = 14;
  keySpot.shadow.bias = -0.0004;
  keySpot.shadow.normalBias = 0.02;
  scene.add(keySpot);

  const globeCoreLight = new THREE.PointLight(0xff993d, 6.5, 9.5, 1.5);
  globeCoreLight.position.copy(GLOBE_POS);
  scene.add(globeCoreLight);

  const coolRim = new THREE.DirectionalLight(0x5276bd, 1.35);
  coolRim.position.set(-4.5, 4.2, -5.0);
  scene.add(coolRim);

  const theaterAmb = new THREE.HemisphereLight(0x471a26, 0x10080a, 0.85);
  scene.add(theaterAmb);

  // Pre-allocated camera spline data & scratch vectors
  const camPts = Array.from({ length: 7 }, () => new THREE.Vector3());
  const lookPts = Array.from({ length: 7 }, () => new THREE.Vector3());
  const camCurve = new THREE.CatmullRomCurve3(camPts, false, 'centripetal', 0.5);
  const lookCurve = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal', 0.5);
  const heroDir = new THREE.Vector3(0.56, 0.055, 0.825).normalize();
  const curPos = new THREE.Vector3();
  const curLook = new THREE.Vector3();
  let lastAspect = -1;

  function configurePaths(aspect) {
    lastAspect = aspect;
    const isPortrait = aspect < 0.85;
    const heroFov = isPortrait ? 42 : 36;
    const targetFill = isPortrait ? 0.77 : .363;
    const heroDiameter = 2.38;
    const wNeeded = heroDiameter / targetFill;
    const hNeeded = wNeeded / Math.max(aspect, 0.38);
    const dHero = THREE.MathUtils.clamp(
      hNeeded / (2 * Math.tan(THREE.MathUtils.degToRad(heroFov * 0.5))),
      3.2,
      10.35
    );

    camPts[0].set(2.42, -0.64, 3.86);
    camPts[1].set(0.35, -0.15, 2.75);
    camPts[2].set(-1.35, isPortrait ? 0.60 : 0.55, isPortrait ? 2.15 : 1.85);
    camPts[3].set(isPortrait ? 0.78 : 0.65, isPortrait ? 0.72 : 0.62, isPortrait ? 4.30 : 3.15);
    camPts[4].copy(GLOBE_POS).addScaledVector(heroDir, dHero);
    camPts[5].set(-0.35, 0.32, isPortrait ? 1.62 : 1.35);
    camPts[6].set(-1.16, 0.20, -0.32);

    lookPts[0].set(0.15, -0.14, 1.25);
    lookPts[1].set(-1.35, 0.20, 0.15);
    lookPts[2].set(-2.05, 0.32, -0.45);
    lookPts[3].set(-0.55, 0.22, -0.15);
    lookPts[4].copy(GLOBE_POS);
    lookPts[5].set(-1.35, 0.22, -0.35);
    lookPts[6].set(-1.78, 0.24, -0.44);
  }

  return function update(camera, u, t, s) {
    const aspect = camera.aspect || 1.777;
    if (Math.abs(aspect - lastAspect) > 1e-4) configurePaths(aspect);

    const isPortrait = aspect < 0.85;
    const spin = s && typeof s.spin === 'number' ? s.spin : 0;
    const shutter = THREE.MathUtils.clamp(s && typeof s.shutter === 'number' ? s.shutter : 0.35, 0, 1);
    const uClamped = THREE.MathUtils.clamp(u, 0, 1);

    // Mechanical & optical animation driven by t and live controls
    projector.reelUpper.rotation.z = -t * 1.15;
    projector.reelLower.rotation.z = -t * 0.90;
    for (let i = 0; i < projector.sprockets.length; i++) {
      projector.sprockets[i].rotation.x = t * (i % 2 ? -3.4 : 3.4);
    }
    globe.spinGroup.rotation.y = t * 0.14 + spin;

    const filmScroll = -(t * 0.14) % 1;
    filmTextures.colorMap.offset.x = filmScroll;
    filmTextures.alphaMap.offset.x = filmScroll;

    // Shutter light & volumetric beam amplification
    const pulse = 1.0 + Math.sin(t * 21.0) * 0.025;
    projector.beamUniforms.uShutter.value = shutter;
    projector.beamUniforms.uTime.value = t;
    dust.uniforms.uShutter.value = shutter;
    dust.uniforms.uTime.value = t;

    mats.filament.emissiveIntensity = (2.4 + shutter * 9.5) * pulse;
    mats.lampCore.emissiveIntensity = (1.6 + shutter * 6.5) * pulse;
    mats.globeCore.emissiveIntensity = 0.65 + shutter * 0.75;
    globe.posterMat.emissiveIntensity = 0.72 + shutter * 0.62;
    ribbon.mat.emissiveIntensity = 0.85 + shutter * 0.55;
    keySpot.intensity = (15.0 + shutter * 30.0) * pulse;
    globeCoreLight.intensity = 4.8 + shutter * 5.2;

    // Smooth C1 camera move
    const ct = mapUtoCurveT(uClamped);
    camCurve.getPoint(ct, curPos);
    lookCurve.getPoint(ct, curLook);

    const baseFov = isPortrait ? 43 : 38;
    const heroFov = isPortrait ? 42 : 36;
    const wHero = Math.exp(-Math.pow((uClamped - 0.55) / 0.18, 2));
    const wEnd = THREE.MathUtils.smoothstep(uClamped, 0.75, 1.0);
    const fov = THREE.MathUtils.lerp(baseFov, heroFov, wHero) + wEnd * 9.0;

    camera.position.copy(curPos);
    camera.lookAt(curLook);
    const bank = Math.sin(uClamped * Math.PI * 2.0) * 0.036 * (1.0 - wHero * 0.9) * (1.0 - wEnd);
    camera.rotateZ(bank);
    camera.fov = fov;
    camera.updateProjectionMatrix();

    return Math.max(0.05, curPos.distanceTo(curLook));
  };
}
