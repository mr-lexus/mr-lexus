import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const catalogUrl = 'https://mr-lexus.github.io/mr-lexus/';
const profileUrl = 'https://github.com/mr-lexus';
const root = new URL('../', import.meta.url);
const sections = [
  { id: 'open', title: 'Open projects', empty: 'No open projects yet.' },
  { id: 'proprietary', title: 'Proprietary', empty: 'Coming soon.' },
];

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function html(value) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function markdown(value) {
  return html(value).replace(/[\\`*_{}\[\]#|~]/g, '\\$&');
}

function validateProjects(projects) {
  if (!Array.isArray(projects)) {
    throw new Error('projects.json must contain an array of projects.');
  }

  for (const [index, project] of projects.entries()) {
    const entry = `Project ${index + 1}`;
    for (const field of ['name', 'description', 'type']) {
      if (typeof project?.[field] !== 'string' || !project[field].trim() || /[\r\n]/.test(project[field])) {
        throw new Error(`${entry} needs a non-empty, single-line "${field}".`);
      }
    }
    if (!sections.some(({ id }) => id === project.visibility)) {
      throw new Error(`${entry} must have "open" or "proprietary" visibility.`);
    }
    if (project.visibility === 'open' && !project.repository) {
      throw new Error(`${entry} needs a public repository URL.`);
    }
    for (const field of ['repository', 'website']) {
      if (project[field] === undefined) continue;
      const url = typeof project[field] === 'string' && URL.parse(project[field]);
      if (!url || url.protocol !== 'https:' || url.username || url.password || /\s/.test(project[field])) {
        throw new Error(`${entry} needs a public HTTPS URL in "${field}".`);
      }
      project[field] = url.href;
    }
  }
}

function renderProject(project) {
  const repositoryName = project.repository ? new URL(project.repository).pathname.split('/').filter(Boolean).at(-1) : '';
  const search = [project.name, repositoryName, project.type, project.description].join(' ');
  const links = [
    { label: 'Website', url: project.website },
    { label: 'Source', url: project.repository },
  ].filter(({ url }) => url);

  return `
          <li class="project" id="${project.id}" data-search="${html(search)}" tabindex="-1">
            <div class="project-info">
              <h4>${html(project.name)}</h4>
              <p>${html(project.description)}</p>
            </div>
            <span class="type">${html(project.type)}</span>
            <div class="project-links">
              ${links.map(({ label, url }) => `<a class="project-link terminal-button" href="${html(url)}" aria-label="${label} for ${html(project.name)}">${label} <span aria-hidden="true">↗</span></a>`).join('\n              ')}
            </div>
          </li>`;
}

function renderSection(section) {
  return `
      <section class="project-section" data-section="${section.id}" aria-labelledby="${section.id}-heading">
        <h3 id="${section.id}-heading"><span aria-hidden="true">/</span> ${section.title}</h3>${section.projects.length ? `
        <ul class="project-list" role="list">${section.projects.map(renderProject).join('')}
        </ul>` : `
        <p class="coming-soon">${section.empty}</p>`}
      </section>`;
}

function renderMap(projects) {
  const branches = projects.slice(0, 8);
  if (!branches.length) return '';

  const columns = 24;
  const rootRow = branches.length - 1;
  const joints = new Map();
  const wires = branches.map((_, index) => {
    const row = index * 2;
    const joint = 4 + Math.min(index, branches.length - 1 - index) * 3;
    const direction = Math.sign(row - rootRow);
    joints.set(joint, (joints.get(joint) ?? 0) | (direction < 0 ? 1 : direction > 0 ? 2 : 0));
    const height = Math.max(0, Math.abs(row - rootRow) - 1);
    const corner = direction < 0 ? '┌' : direction > 0 ? '└' : '─';

    return `
              <div class="map-wire" style="--column:${joint};--lane:${index};--stem-row:${Math.min(row, rootRow) + 1}"${direction < 0 ? ' data-rises' : ''}>${height ? `
                <pre class="map-stem">${Array(height).fill('│').join('\n')}</pre>` : ''}
                <span class="map-arm">${corner}${'─'.repeat(columns - joint - 1)}</span>
              </div>`;
  });
  const trunk = Array.from({ length: Math.max(...joints.keys()) - 1 }, (_, index) => {
    return ['─', '┴', '┬', '┼'][joints.get(index + 2) ?? 0];
  }).join('');
  const remaining = projects.length - branches.length;
  const count = formatCount(branches.length);

  return `
      <section class="map" aria-labelledby="map-heading">
        <header class="map-bar">
          <h2 id="map-heading"><span class="led" aria-hidden="true"></span> Repository map</h2>
          <button class="map-replay terminal-button" type="button" aria-label="Replay map animation" hidden>
            <span aria-hidden="true"><span class="map-linked">${count}</span> linked</span><span class="map-restart" aria-hidden="true">↻</span>
          </button>
        </header>
        <div class="map-plot" style="--lanes:${branches.length};--root-row:${rootRow};--columns:${columns}">
          <div class="map-routing" aria-hidden="true">
            <div class="map-wiring">
              <span class="map-trunk"><span>▸■</span>${trunk}</span>${wires.join('')}
            </div>
          </div>
          <ul class="map-branches" aria-label="Projects on the map" role="list">
            ${branches.map((project, index) => `<li style="--lane:${index}">
              <a class="map-branch" href="#${project.id}" data-type="${html(project.type)}" title="${html(project.name)}"><span class="map-node" aria-hidden="true">◉</span><span class="map-name">${html(project.name)}</span><span class="map-enter" aria-hidden="true">↳</span></a>
            </li>`).join('\n            ')}
          </ul>
        </div>
        <div class="map-bar map-readout">
          <span class="map-prompt" aria-hidden="true">&gt;</span>
          <span class="map-detail">Select a project</span>
          <span class="map-type" hidden></span>${remaining ? `
          <a class="map-more" href="#projects">+${remaining} in catalog <span aria-hidden="true">↓</span></a>` : ''}
        </div>
      </section>`;
}

async function versionedAsset(name) {
  const source = await readFile(new URL(`docs/${name}`, root), 'utf8');
  const version = createHash('sha256').update(source.replaceAll('\r\n', '\n')).digest('hex').slice(0, 12);
  return `./${name}?v=${version}`;
}

function renderPage(groups, projects, { stylesheet, catalogScript, terminalScript }) {
  return `<!doctype html>
<!-- Generated by node scripts/build.mjs from projects.json. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Tools, research, and experiments by mr-lexus.">
  <meta name="theme-color" content="#111111">
  <title>Project Index · mr-lexus</title>
  <link rel="icon" href="./favicon.png" type="image/png">
  <link rel="stylesheet" href="${stylesheet}">
  <script src="${catalogScript}" defer></script>
  <script src="${terminalScript}" defer></script>
</head>
<body id="top">
  <canvas class="terminal-field" aria-hidden="true"></canvas>
  <a class="skip-link" href="#projects">Skip to projects</a>
  <header class="masthead">
    <div class="shell masthead-inner">
      <a class="brand" href="#top"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>mr-lexus</a>
      <nav aria-label="Main">
        <a href="#projects">Projects</a>
        <a href="${profileUrl}">GitHub <span aria-hidden="true">↗</span></a>
      </nav>
    </div>
  </header>
  <main class="shell">
    <section class="hero" aria-labelledby="hero-heading">
      <div class="hero-content">
        <h1 id="hero-heading"><span class="hero-title-word">Project</span><br>
          <span class="hero-index"><span class="hero-title-word hero-index-text">Index</span><span class="hero-index-slices" aria-hidden="true" data-text="Index"></span></span><span class="hero-caret" aria-hidden="true">.</span>
        </h1>
        <p>A catalog of my tools, research, and experiments.</p>
        <a class="browse terminal-button" href="#projects">Browse projects <span aria-hidden="true">↓</span></a>
      </div>${renderMap(projects)}
    </section>
    <section class="catalog" id="projects" aria-labelledby="catalog-heading" tabindex="-1">
      <h2 id="catalog-heading" class="sr-only">Projects</h2>
      <div class="toolbar" hidden>
        <div class="filters" role="group" aria-label="Filter projects">
          <button class="terminal-button" type="button" data-filter="all" aria-pressed="true">All <span>${formatCount(projects.length)}</span></button>
          ${groups.map(({ id, projects }) => `<button class="terminal-button" type="button" data-filter="${id}" aria-pressed="false">${id === 'open' ? 'Open' : 'Proprietary'} <span>${formatCount(projects.length)}</span></button>`).join('\n          ')}
        </div>
        <div class="search">
          <label for="project-search" class="sr-only">Search projects</label>
          <span class="search-icon" aria-hidden="true"></span>
          <span class="search-prompt" aria-hidden="true">&gt;</span>
          <input id="project-search" type="search" placeholder="Search projects" autocomplete="off" spellcheck="false" aria-keyshortcuts="/ Escape">
          <kbd aria-hidden="true"><span class="search-slash">/</span><span class="search-escape">Esc</span></kbd>
        </div>
      </div>
      <p class="result-status sr-only" id="result-status" role="status"></p>
      <div class="no-results" hidden>
        <p>No matching projects.</p>
        <button class="terminal-button" type="button" id="reset-search">Clear search</button>
      </div>${groups.map(renderSection).join('')}
    </section>
  </main>
  <footer class="footer">
    <div class="shell footer-inner">
      <a href="${profileUrl}/mr-lexus">Catalog source <span aria-hidden="true">↗</span></a>
      <a href="#top">Back to top <span aria-hidden="true">↑</span></a>
    </div>
  </footer>
</body>
</html>
`;
}

function formatCount(count) {
  return String(count).padStart(2, '0');
}

function renderReadme(groups) {
  const content = groups.map(({ title, empty, projects }) => {
    const list = projects.map(({ name, description, repository, website }) => {
      const heading = repository ? `[**${markdown(name)}**](<${repository}>)` : `**${markdown(name)}**`;
      const site = website ? ` · [Website ↗](<${website}>)` : '';
      return `- ${heading} — ${markdown(description)}${site}`;
    });
    return `## ${title}\n\n${list.length ? list.join('\n') : empty}`;
  });

  return `<!-- Generated from projects.json. Add or update a project there, then run node scripts/build.mjs. -->

# mr-lexus / Project Index

Tools, research, and experiments.

[Browse the interactive catalog ↗](${catalogUrl})

${content.join('\n\n')}
`;
}

const projects = JSON.parse(await readFile(new URL('projects.json', root), 'utf8'));
validateProjects(projects);
for (const [index, project] of projects.entries()) {
  project.id = `project-${index + 1}`;
}
const groups = sections.map((section) => ({
  ...section,
  projects: projects.filter(({ visibility }) => visibility === section.id),
}));

const [stylesheet, catalogScript, terminalScript] = await Promise.all([
  versionedAsset('styles.css'),
  versionedAsset('catalog.js'),
  versionedAsset('terminal.js'),
]);

const outputs = [
  ['docs/index.html', renderPage(groups, projects, { stylesheet, catalogScript, terminalScript })],
  ['README.md', renderReadme(groups)],
];

if (process.argv.includes('--check')) {
  for (const [path, expected] of outputs) {
    const actual = await readFile(new URL(path, root), 'utf8');
    if (actual.replaceAll('\r\n', '\n') !== expected) {
      throw new Error(`${path} is out of date. Run node scripts/build.mjs.`);
    }
  }
} else {
  for (const [path, content] of outputs) {
    await writeFile(new URL(path, root), content);
  }
}
