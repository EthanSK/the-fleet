// ocean.js and aquarium.js use this lighting pass to preserve bright reflections and the transparent waterline. — GPT-6.3 Astra
import {
  HalfFloatType, NoBlending, ShaderMaterial, Vector2, WebGLRenderTarget
} from 'three';
import { meniscus, waterglass } from './cutaway.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Our sky, sea and smoke are painted in display colours. Convert once
// before blending them with the physically lit glTF materials. On direct
// rendering the same shader can write to an sRGB canvas. — GPT-6.3 Astra
export const paint = `
  gl_FragColor=sRGBTransferEOTF(max(gl_FragColor,vec4(0.)));
  #include <colorspace_fragment>
`;

// Only light above the threshold (lanterns, the setting sun and flashes)
// blooms. Draw the transparent waterline afterwards. Its clear pixels must
// still reveal the second camera, and never a black fullscreen rectangle. — GPT-6.3 Astra
export function lens(renderer,underwater=false){
  const hdr=renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  let target,bloom;
  const screen=new Vector2(),source={value:null};
  const quad=new FullScreenQuad(new ShaderMaterial({
    uniforms:{source,glass:{value:waterglass},viewport:{value:1}},
    depthTest:false,depthWrite:false,blending:NoBlending,
    vertexShader:`
      varying vec2 at;
      void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 at;
      uniform sampler2D source;
      ${underwater?meniscus:''}
      uniform float viewport;
      void main(){
        vec2 uv=at;
        ${underwater?`
        if(glass.z>1. && glass.w>-.13 && glass.w<1.){
          float x=at.x*glass.y;
          float d=(at.y-glass.w)*viewport/glass.z-profile(x);
          if(d<.13 && d>-.9){
            float lift=smoothstep(-.81,.17,d);
            float slope=profile(x+.004)-profile(x-.004);
            vec2 bending=vec2(slope*.24,(-d+.12)*.122);
            uv+=lift*(bending+.005*cos(93.*at.yx+glass.x));
          }
        }`:''}
        vec3 rgb=texture2D(source,uv).rgb;
        // Soften the brightest reflections without greying the blacks.
        vec3 high=max(rgb-.61,0.);
        rgb=min(rgb,vec3(.61))+high/(1.+2.25*high);
        vec2 p=at-.5;
        rgb*=1.-.16*smoothstep(.19,.51,dot(p,p));
        gl_FragColor=vec4(max(vec3(0.),rgb),1.);
        #include <colorspace_fragment>
      }`
  }));
  function release(){
    target?.dispose();target=undefined;source.value=null;
    bloom?.dispose();bloom=undefined;
  }
  function resize(tier){
    renderer.getDrawingBufferSize(screen);
    if(!hdr || tier===2){
      release();
      return;
    }
    const {x:w,y:h}=screen;
    const samples=tier===0?Math.min(renderer.capabilities.maxSamples,2):0;
    if(!target||target.samples!==samples){
      target?.dispose();
      target=new WebGLRenderTarget(w,h,{type:HalfFloatType,samples});
      source.value=target.texture;
    }else target.setSize(w,h);
    bloom??=new UnrealBloomPass(screen,underwater?.075:.18,.39,underwater?.87:.72);
    const k=tier===0?.68:.42;
    bloom.setSize(Math.max(64,Math.round(w*k)),Math.max(64,Math.round(h*k)));
  }

  function draw(scene,camera,edge){
    if(target){
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      bloom.render(renderer,null,target,0,false);
      renderer.setRenderTarget(null);
      quad.render(renderer);
    }else renderer.render(scene,camera);
    waterline(edge,camera);
  }
  function waterline(edge,camera){
    if(edge?.visible){
      renderer.autoClear=false;
      renderer.render(edge,camera);
      renderer.autoClear=true;
    }
  }
  return {resize,draw,waterline,release,
    depth(height,bottom){
      quad.material.uniforms.viewport.value=height;
      waterglass.w=1-bottom/height;
    }
  };
}
