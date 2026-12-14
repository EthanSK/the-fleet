// Both cameras use the sea that actually touches the aquarium glass.
// ocean.js samples it after camera motion, before lens.js draws the lip. — GPT-6.3 Astra
import {
  DataTexture, FramebufferTexture, LinearFilter, Mesh, NoBlending, PlaneGeometry,
  RedFormat, ShaderMaterial, Vector2, Vector3, Vector4
} from 'three';

export const waterglass=new Vector4();
const columns=192;
export const contact=new DataTexture(new Uint8Array(columns),columns,1,RedFormat);
contact.magFilter=contact.minFilter=LinearFilter;
contact.needsUpdate=true;

// Intersect a vertical pane in front of the camera with the same moving
// water used for buoyancy. Compress high crests into the overlap so the
// two canvas edges are never exposed. — GPT-6.3 Astra
const forward=new Vector3();
export function shoreline(bytes,camera,surface,t,f){
  camera.getWorldDirection(forward);
  const eye=camera.position;
  const horizontal=Math.hypot(forward.x,forward.z)||1;
  const dx=forward.x/horizontal,dz=forward.z/horizontal;
  const slope=forward.y/horizontal;
  const reach=Math.tan(camera.fov*Math.PI/360);
  const dist=Math.max(6,Math.min(f.distance*.82,(eye.y+1)/Math.max(.15,.7*reach-slope)));
  const span=2*dist*reach*camera.aspect;
  for(let i=0;i<bytes.length;i++){
    const across=((i+.5)/bytes.length-.5-f.offset)*span;
    const x=eye.x+dx*dist-dz*across,z=eye.z+dz*dist+dx*across;
    const shelter=Math.min(1,Math.max(0,(Math.hypot(x-f.cove.x,z-f.cove.z)-30)/32));
    const y=surface(x,z,t)*(.045+.955*shelter*shelter*(3-2*shelter));
    const relative=(y-eye.y)/dist;
    const screen=.5+(relative-slope)/(2*reach*Math.max(.22,1+relative*slope));
    bytes[i]=Math.round(255*(.49+.37*Math.tanh(4.35*(screen-.16))));
  }
}

export const meniscus=`
  uniform vec4 glass;
  uniform sampler2D contact;
  float profile(float u) {
    float s=1./${columns}.;
    float middle=texture2D(contact,vec2(u,.5)).r;
    float left=texture2D(contact,vec2(u-s,.5)).r;
    float right=texture2D(contact,vec2(u+s,.5)).r;
    float t=glass.x,x=u*glass.y;
    float ripple=sin(93.*x+2.*t+1.6*sin(34.*x-t))+.36*sin(241.*x-4.7*t+sin(54.*x+t));
    return .5*middle+.25*(left+right)+.008*ripple;
  }
`;

export function cutaway(){
  const uniforms={glass:{value:waterglass},depth:{value:0},contact:{value:contact},
    coast:{value:null},fraction:{value:0}};
  const mesh=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms,transparent:true,blending:NoBlending,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float depth;
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=vec4(position.x,-1.+uv.y*depth*2.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D coast;
      uniform float fraction;
      ${meniscus}
      void main(){
        float x=v.x*glass.y,t=glass.x;
        float surface=profile(v.x);
        float d=(v.y-surface)*glass.z;
        if(d>3.)discard;
        float slope=(profile(v.x+.002)-profile(v.x-.002))*glass.z/max(1.,glass.y*3.84);
        float bend=clamp(slope,-1.5,1.5);
        float shimmer=.5+.5*sin(89.*x+sin(221.*x+t)+t*2.);
        float depth=max(0.,-d);
        float wrinkle=sin(86.*x+depth*.31+t*2.)+sin(142.*x-depth*.47+t);
        float under=depth*(.89+.34*shimmer);
        vec2 uv=vec2(v.x+bend*.003*(1.+under*.18)+wrinkle*.0017,
          (surface+(under+wrinkle*1.2)/max(1.,glass.z))*fraction);
        vec3 reflected=texture2D(coast,uv).rgb;
        vec3 water=reflected*vec3(.34,.71,.83)+vec3(.004,.064,.087);
        float line=d+.6+.54*shimmer;
        float glint=exp(-abs(line)*1.2)*(.26+.72*shimmer);
        float inner=exp(-abs(d+3.5+shimmer*2.3)*.93)*.24;
        vec3 film=mix(water,reflected,smoothstep(-2.,.4,d));
        film*=1.-.5*exp(-abs(d+2.)*1.14);
        film+=vec3(.8,.93,.91)*(glint+inner);
        float opacity=exp(-depth*(.045+.023*shimmer));
        opacity*=smoothstep(0.,.08,v.y);
        gl_FragColor=vec4(film*opacity,opacity);
      }`
  }));
  mesh.renderOrder=999;
  mesh.frustumCulled=false;
  // Copy just the foreground on the GPU. Allocate once per drawing size,
  // even while the scroll position is changing every frame. — GPT-6.3 Astra
  const size=new Vector2();
  mesh.onBeforeRender=renderer=>{
    renderer.getDrawingBufferSize(size);
    const height=Math.max(1,Math.ceil(size.y*.43));
    let tex=uniforms.coast.value;
    if(!tex||tex.image.width!==size.x||tex.image.height!==height){
      tex?.dispose();
      uniforms.coast.value=tex=new FramebufferTexture(size.x,height);
      tex.magFilter=tex.minFilter=LinearFilter;
    }
    renderer.copyFramebufferToTexture(tex);
    uniforms.fraction.value=size.y*uniforms.depth.value/height;
  };
  return {mesh,advance(t,w,h,f,camera,surface){
    const u=Math.min(1,Math.max(0,window.scrollY/220));
    mesh.visible=u>0&&!f.battle;
    const strip=mesh.visible?u*Math.min(w<761?89:212,h*.31):0;
    waterglass.set(t,w/960,strip,waterglass.w);
    uniforms.depth.value=strip/h;
    if(!mesh.visible)return;
    shoreline(contact.image.data,camera,surface,t,f);
    contact.needsUpdate=true;
  }};
}
