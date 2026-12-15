// tempest.js samples its head seas here to keep ship motion and breakaway sections aligned with the rendered waves. — GPT-6.3 Astra
import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { projectSea } from './cutaway.js';
import { SKY, hash } from './tempest-sky.js';

const {sin, cos, sqrt, atan2, min, PI, hypot, tan} = Math;
const TAU = 2 * PI;
const G = 9.81 * 1.2;
const LEAN = 1.4;

// The ship makes way through head seas. The sea is drawn around the hull,
// so the wave field and its foam slide aft at this speed. — Claude Opus 5.5
export const SPEED = 5.5;

// [heading of travel, wavelength, amplitude, Gerstner sharpness Q]. The long
// swell runs from ahead, so the bow climbs each face and drops off its back. — Claude Opus 5.5
const SPECTRUM = [
  [.04, 112, 3.9, .9], [-.36, 76, 2.35, .8], [.43, 57, 1.55, .7], [-.15, 41, 1.05, .6],
  [.66, 29, .72, .5], [-.62, 21, .48, .45], [.24, 15, .32, .4], [-.44, 10.7, .21, .35],
  [.83, 7.7, .14, .3], [-.9, 5.6, .094, .3], [.14, 4.1, .063, .3], [-.52, 3, .043, .3]
];
// Wind ripples only bend light, so they live in the fragment shader: [heading, wavelength, slope]. — Claude Opus 5.5
const RIPPLES = [
  [.3, 2.2, .06], [-.5, 1.6, .055], [.9, 1.15, .05], [-.1, .85, .045],
  [.6, .62, .04], [-.8, .45, .035], [.15, .33, .03], [-.35, .24, .025]
];
const GRIDS = [[300, 380], [210, 270], [150, 190]];

const vertexShader = `
  ${projectSea}
uniform vec4 wA[12];
uniform vec4 wB[12];
uniform vec2 shore;
uniform vec2 gridFwd;
uniform float gridSpread;
uniform vec2 leanDir;
uniform float lean;
varying vec3 vWorld;
varying vec2 vX0;
void main() {
  // Rows are spaced for even screen density from behind the lens to the horizon.
  float v = uv.y;
  float s = -14.0 + 2600.0 * v / (1.0 + 44.0 * (1.0 - v));
  float halfW = 26.0 + gridSpread * max(s, 0.0);
  vec2 across = vec2(-gridFwd.y, gridFwd.x);
  vec2 x0 = cameraPosition.xz + gridFwd * s + across * (uv.x * 2.0 - 1.0) * halfW;
  float dist = length(x0 - cameraPosition.xz);
  vec3 p = vec3(x0.x, 0.0, x0.y);
  for (int i = 0; i < 12; i++) {
    vec4 a = wA[i];
    vec4 b = wB[i];
    float f = 1.0 - smoothstep(b.z, b.w, dist);
    float th = dot(x0, a.xy) * a.z + b.y;
    p.y += a.w * f * sin(th);
    p.xz += a.xy * (b.x / a.z) * f * cos(th);
  }
  float c = smoothstep(1.5, 7.5, p.y);
  p.xz += leanDir * lean * c * c;
  p=mix(vec3(x0.x,0.,x0.y),p,mix(.045,1.,smoothstep(30.,62.,distance(x0,shore))));
  vWorld = p;
  vX0 = x0;
  gl_Position=projectSea(p);
}`;

