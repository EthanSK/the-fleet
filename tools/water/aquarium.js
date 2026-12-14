// The scrolling dive uses a second camera below the waterline. ocean.js starts it when the reader reaches the sea. — GPT-6.3 Astra
import {
  AdditiveBlending, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, FogExp2,
  HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, WebGLRenderer
} from 'three';
import { animal, hasFauna } from './fauna.js';
import { fromReef, hasGarden } from './garden.js';
import { canyon } from './canyon.js';
import { seabed } from './seabed.js';
import { shoals } from './shoals.js';
import { lens, paint } from './lens.js';
import { detail, pixelRatio } from './quality.js';

const {cos,sin,PI,exp}=Math;
const TAU=2*PI;

// Looking up through ripples: rays spread from moving patches of light.
// The sky above the reef dims as the reader descends past each school. — GPT-6.3 Astra
function shafts(scene){
  const uniforms={clock:{value:0},depth:{value:0},aspect:{value:1},polar:{value:0}};
  const light=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 v;
      void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader:`
      uniform float clock,depth,aspect,polar;
      varying vec2 v;
      float hash(vec2 p){
        vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float smoothNoise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      float clouds(vec2 p){
        float n=0.;
        for(int i=0;i<5;i++) {
          n+=smoothNoise(p)*exp2(-1.-float(i));
          p=mat2(1.63,1.25,-1.25,1.63)*p+4.;
        }
        return n;
      }
      void main(){
        float t=clock*.25;
        vec2 p=vec2((v.x-.65)*aspect,1.-v.y);
        float d=depth+p.y;
        float fall=exp(-1.37*d);
        float sun=exp(-abs(p.x)*2.14);
        float spread=.28+d*.47;
        float a=p.x/spread;
        float w=clouds(vec2(a*7.1+sin(t)*.41,t*.74));
        float n=clouds(vec2(a*19.-.51*t,t*.36));
        float beam=pow(.4*w+.6*n,3.5)*(2.5+sin(a*37.+t))*.8;
        float s=smoothNoise(vec2(p.x*17.,d*14.+t));
        float caustic=0.;
        vec2 q=vec2(4.*p.x,1.5)/(d+.068);
        q+=vec2(.42*t,-.65*t);
        for(int i=0;i<4;i++){
          q+=.43*sin(q.yx*1.5+t)+.14*cos(q.xy*3.-t);
          caustic+=.26*exp(-abs(sin(q.x*1.9)+cos(q.y*2.6))*(6.+4.*s));
        }
        vec3 rgb=mix(vec3(.005,.033,.081),vec3(.012,.24,.32),exp(-.47*d));
        rgb+=vec3(.005,.285,.312)*fall*(.5+sun);
        float shade=.56+.44*smoothstep(.28,.74,clouds(vec2(a*3.7+t*.73,t*.45+4.1)));
        rgb+=vec3(.29,.91,.87)*(.84*beam+.036*w)*exp(-d*1.28)*shade;
        rgb+=vec3(.61,.99,.88)*(.2+sun)*(caustic*1.45+.22)*exp(-d*5.);
        rgb+=vec3(.52,.82,.91)*exp(-length(p*vec2(.93,2.))*6.-depth*4.);
        rgb+=vec3(.008,.028,.07)*clouds(p*4.+vec2(t*.18,depth));
        rgb*=1.-.42*smoothstep(.25,1.52,abs(p.x));
        rgb=mix(rgb,rgb.bgr*vec3(.21,.79,1.)+vec3(.012,.024,.17),polar*.4);
        gl_FragColor=vec4(rgb,1.);
        ${paint}
      }`
  }));
  light.frustumCulled=false;light.renderOrder=-5;
  scene.add(light);
  return uniforms;
}

function plankton(scene){
  const a=[];
  for(let i=0;i<1860;i++)a.push(49*sin(i*3.88),22*cos(i*2.32),i*.887%32-16);
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(a,3));
  const uniforms={t:{value:0},size:{value:1},descent:{value:0}};
  const dots=new Points(g,new ShaderMaterial({
    transparent:true,depthWrite:false,blending:AdditiveBlending,uniforms,
    vertexShader:`
      uniform float t,size,descent; varying float light;
      void main(){
        vec3 p=position;
        float r=fract(p.x*31.);
        p.y=mod(p.y+descent+t*(.31+r*.75),34.)-17.;
        p.x+=.57*sin(p.y*.5+t*r)+.44*cos(p.z+.71*t);
        vec4 pos=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*pos;
        gl_PointSize=clamp((.027+r*r*r*.142)*size/-pos.z,1.,23.);
        light=.24+.15*sin(t*r*5.+p.y);
      }`,
    fragmentShader:`
      varying float light;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=length(q);
        float spark=exp(-220.*dot(q+vec2(.13,.19),q+vec2(.13,.19)));
        gl_FragColor=vec4(.52,.97,1.,light*(.53*exp(-7.*r)+.72*exp(-65.*abs(r-.404))+spark));
        ${paint}
      }`
  }));
  dots.frustumCulled=false;
  scene.add(dots);return uniforms;
}

