// rivals.js keeps the three friendly ships, selection and incoming fire together so a shield protects the right ship. — GPT-6.3 Astra
import {
  AdditiveBlending, BoxGeometry, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  Object3D, PointLight, ShaderMaterial, SphereGeometry, Vector3
} from 'three';
import { flashRing, streak } from './light.js';
import { flagship } from './flagship.js';

// A barrier belongs to the selected ship. It fades on visible time and
// gives a distinct light burst when it actually intercepts something. — GPT-6.3 Astra
export function defence(){
  let active=0,protecting=-1,selected=0,missile,impact,wait=5;
  return {
    select(i){selected=i;},
    raise(){protecting=selected;active=3.5;},
    tick(dt,foe){
      wait-=dt;
      active=Math.max(0,active-dt);
      if(!active)protecting=-1;
      if(impact&&(impact.age+=dt)>1.6)impact=undefined;
      if(missile){
        missile.age+=dt;
        const block=protecting===missile.dest;
        if(missile.age>=(block?1.85:2.5)){
          impact={dest:missile.dest,source:missile.source,block,age:0};
          missile=undefined;
        }
      }
      if(!missile&&wait<=0&&foe){
        missile={age:0,dest:selected,source:foe};
        wait=7+2*Math.cos(foe.z);
      }
      return {active,protecting,selected,missile,impact};
    }
  };
}

// Ethan's shield is a small arc between ship and incoming shot. The
// mesh, hit position and escaping pixels share the same arc. — GPT-6.3 Astra
const crossing=.44,shards=106,fragments=196;
const span=.64,rise=.32;
export function shieldPatch(){
  return new SphereGeometry(1,44,22,Math.PI/2-span,2*span,Math.PI/2-rise,2*rise);
}
export const sparks=Array.from({length:shards},(_,i)=>{
  const lon=span*(2*((i*.618034)%1)-1),lat=rise*(2*(i+.5)/shards-1);
  const normal=new Vector3(Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon));
  return {normal,arrival:Math.acos(normal.z)/Math.hypot(span,rise)*crossing};
});

export function intercept(source,boat,out){
  const u=.74;
  return out.copy(boat.position).sub(source).multiplyScalar(u).add(source)
    .addScaledVector(up,4*(1-u)+u*4*boat.scale.x+34*u*(1-u));
}
const up=new Vector3(0,1,0);

function forceField(){
  const mat=new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,
    uniforms:{time:{value:0},energy:{value:0},sweep:{value:-1}},
    vertexShader:`
      centroid varying vec3 local;
      centroid varying vec2 border;
      void main(){
        local=position;
        vec4 p=modelViewMatrix*vec4(position,1.);
        border=uv*2.-1.;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float time,energy,sweep;
      centroid varying vec3 local;
      centroid varying vec2 border;
      void main(){
        float longitude=dot(local.xz,local.xz)>1.e-12?atan(local.x,local.z):0.;
        vec2 x=vec2(longitude,asin(clamp(local.y,-1.,1.)))*(16./3.14159);
        x.x*=2.;
        vec2 s=vec2(1.,1.73205);
        vec2 a=mod(x,s)-s*.5,b=mod(x+s*.5,s)-s*.5;
        vec2 cell=dot(a,a)<dot(b,b)?a:b;
        vec2 p=abs(cell);
        float line=smoothstep(.457,.485,max(p.x,dot(p,vec2(.5,.866025))));
        float pulse=exp(-28.*abs(local.y-(mod(time*1.23,2.4)-1.2)));
        vec2 gap=1.-abs(border);
        float edge=min(gap.x,gap.y*.5);
        float rim=exp(-max(0.,edge)*64.)+.28*exp(-abs(edge-.039)*130.);
        vec3 glow=mix(vec3(.045,.37,1.),vec3(.29,1.,.95),rim+pulse);
        float shine=.096+1.6*rim+.39*line+.43*pulse;
        if(sweep>=0.){
          float arc=acos(clamp(normalize(local).z,-1.,1.))/.716;
          float dt=sweep-arc;
          float ring=exp(-abs(dt)*28.);
          float tail=exp(-abs(dt-.078)*12.);
          float node=fract(sin(dot(x-cell,vec2(5.39,9.17)))*83.045);
          float arcs=ring+tail*(.14+.8*line+.57*smoothstep(.64,.97,node));
          float charge=(arcs+.12*exp(-sweep*5.))*(1.-smoothstep(.91,1.31,sweep));
          glow+=charge*vec3(.34,1.52,2.41);
          shine+=charge*(.27+.81*line);
        }
        gl_FragColor=vec4(glow,energy*shine);
      }`
  });
  const mesh=new Mesh(shieldPatch(),mat);
  mesh.renderOrder=4;
  return mesh;
}

// Keep a staggered formation in the world. Turning the camera must
// never drag an escort across the deck. — GPT-6.3 Astra
export function station(i,t){
  return {
    x: (i?-12.7:15.9)+Math.sin(t*.22+i*2)*.87,
    z: (i?11.8:-5.14)+Math.sin(t*.25+i*1.6)*.67,
    scale:i?.426:.366,
    yaw:.094*Math.sin(t*.39+(i?1:-1))
  };
}

