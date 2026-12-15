// ocean.js keeps one battle across every version so switching seas preserves the score, target and outgoing shots. — GPT-6.3 Astra
import { BoxGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D, Raycaster, Vector3 } from 'three';
import { firelight } from './fire.js';
import { flashRing, streak } from './light.js';
import { encounter } from './encounter.js';
import { flagship } from './flagship.js';
import { harbour } from './island.js';
import { squadron } from './squadron.js';
import { wildlife } from './wildlife.js';
import { lineOfSight, marker } from './sight.js';
import { trim, bearing as direction, surface } from './swell.js';

// Plot each approach in world space, keeping the ship clear of every place
// the camera can orbit. A port ship used to pass right through the camera
// when the viewer looked ahead. A given lane keeps its apparent offset.
// — GPT-6.3 Astra
export function approach(target,index,t,{distance,width,offset,formation=offset}){
  const {lane,age,phase,side,generation}=target;
  const intro=phase==='approach'?Math.min(1,age/1.4):1;
  const bearing=direction(side),rx=Math.cos(bearing),rz=Math.sin(bearing);
  const slot=(lane?.334:-.348)*(side>0||(!side&&generation%2)?-1:1);
  const slope=(slot+.031*Math.sin(t*.46+index))*Math.min(69,width*(1-2*formation))/distance;
  const turn=slope*slope;
  // across = slope * (distance + far). Solve across² + far² = radius²
  // to leave space even for the mast and the last flying sections.
  const radius=distance+18+lane*4;
  const floor=(Math.sqrt((1+turn)*radius*radius-turn*distance*distance)-turn*distance)/(1+turn);
  const cruising=Math.max(30+lane*11,floor+4);
  const far=cruising+4*Math.sin(.24*t+index)+31*(1-intro)**2;
  const across=slope*(distance+far);
  const x=rx*across+rz*far,z=rz*across-rx*far;
  const scale=((lane?.55:.65)+.047*Math.sin(generation*7+index))*
    Math.min(1.36,(distance+cruising)/(distance+30+lane*11));
  const angle=bearing+.29*Math.sin(t*.36+lane)+side*.17;
  return {x,z,far,angle,scale,rx,rz};
}

