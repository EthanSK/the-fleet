// tempest.js draws rain, spray, steam and fire together so each moves with the same gale. — GPT-6.3 Astra
import {
  BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3
} from 'three';
import { hash } from './tempest-sky.js';

const {sin, cos, sqrt, floor, min, max, PI} = Math;

// Apparent gale over the deck in the ship's frame: true wind from ahead plus
// the ship's own way. Spray, steam and rain all relax toward it. — Claude Opus 5.5
export const WIND = {x: 19.5, y: 0, z: 2.2};

import { halfBeam } from './whitewater.js';

// Kinds follow the shared particle contract: -1 shield spark, 0 spray, 1 steam,
// 2 smoke, 3 to 4.4 fire by heat. Tempest adds 5 rain, 6 mist and 7 spindrift. — Claude Opus 5.5
const vertexShader = `
attribute vec4 iPos;
attribute vec4 iVel;
attribute vec4 iMisc;
varying vec2 vCorner;
varying float vLen;
varying vec4 vInfo;
varying vec3 vRay;
void main() {
  vec4 view = viewMatrix * vec4(iPos.xyz, 1.0);
  vec3 vel = mat3(viewMatrix) * iVel.xyz;
  float halfW = iPos.w * 0.5;
  vec2 axis = vec2(0.0, 1.0);
  float len = 0.0;
  float sp = length(vel.xy);
  if (iMisc.z > 0.0 && sp > 0.001) {
    axis = vel.xy / sp;
    len = sp * iMisc.z * 0.5;
  }
  vec2 across = vec2(axis.y, -axis.x);
  view.xy += across * position.x * halfW + axis * position.y * (halfW + len);
  gl_Position = projectionMatrix * view;
  vCorner = vec2(position.x, position.y * (halfW + len) / halfW);
  vLen = len / halfW;
  // A sunlit sheet of spray drifting past the lens covered the crew.
  // Thin out the closest drops and break large banks into wisps below.
  // Found and fixed by GPT-6.3 Astra.
  float screenHeight = halfW * projectionMatrix[1][1] / max(.1, -view.z);
  float opacity = iMisc.x;
  if (iVel.w == 0. || iVel.w == 7.) opacity *= 1. - smoothstep(.016, .068, screenHeight);
  if (iVel.w == 6.) opacity *= (1. - .85 * smoothstep(.066, .33, screenHeight)) * smoothstep(6., 24., -view.z);
  if (iVel.w == 1.) opacity *= 1. - .85 * smoothstep(.12, .26, screenHeight);
  vInfo = vec4(iVel.w, opacity, iMisc.y, 1.0 - exp(-length(view.xyz) * 0.0012));
  vRay = normalize(iPos.xyz - cameraPosition);
}`;

