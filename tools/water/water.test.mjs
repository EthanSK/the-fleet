// npm test --prefix tools/water checks the real exported rigs, the combat and the website playback clock. — GPT-6.3 Astra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchWater, chooseSea, fetchFlagship } from '../../docs/water.js';
import { fable } from './fable.js';
import { seabed } from './seabed.js';
import { canyon } from './canyon.js';
import { Box3, DirectionalLight, FogExp2, Group, HemisphereLight, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { loadFleet, loadDive } from './ocean.js';
import { wildlife } from './wildlife.js';
import { crossings } from './breach.js';
import { approach, rivals } from './rivals.js';
import { installFlagship, flagship } from './flagship.js';
import { animal, installFauna } from './fauna.js';
import { animated } from './garden.js';
import { lineOfSight, masked, marker } from './sight.js';
import { firelight } from './fire.js';
import { cutaway, glassDistance } from './cutaway.js';
import { breakers } from './breakers.js';
import { tempestSea } from './tempest-sea.js';
import { driftJelly } from './swimming.js';
import { crossing, harbour, harbourView } from './island.js';
import { defence, shieldPatch, sparks, intercept } from './squadron.js';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { installGarden,fromReef } from './garden.js';
import { detail } from './quality.js';
import { chase, frameShip, framing, height, trim } from './swell.js';
import { flight, flightTime, landfall } from './arc.js';
import { encounter, sinkSeconds, smokeSeconds } from './encounter.js';
import { helm, connectHelm } from './helm.js';

test('Choose a sea before the engine arrives and preserve the rest of its link',()=>{
  const buttons=['high-seas','northern-lights','tempest','sunbreak'].map(sea=>Object.assign(new EventTarget(),{
    dataset:{sea},setAttribute(name,value){this[name]=value;}
  }));
  const page={location:{href:'https://example.com/?sea=tempest&other=x#setup'},history:{
    state:{a:2},
    replaceState(state,unused,url){assert.equal(state.a,2);page.location.href=url.href;}
  }};
  const picker={querySelectorAll(){return buttons;}};
  const selected=chooseSea(picker,page);
  assert.equal(selected(),'tempest');
  buttons[0].dispatchEvent(new Event('click'));
  buttons[1].dispatchEvent(new Event('click'));
  assert.equal(selected(),'northern-lights');
  assert.deepEqual(buttons.map(b=>b['aria-pressed']),['false','true','false','false']);
  assert.equal(page.location.href,'https://example.com/?sea=northern-lights&other=x#setup');
  buttons[3].dispatchEvent(new Event('click'));
  assert.equal(selected(),'sunbreak');
  assert.equal(page.location.href,'https://example.com/?sea=sunbreak&other=x#setup');
  assert.equal(chooseSea(picker,page)(),'sunbreak');
  page.location.href='https://example.com/?sea=unknown';
  assert.equal(chooseSea(picker,page)(),'tempest');
  page.location.href='https://example.com/';
  assert.equal(chooseSea(picker,page)(),'tempest');
  page.location.href+='?sea=high-seas';
  assert.equal(chooseSea(picker,page)(),'high-seas');
});

function fixture(t, { webgl = true, reduced = false, deep = false } = {}) {
  const frames = new Map();
  const draws = [];
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const canvas = Object.assign(new EventTarget(), { style: {}, getContext: () => webgl ? {} : null });
  let observer, id = 0, loads = 0, creations = 0, failures = 0;
  const globals = {
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), { hidden: false }),
    matchMedia: () => media,
    IntersectionObserver: class {
      constructor(callback) { observer = callback; }
      observe(element) { assert.equal(element, canvas); }
    },
    requestAnimationFrame(draw) { frames.set(++id, draw); return id; },
    cancelAnimationFrame(key) { frames.delete(key); }
  };
  for (const [key, value] of Object.entries(globals)) {
    assert.ok(!(key in globalThis));
    globalThis[key] = value;
    t.after(() => { delete globalThis[key]; });
  }
  const pending = Promise.withResolvers();
  let paused=false, onResize;
  const picker=new EventTarget();
  const pause=Object.assign(new EventTarget(),{classList:{contains:()=>paused}});
  watchWater(canvas, () => { loads++; return pending.promise; }, {deep,pause,picker,unavailable(){ failures++; }});
  return {
    frames, draws, canvas,
    select() { picker.dispatchEvent(new Event("click")); },
    resize() { onResize(); },
    pause(value) { paused=value; pause.dispatchEvent(new Event('click')); },
    failures: () => failures,
    loads: () => loads,
    creations: () => creations,
    view: (isIntersecting,intersectionRatio) => observer([{ isIntersecting,intersectionRatio }]),
    hidden(value) { document.hidden = value; document.dispatchEvent(new Event('visibilitychange')); },
    reduced(value) { media.matches = value; media.dispatchEvent(new Event('change')); },
    async loaded() {
      pending.resolve({ createOcean(canvas,context,refresh) { onResize=refresh; creations++; return { draw: phase => draws.push(phase) }; } });
      await pending.promise;
    },
    async offline() { pending.reject(new Error('offline')); await pending.promise.catch(() => {}); },
    tick(now) {
      assert.equal(frames.size, 1);
      const [[key, frame]] = frames;
      frames.delete(key);
      frame(now);
    }
  };
}

test('No renderer download offscreen, in a hidden tab or with reduced motion', async t => {
  const f = fixture(t, { reduced: true });
  f.view(true);
  f.view(false);
  f.reduced(false);
  f.hidden(true);
  f.view(true);
  assert.equal(f.loads(), 0);
  f.hidden(false);
  f.hidden(false);
  f.view(false);
  await f.loaded();
  assert.equal(f.creations(), 0);
  assert.equal(f.frames.size, 0);
  f.view(true);
  f.tick(100);
  assert.equal(f.loads(), 1);
  assert.equal(f.creations(), 1);
});

for (const deep of [true,false]) test(`60 fps on ${deep?"reef":"surface"} keeps its phase through scrolling, pause, tab switches, history and context recovery`, async t => {
  const f = fixture(t,{deep});
  f.view(true);
  await f.loaded();
  for (let i = 0; i < 120; i++) f.tick(1000 + i * 1000 / 120);
  assert.equal(f.draws.length, 60);
  let now = 2000;
  for (const [stop, start] of [
    [() => f.hidden(true), () => f.hidden(false)],
    [() => f.view(false), () => f.view(true)],
    [() => f.pause(true), () => f.pause(false)],
    [() => window.dispatchEvent(new Event('pagehide')), () => window.dispatchEvent(new Event('pageshow'))],
    [() => f.reduced(true), () => f.reduced(false)],
    [() => f.canvas.dispatchEvent(new Event('webglcontextlost')), () => f.canvas.dispatchEvent(new Event('webglcontextrestored'))]
  ]) {
    const phase = f.draws.at(-1);
    stop();
    assert.equal(f.frames.size, 0);
    now += 15000;
    start();
    start();
    f.tick(now);
    assert.equal(f.draws.at(-1), phase);
    f.tick(now + 50);
    assert.ok(f.draws.at(-1) > phase);
    assert.equal(f.canvas.style.opacity, '1');
  }
  assert.equal(f.creations(), 1);
});