export function squadron(image,deck){
  const group=new Group();
  const escorts=['teal','ivory'].map(name=>flagship(image,false,name));
  group.add(...escorts.map(e=>e.ship));
  const shield=forceField(),control=defence();
  const comet=streak(group),ray=streak(group,true);
  const wave=flashRing(group,true);
  const pixels=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial({
    blending:AdditiveBlending,transparent:true,depthWrite:false
  }),fragments+shards);
  const point=new Vector3(),chip=new Object3D(),paint=new Color();
  const flash=new PointLight(0x25faff,0,38,1.45);
  pixels.frustumCulled=false;
  group.add(shield,pixels,flash);
  const btn=deck.querySelector('[data-shield]');
  const hint=deck.querySelector('.hint');
  const sailingTip=hint.textContent;
  const choices=Array.from(deck.querySelectorAll('[data-friend]'));
  const bearing=new Vector3(),interception=new Vector3();
  for(const [index,button] of choices.entries()){
    button.addEventListener('click',()=>{if(!paused)select(index);});
  }
  function hover(i){
    for(const [n,button] of choices.entries()){
      if(button.classList.contains('aimed')!==(n===i))button.classList.toggle('aimed',n===i);
    }
  }
  let active=0,since=0,lastHits=0,paused=false;
  const lastPoint=new Vector3();
  function select(n){
    active=n;
    control.select(n);since=0;
    for(const [i,button] of choices.entries())set(button,'aria-pressed',String(i===n));
  }
  function raise(){if(!paused&&!deck.classList.contains('ashore'))control.raise();}
  function set(el,name,value){
    if(el.getAttribute(name)!==value)el.setAttribute(name,value);
  }
  btn.addEventListener('click',raise);
  deck.addEventListener('keydown',e=>{
    if(paused||deck.classList.contains('ashore')||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='KeyS')raise();
    if(/^Digit[1-3]$/.test(e.code))select(+e.code.at(-1)-1);
  });
  const allies=[];
  // Read the selected ship at the actual click, even when a keyboard
  // selection arrived after the last frame was drawn. Keep this distinct
  // from its moving model for the lifetime of the shot.
  function origin(){
    const boat=allies[active];
    if(!boat)return;
    return {x:boat.position.x,z:boat.position.z,y:boat.position.y+4*boat.scale.x,friend:active};
  }
  function advance(t,f,camera,ship,sample,add,hits,docking=false){
    allies[0]=ship;
    for(let i=0;i<2;i++){
      const escort=escorts[i],b=escort.ship;
      const {x,z,scale,yaw}=station(i,t);
      const heel=sample(x,z,t-.09,scale,yaw);
      b.position.set(x,heel.y-.32,z);
      b.rotation.set(heel.roll,yaw,heel.pitch,'YXZ');
      b.scale.setScalar(scale);
      escort.advance(t+i*3.3,f);
      allies[i+1]=b;f.hulls.push(b);
      for(let j=0;j<26;j++){
        const u=(t*1.16+j*.236)%1;
        add(x+(u-.26)*9,heel.y+scale*10.4+u*2,z+Math.sin(j*83)*u,.7+2.1*u,1,(1-u)*.31,u+4*j);
        for(const d of [-1,1])add(x-5+u*8,heel.y+(u*8-5)*Math.sin(heel.pitch)+.98*Math.sin(3*u)+.31*Math.sin(j),z+d*(1+u*2.4),
          .08+.19*u,0,(1-u)*.73,u);
      }
    }
    if(docking)return;
    since+=f.dt;
    for(const [i,v] of allies.entries()){
      const sc=v.scale.x;
      point.copy(v.position);point.y+=6*sc;point.project(camera);
      if(point.z>1||point.z<0)continue;
      const size=camera.zoom*sc/(f.width*(v.position.distanceTo(camera.position)/f.distance));
      hits.push({model:v,x:.5+.5*point.x,y:.5-.5*point.y,w:9.8*size,h:8.3*size*camera.aspect,friend:i,depth:point.z});
    }
    const foe=hits.find(h=>h.target&&h.x>.1&&h.x<.97&&h.y<.86);
    const {active:power,protecting,missile,impact}=control.tick(f.dt,foe?.source);
    const incoming=missile?.dest===active;
    const label=['Flagship','Teal escort','Ivory escort'];
    let advice=since<1.4?label[active]+' selected':sailingTip;
    if(missile&&protecting!==missile.dest)advice=label[missile.dest]+' under fire · Shield';
    else if(impact?.block&&impact.age<1)advice='Intercepted';
    else if(power)advice=label[protecting]+' shielded';
    if(hint.textContent!==advice)hint.textContent=advice;
    set(btn,'aria-pressed',String(power>0&&protecting===active));
    if(btn.classList.contains('alert')!==!!(incoming&&protecting!==active))btn.classList.toggle('alert');
    shield.visible=power>0;
    const field=shield.material.uniforms;
    field.sweep.value=-1;
    if(power>0){
      const boat=allies[protecting],k=boat.scale.x;
      const envelope=Math.min(1,power*2);
      const expand=1-Math.pow(Math.max(0,1-4*(3.5-power)),3);
      shield.position.copy(boat.position);shield.position.y+=6*k;
      const from=missile?.dest===protecting?missile.source:
        impact?.block&&impact.dest===protecting&&impact.age<.86?impact.source:foe?.source;
      if(from)intercept(from,boat,interception);
      else interception.copy(shield.position).addScaledVector(bearing.set(-10,8,-6),k);
      shield.lookAt(interception);
      shield.scale.setScalar(shield.position.distanceTo(interception)*(.68+.32*expand));
      field.time.value=t;
      field.energy.value=envelope;
    }
    pixels.count=0;flash.intensity=0;
    comet.hide();ray.hide();wave.hide();
    if(missile){
      const to=allies[missile.dest],from=missile.source;
      const u=missile.age/2.5;
      const source={...from,y:from.y+4};
      const dest=point.copy(to.position);dest.y+=4*to.scale.x;
      comet.draw(source,dest,u,.29,34,1.31);
      lastPoint.copy(source).lerp(dest,u);
      lastPoint.y+=u*(1-u)*34;
      const {x,y,z}=lastPoint;
      add(x,y,z,2.7,4.34,1,t*.83);
      add(x,y,z,4.4,3.56,.42,t);
      if(missile.dest===protecting&&u>.51){
        ray.draw(dest,lastPoint,1,1,0,1.31,Math.min(1,(u-.51)*6.));
      }
    }
    if(impact){
      const {dest,block,age}=impact;
      const centre=allies[dest];
      if(block)intercept(impact.source,centre,lastPoint);
      else lastPoint.copy(centre.position).y+=5*centre.scale.x;
      if(impact!==lastHits){
        impact.at=lastPoint.clone();
        lastHits=impact;
      }
      const at=impact.at;
      if(block){
        const origin=point.copy(centre.position);origin.y+=4*centre.scale.x;
        wave.show(at.x,at.y,at.z,age,.79);
        ray.draw(origin,at,1,1,0,1.53,Math.exp(-7*age));
      }
      flash.position.copy(at);flash.color.set(block?0x30eeff:0xff6209);
      flash.intensity=340*Math.exp(-6*age);
      for(let j=0;j<fragments;j++){
        const d=(age+.01)*(3+j%20),a=j*2.39996;
        chip.position.set(at.x+d*Math.cos(a),at.y+d*Math.sin(a)-8*age*age,at.z+d*Math.sin(j*4.3));
        chip.scale.setScalar((.08+(j%9)*.046)*Math.max(0,1-age*.86));
        chip.rotation.set(a+age*4,a*.5,age*3);
        chip.updateMatrix();pixels.setMatrixAt(j,chip.matrix);
        pixels.setColorAt(j,paint.setHex(block?[0xb3fffc,0x0cbbff,0x6671ff][j%3]:[0xff8724,0xff4101,0xffe29a][j%3]));
      }
      pixels.count=fragments;
      if(block&&protecting===dest&&age<crossing+.4){
        field.sweep.value=age/crossing;
        // Release each pixel when the wave reaches it. Attach the
        // origin to the heaving deck, independent of the camera.
        for(let j=0;j<shards;j++){
          const life=(age-sparks[j].arrival)/.4;
          if(life<0||life>=1)continue;
          const k=centre.scale.x;
          const r=shield.scale.x+life*(1.8+j%8*.47)*k;
          chip.position.copy(sparks[j].normal).applyQuaternion(shield.quaternion).multiplyScalar(r).add(shield.position);
          chip.position.y-=life*life*1.5*k;
          chip.scale.setScalar((.09+.05*(j%5))*(1-life)*Math.sqrt(k));
          chip.rotation.set(.71*j+life,life*3,j+life*6);
          chip.updateMatrix();pixels.setMatrixAt(pixels.count,chip.matrix);
          paint.setHex([0x8afaff,0x17dbff,0x345cf9][j%3]).multiplyScalar(2.8-1.9*life);
          pixels.setColorAt(pixels.count++,paint);
        }
      }
      pixels.instanceMatrix.needsUpdate=pixels.instanceColor.needsUpdate=true;
      if(!block)for(let j=0;j<64;j++){
        const q=j/64;
        const x=at.x*(1-q)+centre.position.x*q;
        const y=at.y*(1-q)+(centre.position.y+5*centre.scale.x)*q;
        const z=at.z*(1-q)+centre.position.z*q;
        add(x+2*Math.sin(j),y+age*6,z+Math.cos(j)*2,2+age,4.1-age*1.2,.6*Math.exp(-2*age),q+age);
      }
    }
  }
  return {advance,select,hover,origin,group,get selected(){return active;},pause(value){paused=value;}};
}
