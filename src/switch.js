import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function mergeBatch(geos) {
  const prepared = geos.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    if (!ni.getAttribute('uv')) {
      const count = ni.getAttribute('position').count;
      ni.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return ni;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of geos) g.dispose();
  for (const g of prepared) if (!geos.includes(g)) g.dispose();
  return merged;
}

function addM(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  geo.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  ));
  return geo;
}

function bevelExtrude(pts, depth, bevel = 0.012, segs = 3) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function makeRetainingRing(rIn, rOut, h, bevel = 0.008) {
  const pts = [
    new THREE.Vector2(rIn + bevel, 0),
    new THREE.Vector2(rOut - bevel, 0),
    new THREE.Vector2(rOut, bevel),
    new THREE.Vector2(rOut, h - bevel),
    new THREE.Vector2(rOut - bevel, h),
    new THREE.Vector2(rIn + bevel * 1.4, h),
    new THREE.Vector2(rIn, h - bevel * 1.2),
    new THREE.Vector2(rIn, bevel),
    new THREE.Vector2(rIn + bevel, 0),
  ];
  return new THREE.LatheGeometry(pts, 48);
}

function makeScrewGeo(r = 0.028, len = 0.07) {
  const shaft = addM(new THREE.CylinderGeometry(r * 0.52, r * 0.48, len, 14), 0, -len * 0.5, 0);
  const collar = addM(new THREE.CylinderGeometry(r, r * 0.72, 0.014, 18), 0, 0.007, 0);
  const head = addM(new THREE.CylinderGeometry(r * 0.92, r, 0.016, 18), 0, 0.022, 0);
  const cap = addM(new THREE.CylinderGeometry(r * 0.65, r * 0.92, 0.006, 18), 0, 0.033, 0);
  return mergeBatch([shaft, collar, head, cap]);
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255, 250, 238, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 165, 72, 0.85)');
  g.addColorStop(0.52, 'rgba(241, 58, 10, 0.35)');
  g.addColorStop(1.0, 'rgba(241, 58, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAmberPolyMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x3a210f, metalness: 0.04, roughness: 0.09, transparent: true, opacity: 0.40,
    clearcoat: 1.0, clearcoatRoughness: 0.05, ior: 1.58, reflectivity: 0.95,
    envMapIntensity: 1.65, side: THREE.DoubleSide, depthWrite: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
       gl_FragColor.rgb += vec3(0.92, 0.56, 0.22) * fres * 0.42;
       gl_FragColor.a = clamp(gl_FragColor.a + fres * 0.36, 0.0, 0.88);
       #include <dithering_fragment>`
    );
  };
  return mat;
}

