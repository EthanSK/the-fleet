// The browser remembers suitable detail per world. Only the tier, date and
// build are kept locally. No device ID or remote measurement. — GPT-6.3 Astra
const week = 7 * 24 * 60 * 60 * 1000;
const version = new URL(import.meta.url).searchParams.get('v') ?? '1';

export function detail(scene, now = Date.now) {
  const key = scene && 'the-fleet:detail:' + scene;
  let tier = 0, elapsed = 0, count = 0, slow = 0, fast = 0;
  let stored = -1, trial = 0;
  // Consecutive smooth measurement windows required to retry each upgrade.
  const wait = [5, 5];
  if (key) {
    try {
      const entry = JSON.parse(window.localStorage.getItem(key));
      const age = now() - entry?.at;
      if (entry?.version === version && Number.isFinite(age) && age >= 0 && age < week &&
          [0, 1, 2].includes(entry.tier)) tier = stored = entry.tier;
    } catch {
      // Private browsing and disabled storage still get live adjustment.
    }
  }

  function remember() {
    if (!key || tier === stored) return;
    stored = tier;
    try {
      window.localStorage.setItem(key, JSON.stringify({version, tier, at: now()}));
    } catch {
      // Storage can also become unavailable between reading and writing.
    }
  }

  function reset() {
    count = elapsed = slow = fast = 0;
  }

  return {
    get tier() { return tier; },
    reset,
    sample(dt) {
      // Resume and resize start with dt=0. Cap each visible frame's cost
      // so one long stall can't count as an entire window. Repeated stalls
      // still trigger a step down, even below 1 fps. — GPT-6.3 Astra
      if (!Number.isFinite(dt) || dt <= 0) { reset(); return false; }
      count++;
      elapsed += Math.min(.5, dt);
      if (elapsed < 2.4) return false;
      const fps = count / elapsed;
      count = elapsed = 0;
      slow = fps < 26 ? slow + 1 : 0;
      fast = fps > 48 ? fast + 1 : 0;
      // If a step up immediately restores lag, give that level more
      // time before trying it again. A stable trial clears the penalty.
      // Keep this backoff in this visit only. — GPT-6.3 Astra
      if (trial > 0 && --trial === 0) wait[tier] = 5;
      if (slow >= 2 && tier < 2) {
        if (trial) wait[tier] = Math.min(60, wait[tier] * 5);
        trial = 0;
        tier++;
      } else if (tier > 0 && fast >= wait[tier - 1]) {
        tier--;
        trial = 5;
      } else {
        if (!slow || tier === 2) remember();
        return false;
      }
      reset();
      remember();
      return true;
    }
  };
}

// Limit only after enough samples. Always respect the graphics device's
// render target size, even on an ultrawide display. — GPT-6.3 Astra
export function pixelRatio(renderer, w, h, tier) {
  return Math.min(devicePixelRatio, [Infinity, 1.4, .91][tier],
    renderer.capabilities.maxTextureSize / Math.max(w, h));
}
