'use strict';

function initTerminalField(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return;

  const cell = 20;
  const glyphs = '01·:+/[]<>░';
  const decay = 940;
  const wake = new Map();
  let width, height, columns, rows;
  let pointer = null;
  let frame = 0;
  let lastFrame = 0;
  const start = performance.now();

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    columns = Math.ceil(width / cell);
    rows = Math.ceil(height / cell);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.font = '11px monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    wake.clear();
    pointer = null;
  }

  function glyphAt(x, y, step) {
    const seed = (x * 19 + y * 29 + step * 7) % glyphs.length;
    return glyphs[seed];
  }

  function drawScan(time) {
    const scan = ((time - start) / 130) % (rows + 7) - 3;
    const band = Math.floor(scan);
    context.fillStyle = '#adadad';
    context.globalAlpha = .08;
    context.fillRect(0, Math.round((scan + .5) * cell), width, 1);

    for (let y = Math.max(0, band - 2); y <= Math.min(rows - 1, band); y++) {
      context.globalAlpha = .11 - (band - y) * .03;
      for (let x = 0; x < columns; x++) {
        if ((x * 3 + y * 5) % 11 >= 3) continue;
        context.fillText(glyphAt(x, y, band), (x + .5) * cell, (y + .5) * cell);
      }
    }
  }

  function drawWake(time) {
    if (pointer) {
      const x = (pointer.x + .5) * cell;
      const y = (pointer.y + .5) * cell;
      const glow = context.createRadialGradient(x, y, 0, x, y, 132);
      glow.addColorStop(0, '#bebebe18');
      glow.addColorStop(.38, '#adadad0d');
      glow.addColorStop(1, '#adadad00');
      context.globalAlpha = 1;
      context.fillStyle = glow;
      context.fillRect(x - 132, y - 132, 264, 264);
    }

    context.fillStyle = '#d0d0d0';
    for (const [key, sample] of wake) {
      const life = 1 - (time - sample.time) / decay;
      if (life <= 0) {
        wake.delete(key);
        continue;
      }
      context.globalAlpha = sample.strength * life;
      context.fillText(glyphAt(sample.x, sample.y, Math.floor(life * 4)),
        (sample.x + .5) * cell, (sample.y + .5) * cell);
    }
  }

  function draw(time) {
    frame = requestAnimationFrame(draw);
    if (time - lastFrame < 32) return;
    lastFrame = time;
    context.clearRect(0, 0, width, height);
    drawScan(time);
    drawWake(time);
  }

  function recordPointer(event) {
    if (event.pointerType === 'touch') return;
    const x = Math.floor(event.clientX / cell);
    const y = Math.floor(event.clientY / cell);
    if (pointer?.x === x && pointer.y === y) return;
    pointer = { x, y };
    const time = performance.now();

    for (let row = Math.max(0, y - 4); row < Math.min(rows, y + 5); row++) {
      for (let column = Math.max(0, x - 4); column < Math.min(columns, x + 5); column++) {
        const distance = Math.hypot(column - x, row - y);
        const strength = (1 - distance / 4.5) * .39;
        if (strength < .08 || (column * 7 + row * 3) % 5 === 0) continue;
        const key = row * columns + column;
        const previous = wake.get(key);
        const remaining = previous ? previous.strength * (1 - (time - previous.time) / decay) : 0;
        wake.set(key, { x: column, y: row, strength: Math.max(strength, remaining), time });
      }
    }
  }

  function clearPointer() {
    pointer = null;
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      clearPointer();
      wake.clear();
      context.clearRect(0, 0, width, height);
      return;
    }
    frame = requestAnimationFrame(draw);
  }

  resize();
  syncMotion();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', recordPointer, { passive: true });
  document.documentElement.addEventListener('pointerleave', clearPointer);
  window.addEventListener('blur', clearPointer);
  document.addEventListener('visibilitychange', syncMotion);
}

const terminalField = document.querySelector('.terminal-field');
if (terminalField) initTerminalField(terminalField);

function initHeadingGlitch(heading) {
  function glitch() {
    if (!document.hidden) heading.classList.add('is-glitching');

    // Favor shorter pauses within 10–100 seconds for a 30-second mean.
    const delay = 10_000 + 90_000 * Math.random() ** 3.5;
    window.setTimeout(glitch, delay);
  }

  heading.addEventListener('animationend', (event) => {
    if (event.animationName === 'index-glitch-caret') heading.classList.remove('is-glitching');
  });

  glitch();
}

const heroHeading = document.querySelector('#hero-heading');
if (heroHeading) initHeadingGlitch(heroHeading);
