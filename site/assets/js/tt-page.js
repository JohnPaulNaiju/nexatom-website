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
    var stickTop = 0, total = 1, active = false, mode = '', pending = 0;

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
      track.classList.toggle('is-scrolling', m === 'scroll');
      track.classList.toggle('is-stacked', m === 'stacked');
      set.ttSelect(m === 'stacked' ? tabs[0] : selected(), false, true);
    }

    var counter = track.querySelector('[data-track-count]');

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

    function update() {
      if (!active) return;
      var scrolled = stickTop - track.getBoundingClientRect().top;
      var f = Math.min(0.9999, Math.max(0, scrolled / total));
      var idx = Math.floor(f * n);
      set.ttSelect(tabs[idx]);
      tabs[idx].style.setProperty('--p', (f * n - idx).toFixed(3));
      track.style.setProperty('--tp', f.toFixed(3));
      if (counter) counter.textContent = (idx < 9 ? '0' : '') + (idx + 1);
    }

    set.ttScrollTo = function (i) {
      if (!active || i < 0) return false;
      var y = window.scrollY + track.getBoundingClientRect().top - stickTop + ((i + 0.5) / n) * total;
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
