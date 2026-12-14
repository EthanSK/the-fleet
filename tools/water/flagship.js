// ocean.js loads the single export of tools/Artwork/Flagship.blend. The
// flagship, escorts and rival crews all sail copies of that rig. — GPT-6.3 Astra
import { AnimationMixer } from 'three';
import { muster } from './crew.js';

let vessel;

// Each of these six Blender roots is an independent piece of the wreck.
// Keep them directly below the ship so rivals.js can detach them. — GPT-6.3 Astra
export function installFlagship({scene,animations}){
  const sections=['keel','cabin','fore','main','aft','lines'];
  const names=new Set(scene.children.map(o=>o.name));
  if(scene.children.length!==sections.length||sections.some(name=>!names.has(name))||!animations.length){
    throw new Error('Flagship.glb requires the six hull sections and animated rig');
  }
  let linen;
  scene.traverse(o=>{
    if(!o.isMesh)return;
    const material=o.material;
    if(material.name==='Linen')linen=material;
    if(material.map){
      material.map.anisotropy=8;
      material.bumpMap=material.map;
      material.bumpScale=material.name==='Quarter sawn teak'?.062:.018;
    }
  });
  if(!linen)throw new Error('The flagship jib is missing its linen finish');
  // Keep the weave from the jib. The black flagship alone flies the original
  // skull and crossed bones printed in Blender. — GPT-6.3 Astra
  const liveries=new Map();
  for(const [name,tint] of [['rival',0xeb321b],['teal',0x13e3d5],['ivory',0xffefc5]]){
    const sail=linen.clone();
    sail.color.setHex(tint);
    sail.name=name;
    liveries.set(name,sail);
  }
  vessel={scene,animations,liveries};
}

export function flagship(_image,enemy=false,livery){
  if(!vessel)throw new Error('Load the Blender flagship before creating the fleet');
  const ship=vessel.scene.clone(true);
  const sail=vessel.liveries.get(enemy?'rival':livery);
  const rig=[];
  ship.traverse(o=>{
    // Keep the close-up actors and pipework on the lead ship. The smaller
    // ships still carry the running courier, captain and lookout. — GPT-6.3 Astra
    if(sail&&o.userData.detail)o.visible=false;
    const fabric=o.userData.fabric;
    if(!fabric)return;
    if(sail&&fabric!=='brace')o.material=sail;
    const index=o.morphTargetDictionary.Pressure;
    const weights=o.morphTargetInfluences;
    rig.push({weights,index,baked:weights[index],strength:fabric==='streamer'?.72:.48});
  });
  const mixer=new AnimationMixer(ship);
  for(const clip of vessel.animations)mixer.clipAction(clip).play();
  const watch=muster(ship);
  function advance(time,state){
    // Restore the pure Blender pose before sampling. Three can omit unchanged
    // channels, especially when the animation is paused on a swell. — GPT-6.3 Astra
    for(const c of rig)c.weights[c.index]=c.baked;
    watch.release();
    mixer.setTime(time);
    const gust=state.gust??0;
    for(const c of rig){
      c.baked=c.weights[c.index];
      c.weights[c.index]=c.baked+c.strength*gust;
    }
    watch.brace(time,state);
  }
  return {ship,advance};
}
