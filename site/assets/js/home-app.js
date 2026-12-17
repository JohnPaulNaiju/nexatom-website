// Home hero: the Nexatom Time Tagger window is laid out at the real app's size (see
// .home-app in styles.css) and scaled down to fit its column, so it reads like a crisp,
// live screenshot of the software at any width. The charts inside are drawn by tt-charts.js.
(function () {
  'use strict';

  var fit = document.querySelector('[data-app-fit]');
  if (!fit) return;
  var app = fit.firstElementChild;

  function size() {
    var k = fit.clientWidth / app.offsetWidth;
    fit.style.setProperty('--k', k);
    fit.style.height = app.offsetHeight * k + 'px';
  }

  size();
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(fit);
  else window.addEventListener('resize', size);
}());