test('Switch seas and resize while paused without advancing play or starting another loop', async t=>{
  const f=fixture(t);
  f.view(true);
  f.select();
  await f.loaded();
  f.tick(100);
  f.tick(180);
  f.select();
  assert.deepEqual(f.draws,[0,.08]);
  f.pause(true);
  f.select();
  f.resize();
  assert.deepEqual(f.draws,[0,.08,.08,.08]);
  f.hidden(true);
  f.select();
  f.hidden(false);
  f.view(false);
  f.resize();
  f.view(true);
  f.reduced(true);
  f.select();
  assert.equal(f.draws.length,5);
  assert.equal(f.frames.size,0);
  f.reduced(false);
  f.pause(false);
  f.tick(23000);
  assert.equal(f.draws.at(-1),.08);
  assert.equal(f.frames.size,1);
});

test('Scrolling a paused surface repaints the glass at the same wave phase', async t=>{
  const f=fixture(t);
  const scroll=y=>{
    window.scrollY=y;
    window.dispatchEvent(new Event('scroll'));
  };
  f.view(true);
  await f.loaded();
  f.tick(100);
  f.tick(180);
  scroll(100);
  assert.equal(f.draws.length,2);
  f.pause(true);
  scroll(220);
  scroll(0);
  f.view(false);
  scroll(800);
  assert.deepEqual(f.draws,[0,.08,.08,.08]);
  scroll(0);
  f.view(true);
  assert.deepEqual(f.draws,[0,.08,.08,.08,.08]);
  assert.equal(f.frames.size,0);
});

test('A first dive while paused shows the reef, then continues from that phase', async t=>{
  const f=fixture(t,{deep:true});
  f.pause(true);
  assert.equal(f.loads(),0);
  f.view(true);
  await f.loaded();
  assert.equal(f.canvas.style.opacity,'1');
  assert.deepEqual(f.draws,[0]);
  assert.equal(f.frames.size,0);
  f.pause(false);
  f.tick(9000);
  f.tick(9050);
  assert.deepEqual(f.draws,[0,0,.05]);
  assert.equal(f.loads(),1);
});

test('Collapse aquarium space only on a definitive failure, not during loading or pause', async t=>{
  const f=fixture(t,{deep:true});
  f.view(true);
  f.pause(true);
  assert.equal(f.failures(),0);
  f.pause(false);
  await f.offline();
  assert.equal(f.failures(),1);
});

test('Missing WebGL leaves the illustration alone', t => {
  const f = fixture(t, { webgl: false });
  f.view(true);
  assert.equal(f.loads(), 0);
  assert.equal(f.failures(), 1);
  assert.equal(f.frames.size, 0);
});

test('A failed download retains the still art without a retry loop', async t => {
  const f = fixture(t);
  f.view(true);
  await f.offline();
  f.view(false);
  f.view(true);
  assert.equal(f.frames.size, 0);
  assert.equal(f.loads(), 1);
  assert.equal(f.canvas.style.opacity, '0');
});

test('Pausing during a module download leaves the ship at rest until Play', async t => {
  const f=fixture(t);
  f.view(true);
  f.pause(true);
  await f.loaded();
  assert.equal(f.creations(),0);
  assert.equal(f.frames.size,0);
  f.pause(false);
  f.tick(60000);
  assert.deepEqual(f.draws,[0]);
  assert.equal(f.loads(),1);
});

test('Ahead is quiet for 12 visible seconds unless the visitor fires early', () => {
  const game=encounter();
  const {targets,view}=game.tick(11.99);
  assert.equal(view,0);
  assert.ok(targets.every(t=>t.phase==='waiting'));
  game.tick(.02);
  assert.equal(targets[0].phase,'approach');
  assert.ok(targets.slice(1).every(t=>t.phase==='waiting'));
  const early=encounter();
  assert.equal(early.fire(),true);
  assert.equal(early.tick(.6).score,0);
  assert.equal(early.tick(.02).targets[0].hits,1);
});

test('Rapid shots do not teleport a rival still sailing into view',()=>{
  const game=encounter();
  const rival=game.tick(12).targets[0];
  const view={width:74,distance:42,offset:.16};
  const at=t=>approach(rival,0,t,view);
  const start=at(0);
  for(let i=0;i<3;i++){
    game.fire(rival,undefined,()=>.47);
    assert.deepEqual(at(0),start);
  }
  const end=-rival.bursts.at(-1).age;
  const predicted=approach({...rival,age:end},0,end,view);
  assert.equal(game.tick(end).score,1);
  assert.deepEqual(at(end),predicted);
});

test('Ships take three hits and return only after sinking, exactly one point per ship',()=>{
  const game=encounter();
  const t=game.tick(12.2).targets[0];
  for(let lap=0;lap<12;lap++){
    for(let i=0;i<3;i++){
      assert.ok(game.fire(t));
      assert.equal(t.bursts[i].piece,i);
      game.tick(.17);
    }
    assert.equal(t.phase,'flight');
    assert.equal(game.tick(.12).score,lap);
    assert.equal(game.tick(.41).score,lap+1);
    assert.equal(t.phase,'sinking');
    assert.equal(game.tick(2.4).score,lap+1);
    assert.equal(t.phase,'sinking');
    assert.equal(game.fire(t),false);
    game.tick(sinkSeconds-2.4);
    assert.equal(t.phase,'sunk');assert.equal(game.fire(t),false);
    game.tick(.61);
    assert.equal(t.phase,'approach');
    assert.equal(t.hits,0);assert.equal(t.bursts.length,0);
  }
});

test('A volley spawns separate blasts once, clocked through a pause and a replacement',()=>{
  const game=encounter();
  const {targets:[target],explosions}=game.tick(0);
  const point={x:1,y:2,z:3};
  for(let i=0;i<3;i++)game.fire(target);
  const last=target.bursts.at(-1);
  game.strike(last,point);
  assert.equal(explosions.length,0);
  game.tick(-last.age+.03);
  for(const event of target.bursts){
    game.strike(event,point);
    game.strike(event,point);
    point.x++;
  }
  assert.deepEqual(explosions.map(e=>e.x),[1,2,3]);
  const plume=explosions.at(-1),elapsed=plume.age;
  assert.equal(elapsed,last.age);
  game.tick(10,true);
  assert.equal(plume.age,elapsed);
  game.tick(sinkSeconds);
  assert.equal(target.phase,'sunk');
  assert.deepEqual(explosions,[plume]);
  game.tick(.5);
  assert.equal(target.generation,1);
  assert.ok(game.fire(target));
  assert.equal(explosions[0].x,3);
  assert.equal(explosions[0].age,elapsed+sinkSeconds+.5);
  game.tick(smokeSeconds-sinkSeconds-.5);
  assert.equal(explosions.length,0);
});

test('Looking to either side reveals a distinct pair, and a shot remembers its ship',()=>{
  const game=encounter();
  for(const direction of [-1,1]){
    game.look(direction);
    const s=game.tick(.85);
    assert.ok(s.pan*direction>.96);
    const pair=s.targets.filter(t=>t.side===direction);
    assert.equal(pair.length,2);
    assert.ok(pair.every(t=>t.phase==='approach'));
    const ship={x:4,y:3,z:12};
    assert.equal(game.fire(pair[1],ship),true);
    assert.deepEqual(pair[1].bursts[0].origin,ship);
    assert.equal(pair[0].hits,0);
  }
  game.look(0);assert.ok(Math.abs(game.tick(1).pan)<.005);
});

