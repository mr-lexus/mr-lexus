'use strict';

const toolbar = document.querySelector('.toolbar');
const search = document.querySelector('#project-search');
const status = document.querySelector('#result-status');
const noResults = document.querySelector('.no-results');
const filters = [...toolbar.querySelectorAll('button[data-filter]')];
const sections = [...document.querySelectorAll('[data-section]')].map((section) => ({
  section,
  projects: [...section.querySelectorAll('[data-search]')].map((row) => ({
    row,
    text: row.dataset.search.toLowerCase(),
  })),
}));
let activeFilter = 'all';

function applyFilters() {
  const query = search.value.trim().toLowerCase();
  const terms = query ? query.split(/\s+/) : [];
  let matchCount = 0;

  for (const { section, projects } of sections) {
    const included = activeFilter === 'all' || section.dataset.section === activeFilter;
    let sectionCount = 0;

    for (const { row, text } of projects) {
      const matches = included && terms.every((term) => text.includes(term));
      row.hidden = !matches;
      sectionCount += Number(matches);
    }

    section.hidden = !included || (terms.length > 0 && sectionCount === 0);
    matchCount += sectionCount;
  }

  noResults.hidden = terms.length === 0 || matchCount > 0;
  status.textContent = `${matchCount} ${matchCount === 1 ? 'project' : 'projects'} shown`;
  status.classList.toggle('sr-only', terms.length === 0 || matchCount === 0);
}

function selectFilter(button) {
  activeFilter = button.dataset.filter;
  for (const filter of filters) {
    filter.setAttribute('aria-pressed', String(filter === button));
  }
  applyFilters();
}

for (const button of filters) {
  button.addEventListener('click', () => selectFilter(button));
}

toolbar.querySelector('.filters').addEventListener('keydown', (event) => {
  const toLeft = event.key === 'ArrowLeft';
  if ((!toLeft && event.key !== 'ArrowRight') || event.altKey || event.ctrlKey || event.metaKey) return;
  const index = filters.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  const step = toLeft ? -1 : 1;
  const next = filters[(index + step + filters.length) % filters.length];
  next.focus();
  selectFilter(next);
});

function clearSearch() {
  search.value = '';
  applyFilters();
  search.focus();
}

search.addEventListener('input', applyFilters);
search.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !search.value || event.isComposing) return;
  event.preventDefault();
  clearSearch();
});
document.querySelector('#reset-search').addEventListener('click', clearSearch);

document.addEventListener('keydown', (event) => {
  const editing = event.target instanceof HTMLElement &&
    (event.target.isContentEditable || event.target.matches('input, textarea, select'));
  if (event.key === '/' && !event.defaultPrevented && !event.isComposing &&
      !event.altKey && !event.ctrlKey && !event.metaKey && !editing) {
    event.preventDefault();
    search.focus();
  }
});

toolbar.hidden = false;

function initMap(map) {
  const plot = map.querySelector('.map-plot');
  const branchList = map.querySelector('.map-branches');
  const branches = [...branchList.querySelectorAll('.map-branch')];
  const wires = [...map.querySelectorAll('.map-wire')];
  const detail = map.querySelector('.map-detail');
  const idlePrompt = detail.textContent;
  const type = map.querySelector('.map-type');
  const replay = map.querySelector('.map-replay');
  const count = map.querySelector('.map-linked');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = -1;
  let pointerFrame = 0;

  function displayCount(value) {
    count.textContent = String(value).padStart(2, '0');
  }

  function finishBoot() {
    map.classList.remove('is-booting');
    displayCount(branches.length);
  }

  function startBoot() {
    finishBoot();
    if (reducedMotion.matches) return;
    // Flush the removed animation so clicking replay can restart it mid-sequence.
    void plot.offsetWidth;
    displayCount(0);
    map.classList.add('is-booting');
  }

  function setActive(index) {
    if (index === active) return;
    branches[active]?.classList.remove('is-active');
    wires[active]?.classList.remove('is-active');
    active = index;
    const branch = branches[index];
    branch?.classList.add('is-active');
    wires[index]?.classList.add('is-active');
    detail.textContent = branch?.querySelector('.map-name').textContent ?? idlePrompt;
    type.textContent = branch?.dataset.type ?? '';
    type.hidden = !branch;
  }

  function clearPointer() {
    cancelAnimationFrame(pointerFrame);
    plot.removeAttribute('data-pointing');
    setActive(branches.indexOf(document.activeElement));
  }

  plot.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    cancelAnimationFrame(pointerFrame);
    pointerFrame = requestAnimationFrame(() => {
      const plotBounds = plot.getBoundingClientRect();
      const branchBounds = branchList.getBoundingClientRect();
      const rowHeight = branchBounds.height / branches.length;
      const row = Math.floor((event.clientY - branchBounds.top) / rowHeight);
      setActive(Math.max(0, Math.min(branches.length - 1, row)));
      if (reducedMotion.matches) return;
      const snap = (coordinate) => `${Math.round(coordinate / 6) * 6}px`;
      plot.style.setProperty('--pointer-x', snap(event.clientX - plotBounds.left));
      plot.style.setProperty('--pointer-y', snap(event.clientY - plotBounds.top));
      plot.setAttribute('data-pointing', '');
    });
  });
  plot.addEventListener('pointerleave', clearPointer);
  plot.addEventListener('pointercancel', clearPointer);

  branchList.addEventListener('focusin', (event) => {
    finishBoot();
    setActive(branches.indexOf(event.target));
  });
  branchList.addEventListener('focusout', (event) => {
    if (!branchList.contains(event.relatedTarget)) clearPointer();
  });
  branchList.addEventListener('click', (event) => {
    const branch = event.target.closest('.map-branch');
    if (!branch) return;
    const project = document.getElementById(branch.hash.slice(1));
    if (project?.closest('[hidden]')) {
      search.value = '';
      selectFilter(filters[0]);
    }
  });

  map.addEventListener('animationend', (event) => {
    if (event.animationName !== 'link-branch' || !map.classList.contains('is-booting')) return;
    const index = branches.indexOf(event.target);
    if (index === branches.length - 1) finishBoot();
    else displayCount(index + 1);
  });
  replay.addEventListener('click', startBoot);
  reducedMotion.addEventListener('change', () => {
    replay.hidden = reducedMotion.matches;
    if (reducedMotion.matches) {
      clearPointer();
      finishBoot();
    }
  });

  replay.hidden = reducedMotion.matches;
  startBoot();
}

const map = document.querySelector('.map');
if (map) initMap(map);
