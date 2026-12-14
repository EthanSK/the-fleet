// Drag to look around. Even a drag that ends back at its starting point
// mustn't fire a shot. Ignore ordinary hover and the website controls. — GPT-6.3 Astra
export function helm() {
  let last,dragged=false;
  return {
    get dragged(){return dragged;},
    set dragged(value){dragged=value;},
    sample(time){
      const dt=Math.min(.1,Math.max(0,time-(last??time)));
      last=time;
      return {dt,position:0,boost:0,bank:0,impact:0};
    }
  };
}

export function connectHelm(deck,engine,rotate) {
  let drag;
  function stop(){drag=undefined;}
  deck.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.isPrimary===false||e.target.closest?.('button:not(.ship-hit),a,.helm,.voyage,.command'))return;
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
      if(drag&&drag.id===e.pointerId)stop();
    });
  }
  window.addEventListener('blur',stop);
  deck.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      rotate(e.key==='ArrowLeft'?-.16:.16);
    }
  });
}
