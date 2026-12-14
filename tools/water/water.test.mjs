import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchWater } from '../../docs/water.js';

function fixture(t, { webgl = true, reduced = false } = {}) {
  const frames = new Map();
  const draws = [];
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const canvas = Object.assign(new EventTarget(), { style: {}, getContext: () => webgl ? {} : null });
  let observer, id = 0, loads = 0, creations = 0;
  const globals = {
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), { hidden: false }),
    matchMedia: () => media,
    IntersectionObserver: class {
      constructor(callback) { observer = callback; }
      observe(element) { assert.equal(element, canvas); }
    },
    requestAnimationFrame(draw) { frames.set(++id, draw); return id; },
    cancelAnimationFrame(key) { frames.delete(key); }
  };
  for (const [key, value] of Object.entries(globals)) {
    assert.ok(!(key in globalThis));
    globalThis[key] = value;
    t.after(() => { delete globalThis[key]; });
  }
  const pending = Promise.withResolvers();
  watchWater(canvas, () => { loads++; return pending.promise; });
  return {
    frames, draws, canvas,
    loads: () => loads,
    creations: () => creations,
    view: isIntersecting => observer([{ isIntersecting }]),
    hidden(value) { document.hidden = value; document.dispatchEvent(new Event('visibilitychange')); },
    reduced(value) { media.matches = value; media.dispatchEvent(new Event('change')); },
    async loaded() {
      pending.resolve({ createOcean() { creations++; return { draw: phase => draws.push(phase) }; } });
      await pending.promise;
    },
    async offline() { pending.reject(new Error('offline')); await pending.promise.catch(() => {}); },
    tick(now) {
      assert.equal(frames.size, 1);
      const [[key, frame]] = frames;
      frames.delete(key);
      frame(now);
    }
  };
}

test('No renderer download offscreen, in a hidden tab or with reduced motion', async t => {
  const f = fixture(t, { reduced: true });
  f.view(true);
  f.view(false);
  f.reduced(false);
  f.hidden(true);
  f.view(true);
  assert.equal(f.loads(), 0);
  f.hidden(false);
  f.hidden(false);
  f.view(false);
  await f.loaded();
  assert.equal(f.creations(), 0);
  assert.equal(f.frames.size, 0);
  f.view(true);
  f.tick(100);
  assert.equal(f.loads(), 1);
  assert.equal(f.creations(), 1);
});

test('Single 24 fps loop keeps its phase through scrolling, tab switches, history and GPU recovery', async t => {
  const f = fixture(t);
  f.view(true);
  await f.loaded();
  for (let i = 0; i < 120; i++) f.tick(1000 + i * 1000 / 120);
  assert.equal(f.draws.length, 24);
  let now = 2000;
  for (const [stop, start] of [
    [() => f.hidden(true), () => f.hidden(false)],
    [() => f.view(false), () => f.view(true)],
    [() => window.dispatchEvent(new Event('pagehide')), () => window.dispatchEvent(new Event('pageshow'))],
    [() => f.reduced(true), () => f.reduced(false)],
    [() => f.canvas.dispatchEvent(new Event('webglcontextlost')), () => f.canvas.dispatchEvent(new Event('webglcontextrestored'))]
  ]) {
    const phase = f.draws.at(-1);
    stop();
    assert.equal(f.frames.size, 0);
    now += 15000;
    start();
    start();
    f.tick(now);
    assert.equal(f.draws.at(-1), phase);
    f.tick(now + 50);
    assert.ok(f.draws.at(-1) > phase);
    assert.equal(f.canvas.style.opacity, '1');
  }
  assert.equal(f.creations(), 1);
});

test('Missing WebGL leaves the illustration alone', t => {
  const f = fixture(t, { webgl: false });
  f.view(true);
  assert.equal(f.loads(), 0);
  assert.equal(f.frames.size, 0);
});

test('A failed download retains the still art without a retry loop', async t => {
  const f = fixture(t);
  f.view(true);
  await f.offline();
  f.view(false);
  f.view(true);
  assert.equal(f.frames.size, 0);
  assert.equal(f.loads(), 1);
  assert.equal(f.canvas.style.opacity, '0');
});
