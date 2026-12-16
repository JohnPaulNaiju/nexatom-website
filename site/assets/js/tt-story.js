// Scroll story for products/time-taggers/.
// As the page scrolls: pale golden signal cables lower from the top, the UTT810 rises from
// below, each cable plugs into one SMA input, then golden pulses run down the cables and
// every arrival is time-tagged (a floating tag at the input and a row in the live log).
import { THREE, loadTagger, makeRenderer, makeScene, webglAvailable, reducedMotion } from './tt-3d.js';

const story = document.querySelector('.tt-story');

if (story && !reducedMotion()) {
  init();
} else if (story) {
  story.classList.add('is-static');
}

function init() {
  const sticky = story.querySelector('.tt-story-sticky');
  const wireCanvas = story.querySelector('.tt-story-photons');
  const modelCanvas = story.querySelector('.tt-story-model');
  const steps = Array.from(story.querySelectorAll('.tt-story-step'));
  const dots = Array.from(story.querySelectorAll('.tt-story-progress i'));
  const log = story.querySelector('.tt-event-log');
  const ctx = wireCanvas.getContext('2d');
  const has3d = webglAvailable();
  if (!has3d) story.dataset['3d'] = 'off';

  const N = 8;
  let W = 0, H = 0, dpr = 1, progress = 0, visible = false, last = performance.now();
  let renderer, scene, camera, pivot, model, connectors = [];
  let targets = [];            // projected SMA tips, index = input number - 1
  let tops = [];               // x where each cable enters at the top edge
  let topY = -6;               // y where cables start (below the copy on phones)
  const copy = story.querySelector('.tt-story-copy');
  const cables = Array.from({ length: N }, (_, i) => ({
    hang: 0.26 + ((i * 37) % 11) / 11 * 0.14, // dangling length as a fraction of height
    phase: i * 1.7,
    plugged: false,
  }));
  const pulses = [];
  const rings = [];
  const chips = [];
  let lastLog = 0, lastChip = 0;
  let tagClock = 846216250680796; // ps, continues the demo capture's timeline

  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const seg = (p, a, b) => ease((p - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const narrow = () => W < 760;

  function resize() {
    const header = document.querySelector('.site-header');
    if (header) document.documentElement.style.setProperty('--tt-header', header.offsetHeight + 'px');
    const r = sticky.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    wireCanvas.width = W * dpr;
    wireCanvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (renderer) {
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
    }
    layoutTops();
    measureTop();
  }

  function measureTop() {
    if (!narrow() || !copy) { topY = -6; return; }
    const active = story.querySelector('.tt-story-step.is-active') || copy;
    const bottom = story.classList.contains('show-specs') ? copy.getBoundingClientRect().bottom : active.getBoundingClientRect().bottom;
    topY = bottom - sticky.getBoundingClientRect().top + 14;
  }

  // ---- 3D ----
  if (has3d) {
    renderer = makeRenderer(modelCanvas);
    scene = makeScene(renderer);
    camera = new THREE.PerspectiveCamera(26, 1, 0.01, 10);
    pivot = new THREE.Group();
    scene.add(pivot);
    const url = new URL(story.dataset.model, document.baseURI).href;
    loadTagger(url, story.dataset.logo ? JSON.parse(story.dataset.logo) : {}).then((m) => {
      model = m;
      pivot.add(m.object);
      connectors = pickInputs(m.connectors, m.size);
      const span = Math.max(m.size.x, m.size.z);
      camera.position.set(0, span * 2.5, span * 2.15);
      camera.lookAt(0, 0, 0);
      resize();
    }).catch(() => { story.dataset['3d'] = 'off'; });
  }

  // UTT810 top panel, as printed on it: inputs 1-4 along one long side (the +short-axis
  // side), inputs 5-8 across the end next to them, GPIO along the other long side.
  // Returned in input order: 1 farthest from the end column, 5 nearest the input row.
  function pickInputs(all, size) {
    const L = size.x >= size.z ? 'x' : 'z';
    const S = L === 'x' ? 'z' : 'x';
    const lines = (axis) => {
      const by = new Map();
      all.forEach((c) => { const k = Math.round(c[axis] * 1000); by.set(k, (by.get(k) || []).concat([c])); });
      return Array.from(by.values()).filter((g) => g.length >= 3);
    };
    const ends = lines(L), rows = lines(S);
    if (!ends.length || !rows.length) return all.slice(0, N);
    const end = ends.sort((a, b) => Math.abs(b[0][L]) - Math.abs(a[0][L]))[0];
    const row = rows.sort((a, b) => b[0][S] - a[0][S])[0];
    const endAt = end[0][L], rowAt = row[0][S];
    row.sort((a, b) => Math.abs(b[L] - endAt) - Math.abs(a[L] - endAt));
    end.sort((a, b) => Math.abs(a[S] - rowAt) - Math.abs(b[S] - rowAt));
    return row.concat(end).slice(0, N);
  }

  function pose(p) {
    const rise = seg(p, 0.16, 0.42);
    const settle = seg(p, 0.7, 0.9);
    const span = Math.max(model.size.x, model.size.z);
    const wobble = Math.sin(performance.now() / 3200) * 0.03;
    pivot.position.set(0, (rise - 1) * span * 1.4, 0);
    pivot.rotation.set((1 - rise) * 0.55, Math.PI / 2 + (1 - rise) * 0.7 - settle * 0.25 + wobble, 0);
    pivot.scale.setScalar(narrow() ? 0.62 : 1);
    if (narrow()) camera.setViewOffset(W, H, 0, -H * 0.26, W, H);
    else camera.setViewOffset(W, H, -W * 0.2, H * 0.02, W, H);
    pivot.updateMatrixWorld(true);
  }

  function project() {
    const v = new THREE.Vector3();
    return connectors.map((c) => {
      v.copy(c).applyMatrix4(pivot.matrixWorld).project(camera);
      return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
    });
  }

  // Cable entry points: spread above the tagger, ordered like the inputs they reach,
  // so the cables fan down without crossing.
  function layoutTops() {
    let lo, hi, order;
    if (model && W) {
      pose(0.56);
      const t = project();
      const xs = t.map((q) => q.x);
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      const half = Math.max((Math.max(...xs) - Math.min(...xs)) * 0.8, narrow() ? 120 : 190);
      lo = mid - half;
      hi = mid + half;
      order = t.map((q, i) => i).sort((a, b) => t[a].x - t[b].x);
    } else {
      lo = narrow() ? W * 0.12 : W * 0.52;
      hi = narrow() ? W * 0.88 : W * 0.92;
      order = cables.map((c, i) => i);
    }
    tops = new Array(N);
    order.forEach((ci, rank) => { tops[ci] = lerp(lo, hi, (rank + 0.5) / N); });
  }

  // ---- Cable geometry ----
  function cableEnd(i, p, now) {
    const c = cables[i];
    const grow = seg(p, i * 0.008, 0.2 + i * 0.008);
    const attach = targets[i] ? seg(p, 0.33 + i * 0.01, 0.45 + i * 0.01) : 0;
    const sway = Math.sin(now / 900 + c.phase) * 4 * (1 - attach);
    const hangX = tops[i] + sway;
    const hangY = topY + Math.max(6, (H - topY) * c.hang * grow);
    if (!attach) return { x: hangX, y: hangY, attach, grow };
    return { x: lerp(hangX, targets[i].x, attach), y: lerp(hangY, targets[i].y, attach), attach, grow };
  }

  function bez(i, end, t) {
    const x0 = tops[i], y0 = topY;
    const c1x = x0, c1y = topY + (end.y - topY) * 0.5;
    const c2x = end.x, c2y = end.y - Math.min(140, (end.y - topY) * 0.45);
    const u = 1 - t;
    return {
      x: u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * end.x,
      y: u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * end.y,
    };
  }

  function drawCable(i, end) {
    const g = ctx.createLinearGradient(0, topY, 0, Math.max(topY + 40, end.y));
    g.addColorStop(0, 'rgba(201,162,77,0)');
    g.addColorStop(0.35, 'rgba(201,162,77,0.42)');
    g.addColorStop(1, 'rgba(184,140,58,0.7)');
    ctx.strokeStyle = g;
    ctx.lineWidth = narrow() ? 1.6 : 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tops[i], topY);
    const c2y = end.y - Math.min(140, (end.y - topY) * 0.45);
    ctx.bezierCurveTo(tops[i], topY + (end.y - topY) * 0.5, end.x, c2y, end.x, end.y);
    ctx.stroke();
    // SMA plug on the loose end, fading as it seats on the input
    if (end.attach < 1 && end.grow > 0.05) {
      ctx.globalAlpha = 1 - end.attach;
      ctx.fillStyle = '#c9a24d';
      ctx.fillRect(end.x - 3.5, end.y - 4, 7, 11);
      ctx.fillStyle = '#f3dc9b';
      ctx.fillRect(end.x - 1.5, end.y - 4, 2, 11);
      ctx.globalAlpha = 1;
    }
  }

  function drawPulse(i, end, t) {
    const head = bez(i, end, t);
    const tail = bez(i, end, Math.max(0, t - 0.14));
    const g = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    g.addColorStop(0, 'rgba(245,190,70,0)');
    g.addColorStop(1, 'rgba(255,214,120,0.95)');
    ctx.strokeStyle = g;
    ctx.lineWidth = narrow() ? 2.6 : 3.4;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    for (let k = 1; k <= 6; k++) {
      const q = bez(i, end, Math.max(0, t - 0.14) + (Math.min(t, 0.14) * k) / 6);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
    glow.addColorStop(0, 'rgba(255,246,214,1)');
    glow.addColorStop(0.35, 'rgba(250,196,80,0.75)');
    glow.addColorStop(1, 'rgba(245,190,70,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  function fmt(ps) {
    return ps.toLocaleString('en-US').replace(/,/g, ' ');
  }

  function arrive(i, end, now) {
    rings.push({ x: end.x, y: end.y, r: 4, a: 1 });
    tagClock += 12000000 + Math.floor(Math.random() * 480000000);
    if (now - lastChip > 520) {
      lastChip = now;
      const s = fmt(tagClock).split(' ');
      chips.push({ i, x: end.x, y: end.y, left: end.x > W * 0.72, age: 0, text: 'IN ' + (i + 1) + ' · ' + s.slice(-3).join(' ') + ' ps' });
    }
    if (log && now - lastLog > 240) {
      lastLog = now;
      const row = document.createElement('li');
      row.innerHTML = '<span>Input ' + (i + 1) + '</span><b>' + fmt(tagClock) + ' ps</b>';
      log.prepend(row);
      while (log.children.length > 5) log.lastChild.remove();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  let looping = false;
  function tick(now) {
    if (!visible) { looping = false; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const p = progress;

    if (model) {
      pose(p);
      targets = project();
      renderer.render(scene, camera);
    }

    if (narrow()) measureTop();
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    const fade = narrow() ? 1 - 0.75 * seg(p, 0.7, 0.8) : 1;
    const ends = cables.map((c, i) => cableEnd(i, p, now));

    ctx.globalAlpha = fade;
    ends.forEach((end, i) => {
      drawCable(i, end);
      const c = cables[i];
      if (end.attach >= 1 && !c.plugged) {
        c.plugged = true;
        rings.push({ x: end.x, y: end.y, r: 3, a: 0.9 });
      } else if (end.attach < 1) {
        c.plugged = false;
      }
    });

    // Pulses start once the cables are seated (or, without 3D, once they hang fully).
    const live = model ? seg(p, 0.44, 0.52) : seg(p, 0.2, 0.3);
    if (live > 0 && Math.random() < 7 * live * dt) {
      pulses.push({ i: Math.floor(Math.random() * N), t: 0, speed: 0.75 + Math.random() * 0.45 });
    }
    for (let k = pulses.length - 1; k >= 0; k--) {
      const q = pulses[k];
      const end = ends[q.i];
      q.t += q.speed * dt;
      if (q.t >= 1) {
        pulses.splice(k, 1);
        if (live > 0) arrive(q.i, end, now);
        continue;
      }
      ctx.globalAlpha = fade * Math.min(1, live * 1.5 + 0.2);
      drawPulse(q.i, end, q.t);
    }
    ctx.globalAlpha = fade;

    for (let k = rings.length - 1; k >= 0; k--) {
      const r = rings[k];
      r.r += 30 * dt;
      r.a -= 1.2 * dt;
      if (r.a <= 0) { rings.splice(k, 1); continue; }
      const glow = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 18);
      glow.addColorStop(0, 'rgba(255,236,180,' + r.a + ')');
      glow.addColorStop(1, 'rgba(245,190,70,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,162,77,' + r.a + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const fs = narrow() ? 10 : 11;
    ctx.font = '600 ' + fs + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    for (let k = chips.length - 1; k >= 0; k--) {
      const c = chips[k];
      c.age += dt;
      if (c.age > 1.3) { chips.splice(k, 1); continue; }
      const a = Math.min(1, c.age * 6) * (1 - seg(c.age, 0.85, 1.3));
      const w = ctx.measureText(c.text).width + 14;
      const x = Math.min(W - w - 6, Math.max(6, c.left ? c.x - w - 14 : c.x + 14));
      const y = c.y - 34 - c.age * 26;
      ctx.globalAlpha = a * fade;
      ctx.fillStyle = 'rgba(27,34,48,0.92)';
      roundRect(x, y, w, fs + 10, 5);
      ctx.fill();
      ctx.fillStyle = '#f3dc9b';
      ctx.fillText(c.text, x + 7, y + fs + 3);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }

  // ---- Scroll ----
  function onScroll() {
    const r = story.getBoundingClientRect();
    const total = story.offsetHeight - sticky.offsetHeight;
    progress = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
    const stepIndex = progress < 0.2 ? 0 : progress < 0.46 ? 1 : progress < 0.7 ? 2 : 3;
    steps.forEach((s, i) => s.classList.toggle('is-active', i === stepIndex));
    dots.forEach((d, i) => d.classList.toggle('is-on', i <= stepIndex));
    story.classList.toggle('show-specs', progress >= 0.7);
    story.classList.toggle('show-log', progress >= 0.46 && progress < 0.7);
    story.classList.toggle('is-scrolled', progress > 0.02);
    measureTop();
  }

  new IntersectionObserver((entries) => {
    const was = visible;
    visible = entries[0].isIntersecting;
    if (visible && !was && !looping) {
      looping = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }).observe(story);

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { resize(); onScroll(); });
  resize();
  onScroll();
}