test('Open water chooses the first moving wave, including with an offset or zoomed lens',()=>{
  const camera=new PerspectiveCamera(46,2,.1,1000);
  const ray=new Raycaster();
  camera.position.set(0,11,10);
  camera.lookAt(0,3,-20);
  camera.updateMatrixWorld();
  for(const zoom of [.68,1,2.1]){
    camera.zoom=zoom;
    camera.setViewOffset(1600,800,-270,0,1600,800);
    for(const x of [-.92,.4,.96]){
      ray.setFromCamera({x,y:-.53},camera);
      const at=landfall(ray.ray,()=>0,1,120);
      const p=new Vector3(at.x,0,at.z).project(camera);
      assert.ok(Math.abs(p.x-x)<.001&&Math.abs(p.y+.53)<.001);
    }
  }
  const horizontal={origin:{x:0,y:4,z:0},direction:{x:0,y:0,z:-1}};
  const first=landfall(horizontal,(_x,z,t)=>-z>t&&-z<t+4?5:0,7,60);
  assert.ok(Math.abs(first.z+7)<.01);
  assert.deepEqual(landfall(horizontal,()=>0,0,60),{x:0,z:-60});
});

test('Free shots rise, fall and expire without summoning a rival, even in a burst',()=>{
  const game=encounter(),origin={x:0,y:4,z:0},end={x:50,y:2,z:-30};
  const duration=flightTime(origin,end);
  assert.ok(flightTime(origin,{x:5,z:2})<duration);
  for(let i=0;i<32;i++)game.splash(origin,end,duration,0);
  const s=game.tick(0),shot=s.splashes[0];
  assert.equal(s.splashes.length,32);
  assert.equal(flight(shot,end).y,origin.y);
  game.tick(duration*.5);
  const middle=flight(shot,end);
  assert.ok(middle.y>origin.y+4);
  assert.equal(middle.x,25);
  game.tick(3,true);
  assert.deepEqual(flight(shot,end),middle);
  game.tick(duration*.5);
  assert.equal(flight(shot,end).y,end.y);
  assert.equal(game.tick(2).score,0);
  assert.equal(s.splashes.length,0);
  assert.ok(s.targets.every(t=>t.phase==='waiting'&&!t.bursts.length));
});

test('Only a shield on the ship being attacked intercepts a returning shot',()=>{
  for(const dest of [0,1,2]){
    for(const protect of [0,1,2]){
      const system=defence();
      system.select(dest);
      assert.equal(system.tick(5).missile,undefined);
      const s=system.tick(.01,{x:2,y:1,z:4});
      assert.equal(s.missile.dest,dest);
      system.select(protect);system.raise();
      const block=system.tick(2.6);
      assert.equal(block.impact.block,dest===protect);
      assert.equal(system.tick(2).active,0);
    }
  }
});

test('Overlapping blasts have distinct space and time, shared resources and a finite life',()=>{
  const group=new Group();
  const pool=firelight(group);
  pool.show(7,3,4,1,.19,2,0);
  pool.show(-4,6,1,.52,.42,0,2);
  const [core,sparks,other,embers]=group.children;
  const uniforms=core.material.uniforms;
  assert.deepEqual(embers.position.toArray(),[-4,6,1]);
  assert.deepEqual(sparks.position.toArray(),[7,3,4]);
  assert.equal(sparks.geometry,embers.geometry);
  assert.equal(uniforms.field.value,other.material.uniforms.field.value);
  assert.ok(uniforms.steps.value>other.material.uniforms.steps.value);
  const start=core.position.y;
  pool.start();
  pool.show(7,3,4,1,1.4,2,0);
  assert.ok(core.position.y>start);
  assert.equal(uniforms.age.value,1.4);
  assert.equal(other.material.uniforms.age.value,.42);
  assert.ok(core.visible&&!sparks.visible);
  assert.ok(!other.visible&&!embers.visible);
  pool.start();
  pool.show(7,3,4,1,2.6,2,0);
  assert.equal(group.children.length,4);
  pool.start();
  assert.ok(group.children.every(x=>!x.visible));
});

test('All three clicks before a single frame land, and only sink a rival once',()=>{
  const game=encounter(),rival=game.tick(12.2).targets[0];
  for(let i=0;i<3;i++)assert.ok(game.fire(rival,{friend:i}));
  assert.deepEqual(rival.bursts.map(b=>b.origin.friend),[0,1,2]);
  const end=-rival.bursts.at(-1).age;
  assert.equal(game.tick(end-.01).score,0);
  assert.equal(game.tick(.02).score,1);
  assert.equal(game.tick(.3).score,1);
});

test('The shield and its impact pixels occupy only the arc facing the incoming shot',()=>{
  const patch=shieldPatch(),points=patch.getAttribute('position');
  for(let i=0;i<points.count;i++)assert.ok(points.getZ(i)>.75);
  for(const {normal,arrival} of sparks)assert.ok(normal.z>.75&&arrival>=0&&arrival<.45);
  const boat={position:new Vector3(3,1,-2),scale:new Vector3(.4,.4,.4)};
  const from={x:-27,y:3,z:6};
  const impact=intercept(from,boat,new Vector3());
  assert.ok(impact.distanceTo(new Vector3(-4.8,7*.26+2.6*.74+34*.26*.74,.08))<1e-6);
  patch.dispose();
});

test('The island is optional, reversible mid-voyage and only opens after docking',()=>{
  const trip=crossing();
  const offshore=trip.tick(100);
  trip.toggle();
  assert.equal(trip.tick(1.6).open,0);
  trip.toggle();
  assert.deepEqual(trip.tick(1.6),offshore);
  trip.toggle();
  assert.equal(trip.tick(5.4).open,0);
  const dock=trip.tick(6.59);
  assert.equal(dock.near,1);
  assert.equal(dock.open,0);
  assert.equal(trip.tick(2.1).reveal,1);
  trip.toggle();
  assert.deepEqual(trip.tick(6),offshore);
  assert.equal(trip.busy,false);
});

test('Pointer travel moves only the camera. A return drag still suppresses click.',t=>{
  fixture(t);
  const deck=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({width:800})});
  const h=helm(),turns=[];
  connectHelm(deck,h,v=>turns.push(v));
  const send=(type,x,id=1)=>deck.dispatchEvent(Object.assign(new Event(type),
    {pointerId:id,clientX:x,clientY:1,button:0}));
  send('pointermove',55);send('pointerdown',20);send('pointermove',24);
  send('pointermove',70,2);
  assert.equal(h.dragged,false);assert.equal(turns.length,0);
  send('pointermove',100);send('pointermove',20);send('pointerup',20);
  assert.equal(turns.length,2);assert.equal(h.dragged,true);assert.equal(h.sample(10).position,0);
  send('pointerdown',55);send('pointerup',55);assert.equal(h.dragged,false);
  send('pointerdown',70);send('pointercancel',70);send('pointermove',170);
  assert.equal(turns.length,2);
  deck.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowLeft'}));
  assert.equal(turns.length,3);
});

test('Taking over the drag from a rocking ship marker keeps turning until release',t=>{
  fixture(t);
  const deck=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({width:800})});
  const h=helm(), turns=[];
  connectHelm(deck,h,v=>turns.push(v));
  const send=(type,x)=>deck.dispatchEvent(Object.assign(new Event(type),
    {pointerId:7,clientX:x,clientY:8,button:0}));
  send('pointerdown',180);
  send('pointermove',150);
  // The marker loses capture to the deck. Its event bubbles to the deck.
  const transfer=Object.assign(new Event('lostpointercapture'),{pointerId:7});
  Object.defineProperty(transfer,'target',{value:new EventTarget()});
  deck.dispatchEvent(transfer);
  send('pointermove',50);
  assert.deepEqual(turns,[30/256,100/256]);
  assert.equal(h.dragged,true);
  send('lostpointercapture',50);
  send('pointermove',10);
  assert.equal(turns.length,2);
});