// Only one game and one set of listeners, even when switching seas mid-shot.
// The fleet of red sails reuses one rig with breakable sections. — GPT-6.3 Astra
export function rivals(hero,image,engine,cells,island) {
  const deck=hero.querySelector('.deck');
  const tally=deck.querySelector('output'),fire=deck.querySelector('[data-fire]');
  const toggle=deck.querySelector('[data-voyage]'),bearings=deck.querySelectorAll('[data-view]');
  const allies=squadron(image,deck);
  const game=encounter(),group=new Group(),hits=[];
  const port=harbour(deck,island,game.look),world=new Group();
  world.add(group,port.group);
  const life=wildlife(cells);
  const enemies=game.tick(0).targets.map(()=>flagship(image,true));
  const ships=enemies.map(r=>r.ship);
  const debris=new InstancedMesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({color:0x994c1f}),420);
  debris.frustumCulled=false;
  group.add(...ships,debris,allies.group,life.group);
  // No click cooldown. A burst can contain more shots than a render frame.
  // Keep a trail per live shot, reusing the meshes after impact. — GPT-6.3 Astra
  const trails=[],splashes=[];
  function trail(i){
    return trails[i]??=streak(group);
  }
  const flares=ships.map(()=>flashRing(group));
  const plumes=firelight(group,ships.length);
  let muzzle;
  let paused=false,recoil=0,pinned=false,pointer;
  function voyageLabel() {
    toggle.textContent=pinned?(paused?'Back to site':'Dive'):'Set sail';
    toggle.title=pinned?(paused?'Leave sailing mode (Esc)':'Scroll to explore the aquarium (Esc)'):'Keep sailing while you scroll';
  }
  function atSea(value,dive=true){
    pinned=value;
    document.body.classList.toggle('at-sea',value);
    toggle.setAttribute('aria-pressed',String(value));
    voyageLabel();
    document.dispatchEvent(new Event('voyagechange'));
    if(value)window.scrollTo({top:0,behavior:'instant'});
    else if(dive)requestAnimationFrame(()=>document.querySelector('.drift').scrollIntoView({block:'center'}));
  }
  function leave(){if(pinned){atSea(false,false);}}
  function shoot(target){
    const origin=allies.origin();
    if(!origin||paused||port.busy)return;
    if(!game.fire(target,origin)){
      // Extra clicks still kick up water at the wreck, without scoring
      // twice or hitting the replacement ship. — GPT-6.3 Astra
      const {targets,view}=game.tick(0);
      const last=target??targets.find(t=>t.side===view);
      const at=ships[targets.indexOf(last)]?.position;
      if(!at)return;
      const a=2.4*splashes.length;
      splashes.push({origin,x:at.x+6*Math.cos(a),z:at.z+5*Math.sin(a),age:-.28});
    }
    recoil=1;
    muzzle=origin;
  }
  // The compact landscape view can cover the site. Keep the page
  // reachable by keyboard, including while animation is paused.
  document.addEventListener('focusin',event=>{
    if(!pinned||deck.contains(event.target)||event.target.closest('.motion'))return;
    if(matchMedia('(max-height:480px) and (orientation:landscape)').matches)leave();
  });
  toggle.addEventListener('click',()=>atSea(!pinned,!paused));
  for(const b of bearings)b.addEventListener('click',()=>game.look(+b.dataset.view));
  fire.addEventListener('click',()=>shoot());
  const ray=new Raycaster();
  let lens,focused,pressed;
  function pick(e,precise=false){
    if(!e||paused||port.busy||e.target.closest('button,a,.helm,.command'))return;
    const r=deck.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    const under=hits.filter(h=>!h.obscured&&Math.abs(h.x-x)<h.w&&Math.abs(h.y-y)<h.h);
    if(!lens)return;
    if(!precise&&under.length===1)return under[0];
    ray.setFromCamera({x:2*x-1,y:1-2*y},lens);
    // Where the silhouettes overlap, prefer the first real surface along
    // the ray rather than a nearer but empty stretch of sky between masts.
    let winner,nearest=Infinity;
    for(const h of under){
      const result=ray.intersectObject(h.model,true).find(intersection=>{
        let o=intersection.object;
        while(o){ if(!o.visible)return false; o=o.parent; }
        return true;
      });
      if(result&&result.distance<nearest){nearest=result.distance;winner=h;}
    }
    if(winner)return winner;
    if(port.hit(ray))return {island:true};
    return under.find(h=>Math.abs(h.x-x)<.62*h.w&&Math.abs(h.y-y)<.69*h.h);
  }
  deck.addEventListener('pointermove',e=>{pointer=e;},{passive:true});
  deck.addEventListener('pointerleave',()=>{pointer=undefined;});
  // Resolve the moving hull on press, before the wave carries it
  // away. A camera drag never confirms a selection. — GPT-6.3 Astra
  deck.addEventListener('pointerdown',e=>{
    pressed=e.button===0&&e.isPrimary!==false?pick(e,true):undefined;
  });
  deck.addEventListener('pointercancel',()=>{pressed=undefined;});
  deck.addEventListener('click',event=>{
    const target=pressed;
    pressed=undefined;
    if(engine.dragged||paused||port.busy||event.target.closest('button,a,.helm,.command'))return;
    if(target?.target&&target.generation!==target.target.generation)return;
    if(target?.island)port.toggle();
    else if(target?.target)shoot(target.target);
    else if(target)allies.select(target.friend);
  });
  document.addEventListener('keydown',e=>{
    if(e.code==='Escape'){if(port.busy)port.leave();else leave();return;}
    if(paused||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.shiftKey||!deck.contains(e.target))return;
    if(e.code==='KeyF')shoot();
    if(e.code==='KeyA')game.look(-1);
    if(e.code==='KeyD')game.look(1);
    if(e.code==='KeyW')game.look(0);
  });
  function prepare(state){
    port.step(state);
    const s=game.tick(state.dt,port.busy);
    if(tally.value!==String(s.score))tally.value=String(s.score);
    for(const b of bearings){
      const pressed=String(+b.dataset.view===s.view);
      if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
    }
    state.cove.orbit=s.pan;
    state.pan=s.pan*(1-state.cove.align);
    state.battle=pinned;
    state.recoil=muzzle?.friend===0?recoil:0;
    state.muzzle=muzzle;
    state.glow=recoil;
    state.round=s.round;
    state.game=s;
    recoil*=Math.exp(-8*state.dt);
  }
  // Anchor native buttons to the projections. Pointer and keyboard follow
  // the same targets, including when waves move them underneath the cursor.
  const controls=new Map();
  function project(camera,t,water){
    const inView=new Set(),placed=[];
    for(const [i,hit] of hits.entries()){
      if(hit.x>.998||hit.x<.002||hit.y<.01||hit.y>.99)continue;
      const v=hit.model;
      const crest=hit.friend===0?-1:lineOfSight(camera.position,v.position,v.scale.x,water,t);
      hit.obscured=crest>12.5;
      if(hit.obscured)continue;
      const label=marker(hit,camera.view,placed,hits);
      if(!label)continue;
      const {x,y}=label;
      const key=hit.target??hit.friend;
      let node=controls.get(key);
      if(!node){
        node=document.createElement('button');
        node.type='button';
        node.className=hit.target?'ship-hit':'ship-hit friendly';
        node.setAttribute('aria-label',hit.target?
          'Fire at red sails '+(hit.index+1):
          'Select '+['flagship','teal escort','ivory escort'][hit.friend]);
        if(!hit.target)node.textContent=String(hit.friend+1);
        node.addEventListener('click',e=>{
          if((e.detail&&engine.dragged)||paused)return;
          if(hit.target)shoot(hit.target);
          else allies.select(hit.friend);
        });
        node.addEventListener('pointerdown',e=>{
          // A rocking mast can move out from under a click before release.
          if(e.isPrimary!==false&&e.button===0)node.setPointerCapture?.(e.pointerId);
        });
        deck.appendChild(node);controls.set(key,node);
      }
      inView.add(key);node.hidden=false;
      const rect=node.style;
      rect.zIndex=String(10-i);
      placed.push({x,y});
      // Move only the marker, without laying out the page as each mast
      // rises and falls. These are CSS pixels, independent of detail.
      rect.transform='translate3d('+x*camera.view.fullWidth+'px,'+y*camera.view.fullHeight+'px,0)';
      if(!hit.target){
        const selected=String(hit.friend===allies.selected);
        if(node.getAttribute('aria-pressed')!==selected)node.setAttribute('aria-pressed',selected);
      }
    }
    for(const [key,node] of controls)if(!inView.has(key))node.hidden=true;
  }
  const screen=new Vector3(),pivot=new Vector3(),chip=new Object3D();
  function advance(t,state,camera,ship,add,sample=trim,water=surface){
    const {distance,width,game:s}=state;
    lens=camera;
    port.advance(t,state);
    // Keep the actual fleet in the ocean on both legs of the trip.
    // Combat pauses while the ships and crews keep moving.
    // Found and fixed by GPT-6.3 Astra.
    if(port.busy&&hits.length){
      allies.hover();
      deck.classList.remove('target','choosing');
    }
    for(const trail of trails)trail.hide();
    let flying=0;
    for(const flare of flares)flare.hide();
    for(const fire of plumes)fire.hide();
    hits.length=0;debris.count=0;state.hulls=[];
    // Wildlife caches its flight by the original sea sampler's identity.
    life.advance(t,state,add,sample,water);
    if(state.cove.near>0){
      const trimAtSea=sample;
      sample=(x,z,...args)=>{
        const buoy=trimAtSea(x,z,...args);
        const u=Math.max(0,Math.min(1,(Math.hypot(x-state.cove.x,z-state.cove.z)-30)/32));
        const swell=1-.955*Math.min(1,10*state.cove.near)*(1-u*u*(3-2*u));
        return {...buoy,y:buoy.y*swell,pitch:buoy.pitch*swell,roll:buoy.roll*swell};
      };
    }
    state.fireLight=0;state.fireX=0;
    for(const [index,target] of s.targets.entries()){
      const b=ships[index];
      b.visible=target.phase!=='sunk'&&target.phase!=='waiting';
      if(!b.visible)continue;
      enemies[index].advance(t+index*1.4,state);
      const {age,phase}=target;
      const sinking=phase==='burning'?Math.min(1,age/2.1):0;
      const {x,z,far,angle,scale,rx,rz}=approach(target,index,t,state);
      const buoy=sample(x,z,t,scale,angle);
      const y=buoy.y-.27-18*scale*sinking*sinking;
      b.position.set(x,y,z);
      b.rotation.set(buoy.roll+sinking*.73,angle,buoy.pitch+sinking*.98,'YXZ');
      b.scale.setScalar(scale);
      if(sinking<.58)state.hulls.push(b);
      screen.set(x,y+5*scale,z).project(camera);
      const cx=screen.x*.5+.5;
      const size=camera.zoom*scale/width/(1+far/distance);
      if((phase==='approach'||phase==='flight'||(phase==='burning'&&age<.8))&&screen.z<1&&screen.z>0)
        hits.push({index,generation:target.generation,model:b,source:{x,y,z},depth:screen.z,x:cx,y:.5-screen.y*.5,w:13*size,h:10*size*camera.aspect,target});
      // Detach actual geometry. The forward mast falls first, then the stern
      // cabin and aft rig. The last strike rolls and sinks the remaining hull.
      for(const section of b.children){
        const part=section.name;
        const first=part==='fore'||part==='lines';
        const second=part==='cabin'||part==='aft';
        const event=target.bursts[first?0:second?1:2];
        const d=part==='keel'?0:Math.max(0,event?.age??0);
        section.visible=d<1.7;
        section.rotation.set((second?1:-1)*d*1.7,d*.8,d*(first?2.4:-2.1));
        const base=first?-6:second?7:0;
        section.position.set(base,4,0).sub(pivot.set(base,4,0).applyEuler(section.rotation));
        section.position.x+=d*base;
        section.position.z+=d*(first?-7:9);
        section.position.y+=d*(12-15*d);
      }
      for(const event of target.bursts){
        const {age:d,piece}=event;
        if(d>2.7)continue;
        const axis=piece===0?-5:piece===1?6:0;
        const px=x+rx*axis*scale,pz=z+rz*axis*scale,py=buoy.y+3.5*scale;
        if(d<0){
          const u=Math.max(0,1+d/.28),start=event.origin;
          trail(flying++).draw(start,{x:px,y:py,z:pz},u,.51,25,1.22);
          const headX=start.x+(px-start.x)*u,headZ=start.z+(pz-start.z)*u;
          const headY=start.y+(py-start.y)*u+25*u*(1-u);
          add(headX,headY,headZ,2.31,4.24,1,t);
          add(headX,headY,headZ,4.04,3.56,.45,t+.53);
          continue;
        }
        const power=piece===2?1.42:.77;
        if(d<.68)flares[index].show(px,py,pz,d,power);
        plumes[index].show(px,py,pz,scale*power,d,target.generation*3+piece,state.tier);
        scatter(add,px,py,pz,scale*power,d);
        if(state.fireLight<power-d*.67){state.fireX=cx;state.fireLight=power-d*.67;}
        if(d<1.87)for(let i=0;i<(piece===2?78:24)&&debris.count<420;i++){
          const a=i*2.39996+piece,r=d*(7+i*7%17)*power;
          chip.position.set(px+Math.cos(a)*r,py+d*(6+i*17%23-17*d),pz+Math.sin(a)*r);
          chip.rotation.set(a+d*3,d*(i%8+1),d*5+a);
          chip.scale.set(.12+i%4*.067,.21,1+i%11*.16);
          chip.updateMatrix();debris.setMatrixAt(debris.count++,chip.matrix);
        }
      }
    }
    for(let i=splashes.length-1;i>=0;i--){
      const shot=splashes[i],{origin,x,z}=shot;
      const age=shot.age+=(port.busy?0:state.dt);
      if(age>.86){splashes.splice(i,1);continue;}
      const y=water(x,z,t,6);
      if(age<0)trail(flying++).draw(origin,{x,y,z},1+age/.28,.51,27+i%5,1.22);
      else for(let j=0;j<36;j++){
        const a=j*2.4,r=age*(3+j%6);
        add(x+r*Math.cos(a),y+age*(12+j%9-20*age),z+r*Math.sin(a),
          .42+age,0,Math.max(0,.91-age),a);
      }
    }
    debris.instanceMatrix.needsUpdate=true;
    allies.advance(t,state,camera,ship,sample,add,hits,port.busy);
    if(port.busy){hits.length=0;return;}
    hits.sort((a,b)=>a.depth-b.depth);
    project(camera,t,water);
    const h=pick(pointer);
    const cursor=controls.get(h?.target??h?.friend);
    if(cursor!==focused){
      focused?.classList.remove('aimed');cursor?.classList.add('aimed');focused=cursor;
    }
    const hovered=Boolean(h?.target);
    deck.classList.toggle('choosing',h?.friend!==undefined||!!h?.island);
    allies.hover(h?.friend);
    if(deck.classList.contains('target')!==hovered)deck.classList.toggle('target',hovered);
  }
  return {group:world,prepare,advance,turn:game.turn,leave,pause(value){
    if(paused===value)return;
    paused=value;
    port.pause(value);
    allies.pause(value);
    if(pinned)voyageLabel();
  }};
}

