// rivals.js and squadron.js use these brief rings and trails for hits and shield interceptions. — GPT-6.3 Astra
import {
  AdditiveBlending, Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3
} from 'three';

// The path is a camera-facing, continuously curved strip. Interception
// swaps the amber wake for a blue-white flash linking ship and shield.
// Its thickness is in world units, so it foreshortens naturally. — GPT-6.3 Astra
export function streak(group,blue=false) {
  const uniforms={
    start:{value:new Vector3()},end:{value:new Vector3()},front:{value:0},
    tail:{value:0},lift:{value:0},width:{value:1},power:{value:1},
    tint:{value:new Color(blue?0x24caff:0xff7614)}
  };
  const mesh=new Mesh(new PlaneGeometry(1,1,36,1),new ShaderMaterial({
    transparent:true,blending:AdditiveBlending,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    uniforms,
    vertexShader:`
      varying vec2 local;
      uniform vec3 start,end;
      uniform float front,tail,lift,width;
      void main(){
        local=vec2(uv.x,uv.y*2.-1.);
        float u=mix(tail,front,uv.x);
        vec3 p=mix(start,end,u);
        p.y+=u*(1.-u)*lift;
        vec4 view=modelViewMatrix*vec4(p,1.);
        vec3 tangent=end-start;
        tangent.y+=(1.-2.*u)*lift;
        vec3 dir=mat3(modelViewMatrix)*tangent;
        vec2 projected=dir.xy-view.xy*(dir.z/view.z);
        vec2 side=normalize(vec2(-projected.y,projected.x)+.000001);
        view.xy+=side*local.y*width*(.39+.61*uv.x);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 local;
      uniform float power;
      uniform vec3 tint;
      void main(){
        float x=local.x,r=abs(local.y);
        float tip=exp(-48.*abs(x-.96));
        float core=1.-smoothstep(.014,.11+.32*tip,r);
        float bloom=exp(-4.6*r)*(1.-smoothstep(.69,1.,r));
        float pulse=smoothstep(0.,.93,x);
        vec3 light=core*mix(tint,vec3(.985,.98,.88),.72)*2.8+tint*bloom*1.7;
        float fade=power*(.08+.92*pulse+.61*tip)*smoothstep(0.,.2,x)*(1.-smoothstep(.975,1.,x));
        gl_FragColor=vec4(light,fade);
        #include <colorspace_fragment>
      }`
  }));
  group.add(mesh);
  mesh.visible=mesh.frustumCulled=false;
  mesh.renderOrder=6;
  return {
    hide(){mesh.visible=false;},
    draw(start,end,progress,length,lift,radius,power=1){
      mesh.visible=power>.01&&progress>.001;
      uniforms.start.value.copy(start);uniforms.end.value.copy(end);
      uniforms.front.value=progress;
      uniforms.tail.value=Math.max(0,progress-length);
      uniforms.lift.value=lift;
      uniforms.width.value=radius;
      uniforms.power.value=power;
    }
  };
}

// A short shock front carries a white-hot centre through the firelight.
// The second, broken ring expands through debris and water vapour. — GPT-6.3 Astra
export function flashRing(group,blue=false){
  const energy={value:0},age={value:0};
  const ring=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,blending:AdditiveBlending,
    uniforms:{energy,age,tint:{value:new Color(blue?0x04dfff:0xff660f)}},
    vertexShader:`
      varying vec2 at;
      void main(){
        at=position.xy;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 at;
      uniform float energy,age;
      uniform vec3 tint;
      void main(){
        float r=length(at);
        if(r>1.)discard;
        float a=r>1.e-6?atan(at.y,at.x):0.;
        float shred=sin(a*31.+.48*sin(a*69.)+age*17.)*.56+sin(a*17.-age*3.)*.25;
        float crest=.52+.3*age+.017*shred;
        float rim=exp(-abs(r-crest)*43.)*(.27+.23*shred);
        rim+=.18*exp(-abs(r-crest+.12)*12.);
        float glow=exp(-r*4.9)*4.6;
        float streak=exp(-abs(at.y)*119.)*exp(-abs(at.x)*2.7)*1.85;
        vec3 c=mix(tint,vec3(.96,1.,.98),.12+.63*exp(-r*4.));
        gl_FragColor=vec4(c*(glow+streak+rim),energy*(1.-smoothstep(.74,1.,r)));
        #include <colorspace_fragment>
      }`
  }));
  group.add(ring);
  ring.renderOrder=7;
  ring.visible=false;
  return {
    hide(){ring.visible=false;},
    show(x,y,z,t,scale){
      ring.visible=t>=0&&t<.68;
      ring.position.set(x,y,z);
      ring.scale.setScalar((3.+20.*(1.-Math.exp(-5.8*t)))*scale);
      energy.value=1.94*Math.exp(-5.7*t);
      age.value=t;
    }
  };
}
