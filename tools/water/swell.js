// ocean.js and the escorts sample the same water as the shader in breakers.js. — GPT-6.3 Astra
// Each wave is [x and z wave numbers, amplitude in metres, angular speed].
// The hull, spray sources and surface all sample this same moving sea. — GPT-6.3 Astra
export const trains=[
  [.061,.012,6.65,.91], [.115,-.037,2.42,1.53],
  [.156,.097,2.28,1.64], [.231,-.172,1.03,2.27], [.057,.409,.57,1.86],
  [.537,.36,.34,3.07], [.845,-.43,.25,4.16], [.202,1.45,.14,4.65],
  [1.94,.64,.087,6.67], [2.72,-1.3,.055,8.25]
];

export function height(x,z,t,count=trains.length) {
  let y=0;
  for(let i=0;i<count;i++) {
    const w=trains[i];
    const s=Math.sin(x*w[0]+z*w[1]-t*w[3]+i*7.12);
    y+=w[2]*(s+.21*(2*s*s-1));
  }
  return y;
}

// Gerstner waves push the vertices into the face of a breaker. At a
// given horizontal location the sample is upstream of that push. Iterating
// back in the source grid keeps an escort in contact on a steep descent.
// Found and fixed by GPT-6.3 Astra.
const horizontal = trains.map(([kx,kz,a],i) => (i<4?.34:.21)*a/Math.hypot(kx,kz));
export function surface(x,z,t,count=trains.length){
  let u=x,v=z;
  for(let step=0;step<3;step++){
    const a=Math.min(1,(Math.sqrt(u*u*.087*.087+v*v*.19*.19)-1.09)/1.33);
    if(a<=0)break;
    let sx=0,sz=0;
    for(let i=0;i<count;i++){
      const w=trains[i];
      const d=horizontal[i]*Math.cos(w[0]*u+w[1]*v-t*w[3]+i*7.12);
      sx+=d*w[0];sz+=d*w[1];
    }
    const mix=a*a*(3-2*a);
    u=x-sx*mix;v=z-sz*mix;
  }
  return height(u,v,t,count);
}

// Average the water under the keel. Different points crest at different
// times. A small lag lets the bow pierce the next face before riding up. — GPT-6.3 Astra
export function trim(x,z,t,scale,angle=0) {
  const along=Math.cos(angle),across=Math.sin(angle);
  const sample=(u,v)=>surface(x+scale*(u*along+v*across),z+scale*(v*along-u*across),t,7);
  const bow=sample(-9.2,0),stern=sample(9.2,0),mid=sample(0,0);
  const port=sample(0,-3.1),starboard=sample(0,3.1);
  const pitch=Math.atan2(stern-bow,18.4*scale);
  // The shoulders displace more water than either tip of the hull.
  // Counter a wave that has just cleared one end, leaving only the other
  // end supported. The keel can still lift out of a breaking wave.
  const weight=.155*(bow+stern)+.14*(port+starboard)+.21*mid+
    .135*(sample(-4.8,0)+sample(4.8,0));
  const slope=9.2*scale*Math.sin(pitch);
  const clearance=Math.min(bow+slope,stern-slope);
  return {
    y:weight-.35*Math.max(0,weight-clearance-1.28*scale),
    pitch,
    roll: Math.atan2(port-starboard,13.5*scale),
    bow:surface(x-scale*10*along,z+scale*10*across,t)
  };
}

// The view starts over the stern. Port travels further around the stern
// than starboard so the two broadside views look out opposite sides.
// The horizon, meteorology and formation all use the same bearing. — GPT-6.3 Astra
export function bearing(pan,polar=false){
  return -1.08+pan*(pan<0?2.43:1.025)+(polar?.085:0);
}

export function viewHeight(aspect,compact){
  return Math.max(34.8,(compact?46.8:62.6)/aspect);
}

// The camera rides the long swell behind the stern. Leave clearance over
// intervening crests without moving the anchor when looking around. — GPT-6.3 Astra
export function chase(t,pan,distance,y,polar=false) {
  const az=bearing(pan,polar);
  const x=-Math.sin(az)*distance,z=Math.cos(az)*distance;
  const centre=y+4.59;
  let high=0;
  for(let i=5;i<=13;i++){
    const f=i/12;
    high=Math.max(high,(Math.max(height(x*f,z*f,t,5),surface(x*f,z*f,t,6))+1.82-centre)/f);
  }
  const base=(polar?7.35:5.42)+Math.sin(t*.91-1.15)*1.96;
  const lift=(base+high+Math.hypot(base-high,1.43))/2;
  return {az,x,z,eye:centre+lift,centre};
}

// Frame the ship beside the translucent page. Keep this optical centre
// unchanged across camera bearings, including the Claude version. — GPT-6.3 Astra
export function framing(width, height, playing){
  if(width<=760 || (playing&&height<=480&&width>height))return 0;
  return width<=975?(playing?.22:.20):.17;
}

// Make room for the stern as the lens closes in, while keeping the
// formation and orbit fixed. Both cameras use the same framing. — GPT-6.3 Astra
export function frameShip(camera,f,w,h){
  f.formation=framing(w,h,f.battle);
  const close=Math.max(0,Math.min(1,(f.zoom-1)/1.1));
  f.offset=f.formation*(1-.65*close*close*(3-2*close));
  camera.zoom=f.zoom;
  camera.setViewOffset(w,h,-f.offset*w,0,w,h);
}
