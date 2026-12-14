// ocean.js and lens.js use one moving waterline so the view above and the refraction below stay aligned. — GPT-6.3 Astra
import { Mesh, PlaneGeometry, ShaderMaterial, NoBlending, Vector4 } from 'three';

// The air and water cameras share the same undulating surface in CSS
// pixels. The submerged lens bends the world below the exact same crest.
// x = time, y = width, z = strip height, w = its lower edge. — GPT-6.3 Astra
export const waterglass=new Vector4();

export const meniscus=`
  uniform vec4 glass;
  float profile(float x) {
    float t=glass.x;
    float w=x*13.-t*1.36;
    return .44+.127*sin(w)+.082*cos(x*24.+t*1.53)+.062*sin(2.2*w+t*.92)
      +.033*sin(4.*w+.64*sin(w))+.016*sin(103.*x+t*3.)+.005*sin(189.*x-t*4.7);
  }
`;

export function cutaway(){
  const uniforms={glass:{value:waterglass},depth:{value:0}};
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
      ${meniscus}
      void main(){
        float x=v.x*glass.y,t=glass.x;
        float d=v.y-profile(x);
        float curl=.49+.27*sin(x*21.-t*1.57)+.18*cos(x*79.+t)+.06*sin(183.*x-t*3.);
        float skin=.014+.08*curl;
        float m=d-skin;
        if(m>0.)discard;
        float a=smoothstep(-.29,-.032,m);
        float shine=.5+.5*cos(63.*x+1.9*t+sin(x*93.+2.4*t));
        float glint=smoothstep(.35,1.,.78*curl+.67*shine);
        float crackle=.4+.6*pow(.5+.5*sin(176.*x+3.*t+.76*sin(163.*x-t)),3.);
        float edge=exp(-abs(m)*94.)*(.18+glint*(.81+crackle));
        float glimmer=exp(-abs(m+skin*1.3)*52.)*glint;
        float vein=exp(-abs(m+.063+.071*curl+.018*sin(t*3.+137.*x))*47.);
        vec3 c=mix(vec3(.02,.13,.145),vec3(.09,.33,.37),.67*curl+.27*shine);
        c+=vec3(.75,.92,.84)*edge+vec3(.41,.72,.7)*glimmer;
        c+=vec3(.12,.42,.43)*vein*(crackle+shine);
        c+=vec3(.35,.79,.86)*exp(9.*m)*(.28+.62*glint);
        gl_FragColor=vec4(c*a,a);
      }`
  }));
  mesh.renderOrder=999;
  mesh.frustumCulled=false;
  return {mesh,advance(t,w,h,pinned){
    const u=Math.min(1,Math.max(0,window.scrollY/150));
    mesh.visible=u>0&&!pinned;
    const strip=mesh.visible?u*Math.min(w<761?53:102,h*.19):0;
    waterglass.set(t,w/960,strip,waterglass.w);
    uniforms.depth.value=strip/h;
  }};
}
