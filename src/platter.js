import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadVinylPressing } from './vinylPressing.js';

const PLATTER_X = -0.62;
const PLATTER_Z = 0.05;
const DISC_Y = 1.385;
const DISC_R = 2.38;
const PIVOT_X = 2.30;
const PIVOT_Y = 1.56;
const PIVOT_Z = -1.25;
const ARM_EFF_LEN = 3.35;
const ARM_YAW_PLAY = -0.4810;
const ARM_YAW_PARK = -0.23;

/** Smoothly remaps u in [0, 1] so u=0.55 maps to curve t=0.50 with C1 continuity. */
function remapU(u) {
  return THREE.MathUtils.clamp(u - 0.05 * Math.sin(Math.PI * u), 0, 1);
}

/** Normalizes attributes/indices and merges an array of BufferGeometries safely. */
function mergeNormalized(geos) {
  const norm = geos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    raw.dispose();
    return g;
  });
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  return merged;
}

/** Positions and orients a geometry before merging. */
function bake(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  return geo;
}

/** Generates a directional brushed-metal texture for roughness and bump variation. */
function createBrushedTexture(radial = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  if (radial) {
    for (let r = 6; r < 256; r += 1.5) {
      const v = 110 + ((Math.sin(r * 1.7) * 0.5 + 0.5) * 45) | 0;
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    for (let y = 0; y < 512; y++) {
      const v = 108 + ((Math.sin(y * 0.83) * 0.5 + Math.cos(y * 2.1) * 0.5) * 28) | 0;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 512, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Generates the brick-red and aged-cream etched VinylDeck Side A record label. */
function createLabelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  const cx = 512;
  ctx.fillStyle = '#8d2320';
  ctx.fillRect(0, 0, 1024, 1024);

  // Concentric paper grain
  for (let i = 0; i < 1800; i++) {
    const a = (i * 2.3999) % (Math.PI * 2);
    const r = Math.sqrt(i / 1800) * 510;
    ctx.fillStyle = i % 2 ? 'rgba(255,245,230,0.03)' : 'rgba(20,5,5,0.04)';
    ctx.fillRect(cx + Math.cos(a) * r, cx + Math.sin(a) * r, 3, 3);
  }

  // Cream center field & champagne gold rules
  ctx.fillStyle = '#f1e4cb';
  ctx.beginPath();
  ctx.arc(cx, cx, 326, 0, Math.PI * 2);
  ctx.fill();

  const ring = (r, color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cx, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(470, '#c8a66a', 5);
  ring(454, '#f1e4cb', 2);
  ring(326, '#8d2320', 6);
  ring(312, '#c8a66a', 2.5);
  ring(128, '#8d2320', 3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f1e4cb';
  ctx.font = '700 48px Georgia, serif';
  ctx.fillText('VINYLDECK', cx, 114);
  ctx.font = '600 22px sans-serif';
  ctx.fillStyle = '#e7cfa2';
  ctx.fillText('THE ORCHESTRA  •  ACT III', cx, 906);

  // Inner cream typography
  ctx.fillStyle = '#6f1816';
  ctx.font = '700 54px Georgia, serif';
  ctx.fillText('RK', cx, 322);
  ctx.strokeStyle = '#6f1816';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 56, 286, 112, 70);

  ctx.font = '700 32px sans-serif';
  ctx.fillText('SIDE A', cx - 208, cx);
  ctx.fillText('33⅓ RPM', cx + 206, cx);

  ctx.fillStyle = '#381515';
  ctx.font = '600 23px Georgia, serif';
  ctx.fillText('1. OVERTURE IN OXBLOOD', cx, 678);
  ctx.fillText('2. BRUSHED GOLD CADENCE', cx, 718);
  ctx.fillText('3. STYLUS NOCTURNE', cx, 758);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Generates the engraved 33 / 45 / POWER champagne-gold control escutcheon texture. */
function createControlsTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8aa76';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.strokeStyle = '#3d2a16';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = '#2b1b0e';
  ctx.font = '700 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POWER', 105, 62);
  ctx.fillText('33', 265, 62);
  ctx.fillText('45', 398, 62);
  ctx.font = '600 18px sans-serif';
  ctx.fillText('QUARTZ LOCK DIRECT DRIVE', 256, 222);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generates the classic analog warm-amber VU meter dial face. */
function createVuTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 210, 20, 256, 140, 290);
  g.addColorStop(0, '#ffe9be');
  g.addColorStop(1, '#d89b4b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  const ticks = ['-20', '-10', '-7', '-5', '-3', '0', '+3'];
  ctx.lineWidth = 4;
  ticks.forEach((lbl, i) => {
    const a = THREE.MathUtils.lerp(-2.28, -0.86, i / (ticks.length - 1));
    const hot = i >= 5;
    ctx.strokeStyle = hot ? '#a81818' : '#26170b';
    ctx.fillStyle = hot ? '#a81818' : '#26170b';
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 140, 235 + Math.sin(a) * 140);
    ctx.lineTo(256 + Math.cos(a) * 165, 235 + Math.sin(a) * 165);
    ctx.stroke();
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, 256 + Math.cos(a) * 190, 235 + Math.sin(a) * 190);
  });
  ctx.fillStyle = '#26170b';
  ctx.font = '700 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('VU', 256, 168);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generates woven red studio fabric texture and soft bokeh dust sprite. */
function createFabricTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a1019';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = alt ? 'rgba(135,28,44,0.45)' : 'rgba(28,6,12,0.5)';
      ctx.fillRect(x, y, 3, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDustTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,225,185,1)');
  g.addColorStop(0.35, 'rgba(255,195,155,0.45)');
  g.addColorStop(1, 'rgba(255,195,155,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Builds the bespoke anisotropic iridescent vinyl groove material on MeshPhysicalMaterial. */
function createVinylMaterial() {
  const dummyTex = new THREE.DataTexture(new Uint8Array([14, 12, 18, 255]), 1, 1);
  dummyTex.colorSpace = THREE.SRGBColorSpace;
  dummyTex.needsUpdate = true;

  const uniforms = {
    uPressMix: { value: 0 },
    uPressMap: { value: dummyTex },
    uAccentColor: { value: new THREE.Color(0xff7246) },
  };

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 0.95,
    clearcoatRoughness: 0.07,
    reflectivity: 0.95,
    ior: 1.54,
  });
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPressMix = uniforms.uPressMix;
    shader.uniforms.uPressMap = uniforms.uPressMap;
    shader.uniforms.uAccentColor = uniforms.uAccentColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vVinylPos;
        varying vec3 vVinylWorldPos;
        varying vec3 vVinylViewRad;
        varying vec3 vVinylWorldTan;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vVinylPos = position;
        vVinylWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec2 rad2 = normalize(position.xz + vec2(1e-5));
        vVinylViewRad = normalize((modelViewMatrix * vec4(rad2.x, 0.0, rad2.y, 0.0)).xyz);
        vVinylWorldTan = normalize((modelMatrix * vec4(-rad2.y, 0.0, rad2.x, 0.0)).xyz);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPressMix;
        uniform sampler2D uPressMap;
        uniform vec3 uAccentColor;
        varying vec3 vVinylPos;
        varying vec3 vVinylWorldPos;
        varying vec3 vVinylViewRad;
        varying vec3 vVinylWorldTan;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 discUv = clamp(vVinylPos.xz / (2.38 * 2.0) + 0.5, 0.0, 1.0);
        vec3 blackWax = vec3(0.012, 0.012, 0.016);
        vec3 customWax = texture2D(uPressMap, discUv).rgb;
        float rCol = length(vVinylPos.xz);
        float rimGlow = smoothstep(2.22, 2.38, rCol) * 0.16;
        diffuseColor.rgb = mix(blackWax, customWax * 0.92 + uAccentColor * rimGlow, uPressMix);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float rDisc = length(vVinylPos.xz);
        float grooveZone = smoothstep(0.92, 0.95, rDisc) * (1.0 - smoothstep(2.30, 2.33, rDisc));
        float trackGap = smoothstep(0.012, 0.032, abs(rDisc - 1.98))
                       * smoothstep(0.012, 0.032, abs(rDisc - 1.62))
                       * smoothstep(0.012, 0.032, abs(rDisc - 1.28));
        float leadOut = smoothstep(0.77, 0.78, rDisc) * (1.0 - smoothstep(0.91, 0.92, rDisc));
        float micro = sin(rDisc * 430.0) * 0.65 + sin(rDisc * 860.0 + 1.1) * 0.35;
        float spiralOut = sin(rDisc * 120.0 + atan(vVinylPos.z, vVinylPos.x) * 2.0);
        float amp = (grooveZone * (0.28 + 0.72 * trackGap) * micro + leadOut * 0.45 * spiralOut) * 0.24;
        normal = normalize(normal + normalize(vVinylViewRad) * amp);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rRough = length(vVinylPos.xz);
        float inGrooves = smoothstep(0.92, 0.95, rRough) * (1.0 - smoothstep(2.30, 2.33, rRough));
        float gapSmooth = smoothstep(0.012, 0.032, abs(rRough - 1.98))
                        * smoothstep(0.012, 0.032, abs(rRough - 1.62))
                        * smoothstep(0.012, 0.032, abs(rRough - 1.28));
        roughnessFactor = mix(0.06, 0.25, inGrooves * gapSmooth);`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 viewW = normalize(cameraPosition - vVinylWorldPos);
        float aniso = pow(1.0 - abs(dot(viewW, normalize(vVinylWorldTan))), 4.5);
        float rIri = length(vVinylPos.xz);
        float band = smoothstep(0.92, 0.95, rIri) * (1.0 - smoothstep(2.30, 2.33, rIri));
        vec3 spectral = 0.5 + 0.5 * cos(6.2831 * (rIri * 1.45 + dot(viewW, normalize(vVinylWorldTan)) * 0.9) + vec3(0.0, 2.094, 4.188));
        vec3 sheenCol = mix(spectral, mix(spectral, uAccentColor * 1.35, 0.55), uPressMix);
        outgoingLight += sheenCol * aniso * band * (0.14 + 0.08 * uPressMix);
        #include <opaque_fragment>`
      );
  };
  return mat;
}

