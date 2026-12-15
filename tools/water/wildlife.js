// rivals.js uses the active sea’s height to place seabirds and the pod travelling with the fleet. — GPT-6.3 Astra
import { Group } from 'three';
import { surface } from './swell.js';
import { crossings, wash } from './breach.js';
import { animal, hasFauna } from './fauna.js';
import { fromReef, hasGarden } from './garden.js';

const {sin,cos,atan2,min}=Math;
const cycle=(t,d)=>((t%d)+d)%d;

// Breaches follow the same water as the ship. Pairs follow one another
// with a delay, and seabirds bank into the updraft above the breakers. — GPT-6.3 Astra
export function wildlife(cells){
  const group=new Group(),foam=wash(group,cells);
  const swimmers=[],flock=[],arcs=[];
  const species=['humpback','humpback','dolphin','dolphin','dolphin','dolphin','shark'];
  let arrival=0;
  return {group,advance(t,f,add,sample,water=surface){
    foam.start();
    if(!swimmers.length&&hasFauna()){
      for(const [i,name] of species.entries()){
        const model=animal(name);
        model.body.scale.setScalar([13.7,8.5,3.9,4.1,2.9,3.5,6.4][i]);
        group.add(model.body);
        swimmers.push(model);
      }
      // When the pod arrives late, start its first jump below the surface.
      if(t>0)arrival=t+1.25;
    }
    if(!flock.length&&hasGarden()){
      for(let i=0;i<11;i++){
        const bird=fromReef('Petrel');
        bird.body.scale.setScalar(.67+i%4*.18);
        group.add(bird.body);
        flock.push(bird);
      }
    }
    for(const [i,{body,swim}] of swimmers.entries()){
      const whale=i<2,shark=i===6;
      // The dorsal fin cuts the water. Keep its body below each crest.
      if(shark){
        const h=.39*t-.6;
        const x=3.7+9.6*cos(h),z=14.7+3.4*sin(h);
        const yaw=atan2(3.4*cos(h),9.6*sin(h));
        const surface=sample(x,z,t,.27,yaw);
        body.position.set(x,surface.y-.68,z);
        body.rotation.set(.08*sin(t),yaw,surface.pitch,'YXZ');
        swim(4.1*t);
        continue;
      }
      const period=whale?15.81:5.94+i*.191;
      const time=t-arrival+(whale?1.25-i*1.94:(i-2)*.43+.212);
      const u=cycle(time,period),index=Math.floor(time/period);
      const breach=whale?3.38:2.11;
      // A whale landing at the old open-water coordinates would come
      // through the beach. Finish any jump underway, then wait for open
      // water to start the next one. Never resume halfway through a jump.
      if(whale&&arcs[i]?.index!==index&&f.cove?.near>.01)arcs[i]={index,skip:true};
      if(arcs[i]?.index===index&&arcs[i].skip){body.visible=false;continue;}
      body.visible=u<breach;
      if(!body.visible&&u>breach+2)continue;
      const r=whale?(i===0?4.33:3.31):1.23;
      const sink=whale?(i===0?7.15:4.92):2.28;
      const flight=whale?(i===0?13.7:9.25):5.6;

      // Sample the launch and landing once. In the air an animal follows
      // a ballistic arc, independent of the swell travelling under it.
      let arc=arcs[i];
      if(!arc||arc.index!==index||arc.sample!==sample){
        const start=t-u;
        const angle=whale?.29*sin(index*5.71-.83):-.22+.34*cos(i*2.2+index*.75);
        const distance=whale?11.4:13.83;
        const startX=whale?-7.84+2.85*i+3.44*sin(index*5.82):12.47+1.03*(i-2);
        const startZ=whale?-24.71+2.45*i+3.55*sin(index*3.49):10.2+1.76*(i-2)+1.8*sin(index*2.18+i);
        const dx=-distance*cos(angle),dz=distance*sin(angle);
        const size=whale?.55:.185;
        const from=sample(startX,startZ,start,size,angle).y;
        const to=sample(startX+dx,startZ+dz,start+breach,size,angle).y;
        arcs[i]=arc={index,sample,startX,startZ,dx,dz,angle,from,to};
        arc.impacts=crossings(arc,start,breach,flight,sink,water);
      }
      const phase=min(1,u/breach);
      const x=arc.startX+phase*arc.dx,z=arc.startZ+phase*arc.dz;
      const y=(1-phase)*arc.from+phase*arc.to;
      if(body.visible){
        body.position.set(x,y+4*phase*(1-phase)*flight-sink,z);
        const pitch=atan2((2*phase-1)*4*flight+arc.from-arc.to,whale?17:12);
        body.rotation.set(whale?1.76*phase:.19*sin(t*2+i),arc.angle,pitch,'YZX');
        swim(t*(whale?2.22:5.68)+i);
      }
      for(const hit of arc.impacts){
        foam.impact(hit,t,u-hit.age,i*1.7+index,hit.entry?r:.66*r,water,add,f.night??0);
      }
    }
    for(const [i,bird] of flock.entries()){
      const p=t*(.29+.031*(i%4))+i*1.25;
      const b=bird.body;
      const x=-9-4*(i%3)+18*cos(p),z=-6+24*sin(p);
      const low=i%4===1;
      const over=low?Math.max(4,sample(x,z,t,.12).y+1.8):15.2+3*sin(p*2.7)+i*.52;
      const y=over+1.73*sin(t*1.13+i);
      b.position.set(x,y,z);
      b.rotation.set(.35+.3*sin(p),Math.atan2(24*cos(p),18*sin(p)),-.19*cos(t+i),'YXZ');
      bird.pose(2.8*t+1.57*sin(1.74*t+i)+i*.41);
    }
  }};
}