// The fire volume provides the core. Keep the sparks, sea spray and
// detached planks distinct against it as they fall. — GPT-6.3 Astra
function scatter(add,x,y,z,s,t) {
  for(let i=0;i<139&&t<1.79;i++) {
    const angle=i*2.39996,v=6+24*((i*43)%109)/109;
    const dy=(v*Math.cos(angle)+13)*t-19.62*t*t;
    if(dy< -4)continue;
    add(x+s*(v*Math.sin(angle)*t+8*t*t),y+s*dy,z+s*t*Math.sin(i*47)*12,
      s*(.075+(i%14)*.029),i%7?4.18-t*.61:2,1-t*.54,i*.47);
  }
  if(t<.13)add(x,y+2*s,z+3*s,s*(6+t*24),4.4,.84*(1-t/.13),4);
  // The blast reaches the water just after the rigging gives way.
  for(let i=0;i<143;i++){
    const age=t-.13-(i%5)*.083;
    if(age<0||age>1.27)continue;
    const a=i*2.39996,r=s*(3.1+age*(6.+i%17));
    const lift=age*(6.8+i%11-13.2*age);
    if(lift< -1)continue;
    add(x+Math.cos(a)*r,y-2.3+lift,z+Math.sin(a)*r,.41+age*1.63,0,.81-.61*age,a+.66*age);
  }
}
