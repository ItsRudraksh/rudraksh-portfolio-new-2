import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const AO_FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uFullTexel;
uniform mat4 uProj;
uniform mat4 uProjInverse;
varying vec2 vUv;

vec3 getViewPos(vec2 uv, float depth) {
  vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 view = uProjInverse * clip;
  return view.xyz / view.w;
}

void main() {
  float dC = texture2D(tDepth, vUv).r;
  if (dC >= 0.99995) {
    gl_FragColor = vec4(1.0, 1000.0, 0.0, 1.0);
    return;
  }

  vec3 pC = getViewPos(vUv, dC);
  float viewZ = -pC.z;

  float dL = texture2D(tDepth, vUv - vec2(uFullTexel.x, 0.0)).r;
  float dR = texture2D(tDepth, vUv + vec2(uFullTexel.x, 0.0)).r;
  float dD = texture2D(tDepth, vUv - vec2(0.0, uFullTexel.y)).r;
  float dU = texture2D(tDepth, vUv + vec2(0.0, uFullTexel.y)).r;

  vec3 pL = getViewPos(vUv - vec2(uFullTexel.x, 0.0), dL);
  vec3 pR = getViewPos(vUv + vec2(uFullTexel.x, 0.0), dR);
  vec3 pD = getViewPos(vUv - vec2(0.0, uFullTexel.y), dD);
  vec3 pU = getViewPos(vUv + vec2(0.0, uFullTexel.y), dU);

  vec3 ddx = (abs(pR.z - pC.z) < abs(pC.z - pL.z)) ? (pR - pC) : (pC - pL);
  vec3 ddy = (abs(pU.z - pC.z) < abs(pC.z - pD.z)) ? (pU - pC) : (pC - pD);
  vec3 normal = normalize(cross(ddx, ddy));

  float radius = clamp(0.16 + viewZ * 0.025, 0.16, 0.42);
  float r2 = radius * radius;
  vec2 screenRadius = min(vec2(uProj[0][0], uProj[1][1]) * (0.5 * radius / max(viewZ, 0.05)), vec2(0.085));

  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float baseAngle = ign * 6.2831853;

  float occSum = 0.0;
  float bias = 0.004 * viewZ;

  for (int i = 0; i < 12; i++) {
    float t = (float(i) + 0.5) / 12.0;
    float r = t * 0.85 + 0.15;
    float ang = float(i) * 2.3999632 + baseAngle;
    vec2 sampUv = clamp(vUv + vec2(cos(ang), sin(ang)) * (r * screenRadius), vec2(0.001), vec2(0.999));

    float sampDepth = textureLod(tDepth, sampUv, 0.0).r;
    if (sampDepth < 0.99995) {
      vec3 sampPos = getViewPos(sampUv, sampDepth);
      vec3 v = sampPos - pC;
      float vv = dot(v, v);
      float vn = dot(v, normal);
      float w = max(0.0, 1.0 - vv / r2);
      occSum += (w * w) * max(0.0, vn - bias) / (vv + 0.015 * r2);
    }
  }

  float ao = 1.0 - clamp((occSum / 12.0) * 1.15, 0.0, 0.65);
  gl_FragColor = vec4(ao, viewZ, 0.0, 1.0);
}
`;

const AO_BLUR_FRAG = /* glsl */ `
uniform sampler2D tAo;
uniform vec2 uTexelSize;
uniform vec2 uDirection;
varying vec2 vUv;