export function buildSwitch(scene) {
  const root = new THREE.Group();
  root.name = 'mechanical-switch';
  scene.add(root);

  const mats = {
    obsidian: new THREE.MeshPhysicalMaterial({ color: 0x101216, metalness: 0.36, roughness: 0.20, clearcoat: 0.88, clearcoatRoughness: 0.11, envMapIntensity: 1.35 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x1b1d23, metalness: 0.46, roughness: 0.42, envMapIntensity: 1.0 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8b979, metalness: 0.94, roughness: 0.21, envMapIntensity: 1.35 }),
    springGold: new THREE.MeshPhysicalMaterial({ color: 0xe6c884, metalness: 0.98, roughness: 0.11, clearcoat: 0.45, clearcoatRoughness: 0.07, envMapIntensity: 1.55 }),
    brushed: new THREE.MeshStandardMaterial({ color: 0x9aa1aa, metalness: 0.90, roughness: 0.30, envMapIntensity: 1.15 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf0eadc, metalness: 0.02, roughness: 0.23, clearcoat: 0.55, clearcoatRoughness: 0.15, envMapIntensity: 1.05 }),
    vermilion: new THREE.MeshPhysicalMaterial({ color: 0xf13a0a, metalness: 0.06, roughness: 0.20, clearcoat: 0.72, clearcoatRoughness: 0.12, envMapIntensity: 1.1 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc99c4e, metalness: 0.93, roughness: 0.23, envMapIntensity: 1.25, side: THREE.DoubleSide }),
    silver: new THREE.MeshStandardMaterial({ color: 0xf3f5f8, metalness: 0.98, roughness: 0.08, envMapIntensity: 1.55 }),
    amber: makeAmberPolyMaterial(),
  };

  const addMesh = (geo, mat, parent = root, cast = true, recv = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
  };

  // --- 1. STATIC INNER CHASSIS (keeps x[-0.40, 0.40] y[0, 0.29] tunnel clear) ---
  const obs = [];
  const grp = [];
  const brs = [];
  const cer = [];
  const gld = [];

  for (const s of [-1, 1]) {
    // Stepped obsidian outer cheeks (|x| in [0.42, 0.68], y in [0.16, 1.26])
    obs.push(addM(new RoundedBoxGeometry(0.24, 1.06, 0.97, 3, 0.022), s * 0.54, 0.69, -0.075));
    obs.push(addM(new RoundedBoxGeometry(0.16, 0.78, 0.74, 3, 0.018), s * 0.50, 0.92, -0.02));
    // Lower pedestal ribs & contact terminal blocks (at z = 0.49, |x| = 0.48)
    obs.push(addM(new RoundedBoxGeometry(0.18, 0.24, 0.13, 3, 0.016), s * 0.50, 0.36, 0.39));
    grp.push(addM(new RoundedBoxGeometry(0.08, 0.76, 0.32, 2, 0.012), s * 0.44, 0.76, -0.22));
    // Brushed titanium trim bands & machinist index ticks
    brs.push(addM(new RoundedBoxGeometry(0.255, 0.036, 1.06, 2, 0.008), s * 0.54, 0.25, 0));
    brs.push(addM(new RoundedBoxGeometry(0.255, 0.030, 0.96, 2, 0.008), s * 0.54, 1.14, 0));
    for (let k = 0; k < 7; k++) {
      brs.push(addM(new RoundedBoxGeometry(0.024, 0.014, 0.06, 1, 0.003), s * 0.662, 0.42 + k * 0.10, 0.34));
      brs.push(addM(new RoundedBoxGeometry(0.024, 0.014, 0.06, 1, 0.003), s * 0.662, 0.42 + k * 0.10, -0.34));
    }
    // Stationary ivory ceramic vertical guide channels (y = 0.68..1.48)
    cer.push(addM(new RoundedBoxGeometry(0.065, 0.80, 0.075, 2, 0.012), s * 0.38, 1.08, 0.13));
    cer.push(addM(new RoundedBoxGeometry(0.065, 0.80, 0.075, 2, 0.012), s * 0.38, 1.08, -0.13));
    cer.push(addM(new RoundedBoxGeometry(0.045, 0.80, 0.22, 2, 0.010), s * 0.415, 1.08, 0));
    // Gold PCB locating pins & side standoff feet (outside tunnel)
    gld.push(addM(new THREE.CylinderGeometry(0.032, 0.024, 0.16, 16), s * 0.56, 0.08, -0.36));
    gld.push(addM(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 16), s * 0.56, 0.16, -0.36));
    gld.push(addM(new THREE.CylinderGeometry(0.026, 0.020, 0.16, 16), s * 0.56, 0.08, 0.36));
    gld.push(addM(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 16), s * 0.56, 0.16, 0.36));
    // Knurled brass bushings, hex sockets, and scribed travel marks.
    for(const y of [.555,1.1]){
      brs.push(addM(new THREE.CylinderGeometry(.065,.066,.026,32),s*.553,y,.419,Math.PI/2));
      gld.push(addM(new THREE.TorusGeometry(.055,.006,6,32),s*.553,y,.434));
      obs.push(addM(new THREE.CylinderGeometry(.028,.027,.004,6),s*.553,y,.434,Math.PI/2));
    }
    for(let j=0;j<11;j++){
      const major=j%5===0;
      (major?gld:brs).push(addM(new THREE.BoxGeometry(major?.076:.039,.005,.003),s*(major?.556:.575),.657+j*.033,.411));
    }
    gld.push(addM(new RoundedBoxGeometry(.012,.385,.009,1,.003),s*.48,.825,.415));
    // Gold leaf anchor clamps
    gld.push(addM(new RoundedBoxGeometry(0.08, 0.11, 0.12, 2, 0.012), s * 0.46, 0.40, 0.49));
  }

  for(let j=-3;j<=3;j++){
    brs.push(addM(new RoundedBoxGeometry(.029,.008,.56,1,.003),j*.099,.305,0));
  }
  // Elevated spring bridge above camera tunnel (y = 0.305..0.38, leaves y[0, 0.29] open!)
  obs.push(addM(new RoundedBoxGeometry(0.88, 0.072, 0.58, 3, 0.016), 0, 0.342, 0));
  grp.push(addM(new THREE.CylinderGeometry(0.32, 0.34, 0.024, 36), 0, 0.376, 0));
  // Lower gold machined spring retaining ring + central guide boss
  gld.push(addM(makeRetainingRing(0.21, 0.33, 0.055, 0.008), 0, 0.378, 0));
  gld.push(addM(new THREE.CylinderGeometry(0.16, 0.19, 0.11, 28), 0, 0.43, 0));

  // --- 2. DOGLEG GOLD SIGNAL RAIL (right leaf -> x+0.42 -> dips to x=0 only at y<0.07 -> (0,0.03,0.66)) ---
  const railPts = [
    new THREE.Vector3(0.46, 0.40, 0.49),
    new THREE.Vector3(0.46, 0.34, 0.54),
    new THREE.Vector3(0.42, 0.18, 0.58),
    new THREE.Vector3(0.38, 0.062, 0.61),
    new THREE.Vector3(0.32, 0.042, 0.64),
    new THREE.Vector3(0.15, 0.034, 0.66),
    new THREE.Vector3(0.0, 0.030, 0.66),
  ];
  const railCurve = new THREE.CatmullRomCurve3(railPts, false, 'catmullrom', 0.18);
  gld.push(new THREE.TubeGeometry(railCurve, 64, 0.016, 12, false));
  // PCB pickup pad at EXACT world (0, 0.03, 0.66)
  gld.push(addM(new RoundedBoxGeometry(0.15, 0.028, 0.13, 3, 0.008), 0, 0.022, 0.66));
  gld.push(addM(new RoundedBoxGeometry(0.10, 0.014, 0.085, 2, 0.005), 0, 0.033, 0.66));

  addMesh(mergeBatch(obs), mats.obsidian);
  addMesh(mergeBatch(grp), mats.graphite);
  addMesh(mergeBatch(brs), mats.brushed);
  addMesh(mergeBatch(cer), mats.ceramic);
  addMesh(mergeBatch(gld), mats.gold);

  // --- 3. MOVING VERMILION STEM ASSEMBLY (animates down 0.24 * press) ---
  const stemGroup = new THREE.Group();
  root.add(stemGroup);

  const stemRed = [
    // Upper MX cross (+ bars, y = 1.66..1.94)
    addM(new RoundedBoxGeometry(0.28, 0.28, 0.084, 3, 0.014), 0, 1.80, 0),
    addM(new RoundedBoxGeometry(0.084, 0.28, 0.28, 3, 0.014), 0, 1.80, 0),
    // Stepped stem shoulder & collar (y = 1.54..1.68)
    addM(new RoundedBoxGeometry(0.40, 0.13, 0.36, 3, 0.024), 0, 1.615, 0),
    // Central core & spring guide spigot (down to y = 1.28)
    addM(new RoundedBoxGeometry(0.44, 0.24, 0.34, 3, 0.022), 0, 1.44, 0),
    addM(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 24), 0, 1.31, 0),
  ];
  const stemBlk = [
    // Black underside piston plate (y = 1.28..1.35)
    addM(new RoundedBoxGeometry(0.58, 0.065, 0.44, 3, 0.016), 0, 1.32, 0),
  ];
  stemRed.push(addM(new THREE.CylinderGeometry(.135,.13,.50,40),0,1.025,0));
  stemBlk.push(addM(new THREE.CylinderGeometry(.14,.14,.046,40),0,.792,0));
  const stemCer = [];
  for (const s of [-1, 1]) {
    // Ivory ceramic slider bearing shoes riding inside stationary ceramic guides
    stemCer.push(addM(new RoundedBoxGeometry(0.075, 0.25, 0.18, 2, 0.014), s * 0.33, 1.46, 0));
    // Front actuator cams descending to push folded brass leaves at z ~ 0.45
    stemBlk.push(addM(bevelExtrude([
      [-0.04, 0], [0.055, 0], [0.065, -0.34], [0.022, -0.58], [-0.025, -0.56], [-0.035, -0.20]
    ], 0.075, 0.01, 2), s * 0.21, 1.30, 0.44, 0, s < 0 ? Math.PI : 0, 0));
  }
  const stemRing = makeRetainingRing(0.21, 0.325, 0.048, 0.008);
  addM(stemRing, 0, 1.265, 0);

  addMesh(mergeBatch(stemRed), mats.vermilion, stemGroup);
  addMesh(mergeBatch(stemBlk), mats.graphite, stemGroup);
  addMesh(mergeBatch(stemCer), mats.ceramic, stemGroup);
  addMesh(stemRing, mats.gold, stemGroup);

  // --- 4. POLISHED GOLD HELICAL SPRING (r=0.27, wr=0.035, 7 turns, y=0.38..1.29-0.24*press) ---
  const SP_R = 0.27;
  const SP_WR = 0.035;
  const SP_TURNS = 7.0;
  const SEG_U = 224;
  const SEG_V = 14;
  const ringVerts = SEG_U + 1;
  const vertCount = ringVerts * (SEG_V + 1) + 2 * (SEG_V + 1);
  const spPos = new Float32Array(vertCount * 3);
  const spNorm = new Float32Array(vertCount * 3);
  const spIdx = [];

  for (let i = 0; i < SEG_U; i++) {
    for (let j = 0; j < SEG_V; j++) {
      const a = i * (SEG_V + 1) + j;
      const b = (i + 1) * (SEG_V + 1) + j;
      const c = (i + 1) * (SEG_V + 1) + (j + 1);
      const d = i * (SEG_V + 1) + (j + 1);
      spIdx.push(a, d, b, b, d, c);
    }
  }
  // Cap indices
  const capStart = ringVerts * (SEG_V + 1);
  for (let j = 0; j < SEG_V; j++) {
    spIdx.push(capStart, capStart + 1 + ((j + 1) % SEG_V), capStart + 1 + j);
    const topC = capStart + SEG_V + 1;
    spIdx.push(topC, topC + 1 + j, topC + 1 + ((j + 1) % SEG_V));
  }

  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute('normal', new THREE.BufferAttribute(spNorm, 3));
  spGeo.setIndex(spIdx);
  addMesh(spGeo, mats.springGold);

  function updateSpring(press) {
    const yMin = 0.38;
    const yMax = 1.29 - 0.24 * press;
    const cy0 = yMin + 0.015;
    const cy1 = yMax - 0.015;
    const span = cy1 - cy0;
    const slope = span / (SP_TURNS * Math.PI * 2);

    for (let i = 0; i <= SEG_U; i++) {
      const u = i / SEG_U;
      const th = u * SP_TURNS * Math.PI * 2;
      // Smooth tight-end profile: 0.85x pitch at ends, 1.06x in center (zero self-intersection)
      const h = u - 0.032 * Math.sin(Math.PI * 2 * u);
      const cy = cy0 + h * span;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const nx = ct;
      const nz = st;
      // Tangent T = (-SP_R*sin, slope, SP_R*cos), binormal B approx perpendicular to N & T
      const tLen = Math.hypot(SP_R, slope);
      const bx = (st * slope) / tLen;
      const by = SP_R / tLen;
      const bz = (-ct * slope) / tLen;

      for (let j = 0; j <= SEG_V; j++) {
        const phi = (j / SEG_V) * Math.PI * 2;
        const cp = Math.cos(phi);
        const sp = Math.sin(phi);
        const vx = nx * cp + bx * sp;
        const vy = by * sp;
        const vz = nz * cp + bz * sp;
        const px = SP_R * ct + SP_WR * vx;
        const py = Math.min(yMax, Math.max(yMin, cy + SP_WR * vy));
        const pz = SP_R * st + SP_WR * vz;
        const idx = (i * (SEG_V + 1) + j) * 3;
        spPos[idx] = px;
        spPos[idx + 1] = py;
        spPos[idx + 2] = pz;
        spNorm[idx] = vx;
        spNorm[idx + 1] = vy;
        spNorm[idx + 2] = vz;
      }
    }
    // End caps
    for (let end = 0; end < 2; end++) {
      const srcRow = end === 0 ? 0 : SEG_U;
      const dst = (capStart + end * (SEG_V + 1)) * 3;
      const th = end * SP_TURNS * Math.PI * 2;
      const cx = SP_R * Math.cos(th);
      const cz = SP_R * Math.sin(th);
      const cy = end === 0 ? cy0 : cy1;
      spPos[dst] = cx; spPos[dst + 1] = cy; spPos[dst + 2] = cz;
      spNorm[dst] = end === 0 ? 0 : 0;
      spNorm[dst + 1] = 0;
      spNorm[dst + 2] = end === 0 ? -1 : 1;
      for (let j = 0; j < SEG_V; j++) {
        const sIdx = (srcRow * (SEG_V + 1) + j) * 3;
        const dIdx = dst + (1 + j) * 3;
        spPos[dIdx] = spPos[sIdx]; spPos[dIdx + 1] = spPos[sIdx + 1]; spPos[dIdx + 2] = spPos[sIdx + 2];
        spNorm[dIdx] = spNorm[dst]; spNorm[dIdx + 1] = 0; spNorm[dIdx + 2] = spNorm[dst + 2];
      }
    }
    spGeo.attributes.position.needsUpdate = true;
    spGeo.attributes.normal.needsUpdate = true;
    spGeo.computeBoundingSphere();
  }

  // --- 5. FOLDED BRASS LEAF CONTACTS & SILVER TIPS AT z = 0.49 ---
  const LEAF_SEGS = 28;
  const LEAF_THK = 0.015;
  const LEAF_W = 0.068;

  function createLeafRibbon() {
    const verts = (LEAF_SEGS + 1) * 4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    const idx = [];
    for (let i = 0; i < LEAF_SEGS; i++) {
      const a = i * 4;
      const b = (i + 1) * 4;
      idx.push(a, b, a + 1, b, b + 1, a + 1); // front
      idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); // back
      idx.push(a, a + 2, b, b, a + 2, b + 2); // outer edge
      idx.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3); // inner edge
    }
    geo.setIndex(idx);
    const mesh = addMesh(geo, mats.brass);
    return { geo, mesh };
  }

  const leafL = createLeafRibbon();
  const leafR = createLeafRibbon();

  const makeTip = (side) => {
    const tipGeo = mergeBatch([
      addM(new RoundedBoxGeometry(0.018, 0.064, 0.056, 3, 0.005), side * 0.015, 0, 0),
      addM(new THREE.SphereGeometry(0.020, 16, 12), side * 0.007, 0, 0, 0, 0, 0, 0.35, 1.0, 0.9),
    ]);
    return addMesh(tipGeo, mats.silver);
  };
  const tipL = makeTip(-1);
  const tipR = makeTip(1);

  function updateLeaves(press) {
    const p = smooth(0, 1, press);
    const gapHalf = 0.075 * (1 - p); // gap 0.15 at press=0, 0 at press=1 -> EXACT (0, 0.56, 0.49)
    const tipInnerX = gapHalf;
    const tipBacking = tipInnerX + 0.020;

    for (const side of [-1, 1]) {
      const tipObj = side < 0 ? tipL : tipR;
      tipObj.position.set(side * tipInnerX, 0.56, 0.49);

      // Folded S-bow control points in XY at z = 0.49
      const ctrl = [
        new THREE.Vector3(side * 0.46, 0.40, 0.49),
        new THREE.Vector3(side * (0.43 - 0.02 * p), 0.72, 0.49),
        new THREE.Vector3(side * (0.31 - 0.04 * p), 0.87, 0.49),
        new THREE.Vector3(side * (0.17 - 0.04 * p), 0.76 - 0.03 * p, 0.49),
        new THREE.Vector3(side * tipBacking, 0.56, 0.49),
      ];
      const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.4);
      const posAttr = (side < 0 ? leafL : leafR).geo.attributes.position;
      const arr = posAttr.array;

      for (let i = 0; i <= LEAF_SEGS; i++) {
        const u = i / LEAF_SEGS;
        const pt = curve.getPointAt(u);
        const tan = curve.getTangentAt(u);
        // Normal in XY plane
        const nx = -tan.y * side * (LEAF_THK * 0.5);
        const ny = tan.x * side * (LEAF_THK * 0.5);
        const hw = LEAF_W * 0.5 * (u > 0.82 ? lerp(1.0, 0.72, (u - 0.82) / 0.18) : 1.0);
        const base = i * 12;
        arr[base] = pt.x + nx;     arr[base + 1] = pt.y + ny;     arr[base + 2] = pt.z + hw;
        arr[base + 3] = pt.x - nx; arr[base + 4] = pt.y - ny; arr[base + 5] = pt.z + hw;
        arr[base + 6] = pt.x + nx; arr[base + 7] = pt.y + ny; arr[base + 8] = pt.z - hw;
        arr[base + 9] = pt.x - nx; arr[base + 10] = pt.y - ny; arr[base + 11] = pt.z - hw;
      }
      posAttr.needsUpdate = true;
      (side < 0 ? leafL : leafR).geo.computeVertexNormals();
    }
  }

  // --- 6. EXPLODING OUTER AMBER POLYCARBONATE SHELL, CLIPS & GOLD MICRO-SCREWS ---
  const shellPieces = [];
  for (const s of [-1, 1]) {
    // Upper housing half: leaves open front +Z central bay (|x| >= 0.27 at front)
    const upperGrp = new THREE.Group();
    root.add(upperGrp);
    const upperAmb = [
      // Side hood & shoulder
      addM(bevelExtrude([
        [0.28, 1.20], [0.72, 1.20], [0.72, 1.72], [0.58, 1.82], [0.27, 1.82], [0.27, 1.60], [0.42, 1.54], [0.42, 1.28]
      ], 1.12, 0.014, 3), 0, 0, -0.02, 0, s < 0 ? Math.PI : 0, 0),
      // Front corner cheek (stays clear of central viewing window!)
      addM(new RoundedBoxGeometry(0.24, 0.56, 0.24, 3, 0.018), s * 0.60, 1.48, 0.60),
    ];
    const upperGld = [
      addM(makeScrewGeo(0.026, 0.06), s * 0.72, 1.64, 0.34, 0, 0, -s * Math.PI * 0.5),
      addM(makeScrewGeo(0.026, 0.06), s * 0.72, 1.64, -0.34, 0, 0, -s * Math.PI * 0.5),
      addM(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 12), s * 0.48, 1.22, 0.48),
    ];
    const upperBrs = [
      addM(new RoundedBoxGeometry(0.03, 0.04, 1.04, 2, 0.008), s * 0.72, 1.26, -0.02),
    ];
    addMesh(mergeBatch(upperAmb), mats.amber, upperGrp, false, true);
    addMesh(mergeBatch(upperGld), mats.gold, upperGrp);
    addMesh(mergeBatch(upperBrs), mats.brushed, upperGrp);

    // Lower side rail
    const railGrp = new THREE.Group();
    root.add(railGrp);
    const railAmb = [
      addM(new RoundedBoxGeometry(0.11, 0.94, 1.38, 3, 0.020), s * 0.68, 0.69, 0),
      addM(new RoundedBoxGeometry(0.16, 0.14, 1.44, 3, 0.016), s * 0.65, 0.23, 0),
    ];
    const railGld = [
      addM(makeScrewGeo(0.024, 0.055), s * 0.73, 0.44, 0.42, 0, 0, -s * Math.PI * 0.5),
      addM(makeScrewGeo(0.024, 0.055), s * 0.73, 0.44, -0.42, 0, 0, -s * Math.PI * 0.5),
      // Side retaining clip
      addM(new RoundedBoxGeometry(0.04, 0.34, 0.16, 2, 0.008), s * 0.745, 0.84, 0),
    ];
    addMesh(mergeBatch(railAmb), mats.amber, railGrp, false, true);
    addMesh(mergeBatch(railGld), mats.gold, railGrp);

    // Rear quarter shroud (y >= 0.31 so tunnel y[0, 0.29] is always open, explodes to |x| >= 1.40)
    const rearGrp = new THREE.Group();
    root.add(rearGrp);
    const rearAmb = [
      addM(new RoundedBoxGeometry(0.62, 0.90, 0.12, 3, 0.020), s * 0.34, 0.77, -0.66),
    ];
    const rearGld = [
      addM(makeScrewGeo(0.024, 0.055), s * 0.48, 0.96, -0.71, -Math.PI * 0.5, 0, 0),
      addM(new RoundedBoxGeometry(0.18, 0.04, 0.04, 2, 0.008), s * 0.34, 0.42, -0.72),
    ];
    addMesh(mergeBatch(rearAmb), mats.amber, rearGrp, false, true);
    addMesh(mergeBatch(rearGld), mats.gold, rearGrp);

    shellPieces.push({ s, upperGrp, railGrp, rearGrp });
  }

  // --- 7. ADVANCING ORANGE-WHITE CURRENT PULSE ALONG SIGNAL RAIL ---
  const pulsePts = [
    new THREE.Vector3(0.0, 0.56, 0.49),
    new THREE.Vector3(0.13, 0.73, 0.49),
    new THREE.Vector3(0.27, 0.87, 0.49),
    new THREE.Vector3(0.41, 0.72, 0.49),
    ...railPts,
  ];
  const pulseCurve = new THREE.CatmullRomCurve3(pulsePts, false, 'catmullrom', 0.2);
  const pulseGeo = new THREE.TubeGeometry(pulseCurve, 96, 0.021, 10, false);
  const pulseUniforms = { uCurrent: { value: 0 } };
  const pulseMat = new THREE.ShaderMaterial({
    uniforms: pulseUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vU; void main(){ vU=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uCurrent; varying float vU;
      void main() {
        float dist = uCurrent - vU;
        if (dist < -0.06) discard;
        float headGlow = exp(-pow(dist * 10.0, 2.0));
        float trail = smoothstep(0.55, 0.0, max(dist, 0.0)) * step(0.0, dist);
        float intensity = headGlow * 1.45 + trail * 0.42;
        vec3 col = mix(vec3(0.95, 0.23, 0.04), vec3(1.0, 0.94, 0.82), clamp(headGlow * 1.1, 0.0, 1.0));
        gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
      }`,
  });
  const pulseMesh = addMesh(pulseGeo, pulseMat, root, false, false);
  pulseMesh.visible = false;

  const haloSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95,
  }));
  haloSprite.visible = false;
  root.add(haloSprite);

  // Initialize geometries at rest pose
  let lastPress = -1;
  updateSpring(0);
  updateLeaves(0);
  lastPress = 0;

  return function update(t, press = 0, open = 0, current = 0) {
    root.visible = t < 10.1;
    if(!root.visible)return;
    const p = clamp01(press);
    const o = clamp01(open);
    const c = clamp01(current);

    // Stem + spring + brass leaves
    stemGroup.position.y = -0.24 * p;
    if (Math.abs(p - lastPress) > 1e-5) {
      updateSpring(p);
      updateLeaves(p);
      lastPress = p;
    }

    // Staggered precision watch-like unlatch & explode (all side/back pieces >= +/- 1.35)
    const unlatch = smooth(0.0, 0.28, o);
    const glideSide = smooth(0.10, 0.88, o);
    const glideTop = smooth(0.22, 1.00, o);
    const glideRear = smooth(0.16, 0.94, o);

    for (const { s, upperGrp, railGrp, rearGrp } of shellPieces) {
      railGrp.position.set(s * (0.04 * unlatch + 0.78 * glideSide), 0.03 * glideSide, 0);
      railGrp.rotation.z = -s * 0.04 * glideSide;

      upperGrp.position.set(s * (0.03 * unlatch + 0.96 * glideTop), 0.22 * glideTop, 0.04 * glideTop);
      upperGrp.rotation.z = -s * 0.09 * glideTop;

      rearGrp.position.set(s * (1.18 * glideRear), 0.08 * glideRear, -0.22 * glideRear);
      rearGrp.rotation.y = s * 0.14 * glideRear;
    }

    // Advancing orange-white current pulse along signal rail
    const showPulse = c > 0.002;
    pulseMesh.visible = showPulse;
    haloSprite.visible = showPulse;
    if (showPulse) {
      pulseUniforms.uCurrent.value = c;
      const pt = pulseCurve.getPointAt(c);
      haloSprite.position.copy(pt);
      const pulseScale = 0.20 + 0.08 * Math.sin(c * Math.PI);
      haloSprite.scale.set(pulseScale, pulseScale, 1);
    }
  };
}
