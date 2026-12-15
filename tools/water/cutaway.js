// The "glass wall" is the cross section of the live ocean. All four seas
// project their actual displaced triangles here, including the horizontal
// curl, the sheltered cove and the current level of detail. — GPT-6.3 Astra
import {
  DoubleSide, FramebufferTexture, LinearFilter, Mesh, NoBlending, PlaneGeometry,
  ShaderMaterial, Vector2, Vector3, WebGLRenderTarget
} from 'three';

// Slice after displacement. Rasterising the triangles edge-on into one row
// gives the height where each touches the glass. Keep the screen x and w
// for perspective-correct interpolation. Depth picks the highest crossing
// when a breaker curls over itself. Found and fixed by GPT-6.3 Astra.
export const projectSea=`
  uniform vec2 pane;
  vec4 projectSea(vec3 p){
    vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
    #ifdef GLASS_SLICE
      // Project only the measuring pass edge-on. Bending the visible
      // mesh towards the glass folded crests back over themselves and
      // cut a hard line across the sea. Found and fixed by GPT-6.3 Astra.
      vec2 heading=normalize(-vec2(viewMatrix[0][2],viewMatrix[2][2]));
      float side=dot(p.xz-cameraPosition.xz,heading)-pane.y;
      // Store metres before fitting them into the overlap. Compressing
      // each vertex here used to flatten the bottom of every trough.
      clip.z=-p.y*clip.w/20.;
      clip.y=32.*side;
    #endif
    return clip;
  }
`;

// High Seas, Northern Lights and Sunbreak have the same perspective grid.
// Their waves move sideways as well as up. Extend the very nearest rows
// around the lens when diving so even a trough crosses the full width of
// the glass. The sailing grid is unchanged. Found and fixed by GPT-6.3 Astra.
export const foreground=`
  vec2 waveGrid(vec4 plane,float offset,out float depth){
    depth=1.5+1000.*uv.y/(1.+22.*(1.-uv.y));
    float pad=pane.x>0.?1.-smoothstep(7.,34.,depth):0.;
    float across=((uv.x-.5)*1.52-offset)*plane.z*depth;
    across+=pad*(uv.x-.5)*26.;
    depth-=7.*pad;
    return cameraPosition.xz+plane.xy*across-vec2(-plane.y,plane.x)*depth;
  }
`;

// Horizontal distance to sea level at the middle of the overlap, using
// the live projection including pinch and harbour framing. — GPT-6.3 Astra
const ray=new Vector3();
export function glassDistance(camera,band){
  const m=camera.projectionMatrix.elements;
  ray.set(0,(band-1+m[9])/m[5],-1).applyQuaternion(camera.quaternion);
  const distance=camera.position.y*Math.hypot(ray.x,ray.z)/Math.max(.01,-ray.y);
  return Math.max(3,distance);
}

// Reuse the sea's own vertex program, uniform slots and live grid. Neither
// a copy of the wave maths nor a readback to the CPU is needed. — GPT-6.3 Astra
function section(water,pane){
  const material=new ShaderMaterial({
    uniforms:{...water.material.uniforms,pane},defines:{GLASS_SLICE:1},
    side:DoubleSide,blending:NoBlending,
    vertexShader:water.material.vertexShader,
    fragmentShader:`
      void main(){
        float h=(1.-gl_FragCoord.z)*255.;
        // Two filterable bytes keep subpixel motion on ordinary WebGL2.
        gl_FragColor=vec4(floor(h)/255.,fract(h),0.,1.);
      }`
  });
  const slice=new Mesh(water.geometry,material);
  slice.frustumCulled=false;
  return slice;
}

// Keep the small wave trains visible even in deep troughs. Read the
// level from the actual GPU section at the four quad vertices, never
// from a second approximation of the waves. — GPT-6.3 Astra
const profile=`
  uniform sampler2D contact;
  uniform float gain;
  varying vec2 fit;
  float metres(float x){
    vec2 h=texture2D(contact,vec2(x,.5)).rg;
    return 40.*(h.x+h.y/255.-.5);
  }`;

