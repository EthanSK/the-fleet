// aquarium.js calls this to stage the deeper encounters at the reef and the wreck as their models arrive. — GPT-6.3 Astra
import { Group, Mesh, PlaneGeometry, PointLight, ShaderMaterial } from 'three';
import { animated } from './garden.js';
import { cruise } from './swimming.js';
import { paint } from './lens.js';

// Low ripples in the silt extend to the dim blue floor. The far side
// disappears into water instead of leaving a horizon seam. — GPT-6.3 Astra
function sand(){
  const geometry=new PlaneGeometry(3.8,2.4,171,112);
  geometry.rotateX(-Math.PI/2);
  return new Mesh(geometry,new ShaderMaterial({
    transparent:true,
    uniforms:{clock:{value:0},ice:{value:0},reach:{value:0}},
    vertexShader:`
      uniform float reach;
      varying vec3 local;
      varying float crest;
      void main(){
        vec3 p=position;
        p.z+=smoothstep(.31,1.2,p.z)*reach;
        float a=p.x*12.+sin(7.*p.z+9.*p.x);
        p.y+=.014*cos(a)+.019*sin(p.z*19.+p.x*4.);
        crest=sin(228.*p.z+sin(p.x*33.)+sin(89.*p.z+a)+p.x*104.);
        p.y+=.002*crest;
        local=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 local;
      varying float crest;
      uniform float clock,ice;
      void main(){
        vec2 uv=local.xz;
        vec2 u=uv*21.;
        u+=.53*sin(u.yx*2.+clock*.36)+.41*sin(u.xy*2.7-clock*.21);
        float caustic=exp(-8.*abs(sin(u.x*2.8)+sin(u.y*2.22)));
        float grit=fract(52.982*fract(dot(floor(uv*2450.),vec2(.06711,.00583))));
        float pale=.5+.5*cos(uv.x*17.+uv.y*9.);
        vec3 tint=mix(vec3(.175,.26,.31),vec3(.63,.63,.54),pale*.43+.23);
        tint*=.68+.21*grit+.16*crest;
        tint+=vec3(.11,.28,.33)*.56*caustic;
        tint+=vec3(.62,.31,.08)*.32*exp(-9.*length(uv-vec2(.38,.16)));
        // The keel follows the yaw of the wreck. Give both the buried timber
        // and the scorched sand beyond it a diffuse contact shadow.
        vec2 keel=vec2(dot(uv,vec2(.986,.169)),dot(uv,vec2(-.169,.986)));
        float shade=length(keel*vec2(1.84,4.62));
        float penumbra=length((keel+vec2(-.04,.03))*vec2(1.54,3.53));
        tint*=1.-.71*(1.-smoothstep(.51,1.07,shade));
        tint*=1.-.48*(1.-smoothstep(.44,1.35,penumbra));
        float stern=length((keel-vec2(.357,.112))/vec2(.193,.069));
        float anchor=length((keel-vec2(-.416,.124))/vec2(.060,.034));
        tint*=1.-.37*(1.-smoothstep(.07,1.31,min(stern,anchor)));
        tint*=1.-smoothstep(.0,.72,abs(uv.x))*.52;
        tint*=mix(vec3(1.),vec3(.49,1.,1.46),ice);
        float haze=1.-smoothstep(-.71,-.04,uv.y);
        gl_FragColor=vec4(mix(tint,vec3(.006,.068,.126),haze),smoothstep(-1.15,-.61,uv.y));
        ${paint}
      }`
  }));
}

