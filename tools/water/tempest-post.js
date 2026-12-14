// tempest.js sends each storm frame here for highlights and colour grading before the waterline is drawn. — GPT-6.3 Astra
import {
  HalfFloatType, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  UnsignedByteType, Vector2, WebGLRenderTarget
} from 'three';

const LEVELS = 6;

const quadVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// The first step keeps only light above the threshold and averages bright
// taps by weight, so one glinting pixel cannot flicker into a large flare. — Claude Opus 5.5
const downFragment = `
uniform sampler2D src;
uniform vec2 texel;
uniform float prefilter;
uniform float threshold;
uniform float knee;
varying vec2 vUv;
float weight(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
void main() {
  vec3 a = texture2D(src, vUv + texel * vec2(-1.0, -1.0)).rgb;
  vec3 b = texture2D(src, vUv + texel * vec2(1.0, -1.0)).rgb;
  vec3 c = texture2D(src, vUv + texel * vec2(-1.0, 1.0)).rgb;
  vec3 d = texture2D(src, vUv + texel * vec2(1.0, 1.0)).rgb;
  vec3 e = texture2D(src, vUv).rgb;
  vec3 col;
  if (prefilter > 0.5) {
    float wa = weight(a), wb = weight(b), wc = weight(c), wd = weight(d), we = weight(e) * 4.0;
    col = (a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we);
    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - threshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 0.0001);
    col *= max(soft, br - threshold) / max(br, 0.0001);
    col *= min(1.0, 40.0 / max(br, 0.0001));
  } else {
    col = (e * 4.0 + a + b + c + d) * 0.125;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const upFragment = `
