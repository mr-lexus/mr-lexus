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

for (const button of filters) {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    for (const filter of filters) {
      filter.setAttribute('aria-pressed', String(filter === button));
    }
    applyFilters();
  });
}

search.addEventListener('input', applyFilters);
document.querySelector('#reset-search').addEventListener('click', () => {
  search.value = '';
  applyFilters();
  search.focus();
});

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