test('The first visible ocean requests the ship at high priority and rejects HTTP errors',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push([url,options.priority]);
    return new Response('ship',{status:requests.length===1?200:503});
  });
  assert.equal(new TextDecoder().decode(await fetchFlagship('ship.glb')),'ship');
  await assert.rejects(fetchFlagship('missing.glb'),/503/);
  assert.deepEqual(requests,[['ship.glb','high'],['missing.glb','high']]);
});

async function glb(file,parse=bytes=>new GLTFLoader().parseAsync(bytes,'')){
  const bytes=await readFile(new URL('../../docs/'+file+'.glb',import.meta.url));
  // Three uses browser globals for packed images. These tests need mesh
  // and animation data. Chrome checks the actual texture rendering.
  const {self,createImageBitmap}=globalThis;
  const decoded=[];
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async blob=>{
    const image=Buffer.from(await blob.arrayBuffer());
    const webp=image.toString('ascii',0,4)==='RIFF'&&image.toString('ascii',8,16)==='WEBPVP8X';
    const width=webp?1+image.readUIntLE(24,3):image.readUInt32BE(16);
    const height=webp?1+image.readUIntLE(27,3):image.readUInt32BE(20);
    const packed=file==='flagship'?webp&&image.includes('VP8L'):image.toString('ascii',1,4)==='PNG';
    decoded.push(packed&&width>0&&height>0);
    return {width,height};
  };
  try{
    const model=await parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
    // The island is painted with vertex colours and glTF materials.
    if(file==='island')assert.equal(decoded.length,0);
    else assert.ok(decoded.length>0&&decoded.every(Boolean));
    return model;
  }finally{
    if(self===undefined)delete globalThis.self;
    else globalThis.self=self;
    if(createImageBitmap===undefined)delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap=createImageBitmap;
  }
}

test('A slow pod never blocks the helm. The birds join independently, and the dive shares both downloads',async t=>{
  const names=['ship','reef','wildlife','wreck','pelagic'];
  const urls=Object.fromEntries(names.map(name=>[name,name]));
  const downloads=new Map();
  t.mock.method(GLTFLoader.prototype,'loadAsync',url=>{
    assert.ok(!downloads.has(url),url+' downloaded twice');
    downloads.set(url,Promise.withResolvers());
    return downloads.get(url).promise;
  });
  const turn=()=>new Promise(resolve=>setImmediate(resolve,'waiting'));
  await glb('flagship',async bytes=>{
    const surface=loadFleet(urls,bytes);
    assert.equal(downloads.size,0);
    await surface;
  });
  assert.deepEqual([...downloads.keys()],['reef','wildlife']);
  const life=wildlife();
  const update=time=>life.advance(time,{},()=>{},trim);
  update(0);
  assert.equal(life.group.children.length,0);
  const dive=loadDive(urls).then(()=>'diving');
  assert.equal(downloads.size,2);
  assert.equal(await Promise.race([dive,turn()]),'waiting');
  downloads.get('reef').resolve(await glb('reef'));
  assert.equal(await Promise.race([dive,turn()]),'diving');
  assert.equal(downloads.size,4);
  update(3);
  assert.equal(life.group.children.length,11);
  downloads.get('wildlife').resolve(await glb('wildlife'));
  await turn();
  update(15);
  update(16);
  const actors=life.group.children.filter(o=>o.name!=='Breach foam');
  assert.equal(actors.length,18);
  assert.equal(actors.filter(o=>o.name==='Petrel').length,11);
  const foam=life.group.children.filter(o=>o.name==='Breach foam'&&o.visible);
  assert.ok(foam.length>0);
  assert.ok(foam.every(o=>o.geometry.attributes.position.array.every(Number.isFinite)));
  update(16);
  assert.equal(life.group.children.filter(o=>o.name==='Breach foam'&&o.visible).length,foam.length);
  assert.equal(life.group.children.filter(o=>o.name==='humpback'&&o.visible).length,1);
  for(const name of ['wreck','pelagic'])downloads.get(name).resolve(null);
});

test('Starting at the dive works with wildlife alone and shares the downloads on return',async t=>{
  const {loadDive,loadFleet}=await import('./ocean.js?reef-offline');
  const urls={reef:'reef',wildlife:'wildlife',pelagic:'pelagic',wreck:'wreck'};
  const requests=[];
  t.mock.method(GLTFLoader.prototype,'loadAsync',async url=>{
    requests.push(url);
    if(url==='reef')throw new Error('reef offline');
    return url==='wildlife'?glb('wildlife'):null;
  });
  await loadDive(urls);
  await glb('flagship',bytes=>loadFleet(urls,bytes));
  await loadDive(urls);
  assert.deepEqual(requests,['reef','wildlife','pelagic','wreck']);
});

test('An incomplete reef never replaces a working one or breaks the fleet',async()=>{
  installGarden(await glb('reef'));
  const bird=fromReef('Petrel');
  assert.throws(()=>installGarden({scene:new Scene(),animations:[]}),/Missing reef model Petrel/);
  assert.equal(fromReef('Petrel').body.name,bird.body.name);
});

test('When both marine libraries fail, sailing still loads and the dive signals fallback',async t=>{
  const {loadFleet,loadDive}=await import('./ocean.js?offline');
  const requests=[],warnings=[];
  t.mock.method(console,'warn',message=>warnings.push(message));
  t.mock.method(GLTFLoader.prototype,'loadAsync',async url=>{
    requests.push(url);
    throw new Error('offline');
  });
  const urls={reef:'reef',wildlife:'wildlife'};
  await glb('flagship',bytes=>loadFleet(urls,bytes));
  await assert.rejects(loadDive(urls),AggregateError);
  assert.deepEqual(requests,['reef','wildlife']);
  assert.equal(warnings.length,1);
});

test('A jump throws spray where the animal crosses the moving surface and nowhere else',()=>{
  const arc={from:0,to:0,startX:5,startZ:4,dx:-10,dz:6};
  const tide=(x,z,t)=>.5*t;
  const hits=crossings(arc,0,4,5,1,tide);
  assert.deepEqual(hits.map(h=>h.entry),[false,true]);
  assert.ok(hits[1].age>hits[0].age);
  for (const {x,z,age} of hits){
    const phase=age/4;
    assert.ok(Math.abs(x-(5-10*phase))<1e-6);
    assert.ok(Math.abs(z-(4+6*phase))<1e-6);
    assert.ok(Math.abs(20*phase*(1-phase)-1-tide(x,z,age))<.012);
  }
  assert.deepEqual(crossings(arc,0,4,5,1,()=>6),[]);
});

test('The exported Blender kelp, wings, bell and tendrils play independently in Three',async()=>{
  installGarden(await glb('reef'));
  for(const [name,tracks] of [['Jelly',3],['Petrel',1],['Atoll',1],['AtollB',1]]){
    const a=fromReef(name),b=fromReef(name);
    a.pose(.45);b.pose(1.7);
    const weights=model=>{
      const out=[];model.body.traverse(v=>out.push(...v.morphTargetInfluences??[]));return out;
    };
    // Check each animated mesh directly. Batching unchanged materials can
    // vary the number of primitives that share a single weight track.
    const first=weights(a),second=weights(b);
    assert.ok(first.length>=tracks,name);
    assert.ok(first.every((v,i)=>Number.isFinite(v)&&Math.abs(v-second[i])>1e-5),name);
  }
});

