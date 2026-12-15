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
import { cruise, divePointer, driftJelly } from './swimming.js';
import { contact, meniscus, waterglass } from './cutaway.js';
import { lens, paint } from './lens.js';
import { detail, pixelRatio } from './quality.js';

const {cos,sin,PI}=Math;

// Looking up through ripples: rays spread from moving patches of light.
// The sky above the reef dims as the reader descends past each school. — GPT-6.3 Astra
function shafts(scene){
  const uniforms={clock:{value:0},depth:{value:0},aspect:{value:1},polar:{value:0},
    glass:{value:waterglass},contact:{value:contact},viewport:{value:1}};
  const light=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 v;
      void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader:`
      uniform float clock,depth,aspect,polar,viewport;
      ${meniscus}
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
        // The light ceiling follows the moving contact on the aquarium
        // glass. Its small waves converge away from the camera.
        float edge=0.;
        if(glass.z>1. && glass.w<1.){
          edge=max(0.,1.-glass.w-profile(v.x)*glass.z/viewport);
        }
        float water=max(0.,p.y-edge);
        float d=depth+p.y;
        float sun=exp(-abs(p.x+.037*sin(.71*t))*2.4);
        float a=(p.x+.09*d)/(.38+d*.61);
        float w=clouds(vec2(a*4.8+sin(t)*.61,t*.74));
        float n=clouds(vec2(a*17.-.61*t,t*.36));
        float beam=pow(.51*w+.49*n,4.4)*2.9;
        float cloud=clouds(vec2(a*2.+t*.42,d*.6+4.3));
        float shade=.31+.69*smoothstep(.24,.72,cloud);
        vec3 rgb=mix(vec3(.003,.018,.054),vec3(.01,.245,.333),exp(-.67*d));
        rgb+=vec3(.009,.29,.315)*exp(-1.7*d)*(.36+sun);
        rgb+=vec3(.52,.91,.86)*(beam+.049*w)*exp(-d*1.03)*shade;
        float cap=depth+mix(water,p.y*.67,.57);
        if(cap<.49){
          vec2 q=vec2(p.x*2.39,.78)/(.084+cap);
          q.y+=.71*clouds(q*1.54+vec2(-t,.72*t));
          float fold=clouds(q*vec2(2.8,4.1)+vec2(-t,t));
          float chop=clouds(q*vec2(6.72,10.7)+vec2(1.3*t,-1.6*t)+fold*4.1);
          float opening=smoothstep(.43,.69,.42*fold+.58*chop);
          float flash=pow(opening,5.);
          float veil=1.-smoothstep(.02,.34,cap);
          rgb*=1.+(fold-.54)*veil*.82;
          rgb+=vec3(.59,.85,.82)*(.16+sun)*(.29*opening+.37*flash+.12)*veil;
        }
        rgb+=vec3(.43,.58,.6)*sun*exp(-4.*(depth+water))*shade;
        rgb+=vec3(.012,.047,.059)*clouds(p*4.+vec2(t*.18,depth));
        rgb*=1.-.48*smoothstep(.21,1.47,abs(p.x));
        rgb=mix(rgb,rgb.bgr*vec3(.21,.79,1.)+vec3(.012,.024,.17),polar*.4);
        gl_FragColor=vec4(rgb,1.);
        ${paint}
      }`
  }));
  light.frustumCulled=false;light.renderOrder=1000;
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
// while curious fish circle the reader’s pointer. — GPT-6.3 Astra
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
          vec2 st=reefPosition.xz*1.67+reefPosition.y*vec2(-.43,.89);
          vec2 a=st+.52*sin(st.yx*1.19+tide*.43)+.15*sin(st*3.9-tide*.54);
          float ridge=sin(a.x*2.77)+cos(a.y*3.58);
          float caustic=exp(-6.*abs(ridge))/(1.+fwidth(ridge)*3.);
          float grain=fract(52.982*fract(dot(floor(st*63.),vec2(.06711,.00583))));
          float light=.74+.19*sin(st.x*.41+tide*.83+sin(st.y*.57))+.07*grain;
          float above=max(0.,normal.y);
          float rim=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
          float range=smoothstep(11.,56.,length(vViewPosition));
          outgoingLight*=mix(vec3(.83,.96,.97),vec3(.31,.72,.89),range)*light;
          outgoingLight*=1.-.27*max(0.,-normal.y);
          outgoingLight+=vec3(.55,.82,.81)*caustic*.22*above*above;
          outgoingLight+=vec3(.02,.12,.146)*rim*(.43+above);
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
  let w,h,bounds,resize=true,prev=0,offset=0,midway=0,last=0;
  const pointer=divePointer(document,window),focus={};
  const lod=detail('aquarium');
  let dirty=true;
  new ResizeObserver(()=>{resize=dirty=true;refresh();}).observe(canvas);
  new ResizeObserver(()=>{dirty=true;}).observe(ocean);
  window.addEventListener('scroll',()=>{dirty=true;},{passive:true});
  return {draw(t,elapsed){
    const dt=Math.min(.1,t-prev);prev=t;
    if(lod.sample(resize?0:elapsed)||resize){
      w=canvas.clientWidth;h=canvas.clientHeight;
      if(!(w&&h))return;
      const r=pixelRatio(renderer,w,h,lod.tier);
      renderer.setSize(Math.round(w*r),Math.round(h*r),false);
      film.resize(lod.tier);
      camera.aspect=w/h;camera.updateProjectionMatrix();
      rays.viewport.value=h;rays.aspect.value=camera.aspect;flecks.size.value=h*r;
      resize=false;dirty=true;
    }
    if(dirty){
      bounds=canvas.getBoundingClientRect();
      const {top}=bounds,g=gap.getBoundingClientRect();
      offset=Math.max(0,bounds.top-ocean.getBoundingClientRect().top)/h;
      const end=shelf.getBoundingClientRect();
      film.depth(h,deck.getBoundingClientRect().bottom-top);
      midway=(g.top+.46*g.height-top)/h;
      last=end.height?(end.top+.53*end.height-top)/h:4;
      dirty=false;
    }
    const polar=polarChoice.closest('.seas').hidden?deepPolar:polarChoice.getAttribute('aria-pressed')==='true';
    const depth=Math.min(4,offset);
    const height=2*camera.position.z*Math.tan(camera.fov*PI/360);
    const span=height*camera.aspect;
    rays.clock.value=flecks.t.value=t;
    flecks.descent.value=offset*18;
    rays.depth.value=depth*.71;rays.polar.value=polar?1:0;
    scene.fog.color.setRGB(.001,.083,.122).multiplyScalar(1/(1+.99*depth));
    const cursor=pointer(bounds,height);
    focus.moved=cursor&&(cursor[0]!==focus.cursor?.[0]||cursor[1]!==focus.cursor?.[1]);
    focus.cursor=cursor;
    if(!cursor)focus.animal=null;
    const frame={span,midway,offset,last,cursor,focus,dt,depth,ice:rays.polar.value};
    if(!ledges||!shoal)populate();
    ledges?.(frame);
    const visitors=debris(t,frame);
    for(const [i,a] of giants.entries()){
      const whale=i<2,shark=i===2;
      const p=whale?2.25+t*.092+i*.44:shark?t*.168-.78:1.32+t*.253+i*.213+.11*sin(t*.42+i);
      // The family cruises beneath the waterline and the calf follows its
      // mother down. The sea floor moves upwards during the descent.
      const anchor=whale?3.31-i*3.67+12.64*offset:
        shark?(.47-midway)*19:(.085-midway)*19+(i-4)*1.86;
      const {body:b}=a;
      b.visible=Math.abs(anchor)<21;
      const width=whale?.33:shark?.41:.36;
      const dist=whale?-8.43-i*2.9:shark?5.6:-6.1+(i-4)*1.73;
      const radial=width*span*(1-dist/28);
      const slope=shark?1.16:whale?.94:1.55;
      const y=slope*sin(p*2.3+i*.6)+(whale?-2.15*cos(.16*t-i*.69):shark?0:1.38*sin(p*2.6));
      // A strong fluke beat lifts a mammal's body into a glide. The
      // shark drives laterally and holds a steadier depth. — GPT-6.3 Astra
      const phase=a.phase??i*1.47;
      const beat=sin(phase),lift=shark?0:(whale?.29:.22)*beat;
      const side=shark?.23*beat:0;
      const pace=whale?4.37-i*.41:shark?5.21:7.82-.43*(i-3);
      const speed=cruise(a,frame,anchor,radial*sin(p),y+lift,dist+5*cos(p)+side,
        Math.atan2(-5*sin(p),-radial*cos(p)),.12*cos(2*p)+.063*beat,p*3.7,pace);
      if(b.visible){
        const thrust=.78+.22*sin(p*4.1+i*.9);
        a.phase=phase+dt*((whale?1.24:shark?1.65:2.41)+thrust*speed*(whale?.37:shark?.46:.58));
        a.swim(a.phase);
      }
    }
    shoal?.(t,dt,frame,giants,visitors);
    const bottom=Math.min(1,Math.max(0,1.45-last));
    for(const [i,j] of jellies.entries())driftJelly(j,i,t,frame,bottom);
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
