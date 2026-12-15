// Click anywhere on the sea. The first swell under the pointer wins,
// even with the off-centre lens or a close pinch. A sky click carries
// out towards the horizon on that bearing. — GPT-6.3 Astra
export function landfall({origin,direction},height,t,reach){
  const x=d=>origin.x+d*direction.x;
  const z=d=>origin.z+d*direction.z;
  const wet=d=>origin.y+d*direction.y<=height(x(d),z(d),t);
  let near=Math.min(reach,3),far=reach;
  // Short steps close to the lens keep steep, near crests selectable.
  for(let d=near;d<reach;d+=.7+d*.028){
    if(wet(d)){
      far=d;
      for(let i=0;i<8;i++){
        const mid=.5*(near+far);
        if(wet(mid))far=mid;else near=mid;
      }
      break;
    }
    near=d;
  }
  return {x:x(far),z:z(far)};
}

// The arc and the glowing head follow the same curve. A long crossing
// hangs in the air longer than a splash just off the deck. — GPT-6.3 Astra
export function flightTime(start,end){
  return Math.min(1.18,.37+Math.hypot(end.x-start.x,end.z-start.z)*.0085);
}

export function flight(shot,end){
  const {origin,duration,age}=shot;
  const u=Math.min(1,Math.max(0,1+age/duration));
  const lift=59*duration*duration;
  return {
    u,lift,
    x:origin.x+(end.x-origin.x)*u,
    y:origin.y+(end.y-origin.y)*u+lift*u*(1-u),
    z:origin.z+(end.z-origin.z)*u
  };
}