void main() {
  vec2 center = texture2D(tAo, vUv).rg;
  float centerAo = center.r;
  float centerZ = center.g;

  float aoSum = centerAo;
  float wSum = 1.0;

  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    float fi = float(i);
    vec2 uv = clamp(vUv + uDirection * (fi * uTexelSize), vec2(0.001), vec2(0.999));
    vec2 tap = textureLod(tAo, uv, 0.0).rg;
    float dz = abs(tap.g - centerZ) / max(centerZ, 0.1);
    float w = exp(-fi * fi * 0.18) * exp(-dz * dz * 180.0);
    aoSum += tap.r * w;
    wSum += w;
  }

  gl_FragColor = vec4(aoSum / max(wSum, 1e-5), centerZ, 0.0, 1.0);
}
`;

const PRE_DOF_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tAo;
uniform vec2 uAoTexel;
uniform vec2 uResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uFocusDistance;
uniform float uAperture;
varying vec2 vUv;

float linearizeDepth(float depth, float nearZ, float farZ) {
  float ndc = depth * 2.0 - 1.0;
  return (2.0 * nearZ * farZ) / (farZ + nearZ - ndc * (farZ - nearZ));
}

void main() {
  vec3 hdr = texture2D(tColor, vUv).rgb;
  float depth = texture2D(tDepth, vUv).r;
  float viewZ = linearizeDepth(depth, uCameraNear, uCameraFar);

  vec2 aoCoord = vUv / uAoTexel - 0.5;
  vec2 aoBase = (floor(aoCoord) + 0.5) * uAoTexel;
  vec2 f = clamp(fract(aoCoord), 0.0, 1.0);

  vec2 uv00 = clamp(aoBase, vec2(0.001), vec2(0.999));
  vec2 uv10 = clamp(aoBase + vec2(uAoTexel.x, 0.0), vec2(0.001), vec2(0.999));
  vec2 uv01 = clamp(aoBase + vec2(0.0, uAoTexel.y), vec2(0.001), vec2(0.999));
  vec2 uv11 = clamp(aoBase + uAoTexel, vec2(0.001), vec2(0.999));

  vec2 s00 = texture2D(tAo, uv00).rg;
  vec2 s10 = texture2D(tAo, uv10).rg;
  vec2 s01 = texture2D(tAo, uv01).rg;
  vec2 s11 = texture2D(tAo, uv11).rg;

  float w00 = (1.0 - f.x) * (1.0 - f.y) * exp(-pow(abs(s00.g - viewZ) / max(viewZ, 0.1), 2.0) * 180.0);
  float w10 = f.x * (1.0 - f.y) * exp(-pow(abs(s10.g - viewZ) / max(viewZ, 0.1), 2.0) * 180.0);
  float w01 = (1.0 - f.x) * f.y * exp(-pow(abs(s01.g - viewZ) / max(viewZ, 0.1), 2.0) * 180.0);
  float w11 = f.x * f.y * exp(-pow(abs(s11.g - viewZ) / max(viewZ, 0.1), 2.0) * 180.0);

  float wSum = w00 + w10 + w01 + w11;
  float ao = (wSum > 1e-4)
    ? (s00.r * w00 + s10.r * w10 + s01.r * w01 + s11.r * w11) / wSum
    : s00.r;

  float luma = dot(hdr, vec3(0.2126, 0.7152, 0.0722));
  float aoInfluence = 0.62 * (1.0 - smoothstep(0.8, 2.4, luma));
  hdr *= mix(1.0, ao, aoInfluence);

  float effectiveZ = (depth >= 0.99995) ? uCameraFar : viewZ;
  float relDist = abs(effectiveZ - uFocusDistance) / max(effectiveZ, 0.1);
  float maxBlurPx = uAperture * min(uResolution.x, uResolution.y) * 0.020;
  float blurNorm = smoothstep(0.03, 0.67, relDist);
  float signDir = (effectiveZ < uFocusDistance) ? -1.0 : 1.0;
  float signedCoC = blurNorm * maxBlurPx * signDir;

  gl_FragColor = vec4(hdr, signedCoC);
}
`;

const DOF_FRAG = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexelSize;
uniform float uAperture;
uniform float uMaxBlurPx;
varying vec2 vUv;

float sampleFgCoC(vec2 offsetPx) {
  vec2 uv = clamp(vUv + offsetPx * uTexelSize, vec2(0.0005), vec2(0.9995));
  float s = texture2D(tInput, uv).a;
  return (s < -0.5) ? -s : 0.0;
}

