import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { paint } from './lens.js';
import { trains } from './swell.js';
import { air } from './fable-air.js';

const count = trains.length;

// The grid and the swell are the shared ones, so every hull sits in this
// water. The long trains keep their full height out past the red sails.
// Only waves finer than the mesh can carry are let go with distance, and
// they return as light in the fragment stage. — Claude Fable 5.2
const vertexShader = `
  uniform vec4 trains[${count}], cameraPlane, frame, shore;
  uniform float time, span;
  varying vec3 world;
  varying vec2 src;
  void main() {
    float depth = 1.5 + 1000. * uv.y / (1. + 22. * (1. - uv.y));
    vec2 right = cameraPlane.xy;
    vec2 back = vec2(-right.y, right.x);
    float across = ((uv.x - .5) * 1.52 - frame.x) * cameraPlane.z * depth;
    vec2 p = cameraPosition.xz + right * across - back * depth;
    // Metres between rows of the mesh at this range. A train is carried
    // while it spans at least five rows and is gone below two and a half.
    float rows = (22. * depth + 1000.) * (22. * depth + 1000.) / span;
    vec2 push = vec2(0.);
    float y = 0.;
    for (int i = 0; i < ${count}; i++) {
      vec4 w = trains[i];
      float k = length(w.xy);
      float keep = 1. - smoothstep(1.257 / k, 2.513 / k, rows);
      float theta = dot(p, w.xy) - w.w * time + float(i) * 7.12;
      float s = sin(theta), c = cos(theta);
      float amp = w.z * keep;
      y += amp * (s + .21 * (2. * s * s - 1.));
      push += (i < 4 ? .34 : .21) * amp * c * w.xy / k;
    }
    float shelter=mix(.045,1.,smoothstep(30.,62.,distance(p,shore.xy)));
    world = vec3(p.x, y*shelter, p.y);
    push*=shelter;
    world.xz += push * smoothstep(1.09, 2.42, length(p * vec2(.087, .19)));
    src = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`;

