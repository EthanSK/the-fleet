// ocean.js calls this to wrap bow waves, breaking spray and the wake around the hull. — GPT-6.3 Astra
import {
  DataTexture, DoubleSide, Float32BufferAttribute, Mesh, PlaneGeometry, LinearFilter,
  LinearMipmapLinearFilter, RepeatWrapping, ShaderMaterial, Vector3
} from 'three';
import { paint } from './lens.js';
import { surface } from './swell.js';

// A tile of foam cells generated once, with mipmaps. R holds the open
// interiors, G the seams, B the variation from one bubble to another.
// Advect several sizes independently in the wake. — GPT-6.3 Astra
export function bubbles(){
  const n=384,tiles=29;
  let state=193590;
  const rand=()=>((state=Math.imul(state,16807)>>>0)/4294967296);
  const points=Array.from({length:tiles*tiles},()=>[.05+.9*rand(),.05+.9*rand(),rand()]);
  const bytes=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x*tiles/n,v=y*tiles/n;
    let a=8,b=8,r=0;
    const j=Math.floor(v),i=Math.floor(u);
    for(let h=j-1;h<=j+1;h++)for(let w=i-1;w<=i+1;w++){
      const p=points[((h+tiles)%tiles)*tiles+(w+tiles)%tiles];
      const d=(w+p[0]-u)**2+(h+p[1]-v)**2;
      if(d<a){b=a;a=d;r=p[2];}
      else if(d<b)b=d;
    }
    const k=(x+n*y)*4;
    bytes[k]=255*Math.min(1,Math.sqrt(a)*1.3);
    bytes[k+1]=255*Math.exp(-6.6*(Math.sqrt(b)-Math.sqrt(a)));
    bytes[k+2]=255*r;
    bytes[k+3]=255*rand();
  }
  const texture=new DataTexture(bytes,n,n);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Match the waterline in Flagship.blend, including the broad gallery
// and the narrow cutwater in front of the paddle boxes. — GPT-6.3 Astra
export function halfBeam(x){
  const u=Math.min(1,Math.max(0,(x+10.8)/21.3));
  return 4.43*Math.sqrt(Math.max(.0001,1-(1-u)**3.1))*(1-.235*u**6);
}

// Water intersects the curved hull, climbs the shoulders of the bow
// and curls outward. Each cross-section has its own breaking height
// and length depending on the current water level and the pitch of the
// moving ship. Droplets can now escape a continuous sheet. — GPT-6.3 Astra
export function bowWash(texture){
  const n=125,m=20,point=new Vector3();
  const mat=new ShaderMaterial({
    uniforms:{clock:{value:0},cells:{value:texture},night:{value:0},wake:{value:1}},
    side:DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      varying vec2 st;
      varying float light;
      attribute float force;
      void main(){
        st=uv;
        light=force;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      varying float light;
      uniform sampler2D cells;
      uniform float clock,night,wake;
      void main(){
        vec2 u=vec2(st.x-.48*clock,st.y-.69*clock);
        u.x+=.017*sin(u.y*19.-u.x*24.)+.012*cos(u.x*45.+clock);
        vec4 a=texture2D(cells,u*vec2(.62,.14));
        vec4 b=texture2D(cells,u*vec2(1.8,.49)+a.rg*.012);
        vec4 c=texture2D(cells,u*vec2(4.1,.84)+b.bg*.022);
        float mist=.39*a.b+.37*b.b+.24*c.b;
        float fray=.62*mist+.25*a.g+.19*b.g+.12*c.g;
        float edge=st.y+1.76*(fray-.35);
        float opacity=smoothstep(.16,.76,edge)*smoothstep(0.,.11,st.y);
        opacity*=smoothstep(.015,.39,1.-st.y)*(.39+.39*mist);
        // Break up the crest well before the geometric fold. A smooth
        // strip across the rolled-over lip used to read as a pane of glass.
        float holes=smoothstep(.22,.58,.45*mist+.38*b.b+.17*c.b);
        float tatter=smoothstep(.013,.21,.35+.32*holes+.47*fray-st.y);
        opacity*=smoothstep(.13,.58,fray)*mix(1.,holes*tatter,smoothstep(.16,.55,st.y));
        opacity*=.8+.2*c.b;
        opacity*=smoothstep(.0,.06,st.x)*(1.-smoothstep(.68,1.,st.x));
        vec3 foam=mix(vec3(.11,.55,.59),vec3(.95,.945,.89),clamp(1.54*fray+.29*st.y,0.,1.));
        foam*=.87+.21*mist;
        foam*=mix(vec3(1.),vec3(.41,.83,1.12),night);
        gl_FragColor=vec4(foam,wake*opacity*min(1.,light));
        ${paint}
      }`
  });
  function flank(side){
    const g=new PlaneGeometry(1,1,n,m);
    const {position}=g.attributes;
    const force=new Float32BufferAttribute(new Float32Array(position.count),1);
    g.setAttribute('force',force);
    const mesh=new Mesh(g,mat);
    mesh.frustumCulled=false;
    mesh.renderOrder=2;
    function advance(t,ship,f,level){
      for(let i=0;i<=n;i++){
        const u=i/n,x=-10.66+u*23.24;
        const beam=halfBeam(x);
        point.set(x,0,side*beam*.91).applyMatrix4(ship.matrixWorld);
        const base=level(point.x,point.z,t,7);
        const depth=base-point.y;
        const hit=Math.max(.05,Math.min(1.18,(depth+2.4)*.42));
        const shoulder=Math.exp(-u*4.65)*(.78+f.impact*1.64);
        const paddle=Math.exp(-Math.abs(x-1.17)*.84);
        const stern=Math.pow(u,8);
        const flow=t*8.-x+side*4.7;
        const strength=hit*(.49+shoulder+.62*paddle+.62*stern);
        const breakUp=.89+.26*Math.sin(flow*1.3)+.155*Math.sin(flow*3.1+t*1.21)+.09*Math.cos(6.9*flow);
        for(let j=0;j<=m;j++){
          const a=1-j/m,k=i+j*(n+1);
          const lift=(.16+2.94*Math.tanh(strength*.336))*breakUp;
          const curl=.075*Math.cos(11.51*x+flow+a*6.2)+.16*Math.sin(6.74*x+flow+.35*side);
          const outward=(1.1+strength*1.17)*a*a*(1.+a*curl);
          const px=point.x+a*(.62+strength*1.18);
          const pz=point.z+side*(outward-.32);
          position.setXYZ(k,px,base-.27+lift*a*(3.1-2.66*a+curl*a)+.23*Math.sin(flow+a*19.)*a,pz);
          force.setX(k,strength);
        }
      }
      position.needsUpdate=force.needsUpdate=true;
    }
    return {mesh,advance};
  }
  const port=flank(-1),starboard=flank(1);
  return {
    meshes:[port.mesh,starboard.mesh],
    advance(time,ship,f,level=surface){
      mat.uniforms.clock.value=time;
      mat.uniforms.wake.value=f.cove.wash;
      mat.uniforms.night.value=f.night;
      port.advance(time,ship,f,level);
      starboard.advance(time,ship,f,level);
    }
  };
}
