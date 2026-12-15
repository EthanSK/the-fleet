// rivals.js gives each damaged hull a rolling volume of fire and smoke.
// The rising column, its shadows and the ember trails turn with the scene. — GPT-6.3 Astra
import {
  AdditiveBlending, Data3DTexture, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter,
  MathUtils, Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial, SphereGeometry, Vector3
} from 'three';
import { blastSeconds, smokeSeconds } from './encounter.js';

// The channels contain independent scalar fields for shading and
// turbulent motion. All five rivals use the same small volume. — GPT-6.3 Astra
function eddies(){
  const n=48;
  const bytes=new Uint8Array(n*n*n*4);
  let state=4557;
  for(let i=0;i<bytes.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    bytes[i]=state>>>24;
  }
  const field=new Data3DTexture(bytes,n,n,n);
  field.wrapS=field.wrapT=field.wrapR=RepeatWrapping;
  field.minFilter=field.magFilter=LinearFilter;
  field.needsUpdate=true;
  return field;
}

// Trace a short ray through the cloud. Ash occludes the brighter
// interior as the fire rolls upward and cools from the edges inwards.
// The depth of the first lit layer keeps the flash behind waves. — GPT-6.3 Astra
const volume=`
  uniform highp sampler3D field;
  uniform vec3 centre,axes;
  uniform float age,offset,opacity;
  uniform mat4 projectionMatrix;
  uniform int steps;
  varying vec3 surface;
  vec4 billow(vec3 p){
    return texture(field,p*(1./48.))-.5;
  }
  void main(){
    vec3 ray=normalize((surface-cameraPosition)/axes);
    vec3 start=(surface-centre)/axes;
    float nearSide=-dot(start,ray);
    float reach=sqrt(max(nearSide*nearSide+1.-dot(start,start),0.));
    if(reach<.01)discard;
    float stride=2.*reach/float(steps);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 point=start+(nearSide-reach+stride*jitter)*ray;
    float visibility=1.;
    vec3 radiance=vec3(0.),hit=start;
    float cooling=smoothstep(.07,1.72,age);
    float blink=exp(-age*11.);
    float drift=age*.71;
    // Fade the entire column as it thins. Several clouds on the same
    // deck would otherwise stay opaque until their last few frames.
    float envelope=.42+.58*opacity;
    for(int i=0;i<steps;i++,point+=stride*ray){
      vec3 p=point;
      p.x-=.16*p.y;
      float r=length(p);
      if(r>.99)continue;
      vec3 q=vec3(p.x,p.y-drift,p.z)*vec3(3.71,4.8,3.65)+offset;
      // Roll the cap back upon itself. Ash is carried away faster
      // at the top, where it also catches a little more skylight.
      vec4 d=billow(q*.74+vec3(0.,age*.51,0.));
      q+=d.xyz*1.54;
      q.y+=.96*dot(p.xz,p.xz);
      vec4 a=billow(q);
      vec4 b=billow(q*2.16+.91*a.xyz-vec3(0.,age,0.));
      vec4 c=billow(q*4.47+1.16*b.yzw);
      vec4 e=billow(q*9.3+1.65*c.xyz);
      vec4 curls=a*.46+b*.28+c*.18+e*.126+billow(q*19.7)*.074;
      float density=.62-r+1.62*curls.r+.67*curls.b+.16*max(0.,p.y);
      density=smoothstep(-.075,.162,density)*(1.-smoothstep(.77,.98,r));
      if(density<.001)continue;
      float absorb=1.-exp(-stride*envelope*(7.8+5.5*cooling)*density);
      if(visibility>.94)hit=point;
      float charred=1.-smoothstep(.37,.93,age);
      float fire=.95-.99*r-cooling*.77+blink*.34
        -.37*p.y-.49*curls.r+1.7*curls.g+.81*curls.a;
      float light=clamp(.39+.39*p.y+.18*p.z-.57*curls.r+curls.b,0.,1.);
      vec3 ash=mix(vec3(.009,.006,.007),vec3(.171,.158,.147),light*light);
      ash+=vec3(.17,.044,.003)*charred*(1.-light);
      vec3 flame=vec3(1.91,.057,.003)*smoothstep(.06,.34,fire);
      flame+=vec3(2.26,.69,.025)*smoothstep(.42,.84,fire);
      flame+=vec3(2.83,2.02,.87)*smoothstep(.66,1.17,fire);
      flame*=1.-smoothstep(.89,1.85,age);
      radiance+=visibility*absorb*(ash+flame);
      visibility*=1.-absorb;
      if(visibility<.025)break;
    }
    if(visibility>.994)discard;
    vec4 clip=projectionMatrix*viewMatrix*vec4(centre+hit*axes,1.);
    gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);
    gl_FragColor=vec4(radiance/(1.-visibility),opacity*(1.-visibility));
    #include <colorspace_fragment>
  }`;