test('Looking from port to starboard keeps the same world anchor and starts astern',()=>{
  let low=Infinity,high=-Infinity,steep=0;
  for(let step=0;step<960;step++){
    const t=step/12;
    const hull=trim(0,0,t,1);
    low=Math.min(low,hull.y);high=Math.max(high,hull.y);steep=Math.max(steep,Math.abs(hull.pitch));
    const ahead=chase(t,0,45,hull.y);
    assert.ok(ahead.x>36&&ahead.z>12);
    for(const pan of [-1,-.55,0,.55,1]){
      const eye=chase(t,pan,45,hull.y);
      assert.equal(eye.centre,ahead.centre);
      assert.ok(Math.abs(Math.hypot(eye.x,eye.z)-45)<1e-6);
      assert.ok(eye.eye>height(eye.x,eye.z,t)-.1);
    }
    assert.ok(Math.abs(hull.roll)<.7);
  }
  assert.ok(high-low>17&&steep>.48);
  assert.equal(framing(390,700,true),0);
  assert.equal(framing(1440,900,true),framing(1440,900,false));
});

test('Adaptive quality needs repeated slow measurements, then steady spare capacity',()=>{
  const lod=detail();
  const sample=(frames,rate)=>{for(let i=0;i<frames;i++)lod.sample(1/rate);};
  sample(600,60);sample(52,20);assert.equal(lod.tier,0);
  sample(60,20);assert.equal(lod.tier,1);
  sample(101,20);assert.equal(lod.tier,2);
  sample(450,60);assert.equal(lod.tier,2);
  sample(1320,60);assert.equal(lod.tier,0);
});

test('Recurring slow frames still count when a longer frame also stalls',()=>{
  const lod=detail();
  for(let i=0;i<10;i++){
    for(let j=0;j<30;j++)lod.sample(.05);
    lod.sample(.84);
  }
  assert.equal(lod.tier,2);
});

test('An unsuccessful upgrade backs off but eventually tries again',()=>{
  const lod=detail();
  let changes=0;
  for(let t=0;t<120;){
    const dt=lod.tier===0?1/21:1/60;
    t+=dt;
    if(lod.sample(dt))changes++;
  }
  assert.ok(changes>=3&&changes<=5,'changes in two minutes: '+changes);
  assert.equal(lod.tier,1);
  for(let i=0;i<180*60;i++)lod.sample(1/60);
  assert.equal(lod.tier,0);
});

test('One long pause cannot lower quality. Repeated severe stalls can.',()=>{
  const lod=detail();
  lod.sample(8);
  for(let i=0;i<160;i++)lod.sample(1/60);
  assert.equal(lod.tier,0);
  for(let i=0;i<12;i++)lod.sample(1.1);
  assert.equal(lod.tier,1);
  lod.sample(0);
  for(let i=0;i<60;i++)lod.sample(1/60);
  assert.equal(lod.tier,1);
});

test('A section touching the viewport edge with no visible pixels is idle', async t => {
  const page = fixture(t);
  page.view(true,0);
  assert.equal(page.loads(),0);
  page.view(true,.0005);
  await page.loaded();
  page.tick(0);
  page.view(true,0);
  assert.equal(page.frames.size,0);
});

test('Repeat visits restore measured detail and recover when the scene runs smoothly', t => {
  const memory = new Map();
  const localStorage={getItem:k=>memory.get(k), setItem:(k,v)=>memory.set(k,v)};
  globalThis.window={localStorage};
  t.after(()=>{delete globalThis.window;});
  const read=(at=10)=>detail('high-seas',()=>at);
  let lod=read();
  const frames=(count,dt)=>{for(let i=0;i<count;i++)lod.sample(dt);};
  // The animation clock emits zero on resume. A long *visible* frame,
  // on the other hand, is measured like all other visible frames.
  for (const delay of [0,10,3]) {frames(52,.05); lod.sample(delay); lod.sample(0);}
  assert.equal(read().tier,0);
  frames(206,.05);
  assert.equal(lod.tier,2);
  assert.equal(detail('aquarium').tier,0);
  assert.equal(read(8*86400000).tier,0);
  lod=read();
  assert.equal(lod.tier,2);
  frames(1500,1/60);
  assert.equal(read().tier,0);
  const [key]=memory.keys();
  const v=JSON.parse(memory.get(key));
  for(const invalid of [null,{},'garbage',{...v,tier:15},{...v,tier:2,version:'old'},{...v,tier:2,at:30}]){
    memory.set(key,JSON.stringify(invalid));
    assert.equal(read().tier,0);
  }
  memory.set(key,'broken');
  assert.equal(read().tier,0);
  Object.defineProperty(window,'localStorage',{get(){throw Error('denied');}});
  lod=read();
  frames(100,.05);
  assert.equal(lod.tier,1);
});

test('Only a clear view of a ship gets a marker',()=>{
  const a={x:0,y:5,z:0},b={x:30,y:0,z:0};
  assert.ok(lineOfSight(a,b,.5,()=>0,2)<1);
  assert.ok(lineOfSight(a,b,.5,x=>Math.max(0,10-Math.abs(x-15)),2)>12.5);
  const near={x:.5,y:.52,w:.14,h:.22},far={x:.48,y:.5,w:.061,h:.09};
  assert.ok(masked(far,.48,.53,[near,far]));
  assert.ok(!masked(near,.5,.51,[near,far]));
  assert.ok(!masked(far,.29,.53,[near,far]));
});

test('Marker positions respect the real screen edges, neighbouring ships and the text',()=>{
  const view={fullWidth:844,fullHeight:390,offsetX:0};
  const ship={x:.24,y:.57,w:.03,h:.06};
  assert.ok(marker(ship,view,[],[ship]));
  assert.equal(marker(ship,{...view,offsetX:-140},[],[ship]),undefined);
  for(const fullWidth of [320,390,844,1000,1720]){
    const placed=[];
    for(let i=0;i<=100;i++){
      const hit={...ship,x:i/100,y:.58+.28*Math.sin(i*.51)};
      const label=marker(hit,{...view,fullWidth},placed,[hit]);
      if(!label)continue;
      const {x,y}=label;
      assert.ok(x*fullWidth>=20&&(1-x)*fullWidth>=20);
      assert.ok(y*390>=19&&(1-y)*390>=(fullWidth<=760?117:19));
      for(const p of placed)assert.ok(Math.hypot((x-p.x)*fullWidth,(y-p.y)*390)>=42);
      placed.push(label);
    }
    assert.ok(placed.length>9);
  }
});

test('The nine sailors, canvas and paddle wheel are animated by the exported flagship',async()=>{
  const model=await glb('flagship');
  installFlagship(model);
  const {ship,advance}=flagship();
  const crew=[],cloth=[];
  ship.traverse(n=>{
    if(n.userData.station)crew.push(n);
    if(n.userData.fabric)cloth.push(n);
  });
  assert.equal(crew.length,9);
  assert.ok(cloth.length>3);
  const wheel=ship.getObjectByName('Portwheel');
  function pose(t,gust){
    advance(t,{gust});
    ship.updateMatrixWorld();
    return {
      wheel:wheel.matrixWorld.toArray(),
      fabric:cloth.flatMap(n=>n.morphTargetInfluences),
      people:crew.map(n=>{
        const out=[];
        n.traverse(part=>out.push(...part.matrixWorld.elements));
        return out;
      })
    };
  }
  const a=pose(.21,.07),b=pose(1.22,.89);
  assert.notDeepEqual(a.wheel,b.wheel);
  assert.notDeepEqual(a.fabric,b.fabric);
  crew.forEach((n,i)=>assert.notDeepEqual(a.people[i],b.people[i],n.name));
});

