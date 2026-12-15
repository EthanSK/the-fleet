// tempest.js uses the storm sky for the visible horizon, the ship’s reflections and lightning. — GPT-6.3 Astra
import {
  AdditiveBlending, BackSide, BufferGeometry, DataTexture, DynamicDrawUsage, Float32BufferAttribute,
  LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, ShaderMaterial, SphereGeometry,
  SRGBColorSpace, Texture, Vector2, Vector3, Vector4
} from 'three';

import { waterspout } from './weather.js';

const {sin, cos, floor, hypot, min, max, exp, PI, atan2} = Math;

// Tempest keeps the storm painting as its cloud deck, but the light now sits
// low ahead of the bow. Everything else is lit from that one sun. — Claude Opus 5.5
export const SUN_ELEVATION = .085;

export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// One tileable texture serves clouds, ripples, foam lace and smoke.
// R and G are value-noise fBm, B is the distance to a Worley cell edge. — Claude Opus 5.5
export function noiseTexture() {
  const N = 256, data = new Uint8Array(N * N * 4);
  const value = (x, y, P, s) => {
    const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const x0 = xi % P, y0 = yi % P, x1 = (xi + 1) % P, y1 = (yi + 1) % P;
    const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (u, v, base, octaves, s) => {
    let sum = 0, amp = .5, norm = 0;
    for (let o = 0; o < octaves; o++) {
      const P = base << o;
      sum += amp * value(u * P, v * P, P, s + o * 17);
      norm += amp;
      amp *= .5;
    }
    return sum / norm;
  };
  const G = 16, cell = N / G, points = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) points.push(hash(i, j, 91), hash(i, j, 92));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4, u = x / N, v = y / N;
    data[k] = 255 * min(1, max(0, (fbm(u, v, 4, 5, 1) - .5) * 1.7 + .5));
    data[k + 1] = 255 * min(1, max(0, (fbm(u, v, 8, 4, 40) - .5) * 1.7 + .5));
    const cx = floor(x / cell), cy = floor(y / cell);
    let f1 = 9, f2 = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, p = (((gy + G) % G) * G + (gx + G) % G) * 2;
      const d = hypot((gx + points[p]) * cell - x, (gy + points[p + 1]) * cell - y) / cell;
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    data[k + 2] = 255 * min(1, (f2 - f1) * 1.6);
    data[k + 3] = 255 * hash(x, y, 7);
  }
  const texture = new DataTexture(data, N, N);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// The painting spans 172 degrees around the sun and mirrors past its edges.