/** Builds the turntable, studio architecture, lights, and returns pure seekable update(camera,u,t,s). */
export function build(scene) {
  scene.background = new THREE.Color(0x14070e);
  scene.fog = new THREE.FogExp2(0x14070e, 0.022);

  const brushedLinear = createBrushedTexture(false);
  const brushedRadial = createBrushedTexture(true);
  const fabricTex = createFabricTexture();

  // Shared physical materials
  const matOxblood = new THREE.MeshPhysicalMaterial({
    color: 0x4b0b16,
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    bumpMap: brushedLinear,
    bumpScale: 0.0015,
  });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xd4b277,
    roughness: 0.24,
    metalness: 0.92,
    roughnessMap: brushedLinear,
    bumpMap: brushedLinear,
    bumpScale: 0.002,
  });
  const matSilver = new THREE.MeshStandardMaterial({
    color: 0xdce0e6,
    roughness: 0.20,
    metalness: 0.95,
    roughnessMap: brushedRadial,
    bumpMap: brushedRadial,
    bumpScale: 0.0025,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: 0xf0f3f7,
    roughness: 0.09,
    metalness: 0.98,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: 0x1b191d,
    roughness: 0.44,
    metalness: 0.72,
  });
  const matRubber = new THREE.MeshStandardMaterial({
    color: 0x111013,
    roughness: 0.85,
    metalness: 0.05,
  });
  const matRedJewel = new THREE.MeshPhysicalMaterial({
    color: 0xd90f28,
    emissive: 0x55040d,
    emissiveIntensity: 0.75,
    roughness: 0.05,
    metalness: 0.0,
    transmission: 0.55,
    ior: 1.77,
    thickness: 0.12,
    clearcoat: 1.0,
  });

  const deckRoot = new THREE.Group();
  scene.add(deckRoot);

  // --- 1. Plinth & Isolation Feet ---
  const oxbloodParts = [
    bake(new RoundedBoxGeometry(6.8, 0.64, 5.3, 5, 0.09), 0, 0.66, 0),
    bake(new RoundedBoxGeometry(6.55, 0.12, 5.05, 4, 0.05), 0, 0.36, 0),
  ];
  const plinthMesh = new THREE.Mesh(mergeNormalized(oxbloodParts), matOxblood);
  plinthMesh.castShadow = plinthMesh.receiveShadow = true;
  deckRoot.add(plinthMesh);

  // Champagne gold merged trim: perimeter frame, platter well ring, armboard, strobe hood, feet rings
  const goldParts = [
    bake(new THREE.TorusGeometry(2.53, 0.036, 16, 96), PLATTER_X, 0.99, PLATTER_Z, Math.PI / 2),
    bake(new RoundedBoxGeometry(1.85, 0.04, 2.35, 3, 0.015), PIVOT_X - 0.12, 0.985, PIVOT_Z + 0.38),
    bake(new THREE.CylinderGeometry(0.42, 0.46, 0.07, 48), PIVOT_X, 1.01, PIVOT_Z),
    bake(new THREE.BoxGeometry(6.64, 0.045, 0.08), 0, 0.98, 2.61),
    bake(new THREE.BoxGeometry(6.64, 0.045, 0.08), 0, 0.98, -2.61),
    bake(new THREE.BoxGeometry(0.08, 0.045, 5.18), -3.36, 0.98, 0),
    bake(new THREE.BoxGeometry(0.08, 0.045, 5.18), 3.36, 0.98, 0),
    // Strobe tower hood & motor pod collar
    bake(new RoundedBoxGeometry(0.32, 0.24, 0.42, 3, 0.03), -2.62, 1.09, 1.48, 0, 0.58, 0),
    bake(new THREE.CylinderGeometry(0.40, 0.44, 0.05, 40), -2.84, 0.99, -1.76),
    // VU meter bezel frame
    bake(new RoundedBoxGeometry(1.16, 0.36, 0.46, 3, 0.03), 2.18, 0.95, 2.25, -0.35, 0, 0),
  ];
  const footCoords = [[-2.85, -2.10], [2.85, -2.10], [-2.85, 2.10], [2.85, 2.10]];
  footCoords.forEach(([fx, fz]) => {
    goldParts.push(bake(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 32), fx, 0.09, fz));
  });
  const goldMesh = new THREE.Mesh(mergeNormalized(goldParts), matGold);
  goldMesh.castShadow = goldMesh.receiveShadow = true;
  deckRoot.add(goldMesh);

  // Dark metal merged chassis: recessed sub-skirt, feet rubber pads, tonearm rest, vents, rear RCA
  const darkParts = [
    bake(new RoundedBoxGeometry(6.3, 0.16, 4.8, 3, 0.04), 0, 0.26, 0),
    bake(new THREE.CylinderGeometry(2.49, 2.49, 0.04, 72), PLATTER_X, 0.98, PLATTER_Z),
    bake(new THREE.CylinderGeometry(0.34, 0.36, 0.14, 36), -2.84, 1.05, -1.76),
    bake(new THREE.CylinderGeometry(0.05, 0.06, 0.72, 20), 1.78, 1.34, 0.99),
    bake(new THREE.TorusGeometry(0.075, 0.018, 10, 20, Math.PI * 1.25), 1.78, 1.74, 0.99, 0, 1.35, Math.PI * 0.88),
  ];
  footCoords.forEach(([fx, fz]) => {
    darkParts.push(bake(new THREE.CylinderGeometry(0.38, 0.33, 0.15, 32), fx, 0.17, fz));
    darkParts.push(bake(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32), fx, 0.025, fz));
  });
  for (let i = 0; i < 8; i++) {
    darkParts.push(bake(new THREE.BoxGeometry(0.06, 0.22, 0.28), 3.39, 0.66, -1.4 + i * 0.22));
  }
  const darkMesh = new THREE.Mesh(mergeNormalized(darkParts), matDarkMetal);
  darkMesh.castShadow = darkMesh.receiveShadow = true;
  deckRoot.add(darkMesh);

  // Control escutcheon plate (33 / 45 / Power) + tactile buttons
  const ctrlPlate = new THREE.Mesh(
    new RoundedBoxGeometry(1.42, 0.035, 0.72, 3, 0.012),
    new THREE.MeshStandardMaterial({ map: createControlsTexture(), roughness: 0.28, metalness: 0.82 })
  );
  ctrlPlate.position.set(-2.45, 0.988, 2.16);
  ctrlPlate.receiveShadow = true;
  deckRoot.add(ctrlPlate);

  const btnGeo = new RoundedBoxGeometry(0.24, 0.07, 0.24, 3, 0.015);
  const btnPositions = [-2.82, -2.38, -2.02];
  btnPositions.forEach((bx) => {
    const btn = new THREE.Mesh(btnGeo, matSilver);
    btn.position.set(bx, 1.02, 2.20);
    btn.castShadow = true;
    deckRoot.add(btn);
  });

  // Warm indicator LEDs (Power, 33 RPM, Strobe Neon)
  const matLedAmber = new THREE.MeshStandardMaterial({
    color: 0xff9238,
    emissive: 0xff6218,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const matLedStrobe = new THREE.MeshStandardMaterial({
    color: 0xff4818,
    emissive: 0xff3008,
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });
  const pwrLed = new THREE.Mesh(new THREE.RingGeometry(0.135, 0.158, 24), matLedAmber);
  pwrLed.rotation.x = -Math.PI / 2;
  pwrLed.position.set(-2.82, 1.008, 2.20);
  const rpmLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), matLedAmber);
  rpmLed.position.set(-2.38, 1.015, 1.98);
  const strobePrism = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), matLedStrobe);
  strobePrism.position.set(-2.51, 1.11, 1.38);
  strobePrism.rotation.y = 0.58;
  deckRoot.add(pwrLed, rpmLed, strobePrism);

  // VU Meter (dial face, pivoting physical needle, glass lens)
  const vuGroup = new THREE.Group();
  vuGroup.position.set(2.18, 0.96, 2.25);
  vuGroup.rotation.x = -0.35;
  deckRoot.add(vuGroup);

  const vuTex = createVuTexture();
  const matVuFace = new THREE.MeshStandardMaterial({
    map: vuTex,
    emissive: 0xff9438,
    emissiveMap: vuTex,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  });
  const vuFace = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.28), matVuFace);
  vuFace.position.set(0, 0.01, 0.21);
  vuGroup.add(vuFace);

  const vuNeedlePivot = new THREE.Group();
  vuNeedlePivot.position.set(0, -0.10, 0.218);
  const vuNeedle = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.22, 0.008),
    new THREE.MeshBasicMaterial({ color: 0x1a0d06 })
  );
  vuNeedle.position.y = 0.11;
  vuNeedlePivot.add(vuNeedle);
  vuGroup.add(vuNeedlePivot);

  const vuGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.30),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.88, ior: 1.5, thickness: 0.02 })
  );
  vuGlass.position.set(0, 0.01, 0.225);
  vuGroup.add(vuGlass);

  // --- 2. Exposed Brass Drive Capstan & Belt ---
  const pulleyGroup = new THREE.Group();
  pulleyGroup.position.set(-2.84, 1.15, -1.76);
  const pulleyGeo = mergeNormalized([
    bake(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 32), 0, 0, 0),
    bake(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 32), 0, 0.07, 0),
    bake(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 24), 0, 0.11, 0),
  ]);
  const pulleyMesh = new THREE.Mesh(pulleyGeo, matGold);
  pulleyMesh.castShadow = true;
  pulleyGroup.add(pulleyMesh);
  deckRoot.add(pulleyGroup);

  // Tangent drive belt wrapping pulley (-2.84,-1.76) and platter sub-step (r=2.47)
  const beltPts = [];
  const pAng = Math.atan2(-1.76 - PLATTER_Z, -2.84 - PLATTER_X);
  for (let i = 0; i < 6; i++) {
    const a = pAng - 1.15 + (i / 5) * 2.3;
    beltPts.push(new THREE.Vector3(-2.84 + Math.cos(a) * 0.12, 1.11, -1.76 + Math.sin(a) * 0.12));
  }
  for (let i = 0; i < 20; i++) {
    const a = pAng + 0.42 + (i / 19) * (Math.PI * 2 - 0.84);
    beltPts.push(new THREE.Vector3(PLATTER_X + Math.cos(a) * 2.475, 1.11, PLATTER_Z + Math.sin(a) * 2.475));
  }
  const beltCurve = new THREE.CatmullRomCurve3(beltPts, true);
  const beltMesh = new THREE.Mesh(new THREE.TubeGeometry(beltCurve, 96, 0.016, 8, true), matRubber);
  deckRoot.add(beltMesh);

  // --- 3. Rotating Platter, 180 Strobe Dots, Vinyl Disc, Label & Spindle ---
  const record = new THREE.Group();
  record.position.set(PLATTER_X, 0, PLATTER_Z);
  deckRoot.add(record);

  const platterProfile = [
    new THREE.Vector2(0.08, 1.01),
    new THREE.Vector2(2.47, 1.01),
    new THREE.Vector2(2.47, 1.16),
    new THREE.Vector2(2.44, 1.19),
    new THREE.Vector2(2.44, 1.29),
    new THREE.Vector2(2.39, 1.33),
    new THREE.Vector2(0.06, 1.33),
  ];
  const platterMesh = new THREE.Mesh(new THREE.LatheGeometry(platterProfile, 96), matSilver);
  platterMesh.castShadow = platterMesh.receiveShadow = true;
  record.add(platterMesh);

  // 180 Machined Strobe Dots (InstancedMesh)
  const strobeDotGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.018, 10);
  strobeDotGeo.rotateX(Math.PI / 2);
  const strobeDots = new THREE.InstancedMesh(strobeDotGeo, matChrome, 180);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const r = 2.468;
    dummy.position.set(Math.sin(a) * r, 1.10 + (i % 2) * 0.022, Math.cos(a) * r);
    dummy.rotation.set(0, a, 0);
    dummy.updateMatrix();
    strobeDots.setMatrixAt(i, dummy.matrix);
  }
  record.add(strobeDots);

  // Ribbed anti-static mat
  const matProfile = [
    new THREE.Vector2(0.06, 1.33),
    new THREE.Vector2(2.34, 1.33),
    new THREE.Vector2(2.34, 1.356),
    new THREE.Vector2(2.12, 1.358),
    new THREE.Vector2(2.10, 1.353),
    new THREE.Vector2(1.40, 1.356),
    new THREE.Vector2(1.38, 1.352),
    new THREE.Vector2(0.06, 1.356),
  ];
  const rubberMat = new THREE.Mesh(new THREE.LatheGeometry(matProfile, 84), matRubber);
  rubberMat.receiveShadow = true;
  record.add(rubberMat);

  // Glossy Black Vinyl Disc (r = 2.38, top exactly at DISC_Y = 1.385)
  const vinylProfile = [
    new THREE.Vector2(0.05, 1.356),
    new THREE.Vector2(DISC_R, 1.356),
    new THREE.Vector2(DISC_R, 1.383),
    new THREE.Vector2(DISC_R - 0.03, 1.389),
    new THREE.Vector2(DISC_R - 0.07, DISC_Y),
    new THREE.Vector2(0.76, DISC_Y),
    new THREE.Vector2(0.74, 1.388),
    new THREE.Vector2(0.05, 1.388),
  ];
  const vinylGeo = new THREE.LatheGeometry(vinylProfile, 128);
  const vinylMat = createVinylMaterial();
  const vinylDisc = new THREE.Mesh(vinylGeo, vinylMat);
  vinylDisc.castShadow = vinylDisc.receiveShadow = true;
  record.add(vinylDisc);

  // Classic brick-red label + custom cover-art label crossfading cleanly with uPressMix
  const baseLabelTex = createLabelTexture();
  const labelMat = new THREE.MeshStandardMaterial({ map: baseLabelTex, roughness: 0.42, metalness: 0.05 });
  const labelMesh = new THREE.Mesh(new THREE.CircleGeometry(0.735, 72), labelMat);
  labelMesh.rotation.x = -Math.PI / 2;
  labelMesh.position.y = 1.3905;
  labelMesh.receiveShadow = true;
  record.add(labelMesh);

  const customLabelMat = new THREE.MeshStandardMaterial({
    map: baseLabelTex,
    roughness: 0.36,
    metalness: 0.05,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const customLabelMesh = new THREE.Mesh(new THREE.CircleGeometry(0.736, 72), customLabelMat);
  customLabelMesh.rotation.x = -Math.PI / 2;
  customLabelMesh.position.y = 1.3916;
  record.add(customLabelMesh);

  // Propped vinyl jacket sleeve on stage behind-left of deck (displays vibrant cover art)
  const sleeveGroup = new THREE.Group();
  sleeveGroup.position.set(-4.35, 1.46, -2.55);
  sleeveGroup.rotation.set(-0.14, 0.44, 0.03);
  const sleeveCardMat = new THREE.MeshStandardMaterial({ color: 0x1a1219, roughness: 0.75, metalness: 0.05 });
  const sleeveArtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.46,
    metalness: 0.04,
    emissive: 0x221622,
    emissiveIntensity: 0.16,
  });
  const sleeveBox = new THREE.Mesh(new RoundedBoxGeometry(2.68, 2.68, 0.075, 2, 0.015), sleeveCardMat);
  sleeveBox.castShadow = sleeveBox.receiveShadow = true;
  const sleeveFront = new THREE.Mesh(new THREE.PlaneGeometry(2.60, 2.60), sleeveArtMat);
  sleeveFront.position.z = 0.041;
  sleeveGroup.add(sleeveBox, sleeveFront);
  sleeveGroup.visible = false;
  deckRoot.add(sleeveGroup);

  // Machined Chrome Center Spindle & Gold Stabilizer Collar
  const spindleGeo = mergeNormalized([
    bake(new THREE.CylinderGeometry(0.044, 0.044, 0.25, 28), 0, 1.50, 0),
    bake(new THREE.SphereGeometry(0.044, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.625, 0),
  ]);
  const spindleMesh = new THREE.Mesh(spindleGeo, matChrome);
  spindleMesh.castShadow = true;
  record.add(spindleMesh);

  const collarMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.032, 36), matGold);
  collarMesh.position.y = 1.404;
  collarMesh.castShadow = true;
  record.add(collarMesh);

  // --- 4. Intricate Gimballed Tonearm (mathematically touches DISC_Y = 1.385 at s.needle = 1) ---
  const tonearmBase = new THREE.Group();
  tonearmBase.position.set(PIVOT_X, 0, PIVOT_Z);
  deckRoot.add(tonearmBase);

  // VTA dial, cueing bridge & anti-skate assembly
  const baseHardware = new THREE.Mesh(
    mergeNormalized([
      bake(new THREE.CylinderGeometry(0.28, 0.30, 0.24, 32), 0, 1.15, 0),
      bake(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 24), -0.34, 1.10, 0.30),
      bake(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 16), -0.22, 1.16, 0.44),
    ]),
    matDarkMetal
  );
  baseHardware.castShadow = true;
  tonearmBase.add(baseHardware);

  const cueBridge = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.016, 10, 24, Math.PI * 0.42),
    matRubber
  );
  cueBridge.rotation.set(Math.PI / 2, 0, 1.55);
  cueBridge.position.set(-0.39, 1.44, 0.75);
  tonearmBase.add(cueBridge);

  const tonearmYawGroup = new THREE.Group();
  tonearmYawGroup.position.set(0, PIVOT_Y, 0);
  tonearmBase.add(tonearmYawGroup);

  // Outer gimbal U-yoke (rotates with yaw)
  const yokeMesh = new THREE.Mesh(
    mergeNormalized([
      bake(new THREE.BoxGeometry(0.36, 0.05, 0.18), 0, -0.18, 0),
      bake(new THREE.BoxGeometry(0.05, 0.32, 0.16), -0.16, -0.02, 0),
      bake(new THREE.BoxGeometry(0.05, 0.32, 0.16), 0.16, -0.02, 0),
      bake(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 18), 0, 0, 0, 0, 0, Math.PI / 2),
    ]),
    matSilver
  );
  yokeMesh.castShadow = true;
  tonearmYawGroup.add(yokeMesh);

  // Tonearm Pitch Group (local +Z points toward headshell/stylus; negative rotation.x raises stylus!)
  const tonearmPitchGroup = new THREE.Group();
  tonearmYawGroup.add(tonearmPitchGroup);

  // Inner gimbal housing, tracking-force counterweight, lateral weight & S-shaped wand
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.14),
    new THREE.Vector3(-0.04, 0.01, 0.92),
    new THREE.Vector3(-0.14, 0.005, 1.75),
    new THREE.Vector3(-0.07, -0.005, 2.38),
    new THREE.Vector3(0, -0.01, 2.74),
  ]);
  const armChromeMesh = new THREE.Mesh(
    mergeNormalized([
      bake(new THREE.CylinderGeometry(0.036, 0.036, 0.88, 20), 0, 0, -0.44, Math.PI / 2),
      bake(new THREE.CylinderGeometry(0.145, 0.145, 0.28, 36), 0, 0, -0.58, Math.PI / 2),
      bake(new THREE.TubeGeometry(armCurve, 44, 0.031, 14, false)),
      bake(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 20), 0, -0.01, 2.75, Math.PI / 2),
      // Lateral balance outrigger
      bake(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 12), 0.16, 0, -0.10, 0, 0, Math.PI / 2),
      bake(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 20), 0.26, 0, -0.10, 0, 0, Math.PI / 2),
    ]),
    matChrome
  );
  armChromeMesh.castShadow = true;
  tonearmPitchGroup.add(armChromeMesh);

  // Champagne-gold gimbal pivot caps & counterweight tracking dial ring
  const armGoldMesh = new THREE.Mesh(
    mergeNormalized([
      bake(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 20), 0, 0, 0, 0, 0, Math.PI / 2),
      bake(new THREE.CylinderGeometry(0.152, 0.152, 0.06, 36), 0, 0, -0.42, Math.PI / 2),
      bake(new THREE.BoxGeometry(0.19, 0.19, 0.22), 0, 0, 0),
    ]),
    matGold
  );
  armGoldMesh.castShadow = true;
  tonearmPitchGroup.add(armGoldMesh);

  // Angled Headshell & Moving-Coil Cartridge Assembly (exact stylus at local (0, -0.175, 3.35))
  const headshellGroup = new THREE.Group();
  headshellGroup.position.set(0, -0.01, 2.80);
  headshellGroup.rotation.y = 0.28; // Authentic headshell offset angle
  tonearmPitchGroup.add(headshellGroup);

  const headshellBody = new THREE.Mesh(
    mergeNormalized([
      bake(new RoundedBoxGeometry(0.18, 0.032, 0.46, 2, 0.008), 0, 0.015, 0.24),
      bake(new THREE.CylinderGeometry(0.009, 0.009, 0.14, 10), 0.12, 0.03, 0.36, 0, 0, -0.45),
    ]),
    matDarkMetal
  );
  headshellBody.castShadow = true;
  headshellGroup.add(headshellBody);

  // Cartridge body (oxblood & gold)
  const cartBody = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.095, 0.26, 2, 0.01), matOxblood);
  cartBody.position.set(0, -0.048, 0.31);
  cartBody.castShadow = true;
  headshellGroup.add(cartBody);

  const cartPlate = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.018, 0.27), matGold);
  cartPlate.position.set(0, -0.005, 0.31);
  headshellGroup.add(cartPlate);

  // Red ruby jewel accent on cartridge front
  const redJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 1), matRedJewel);
  redJewel.position.set(0, -0.048, 0.445);
  redJewel.scale.set(1.1, 0.85, 0.7);
  headshellGroup.add(redJewel);

  // 4 Color-coded cartridge wiring leads
  const wireColors = [0xd62828, 0xf2f2f2, 0x2a9d4e, 0x2667ff];
  wireColors.forEach((col, i) => {
    const xOff = -0.045 + i * 0.03;
    const wCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xOff, -0.01, 0.04),
      new THREE.Vector3(xOff * 1.3, -0.045, 0.11),
      new THREE.Vector3(xOff, -0.04, 0.19),
    ]);
    const wMesh = new THREE.Mesh(
      new THREE.TubeGeometry(wCurve, 12, 0.0055, 6, false),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })
    );
    headshellGroup.add(wMesh);
  });

  // Angled Cantilever & Diamond Stylus Tip positioned so world position at pitch=0 hits (0, -0.175, 3.35)
  // Solve local in headshellGroup: world offset from (0,-0.01,2.80) rotated by +0.28 around Y to (0,-0.175,3.35)
  // Wait: stylus offset from headshell pivot is (0, -0.165, 0.55) in tonearm space; rotate by -0.28 around Y:
  const sDx = -0.55 * Math.sin(0.28);
  const sDz = 0.55 * Math.cos(0.28);
  const cantCurve = new THREE.LineCurve3(
    new THREE.Vector3(0, -0.088, 0.41),
    new THREE.Vector3(sDx, -0.155, sDz)
  );
  const cantilever = new THREE.Mesh(new THREE.TubeGeometry(cantCurve, 4, 0.0055, 8, false), matChrome);
  headshellGroup.add(cantilever);

  const diamondTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.011, 0.024, 6),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transmission: 0.9, ior: 2.4 })
  );
  diamondTip.rotation.x = Math.PI;
  diamondTip.position.set(sDx, -0.153, sDz); // cone tip extends -0.012 -> exact -0.165 (-0.175 total)
  headshellGroup.add(diamondTip);

  // --- 5. Red Fabric / Dark Aubergine Architectural Studio Set ---
  const stageFabric = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.6, 0.5, 72),
    new THREE.MeshPhysicalMaterial({
      map: fabricTex,
      bumpMap: fabricTex,
      bumpScale: 0.012,
      roughness: 0.88,
      sheen: 0.8,
      sheenColor: new THREE.Color(0x9b2234),
      sheenRoughness: 0.6,
    })
  );
  stageFabric.position.y = -0.25;
  stageFabric.receiveShadow = true;
  scene.add(stageFabric);

  const stageTrim = new THREE.Mesh(
    new THREE.TorusGeometry(7.22, 0.065, 16, 96),
    matDarkMetal
  );
  stageTrim.rotation.x = Math.PI / 2;
  stageTrim.position.y = -0.02;
  scene.add(stageTrim);

  const studioFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 28, 0.2, 64),
    new THREE.MeshStandardMaterial({ color: 0x160911, roughness: 0.72, metalness: 0.15 })
  );
  studioFloor.position.y = -0.52;
  studioFloor.receiveShadow = true;
  scene.add(studioFloor);

  // Impossible Architecture Colonnade Fins (rear semicircle + flank acoustic ribs, never blocking camera)
  const ribGeo = new RoundedBoxGeometry(0.42, 13.5, 1.15, 2, 0.05);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x260c1a, roughness: 0.42, metalness: 0.35 });
  const ribCount = 36;
  const ribs = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
  for (let i = 0; i < ribCount; i++) {
    const a = THREE.MathUtils.lerp(Math.PI * 0.88, Math.PI * 2.12, i / (ribCount - 1));
    const r = 10.6 + (i % 2) * 1.45;
    dummy.position.set(Math.cos(a) * r, 5.4 + (i % 3) * 0.6, Math.sin(a) * r);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    ribs.setMatrixAt(i, dummy.matrix);
  }
  scene.add(ribs);

  // Overhead cantilevered architectural ring
  const archHalo = new THREE.Mesh(
    new THREE.TorusGeometry(9.6, 0.24, 16, 80, Math.PI * 1.3),
    matGold
  );
  archHalo.rotation.set(Math.PI / 2, 0, Math.PI * 0.85);
  archHalo.position.set(0, 7.8, -0.5);
  scene.add(archHalo);

  // --- 6. Ambient Dust Motes ---
  const dustCount = 240;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 23421.631) % 1;
    const z = (Math.sin(i * 39.425) * 19283.141) % 1;
    dustSeed[i * 3] = (x - Math.floor(x)) * 10 - 5;
    dustSeed[i * 3 + 1] = (y - Math.floor(y)) * 4.2 + 0.5;
    dustSeed[i * 3 + 2] = (z - Math.floor(z)) * 8.5 - 4.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      map: createDustTexture(),
      size: 0.065,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(dustPoints);

  // --- 7. Lights (5 total, 1 shadow caster 1024) ---
  const keyLight = new THREE.SpotLight(0xfff0db, 68, 28, Math.PI * 0.17, 0.48, 1.45);
  keyLight.position.set(-4.6, 7.4, 5.4);
  keyLight.target.position.set(0, 1.1, 0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 3.5;
  keyLight.shadow.camera.far = 16.0;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.018;
  scene.add(keyLight, keyLight.target);

  const rimLight = new THREE.DirectionalLight(0xc2ceff, 2.4);
  rimLight.position.set(4.5, 4.6, -6.2);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xff7d54, 18, 18, 1.4);
  fillLight.position.set(5.4, 2.4, 4.9);
  scene.add(fillLight);

  const hemiLight = new THREE.HemisphereLight(0x4a2036, 0x12050a, 0.95);
  scene.add(hemiLight);

  const accentLight = new THREE.PointLight(0xff4a1c, 2.2, 3.6, 2.0);
  accentLight.position.set(-2.35, 1.24, 1.25);
  scene.add(accentLight);

  // --- 8. Pre-allocated C1 Camera Splines & Scratch Vectors ---
  const camCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.38, 1.88, 1.18),   // u=0.00: tight macro spindle & rotating label
    new THREE.Vector3(-2.35, 3.25, 4.65),   // u~0.28: sweeping crane across strobe & platter
    new THREE.Vector3(3.65, 5.20, 11.25),   // u=0.55: hero 3/4 view revealing whole instrument
    new THREE.Vector3(2.85, 2.35, 4.85),    // u~0.78: gliding low toward tonearm & headshell
    new THREE.Vector3(1.56, 1.61, 2.68),    // u=1.00: intimate low macro on needle & groove highlights
  ]);
  const aimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(PLATTER_X, 1.44, PLATTER_Z),
    new THREE.Vector3(-0.95, 1.20, 0.25),
    new THREE.Vector3(0.0, 0.94, 0.0),
    new THREE.Vector3(0.70, 1.32, 1.20),
    new THREE.Vector3(0.62, 1.41, 1.56),
  ]);

  const vCam = new THREE.Vector3();
  const vAim = new THREE.Vector3();
  const vDir = new THREE.Vector3();

  // Base audiophile lighting colors + extracted album cover palette targets
  const baseBg = new THREE.Color(0x14070e);
  const baseFill = new THREE.Color(0xff7d54);
  const baseRim = new THREE.Color(0xc2ceff);
  const baseAccent = new THREE.Color(0xff4a1c);
  const baseHemiSky = new THREE.Color(0x4a2036);

  const pressBg = baseBg.clone();
  const pressFill = baseFill.clone();
  const pressRim = baseRim.clone();
  const pressAccent = baseAccent.clone();
  const pressHemiSky = baseHemiSky.clone();
  let pressingReady = false;

  loadVinylPressing((info) => {
    vinylMat.userData.uniforms.uPressMap.value = info.waxTexture;
    vinylMat.userData.uniforms.uAccentColor.value.setRGB(
      info.palette.accent[0] / 255,
      info.palette.accent[1] / 255,
      info.palette.accent[2] / 255
    );
    customLabelMat.map = info.labelTexture;
    customLabelMat.needsUpdate = true;
    sleeveArtMat.map = info.coverTexture;
    sleeveArtMat.needsUpdate = true;
    sleeveGroup.visible = true;

    pressFill.setRGB(info.palette.primary[0] / 255, info.palette.primary[1] / 255, info.palette.primary[2] / 255);
    pressRim.setRGB(info.palette.secondary[0] / 255, info.palette.secondary[1] / 255, info.palette.secondary[2] / 255);
    pressAccent.setRGB(info.palette.accent[0] / 255, info.palette.accent[1] / 255, info.palette.accent[2] / 255);
    pressBg.setRGB(
      (info.palette.deepBase[0] / 255) * 0.42,
      (info.palette.deepBase[1] / 255) * 0.36,
      (info.palette.deepBase[2] / 255) * 0.56
    );
    pressHemiSky.copy(pressRim).lerp(pressFill, 0.45).multiplyScalar(0.55);
    pressingReady = true;
    update.pressingInfo = {
      name: info.pressingName,
      track: info.trackTitle,
      album: info.albumTitle,
      ms: info.pressMs,
      hex: info.palette.hex,
    };
  });

  function update(camera, u, t, s = {}) {
    const disc = s.disc ?? t * 1.4;
    const needle = THREE.MathUtils.clamp(s.needle ?? 1, 0, 1);
    const level = THREE.MathUtils.clamp(s.level ?? 0.35, 0, 1);
    const speed = THREE.MathUtils.clamp(s.speed ?? 1, 0, 2);
    const pressMix = pressingReady ? THREE.MathUtils.clamp(s.press ?? 0, 0, 1) : 0;

    // Morph vinyl disc from audiophile black to custom-pressed wax + cover art label + ambient palette
    vinylMat.userData.uniforms.uPressMix.value = pressMix;
    customLabelMat.opacity = pressMix;
    sleeveArtMat.emissiveIntensity = 0.08 + pressMix * 0.24 + level * 0.08;
    sleeveGroup.position.y = 1.46 + Math.sin(t * 0.7) * 0.015 * pressMix;
    scene.background.copy(baseBg).lerp(pressBg, pressMix * 0.72);
    scene.fog.color.copy(scene.background);
    fillLight.color.copy(baseFill).lerp(pressFill, pressMix * 0.85);
    rimLight.color.copy(baseRim).lerp(pressRim, pressMix * 0.88);
    accentLight.color.copy(baseAccent).lerp(pressAccent, pressMix * 0.78);
    hemiLight.color.copy(baseHemiSky).lerp(pressHemiSky, pressMix * 0.65);

    // Drive rotating platter, label, spindle, strobe & brass capstan pulley
    record.rotation.y = disc;
    pulleyGroup.rotation.y = -disc * 7.2;

    // Tonearm kinematics: swing smoothly from rest (0..0.48), drop vertically to outer groove (0.38..1)
    const swing = THREE.MathUtils.smoothstep(needle, 0.0, 0.48);
    const drop = THREE.MathUtils.smoothstep(needle, 0.38, 1.0);
    const liftArc = Math.sin(Math.min(needle / 0.65, 1) * Math.PI) * 0.048;
    tonearmYawGroup.rotation.y = THREE.MathUtils.lerp(ARM_YAW_PARK, ARM_YAW_PLAY, swing);
    tonearmPitchGroup.rotation.x = THREE.MathUtils.lerp(-0.082, 0.0, drop) - liftArc;
    cueBridge.position.y = THREE.MathUtils.lerp(1.54, 1.38, drop);

    // Audio-reactive LEDs, VU meter physical needle, jewel & strobe light
    const vuTarget = THREE.MathUtils.lerp(-0.62, 0.56, Math.pow(level, 0.85));
    vuNeedlePivot.rotation.z = -vuTarget;
    matVuFace.emissiveIntensity = 0.55 + level * 0.65;
    matLedAmber.emissiveIntensity = 1.6 + level * 1.8;
    const strobePulse = 0.82 + 0.18 * Math.sin(t * (18 + speed * 24));
    matLedStrobe.emissiveIntensity = (2.4 + speed * 1.2) * strobePulse;
    accentLight.intensity = (1.6 + level * 1.5) * strobePulse;
    matRedJewel.emissiveIntensity = 0.55 + level * 1.1;

    // Pure seekable ambient dust drift
    const posArr = dustGeo.attributes.position.array;
    for (let i = 0; i < dustCount; i++) {
      const ix = i * 3;
      posArr[ix] = dustSeed[ix] + Math.sin(t * 0.18 + i) * 0.35;
      posArr[ix + 1] = 0.45 + ((dustSeed[ix + 1] + t * 0.06) % 4.4);
      posArr[ix + 2] = dustSeed[ix + 2] + Math.cos(t * 0.15 + i * 1.7) * 0.35;
    }
    dustGeo.attributes.position.needsUpdate = true;

    // Camera choreography with smooth aspect-aware hero framing at u=0.55
    const uClamped = THREE.MathUtils.clamp(u, 0, 1);
    const sCurve = remapU(uClamped);
    camCurve.getPoint(sCurve, vCam);
    aimCurve.getPoint(sCurve, vAim);

    const aspect = camera.aspect || 1.778;
    const isPortrait = aspect < 0.85;
    const heroBell = Math.pow(Math.sin(Math.PI * sCurve), 2);
    if (isPortrait) vCam.y += heroBell * 1.45;

    // Calibrate FOV & hero distance to fill ~55% width on desktop, ~92% on portrait at u=0.55
    const baseFov = isPortrait ? 34 : 28;
    const heroFov = isPortrait ? 48 : 36;
    const fov = THREE.MathUtils.lerp(baseFov, heroFov, heroBell);

    const targetFill = isPortrait ? 0.92 : 0.55;
    const subjectWidth = 8.05;
    const reqHeroDist = subjectWidth / (2 * Math.tan(THREE.MathUtils.degToRad(heroFov * 0.5)) * aspect * targetFill);
    const baseHeroDist = vCam.distanceTo(vAim);
    vDir.subVectors(vCam, vAim).normalize();
    const finalDist = THREE.MathUtils.lerp(baseHeroDist, reqHeroDist, heroBell);
    vCam.copy(vAim).addScaledVector(vDir, finalDist);

    // Subtle organic breathing & C1 roll bank
    const bank = Math.sin(uClamped * Math.PI * 2) * 0.028 + Math.sin(t * 0.35) * 0.004;
    camera.position.copy(vCam);
    camera.lookAt(vAim);
    camera.rotateZ(bank);
    camera.fov = fov;
    camera.updateProjectionMatrix();

    return Math.max(0.05, camera.position.distanceTo(vAim));
  }
  update.pressingInfo = null;
  return update;
}
