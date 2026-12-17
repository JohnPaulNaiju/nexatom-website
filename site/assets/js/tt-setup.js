// Experiment setup diagrams for the "What you can measure" section.
// Each experiment card gets a wiring diagram of its own setup, wired into the same small
// 3D UTT810 and PC. When a card comes up, a gold pulse runs through the setup stage by
// stage, into the time tagger, on to the PC and down into the graph, which then plots.
import { THREE, loadTagger, makeRenderer, makeScene, webglAvailable, reducedMotion } from './tt-3d.js';

const MODEL_URL = new URL('../models/utt810.glb', import.meta.url).href;
const SVG_NS = 'http://www.w3.org/2000/svg';
const STAGE_MS = 440;
const GAP_MS = 90;

const ICONS = {
  laser: '<rect x="2" y="8" width="12" height="8" rx="1.5"/><path d="M14 12h7M18 9l3 3-3 3"/>',
  emitter: '<circle cx="12" cy="12" r="2.4"/><circle cx="12" cy="12" r="6.5" stroke-dasharray="2 2.6"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
  bs: '<rect x="5" y="5" width="14" height="14" rx="1"/><path d="M5 19 19 5"/>',
  det: '<path d="M4 6.5h8a5.5 5.5 0 0 1 0 11H4z"/><path d="M17.5 12H22"/><path d="M7 12h3"/>',
  beam: '<path d="M2 12h13"/><circle cx="18.5" cy="12" r="2.5"/><path d="M4 8h7M4 16h7"/>',
  scint: '<rect x="3" y="5" width="5" height="14" rx="1"/><path d="M8 9h8l5 3-5 3H8"/>',
  sample: '<path d="M8 3h8M9 3v14.5a3 3 0 0 0 6 0V3"/><circle cx="12" cy="16" r="1.2"/><circle cx="11.2" cy="11" r="0.9"/>',
  crystal: '<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 3v18" opacity="0.45"/>',
  pol: '<circle cx="12" cy="12" r="8"/><path d="M7 17 17 7"/>',
  fiber: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  delay: '<rect x="3" y="15" width="18" height="4" rx="1"/><rect x="8" y="7" width="7" height="8" rx="1"/><path d="M3 11h3M18 11h3"/>',
  pc: '<rect x="2.5" y="4" width="19" height="12.5" rx="1.5"/><path d="M8 20.5h8M12 16.5v4"/><path d="M6 12.5l3-3 2 2 3-4 4 3.5" stroke="#d8b25e"/>'
};

