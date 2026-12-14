// tempest.js lights the animated Blender watch and the ship’s windows in the storm. — GPT-6.3 Astra
import { Box3, PointLight, Vector3 } from 'three';

const {sin, max} = Math;

// The Blender watch already works the flagship's deck, so Tempest leaves the
// people alone. It soaks the hero's own copies of the finishes, pushes lit
// glass into HDR and hangs warm lantern light where that glass is. — Claude Opus 5.5
export function stormWatch(ship) {
  const soaked = new Map(), found = [], box = new Box3(), extent = new Vector3();
  ship.updateMatrixWorld(true);
  ship.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    let wet = soaked.get(o.material);
    if (!wet) {
      wet = o.material.clone();
      if (wet.isMeshStandardMaterial) {
        const metal = wet.metalness > .5;
        wet.roughness = max(.14, wet.roughness * (metal ? .85 : .7));
        if (!metal) wet.color.multiplyScalar(.86);
        const e = wet.emissive;
        if (e && e.r + e.g + e.b > .05) {
          wet.emissiveIntensity *= 1.8;
          wet.userData.lantern = true;
        }
      }
      soaked.set(o.material, wet);
    }
    o.material = wet;
    if (wet.userData.lantern) {
      box.setFromObject(o);
      found.push({at: box.getCenter(new Vector3()), size: box.getSize(extent).length()});
    }
  });
  // Prefer the largest glowing parts, kept apart so each light means something.
  found.sort((a, b) => b.size - a.size);
  const lamps = [];
  for (const {at} of found) if (lamps.length < 3 && lamps.every(l => l.distanceTo(at) > 1.5)) lamps.push(at);
  if (!lamps.length) lamps.push(new Vector3(9.6, 7.1, 1.53), new Vector3(9.6, 7.1, -1.53), new Vector3(-10.2, 3.4, 0));
  const lights = lamps.slice(0, 2).map(at => {
    const light = new PointLight(0xffa04a, 9, 18, 2);
    light.position.copy(at);
    ship.add(light);
    return light;
  });
  // Unused reflection slots sit far below the sea, where they add nothing.
  while (lamps.length < 3) lamps.push(new Vector3(0, -1000, 0));
  return {
    lamps,
    update(t, gust) {
      lights.forEach((light, i) => {
        light.intensity = 9 * (1 + .05 * sin(t * 13.1 + i * 2.3) + .04 * gust * sin(t * 7.7 + i));
      });
    }
  };
}
