// ocean.js loads Reef.blend’s export once. wildlife.js and aquarium.js can then animate individual birds, corals and jellies. — GPT-6.3 Astra
import { AnimationMixer, DoubleSide } from 'three';

let library;
export const hasGarden=()=>Boolean(library);
export function installGarden(gltf) {
  // A partial reef must not interrupt the game when its first bird
  // arrives. Publish only a complete set of models. — GPT-6.3 Astra
  for(const name of ['Petrel','Jelly','Atoll','AtollB']){
    if(!gltf.scene.getObjectByName(name))throw new Error('Missing reef model '+name);
  }
  gltf.scene.traverse(o=>{
    if(!o.isMesh)return;
    o.material.side=DoubleSide;
    if(o.material.transparent)o.material.depthWrite=false;
  });
  library=gltf;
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
