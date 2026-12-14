import { DoubleSide, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } from 'three';

// The flagship plate is 2172 × 724, with the horizon at y=608. Project a
// separate water surface into just the lowest 128 rows. — GPT-6.3 Astra
export function createOcean(canvas, context) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  renderer.setClearColor(0, 0);
  const camera = new PerspectiveCamera(2 * Math.atan(608 / 1000) * 180 / Math.PI, 2172 / 1216, 1, 900);
  camera.position.y = 3.75;
  camera.setViewOffset(2172, 1216, 0, 596, 2172, 128);
  const time = { value: 0 };
  const size = { value: new Vector2() };
  const surface = new ShaderMaterial({
    uniforms: { time, size },
    side: DoubleSide,
    vertexShader: `
      uniform float time;
      varying vec2 point;
      varying vec3 swell;

      // Height and its two derivatives. Longer swells propagate faster.
      vec3 wave(vec2 p, vec2 heading, float frequency, float amplitude) {
        vec2 k = normalize(heading) * frequency;
        float a = dot(p, k) - time * sqrt(9.81 * frequency);
        return amplitude * vec3(sin(a), k * cos(a));
      }
      void main() {
        // Evenly space the projected rows, concentrating samples in the foreground.
        float depth = 3750.0 / mix(6.0, 144.0, uv.y);
        point = vec2((uv.x - 0.5) * 2.172 * depth, depth);
        float nearWater = smoothstep(0.0, 0.025, 1.0 / depth);
        swell = wave(point, vec2(-0.37, -1.0), 0.49, 0.225)
              + wave(point, vec2( 0.64, -1.0), 0.81, 0.130)
              + wave(point, vec2(-0.82, -1.0), 1.31, 0.070) * nearWater
              + wave(point, vec2( 0.21, -1.0), 1.92, 0.045) * nearWater;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point.x, swell.x, -depth, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec2 size;
      varying vec2 point;
      varying vec3 swell;
      void main() {
        vec2 pixel = vec2(0.0, 724.0) + gl_FragCoord.xy / size * vec2(2172.0, -128.0);
        // Keep the two distant ships, the bow wave and the paddle wheel intact.
        float hull = smoothstep(790.0, 1060.0, pixel.x) * (1.0 - smoothstep(1810.0, 2100.0, pixel.x));
        float edge = mix(608.0, 666.0, hull);
        float fade = smoothstep(edge, edge + 34.0, pixel.y);
        if (fade <= 0.0) discard;

        float ripple = sin(dot(point, vec2(1.8, 4.5)) + time * 5.8)
                     * sin(dot(point, vec2(-1.7, 3.2)) + time * 3.7);
        float height = swell.x + ripple * 0.031;
        vec3 n = normalize(vec3(-swell.y, 1.0, swell.z + 0.05 * ripple));
        vec3 view = normalize(vec3(-point.x, 3.75 - height, point.y));
        vec3 reflection = reflect(-view, n);
        float gold = smoothstep(0.93, 1.0, dot(reflection, normalize(vec3(0.28, 0.22, -1.0))));
        float lit = smoothstep(-0.12, 0.32, reflection.y);
        float crest = smoothstep(0.14, 0.35, height);
        float glint = smoothstep(0.91, 1.0, gold) * smoothstep(0.11, 0.26, reflection.y) * (0.82 + 0.18 * ripple);
        float foam = crest * smoothstep(0.41, 0.85, lit + 0.25 * ripple);
        vec3 ink = mix(vec3(0.005, 0.049, 0.067), vec3(0.032, 0.195, 0.218), lit);
        ink += vec3(0.08, 0.14, 0.14) * crest;
        vec3 light = mix(vec3(0.74, 0.51, 0.24), vec3(1.0, 0.89, 0.60), glint);
        vec3 water = mix(ink, light, clamp(foam * 0.94 + glint, 0.0, 1.0));
        // WebGL composites the canvas with premultiplied alpha. Fade the
        // highlights too, or they leave a bright seam against the hull.
        float opacity = fade * (0.66 + 0.20 * max(glint, foam));
        gl_FragColor = vec4(water * opacity, opacity);
      }
    `
  });
  const scene = new Scene();
  const mesh = new Mesh(new PlaneGeometry(2, 2, 320, 64), surface);
  mesh.frustumCulled = false;
  scene.add(mesh);

  function resize() {
    const width = Math.min(1728, Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio, 1.25)));
    const height = Math.max(1, Math.round(width * 128 / 2172));
    if (width && width !== size.value.x) {
      size.value.set(width, height);
      renderer.setSize(width, height, false);
    }
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return {
    draw(seconds) {
      time.value = seconds;
      renderer.render(scene, camera);
    }
  };
}
