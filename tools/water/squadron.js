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
          impact={dest:missile.dest,block,age:0};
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

// The contact can be behind the sails. Carry the burst around the dome
// at the same speed as the sparks so it reads from either side.
// The distance between the two poles is half a great circle. — GPT-6.3 Astra
const crossing=.74,shards=216,fragments=244;
const sparks=Array.from({length:shards},(_,i)=>{
  const y=1-2*(i+.5)/shards,r=Math.sqrt(1-y*y),a=i*2.39996;
  return new Vector3(r*Math.cos(a),y,r*Math.sin(a));
});

export function ripples(contact,centre){
  const axis=contact.clone().sub(centre).normalize();
  const arrival=sparks.map(n=>Math.acos(Math.min(1,Math.max(-1,axis.dot(n))))*crossing/Math.PI);
  return {axis,arrival};
}

function forceField(){
  const mat=new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,
    uniforms:{time:{value:0},energy:{value:0},contact:{value:new Vector3()},sweep:{value:-1}},
    vertexShader:`
      centroid varying vec3 local;
      centroid varying float edge;
      void main(){
        local=position;
        vec4 p=modelViewMatrix*vec4(position,1.);
        edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float time,energy,sweep;
      uniform vec3 contact;
      centroid varying vec3 local;
      centroid varying float edge;
      void main(){
        // At a multisampled triangle boundary the pixel centre may be
        // outside the sphere. One invalid rim value spread through the glow
        // into a black square. Bound both angles and the fractional power
        // here, after interpolation. Found and fixed by GPT-6.3 Astra.
        float longitude=dot(local.xz,local.xz)>1.e-12?atan(local.x,local.z):0.;
        vec2 x=vec2(longitude,asin(clamp(local.y,-1.,1.)))*(16./3.14159);
        x.x*=2.;
        vec2 s=vec2(1.,1.73205);
        vec2 a=mod(x,s)-s*.5,b=mod(x+s*.5,s)-s*.5;
        vec2 cell=dot(a,a)<dot(b,b)?a:b;
        vec2 p=abs(cell);
        float line=smoothstep(.457,.485,max(p.x,dot(p,vec2(.5,.866025))));
        float pulse=exp(-28.*abs(local.y-(mod(time*1.23,2.4)-1.2)));
        float rim=pow(clamp(edge,0.,1.),2.7);
        vec3 glow=mix(vec3(.045,.37,1.),vec3(.29,1.,.95),rim+pulse);
        float shine=.044+.77*rim+.34*line+.35*pulse;
        if(sweep>=0.){
          float arc=acos(clamp(dot(normalize(local),contact),-1.,1.))/3.14159;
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
  const mesh=new Mesh(new SphereGeometry(1,64,44),mat);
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
  let active=0,since=0,lastHits=0,paused=false;
  const lastPoint=new Vector3();
  function select(n){
    active=n;
    control.select(n);since=0;
    if(n!==0)control.raise();
  }
  function raise(){if(!paused)control.raise();}
  function set(el,name,value){
    if(el.getAttribute(name)!==value)el.setAttribute(name,value);
  }
  btn.addEventListener('click',raise);
  deck.addEventListener('keydown',e=>{
    if(paused||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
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
  function advance(t,f,camera,ship,sample,add,hits){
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
    since+=f.dt;
    for(const [i,v] of allies.entries()){
      const sc=v.scale.x;
      point.copy(v.position);point.y+=6*sc;point.project(camera);
      if(point.z>1||point.z<0)continue;
      const size=sc/(f.width*(v.position.distanceTo(camera.position)/f.distance));
      hits.push({model:v,x:.5+.5*point.x,y:.5-.5*point.y,w:9.8*size,h:8.3*size*camera.aspect,friend:i,depth:point.z});
    }
    const foe=hits.find(h=>h.target&&h.x>.1&&h.x<.97&&h.y<.86);
    const {active:power,protecting,missile,impact}=control.tick(f.dt,foe?.source);
    const incoming=missile?.dest===active;
    const label=['Flagship','Teal escort','Ivory escort'];
    let advice=since<2.35?label[active]+' selected':'Drag to look · Click a friendly ship or red sails';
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
      shield.scale.setScalar((13.75+.17*Math.sin(9*t))*k*expand);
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
      if(!block)lastPoint.copy(centre.position).y+=5*centre.scale.x;
      if(impact!==lastHits){
        impact.at=lastPoint.clone();
        if(block)impact.ripples=ripples(impact.at,shield.position);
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
        const {axis,arrival}=impact.ripples;
        field.contact.value.copy(axis);
        field.sweep.value=age/crossing;
        // Release each pixel when the wave reaches it. Attach the
        // origin to the heaving deck, independent of the camera.
        for(let j=0;j<shards;j++){
          const life=(age-arrival[j])/.4;
          if(life<0||life>=1)continue;
          const k=centre.scale.x;
          const r=shield.scale.x+life*(1.8+j%8*.47)*k;
          chip.position.copy(shield.position).addScaledVector(sparks[j],r);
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
  return {advance,select,origin,group,get selected(){return active;},pause(value){paused=value;}};
}
