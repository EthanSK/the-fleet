// breakers.js and ocean.js use these gusts and waterspouts to tie the sky to the waves and sails. — GPT-6.3 Astra
import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { paint } from './lens.js';

// A shared wind field drives the pennants, steam, squalls and the wall of
// cloud. Three frequencies make the stronger gusts arrive irregularly. — GPT-6.3 Astra
export function gale(time) {
  const v=.5+.26*Math.sin(time*.72)+.15*Math.sin(time*1.31)+.09*Math.cos(time*1.97);
  return v*v;
}

// Integrate the lit outer spiral, dark core and surface spray in depth.
// Restrict the expensive samples to the narrow column above each landfall. — GPT-6.3 Astra
export const waterspout=`
  vec4 column(sampler2D vaporNoise, float x, float h, float phase) {
    float y=max(0.,h);
    x+=.11*y+.027*sin(6.*y+phase*.19)+.011*sin(14.*y-phase*.32);
    float rough=texture2D(vaporNoise,vec2(13.*x-.32*phase,18.*h-.22*phase)).g;
    float skirt=(.068+.054*rough)*exp(-16.*y);
    float r=.029+skirt+.032*y+.235*y*y*y;
    float limit=smoothstep(-.082,-.008,h)*(1.-smoothstep(.69,1.14,h));
    if(abs(x)>r*1.75 || limit<.001) return vec4(0.);
    float opacity=0.;
    vec3 lighting=vec3(0.);
    float q=x/r;
    float depth=1.25;
    for(int i=0;i<12;i++){
      vec2 p=vec2(q,depth);
      float radius=length(p);
      float a=phase*1.42+13.*y+2.1*radius;
      vec2 rot=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
      vec2 st=vec2(rot.x*4.+y*17.,rot.y*4.-phase*1.26+y*31.);
      vec3 n=texture2D(vaporNoise,st/256.).rgb;
      float turb=n.r*.57+.3*texture2D(vaporNoise,st*.009).g+.13*texture2D(vaporNoise,st*.024).b;
      float cloudMass=1.-smoothstep(.58,1.2,radius+.96*(turb-.48));
      float twist=.5+.5*sin(57.*y+4.*phase+3.*rot.x+3.*n.g);
      float alpha=clamp(cloudMass*(.38+.45*twist+.2*turb),0.,1.)*(1.-opacity);
      vec3 dark=mix(vec3(.066,.088,.11),vec3(.29,.25,.2),turb);
      float lit=.49+.32*q+.31*turb+.18*twist-.28*depth;
      vec3 vapor=mix(dark,vec3(1.,.73,.42),.78*pow(clamp(lit,.0,1.),3.));
      vapor=mix(vapor,vec3(.85,.84,.74),.58*exp(-17.*y));
      lighting+=vapor*alpha;
      opacity+=alpha;
      depth-=.215;
    }
    return vec4(lighting,opacity)*limit;
  }
  vec3 spout(sampler2D vaporNoise,vec3 rgb,float x,float h,float phase,float strength) {
    vec4 spin=column(vaporNoise,x,h,phase);
    return rgb+strength*(spin.rgb-rgb*spin.a);
  }
`;
export const stormFront=`
  vec3 squall(vec3 rgb,float h,float x,float low,float high) {
    // A wind-driven shelf of dark vapour moves independently of the high sky.
    float scroll=time*.156;
    vec2 q=vec2(x*7.6-scroll,5.3*h-.37*low);
    float f=cloud(q+vec2(.0,.28*sin(time*.48)));
    float mass=smoothstep(.39,.69,.75*f+.25*low)*smoothstep(.05,.55,h);
    vec3 vapor=mix(vec3(.05,.085,.12),vec3(.66,.46,.35),high*.77);
    rgb=mix(rgb,vapor,mass*(.4+.29*gust));
    float sheets=cloud(vec2(x*28.-.39*time-1.82*h,h*.85));
    rgb=mix(rgb,vec3(.49,.55,.59),smoothstep(.5,.86,sheets)*(.14+.26*gust)*exp(-abs(h)*2.9));
    return rgb*(1.-night*.16);
  }
`;


// Funnel bases are points in the same world as the waves. The water depth
// buffer masks the spray until a trough reveals it. This avoids the strip
// of clear sky below a screen-space funnel. — GPT-6.3 Astra
export function landfall(uniforms){
  const form=new PlaneGeometry(1,1);
  return [0,1].map(i=>{
    const m=new Mesh(form,new ShaderMaterial({
      uniforms:{...uniforms,second:{value:i}},
      transparent:true,depthWrite:false,
      vertexShader:`
        uniform vec4 vortices;
        uniform float second,time;
        varying vec2 spiral;
        void main(){
          vec2 centre=second>.5?vortices.zw:vortices.xy;
          float h=mix(54.+7.*sin(time*.36),39.,second);
          spiral=vec2((uv.x-.5)*1.36,1.26*uv.y-.101);
          vec3 right=normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
          vec3 p=vec3(centre.x,h*spiral.y,centre.y)+h*right*spiral.x;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform sampler2D noise;
        uniform float time,second,gust,night;
        varying vec2 spiral;
        ${waterspout}
        void main(){
          vec4 spin=column(noise,spiral.x,spiral.y,time+42.*second);
          if(spin.a<.003)discard;
          vec3 wind=spin.rgb/spin.a;
          float opacity=spin.a*mix(.92,.54+.16*gust,second);
          wind=mix(wind,wind*vec3(.44,.69,.85),night);
          gl_FragColor=vec4(wind,opacity);
          ${paint}
        }`
    }));
    m.renderOrder=-21;
    m.frustumCulled=false;
    return m;
  });
}
