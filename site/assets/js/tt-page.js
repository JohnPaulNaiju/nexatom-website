// Interactions shared by the time tagger pages. Everything here is progressive:
// without JavaScript all panels, the first tab of each set and every experiment stay visible.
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

  // Muted loops play only while on screen
  function watchVideo(video) {
    if (!('IntersectionObserver' in window) || still) return;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !e.target.closest('[hidden]')) {
          e.target.play().catch(function () {});
        } else {
          e.target.pause();
        }
      });
    }, { threshold: 0.35 }).observe(video);
  }
  document.querySelectorAll('video[data-loop]').forEach(watchVideo);

  // Tab sets: [data-tabs] containing [role=tab] buttons with aria-controls
  document.querySelectorAll('[data-tabs]').forEach(function (set) {
    var tabs = Array.prototype.slice.call(set.querySelectorAll('[role="tab"]'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (!panel) return;
        panel.hidden = !on;
        var v = panel.querySelector('video');
        if (v) {
          if (on && !still) { v.currentTime = 0; v.play().catch(function () {}); } else { v.pause(); }
        }
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); select(next, true); }
      });
    });
    var initial = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    if (initial) select(initial);
  });

  // Experiment filters
  document.querySelectorAll('[data-filter-group]').forEach(function (group) {
    var target = document.getElementById(group.getAttribute('data-filter-group'));
    if (!target) return;
    group.hidden = false;
    var buttons = Array.prototype.slice.call(group.querySelectorAll('button'));
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-filter');
        buttons.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        target.querySelectorAll('[data-tags]').forEach(function (card) {
          card.hidden = f !== 'all' && card.getAttribute('data-tags').split(' ').indexOf(f) === -1;
        });
      });
    });
  });

  // Typed prompt demo
  document.querySelectorAll('[data-typed]').forEach(function (box) {
    var text = box.getAttribute('data-typed');
    var out = box.querySelector('.tt-prompt-text');
    var steps = box.querySelectorAll('.tt-steps li');
    if (still || !('IntersectionObserver' in window)) return;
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
        }
      }, 38);
    }, { threshold: 0.5 }).observe(box);
  });
}());
