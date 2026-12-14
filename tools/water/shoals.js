// aquarium.js uses these swimming paths for the schools that part around a predator or the pointer. — GPT-6.3 Astra
import { animal } from './fauna.js';

const {sin,cos,exp,atan2,hypot,sign,min,max,PI}=Math;
const noise=(i,j)=>2*((1+sin(87.77*i+26.41*j))*34433.366%1)-1;

// Keep each species at its own depth. A turn works its way through
// the whole school. Each fish steers and banks toward its own course.
// The shoal splits around a predator or the pointer, then regroups.
// No reaction animates the reader's camera. — GPT-6.3 Astra
export function shoals(add){
  const groups=[
    ['silver',34,1.33,-7.1,.36],['tang',8,2.12,6.32,.32],['butterfly',7,2.27,-2.8,.32],
    ['clownfish',7,2.04,4.5,.35],['silver',26,1.48,-8.3,.36],['tang',7,2.69,-.8,.39],
    ['butterfly',6,1.85,6.1,.29],['silver',16,1.12,-4.2,.44]
  ].map(([species,count,size,z,radius],j)=>({
    z,radius,school:Array.from({length:count},(_,i)=>{
      const model=add(animal(species),size*(.81+.19*sin(i*72.3)));
      model.body.visible=false;
      return {...model,dx:noise(i,j+1),dy:noise(i*3,j+5),dz:noise(i,j+32),
        lag:i*(4.9/count)+noise(i,j),bias:noise(i,7)>0?1:-1,rush:0,phase:i*2.45};
    })
  }));
  return function move(t,dt,frame,giants,visitors=[]){
    const {span,midway,offset,last,cursor,energy}=frame;
    const hunter=giants[2].body;
    const layers=[
      1.18+13*offset,-6.57+9*offset,-13.38+9.53*offset,
      (.16-midway)*19,(.58-midway)*18,(.87-midway)*14,
      (.5-last)*20-3.7,(.5-last)*19+4.88
    ];
    // Leave a corridor for whales and rays. The school veers away from
    // a passing animal as the front of the shoal meets it, then regroups.
    const nearAnimals=[];
    for(const {body} of [...giants,...visitors]){
      if(!body.visible)continue;
      const {x,y,z}=body.position;
      const scale=body.scale.x;
      nearAnimals.push({x,y,z,sx:scale*.47+1.1,sy:scale*.154+1.13});
    }
    for(const [j,{school,z,radius}] of groups.entries()){
      const p=t*(.17+j*.011)+j*1.74+.72+.29*sin(.28*t+j*1.56);
      const anchor=layers[j];
      const r=span*radius*(1-z/28);
      for(const [i,a] of school.entries()){
        const b=a.body,pos=b.position;
        const wasVisible=b.visible;
        b.visible=Math.abs(anchor)<19;
        if(!b.visible)continue;
        const theta=p-a.lag*.073+.28*sin(t*.46-j+.13*a.lag);
        const spread=1+.28*sin(t*.69-j*6.8);
        const train=j%3===1?.42*sin(.74*t+a.lag*1.21):.74*cos(theta*3.3-.51*a.lag);
        const x=r*cos(theta)+a.dx*4.81*spread+.49*sin(1.33*t+i);
        const y=2.03*cos(2.17*theta+j+.62*a.dz)+2.07*a.dy*spread+.41*cos(1.33*t+i)+train;
        const near=z+(3.35+a.dz)*sin(theta)+1.46*a.dz;
        const dx=x-cursor[0]*(1-near/28),dy=y+anchor-cursor[1]*(1-near/28);
        const pred=hunter.position;
        const alarm=hunter.visible?exp(-.034*((x-pred.x)**2+(y+anchor-pred.y)**2+.15*(near-pred.z)**2)):0;
        const scatter=energy*exp(-.092*(dx*dx+dy*dy));
        // Flight propagates from the closest fish to the tail of the
        // school even as the shark changes direction.
        const signal=i>0?school[i-1].rush:school.at(-1).rush;
        a.rush=max(alarm,scatter,signal*.86,a.rush*exp(-dt*2.64));
        const {bias,rush}=a;
        let apart=0,pass=0;
        for(let k=0;k<i;k++){
          const other=school[k].body.position;
          const d=(other.x-x)**2+.37*(other.z-near)**2+(other.y-y-anchor)**2;
          if(d<3.9){
            apart+=sign(y+anchor-other.y)*.37*(3.9-d);
            pass+=sign(near-other.z)*.3*(3.9-d);
          }
        }
        for(const body of nearAnimals){
          const perspective=(28-near)/(28-body.z);
          const dx=(x-perspective*body.x)/(body.sx*perspective);
          const dy=(y+anchor-perspective*body.y)/(body.sy*perspective);
          const d=dx*dx+dy*dy;
          if(d>=2.25)continue;
          const lateral=near-body.z;
          const relief=(1-d/2.25)**2;
          // Smooth steering at the middle of the body. Fish close in
          // depth also peel off laterally to avoid passing through it.
          apart+=relief*body.sy*perspective*Math.tanh(3*dy+.47*bias);
          pass+=relief*2.8*Math.tanh(1.3*lateral+.25*bias)*exp(-.053*lateral*lateral);
        }
        const boost=.67*scatter;
        const goalX=x+boost*dx+.39*rush*sin(theta)*a.dx;
        const goalY=y+apart+boost*dy+2.34*bias*rush;
        const goalZ=near+1.78*rush*bias+pass;
        const k=wasVisible?1-exp(-dt*(5+2.7*rush)):1;
        const vx=goalX-pos.x,vy=goalY-a.y,vz=goalZ-pos.z;
        pos.x+=vx*k;pos.z+=vz*k;
        a.y=wasVisible?a.y+k*vy:goalY;
        pos.y=anchor+a.y;
        const yaw=wasVisible?atan2(vz,-vx):atan2(3.35*cos(theta),r*sin(theta));
        const pitch=wasVisible?-atan2(vy,max(.14,hypot(vx,vz))):0;
        const turn=atan2(sin(yaw-b.rotation.y),cos(yaw-b.rotation.y));
        const steer=wasVisible?1-exp(-dt*(4.1+2*rush)):1;
        b.rotation.set(.13*sin(t*1.72+i)+.35*sin(turn),b.rotation.y+turn*steer,
          b.rotation.z+steer*(min(.66,max(-.66,pitch))-b.rotation.z),'YXZ');
        a.phase+=dt*(5.63+1.67*sin(1.43*t+i)+3.6*rush+.85*a.dz);
        a.swim(a.phase);
      }
    }
  };
}
