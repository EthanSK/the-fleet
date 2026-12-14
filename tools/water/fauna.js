// Wildlife.blend owns the animals and their swimming cycles. The ocean and
// aquarium share the same decoded wildlife.glb. — GPT-6.3 Astra
import { Group } from 'three';

let models = new Map();
export const hasFauna = () => models.size > 0;

// Take the seven named meshes and their Blender weight tracks from the
// main loader. An incomplete asset must not replace a working one. — GPT-6.3 Astra
export function installFauna({scene,animations}) {
  const next=new Map();
  const tracks=animations.flatMap(clip=>clip.tracks);
  for(const species of ['humpback','dolphin','shark','clownfish','tang','butterfly','silver']) {
    const mesh=scene.getObjectByName(species);
    const stroke=tracks.find(track=>track.name===species+'.morphTargetInfluences');
    if(!mesh?.isMesh || !stroke || stroke.getValueSize()!==mesh.morphTargetInfluences?.length) {
      throw new Error('Missing wildlife mesh or swimming cycle for '+species);
    }
    const start=stroke.times[0],duration=stroke.times.at(-1)-start;
    if(!(duration>0)) throw new Error('Empty wildlife swimming cycle for '+species);
    next.set(species,{mesh,stroke,start,duration});
  }
  models=next;
}

// The body is one unit long with its nose at -X. Copies share geometry and
// paint but sample their own swim phase, in radians. — GPT-6.3 Astra
export function animal(species) {
  const model=models.get(species);
  if(!model)throw new RangeError('No loaded wildlife model for '+species);
  const {mesh,stroke,start,duration}=model;
  const body=new Group(),skin=mesh.clone(false);
  body.name=species;
  // Remove the gallery placement used when editing all seven in Blender.
  skin.position.set(0,0,0);
  body.add(skin);
  const pose=stroke.createInterpolant(skin.morphTargetInfluences);
  function swim(phase) {
    const turns=phase/(2*Math.PI);
    pose.evaluate(start+duration*(turns-Math.floor(turns)));
  }
  swim(0);
  return {body,swim};
}
