// Interactions shared by the time tagger pages. Everything here is progressive:
// without JavaScript the first panel of each tab set stays visible.
(function () {
  var root = document.documentElement;
  root.classList.add('tt-js');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Reveal on scroll
  var reveals = document.querySelectorAll('.tt-reveal');
  if ('IntersectionObserver' in window && !still) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('is-visible');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  }

  // Reading progress: a thin line under the header
  var bar = document.createElement('div');
  bar.className = 'tt-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  var barQueued = false;
  function drawBar() {
    barQueued = false;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0).toFixed(4) + ')';
  }
  window.addEventListener('scroll', function () {
    if (!barQueued) { barQueued = true; requestAnimationFrame(drawBar); }
  }, { passive: true });
  drawBar();

  // Muted loops play only while on screen
  function watchVideo(video) {
    if (!('IntersectionObserver' in window) || still) return;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !e.target.closest('[hidden], .is-off')) {
          e.target.play().catch(function () {});
        } else {
          e.target.pause();
        }
      });
    }, { threshold: 0.35 }).observe(video);
  }
  document.querySelectorAll('video[data-loop]').forEach(watchVideo);

  // Tab sets: [data-tabs] containing [role=tab] buttons with aria-controls.
  // Inside a .tt-scrolltrack the selected tab follows the scroll position instead.
  document.querySelectorAll('[data-tabs]').forEach(function (set) {
    var tabs = Array.prototype.slice.call(set.querySelectorAll('[role="tab"]'));
    var current = null;
    function panelOf(t) { return document.getElementById(t.getAttribute('aria-controls')); }
    function select(tab, focus, force) {
      if (tab === current && !force) return;
      current = tab;
      var scrolling = set.closest('.tt-scrolltrack.is-scrolling');
      var stacked = set.closest('.tt-scrolltrack.is-stacked');
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        if (!on) t.style.removeProperty('--p');
        var panel = panelOf(t);
        if (!panel) return;
        if (scrolling || stacked) {
          panel.hidden = false;
          panel.classList.toggle('is-off', !on && !stacked);
        } else {
          panel.hidden = !on;
          panel.classList.remove('is-off');
        }
        var v = panel.querySelector('video');
        if (v && !stacked) {
          if (on && !still) { v.currentTime = 0; v.play().catch(function () {}); } else { v.pause(); }
        }
      });
      if (focus) tab.focus();
    }
    set.ttSelect = select;
    set.ttTabs = tabs;
    function go(tab, focus) {
      if (set.ttScrollTo && set.ttScrollTo(tabs.indexOf(tab))) { if (focus) tab.focus(); return; }
      select(tab, focus);
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { go(tab); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); go(next, true); }
      });
    });
    var initial = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    if (initial) select(initial, false, true);
  });

  // Scroll-driven tab sets: the panel stays pinned while scrolling steps through the tabs.
  // If the pinned panel would not fit the screen, every panel is shown one after another.
  document.querySelectorAll('.tt-scrolltrack').forEach(function (track) {
    var stick = track.querySelector('.tt-scrolltrack-sticky');
    var set = track.querySelector('[data-tabs]');
    if (!stick || !set || !set.ttTabs) return;
    var tabs = set.ttTabs, n = tabs.length;
    var stickTop = 0, total = 1, active = false, mode = '', pending = 0, scrollIdx = -1;

    function headerHeight() {
      var h = document.querySelector('.site-header');
      return h ? h.getBoundingClientRect().height : 0;
    }

    function selected() {
      return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    }

    function setMode(m) {
      if (m === mode) return;
      mode = m;
      scrollIdx = -1;
      track.classList.toggle('is-scrolling', m === 'scroll');
      track.classList.toggle('is-stacked', m === 'stacked');
      set.ttSelect(m === 'stacked' ? tabs[0] : selected(), false, true);
    }

    var counter = track.querySelector('[data-track-count]');
    var metric = track.querySelector('[data-track-metric]');
    var metricLabel = track.querySelector('[data-track-metric-label]');
    var segs = Array.prototype.slice.call(track.querySelectorAll('.tt-exp-segs i'));
    var dwell = (parseFloat(track.getAttribute('data-dwell')) || 4) * 1000;
    var shown = 0, elapsed = 0, last = 0, raf = 0, lockUntil = 0;

    // The pinned panel is a stage that fills the screen under the header; its media
    // scales to the stage height. Narrow or short screens show the panels stacked.
    function layout() {
      pending = 0;
      var vh = window.innerHeight, hh = headerHeight();
      var gap = vh > 820 ? 24 : 14;
      var stage = vh - hh - gap * 2;
      active = window.innerWidth > 860 && stage >= 500;
      if (!active) {
        setMode('stacked');
        stick.style.top = '';
        stick.style.height = '';
        track.style.height = '';
        return;
      }
      setMode('scroll');
      var step = Math.max(vh * 0.5, 320);
      stickTop = hh + gap;
      stick.style.top = stickTop + 'px';
      stick.style.height = stage + 'px';
      track.style.height = (stage + n * step) + 'px';
      total = n * step;
      update();
    }

    // Each tab holds for `dwell` while the stage is pinned, then the next one follows.
    // Scrolling into another tab's stretch of the track jumps straight to that tab.
    function show(i) {
      shown = i;
      elapsed = 0;
      set.ttSelect(tabs[i]);
      if (counter) counter.textContent = (i < 9 ? '0' : '') + (i + 1);
      var panel = document.getElementById(tabs[i].getAttribute('aria-controls'));
      if (panel && metric) metric.textContent = panel.getAttribute('data-metric') || '';
      if (panel && metricLabel) metricLabel.textContent = panel.getAttribute('data-metric-label') || '';
      paint();
    }

    function paint() {
      var f = still ? 1 : Math.min(1, elapsed / dwell);
      tabs[shown].style.setProperty('--p', f.toFixed(3));
      track.style.setProperty('--tp', ((shown + f) / n).toFixed(3));
      segs.forEach(function (s, k) {
        s.style.setProperty('--f', k < shown ? 1 : k === shown ? f.toFixed(3) : 0);
      });
    }

    function pinned() {
      var r = track.getBoundingClientRect();
      return r.top <= stickTop + 2 && r.bottom >= stickTop + stick.offsetHeight - 2;
    }

    // Runs while the track is on screen; time only counts while the stage is pinned.
    var onScreen = false;
    var asked = 0;
    function tick(now) {
      raf = 0;
      if (!active || !onScreen || still) { last = 0; return; }
      var dt = last ? Math.min(100, now - last) : 0;
      last = now;
      if (pinned()) {
        elapsed += dt;
        if (elapsed >= dwell) show((shown + 1) % n); else paint();
      }
      asked = Date.now();
      raf = requestAnimationFrame(tick);
    }

    function wake() {
      // A frame requested while the page was still loading can be dropped; ask again.
      if (raf && Date.now() - asked > 500) { cancelAnimationFrame(raf); raf = 0; }
      if (!raf && active && onScreen && !still) {
        last = 0;
        asked = Date.now();
        raf = requestAnimationFrame(tick);
      }
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting;
        wake();
      }).observe(track);
    }

    function update() {
      if (!active) return;
      var scrolled = stickTop - track.getBoundingClientRect().top;
      var f = Math.min(0.9999, Math.max(0, scrolled / total));
      var idx = Math.floor(f * n);
      if (idx !== scrollIdx) {
        scrollIdx = idx;
        if (Date.now() > lockUntil) show(idx);
      }
      if (pinned()) onScreen = true;
      wake();
    }

    set.ttScrollTo = function (i) {
      if (!active || i < 0) return false;
      var y = window.scrollY + track.getBoundingClientRect().top - stickTop + ((i + 0.5) / n) * total;
      lockUntil = Date.now() + 1000;
      show(i);
      window.scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
      return true;
    };

    window.addEventListener('scroll', update, { passive: true });
    function queue() { if (!pending) pending = requestAnimationFrame(layout); }
    window.addEventListener('resize', queue);
    window.addEventListener('load', queue);
    stick.querySelectorAll('img, video').forEach(function (m) {
      m.addEventListener(m.tagName === 'IMG' ? 'load' : 'loadedmetadata', queue);
    });
    layout();
  });

  // Card light: a moving line that glows where it is (.tt-beam) and a glow that follows
  // the cursor (.tt-glow). Gold is the photon gold from the story, used on hardware;
  // green is used on software and data. 'hover' shows the line only on hover.
  var FX = [
    ['.tt-model-card', 'gold', 'hover glow'],
    ['.tt-bento .tt-photo', 'gold', 'hover'],
    ['.tt-metric', 'gold', 'hover glow'],
    ['.tt-cta, .tt-panel-diagram', 'gold', 'line'],
    ['.tt-format, .tt-export-grid figure, .tt-file', 'green', 'hover glow'],
    ['.tt-mcp-caps li', 'green', 'hover glow'],
    ['.tt-app', 'green', 'hover glow']
  ];
  FX.forEach(function (fx) {
    document.querySelectorAll(fx[0]).forEach(function (el) {
      if (fx[1] === 'gold') el.classList.add('tt-fx-gold');
      if (/hover|line/.test(fx[2])) el.classList.add('tt-beam');
      if (/hover/.test(fx[2])) el.classList.add('tt-beam-hover');
      if (/glow/.test(fx[2])) el.classList.add('tt-glow');
    });
  });
  document.querySelectorAll('.tt-beam').forEach(function (el) {
    var t = document.createElement('span');
    t.className = 'tt-trace';
    t.setAttribute('aria-hidden', 'true');
    t.appendChild(document.createElement('i'));
    el.appendChild(t);
  });
  document.querySelectorAll('.tt-glow').forEach(function (el) {
    var s = document.createElement('span');
    s.className = 'tt-spot';
    s.setAttribute('aria-hidden', 'true');
    el.insertBefore(s, el.firstChild);
  });
  // Light pulses along each section's lines (transform-only, see time-taggers.css).
  document.querySelectorAll('.tt-section').forEach(function (sec) {
    var p = document.createElement('span');
    p.className = 'tt-pulses';
    p.setAttribute('aria-hidden', 'true');
    p.innerHTML = sec.classList.contains('tt-dark') ? '<i></i><i></i><i></i>' : '<i></i>';
    sec.appendChild(p);
  });

  // Endless animations pause while their element is off screen.
  if ('IntersectionObserver' in window) {
    var idle = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-offscreen', !e.isIntersecting); });
    }, { rootMargin: '80px' });
    document.querySelectorAll('.tt-beam, .tt-pulses').forEach(function (el) {
      el.classList.add('is-offscreen');
      idle.observe(el);
    });
  }

  var spotEl = null, spotX = 0, spotY = 0, spotQueued = false;
  document.addEventListener('pointermove', function (e) {
    spotEl = e.target.closest ? e.target.closest('.tt-glow') : null;
    if (!spotEl) return;
    spotX = e.clientX;
    spotY = e.clientY;
    if (spotQueued) return;
    spotQueued = true;
    requestAnimationFrame(function () {
      spotQueued = false;
      if (!spotEl) return;
      var r = spotEl.getBoundingClientRect();
      spotEl.style.setProperty('--mx', Math.round(spotX - r.left) + 'px');
      spotEl.style.setProperty('--my', Math.round(spotY - r.top) + 'px');
    });
  }, { passive: true });

  // Typed prompt demo
  document.querySelectorAll('[data-typed]').forEach(function (box) {
    var text = box.getAttribute('data-typed');
    var out = box.querySelector('.tt-prompt-text');
    var steps = box.querySelectorAll('.tt-steps li');
    if (still || !('IntersectionObserver' in window)) {
      box.classList.add('is-done');
      return;
    }
    out.innerHTML = '<span></span><i class="tt-caret" aria-hidden="true"></i>';
    var span = out.firstChild;
    steps.forEach(function (s) { s.style.opacity = '0.25'; });
    var started = false;
    new IntersectionObserver(function (entries, obs) {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      obs.disconnect();
      var i = 0;
      var timer = setInterval(function () {
        i += 1;
        span.textContent = text.slice(0, i);
        if (i >= text.length) {
          clearInterval(timer);
          steps.forEach(function (s, k) {
            setTimeout(function () { s.style.transition = 'opacity .4s'; s.style.opacity = '1'; }, 500 + k * 650);
          });
          setTimeout(function () { box.classList.add('is-done'); }, 500 + steps.length * 650);
        }
      }, 38);
    }, { threshold: 0.5 }).observe(box);
  });
}());
