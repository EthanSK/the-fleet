// docs/water.js starts the selected Three.js scene. Build the browser module with npm run build --prefix tools/water. — GPT-6.3 Astra
import {
  DirectionalLight, FogExp2, HemisphereLight, PCFShadowMap, PerspectiveCamera, PointLight, Scene, Vector3, WebGLRenderer
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { installFauna } from './fauna.js';
import { installGarden } from './garden.js';
import { createAquarium as dive } from './aquarium.js';
import { cutaway } from './cutaway.js';
import { bubbles, bowWash } from './whitewater.js';
import { lens } from './lens.js';
import { createTempest } from './tempest.js';
import { fable } from './fable.js';
import { gale } from './weather.js';
import { atmosphere } from './atmosphere.js';
import { flagship, installFlagship } from './flagship.js';
import { breakers } from './breakers.js';
import { helm, connectHelm } from './helm.js';
import { harbourView } from './island.js';
import { rivals } from './rivals.js';
import { detail, pixelRatio } from './quality.js';
import { chase, trim, frameShip, viewHeight } from './swell.js';

const loader=new GLTFLoader();
let marine;
// Both cameras share the sun's position, light and storm colour. — GPT-6.3 Astra
const deepAssets={daylight:new Vector3(.65,1,0)};
export function createAquarium(canvas,context,refresh) {
  return dive(canvas,context,deepAssets,refresh);
}
// Either library can bring the dive to life on its own. A quick scroll
// starts it immediately, and each model is fetched once across both cameras.
// Found and fixed by GPT-6.3 Astra.
function loadMarine(urls){
  if(!marine){
    marine=Promise.any([
      loader.loadAsync(urls.reef).then(installGarden),
      loader.loadAsync(urls.wildlife).then(installFauna)
    ]);
    marine.catch(error=>console.warn('Could not load the reef or wildlife', error));
  }
  return marine;
}

// Start the other models after the ship. A delayed reef never holds up
// a voyage, and returning from a dive reuses both downloads. — GPT-6.3 Astra
export async function loadFleet(urls,bytes){
  installFlagship(await loader.parseAsync(bytes,''));
  loadMarine(urls);
}

export async function loadDive(urls){
  await loadMarine(urls);
  for(const name of ['pelagic','wreck']){
    deepAssets[name]??=loader.loadAsync(urls[name]).catch(error=>{
      console.warn('Could not load '+name,error);
      return null;
    });
  }
}

// Orbit the vessel with a perspective lens. The ship, smoke, crew, waves
// and opponents all occupy the same world, even when steering hard. — GPT-6.3 Astra
export function createOcean(canvas,context,storm,selection,refresh) {
  const hero=canvas.closest('.hero');
  const renderer=new WebGLRenderer({canvas,context,alpha:true});
  renderer.setClearColor(0,0);
  const camera=new PerspectiveCamera(42,1,.45,1320);
  const scene=new Scene();
  const film=lens(renderer);
  scene.fog=new FogExp2(0x97a1a9,.0069);
  const poster=hero.querySelector('.flagship img');
  const vessel=flagship(poster);
  const cells=bubbles(),wash=bowWash(cells);
  const highSeas=breakers(storm,cells);
  let sea=highSeas;
  const air=atmosphere(),edge=cutaway(deepAssets.daylight);
  const engine=helm(),levels=new Map();
  let lod,sceneName,tempest;
  const island=canvas.dataset.island&&loader.loadAsync(canvas.dataset.island).catch(error=>{
    console.warn('Could not load the island',error);
    return null;
  });
  const battle=rivals(hero,poster,engine,cells,island);
  const picker=document.querySelector('.seas');
  let polar=false,needsSize=true;
  const worlds=new Map();
  const builders={sunbreak:fable};
  function switchWorld(id) {
    const builder=builders[id];
    if(builder&&!worlds.has(id))worlds.set(id,builder(storm,cells));
    const next=worlds.get(id)??highSeas;
    if(next===sea)return;
    scene.remove(sea.skyPlane,sea.sea);
    sea=next;
    scene.add(sea.skyPlane,sea.sea);
    needsSize=true;
  }
  function select(name){
    if(sceneName==='tempest')tempest.suspend();
    sceneName=name;
    if(sceneName==='tempest'){
      film.release();
      tempest??=createTempest(canvas,renderer,storm,battle,cells);
    }else if(battle.group.parent!==scene)scene.add(battle.group);
    if(!levels.has(sceneName))levels.set(sceneName,detail(sceneName));
    lod=levels.get(sceneName);
    lod.reset();
    needsSize=true;
    polar=sceneName==='northern-lights';
    switchWorld(sceneName);
  }
  const sun=new DirectionalLight(0xffd595,4.6),fill=new DirectionalLight(0xffdfb8,2.13);
  const sky=new HemisphereLight(0xa4d8ff,0xd07c4e,1.69);
  const flash=new PointLight(0xff8932,0,19,1.72);
  flash.position.set(-4,5,4);
  sun.position.set(12,25,-32);fill.position.set(-7,3,4);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=PCFShadowMap;
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:26,bottom:-18,near:1,far:82});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.036;sun.shadow.bias=-.00023;
  vessel.ship.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  for(const z of [-2.9,2.9]){
    const lantern=new PointLight(0xff8320,11,6,1.8);
    lantern.position.set(10.89,5.6,z);
    vessel.ship.add(lantern);
  }
  scene.add(...wash.meshes,sea.skyPlane,sea.sea,air.mesh,vessel.ship,battle.group,sky,fill,sun,flash);
  connectHelm(hero.querySelector('.deck'),engine,battle.turn);
  let pixels,w,h,lastBow,dusk=0;
  const size=()=>{
    const box=canvas.getBoundingClientRect();
    w=box.width;h=box.height;
    if(!w||!h)return;
    const scale=pixelRatio(renderer,w,h,lod.tier);
    renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
    if(sceneName==='tempest')tempest.resize(w,h,canvas.width,canvas.height,lod.tier);
    else {
      sea.resize(renderer,lod.tier);
      film.resize(lod.tier);
    }
    pixels=h*scale;
    needsSize=false;
  };
  const observer=new ResizeObserver(()=>{needsSize=true;refresh();});
  observer.observe(canvas);
  return {
    pause:battle.pause,leave:battle.leave,
    draw(time,elapsed) {
      if(picker.hidden)picker.hidden=false;
      const choice=selection();
      if(sceneName!==choice)select(choice);
      const f=engine.sample(time);
      f.polar=polar;f.gust=polar?.16:gale(time);
      if(lod.sample(needsSize?0:elapsed)||needsSize)size();
      if(!w||!h)return;
      f.tier=lod.tier;
      battle.prepare(f);
      if(sceneName==='tempest'){
        tempest.draw(time,f,edge);
        film.waterline(edge.mesh,tempest.camera);
        return;
      }
      sun.castShadow=f.tier<2;
      scene.fog.color.set(polar?0x133f50:0x847e73);
      const swell=trim(0,0,time-.11,1,-.25*f.position);
      const {pan,position}=f;
      const boat=vessel.ship;
      const strike=swell.bow-(swell.y-10*Math.sin(swell.pitch));
      f.impact=Math.max(.2,Math.min(2.1,.34+.59*f.boost+.43*strike+
        .18*Math.max(0,(swell.bow-(lastBow??swell.bow))/Math.max(.01,f.dt))));
      lastBow=swell.bow;
      boat.position.y=swell.y-.69+Math.sin(2.8*time)*.12;
      boat.rotation.set(swell.roll+f.bank,-.25*position,swell.pitch+.023*Math.sin(2.4*time)+f.recoil*.046,'YXZ');
      vessel.advance(time,f);

      const aspect=w/h;
      f.compact=w<=760;
      const full=f.battle;
      const worldHeight=viewHeight(aspect,f.compact);
      f.distance=worldHeight/(2*Math.tan(Math.PI*camera.fov/360));
      f.width=worldHeight*aspect;
      const eye=chase(time,pan,f.distance,swell.y,polar);
      f.az=eye.az;
      camera.position.set(eye.x,eye.eye,eye.z);
      camera.lookAt(0,eye.centre,0);
      frameShip(camera,f,w,h);
      camera.updateMatrixWorld();
      f.horizon=.5+(eye.eye-eye.centre)/worldHeight;
      harbourView(camera,f,boat);
      f.horizon=.5+(f.horizon-.5)*f.zoom;
      camera.updateMatrixWorld();

      // Keep the time of day in High Seas when comparing it with
      // Northern Lights, even while paused. Found and fixed by GPT-6.3 Astra.
      if(!polar)dusk+=((full&&f.round%4>=2?.75:0)-dusk)*(1-Math.exp(-f.dt*.65));
      const night=polar?1:dusk;
      sun.color.set(polar?0x8ad8ff:0xffd595);
      sky.color.set(polar?0xa4e8ff:0xa4d8ff);
      fill.color.set(polar?0x91becb:0xffdfb8);
      f.night=night;
      sun.intensity=(4.75-night*2.46)*(1-.26*f.gust);
      sky.intensity=1.75-.78*night;
      fill.intensity=2.24-night*1.31;
      flash.intensity=153*f.glow;
      if(f.muzzle)flash.position.set(f.muzzle.x,f.muzzle.y+1.5,f.muzzle.z);
      sea.light?.(time,f,{sun,sky,fill,flash,scene,camera,boat});
      for(const m of wash.meshes)m.visible=f.cove.wash>0;
      air.mesh.visible=f.cove.spray>0;
      if(air.mesh.visible)air.advance(time,boat,f);
      if(f.cove.wash>0)wash.advance(time,boat,f,sea.height);
      battle.advance(time,f,camera,boat,air.add);
      air.flush(pixels*camera.zoom*f.distance/worldHeight);
      sea.advance(time,f);
      edge.advance(renderer,w,h,f,camera,sea.water);
      film.draw(scene,camera,edge.mesh);
    }
  };
}
