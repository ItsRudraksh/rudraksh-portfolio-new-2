import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function lane(z) {
  const d = Math.max(0, -z - 1.3);
  if(z < -12.6){
    const blend=THREE.MathUtils.smoothstep(-z,12.6,14.35)
    return .72*THREE.MathUtils.lerp(Math.sin(d*.65),Math.sin(14.7*.65),blend)
  }
  return 0.72 * Math.sin(d * 0.65) * Math.sin(Math.min(1, d / 2) * Math.PI / 2);
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mergeSafe(list) {
  const norm = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  list.forEach((g) => g.dispose());
  return merged;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  g.addColorStop(0.0, 'rgba(255, 246, 224, 1.0)');
  g.addColorStop(0.16, 'rgba(255, 130, 38, 0.85)');
  g.addColorStop(0.45, 'rgba(241, 58, 10, 0.30)');
  g.addColorStop(1.0, 'rgba(241, 58, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePcbTextures() {
  const S = 2048;
  const cCol = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  cCol.width = cCol.height = S;
  cRgh.width = cRgh.height = S;
  const g = cCol.getContext('2d');
  const r = cRgh.getContext('2d');

  const wx = (x) => ((x + 15) / 30) * S;
  const wz = (z) => ((z + 28) / 38) * S;

  g.fillStyle = '#0d0f13';
  g.fillRect(0, 0, S, S);
  r.fillStyle = '#7c7c7c';
  r.fillRect(0, 0, S, S);

  // Subtle FR4 fiberglass weave + micro-etch texture
  g.strokeStyle = 'rgba(28, 32, 39, 0.32)';
  r.strokeStyle = '#686868';
  g.lineWidth = 1;
  r.lineWidth = 1;
  for (let i = 0; i < S; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
    if (i % 16 === 0) {
      r.beginPath(); r.moveTo(i, 0); r.lineTo(i, S); r.stroke();
    }
  }

  // Ground pour copper islands with hatched relief
  const rng = makeRng(99123);
  for (let i = 0; i < 64; i++) {
    const px = rng() * S;
    const pz = rng() * S;
    const pw = 60 + rng() * 190;
    const ph = 80 + rng() * 260;
    g.fillStyle = 'rgba(34, 29, 24, 0.42)';
    g.fillRect(px, pz, pw, ph);
    g.strokeStyle = 'rgba(130, 88, 52, 0.16)';
    g.lineWidth = 1.2;
    g.strokeRect(px, pz, pw, ph);
    r.fillStyle = '#5c5c5c';
    r.fillRect(px, pz, pw, ph);
  }

  // Fine 45-degree motherboard bus traces in gold/copper under soldermask
  for (let k = 0; k < 140; k++) {
    const side = k % 2 === 0 ? 1 : -1;
    const z0 = 8 - rng() * 34;
    const x0 = lane(z0) + side * (0.55 + rng() * 11.5);
    const len1 = 0.8 + rng() * 3.5;
    const diag = (0.3 + rng() * 1.1) * side;
    const len2 = 0.9 + rng() * 4.2;
    const isGold = rng() > 0.65;
    const count = 2 + Math.floor(rng() * 4);
    for (let t = 0; t < count; t++) {
      const off = t * 0.045 * side;
      g.strokeStyle = isGold ? 'rgba(196, 162, 92, 0.42)' : 'rgba(182, 108, 62, 0.36)';
      g.lineWidth = 1.6;
      r.strokeStyle = '#383838';
      r.lineWidth = 2.0;
      const drawPath = (ctx) => {
        ctx.beginPath();
        ctx.moveTo(wx(x0 + off), wz(z0));
        ctx.lineTo(wx(x0 + off), wz(z0 - len1));
        ctx.lineTo(wx(x0 + off + diag), wz(z0 - len1 - Math.abs(diag)));
        ctx.lineTo(wx(x0 + off + diag), wz(z0 - len1 - Math.abs(diag) - len2));
        ctx.stroke();
      };
      drawPath(g);
      drawPath(r);
    }
  }

  // Canyon shoulder etched gold guard rails & tick marks
  for (const side of [-1, 1]) {
    g.strokeStyle = 'rgba(212, 180, 117, 0.50)';
    g.lineWidth = 2.0;
    g.beginPath();
    for (let z = 2.0; z >= -14.2; z -= 0.1) {
      const x = lane(z) + side * 0.42;
      if (z === 2.0) g.moveTo(wx(x), wz(z));
      else g.lineTo(wx(x), wz(z));
    }
    g.stroke();

    // Fine measurement ticks along the central lane
    g.strokeStyle = 'rgba(218, 208, 188, 0.25)';
    g.lineWidth = 1.2;
    for (let z = 1.5; z >= -13.8; z -= 0.25) {
      const x = lane(z) + side * 0.44;
      const tick = (Math.round(z * 4) % 4 === 0) ? 0.12 : 0.05;
      g.beginPath();
      g.moveTo(wx(x), wz(z));
      g.lineTo(wx(x + side * tick), wz(z));
      g.stroke();
    }
  }

  // Silkscreen reference markers & test pads near the early macro zone
  g.fillStyle = 'rgba(214, 206, 190, 0.34)';
  g.font = '600 13px monospace';
  const tags = ['TP01', 'CLK+', 'VREF', 'R104', 'C08', 'U12', 'GND', 'DIFF_A', 'BUS_01', 'LDO'];
  for (let i = 0; i < 48; i++) {
    const z = 1.8 - (i * 0.35);
    if (z < -14) break;
    const side = i % 2 === 0 ? 1 : -1;
    const x = lane(z) + side * (0.58 + (i % 3) * 0.48);
    if (z > -1.35 && z < 1.5 && Math.abs(x) < 1.1) continue;
    g.fillText(tags[i % tags.length], wx(x), wz(z));
  }

  // Subtle dark channel moat under main lane
  g.strokeStyle = '#07080a';
  g.lineWidth = 10;
  g.beginPath();
  for (let z = 0.8; z >= -16.0; z -= 0.08) {
    const x = lane(z);
    if (z === 0.8) g.moveTo(wx(x), wz(z));
    else g.lineTo(wx(x), wz(z));
  }
  g.stroke();

  const colorMap = new THREE.CanvasTexture(cCol);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;

  const roughMap = new THREE.CanvasTexture(cRgh);
  roughMap.anisotropy = 8;

  return { colorMap, roughMap };
}

function makeCpuTopTextures() {
  const S = 1024;
  const cCol = document.createElement('canvas');
  const cEms = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  cCol.width = cCol.height = S;
  cEms.width = cEms.height = S;
  cRgh.width = cRgh.height = S;

  const g = cCol.getContext('2d');
  const e = cEms.getContext('2d');
  const r = cRgh.getContext('2d');

  // Deep obsidian black ceramic background
  g.fillStyle = '#0a0b0e';
  g.fillRect(0, 0, S, S);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, S, S);
  r.fillStyle = '#262626';
  r.fillRect(0, 0, S, S);

  // Subtle micro-brushed horizontal texture on ceramic
  g.strokeStyle = 'rgba(255, 255, 255, 0.022)';
  g.lineWidth = 1;
  for (let y = 0; y < S; y += 3) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke();
  }

  // Fine champagne gold perimeter frames & corner alignment marks
  const drawFrame = (ctx, color, inset, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    const ch = 44;
    ctx.beginPath();
    ctx.moveTo(inset + ch, inset);
    ctx.lineTo(S - inset - ch, inset);
    ctx.lineTo(S - inset, inset + ch);
    ctx.lineTo(S - inset, S - inset - ch);
    ctx.lineTo(S - inset - ch, S - inset);
    ctx.lineTo(inset + ch, S - inset);
    ctx.lineTo(inset, S - inset - ch);
    ctx.lineTo(inset, inset + ch);
    ctx.closePath();
    ctx.stroke();
  };
  drawFrame(g, '#d6b572', 36, 4);
  drawFrame(g, '#b4904e', 56, 2);
  drawFrame(r, '#3a3a3a', 36, 6);
  drawFrame(e, '#66280d', 56, 2);

  // Etched radial micro-circuit channels feeding the center
  for (let i = 0; i < 8; i++) {
    const off = (i - 3.5) * 44;
    const drawBus = (ctx, col, lw) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(512 + off, 940); ctx.lineTo(512 + off, 735);
      ctx.moveTo(512 + off, 84); ctx.lineTo(512 + off, 285);
      ctx.moveTo(84, 512 + off); ctx.lineTo(255, 512 + off);
      ctx.moveTo(940, 512 + off); ctx.lineTo(769, 512 + off);
      ctx.stroke();
    };
    drawBus(g, 'rgba(214, 181, 114, 0.52)', 2.2);
    drawBus(e, 'rgba(241, 58, 10, 0.45)', 2.0);
  }

  // Central etched metallic gold "RK" facing sky, upright from +Z
  const drawRK = (ctx, fill, stroke, lw) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 29px monospace';
    ctx.fillStyle = fill;
    // The initials are beveled metal geometry.
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      // Keep the ceramic clear behind the physical insert.
    }
    // Crisp secondary '01' badge & technical hairline
    // Small laser-engraved signature.
    ctx.fillStyle = fill;
    ctx.font='500 29px monospace'; ctx.fillText('R U D R A K S H   K A P O O R', 512, 684);
    ctx.restore();
  };
  drawRK(g, '#e0bf7a', '#f7dfb0', 2);
  drawRK(r, '#1c1c1c', null, 0);
  drawRK(e, '#ff6822', '#ffaa55', 3);

  // Subtle corner Pin-1 triangle (front-left)
  g.fillStyle = '#e0bf7a';
  g.beginPath();
  g.moveTo(74, 950); g.lineTo(118, 950); g.lineTo(74, 906);
  g.closePath();
  g.fill();

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(cEms);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 8;

  const roughMap = new THREE.CanvasTexture(cRgh);
  roughMap.anisotropy = 8;

  return { map, emissiveMap, roughMap };
}