// Embers leave tapered trails. The two edges of each ribbon
// follow the projected curve, including when the camera turns. — GPT-6.3 Astra
function embers(){
  const strip=new PlaneGeometry(1,1,10,1);
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute('position',strip.getAttribute('position'));
  geometry.setAttribute('uv',strip.getAttribute('uv'));
  geometry.setIndex(strip.index);
  const count=93,flight=new Float32Array(4*count);
  for(let i=0;i<count;i++){
    const angle=i*2.39996;
    const speed=6+(i*43%31)*.77;
    flight.set([speed*Math.sin(angle),7+speed*Math.abs(Math.cos(i*17)),
      speed*Math.cos(angle),i/count],i*4);
  }
  geometry.setAttribute('flight',new InstancedBufferAttribute(flight,4));
  geometry.instanceCount=count;
  return geometry;
}

const trails=`
  attribute vec4 flight;
  uniform float age,offset;
  varying vec2 local;
  varying float heat;
  void main(){
    float seed=flight.w;
    float t=max(0.,age-.15*seed-(1.-uv.x)*(.075+.22*seed));
    float drag=(1.-exp(-1.35*t))/1.35;
    vec3 p=flight.xyz*drag;
    p.y-=11.8*t*t;
    p.x+=3.*t*t;
    vec4 view=modelViewMatrix*vec4(p,1.);
    vec3 v=mat3(modelViewMatrix)*(flight.xyz*exp(-1.35*t)+vec3(6.*t,-23.6*t,0.));
    vec2 projected=v.xy+view.xy*v.z/max(.1,-view.z);
    vec2 tangent=projected/max(length(projected),.0001);
    float width=(.075+.124*seed)*(.23+.77*uv.x);
    view.xy+=vec2(-tangent.y,tangent.x)*position.y*width;
    gl_Position=projectionMatrix*view;
    local=vec2(uv.x,uv.y*2.-1.);
    heat=(1.-smoothstep(.24+.28*seed,.58+.69*seed,age))*smoothstep(-3.,1.,p.y);
  }`;

// Keep overlapping blasts independent. The same noise, geometry and
// material programs serve every impact, including open water. — GPT-6.3 Astra
export function firelight(group){
  const field=eddies(),cloud=new SphereGeometry(1,22,16),sparks=embers();
  const pool=[];
  let used=0;
  function next(){
    if(used===pool.length)pool.push(create());
    return pool[used++];
  }
  function create(){
    const u={field:{value:field},age:{value:0},offset:{value:0},opacity:{value:1},
      steps:{value:32},centre:{value:new Vector3()},axes:{value:new Vector3()}};
    const fire=new Mesh(cloud,new ShaderMaterial({
      uniforms:u,transparent:true,depthWrite:false,
      vertexShader:`
        varying vec3 surface;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          surface=p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:volume
    }));
    const spray=new Mesh(sparks,new ShaderMaterial({
      uniforms:u,transparent:true,depthWrite:false,blending:AdditiveBlending,
      vertexShader:trails,
      fragmentShader:`
        varying vec2 local;
        varying float heat;
        void main(){
          float intensity=heat*local.x*(1.-smoothstep(.16,1.,abs(local.y)));
          vec3 c=mix(vec3(.74,.045,.004),vec3(4.8,1.6,.24),local.x*heat);
          gl_FragColor=vec4(c,intensity);
          #include <colorspace_fragment>
        }`
    }));
    fire.renderOrder=2;
    spray.renderOrder=5;
    spray.frustumCulled=false;
    group.add(fire,spray);
    return {
      hide(){fire.visible=spray.visible=false;},
      show(x,y,z,k,age,phase,tier,smoke=false){
        fire.visible=true;
        spray.visible=!smoke&&age<1.27;
        if(smoke){
          // Lower, cooler smoke peels away from the rising flash. Wind
          // stretches it downwind as it loses density. — GPT-6.3 Astra
          const drift=age/smokeSeconds;
          const r=k*(4.6+8*drift);
          fire.position.set(x+k*(2+32*drift),y+k*(4+19*drift),z);
          fire.scale.set(r*(1+drift),r*.94,r);
          u.opacity.value=.83*MathUtils.smoothstep(age,.6,1.8)*(1-MathUtils.smoothstep(drift,.3,1));
          age=1.86+age*.43;
        }else{
          const radius=k*(2+8.4*(1-Math.exp(-10*age))+1.6*age);
          fire.position.set(x+k*3*age*age,y+k*(2.3+age*6.2),z);
          fire.scale.set(radius,radius*(.86+.51*age),radius);
          u.opacity.value=1-MathUtils.smoothstep(age,.54,blastSeconds);
        }
        spray.position.set(x,y,z);spray.scale.setScalar(k);
        spray.rotation.y=phase*3.57;
        u.age.value=age;
        u.offset.value=phase*13.71;
        u.centre.value.copy(fire.position);
        u.axes.value.copy(fire.scale);
        u.steps.value=[36,28,20][tier]??36;
      }
    };
  }
  return {
    start(){
      for(let i=0;i<used;i++)pool[i].hide();
      used=0;
    },
    show(x,y,z,k,age,phase,tier){
      if(age<blastSeconds)next().show(x,y,z,k,age,phase,tier);
    },
    smoke({x,y,z,scale,age,seed},tier){
      if(age>.6&&age<smokeSeconds)next().show(x,y,z,scale,age,seed+.83,tier,true);
    }
  };
}
