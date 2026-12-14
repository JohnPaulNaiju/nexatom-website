// Scroll story for products/time-taggers/: photons fall, the UTT810 rises into view,
// photons are captured by its SMA inputs (each arrival is time-tagged) and the specs appear.
import { THREE, loadTagger, makeRenderer, makeScene, webglAvailable, reducedMotion } from './tt-3d.js';

const story = document.querySelector('.tt-story');

if (story && !reducedMotion()) {
  init();
} else if (story) {
  story.classList.add('is-static');
}

function init() {
  const sticky = story.querySelector('.tt-story-sticky');
  const photonCanvas = story.querySelector('.tt-story-photons');
  const modelCanvas = story.querySelector('.tt-story-model');
  const steps = Array.from(story.querySelectorAll('.tt-story-step'));
  const dots = Array.from(story.querySelectorAll('.tt-story-progress i'));
  const log = story.querySelector('.tt-event-log');
  const ctx = photonCanvas.getContext('2d');
  const has3d = webglAvailable();
  if (!has3d) story.dataset['3d'] = 'off';

  let W = 0, H = 0, dpr = 1, progress = 0, visible = false, last = performance.now();
  let renderer, scene, camera, pivot, model, connectors = [];
  const screenTargets = [];
  const photons = [];
  const rings = [];
  let lastLog = 0;
  let tagClock = 846216250680796; // ps, continues the demo capture's timeline

  function resize() {
    const r = sticky.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    photonCanvas.width = W * dpr;
    photonCanvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (renderer) {
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
    }
    const header = document.querySelector('.site-header');
    if (header) {
      document.documentElement.style.setProperty('--tt-header', header.offsetHeight + 'px');
    }
  }

  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const seg = (p, a, b) => ease((p - a) / (b - a));
  const narrow = () => W < 760;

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
      connectors = pickInputs(m.connectors);
      const span = Math.max(m.size.x, m.size.z);
      camera.position.set(0, span * 2.5, span * 2.15);
      camera.lookAt(0, 0, 0);
      resize();
    }).catch(() => { story.dataset['3d'] = 'off'; });
  }

  // UTT810 panel: a row of four inputs across one end plus the long-side row of four
  // next to it; the opposite long-side row is GPIO.
  function pickInputs(all) {
    const key = (v) => Math.round(v * 1000);
    const byZ = new Map();
    all.forEach((c) => { const k = key(c.z); byZ.set(k, (byZ.get(k) || []).concat([c])); });
    const ends = Array.from(byZ.values()).filter((g) => g.length >= 3);
    if (!ends.length) return all.slice(0, 8);
    const end = ends.sort((a, b) => Math.abs(b[0].z) - Math.abs(a[0].z))[0];
    const rest = all.filter((c) => end.indexOf(c) === -1);
    const side = rest.filter((c) => c.x > 0).length >= 4 ? rest.filter((c) => c.x > 0) : rest.filter((c) => c.x <= 0);
    return end.concat(side).slice(0, 8);
  }

  function placeModel(p) {
    if (!model) return;
    const rise = seg(p, 0.16, 0.42);
    const settle = seg(p, 0.7, 0.9);
    const span = Math.max(model.size.x, model.size.z);
    const wobble = Math.sin(performance.now() / 3200) * 0.035;
    pivot.position.set(0, (rise - 1) * span * 1.4, 0);
    pivot.rotation.set((1 - rise) * 0.55, Math.PI / 2 + (1 - rise) * 0.7 - settle * 0.3 + wobble, 0);
    pivot.scale.setScalar(narrow() ? 0.62 : 1);
    if (narrow()) camera.setViewOffset(W, H, 0, -H * 0.26, W, H);
    else camera.setViewOffset(W, H, -W * 0.2, H * 0.02, W, H);
    pivot.updateMatrixWorld(true);
    screenTargets.length = 0;
    const v = new THREE.Vector3();
    connectors.forEach((c) => {
      v.copy(c).applyMatrix4(pivot.matrixWorld).project(camera);
      screenTargets.push({ x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H });
    });
  }

  // ---- Photons ----
  function spawn(converge) {
    const x0 = Math.random() * W;
    if (converge && screenTargets.length) {
      const ti = Math.floor(Math.random() * screenTargets.length);
      photons.push({ kind: 'in', x0, y0: -30, ti, t: 0, speed: 0.55 + Math.random() * 0.35, cx: x0 + (Math.random() - 0.5) * 120 });
    } else {
      photons.push({ kind: 'rain', x: x0, y: -40 - Math.random() * 200, v: 520 + Math.random() * 520, len: 50 + Math.random() * 90 });
    }
  }

  function arrive(ti) {
    const t = screenTargets[ti];
    if (!t) return;
    rings.push({ x: t.x, y: t.y, r: 3, a: 1 });
    tagClock += 12000000 + Math.floor(Math.random() * 480000000);
    const now = performance.now();
    if (log && now - lastLog > 260) {
      lastLog = now;
      const row = document.createElement('li');
      row.innerHTML = '<span>Input ' + (ti + 1) + '</span><b>' + tagClock.toLocaleString('en-US').replace(/,/g, ' ') + ' ps</b>';
      log.prepend(row);
      while (log.children.length > 5) log.lastChild.remove();
    }
  }

  function drawStreak(x1, y1, x2, y2, alpha) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, 'rgba(11,111,130,0)');
    g.addColorStop(1, 'rgba(11,111,130,' + alpha + ')');
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(47,169,189,' + Math.min(1, alpha + 0.2) + ')';
    ctx.beginPath();
    ctx.arc(x2, y2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function quad(p, t) {
    const tgt = screenTargets[p.ti] || { x: p.x0, y: H };
    const u = 1 - t;
    return {
      x: u * u * p.x0 + 2 * u * t * p.cx + t * t * tgt.x,
      y: u * u * p.y0 + 2 * u * t * (tgt.y * 0.25) + t * t * tgt.y,
    };
  }

  function tick(now) {
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    placeModel(progress);
    if (renderer && model) renderer.render(scene, camera);

    ctx.clearRect(0, 0, W, H);
    const rainRate = 70 * (1 - seg(progress, 0.3, 0.5));
    const convergeRate = model ? 16 * seg(progress, 0.4, 0.5) : 0;
    if (Math.random() < rainRate * dt) spawn(false);
    if (Math.random() < rainRate * dt) spawn(false);
    if (screenTargets.length && Math.random() < convergeRate * dt) spawn(true);

    for (let i = photons.length - 1; i >= 0; i--) {
      const p = photons[i];
      if (p.kind === 'rain') {
        p.y += p.v * dt;
        drawStreak(p.x, p.y - p.len, p.x, p.y, 0.55);
        if (p.y - p.len > H) photons.splice(i, 1);
      } else {
        p.t += p.speed * dt;
        const a = quad(p, Math.max(0, p.t - 0.08));
        const b = quad(p, Math.min(1, p.t));
        drawStreak(a.x, a.y, b.x, b.y, 0.9);
        if (p.t >= 1) {
          arrive(p.ti);
          photons.splice(i, 1);
        }
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.r += 34 * dt;
      r.a -= 1.05 * dt;
      if (r.a <= 0) { rings.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(11,111,130,' + r.a + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      const glow = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 14);
      glow.addColorStop(0, 'rgba(47,169,189,' + (r.a * 0.85) + ')');
      glow.addColorStop(1, 'rgba(47,169,189,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }

  // ---- Scroll ----
  function onScroll() {
    const r = story.getBoundingClientRect();
    const total = story.offsetHeight - sticky.offsetHeight;
    progress = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
    const stepIndex = progress < 0.18 ? 0 : progress < 0.44 ? 1 : progress < 0.7 ? 2 : 3;
    steps.forEach((s, i) => s.classList.toggle('is-active', i === stepIndex));
    dots.forEach((d, i) => d.classList.toggle('is-on', i <= stepIndex));
    story.classList.toggle('show-specs', progress >= 0.7);
    story.classList.toggle('show-log', progress >= 0.44 && progress < 0.7);
    story.classList.toggle('is-scrolled', progress > 0.02);
  }

  new IntersectionObserver((entries) => {
    const was = visible;
    visible = entries[0].isIntersecting;
    if (visible && !was) {
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }).observe(story);

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { resize(); onScroll(); });
  resize();
  onScroll();
}