function buildTraceGeometry(traces) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const aS = [];
  const aKind = [];
  const indices = [];
  let vBase = 0;

  for (const tr of traces) {
    const pts = tr.pts;
    const hw = tr.halfWidth;
    const kind = tr.kind;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;

      positions.push(
        p.x - nx * hw, p.y, p.z - nz * hw,
        p.x + nx * hw, p.y, p.z + nz * hw
      );
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, i / (pts.length - 1), 1, i / (pts.length - 1));
      aS.push(p.s, p.s);
      aKind.push(kind, kind);

      if (i > 0) {
        const a = vBase + (i - 1) * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    vBase += pts.length * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(aKind, 1));
  geo.setIndex(indices);
  return geo;
}

export function buildBoard(scene) {
  const rng = makeRng(0x4b5201);
  const root = new THREE.Group();
  root.name = 'boardRoot';
  scene.add(root);

  // Materials (sRGB hex, audiophile luxury palette)
  const mGraphite = new THREE.MeshStandardMaterial({
    color: 0x131519, metalness: 0.35, roughness: 0.42
  });
  const mAnodized = new THREE.MeshStandardMaterial({
    color: 0x181a20, metalness: 0.78, roughness: 0.28
  });
  const mGold = new THREE.MeshStandardMaterial({
    color: 0xd4b475, metalness: 0.94, roughness: 0.20
  });
  const mCopper = new THREE.MeshStandardMaterial({
    color: 0xc97848, metalness: 0.91, roughness: 0.24
  });
  const mSilver = new THREE.MeshStandardMaterial({
    color: 0xd9dde3, metalness: 0.93, roughness: 0.19
  });
  const mIvory = new THREE.MeshStandardMaterial({
    color: 0xebe5d8, metalness: 0.05, roughness: 0.32
  });
  const mChoke = new THREE.MeshStandardMaterial({
    color: 0x22252b, metalness: 0.45, roughness: 0.56
  });
  const mLed = new THREE.MeshStandardMaterial({
    color: 0xf13a0a, emissive: 0xf13a0a, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.1
  });

  // 1. PCB Substrate Ground (x[-15,15], z +10..-28, y=0)
  const pcbTex = makePcbTextures();
  const mPcb = new THREE.MeshStandardMaterial({
    map: pcbTex.colorMap,
    envMapIntensity: 0.25,
    bumpMap: pcbTex.roughMap,
    bumpScale: 0.004,
    metalness: 0.18,
    roughness: 0.59
  });
  const pcbGeo = new THREE.PlaneGeometry(30, 38, 1, 1);
  const pcb = new THREE.Mesh(pcbGeo, mPcb);
  pcb.rotation.x = -Math.PI / 2;
  pcb.position.set(0, 0, -9);
  pcb.receiveShadow = true;
  root.add(pcb);

  // 2. Central Starting Gold Via at (0, y=0.03, 0.66)
  const viaGroup = new THREE.Group();
  viaGroup.position.set(0, 0, 0.66);
  const startRingGeo = new THREE.TorusGeometry(0.052, 0.015, 14, 32);
  startRingGeo.rotateX(Math.PI / 2);
  startRingGeo.scale(1, 0.65, 1);
  const startRing = new THREE.Mesh(startRingGeo, mGold);
  startRing.position.y = 0.0205; // top sits cleanly at y = 0.030
  viaGroup.add(startRing);
  const startPad = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.012, 32), mGold);
  startPad.position.y = 0.006;
  viaGroup.add(startPad);
  const startBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.016, 20),
    new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.8, metalness: 0.2 })
  );
  startBore.position.y = 0.009;
  viaGroup.add(startBore);
  root.add(viaGroup);

  // 3. Animated Copper Traces (Main Canyon Path + Branches + CPU Fan-out Waves)
  const traceUniforms = {
    uHead: { value: 0 },
    uPower: { value: 1 },
    uTime: { value: 0 }
  };
  const mAnimTrace = new THREE.MeshStandardMaterial({
    color: 0xc97848,
    metalness: 0.90,
    roughness: 0.24
  });
  mAnimTrace.onBeforeCompile = (shader) => {
    shader.uniforms.uHead = traceUniforms.uHead;
    shader.uniforms.uPower = traceUniforms.uPower;
    shader.uniforms.uTime = traceUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aS;\nattribute float aKind;\nvarying float vS;\nvarying float vKind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvS = aS;\nvKind = aKind;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vS;\nvarying float vKind;\nuniform float uHead;\nuniform float uPower;\nuniform float uTime;`)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        vec3 pulseCol = vec3(0.0);
        if (vKind < 1.5) {
          float db = uHead - vS;
          float pre = exp(-abs(db) * 18.0);
          float inTrail = step(0.0, db);
          float tip = exp(-max(0.0, db) * 10.5) * inTrail;
          float tail = exp(-max(0.0, db) * 1.15) * inTrail;
          float ember = 0.14 * smoothstep(0.0, 0.35, db) * exp(-max(0.0, db) * 0.08);
          float branchDim = mix(1.0, 0.72, step(0.5, vKind));
          vec3 cHot = vec3(1.0, 0.93, 0.78);
          vec3 cHero = vec3(1.0, 0.077, 0.003);
          pulseCol = (cHot * (tip * 5.5 + pre * 3.5) + cHero * (tail * 6.3 + ember*1.6)) * branchDim * uPower;
        } else {
          float wProg = max(0.0, uTime - 12.74)*2.35;
          float wFront = wProg * 3.85;
          float mask = smoothstep(0.0, 0.25, wProg);
          float wave1 = exp(-pow(abs(vS - wFront) * 1.15, 2.0));
          float wave2 = exp(-pow(abs(vS - (wFront - 2.6)) * 1.35, 2.0)) * 0.65;
          float baseGlow = (1.0 - smoothstep(wFront - 0.8, wFront + 0.3, vS)) * 0.34;
          vec3 cHero = vec3(1.0, 0.077, 0.003);
          vec3 cGold = vec3(1.0, 0.72, 0.32);
          pulseCol = (cHero * (wave1 * 2.3 + wave2 * 1.4 + baseGlow) + cGold * wave1 * 0.85) * mask * uPower;
        }
        totalEmissiveRadiance += pulseCol;
      `);
  };

  const traces = [];
  // Main path: z = 0.66 down to -13.92 at y = 0.026, climbs CPU bevel to feed RK bus
  const mainPts = [];
  for (let i = 0; i <= 260; i++) {
    const t = i / 260;
    const z = 0.66 - t * 14.58;
    const s = 0.66 - z;
    mainPts.push({ x: lane(z), y: 0.026, z, s });
  }
  for (let i = 1; i <= 24; i++) {
    const u = i / 24;
    const z = -13.92 - u * 1.32;
    const s = 0.66 - z;
    const y = z > -14.32 ? 0.026 + Math.min(1, (-13.92 - z) / 0.40) * 0.427 : 0.453;
    mainPts.push({ x: lane(z), y, z, s });
  }
  traces.push({ pts: mainPts, halfWidth: 0.027, kind: 0 });

  // 34 branching circuit leads peeling off main trace with 45-degree bends
  for (let b = 0; b < 34; b++) {
    const zStart = -1.45 - b * 0.36;
    if (zStart < -13.7) break;
    const side = b % 2 === 0 ? 1 : -1;
    const xStart = lane(zStart);
    const s0 = 0.66 - zStart;
    const d1 = 0.22 + (b % 3) * 0.08;
    const d2 = 0.35 + (b % 4) * 0.22;
    const pts = [
      { x: xStart, y: 0.024, z: zStart, s: s0 },
      { x: xStart + side * d1, y: 0.024, z: zStart - d1, s: s0 + d1 * 1.414 },
      { x: xStart + side * (d1 + d2), y: 0.024, z: zStart - d1, s: s0 + d1 * 1.414 + d2 },
      { x: xStart + side * (d1 + d2 + 0.16), y: 0.024, z: zStart - d1 - 0.16, s: s0 + d1 * 1.414 + d2 + 0.22 }
    ];
    traces.push({ pts, halfWidth: 0.011, kind: 1 });
  }

  // 28 radiating CPU fan-out traces (light up in waves when head > 14)
  const cpuCx = lane(-16);
  const cpuCz = -16;
  for (let k = 0; k < 28; k++) {
    const ang = (k / 28) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    // Snap predominantly orthogonal / 45 deg segments
    const r0 = 1.98;
    const r1 = 2.65 + (k % 3) * 0.4;
    const r2 = 5.4 + (k % 4) * 1.1;
    const pts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const rad = r0 + f * (r2 - r0);
      const bend = f > 0.35 ? 0.25 * Math.sin(ang * 4) * (f - 0.35) : 0;
      const px = cpuCx + dx * rad - dz * bend;
      const pz = cpuCz + dz * rad + dx * bend;
      // Keep fanout clear of front canyon centerline
      if (pz > -14.1 && Math.abs(px - lane(pz)) < 0.35) break;
      pts.push({ x: px, y: 0.024, z: pz, s: rad - r0 });
    }
    if (pts.length >= 4) traces.push({ pts, halfWidth: 0.016, kind: 2 });
  }

  const traceMesh = new THREE.Mesh(buildTraceGeometry(traces), mAnimTrace);
  root.add(traceMesh);

  // 4. Leading Spark & Subtle Additive Glow
  const sparkGeo = new THREE.SphereGeometry(0.023, 20, 14);
  sparkGeo.scale(1.0, 0.72, 2.8);
  const mSpark = new THREE.MeshBasicMaterial({ color: 0xfff3d8, toneMapped: false });
  mSpark.color.setRGB(14,8,2.2);
  const sparkMesh = new THREE.Mesh(sparkGeo, mSpark);
  root.add(sparkMesh);

  const glowTex = makeGlowTexture();
  const mGlow = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkGlow = new THREE.Sprite(mGlow);
  sparkGlow.scale.set(0.42, 0.42, 1);
  root.add(sparkGlow);

  const viaGlow = new THREE.Sprite(mGlow.clone());
  viaGlow.position.set(0, 0.04, 0.66);
  viaGlow.scale.set(0.28, 0.28, 1);
  root.add(viaGlow);

  // 5. Enormous Central Black Ceramic CPU Monument at z = -16, x = lane(-16)
  const cpuGroup = new THREE.Group();
  cpuGroup.position.set(cpuCx, 0, cpuCz);
  root.add(cpuGroup);

  const cpuSubstrate = new THREE.Mesh(new RoundedBoxGeometry(3.98, 0.11, 3.98, 3, 0.025), mGraphite);
  cpuSubstrate.position.y = 0.055;
  cpuSubstrate.castShadow = true;
  cpuSubstrate.receiveShadow = true;
  cpuGroup.add(cpuSubstrate);

  // Gold pins on all 4 sides of the CPU (merged single mesh)
  const pinParts = [];
  for (let side = 0; side < 4; side++) {
    for (let i = -15; i <= 15; i++) {
      const p = new RoundedBoxGeometry(0.052, 0.032, 0.18, 1, 0.005);
      if (side === 0) p.translate(i * 0.115, 0.042, 2.02);
      else if (side === 1) p.translate(i * 0.115, 0.042, -2.02);
      else if (side === 2) { p.rotateY(Math.PI / 2); p.translate(2.02, 0.042, i * 0.115); }
      else { p.rotateY(Math.PI / 2); p.translate(-2.02, 0.042, i * 0.115); }
      pinParts.push(p);
    }
  }
  const cpuPinsMesh = new THREE.Mesh(mergeSafe(pinParts), mGold);
  cpuGroup.add(cpuPinsMesh);

  const cpuInterposer = new THREE.Mesh(new RoundedBoxGeometry(3.48, 0.055, 3.48, 2, 0.015), mGold);
  cpuInterposer.position.y = 0.132;
  cpuGroup.add(cpuInterposer);

  const mCeramicIhs = new THREE.MeshPhysicalMaterial({
    color: 0x0b0c0f,
    metalness: 0.15,
    roughness: 0.14,
    clearcoat: 0.88,
    clearcoatRoughness: 0.10
  });
  const cpuIhs = new THREE.Mesh(new RoundedBoxGeometry(3.32, 0.295, 3.32, 4, 0.055), mCeramicIhs);
  cpuIhs.position.y = 0.298; // top = 0.4455
  cpuIhs.castShadow = true;
  cpuIhs.receiveShadow = true;
  cpuGroup.add(cpuIhs);

  const cpuTex = makeCpuTopTextures();
  const mCpuTop = new THREE.MeshPhysicalMaterial({
    map: cpuTex.map,
    envMapIntensity:.36,
    emissiveMap: cpuTex.emissiveMap,
    emissive: new THREE.Color(0xf13a0a),
    emissiveIntensity: 0.0,
    metalness: 0.54,
    roughness: 0.36,
    clearcoat: 0.12,clearcoatRoughness:.38
  });
  const cpuTopPlate = new THREE.Mesh(new THREE.PlaneGeometry(3.16, 3.16), mCpuTop);
  cpuTopPlate.rotation.x = -Math.PI / 2;
  cpuTopPlate.position.y = 0.447;
  cpuGroup.add(cpuTopPlate);

  // Bespoke brass inlays. Local Y points to the back of the package.
  const r = new THREE.Shape()
  r.moveTo(-.692,-.299); r.lineTo(-.692,.341);r.lineTo(-.364,.341)
  r.bezierCurveTo(-.11,.341,-.044,.057,-.242,-.048)
  r.lineTo(-.061,-.299);r.lineTo(-.252,-.299);r.lineTo(-.405,-.08)
  r.lineTo(-.522,-.08);r.lineTo(-.522,-.299);r.closePath()
  const counter=new THREE.Path()
  counter.moveTo(-.522,.059);counter.lineTo(-.365,.059)
  counter.bezierCurveTo(-.258,.059,-.258,.201,-.365,.201)
  counter.lineTo(-.522,.201);counter.closePath();r.holes.push(counter)
  const k=new THREE.Shape()
  k.moveTo(-.015,-.299);k.lineTo(-.015,.341);k.lineTo(.155,.341)
  k.lineTo(.155,.074);k.lineTo(.404,.341);k.lineTo(.617,.341)
  k.lineTo(.344,.053);k.lineTo(.637,-.299);k.lineTo(.414,-.299)
  k.lineTo(.225,-.06);k.lineTo(.155,-.134);k.lineTo(.155,-.299);k.closePath()
  const stamp = new THREE.ExtrudeGeometry([r,k],{depth:.016,bevelSegments:3,curveSegments:18,bevelThickness:.006,bevelSize:.006})
  stamp.rotateX(-Math.PI/2)
  const stampMetal = new THREE.MeshStandardMaterial({color:0xffd993,metalness:.82,roughness:.265,emissive:0xff8030})
  const mark = new THREE.Mesh(stamp,stampMetal)
  mark.position.set(.026,.45,0)
  mark.castShadow=true;cpuGroup.add(mark)
  const terminal = new THREE.Mesh(new THREE.CylinderGeometry(.052,.062,.014,36),stampMetal)
  terminal.position.set(0,.456,.764);cpuGroup.add(terminal)
  // 4 machined gold corner brackets on CPU lid
  const brkParts = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const a = new RoundedBoxGeometry(0.28, 0.025, 0.06, 2, 0.006);
      a.translate(sx * 1.48, 0.448, sz * 1.59);
      const b = new RoundedBoxGeometry(0.06, 0.025, 0.28, 2, 0.006);
      b.translate(sx * 1.59, 0.448, sz * 1.48);
      brkParts.push(a, b);
    }
  }
  cpuGroup.add(new THREE.Mesh(mergeSafe(brkParts), mGold));

  // 6. Instanced Electronics Landscape (Purposeful Motherboard Architecture)
  const lists = {
    res: [], mlcc: [], tant: [], tallCap: [], chip: [],
    choke: [], heatsink: [], header: [], via: [], bead: [], led: []
  };

  function isClear(x, z, r) {
    // Keep 1.9-wide central switch zone clear z in [-1.25, +1.4]
    if (z + r > -1.32 && z - r < 1.46 && Math.abs(x) - r < 0.98) return false;
    // Keep central canyon lane clear within 0.40 of centerline (with margin)
    const l0 = lane(z);
    const l1 = lane(z - r);
    const l2 = lane(z + r);
    if (Math.abs(x - l0) - r < 0.45) return false;
    if (Math.abs(x - l1) - r < 0.45) return false;
    if (Math.abs(x - l2) - r < 0.45) return false;
    // Keep CPU footprint clear
    if (Math.abs(x - cpuCx) - r < 2.22 && z + r > cpuCz - 2.22 && z - r < cpuCz + 2.22) return false;
    return true;
  }

  function pushItem(arr, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
    arr.push({ x, y, z, sx, sy, sz, ry });
  }

  // A. CPU perimeter shoulder decoupling MLCCs (44 tiny ivory caps on substrate shelf)
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) < 1) continue;
    const off = i * 0.28;
    pushItem(lists.mlcc, cpuCx + off, 0.11, cpuCz + 1.84, 0.95, 0.9, 0.95, Math.PI / 2);
    pushItem(lists.mlcc, cpuCx + off, 0.11, cpuCz - 1.84, 0.95, 0.9, 0.95, Math.PI / 2);
    pushItem(lists.mlcc, cpuCx + 1.84, 0.11, cpuCz + off, 0.95, 0.9, 0.95, 0);
    pushItem(lists.mlcc, cpuCx - 1.84, 0.11, cpuCz + off, 0.95, 0.9, 0.95, 0);
  }

  // B. Early low-profile macro electronics flanking the switch zone & entry (z: +2.6..-1.5)
  for (let z = 2.4; z >= -1.6; z -= 0.28) {
    for (const side of [-1, 1]) {
      for (let col = 0; col < 5; col++) {
        const x = side * (1.22 + col * 0.34);
        if (!isClear(x, z, 0.12)) continue;
        const pick = rng();
        if (pick < 0.44) pushItem(lists.res, x, 0, z, 1.0, 1.0, 1.0, col % 2 ? 0 : Math.PI / 2);
        else if (pick < 0.78) pushItem(lists.mlcc, x, 0, z, 1.0, 1.0, 1.0, col % 2 ? Math.PI / 2 : 0);
        else if (pick < 0.92) pushItem(lists.tant, x, 0, z, 0.85, 0.85, 0.85, side > 0 ? 0 : Math.PI);
        else pushItem(lists.led, x, 0, z, 1.0, 1.0, 1.0, 0);
      }
    }
  }

  // C. Canyon inner shoulder & mid-bank circuit architecture (z: -1.45 .. -24.5)
  for (let z = -1.5; z >= -24.5; z -= 0.48) {
    const cx = lane(z);
    const prog = Math.min(1, Math.max(0, (-z - 1.4) / 14.5));
    for (const side of [-1, 1]) {
      // Shoulder micro-strip (|x - lane| ~ 0.62..1.35): low-med precision parts
      for (let s = 0; s < 3; s++) {
        const x = cx + side * (0.64 + s * 0.32);
        const ry = (Math.floor(rng() * 2) * Math.PI) / 2;
        if (s === 0 && isClear(x, z, 0.13)) {
          if (rng() < 0.45) pushItem(lists.res, x, 0, z, 1.15, 1.1, 1.15, ry);
          else if (rng() < 0.82) pushItem(lists.mlcc, x, 0, z, 1.1, 1.1, 1.1, ry);
          else pushItem(lists.led, x, 0, z, 1.1, 1.1, 1.1, ry);
        } else if (s === 1 && isClear(x, z, 0.24)) {
          if (Math.round(-z * 2) % 3 === 0) pushItem(lists.chip, x, 0, z, 0.82, 0.85, 0.82, ry);
          else pushItem(lists.tant, x, 0, z, 1.1, 1.05, 1.1, side > 0 ? 0 : Math.PI);
        } else if (s === 2 && isClear(x, z, 0.28)) {
          // Avoid blocking terminal camera sightline z in [-14.2, -10.0]
          const inSight = z < -10.0 && z > -14.3;
          if (!inSight && Math.round(-z * 2) % 2 === 0) {
            const hScale = 0.55 + prog * 0.65;
            pushItem(lists.tallCap, x, 0, z, 0.9, hScale, 0.9, 0);
          } else {
            pushItem(lists.choke, x, 0, z, 0.9, 0.85, 0.9, ry);
          }
        }
      }

      // Mid-bank power & silicon lane (|x - lane| ~ 1.75 .. 4.4)
      for (let m = 0; m < 3; m++) {
        const x = cx + side * (1.92 + m * 0.95);
        const inSight = z < -10.2 && z > -14.3 && m === 0;
        if (inSight) continue;
        if (m === 0 && isClear(x, z, 0.34)) {
          const step = Math.round(-z * 2);
          if (step % 4 === 0) pushItem(lists.chip, x, 0, z, 1.25, 1.3 + prog * 0.6, 1.25, 0);
          else if (step % 4 === 2) pushItem(lists.choke, x, 0, z, 1.1, 1.15 + prog * 0.4, 1.1, 0);
          else pushItem(lists.tallCap, x, 0, z, 1.05, 0.75 + prog * 0.95, 1.05, 0);
        } else if (m === 1 && isClear(x, z, 0.42)) {
          const step = Math.round(-z * 2);
          if (step % 3 === 0) {
            const hT = 0.75 + prog * 1.45 + rng() * 0.35;
            pushItem(lists.heatsink, x, 0, z, 1.0, hT, 1.0, side > 0 ? 0 : Math.PI);
          } else if (step % 3 === 1) {
            pushItem(lists.tallCap, x, 0, z, 1.2, 0.9 + prog * 1.1, 1.2, 0);
          } else {
            pushItem(lists.header, x, 0, z, 1.0, 1.0 + prog * 0.5, 1.0, 0);
          }
        } else if (m === 2 && isClear(x, z, 0.50)) {
          const step = Math.round(-z * 2);
          if (step % 2 === 0) {
            const hT = 1.0 + prog * 1.75 + rng() * 0.45;
            pushItem(lists.heatsink, x, 0, z, 1.25, hT, 1.15, (step % 4 === 0 ? 0 : Math.PI / 2));
          } else {
            pushItem(lists.chip, x, 0, z, 1.5, 1.6, 1.5, 0);
          }
        }
      }

      // Outer architectural motherboard skyline (|x - lane| ~ 4.8 .. 10.5)
      for (let f = 0; f < 3; f++) {
        if (Math.round(-z * 2) % 2 !== 0) continue;
        const x = cx + side * (5.1 + f * 1.75);
        if (!isClear(x, z, 0.65)) continue;
        const hTower = 0.85 + prog * 1.9 + rng() * 0.55;
        if ((f + Math.round(-z)) % 3 === 0) {
          pushItem(lists.heatsink, x, 0, z, 1.4, hTower, 1.35, rng() > 0.5 ? 0 : Math.PI / 2);
        } else if ((f + Math.round(-z)) % 3 === 1) {
          pushItem(lists.tallCap, x, 0, z, 1.45, 0.95 + prog * 1.2, 1.45, 0);
        } else {
          pushItem(lists.header, x, 0, z, 1.25, 1.4 + prog * 0.8, 1.35, 0);
        }
      }
    }
  }

  // D. Dense Gold Via Rings & Solder Beads along the canyon and PCB traces
  for (let i = 0; i < 310; i++) {
    const z = 2.8 - rng() * 27.0;
    const side = rng() > 0.5 ? 1 : -1;
    const dist = 0.48 + rng() * 6.5;
    const x = lane(z) + side * dist;
    if (!isClear(x, z, 0.04)) continue;
    if (rng() < 0.66) pushItem(lists.via, x, 0, z, 0.85 + rng() * 0.5, 1, 0.85 + rng() * 0.5, 0);
    else pushItem(lists.bead, x, 0, z, 0.8 + rng() * 0.6, 0.8 + rng() * 0.5, 0.8 + rng() * 0.6, 0);
  }

  // Build InstancedMeshes per material/archetype
  const dummy = new THREE.Object3D();
  function spawnInstances(items, geo, mat, castShadow = false, receiveShadow = true) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    root.add(mesh);
    return mesh;
  }

  // Archetype Geometries (layered, chamfered, high-detail macro within <200k tri budget)
  const resBody = new RoundedBoxGeometry(0.11, 0.032, 0.056, 1, 0.006);
  resBody.translate(0, 0.016, 0);
  const resCapL = new THREE.BoxGeometry(0.024, 0.035, 0.059);
  resCapL.translate(-0.052, 0.0175, 0);
  const resCapR = new THREE.BoxGeometry(0.024, 0.035, 0.059);
  resCapR.translate(0.052, 0.0175, 0);
  spawnInstances(lists.res, resBody, mGraphite, false);
  spawnInstances(lists.res, mergeSafe([resCapL, resCapR]), mSilver, false);

  const mlccBody = new RoundedBoxGeometry(0.12, 0.052, 0.066, 1, 0.008);
  mlccBody.translate(0, 0.026, 0);
  const mlccCapL = new THREE.BoxGeometry(0.024, 0.055, 0.069);
  mlccCapL.translate(-0.056, 0.0275, 0);
  const mlccCapR = new THREE.BoxGeometry(0.024, 0.055, 0.069);
  mlccCapR.translate(0.056, 0.0275, 0);
  spawnInstances(lists.mlcc, mlccBody, mIvory, false);
  spawnInstances(lists.mlcc, mergeSafe([mlccCapL, mlccCapR]), mGold, false);

  const tantBody = new RoundedBoxGeometry(0.18, 0.084, 0.11, 1, 0.012);
  tantBody.translate(0, 0.042, 0);
  const tantBand = new THREE.BoxGeometry(0.036, 0.087, 0.113);
  tantBand.translate(0.062, 0.0435, 0);
  spawnInstances(lists.tant, tantBody, mGraphite, false);
  spawnInstances(lists.tant, tantBand, mGold, false);

  // Tall Electrolytic Capacitor (ivory base collar + graphite sleeve + silver top deck)
  const capSleeve = new THREE.CylinderGeometry(0.145, 0.145, 0.80, 18);
  capSleeve.translate(0, 0.44, 0);
  const capRim = new THREE.TorusGeometry(0.138, 0.012, 6, 18);
  capRim.rotateX(Math.PI / 2);
  capRim.translate(0, 0.84, 0);
  const capTop = new THREE.CylinderGeometry(0.128, 0.128, 0.024, 18);
  capTop.translate(0, 0.842, 0);
  const capCollar = new THREE.CylinderGeometry(0.158, 0.165, 0.055, 18);
  capCollar.translate(0, 0.0275, 0);
  spawnInstances(lists.tallCap, mergeSafe([capSleeve, capRim]), mAnodized, true);
  const polarityBand=new THREE.TorusGeometry(.145,.0035,4,18);
  polarityBand.rotateX(Math.PI/2);polarityBand.translate(0,.74,0);
  const lowerBand=polarityBand.clone().translate(0,-.645,0);
  const polarityStripe=new THREE.BoxGeometry(.034,.605,.005);polarityStripe.translate(0,.418,.145)
  spawnInstances(lists.tallCap,mergeSafe([capTop,polarityBand,lowerBand]),mSilver,false);
  spawnInstances(lists.tallCap,polarityStripe,mGraphite,false);
  spawnInstances(lists.tallCap, capCollar, mIvory, false);

  // Microchip IC (chamfered package + 16 gull-wing silver leads + gold corner ring)
  const chipBody = new RoundedBoxGeometry(0.42, 0.105, 0.42, 2, 0.016);
  chipBody.translate(0, 0.062, 0);
  const chipLeads = [];
  for (let i = -1.5; i <= 1.5; i += 1) {
    for (const s of [-1, 1]) {
      const l1 = new THREE.BoxGeometry(0.065, 0.024, 0.028);
      l1.translate(s * 0.23, 0.014, i * 0.088);
      const l2 = new THREE.BoxGeometry(0.028, 0.024, 0.065);
      l2.translate(i * 0.088, 0.014, s * 0.23);
      chipLeads.push(l1, l2);
    }
  }
  const chipPin1 = new THREE.CylinderGeometry(0.024, 0.024, 0.006, 12);
  chipPin1.translate(-0.14, 0.116, 0.14);
  spawnInstances(lists.chip, chipBody, mGraphite, true);
  spawnInstances(lists.chip, mergeSafe(chipLeads), mSilver, false);
  spawnInstances(lists.chip, chipPin1, mGold, false);

  // Shielded Power Choke (graphite ferrite core + side copper terminals)
  const chokeBody = new RoundedBoxGeometry(0.36, 0.21, 0.36, 2, 0.028);
  chokeBody.translate(0, 0.105, 0);
  const chTermL = new THREE.BoxGeometry(0.04, 0.07, 0.22);
  chTermL.translate(-0.185, 0.036, 0);
  const chTermR = new THREE.BoxGeometry(0.04, 0.07, 0.22);
  chTermR.translate(0.185, 0.036, 0);
  spawnInstances(lists.choke, chokeBody, mChoke, true);
  spawnInstances(lists.choke, mergeSafe([chTermL, chTermR]), mCopper, false);

  // Machined CNC Heatsink Tower (base + 5 fins + twin copper heatpipes + gold top crest)
  const hsParts = [new RoundedBoxGeometry(0.54, 0.10, 0.62, 1, 0.015).translate(0, 0.05, 0)];
  for (let f = -2; f <= 2; f++) {
    const fin = new THREE.BoxGeometry(0.042, 0.84, 0.60);
    fin.translate(f * 0.105, 0.50, 0);
    hsParts.push(fin);
  }
  const pipe1 = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 10);
  pipe1.translate(-0.15, 0.49, 0.26);
  const pipe2 = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 10);
  pipe2.translate(0.15, 0.49, -0.26);
  const hsGoldCap = new RoundedBoxGeometry(0.52, 0.035, 0.24, 1, 0.008);
  hsGoldCap.translate(0, 0.93, 0);
  spawnInstances(lists.heatsink, mergeSafe(hsParts), mAnodized, true);
  spawnInstances(lists.heatsink, mergeSafe([pipe1, pipe2]), mCopper, false);
  spawnInstances(lists.heatsink, hsGoldCap, mGold, false);

  // Precision Gold Pin Header / Expansion Slot
  const hdrBase = new RoundedBoxGeometry(0.16, 0.14, 0.84, 1, 0.014);
  hdrBase.translate(0, 0.07, 0);
  const hdrPins = [];
  for (let i = -5; i <= 5; i++) {
    const p1 = new THREE.BoxGeometry(0.022, 0.22, 0.022);
    p1.translate(-0.036, 0.12, i * 0.068);
    const p2 = new THREE.BoxGeometry(0.022, 0.22, 0.022);
    p2.translate(0.036, 0.12, i * 0.068);
    hdrPins.push(p1, p2);
  }
  spawnInstances(lists.header, hdrBase, mGraphite, true);
  spawnInstances(lists.header, mergeSafe(hdrPins), mGold, false);

  // Via Rings & Solder Beads
  const viaGeo = new THREE.TorusGeometry(0.026, 0.008, 6, 12);
  viaGeo.rotateX(Math.PI / 2);
  viaGeo.scale(1, 0.6, 1);
  viaGeo.translate(0, 0.005, 0);
  spawnInstances(lists.via, viaGeo, mGold, false);

  const beadGeo = new THREE.SphereGeometry(0.020, 8, 6);
  beadGeo.scale(1, 0.62, 1);
  beadGeo.translate(0, 0.009, 0);
  spawnInstances(lists.bead, beadGeo, mSilver, false);

  // Vermilion Status LEDs
  const ledGeo = new RoundedBoxGeometry(0.056, 0.026, 0.036, 2, 0.006);
  ledGeo.translate(0, 0.013, 0);
  spawnInstances(lists.led, ledGeo, mLed, false, false);

  // Reusable colors/vectors for seekable update()
  const cWarm = new THREE.Color(0xff7728);
  const cHot = new THREE.Color(0xf13a0a);

  return function update(t, head, power) {
    const p = Math.max(0, Math.min(1, power));
    const h = Math.max(0, Math.min(16.66, head));

    traceUniforms.uHead.value = h;
    traceUniforms.uPower.value = p;
    traceUniforms.uTime.value = t;

    // Leading spark position & orientation along exact lane path
    const zH = 0.66 - h;
    const xH = lane(zH);
    const zNext = zH - 0.05;
    const xNext = lane(zNext);
    let yH = 0.032;
    if (zH < -13.92) {
      const ramp = Math.min(1, (-13.92 - zH) / 0.40);
      yH = 0.032 + ramp * 0.422;
    }

    const active = p > 0.005 && h > 0.001 && h < 16.03;
    sparkMesh.visible = active;
    sparkGlow.visible = active;
    if (active) {
      sparkMesh.position.set(xH, yH, zH);
      sparkMesh.rotation.y = Math.atan2(xNext - xH, zNext - zH);
      const sPulse = (1.25 + 0.13 * Math.sin(t * 28.0)) * (1 - Math.min(1,Math.max(0,(h-15.76)/.26)));
      sparkMesh.scale.setScalar(sPulse * (0.45 + 0.55 * p));

      sparkGlow.position.set(xH, yH + 0.012, zH);
      const gScale = (0.36 + 0.10 * Math.sin(t * 22.0)) * (0.4 + 0.6 * p);
      sparkGlow.scale.set(gScale, gScale, 1);
      sparkGlow.material.opacity = 0.72 * p * (h > 16.4 ? Math.max(0.25, 1 - (h - 16.4) * 2.5) : 1.0);
    }

    // Start gold via subtle ignition glow
    const viaStrength = p * Math.max(0.12, 1.0 - h * 0.42);
    viaGlow.visible = viaStrength > 0.01;
    viaGlow.material.opacity = 0.55 * viaStrength;
    viaGlow.scale.setScalar(0.24 + 0.10 * viaStrength);

    // CPU etched "RK" + "01" illumination when pulse lands (head > 14.5 .. 16.66)
    const land = THREE.MathUtils.clamp((t-12.705)/.104,0,1);
    const smoothLand = land * land * (3 - 2 * land);
    const shimmer = 0.92 + 0.08 * Math.sin(t * 6.5);
    stampMetal.emissiveIntensity = .038 + smoothLand*(.85+3.6*Math.exp(-Math.max(0,t-12.79)*6));
    mCpuTop.emissive.copy(cHot).lerp(cWarm, smoothLand * 0.45);
    mCpuTop.emissiveIntensity = (0.01 + 2.1 * smoothLand * shimmer) * p;

    // Subtle heartbeat on Vermilion status LEDs
    mLed.emissiveIntensity = (0.35 + 1.15 * (0.5 + 0.5 * Math.sin(t * 4.2))) * (0.25 + 0.75 * p);
  };
}
