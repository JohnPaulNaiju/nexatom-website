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

  // Section rail: a slim bar on the right with an icon per section. The line fills as the
  // page is read, the current section lights up, and hovering shows the section names.
  var RAIL_ICONS = {
    intro: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    models: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="16" rx="1.5"/><rect x="16" y="4" width="5" height="16" rx="1.5"/>',
    compare: '<path d="M2 20h20M5 20v-9M10.5 20V5M16 20v-6M21 20v-3"/>',
    connectors: '<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8.5"/><path d="M12 1v2.5M12 20.5V23"/>',
    hardware: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    gui: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4M6 13l3-4 3 3 3-5 3 4"/>',
    mcp: '<path d="M4 4.5h16v11H9.5L4 20z"/><path d="M12 7.5v5M9.5 10h5"/>',
    'mcp-agent': '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M7.5 6h9M6.3 8.2l4.4 7.6M17.7 8.2l-4.4 7.6"/>',
    experiments: '<path d="M9 3h6M10 3v6l-5.4 9.4A1.8 1.8 0 0 0 6.2 21h11.6a1.8 1.8 0 0 0 1.6-2.6L14 9V3M7.4 15h9.2"/>',
    export: '<path d="M12 3v12M7 10l5 5 5-5M4 17v3h16v-3"/>',
    api: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    applications: '<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
    specifications: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>',
    performance: '<path d="M3 20h18M4 20c3 0 4-2 5.5-8S11 4 12 4s1.5 2 2.5 8 2.5 8 5.5 8"/>',
    'overview-video': '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/>',
    'get-started': '<path d="M5 12h14M13 6l6 6-6 6"/>'
  };
  var RAIL_NAMES = { models: 'Models', 'mcp-agent': 'MCP agent', 'overview-video': 'Video' };
  var main = document.querySelector('main.tt-main');
  var railSecs = main ? Array.prototype.filter.call(main.children, function (el) { return el.tagName === 'SECTION'; }) : [];
  if (railSecs.length > 2) {
    if (!railSecs[0].id) railSecs[0].id = 'intro';
    var rail = document.createElement('nav');
    rail.className = 'tt-rail';
    rail.setAttribute('aria-label', 'Page sections');
    var html = '<ol><li class="tt-rail-track" aria-hidden="true"><i></i></li>';
    railSecs.forEach(function (sec, i) {
      var kicker = sec.querySelector('.tt-kicker');
      var label = i === 0 ? 'Intro' : (RAIL_NAMES[sec.id] || (kicker ? kicker.textContent.trim() : sec.id));
      var icon = RAIL_ICONS[i === 0 ? 'intro' : sec.id] || RAIL_ICONS.intro;
      html += '<li><a href="#' + sec.id + '"><span class="tt-rail-label">' + label + '</span>' +
        '<span class="tt-rail-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
        icon + '</svg></span></a></li>';
    });
    html += '</ol><span class="tt-rail-pct" aria-hidden="true">0%</span>';
    rail.innerHTML = html;
    document.body.appendChild(rail);
    var railLinks = rail.querySelectorAll('a');
    var railFill = rail.querySelector('.tt-rail-track i');
    var railPct = rail.querySelector('.tt-rail-pct');
    var tops = [], railIdx = -1, railQueued = false;
    var trusted = document.querySelector('.tt-trusted');
    // The pinned Trusted by column steps aside once the footer comes into view.
    var footer = document.querySelector('.site-footer');
    if (trusted && footer && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        trusted.classList.toggle('is-away', entries[0].isIntersecting);
      }, { rootMargin: '0px 0px -12% 0px' }).observe(footer);
    }
    var measureRail = function () {
      tops = railSecs.map(function (sec) { return sec.getBoundingClientRect().top + window.scrollY; });
      drawRail();
    };
    var drawRail = function () {
      railQueued = false;
      var y = window.scrollY + window.innerHeight * 0.35;
      var idx = 0;
      for (var i = 0; i < tops.length; i++) if (tops[i] <= y) idx = i;
      var next = idx + 1 < tops.length ? tops[idx + 1] : document.documentElement.scrollHeight;
      var frac = Math.max(0, Math.min(1, (y - tops[idx]) / Math.max(1, next - tops[idx])));
      var reach = idx + 1 < tops.length ? (idx + frac) / (tops.length - 1) : 1;
      railFill.style.transform = 'scaleY(' + reach.toFixed(4) + ')';
      var max = document.documentElement.scrollHeight - window.innerHeight;
      railPct.textContent = Math.round(max > 0 ? Math.min(1, window.scrollY / max) * 100 : 0) + '%';
      if (idx === railIdx) return;
      railIdx = idx;
      railLinks.forEach(function (a, i) {
        a.classList.toggle('is-past', i < idx);
        a.classList.toggle('is-on', i === idx);
        if (i === idx) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
      });
      rail.classList.toggle('is-dark', railSecs[idx].classList.contains('tt-dark'));
      if (trusted) trusted.classList.toggle('is-dark', railSecs[idx].classList.contains('tt-dark'));
    };
    window.addEventListener('scroll', function () {
      if (!railQueued) { railQueued = true; requestAnimationFrame(drawRail); }
    }, { passive: true });
    window.addEventListener('resize', measureRail);
    window.addEventListener('load', measureRail);
    if ('ResizeObserver' in window) new ResizeObserver(measureRail).observe(main);
    measureRail();
  }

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

  // Card light lives in site.js.

  // Light pulses along each section's lines (transform-only, see time-taggers.css).
  document.querySelectorAll('.tt-section').forEach(function (sec) {
    var p = document.createElement('span');
    p.className = 'tt-pulses';
    p.setAttribute('aria-hidden', 'true');
    p.innerHTML = sec.classList.contains('tt-dark') ? '<i></i><i></i><i></i>' : '<i></i>';
    sec.appendChild(p);
  });

  // Section pulses pause while off screen.
  if ('IntersectionObserver' in window) {
    var idle = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-offscreen', !e.isIntersecting); });
    }, { rootMargin: '80px' });
    document.querySelectorAll('.tt-pulses').forEach(function (el) {
      el.classList.add('is-offscreen');
      idle.observe(el);
    });
  }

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