void main() {
  vec4 center = texture2D(tInput, vUv);
  if (uAperture <= 0.001 || uMaxBlurPx <= 0.05) {
    gl_FragColor = vec4(center.rgb, 0.0);
    return;
  }

  float centerSignedCoC = center.a;
  float centerCoC = abs(centerSignedCoC);

  float rA = uMaxBlurPx * 0.45;
  float rB = uMaxBlurPx * 0.90;
  float maxFgCoC = 0.0;
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(rA, rA)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(-rA, rA)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(rA, -rA)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(-rA, -rA)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(rB, 0.0)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(-rB, 0.0)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(0.0, rB)));
  maxFgCoC = max(maxFgCoC, sampleFgCoC(vec2(0.0, -rB)));

  float gatherRadius = max(centerCoC, maxFgCoC);
  if (gatherRadius < 0.35) {
    gl_FragColor = vec4(center.rgb, 0.0);
    return;
  }

  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float angleOffset = ign * 6.2831853;

  vec3 bgAccum = vec3(0.0);
  float bgWeight = 0.0;
  vec3 fgAccum = vec3(0.0);
  float fgWeight = 0.0;

  if (centerSignedCoC >= -0.5) {
    bgAccum += center.rgb;
    bgWeight += 1.0;
  } else {
    fgAccum += center.rgb;
    fgWeight += 1.0;
  }

  const int TAPS = 24;
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i);
    float rNorm = sqrt((fi + 0.5) / float(TAPS));
    float theta = fi * 2.39996323 + angleOffset;
    vec2 disk = vec2(cos(theta), sin(theta)) * rNorm;
    float rPx = rNorm * gatherRadius;

    vec2 sampUv = clamp(vUv + disk * (gatherRadius * uTexelSize), vec2(0.0005), vec2(0.9995));
    vec4 samp = textureLod(tInput, sampUv, 0.0);
    float sampSignedCoC = samp.a;
    float sampCoC = abs(sampSignedCoC);

    if (sampSignedCoC < -0.5) {
      float wFg = smoothstep(rPx - 1.5, rPx + 1.5, sampCoC);
      fgAccum += samp.rgb * wFg;
      fgWeight += wFg;
    } else {
      float effectiveCoC = (centerSignedCoC < -0.5) ? centerCoC : min(centerCoC, sampCoC);
      float wBg = smoothstep(rPx - 1.5, rPx + 1.5, effectiveCoC) * clamp(effectiveCoC, 0.0, 1.0);
      bgAccum += samp.rgb * wBg;
      bgWeight += wBg;
    }
  }

  vec3 bgRgb = (bgWeight > 0.001) ? (bgAccum / bgWeight) : center.rgb;
  vec3 fgRgb = (fgWeight > 0.001) ? (fgAccum / fgWeight) : bgRgb;
  float fgCoverage = clamp((fgWeight / float(TAPS + 1)) * 1.35, 0.0, 1.0);
  vec3 result = mix(bgRgb, fgRgb, fgCoverage);

  gl_FragColor = vec4(result, gatherRadius);
}
`;

const DOF_SMOOTH_FRAG = /* glsl */ `
uniform sampler2D tDof;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  vec4 center = texture2D(tDof, vUv);
  if (center.a < 1.25) {
    gl_FragColor = vec4(center.rgb, 1.0);
    return;
  }

  vec2 d = uTexelSize * 0.65;
  vec4 s0 = texture2D(tDof, clamp(vUv + vec2(-d.x, -d.y), vec2(0.0005), vec2(0.9995)));
  vec4 s1 = texture2D(tDof, clamp(vUv + vec2( d.x, -d.y), vec2(0.0005), vec2(0.9995)));
  vec4 s2 = texture2D(tDof, clamp(vUv + vec2(-d.x,  d.y), vec2(0.0005), vec2(0.9995)));
  vec4 s3 = texture2D(tDof, clamp(vUv + vec2( d.x,  d.y), vec2(0.0005), vec2(0.9995)));

  float w0 = smoothstep(0.8, 2.5, s0.a);
  float w1 = smoothstep(0.8, 2.5, s1.a);
  float w2 = smoothstep(0.8, 2.5, s2.a);
  float w3 = smoothstep(0.8, 2.5, s3.a);

  vec3 accum = center.rgb * 1.5 + s0.rgb * w0 + s1.rgb * w1 + s2.rgb * w2 + s3.rgb * w3;
  float wSum = 1.5 + w0 + w1 + w2 + w3;
  float blend = smoothstep(1.25, 4.5, center.a);

  gl_FragColor = vec4(mix(center.rgb, accum / wSum, blend), 1.0);
}
`;

const BLOOM_PREFILTER_FRAG = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexelSize;
varying vec2 vUv;

vec3 prefilterColor(vec3 c) {
  c = min(c, vec3(24.0));
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float maxC = max(c.r, max(c.g, c.b));
  float brightness = mix(luma, maxC, 0.75);
  float threshold = 1.1;
  float knee = 0.35;
  float soft = clamp(brightness - threshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-5);
  float contrib = max(soft, brightness - threshold) / max(brightness, 1e-5);
  return c * contrib;
}

float karisWeight(vec3 c) {
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return 1.0 / (1.0 + luma);
}

void main() {
  vec2 h = uTexelSize * 0.5;
  vec3 c0 = prefilterColor(texture2D(tInput, vUv + vec2(-h.x, -h.y)).rgb);
  vec3 c1 = prefilterColor(texture2D(tInput, vUv + vec2( h.x, -h.y)).rgb);
  vec3 c2 = prefilterColor(texture2D(tInput, vUv + vec2(-h.x,  h.y)).rgb);
  vec3 c3 = prefilterColor(texture2D(tInput, vUv + vec2( h.x,  h.y)).rgb);

  float w0 = karisWeight(c0);
  float w1 = karisWeight(c1);
  float w2 = karisWeight(c2);
  float w3 = karisWeight(c3);

  vec3 res = (c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3) / max(w0 + w1 + w2 + w3, 1e-5);
  gl_FragColor = vec4(res, 1.0);
}
`;

