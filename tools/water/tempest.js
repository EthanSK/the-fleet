// ocean.js runs Tempest with the same game and frame clock as the other seas. It supplies its own light, waves and weather. — GPT-6.3 Astra
import {
  DirectionalLight, FogExp2, HemisphereLight, PerspectiveCamera, PMREMGenerator, PointLight, Scene, Vector3
} from 'three';
import { flagship } from './flagship.js';
import { frameShip, bearing, viewHeight } from './swell.js';
import { gale } from './weather.js';
import { stormWatch } from './tempest-crew.js';
import { tempestPost } from './tempest-post.js';
import { tempestSea } from './tempest-sea.js';
import { noiseTexture, tempestSky } from './tempest-sky.js';
import { halfBeam } from './whitewater.js';
import { harbourView } from './island.js';
import { tempestSpray } from './tempest-spray.js';
import { hasFauna } from './fauna.js';
import { distantBreach } from './tempest-wildlife.js';

const {sin, cos, min, max, exp, tan, atan2, hypot, ceil, round, PI} = Math;

// The low sun stands ahead of the bow, about 11 degrees left of the opening
// view, so its glitter path runs toward the viewer beside the hull. — Claude Opus 5.5
const SUN_AZ = -2.86;

const spring = (s, goal, w, zeta, h) => {
  s.v += (w * w * (goal - s.x) - 2 * zeta * w * s.v) * h;
  s.x += s.v * h;
};

