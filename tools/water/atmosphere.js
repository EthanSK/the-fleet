// ocean.js collects steam, splashes and fire from ships and animals into one drawing pass. — GPT-6.3 Astra
import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from 'three';
import { paint } from './lens.js';
import { height } from './swell.js';

const {sin,cos,exp}=Math;
// Use one variable-size particle pass for steam, spindrift and incandescent
// debris. Points are in the world so the deck can pass in front of them. — GPT-6.3 Astra
export function atmosphere() {
  const count=12000;
  const g=new BufferGeometry();
  const pos=new Float32BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  const style=new Float32BufferAttribute(new Float32Array(count*4),4).setUsage(DynamicDrawUsage);
  g.setAttribute('position',pos);g.setAttribute('detail',style);
  const scale={value:1000};
  const mat=new ShaderMaterial({
    uniforms:{scale},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float scale;
      attribute vec4 detail;
      varying vec4 kind;
      varying vec3 streak;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(detail.x*scale/-view.z,1.,248.);
        // Project the wind-driven rain onto this camera. Each drop
        // used to split into five beads when seen close to the lens.
        // Found and fixed by GPT-6.3 Astra.
        if(detail.y< -1.5){
          vec3 speed=mat3(modelViewMatrix)*vec3(23.,-13.,-8.);
          vec2 axis=speed.xy+view.xy*speed.z/max(-view.z,.1);
          float span=max(.01,length(axis));
          gl_PointSize=clamp(gl_PointSize*span/27.6,2.,90.);
          streak=vec3(axis*vec2(1.,-1.)/span,gl_PointSize);
        }else streak=vec3(0.);
        kind=detail;
      }`,
    fragmentShader:`
      varying vec4 kind;
      varying vec3 streak;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        if(r>1.)discard;
        float type=kind.y,alpha=kind.z;
        vec3 color=vec3(1.,.95,.81);
        if(type< -1.5){
          float along=dot(p,streak.xy);
          float across=abs(dot(p,vec2(-streak.y,streak.x)))*streak.z*.5;
          float width=.66+min(.65,streak.z*.009);
          alpha*=(1.-smoothstep(.0,width,across))*(1.-smoothstep(.52,1.,abs(along)));
          alpha*=.7+.28*along;
          color=vec3(.83,.94,1.);
        }else if(type<-.5){
          color=vec3(.84,.95,1.);
          alpha*=1.-smoothstep(.12,1.,r);
        } else if(type<.5){
          color=mix(vec3(.68,.9,1.),vec3(1.,.92,.82),fract(kind.w));
          float veil=noise(p*3.9+kind.w)+.52*noise(p*11.8-kind.w)+.26*noise(p*25.+kind.w);
          float shred=r+.52*(veil-.89);
          alpha*=.93*(1.-smoothstep(.14,.96,shred))*(.39+.58*veil);
        } else {
          vec2 q=p*2.+kind.w;
          float n=.59*noise(q)+.29*noise(2.3*q)+.12*noise(6.7*q);
          float f=r+.59*(n-.54);
          alpha*=(1.-smoothstep(.15,1.,f))*(.47+.64*n);
          if(type<1.5){
            float light=clamp(.37-.36*p.y-.19*p.x+.86*(n-.48),0.,1.);
            color=mix(vec3(.21,.21,.22),vec3(1.,.86,.64),light);
          }else if(type<2.5) {
            color=mix(vec3(.077,.069,.082),vec3(.36,.234,.162),n);
          }else {
            float heat=type-3.-.26*f+.54*(n-.5);
            color=mix(vec3(.52,.091,.023),vec3(1.,.36,.023),smoothstep(.04,.5,heat));
            color=mix(color,vec3(1.,.97,.62),smoothstep(.42,.92,heat));
            color+=vec3(.2,.3,.54)*smoothstep(.9,1.15,heat);
          }
        }
        gl_FragColor=vec4(color,alpha);
        ${paint}
      }`
  });
  const mesh=new Points(g,mat);mesh.frustumCulled=false;mesh.renderOrder=3;
  let index=0,strength=1;
  function add(x,y,z,r,kind,a,seed) {
    if(!mesh.visible || index>=count || a<=0)return;
    pos.setXYZ(index,x,y,z);style.setXYZW(index++,r,kind,a*strength,seed);
  }
  function flush(pixels) {
    if(!mesh.visible)return;
    scale.value=pixels;
    g.setDrawRange(0,index);
    for(const attr of [style,pos]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,index*attr.itemSize);attr.needsUpdate=true;
    }
    index=0;
  }

  // Emit water at the intersection of hull and sea. The launch speed
  // follows bow impact. Gravity then pulls each plume back into the swell.
  let seed=30;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const spray=Array.from({length:4930},()=>({age:random(),life:0}));
  const anchor=new Vector3();
  function advance(t,ship,state) {
    const {tier,dt,impact,gust=0}=state;
    strength=state.cove.spray;
    ship.updateMatrixWorld();
    for(let i=0;i<[4930,3440,2190][tier];i++) {
      const p=spray[i],smoke=i<116, bow=i%4!==0;
      if(!p.life||p.age>p.life){
        const phase=p.life?0:p.age;
        p.life=smoke?1.78+random()*1.2:.44+random()*.94;
        p.age=p.life*phase;
        p.n=random();
        const side=i%7<3?-1:1;
        if(smoke) {
          anchor.set(i%2?3.28:5.58,10.31,0).applyMatrix4(ship.matrixWorld);
          p.x=anchor.x;p.y=anchor.y;p.z=anchor.z;
          p.dx=6+random()*4+gust*5;p.dy=2+random()*2.2;p.dz=random()*1.75-.68-4.9*gust;
          p.radius=.68+random()*.65;
        } else {
          const stern=i%16===0;
          const x=bow?-10.55+random()*3:stern?9.3+random()*3:.15+random()*3;
          p.x=x;p.z=side*(bow?.5+Math.sqrt(x+10.55):stern?1.65:3.92);
          p.y=height(p.x,p.z,t,6)+.15;
          const energy=bow?.5+impact*.67:stern?.5:.71;
          p.dx=(stern?7:1.5)+random()*7.9;
          p.dy=(1.35+random()**1.7*7.25)*energy;
          p.dz=side*(1.2+random()*4.61)*energy;
          p.radius=.018+random()**3*.138;
        }
      }
      const a=p.age,u=a/p.life;
      if(smoke) {
        add(p.x+p.dx*a*(1-exp(-2*a)),p.y+1.3*(1-exp(-4*a))+p.dy*a,
          p.z+p.dz*a,p.radius*(1+4*Math.sqrt(u)),1,(1-u)**1.67*.83,p.n*90+u);
      } else {
        const y=p.y+p.dy*a-6.3*a*a;
        if(y>-13) add(p.x+p.dx*a+3*a*a,y,p.z+p.dz*a,p.radius*(1+.9*u),
          0,(1-u)**1.54,p.n);
        if((i%9===0||bow&&i%13===0)&&y> -12)add(p.x+p.dx*a+4*a*a,y-.17,p.z+p.dz*a,
          .69+1.62*u,0,(1-u)**2*.38,p.n*90+u);
      }
      p.age+=dt;
    }
    if(!state.polar&&gust>.17)for(let i=0;i<[450,320,180][tier];i++){
      const x=(i*29.19+t*23)%87-42;
      const y=29-(i*18.46+t*13)%34;
      const z=43-((i*14.75+t*8)%86);
      add(x,y,z,.47+.21*sin(3.17*i),-2,(gust-.17)*.47,i);
    }
    // Snow is carried down the fjord by the wind, past the camera.
    if(state.polar)for(let j=0;j<1450;j++){
      const x=(j*31.293+t*9)%120-57;
      const y=39-(j*13.733+t*(3.21+sin(j)))%46;
      const z=(j*87.219)%124-62+sin(j+t);
      add(x,y,z,.044+(j%6)*.012,-1,.38+.21*cos(j+t*.76),j);
    }
    // Wind peels spray off the peaks facing the camera.
    for(let j=0;j<96;j++) {
      const x=j%12*6.5-38+(t*3.5)%6.5,z=(j%8-5)*6+cos(j)*4;
      const y=height(x,z,t,6);
      if(y<4.55)continue;
      for(let k=0;k<17;k++){
        const a=(t*1.6+k*.433)%1;
        add(x+a*3.2+sin(k),y+sin(a*3.14)*(y-1)*.54,z+1.3*cos(9*k),(.038+.074*a)*(k%3?1.:14.),0,
          Math.min(.59,(y-4.55)*.16)*(1-a)*(k%3?1:.42),k*.92+a);
      }
    }
  }
  return {mesh,add,advance,flush};
}
