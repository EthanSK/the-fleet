// flagship.js applies the current sea state after Blender animates the watch.
// Tools, cargo and climbing holds stay attached to their authored motion. — GPT-6.3 Astra
import { Euler, Quaternion } from 'three';

export function muster(ship){
  const sailors=[];
  ship.traverseVisible(actor=>{
    const role=actor.userData.station;
    if(!role||role==='climb'||role==='haul')return;
    sailors.push({
      actor,rest:actor.quaternion.clone(),phase:sailors.length*2.31,
      reach:role==='signal'?.44:role==='runner'?.66:1
    });
  });
  const rotation=new Euler(),balance=new Quaternion();
  return {
    release(){
      for(const {actor,rest} of sailors)actor.quaternion.copy(rest);
    },
    brace(time,{impact=0,gust=0,recoil=0}){
      // Counter the roll about each person's own feet or seat. The reaction
      // varies slightly across the deck without shifting the hands on tools.
      const heel=ship.rotation.x,pitch=ship.rotation.z;
      for(const {actor,rest,phase,reach} of sailors){
        rest.copy(actor.quaternion);
        const sway=.027*Math.sin(2.86*time+phase);
        rotation.set(reach*(-.52*heel+.081*gust+sway),0,
          reach*(-.52*pitch+.065*impact+.14*recoil+.58*sway));
        actor.quaternion.premultiply(balance.setFromEuler(rotation));
      }
    }
  };
}
