// Only mark a ship above the crest. Approximate the projected silhouette
// of closer decks and sails when resolving overlaps. Mouse clicks still
// use the actual mesh. — GPT-6.3 Astra
export function lineOfSight(eye,position,scale,sea,t) {
  let crest=-Infinity;
  const dx=position.x-eye.x,dz=position.z-eye.z;
  const range=Math.hypot(dx,dz);
  const edge=Math.max(.2,1-3*scale/range);
  const count=Math.min(25,Math.max(6,Math.ceil(range/3.5)));
  // Convert the blocking wave into the minimum height at the far ship.
  for(let i=1;i<=count;i++){
    const f=i/count*edge;
    const h=sea(eye.x+f*dx,eye.z+f*dz,t,6);
    crest=Math.max(crest,(h-eye.y)/f+eye.y);
  }
  return (crest-position.y)/scale;
}

export function masked(hit,x,y,closer){
  for(const other of closer){
    if(other===hit)break;
    const dx=Math.abs(x-other.x)/other.w;
    const dy=(y-other.y)/other.h;
    if(dy>1.03||dy< -1.22)continue;
    if(dx<(dy>.22?.95:.65))return true;
  }
  return false;
}

// The marker is a 40 × 38 CSS pixel button even on a narrow phone.
// Treat the column as occupied only when the camera makes room for it.
// A short landscape deck fills the whole screen. Found and fixed by GPT-6.3 Astra.
export function marker(hit,view,placed,hits){
  const {fullWidth:w,fullHeight:h,offsetX}=view;
  const side=Math.max(.026,22/w);
  const x=Math.max(side,Math.min(1-side,hit.x));
  const lift=Math.max(.051,1.19*hit.h);
  const top=Math.max(.056,22/h);
  // Allow for the narrow layout's 46 px bottom inset, the controls,
  // half the marker and a gap. — GPT-6.3 Astra
  const bottom=w<=760?Math.min(.84,1-118/h):.84;
  const desired=Math.max(top,Math.min(bottom,hit.y-lift));
  if(masked(hit,x,hit.y,hits)&&masked(hit,x,hit.y-.72*lift,hits))return;
  // Keep the pointer over its own sail. Give a marker a little vertical
  // room to miss a closer one before hiding it altogether.
  for(const shift of [0,-10,10,-20,20,-30]){
    const y=desired+shift/h;
    if(y<top||y>bottom||y>hit.y-.2*lift)continue;
    if(offsetX&&x<.33&&y>.15&&y<.68)continue;
    if(masked(hit,x,y,hits))continue;
    if(placed.some(p=>Math.hypot((x-p.x)*w,(y-p.y)*h)<42))continue;
    return {x,y};
  }
}