const fragmentShader = `
  uniform sampler2D cells;
  uniform vec4 trains[${count}], squad[7], spouts[4], burn, flare;
  uniform vec2 screen, drift;
  uniform float impact, gust;
  varying vec3 world;
  varying vec2 src;
  ${air}
  void main() {
    vec3 eye = cameraPosition - world;
    float dist = length(eye);
    eye /= dist;
    float px = length(fwidth(src)) + .0001;

    // Exact slopes of every train at this pixel. A wave too fine for the
    // pixel fades instead of shimmering.
    vec2 grad = vec2(0.);
    vec3 der = vec3(1., 0., 1.);
    float trail = 0.;
    for (int i = 0; i < ${count}; i++) {
      vec4 w = trains[i];
      float k = length(w.xy);
      float keep = 1. - smoothstep(.75 / k, 2.8 / k, px);
      float theta = dot(src, w.xy) - w.w * time + float(i) * 7.12;
      float s = sin(theta), c = cos(theta);
      float amp = w.z * keep;
      grad += w.xy * amp * c * (1. + .84 * s);
      der -= (i < 4 ? .34 : .21) * s * amp / k * vec3(w.x * w.x, w.x * w.y, w.y * w.y);
      // Broken water lingers on the back of each long crest.
      if (i < 4) trail += exp(-.75 * mod(1.5708 - theta, 6.2832)) * amp;
    }
    float jac = der.x * der.z - der.y * der.y;
    float fold = 1. - jac;
    vec3 n = vec3(grad.y * der.y - grad.x * der.z, jac, grad.x * der.y - grad.y * der.x);

    // Wind on the water. Gusts race over it as darker ruffled patches
    // between slicks that hold a cleaner mirror of the sky.
    vec2 fl = world.xz - drift;
    vec4 broad = texture2D(mist, fl * .0061 + vec2(.011, -.004) * time);
    vec4 mid = texture2D(mist, fl * .027 + broad.gr * .05 - vec2(.021, .006) * time);
    vec4 chop = texture2D(mist, fl * .11 + mid.rg * .04 + vec2(.05, -.037) * time);
    vec4 spark = texture2D(mist, fl * .47 - vec2(.13, .06) * time);
    float paws = texture2D(mist, fl * .0043 + vec2(.031, .012) * time).g;
    float ruffle = smoothstep(.36, .7, paws + .3 * (gust - .3));
    float rows = texture2D(mist, vec2(dot(fl, vec2(.96, .28)) * .004, dot(fl, vec2(-.28, .96)) * .09)).r;
    float rough = .4 + .9 * ruffle;
    vec2 rip = .2 * (mid.rg - .5) + rough * (.26 * (chop.gr - .5) + .2 * (spark.rg - .5));
    n = normalize(n + vec3(rip.x, 0., rip.y));
    n = n.y < 0. ? -n : n;

    float sun = sunlight(world) * (1. - .35 * gloom);
    float ndv = max(dot(n, eye), 0.);
    float fres = .02 + .98 * pow(1. - ndv, 5.);
    vec3 r = reflect(-eye, n);
    r.y = abs(r.y) + .02;
    r = normalize(r);
    vec3 env = dome(world.xz, r);

    // The sun on the water: a tight glint on each facet inside a broad
    // sheen, both cut off by every cloud shadow.
    vec3 h = normalize(eye + sunDir);
    float ndh = max(dot(n, h), 0.);
    float fh = .02 + .98 * pow(1. - max(dot(eye, h), 0.), 5.);
    vec3 spec = sunTint * sun * fh * (34. * pow(ndh, 420.) * (.5 + spark.b) + 2.2 * pow(ndh, 48.));

    // Light enters the back of a crest and leaves green through its face.
    float toward = pow(max(dot(-eye, vec3(sunFlat.x, 0., sunFlat.y)), 0.), 2.5);
    float rise = smoothstep(-2., 6.5, world.y);
    float thin = clamp(1.12 - n.y, 0., 1.);
    vec3 body = vec3(.012, .075, .125) * (.55 + .45 * sun) * (.8 + .5 * broad.b);
    body += vec3(.02, .40, .36) * sun * rise * (.25 + thin) * (.3 + 1.9 * toward);
    body += vec3(.012, .11, .14) * (.35 + .65 * sun) * smoothstep(.1, .6, fold);
    // Refraction bends the bright net of focused light under the surface.
    vec2 bend = n.xz * 1.4;
    float net = texture2D(cells, (fl + bend) * .11 + vec2(.02, -.015) * time).g *
      texture2D(cells, (fl - bend) * .083 - vec2(.017, .011) * time + .37).g;
    body += vec3(.05, .30, .27) * sun * smoothstep(.12, .5, net) * ndv / (1. + dist * .02);

    // The flagship: bow wave, paddle wash, the two arms of her wake and a
    // long lane of aerated water astern.
    float lace = .4 * broad.r + .33 * mid.b + .27 * chop.b;
    float keel = length((world.xz + bend) * vec2(.11, .32));
    float aft = max(0., world.x + 10.6);
    float arm = abs(world.z) - (.95 * sqrt(aft) + .12 * aft);
    float kelvin = exp(-abs(arm + .9 * (mid.r - .5)) * .8) * smoothstep(0., 2., aft) * (1. - smoothstep(16., 52., aft));
    float bow = exp(-.44 * length((world.xz + vec2(9.8, 0.)) * vec2(1., 1.2))) * impact;
    float churn = smoothstep(.02, .42, .42 - abs(keel - .98));
    float astern = smoothstep(6., 11., world.x) * (1. - smoothstep(22., 70., world.x));
    float lane = exp(-.4 * abs(abs(world.z + 1.6 * (broad.r - .5)) - 3.9 - (world.x - 9.) * .09)) +
      .8 * exp(-.2 * abs(world.z));
    float paddle = exp(-length(vec2(world.x - 2.2, abs(world.z) - 5.2) * vec2(.3, .55)));
    float wake = 1.25 * kelvin + bow + 1.35 * churn + astern * (.55 + .9 * lace) * lane + .9 * paddle;
    float aerated = astern * exp(-.12 * abs(world.z)) * 1.2 + .6 * kelvin + churn;
    float shade = .34 + .66 * smoothstep(.84, 1.37, keel);

    // Escorts and red sails cut the same water.
    for (int i = 0; i < 7; i++) {
      vec4 b = squad[i];
      if (b.z <= 0.) continue;
      vec2 local = (world.xz - b.xy) / b.z;
      float c = cos(b.w), s = sin(b.w);
      local = mat2(c, s, -s, c) * local;
      float mark = length((local + bend) * vec2(.103, .297));
      shade *= .3 + .7 * smoothstep(.9, 1.4, mark);
      float tail = smoothstep(.5, 5., local.x) * (1. - smoothstep(6., 30., local.x));
      wake += 1.8 * exp(-abs(mark - 1.) * 3.5) + .95 * tail * exp(-abs(abs(local.y) - 3. - .18 * local.x) * .7);
      aerated += .5 * tail * exp(-.25 * abs(local.y));
    }
    // Each funnel tears a ring of spray out of the surface.
    for (int i = 0; i < 4; i++) {
      vec4 sp = spouts[i];
      float rr = length(world.xz - sp.xy) / max(sp.w, 1.);
      wake += sp.z * (1.4 * exp(-abs(rr - 1.) * 2.2) + .7 * (1. - smoothstep(.2, 1.1, rr)));
    }
    body = mix(body, vec3(.16, .50, .52) * (.45 + .55 * sun), .55 * clamp(aerated, 0., 1.));

    vec3 col = (mix(body, env, fres) + spec) * shade;

    // Foam. The folding of the wave grid predicts breaking; advected cells
    // at three sizes give it holes, lace and a thin fading veil.
    float crest = smoothstep(.2, .55, fold + .05 * length(grad) + (lace - .5) * .6) * smoothstep(-3., 2., world.y);
    float streaks = smoothstep(.62, .86, rows) * (.15 + .5 * gust) * ruffle;
    float lingering = clamp(trail * .07, 0., 1.) * smoothstep(.45, .75, broad.g + .2 * mid.r);
    vec2 fp = fl + .5 * (mid.rg - .5) + .9 * (broad.rg - .5);
    fp.x -= .5 * min(.8, wake) * sin(.8 * time + world.z);
    vec4 c1 = texture2D(cells, fp * vec2(.05, .085));
    vec4 c2 = texture2D(cells, (fp + .25 * c1.rg) * vec2(.16, .22) + .018 * time);
    vec4 c3 = texture2D(cells, fp * .58 + chop.rg * .07 - .022 * time);
    float cluster = .34 * c1.b + .3 * c2.b + .2 * c3.r + .16 * broad.g;
    float seams = .25 * c1.g + .4 * c2.g + .35 * c3.g;
    float froth = clamp(.95 * crest + .5 * lingering + .3 * streaks + .9 * wake, 0., 1.5);
    float churned = froth + .4 * (lace - .5) + .6 * (cluster - .45) + .3 * (seams - .3);
    float white = smoothstep(.78, 1.4, churned) * (.95 - .35 * pow(1. - c1.r, 2.));
    float veil = smoothstep(.3, 1., churned) * clamp(.42 * c2.r + .7 * seams, 0., 1.);
    float foam = max(white, veil);
    vec3 lather = mix(vec3(.47, .57, .66), vec3(1., .99, .95), sun) * (.8 + .25 * c3.b);
    lather *= (.76 + .24 * max(dot(n, sunDir), 0.)) * (1. - .3 * gloom);
    col += vec3(.05, .2, .19) * smoothstep(.1, .9, froth) * (.3 + c3.g) * (.4 + .6 * sun) * (1. - foam);
    col = mix(col, lather, foam);

    // Stern lanterns in the shade, burning ships and each muzzle flash.
    vec2 toEye = normalize(cameraPosition.xz - vec2(10.6, 0.));
    vec2 atStern = world.xz - vec2(10.6, 0.);
    float along = dot(atStern, toEye);
    float beside = dot(atStern, vec2(-toEye.y, toEye.x));
    float amber = exp(-.125 * max(0., along)) * smoothstep(-1., .6, along) *
      (1. - smoothstep(2.1, 4.4, abs(beside + 3.6 * (mid.r - .5))));
    col += vec3(1., .48, .13) * amber * (.05 + 2.2 * pow(max(0., r.y + .07), 3.) * smoothstep(.2, .8, chop.r)) *
      (1. - foam) * (1. - .8 * sun);
    float fire = exp(-abs(gl_FragCoord.x / screen.x - burn.x + .09 * (chop.b - .5)) * 24.);
    col += burn.y * fire * vec3(1., .35, .05) * (.24 + chop.g);
    vec3 blast = world - flare.xyz;
    col += vec3(1., .55, .2) * flare.w * .5 * exp(-.012 * dot(blast, blast));
    col += vec3(.2, .25, .35) * strike.w * .1 * fres;

    // Distance: haze pooled in the troughs parts each ridge from the next,
    // and the shafts stand in the air in front of the water.
    vec3 hz = haze(-eye);
    float fog = .92 * smoothstep(70., 470., dist) + .08 * smoothstep(430., 900., dist);
    fog = clamp(fog + .16 * smoothstep(40., 160., dist) * (1. - smoothstep(-4., 5., world.y)) * (1. - fog), 0., 1.);
    col = mix(col, hz, fog);
    float toSun = max(dot(-eye, sunDir), 0.);
    float beam = shafts(cameraPosition, -eye, min(dist, 1400.), grain(gl_FragCoord.xy));
    col += sunTint * beam * .0003 * (.3 + 1.7 * pow(toSun, 6.) + .35 * toSun) * (1. - .45 * gloom) * (1. - fog);
    gl_FragColor = vec4(daylight(col, 1.19) * (1. - .22 * gloom), 1.);
    ${paint}
  }`;

const grids = [[448, 268], [326, 192], [200, 122]];

export function sunbreakSea(uniforms) {
  const material = new ShaderMaterial({uniforms, vertexShader, fragmentShader, side: DoubleSide});
  let tier = 0;
  const mesh = new Mesh(new PlaneGeometry(1, 1, ...grids[tier]), material);
  mesh.frustumCulled = false;
  return {
    mesh,
    setTier(next) {
      uniforms.span.value = 23000 * grids[next][1];
      uniforms.steps.value = [16, 12, 8][next];
      if (next === tier) return;
      tier = next;
      mesh.geometry.dispose();
      mesh.geometry = new PlaneGeometry(1, 1, ...grids[tier]);
    }
  };
}