uniform sampler2D src;
uniform sampler2D base;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(src, vUv).rgb * 4.0;
  s += (texture2D(src, vUv + vec2(texel.x, 0.0)).rgb + texture2D(src, vUv - vec2(texel.x, 0.0)).rgb
    + texture2D(src, vUv + vec2(0.0, texel.y)).rgb + texture2D(src, vUv - vec2(0.0, texel.y)).rgb) * 2.0;
  s += texture2D(src, vUv + texel).rgb + texture2D(src, vUv - texel).rgb
    + texture2D(src, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(src, vUv + vec2(-texel.x, texel.y)).rgb;
  gl_FragColor = vec4(s * 0.0625 + texture2D(base, vUv).rgb, 1.0);
}`;

// Film response: ACES fit, a cold shadow and warm highlight split, a soft
// vignette, faint lateral fringing at the edges and per-frame grain. — Claude Opus 5.5
const finalFragment = `
uniform sampler2D scene;
uniform sampler2D bloom;
uniform vec2 res;
uniform float exposure;
uniform float bloomStrength;
uniform float aberration;
uniform float vignette;
uniform float grain;
uniform float frame;
varying vec2 vUv;
vec3 aces(vec3 x) {
  const mat3 inputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 outputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  x = inputMat * x;
  vec3 a = x * (x + 0.0245786) - 0.000090537;
  vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
  return clamp(outputMat * (a / b), 0.0, 1.0);
}
void main() {
  vec2 c = vUv - 0.5;
  vec2 shift = c * dot(c, c) * aberration;
  vec3 col = vec3(texture2D(scene, vUv - shift).r, texture2D(scene, vUv).g, texture2D(scene, vUv + shift).b);
  col += texture2D(bloom, vUv).rgb * (bloomStrength / ${LEVELS}.0);
  col = aces(col * exposure / 0.6);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(0.92, 1.0, 1.06), vec3(1.06, 1.0, 0.91), smoothstep(0.04, 0.55, lum));
  vec2 v = c * vec2(res.x / res.y, 1.0);
  col *= 1.0 - vignette * smoothstep(0.08, 0.75, dot(v, v));
  col = clamp(col, 0.0, 1.0);
  vec3 srgb = mix(col * 12.92, 1.055 * pow(col, vec3(0.4166667)) - 0.055, step(0.0031308, col));
  vec2 p = gl_FragCoord.xy + vec2(frame * 5.588238, frame * 3.2117);
  float n = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  srgb += (n - 0.5) * grain;
  gl_FragColor = vec4(srgb, 1.0);
}`;

// The scene renders to a linear half-float target with MSAA. Bloom uses a
// six-level downsample and tent upsample chain. — Claude Opus 5.5
export function tempestPost(renderer) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? HalfFloatType : UnsignedByteType;
  const maxSamples = renderer.capabilities.maxSamples ?? 4;
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const stage = new Scene();
  stage.add(quad);
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (fragmentShader, uniforms) => new ShaderMaterial({
    uniforms, vertexShader: quadVertex, fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending
  });
  const down = pass(downFragment, {
    src: {value: null}, texel: {value: new Vector2()}, prefilter: {value: 0},
    threshold: {value: hdr ? 1 : .82}, knee: {value: .5}
  });
  const up = pass(upFragment, {src: {value: null}, base: {value: null}, texel: {value: new Vector2()}});
  const final = pass(finalFragment, {
    scene: {value: null}, bloom: {value: null}, res: {value: new Vector2(1, 1)}, exposure: {value: 1},
    bloomStrength: {value: .8}, aberration: {value: .004}, vignette: {value: .34}, grain: {value: 1.6 / 255},
    frame: {value: 0}
  });
  const bloomTarget = () => new WebGLRenderTarget(1, 1, {type, depthBuffer: false});
  const downs = Array.from({length: LEVELS}, bloomTarget);
  const ups = Array.from({length: LEVELS - 1}, bloomTarget);
  let target = null, samples = -1, W = 1, H = 1, frame = 0;

  function blit(material, output) {
    quad.material = material;
    renderer.setRenderTarget(output);
    renderer.render(stage, lens);
  }
  return {
    release() {
      target?.dispose();
      target = null;
      for (const r of [...downs, ...ups]) r.dispose();
      for (const u of [up.uniforms, down.uniforms, final.uniforms]) {
        for (const slot of Object.values(u)) if (slot.value?.isTexture) slot.value = null;
      }
    },
    resize(width, height, msaa) {
      W = max1(width); H = max1(height);
      const want = Math.min(msaa, maxSamples);
      if (!target || want !== samples) {
        target?.dispose();
        samples = want;
        target = new WebGLRenderTarget(W, H, {type, samples, depthBuffer: true, stencilBuffer: false, resolveDepthBuffer: false});
      } else target.setSize(W, H);
      for (let i = 0; i < LEVELS; i++) {
        const w = max1(Math.round(W / 2 ** (i + 1))), h = max1(Math.round(H / 2 ** (i + 1)));
        downs[i].setSize(w, h);
        if (i < LEVELS - 1) ups[i].setSize(w, h);
      }
      final.uniforms.res.value.set(W, H);
    },
    render(scene, camera, {exposure, bloom = .8, vignette = .34}) {
      renderer.setRenderTarget(target);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      let src = target;
      for (let i = 0; i < LEVELS; i++) {
        down.uniforms.src.value = src.texture;
        down.uniforms.texel.value.set(1 / src.width, 1 / src.height);
        down.uniforms.prefilter.value = i === 0 ? 1 : 0;
        blit(down, downs[i]);
        src = downs[i];
      }
      for (let i = LEVELS - 2; i >= 0; i--) {
        up.uniforms.src.value = src.texture;
        up.uniforms.base.value = downs[i].texture;
        up.uniforms.texel.value.set(1 / src.width, 1 / src.height);
        blit(up, ups[i]);
        src = ups[i];
      }
      const u = final.uniforms;
      u.scene.value = target.texture;
      u.bloom.value = ups[0].texture;
      u.exposure.value = exposure;
      u.bloomStrength.value = bloom;
      u.vignette.value = vignette;
      u.frame.value = frame = (frame + 1) % 64;
      blit(final, null);
    }
  };
}

const max1 = v => Math.max(1, Math.round(v));