// Mirrored sky is cooled and darkened so the painted sun never repeats. — Claude Opus 5.5
export const SKY = waterspout + `
uniform sampler2D skyMap;
uniform sampler2D noiseMap;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunAz;
uniform float skyTime;
uniform vec4 flash;
uniform float sunShow;
uniform float gloom;
uniform float rainVeil;

vec3 stormImage(vec3 d, float elev) {
  float az = atan(d.z, d.x);
  float rel = mod(az - sunAz + 3.14159265, 6.28318531) - 3.14159265;
  float u = 0.665 + rel / 3.0;
  float outside = clamp(max(-u, u - 1.0) * 5.0, 0.0, 1.0);
  vec2 uv = vec2(1.0 - abs(1.0 - mod(u, 2.0)), min(0.03 + max(elev, 0.0) / 0.5, 0.995));
  vec2 drift = (texture2D(noiseMap, uv * vec2(2.0, 1.5) + vec2(skyTime * 0.004, 0.0)).rg - 0.5) * vec2(0.036, 0.014);
  float p0 = fract(skyTime * 0.04);
  float p1 = fract(p0 + 0.5);
  vec3 a = texture2D(skyMap, uv + drift * (p0 - 0.5)).rgb;
  vec3 b = texture2D(skyMap, uv + drift * (p1 - 0.5)).rgb;
  vec3 c = mix(a, b, abs(p0 - 0.5) * 2.0);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= .85 + .45 * smoothstep(0.18, 0.75, lum);
  c = mix(c, vec3(lum) * vec3(0.5, 0.62, 0.74) * 0.8, outside * 0.85);
  float deck = 0.7 + 0.6 * texture2D(noiseMap, d.xz / (abs(d.y) + 0.2) * 0.12 - vec2(skyTime * 0.01, 0.0)).r;
  return mix(c, vec3(0.012, 0.016, 0.02) * deck, smoothstep(0.38, 0.62, elev));
}

vec3 skyColor(vec3 d, float detail, float sunCap) {
  float elev = asin(clamp(d.y, -1.0, 1.0));
  vec3 c = stormImage(d, elev);
  float toward = max(dot(d, sunDir), 0.0);
  if (detail > 0.5 && d.y > 0.0) {
    // Low scud races under the storm deck with the gale.
    vec2 p = d.xz / (d.y + 0.035) * 0.05 - vec2(skyTime * 0.055, skyTime * 0.01);
    float n = texture2D(noiseMap, p * 0.5).r * 0.55 + texture2D(noiseMap, p * 1.3 + 0.31).g * 0.3
      + texture2D(noiseMap, p * 3.1 + 0.67).r * 0.15;
    float dens = smoothstep(0.5, 0.7, n) * smoothstep(0.0, 0.06, d.y) * (1.0 - smoothstep(0.28, 0.55, d.y));
    vec3 scud = vec3(0.022, 0.027, 0.032) * (0.8 + 0.5 * n)
      + sunColor * pow(toward, 6.0) * (0.04 + 0.45 * (1.0 - smoothstep(0.5, 0.75, n)));
    c = mix(c, scud, dens * 0.82);
    // Rain curtains hang between cloud base and horizon.
    float around = atan(d.z, d.x) * 0.15915494;
    float band = smoothstep(0.5, 0.72, texture2D(noiseMap, vec2(around * 3.0 + skyTime * 0.002, 0.37)).g);
    float streak = texture2D(noiseMap, vec2(around * 48.0, elev * 2.5 + skyTime * 0.09)).r;
    float veil = band * (0.5 + 0.5 * streak) * (1.0 - smoothstep(0.0, 0.2, elev)) * rainVeil;
    c = mix(c, vec3(0.05, 0.058, 0.064) + sunColor * pow(toward, 3.0) * 0.1, veil * 0.6);
  }
  c *= 1.0 - gloom * 0.5 * (1.0 - toward * toward);
  float mist = exp(-max(elev, 0.0) * 20.0);
  c = mix(c, vec3(0.06, 0.072, 0.08) + sunColor * (pow(toward, 5.0) * 0.295 + 0.015), mist * 0.5);
  c += sunColor * (pow(toward, 3900.0) * 18.0 * sunCap + pow(toward, 182.0) * 0.43 + pow(toward, 18.0) * 0.064) * sunShow;
  c += vec3(0.62, 0.72, 1.0) * flash.w * (pow(max(dot(d, flash.xyz), 0.0), 5.0) * 2.4 + 0.07)
    * (0.4 + 0.6 * smoothstep(0.0, 0.12, elev));
  if (detail > .5 && elev >= 0.0) {
    float angle = atan(d.z, d.x) - sunAz;
    float bearing = atan(sin(angle),cos(angle)) + .19 + .069*sin(.17*skyTime);
    c = spout(noiseMap, c, 1.97*bearing, elev/.24, skyTime, .68);
  }
  if (elev < 0.0) c *= 1.0 - clamp(-elev * 3.0, 0.0, 0.35);
  return c;
}
`;

