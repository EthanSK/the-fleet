// wildlife.js finds the two water crossings of each jump. The sheets of
// spray form there and drift away from the animal. — GPT-6.3 Astra
import { DoubleSide, DynamicDrawUsage, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { paint } from './lens.js';

const {sin,cos,sqrt,exp,min,max,PI}=Math;
const spokes=64,bands=12;

// Solve against the moving sea. The previous impact followed the animal
// through the air in five identical rings. Some jumps, especially in a
// trough, never break water at all. Found and fixed by GPT-6.3 Astra.
export function crossings(arc,start,duration,flight,sink,water){
  function clearance(u){
    const y=arc.from+(arc.to-arc.from)*u+4*u*(1-u)*flight-sink;
    return y-water(arc.startX+arc.dx*u,arc.startZ+arc.dz*u,start+duration*u,7);
  }
  let peak=-Infinity,at=0;
  for(let i=1;i<24;i++){
    const y=clearance(i/24);
    if(y>peak){peak=y;at=i/24;}
  }
  if(peak<=0)return [];
  return [0,1].map(edge=>{
    let low=edge,high=at;
    for(let i=0;i<10;i++){
      const mid=(low+high)/2;
      if(clearance(mid)>0)high=mid;else low=mid;
    }
    return {age:duration*high,x:arc.startX+arc.dx*high,z:arc.startZ+arc.dz*high,entry:edge===1};
  });
}

// A torn, flaring sheet and a spreading patch of turbulence share one
// curved mesh. The lower section follows the slope beneath it. — GPT-6.3 Astra
function sheet(cells){
  const geometry=new PlaneGeometry(1,1,spokes,bands);
  geometry.attributes.position.setUsage(DynamicDrawUsage);
  const material=new ShaderMaterial({
    uniforms:{cells:{value:cells},phase:{value:0},shade:{value:0},age:{value:0},burst:{value:0}},
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying vec2 st;
      void main(){
        // PlaneGeometry numbers its rows from the top while each
        // sheet grows from the water. The frayed edge belongs at the lip.
        // Found and fixed by GPT-6.3 Astra.
        st=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float phase,shade,age,burst;
      uniform sampler2D cells;
      varying vec2 st;
      void main(){
        vec2 p=vec2(st.x+phase,st.y-.38*age);
        p.x+=.022*st.y*sin(50.*st.x+phase+age*4.)+.012*cos(19.*p.y+st.x*38.);
        vec4 a=texture2D(cells,p*vec2(1.,.22));
        vec4 b=texture2D(cells,p*vec2(2.,.63)+.029*a.rb);
        vec4 c=texture2D(cells,p*vec2(5.,.83)+.033*b.gb);
        float bubbles=.34*a.b+.42*b.b+.24*c.b;
        float filaments=.68*bubbles+.21*b.g+.16*c.g;
        float edge=st.y+1.23*(.52-bubbles);
        float veil=smoothstep(.0,.18,st.y)*(1.-smoothstep(.18,.98,edge));
        veil*=1.-smoothstep(.42,1.,st.y);
        float lace=smoothstep(.22,.62,filaments+.09-.21*st.y);
        float alpha=veil*(.11+.89*lace)*smoothstep(0.,.09,age)*(1.-smoothstep(.32,1.,age));
        vec3 bright=mix(vec3(.99,.93,.81),vec3(.55,.83,.98),shade);
        vec3 foam=mix(vec3(.21,.48,.51),bright,clamp(.11+filaments*1.29,0.,1.));
        if(burst>0.){
          // Break the tall sheets into illuminated spray instead of
          // stretching opaque triangles to the tips. — GPT-6.3 Astra
          float spray=texture2D(cells,vec2(p.x*4.,st.y-age*2.6)+.023*c.gb).b;
          float heat=exp(-age*9.)*(1.-st.y);
          foam=mix(foam,vec3(1.,.85,.63),.35-.26*shade)+vec3(1.,.43,.13)*heat;
          alpha*=smoothstep(.15,.55,spray*.44+filaments*.68-.21*st.y)*.68;
          alpha*=.46+.54*smoothstep(.14,.77,c.r+.55*b.g-.32*st.y);
        }
        gl_FragColor=vec4(foam,.83*alpha);
        ${paint}
      }`
  });
  const mesh=new Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=2;
  mesh.name='Breach foam';
  return mesh;
}

// One pool serves the whole pod. Heights are sampled on each radial
// strip. Individual crests have different launch speeds and fall back
// under gravity, leaving foam behind. — GPT-6.3 Astra
export function wash(group,cells){
  const pool=[];
  let used=0;
  function start(){
    for(let i=0;i<used;i++)pool[i].visible=false;
    used=0;
  }
  function impact(hit,t,age,seed,size,water,add,night,blast=false){
    const duration=blast?1.72:1.12+.42*sqrt(size);
    if(age<0||age>=duration)return;
    if(used===pool.length){
      const mesh=sheet(cells);
      group.add(mesh);
      pool.push(mesh);
    }
    const mesh=pool[used++],position=mesh.geometry.attributes.position;
    mesh.renderOrder=blast?4:2;
    mesh.visible=true;
    const units=mesh.material.uniforms;
    const ratio=age/duration;
    units.burst.value=blast?1:0;
    units.phase.value=seed;units.age.value=ratio;units.shade.value=night;
    const x=hit.x+age*(2.42+.21*size),z=hit.z+.47*age*sin(seed);
    const radius=size*(.65+2.14*(1-exp(-1.66*age)));
    // The core of an impact rises faster than the spreading lip. Give
    // both the same broken, foaming edge as a breaching whale. — GPT-6.3 Astra
    const speed=(hit.entry?4.36:3.61)*sqrt(size);
    for(let i=0;i<=spokes;i++){
      const a=i*2*PI/spokes,u=cos(a),v=sin(a);
      const rim=.97+.082*sin(3*a+seed)+.11*cos(7*a-seed);
      const dx=radius*rim*u,dz=radius*rim*v*.82;
      const ripple=.16*sin(3*a+seed)+.097*sin(7*a-seed)+.066*sin(11*a+2*seed);
      const curl=age*(.52+ripple);
      const lift=blast?size*max(0,age*((hit.entry?27:12)*(1.1+1.42*ripple)-19*age)):
        max(0,age*(speed*(1.1+ripple)-4.905*age));
      const base=water(x+.16*dx,z+.16*dz,t,6);
      const lip=water(x+dx,z+dz,t,6);
      for(let j=0;j<=bands;j++){
        const h=j/bands,spread=.16+.84*h;
        const k=blast&&hit.entry
          ?.29+spread*(.53+age)+.36*ripple*h+.48*h*h*h
          :spread+curl*h*h*.18;
        const foam=lift*h*(1.4-.52*h)+.17*sin(h*PI)+.18*ripple;
        position.setXYZ(j*(spokes+1)+i,x+dx*k,base+(lip-base)*h+foam+.045,z+dz*k);
      }
      if(i<spokes&&lift>.15){
        const phase=13.23*i+seed;
        const spread=.65+.42*curl+.17*sin(phase);
        add(x+dx*spread,lip+lift*(.65+.36*cos(phase)),z+dz*spread,
          size*(.017+.052*age),0,.16*(1-ratio),i+.75*seed);
      }
    }
    position.needsUpdate=true;
  }
  return {start,impact};
}