export function seabed(scene,assets,ocean,wet){
  let wreck,coral,manta,turtle,hatchling,octopus;
  const site=new Group();
  const pelagic=[];
  const lantern=new PointLight(0xffaf5c,32,10,1.55);
  scene.add(site,lantern);
  site.visible=lantern.visible=false;
  function install(asset,name,owner=scene){
    const model=animated(asset,name);
    model.body.traverse(o=>{if(o.isMesh)o.material=wet(o.material);});
    owner.add(model.body);
    return model;
  }
  assets.wreck.then(asset=>{
    if(!asset)return;
    wreck=install(asset,'Wreck',site);
    wreck.body.rotation.set(.098,-.17,.024,'YXZ');
    coral=sand();
    site.add(coral);
    ocean.classList.add('sunken');
  });
  assets.pelagic.then(asset=>{
    if(!asset)return;
    manta=install(asset,'Manta');
    turtle=install(asset,'Turtle');
    hatchling=install(asset,'Turtle');
    pelagic.push(manta,turtle,hatchling);
    octopus=install(asset,'Octopus');
    pelagic.push(octopus);
  });
  const {sin,cos,min,max,atan2}=Math;
  function drift(animal,size,p,anchor,lift,span,z,t,bank,frame){
    if(!animal)return;
    const b=animal.body;
    b.visible=Math.abs(anchor)<16;
    const r=.38*span*(1-z/28);
    b.scale.setScalar(min(size,span*.44));
    const pace=size>5?4.35:size>3?2.73:3.17;
    const speed=cruise(animal,frame,anchor,r*sin(p),lift+1.27*sin(p*2.1),z+4.17*cos(p),
      atan2(-4.17*sin(p),-r*cos(p)),bank+.26*cos(p*2.7),p*3.1,pace);
    if(b.visible){
      const stroke=.54+.62*speed/pace+.19*cos(2.3*p);
      animal.phase=(animal.phase??t)+(frame.dt??0)*stroke;
      animal.pose(animal.phase);
    }
  }
  return function advance(t,frame){
    const {span,midway,last,ice,cursor,dt=0}=frame;
    const floor=(.5-last)*23.78;
    // Scaling the ship to fit a tall window exposed the bottom of the
    // sand and let the octopus swim under it. Keep the floor below the
    // animals and run its near edge out to the eye on every screen.
    // Found and fixed by GPT-6.3 Astra.
    const scale=min(30.1,span*.81);
    const ground=floor-max(5.5,scale*.22);
    frame.ground=wreck?ground:-Infinity;
    // The manta banks under the light, out of phase with each of its
    // wing strokes. The small turtle swims round the half-buried deck.
    drift(manta,13.3,t*.158+.31*sin(t*.19)+1.46,(.846-midway)*18,1.61*sin(.27*t),span,-4.8,t*.86,.59,frame);
    drift(turtle,3.9,.22*t+3.3,(.32-midway)*18,1.85*sin(.36*t),span,5.85,t*1.26,.3,frame);
    drift(hatchling,2.37,t*.257+sin(.33*t)*.24+2.73,floor+2.61,0,span*.85,10.18,t*1.83+.7,.28,frame);
    if(octopus){
      // Come out of the broken hold, climb and pulse the mantle, then
      // keep clear of the hatchling while investigating the pointer.
      const b=octopus.body;
      b.visible=Math.abs(floor)<17;
      if(b.visible){
        const wake=.5-.5*cos(.32*t+.63);
        const glide=.5-.5*cos(t*.557);
        const size=min(span*.19,5.62);
        const patrol=min(span*.23,9.34)*sin(.257*t-1.19);
        const y=floor-3.36+.91*sin(t*.42)+2.71*wake;
        const z=7.92+1.54*glide+.63*sin(t*.392);
        const bearing=cursor?(1-z/28)*cursor[0]:patrol;
        const destination=cursor?.82*bearing+.23*patrol:patrol;
        octopus.x??=patrol;
        const reach=1.38+.78*glide;
        const velocity=reach*Math.tanh((destination-octopus.x)*.7);
        const ease=1-Math.exp(-dt*3.2);
        octopus.vx=(octopus.vx??0)+(velocity-(octopus.vx??0))*ease;
        octopus.x+=dt*octopus.vx;
        const dy=cursor?(1-z/28)*cursor[1]-y:0;
        const near=Math.exp(-.033*((bearing-octopus.x)**2+dy*dy));
        octopus.y=(octopus.y??0)+(dy*near-(octopus.y??0))*ease;
        const fold=Math.exp(-.06*(octopus.x-hatchling.body.position.x)**2);
        b.position.set(octopus.x,max(ground+.26*size,y-.44*fold+.43*octopus.y),z+.32*octopus.y);
        b.scale.setScalar(size);
        b.rotation.set(-.162+.14*sin(t*.517),.44*cos(t*.257-1.19)+.17*sin(t*.58),
          .18*sin(.617*t)-.12*octopus.vx,'YXZ');
        octopus.pose(t*.668+.094*sin(t*.86));
      }
    }
    if(!wreck)return pelagic;
    site.position.set(.15,ground,-.7);
    site.scale.setScalar(scale);
    site.visible=lantern.visible=floor>-27&&floor<19;
    if(!site.visible)return pelagic;
    wreck.pose(t*.72);
    coral.position.y=.003;
    coral.material.uniforms.reach.value=max(0,28/scale-1.2);
    coral.material.uniforms.clock.value=t;
    coral.material.uniforms.ice.value=ice;
    lantern.position.set(.33,.205,.221).multiplyScalar(scale).add(site.position);
    lantern.intensity=(23+2.3*cos(3.15*t)+.86*sin(t*8.2))*max(.16,scale/31)**2;
    return pelagic;
  };
}
