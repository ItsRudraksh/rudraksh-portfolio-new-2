import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeDistricts } from './districts.js';

const GRID_SLOTS = [
  { x: -4, z: 0 },   // 0: Mechanical workshop
  { x: -4, z: 4 },   // 1: Round record plant
  { x: 4, z: 4 },    // 2: Grand cinema
  { x: 0, z: -4 },   // 3: Broadcast tower
  { x: -4, z: -4 },  // 4: Data center
  { x: 4, z: -4 },   // 5: Sarv Bio Labs
  { x: 4, z: 0 },    // 6: Waterr AI laboratory
  { x: 0, z: 0 }     // 7: Central RK office
];

const HERO_TOURS = [
  { dx: 2.1, dy: 2.75, dz: 4.1, azBias: 0.0 },
  { dx: 1.9, dy: 2.55, dz: 4.1, azBias: 0.0 },
  { dx: -1.9, dy: 2.65, dz: 4.1, azBias: 0.0 },
  { dx: 2.05, dy: 3.35, dz: 4.15, azBias: 0.0 },
  { dx: 2.05, dy: 2.85, dz: 4.15, azBias: 0.0 },
  { dx: -2.05, dy: 2.85, dz: 4.15, azBias: 0.0 },
  { dx: -2.05, dy: 2.75, dz: 4.1, azBias: 0.0 },
  { dx: 0.75, dy: 3.25, dz: 4.35, azBias: 0.0 }
];

const PLINTH_Y = 0.24;

function smootherstep(x, e0 = 0, e1 = 1) {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function evalCatmull(pts, u, out) {
  const n = pts.length - 1;
  const s = THREE.MathUtils.clamp(u, 0, 1) * n;
  const i = Math.min(n - 1, Math.floor(s));
  const t = s - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(n, i + 1)];
  const p3 = pts[Math.min(n, i + 2)];
  const t2 = t * t;
  const t3 = t2 * t;
  out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
  out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
  out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
  return out;
}

function normalizeAndMerge(geoms) {
  const list = [];
  for (let i = 0; i < geoms.length; i++) {
    const src = geoms[i];
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    list.push(g);
    src.dispose();
  }
  const merged = mergeGeometries(list, false);
  for (let i = 0; i < list.length; i++) list[i].dispose();
  return merged;
}

function roundedRectLoop(halfW, halfD, r, cornerSegs = 5) {
  const pts = [];
  const rc = Math.min(r, halfW * 0.45, halfD * 0.45);
  const cx = halfW - rc;
  const cz = halfD - rc;
  const corners = [
    { x: cx, z: cz, a0: 0 },
    { x: -cx, z: cz, a0: Math.PI * 0.5 },
    { x: -cx, z: -cz, a0: Math.PI },
    { x: cx, z: -cz, a0: Math.PI * 1.5 }
  ];
  for (let c = 0; c < 4; c++) {
    const cr = corners[c];
    for (let s = 0; s <= cornerSegs; s++) {
      const a = cr.a0 + (s / cornerSegs) * (Math.PI * 0.5);
      pts.push(cr.x + Math.cos(a) * rc, cr.z + Math.sin(a) * rc);
    }
  }
  return pts;
}

