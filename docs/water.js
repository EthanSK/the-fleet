// Separate visibility clocks let us leave the ship at the surface while the
// fish keep moving below. Hidden time never advances a round. — GPT-6.3 Astra
export function watchWater(canvas, load = () => import(canvas.dataset.water), options = {}) {
  const {pause, deep = false, ready = () => {}} = options;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let inView = false;
  let onPage = true;
  let lost = false;
  let loading = false;
  let context, factory, ocean, frame, previous;
  let next = 0;
  let seconds = 0;
  const interval = 1000 / 60;
  const stopped = () => motion.matches || pause?.classList.contains('still');
  const exposed = () => onPage && inView && !document.hidden && !lost && !motion.matches &&
    (!deep || !options.region || window.scrollY>0);
  const visible = () => exposed() && !stopped();
  const hero = canvas.closest?.('.hero');
  const controls = hero?.querySelector('.helm');

  function unavailable() {
    options.unavailable?.();
    poster();
  }
  function poster() {
    ocean?.leave?.();
    canvas.style.opacity = '0';
    hero?.classList.remove('sailing');
    if (hero) document.querySelector('.seas').hidden=true;
    if (controls) controls.hidden = true;
  }
  function draw(elapsed) {
    try {
      ocean.draw(seconds, elapsed);
      return true;
    } catch (error) {
      console.warn('Could not draw the ocean',error);
      lost = true;
      unavailable();
      return false;
    }
  }
  // The picker could say Northern Lights over a frozen sunset. Paint
  // the new choice or aspect ratio once at exactly the paused time.
  // Found and fixed by GPT-6.3 Astra.
  function refreshStill() {
    if (ocean && stopped() && exposed()) draw(0);
  }
  options.picker?.addEventListener('click', refreshStill);
  if (!deep) {
    // The glass follows the page even when the sea is paused. A frozen
    // sailing frame otherwise leaves a straight edge across the dive.
    // Found and fixed by GPT-6.3 Astra.
    window.addEventListener('scroll', refreshStill, {passive:true});
  }
  function show() {
    if (canvas.style.opacity !== '1') {
      canvas.style.opacity = '1';
      hero?.classList.add('sailing');
      ready();
    }
    if (controls?.hidden) controls.hidden = false;
  }
  function animate(now) {
    frame = undefined;
    if (!visible()) return;
    if (now + 0.4 >= next) {
      const elapsed = previous === undefined ? 0 : (now - previous) / 1000;
      seconds += Math.min(elapsed, .1);
      next = previous === undefined || now - next >= interval ? now + interval : next + interval;
      previous = now;
      if (!draw(elapsed)) return;
      show();
    }
    frame = requestAnimationFrame(animate);
  }

  function update() {
    ocean?.pause?.(!visible());
    if (!visible()) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = previous = undefined;
      next = 0;
      if (motion.matches || lost) poster();
      // Leave the way back to the site available even on a paused,
      // full-screen landscape deck. — GPT-6.3 Astra
      if (controls && stopped()) controls.hidden = !hero.closest('.at-sea');
      // A first dive while paused still needs a reef behind the waves.
      // Load it on demand but never start a second animation clock.
      // Found and fixed by GPT-6.3 Astra.
      if (!deep || !exposed()) return;
    }
    if (!ocean && factory) {
      try {
        ocean = factory(canvas, context, refreshStill);
      } catch (error) {
        console.warn('Could not start the ocean',error);
        factory = undefined;
        unavailable();
        return;
      }
    }
    if (ocean) {
      if (stopped()) {
        if (draw(0)) show();
      } else if (frame === undefined) frame = requestAnimationFrame(animate);
    } else if (!loading) {
      context = canvas.getContext('webgl2', {
        alpha: true, antialias: false, powerPreference: 'default'
      });
      if (!context) { unavailable(); return; }
      loading = true;
      load().then(({ createOcean }) => {
        factory = createOcean;
        update();
      }).catch(unavailable);
    }
  }

  new IntersectionObserver(entries => {
    // Adjacent sections can touch at zero area when arriving at #example.
    // Found and fixed by GPT-6.3 Astra.
    const entry = entries.at(-1);
    inView = entry.isIntersecting && entry.intersectionRatio !== 0;
    update();
    // A jump back up can finish before this surface re-enters view.
    if (!deep) refreshStill();
  }, {threshold: [0, 0.00001]}).observe(options.region ?? canvas);
  document.addEventListener('visibilitychange', update);
  if (deep) {
    document.addEventListener('voyagechange',update);
    let atTop=window.scrollY===0;
    window.addEventListener('scroll',()=>{
      if((window.scrollY===0)!==atTop){atTop=!atTop;update();}
    },{passive:true});
  }
  motion.addEventListener('change', update);
  pause?.addEventListener('click', update);
  window.addEventListener('pagehide', () => { onPage = false; update(); });
  window.addEventListener('pageshow', () => { onPage = true; update(); });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    update();
  });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; update(); });
}

