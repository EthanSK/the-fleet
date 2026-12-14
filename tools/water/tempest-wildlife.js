// tempest.js adds a distant breaching humpback beyond the pod that follows the ship. — GPT-6.3 Astra
import { Vector3 } from 'three';
import { animal } from './fauna.js';
import { hash } from './tempest-sky.js';
import { SPEED } from './tempest-sea.js';

const {floor, min, sin, cos, atan2, hypot, PI} = Math;

// Tempest's storm chase in the distance uses the same Blender humpback as
// the pod alongside the ship. — Claude Opus 5.5 and GPT-6.3 Astra
export function distantBreach(scene, sea, spray){
  const {body: whale, swim} = animal('humpback');
  scene.add(whale);
  whale.scale.setScalar(18.7);
  const view = new Vector3();
  // A breach every 46 s, staged near the current line of sight and clear of the bow.
  let anchor = null, lastCycle = -1, splashed = false, dived = false;
  function breach(t, camera) {
    const cycle = floor(t / 46), e = t - cycle * 46;
    if (cycle !== lastCycle) {
      lastCycle = cycle;
      camera.getWorldDirection(view);
      const turn = (hash(cycle, 5) < .5 ? -1 : 1) * (.3 + .1 * hash(cycle, 6));
      const heading = atan2(view.z, view.x) + turn, reach = 95 + 25 * hash(cycle, 7);
      const x = camera.position.x + cos(heading) * reach, z = camera.position.z + sin(heading) * reach;
      anchor = hypot(x, z) > 60 && e < 2 ? {x: x - SPEED * t, z, yaw: heading + PI / 2} : null;
      splashed = dived = false;
    }
    whale.visible = false;
    if (!anchor) return;
    const x = anchor.x + SPEED * t, z = anchor.z, surface = sea.height(x, z, t, 6);
    let y, nose, roll;
    if (e < 1.3) {
      const u = e / 1.3;
      y = -9 + 13.5 * (1 - (1 - u) ** 2); nose = 1.2 - .15 * u; roll = .6 * u;
    } else if (e < 3.6) {
      const u = (e - 1.3) / 2.3;
      y = 4.5 + 1.5 * u * 2.3 - 9.8 * .5 * (u * 2.3) ** 2 * .9; nose = 1.05 - 1.1 * u; roll = .6 + 1.1 * u;
      if (!splashed && e > 2.55) {
        splashed = true;
        spray.splash(x, surface, z, 2.3, 700);
        sea.slam(x, z, t, 1.4);
      }
    } else if (e > 6.5 && e < 10.6) {
      const u = (e - 6.5) / 4.1;
      y = -5 + 2.6 * sin(PI * min(1, u * 1.25)) - 2 * u; nose = -1.3; roll = .1;
      if (!dived && e > 9.6) { dived = true; spray.splash(x + 3, surface, z, .7, 120); }
    } else return;
    if (y < -8.5) return;
    whale.visible = true;
    swim(t * 2.25);
    whale.position.set(x, surface + y, z);
    whale.rotation.set(roll, anchor.yaw, -nose, 'YZX');
  }
  return breach;
}
