// rivals.js shares this optional Blender island and its docking trip across
// all four seas. The camera and the boat stay in the sea's frame. — GPT-6.3 Astra
import { AnimationMixer, DoubleSide, Group, MeshStandardMaterial, PointLight, Sphere, Vector3 } from 'three';
import { flagship } from './flagship.js';

const smooth=x=>x<0?0:x>1?1:x*x*(3-2*x);
const mix=(a,b,f)=>a+(b-a)*f;
// The island is an optional detour. Sailing in takes longer than casting
// off, and reversing at any point follows the same continuous track. — GPT-6.3 Astra
const voyage=12;
export function crossing(){
  let time=0,inbound=false;
  return {
    toggle(){inbound=!inbound;},
    get busy(){return inbound||time>0;},
    tick(dt){
      time=Math.max(0,Math.min(voyage+2,time+(inbound?dt:-dt*2.55)));
      const near=smooth(time/(voyage-.8));
      const visit=smooth((time-6)/6);
      const x=mix(-61,-27,near),z=mix(-68,-17,near);
      // Match the shelter in the water shaders as each ship enters the bay.
      const calm=1-smooth((Math.hypot(x,z)-30)/32);
      return {inbound,near,visit,x,z,calm,align:smooth((time-3)/3),
        spray:1-smooth((calm-.32)/.4),wash:1-smooth((calm-.18)/.32),
        open:smooth((time-voyage)/.75),
        reveal:smooth((time-voyage-.45)/1.31)};
    }
  };
}

// At the berth the boom moves over the deck and down the pier. Leave
// the weather moving, but keep the camera and hull clear of the pier.
// The original view is recovered exactly on casting off. — GPT-6.3 Astra
const look=new Vector3(),jetty=new Vector3();
export function harbourView(camera,f,boat){
  const {visit,calm}=f.cove;
  if(!calm&&!visit)return;
  boat.position.y=mix(boat.position.y,-.5,calm);
  boat.rotation.x*=1-calm;
  boat.rotation.z*=1-calm;
  boat.updateMatrixWorld();
  if(!visit)return;
  // Curve around the stern on the seaward side. The old straight path
  // crossed the sails when the player looked around at the chest.
  // Found and fixed by GPT-6.3 Astra.
  const a=.34*Math.sin(f.cove.orbit);
  const eye=camera.position;
  camera.getWorldDirection(look);
  look.multiplyScalar(f.distance/Math.hypot(look.x,look.z)).add(eye);
  jetty.set(f.cove.x+16,4.46,f.cove.z);
  const arc=Math.sin(Math.PI*visit);
  eye.x=mix(eye.x,jetty.x+10.7*Math.cos(a),visit);
  eye.z=mix(eye.z,jetty.z+10.7*Math.sin(a),visit)-14*arc;
  eye.y=mix(eye.y,7.9,visit)+12*arc;
  look.lerp(jetty,visit);
  camera.lookAt(look);
  const dx=eye.x-look.x,dz=eye.z-look.z;
  f.az=Math.atan2(-dx,dz);
  f.horizon=.5+(eye.y-look.y)/(Math.max(.01,Math.hypot(dx,dz))*.768);
}

// A gilded copy of the actual flagship rises from the chest. Geometry
// is shared, but its scale, lighting and finish are local to the prize. — GPT-6.3 Astra
function prize(){
  const {ship}=flagship(null,false,'ivory');
  const gold=new MeshStandardMaterial({color:0xf8b944,emissive:0x733400,metalness:.53,roughness:.28});
  const sail=gold.clone();
  sail.color.setHex(0xffed9e);sail.emissive.setHex(0x844702);sail.side=DoubleSide;
  ship.traverse(o=>{if(o.isMesh)o.material=o.userData.fabric?sail:gold;});
  ship.visible=false;
  return ship;
}