const BLOOM_DOWN_FRAG = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexelSize;
varying vec2 vUv;

void main() {
  vec2 e = uTexelSize;
  vec3 a = texture2D(tInput, vUv + vec2(-2.0 * e.x,  2.0 * e.y)).rgb;
  vec3 b = texture2D(tInput, vUv + vec2( 0.0,        2.0 * e.y)).rgb;
  vec3 c = texture2D(tInput, vUv + vec2( 2.0 * e.x,  2.0 * e.y)).rgb;
  vec3 d = texture2D(tInput, vUv + vec2(-1.0 * e.x,  1.0 * e.y)).rgb;
  vec3 f = texture2D(tInput, vUv + vec2( 1.0 * e.x,  1.0 * e.y)).rgb;
  vec3 g = texture2D(tInput, vUv + vec2(-2.0 * e.x,  0.0      )).rgb;
  vec3 h = texture2D(tInput, vUv).rgb;
  vec3 i = texture2D(tInput, vUv + vec2( 2.0 * e.x,  0.0      )).rgb;
  vec3 j = texture2D(tInput, vUv + vec2(-1.0 * e.x, -1.0 * e.y)).rgb;
  vec3 k = texture2D(tInput, vUv + vec2( 1.0 * e.x, -1.0 * e.y)).rgb;
  vec3 l = texture2D(tInput, vUv + vec2(-2.0 * e.x, -2.0 * e.y)).rgb;
  vec3 m = texture2D(tInput, vUv + vec2( 0.0,       -2.0 * e.y)).rgb;
  vec3 n = texture2D(tInput, vUv + vec2( 2.0 * e.x, -2.0 * e.y)).rgb;

  vec3 res = h * 0.125;
  res += (a + c + l + n) * 0.03125;
  res += (b + g + i + m) * 0.0625;
  res += (d + f + j + k) * 0.125;
  gl_FragColor = vec4(res, 1.0);
}
`;

const BLOOM_UP_FRAG = /* glsl */ `
uniform sampler2D tCurr;
uniform sampler2D tPrev;
uniform vec2 uPrevTexelSize;
varying vec2 vUv;