// Lightning is a camera-facing ribbon with a fixed pixel width. Bloom gives
// it the halo. Return strokes flicker through the same channel. — Claude Opus 5.5
function lightningBolt(uniforms) {
  const MAX = 160;
  const position = new Float32Array(MAX * 12), dir = new Float32Array(MAX * 12), info = new Float32Array(MAX * 12);
  const index = [];
  for (let i = 0; i < MAX; i++) { const o = i * 4; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  const geometry = new BufferGeometry();
  const attrs = [position, dir, info].map(a => new Float32BufferAttribute(a, 3).setUsage(DynamicDrawUsage));
  geometry.setAttribute('position', attrs[0]);
  geometry.setAttribute('dir', attrs[1]);
  geometry.setAttribute('info', attrs[2]);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const material = new ShaderMaterial({
    uniforms: {res: uniforms.res, power: uniforms.boltPower},
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec3 dir;
      attribute vec3 info;
      uniform vec2 res;
      varying float vSide;
      varying float vGlow;
      void main() {
        vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 b = projectionMatrix * modelViewMatrix * vec4(position + dir, 1.0);
        vec2 t = b.xy / b.w * res - a.xy / a.w * res;
        float l = length(t);
        t = l > 0.0001 ? t / l : vec2(0.0, 1.0);
        a.xy += vec2(-t.y, t.x) * info.x * info.y / res * a.w;
        gl_Position = a;
        vSide = info.x;
        vGlow = info.z;
      }`,
    fragmentShader: `
      uniform float power;
      varying float vSide;
      varying float vGlow;
      void main() {
        float x = 1.0 - abs(vSide);
        gl_FragColor = vec4(vec3(0.72, 0.82, 1.0) * power * vGlow * (x * x * 9.0 + x * 1.5), 1.0);
      }`
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  function write(chains) {
    let s = 0;
    for (const {points, width, glow} of chains) {
      for (let i = 1; i < points.length && s < MAX; i++, s++) {
        const a = points[i - 1], b = points[i], g = glow * (1 - .55 * i / points.length);
        for (let k = 0; k < 4; k++) {
          const p = k < 2 ? a : b, o = (s * 4 + k) * 3;
          position[o] = p.x; position[o + 1] = p.y; position[o + 2] = p.z;
          dir[o] = b.x - a.x; dir[o + 1] = b.y - a.y; dir[o + 2] = b.z - a.z;
          info[o] = k % 2 ? 1 : -1; info[o + 1] = width; info[o + 2] = g;
        }
      }
    }
    geometry.setDrawRange(0, s * 6);
    for (const a of attrs) a.needsUpdate = true;
  }
  return {mesh, write};
}

export function tempestSky(storm, noise, sunAz) {
  const map = new Texture(storm);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const sunDir = new Vector3(cos(SUN_ELEVATION) * cos(sunAz), sin(SUN_ELEVATION), cos(SUN_ELEVATION) * sin(sunAz));
  const uniforms = {
    skyMap: {value: map}, noiseMap: {value: noise}, sunDir: {value: sunDir},
    sunColor: {value: new Vector3(2.53, 1.28, .56)}, sunAz: {value: sunAz}, skyTime: {value: 0},
    flash: {value: new Vector4(0, 1, 0, 0)}, sunShow: {value: 1}, gloom: {value: 0}, rainVeil: {value: .5},
    sunCap: {value: 1}, res: {value: new Vector2(1, 1)}, boltPower: {value: 0}
  };
  const material = new ShaderMaterial({
    uniforms, side: BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: SKY + `
      uniform float sunCap;
      varying vec3 vDir;
      void main() { gl_FragColor = vec4(skyColor(normalize(vDir), 1.0, sunCap), 1.0); }`
  });
  const sphere = new SphereGeometry(1, 64, 32);
  const dome = new Mesh(sphere, material);
  dome.scale.setScalar(1500);
  dome.frustumCulled = false;
  // Draw the sky at the far plane after the opaque fleet and sea so
  // covered pixels can fail the depth test before running the sky shader. — GPT-6.3 Astra
  dome.renderOrder = 1000;
  const envDome = new Mesh(sphere, material);
  envDome.scale.setScalar(50);
  envDome.frustumCulled = false;

  // A small copy of the painting lets the CPU match fog and fill light to the sky.
  const PW = 96, PH = 32;
  let pixels = null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = PW; canvas.height = PH;
    const g = canvas.getContext('2d', {willReadFrequently: true});
    g.drawImage(storm, 0, 0, PW, PH);
    pixels = g.getImageData(0, 0, PW, PH).data;
  } catch { pixels = null; }
  const linear = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const lut = pixels ? Float32Array.from(pixels, linear) : null;
  function painting(u, v, out) {
    if (!lut) { out[0] = .05; out[1] = .06; out[2] = .07; return; }
    const x = min(PW - 1, max(0, u * (PW - 1))), y = min(PH - 1, max(0, (1 - v) * (PH - 1)));
    const x0 = floor(x), y0 = floor(y), x1 = min(PW - 1, x0 + 1), y1 = min(PH - 1, y0 + 1), fx = x - x0, fy = y - y0;
    for (let ch = 0; ch < 3; ch++) {
      const p = (yy, xx) => lut[(yy * PW + xx) * 4 + ch];
      out[ch] = (p(y0, x0) * (1 - fx) + p(y0, x1) * fx) * (1 - fy) + (p(y1, x0) * (1 - fx) + p(y1, x1) * fx) * fy;
    }
  }
  const sample = [0, 0, 0];
  // Approximates skyColor(direction, 0) for an azimuth and elevation in radians.
  function colorAt(az, elev, out) {
    let rel = (az - sunAz + PI) % (2 * PI);
    if (rel < 0) rel += 2 * PI;
    rel -= PI;
    const u = .665 + rel / 3, outside = min(1, max(0, max(-u, u - 1) * 5));
    const m = ((u % 2) + 2) % 2;
    painting(1 - Math.abs(1 - m), min(.03 + max(elev, 0) / .5, .995), sample);
    const lum = .2126 * sample[0] + .7152 * sample[1] + .0722 * sample[2];
    const s = (lum - .18) / .57, boost = 1 + 2.2 * (s <= 0 ? 0 : s >= 1 ? 1 : s * s * (3 - 2 * s));
    const dir = [cos(elev) * cos(az), sin(elev), cos(elev) * sin(az)];
    const toward = max(0, dir[0] * sunDir.x + dir[1] * sunDir.y + dir[2] * sunDir.z);
    const dim = 1 - uniforms.gloom.value * .5 * (1 - toward * toward);
    const mist = exp(-max(elev, 0) * 20) * .5, glow = toward ** 5 * .5 + .015;
    const tint = [.5, .62, .74], sun = uniforms.sunColor.value;
    for (let ch = 0; ch < 3; ch++) {
      let c = sample[ch] * boost;
      c += (lum * tint[ch] * .8 - c) * outside * .85;
      c *= dim;
      c += ([.06, .072, .08][ch] + sun.getComponent(ch) * glow - c) * mist;
      out[ch] = c;
    }
    return out;
  }

  // Lightning picks a bearing near the current view so most strikes are seen.
  const bolt = lightningBolt(uniforms);
  let seed = 977, next = 5, struck = -10, distance = 400, thunderAt = -10, thunderSize = 0;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const strikeDir = new Vector3(0, 1, 0), view = new Vector3();
  function channel(from, to, levels, roughness) {
    let points = [from, to];
    for (let level = 0; level < levels; level++) {
      const refined = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], len = a.distanceTo(b);
        const m = a.clone().add(b).multiplyScalar(.5);
        m.x += (rand() - .5) * len * roughness;
        m.z += (rand() - .5) * len * roughness;
        m.y += (rand() - .5) * len * .12;
        refined.push(m, b);
      }
      points = refined;
    }
    return points;
  }
  function strike(camera) {
    camera.getWorldDirection(view);
    const az = atan2(view.z, view.x) + (rand() - .5) * 1.7;
    distance = 280 + rand() * 420;
    const top = new Vector3(cos(az) * distance, 150 + rand() * 110, sin(az) * distance);
    const ground = new Vector3(top.x + (rand() - .5) * 90, -2, top.z + (rand() - .5) * 90);
    const main = channel(top, ground, 6, .42);
    const chains = [{points: main, width: 2.3, glow: 1}];
    for (let b = 0; b < 3; b++) {
      const from = main[6 + floor(rand() * 34)];
      const out = rand() * 2 * PI, reach = 30 + rand() * 70;
      const to = new Vector3(from.x + cos(out) * reach, from.y - 40 - rand() * 80, from.z + sin(out) * reach);
      chains.push({points: channel(from, to, 4, .5), width: 1.1, glow: .5});
    }
    bolt.write(chains);
    strikeDir.set(top.x, 120, top.z).normalize();
    thunderAt = distance / 330;
    thunderSize = min(1, 280 / distance) * .9;
  }
  const pulses = [[0, .3, 24], [.055, 1, 13], [.16, .7, 15], [.29, .55, 12], [.42, .3, 10]];
  return {
    dome, envDome, bolt: bolt.mesh, uniforms, colorAt, sunDir,
    // Returns the cloud flash and a delayed thunder tremor for this frame.
    update(t, camera, mood) {
      uniforms.skyTime.value = t;
      if (t < struck) struck = t - 10;
      if (t >= next) {
        strike(camera);
        struck = t;
        next = t + mood.gap * (.55 + rand() * 1.1);
      }
      const tau = t - struck;
      let power = 0;
      for (const [at, amp, decay] of pulses) if (tau >= at) power += amp * exp(-(tau - at) * decay);
      if (tau > 1.2) power = 0;
      uniforms.boltPower.value = power * 1.6;
      bolt.mesh.visible = power > .01;
      const flash = min(1.6, power * 1.35);
      uniforms.flash.value.set(strikeDir.x, strikeDir.y, strikeDir.z, flash);
      const late = tau - thunderAt;
      const thunder = late > 0 && late < 2.2 ? thunderSize * exp(-late * 1.8) * (1 - exp(-late * 12)) : 0;
      return {flash, thunder, dir: strikeDir};
    }
  };
}