// Tempest: a paddle steamer driving into a full gale at last light. The sea
// is its own Gerstner field and the hull rides it on springs, so the bow
// climbs each hill, hangs and slams into the next. Everything renders
// through one HDR pass with bloom and a filmic grade. — Claude Opus 5.5
export function createTempest(canvas, renderer, storm, battle, cells) {
  const poster = canvas.closest('.hero').querySelector('.flagship img');
  const camera = new PerspectiveCamera(42, 1, .5, 4000);
  const scene = new Scene();
  scene.fog = new FogExp2(0x1c2226, .0031);

  const sky = tempestSky(storm, noiseTexture(), SUN_AZ);
  const ambient = new Vector3(.05, .06, .07), haze = new Vector3(.08, .09, .1);
  const shared = {...sky.uniforms, foamCells: {value: cells}, ambient: {value: ambient}, fogColor: {value: haze}};
  const sea = tempestSea(shared), spray = tempestSpray(shared), post = tempestPost(renderer);

  const vessel = flagship(poster), boat = vessel.ship;
  const watch = stormWatch(boat);
  let life;

  const sun = new DirectionalLight(0xffb57c, 2.5);
  sun.position.copy(sky.sunDir).multiplyScalar(200);
  const fill = new DirectionalLight(0x9db2c6, 1);
  const lightning = new DirectionalLight(0xc9d6ff, 0);
  const hemi = new HemisphereLight(0x6f8396, 0x0c1a1c, 1);
  const gun = new PointLight(0xffa04c, 0, 45, 1.6);
  const blaze = new PointLight(0xff6a24, 0, 110, 1.4);
  scene.add(sky.dome, sky.bolt, sea.mesh, spray.mesh, boat, sun, fill, lightning, hemi, gun, blaze);

  // Image-based light comes from the same storm sky, with the sun disc
  // capped so wet paint reflects a glow rather than a hard point.
  const envScene = new Scene();
  envScene.add(sky.envDome);
  scene.environmentIntensity = .6;
  let pmrem = null, envTarget = null, envDirty = true;
  function bake() {
    pmrem?.dispose();
    envTarget?.dispose();
    pmrem = new PMREMGenerator(renderer);
    const cap = sky.uniforms.sunCap.value;
    sky.uniforms.sunCap.value = .12;
    envTarget = pmrem.fromScene(envScene, 0, .1, 200);
    sky.uniforms.sunCap.value = cap;
    scene.environment = envTarget.texture;
    envDirty = false;
  }
  canvas.addEventListener('webglcontextrestored', () => { envDirty = true; });

  // Share one drawing surface, quality controller and input layer across
  // the versions, including if someone switches mid-voyage. — GPT-6.3 Astra
  let w, h;
  function resize(width, height, W, H, tier) {
    w = width;
    h = height;
    post.resize(W, H, [2, 0, 0][tier]);
    sky.uniforms.res.value.set(W / 2, H / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    sea.setTier(tier);
    spray.setTier(tier);
  }

  // Fire from the shared game lights the water from wherever it burns.
  const heat = {x: 0, y: 0, z: 0, w: 0};
  const sink = (x, y, z, r, kind, a, seed) => {
    if (kind >= 3 && a > 0) {
      const k = a * r * (kind - 2.6);
      heat.x += x * k; heat.y += y * k; heat.z += z * k; heat.w += k;
    }
    if (spray.mesh.visible) spray.add(x, y, z, r, kind, a, seed);
  };

  let seed = 17;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const heave = {x: 0, v: 0}, pitch = {x: 0, v: 0}, roll = {x: 0, v: 0};
  const view = new Vector3(), at = new Vector3();
  const tint = [0, 0, 0], tint2 = [0, 0, 0];
  const seen = new WeakSet(), ages = new WeakMap();
  let primed = false, lastWater = 0, lastYaw = 0, slamCool = 0, slamPulse = 0, slamNow = 0;
  let framed = false, settle = 0, eye = 0, shake = 0, gunPower = 0, glow = 0, level = 1;

  // Every new shot in the shared game gets a muzzle blast at its origin.
  function volleys(game) {
    for (const target of game.targets) for (const shot of target.bursts) kick(shot, target.side);
    for (const shot of game.splashes) kick(shot, shot.side);
  }
  function kick(shot, side) {
    if (!seen.has(shot)) {
      seen.add(shot);
      const o = shot.origin;
      if (hypot(o.x, o.z) < 4) {
        spray.muzzle(boat, side);
        if (side) at.set(0, 2.2, (side < 0 ? 1 : -1) * (halfBeam(0) + 1));
        else at.set(-11.8, 4.4, 0);
        boat.localToWorld(at);
        roll.v += .09 * side;
        if (!side) pitch.v -= .04;
        shake = max(shake, .55);
      } else {
        at.set(o.x, o.y, o.z);
        spray.emit(o.x, o.y, o.z, 0, .5, 0, 2.6, 1, .14, 4.4, 0, 0, 1);
        for (let k = 0; k < 6; k++)
          spray.emit(o.x, o.y, o.z, rand() * 2 - 1, 1 + rand(), rand() * 2 - 1, 1, 4.5, 2.2, 2, .9, -.6, .45);
      }
      gun.position.copy(at);
      gunPower = 1;
    }
    const before = ages.get(shot) ?? -1;
    if (before < 0 && shot.age >= 0) shake = max(shake, .3);
    ages.set(shot, shot.age);
  }

  // The hull follows the sea through springs. A slam is the bow closing
  // fast on rising water, which throws sheets of spray and kicks the bow up.
  function float(t, dt, gust, yaw) {
    const s = sea.trim(0, 0, t, 1, yaw);
    const goalPitch = max(-.32, min(.32, s.pitch)), goalRoll = max(-.3, min(.3, s.roll)) + .035 * gust;
    if (!primed) {
      heave.x = s.y; pitch.x = goalPitch; roll.x = goalRoll; lastWater = s.bow;
      primed = true;
    }
    const n = max(1, ceil(dt * 120)), step = dt / n;
    for (let i = 0; i < n; i++) {
      spring(heave, s.y, 3.1, .42, step);
      spring(pitch, goalPitch, 2.9, .38, step);
      spring(roll, goalRoll, 1.9, .2, step);
    }
    const bowY = heave.x - .31 - 10 * sin(pitch.x);
    const immersion = s.bow - bowY;
    const rise = dt > 0 ? (s.bow - lastWater) / dt : 0;
    lastWater = s.bow;
    const closing = rise - (heave.v - 10 * cos(pitch.x) * pitch.v);
    slamCool -= dt;
    slamNow = 0;
    if (dt > 0 && slamCool <= 0 && immersion > -.2 && closing > 3.6) {
      slamNow = min(1.6, .45 + (closing - 3.6) * .25 + max(0, immersion) * .2);
      slamPulse = max(slamPulse, slamNow);
      pitch.v -= .05 * slamNow;
      shake = max(shake, .45 * slamNow);
      slamCool = 2.2;
    }
    return {immersion, closing};
  }

  function clearance(t, cx, cz, look) {
    let need = sea.height(cx, cz, t, 6) + 2.6;
    for (let i = 4; i <= 13; i++) {
      const k = i / 12;
      need = max(need, look + (sea.height(cx * k, cz * k, t, 6) + 1.7 - look) / k);
    }
    return need;
  }

  return {
    resize,camera,
    suspend() {
      post.release();
      primed = framed = false;
      heave.v = pitch.v = roll.v = slamPulse = slamCool = 0;
      spray.clear();
    },
    draw(time, f, edge) {
      if (battle.group.parent !== scene) scene.add(battle.group);
      if (envDirty) bake();
      const t = time, dt = f.dt;
      f.night = .45;
      f.gust = .35 + .65 * gale(t);
      f.impact = .25 + slamPulse * .9;


      // The storm builds with each round of five sinkings.
      const fury = min(1, max(0, ((f.round ?? 1) - 1) / 4));
      level += (1 + .2 * fury - level) * (1 - exp(-dt * .08));
      sea.setLevel(level);

      const yaw = .028 * sin(.19 * t) + .012 * sin(.47 * t + 1) - .25 * (f.position ?? 0);
      const motion = float(t, dt, f.gust, yaw);
      slamPulse *= exp(-dt * 2.5);
      boat.position.set(0, heave.x - .31 + .04 * sin(2.3 * t), 0);
      boat.rotation.set(roll.x, yaw, pitch.x + f.recoil * .03, 'YXZ');
      boat.updateWorldMatrix(false, false);
      vessel.advance(t, f);
      watch.update(t, f.gust);

      // Orbit at the shared bearing and distance, always aimed at the hull,
      // rising over any crest that would cut the line of sight.
      const aspect = w / h;
      f.compact = w <= 760;
      const worldHeight = viewHeight(aspect, f.compact);
      f.distance = worldHeight / (2 * tan(PI * camera.fov / 360));
      f.width = worldHeight * aspect;
      frameShip(camera, f, w, h);
      f.az = bearing(f.pan);
      const cx = -sin(f.az) * f.distance, cz = cos(f.az) * f.distance;
      const look = boat.position.y + 4.3;
      const need = clearance(t, cx, cz, look);
      if (!framed) { settle = look; eye = max(look + 3.4, need); framed = true; }
      settle += (look - settle) * (1 - exp(-dt * .7));
      const goal = max(settle + 3.4 + .5 * sin(.31 * t), need);
      eye += (goal - eye) * (1 - exp(-dt * (goal > eye ? 5 : 1.1)));
      eye = max(eye, need - .4);
      camera.position.set(cx, eye, cz);
      camera.lookAt(0, look, 0);
      harbourView(camera,f,boat);
      spray.uniforms.sprayStrength.value=f.cove.spray;
      spray.mesh.visible=f.cove.spray>0;
      const weather = sky.update(t, camera, {gap: 13 - 6 * fury});
      shake = max(shake * exp(-dt * 4.5), weather.thunder * .9);
      if (shake > .002) {
        camera.rotateX(shake * .005 * sin(t * 47.3));
        camera.rotateY(shake * .005 * sin(t * 39.1 + 1.3));
        camera.rotateZ(shake * .003 * sin(t * 31.7 + .4));
      }
      camera.updateMatrixWorld();
      camera.getWorldDirection(view);
      const span = hypot(view.x, view.z) || 1, fx = view.x / span, fz = view.z / span;

      // Water torn from the stem, the wheels and the crests; smoke and steam.
      const {immersion, closing} = motion;
      if (spray.mesh.visible) {
        spray.bow(boat, sea, t, dt, min(1.6, .35 + max(0, immersion) * .45 + max(0, closing) * .1));
        spray.paddles(boat, dt, .85);
        spray.funnels(boat, t, dt);
        if (slamNow) {
          spray.slam(boat, sea, t, slamNow);
          at.set(-9.5, 0, 0);
          boat.localToWorld(at);
          sea.slam(at.x, at.z, t, .7 + .4 * slamNow);
        }
        spray.spindrift(sea, t, camera.position, fx, fz, tan(PI * camera.fov / 360) / camera.zoom * aspect * 1.1);
        volleys(f.game);
      }
      if (!life && hasFauna()) life = distantBreach(scene, sea, spray);
      life?.(t, camera);

      heat.x = heat.y = heat.z = heat.w = 0;
      battle.advance(t, f, camera, boat, sink, sea.trim, sea.height);
      if (spray.mesh.visible) {
        spray.update(t, dt, camera.position, {rain: min(1, .5 + .35 * fury + .15 * f.gust), mist: .85});
        spray.flush();
      } else spray.clear();
      const turn = dt > 0 ? (yaw - lastYaw) / dt * 3 : 0;
      lastYaw = yaw;
      sea.update(t, camera, aspect, {yaw, turn, cove:f.cove, hulls:f.hulls, offset:f.offset, bow: min(1.5, .35 + max(0, immersion) * .5 + slamPulse)});
      sky.dome.position.copy(camera.position);

      // Light follows the sky: fog and fill come from the painted horizon.
      const az = atan2(fz, fx);
      sky.colorAt(az, .03, tint);
      haze.set(tint[0], tint[1], tint[2]);
      scene.fog.color.setRGB(tint[0], tint[1], tint[2]);
      sky.colorAt(az, .3, tint);
      sky.colorAt(az + PI, .3, tint2);
      ambient.set(
        min(.14, max(.02, (tint[0] + tint2[0]) * .42)),
        min(.14, max(.02, (tint[1] + tint2[1]) * .42)),
        min(.14, max(.02, (tint[2] + tint2[2]) * .42)));
      hemi.color.setRGB(ambient.x * 8, ambient.y * 8, ambient.z * 8);
      const show = min(1, max(.3, .78 + .3 * sin(.037 * t + .6) * cos(.013 * t))) * (1 - .3 * fury);
      const u = sky.uniforms;
      u.sunShow.value = show;
      u.gloom.value = .2 + .3 * fury;
      u.rainVeil.value = .5 + .4 * fury;
      sun.intensity = 2.5 * show;
      fill.position.set(camera.position.x * .7, 45, camera.position.z * .7);
      lightning.position.copy(weather.dir).multiplyScalar(100);
      lightning.intensity = weather.flash * 3.5;
      gunPower *= exp(-dt * 11);
      gun.intensity = 320 * gunPower;
      const target = heat.w > 0 ? min(1.5, heat.w / 30) : 0;
      glow += (target - glow) * (1 - exp(-dt * 12));
      if (heat.w > 0) blaze.position.set(heat.x / heat.w, heat.y / heat.w, heat.z / heat.w);
      blaze.intensity = 160 * glow;
      sea.uniforms.fireGlow.value.set(blaze.position.x, blaze.position.y, blaze.position.z, glow);
      watch.lamps.forEach((p, i) => sea.uniforms.lampPos.value[i].copy(p).applyMatrix4(boat.matrixWorld));

      edge.advance(renderer,w,h,f,camera,sea.mesh);
      post.render(scene, camera, {exposure: .91 * (1 + .095 * weather.flash), bloom: .40, vignette: .31});
    }
  };
}
