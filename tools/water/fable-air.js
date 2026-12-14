import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector2, Vector3, Vector4
} from 'three';

const {floor, min, max, sin, cos, exp, atan2} = Math;

// Sunbreak: a broken squall deck with the sun pouring through its gaps.
// One moving cloud field decides everything the light does. The same
// function shapes the deck overhead, the shafts in the air, the bright
// patches racing over the swell and the sun on the flagship. — Claude Fable 5.2
export const SUN = new Vector3(-.6625, .5, -.5577).normalize();
export const DECK = 640;
const SCALE = .00052, N = 256;

function hash(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Tileable vapour. R holds broad billows, G a second independent field,
// B fine grain and A white noise.
function vapour() {
  const data = new Uint8Array(N * N * 4);
  const value = (x, y, period, seed) => {
    const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const x0 = xi % period, y0 = yi % period, x1 = (xi + 1) % period, y1 = (yi + 1) % period;
    const a = hash(x0, y0, seed), b = hash(x1, y0, seed), c = hash(x0, y1, seed), d = hash(x1, y1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (u, v, base, octaves, seed) => {
    let sum = 0, amp = .5, norm = 0;
    for (let o = 0; o < octaves; o++) {
      const period = base << o;
      sum += amp * value(u * period, v * period, period, seed + o * 19);
      norm += amp;
      amp *= .52;
    }
    return min(1, max(0, (sum / norm - .5) * 1.75 + .5));
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4, u = x / N, v = y / N;
    data[k] = 255 * fbm(u, v, 4, 5, 3);
    data[k + 1] = 255 * fbm(u, v, 8, 4, 57);
    data[k + 2] = 255 * fbm(u, v, 16, 3, 131);
    data[k + 3] = 255 * hash(x, y, 211);
  }
  return data;
}

export function sunbreakAir() {
  const data = vapour();
  const mist = new DataTexture(data, N, N);
  mist.wrapS = mist.wrapT = RepeatWrapping;
  mist.magFilter = LinearFilter;
  mist.minFilter = LinearMipmapLinearFilter;
  mist.generateMipmaps = true;
  mist.anisotropy = 8;
  mist.needsUpdate = true;

  const flat = new Vector2(SUN.x, SUN.z).normalize();
  const uniforms = {
    time: {value: 0}, mist: {value: mist},
    sunDir: {value: SUN.clone()}, sunFlat: {value: flat},
    sunSlope: {value: new Vector2(SUN.x / SUN.y, SUN.z / SUN.y)},
    canopyWind: {value: new Vector2()}, gap: {value: .46}, gloom: {value: 0},
    deck: {value: DECK}, strike: {value: new Vector4(1, 0, 0, 0)}, steps: {value: 16}
  };

  // The CPU reads the same texels as the shader so that the flagship
  // darkens exactly when a cloud shadow crosses her on the water.
  function texel(u, v, channel) {
    const x = u * N - .5, y = v * N - .5;
    const x0 = floor(x), y0 = floor(y), fx = x - x0, fy = y - y0;
    const at = (i, j) => data[((((j % N) + N) % N) * N + ((i % N) + N) % N) * 4 + channel] / 255;
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
      (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  }
  function cover(x, z) {
    const wind = uniforms.canopyWind.value;
    const qx = x * SCALE - wind.x, qz = z * SCALE - wind.y;
    return .62 * texel(qx, qz, 0) +
      .38 * texel((.8 * qx - .6 * qz) * .12 + .4, (.6 * qx + .8 * qz) * .12 + .4, 1) +
      .2 * (texel(qx * 3.7 + .19, qz * 3.7 + .19, 0) - .5);
  }
  const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  return {
    uniforms, mist,
    // Fraction of direct sun reaching a point below the deck.
    sunlight(x, y, z) {
      const slope = uniforms.sunSlope.value, lift = DECK - y, gap = uniforms.gap.value;
      return 1 - smooth(gap - .05, gap + .09, cover(x + slope.x * lift, z + slope.y * lift));
    },
    update(t, gloom) {
      uniforms.time.value = t;
      uniforms.gloom.value = gloom;
      uniforms.gap.value = .465 - .15 * gloom + .02 * sin(.071 * t);
      // The deck travels aft and slightly to port at about 19 m/s.
      uniforms.canopyWind.value.set(t * .0094, t * .0037);
      // Sheet lightning inside the rain, down-sun. Each slot of visible
      // time either stays quiet or flickers once. No stored state.
      const slot = 4.6, n = floor(t / slot), age = t - n * slot - hash(n, 5, 1) * (slot - 1.3);
      let power = 0;
      if (hash(n, 9, 2) < .34 + .5 * gloom && age > 0) {
        for (const [at, amp, decay] of [[0, .5, 26], [.07, 1, 15], [.21, .7, 17], [.36, .45, 12]])
          if (age >= at) power += amp * exp(-(age - at) * decay);
      }
      const az = atan2(-flat.y, -flat.x) + (hash(n, 3, 7) - .5) * 2.7;
      const lift = .05 + .07 * hash(n, 1, 4), span = Math.hypot(1, lift);
      uniforms.strike.value.set(cos(az) / span, lift / span, sin(az) / span, power);
    }
  };
}

// Shared by the sky, the sea and the funnels. All colours are painted in
// display space and converted once by the lens, as in breakers.js.
export const air = `
  uniform sampler2D mist;
  uniform float time, gap, gloom, deck, steps;
  uniform vec3 sunDir;
  uniform vec2 sunFlat, sunSlope, canopyWind;
  uniform vec4 strike;
  const vec3 sunTint = vec3(1., .95, .84);

  // In direct sun the additive light shafts made the sky as bright
  // as the reflections on the sea. Roll off the highlights together so
  // the clouds keep their colour through the bloom pass. — GPT-6.3 Astra
  vec3 daylight(vec3 colour, float range) {
    float peak = max(max(colour.r, colour.g), colour.b);
    float over = max(0., peak - .56);
    float compressed = over * range / (over + range);
    return colour * (1. - (over - compressed) / max(.001, peak));
  }
  float cover(vec2 xz) {
    vec2 q = xz * ${SCALE} - canopyWind;
    float c = .62 * texture2D(mist, q).r;
    c += .38 * texture2D(mist, vec2(.8 * q.x - .6 * q.y, .6 * q.x + .8 * q.y) * .12 + .4).g;
    c += .2 * (texture2D(mist, q * 3.7 + .19).r - .5);
    return c;
  }
  // The same field at a fixed level of detail, safe inside a march.
  float coverSoft(vec2 xz) {
    vec2 q = xz * ${SCALE} - canopyWind;
    return .62 * textureLod(mist, q, 1.5).r +
      .38 * textureLod(mist, vec2(.8 * q.x - .6 * q.y, .6 * q.x + .8 * q.y) * .12 + .4, 0.).g;
  }
  float sunlight(vec3 p) {
    return 1. - smoothstep(gap - .05, gap + .09, cover(p.xz + sunSlope * (deck - p.y)));
  }
  vec3 haze(vec3 rd) {
    float s = dot(normalize(rd.xz + vec2(.00001)), sunFlat);
    vec3 c = mix(vec3(.47, .59, .70), vec3(.71, .79, .84), .5 + .5 * s);
    c = mix(c, vec3(1., .93, .78), .78 * pow(max(s, 0.), 5.));
    return c * (1. - .4 * gloom);
  }
  // Sunlit air between the eye and a surface. Gaps in the deck become
  // shafts which land exactly on the bright water below them.
  float shafts(vec3 ro, vec3 rd, float reach, float jitter) {
    float span = reach / steps, sum = 0.;
    for (int i = 0; i < 20; i++) {
      if (float(i) >= steps) break;
      float s = (float(i) + jitter) * span;
      vec3 p = ro + rd * s;
      float open = 1. - smoothstep(gap - .05, gap + .09, coverSoft(p.xz + sunSlope * (deck - p.y)));
      sum += open * exp(-max(p.y, 0.) * .0027 - s * .0011);
    }
    return sum * span;
  }
  float grain(vec2 at) {
    return fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715))));
  }
  // A cheap sky for reflections: open blue, the lit and shaded deck and
  // the bright horizon, all seen from a point on the water.
  vec3 dome(vec2 from, vec3 rd) {
    float lift = max(rd.y, .03);
    float c = cover(from + rd.xz * (deck / lift));
    float cloud = smoothstep(gap - .06, gap + .1, c);
    float thick = smoothstep(gap, gap + .3, c);
    float toSun = max(dot(rd, sunDir), 0.);
    vec3 blue = mix(vec3(.50, .72, .92), vec3(.18, .42, .80), smoothstep(0., .8, rd.y));
    blue += sunTint * (.5 * pow(toSun, 16.) + .2 * pow(toSun, 3.));
    vec3 under = mix(vec3(.36, .42, .52), vec3(.13, .16, .24), thick) * (1. - .35 * gloom);
    under += sunTint * pow(toSun, 5.) * (1. - thick) * .5;
    vec3 sky = mix(blue, under, cloud);
    return mix(sky, haze(rd), exp(-lift * 8.));
  }
`;