const fragmentShader = SKY + `
uniform vec4 wA[12];
uniform vec4 wB[12];
uniform vec4 rA[8];
uniform float rS[8];
uniform vec2 seaShift;
uniform vec2 leanDir;
uniform float lean;
uniform float seaTime;
uniform vec4 shipPose;
uniform vec4 slams[6], squad[7];
uniform sampler2D foamCells;
uniform vec3 lampPos[3];
uniform vec3 lampColor;
uniform vec4 fireGlow;
uniform vec3 ambient;
varying float toGlass;
varying vec3 vWorld;
varying vec2 vX0;

float sqr(float x) { return x * x; }
void main() {
  if(toGlass<0.)discard;
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  vec2 fw = fwidth(vX0);
  float px = max(max(fw.x, fw.y), 0.0001);

  // Exact Gerstner tangents at the undisplaced point. Waves too fine for the
  // pixel are faded and their lost slope roughens the sun highlight instead.
  float sxx = 0.0, szz = 0.0, sxz = 0.0, cx = 0.0, cz = 0.0, lost = 0.0, trail = 0.0;
  for (int i = 0; i < 12; i++) {
    vec4 a = wA[i];
    vec4 b = wB[i];
    float len = 6.2831853 / a.z;
    float f = 1.0 - smoothstep(len * 0.12, len * 0.4, px);
    float th = dot(vX0, a.xy) * a.z + b.y;
    float sn = sin(th);
    float cs = cos(th);
    float q = b.x * f * sn;
    sxx += q * a.x * a.x;
    szz += q * a.y * a.y;
    sxz += q * a.x * a.y;
    float k = a.z * a.w * f * cs;
    cx += k * a.x;
    cz += k * a.y;
    lost += a.z * a.w * (1.0 - f);
    if (i < 4) {
      // Foam left by a breaking crest lingers on the back of the wave.
      float since = mod(1.5707963 - th, 6.2831853);
      trail += (exp(-since * 0.6) + 0.6 * exp(-(6.2831853 - since) * 3.0)) * a.w * f;
    }
  }
  vec2 seaP = vX0 + seaShift;
  float gust = 0.55 + 0.9 * texture2D(noiseMap, seaP / 128.0 + vec2(seaTime * 0.01, 0.0)).g;
  vec2 rg = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 r = rA[i];
    float len = 6.2831853 / r.z;
    float f = 1.0 - smoothstep(len * 0.12, len * 0.4, px);
    rg += r.xy * (rS[i] * f * gust * cos(dot(vX0, r.xy) * r.z + r.w));
    lost += rS[i] * (1.0 - f);
  }
  float nf = 1.0 - smoothstep(0.08, 0.5, px);
  vec2 q1 = seaP / 8.0 + vec2(seaTime * 0.021, seaTime * 0.008);
  vec2 q2 = seaP / 4.0 - vec2(seaTime * 0.033, -seaTime * 0.017);
  rg += ((texture2D(noiseMap, q1).rg - 0.5) * 0.22 + (texture2D(noiseMap, q2).gr - 0.5) * 0.14) * nf;
  lost += 0.12 * (1.0 - nf);

  // The crest lean moves high water forward, so include it in the tangents.
  float t = clamp((vWorld.y - 1.5) / 6.0, 0.0, 1.0);
  float g = lean * 2.0 * t * t * (3.0 - 2.0 * t) * t * (1.0 - t);
  vec3 tx = vec3(1.0 - sxx + leanDir.x * g * cx, cx + rg.x, -sxz + leanDir.y * g * cx);
  vec3 tz = vec3(-sxz + leanDir.x * g * cz, cz + rg.y, 1.0 - szz + leanDir.y * g * cz);
  vec3 N = normalize(cross(tz, tx));
  if (N.y < 0.0) N = -N;
  N = normalize(vec3(N.x, max(N.y, 0.03), N.z));
  float J = (1.0 - sxx) * (1.0 - szz) - sxz * sxz;

  // Foam sources: folding crests, trails, gale streaks, the hull, wake and slams.
  float crest = (1.0 - smoothstep(0.12, 0.6, J)) * smoothstep(-1.0, 3.0, vWorld.y);
  float mask = smoothstep(0.42, 0.68, texture2D(noiseMap, seaP / 256.0 + vec2(0.13, 0.71)).g);
  float trailFoam = clamp(trail * 0.12, 0.0, 1.0) * mask;
  float streaks = smoothstep(0.58, 0.82, texture2D(noiseMap, vec2(seaP.x / 64.0, seaP.y / 4.0)).r);
  vec2 lp = vec2(shipPose.x * vWorld.x - shipPose.y * vWorld.z, shipPose.y * vWorld.x + shipPose.x * vWorld.z);
  lp.y += shipPose.z * pow(max(lp.x - 6.0, 0.0), 2.0) * 0.008;
  float aft = max(lp.x - 3.8, 0.0);
  float trails = exp(-sqr((abs(lp.y) - 4.5 - aft * 0.065) / (1.18 + aft * 0.053))) * step(3.8, lp.x);
  float centre = exp(-sqr(lp.y / (2.65 + max(lp.x - 10.0, 0.0) * 0.08))) * smoothstep(9.5, 12.5, lp.x);
  float wake = (trails + centre * 0.75) * exp(-aft / 80.0);
  float arms = exp(-abs(abs(lp.y) - 0.36 * (lp.x + 10.7)) * 1.3) * smoothstep(-10.7, -8.5, lp.x) * exp(-max(0.0, lp.x + 10.7) / 60.0);
  float station = clamp((lp.x + 10.8) / 21.3, 0., 1.);
  float beam = 4.43 * sqrt(max(.0001, 1. - pow(1.-station, 3.1))) * (1. - .235 * pow(station,6.));
  float hull = exp(-max(abs(lp.y) - beam, 0.0) * 1.2) * (1.0 - smoothstep(10.4, 12.0, abs(lp.x + 0.2)));
  float bow = exp(-length((lp - vec2(-10.6, 0.0)) * vec2(0.5, 0.38))) * shipPose.w;
  float slam = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 s = slams[i];
    float r = 2.0 + s.z * 2.4;
    slam += s.w * (1.0 - smoothstep(r * 0.2, r, length(vWorld.xz - s.xy))) * exp(-s.z * 0.45);
  }
  float occlusion=1.;
  for(int i=0;i<7;i++){
    vec4 b=squad[i];
    if(b.z<=0.)continue;
    vec2 local=(vWorld.xz-b.xy)/b.z;
    float c=cos(b.w),s=sin(b.w);
    local=mat2(c,s,-s,c)*local;
    float edge=length(local*vec2(.10,.26));
    occlusion*=.27+.73*smoothstep(.86,1.53,edge);
    hull+=1.17*exp(-abs(edge-1.)*4.);
    wake+=.73*exp(-abs(abs(local.y)-3.6-.14*local.x)*.58)*smoothstep(.5,5.,local.x)*(1.-smoothstep(10.,36.,local.x));
  }

  // Only the overturned tips and the turbulent water near a hull stay
  // solid white. Break those edges up separately from the thin wash.
  // Otherwise the repeating bubble cells look like a wire mesh. — GPT-6.3 Astra
  vec2 flood = seaP + (texture2D(noiseMap, seaP / 43.).gr-.5)*1.12 + rg*.35;
  vec2 p = flood*vec2(.86,1.24);
  vec4 f1 = texture2D(foamCells, p*.055 + .009*seaTime);
  vec4 f2 = texture2D(foamCells, p*.127 + .025*f1.xy - .006*seaTime);
  vec4 f3 = texture2D(foamCells, p*.35 + .07*f2.xz + .02*seaTime);
  vec3 haze = texture2D(noiseMap, p / 14.+.016*f3.gb).rgb;
  float air = f1.b*.32 + f2.b*.27 + f3.b*.18 + .23*haze.g;
  float lace = .21*f2.g + .19*f3.g + .21*haze.r + .18*f3.r + .21*f1.g;
  float amount = crest*.98 + trailFoam*.61 + streaks*.17 + wake*.91 + arms*.48 + hull*.93 + bow + slam;
  float froth = amount*(.36+.64*haze.g+.57*air) + .62*(air-.49) + .57*(lace-.39);
  float foam = smoothstep(.15,.67,froth)*(.11+.59*lace+.16*haze.g);
  foam = mix(foam, min(1.,.44+.54*air+.21*lace),smoothstep(.65,1.53,froth));

  // Light: sky reflection, a GGX sun, and sun shining through thin crests.
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.01;
  R = normalize(R);
  vec3 env = skyColor(R, 0.0, 0.3);
  float rough = clamp(0.10 + lost * 0.55, 0.10, 0.5);
  float a2 = rough * rough;
  a2 *= a2;
  vec3 H = normalize(V + sunDir);
  float ndh = max(dot(N, H), 0.0);
  float dd = ndh * ndh * (a2 - 1.0) + 1.0;
  float fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  float ndl = max(dot(N, sunDir), 0.0);
  vec3 spec = sunColor * min(a2 / (3.14159 * dd * dd) * fh * ndl / (4.0 * max(ndv, 0.08)), 12.0) * sunShow;
  vec3 flashC = vec3(0.62, 0.72, 1.0) * flash.w;
  vec3 amb = ambient + flashC * 0.5;
  vec3 level = normalize(vec3(sunDir.x, 0.0, sunDir.z));
  float toward = pow(max(dot(-V, level), 0.0), 3.0);
  float rise = smoothstep(-2.0, 7.0, vWorld.y);
  float thin = clamp(1.1 - N.y, 0.0, 1.0);
  vec3 body = vec3(0.0031, 0.023, 0.036) * (amb * 2.2 + sunColor * (ndl * 0.3 + 0.08));
  body += vec3(0.012, 0.12, 0.1) * sunColor * (toward * 1.6 + 0.1) * rise * (0.35 + thin) * sunShow;
  body += vec3(0.004, 0.03, 0.028) * amb * rise * 4.0;
  float open = smoothstep(0.85, 1.6, length(vec2((lp.x + 0.2) / 11.6, lp.y / 3.5)));
  body *= 0.45 + 0.55 * open;
  vec3 col = mix(body, env, fres * (0.55 + 0.45 * open)) + spec * open;
  for (int i = 0; i < 3; i++) {
    vec3 l = lampPos[i] - vWorld;
    float d = length(l);
    float rl = max(dot(R, l / d), 0.0);
    col += lampColor * (pow(rl, 260.0) * 26.0 + pow(rl, 30.0) * 0.5) * fres / (1.0 + d * d * 0.006);
  }
  if (fireGlow.w > 0.0) {
    vec3 l = fireGlow.xyz - vWorld;
    float d = length(l);
    float rl = max(dot(R, l / d), 0.0);
    col += vec3(1.0, 0.4, 0.08) * fireGlow.w * (pow(rl, 40.0) * 6.0 * fres + 0.4 / (1.0 + d * d * 0.01));
  }
  vec3 foamCol = vec3(0.8, 0.86, 0.88) * (amb * 2.4 + sunColor * (ndl * 0.45 + toward * 0.3 + 0.04) * sunShow) + flashC * 0.6;
  col = mix(col * occlusion, foamCol * (.77 + .31 * f3.b), foam * .91);

  // Spray haze thickens with distance until the sea meets the painted horizon.
  vec3 fogC = skyColor(normalize(vec3(-V.x, 0.012, -V.z)), 0.0, 0.0);
  float fog = max(1.0 - exp(-dist * 0.00105), smoothstep(1300.0, 2500.0, dist));
  gl_FragColor = vec4(mix(col, fogC, fog), 1.0);
}`;