// Columns of devices, left to right. Equal-sized neighbouring columns connect pairwise,
// otherwise they fan out or in. `inputs` are the time tagger channels: `from` is a
// [column, row] node, and nodes that are not in the last column reach the tagger along a
// lane under the diagram.
const SETUPS = {
  'exp-antibunching': {
    cols: [
      [{ i: 'laser', t: 'Excitation laser' }],
      [{ i: 'emitter', t: 'Single-photon emitter' }],
      [{ i: 'bs', t: 'Beam splitter', s: '50 : 50' }],
      [{ i: 'det', t: 'SPAD 1' }, { i: 'det', t: 'SPAD 2' }]
    ],
    inputs: [{ from: [3, 0], ch: 'CH1' }, { from: [3, 1], ch: 'CH2' }]
  },
  'exp-tof': {
    cols: [
      [{ i: 'beam', t: 'Particle beam' }],
      [{ i: 'scint', t: 'Start scintillator', s: 'PMT' }],
      [{ i: 'scint', t: 'Stop scintillator', s: 'PMT, 2.0 m on' }]
    ],
    dashed: [1],
    inputs: [{ from: [1, 0], ch: 'CH1' }, { from: [2, 0], ch: 'CH2' }]
  },
  'exp-lifetime': {
    cols: [
      [{ i: 'laser', t: 'Pulsed laser', s: '25 ns period' }],
      [{ i: 'sample', t: 'Labeled yeast', s: 'Fluorescence' }],
      [{ i: 'det', t: 'SPAD', s: 'Emission filter' }]
    ],
    inputs: [{ from: [0, 0], ch: 'Sync' }, { from: [2, 0], ch: 'CH2' }]
  },
  'exp-bell': {
    cols: [
      [{ i: 'laser', t: 'Pump laser' }],
      [{ i: 'crystal', t: 'Entangled pairs', s: 'SPDC' }],
      [{ i: 'pol', t: 'Alice analyzer', s: 'a, a′' }, { i: 'pol', t: 'Bob analyzer', s: 'b, b′' }],
      [{ i: 'det', t: 'Alice detectors' }, { i: 'det', t: 'Bob detectors' }]
    ],
    inputs: [{ from: [3, 0], ch: 'CH1–2' }, { from: [3, 1], ch: 'CH3–4' }]
  },
  'exp-qkd': {
    cols: [
      [{ i: 'laser', t: 'Alice', s: 'Random basis' }],
      [{ i: 'fiber', t: 'Fiber link' }],
      [{ i: 'pol', t: 'Bob', s: 'Basis choice' }],
      [{ i: 'det', t: 'Z detectors' }, { i: 'det', t: 'X detectors' }]
    ],
    inputs: [{ from: [3, 0], ch: 'CH1–2' }, { from: [3, 1], ch: 'CH3–4' }]
  },
  'exp-hom': {
    cols: [
      [{ i: 'crystal', t: 'Photon pairs', s: 'SPDC' }],
      [{ i: 'delay', t: 'Delay stage', s: 'Scanned' }, { i: 'fiber', t: 'Fixed arm' }],
      [{ i: 'bs', t: 'Beam splitter', s: '50 : 50' }],
      [{ i: 'det', t: 'SPAD 1' }, { i: 'det', t: 'SPAD 2' }]
    ],
    inputs: [{ from: [3, 0], ch: 'CH1' }, { from: [3, 1], ch: 'CH2' }]
  }
};

const still = reducedMotion();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
}

function nodeHTML(n) {
  return '<div class="tt-setup-node"><span class="tt-setup-chip">' + icon(n.i) + '</span>' +
    '<span class="tt-setup-label">' + n.t + (n.s ? '<small>' + n.s + '</small>' : '') + '</span></div>';
}

// ---------- One diagram per experiment card ----------

function build(article, cfg) {
  const setup = document.createElement('div');
  setup.className = 'tt-setup';
  setup.setAttribute('role', 'img');
  const names = cfg.cols.map((c) => c.map((n) => n.t).join(' and ')).join(', then ');
  setup.setAttribute('aria-label', 'Setup: ' + names + ', wired into the UTT810 time tagger, then a PC that plots the graph below.');
  let html = '<div class="tt-setup-row">';
  cfg.cols.forEach((col) => { html += '<div class="tt-setup-col">' + col.map(nodeHTML).join('') + '</div>'; });
  html += '<div class="tt-setup-tagger"><div class="tt-setup-tagger-box"><img alt="" decoding="async"></div>' +
    '<span class="tt-setup-label">UTT810<small>Time tagger</small></span></div>';
  html += '<div class="tt-setup-pc"><span class="tt-setup-label">PC<small>MATLAB</small></span><span class="tt-setup-chip">' + icon('pc') + '</span></div>';
  html += '</div>';
  setup.innerHTML = html;
  const figure = article.querySelector('figure');
  article.insertBefore(setup, figure);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'tt-setup-wires');
  svg.setAttribute('aria-hidden', 'true');
  article.insertBefore(svg, article.firstChild);

  const cols = Array.from(setup.querySelectorAll('.tt-setup-col')).map((c) => Array.from(c.querySelectorAll('.tt-setup-node')));
  return {
    article, cfg, setup, svg, figure, cols,
    tagger: setup.querySelector('.tt-setup-tagger'),
    box: setup.querySelector('.tt-setup-tagger-box'),
    pc: setup.querySelector('.tt-setup-pc'),
    canvas: figure.querySelector('canvas[data-chart]'),
    edges: [], token: 0, active: false, inView: false
  };
}

function rel(el, origin) {
  const r = el.getBoundingClientRect();
  return { l: r.left - origin.left, t: r.top - origin.top, r: r.right - origin.left, b: r.bottom - origin.top, w: r.width, h: r.height };
}

