// High Seas and Northern Lights share this moving wave surface and sky. ocean.js supplies the light and camera. — GPT-6.3 Astra
import {
  DataTexture, DoubleSide, LinearFilter, Mesh, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, Vector2, Vector4, Texture
} from 'three';
import { landfall, stormFront } from './weather.js';
import { paint } from './lens.js';
import { trains } from './swell.js';

// Share the sun between the cloud bank, reflections and specular glitter.
// World units are metres. The grid follows the lens out to the horizon. — GPT-6.3 Astra
export function breakers(storm,cells) {
  const sky=new Texture(storm);
  sky.needsUpdate=true;
  const grain = new Uint8Array(256 * 256 * 4);
  let seed=150;
  for(let i=0;i<grain.length;i++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    grain[i]=seed>>>24;
  }
  const noise=new DataTexture(grain,256,256);
  noise.magFilter=noise.minFilter=LinearFilter;
  noise.wrapS=noise.wrapT=RepeatWrapping;
  noise.needsUpdate=true;
  const uniforms={
    time:{value:0},cells:{value:cells},sky:{value:sky},noise:{value:noise},screen:{value:new Vector2()},
    shore:{value:new Vector2(-10000,-10000)},cameraPlane:{value:new Vector4()},frame:{value:new Vector4()},
    trains:{value:trains.map(w=>new Vector4(...w))},
    squad:{value:Array.from({length:7},()=>new Vector4())},
    vortices:{value:new Vector4()},burn:{value:new Vector4()},impact:{value:0},night:{value:0},
    sun:{value:.668},polar:{value:0},gust:{value:0}
  };
  const skyPlane=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 at;
      void main(){ at=uv;gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader:`
      uniform sampler2D sky,noise;
      varying vec2 at;
      uniform vec4 frame;
      uniform float time,night,sun,polar,gust;
      uniform vec2 screen;
      float cloud(vec2 p){
        float f=.0;
        for(int i=0;i<5;i++){
          f+=texture2D(noise,p/256.).r*exp2(-float(i)-1.);
          p=mat2(1.65,-1.3,1.3,1.65)*p;
        }
        return f;
      }
      ${stormFront}
      void main(){
        float h=.41+.21*(1.-frame.z);
        if(at.y<frame.z-.12)discard;
        float altitude=(at.y-frame.z)/h;
        vec2 p=vec2(.665+(at.x-sun)*frame.w,.025+max(0.,altitude)*1.13);
        // Shear two moving layers of vapour over the original skyline.
        vec2 air=vec2(p.x*5.,p.y*3.);
        vec2 wind=vec2(time*.118,.041*time);
        float low=cloud(air-wind);
        float high=cloud(air*1.65-wind*.67);
        p+=vec2(.036*sin(.105*time+3.*p.y)+.024*(high-.5),.022*(low-.5));
        vec3 color=texture2D(sky,clamp(p,.002,.997)).rgb;
        color+=max(vec3(0.),color-.64)*.25;
        color*=1.13-.34*low;
        color=mix(color,vec3(.125,.16,.19)+.12*high,.7*smoothstep(.43,.81,low*.73+high*.27)*smoothstep(.0,.67,p.y));
        float haze=exp(-abs(altitude)*9.)*(.32+.43*high);
        color=mix(color,vec3(.92,.69,.51)*(.41+.51*high),haze);
        color=mix(color,color.bgr*vec3(.53,.76,.87),night);
        if(polar>.5) {
          float x=at.x+frame.y*.32;
          color=color.bgr*vec3(.116,.246,.36)+mix(vec3(.045,.26,.33),vec3(.003,.005,.054),smoothstep(-.06,.78,altitude));
          // Folded curtains of aurora and a cold halo around the moon.
          for(int i=0;i<3;i++){
            float k=float(i);
            float u=x*7.+k*4.14+.37*sin(x*18.+time*.26);
            float py=.38+.145*k+.15*sin(u+.17*time)+.072*sin(2.43*u-.24*time);
            float dy=altitude-py;
            float rays=texture2D(noise,vec2(x*.92+k,.04*sin(.08*time)+k*.223)).r;
            vec3 aurora=mix(vec3(.025,.91,.51),vec3(.46,.1,.77),smoothstep(.0,.3,dy));
            color+=aurora*exp(-abs(dy)*(dy<0.?48.:5.))*(.25+.37*rays)*(.72+.28*cos(x*24.+time*.45));
          }
          vec2 r=vec2((at.x-sun)*screen.x/screen.y,at.y-frame.z-.182)*.56;
          float d=length(r);
          color+=(vec3(.56,.79,1.)*(.48*exp(-d*24.)+1.-smoothstep(.024,.025,d)))*(1.38-high);
          float star=texture2D(noise,floor(vec2(x,at.y)*441.)/256.).r;
          color+=vec3(smoothstep(.991,1.,star)*smoothstep(.09,.71,altitude)*.51);
        }
        // Two distant landfalls, catching light through the mist.
        for(int i=0;i<2;i++){
          float layer=float(i);
          float x=at.x+frame.y*.31+layer*2.38;
          float ridge=cloud(vec2(x*9.,12.4));
          float peaks=smoothstep(.1,.57,abs(at.x-sun));
          float level=(.005+.21*peaks*(ridge+.11))*(1.-layer*.48)*(1.+polar*.69);
          vec3 rock=mix(vec3(.28,.226,.201),vec3(.14,.22,.27),max(polar,night));
          if(polar>.5)rock+=(smoothstep(level-.095,level,altitude)*smoothstep(.5,.72,ridge))*vec3(.4,.59,.63);
          color=mix(color,rock*(1.-.32*layer),.65*(1.-smoothstep(level-.006,level,altitude)));
        }
        float veil=1.-smoothstep(.0,.09+.035*high,altitude);
        vec3 mist=mix(vec3(.41,.41,.39),vec3(.79,.55,.38),exp(-abs(at.x-sun)*6.));
        color=mix(color,mix(mist,vec3(.155,.235,.28),max(night,polar)),veil);
        if(polar<.5)color=squall(color,altitude,at.x+.31*frame.y,low,high);
        gl_FragColor=vec4(color,1.);
        ${paint}
      }`
  }));
  skyPlane.frustumCulled=false;
  skyPlane.renderOrder=-100;
  const funnels=landfall(uniforms);
  skyPlane.add(...funnels);
  const water=new ShaderMaterial({
    uniforms,side:DoubleSide,
    vertexShader:`
      uniform vec2 shore;
      uniform vec4 trains[${trains.length}],cameraPlane,frame;
      uniform float time;
      varying vec3 world,normalSea;
      varying float foam,fold;
      void main(){
        float depth=1.5+1000.*uv.y/(1.+22.*(1.-uv.y));
        vec2 right=cameraPlane.xy;
        vec2 back=vec2(-right.y,right.x);
        float across=((uv.x-.5)*1.52-frame.x)*cameraPlane.z*depth;
        vec2 p=cameraPosition.xz+right*across-back*depth;
        vec2 grad=vec2(0.);
        vec2 drift=vec2(0.);
        vec3 derivative=vec3(1.,0.,1.);
        float y=0.;
        for(int i=0;i<${trains.length};i++){
          vec4 w=trains[i];
          float theta=dot(p,w.xy)-w.w*time+float(i)*7.12;
          float s=sin(theta),c=cos(theta);
          float amp=w.z;
          float k=length(w.xy);
          y+=amp*(s+.21*(2.*s*s-1.));
          float steep=i<4?.34:.21;
          drift+=steep*amp*c*w.xy/k;
          derivative-=steep*s*amp/k*vec3(w.x*w.x,w.x*w.y,w.y*w.y);
          grad+=w.xy*amp*c*(1.+.84*s);
        }
        float shelter=mix(.045,1.,smoothstep(30.,62.,distance(p,shore)));
        y*=shelter;
        drift*=shelter;
        grad*=shelter;
        derivative=mix(vec3(1.,0.,1.),derivative,shelter);
        float jacobian=derivative.x*derivative.z-derivative.y*derivative.y;
        normalSea=vec3(grad.y*derivative.y-grad.x*derivative.z,
                       jacobian,grad.x*derivative.y-grad.y*derivative.x);
        float far=smoothstep(45.,185.,depth);
        y*=1.-far*.8;
        // Keep the edge of the frustum covered, even on a steep roller.
        world=vec3(p.x,y,p.y);
        world.xz+=drift*smoothstep(1.09,2.42,length(world.xz*vec2(.087,.19)));
        fold=1.-jacobian;
        foam=length(grad)+max(0.,y)*.042;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform sampler2D sky,noise,cells;
      uniform float time,night,impact,sun,polar;
      uniform vec4 frame,burn,squad[7],vortices;
      uniform vec2 screen;
      varying vec3 world,normalSea;
      varying float foam,fold;

      vec4 turbulence(vec2 st){
        vec4 a=texture2D(noise,st/256.);
        a+=texture2D(noise,(st*2.07+vec2(time*.51,0.))/256.)*.63;
        a+=texture2D(noise,st*(4.27/256.))*.36;
        return a*.5025;
      }
      void main(){
        vec2 uv=gl_FragCoord.xy/screen;
        vec3 eye=cameraPosition-world;
        float dist=length(eye);
        eye/=dist;
        vec2 p=world.xz-vec2(time*4.,time*.51);
        vec4 swell=turbulence(.29*p);
        p+=swell.yx*.68;
        p+=vec2(.1,-.1)*sin(p.yx*.76+time*.48);
        vec4 big=turbulence(p*1.4);
        vec4 small=turbulence((p+big.zw*.24)*8.+vec2(.92*time,0.));
        vec2 grain=turbulence(vec2(p.x*3.,p.y*5.)+big.zw*.29-time*.19).rg;
        vec2 chop=.18*(big.rg-.5)+.138*(small.gb-.5)+.28*(grain-.5);
        vec3 n=normalize(normalSea+vec3(chop.x,0.,chop.y)*max(.21,1.-dist*.007));
        if(n.y<0.)n=-n;
        float fresnel=.06+.94*pow(1.-clamp(dot(n,eye),0.,1.),4.);
        vec3 ray=reflect(-eye,n);
        vec3 viewRay=mat3(viewMatrix)*ray;
        vec2 sampleSky=vec2(.665+(.5-sun+frame.x)*frame.w+viewRay.x*.46,.02+max(0.,viewRay.y)*.85);
        vec3 env=texture2D(sky,clamp(sampleSky,.002,.998)).rgb;
        float translucence=smoothstep(.75,6.,world.y)*max(0.,.9-n.y*.48);
        vec3 sea=mix(vec3(.002,.025,.047),vec3(.016,.197,.228),.31+.4*n.y+.22*(swell.z-.5));
        sea+=translucence*vec3(.016,.228,.213)*(.46+.83*swell.w);
        sea+=vec3(.007,.09,.091)*smoothstep(.18,.67,fold);
        vec3 color=mix(sea,env*vec3(.87,.9,.96),.18+.8*fresnel);
        float sunPath=exp(-abs(uv.x-sun+(small.g-.5)*.14)*9.);
        vec3 sunset=vec3(1.,.57,.2);
        float glitter=pow(max(0.,dot(normalize(vec3((sun-.5-frame.x)*1.48,.091,-1.)),viewRay)),112.);
        color+=sunset*(glitter*1.87+sunPath*(.042+fresnel*.43)*(.51+small.r));
        color+=vec3(.39,.53,.55)*pow(max(0.,viewRay.y),12.)*fresnel;
        float keel=length(world.xz*vec2(.11,.32));
        color*=.36+.64*smoothstep(.84,1.37,keel);
        float trail=max(0.,world.x+10.6);
        float ridge=abs(world.z)-(.95*sqrt(trail)+.12*trail);
        float turbulent=exp(-abs(ridge+.75*(big.x-.5))*.86)*smoothstep(.0,2.,trail);
        turbulent+=exp(-abs(world.z)*.43)*smoothstep(8.,13.,world.x);
        turbulent*=1.-smoothstep(15.,46.,trail);
        float bow=exp(-.44*length((world.xz+vec2(9.8,0.))*vec2(1.,1.2)))*impact;
        // The local compression of the wave grid predicts breaking water.
        // Frayed, advected holes keep the broken foam thin on the flanks.
        float lace=.43*swell.g+.32*big.x+.17*small.z+.08*grain.g;
        float crest=smoothstep(.18,.53,fold+.092*foam+(lace-.52)*.67);
        float churn=smoothstep(.021,.42,.42-abs(keel-.98));
        float wake=1.28*turbulent+bow+1.38*churn;
        float aft=smoothstep(6.,11.,world.x)*(1.-smoothstep(18.,46.,world.x));
        float channel=abs(world.z+1.53*(swell.x-.5))-3.9-(world.x-9.)*.086;
        wake+=aft*(.69+.92*lace)*exp(-.47*abs(channel))+.79*aft*exp(-.18*abs(world.z));
        wake+=.76*exp(-length((world.xz-vec2(9.,0.))*vec2(.56,.28)));
        for(int i=0;i<7;i++){
          vec4 b=squad[i];
          if(b.z<=0.)continue;
          vec2 local=(world.xz-b.xy)/b.z;
          float c=cos(b.w),s=sin(b.w);
          local=mat2(c,s,-s,c)*local;
          float mark=length(local*vec2(.103,.297));
          color*=.29+.71*smoothstep(.91,1.46,mark);
          wake+=1.86*exp(-abs(mark-1.)*3.55);
          float edge=abs(local.y)-3.-.18*local.x;
          wake+=.97*exp(-abs(edge)*.69)*smoothstep(.5,5.,local.x)*(1.-smoothstep(6.,27.,local.x));
        }
        // Each wave leaves ribbons of trapped air and cells long after
        // breaking. The faster flow astern stretches them into two eddies.
        vec2 moved=p-.32*(big.rg-.5)-.51*(swell.xy-.5);
        moved.x-=.58*min(.73,wake)*sin(.84*time+world.z);
        moved.y+=.23*sin(moved.x*1.65+.58*time)*swell.z;
        vec2 windrow=vec2(moved.x,moved.y+.18*moved.x);
        vec4 layer=texture2D(cells,windrow*vec2(.049,.092));
        vec4 bubbles=texture2D(cells,(windrow+.21*layer.rg)*vec2(.163,.233)+.019*time);
        vec4 micro=texture2D(cells,windrow*.61+small.xy*.061-.024*time);
        float cluster=.32*swell.y+.29*layer.b+.22*bubbles.b+.17*micro.r;
        float net=.2*layer.g+.35*bubbles.g+.25*micro.g+.2*micro.r;
        float froth=clamp(crest*.91+.91*wake,0.,1.45);
        float churned=froth+.37*(lace-.48)+.64*(cluster-.45)+.28*(net-.3);
        float white=smoothstep(.77,1.46,churned)*(.93-.39*pow(1.-layer.r,2.));
        float veilFoam=smoothstep(.31,1.04,churned)*clamp(.42*bubbles.r+.68*net,.0,1.);
        vec3 spray=mix(vec3(.38,.59,.67),vec3(1.,.98,.91),.38+.42*sunPath+.19*fold);
        color+=vec3(.052,.154,.151)*smoothstep(.08,.94,foam)*(.35+swell.r)*(.53+grain.x);
        // An even layer of large bubbles looked like honeycomb down
        // steep wave faces. Let the wind peel foam off in streaks and
        // expose the dark water between them. Found and fixed by GPT-6.3 Astra.
        vec2 lane=windrow+vec2(-.9*time,.18*big.z+.34*swell.r+.07*small.x);
        vec2 streaks=texture2D(noise,lane*vec2(.55,5.8)/256.).rb;
        float film=.39*streaks.r+.21*streaks.g+.17*swell.b+.14*big.a+.09*grain.r;
        float windFoam=smoothstep(.21,.78,fold+.26*foam+.19*swell.r);
        windFoam*=.11+smoothstep(.42,.72,film)*(.18+.17*layer.g+.23*bubbles.g+.26*micro.g);
        color+=vec3(.29,.47,.48)*windFoam*(1.-white);
        color+=vec3(.085,.216,.205)*smoothstep(.12,.94,froth)*(.3+micro.g);
        color=mix(color,spray*min(1.07,.79+.28*micro.b+.16*net),max(veilFoam,white));
        float fire=exp(-abs(uv.x-burn.x+.087*(small.b-.5))*24.);
        color=mix(color,color*vec3(.32,.66,.94),night);
        if(polar>.5){
          color=mix(color*vec3(.44,.8,.97),vec3(.14,.53,.58),.21*fresnel);
          color+=vec3(.08,.64,.57)*(pow(glitter,.51)+.7*sunPath*fresnel);
          color+=vec3(.01,.82,.79)*(.04+lace*.67)*(turbulent+.42*bow);
          color+=vec3(.27,.75,.73)*(.12+.12*sin(world.z*.41+time*.77))*fresnel;
        }
        // Broken reflections along the sight line between the stern
        // gallery and the eye, modulated by the local wavelet slope.
        vec2 toEye=normalize(cameraPosition.xz-vec2(10.6,0.));
        vec2 atStern=world.xz-vec2(10.6,0.);
        float forward=dot(atStern,toEye);
        float lateral=dot(atStern,vec2(-toEye.y,toEye.x));
        float amber=exp(-.125*max(0.,forward))*smoothstep(-1.,.6,forward)*
          (1.-smoothstep(2.1,4.4,abs(lateral+3.6*(big.x-.5))));
        float windowLight=pow(max(.0,ray.y+.07),3.)*smoothstep(.13,.84,small.x);
        color+=vec3(1.,.48,.13)*amber*(.06+2.5*windowLight)*(1.-white);
        color+=burn.y*fire*vec3(1.,.35,.05)*(.24+small.g);
        vec3 horizon=mix(vec3(.41,.41,.39),vec3(.79,.55,.38),exp(-abs(uv.x-sun)*6.));
        horizon=mix(horizon,vec3(.155,.235,.28),max(night,polar));
        float veil=.92*smoothstep(62.,435.,dist)+.08*smoothstep(414.,901.,dist);
        veil+=.12*(big.g-.5)*smoothstep(32.,90.,dist)*(1.-veil);
        color=mix(color,horizon,clamp(veil,.0,1.));
        if(polar<.5 && dist>70.){
          vec2 delta=world.xz-vortices.xy;
          vec2 other=world.xz-vortices.zw;
          float r=sqrt(min(dot(delta,delta),dot(other,other)*1.63));
          float swept=1.-smoothstep(3.,12.,r+8.*(small.b-.51));
          float ring=.5+.5*cos(1.77*r-5.7*time+5.*swell.a);
          color=mix(color,vec3(.77,.77,.72),swept*(.23+.41*ring+.24*big.r));
        }
        gl_FragColor=vec4(color,1.);
        ${paint}
      }`
  });
  const grids=[[448,268],[326,192],[200,122]];
  const grid=i=>new PlaneGeometry(1,1,...grids[i]);
  const sea=new Mesh(grid(0),water);
  sea.frustumCulled=false;
  let current=0;
  return {
    sea,skyPlane,
    resize(renderer,tier) {
      renderer.getDrawingBufferSize(uniforms.screen.value);
      if(current!==tier){
        sea.geometry.dispose();sea.geometry=grid(tier);current=tier;
      }
    },
    advance(t,frame) {
      const {az,distance,width,offset,horizon,night,impact,battle,fireX,fireLight}=frame;
      uniforms.time.value=t;
      if(frame.cove)uniforms.shore.value.set(frame.cove.x,frame.cove.z);
      for(const spin of funnels)spin.visible=!frame.polar;
      uniforms.vortices.value.set(-153+8*Math.sin(.16*t),-20+6*Math.cos(.27*t),
        -102+6*Math.sin(.18*t),-144+8*Math.cos(.22*t));
      for (const [i,p] of uniforms.squad.value.entries()){
        const b=frame.hulls?.[i];
        if(b)p.set(b.position.x,b.position.z,b.scale.x,b.rotation.y);
        else p.z=0;
      }
      uniforms.gust.value=frame.gust;
      uniforms.polar.value=frame.polar?1:0;
      uniforms.night.value=night;
      uniforms.impact.value=impact;
      uniforms.burn.value.set(fireX,fireLight,0,0);
      uniforms.cameraPlane.value.set(Math.cos(az),Math.sin(az),width/distance,distance);
      uniforms.frame.value.set(offset,az,Math.min(.9,horizon),Math.min(.95,width/53));
      uniforms.sun.value=.735+offset*.54+.113*Math.sin(az+.93);
    }
  };
}