export function tempestSea(shared) {
  const waves = SPECTRUM.map(([angle, L, A, Q], i) => {
    const k = TAU / L;
    return {dx: cos(angle), dz: sin(angle), k, L, A0: A, A, Q, b: Q * k * A, w: sqrt(G * k), p0: hash(i, 11) * TAU, phase: 0};
  });
  const ripples = RIPPLES.map(([angle, L, slope], i) => {
    const k = TAU / L;
    return {dx: cos(angle), dz: sin(angle), k, slope, w: sqrt(G * k), p0: hash(i, 23) * TAU, phase: 0};
  });
  const leanX = cos(.04), leanZ = sin(.04);
  const uniforms = {
    shore: {value: new Vector2(-10000,-10000)},
    wA: {value: waves.map(() => new Vector4())}, wB: {value: waves.map(() => new Vector4())},
    rA: {value: ripples.map(() => new Vector4())}, rS: {value: ripples.map(r => r.slope)},
    seaShift: {value: new Vector2()}, leanDir: {value: new Vector2(leanX, leanZ)}, lean: {value: LEAN},
    seaTime: {value: 0}, shipPose: {value: new Vector4(1, 0, 0, 0)},
    squad: {value: Array.from({length: 7}, () => new Vector4())},
    slams: {value: Array.from({length: 6}, () => new Vector4())},
    lampPos: {value: [new Vector3(), new Vector3(), new Vector3()]}, lampColor: {value: new Vector3(4.2, 1.7, .5)},
    fireGlow: {value: new Vector4()}, ambient: {value: new Vector3(.05, .06, .07)},
    gridFwd: {value: new Vector2(1, 0)}, gridSpread: {value: .6},
    ...shared
  };
  const material = new ShaderMaterial({uniforms, vertexShader, fragmentShader, side: DoubleSide});
  let tier = 0;
  const mesh = new Mesh(new PlaneGeometry(1, 1, ...GRIDS[tier]), material);
  mesh.frustumCulled = false;

  let phaseTime = NaN, level = 1;
  function phasesAt(t) {
    if (t === phaseTime) return;
    phaseTime = t;
    for (const w of waves) w.phase = (w.p0 - (w.k * w.dx * SPEED + w.w) * t) % TAU;
    for (const r of ripples) r.phase = (r.p0 - (r.k * r.dx * SPEED + r.w) * t) % TAU;
  }
  // Sea state scales every train. Sharpness is capped so the surface never loops.
  function setLevel(value) {
    if (Math.abs(value - level) < 1e-4) return;
    level = value;
    let total = 0;
    for (const w of waves) { w.A = w.A0 * level; w.b = w.Q * w.k * w.A; total += w.b; }
    if (total > .96) for (const w of waves) w.b *= .96 / total;
  }
  setLevel(1.0001);

  const P = {x: 0, y: 0, z: 0};
  function displace(x0, z0, n) {
    let x = x0, y = 0, z = z0;
    for (let i = 0; i < n; i++) {
      const w = waves[i], th = (x0 * w.dx + z0 * w.dz) * w.k + w.phase, h = w.b / w.k * cos(th);
      y += w.A * sin(th); x += w.dx * h; z += w.dz * h;
    }
    const s = y <= 1.5 ? 0 : y >= 7.5 ? 1 : ((y - 1.5) / 6) ** 2 * (3 - (y - 1.5) / 3);
    P.x = x + leanX * LEAN * s * s; P.y = y; P.z = z + leanZ * LEAN * s * s;
    return P;
  }
  // Find the water particle that sits above (x, z) after the orbital shift.
  let ox = 0, oz = 0;
  function locate(x, z, n) {
    ox = x; oz = z;
    for (let i = 0; i < 3; i++) { displace(ox, oz, n); ox += x - P.x; oz += z - P.z; }
  }
  function height(x, z, t, n = 12) {
    phasesAt(t);
    locate(x, z, n);
    // The horizontal solve is finished. The last pass only needs the
    // vertical component for buoyancy.
    let y = 0;
    for (let i = 0; i < n; i++) {
      const w = waves[i];
      y += w.A * sin((ox * w.dx + oz * w.dz) * w.k + w.phase);
    }
    return y;
  }
  const crestOut = {y: 0, J: 1};
  function crest(x, z, t) {
    phasesAt(t);
    locate(x, z, 12);
    let sxx = 0, szz = 0, sxz = 0, y = 0;
    for (const w of waves) {
      const s = sin((ox * w.dx + oz * w.dz) * w.k + w.phase), q = w.b * s;
      sxx += q * w.dx * w.dx; szz += q * w.dz * w.dz; sxz += q * w.dx * w.dz; y += w.A * s;
    }
    crestOut.y = y;
    crestOut.J = (1 - sxx) * (1 - szz) - sxz * sxz;
    return crestOut;
  }
  // Same contract as swell.js trim, sampled on the Tempest sea.
  function trim(x, z, t, scale, angle = 0) {
    phasesAt(t);
    const along = cos(angle), across = sin(angle);
    const at = (u, v) => height(x + scale * (u * along + v * across), z + scale * (v * along - u * across), t, 8);
    const bow = at(-7.7, 0), stern = at(7.7, 0);
    return {
      y: .22 * (bow + stern) + .56 * at(0, 0),
      pitch: atan2(stern - bow, 17.6 * scale),
      roll: atan2(at(0, -2.7) - at(0, 2.7), 12.3 * scale),
      bow: height(x - scale * 10 * along, z + scale * 10 * across, t)
    };
  }

  const slamList = [];
  const view = new Vector3();
  return {
    mesh, uniforms, height, crest, trim, setLevel,
    get level() { return level; },
    // Foam patches are pinned to the water and drift aft with it.
    slam(x, z, t, strength) {
      slamList.push({sx: x - SPEED * t, z, t0: t, s: strength});
      if (slamList.length > 6) slamList.shift();
    },
    setTier(next) {
      if (next === tier) return;
      tier = next;
      mesh.geometry.dispose();
      mesh.geometry = new PlaneGeometry(1, 1, ...GRIDS[tier]);
    },
    update(t, camera, aspect, pose) {
      phasesAt(t);
      if(pose.cove)uniforms.shore.value.set(pose.cove.x,pose.cove.z);
      uniforms.seaTime.value = t;
      waves.forEach((w, i) => {
        uniforms.wA.value[i].set(w.dx, w.dz, w.k, w.A);
        uniforms.wB.value[i].set(w.b, w.phase, w.L * 6.5, w.L * 15);
      });
      ripples.forEach((r, i) => uniforms.rA.value[i].set(r.dx, r.dz, r.k, r.phase));
      const shift = (-SPEED * t) % 1024;
      uniforms.seaShift.value.set(shift < 0 ? shift + 1024 : shift, 0);
      camera.getWorldDirection(view);
      const l = hypot(view.x, view.z) || 1;
      uniforms.gridFwd.value.set(view.x / l, view.z / l);
      uniforms.gridSpread.value = tan(camera.fov * PI / 360) / camera.zoom * aspect * (1.18 + 2 * pose.offset) + .15;
      for (const [i, p] of uniforms.squad.value.entries()) {
        const hull=pose.hulls[i];
        if(hull) p.set(hull.position.x,hull.position.z,hull.scale.x,hull.rotation.y);
        else p.z=0;
      }
      uniforms.shipPose.value.set(cos(pose.yaw), sin(pose.yaw), pose.turn, pose.bow);
      for (let i = 0; i < 6; i++) {
        const s = slamList[i], age = s ? t - s.t0 : 99;
        if (age >= 0 && age < 9) uniforms.slams.value[i].set(s.sx + SPEED * t, s.z, age, s.s);
        else uniforms.slams.value[i].set(0, 0, 0, 0);
      }
    },
    get sharpness() { return min(1, waves.reduce((a, w) => a + w.b, 0)); }
  };
}
