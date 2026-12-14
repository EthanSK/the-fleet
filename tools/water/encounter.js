// A continuous encounter. Each hit knocks a piece off the model, and
// another ship takes its place after the wreck sinks. — GPT-6.3 Astra
export function encounter() {
  const targets=[0,-1,-1,1,1].map((side,i)=>({
    side,lane:i?(i-1)%2:0,phase:'waiting',age:0,hits:0,bursts:[],generation:0
  }));
  let view=0,pan=0,score=0,clock=0,nextShot=0;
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
  function fire(preferred,origin={x:0,y:3,z:0}) {
    if(clock<nextShot)return false;
    const target=preferred??targets.find(available);
    if(!target||!targets.includes(target)||!ready(target))return false;
    if(target.phase==='waiting')enter(target);
    target.age=Math.max(target.age,1.4);
    target.bursts.push({piece:target.hits++,age:-.28,origin});
    if(target.hits===3)target.phase='flight';
    nextShot=clock+.16;
    return true;
  }
  function tick(dt){
    clock+=dt;
    pan+=(view-pan)*(1-Math.exp(-8*dt));
    for(const t of targets){
      t.age+=dt;
      if(t.phase==='waiting'&&!t.side&&clock>=12)enter(t);
      if(t.phase==='sunk'&&t.age>.4+.36*t.lane){t.generation++;enter(t);}
      for(const event of t.bursts)event.age+=dt;
      if(t.phase==='flight'&&t.bursts.at(-1).age>=0){
        t.age=t.bursts.at(-1).age;t.phase='burning';score++;
      }
      if(t.phase==='burning'&&t.age>2.3){t.age=0;t.phase='sunk';}
    }
    return {pan,view:side(),score,targets,round:Math.floor(score/5)+1,loaded:clock>=nextShot&&targets.some(available)};
  }
  return {look,turn:delta=>look(view+delta),fire,tick};
}