// Free swimmers move in the same volume as slow, fixed reef shelves.
// Turning follows the tangent of each path. A shoal parts around the shark
// and the reader's pointer, then settles back into formation. — GPT-6.3 Astra
export function createAquarium(canvas,context,assets,refresh) {
  const renderer=new WebGLRenderer({canvas,context,alpha:true});
  const film=lens(renderer,true);
  const shelf=document.querySelector('.shelf');
  const deck=document.querySelector('[data-water]');
  const polarChoice=document.querySelector('[data-sea="northern-lights"]');
  const deepPolar=new URL(location.href).searchParams.get('sea')==='northern-lights';
  const camera=new PerspectiveCamera(46,1,.1,150),scene=new Scene();
  const ocean=canvas.closest('.deep'),gap=document.querySelector('.drift');
  const key=new DirectionalLight(0xfff6d8,3.1),blue=new DirectionalLight(0x33baff,2.92);
  key.position.set(-5,14,5);blue.position.set(8,12,-7);
  camera.position.set(0,0,28);
  scene.fog=new FogExp2(0x035369,.017);
  scene.add(key,blue,new HemisphereLight(0xcef7ff,0x1e5288,1.61));
  const rays=shafts(scene),flecks=plankton(scene);
  const below=new Map();
  function wet(material){
    if(below.has(material))return below.get(material);
    const submerged=material.clone();
    // Refracted sunlight sweeps across the seabed and animals in world space.
    submerged.onBeforeCompile=shader=>{
      shader.uniforms.tide=rays.clock;
      shader.vertexShader='varying vec3 reefPosition;\n'+shader.vertexShader
        .replace('#include <project_vertex>', '#include <project_vertex>\nreefPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 reefPosition; uniform float tide;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          vec2 st=reefPosition.xz*.86+reefPosition.y*vec2(-.29,.62);
          vec2 a=st+.61*sin(st.yx*1.38+tide*.43)+.21*sin(st*3.9-tide*.54);
          float caustic=exp(-9.*abs(sin(a.x*2.77)+cos(a.y*3.58)));
          float grain=fract(52.982*fract(dot(floor(st*96.),vec2(.06711,.00583))));
          float sediment=sin(st.x*13.+sin(st.y*11.))*sin(st.y*16.+sin(st.x*6.));
          float porous=sin(st.x*37.+cos(st.y*31.))*cos(st.y*43.-sin(st.x*24.));
          outgoingLight*=vec3(.69,.87,.93)*(.81+.14*grain+.12*sediment);
          outgoingLight*=1.-.24*max(0.,-normal.y)+.081*porous;
          outgoingLight+=vec3(.38,.79,.81)*caustic*.27*max(0.,normal.y+.29);
          outgoingLight+=vec3(.007,.082,.11)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
          #include <opaque_fragment>`);
    };
    below.set(material,submerged);
    return submerged;
  }
  const add=(model,k)=>{
    model.body.traverse(o=>{if(o.isMesh)o.material=wet(o.material);});
    scene.add(model.body);model.body.scale.setScalar(k);return model;
  };
  const debris=seabed(scene,assets,ocean,wet);
  const arch=i=>i===1||i===4||i===7||i===9;
  let giants=[],shoal,jellies=[],reefs=[],ledges;
  // The first arriving library opens the dive. Add the other group
  // on its first visible frame without resetting the clock. — GPT-6.3 Astra
  function populate(){
    if(!ledges&&hasGarden()){
      ledges=canyon(scene,rays);
      jellies=Array.from({length:11},(_,i)=>add(fromReef('Jelly'),.98+.8*(1+sin(i*7.79))));
      reefs=Array.from({length:10},(_,i)=>add(fromReef(arch(i)?'AtollB':'Atoll'),3.8+2.1*(.5+.5*sin(i*36))));
    }
    if(!shoal&&hasFauna()){
      giants=['humpback','humpback','shark','dolphin','dolphin','dolphin']
        .map((n,i)=>add(animal(n),[16.4,8.65,11.6,6.4,5.9,4.21][i]));
      shoal=shoals(add);
    }
  }
  let w,h,resize=true,prev=0,markerX=-1000,markerY=0,energy=0,offset=0,midway=0,last=0,top=0;
  const lod=detail('aquarium');
  let dirty=true;
  new ResizeObserver(()=>{resize=dirty=true;refresh();}).observe(canvas);
  new ResizeObserver(()=>{dirty=true;}).observe(ocean);
  window.addEventListener('scroll',()=>{dirty=true;},{passive:true});
  document.addEventListener('pointermove',e=>{
    markerX=e.clientX;markerY=e.clientY;energy=1;
  },{passive:true});
  return {draw(t,elapsed){
    const dt=Math.min(.1,t-prev);prev=t;
    if(lod.sample(resize?0:elapsed)||resize){
      w=canvas.clientWidth;h=canvas.clientHeight;
      if(!(w&&h))return;
      const r=pixelRatio(renderer,w,h,lod.tier);
      renderer.setSize(Math.round(w*r),Math.round(h*r),false);
      film.resize(lod.tier);
      camera.aspect=w/h;camera.updateProjectionMatrix();
      rays.aspect.value=camera.aspect;flecks.size.value=h*r;
      resize=false;dirty=true;
    }
    if(dirty){
      const bounds=canvas.getBoundingClientRect(),g=gap.getBoundingClientRect();
      offset=Math.max(0,bounds.top-ocean.getBoundingClientRect().top)/h;
      const end=shelf.getBoundingClientRect();
      top=bounds.top;
      film.depth(h,deck.getBoundingClientRect().bottom-top);
      midway=(g.top+.46*g.height-top)/h;
      last=end.height?(end.top+.53*end.height-top)/h:4;
      dirty=false;
    }
    energy*=exp(-dt*1.28);
    const polar=polarChoice.closest('.seas').hidden?deepPolar:polarChoice.getAttribute('aria-pressed')==='true';
    const depth=Math.min(4,offset);
    const span=23.78*camera.aspect;
    rays.clock.value=flecks.t.value=t;
    flecks.descent.value=offset*18;
    rays.depth.value=depth*.71;rays.polar.value=polar?1:0;
    scene.fog.color.setRGB(.001,.118,.168).multiplyScalar(1/(1+.99*depth));
    const cursor=[(markerX/w-.5)*span,(.5-(markerY-top)/h)*23.78];
    const frame={span,midway,offset,last,cursor,energy,depth,ice:rays.polar.value};
    if(!ledges||!shoal)populate();
    ledges?.(frame);
    const visitors=debris(t,frame);
    for(const [i,a] of giants.entries()){
      const whale=i<2,shark=i===2;
      const p=whale?2.25+t*.092+i*.44:shark?t*.168-.78:1.32+t*.253+i*.213;
      // The family cruises beneath the waterline and the calf follows its
      // mother down. The sea floor moves upwards during the descent.
      const y=whale?3.31-i*3.67+12.64*offset-2.15*cos(.16*t-i*.69):
        shark?(.47-midway)*19:(.085-midway)*19+1.38*sin(p*2.6)+(i-4)*1.86;
      const {body:b}=a;
      b.visible=Math.abs(y)<21;
      if(!b.visible)continue;
      const width=whale?.33:shark?.41:.36;
      const dist=whale?-8.43-i*2.9:shark?5.6:-6.1;
      const radial=width*span*(1-dist/28);
      const slope=shark?1.16:whale?.94:1.55;
      b.position.set(radial*sin(p),y+slope*sin(p*2.3+i*.6),dist+5*cos(p));
      b.rotation.set(.12*cos(2*p),Math.atan2(-5*sin(p),-radial*cos(p)),-.174*cos(2.3*p+i*.6),'YXZ');
      a.swim(t*(whale?1.76:shark?2.86:4.81)+i);
    }
    shoal?.(t,dt,frame,giants,visitors);
    const bottom=Math.min(1,Math.max(0,1.45-last));
    for(const [i,j] of jellies.entries()){
      const a=t*(.39+.05*sin(i))+i*37.6;
      const b=j.body;
      b.position.set(span*.41*sin(i*7.32+.41*sin(a*.25))+.8*sin(a),
        (t*(.56+.12*sin(i))+i*13.41+offset*19.38)%45-21+.27*sin(a*4),3+5*sin(i*.871));
      // The current splits around the wreck. The two streams pass
      // entirely in front of and behind the rigging, clear of its deck.
      const side=i%2?1:-1;
      const split=.5+.5*cos(i*1.58+.34*a);
      const lane=side*span*(.272+.171*split);
      b.position.x+=(lane-b.position.x)*bottom*.91;
      b.position.z+=((i%3?-15.4:10.85)-b.position.z)*bottom;
      b.scale.setScalar((.98+.8*(1+sin(i*7.79)))*(1-(i%3?.05:.38)*bottom));
      b.rotation.z=.25*cos(a);
      j.pose(t*(.61+.14*cos(i))+i);
    }
    for(const [i,r] of reefs.entries()){
      const side=i%2?1:-1,layer=Math.floor(i*.5);
      // Reefs rise past the camera with the page. Offset each ledge to
      // form a wall, and bury the two lowest shelves in the wreck's sand.
      const bed=layer===4;
      const y=bed?(.5-last)*23.78-(side<0?8.23:7.92):
        layer<2?-13.1-16.8*layer+offset*17.6:(.008-midway)*19-10.3*(layer-2);
      const b=r.body;
      const z=bed?(side<0?1.82:-14.5):-4+5*sin(i*7.19);
      const margin=bed?(side<0?.496:.471):arch(i)?.446:.535;
      const x=side*span*margin*(1-z/28);
      b.position.set(x+cos(i*1.82)*1.3,bed?y:y-1.77*sin(i),z);
      b.visible=y>-23&&y<37;
      b.rotation.set(.11*sin(i),arch(i)?.34*sin(i*3.6):i*2.36,side*(.12+.17*cos(i)));
      if(b.visible)r.pose(.49*t+i);
    }
    film.draw(scene,camera);
  }};
}
