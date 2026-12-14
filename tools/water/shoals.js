// aquarium.js uses these swimming paths for the schools below the waterline. — GPT-6.3 Astra
import { animal } from './fauna.js';
import { steer } from './swimming.js';

const {sin,cos,exp,atan2,tanh,min,max,PI}=Math;
const noise=(i,j)=>2*((1+sin(87.77*i+26.41*j))*34433.366%1)-1;

// Keep each species at its own depth. A turn works its way through
// the whole school. Each fish steers and banks toward its own course.
// The shoal parts around a predator. The front school follows the mouse.
// No reaction animates the reader's camera. — GPT-6.3 Astra
export function shoals(add){
  const groups=[
    ['silver',30,1.33,-7.1,.36],['tang',7,2.12,6.32,.32],['butterfly',6,2.27,-2.8,.32],
    ['clownfish',6,2.04,4.5,.35],['silver',22,1.48,-8.3,.36],['tang',6,2.69,-.8,.39],
    ['butterfly',5,1.85,6.1,.29],['silver',12,1.12,-4.2,.44],
    ['silver',12,.96,8.6,.35],['tang',2,1.37,8.3,.33],
    ['clownfish',2,1.12,9.4,.38],['butterfly',1,1.44,7.1,.41]
  ].map(([species,count,size,z,radius],j)=>({
    z,radius,school:Array.from({length:count},(_,i)=>{
      const model=add(animal(species),size*(.81+.19*sin(i*72.3)));
      model.body.visible=false;
      return {...model,dx:noise(i,j+1),dy:noise(i*3,j+5),dz:noise(i,j+32),
        lag:i*(4.9/count)+noise(i,j),bias:noise(i,7)>0?1:-1,rush:0,phase:i*2.45};
    })
  }));
  return function move(t,dt,frame,giants,visitors=[]){
    const {span,midway,offset,last,cursor,ground=-Infinity}=frame;
    const hunter=giants[2].body;
    const layers=[
      1.18+13*offset,-6.57+9*offset,-13.38+9.53*offset,
      (.16-midway)*19,(.58-midway)*18,(.87-midway)*14,
      (.5-last)*20-3.7,(.5-last)*19+4.88, -1.3,3,-3.7,5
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
        const b=a.body;
        b.visible=Math.abs(anchor)<19;
        if(!b.visible){a.anchor=undefined;continue;}
        const theta=p-a.lag*.073+.28*sin(t*.46-j+.13*a.lag);
        const spread=1+.28*sin(t*.69-j*6.8);
        const train=j%3===1?.42*sin(.74*t+a.lag*1.21):.74*cos(theta*3.3-.51*a.lag);
        let x=r*cos(theta)+a.dx*4.81*spread+.49*sin(1.33*t+i);
        let y=2.03*cos(2.17*theta+j+.62*a.dz)+2.07*a.dy*spread+.41*cos(1.33*t+i)+train;
        let near=z+(3.35+a.dz)*sin(theta)+1.46*a.dz;
        // The nearest fish dive with the reader. A winding double loop
        // keeps their noses moving past the pointer at different depths
        // instead of pinning every fish to one spot. — GPT-6.3 Astra
        const following=cursor&&j>=8;
        if(following){
          const silver=j===8;
          const angle=t*(silver?1.29+.07*a.dy:-.97+.05*a.dy)+
            (silver?2*PI*i/school.length:j*2.1+i*PI)+a.dz*.23;
          const orbit=(silver?2.42:3.86)+a.dx*.56+.33*sin(t*.71+a.lag);
          near=z+1.65*sin(angle)+a.dz*.74;
          const perspective=1-near/28;
          x=(cursor[0]+orbit*cos(angle))*perspective;
          y=(cursor[1]+orbit*.54*sin(angle*2)+a.dy*1.45)*perspective-anchor;
        }
        else if(cursor&&a.anchor!==undefined){
          // Schools farther back weave across the same bearing in wide,
          // staggered passes, keeping their own heights. — GPT-6.3 Astra
          const width=min(.19*span,7.4+radius*5);
          const lane=width*cos(theta*1.6)+a.dx*3.32*spread;
          x=(.85*cursor[0]+lane)*(1-near/28);
        }
        const pred=hunter.position;
        const alarm=hunter.visible?exp(-.034*((x-pred.x)**2+(y+anchor-pred.y)**2+.15*(near-pred.z)**2)):0;
        // Flight propagates from the closest fish to the tail of the
        // school even as the shark changes direction.
        const signal=i>0?school[i-1].rush:school.at(-1).rush;
        a.rush=max(alarm,signal*.86,a.rush*exp(-dt*2.64));
        const {bias,rush}=a;
        let apart=0,pass=0;
        for(let k=0;k<i;k++){
          const other=school[k].body.position;
          const d=(other.x-x)**2+.37*(other.z-near)**2+(other.y-y-anchor)**2;
          const clearance=following?1.34:3.9;
          if(d<clearance){
            apart+=tanh(2*(y+anchor-other.y))*.51*(clearance-d);
            pass+=tanh(2*(near-other.z))*.42*(clearance-d);
          }
        }
        for(const body of nearAnimals){
          if(following&&Math.abs(near-body.z)>3.5)continue;
          const perspective=(28-near)/(28-body.z);
          const dx=(x-perspective*body.x)/(body.sx*perspective);
          const dy=(y+anchor-perspective*body.y)/(body.sy*perspective);
          const d=dx*dx+dy*dy;
          if(d>=2.25)continue;
          const lateral=near-body.z;
          const relief=(1-d/2.25)**2;
          // Smooth steering at the middle of the body. Fish close in
          // depth also peel off laterally to avoid passing through it.
          apart+=relief*body.sy*perspective*tanh(3*dy+.47*bias);
          pass+=relief*2.8*tanh(1.3*lateral+.25*bias)*exp(-.053*lateral*lateral);
        }
        const aimX=x+.39*rush*sin(theta)*a.dx;
        const aimY=max(y+apart+2.34*bias*rush,ground+.54-anchor);
        const aimZ=near+1.78*rush*bias+pass;
        const kick=.5+.5*cos(t*2.17+a.lag);
        const cruise=(2.5+b.scale.x*.86+.57*a.dx)*(1+kick*.38)+rush*2.6;
        const pace=following?max(12,span*.46):cursor?cruise:max(9,span*.22);
        const speed=steer(a,dt,anchor,aimX,aimY,aimZ,atan2(3.35*cos(theta),r*sin(theta)),
          pace,6.5+1.4*a.dy,.13*sin(t*1.72+i));
        a.phase+=dt*(3.26+kick*2.13+min(11,1.18*speed/b.scale.x)+2.8*rush);
        a.swim(a.phase);
      }
    }
  };
}