async function crewedBattle(t){
  fixture(t);
  installFauna(await glb('wildlife'));
  installFlagship(await glb('flagship'));
  installGarden(await glb('reef'));
  const control=()=>Object.assign(new EventTarget(),{
    style:{},classList:{contains:()=>false,toggle(){},add(){},remove(){}},
    setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];}
  });
  document.createElement=control;
  const buttons=new Map();
  const deck=Object.assign(control(),{
    closest(){return null;},getBoundingClientRect:()=>({width:1600,height:800,left:0,top:0}),
    querySelector(k){if(!buttons.has(k))buttons.set(k,control());return buttons.get(k);},
    querySelectorAll(){return [];},appendChild(){},contains(){return true;}
  });
  const engine=helm();
  const island=await glb('island');
  const game=rivals({querySelector:()=>deck},null,engine,undefined,Promise.resolve(island));
  await Promise.resolve();
  const {ship}=flagship();
  const camera=new PerspectiveCamera(42,2,.5,4000);
  camera.position.set(40,9,22);camera.lookAt(0,5,0);
  camera.setViewOffset(1600,800,-270,0,1600,800);
  camera.updateMatrixWorld();
  const f={dt:0,width:70,distance:45,offset:.17};
  game.prepare(f);
  game.advance(0,f,camera,ship,()=>{});
  return {game,f,camera,ship,engine,deck,buttons};
}

test('The Blender hull goes under bow first and the blast stays behind when the model is reused',async t=>{
  const {game,f,camera,ship,buttons}=await crewedBattle(t);
  const fire=()=>buttons.get('[data-fire]').dispatchEvent(new Event('click'));
  let now=0;
  function advance(dt){
    f.dt=dt;
    game.prepare(f);
    game.advance(now+=dt,f,camera,ship,()=>{},()=>({y:0,pitch:0,roll:0,bow:0}),()=>0);
    game.group.updateMatrixWorld(true);
  }
  fire();fire();fire();
  const target=f.game.targets[0];
  advance(-target.bursts.at(-1).age+.01);
  const rival=f.hulls[0],mast=rival.getObjectByName('main');
  const blast=f.game.explosions.at(-1);
  const anchor=({x,y,z})=>[x,y,z];
  const centre=anchor(blast);
  assert.equal(f.game.explosions.length,3);
  advance(2.67);
  assert.equal(target.phase,'sinking');
  assert.ok(rival.visible&&mast.visible&&mast.rotation.x>.2);
  assert.ok(rival.localToWorld(new Vector3(-10,1,0)).y<0);
  assert.ok(rival.localToWorld(new Vector3(10,1,0)).y>0);
  assert.ok(new Box3().setFromObject(mast).max.y>0);
  assert.deepEqual(anchor(blast),centre);
  advance(sinkSeconds-2.78);
  assert.ok(rival.visible);
  for(const section of rival.children.filter(n=>n.visible)){
    assert.ok(new Box3().setFromObject(section).max.y<0,section.name);
  }
  advance(.12);
  assert.equal(rival.visible,false);
  const smoke=()=>game.group.children[0].children.filter(n=>n.visible&&n.material?.uniforms?.field);
  assert.equal(smoke().length,1);
  const cloud=smoke()[0];
  const x=cloud.position.x;
  advance(.5);
  assert.equal(target.generation,1);
  assert.equal(f.game.score,1);
  assert.ok(rival.visible&&rival.children.every(n=>n.visible));
  assert.equal(mast.rotation.x,0);
  assert.deepEqual(anchor(f.game.explosions[0]),centre);
  assert.ok(cloud.visible&&cloud.position.x>x);
  advance(smokeSeconds-sinkSeconds);
  assert.equal(smoke().length,0);
  assert.equal(f.game.explosions.length,0);
});

test('Select an escort and fire without advancing time or leaving the current world',async t=>{
  const {game,f,camera,ship,engine,deck,buttons}=await crewedBattle(t);
  const key=code=>deck.dispatchEvent(Object.assign(new Event('keydown'),{code}));
  key('Digit2');
  const press=()=>deck.dispatchEvent(Object.assign(new Event('pointerdown'),{button:0,clientX:1220,clientY:154}));
  const release=()=>deck.dispatchEvent(new Event('click'));
  press();engine.dragged=true;release();engine.dragged=false;
  assert.equal(f.game.splashes.length,0);
  press();deck.dispatchEvent(new Event('pointercancel'));release();
  assert.equal(f.game.splashes.length,0);
  press();release();
  assert.equal(f.game.splashes.length,1);
  assert.equal(f.game.splashes[0].origin.friend,1);
  assert.equal(f.game.targets[0].phase,'waiting');
  buttons.get('[data-fire]').dispatchEvent(new Event('click'));
  const first=f.game.targets[0].bursts[0];
  assert.equal(first.origin.friend,1);
  assert.equal(first.origin.x,f.hulls[0].position.x);
  assert.equal(first.origin.z,f.hulls[0].position.z);
  const retained={...first.origin};
  f.dt=.18;
  game.prepare(f);
  game.advance(.18,f,camera,ship,()=>{});
  key('Digit3');
  buttons.get('[data-fire]').dispatchEvent(new Event('click'));
  assert.equal(f.game.targets[0].bursts[1].origin.friend,2);
  assert.deepEqual(first.origin,retained);
  const hulls=f.hulls.slice();
  assert.equal(hulls.length,3);
  const dock=buttons.get('.landfall'),age=first.age;
  dock.dispatchEvent(new Event('click'));
  let tSea=0;
  for(const dt of [3,6,5,1,3]){
    f.dt=dt;
    if(tSea===14){
      assert.equal(buttons.get('.hint').textContent,'Treasure found');
      dock.dispatchEvent(new Event('click'));
    }
    game.prepare(f);
    game.advance(tSea+=dt,f,camera,ship,()=>{});
    assert.equal(first.age,age);
    for(const hull of hulls){
      assert.ok(f.hulls.includes(hull));
      for(let node=hull;node;node=node.parent)assert.ok(node.visible);
    }
  }
  f.dt=2;
  game.prepare(f);
  assert.ok(first.age>age);
  game.pause(true);
  game.prepare(f);
  buttons.get('[data-fire]').dispatchEvent(new Event('click'));
  assert.equal(f.game.targets[0].hits,2);
});

test('The swimming library and wreck preserve animation after glTF import',async()=>{
  installFauna(await glb('wildlife'));
  for(const name of ['shark','humpback','dolphin','tang','clownfish','silver','butterfly']){
    const a=animal(name),b=animal(name);
    a.swim(1.7);b.swim(4.5);
    assert.notDeepEqual(a.body.children[0].morphTargetInfluences,b.body.children[0].morphTargetInfluences);
  }
  for(const [file,names] of [['pelagic',['Turtle','Manta','Octopus']],['wreck',['Wreck']]]){
    const asset=await glb(file);
    for(const name of names){
      const {body,pose}=animated(asset,name);
      const capture=t=>{
        pose(t);body.updateMatrixWorld();
        const result=[];
        body.traverse(o=>result.push(...o.matrixWorld.elements,...o.morphTargetInfluences??[]));
        return result;
      };
      assert.notDeepEqual(capture(.35),capture(1.4),name);
    }
  }
});

test('Every approach clears the full camera orbit even when looking away',()=>{
  for(const target of encounter().tick(0).targets){
    for(const [width,distance,offset] of [[47,62,0],[70,45,.17],[63,77,.2],[122,45,.17]]){
      for(let t=0;t<=35;t+=.25){
        const {x,z,far,scale}=approach({...target,phase:'approach',age:t},1,t,{width,distance,offset});
        assert.ok(Math.hypot(x,z)>=distance+17.99);
        assert.ok(scale>.49&&scale<1.04);
        assert.ok(far>20);
      }
    }
  }
});