// The stone facets reflect a cool sky through the palm leaves, with two
// warmer points from the jetty lamps. These follow the viewing angle
// even in versions without an environment map. — GPT-6.3 Astra
function treasureLight(island){
  island.traverse(o=>{
    const m=o.material;
    if(!m||!['Cut stones','Doubloons'].includes(m.name))return;
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 ray=reflect(-eye,normal);
        float rim=pow(max(0.,1.-abs(dot(eye,normal))),3.);
        float skyLight=smoothstep(.13,.7,ray.y);
        float lantern=pow(max(0.,dot(vec3(abs(ray.x),ray.yz),normalize(vec3(.61,.63,.36)))),38.);
        float facets=pow(max(0.,dot(ray,normalize(vec3(-.31,.83,-.55)))),24.);
        vec3 glitter=vec3(1.6,1.27,.87)*lantern+vec3(.69,.88,1.23)*facets;
        vec3 light=mix(vec3(.06,.16,.25),vec3(.44,.7,.94),skyLight);
        if(metalnessFactor<.2){
          outgoingLight*=.61+.66*skyLight;
          outgoingLight+=light*(.043+.57*rim)+glitter;
        }else{
          outgoingLight+=vec3(1.,.62,.19)*(.084*skyLight+.43*rim+.9*glitter);
        }
        #include <opaque_fragment>`);
    };
  });
}

export function harbour(deck,asset,look){
  const group=new Group(),trip=crossing(),button=deck.querySelector('.landfall');
  const hint=deck.querySelector('.hint'),lamp=new PointLight(0xffb84c,0,9,1.45);
  const shore=new Sphere(new Vector3(),25);
  let island,lid,clock,reward,paused=false,nearby=false;
  asset?.then(model=>{
    if(!model?.scene)return;
    island=model.scene;
    treasureLight(island);
    island.rotation.y=Math.PI/2;
    lid=island.getObjectByName('Lid');
    clock=new AnimationMixer(island);
    for(const clip of model.animations)clock.clipAction(clip).play();
    group.add(island,lamp);
    button.hidden=false;
  });
  function toggle(){
    if(!island||paused)return;
    trip.toggle();look(0);
    if(trip.busy&&!reward){reward=prize();group.add(reward);}
  }
  button.addEventListener('click',toggle);
  function step(f){
    const p=f.cove=trip.tick(f.dt);
    if(!island){p.x=p.z=-10000;return;}
    island.position.set(p.x,0,p.z);
    const label=p.inbound?(p.near===1?'Cast off':'Turn back'):'Sail to island';
    const returning=trip.busy&&!p.inbound;
    if(button.hidden!==returning)button.hidden=returning;
    if(button.textContent!==label)button.textContent=label;
    if(nearby!==trip.busy){
      nearby=trip.busy;
      deck.classList.toggle('ashore',nearby);
    }
    if(nearby){
      const status=p.inbound?(p.open>0?'Treasure found':p.near===1?'Docked':'Sailing to the island'):'Returning to sea';
      if(hint.textContent!==status)hint.textContent=status;
    }
  }
  function advance(t,f){
    if(!island)return;
    const {x,z,reveal,open}=f.cove;
    clock.setTime(t);
    if(lid)lid.rotation.x=-1.48*open;
    lamp.position.set(x+19,5.6,z+1.5);
    lamp.intensity=5+open*(4+1.4*Math.sin(t*3));
    if(reward){
      reward.visible=reveal>0;
      reward.position.set(x+16,3.55+reveal*(1.18+.09*Math.sin(t*3)),z);
      reward.scale.setScalar(.113*reveal);
      reward.rotation.y=t*.71;
    }
    shore.center.copy(island.position);
  }
  return {group,toggle,step,advance,get busy(){return trip.busy;},
    hit(ray){
      return island&&!trip.busy&&ray.ray.intersectsSphere(shore)&&ray.intersectObject(island,true).length>0;
    },
    pause(value){paused=value;},
    leave(){if(trip.tick(0).inbound)toggle();}
  };
}
