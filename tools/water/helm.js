// Zoom the lens around the flagship. Changing the chase distance instead
// would also move the other ships and their firing positions. — GPT-6.3 Astra
export function helm() {
  let last,dragged=false,zoom=1;
  return {
    get dragged(){return dragged;},
    set dragged(value){dragged=value;},
    magnify(factor){
      if(factor===0)zoom=1;
      else if(factor>0)zoom=Math.max(.68,Math.min(2.1,zoom*factor));
    },
    sample(time){
      const dt=Math.min(.1,Math.max(0,time-(last??time)));
      last=time;
      return {dt,zoom,position:0,boost:0,bank:0,impact:0};
    }
  };
}

// The deck owns camera gestures. Links, controls and ordinary vertical
// scrolling keep their browser behaviour. — GPT-6.3 Astra
export function connectHelm(deck,engine,rotate) {
  let drag,pinch,gesture;
  // The listeners outlive a switch to reduced motion or the static
  // poster after context loss. Leave browser zoom alone then.
  // Found and fixed by GPT-6.3 Astra.
  const inactive='.paused,.hero:not(.sailing)';
  const controls='button:not(.ship-hit),a,.helm,.voyage,.command,'+inactive;
  const canZoom=target=>!target.closest?.(controls);
  function stop(){drag=pinch=gesture=undefined;}
  function magnify(event,factor){
    event.preventDefault();
    engine.dragged=true;
    drag=undefined;
    engine.magnify(factor);
  }
  // Trackpads send Ctrl-wheel in Chromium and Firefox. Safari supplies
  // cumulative gesture scales. Use just one stream per pinch. — GPT-6.3 Astra
  deck.addEventListener('wheel',e=>{
    if(!e.ctrlKey||!canZoom(e.target))return;
    if(gesture||pinch){e.preventDefault();return;}
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?deck.clientHeight:1);
    magnify(e,Math.exp(-.01*delta));
  },{passive:false});
  deck.addEventListener('gesturestart',e=>{
    if(!canZoom(e.target))return;
    gesture=1;
    magnify(e,1);
  },{passive:false});
  deck.addEventListener('gesturechange',e=>{
    if(!canZoom(e.target)){stop();return;}
    if(!gesture||!(e.scale>0))return;
    magnify(e,pinch?1:e.scale/gesture);
    gesture=e.scale;
  },{passive:false});
  deck.addEventListener('gestureend',()=>{gesture=undefined;});
  // A second finger cancels a one-finger orbit. Lifting either finger
  // cannot turn the rest of the gesture into a shot. — GPT-6.3 Astra
  function fingers(e){
    const [a,b]=e.touches;
    if(e.touches.length!==2||!deck.contains(a.target)||!deck.contains(b.target)||
       !canZoom(a.target)||!canZoom(b.target)){
      pinch=undefined;
      return;
    }
    const span=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    magnify(e,pinch&&span>0?span/pinch:1);
    pinch=span;
  }
  for(const name of ['touchstart','touchmove'])deck.addEventListener(name,fingers,{passive:false});
  for(const name of ['touchend','touchcancel'])deck.addEventListener(name,()=>{pinch=undefined;});
  deck.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.isPrimary===false||!canZoom(e.target))return;
    engine.dragged=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,width:deck.getBoundingClientRect().width};
  },{passive:true});
  deck.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const delta=drag.x-e.clientX;
    if(!engine.dragged&&Math.hypot(delta,e.clientY-drag.y)<=6)return;
    engine.dragged=true;
    deck.setPointerCapture?.(e.pointerId);
    rotate(delta/Math.min(500,drag.width*.32));
    drag.x=e.clientX;drag.y=e.clientY;
  },{passive:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave']){
    deck.addEventListener(name,e=>{
      // A ship marker yields capture to the deck once we start turning.
      // Only the deck losing capture ends that gesture. — GPT-6.3 Astra
      if(name==='lostpointercapture'&&e.target!==deck)return;
      if(drag&&drag.id===e.pointerId)drag=undefined;
    });
  }
  window.addEventListener('blur',stop);
  deck.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||deck.closest?.(inactive))return;
    if(['+','=','-','0'].includes(e.key)){
      e.preventDefault();
      engine.magnify(e.key==='0'?0:e.key==='-'?1/1.16:1.16);
    }else if(!e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
      e.preventDefault();
      rotate(e.key==='ArrowLeft'?-.16:.16);
    }
  });
}