test('Returning from Sunbreak restores the lights and haze in the other seas',()=>{
  const scene=new Scene(),sun=new DirectionalLight(),fill=new DirectionalLight();
  const sky=new HemisphereLight(0x447788,0x102030),boat=new Group();
  sun.position.set(12,25,-32);
  fill.position.set(-7,3,4);
  scene.fog=new FogExp2(0x97a1a9,.0069);
  const start=[sun.position.clone(),fill.position.clone(),sky.groundColor.clone(),scene.fog.density];
  const world=fable(null,{});
  for(const tier of [0,1,2,0]){
    scene.add(world.skyPlane,world.sea);
    world.resize({getDrawingBufferSize:s=>s.set(1730,900)},tier);
    const frame={dt:.03,az:1.2,horizon:.63,width:60,offset:.14,distance:46,hulls:[boat]};
    world.light(3,frame,{sun,fill,sky,scene,boat});
    world.advance(3,frame);
    assert.notDeepEqual(sun.position,start[0]);
    assert.equal(world.sea.children.length,5);
    assert.equal(world.sea.children[0].material.uniforms.steps.value,[16,12,8][tier]);
    scene.remove(world.skyPlane,world.sea);
    assert.deepEqual([sun.position,fill.position,sky.groundColor,scene.fog.density],start);
  }
});

test('The outer reef recedes as the reader descends and leaves the channel clear',async()=>{
  installGarden(await glb('reef'));
  const root=new Group(),advance=canyon(root,{});
  for(const span of [11,45]){
    advance({span,offset:0});
    const middle=root.children.filter(g=>g.visible && Math.abs(g.position.y)<12);
    assert.ok(middle.some(g=>g.position.x<0)&&middle.some(g=>g.position.x>0));
    assert.ok(middle.every(g=>g.children.length && g.children.every(m=>m.geometry.attributes.position.count>0)));
    const previous=middle.map(g=>new Vector3().copy(g.position));
    advance({span,offset:1});
    for(const [i,g] of middle.entries()){
      const projected=g.position.clone().sub(previous[i]).y/(1-g.position.z/28);
      assert.ok(projected>0&&projected<17.6);
      assert.ok(Math.abs(g.position.x)/(1-g.position.z/28)>span*.49);
    }
  }
});

test('The wreck sits on a seabed reaching the lens, even in portrait',async()=>{
  const root=new Group();
  const assets={wreck:glb('wreck'),pelagic:glb('pelagic')};
  const advance=seabed(root,assets,{classList:{add(){}}},m=>m);
  await Promise.all(Object.values(assets));
  const site=root.getObjectByName('Wreck').parent;
  const floor=site.children.find(o=>o.material?.uniforms?.reach);
  for(const span of [8,11,22,46,66]){
    for(let time=0;time<60;time+=.41){
      advance(time,{span,last:.5,midway:-1,cursor:[0,0],energy:0,ice:0});
      const edge=site.position.z+site.scale.z*(1.2+floor.material.uniforms.reach.value);
      assert.ok(edge>=27);
      const octopus=root.getObjectByName('Octopus');
      assert.ok(octopus.position.y>site.position.y+.2*octopus.scale.y);
    }
  }
});

test('The vertical glass meets sea level in the overlap at any bearing and pinch scale',()=>{
  const camera=new PerspectiveCamera(42,1,.5,4000);
  for(const [w,h] of [[390,365],[920,580],[2000,1100]]){
    for(const zoom of [.68,1,2.1]){
      frameShip(camera,{zoom},w,h);
      for(const bearing of [-2.6,-.12,1.03]){
        camera.position.set(48*Math.sin(bearing),13,48*Math.cos(bearing));
        camera.lookAt(0,4,0);
        camera.updateMatrixWorld();
        for(const band of [.011,.21,.31]){
          const distance=glassDistance(camera,band);
          const atGlass=camera.position.clone().multiplyScalar(1-distance/48);
          atGlass.y=0;
          atGlass.project(camera);
          assert.ok(Math.abs(atGlass.y+1-band)<1e-6);
        }
      }
    }
  }
});

test('Zoom frames the flagship without moving ships or changing the firing lanes',()=>{
  const camera=new PerspectiveCamera(42,1,.5,4000);
  camera.position.set(40,9,17);
  camera.lookAt(0,4,0);
  camera.updateMatrixWorld();
  const origin=camera.position.clone(),stern=new Vector3(0,4,0),lens=[];
  const target={generation:1,age:4,side:-1,lane:1,phase:'flight'};
  let other;
  for(const zoom of [1,2.1,.68,1]){
    const f={distance:44,width:66,zoom};
    frameShip(camera,f,1280,800);
    assert.deepEqual(camera.position,origin);
    const place=approach(target,1,2,f);
    other??=place;
    assert.deepEqual(place,other);
    const centre=stern.clone().project(camera);
    assert.ok(Math.abs(centre.x-f.offset*2)<1e-6);
    const scale=stern.clone().add(new Vector3(0,1,0)).project(camera).y-centre.y;
    lens.push(scale);
    assert.ok(Math.abs(scale-zoom*lens[0])<1e-6);
    if(zoom>1)assert.ok(f.offset<f.formation);
  }
});

test('The Blender bell closes ahead of its rim, propels the jelly, then the filaments trail',async()=>{
  installGarden(await glb('reef'));
  const j=fromReef('Jelly');
  const weights=name=>{
    const mesh=j.body.children.find(o=>o.morphTargetDictionary?.[name]!==undefined);
    return mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]];
  };
  const at=seconds=>{
    driftJelly(j,0,seconds/.99,{span:40,dt:1/60,offset:0},0);
    return {y:j.body.position.y,contract:weights('Contract'),curl:weights('Curl'),trail:weights('TrailSin')};
  };
  const start=at(1/24),push=at(13/24),curl=at(16/24),rest=at(43/24);
  assert.ok(push.contract>start.contract+.65&&push.contract>rest.contract+.6);
  assert.ok(curl.curl>push.curl);
  assert.ok(Math.abs(curl.trail-rest.trail)>.05);
  assert.ok((push.y-start.y)/(13-1)>(rest.y-curl.y)/(43-16)*2);
  const frame={span:40,offset:0,dt:1/60,cursor:[18,-10]};
  for(let i=0;i<360;i++)driftJelly(j,0,2+i/60,frame,0);
  assert.ok(j.x>4);
  frame.cursor=[-18,10];
  for(let i=0;i<600;i++)driftJelly(j,0,8+i/60,frame,0);
  assert.ok(j.x<0);
});

test('The exported island opens its own chest at the jetty and resets on casting off',async()=>{
  installFlagship(await glb('flagship'));
  const model=await glb('island');
  const click=new EventTarget(),hint={},frame={dt:.1};
  const deck={querySelector:n=>n==='.landfall'?click:hint,classList:{toggle(){}}};
  const dock=harbour(deck,Promise.resolve(model),()=>{});
  await Promise.resolve();
  const lid=model.scene.getObjectByName('Lid');
  assert.ok(model.scene.getObjectByName('Pennant')&&lid);
  assert.equal(click.hidden,false);
  let clock=0;
  const tick=n=>{for(let i=0;i<n;i++){dock.step(frame);dock.advance(clock+=frame.dt,frame);}};
  tick(1);
  assert.equal(dock.busy,false);
  click.dispatchEvent(new Event('click'));
  tick(27);
  assert.equal(click.textContent,'Turn back');
  assert.equal(Math.abs(lid.rotation.x),0);
  tick(117);
  assert.equal(click.textContent,'Cast off');
  assert.equal(hint.textContent,'Treasure found');
  assert.ok(lid.rotation.x<-1.4);
  assert.equal(frame.cove.reveal,1);
  click.dispatchEvent(new Event('click'));
  tick(57);
  assert.equal(dock.busy,false);
  assert.equal(click.hidden,false);
  assert.equal(click.textContent,'Sail to island');
  assert.equal(Math.abs(lid.rotation.x),0);
  assert.equal(frame.cove.reveal,0);
});

