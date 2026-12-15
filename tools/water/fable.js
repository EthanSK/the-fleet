import { Group, SRGBColorSpace, Vector2, Vector4 } from 'three';
import { trains } from './swell.js';
import { SUN, sunbreakAir } from './fable-air.js';
import { sunbreakSea } from './fable-sea.js';
import { sunbreakSky } from './fable-sky.js';
import { sunbreakSpouts } from './fable-spouts.js';

const {sin, cos, min, max, exp} = Math;

// Sunbreak. The squall is breaking up over a mountainous sea in full
// daylight. The sun stands high off the starboard bow, out of frame, and
// reaches the water only through moving gaps in the deck. Toward it the
// swell is backlit green under shafts of light; down-sun the rain carries a
// rainbow. Nothing is taken from the storm painting: sky, light and weather
// are all computed, so they stay consistent from every bearing. — Claude Fable 5.2
export function fable(_storm, foam) {
  const air = sunbreakAir();
  const uniforms = Object.assign(air.uniforms, {
    cells: {value: foam},
    trains: {value: trains.map(w => new Vector4(...w))},
    shore: {value: new Vector4(-10000,-10000,0,0)}, cameraPlane: {value: new Vector4(1, 0, 1, 46)}, frame: {value: new Vector4()},
    squad: {value: Array.from({length: 7}, () => new Vector4())},
    spouts: {value: Array.from({length: 4}, () => new Vector4())},
    burn: {value: new Vector4()}, flare: {value: new Vector4()},
    screen: {value: new Vector2(1, 1)}, drift: {value: new Vector2()},
    impact: {value: 0}, gust: {value: 0}, span: {value: 23000 * 268}, cut: {value: -1}
  });
  const skyPlane = sunbreakSky(uniforms);
  const water = sunbreakSea(uniforms);
  const funnels = sunbreakSpouts(uniforms);
  const sea = new Group();
  sea.add(water.mesh, ...funnels.meshes);

  // The shared rig is borrowed while this world is in the scene. Colour and
  // strength are reset by the shared frame. Everything else is put back the
  // moment the sea is removed.
  let held, shade = 1;
  sea.addEventListener('removed', () => {
    if (!held) return;
    held.sun.position.copy(held.sunAt);
    held.fill.position.copy(held.fillAt);
    held.sky.groundColor.copy(held.ground);
    held.scene.fog.density = held.density;
    held = undefined;
  });
  const gloomOf = f => min(1, max(0, (f.night ?? 0) * 1.2));

  return {
    skyPlane, sea, water:water.mesh,
    resize(renderer, tier) {
      renderer.getDrawingBufferSize(uniforms.screen.value);
      water.setTier(tier);
    },
    light(t, f, {sun, sky, fill, scene, boat}) {
      const gloom = gloomOf(f);
      air.update(t, gloom);
      if (!held) {
        held = {
          sun, sky, fill, scene, sunAt: sun.position.clone(), fillAt: fill.position.clone(),
          ground: sky.groundColor.clone(), density: scene.fog.density
        };
        shade = air.sunlight(boat.position.x, boat.position.y + 6, boat.position.z);
      }
      // The flagship passes in and out of the same shadows as the water.
      const open = air.sunlight(boat.position.x, boat.position.y + 6, boat.position.z);
      shade += (open - shade) * (1 - exp(-(f.dt ?? 0) * 5));
      const flicker = uniforms.strike.value.w;
      sun.position.copy(SUN).multiplyScalar(42.3);
      sun.color.set(0xfff0d4);
      sun.intensity = 5.5 * (.08 + .92 * shade) * (1 - .4 * gloom);
      // The open sky lights from above and the green sea from below. The
      // sunlit cloud behind the lens fills the shaded quarter we look at.
      sky.color.set(0xb6d7ff);
      sky.groundColor.set(0x2d6d76);
      sky.intensity = (1.5 + .25 * shade) * (1 - .35 * gloom) + .7 * flicker;
      fill.position.set(10, 8, 11);
      fill.color.set(0xffe8c6);
      fill.intensity = (1.65 + .55 * shade) * (1 - .45 * gloom);
      // Hulls fade into the haze that lies along their bearing.
      const s = sin(f.az) * uniforms.sunFlat.value.x - cos(f.az) * uniforms.sunFlat.value.y;
      const warm = .78 * max(s, 0) ** 5, k = .5 + .5 * s, dim = (1 - .4 * gloom) * (1 - .22 * gloom);
      scene.fog.color.setRGB(
        ((.47 + .24 * k) * (1 - warm) + warm) * dim,
        ((.59 + .20 * k) * (1 - warm) + .93 * warm) * dim,
        ((.70 + .14 * k) * (1 - warm) + .78 * warm) * dim, SRGBColorSpace);
      scene.fog.density = .0055;
    },
    advance(t, f) {
      const {az, distance, width, offset, horizon, impact, fireX, fireLight, muzzle, glow} = f;
      air.update(t, gloomOf(f));
      funnels.advance(t, uniforms.spouts.value);
      for (const [i, p] of uniforms.squad.value.entries()) {
        const b = f.hulls?.[i];
        if (b) p.set(b.position.x, b.position.z, b.scale.x, b.rotation.y);
        else p.z = 0;
      }
      if(f.cove)uniforms.shore.value.set(f.cove.x,f.cove.z,0,0);
      uniforms.gust.value = f.gust ?? 0;
      uniforms.impact.value = impact ?? .3;
      uniforms.burn.value.set(fireX ?? 0, fireLight ?? 0, 0, 0);
      if (muzzle) uniforms.flare.value.set(muzzle.x, muzzle.y, muzzle.z, glow ?? 0);
      else uniforms.flare.value.w = 0;
      uniforms.drift.value.set(4 * t, .51 * t);
      uniforms.cameraPlane.value.set(cos(az), sin(az), width / distance / (f.zoom ?? 1), distance);
      uniforms.frame.value.set(offset, az, horizon, 0);
      // Shade the sky only above the lowest line a trough can reveal.
      uniforms.cut.value = min(.6, max(-1, 2 * (min(.9, horizon) - .16) - 1));
    }
  };
}