function curve(a, b) {
  const dx = Math.max(18, (b.x - a.x) / 2);
  return 'M' + a.x + ' ' + a.y + ' C' + (a.x + dx) + ' ' + a.y + ' ' + (b.x - dx) + ' ' + b.y + ' ' + b.x + ' ' + b.y;
}

function lane(a, y, b) {
  // Down from a, along the lane at y, up into b from the left, with rounded corners.
  const r = 8, xv = b.x - 16;
  return 'M' + a.x + ' ' + a.y + ' V' + (y - r) + ' Q' + a.x + ' ' + y + ' ' + (a.x + r) + ' ' + y +
    ' H' + (xv - r) + ' Q' + xv + ' ' + y + ' ' + xv + ' ' + (y - r) + ' V' + (b.y + r) +
    ' Q' + xv + ' ' + b.y + ' ' + (xv + r) + ' ' + b.y + ' H' + b.x;
}

// Narrow cards: scale the whole row down to fit, so the wires still meet the chips.
function fit(d) {
  const row = d.setup.querySelector('.tt-setup-row');
  row.style.transform = '';
  row.style.width = '';
  d.setup.style.height = '';
  d.scale = 1;
  const have = d.setup.clientWidth;
  const need = row.scrollWidth;
  if (!have || need <= have + 1) return;
  const k = have / need;
  d.scale = k;
  row.style.width = need + 'px';
  row.style.transformOrigin = '0 0';
  row.style.transform = 'scale(' + k.toFixed(4) + ')';
  const cs = getComputedStyle(d.setup);
  d.setup.style.height = Math.ceil(row.offsetHeight * k + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)) + 'px';
}

function layout(d) {
  fit(d);
  const o = d.article.getBoundingClientRect();
  if (!o.width || !d.setup.offsetWidth) return false;
  const chipOf = (node) => rel(node.querySelector('.tt-setup-chip'), o);
  const out = (c) => ({ x: c.r, y: c.t + c.h / 2 });
  const inn = (c) => ({ x: c.l, y: c.t + c.h / 2 });
  const C = d.cols.length;
  const edges = [];

  for (let c = 0; c + 1 < C; c++) {
    const A = d.cols[c], B = d.cols[c + 1];
    const pairs = [];
    if (A.length === B.length) A.forEach((n, i) => pairs.push([n, B[i]]));
    else A.forEach((n) => B.forEach((m) => pairs.push([n, m])));
    pairs.forEach(([n, m]) => edges.push({
      d: curve(out(chipOf(n)), inn(chipOf(m))), stage: c,
      dashed: (d.cfg.dashed || []).indexOf(c + 1) !== -1
    }));
  }

  const box = rel(d.box, o);
  const setupBox = rel(d.setup, o);
  const laneY = setupBox.b - 3;
  const n = d.cfg.inputs.length;
  d.cfg.inputs.forEach((inp, k) => {
    const node = d.cols[inp.from[0]][inp.from[1]];
    const chip = chipOf(node);
    const port = { x: box.l, y: box.t + box.h * (k + 1) / (n + 1) };
    const last = inp.from[0] === C - 1;
    edges.push({
      d: last ? curve(out(chip), port) : lane({ x: chip.l + chip.w / 2, y: chip.b }, laneY, port),
      stage: C - 1, label: inp.ch, at: port
    });
  });

  const pcChip = rel(d.pc.querySelector('.tt-setup-chip'), o);
  edges.push({ d: curve({ x: box.r, y: box.t + box.h / 2 }, inn(pcChip)), stage: C, label: 'USB', mid: true });
  const fig = rel(d.figure, o);
  const x = pcChip.l + pcChip.w / 2;
  edges.push({ d: 'M' + x + ' ' + pcChip.b + ' V' + (fig.t + 1), stage: C + 1 });

  d.svg.setAttribute('viewBox', '0 0 ' + o.width + ' ' + o.height);
  d.svg.setAttribute('width', o.width);
  d.svg.setAttribute('height', o.height);
  d.svg.textContent = '';
  d.edges = edges.map((e) => {
    const g = document.createElementNS(SVG_NS, 'g');
    const mk = (cls) => {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', e.d);
      p.setAttribute('class', cls);
      g.appendChild(p);
      return p;
    };
    const base = mk('tt-wire' + (e.dashed ? ' is-dashed' : ''));
    const trail = mk('tt-wire-trail');
    const pulse = mk('tt-wire-pulse');
    const len = base.getTotalLength();
    trail.style.strokeDasharray = len + ' ' + len;
    trail.style.strokeDashoffset = len;
    pulse.style.strokeDasharray = '42 ' + (len + 42);
    pulse.style.strokeDashoffset = 42;
    if (e.label && d.scale > 0.85) {
      const t = document.createElementNS(SVG_NS, 'text');
      t.setAttribute('class', 'tt-wire-label');
      if (e.mid) {
        const p = base.getPointAtLength(len / 2);
        t.setAttribute('x', p.x);
        t.setAttribute('y', p.y - 7);
        t.setAttribute('text-anchor', 'middle');
      } else {
        t.setAttribute('x', e.at.x - 5);
        t.setAttribute('y', e.at.y - 5);
        t.setAttribute('text-anchor', 'end');
      }
      t.textContent = e.label;
      g.appendChild(t);
    }
    d.svg.appendChild(g);
    return { stage: e.stage, len, trail, pulse };
  });
  return true;
}

