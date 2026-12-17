// Nexatom MCP, screen one: the agent at work.
// A big prompt field types the request and presses Enter; the words fly into the
// agent window's chat as the user's message while the field dissolves into its composer. The agent thinks, calls the MCP tools and writes
// the MATLAB script on the left; the view zooms onto Run, the agent clicks it,
// zooms back out and the code area turns into the live plot (DEFS.g2live in
// tt-charts.js, held with .is-held until Run). The markup is the finished state,
// so without JS or with reduced motion the window simply shows the result.
(function () {
  'use strict';

  var root = document.querySelector('[data-agent]');
  if (!root) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window) || !root.animate) return;

  var $ = function (sel) { return root.querySelector(sel); };
  var hero = $('.tt-agent-hero');
  var heroText = $('.tt-agent-hero-text');
  var cam = $('.tt-agent-cam');
  var input = $('.tt-agent-input');
  var log = $('.tt-agent-log');
  var user = $('[data-agent-step="user"]');
  var think = $('.tt-agent-think');
  var thinkText = think.querySelector('p');
  var thinkLabel = $('[data-agent-think-label]');
  var tools = Array.prototype.slice.call(root.querySelectorAll('.tt-agent-tool'));
  var reply = $('[data-agent-step="reply"]');
  var code = $('.tt-agent-code code');
  var run = $('[data-agent-run]');
  var tabCode = $('[data-agent-tab="code"]');
  var tabFig = $('[data-agent-tab="fig"]');
  var canvas = $('.tt-agent-fig canvas');
  var cursor = $('.tt-agent-cursor');
  var status = $('[data-agent-status]');
  var section = root.closest('section') || document;
  var track = Array.prototype.slice.call(section.querySelectorAll('.tt-agent-track li'));
  var replay = section.querySelector('[data-agent-replay]');

  var PROMPT = user.textContent.trim();
  var THOUGHT = thinkText.textContent.trim();
  var CARET = '<i class="tt-caret" aria-hidden="true"></i>';

  // The script as tokens, read from the static markup: one array of [class, text] per line.
  var lines = Array.prototype.map.call(code.querySelectorAll('.ln'), function (ln) {
    return Array.prototype.map.call(ln.childNodes, function (n) {
      return [n.nodeType === 1 ? n.className : '', n.textContent];
    });
  });
  var codeLength = lines.reduce(function (sum, l) {
    return sum + 1 + l.reduce(function (s, t) { return s + t[1].length; }, 0);
  }, 0);

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderCode(n) {
    var left = n, html = '';
    for (var i = 0; i < lines.length && left > 0; i++) {
      var line = '';
      left -= 1; // each line costs one step, so the caret pauses at line starts
      for (var j = 0; j < lines[i].length && left > 0; j++) {
        var tok = lines[i][j], part = tok[1].slice(0, left);
        left -= part.length;
        line += tok[0] ? '<span class="' + tok[0] + '">' + esc(part) + '</span>' : esc(part);
      }
      var last = left <= 0 || i === lines.length - 1;
      html += '<span class="ln">' + line + (last && n < codeLength ? CARET : '') + '</span>';
    }
    code.innerHTML = html;
  }

  // ---------- Clock: time only runs while the stage is on screen ----------

  var visible = false, token = 0, CANCEL = {};

  function sleep(ms, tk) {
    return new Promise(function (resolve, reject) {
      var left = ms, last = performance.now();
      (function tick() {
        if (tk !== token) { reject(CANCEL); return; }
        var now = performance.now();
        if (visible && !document.hidden) left -= now - last;
        last = now;
        if (left <= 0) { resolve(); return; }
        setTimeout(tick, visible ? Math.min(left, 60) : 200);
      })();
    });
  }

  // ---------- Geometry ----------

  // Position inside the stage, ignoring transforms (the window is scaled during the intro).
  function place(el) {
    var x = 0, y = 0, node = el;
    while (node && node !== root) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }
    return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
  }

  function scrollLog() {
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }

  function setTrack(i) {
    track.forEach(function (li, k) { li.classList.toggle('is-on', k <= i); });
  }

  function setStatus(text, busy) {
    status.textContent = text;
    root.classList.toggle('is-busy', !!busy);
  }

  function moveCursor(x, y, jump) {
    if (jump) cursor.style.transition = 'none';
    cursor.style.transform = 'translate(' + (x - 5) + 'px,' + (y - 3) + 'px)';
    if (jump) { void cursor.offsetWidth; cursor.style.transition = ''; }
  }

  function zoomTo(el, k) {
    var b = place(el);
    var W = root.clientWidth, H = root.clientHeight;
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var tx = Math.min(0, Math.max(W - k * W, W * 0.5 - k * cx));
    var ty = Math.min(0, Math.max(H - k * H, H * 0.45 - k * cy));
    cam.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + k + ')';
  }

  // ---------- Reset to the empty prompt ----------

  function reset() {
    root.classList.remove('is-win', 'is-docked', 'is-fig', 'is-ran', 'is-end', 'is-busy', 'is-thinking', 'is-zoom');
    hero.classList.remove('is-ready', 'is-press', 'is-morph');
    hero.getAnimations().forEach(function (a) { a.cancel(); });
    hero.removeAttribute('style');
    heroText.removeAttribute('style');
    user.removeAttribute('style');
    root.querySelectorAll('.tt-agent-ghost').forEach(function (g) { g.remove(); });
    heroText.innerHTML = '<span class="tt-agent-ph">Describe an experiment&hellip;</span>';
    root.querySelectorAll('[data-agent-step]').forEach(function (el) {
      el.classList.remove('is-in', 'is-run', 'is-done', 'is-open');
    });
    tools.forEach(function (t) {
      var bar = t.querySelector('.tt-agent-tool-bar i');
      if (bar) { bar.getAnimations().forEach(function (a) { a.cancel(); }); bar.style.transform = 'scaleX(0)'; }
    });
    thinkText.textContent = '';
    thinkLabel.textContent = 'Thinking';
    code.innerHTML = '';
    run.classList.remove('is-hot', 'is-press');
    tabCode.classList.add('is-on');
    tabFig.classList.remove('is-on');
    canvas.classList.add('is-held');
    cam.style.transform = '';
    cursor.classList.remove('is-on');
    setTrack(-1);
    setStatus('Idle', false);
    log.scrollTop = 0;
  }

  // ---------- The run ----------

  async function play(tk) {
    var wait = function (ms) { return sleep(ms, tk); };
    reset();
    await wait(700);

    // 1. The prompt types into the big field, then Enter.
    setTrack(0);
    for (var i = 1; i <= PROMPT.length; i++) {
      heroText.innerHTML = esc(PROMPT.slice(0, i)) + CARET;
      var ch = PROMPT.charAt(i - 1);
      await wait(ch === ' ' ? 34 : ch === ',' || ch === '.' ? 160 : 24 + Math.random() * 22);
    }
    hero.classList.add('is-ready');
    await wait(650);
    hero.classList.add('is-press');
    await wait(220);
    hero.classList.remove('is-press');
    setStatus('Working', true);

    // 2. Send: the typed words lift out of the field and fly into the chat as the user's
    //    message; the field itself fades away and the window's composer settles in below.
    var stage = root.getBoundingClientRect();
    heroText.innerHTML = esc(PROMPT);
    var src = heroText.getBoundingClientRect();
    root.classList.add('is-win');
    user.style.animation = 'none';
    user.style.opacity = '0';
    user.classList.add('is-in');
    var dst = place(user);
    var ghost = heroText.cloneNode(true);
    ghost.className = 'tt-agent-hero-text tt-agent-ghost';
    ghost.style.left = (src.left - stage.left) + 'px';
    ghost.style.top = (src.top - stage.top) + 'px';
    ghost.style.width = src.width + 'px';
    root.appendChild(ghost);
    heroText.style.visibility = 'hidden';
    // Land on the bubble's text box (inside its 10px x 14px padding and 1px border).
    var k = (dst.w - 30) / src.width;
    var dx = dst.x + 15 - (src.left - stage.left), dy = dst.y + 11 - (src.top - stage.top);
    ghost.animate([
      { transform: 'none', opacity: 1 },
      { opacity: 1, offset: 0.62 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')', opacity: 0 }
    ], { duration: 900, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' });
    hero.classList.add('is-morph');
    hero.animate([
      { opacity: 1, transform: 'translate(-50%, -50%)', filter: 'blur(0)' },
      { opacity: 0, transform: 'translate(-50%, calc(-50% + 28px)) scale(0.97)', filter: 'blur(6px)' }
    ], { duration: 520, easing: 'ease-in', fill: 'forwards' });
    await wait(540);
    root.classList.add('is-docked');
    user.style.transition = 'opacity 0.35s ease';
    user.style.opacity = '';
    await wait(380);
    ghost.remove();
    await wait(600);

    // 3. Thinking.
    setTrack(1);
    setStatus('Thinking', true);
    root.classList.add('is-thinking');
    think.classList.add('is-in', 'is-open');
    scrollLog();
    for (var k = 1; k <= THOUGHT.length; k += 2) {
      thinkText.textContent = THOUGHT.slice(0, k);
      await wait(16);
    }
    thinkText.textContent = THOUGHT;
    await wait(900);
    root.classList.remove('is-thinking');
    thinkLabel.textContent = 'Thought for 2 s';
    think.classList.remove('is-open');

    // 4. MCP tool calls.
    setTrack(2);
    setStatus('Calling tools', true);
    async function call(tool, ms, extra) {
      tool.classList.add('is-in', 'is-run');
      scrollLog();
      if (extra) await extra();
      else await wait(ms);
      tool.classList.remove('is-run');
      tool.classList.add('is-done');
      scrollLog();
      await wait(260);
    }
    await call(tools[0], 1000);
    await call(tools[1], 1100);
    await call(tools[2], 0, async function () {
      var bar = tools[2].querySelector('.tt-agent-tool-bar i');
      bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 2000, easing: 'cubic-bezier(0.3, 0, 0.4, 1)', fill: 'forwards' });
      await wait(2100);
    });

    // 5. The agent writes the script on the left.
    setTrack(3);
    setStatus('Writing code', true);
    await call(tools[3], 0, async function () {
      await wait(250);
      for (var n = 1; n <= codeLength; n += 2) {
        renderCode(n);
        await wait(14);
      }
      renderCode(codeLength);
      await wait(300);
    });

    // 6. Zoom onto Run; the agent clicks it; zoom back out.
    setTrack(4);
    setStatus('Running', true);
    tools[4].classList.add('is-in', 'is-run');
    scrollLog();
    var pane = place(root.querySelector('.tt-agent-pane'));
    moveCursor(pane.x + pane.w * 0.55, pane.y + pane.h * 0.62, true);
    cursor.classList.add('is-on');
    await wait(120);
    var narrow = root.clientWidth < 700;
    root.classList.add('is-zoom');
    zoomTo(run, narrow ? 1.7 : 2.1);
    var r = place(run);
    moveCursor(r.x + r.w * 0.58, r.y + r.h * 0.6);
    await wait(1150);
    run.classList.add('is-hot');
    await wait(380);
    run.classList.add('is-press');
    await wait(180);
    run.classList.remove('is-press');
    await wait(520);
    cam.style.transform = '';
    cursor.classList.remove('is-on');
    run.classList.remove('is-hot');
    await wait(500);
    setTimeout(function () { root.classList.remove('is-zoom'); }, 520);

    // 7. The code area turns into the plot.
    setTrack(5);
    root.classList.add('is-fig', 'is-ran');
    tabCode.classList.remove('is-on');
    tabFig.classList.add('is-on');
    canvas.classList.remove('is-held');
    await wait(1900);
    tools[4].classList.remove('is-run');
    tools[4].classList.add('is-done');
    reply.classList.add('is-in');
    scrollLog();
    setStatus('Done', false);
    root.classList.add('is-end');

    // Hold the result, then go again.
    await wait(14000);
    start();
  }

  function start() {
    token += 1;
    play(token).catch(function (e) { if (e !== CANCEL) throw e; });
  }

  // ---------- Wiring ----------

  root.classList.add('is-live');
  reset();

  var begun = false;
  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
    if (visible && !begun) { begun = true; start(); }
  }, { threshold: 0.45 }).observe(root);

  if (replay) replay.addEventListener('click', start);
}());
