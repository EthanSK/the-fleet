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
  if (step instanceof HTMLDetailsElement) step.open = true;
}
addEventListener('hashchange', revealStep);
revealStep();