// ---------- The run: a gold pulse through each stage, then the plot ----------

function lightAll(d, on) {
  d.setup.querySelectorAll('.tt-setup-node, .tt-setup-tagger, .tt-setup-pc').forEach((el) => el.classList.toggle('is-lit', on));
  d.edges.forEach((e) => { e.trail.style.strokeDashoffset = on ? 0 : e.len; e.trail.getAnimations().forEach((a) => a.cancel()); });
}

function hold(d, on) {
  if (d.canvas) d.canvas.classList.toggle('is-held', on);
}

async function play(d) {
  const token = ++d.token;
  const alive = () => d.token === token && d.active;
  d.figure.classList.remove('is-hit');
  if (still) {
    layout(d);
    lightAll(d, true);
    hold(d, false);
    return;
  }
  hold(d, true);
  lightAll(d, false);
  attachTagger(d);
  await wait(480); // let the card finish fading in before measuring
  if (!alive()) return;
  if (!layout(d)) { hold(d, false); return; }
  lightAll(d, false);
  const C = d.cols.length;
  const lit = (el) => el && el.classList.add('is-lit');
  for (let s = 0; s <= C + 1; s++) {
    if (s < C) d.cols[s].forEach(lit);
    d.edges.filter((e) => e.stage === s).forEach((e) => {
      e.trail.animate([{ strokeDashoffset: e.len }, { strokeDashoffset: 0 }], { duration: STAGE_MS, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
      e.pulse.animate([{ strokeDashoffset: 42, opacity: 1 }, { strokeDashoffset: -e.len, opacity: 1 }], { duration: STAGE_MS, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' });
    });
    await wait(STAGE_MS);
    if (!alive()) return;
    if (s === C - 1) { lit(d.tagger); flashTagger(); }
    if (s === C) lit(d.pc);
    await wait(GAP_MS);
    if (!alive()) return;
  }
  d.figure.classList.add('is-hit');
  hold(d, false);
}

function stop(d) {
  d.token++;
  d.edges.forEach((e) => { e.trail.getAnimations().concat(e.pulse.getAnimations()).forEach((a) => a.cancel()); });
}

// ---------- The small 3D time tagger, shared by every card ----------

const live = { want: null, canvas: null, renderer: null, scene: null, camera: null, pivot: null, ready: false, flash: 0, mats: [], running: false, visible: false };
let snapshot = '';

function initTagger(diagrams) {
  if (!webglAvailable()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'tt-setup-3d';
  canvas.setAttribute('aria-hidden', 'true');
  live.canvas = canvas;
  live.renderer = makeRenderer(canvas);
  live.scene = makeScene(live.renderer);
  live.camera = new THREE.PerspectiveCamera(26, 1.6, 0.01, 10);
  live.pivot = new THREE.Group();
  live.scene.add(live.pivot);
  loadTagger(MODEL_URL, { logoFlip: true }).then(({ object, size }) => {
    object.traverse((o) => {
      if (o.isMesh && o.userData.connector) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color(0xfac450);
        o.material.emissiveIntensity = 0;
        live.mats.push(o.material);
      }
    });
    live.pivot.add(object);
    const span = Math.max(size.x, size.z);
    live.camera.position.set(0, span * 1.35, span * 1.75);
    live.camera.lookAt(0, -size.y * 0.2, 0);
    live.ready = true;
    // A still frame for the cards the live canvas is not in.
    sizeTagger(170, 106);
    live.pivot.rotation.y = Math.PI / 2 - 0.5;
    live.renderer.render(live.scene, live.camera);
    try { snapshot = canvas.toDataURL('image/png'); } catch (e) { snapshot = ''; }
    if (snapshot) diagrams.forEach((d) => { d.box.querySelector('img').src = snapshot; d.box.classList.add('has-shot'); });
    if (live.want) attachTagger(live.want);
  }).catch(() => { live.canvas = null; });
}

function sizeTagger(w, h) {
  if (!live.renderer || !w || !h) return;
  live.renderer.setSize(w, h, false);
  live.camera.aspect = w / h;
  live.camera.updateProjectionMatrix();
}

function attachTagger(d) {
  live.want = d;
  if (!live.canvas || !live.ready) return;
  if (live.canvas.parentNode !== d.box) {
    document.querySelectorAll('.tt-setup-tagger-box.has-live').forEach((b) => b.classList.remove('has-live'));
    d.box.appendChild(live.canvas);
    d.box.classList.add('has-live');
  }
  sizeTagger(d.box.clientWidth, d.box.clientHeight);
  startTagger();
}

function flashTagger() { live.flash = performance.now(); startTagger(); }

function startTagger() {
  if (live.running || !live.ready || !live.visible || document.hidden) return;
  live.running = true;
  requestAnimationFrame(frameTagger);
}

function frameTagger(now) {
  if (!live.visible || document.hidden) { live.running = false; return; }
  live.pivot.rotation.y = Math.PI / 2 - 0.5 + (still ? 0 : Math.sin(now / 2600) * 0.3);
  const f = live.flash ? Math.max(0, 1 - (now - live.flash) / 1100) : 0;
  live.mats.forEach((m) => { m.emissiveIntensity = f * 1.4; });
  live.renderer.render(live.scene, live.camera);
  requestAnimationFrame(frameTagger);
}

// ---------- Wiring it up ----------

function init() {
  const exp = document.querySelector('#experiments .tt-exp');
  if (!exp) return;
  const diagrams = [];
  exp.querySelectorAll('.tt-experiment').forEach((a) => {
    const cfg = SETUPS[a.id];
    if (cfg && a.querySelector('figure')) diagrams.push(build(a, cfg));
  });
  if (!diagrams.length) return;
  exp.classList.add('has-setup');
  diagrams.forEach(fit);

  const isShown = (a) => !a.hidden && !a.classList.contains('is-off');
  const update = (d) => {
    const on = d.inView && isShown(d.article);
    if (on === d.active) return;
    d.active = on;
    if (on) play(d); else stop(d);
  };

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const d = diagrams.find((x) => x.article === e.target);
      if (d) { d.inView = e.isIntersecting; update(d); }
    });
  }, { threshold: 0.3 });
  const mo = new MutationObserver((records) => {
    records.forEach((r) => { const d = diagrams.find((x) => x.article === r.target); if (d) update(d); });
  });
  diagrams.forEach((d) => {
    io.observe(d.article);
    mo.observe(d.article, { attributes: true, attributeFilter: ['hidden', 'class'] });
  });

  new IntersectionObserver((entries) => {
    live.visible = entries[0].isIntersecting;
    if (live.visible) {
      if (!live.renderer) initTagger(diagrams);
      startTagger();
    }
  }, { rootMargin: '200px' }).observe(exp);
  document.addEventListener('visibilitychange', startTagger);

  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    setTimeout(() => {
      resizeQueued = false;
      diagrams.forEach((d) => {
        fit(d);
        if (!d.active) return;
        layout(d);
        const done = d.figure.classList.contains('is-hit') || still;
        lightAll(d, done);
        if (d.box.classList.contains('has-live')) sizeTagger(d.box.clientWidth, d.box.clientHeight);
      });
    }, 150);
  });
}

init();
