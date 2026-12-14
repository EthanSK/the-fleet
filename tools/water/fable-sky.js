import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { paint } from './lens.js';
import { air } from './fable-air.js';

// The sky is a true view of the world, not a backdrop. Each pixel casts a
// ray through four levels of the moving deck, so the gaps overhead line up
// with the shafts below them. Beyond the deck stand a wall of distant
// thunderheads, rain with its rainbow down-sun, and sheet lightning. — Claude Fable 5.2
export function sunbreakSky(uniforms) {
  const material = new ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      uniform float cut;
      varying vec3 ray;
      void main() {
        // Only the band above the water needs shading. The lens offset used
        // to make room for the page is already part of the projection.
        vec2 ndc = vec2(position.x, mix(cut, 1., uv.y));
        vec3 v = vec3((ndc.x + projectionMatrix[2][0]) / projectionMatrix[0][0],
                      (ndc.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.);
        ray = v * mat3(viewMatrix);
        gl_Position = vec4(ndc, 1., 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      ${air}
      vec3 spectrum(float x) {
        float r = smoothstep(.36, .74, x) + .22 * (1. - smoothstep(0., .22, x));
        float g = clamp(1.15 - abs(x - .5) * 2.7, 0., 1.);
        float b = 1. - smoothstep(.16, .52, x);
        return vec3(r, g, b);
      }
      void main() {
        vec3 rd = normalize(ray);
        vec3 ro = cameraPosition;
        vec2 level = normalize(rd.xz + vec2(.00001));
        float e = rd.y / max(length(rd.xz), .0001);
        float up = max(rd.y, .004);
        float sunward = dot(level, sunFlat);
        float toSun = max(dot(rd, sunDir), 0.);
        // The seam of this bearing points astern, where the lens never looks.
        float seam = atan(dot(level, vec2(-.34, -.94)), dot(level, vec2(-.94, .34))) * .15915494;
        vec3 hz = haze(rd);

        // Open sky above the deck.
        vec3 col = mix(vec3(.47, .70, .90), vec3(.17, .40, .78), smoothstep(0., .7, rd.y));
        col += sunTint * (.39 * pow(toSun, 12.) + .145 * pow(toSun, 3.));
        col = mix(col, hz, exp(-max(e, 0.) * 7.));

        // Far thunderheads. Down-sun they stand ivory against the rain,
        // toward the sun they are slate with a burning rim.
        float ridge = texture2D(mist, vec2(seam * 3., .37 + time * .0007)).r;
        float knobs = texture2D(mist, vec2(seam * 11., .81 - time * .0011)).g;
        // Grazing rays stretched the base of the deck into horizontal
        // stripes. Let the tall banks in the distance take over as the
        // clouds overhead disappear into haze. Found and fixed by GPT-6.3 Astra.
        vec2 roll = vec2(seam * 13. + time * .003, e * 1.74 - .005 * time);
        float billow = texture2D(mist, roll).r;
        float vapour = texture2D(mist, roll * 3.5 + .126 * billow).g;
        float top = .048 + .10 * ridge + .029 * knobs + .036 * (billow - .5) + .018 * (vapour - .5);
        float mass = 1. - smoothstep(top - .042 - .025 * billow, top + .009, e);
        vec3 lee = mix(vec3(.15, .19, .29), vec3(.51, .59, .66), .71 * billow + .29 * vapour);
        vec3 day = mix(vec3(.50, .56, .67), vec3(1., .96, .88), smoothstep(-.25, .9, billow + .9 * e / top - .5));
        vec3 bank = mix(day, lee, smoothstep(-.35, .5, sunward));
        bank += sunTint * .62 * exp(-abs(e - top + .019) * 67.) * smoothstep(.1, .9, sunward);
        bank = mix(bank, hz, .36 + .3 * exp(-max(e, 0.) * 30.));
        col = mix(col, bank, mass);

        // Four levels of the deck, nearest first. A face whose cover thins
        // toward the sun is lit; the base stays in its own shadow.
        vec4 layer = vec4(0.);
        for (int k = 0; k < 4; k++) {
          float fk = float(k);
          float d = (deck + fk * 140. - ro.y) / up;
          vec2 c = ro.xz + rd.xz * d;
          float cv = cover(c) - .04 * fk;
          float a = smoothstep(gap - .03, gap + .07, cv);
          float thick = smoothstep(gap, gap + .3, cv);
          float facing = clamp((cv - cover(c + sunFlat * 150.) + .04 * fk) * 5. + .5, 0., 1.);
          float high = fk / 3.;
          vec3 shade = mix(vec3(.34, .40, .50), vec3(.12, .15, .23), thick) * (1. - .35 * gloom);
          vec3 lit = mix(vec3(.80, .84, .90), vec3(1.04, 1., .93), facing);
          vec3 cc = mix(shade, lit, high * (.35 + .65 * facing) * (1. - .5 * thick * (1. - high)));
          cc += sunTint * pow(toSun, 6.) * (1. - thick) * .27;
          cc = mix(cc, hz, 1. - exp(-d * .00012));
          a *= exp(-d * .00009) * smoothstep(.064, .219, rd.y);
          layer.rgb += (1. - layer.a) * a * cc;
          layer.a += (1. - layer.a) * a;
        }
        col = col * (1. - layer.a) + layer.rgb;

        // Rain hangs below the deck in drifting squalls and across the
        // whole down-sun quarter. The wind slants it.
        float squall = smoothstep(.56, .74, texture2D(mist, vec2(seam * 2., .13 + time * .0016)).g);
        float rain = clamp(squall + .8 * smoothstep(.15, .8, -sunward), 0., 1.);
        float streak = texture2D(mist, vec2(seam * 26. + e * 2.2, e * .6 + time * .012)).g;
        float veil = rain * (.5 + .5 * streak) * (1. - smoothstep(.12, .34, e)) * smoothstep(-.01, .02, e);
        vec3 wet = mix(vec3(.26, .32, .42), vec3(.95, .9, .78), .8 * pow(max(sunward, 0.), 3.)) * (1. - .3 * gloom);
        col = mix(col, wet, veil * .72);

        // Light inside the rain: a brief pulse of sheet lightning.
        float pulse = strike.w * exp(-42. * (1. - dot(rd, strike.xyz)));
        col += vec3(.68, .78, 1.) * pulse * (.3 + .7 * billow) * clamp(mass + veil, 0., 1.);

        // The bow stands 42 degrees from the point opposite the sun, red
        // outermost. The fainter second bow is reversed.
        float arc = degrees(acos(clamp(-dot(rd, sunDir), -1., 1.)));
        float first = (arc - 40.1) / 2.3, second = (53.6 - arc) / 3.4;
        float wetLight = veil * (1. - gloom) * (1. - .5 * layer.a);
        col += spectrum(first) * smoothstep(0., .2, first) * (1. - smoothstep(.8, 1., first)) * wetLight * .46;
        col += spectrum(second) * smoothstep(0., .2, second) * (1. - smoothstep(.8, 1., second)) * wetLight * .13;
        col += vec3(.05, .055, .06) * wetLight * (1. - smoothstep(34., 40.5, arc));

        // Shafts of lit air between the lens and the far wall.
        float reach = min(2600., (deck - ro.y) / up);
        float beam = shafts(ro, rd, reach, grain(gl_FragCoord.xy));
        col += sunTint * beam * .00017 * (.3 + 1.7 * pow(toSun, 6.) + .35 * toSun) * (1. - .45 * gloom);

        // The last degree above the water dissolves into the same haze
        // that swallows the far swell.
        col = mix(hz, col, smoothstep(-.004, .02, e));
        gl_FragColor = vec4(daylight(col, .56) * (1. - .22 * gloom), 1.);
        ${paint}
      }`
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return mesh;
}
