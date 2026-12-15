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
  varying float toGlass;
  vec4 projectSea(vec3 p){
    vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
    toGlass=1.;
    if(pane.x>0.){
      vec2 heading=normalize(-vec2(viewMatrix[0][2],viewMatrix[2][2]));
      float side=dot(p.xz-cameraPosition.xz,heading)-pane.y;
      // A pixel of bleed lets the antialiasing samples just under the
      // intersection see water instead of the sky behind the tank.
      toGlass=side+.002*pane.y;
      // Keep the same vertical glass plane through every crest. Fit the
      // relief into the overlap on the surface itself, before taking the
      // section. The lens returns to normal beyond the foreground.
      // Give both ends of a crossing triangle the same optical treatment,
      // including at low detail when the glass is at the very bottom.
      float guard=max(.95,.12*pane.y);
      float weight=1.-smoothstep(guard,guard+.5*pane.y,abs(side));
      vec4 along=projectionMatrix*viewMatrix*vec4(heading.x,0.,heading.y,0.);
      float relief=.94*p.y*inversesqrt(21.+p.y*p.y);
      float rise=side*(along.y+(1.-pane.x)*along.w)*smoothstep(0.,.12,pane.x);
      clip.y=mix(clip.y,rise+(pane.x*(1.+relief)-1.)*clip.w,weight);
      #ifdef GLASS_SLICE
        clip.z=-clip.y;
        clip.y=32.*side;
      #endif
    }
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
      uniform vec2 pane;
      void main(){
        float h=clamp((1.-gl_FragCoord.z)/pane.x,0.,1.)*255.;
        // Two filterable bytes keep subpixel motion on ordinary WebGL2.
        gl_FragColor=vec4(floor(h)/255.,fract(h),0.,1.);
      }`
  });
  const slice=new Mesh(water.geometry,material);
  slice.frustumCulled=false;
  return slice;
}

export function cutaway(){
  const slices=new WeakMap(),pane={value:new Vector2()};
  const line=new WebGLRenderTarget(1,1);
  const uniforms={contact:{value:line.texture},pane,coast:{value:null},
    pixels:{value:new Vector2()},fraction:{value:0}};
  const mesh=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms,transparent:true,blending:NoBlending,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform vec2 pane;
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=vec4(position.x,-1.+uv.y*pane.x*2.,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D coast,contact;
      uniform float fraction;
      uniform vec2 pixels;
      float profile(float u){
        vec4 h=texture2D(contact,vec2(u,.5));
        return dot(h.rg,vec2(1.,1./255.));
      }
      void main(){
        float surface=profile(v.x);
        float depth=(surface-v.y)*pixels.y;
        if(depth<=0.)discard;
        if(depth>=76.){gl_FragColor=vec4(0.);return;}
        // Carry the actual reflections down the face of the water, bending
        // them in the direction of the crest. No second moving wave.
        float dx=2./pixels.x;
        float tilt=clamp((profile(v.x+dx)-profile(v.x-dx))*pixels.y*.25,-1.,1.);
        // Keep the first few pixels sharp before the colours separate
        // and the view through the water takes over. — GPT-6.3 Astra
        float path=depth*smoothstep(0.,10.,depth);
        vec2 uv=vec2(v.x+.32*tilt*path/pixels.x,
          (surface+(.42*depth+.34*path)/pixels.y)*fraction);
        vec3 reflection=texture2D(coast,uv).rgb;
        vec3 transmission=exp(-vec3(.11,.052,.033)*path);
        vec3 film=mix(vec3(.012,.145,.19),reflection,transmission);
        float opacity=exp(-path*.043)*(1.-smoothstep(46.,76.,depth));
        opacity*=smoothstep(0.,min(surface,32./pixels.y),v.y);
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
    // Slide the glass in from beneath the lens. Jumping straight to the
    // final plane reshaped the foreground on the very first scroll pixel.
    // Stop short of the hull even at full zoom. Found and fixed by GPT-6.3 Astra.
    const distance=Math.min(.55*f.distance,glassDistance(camera,strip/h));
    const open=Math.min(1,strip/Math.min(.12*h,overlap));
    pane.value.set(strip/h,2+(distance-2)*open*open*(3-2*open));
    uniforms.pixels.value.set(w,strip);
    renderer.getDrawingBufferSize(size);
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
