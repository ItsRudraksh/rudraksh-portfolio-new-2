import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

function createGlowTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r = Math.sqrt(dx * dx + dy * dy);
      const falloff = smoothstep(1.0, 0.68, r);
      const core = Math.exp(-r * r * 11.0) * 0.62 + Math.exp(-r * r * 3.1) * 0.38;
      const v = clamp(core * falloff, 0, 1);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();
  const disposables = [];

  const roomGeo = new THREE.BoxGeometry(44, 34, 44);
  const roomMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      void main() {
        vec3 d = normalize(vPos);
        float up = smoothstep(-0.35, 0.75, d.y);
        vec3 base = mix(vec3(0.005, 0.005, 0.007), vec3(0.016, 0.020, 0.028), up);
        // Subtle directional studio bounce gradients: cool left-rear, warm right-front
        float coolWall = pow(max(0.0, dot(d, normalize(vec3(-0.85, 0.15, -0.35)))), 4.0);
        float warmWall = pow(max(0.0, dot(d, normalize(vec3(0.85, 0.20, 0.35)))), 4.5);
        float ceiling = pow(max(0.0, d.y), 6.0);
        vec3 col = base
          + vec3(0.09, 0.13, 0.21) * coolWall
          + vec3(0.18, 0.13, 0.08) * warmWall
          + vec3(0.05, 0.05, 0.06) * ceiling;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));
  disposables.push(roomGeo, roomMat);

  const softboxVert = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const softboxFrag = `
    uniform vec3 uColor;
    uniform float uIntensity;
    varying vec2 vUv;
    void main() {
      float sx = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
      float sy = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
      float mask = pow(max(0.0, sx), 0.55) * pow(max(0.0, sy), 0.75);
      gl_FragColor = vec4(uColor * (uIntensity * mask), 1.0);
    }
  `;

  const addStrip = (pos, rot, w, h, colorHex, intensity) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uIntensity: { value: intensity },
      },
      vertexShader: softboxVert,
      fragmentShader: softboxFrag,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(m);
    disposables.push(geo, mat);
  };

  // Strategic long softbox strips for crisp champagne-gold streaks & dark-field contrast
  addStrip([0.5, 13.5, -1.5], [Math.PI * 0.5, 0, -0.32], 22, 2.3, 0xfff5e4, 7.6); // Overhead raking warm key strip
  addStrip([-5.2, 12.2, 5.5], [Math.PI * 0.54, 0.18, 0.25], 12, 1.4, 0xeaf2ff, 4.4); // Secondary cool top streak
  addStrip([-13.0, 4.2, 4.5], [0, Math.PI * 0.38, 0], 2.1, 15.0, 0xd8e8ff, 5.2); // Tall cool-silver left accent
  addStrip([13.2, 3.6, 1.5], [0, -Math.PI * 0.45, 0], 2.2, 14.0, 0xffe0b5, 4.8); // Right warm champagne bounce
  addStrip([0.0, 3.4, -14.5], [0.12, 0, 0], 22.0, 1.5, 0xe8f0ff, 5.8); // Rear crisp horizon rim ribbon
  addStrip([0.0, -12.0, 2.0], [-Math.PI * 0.5, 0, 0], 14.0, 3.5, 0xced8e8, 0.42); // Faint underside lift

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.0, 0.1, 100);
  pmrem.dispose();
  for (const d of disposables) d.dispose();
  return envRT.texture;
}