void main() {
  vec2 e = uPrevTexelSize * 1.15;
  vec3 prev = texture2D(tPrev, vUv).rgb * 4.0;
  prev += texture2D(tPrev, vUv + vec2( e.x,  0.0)).rgb * 2.0;
  prev += texture2D(tPrev, vUv + vec2(-e.x,  0.0)).rgb * 2.0;
  prev += texture2D(tPrev, vUv + vec2( 0.0,  e.y)).rgb * 2.0;
  prev += texture2D(tPrev, vUv + vec2( 0.0, -e.y)).rgb * 2.0;
  prev += texture2D(tPrev, vUv + vec2( e.x,  e.y)).rgb;
  prev += texture2D(tPrev, vUv + vec2(-e.x,  e.y)).rgb;
  prev += texture2D(tPrev, vUv + vec2( e.x, -e.y)).rgb;
  prev += texture2D(tPrev, vUv + vec2(-e.x, -e.y)).rgb;
  prev *= (1.0 / 16.0);

  vec3 curr = texture2D(tCurr, vUv).rgb;
  gl_FragColor = vec4(curr * 0.42 + prev * 0.58, 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tOutgoing;
uniform float dissolve;
uniform float rawFrame;
uniform float spectrum;
uniform sampler2D tBloom;
uniform float uBloom;
uniform float uTime;
uniform vec2 uResolution;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 color = texture2D(tScene, vUv).rgb;
  if (uBloom > 0.0001) {
    color += texture2D(tBloom, vUv).rgb * (uBloom * 0.16);
  }

  if(rawFrame>.5){ gl_FragColor=vec4(color,1.); return; }
  if(dissolve > 0.){
    // Match two live cameras through an expanding optical aperture.
    vec2 c = vUv-.5;
    float radius=length(c);
    float f=smoothstep(-.24,.24,dissolve*1.13 - radius*.87-.245);
    float k=sin(3.1415926*dissolve);
    vec3 prev=vec3(0.);
    for(int j=0;j<7;j++){
      float p=float(j)/6.;
      prev+=textureLod(tOutgoing,.5+c*(1.-k*(.035+.23*p)),0.).rgb/7.;
    }
    vec3 tint=mix(vec3(1.,.31,.055),vec3(.7,.85,1.),spectrum);
    float edge=smoothstep(.0,.45,f)*(1.-smoothstep(.55,1.,f));
    color=mix(prev,color,f) + tint*k*(.045+.51*edge)*(.4+exp(-radius*3.));
  }
  vec2 aspectUv = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
  float r2 = dot(aspectUv, aspectUv);
  float vigDist = dot(vUv-0.5,vUv-0.5);
  float vignette = 1.0 - smoothstep(0.038,0.56,vigDist)*0.52;
  color *= vignette;

  gl_FragColor = vec4(max(color, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  float frameSeed = floor(uTime * 24.0 + 0.0001);
  vec2 grainCoord = gl_FragCoord.xy + vec2(fract(frameSeed * 0.3713) * 1024.0, fract(frameSeed * 0.7191) * 1024.0);
  float n1 = hash12(grainCoord);
  float n2 = hash12(grainCoord + vec2(17.0, 31.0));
  float grain = n1 + n2 - 1.0;
  float luma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float grainWeight = smoothstep(0.015, 0.12, luma) * (1.0 - 0.55 * smoothstep(0.55, 0.98, luma));
  gl_FragColor.rgb = clamp(gl_FragColor.rgb + vec3(grain * 0.018 * grainWeight), 0.0, 1.0);
}
`;

function createTarget(w, h, extra = {}) {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    ...extra,
  });
}

function createPassMaterial(fragmentShader, uniforms, toneMapped = false) {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader,
    uniforms,
    toneMapped,
    depthTest: false,
    depthWrite: false,
  });
}

export function createLens(renderer, scene, camera, mobile=false) {
  const sizeVec = new THREE.Vector2();
  renderer.getDrawingBufferSize(sizeVec);
  let width = Math.max(1, Math.floor(sizeVec.x || 1280));
  let height = Math.max(1, Math.floor(sizeVec.y || 720));

  const maxSamples = renderer.capabilities.maxSamples || 0;
  const samples = renderer.capabilities.isWebGL2 ? Math.min(mobile ? 2 : 4, maxSamples) : 0;

  const depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
  depthTexture.format = THREE.DepthFormat;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;
  depthTexture.wrapS = THREE.ClampToEdgeWrapping;
  depthTexture.wrapT = THREE.ClampToEdgeWrapping;

  const hdrTarget = createTarget(width, height, {
    depthBuffer: true,
    stencilBuffer: false,
    samples,
    depthTexture,
  });

  const aoWidth = Math.max(1, width >> 1);
  const aoHeight = Math.max(1, height >> 1);
  const aoRawTarget = createTarget(aoWidth, aoHeight);
  const aoTempTarget = createTarget(aoWidth, aoHeight);
  const aoBlurTarget = createTarget(aoWidth, aoHeight);

  const dofInputTarget = createTarget(width, height);
  const dofTarget = createTarget(width, height);
  const dofSmoothTarget = createTarget(width, height);

  const bloomLevels = 5;
  const bloomDown = [];
  const bloomUp = [];
  for (let i = 0; i < bloomLevels; i++) {
    const bw = Math.max(1, width >> (i + 1));
    const bh = Math.max(1, height >> (i + 1));
    bloomDown.push(createTarget(bw, bh));
    if (i < bloomLevels - 1) {
      bloomUp.push(createTarget(bw, bh));
    }
  }

  const aoMat = createPassMaterial(AO_FRAG, {
    tDepth: { value: depthTexture },
    uFullTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
    uProj: { value: new THREE.Matrix4() },
    uProjInverse: { value: new THREE.Matrix4() },
  });

  const aoBlurMat = createPassMaterial(AO_BLUR_FRAG, {
    tAo: { value: aoRawTarget.texture },
    uTexelSize: { value: new THREE.Vector2(1 / aoWidth, 1 / aoHeight) },
    uDirection: { value: new THREE.Vector2(1, 0) },
  });

  const preDofMat = createPassMaterial(PRE_DOF_FRAG, {
    tColor: { value: hdrTarget.texture },
    tDepth: { value: depthTexture },
    tAo: { value: aoBlurTarget.texture },
    uAoTexel: { value: new THREE.Vector2(1 / aoWidth, 1 / aoHeight) },
    uResolution: { value: new THREE.Vector2(width, height) },
    uCameraNear: { value: camera.near },
    uCameraFar: { value: camera.far },
    uFocusDistance: { value: 1.0 },
    uAperture: { value: 0.0 },
  });

  const dofMat = createPassMaterial(mobile ? DOF_FRAG.replace('TAPS = 24','TAPS = 16') : DOF_FRAG, {
    tInput: { value: dofInputTarget.texture },
    uTexelSize: { value: new THREE.Vector2(1 / width, 1 / height) },
    uAperture: { value: 0.0 },
    uMaxBlurPx: { value: 0.0 },
  });

  const dofSmoothMat = createPassMaterial(DOF_SMOOTH_FRAG, {
    tDof: { value: dofTarget.texture },
    uTexelSize: { value: new THREE.Vector2(1 / width, 1 / height) },
  });

  const bloomPrefilterMat = createPassMaterial(BLOOM_PREFILTER_FRAG, {
    tInput: { value: dofSmoothTarget.texture },
    uTexelSize: { value: new THREE.Vector2(1 / width, 1 / height) },
  });

  const bloomDownMat = createPassMaterial(BLOOM_DOWN_FRAG, {
    tInput: { value: null },
    uTexelSize: { value: new THREE.Vector2(1, 1) },
  });

  const bloomUpMat = createPassMaterial(BLOOM_UP_FRAG, {
    tCurr: { value: null },
    tPrev: { value: null },
    uPrevTexelSize: { value: new THREE.Vector2(1, 1) },
  });

  const finalMat = createPassMaterial(
    FINAL_FRAG,
    {
      tScene: { value: dofSmoothTarget.texture },
      tOutgoing:{value:null},dissolve:{value:0},rawFrame:{value:0},spectrum:{value:0},
      tBloom: { value: bloomUp[0].texture },
      uBloom: { value: 0.0 },
      uTime: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(width, height) },
    },
    true
  );

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMesh = new THREE.Mesh(quadGeo, finalMat);
  quadMesh.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quadMesh);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  function renderPass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCamera);
  }

  function resize(w, h) {
    const nw = Math.max(1, Math.floor(w));
    const nh = Math.max(1, Math.floor(h));
    if (nw === width && nh === height) return;

    width = nw;
    height = nh;

    hdrTarget.setSize(width, height);
    dofInputTarget.setSize(width, height);
    dofTarget.setSize(width, height);
    dofSmoothTarget.setSize(width, height);

    const naw = Math.max(1, width >> 1);
    const nah = Math.max(1, height >> 1);
    aoRawTarget.setSize(naw, nah);
    aoTempTarget.setSize(naw, nah);
    aoBlurTarget.setSize(naw, nah);

    for (let i = 0; i < bloomLevels; i++) {
      const bw = Math.max(1, width >> (i + 1));
      const bh = Math.max(1, height >> (i + 1));
      bloomDown[i].setSize(bw, bh);
      if (i < bloomLevels - 1) {
        bloomUp[i].setSize(bw, bh);
      }
    }

    aoMat.uniforms.uFullTexel.value.set(1 / width, 1 / height);
    aoBlurMat.uniforms.uTexelSize.value.set(1 / naw, 1 / nah);
    preDofMat.uniforms.uAoTexel.value.set(1 / naw, 1 / nah);
    preDofMat.uniforms.uResolution.value.set(width, height);
    dofMat.uniforms.uTexelSize.value.set(1 / width, 1 / height);
    dofSmoothMat.uniforms.uTexelSize.value.set(1 / width, 1 / height);
    bloomPrefilterMat.uniforms.uTexelSize.value.set(1 / width, 1 / height);
    finalMat.uniforms.uResolution.value.set(width, height);
  }

  function render(time = 0, focusDistance = 1.0, aperture = 0.0, bloom = 0.0, activeScene=scene, transition=null) {
    finalMat.uniforms.tOutgoing.value=transition?.texture||null
    finalMat.uniforms.dissolve.value=transition?.mix||0
    finalMat.uniforms.rawFrame.value=transition?.raw?1:0
    finalMat.uniforms.spectrum.value=transition?.cool?1:0
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;

    const focus = Math.max(0.001, focusDistance);
    const ap = Math.max(0.0, Math.min(1.0, aperture));
    const bl = Math.max(0.0, bloom);
    const maxBlurPx = ap * Math.min(width, height) * 0.020;

    renderer.setRenderTarget(hdrTarget);
    renderer.autoClear = true;
    renderer.render(activeScene, camera);

    renderer.autoClear = false;

    aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
    aoMat.uniforms.uProjInverse.value.copy(camera.projectionMatrixInverse);
    renderPass(aoMat, aoRawTarget);

    aoBlurMat.uniforms.tAo.value = aoRawTarget.texture;
    aoBlurMat.uniforms.uDirection.value.set(1, 0);
    renderPass(aoBlurMat, aoTempTarget);

    aoBlurMat.uniforms.tAo.value = aoTempTarget.texture;
    aoBlurMat.uniforms.uDirection.value.set(0, 1);
    renderPass(aoBlurMat, aoBlurTarget);

    preDofMat.uniforms.uCameraNear.value = camera.near;
    preDofMat.uniforms.uCameraFar.value = camera.far;
    preDofMat.uniforms.uFocusDistance.value = focus;
    preDofMat.uniforms.uAperture.value = ap;
    renderPass(preDofMat, dofInputTarget);

    dofMat.uniforms.uAperture.value = ap;
    dofMat.uniforms.uMaxBlurPx.value = maxBlurPx;
    renderPass(dofMat, dofTarget);

    renderPass(dofSmoothMat, dofSmoothTarget);

    if (bl > 0.0001) {
      renderPass(bloomPrefilterMat, bloomDown[0]);

      for (let i = 1; i < bloomLevels; i++) {
        const src = bloomDown[i - 1];
        bloomDownMat.uniforms.tInput.value = src.texture;
        bloomDownMat.uniforms.uTexelSize.value.set(1 / src.width, 1 / src.height);
        renderPass(bloomDownMat, bloomDown[i]);
      }

      for (let i = bloomLevels - 2; i >= 0; i--) {
        const prev = i === bloomLevels - 2 ? bloomDown[i + 1] : bloomUp[i + 1];
        const curr = bloomDown[i];
        bloomUpMat.uniforms.tCurr.value = curr.texture;
        bloomUpMat.uniforms.tPrev.value = prev.texture;
        bloomUpMat.uniforms.uPrevTexelSize.value.set(1 / prev.width, 1 / prev.height);
        renderPass(bloomUpMat, bloomUp[i]);
      }
    }

    finalMat.uniforms.uBloom.value = bl;
    finalMat.uniforms.uTime.value = time;
    renderPass(finalMat, prevTarget);

    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    depthTexture.dispose();
    hdrTarget.dispose();
    aoRawTarget.dispose();
    aoTempTarget.dispose();
    aoBlurTarget.dispose();
    dofInputTarget.dispose();
    dofTarget.dispose();
    dofSmoothTarget.dispose();
    for (let i = 0; i < bloomDown.length; i++) bloomDown[i].dispose();
    for (let i = 0; i < bloomUp.length; i++) bloomUp[i].dispose();
    quadGeo.dispose();
    aoMat.dispose();
    aoBlurMat.dispose();
    preDofMat.dispose();
    dofMat.dispose();
    dofSmoothMat.dispose();
    bloomPrefilterMat.dispose();
    bloomDownMat.dispose();
    bloomUpMat.dispose();
    finalMat.dispose();
  }

  return { resize, render, dispose };
}
