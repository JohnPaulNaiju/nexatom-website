// Shared behaviour for every page: header state and mobile menu, card light effects,
// reveal on scroll for the general pages, and the footer year.
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Header: solid once scrolled, menu toggle on small screens ----------
  var header = document.querySelector('.site-header');
  if (header) {
    var scrolled = false;
    var onScroll = function () {
      var s = window.scrollY > 8;
      if (s !== scrolled) { scrolled = s; header.classList.toggle('is-scrolled', s); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    var toggle = header.querySelector('.nav-toggle');
    var setOpen = function (open) {
      header.classList.toggle('is-open', open);
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    if (toggle) {
      toggle.addEventListener('click', function () { setOpen(!header.classList.contains('is-open')); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && header.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
      });
      document.addEventListener('click', function (e) {
        if (header.classList.contains('is-open') && !header.contains(e.target)) setOpen(false);
      });
      window.addEventListener('resize', function () { if (window.innerWidth > 860) setOpen(false); });
    }
  }

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  // ---------- Card light ----------
  // A moving line that glows where it is (.tt-beam) and a glow that follows the cursor
  // (.tt-glow). Gold is the photon gold, used on hardware; green on software and data.
  // 'hover' shows the line only on hover, 'line' keeps it running.
  var FX = [
    // Time tagger pages
    ['.tt-model-card', 'gold', 'hover glow'],
    ['.tt-bento .tt-photo', 'gold', 'hover'],
    ['.tt-metric', 'gold', 'hover glow'],
    ['.tt-cta, .tt-panel-diagram', 'gold', 'line'],
    ['.tt-format, .tt-export-grid figure, .tt-file', 'green', 'hover glow'],
    ['.tt-mcp-caps li', 'green', 'hover glow'],
    ['.tt-app', 'green', 'hover glow'],
    // Rest of the site
    ['.page:not(.tt-main) .media-card', 'gold', 'hover glow'],
    ['.page:not(.tt-main) .card:not(.media-card), .page:not(.tt-main) .metric', 'green', 'hover glow'],
    ['.page:not(.tt-main) .image-tile, .page:not(.tt-main) .product-visual', 'green', 'hover'],
    ['.download-panel, .contact-form-panel, .cta-section', 'gold', 'line']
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

  // Running lines pause while off screen.
  if ('IntersectionObserver' in window) {
    var idle = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-offscreen', !e.isIntersecting); });
    }, { rootMargin: '80px' });
    document.querySelectorAll('.tt-beam').forEach(function (el) {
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

  // ---------- Reveal on scroll (general pages; the time tagger pages have their own) ----------
  var main = document.querySelector('main.page');
  if (main && !main.classList.contains('tt-main') && !still && 'IntersectionObserver' in window) {
    var items = main.querySelectorAll('.section > *:not(.grid), .hero > *, .home-hero-copy, .home-hero-visuals, .grid > *');
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        el.classList.add('is-in');
        seen.unobserve(el);
        // Drop the stagger once shown, so hover responds at once.
        if (el.style.transitionDelay) setTimeout(function () { el.style.transitionDelay = ''; }, 1000);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el, i) {
      if (el.closest('.grid') && el.parentNode.classList.contains('grid')) {
        el.style.transitionDelay = (Array.prototype.indexOf.call(el.parentNode.children, el) % 4) * 70 + 'ms';
      }
      el.classList.add('rv');
      seen.observe(el);
    });
  }
}());
