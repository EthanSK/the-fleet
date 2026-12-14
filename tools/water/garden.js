// ocean.js loads Reef.blend’s export once. wildlife.js and aquarium.js can then animate individual birds, corals and jellies. — GPT-6.3 Astra
import { AnimationMixer, DoubleSide } from 'three';

let library;
export const hasGarden=()=>Boolean(library);
export function installGarden(gltf) {
  library=gltf;
  gltf.scene.traverse(o=>{
    if(!o.isMesh)return;
    o.material.side=DoubleSide;
    if(o.material.transparent)o.material.depthWrite=false;
  });
}

// Each animal gets its own clock, sharing the actual Blender mesh data. — GPT-6.3 Astra
export function fromReef(name) {
  return animated(library,name);
}

export function animated(gltf,name) {
  const body=gltf.scene.getObjectByName(name).clone();
  body.position.set(0,0,0);
  const mixer=new AnimationMixer(body);
  for(const clip of gltf.animations){
    if(clip.tracks.every(track=>body.getObjectByName(track.name.split('.')[0])))mixer.clipAction(clip).play();
  }
  return {body,pose:t=>mixer.setTime(t)};
}
