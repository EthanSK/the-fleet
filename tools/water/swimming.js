const {abs,atan2,cos,exp,hypot,max,min,sin}=Math;

// Ethan's “swim around where the mouse is” uses the same camera ray at
// every depth. Read the document so text and links do not block hover.
// A still mouse stays interesting until it leaves the water. — GPT-6.3 Astra
export function divePointer(page,view){
  let marker;
  function point(e){
    if(e.isPrimary!==false)marker={x:e.clientX,y:e.clientY};
  }
  function leave(){marker=null;}
  for(const event of ['pointerover','pointermove','pointerdown']){
    page.addEventListener(event,point,{passive:true});
  }
  page.addEventListener('pointerup',e=>{if(e.pointerType==='touch')leave();});
  page.addEventListener('pointercancel',leave);
  page.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave();});
  page.addEventListener('visibilitychange',leave);
  view.addEventListener('blur',leave);
  return function cursor(bounds,height){
    if(!marker||!bounds.width||!bounds.height)return;
    const u=(marker.x-bounds.left)/bounds.width;
    const v=(marker.y-bounds.top)/bounds.height;
    if(u<0||u>1||v<0||v>1)return;
    return [(u-.5)*height*bounds.width/bounds.height,(.5-v)*height];
  };
}

// The wildlife models point down local -X. Bank about that axis *after*
// yaw and pitch. Advancing along the nose avoids backing up or sliding
// sideways when the pointer changes direction. Scroll moves the habitat,
// never the fish's heading or its stroke rate. — GPT-6.3 Astra
export function steer(a,dt,anchor,x,y,z,yaw,limit,agility,bank){
  const {position,rotation}=a.body;
  if(a.anchor===undefined||dt===undefined){
    position.set(x,y+anchor,z);
    rotation.set(bank,yaw,0,'YZX');
    a.speed=0;
  }else{
    position.y+=anchor-a.anchor;
    const dx=x-position.x,dy=y+anchor-position.y,dz=z-position.z;
    const aim=atan2(dz,-dx)-rotation.y;
    const turn=atan2(sin(aim),cos(aim));
    const delta=agility*dt;
    const yawStep=max(-delta,min(delta,(1-exp(-delta*1.6))*turn));
    const pitch=-atan2(dy,max(.04,hypot(dx,dz)));
    const climb=min(1.13,.23+.137*agility);
    const tilt=max(-climb,min(climb,pitch));
    const speed=min(limit,hypot(dx,dy,dz)*agility*.8);
    const drive=speed*(.32+.68*max(0,cos(turn)));
    a.speed+=(drive-a.speed)*(1-exp(-delta*1.8));
    rotation.y+=yawStep;
    rotation.z+=(tilt-rotation.z)*(1-exp(-delta*1.27));
    rotation.x+=(bank+.41*sin(turn)-rotation.x)*(1-exp(-delta));
    const travel=a.speed*dt,flat=travel*cos(rotation.z);
    position.x-=flat*cos(rotation.y);
    position.y-=travel*sin(rotation.z);
    position.z+=flat*sin(rotation.y);
  }
  a.anchor=anchor;
  return a.speed;
}

// Even a “horizontally far away” mouse draws every animal across its
// own layer. A close encounter also invites a vertical loop. The larger
// bodies need room to turn and coast between strokes. — GPT-6.3 Astra
export function cruise(a,frame,anchor,x,y,z,yaw,bank,arc,pace){
  const {body}=a,{cursor,focus={},dt,ground=-Infinity}=frame;
  const {position,scale}=body;
  if(!body.visible){
    a.anchor=undefined;
    if(focus.animal===a)focus.animal=null;
    return 0;
  }
  if(cursor&&focus.moved&&a.anchor!==undefined){
    const k=1-position.z/28;
    const dx=cursor[0]*k-position.x,dy=cursor[1]*k-position.y;
    const reach=scale.x*(.17+.32*abs(cos(body.rotation.y)));
    if(hypot(dx/(reach+.32),dy/(scale.x*.17+.38))<1)focus.animal=a;
  }
  const close=focus.animal===a;
  if(cursor&&a.anchor!==undefined){
    const radius=min(.22*frame.span,scale.x*.52+(close?1.1:3.2));
    const k=1-z/28;
    const center=cursor[0]*(close?.91:.83);
    x=(center+radius*sin(arc))*k;
    if(close)y=(cursor[1]*.82+min(2.4,radius*.57)*sin(arc*2))*k-anchor;
    else pace*=.65+.12*sin(arc*1.63);
  }
  const agility=.63+6/(scale.x+1.25)+(close?.31:0);
  const lift=max(y,ground+scale.x*.25-anchor);
  return steer(a,dt,anchor,x,lift,z,yaw,pace,agility,bank);
}

// Reef.blend contracts the bell over the first 13 of 49 frames. Each
// contraction drives one stroke, then the animal coasts as it refills.
// Keep the speed continuous at the loop seam. — GPT-6.3 Astra
export function driftJelly(j,i,t,{cursor,span,offset,dt},bottom){
  const {body:b}=j;
  const clock=t*(.85+.14*cos(i*4.12))+i*1.43;
  const cycle=2*Math.PI*24/49,phase=(clock-.415)*cycle;
  const stroke=1+.81*cos(phase)+.24*cos(phase*2);
  const lift=clock+(.81*sin(phase)+.12*sin(phase*2))/cycle;
  const a=clock*.42+i*2.75;
  // At the wreck the two currents split in depth, clear of the rigging.
  const lane=i%3?-15.4:10.85;
  const z=3+5*sin(i*.871)+.43*cos(a*.41);
  const depth=z+(lane-z)*bottom;
  const k=1-depth/28;
  const origin=span*.411*sin(i*7.32+.38*sin(a*.27))+.68*sin(a);
  const width=span*k;
  const home=origin+(width*(i%2?1:-1)*(.305+.111*cos(a*.32))-origin)*bottom;
  const x=j.x??home;
  const dx=cursor?cursor[0]*k+.093*width*sin(a+i*1.3)-x:home-x;
  const current=Math.tanh(dx/3.5)*(cursor?1.42+.33*sin(i*2.3):.69);
  const steer=1-exp(-dt*1.64);
  j.flow=(j.flow??0)+(current-(j.flow??0))*steer;
  j.x=x+j.flow*dt*(.48+.52*stroke);
  const y=(lift*(.71+.113*sin(i))+i*11.56+offset*19.38)%52-25;
  b.position.set(j.x,y,depth);
  b.scale.setScalar((.98+.8*(1+sin(i*7.79)))*(1-(i%3?.05:.38)*bottom));
  b.rotation.set(.12*cos(a),.41*sin(a*.64),.13*cos(a)-.47*j.flow-.042*sin(phase));
  j.pose(clock);
}
