// Shared behaviour for every page: header state and mobile menu, card light effects,
// reveal on scroll for the general pages, and the footer year.
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Arriving on a #section link: go straight there ----------
  // With smooth scrolling on, the browser would otherwise glide down from the top through
  // every scroll animation. Jump instantly, again once the page has finished laying out
  // (scroll stages size themselves on load), then restore smooth scrolling for clicks.
  var arrive = location.hash && location.hash.length > 1 &&
    document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (arrive) {
    var go = function () { arrive.scrollIntoView({ behavior: 'instant', block: 'start' }); };
    root.style.scrollBehavior = 'auto';
    go();
    window.addEventListener('load', function () {
      go();
      setTimeout(function () { go(); root.style.scrollBehavior = ''; }, 300);
    });
  }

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

  // ---------- Products menu: opens on hover (closes after a short delay), click or keyboard ----------
  var wide = function () { return window.innerWidth > 860; };
  document.querySelectorAll('.has-menu').forEach(function (item) {
    var btn = item.querySelector('.nav-sub');
    var timer = 0;
    var set = function (open) {
      clearTimeout(timer);
      item.classList.toggle('is-open', open);
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    item.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse' && wide()) set(true);
    });
    item.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse' || !wide()) return;
      clearTimeout(timer);
      timer = setTimeout(function () { set(false); }, 240);
    });
    if (btn) btn.addEventListener('click', function () { set(!item.classList.contains('is-open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && item.classList.contains('is-open')) { set(false); if (btn) btn.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (wide() && item.classList.contains('is-open') && !item.contains(e.target)) set(false);
    });
    // Hovering a category shows its products; a short pause stops diagonal moves from flicking it.
    var cats = Array.prototype.slice.call(item.querySelectorAll('.nav-cat'));
    var pickTimer = 0;
    var pick = function (cat) {
      cats.forEach(function (c) { c.classList.toggle('is-on', c === cat); });
    };
    cats.forEach(function (cat) {
      cat.addEventListener('pointerenter', function () {
        if (!wide()) return;
        clearTimeout(pickTimer);
        pickTimer = setTimeout(function () { pick(cat); }, 90);
      });
      cat.addEventListener('pointerleave', function () { clearTimeout(pickTimer); });
      cat.addEventListener('focusin', function () { if (wide()) pick(cat); });
    });
  });

  // ---------- Gentle section snap ----------
  // After the reader stops scrolling, if a section edge sits just below the header (the last
  // bit of the previous section still showing) or just above it, ease it into place. Only
  // after wheel, touch or keyboard scrolling, only in the direction they were going, and only
  // within a small distance, so it never fights a deliberate position.
  var sections = Array.prototype.slice.call(document.querySelectorAll('main > section'));
  if (!still && sections.length > 1) {
    var lastInput = 0, snapAt = 0, lastY = window.scrollY, dir = 0, idle = 0;
    var mark = function () { lastInput = performance.now(); };
    window.addEventListener('wheel', mark, { passive: true });
    window.addEventListener('touchmove', mark, { passive: true });
    window.addEventListener('keydown', function (e) {
      if (/^(ArrowUp|ArrowDown|PageUp|PageDown| |Spacebar|Home|End)$/.test(e.key)) mark();
    });
    var settle = function () {
      var now = performance.now();
      if (now - snapAt < 1000 || now - lastInput > 1200) return;
      if (header && header.classList.contains('is-open')) return;
      if (document.querySelector('.has-menu.is-open')) return;
      var H = header ? header.offsetHeight : 0;
      var room = window.innerHeight - H;
      var reach = Math.min(170, room * 0.2);
      var maxY = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY <= 2 || window.scrollY >= maxY - 2) return;
      var best = null;
      sections.forEach(function (sec) {
        var t = sec.getBoundingClientRect().top - H;
        var near = dir > 0 ? t > 2 && t <= reach : dir < 0 ? t < -2 && t >= -reach : false;
        if (near && (best === null || Math.abs(t) < Math.abs(best))) best = t;
      });
      if (best === null) return;
      snapAt = now;
      window.scrollTo({ top: Math.min(maxY, Math.round(window.scrollY + best)), behavior: 'smooth' });
    };
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      if (y !== lastY) dir = y > lastY ? 1 : -1;
      lastY = y;
      if (!('onscrollend' in window)) {
        clearTimeout(idle);
        idle = setTimeout(settle, 180);
      }
    }, { passive: true });
    if ('onscrollend' in window) window.addEventListener('scrollend', settle);
  }

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  // ---------- Card light ----------
  // A moving line that glows where it is (.tt-beam). Gold is the photon gold, used on
  // hardware; green on software and data. 'hover' shows the line only on hover, 'line' keeps
  // it running. ('glow' would add a hover lift and a cursor spotlight, .tt-glow; unused.)
  var FX = [
    // Time tagger pages
    ['.tt-model-card', 'gold', 'hover'],
    ['.tt-bento .tt-photo', 'gold', 'hover'],
    ['.tt-metric', 'gold', 'hover'],
    ['.tt-cta, .tt-panel-diagram', 'gold', 'line'],
    ['.tt-format, .tt-export-grid figure, .tt-file', 'green', 'hover'],
    ['.tt-mcp-caps li', 'green', 'hover'],
    ['.tt-app', 'green', 'hover'],
    // Rest of the site
    ['.page:not(.tt-main) .media-card', 'gold', 'hover'],
    ['.page:not(.tt-main) .card:not(.media-card), .page:not(.tt-main) .metric', 'green', 'hover'],
    ['.page:not(.tt-main) .image-tile, .page:not(.tt-main) .product-visual', 'green', 'hover'],
    ['.download-panel, .cta-section', 'gold', 'line']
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