test('Docking clears the flagship sails on the way in, on both drag stops and on the way out',async()=>{
  installFlagship(await glb('flagship'));
  const {ship}=flagship();
  const ray=new Raycaster(),target=new Vector3(),direction=new Vector3();
  for(const orbit of [-1.42,0,1.42]){
    const camera=new PerspectiveCamera(46,1.8,.1,350);
    const trip=crossing();
    trip.toggle();
    for(const dt of [7,1,1,1,1,1,2,1,.3,.4,.4,.4]){
      if(!trip.busy)break;
      const cove=trip.tick(dt);
      cove.orbit=orbit;
      camera.position.set(36,9,19);
      camera.lookAt(0,4,0);
      ship.position.set(0,-.5,0);
      harbourView(camera,{cove,distance:Math.hypot(36,19)},ship);
      assert.ok(camera.position.toArray().every(Number.isFinite));
      if(cove.visit>.6){
        target.set(cove.x+16,4.46,cove.z);
        ray.set(camera.position,direction.subVectors(target,camera.position).normalize());
        ray.far=camera.position.distanceTo(target);
        assert.equal(ray.intersectObject(ship,true).length,0);
      }
      if(cove.reveal===1)trip.toggle();
    }
  }
});

test('Each sea cuts its own live triangles, uniforms and detail tier only during a dive',t=>{
  fixture(t);
  const camera=new PerspectiveCamera(46,1.8,.1,350),edge=cutaway();
  camera.position.set(38,17,14);
  camera.lookAt(0,2,0);
  const copies=[],targets=[],slices=[];
  const renderer={
    getDrawingBufferSize:v=>v.set(2880,1800),
    copyFramebufferToTexture:tex=>copies.push(tex),
    setRenderTarget:target=>targets.push(target),
    render:(slice,view)=>{
      assert.equal(view,camera);
      assert.equal(targets.at(-1).height,1);
      assert.equal(targets.at(-1).width,2880);
      slices.push(slice);
    }
  };
  const storm=tempestSea({});
  function scroll(y,pinned=false,water=storm.mesh){
    window.scrollY=y;
    edge.advance(renderer,1440,900,{battle:pinned,distance:42},camera,water);
    const pane=water.material.uniforms.pane;
    if(edge.mesh.visible){
      const slice=slices.at(-1);
      assert.equal(targets.at(-1),null);
      assert.equal(slice.geometry,water.geometry);
      assert.equal(slice.material.vertexShader,water.material.vertexShader);
      assert.equal(slice.material.defines.GLASS_SLICE,1);
      for(const [key,slot] of Object.entries(water.material.uniforms)){
        assert.equal(slice.material.uniforms[key],slot);
      }
      edge.mesh.onBeforeRender(renderer);
    }
    return pane.value.x*900;
  }
  assert.equal(scroll(0),0);
  assert.equal(scroll(340,true),0);
  assert.equal(copies.length,0);
  assert.equal(slices.length,0);
  const depth=scroll(18);
  assert.ok(depth>0&&depth<212);
  const first=slices[0].geometry;
  storm.setTier(2);
  assert.equal(scroll(310),212);
  assert.notEqual(slices[1].geometry,first);
  assert.equal(slices[0],slices[1]);
  assert.equal(copies[0],copies[1]);
  assert.equal(copies[0].image.width,2880);
  assert.ok(copies[0].image.height>=2*(212+57));
  assert.ok(copies[0].image.height<=1800*.3);
  scroll(301,false,fable(null,{}).water);
  scroll(301,false,breakers(null,{}).water);
  assert.equal(new Set(slices).size,3);
  assert.equal(new Set(copies).size,1);
  assert.equal(scroll(0),0);
  assert.equal(copies.length,4);
});

test('Only pinching the deck zooms. Scrolling, site controls and browser shortcuts stay free',t=>{
  fixture(t);
  const deck=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({width:900})});
  const h=helm();
  connectHelm(deck,h,()=>assert.fail('unintended camera drag'));
  const send=(type,props={})=>deck.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  const zoom=()=>h.sample(0).zoom;
  assert.equal(send('wheel',{deltaY:200}),true);
  assert.equal(zoom(),1);
  assert.equal(send('wheel',{deltaY:-50,ctrlKey:true}),false);
  assert.ok(zoom()>1);
  send('wheel',{deltaY:-2000,ctrlKey:true});
  assert.equal(zoom(),2.1);
  send('wheel',{deltaY:3000,ctrlKey:true});
  assert.equal(zoom(),.68);
  assert.equal(send('keydown',{key:'0',metaKey:true}),true);
  assert.equal(zoom(),.68);
  send('keydown',{key:'0'});
  send('keydown',{key:'+',shiftKey:true});
  assert.ok(zoom()>1);
  send('keydown',{key:'-'});
  assert.equal(zoom(),1);
  send('gesturestart');
  send('gesturechange',{scale:1.4});
  send('wheel',{deltaY:-50,ctrlKey:true});
  assert.equal(zoom(),1.4);
  send('gesturechange',{scale:.82});
  send('gestureend');
  assert.ok(Math.abs(zoom()-.82)<1e-6);
  deck.closest=()=>({});
  assert.equal(send('wheel',{deltaY:80,ctrlKey:true}),true);
  assert.equal(send('gesturestart'),true);
  assert.ok(Math.abs(zoom()-.82)<1e-6);
});

test('Two fingers cancel the drag and suppress its click, even with overlapping Safari events',t=>{
  fixture(t);
  const deck=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({width:900}),contains:v=>v===deck});
  const h=helm();
  connectHelm(deck,h,()=>assert.fail('a pinch must not turn the ship'));
  const send=(type,props={})=>deck.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  const touches=(...xs)=>({touches:xs.map(clientX=>({clientX,clientY:0,target:deck}))});
  const primary={button:0,clientX:30,clientY:0,pointerId:1};
  send('pointerdown',primary);
  assert.equal(send('touchstart',touches(30)),true);
  assert.equal(send('touchstart',touches(30,80)),false);
  send('gesturestart');
  send('touchmove',touches(20,100));
  send('gesturechange',{scale:1.6});
  assert.equal(h.sample(0).zoom,1.6);
  send('touchmove',touches(10,40));
  assert.equal(h.sample(0).zoom,.68);
  send('touchend',touches(10));
  send('gestureend');
  send('pointermove',{...primary,clientX:100});
  send('pointerup',primary);
  assert.ok(h.dragged);
  send('pointerdown',primary);
  assert.ok(!h.dragged);
});

test('When the poster replaces the live ship, browser zoom resumes even mid-gesture',t=>{
  fixture(t);
  let still=false;
  const deck=Object.assign(new EventTarget(),{
    closest:selector=>still&&selector.includes('.hero:not(.sailing)')?{}:null
  });
  const h=helm();
  connectHelm(deck,h,()=>assert.fail('the poster should stay still'));
  const send=(type,props={})=>deck.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  assert.equal(send('gesturestart'),false);
  still=true;
  assert.equal(send('gesturechange',{scale:1.4}),true);
  assert.equal(send('wheel',{ctrlKey:true,deltaY:40}),true);
  assert.equal(send('keydown',{key:'+'}),true);
  still=false;
  assert.equal(send('gesturechange',{scale:2}),true);
  assert.equal(h.sample(1).zoom,1);
});
