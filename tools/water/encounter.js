// Another rival can arrive before the last smoke has cleared. — GPT-6.3 Astra
export const blastSeconds=2.56;
export const sinkSeconds=5.25;
export const smokeSeconds=7.6;

export function encounter() {
  const targets=[0,-1,-1,1,1].map((side,i)=>({
    side,lane:i?(i-1)%2:0,phase:'waiting',age:0,hits:0,bursts:[],generation:0
  }));
  const splashes=[],explosions=[];
  // Spawn a separate explosion at the impact point. No live hull reference
  // survives in it, even when the same ship model sails back into view.
  // Found and fixed by GPT-6.3 Astra.
  function strike(shot,point){
    if(shot.landed||shot.age<0)return;
    shot.landed=true;
    explosions.push({...point,age:shot.age,piece:shot.piece});
  }
  let view=0,pan=0,score=0,clock=0;
  function enter(t){
    t.hits=t.age=0;t.phase='approach';t.bursts.length=0;
  }
  function look(value){
    view=Math.max(-1.42,Math.min(1.42,value));
    if(Math.abs(view)>.33)for(const t of targets) {
      if(t.side===Math.sign(view)&&t.phase==='waiting')enter(t);
    }
  }
  const side=()=>Math.abs(view)<.46?0:Math.sign(view);
  const ready=t=>t.phase==='approach'||t.phase==='waiting';
  const available=t=>t.side===side()&&ready(t);
  function fire(preferred,origin={x:0,y:3,z:0},travel=()=>.68) {
    const target=preferred??targets.find(available);
    if(!target||!targets.includes(target)||!ready(target))return false;
    // Fire can call up a rival early. A visible ship must keep sailing
    // through its approach when clicked. Found and fixed by GPT-6.3 Astra.
    if(target.phase==='waiting'){enter(target);target.age=1.4;}
    // Keep successive hits in order when a closer escort takes over.
    // Every click launches immediately. — GPT-6.3 Astra
    const duration=Math.max(travel(target),.075-(target.bursts.at(-1)?.age??0));
    target.bursts.push({piece:target.hits++,age:-duration,duration,origin});
    if(target.hits===3)target.phase='flight';
    return true;
  }
  function tick(dt,docking=false){
    pan+=(view-pan)*(1-Math.exp(-8*dt));
    if(docking)dt=0;
    clock+=dt;
    for(let i=splashes.length-1;i>=0;i--){
      if((splashes[i].age+=dt)>1.88)splashes.splice(i,1);
    }
    for(let i=explosions.length-1;i>=0;i--){
      const e=explosions[i];
      if((e.age+=dt)>=(e.piece===2?smokeSeconds:blastSeconds))explosions.splice(i,1);
    }
    for(const t of targets){
      t.age+=dt;
      if(t.phase==='waiting'&&!t.side&&clock>=12)enter(t);
      if(t.phase==='sunk'&&t.age>.4+.36*t.lane){t.generation++;enter(t);}
      for(const event of t.bursts)event.age+=dt;
      if(t.phase==='flight'&&t.bursts.at(-1).age>=0){
        t.phase='sinking';score++;
      }
      if(t.phase==='sinking'&&t.bursts.at(-1).age>=sinkSeconds){t.age=0;t.phase='sunk';}
    }
    return {pan,view:side(),score,targets,splashes,explosions,round:Math.floor(score/5)+1};
  }
  function splash(origin,at,duration,side){
    splashes.push({origin,...at,duration,age:-duration,side});
  }
  return {look,turn:delta=>look(view+delta),fire,splash,strike,tick};
}
