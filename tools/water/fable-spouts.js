import { CylinderGeometry, DoubleSide, Mesh, ShaderMaterial, Vector4 } from 'three';
import { paint } from './lens.js';
import { air } from './fable-air.js';

// The sea slides aft under the ship at this speed, and so does everything
// standing on it.
const WAY = 4;

// Each funnel is a real tube in the world, so it turns with the lens, hides
// behind a crest and stands in front of the far rain. It lowers from the
// deck, snakes as it matures, ropes out and forms again further ahead.
// [first x, lane z, waist, height, life in seconds, phase] — Claude Fable 5.2
const LANES = [
  [-560, -350, 7, 430, 84, .08],
  [-700, -520, 9, 470, 97, .58],
  [-900, 60, 8, 450, 110, .33],
  [60, 600, 8, 440, 90, .71]
];

export function sunbreakSpouts(shared) {
  const form = new CylinderGeometry(1, 1, 1, 40, 56, true);
  const funnels = LANES.map(([, , waist, tall], i) => {
    const base = new Vector4();
    const mesh = new Mesh(form, new ShaderMaterial({
      uniforms: {...shared, base: {value: base}, build: {value: new Vector4(tall, waist, 26 + 5 * i, .9 + .13 * i)}},
      transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: `
        uniform vec4 base, build;
        uniform float time;
        varying vec3 at, facing;
        varying vec2 wrap;
        void main() {
          float h = position.y + .5;
          float t = time * .23 + base.w;
          // The foot stays on its ring of spray while the column sways.
          vec2 lean = build.z * h * (1. - .3 * h) * vec2(
            sin(2.1 * h + t) + .5 * sin(5.3 * h - 1.7 * t),
            cos(1.7 * h - .8 * t) + .5 * sin(4.1 * h + 1.3 * t));
          float r = build.y * (.4 + .6 * base.z) * (1. + 2.6 * exp(-h * 26.) + 7. * pow(h, 3.2));
          r *= 1. + .12 * sin(31. * h - 3.1 * time + base.w);
          at = vec3(base.x + lean.x, h * build.x, base.y + lean.y) + vec3(position.x, 0., position.z) * r;
          facing = vec3(position.x, -.15, position.z);
          wrap = vec2(atan(position.z, position.x) * .15915494, h);
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
        }`,
      fragmentShader: `
        uniform vec4 base, build;
        varying vec3 at, facing;
        varying vec2 wrap;
        ${air}
        void main() {
          vec3 view = cameraPosition - at;
          float d = length(view);
          view /= d;
          vec3 n = normalize(facing);
          float face = abs(dot(n, view));
          float h = wrap.y;
          // Bands of vapour wind up the wall faster than the eye can follow.
          vec2 st = vec2(wrap.x * 3. + h * 9. - time * build.w, h * 7. - time * .55);
          float bands = .6 * textureLod(mist, st, 2.).r + .4 * textureLod(mist, st * vec2(2., 2.6) + .31, 2.).g;
          float soft = pow(face, 1.6);
          float alpha = clamp(soft * (.5 + 1.1 * smoothstep(.25, .75, bands + .25 * face)), 0., 1.);
          float open = sunlight(at);
          float lit = clamp(dot(n, sunDir) * .6 + .45, 0., 1.) * (.3 + .7 * open);
          vec3 col = mix(vec3(.19, .24, .33), vec3(.93, .94, .93), lit * (.5 + .5 * bands));
          // Seen against the sun the thin edge of the wall catches fire.
          col += sunTint * .9 * pow(1. - face, 2.) * pow(max(dot(-view, sunDir), 0.), 3.) * open;
          col = mix(col, vec3(.88, .93, .95) * (.55 + .45 * open), exp(-h * 20.));
          float fog = .8 * smoothstep(150., 1300., d);
          fog += (1. - fog) * .5 * exp(-h * 14.);
          col = mix(col, haze(-view), fog) * (1. - .22 * gloom);
          // It lowers from the deck as it forms and lifts off as it dies.
          float grown = smoothstep(1. - 1.3 * base.z, 1.25 - 1.3 * base.z, h) * smoothstep(0., .15, base.z);
          alpha *= grown * smoothstep(0., .012, h) * (1. - smoothstep(.7, 1., h));
          if (alpha < .004) discard;
          gl_FragColor = vec4(daylight(col, .56), alpha * .92);
          ${paint}
        }`
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = -21;
    return {mesh, base};
  });
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return {
    meshes: funnels.map(f => f.mesh),
    // Writes the foot of each funnel for the sea: x, z, strength, ring radius.
    advance(t, rings) {
      for (const [i, [x, z, waist, , life, phase]] of LANES.entries()) {
        const turn = t / life + phase, u = turn - Math.floor(turn);
        const strength = smooth(0, .14, u) * (1 - smooth(.8, 1, u));
        const px = x + WAY * u * life, pz = z + 18 * Math.sin(.11 * t + i);
        funnels[i].base.set(px, pz, strength, i * 2.4 + Math.floor(turn) * 1.7);
        funnels[i].mesh.visible = strength > .002;
        rings[i].set(px, pz, strength, waist * 4.5);
      }
    }
  };
}