function buildDustSystem(scene) {
  const COUNT = 165;
  const basePos = new Float32Array(COUNT * 3);
  const phase = new Float32Array(COUNT);
  const size = new Float32Array(COUNT);
  const glintFreq = new Float32Array(COUNT);
  const tint = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    const isMacro = i < 72;
    if (isMacro) {
      basePos[i * 3] = (hash(i * 3.1 + 1) - 0.5) * 8.5;
      basePos[i * 3 + 1] = 0.18 + hash(i * 3.7 + 2) * 3.3;
      basePos[i * 3 + 2] = -2.2 + hash(i * 4.3 + 3) * 5.8;
      size[i] = 0.006 + hash(i * 5.1) * 0.011;
    } else {
      const u = hash(i * 2.9 + 7);
      const laneZ = lerp(3.5, -24.5, u);
      const laneBiasX = lerp(0.0, -4.5, u);
      basePos[i * 3] = laneBiasX + (hash(i * 3.3 + 4) - 0.5) * 14.0;
      basePos[i * 3 + 1] = 0.12 + hash(i * 4.1 + 5) * 5.6;
      basePos[i * 3 + 2] = laneZ;
      size[i] = 0.011 + hash(i * 5.7) * 0.018;
    }
    phase[i] = hash(i * 7.3 + 9) * Math.PI * 2;
    glintFreq[i] = 0.45 + hash(i * 9.1 + 11) * 1.15;
    tint[i] = hash(i * 11.7 + 13);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aFreq', new THREE.BufferAttribute(glintFreq, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uWarmth: { value: 0.5 },
    },
    vertexShader: `
      attribute float aPhase;
      attribute float aSize;
      attribute float aFreq;
      attribute float aTint;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vGlint;
      varying float vAlpha;
      varying float vTint;

      void main() {
        float t = uTime;
        // Slow suspended thermal air drift (never falling snow)
        vec3 drift = vec3(
          sin(t * 0.23 + aPhase) * 0.09 + cos(t * 0.11 + aPhase * 1.7) * 0.05,
          sin(t * 0.17 + aPhase * 1.3) * 0.05 + cos(t * 0.09 + aPhase) * 0.03,
          cos(t * 0.19 + aPhase * 0.8) * 0.08
        );
        vec3 pos = position + drift;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(0.01, -mvPos.z);

        float nearFade = smoothstep(0.32, 0.95, dist);
        float farFade = 1.0 - smoothstep(10.0, 22.0, dist);
        vAlpha = nearFade * farFade;

        float angle = 0.5 + 0.5 * sin(t * aFreq + aPhase * 2.1);
        vGlint = pow(angle, 14.0);
        vTint = aTint;

        float pxSize = aSize * (420.0 / dist) * uPixelRatio * (1.0 + vGlint * 0.85);
        gl_PointSize = clamp(pxSize, 1.2, 11.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uWarmth;
      varying float vGlint;
      varying float vAlpha;
      varying float vTint;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d2 = dot(uv, uv);
        if (d2 > 0.25) discard;
        float core = exp(-d2 * 18.0);
        float halo = exp(-d2 * 6.5) * 0.35;
        float lum = (core * (0.20 + vGlint * 1.45) + halo * (0.14 + vGlint * 0.45)) * vAlpha;

        vec3 coolCol = vec3(0.68, 0.80, 0.98);
        vec3 warmCol = vec3(1.00, 0.86, 0.64);
        vec3 col = mix(coolCol, warmCol, clamp(vTint * 0.65 + uWarmth * 0.35, 0.0, 1.0));
        col = mix(col, vec3(1.0, 0.96, 0.88), vGlint * 0.65);

        gl_FragColor = vec4(col * lum, lum);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  scene.add(points);
  return { points, mat };
}

function buildSparkSystem(scene) {
  const COUNT = 54;
  // Sleek 3D tapered diamond streak aligned along +Z
  const positions = new Float32Array([
    0, 0, 0.035,
    0.0045, 0, 0,
    0, 0.0045, 0,
    -0.0045, 0, 0,
    0, -0.0045, 0,
    0, 0, -0.045,
  ]);
  const indices = [
    0, 1, 2,  0, 2, 3,  0, 3, 4,  0, 4, 1,
    5, 2, 1,  5, 3, 2,  5, 4, 3,  5, 1, 4,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;

  const p0 = new Float32Array(COUNT * 3);
  const v0 = new Float32Array(COUNT * 3);
  const life = new Float32Array(COUNT);
  const thick = new Float32Array(COUNT);

  const cInit = new THREE.Color(1, 1, 1);
  for (let i = 0; i < COUNT; i++) {
    p0[i * 3] = (hash(i * 4.1 + 1) - 0.5) * 0.022;
    p0[i * 3 + 1] = 0.56 + (hash(i * 4.7 + 2) - 0.5) * 0.018;
    p0[i * 3 + 2] = 0.49 + (hash(i * 5.3 + 3) - 0.5) * 0.018;

    const az = (hash(i * 6.1 + 4) - 0.5) * Math.PI * 1.45;
    const el = (hash(i * 6.7 + 5) - 0.28) * Math.PI * 0.72;
    const spd = 0.55 + Math.pow(hash(i * 7.9 + 6), 0.7) * 1.65;
    v0[i * 3] = Math.sin(az) * Math.cos(el) * spd;
    v0[i * 3 + 1] = Math.sin(el) * spd * 0.85 + 0.18;
    v0[i * 3 + 2] = Math.cos(az) * Math.cos(el) * spd * 0.75 + 0.12;

    life[i] = 0.24 + hash(i * 8.3 + 7) * 0.52;
    thick[i] = 0.55 + hash(i * 9.7 + 8) * 0.75;
    mesh.setColorAt(i, cInit);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const velVec = new THREE.Vector3();
  const col = new THREE.Color();
  const cWhiteHot = new THREE.Color(2.4, 2.05, 1.55);
  const cOrange = new THREE.Color(2.2, 0.88, 0.16);
  const cVermilion = new THREE.Color(1.45, 0.20, 0.02);

  return function updateSparks(t) {
    const dt = t - 7.25;
    if (dt < 0 || dt > 0.82) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const k = 2.9;
    const g = -3.7;
    const ekt = Math.exp(-k * dt);
    const dispFactor = (1 - ekt) / k;
    const gravDisp = (g / k) * (dt - dispFactor);
    const gravVel = (g / k) * (1 - ekt);

    for (let i = 0; i < COUNT; i++) {
      const L = life[i];
      if (dt > L) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const u = dt / L;
      const idx = i * 3;
      const vx0 = v0[idx];
      const vy0 = v0[idx + 1];
      const vz0 = v0[idx + 2];

      let px = p0[idx] + vx0 * dispFactor;
      let py = p0[idx + 1] + vy0 * dispFactor + gravDisp;
      let pz = p0[idx + 2] + vz0 * dispFactor;

      let vx = vx0 * ekt;
      let vy = vy0 * ekt + gravVel;
      let vz = vz0 * ekt;

      if (py < 0.022) {
        py = 0.022 + (0.022 - py) * 0.22;
        vy = Math.abs(vy) * 0.3;
      }

      dummy.position.set(px, py, pz);
      velVec.set(vx, vy, vz);
      const speed = velVec.length();
      if (speed > 1e-4) {
        velVec.multiplyScalar(1 / speed);
        dummy.quaternion.setFromUnitVectors(zAxis, velVec);
      }
      const fade = 1 - u * u;
      const wScale = thick[i] * (0.45 + 0.55 * fade);
      const lenScale = clamp(speed * 1.15 + 0.22, 0.25, 2.3) * (0.4 + 0.6 * fade);
      dummy.scale.set(wScale, wScale, lenScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (u < 0.22) {
        col.copy(cWhiteHot).lerp(cOrange, u / 0.22);
      } else {
        col.copy(cOrange).lerp(cVermilion, (u - 0.22) / 0.78);
      }
      col.multiplyScalar(fade);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
}

export function buildStudio(renderer, scene, mobile=false) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  scene.background = new THREE.Color(0x0a0f17);
  const fog = new THREE.FogExp2(0x06070b, 0.012);
  scene.fog = fog;
  scene.environment = buildStudioEnvironment(renderer);

  // Modest constant light rig (7 lights total, 1 shadow caster)
  const hemiLight = new THREE.HemisphereLight(0x88a4c8, 0x161210, 0.18);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff2de, 2.75);
  keyLight.castShadow = true;
  const resolution=mobile?1024:2048;
  keyLight.shadow.mapSize.set(resolution,resolution);
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.016;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 28.0;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight(0x7c98be, 0.42);
  scene.add(fillLight);
  scene.add(fillLight.target);

  const rimLight = new THREE.DirectionalLight(0xd4e4ff, 1.05);
  scene.add(rimLight);
  scene.add(rimLight.target);

  const sweepSpot = new THREE.SpotLight(0xffe6c4, 3.2, 22, 0.28, 0.78, 1.3);
  scene.add(sweepSpot);
  scene.add(sweepSpot.target);

  const accentPoint = new THREE.PointLight(0xf13a0a, 1.2, 3.5, 2.0);
  scene.add(accentPoint);

  const cometPoint = new THREE.PointLight(0xff9224, 0.0, 6.2, 1.8);
  scene.add(cometPoint);

  // Atmospheric dust & 3D sparks
  const dust = buildDustSystem(scene);
  const updateSparks = buildSparkSystem(scene);

  // Precision additive 3D glows (only billboards allowed)
  const glowTex = createGlowTexture(128);
  const makeGlowSprite = (colorHex) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.renderOrder = 6;
    scene.add(sp);
    return sp;
  };
  const ignitionGlow = makeGlowSprite(0xffae52);
  const cometGlow = makeGlowSprite(0xff8e24);
  const flareGlow = makeGlowSprite(0xffd27a);

  // Reusable scratch objects (zero per-frame allocations)
  const cKey = new THREE.Color();
  const cFill = new THREE.Color();
  const cRim = new THREE.Color();
  const cSweep = new THREE.Color();
  const cAccent = new THREE.Color();
  const cFog = new THREE.Color();

  const cWarmKey = new THREE.Color(0xfff1dc);
  const cChampagneKey = new THREE.Color(0xffe8c4);
  const cCoolFill = new THREE.Color(0x7c98be);
  const cSilverFill = new THREE.Color(0x9ab0cc);
  const cGunmetalRim = new THREE.Color(0x7a9cc8);
  const cCrispRim = new THREE.Color(0xdce8ff);
  const cVermilion = new THREE.Color(0xf13a0a);
  const cWhiteFlash = new THREE.Color(0xfff2d6);
  const cAmberComet = new THREE.Color(0xff8b1f);
  const cGoldFlare = new THREE.Color(0xffcf6e);

  return function update(t, head, px, pz, clock=t) {
    const time = clamp(Number.isFinite(t) ? t : 0, 0, 14);
    const hasPulse = Number.isFinite(px) && Number.isFinite(pz);
    const pulseX = hasPulse ? px : 0;
    const pulseZ = hasPulse ? pz : lerp(0.66, -16, smoothstep(8.45, 12.75, time));

    // Phase weights (smoothly overlapping transitions, deterministic for any t)
    const wPeel = smoothstep(3.15, 5.45, time);      // 0..1: keyboard -> isolated switch y=1
    const wMacro = smoothstep(5.35, 6.25, time);     // 0..1: switch -> macro contacts (0, .56, .49)
    const wDive = smoothstep(7.35, 8.45, time);      // 0..1: macro contacts -> PCB pad (0, .03, .66)
    const wLane = smoothstep(8.35, 8.75, time);      // 0..1: lane flight along (px, pz)
    const wChip = smoothstep(12.2, 13.1, time);      // 0..1: elevated overview of monumental chip
    const wFlare = smoothstep(12.45, 13.15, time);   // 0..1: final 1s gold completion flare

    // Fog: crisp deep black in macro, subtle cool atmospheric depth along PCB corridor
    scene.environmentIntensity = lerp(.48,1.0,wPeel);
    const fogDensity = lerp(0.019, 0.025, wMacro) + wDive * 0.074 - wChip * 0.073;
    fog.density = Math.max(0.003, fogDensity);
    cFog.setHex(0x050609).lerp(new THREE.Color(0x101827), wLane * (1 - wFlare * 0.35));
    fog.color.copy(cFog);

    // 1. Single shadow-casting key light + dynamic orthographic frustum
    let halfBound = 3.0; // ~6x6 at start
    halfBound = lerp(halfBound, 1.4, wPeel); // ~2.8x2.8 for switch & macro
    halfBound = lerp(halfBound, 3.5, wDive); // ~7x7 when moving down lane
    halfBound = lerp(halfBound, 4.3, wChip); // slightly wider to frame monumental chip at y=4.8

    const tx = lerp(0, pulseX, wLane);
    const ty = lerp(lerp(2.2, 1.0, wPeel), 0.56, wMacro) * (1 - wDive) + lerp(0.05, 0.45, wChip) * wDive;
    const tz = lerp(lerp(0, 0.49, wMacro), pulseZ - 0.6 * (1 - wChip), wLane);
    keyLight.target.position.set(tx, ty, tz);

    const kOffX = lerp(lerp(5.5, 4.2, wMacro), 5.8, wDive);
    const kOffY = lerp(lerp(9.2, 6.2, wMacro), 8.6, wDive);
    const kOffZ = lerp(lerp(4.8, 3.6, wMacro), 4.2, wDive);
    keyLight.position.set(tx + kOffX, ty + kOffY, tz + kOffZ);

    const sc = keyLight.shadow.camera;
    sc.left = -halfBound;
    sc.right = halfBound;
    sc.top = halfBound;
    sc.bottom = -halfBound;
    sc.updateProjectionMatrix();

    // Fade shadow intensity gracefully with distance in wide lane/overview
    if ('intensity' in keyLight.shadow) {
      keyLight.shadow.intensity = lerp(1.0, 0.78, wDive);
    }

    cKey.copy(cWarmKey).lerp(cChampagneKey, wMacro * (1 - wDive) + wFlare * 0.85);
    keyLight.color.copy(cKey);
    keyLight.intensity = lerp(0.82, 2.95, wPeel) * (1 - wLane * 0.28) + wFlare * 0.85;

    // 2. Fill light (cool slate-silver contrast)
    cFill.copy(cCoolFill).lerp(cSilverFill, wMacro * (1 - wDive));
    fillLight.color.copy(cFill);
    fillLight.position.set(tx - 6.0, ty + 3.5, tz + 5.5);
    fillLight.target.position.set(tx, ty, tz);
    fillLight.intensity = lerp(0.32, 0.48, wMacro) + wChip * 0.16;

    // 3. Rim light -> cooler gunmetal backlight down PCB corridor
    cRim.copy(cCrispRim).lerp(cGunmetalRim, wLane);
    rimLight.color.copy(cRim);
    rimLight.position.set(tx - 2.8, ty + lerp(4.8, 3.4, wLane), tz - 8.5);
    rimLight.target.position.set(tx, ty, tz);
    rimLight.intensity = lerp(0.74, 1.45, wPeel) * (1 - wLane * 0.15) + wLane * 0.55;

    // 4. Sweep SpotLight:
    //    t=0..3.2: raking warm slanted strip sweeping across R and neighboring keys
    //    t=5.6..7.25: subtle champagne edge sheen on glossy precision spring
    //    t=8.45..14: tall sidelight grazing corridor & hero chip
    if (time < 3.4) {
      const sweepU = smoothstep(0.1, 3.05, time);
      const fadeOut = 1 - smoothstep(2.9, 3.4, time);
      const sx = lerp(-2.6, 2.6, sweepU);
      const sz = lerp(1, -1, sweepU);
      sweepSpot.position.set(sx - 5.2, 4.35, sz + 3.2);
      sweepSpot.target.position.set(sx, 2.55, sz);
      sweepSpot.angle = 0.21;
      sweepSpot.penumbra = 0.78;
      sweepSpot.distance = 20;
      cSweep.setHex(0xffdfba);
      sweepSpot.color.copy(cSweep);
      sweepSpot.intensity = 22.0 * fadeOut;
    } else if (time < 8.45) {
      const macroIn = smoothstep(4.2, 5.7, time) * (1 - smoothstep(7.35, 8.35, time));
      sweepSpot.position.set(2.4, 2.2, -0.8);
      sweepSpot.target.position.set(0, 0.62, 0.35);
      sweepSpot.angle = 0.34;
      sweepSpot.penumbra = 0.85;
      sweepSpot.distance = 12;
      cSweep.setHex(0xffe7c6);
      sweepSpot.color.copy(cSweep);
      sweepSpot.intensity = 2.1 * macroIn;
    } else {
      const flareBoost = Math.sin(clamp((time - 12.9) / 1.1, 0, 1) * Math.PI);
      sweepSpot.position.set(pulseX + 7.2, lerp(6.8, 7.8, wChip), pulseZ + 1.8);
      sweepSpot.target.position.set(pulseX, lerp(0.1, 0.55, wChip), pulseZ - 0.8);
      sweepSpot.angle = lerp(0.32, 0.42, wChip);
      sweepSpot.penumbra = 0.75;
      sweepSpot.distance = 26;
      cSweep.setHex(0xffe2b5).lerp(cGoldFlare, wFlare);
      sweepSpot.color.copy(cSweep);
      sweepSpot.intensity = 3.8 * wLane + flareBoost * 3.4 + wFlare * 1.4;
    }

    // 5. Accent PointLight: vermilion underglow -> ignition flash at 7.25s -> gold chip completion flare
    const sparkDt = time - 7.25;
    if (time < 7.25) {
      const underIntensity = lerp(1.15, 1.75, wPeel) * (1 - 0.12 * wMacro);
      const prePulse = 1.0 + 0.15 * Math.sin(time * 3.4) * wMacro;
      accentPoint.position.set(0, lerp(1.5, 0.34, wPeel), lerp(0.05, 0.36, wMacro));
      accentPoint.color.copy(cVermilion);
      accentPoint.intensity = underIntensity * prePulse;
      accentPoint.distance = lerp(3.4, 2.0, wMacro);
    } else if (time < 8.5) {
      const flashDecay = Math.exp(-sparkDt * 8.5);
      const spreadDecay = Math.exp(-sparkDt * 3.2) * (1 - smoothstep(0.65, 0.95, sparkDt));
      const flicker = 0.92 + 0.08 * Math.sin(sparkDt * 58.0);
      accentPoint.position.set(0, 0.56, 0.49);
      cAccent
        .copy(cVermilion)
        .lerp(cAmberComet, smoothstep(0.05, 0.55, flashDecay))
        .lerp(cWhiteFlash, smoothstep(0.5, 0.95, flashDecay));
      accentPoint.color.copy(cAccent);
      accentPoint.intensity = (flashDecay * 9.5 + spreadDecay * 2.6) * flicker;
      accentPoint.distance = 4.6;
    } else {
      const flareEnv = Math.sin(smoothstep(12.55, 14.0, time) * Math.PI * 0.72);
      const chipHold = smoothstep(13.2, 14.0, time) * 0.65;
      accentPoint.position.set(pulseX+2.4*wChip, lerp(0.8, 1.45, wChip), pulseZ + 1.75*wChip);
      accentPoint.color.copy(cGoldFlare);
      accentPoint.intensity = (flareEnv * 6.5 + chipHold * 3.2) * wChip;
      accentPoint.distance = 8.5;
    }

    // 6. Comet PointLight: traces conductor (7.25..8.45) then moves with pulse (px, pz) along lane
    if (time < 7.25) {
      cometPoint.intensity = 0;
    } else if (time < 8.45) {
      const u = smoothstep(7.25, 8.45, time);
      const cx = lerp(0, pulseX, smoothstep(8.25, 8.45, time));
      const cy = lerp(0.54, 0.14, u);
      const cz = lerp(0.49, 0.66, u);
      cometPoint.position.set(cx, cy, cz);
      cometPoint.color.copy(cAmberComet);
      cometPoint.intensity = smoothstep(7.26, 7.5, time) * 1.25;
      cometPoint.distance = 3.8;
    } else {
      const cometFade = 1 - smoothstep(12.16, 12.5, time);
      cometPoint.position.set(pulseX, 0.16+.35*wChip, pulseZ);
      cometPoint.color.copy(cAmberComet);
      cometPoint.intensity = (1.55 + 0.15 * Math.sin(time * 9.0)) * cometFade;
      cometPoint.distance = 6.2;
    }

    // 7. Additive 3D glows (ignition, moving comet halo, final gold completion flare)
    if (sparkDt >= 0 && sparkDt <= 0.85) {
      const burst = Math.exp(-sparkDt * 10.0);
      const ember = Math.exp(-sparkDt * 3.6) * (1 - smoothstep(0.55, 0.85, sparkDt));
      const op = clamp(burst * 0.85 + ember * 0.45, 0, 0.92);
      ignitionGlow.visible = op > 0.005;
      ignitionGlow.position.set(0, 0.56, 0.49);
      const s = 0.14 + burst * 0.24 + ember * 0.10;
      ignitionGlow.scale.set(s, s, 1);
      ignitionGlow.material.color.copy(cAmberComet).lerp(cWhiteFlash, burst);
      ignitionGlow.material.opacity = op;
    } else {
      ignitionGlow.visible = false;
    }

    if (time >= 7.35 && time <= 13.35) {
      const preU = smoothstep(8.32, 8.46, time);
      const endFade = 1 - smoothstep(12.16, 12.5, time);
      const gx = time < 8.45 ? 0 : pulseX;
      const gy = time < 8.45 ? lerp(0.50, 0.06, preU) : 0.07;
      const gz = time < 8.45 ? lerp(0.49, 0.66, preU) : pulseZ;
      const op = preU * endFade * 0.72;
      cometGlow.visible = op > 0.005;
      cometGlow.position.set(gx, gy, gz);
      const gs = lerp(0.16, 0.28, preU);
      cometGlow.scale.set(gs * 1.25, gs, 1);
      cometGlow.material.opacity = op;
    } else {
      cometGlow.visible = false;
    }

    if (time >= 12.85) {
      const fU = smoothstep(12.85, 13.45, time);
      const settle = 1 - 0.35 * smoothstep(13.45, 14.0, time);
      const op = fU * settle * 0.085;
      flareGlow.visible = op > 0.005;
      flareGlow.position.set(pulseX, 1.05, -16.05);
      const fs = 0.8 + fU * 1.85;
      flareGlow.scale.set(fs * 1.4, fs, 1);
      flareGlow.material.opacity = op;
    } else {
      flareGlow.visible = false;
    }

    // 8. Update 3D dust motes & 3D spark trajectories
    dust.mat.uniforms.uTime.value = clock;
    dust.mat.uniforms.uPixelRatio.value = Math.min(renderer.getPixelRatio(), 2);
    dust.mat.uniforms.uWarmth.value = lerp(0.55, 0.85, wFlare) * (1 - wLane * 0.25);

    updateSparks(time);
  };
}
