// The illustration works on its own. Only load Three.js when the sea comes into view.
// Keep the same wave phase across tabs, scrolling and page restores. — GPT-6.3 Astra
export function watchWater(canvas, load = () => import(canvas.dataset.water)) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let inView = false;
  let onPage = true;
  let lost = false;
  let loading = false;
  let context;
  let factory;
  let ocean;
  let frame;
  let previous;
  let next = 0;
  let seconds = 0;

  const visible = () => onPage && inView && !document.hidden && !motion.matches && !lost;
  const interval = 1000 / 24;

  function animate(now) {
    frame = undefined;
    if (!visible()) return;
    if (now >= next) {
      if (previous !== undefined) seconds += Math.min(now - previous, 100) / 1000;
      next = previous === undefined || now - next >= interval ? now + interval : next + interval;
      previous = now;
      ocean.draw(seconds);
      if (canvas.style.opacity !== '1') canvas.style.opacity = '1';
    }
    frame = requestAnimationFrame(animate);
  }

  function update() {
    if (!visible()) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = previous = undefined;
      next = 0;
      if (motion.matches || lost) canvas.style.opacity = '0';
      return;
    }
    if (!ocean && factory) {
      try {
        ocean = factory(canvas, context);
      } catch {
        factory = undefined;
        return; // Keep the still illustration on unsupported GPUs.
      }
    }
    if (ocean) {
      if (frame === undefined) frame = requestAnimationFrame(animate);
    } else if (!loading) {
      context = canvas.getContext('webgl2', {
        alpha: true, antialias: false, powerPreference: 'low-power'
      });
      if (!context) return;
      loading = true;
      load().then(({ createOcean }) => {
        factory = createOcean;
        update();
      }).catch(() => { canvas.style.opacity = '0'; });
    }
  }

  new IntersectionObserver(entries => {
    inView = entries.at(-1).isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener('visibilitychange', update);
  motion.addEventListener('change', update);
  window.addEventListener('pagehide', () => { onPage = false; update(); });
  window.addEventListener('pageshow', () => { onPage = true; update(); });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    update();
  });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; update(); });
}

if (typeof document !== 'undefined' && 'IntersectionObserver' in window && 'ResizeObserver' in window) {
  const sea = document.querySelector('canvas[data-water]');
  if (sea) {
    // A deep link may briefly expose the top of the page before the browser
    // positions its anchor. Observe after the initial layout and scroll.
    if (location.hash && document.readyState !== 'complete') {
      window.addEventListener('load', () => requestAnimationFrame(() => watchWater(sea)), { once: true });
    } else {
      watchWater(sea);
    }
  }
}
