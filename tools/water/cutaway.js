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
const heights=new Float32Array(columns);
export function shoreline(bytes,camera,surface,t,f){
  camera.getWorldDirection(forward);
  const eye=camera.position;
  const horizontal=Math.hypot(forward.x,forward.z)||1;
  const dx=forward.x/horizontal,dz=forward.z/horizontal;
  const slope=forward.y/horizontal;
  const reach=Math.tan(camera.fov*Math.PI/360);
  const dist=Math.max(6,Math.min(f.distance*.82,(eye.y+1)/Math.max(.15,.7*reach-slope)));
  const span=2*dist*reach*camera.aspect;
  const samples=bytes.length===columns?heights:new Float32Array(bytes.length);
  let mean=0;
  for(let i=0;i<bytes.length;i++){
    const across=((i+.5)/bytes.length-.5-f.offset)*span;
    const x=eye.x+dx*dist-dz*across,z=eye.z+dz*dist+dx*across;
    const shelter=Math.min(1,Math.max(0,(Math.hypot(x-f.cove.x,z-f.cove.z)-30)/32));
    const y=surface(x,z,t)*(.045+.955*shelter*shelter*(3-2*shelter));
    const relative=(y-eye.y)/dist;
    const screen=.5+(relative-slope)/(2*reach*Math.max(.22,1+relative*slope));
    samples[i]=screen;
    mean+=screen;
  }
  // Keep the wave relief even when the camera climbs so high that the
  // entire contact would otherwise flatten against the top of the overlap.
  mean/=bytes.length;
  const lift=.065*Math.tanh(4*(mean-.16));
  for(let i=0;i<bytes.length;i++){
    // Filter once per column for both cameras, not three times per pixel.
    const y=.5*samples[i]+.25*(samples[i-1]??samples[i])+.25*(samples[i+1]??samples[i]);
    bytes[i]=Math.round(255*(.49+lift+.335*Math.tanh(4.9*(y-mean))));
  }
}

export const meniscus=`
  uniform vec4 glass;
  uniform sampler2D contact;
  float profile(float u) {
    return texture2D(contact,vec2(u,.5)).r;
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
        // The surface itself is the edge. Leave the original sea pixels
        // intact above it and mirror the adjacent water just underneath.
        if(d>=0.)discard;
        float depth=-d;
        if(depth>=64.){ gl_FragColor=vec4(0.); return; }
        float slope=(profile(v.x+.002)-profile(v.x-.002))*glass.z/max(1.,glass.y*3.84);
        float bend=clamp(slope,-1.5,1.5);
        float ripple=sin(86.*x+depth*.31+t*2.)+sin(142.*x-depth*.47+t);
        float under=depth*(.72+.11*ripple);
        vec2 uv=vec2(v.x+bend*.00032*under+.0017*ripple*smoothstep(0.,8.,depth),
          (surface+under/max(1.,glass.z))*fraction);
        vec3 reflected=texture2D(coast,uv).rgb;
        float path=depth*(1.+.21*ripple);
        vec3 transmission=exp(-vec3(.093,.039,.026)*path);
        vec3 film=mix(vec3(.012,.16,.21),reflected,transmission);
        float opacity=exp(-path*.042)*(1.-smoothstep(40.,64.,depth));
        // Fade through the available water even when a slight scroll
        // reveals just a few pixels below the jetty. — GPT-6.3 Astra
        opacity*=smoothstep(0.,min(surface,32./max(1.,glass.z)),v.y);
        gl_FragColor=vec4(film*opacity,opacity);
      }`
  }));
  mesh.renderOrder=999;
  mesh.frustumCulled=false;
  // Copy just the foreground on the GPU. Allocate once per drawing size,
  // even while the scroll position is changing every frame. — GPT-6.3 Astra
  const size=new Vector2();
  let span=0;
  mesh.onBeforeRender=renderer=>{
    renderer.getDrawingBufferSize(size);
    // The highest possible wave is .89 of the overlap. At most 64 CSS
    // pixels beyond it can be reflected, regardless of display density.
    const height=Math.min(size.y,Math.ceil(size.y*span));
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
    const overlap=Math.min(w<761?89:212,h*.31);
    // A phone can expose the foot of the deck almost immediately.
    const reveal=w<761?1-(1-u)**3:u;
    const strip=mesh.visible?reveal*overlap:0;
    span=(.89*overlap+65)/h;
    waterglass.set(t,w/960,strip,waterglass.w);
    uniforms.depth.value=strip/h;
    if(!mesh.visible)return;
    shoreline(contact.image.data,camera,surface,t,f);
    contact.needsUpdate=true;
  }};
}
