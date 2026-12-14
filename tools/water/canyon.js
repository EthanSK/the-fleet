// aquarium.js looks between two walls of the same basalt and limestone
// shelves as the corals in Reef.blend. — GPT-6.3 Astra
import { Group, Mesh, ShaderMaterial } from 'three';
import { fromReef } from './garden.js';
import { paint } from './lens.js';

// At depth the last warm light has gone. Colour follows the distance
// through the water, with faint, moving light on the upper ledges.
// Keep the empty middle of the channel for passing animals. — GPT-6.3 Astra
export function canyon(scene,rays){
  const material=new ShaderMaterial({
    uniforms:rays,transparent:true,depthWrite:true,
    vertexShader:`
      varying vec3 rock;
      varying float light;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        rock=vec3(p.x,position.y,p.z);
        light=dot(normalize(normalMatrix*normal),vec3(-.28,.88,.34));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 rock;
      varying float light;
      uniform float clock,depth,polar;
      void main(){
        float x=rock.x*.043;
        float slant=.43+.28*sin(3.*x+clock*.23)+.15*sin(8.2*x-clock*.29+rock.y*.27);
        float sun=pow(max(.0,light),2.)*slant;
        float haze=smoothstep(36.,100.,-rock.z);
        vec3 shadow=vec3(.005,.064,.094);
        vec3 blue=vec3(.019,.163,.226);
        vec3 c=mix(shadow,blue,.5*haze+.16*(light+.73));
        c+=vec3(.066,.154,.161)*sun;
        c*=.42+1.02*exp(-.73*depth);
        c+=polar*vec3(.0,.004,.042);
        float opacity=(.81-.36*haze)*smoothstep(-.27,.5,depth);
        gl_FragColor=vec4(c,opacity);
        ${paint}
      }`
  });
  const ledges=['Atoll','AtollB'].map(name=>fromReef(name).body.children
    .filter(o=>/^(Basalt|Encrusted|Sea_fans)/.test(o.name)).map(o=>o.geometry));
  const shelves=[];
  for(const side of [-1,1])for(const z of [-56,-25]){
    const far=z< -40;
    const scale=1-z/28;
    for(let n=0;n<7;n++){
      const angle=n*7.34+side*5.72+z;
      const shelf=new Group();
      for(const geometry of ledges[(n+Number(far))%2]){
        const mesh=new Mesh(geometry,material);
        mesh.renderOrder=-1;
        shelf.add(mesh);
      }
      shelf.rotation.set(.11*Math.sin(angle),angle,.13*Math.cos(angle));
      scene.add(shelf);
      const height=23.78*scale;
      const base=(.84-n*.41+.16*Math.sin(angle))*height;
      const edge=side*(far?.51:.557)*scale;
      const size=(far?.135:.116)*scale*(1+.13*Math.sin(angle*3.1));
      shelves.push({shelf,height,base,z,edge,size});
    }
  }
  // Vertical travel is in world units. Distant shelves move less across
  // the screen than those at the camera, even on tall narrow screens.
  return ({span,offset})=>{
    for(const {shelf,height,base,z,edge,size} of shelves){
      const y=base+offset*17.6;
      shelf.visible=Math.abs(y)<height*1.26;
      if(!shelf.visible)continue;
      const width=size*span;
      shelf.position.set(span*edge,y,z);
      shelf.scale.set(width,.257*height,Math.min(width,.216*height));
    }
  };
}