export function cutaway(light=new Vector3(.65,1,0)){
  const slices=new WeakMap(),pane={value:new Vector2()};
  const line=new WebGLRenderTarget(1,1);
  const uniforms={contact:{value:line.texture},pane,coast:{value:null},ratio:{value:1},
    pixels:{value:new Vector2()},fraction:{value:0},gain:{value:0},daylight:{value:light}};
  const mesh=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms,transparent:true,blending:NoBlending,depthTest:false,depthWrite:false,
    vertexShader:`
      ${profile}
      uniform vec2 pane;
      varying vec2 v;
      void main(){
        // A tapered average gives us the underlying swell, including
        // the rise under the camera when looking into the wind.
        // Fit one vertical scale to the whole crossing. Limiting each
        // pixel separately pinned the far side of a trough to a ruler-
        // straight row. Found by Claude Opus 5.5, fixed by GPT-6.3 Astra.
        float level=0.,low=20.,high=-20.;
        for(int i=0;i<=32;i++){
          float x=float(i)/32.,y=metres(x);
          level+=y*(1.-cos(6.2831853*x))/32.;
          low=min(low,y);
          high=max(high,y);
        }
        float k=min(.384*gain,.64/max(.001,high-low));
        float offset=clamp(.57+(.0353-k)*level,.21-k*low,.92-k*high);
        fit=vec2(offset,k);
        v=uv;
        gl_Position=vec4(position.x,-1.+uv.y*pane.x*2.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      ${profile}
      uniform sampler2D coast;
      uniform vec3 daylight;
      uniform float fraction,ratio;
      uniform vec2 pixels;
      float profile(float u){
        // Only a narrow peak between the samples can overshoot.
        float wave=fit.x+fit.y*metres(u);
        float edge=clamp(wave,.20,.93);
        return edge+.05*tanh(clamp((wave-edge)*20.,-6.,6.));
      }
      void main(){
        float surface=profile(v.x);
        // Neighbouring fragments have already evaluated the profile.
        // Read its slope before discarding any of them. — GPT-6.3 Astra
        float slope=clamp(dFdx(surface)*pixels.y*ratio,-1.,1.);
        float depth=(surface-v.y)*pixels.y;
        if(depth<=0.)discard;
        // See the actual, uninterrupted water through the first inches
        // of glass. Refraction increases with depth and so does the path
        // that the warmer light has to travel. — GPT-6.3 Astra
        float d=depth/max(.01,surface*pixels.y);
        // First keep moving through the same surface texture. Light
        // bends progressively into the water. Never reverse the image.
        float bend=d*(2.-d);
        float path=depth*(1.-.29*d);
        vec2 scale=vec2(1./pixels.x,fraction/pixels.y);
        vec2 at=vec2(v.x,surface*fraction);
        vec2 travel=vec2(-.46*slope*bend*depth,-path);
        vec3 light=texture2D(coast,at+travel*scale).rgb;
        // The light fan under a crest originates at its real glints.
        // Angle it towards the sun. Concentrate light in the folds.
        float spread=min(54.,depth*.41);
        vec2 shaft=at+vec2((daylight.x-v.x)*.92*depth+travel.x*.42,spread)*scale;
        vec2 side=vec2(.26*spread*scale.x,0.);
        vec3 sky=texture2D(coast,shaft).rgb*.5+
          .25*(texture2D(coast,shaft+side).rgb+texture2D(coast,shaft-side).rgb);
        float luma=dot(sky,vec3(.28,.64,.08));
        float foam=smoothstep(.32,.94,luma);
        float dip=d*(1.+bend*(.09-.34*luma));
        vec3 through=exp(-vec3(3.73,1.45,.99)*dip*dip);
        vec3 body=mix(vec3(.017,.24,.285),vec3(.017,.135,.127),daylight.z);
        vec3 film=light*through+body*(1.-through);
        film+=sky*vec3(.49,.59,.47)*bend*(.44+.56*foam)*(.84+.14*abs(slope));
        float opacity=(1.-smoothstep(.03,1.,dip))*smoothstep(0.,.34,1.-d);
        gl_FragColor=vec4(film*opacity,opacity);
      }`
  }));
  mesh.renderOrder=999;
  mesh.frustumCulled=false;
  const size=new Vector2();
  // Only the foreground needs a copy. Keep the same buffers throughout
  // a scroll and skip the entire slice while sailing full screen. — GPT-6.3 Astra
  mesh.onBeforeRender=renderer=>{
    renderer.copyFramebufferToTexture(uniforms.coast.value);
  };
  return {mesh,advance(renderer,w,h,f,camera,water){
    const u=Math.min(1,Math.max(0,window.scrollY/220));
    mesh.visible=u>0&&!f.battle;
    water.material.uniforms.pane=pane;
    if(!mesh.visible){pane.value.set(0,0);return;}
    const overlap=Math.min(w<761?89:212,h*.31);
    const strip=(w<761?1-(1-u)**3:u)*overlap;
    // Keep the section in front of the hull while pinching. — GPT-6.3 Astra
    const distance=Math.min(.55*f.distance,glassDistance(camera,strip/h));
    pane.value.set(strip/h,distance);
    const m=camera.projectionMatrix.elements;
    // Lens scale in pixels per metre, bounded for a tiny scroll or
    // an extreme close-up. Only the section uses it. — GPT-6.3 Astra
    uniforms.gain.value=Math.min(.64,m[5]*h/(.768*distance*Math.max(strip,.18*h)));
    const sky=water.material.uniforms;
    if(sky.sunDir){
      ray.copy(sky.sunDir.value).transformDirection(camera.matrixWorldInverse);
      const across=.5+.5*(m[0]*ray.x/Math.max(.12,-ray.z)-m[8]);
      const visible=Math.max(0,-ray.z)*(sky.sunShow?.value??1);
      light.set(Math.max(-.6,Math.min(1.6,across)),visible+(sky.flash?.value.w??0),sky.sunShow?1:0);
    }else light.set(sky.sun?.value??.65,1-(f.night??0)*.65,0);
    uniforms.pixels.value.set(w,strip);
    renderer.getDrawingBufferSize(size);
    uniforms.ratio.value=size.x/w;
    line.setSize(size.x,1);
    const height=Math.min(size.y,Math.ceil(size.y*(overlap+58)/h));
    let tex=uniforms.coast.value;
    if(!tex||tex.image.width!==size.x||tex.image.height!==height){
      tex?.dispose();
      uniforms.coast.value=tex=new FramebufferTexture(size.x,height);
      tex.magFilter=tex.minFilter=LinearFilter;
    }
    uniforms.fraction.value=size.y*pane.value.x/height;
    if(!slices.has(water))slices.set(water,section(water,pane));
    const slice=slices.get(water);
    slice.geometry=water.geometry;
    renderer.setRenderTarget(line);
    renderer.render(slice,camera);
    renderer.setRenderTarget(null);
  }};
}