const fragmentShader = `
uniform sampler2D noiseMap;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec4 flash;
uniform float sunShow;
uniform vec3 ambient;
uniform vec3 fogColor;
uniform float time, sprayStrength;
varying vec2 vCorner;
varying float vLen;
varying vec4 vInfo;
varying vec3 vRay;
void main() {
  float r = length(vec2(vCorner.x, max(abs(vCorner.y) - vLen, 0.0)));
  if (r > 1.0) discard;
  float kind = vInfo.x;
  float alpha = vInfo.y * sprayStrength;
  float seed = vInfo.z;
  float fwd = max(dot(vRay, sunDir), 0.0);
  vec3 flashC = vec3(0.62, 0.72, 1.0) * flash.w;
  vec3 sun = sunColor * sunShow;
  vec3 col;
  float a;
  float occ = 1.0;
  if (kind < -0.5) {
    // Shared shield sparks stay bright cyan, even inside the storm.
    a = alpha * (1.0 - smoothstep(0.1, 1.0, r));
    col = vec3(0.55, 1.5, 2.1);
    occ = 0.2;
  } else if (kind < 0.5) {
    // Droplets glow when they hang between the lens and the low sun.
    a = alpha * (1.0 - smoothstep(0.35, 1.0, r));
    col = ambient * 1.25 + sun * (pow(fwd, 7.0) * 2.2 + 0.06) + flashC * 0.9;
  } else if (kind < 2.5) {
    vec2 q = vCorner * 0.42 + vec2(seed * 0.173, seed * 0.297);
    float n = texture2D(noiseMap, q).r * 0.6 + texture2D(noiseMap, q * 2.3 + 0.5).g * 0.4;
    a = alpha * (1.0 - smoothstep(0.25, 1.0, r + 0.75 * (0.55 - n)));
    if (kind < 1.5) {
      float lit = clamp(0.55 + 0.4 * vCorner.y + 0.9 * (n - 0.5), 0.0, 1.0);
      col = mix(ambient * 1.4, ambient * 3.2 + sun * 0.35, lit) + sun * pow(fwd, 5.0) * 0.9 + flashC * 0.7;
    } else {
      col = mix(vec3(0.018, 0.016, 0.017), vec3(0.09, 0.07, 0.06), n) * (ambient * 4.0 + 0.2) + flashC * 0.25;
    }
  } else if (kind < 4.6) {
    vec2 q = vCorner * 0.5 + vec2(seed * 0.37, seed * 0.11);
    float n = texture2D(noiseMap, q).r;
    float heat = kind - 3.0 - 0.26 * r + 0.54 * (n - 0.5);
    col = mix(vec3(0.5, 0.06, 0.01), vec3(1.0, 0.3, 0.02), smoothstep(0.04, 0.5, heat));
    col = mix(col, vec3(1.0, 0.92, 0.55), smoothstep(0.42, 0.92, heat));
    col = (col + vec3(0.3, 0.4, 0.7) * smoothstep(0.9, 1.15, heat)) * 3.5;
    a = alpha * (1.0 - smoothstep(0.2, 1.0, r + 0.5 * (n - 0.5)));
    occ = 0.15;
  } else if (kind < 5.5) {
    a = alpha * (1.0 - r);
    col = ambient * 1.6 + sun * pow(fwd, 6.0) * 1.2 + flashC * 1.4;
    occ = 0.6;
  } else if (kind < 6.5) {
    vec2 q = vCorner * 0.3 + vec2(seed * 0.29, seed * 0.53 + time * 0.01);
    float n = texture2D(noiseMap, q).r * 0.65 + texture2D(noiseMap, q * 2.1).g * 0.35;
    vec2 flow = q * vec2(.72, 1.53) + vec2(.14 * n, time * .024);
    float strand = texture2D(noiseMap, flow * 4.5).g;
    float cloud = smoothstep(.29, .71, .67 * n + .33 * strand);
    a = alpha * (.13 + .87 * cloud) * (1. - smoothstep(.08, .99, r + .45 * (.52 - n)));
    col = ambient * 1.7 + sun * (pow(fwd, 4.0) * 0.44 + 0.04) + flashC * 0.6;
  } else {
    a = alpha * (1.0 - smoothstep(0.3, 1.0, r));
    col = ambient * 1.8 + sun * (pow(fwd, 6.0) * 1.6 + 0.12) + flashC;
  }
  col = mix(col, fogColor, vInfo.w);
  gl_FragColor = vec4(col * a, a * occ);
}`;

