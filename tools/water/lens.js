// ocean.js and aquarium.js use this lighting pass to preserve bright reflections and the transparent waterline. — GPT-6.3 Astra
import {
  HalfFloatType, NoBlending, ShaderMaterial, Vector2, WebGLRenderTarget
} from 'three';
import { contact, meniscus, waterglass } from './cutaway.js';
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
    uniforms:{source,contact:{value:contact},glass:{value:waterglass},viewport:{value:1}},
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
        float immersion=0.,reflection=0.;
        if(glass.z>1. && glass.w<1. && (at.y-glass.w)*viewport<glass.z+6.
           && (at.y-glass.w)*viewport> -240.){
          float depth=profile(at.x)*glass.z-(at.y-glass.w)*viewport;
          if(depth> -6. && depth<240.){
            immersion=exp(-max(0.,depth)/78.)*(1.-smoothstep(145.,240.,depth));
            float slope=profile(at.x+.003)-profile(at.x-.003);
            vec2 ripple=vec2(sin(at.x*56.+glass.x*1.7+depth*.04),cos(at.x*89.-glass.x+depth*.06));
            uv+=immersion*vec2(.16*slope+.003*ripple.x,-.022+.005*ripple.y);
            reflection=exp(-abs(depth)/46.)*(.46+.24*ripple.y);
          }
        }`:''}
        vec3 rgb=texture2D(source,uv).rgb;
        ${underwater?`
        rgb*=mix(vec3(1.),vec3(.26,.35,.39),immersion);
        rgb+=vec3(.038,.092,.098)*reflection;
        `:''}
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