function makeKeycapGeometry(bw, tw, h, br, tr, dishDepth, cornerSegs = 5) {
  const rings = [
    { w: bw, r: br, y: 0, dish: 0 },
    { w: bw * 0.985, r: br * 0.98, y: h * 0.10, dish: 0 },
    { w: tw * 1.045, r: tr * 1.08, y: h * 0.78, dish: 0 },
    { w: tw * 1.018, r: tr * 1.03, y: h * 0.93, dish: 0.35 },
    { w: tw, r: tr, y: h, dish: 1.0 },
    { w: tw * 0.72, r: tr * 0.72, y: h, dish: 1.0 },
    { w: tw * 0.36, r: tr * 0.36, y: h, dish: 1.0 }
  ];
  const perimCount = (cornerSegs + 1) * 4;
  const verts = [];
  const uvs = [];
  const indices = [];

  for (let ri = 0; ri < rings.length; ri++) {
    const rg = rings[ri];
    const loop = roundedRectLoop(rg.w * 0.5, rg.w * 0.5, rg.r, cornerSegs);
    for (let i = 0; i < perimCount; i++) {
      const x = loop[i * 2];
      const z = loop[i * 2 + 1];
      const nx = Math.min(1, Math.abs(x) / (tw * 0.5));
      const dish = -dishDepth * rg.dish * (1 - nx * nx);
      verts.push(x, rg.y + dish, z);
      uvs.push(x / bw + 0.5, z / bw + 0.5);
    }
  }
  const centerIdx = verts.length / 3;
  verts.push(0, h - dishDepth, 0);
  uvs.push(0.5, 0.5);

  for (let ri = 0; ri < rings.length - 1; ri++) {
    const row0 = ri * perimCount;
    const row1 = (ri + 1) * perimCount;
    for (let i = 0; i < perimCount; i++) {
      const iNext = (i + 1) % perimCount;
      const v00 = row0 + i;
      const v01 = row0 + iNext;
      const v10 = row1 + i;
      const v11 = row1 + iNext;
      indices.push(v00, v11, v01, v00, v10, v11);
    }
  }
  const lastRow = (rings.length - 1) * perimCount;
  for (let i = 0; i < perimCount; i++) {
    const iNext = (i + 1) % perimCount;
    indices.push(lastRow + i, centerIdx, lastRow + iNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeEngravedRGeometry(dishDepth, topW) {
  const shape = new THREE.Shape();
  shape.moveTo(-2.1, -3.2);
  shape.lineTo(-2.1, 3.2);
  shape.lineTo(0.45, 3.2);
  shape.bezierCurveTo(2.25, 3.2, 2.35, 0.25, 0.55, 0.05);
  shape.lineTo(2.25, -3.2);
  shape.lineTo(1.10, -3.2);
  shape.lineTo(-0.45, -0.15);
  shape.lineTo(-1.05, -0.15);
  shape.lineTo(-1.05, -3.2);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-1.05, 0.75);
  hole.lineTo(0.35, 0.75);
  hole.bezierCurveTo(1.30, 0.75, 1.30, 2.30, 0.35, 2.30);
  hole.lineTo(-1.05, 2.30);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.032,
    bevelSegments: 2,
    curveSegments: 16
  });
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = Math.min(1, Math.abs(x) / (topW * 0.5));
    const dish = -dishDepth * (1 - nx * nx);
    pos.setY(i, pos.getY(i) + dish);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBoardTextures() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#20242A';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle brushed silicon sheen
  for (let y = 0; y < 1024; y += 2) {
    const v = 30 + ((Math.sin(y * 0.73) * 0.5 + 0.5) * 8) | 0;
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(0, y, 1024, 1);
  }

  // Microchip trace lines radiating across the wafer deck (15.2x15.2 -> 1024px)
  const toPx = (w) => (w / 15.2 + 0.5) * 1024;
  ctx.strokeStyle = 'rgba(196, 152, 74, 0.42)';
  ctx.lineWidth = 2;
  for (let i = -34; i <= 34; i++) {
    const p = toPx(i * 0.21);
    ctx.beginPath();
    ctx.moveTo(p, 24);
    ctx.lineTo(p, 1000);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.moveTo(24, p);
      ctx.lineTo(1000, p);
      ctx.stroke();
    }
  }

  // Solder pads & via rings along outer margins
  ctx.fillStyle = '#C9A255';
  for (let i = -32; i <= 32; i += 4) {
    const p = toPx(i * 0.22);
    for (const edge of [38, 986]) {
      ctx.beginPath();
      ctx.arc(p, edge, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(edge, p, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dark asphalt avenues at x = ±2, ±6 and z = ±2, ±6
  const roadColor = '#2A2D33';
  const roadCoords = [-6, -2, 2, 6];
  const rw = (1.02 / 15.2) * 1024;
  ctx.fillStyle = roadColor;
  for (let i = 0; i < roadCoords.length; i++) {
    const p = toPx(roadCoords[i]) - rw * 0.5;
    ctx.fillRect(p, toPx(-6.5), rw, (13.0 / 15.2) * 1024);
    ctx.fillRect(toPx(-6.5), p, (13.0 / 15.2) * 1024, rw);
  }

  // Subtle warm cream sidewalk curb borders around avenues
  ctx.strokeStyle = 'rgba(232, 219, 198, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < roadCoords.length; i++) {
    const p0 = toPx(roadCoords[i]) - rw * 0.5;
    const p1 = p0 + rw;
    const a = toPx(-6.5);
    const b = toPx(6.5);
    ctx.beginPath();
    ctx.moveTo(p0, a); ctx.lineTo(p0, b);
    ctx.moveTo(p1, a); ctx.lineTo(p1, b);
    ctx.moveTo(a, p0); ctx.lineTo(b, p0);
    ctx.moveTo(a, p1); ctx.lineTo(b, p1);
    ctx.stroke();
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 4;

  // Bump map emphasizing gold traces & curbs
  const bc = document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = '#B8B8B8';
  bctx.lineWidth = 1.5;
  for (let i = -30; i <= 30; i += 2) {
    const p = (i * 0.22 / 15.2 + 0.5) * 512;
    bctx.beginPath();
    bctx.moveTo(p, 16); bctx.lineTo(p, 496);
    bctx.stroke();
  }
  const bumpTex = new THREE.CanvasTexture(bc);
  return { colorTex, bumpTex };
}

function makeDustTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 244, 214, 1)');
  g.addColorStop(0.35, 'rgba(255, 224, 168, 0.55)');
  g.addColorStop(1, 'rgba(255, 210, 140, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeClearKeycapMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uOpacity: { value: 1.0 }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vLocalNormal = normalize(normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uOpacity;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalNormal;
      void main() {
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);

        float ndotv = max(dot(N, V), 0.0);
        float fresnel = 0.05 + 0.95 * pow(1.0 - ndotv, 3.3);

        // Studio striplight softbox reflections + warm afternoon horizon bounce
        float strip1 = smoothstep(0.62, 0.92, R.y) * smoothstep(0.28, 0.72, abs(R.x));
        float strip2 = pow(max(dot(R, normalize(vec3(-0.52, 0.74, 0.42))), 0.0), 22.0);
        float strip3 = pow(max(dot(R, normalize(vec3(0.55, 0.62, -0.45))), 0.0), 18.0);
        float sunSpec = pow(max(dot(R, uSunDir), 0.0), 110.0) * 2.1 + pow(max(dot(R, uSunDir), 0.0), 16.0) * 0.28;

        // Bevel shoulder catchlight on chamfered slopes
        float bevelBand = smoothstep(0.16, 0.42, abs(vLocalNormal.y)) * (1.0 - smoothstep(0.70, 0.93, abs(vLocalNormal.y)));

        vec3 envColor = mix(vec3(0.86, 0.74, 0.58), vec3(0.88, 0.94, 0.99), smoothstep(-0.15, 0.65, R.y));
        vec3 glassTint = vec3(0.94, 0.97, 1.0);
        vec3 col = mix(glassTint, envColor, 0.55);
        col += vec3(1.0, 0.96, 0.89) * (strip1 * 0.65 + strip2 * 0.55 + strip3 * 0.35 + sunSpec);
        col += vec3(1.0, 0.97, 0.92) * bevelBand * 0.32;

        float alpha = clamp(0.065 + fresnel * 0.58 + bevelBand * 0.22 + (strip1 + sunSpec) * 0.22, 0.06, 0.88);
        if (!gl_FrontFacing) alpha *= 0.45;
        gl_FragColor = vec4(col, alpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 horizon = vec3(0.93, 0.84, 0.72);
        vec3 mid = vec3(0.89, 0.83, 0.76);
        vec3 zenith = vec3(0.68, 0.76, 0.85);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.24, h));
        col = mix(col, zenith, smoothstep(0.20, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
}

function sampleRectLoop(cx, cz, hw, hd, uLoop, outPos) {
  const w = hw * 2;
  const d = hd * 2;
  const perim = 2 * (w + d);
  let dist = ((uLoop % 1) + 1) % 1 * perim;
  if (dist < w) {
    outPos.set(cx - hw + dist, 0, cz + hd);
    return 0;
  }
  dist -= w;
  if (dist < d) {
    outPos.set(cx + hw, 0, cz + hd - dist);
    return Math.PI * 0.5;
  }
  dist -= d;
  if (dist < w) {
    outPos.set(cx + hw - dist, 0, cz - hd);
    return Math.PI;
  }
  dist -= w;
  outPos.set(cx - hw, 0, cz - hd + dist);
  return -Math.PI * 0.5;
}

export function build(scene) {
  const skyColor = new THREE.Color('#EBD6BE');
  scene.background = skyColor;
  scene.fog = new THREE.Fog('#EBD6BE', 48, 110);

  // Sky gradient dome inside camera.far (120)
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(108, 24, 14), makeSkyMaterial());
  scene.add(skyDome);

  // Precision Afternoon Cinema Lighting (4 lights total, 1x 1024 shadow caster)
  const sunDir = new THREE.Vector3(21, 14.5, 13.5);
  const sunLight = new THREE.DirectionalLight('#FFE4BE', 3.15);
  sunLight.position.copy(sunDir);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -13.5;
  sunLight.shadow.camera.right = 13.5;
  sunLight.shadow.camera.top = 13.5;
  sunLight.shadow.camera.bottom = -13.5;
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 52;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.022;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#FFF3E0', '#7D654E', 0.82);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#C4D8F2', 0.85);
  rimLight.position.set(-18, 11, -15);
  scene.add(rimLight);

  const plazaLight = new THREE.PointLight('#FFB25B', 2.1, 11, 2);
  plazaLight.position.set(0, 1.05, 4.0);
  scene.add(plazaLight);

  // Shared PBR Materials
  const creamMat = new THREE.MeshStandardMaterial({ color: '#EDE4D3', roughness: 0.48, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#C8A054', roughness: 0.24, metalness: 0.88 });
  const copperMat = new THREE.MeshStandardMaterial({ color: '#B86F43', roughness: 0.28, metalness: 0.86 });
  const graphiteMat = new THREE.MeshStandardMaterial({ color: '#24282E', roughness: 0.36, metalness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#1B1E23', roughness: 0.42, metalness: 0.78 });
  const pulseMat = new THREE.MeshStandardMaterial({ color: '#FFD894', emissive: '#FF9E3D', emissiveIntensity: 2.2, roughness: 0.2 });

  // 1. Enormous Precision Microchip Base
  const { colorTex, bumpTex } = makeBoardTextures();
  const pcbMat = new THREE.MeshStandardMaterial({
    map: colorTex,
    bumpMap: bumpTex,
    bumpScale: 0.025,
    roughness: 0.44,
    metalness: 0.35
  });
  const pcbTop = new THREE.Mesh(new RoundedBoxGeometry(15.2, 0.26, 15.2, 3, 0.08), pcbMat);
  pcbTop.position.y = -0.13;
  pcbTop.receiveShadow = true;
  scene.add(pcbTop);

  const subParts = [];
  const tier1 = new RoundedBoxGeometry(15.8, 0.46, 15.8, 3, 0.12);
  tier1.translate(0, -0.49, 0);
  subParts.push(tier1);
  const tier2 = new RoundedBoxGeometry(16.6, 0.78, 16.6, 3, 0.18);
  tier2.translate(0, -1.11, 0);
  subParts.push(tier2);
  const substrateMesh = new THREE.Mesh(normalizeAndMerge(subParts), graphiteMat);
  substrateMesh.receiveShadow = true;
  substrateMesh.castShadow = true;
  scene.add(substrateMesh);

  // Brass PCB Perimeter Busbars & Instanced Gold Edge Fingers / SMDs
  const busGeoms = [];
  for (const s of [-1, 1]) {
    const bx = new RoundedBoxGeometry(15.45, 0.09, 0.18, 2, 0.03);
    bx.translate(0, -0.01, s * 7.56);
    busGeoms.push(bx);
    const bz = new RoundedBoxGeometry(0.18, 0.09, 15.45, 2, 0.03);
    bz.translate(s * 7.56, -0.01, 0);
    busGeoms.push(bz);
  }
  const busMesh = new THREE.Mesh(normalizeAndMerge(busGeoms), brassMat);
  busMesh.castShadow = true;
  busMesh.receiveShadow = true;
  scene.add(busMesh);

  const fingerInst = new THREE.InstancedMesh(new RoundedBoxGeometry(0.16, 0.06, 0.42, 2, 0.015), brassMat, 72);
  const dummy = new THREE.Object3D();
  let fIdx = 0;
  for (let i = 0; i < 18; i++) {
    const p = -6.8 + i * 0.8;
    for (const side of [-1, 1]) {
      dummy.position.set(p, -0.24, side * 7.75);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      fingerInst.setMatrixAt(fIdx++, dummy.matrix);
      dummy.position.set(side * 7.75, -0.24, p);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.updateMatrix();
      fingerInst.setMatrixAt(fIdx++, dummy.matrix);
    }
  }
  fingerInst.receiveShadow = true;
  scene.add(fingerInst);

  const smdInst = new THREE.InstancedMesh(new RoundedBoxGeometry(0.24, 0.10, 0.14, 1, 0.02), darkMetalMat, 80);
  let sIdx = 0;
  for (let i = 0; i < 20; i++) {
    const p = -6.65 + i * 0.7;
    for (const side of [-1, 1]) {
      dummy.position.set(p, 0.04, side * 7.12);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      smdInst.setMatrixAt(sIdx++, dummy.matrix);
      dummy.position.set(side * 7.12, 0.04, p);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.updateMatrix();
      smdInst.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  smdInst.castShadow = true;
  smdInst.receiveShadow = true;
  scene.add(smdInst);

  // 2. Plinths under the 8 Buildings + Front Center Plaza (0, +4)
  const plinthCreamGeoms = [];
  const plinthBrassGeoms = [];
  for (let i = 0; i < GRID_SLOTS.length; i++) {
    const sl = GRID_SLOTS[i];
    const base = new RoundedBoxGeometry(2.96, 0.22, 2.82, 2, 0.05);
    base.translate(sl.x, 0.11, sl.z);
    plinthCreamGeoms.push(base);

    const trim = new RoundedBoxGeometry(3.04, 0.06, 2.90, 2, 0.02);
    trim.translate(sl.x, 0.04, sl.z);
    plinthBrassGeoms.push(trim);

    const steps = new THREE.BoxGeometry(0.95, 0.10, 0.16);
    steps.translate(sl.x, 0.05, sl.z + 1.46);
    plinthCreamGeoms.push(steps);
  }

  // Front Center Plaza Platform & Clockwork Medallion at (0, +4)
  const plazaPad = new RoundedBoxGeometry(2.92, 0.10, 2.78, 2, 0.06);
  plazaPad.translate(0, 0.05, 4);
  plinthCreamGeoms.push(plazaPad);

  const plazaRim = new THREE.TorusGeometry(0.98, 0.065, 10, 36);
  plazaRim.rotateX(Math.PI * 0.5);
  plazaRim.translate(0, 0.11, 4);
  plinthBrassGeoms.push(plazaRim);

  const plinthCreamMesh = new THREE.Mesh(normalizeAndMerge(plinthCreamGeoms), creamMat);
  plinthCreamMesh.castShadow = true;
  plinthCreamMesh.receiveShadow = true;
  scene.add(plinthCreamMesh);

  const plinthBrassMesh = new THREE.Mesh(normalizeAndMerge(plinthBrassGeoms), brassMat);
  plinthBrassMesh.castShadow = true;
  plinthBrassMesh.receiveShadow = true;
  scene.add(plinthBrassMesh);

  // Rotating clockwork gears inside plaza medallion
  const gearGroup = new THREE.Group();
  gearGroup.position.set(0, 0.075, 4);
  const gearRing = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.04, 24), graphiteMat);
  gearGroup.add(gearRing);
  const gearSpokes = [];
  for (let k = 0; k < 6; k++) {
    const sp = new THREE.BoxGeometry(0.08, 0.055, 1.48);
    sp.rotateY((k * Math.PI) / 6);
    gearSpokes.push(sp);
  }
  const plazaGear1 = new THREE.Mesh(normalizeAndMerge(gearSpokes), brassMat);
  plazaGear1.position.y = 0.025;
  gearGroup.add(plazaGear1);
  const plazaGear2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 24), copperMat);
  plazaGear2.rotation.x = Math.PI * 0.5;
  plazaGear2.position.y = 0.05;
  gearGroup.add(plazaGear2);
  scene.add(gearGroup);

  // 3. Crosswalks & Road Lane Dashes (Instanced)
  const crossPts = [];
  for (const ax of [-2, 2]) {
    for (const cz of [-4, 0, 4]) {
      crossPts.push({ x: ax, z: cz - 1.38, rot: 0 });
      crossPts.push({ x: ax, z: cz + 1.38, rot: 0 });
      crossPts.push({ x: cz - 1.38, z: ax, rot: Math.PI * 0.5 });
      crossPts.push({ x: cz + 1.38, z: ax, rot: Math.PI * 0.5 });
    }
  }
  const crossInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.014, 0.34), creamMat, crossPts.length * 5);
  let cIdx = 0;
  for (let i = 0; i < crossPts.length; i++) {
    const cp = crossPts[i];
    for (let b = -2; b <= 2; b++) {
      const off = b * 0.16;
      if (cp.rot === 0) dummy.position.set(cp.x + off, 0.008, cp.z);
      else dummy.position.set(cp.x, 0.008, cp.z + off);
      dummy.rotation.set(0, cp.rot, 0);
      dummy.updateMatrix();
      crossInst.setMatrixAt(cIdx++, dummy.matrix);
    }
  }
  crossInst.receiveShadow = true;
  scene.add(crossInst);

  // 4. Precision Pipework, Plaza Hero Foreground Pipes, Bridges & Draped Cables
  const pipeGeoms = [];
  const flangeGeoms = [];
  const cableGeoms = [];
  const pipeRoutes = [
    // Front plaza macro hero pipes framing u=0 camera!
    [new THREE.Vector3(-2.4, 0.12, 5.25), new THREE.Vector3(-1.1, 0.14, 5.15), new THREE.Vector3(0.0, 0.32, 4.95), new THREE.Vector3(1.2, 0.14, 5.15), new THREE.Vector3(2.4, 0.12, 5.25)],
    [new THREE.Vector3(-1.6, 0.10, 4.65), new THREE.Vector3(-0.65, 0.24, 4.62), new THREE.Vector3(0.55, 0.24, 4.62), new THREE.Vector3(1.6, 0.10, 4.65)],
    [new THREE.Vector3(-0.85, 0.08, 5.65), new THREE.Vector3(-0.25, 0.19, 5.45), new THREE.Vector3(0.35, 0.19, 5.45), new THREE.Vector3(0.95, 0.08, 5.65)],
    // Perimeter heavy utility pipelines
    [new THREE.Vector3(-6.75, 0.16, -6.75), new THREE.Vector3(-6.75, 0.16, 0), new THREE.Vector3(-6.75, 0.16, 6.75)],
    [new THREE.Vector3(6.75, 0.16, -6.75), new THREE.Vector3(6.75, 0.16, 0), new THREE.Vector3(6.75, 0.16, 6.75)],
    [new THREE.Vector3(-6.75, 0.22, -6.75), new THREE.Vector3(0, 0.22, -6.75), new THREE.Vector3(6.75, 0.22, -6.75)]
  ];
  for (let i = 0; i < pipeRoutes.length; i++) {
    const curve = new THREE.CatmullRomCurve3(pipeRoutes[i]);
    pipeGeoms.push(new THREE.TubeGeometry(curve, 24, i < 3 ? 0.075 : 0.11, 10, false));
    for (let k = 1; k < pipeRoutes[i].length - 1; k++) {
      const pt = pipeRoutes[i][k];
      const tan = curve.getTangent(k / (pipeRoutes[i].length - 1));
      const col = new THREE.CylinderGeometry(0.125, 0.125, 0.08, 12);
      col.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan));
      col.translate(pt.x, pt.y, pt.z);
      flangeGeoms.push(col);
    }
  }

  // Plaza Hero Pressure Valves (animated)
  const valveGroup = new THREE.Group();
  const valveWheels = [];
  for (const vx of [-0.55, 0.58]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), graphiteMat);
    stem.position.set(vx, 0.34, 4.62);
    valveGroup.add(stem);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 6, 16), copperMat);
    wheel.position.set(vx, 0.45, 4.62);
    wheel.rotation.x = Math.PI * 0.5;
    valveGroup.add(wheel);
    valveWheels.push(wheel);
  }
  scene.add(valveGroup);

  const pipeMesh = new THREE.Mesh(normalizeAndMerge(pipeGeoms), copperMat);
  pipeMesh.castShadow = true;
  pipeMesh.receiveShadow = true;
  scene.add(pipeMesh);

  const flangeMesh = new THREE.Mesh(normalizeAndMerge(flangeGeoms), brassMat);
  flangeMesh.castShadow = true;
  scene.add(flangeMesh);

  // Arched Skybridges connecting neighboring blocks over avenues
  const bridgeSpecs = [
    { x: -2, z: -4, rot: 0 },
    { x: 2, z: -4, rot: 0 },
    { x: -2, z: 0, rot: 0 },
    { x: 2, z: 0, rot: 0 },
    { x: -4, z: 2, rot: Math.PI * 0.5 },
    { x: 4, z: 2, rot: Math.PI * 0.5 }
  ];
  const bridgeCream = [];
  const bridgeBrass = [];
  for (let i = 0; i < bridgeSpecs.length; i++) {
    const b = bridgeSpecs[i];
    const deck = new RoundedBoxGeometry(1.42, 0.09, 0.42, 2, 0.02);
    deck.translate(0, 1.18, 0);
    deck.rotateY(b.rot);
    deck.translate(b.x, 0, b.z);
    bridgeCream.push(deck);

    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.72, 0.85, 0),
      new THREE.Vector3(-0.36, 1.12, 0),
      new THREE.Vector3(0.36, 1.12, 0),
      new THREE.Vector3(0.72, 0.85, 0)
    ]);
    for (const rz of [-0.19, 0.19]) {
      const rib = new THREE.TubeGeometry(archCurve, 12, 0.028, 6, false);
      rib.translate(0, 0, rz);
      rib.rotateY(b.rot);
      rib.translate(b.x, 0, b.z);
      bridgeBrass.push(rib);

      const rail = new THREE.BoxGeometry(1.36, 0.025, 0.025);
      rail.translate(0, 1.32, rz);
      rail.rotateY(b.rot);
      rail.translate(b.x, 0, b.z);
      bridgeBrass.push(rail);
    }
  }
  const bridgeDeckMesh = new THREE.Mesh(normalizeAndMerge(bridgeCream), creamMat);
  bridgeDeckMesh.castShadow = true;
  bridgeDeckMesh.receiveShadow = true;
  scene.add(bridgeDeckMesh);

  const bridgeBrassMesh = new THREE.Mesh(normalizeAndMerge(bridgeBrass), brassMat);
  bridgeBrassMesh.castShadow = true;
  scene.add(bridgeBrassMesh);

  // Draped Catenary Power/Data Cables + Animated Pulse Beads
  const pulseCurves = [];
  const cableEndpoints = [
    [new THREE.Vector3(-4, 1.2, -2.6), new THREE.Vector3(-4, 0.9, -1.4)],
    [new THREE.Vector3(4, 1.2, -2.6), new THREE.Vector3(4, 0.9, -1.4)],
    [new THREE.Vector3(-2.6, 1.1, 0), new THREE.Vector3(-1.4, 1.3, 0)],
    [new THREE.Vector3(1.4, 1.3, 0), new THREE.Vector3(2.6, 1.1, 0)],
    [new THREE.Vector3(-6.75, 0.25, -4), new THREE.Vector3(-5.5, 0.95, -4)],
    [new THREE.Vector3(6.75, 0.25, 4), new THREE.Vector3(5.5, 0.95, 4)]
  ];
  for (let i = 0; i < cableEndpoints.length; i++) {
    const [a, b] = cableEndpoints[i];
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.26;
    const c = new THREE.CatmullRomCurve3([a, mid, b]);
    pulseCurves.push(c);
    cableGeoms.push(new THREE.TubeGeometry(c, 12, 0.022, 6, false));
  }
  const cableMesh = new THREE.Mesh(normalizeAndMerge(cableGeoms), darkMetalMat);
  cableMesh.castShadow = true;
  scene.add(cableMesh);

  const pulseCount = 24;
  const pulseInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 8), pulseMat, pulseCount);
  scene.add(pulseInst);

  // 5. Place All 8 Districts on 3x3 Grid & Build World Anchors
  const districts = makeDistricts();
  const anchors = [];
  for (let i = 0; i < 8; i++) {
    const sl = GRID_SLOTS[i];
    const d = districts[i];
    if (d && d.group) {
      d.group.position.set(sl.x, PLINTH_Y, sl.z);
      d.group.traverse((child) => {
        if (child.isMesh) {
          child.receiveShadow = true;
          if (!child.material || !child.material.transparent) {
            child.castShadow = true;
          }
        }
      });
      scene.add(d.group);
    }
    const h = (d && typeof d.height === 'number') ? d.height : 2.0;
    anchors.push(new THREE.Vector3(sl.x, PLINTH_Y + h + 0.36, sl.z));
  }

  // 6. Miniature Architectural Trees (Instanced)
  const treeSpots = [
    [-1.25, 2.85], [1.25, 2.85], [-1.25, 5.15], [1.25, 5.15],
    [-2.75, 2.75], [2.75, 2.75], [-2.75, -2.75], [2.75, -2.75],
    [-5.35, -1.65], [5.35, -1.65], [-5.35, 1.65], [5.35, 1.65],
    [-5.35, 5.35], [5.35, 5.35], [-5.35, -5.35], [5.35, -5.35],
    [-1.65, -5.35], [1.65, -5.35], [-1.65, 1.65], [1.65, 1.65],
    [0, -6.55], [0, 6.55], [-6.55, 0], [6.55, 0]
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6E4E37', roughness: 0.75 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#456847', roughness: 0.65 });
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.042, 0.24, 6), trunkMat, treeSpots.length);
  const leafInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 1), leafMat, treeSpots.length * 2);
  for (let i = 0; i < treeSpots.length; i++) {
    const [tx, tz] = treeSpots[i];
    const sc = 0.85 + ((i * 37) % 10) * 0.032;
    dummy.position.set(tx, 0.12 * sc, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 0.28 * sc, tz);
    dummy.scale.set(sc * 1.05, sc * 1.25, sc * 1.05);
    dummy.updateMatrix();
    leafInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(tx + 0.05 * sc, 0.36 * sc, tz - 0.04 * sc);
    dummy.scale.set(sc * 0.75, sc * 0.9, sc * 0.75);
    dummy.updateMatrix();
    leafInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  trunkInst.castShadow = true;
  leafInst.castShadow = true;
  leafInst.receiveShadow = true;
  scene.add(trunkInst);
  scene.add(leafInst);

  // 7. Animated Miniature Red Cars (Instanced)
  const carCount = 24;
  const carBodyMat = new THREE.MeshStandardMaterial({ color: '#C92C23', roughness: 0.22, metalness: 0.35 });
  const carGlassMat = new THREE.MeshStandardMaterial({ color: '#1A1E24', roughness: 0.12, metalness: 0.85 });
  const carBodyInst = new THREE.InstancedMesh(new RoundedBoxGeometry(0.28, 0.08, 0.14, 2, 0.025), carBodyMat, carCount);
  const carCabInst = new THREE.InstancedMesh(new RoundedBoxGeometry(0.15, 0.06, 0.11, 2, 0.02), carGlassMat, carCount);
  carBodyInst.castShadow = true;
  carBodyInst.receiveShadow = true;
  scene.add(carBodyInst);
  scene.add(carCabInst);

  const carConfigs = [];
  for (let i = 0; i < carCount; i++) {
    if (i < 6) carConfigs.push({ cx: 0, cz: 0, hw: 2.16, hd: 2.16, speed: 0.045, phase: i / 6 });
    else if (i < 16) carConfigs.push({ cx: 0, cz: 0, hw: 5.84, hd: 5.84, speed: -0.022, phase: (i - 6) / 10 });
    else if (i < 20) carConfigs.push({ cx: -4, cz: 0, hw: 1.84, hd: 1.84, speed: 0.052, phase: (i - 16) / 4 });
    else carConfigs.push({ cx: 4, cz: 0, hw: 1.84, hd: 1.84, speed: -0.052, phase: (i - 20) / 4 });
  }

  // 8. Miniature Walking Scale People (Instanced)
  const peopleCount = 32;
  const personBodyMat = new THREE.MeshStandardMaterial({ color: '#39414C', roughness: 0.55 });
  const personHeadMat = new THREE.MeshStandardMaterial({ color: '#E8C5A5', roughness: 0.5 });
  const personBodyInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.032, 0.11, 6), personBodyMat, peopleCount);
  const personHeadInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.024, 6, 6), personHeadMat, peopleCount);
  personBodyInst.castShadow = true;
  scene.add(personBodyInst);
  scene.add(personHeadInst);

  const personConfigs = [];
  for (let i = 0; i < peopleCount; i++) {
    if (i < 10) {
      const a = (i / 10) * Math.PI * 2;
      personConfigs.push({ type: 'ring', cx: 0, cz: 4, r: 1.16, y: 0.10, phase: a, speed: (i % 2 === 0 ? 1 : -1) * 0.25 });
    } else {
      const slot = GRID_SLOTS[i % 8];
      personConfigs.push({ type: 'ring', cx: slot.x, cz: slot.z, r: 1.58, y: 0.0, phase: i * 1.1, speed: (i % 2 === 0 ? 1 : -1) * 0.22 });
    }
  }

  // 9. Hero Translucent Clear Keycap Sculpture + Giant Engraved White R
  const keycapGroup = new THREE.Group();
  const keycapGeo = makeKeycapGeometry(17.6, 14.8, 7.4, 1.55, 1.20, 0.14, 6);
  const clearGlassMat = makeClearKeycapMaterial(sunDir);
  const heroCapMesh = new THREE.Mesh(keycapGeo, clearGlassMat);
  heroCapMesh.position.y = -1.8;
  keycapGroup.add(heroCapMesh);

  // Inner subtle mechanical stem & stabilizer rim inside base of keycap
  const capRim = new THREE.Mesh(new RoundedBoxGeometry(17.5, 0.18, 17.5, 2, 0.06), brassMat);
  capRim.position.y = -1.72;
  scene.add(capRim);

  // Giant Prominent White Engraved R on Top Face
  const rGeo = makeEngravedRGeometry(0.14, 14.8);
  const rMat = new THREE.MeshStandardMaterial({
    color: '#FAF6EE',
    roughness: 0.25,
    metalness: 0.05,
    emissive: '#FFF5E6',
    emissiveIntensity: 0.16
  });
  const rMesh = new THREE.Mesh(rGeo, rMat);
  rMesh.position.set(-0.08, 5.56, 0.15);
  keycapGroup.add(rMesh);

  // Subtle RK micro-legend tick bar next to R
  const tickMesh = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.07, 0.24, 1, 0.02), rMat);
  tickMesh.position.set(4.1, 5.54, 3.8);
  keycapGroup.add(tickMesh);
  scene.add(keycapGroup);

  // 10. Infinite Sunlit Keyboard Background (80 Surrounding Keys + Anodized Plate)
  const keyboardDeck = new THREE.Mesh(new THREE.PlaneGeometry(210, 210), new THREE.MeshStandardMaterial({ color: '#C6B8A3', roughness: 0.55, metalness: 0.25 }));
  keyboardDeck.rotation.x = -Math.PI * 0.5;
  keyboardDeck.position.y = -2.1;
  keyboardDeck.receiveShadow = true;
  scene.add(keyboardDeck);

  const bgCapGeo = makeKeycapGeometry(17.6, 14.6, 7.2, 1.5, 1.15, 0.14, 4);
  const bgCapMat = new THREE.MeshStandardMaterial({ color: '#EAE1D2', roughness: 0.42, metalness: 0.06 });
  const bgCapInst = new THREE.InstancedMesh(bgCapGeo, bgCapMat, 80);
  bgCapInst.receiveShadow = true;
  bgCapInst.castShadow = true;

  const wellGeo = new RoundedBoxGeometry(18.6, 0.45, 18.6, 2, 0.2);
  const wellMat = new THREE.MeshStandardMaterial({ color: '#2B2F36', roughness: 0.45, metalness: 0.6 });
  const wellInst = new THREE.InstancedMesh(wellGeo, wellMat, 81);
  wellInst.receiveShadow = true;

  const tintA = new THREE.Color('#EDE4D4');
  const tintB = new THREE.Color('#E0D4C1');
  const tintC = new THREE.Color('#D5C8B5');
  const pitch = 19.4;
  let kIdx = 0;
  let wIdx = 0;
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      dummy.position.set(gx * pitch, -1.9, gz * pitch);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wellInst.setMatrixAt(wIdx++, dummy.matrix);

      if (gx === 0 && gz === 0) continue;
      dummy.position.set(gx * pitch, -1.8, gz * pitch);
      dummy.updateMatrix();
      bgCapInst.setMatrixAt(kIdx, dummy.matrix);
      const pick = Math.abs(gx + gz) % 3;
      bgCapInst.setColorAt(kIdx, pick === 0 ? tintA : pick === 1 ? tintB : tintC);
      kIdx++;
    }
  }
  bgCapInst.instanceColor.needsUpdate = true;
  scene.add(wellInst);
  scene.add(bgCapInst);

  // 11. Sunlit Floating Dust Motes
  const dustCount = 220;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = i * 2.39996;
    const rad = 1.5 + Math.sqrt(i / dustCount) * 14.0;
    dustPos[i * 3] = Math.cos(a) * rad;
    dustPos[i * 3 + 1] = 0.25 + ((i * 73) % 100) * 0.065;
    dustPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: makeDustTexture(),
    size: 0.16,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: '#FFE6B8'
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // Pre-allocated Animation & Camera State (zero per-frame heap allocations)
  const _posPts = Array.from({ length: 7 }, () => new THREE.Vector3());
  const _tgtPts = Array.from({ length: 7 }, () => new THREE.Vector3());
  const _camPos = new THREE.Vector3();
  const _camTgt = new THREE.Vector3();
  const _tourPos = new THREE.Vector3();
  const _tourTgt = new THREE.Vector3();
  const _carPos = new THREE.Vector3();
  const _pulsePos = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  function update(camera, u, t, s = {}) {
    const uClamped = THREE.MathUtils.clamp(u, 0, 1);
    const aspect = Math.max(0.35, camera.aspect || 1.778);
    const isPortrait = aspect < 0.85;

    const yawOffset = typeof s.yaw === 'number' ? s.yaw : 0;
    const pitchOffset = typeof s.pitch === 'number' ? s.pitch : 0;
    const distMult = THREE.MathUtils.clamp(typeof s.distance === 'number' ? s.distance : 1, 0.45, 1.6);
    const selected = Number.isInteger(s.selected) ? s.selected : -1;
    const tourZoom = typeof s.zoom === 'number' ? smootherstep(s.zoom, 0, 1) : 0;

    // Animate 8 Districts
    for (let i = 0; i < 8; i++) {
      const d = districts[i];
      if (d && typeof d.animate === 'function') {
        d.animate(t, selected === i ? tourZoom : 0);
      }
    }

    // Animate Plaza Clockwork & Valves
    plazaGear1.rotation.y = t * 0.42;
    plazaGear2.rotation.y = -t * 0.75;
    for (let i = 0; i < valveWheels.length; i++) {
      valveWheels[i].rotation.z = t * (i === 0 ? 1.1 : -0.9);
    }

    // Animate Miniature Red Cars
    for (let i = 0; i < carCount; i++) {
      const cfg = carConfigs[i];
      const heading = sampleRectLoop(cfg.cx, cfg.cz, cfg.hw, cfg.hd, cfg.phase + t * cfg.speed, _carPos);
      dummy.position.set(_carPos.x, 0.045, _carPos.z);
      dummy.rotation.set(0, -heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(_carPos.x, 0.105, _carPos.z);
      dummy.updateMatrix();
      carCabInst.setMatrixAt(i, dummy.matrix);
    }
    carBodyInst.instanceMatrix.needsUpdate = true;
    carCabInst.instanceMatrix.needsUpdate = true;

    // Animate Walking Scale People
    for (let i = 0; i < peopleCount; i++) {
      const pc = personConfigs[i];
      const ang = pc.phase + t * pc.speed;
      const px = pc.cx + Math.cos(ang) * pc.r;
      const pz = pc.cz + Math.sin(ang) * pc.r;
      const bob = Math.abs(Math.sin(t * 7.5 + i)) * 0.015;
      dummy.position.set(px, pc.y + 0.055 + bob, pz);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      personBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, pc.y + 0.132 + bob, pz);
      dummy.updateMatrix();
      personHeadInst.setMatrixAt(i, dummy.matrix);
    }
    personBodyInst.instanceMatrix.needsUpdate = true;
    personHeadInst.instanceMatrix.needsUpdate = true;

    // Animate Data Pulses along Draped Cables
    for (let i = 0; i < pulseCount; i++) {
      const c = pulseCurves[i % pulseCurves.length];
      const pt = ((t * 0.45 + i / pulseCount) % 1 + 1) % 1;
      c.getPoint(pt, _pulsePos);
      dummy.position.copy(_pulsePos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + 0.25 * Math.sin(t * 6 + i));
      dummy.updateMatrix();
      pulseInst.setMatrixAt(i, dummy.matrix);
    }
    pulseInst.instanceMatrix.needsUpdate = true;

    // Gentle Sunlit Dust Drift
    dustPoints.rotation.y = t * 0.015;
    dustPoints.position.y = Math.sin(t * 0.35) * 0.09;

    // Keycap Lift-off Choreography (u = 0.64..0.94)
    const lift = smootherstep(uClamped, 0.64, 0.94);
    bgCapInst.position.y=-6.85+4.1*smootherstep(uClamped,.27,.49)*(1.-lift);
    keycapGroup.visible = lift < .27 && uClamped>.18;
    keycapGroup.position.set(0, lift * 32.0, -lift * 4.5);
    keycapGroup.rotation.set(-lift * 0.18, lift * 0.08, lift * 0.06);
    const capAlpha = smootherstep(uClamped,.18,.40)*(1.0 - smootherstep(lift, .012, .26));
    clearGlassMat.uniforms.uOpacity.value = capAlpha;
    rMat.transparent=true;
    rMat.opacity = capAlpha;

    // Camera Framing Math (Desktop vs Portrait)
    const revealFov = isPortrait ? 40 : 34;
    const revealRatio = isPortrait ? 0.92 : 0.55;
    const revealSpan = 20.5;
    const fitDist = revealSpan / (2 * Math.tan(THREE.MathUtils.degToRad(revealFov * 0.5)) * aspect * revealRatio);

    const orbitFov = isPortrait ? 40 : 36;
    const orbitSpan = isPortrait ? 15.32 : 16.0;
    const baseOrbitDist = isPortrait
      ? Math.max(21.0, orbitSpan / (2 * Math.tan(THREE.MathUtils.degToRad(orbitFov * 0.5)) * aspect * 0.88))
      : Math.max(19.5, orbitSpan / (2 * Math.tan(THREE.MathUtils.degToRad(orbitFov * 0.5)) * aspect * 0.64));

    const orbitBlend = smootherstep(uClamped, 0.86, 1.0);
    const finalAz = (isPortrait?.155:.40) + yawOffset * orbitBlend;
    const basePitch = isPortrait ? 0.94 : 0.57;
    const finalPitch = THREE.MathUtils.clamp(basePitch + pitchOffset * orbitBlend, 0.14, 1.38);
    const finalDist = baseOrbitDist * THREE.MathUtils.lerp(1.0, distMult, orbitBlend);

    // 7 C1-Continuous Spline Knots (u = 0, 1/6, 2/6, 3/6, 4/6, 5/6, 1)
    _posPts[0].set(0.42, 0.50, 5.58);
    _tgtPts[0].set(-0.06, 0.82, 1.25);

    _posPts[1].set(1.65, 1.75, 8.8);
    _tgtPts[1].set(0.0, 1.05, 0.6);

    const az2 = 0.50;
    const el2 = isPortrait ? 0.54 : 0.48;
    const d2 = fitDist * 0.82;
    _posPts[2].set(Math.sin(az2) * Math.cos(el2) * d2, Math.sin(el2) * d2 + 1.0, Math.cos(az2) * Math.cos(el2) * d2);
    _tgtPts[2].set(0, 1.15, 0);

    // u = 0.50..0.62 Keycap Reveal Plateau (u=0.55 sits cleanly here)
    const az3 = 0.40;
    const el3 = isPortrait ? 0.58 : 0.54;
    const d3 = fitDist * 1.01;
    _posPts[3].set(Math.sin(az3) * Math.cos(el3) * d3, Math.sin(el3) * d3 + 1.1, Math.cos(az3) * Math.cos(el3) * d3);
    _tgtPts[3].set(0, 1.15, 0);

    const az4 = 0.25;
    const el4 = isPortrait ? 0.56 : 0.52;
    const d4 = fitDist * 0.99;
    _posPts[4].set(Math.sin(az4) * Math.cos(el4) * d4, Math.sin(el4) * d4 + 1.05, Math.cos(az4) * Math.cos(el4) * d4);
    _tgtPts[4].set(0, 1.05, 0);

    const az5 = 0.52;
    const el5 = isPortrait ? 0.68 : 0.44;
    const d5 = baseOrbitDist * 1.12;
    _posPts[5].set(Math.sin(az5) * Math.cos(el5) * d5, Math.sin(el5) * d5 + 0.9, Math.cos(az5) * Math.cos(el5) * d5);
    _tgtPts[5].set(0, 0.9, 0);

    _posPts[6].set(
      Math.sin(finalAz) * Math.cos(finalPitch) * finalDist,
      Math.sin(finalPitch) * finalDist + 0.85,
      Math.cos(finalAz) * Math.cos(finalPitch) * finalDist
    );
    _tgtPts[6].set(0, 0.85, 0);

    evalCatmull(_posPts, uClamped, _camPos);
    evalCatmull(_tgtPts, uClamped, _camTgt);
    if(uClamped<1/6){
      const a=uClamped*6,b=a*a*(3-2*a)
      _camPos.lerpVectors(_posPts[0],_posPts[1],.54*a+.46*b)
      _camTgt.lerpVectors(_tgtPts[0],_tgtPts[1],b)
    }
    _camPos.y=Math.max(.45,_camPos.y)
    _camPos.z=uClamped<.34?Math.max(5.5,_camPos.z):_camPos.z

    // Smooth FOV curve across act
    const lowFov = isPortrait ? 45 : 42;
    let fov = THREE.MathUtils.lerp(lowFov, revealFov, smootherstep(uClamped, 0.05, 0.46));
    fov = THREE.MathUtils.lerp(fov, orbitFov, smootherstep(uClamped, 0.66, 0.98));

    // Building Tour Blend (s.selected 0..7 and s.zoom 0..1)
    if (selected >= 0 && selected < 8 && tourZoom > 0.001) {
      const slot = GRID_SLOTS[selected];
      const ht = HERO_TOURS[selected];
      const bHeight = (districts[selected] && typeof districts[selected].height === 'number') ? districts[selected].height : 2.0;
      const tourScale = isPortrait ? THREE.MathUtils.clamp(3.6 / (2 * 4.8 * Math.tan(THREE.MathUtils.degToRad(21)) * aspect * 0.78), 1.15, 2.7) : 1.0;

      _tourTgt.set(slot.x, PLINTH_Y + bHeight * 0.48, slot.z);
      _tourPos.set(
        slot.x + ht.dx * tourScale,
        PLINTH_Y + ht.dy * (isPortrait ? Math.max(1.25, tourScale * 0.9) : 1.0),
        slot.z + ht.dz * tourScale
      );

      _camPos.lerp(_tourPos, tourZoom);
      _camTgt.lerp(_tourTgt, tourZoom);
      const tourFov = isPortrait ? 40 : 35;
      fov = THREE.MathUtils.lerp(fov, tourFov, tourZoom);
    }

    // Apply Camera Pose Cleanly (zero frame-to-frame drift)
    camera.up.copy(_up);
    camera.position.copy(_camPos);
    camera.lookAt(_camTgt);

    const bankEnvelope = Math.sin(uClamped * Math.PI) * (1.0 - orbitBlend) * (1.0 - tourZoom);
    const bank = Math.sin(uClamped * Math.PI * 2.2) * 0.022 * bankEnvelope;
    camera.rotateZ(bank);

    camera.fov = fov;
    camera.updateProjectionMatrix();

    // Adjust fog smoothly for narrow portrait far framing without washing out the city
    scene.fog.near = isPortrait ? 58 : 46;
    scene.fog.far = isPortrait ? 114 : 108;

    return Math.max(0.05, _camPos.distanceTo(_camTgt));
  }

  update.anchors = anchors;
  return update;
}
