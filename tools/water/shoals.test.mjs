import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {Group,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {animal,installFauna} from './fauna.js';
import {seabed} from './seabed.js';
import {shoals} from './shoals.js';
import {cruise,divePointer,steer} from './swimming.js';

test('An idle pointer stays active across links and scrolling, and releases on exit or touch up',()=>{
  const page=new EventTarget(),view=new EventTarget();
  const cursor=divePointer(page,view);
  const bounds={left:40,top:80,width:800,height:400};
  const send=(event,fields={})=>page.dispatchEvent(Object.assign(new Event(event),
    {clientX:640,clientY:180,...fields}));
  assert.equal(cursor(bounds,24),undefined);
  send('pointermove');
  assert.deepEqual(cursor(bounds,24),[12,6]);
  send('pointerout',{relatedTarget:new EventTarget()});
  assert.deepEqual(cursor({...bounds,top:-20},24),[12,0]);
  assert.equal(cursor({...bounds,top:260},24),undefined);
  send('pointerout');
  assert.equal(cursor(bounds,24),undefined);
  send('pointerdown',{pointerType:'touch'});
  assert.deepEqual(cursor(bounds,24),[12,6]);
  send('pointerup',{pointerType:'touch'});
  assert.equal(cursor(bounds,24),undefined);
  send('pointerover');
  view.dispatchEvent(new Event('blur'));
  assert.equal(cursor(bounds,24),undefined);
});

test('The nose leads even after a sudden reversal, a bank and a change in scroll depth',()=>{
  const a={body:new Group()},dt=1/60;
  const {position,quaternion}=a.body;
  steer(a,0,0,0,0,0,0,10,5,0);
  let anchor=0;
  for(let i=0;i<180;i++){
    const nextAnchor=i<90?0:6;
    const last=position.clone();
    const speed=steer(a,dt,nextAnchor,i<50?-12:13,4,3,0,10,5,.4);
    const travel=position.clone().sub(last);
    travel.y-=nextAnchor-anchor;
    assert.ok(speed<=10);
    const nose=new Vector3(-1,0,0).applyQuaternion(quaternion);
    assert.ok(travel.distanceTo(nose.multiplyScalar(speed*dt))<1e-10);
    anchor=nextAnchor;
  }
  assert.ok(position.x>6);
});

test('A hovered larger animal follows across the view, with bounded speed and no jump on release',()=>{
  const a={body:new Group()},dt=1/30;
  a.body.scale.setScalar(5);
  const frame={span:42,focus:{},dt,ground:-Infinity};
  const advance=t=>cruise(a,frame,0,-7,0,0,0,0,t,8);
  advance(0);
  frame.cursor=[-7,0];
  frame.focus.moved=true;
  advance(dt);
  assert.equal(frame.focus.animal,a);
  frame.cursor=[12,4];
  for(let i=2;i<140;i++)advance(i*dt);
  assert.ok(a.body.position.x>5);
  const last=a.body.position.clone();
  frame.cursor=undefined;
  advance(140*dt);
  assert.ok(last.distanceTo(a.body.position)<=8*dt+1e-8);
  for(let i=141;i<269;i++)advance(i*dt);
  assert.ok(a.body.position.x<0);
});

async function model(file){
  const bytes=await readFile(new URL('../../docs/'+file+'.glb',import.meta.url));
  // Ignore image decoding only. Run the real Blender meshes, motion
  // tracks and Three.js transforms through the same steering. — GPT-6.3 Astra
  const {self,createImageBitmap}=globalThis;
  try{
    globalThis.self=globalThis;
    globalThis.createImageBitmap=async()=>({width:1,height:1});
    return await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  }finally{
    globalThis.self=self;
    globalThis.createImageBitmap=createImageBitmap;
  }
}

test('The actual mixed school circles a stationary cursor, chases it across the screen and disperses',async()=>{
  installFauna(await model('wildlife'));
  for(const fps of [60,20]){
    const bodies=[];
    const move=shoals((model,size)=>{
      model.body.scale.setScalar(size);
      bodies.push(model.body);
      return model;
    });
    const giants=Array.from({length:3},()=>({body:{visible:false,position:new Vector3()}}));
    const frame={span:45,offset:1,midway:.45,last:1.4,ground:-Infinity};
    const near=([u,v])=>bodies.filter(b=>{
      const {x,y,z}=b.position,k=1-z/28;
      return b.visible&&Math.hypot(u-x/k,v-y/k)<6;
    });
    const starboard=[14,-7],port=[-13,7];
    let tick=0;
    const advance=(seconds,point)=>{
      frame.cursor=point;
      for(let i=0;i<seconds*fps;i++)move(tick++/fps,1/fps,frame,giants);
    };
    advance(1);
    advance(3,starboard);
    const school=near(starboard);
    assert.ok(school.length>=15);
    assert.ok(new Set(school.map(b=>b.name)).size>=3);
    const old=school.map(b=>b.position.clone());
    advance(4,starboard);
    assert.ok(near(starboard).length>=15);
    assert.ok(school.filter((b,i)=>b.position.distanceTo(old[i])>1).length>=12);
    advance(3,port);
    assert.ok(near(port).filter(b=>school.includes(b)).length>=15);
    assert.ok(near(starboard).length<8);
    advance(4);
    assert.ok(near(port).filter(b=>school.includes(b)).length<4);
  }
});

test('Distant bearings draw every school horizontally while the deeper fish keep their own levels',async()=>{
  installFauna(await model('wildlife'));
  function sample(direction){
    const fish=[];
    const swim=shoals((model,size)=>{
      model.body.scale.setScalar(size);
      fish.push(model.body);
      return model;
    });
    const frame={span:46,offset:.65,midway:.55,last:1,ground:-Infinity};
    const giants=Array.from({length:3},()=>({body:new Group()}));
    for(const {body} of giants)body.visible=false;
    swim(0,0,frame,giants);
    frame.cursor=[direction*22,11];
    for(let i=1;i<=210;i++)swim(i/30,1/30,frame,giants);
    return fish.slice(0,-17).filter(b=>b.visible);
  }
  const left=sample(-1),right=sample(1);
  for(const species of ['silver','tang','butterfly','clownfish']){
    function mean(shoal){
      const group=shoal.filter(b=>b.name===species);
      return group.reduce((sum,b)=>sum+b.position.x,0)/group.length;
    }
    assert.ok(mean(right)>mean(left)+6,species);
  }
  for(const group of [left,right]){
    const levels=group.map(b=>b.position.y);
    assert.ok(Math.max(...levels)-Math.min(...levels)>10);
  }
});

test('Large swimmers take a wide turn toward a distant mouse without a hover or instantaneous reversal',async()=>{
  installFauna(await model('wildlife'));
  for(const [name,size,pace] of [['humpback',16.4,4.37],['shark',11.6,5.21],['dolphin',6.4,7.82]]){
    const a=animal(name),dt=1/30;
    a.body.scale.setScalar(size);
    const frame={span:46,focus:{},dt,cursor:[22,-10]};
    const advance=t=>cruise(a,frame,4,-10,0,-1,0,0,t*.47,pace);
    advance(0);
    const original=a.body.position.clone();
    for(let i=1;i<=300;i++){
      const speed=advance(i*dt);
      assert.ok(speed<=pace*.78);
      if(i===6)assert.ok(a.body.position.x<original.x);
    }
    assert.ok(a.body.position.x>original.x+7,name);
    assert.ok(Math.abs(a.body.position.y-4)<.1);
    assert.equal(frame.focus.animal,undefined);
  }
});

test('The ray, turtles and octopus follow the far side of the tank at their own pace',async()=>{
  const pelagic=await model('pelagic');
  async function sample(direction){
    const assets={pelagic:Promise.resolve(pelagic),wreck:Promise.resolve(null)};
    const move=seabed(new Group(),assets,null,m=>m);
    await Promise.all(Object.values(assets));
    const frame={span:46,midway:.65,last:.5,dt:1/30,focus:{},ice:0};
    const animals=move(0,frame);
    const initial=animals.map(a=>a.body.position.clone());
    frame.cursor=[direction*22,10];
    for(let i=1;i<=360;i++){
      move(i/30,frame);
      if(i===1)animals.forEach((a,j)=>assert.ok(initial[j].distanceTo(a.body.position)<.18));
    }
    return animals.map(a=>a.body.position.x);
  }
  const left=await sample(-1),right=await sample(1);
  assert.equal(left.length,4);
  for(let i=0;i<4;i++)assert.ok(right[i]-left[i]>6,'animal '+i);
});