export function tempestSpray(shared) {
  const CAP = 26000, SIM = 9000, RAIN = 2800;
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attrs = ['iPos', 'iVel', 'iMisc'].map(name => {
    const a = new InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  });
  const [P, U, M] = attrs.map(a => a.array);
  geometry.instanceCount = 0;
  const uniforms = {time: {value: 0}, sprayStrength: {value: 1}, ...shared};
  const material = new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  let count = 0, budget = 1, seed = 41;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  function put(x, y, z, size, kind, alpha, s, ux = 0, uy = 0, uz = 0, streak = 0) {
    if (count >= CAP || !(alpha > 0)) return;
    const o = count++ * 4;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = size;
    U[o] = ux; U[o + 1] = uy; U[o + 2] = uz; U[o + 3] = kind;
    M[o] = min(1, alpha); M[o + 1] = s; M[o + 2] = streak; M[o + 3] = 0;
  }
  // The shared sink used by the rival fleet for cannon trails and wrecks.
  const add = (x, y, z, r, kind, a, s) => put(x, y, z, r, kind, a, s);

  // Simulated particles live in packed arrays. Dead ones swap with the last.
  const fields = Array.from({length: 16}, () => new Float32Array(SIM));
  const [px, py, pz, vx, vy, vz, age, life, s0, s1, kd, drag, grav, a0, st, sd] = fields;
  let live = 0, tag = 0;
  function emit(x, y, z, ux, uy, uz, size0, size1, lifetime, kind, dragC, gravity, alpha, streak = 0) {
    if (live >= SIM) return;
    const i = live++;
    px[i] = x; py[i] = y; pz[i] = z; vx[i] = ux; vy[i] = uy; vz[i] = uz;
    age[i] = 0; life[i] = lifetime; s0[i] = size0; s1[i] = size1; kd[i] = kind;
    drag[i] = dragC; grav[i] = gravity; a0[i] = alpha; st[i] = streak;
    sd[i] = tag = (tag + 7.31) % 97;
  }
  function simulate(dt) {
    for (let i = 0; i < live;) {
      age[i] += dt;
      if (age[i] >= life[i]) {
        const j = --live;
        for (const f of fields) f[i] = f[j];
        continue;
      }
      const d = min(1, drag[i] * dt);
      vx[i] += (WIND.x - vx[i]) * d;
      vy[i] += -vy[i] * d - grav[i] * dt;
      vz[i] += (WIND.z - vz[i]) * d;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
      const u = age[i] / life[i], k = kd[i];
      const a = k === 0 || k === 7 ? a0[i] * (1 - u) ** 1.5 * min(1, age[i] * 25)
        : a0[i] * min(1, u * 6) * (1 - u) ** 1.2;
      put(px[i], py[i], pz[i], s0[i] + (s1[i] - s0[i]) * sqrt(u), k, a, sd[i], vx[i], vy[i], vz[i], st[i]);
      i++;
    }
  }

  const rainSeed = Float32Array.from({length: RAIN * 4}, (_, i) => hash(i >> 2, i & 3, 5));
  const wrap = (a, m) => a - m * floor(a / m);
  function rain(t, cam, level) {
    const n = floor(RAIN * budget * level), W = 48, H = 36, D = 48, rx = 14, ry = -24, rz = 2.5;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      const x = wrap(rainSeed[o] * W + rx * t - cam.x + W / 2, W) + cam.x - W / 2;
      const y = wrap(rainSeed[o + 1] * H + ry * t - cam.y + H / 2, H) + cam.y - H / 2;
      const z = wrap(rainSeed[o + 2] * D + rz * t - cam.z + D / 2, D) + cam.z - D / 2;
      const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      if (dx * dx + dy * dy + dz * dz < 9) continue;
      put(x, y, z, .012 + rainSeed[o + 3] * .01, 5, .2 + rainSeed[o + 3] * .18, i % 97, rx, ry, rz, .045);
    }
  }
  // Low banks of sea mist drift through the middle distance with the gale.
  function mist(t, cam, level) {
    const n = floor(26 * budget), span = 520;
    for (let i = 0; i < n; i++) {
      const x = wrap(hash(i, 31) * span + 12 * t, span) - span / 2 - 60;
      const z = (hash(i, 32) - .5) * span;
      const y = 2.5 + hash(i, 33) * 7;
      const edge = min(1, min(x + span / 2 + 60, span / 2 - 60 - x) / 60);
      const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
      const near = min(1, max(0, (d - 30) / 45));
      put(x, y, z, 50 + hash(i, 34) * 50, 6, .085 * level * edge * near, i * 3.7);
    }
  }

  const v = new Vector3(), o = new Vector3(), f = new Vector3();
  function spawn(rate, dt) {
    const n = rate * budget * dt;
    return floor(n) + (rand() < n % 1 ? 1 : 0);
  }
  return {
    clear() { count = live = 0; },
    mesh, add, emit, uniforms,
    setTier(tier) { budget = [1, .65, .4][tier]; },
    get budget() { return budget; },
    // Water torn off both sides of the stem by every metre of way.
    bow(ship, sea, t, dt, energy) {
      for (let k = spawn(150 * energy, dt); k > 0; k--) {
        const side = rand() < .5 ? -1 : 1, lx = -10.5 + rand() * 3.5;
        v.set(lx, 0, side * (halfBeam(lx) + .25)).applyMatrix4(ship.matrixWorld);
        o.set(0, 0, side).applyQuaternion(ship.quaternion);
        const y = sea.height(v.x, v.z, t, 6) + .15, out = (1.2 + rand() * 4) * energy;
        const size = .04 + rand() ** 3 * .28;
        emit(v.x, y, v.z, o.x * out + 2 + rand() * 2, (1.5 + rand() ** 1.5 * 6) * energy, o.z * out,
          size, size * 1.6, .5 + rand() * .9, 0, .6 + rand(), 11, .85, .02);
        if (rand() < .05 * energy)
          emit(v.x, y + .5, v.z, o.x * 2 + 3, 2 + rand() * 2, o.z * 2, 1.5, 5, 1.5, 6, 1.2, .5, .2);
      }
    },
    // A slam throws two sheets of water up and out from the stem, then a
    // cloud of spray that the gale carries back across the deck.
    slam(ship, sea, t, energy) {
      const level = {};
      for (const side of [-1, 1]) {
        v.set(-9.6, 0, side * 1.8).applyMatrix4(ship.matrixWorld);
        level[side] = sea.height(v.x, v.z, t, 8);
      }
      f.set(-1, 0, 0).applyQuaternion(ship.quaternion);
      const n = floor((260 + 320 * energy) * budget);
      for (let k = 0; k < n; k++) {
        const side = k % 2 ? 1 : -1, lx = -10.4 + rand() * 5, sheet = rand();
        v.set(lx, 0, side * (halfBeam(lx) + .3)).applyMatrix4(ship.matrixWorld);
        o.set(0, 0, side).applyQuaternion(ship.quaternion);
        const out = (2.5 + sheet * 9) * energy, up = (6 + (1 - sheet) * 10 * rand() ** .6) * energy, along = rand() * 3 - 1;
        const size = .05 + rand() ** 3 * .45;
        emit(v.x, level[side] + rand() * .4, v.z, o.x * out + f.x * along + 2, up, o.z * out + f.z * along,
          size, size * 1.5, 1.2 + rand() * 1.5, 0, .35 + rand() * .9, 11, .95, .025);
      }
      for (let k = floor((16 + 16 * energy) * budget); k > 0; k--) {
        const side = k % 2 ? 1 : -1, lx = -10 + rand() * 4;
        v.set(lx, 0, side * (halfBeam(lx) + .6)).applyMatrix4(ship.matrixWorld);
        o.set(0, 0, side).applyQuaternion(ship.quaternion);
        emit(v.x, level[side] + 1 + rand() * 2, v.z, o.x * (2 + rand() * 3), 2 + rand() * 4 * energy, o.z * (2 + rand() * 3),
          2.5, 8 + rand() * 4, 2.4 + rand() * 1.2, 6, 1.1, .6, .28);
      }
    },
    // The paddles lift water as they leave the sea behind each wheel.
    paddles(ship, dt, energy) {
      for (const side of [-1, 1]) {
        for (let k = spawn(80 * energy, dt); k > 0; k--) {
          v.set(1.82 + rand() * 1.1, .2 + rand() * .6, side * (4.38 + rand() * .75)).applyMatrix4(ship.matrixWorld);
          o.set(2 + rand() * 3, 2.5 + rand() * 4.5, side * (.4 + rand() * 1.6)).applyQuaternion(ship.quaternion);
          const size = .04 + rand() ** 2 * .18;
          emit(v.x, v.y, v.z, o.x, o.y, o.z, size, size * 1.5, .5 + rand() * .6, 0, .8, 11, .8, .02);
        }
      }
    },
    // Coal smoke and steam from both funnels, plus the safety valve lifting.
    funnels(ship, t, dt) {
      for (const x of [3.28, 5.58]) {
        for (let k = spawn(38, dt); k > 0; k--) {
          v.set(x, 10.4, 0).applyMatrix4(ship.matrixWorld);
          emit(v.x, v.y, v.z, rand() - .5, 2.8 + rand() * 1.2, rand() - .5,
            .7 + rand() * .3, 3.2 + rand() * 1.4, 2.4 + rand() * 1.2, rand() < .3 ? 2 : 1, .9, -1.1, .5);
        }
      }
      if (t % 9.5 < 1.3) {
        for (let k = spawn(70, dt); k > 0; k--) {
          v.set(1.2, 5.35, .55).applyMatrix4(ship.matrixWorld);
          o.set(rand() - .5, 9 + rand() * 3, rand() * .6).applyQuaternion(ship.quaternion);
          emit(v.x, v.y, v.z, o.x, o.y, o.z, .25, 2 + rand(), 1.1, 1, .7, -.4, .65);
        }
      }
    },
    // The gale strips spindrift from folding crests across the whole view.
    spindrift(sea, t, cam, fx, fz, spread) {
      for (let k = floor(34 * budget); k > 0; k--) {
        const s = 14 + rand() ** 1.5 * 170, lat = (rand() * 2 - 1) * (spread * s + 5);
        const x = cam.x + fx * s - fz * lat, z = cam.z + fz * s + fx * lat;
        const c = sea.crest(x, z, t);
        if (c.J > .4 || c.y < 1) continue;
        const y = c.y, strength = min(1, (.4 - c.J) * 3) * min(1, (y - 1) / 4);
        for (let j = 3 + floor(strength * 7); j > 0; j--) {
          emit(x + rand() - .5, y + rand() * .3, z + rand() - .5, WIND.x * (.5 + rand() * .4), 1.2 + rand() * 2.8,
            rand() * 2 - 1 + WIND.z * .3, .1 + rand() * .18, .3 + rand() * .4, .5 + rand() * .8, 7, 1.6, 4.5, .55 * strength + .2, .04);
        }
        if (rand() < .3 * strength) emit(x, y + .5, z, WIND.x * .5, 1, 0, 1.5, 6, 1.6, 6, 1.4, .2, .16);
      }
    },
    splash(x, y, z, energy, amount) {
      for (let k = floor(amount * budget); k > 0; k--) {
        const angle = rand() * 2 * PI, out = rand() * 3 * energy, size = .05 + rand() ** 3 * .4;
        emit(x, y, z, cos(angle) * out + 1, (4 + rand() * 8) * energy, sin(angle) * out,
          size, size * 1.5, .9 + rand() * 1.2, 0, .5, 11, .9, .02);
      }
      for (let k = floor(amount * .05 * budget); k > 0; k--)
        emit(x, y + 1, z, rand() * 2 - 1, 2 + rand() * 3 * energy, rand() * 2 - 1, 2 * energy, 7 * energy, 2.2, 6, 1, .4, .26);
    },
    // A broadside from the gun ports facing the view, or the bow chaser ahead.
    muzzle(ship, side) {
      const ports = side ? [-7.4, -5, -2.6, 4.9, 7.3] : [-11.6];
      const outward = side < 0 ? 1 : -1;
      for (const x of ports) {
        if (side) v.set(x, 1.85, outward * (halfBeam(x) + .45));
        else v.set(x, 4.4, 0);
        v.applyMatrix4(ship.matrixWorld);
        if (side) o.set(0, 0, outward).applyQuaternion(ship.quaternion);
        else o.set(-1, 0, 0).applyQuaternion(ship.quaternion);
        emit(v.x, v.y, v.z, o.x * 3, .5, o.z * 3, 3, 1.2, .14, 4.4, 0, 0, 1);
        for (let k = 0; k < 6; k++) {
          const s = 8 + rand() * 6;
          emit(v.x, v.y, v.z, o.x * s + rand() - .5, rand() * 2, o.z * s + rand() - .5, .4, 1.2, .25, 3.6 + rand() * .6, 0, 0, .9);
        }
        for (let k = 0; k < 8; k++) {
          const s = 3 + rand() * 3;
          emit(v.x, v.y, v.z, o.x * s, 1 + rand(), o.z * s, 1, 5, 2.5, 2, .9, -.6, .5);
        }
      }
    },
    update(t, dt, cam, weather) {
      uniforms.time.value = t;
      simulate(dt);
      rain(t, cam, weather.rain);
      mist(t, cam, weather.mist);
    },
    flush() {
      geometry.instanceCount = count;
      for (const a of attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * 4);
        a.needsUpdate = true;
      }
      count = 0;
    }
  };
}