// The version buttons work while the first models travel over the network.
// Only the final choice starts a world. Keep the link shareable, including
// any open setup step. — GPT-6.3 Astra
export function chooseSea(picker, page = window) {
  const buttons = Array.from(picker.querySelectorAll('button:not([hidden])'));
  const initial = new URL(page.location.href).searchParams.get('sea');
  let active;
  function select(button) {
    for (const b of buttons) b.setAttribute('aria-pressed',String(b === button));
    active = button.dataset.sea;
  }
  const preferred=buttons.find(b=>b.dataset.sea==='tempest')??buttons[0];
  select(buttons.find(b=>b.dataset.sea === initial) ?? preferred);
  for (const button of buttons) button.addEventListener('click', () => {
    if (button.dataset.sea === active) return;
    select(button);
    const url = new URL(page.location.href);
    url.searchParams.set('sea',active);
    page.history.replaceState(page.history.state,'',url);
  });
  return () => active;
}

// Begin the self-contained Blender ship with the renderer and sky. Waiting
// for Three first and downloading the reef alongside it delayed the controls
// on a limited connection. Found and fixed by GPT-6.3 Astra.
export async function fetchFlagship(url) {
  const response = await fetch(url, {priority:'high'});
  if (!response.ok) throw new Error('Flagship download failed (' + response.status + ')');
  return response.arrayBuffer();
}

if (typeof document !== 'undefined' && 'IntersectionObserver' in window && 'ResizeObserver' in window) {
  const sea = document.querySelector('[data-water]');
  const depths = document.querySelector('[data-depths]');
  const pause = document.querySelector('.motion');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function start() {
    let active = false;
    function ready() {
      active = true;
      pause.hidden = motion.matches;
    }
    motion.addEventListener('change', () => { pause.hidden = !active || motion.matches; });
    pause.addEventListener('click', () => {
      const stopped = pause.classList.toggle('still');
      pause.title = stopped ? 'Play animation' : 'Pause animation';
      pause.setAttribute('aria-label',pause.title);
      document.body.classList.toggle('paused',stopped);
    });
    // Pause could cover Set sail where the controls passed the bottom
    // corner on a narrow screen. Check only on layout and scroll events.
    // Found and fixed by GPT-6.3 Astra.
    const helm = document.querySelector('.helm');
    const clearHelm = () => {
      const dive=Math.min(1,Math.max(0,window.scrollY/220));
      helm.style.setProperty('--dive',String(dive));
      const box = helm.getBoundingClientRect();
      pause.classList.toggle('clear-helm', box.right > window.innerWidth - 60 &&
        box.bottom > window.innerHeight - 58 && box.top < window.innerHeight);
    };
    const resize = new ResizeObserver(clearHelm);
    resize.observe(helm);
    resize.observe(sea);
    window.addEventListener('scroll', clearHelm, {passive:true});
    window.addEventListener('resize', clearHelm);
    const picker = document.querySelector('.seas');
    const selection = chooseSea(picker);
    watchWater(sea, async () => {
      picker.setAttribute('aria-busy','true');
      picker.hidden = false;
      const storm = new Image();
      storm.src = sea.dataset.storm;
      const [module, ship] = await Promise.all([
        import(sea.dataset.water), fetchFlagship(sea.dataset.ship), storm.decode()
      ]);
      await module.loadFleet(sea.dataset, ship);
      return {createOcean: (canvas,context,refresh) => module.createOcean(canvas,context,storm,selection,refresh)};
    }, {pause,picker,ready(){
      picker.removeAttribute('aria-busy');
      ready();
    }});
    watchWater(depths, async () => {
      const module=await import(sea.dataset.water);
      await module.loadDive(sea.dataset);
      return {createOcean:module.createAquarium};
    }, {pause,picker,deep:true,ready,unavailable,region:depths.closest('.deep').querySelector('.submerged')});
  }
  let canDive = true;
  const depthLayout = () => document.body.classList.toggle('exploring', canDive && !motion.matches);
  function unavailable() {
    canDive = false;
    depthLayout();
  }
  if (sea && depths && pause) {
    depthLayout();
    motion.addEventListener('change',depthLayout);
    // Position initial anchors before deciding which side of the water to load.
    if (location.hash && document.readyState !== 'complete') {
      window.addEventListener('load', () => requestAnimationFrame(start), { once: true });
    } else start();
  }
}
