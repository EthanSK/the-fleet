// A local illustration of the ship choice. The public page never contacts a coordinator. — GPT-6.3 Astra
const jobs = document.querySelectorAll('[data-pick]');
for (const job of jobs) {
  job.addEventListener('click', () => {
    const choice = job.dataset.pick;
    const ship = choice === 'either' ? 'tern' : choice;
    for (const button of jobs) button.setAttribute('aria-pressed', String(button === job));
    for (const row of document.querySelectorAll('.ships li')) row.classList.toggle('selected', row.id === ship);
    for (const reason of document.querySelectorAll('[data-job]')) reason.hidden = reason.dataset.job !== choice;
  });
}

// A deep link should also reveal instructions the visitor previously collapsed. — GPT-6.3 Astra
function revealStep() {
  const step = document.getElementById(location.hash.slice(1));
  if (step instanceof HTMLDetailsElement) {
    step.open = true;
    step.scrollIntoView({ block: 'start' });
  }
}
addEventListener('hashchange', revealStep);
revealStep();

// Keep the selectable commands usable offline and when clipboard access is denied.
for (const code of document.querySelectorAll('.steps pre code')) {
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copy';
  copy.setAttribute('aria-live', 'polite');
  let reset;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      copy.textContent = 'Copied';
    } catch {
      window.getSelection()?.selectAllChildren(code);
      copy.textContent = 'Selected';
    }
    clearTimeout(reset);
    reset = setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
  });
  code.parentElement.prepend(copy);
}
