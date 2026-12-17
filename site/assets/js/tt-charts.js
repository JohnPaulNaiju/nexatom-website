// Live charts for the time tagger pages.
// The four GUI views (count rate, histogram, coincidence, correlation) and the six
// experiment results are drawn on <canvas data-chart="..."> at the screen's pixel
// density, so they stay sharp at any size. A chart starts over each time it comes
// into view: data is plotted in, then the GUI views keep running live. All data is
// generated from fixed seeds and mirrors the recordings of the Nexatom GUI and the
// MATLAB results from the product video. Text values next to a chart are updated
// through [data-live="key"] elements in the same window.
(function () {
  'use strict';

  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';

  // ---------- helpers ----------

  function seeded(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function normal(r) {
    var u = 0;
    while (!u) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function lin(d0, d1, r0, r1) {
    return function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
  }
  function logScale(d0, d1, r0, r1) {
    var a = Math.log10(d0), b = Math.log10(d1);
    return function (v) { return r0 + (Math.log10(v) - a) / (b - a) * (r1 - r0); };
  }
  function trim(n, dp) { return parseFloat(n.toFixed(dp)).toString(); }
  // 9.62M, 54.3k, 940
  function si(v, dp) {
    var a = Math.abs(v), d = dp == null ? 2 : dp;
    if (a >= 1e9) return (v / 1e9).toFixed(d) + 'G';
    if (a >= 1e6) return (v / 1e6).toFixed(d) + 'M';
    if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e5 ? 1 : d) + 'k';
    return Math.round(v).toString();
  }
  // Axis labels: 11M, 900k, 0
  function siTick(v) {
    var a = Math.abs(v);
    if (a >= 1e6) return trim(v / 1e6, 1) + 'M';
    if (a >= 1e3) return trim(v / 1e3, 1) + 'k';
    return trim(v, 2);
  }
  function range(a, b, step) {
    var out = [];
    for (var v = a; v <= b + step * 1e-6; v += step) out.push(Math.round(v / step) * step);
    return out;
  }
  function clock(s) {
    s = Math.round(s);
    if (s < 60) return '+' + s + 's';
    var m = Math.floor(s / 60), r = s % 60;
    return '+' + (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // ---------- themes ----------

  // The GUI (dark) and the MATLAB result cards (light).
  var DARK = {
    grid: 'rgba(255,255,255,0.065)', axis: '#5c5c5c', tick: '#cdcdcd', title: '#b9b9b9',
    size: 11, plot: ''
  };
  var LIGHT = {
    grid: '#d8e0e0', axis: '#8f9ba0', tick: '#3a4750', title: '#3f4c55',
    size: 12.5, plot: '#f4f8f7'
  };

  // Grid, axis lines, tick labels and titles for one plot box {l, t, r, b}.
  function axes(g, box, th, o) {
    var i, v, x, y;
    if (th.plot) {
      g.fillStyle = th.plot;
      g.fillRect(box.l, box.t, box.r - box.l, box.b - box.t);
    }
    g.lineWidth = 1;
    g.strokeStyle = th.grid;
    g.beginPath();
    for (i = 0; i < o.yt.length; i++) {
      y = Math.round(o.sy(o.yt[i][0])) + 0.5;
      if (y < box.t - 1 || y > box.b + 1) continue;
      g.moveTo(box.l, y); g.lineTo(box.r, y);
    }
    if (o.gridX !== false) {
      for (i = 0; i < o.xt.length; i++) {
        x = Math.round(o.sx(o.xt[i][0])) + 0.5;
        if (x < box.l - 1 || x > box.r + 1) continue;
        g.moveTo(x, box.t); g.lineTo(x, box.b);
      }
    }
    g.stroke();
    g.strokeStyle = th.axis;
    g.beginPath();
    g.moveTo(box.l + 0.5, box.t);
    g.lineTo(box.l + 0.5, box.b + 0.5);
    g.lineTo(box.r, box.b + 0.5);
    g.stroke();
    g.font = th.size + 'px ' + FONT;
    g.fillStyle = th.tick;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (i = 0; i < o.yt.length; i++) {
      if (o.yt[i][1] === '') continue;
      y = o.sy(o.yt[i][0]);
      if (y < box.t - 2 || y > box.b + 2) continue;
      g.fillText(o.yt[i][1], box.l - 7, y);
    }
    g.textAlign = 'center';
    g.textBaseline = 'top';
    // On narrow plots, shrink the x labels, then drop every other one, so none overlap.
    var size = th.size, labels = o.xt.filter(function (q) {
      var px = o.sx(q[0]);
      return q[1] !== '' && px >= box.l - 2 && px <= box.r + 2;
    });
    function crowded(stride) {
      var lastRight = -1e9;
      for (var k = 0; k < labels.length; k += stride) {
        var half = g.measureText(labels[k][1]).width / 2, px = o.sx(labels[k][0]);
        if (px - half < lastRight + 6) return true;
        lastRight = px + half;
      }
      return false;
    }
    var stride = 1;
    while (crowded(stride) && size > 9.5) { size -= 0.5; g.font = size + 'px ' + FONT; }
    while (crowded(stride) && o.thin !== false && stride < labels.length) stride += 1;
    for (i = 0; i < labels.length; i += stride) {
      g.fillText(labels[i][1], o.sx(labels[i][0]), box.b + 7);
    }
    g.font = th.size + 'px ' + FONT;
    g.fillStyle = th.title;
    if (o.xTitle) {
      g.fillText(o.xTitle, (box.l + box.r) / 2, box.b + 9 + th.size * 1.45);
    }
    if (o.yTitle) {
      g.save();
      g.translate(o.yTitleX == null ? 6 : o.yTitleX, (box.t + box.b) / 2);
      g.rotate(-Math.PI / 2);
      g.textBaseline = 'top';
      g.fillText(o.yTitle, 0, 0);
      g.restore();
    }
  }

  // A polyline through the first `n` points (fractional n draws part of the next segment).
  function path(g, pts, n) {
    var k = Math.floor(n), f = n - k;
    if (k < 1 && f <= 0) return;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < k && i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    if (f > 0 && k < pts.length && k > 0) {
      var a = pts[k - 1], b = pts[k];
      g.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
    }
    g.stroke();
  }

  function dot(g, x, y, r, fill) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); } else g.stroke();
  }

  function legend(g, items, cx, y, th) {
    g.font = th.size + 'px ' + FONT;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    var widths = items.map(function (it) { return 22 + g.measureText(it.label).width; });
    var total = widths.reduce(function (a, b) { return a + b + 14; }, -14);
    var x = cx === 'right' ? arguments[5] - total : cx === 'left' ? arguments[5] : cx - total / 2;
    items.forEach(function (it, i) {
      g.strokeStyle = it.color;
      g.fillStyle = it.color;
      g.lineWidth = 2;
      if (it.kind === 'box') {
        g.fillRect(x, y - 4, 9, 9);
      } else {
        g.setLineDash(it.kind === 'dash' ? [3, 2] : []);
        g.beginPath(); g.moveTo(x - 2, y + 0.5); g.lineTo(x + 14, y + 0.5); g.stroke();
        g.setLineDash([]);
      }
      g.fillStyle = th.tick;
      g.fillText(it.label, x + (it.kind === 'box' ? 14 : 20), y + 0.5);
      x += widths[i] + 14;
    });
  }

  // ---------- chart definitions ----------
  // Each returns draw(g, w, h, t): t is seconds since the chart came into view.

  var DEFS = {};
  var CH = ['#79c6dd', '#dc8f6f', '#7db783', '#e7d383', '#9b66a4', '#54c3cb', '#cf6686', '#bac3c4'];

  // GUI: Counts Per Second, inputs 1 and 2 stepping to 9.6 M/s.
  DEFS.cps = function (c) {
    var r = seeded(11), noise = [];
    for (var i = 0; i < 6000; i++) noise.push(normal(r));
    var base = [9.62e6, 9.61e6, 1.0e3, 1.14e3, 1.31e3, 1.06e3, 1.21e3, 1.09e3];
    function value(ch, s) {
      var on = ch < 2 ? clamp((s - 14 - ch * 0.7) / 0.6, 0, 1) : 1;
      var nz = noise[(Math.max(0, Math.floor(s * 2)) * 8 + ch) % noise.length];
      return base[ch] * on * (1 + nz * (ch < 2 ? 0.0011 : 0.035));
    }
    return function (g, w, h, t) {
      var T = 6 + t * 6.5;
      var span = Math.max(30, T);
      var box = { l: 62, t: 12, r: w - 14, b: h - 44 };
      var sx = lin(0, span, box.l, box.r), sy = lin(0, 11e6, box.b, box.t);
      var steps = [5, 10, 20, 30, 60, 120, 300], st = steps[0];
      for (var k = 0; k < steps.length; k++) { st = steps[k]; if (span / st <= Math.max(4, (box.r - box.l) / 80)) break; }
      var xt = range(0, span, st).map(function (v) { return [v, v === 0 ? '13:23:42' : clock(v)]; });
      var every = box.b - box.t < 300 ? 2e6 : 1e6;
      var yt = range(0, 11e6, 1e6).map(function (v) { return [v, v % every === 0 ? siTick(v) : '']; });
      axes(g, box, DARK, { sx: sx, sy: sy, xt: xt, yt: yt, xTitle: 'Time (s)', yTitle: 'Counts per Second', yTitleX: 10 });

      g.save();
      g.beginPath(); g.rect(box.l, box.t - 2, box.r - box.l, box.b - box.t + 3); g.clip();
      g.lineWidth = 1.6;
      g.lineJoin = 'round';
      var cur = [];
      for (var ch = 7; ch >= 0; ch--) {
        g.strokeStyle = CH[ch];
        g.beginPath();
        var first = true;
        for (var s = 0; s <= T; s += 0.5) {
          var x = sx(s), y = sy(value(ch, s));
          if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y);
        }
        cur[ch] = value(ch, T);
        g.lineTo(sx(T), sy(cur[ch]));
        g.stroke();
      }
      g.restore();

      // Cursor and tooltip at the newest sample, as when hovering the live edge.
      var cx = Math.round(sx(T)) + 0.5;
      g.strokeStyle = 'rgba(220,220,220,0.55)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx, box.t); g.lineTo(cx, box.b); g.stroke();
      var tw = 96, th = 26 + 8 * 15, tx = cx - tw - 10, ty = box.t + 10;
      if (tx < box.l + 4) tx = cx + 10;
      g.fillStyle = 'rgba(56,56,56,0.96)';
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.beginPath();
      if (g.roundRect) g.roundRect(tx + 0.5, ty + 0.5, tw, th, 4); else g.rect(tx + 0.5, ty + 0.5, tw, th);
      g.fill(); g.stroke();
      g.font = '600 11px ' + FONT;
      g.fillStyle = '#ededed';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(clock(T), tx + 10, ty + 13);
      g.font = '11px ' + FONT;
      for (var j = 0; j < 8; j++) {
        var yy = ty + 30 + j * 15;
        dot(g, tx + 13, yy, 3, CH[j]);
        g.fillStyle = '#d6d6d6';
        g.textAlign = 'left';
        g.fillText(String(j + 1), tx + 22, yy);
        g.textAlign = 'right';
        g.fillText(cur[j] < 1 ? '0' : si(cur[j]), tx + tw - 9, yy);
      }

      var total = 0, hi = 0, lo = 0;
      for (j = 0; j < 8; j++) {
        total += cur[j];
        if (cur[j] > cur[hi]) hi = j;
        if (cur[j] < cur[lo]) lo = j;
      }
      c.live('total', si(total));
      c.live('mean', si(total / 8));
      c.live('high', (hi + 1) + ' / ' + si(cur[hi]));
      c.live('low', (lo + 1) + ' / ' + si(cur[lo]));
    };
  };

  // GUI: Time Histogram (TIHI) filling up around 101 ps, with a Gaussian fit.
  DEFS.tihi = function (c) {
    var r = seeded(23), shape = [], early = [];
    var TOTAL = 431.64e6, MU = 101, SIG = 26 / 2.3548;
    for (var i = 0; i < 200; i++) {
      var x = i + 0.5, s = x < MU ? SIG * 1.06 : SIG * 0.9;
      shape.push(Math.exp(-(x - MU) * (x - MU) / (2 * s * s)) * (1 + normal(r) * 0.022));
      early.push(normal(r));
    }
    var norm = shape.reduce(function (a, b) { return a + b; }, 0);
    function fit(x) { return TOTAL / (SIG * Math.sqrt(2 * Math.PI)) * Math.exp(-(x - MU) * (x - MU) / (2 * SIG * SIG)); }
    return function (g, w, h, t) {
      // Fills to the full bell curve (peak about 16.5M) and holds there; SETTLE stops the redraws.
      var frac = 1 - Math.exp(-t / 1.05);
      var total = TOTAL * frac;
      var box = { l: 58, t: 34, r: w - 18, b: h - 40 };
      var sx = lin(0, 200, box.l, box.r), sy = lin(-1e6, 20e6, box.b, box.t);
      var xs = (box.r - box.l) > 760 ? 10 : 20;
      var xt = range(0, 200, xs).map(function (v) { return [v, v + ' ps']; });
      var every = box.b - box.t < 330 ? 2e6 : 1e6;
      var yt = range(-1e6, 20e6, 1e6).map(function (v) { return [v, v % every === 0 || v < 0 ? siTick(v) : '']; });
      axes(g, box, DARK, { sx: sx, sy: sy, xt: xt, yt: yt, xTitle: 'Time', yTitle: 'Counts', yTitleX: 10 });
      legend(g, [{ kind: 'box', color: '#82c0f6', label: 'Time Histogram' }, { kind: 'line', color: '#e0826a', label: 'Fitted Curve' }], (box.l + box.r) / 2, 17, DARK);

      // Signal region markers
      g.fillStyle = '#6fb2f0';
      [40, 160].forEach(function (v) {
        var x = sx(v);
        g.beginPath(); g.moveTo(x - 4, box.t - 3); g.lineTo(x + 4, box.t - 3); g.lineTo(x, box.t + 3); g.closePath(); g.fill();
      });

      var bw = sx(1) - sx(0), zero = sy(0), peak = 0;
      g.fillStyle = '#82c0f6';
      for (i = 0; i < 200; i++) {
        var v = total * shape[i] / norm * (1 + early[i] * 0.3 * Math.pow(1 - clamp(frac, 0, 1), 2));
        if (v > peak) peak = v;
        if (v < total * 1e-5) continue;
        var y = sy(v);
        g.fillRect(sx(i) + (bw > 3 ? 0.5 : 0), y, Math.max(1, bw - (bw > 3 ? 1 : 0)), zero - y);
      }
      // Fit appears once the peak has formed
      var fa = ease((t - 1.1) / 0.9);
      if (fa > 0) {
        g.save();
        g.beginPath(); g.rect(box.l, box.t, (box.r - box.l) * fa + 1, box.b - box.t); g.clip();
        g.strokeStyle = '#e0826a';
        g.lineWidth = 1.7;
        g.beginPath();
        for (var p = 40; p <= 160; p += 0.5) {
          var yy = sy(fit(p) * frac);
          if (p === 40) g.moveTo(sx(p), yy); else g.lineTo(sx(p), yy);
        }
        g.stroke();
        g.restore();
      }
      c.live('total', si(total));
      c.live('peak', si(peak));
    };
  };

  // GUI: Coincidence Patterns, pair and three-input counts with the pair rate over time.
  DEFS.coinc = function (c) {
    var r = seeded(37), nz = [];
    for (var i = 0; i < 2000; i++) nz.push(normal(r));
    function rate(s) {
      if (s < 6) return 0;
      if (s < 8) return 960e3 * (s - 6) / 2;
      if (s < 10) return 960e3;
      if (s < 11) return 960e3 - 730e3 * (s - 10);
      if (s < 12) return 230e3 + 730e3 * (s - 11);
      return 955e3 * (1 + nz[Math.floor(s) % nz.length] * 0.0015);
    }
    var cum = [0];
    for (i = 1; i <= 4000; i++) cum.push(cum[i - 1] + rate((i - 0.5) * 0.1) * 0.1);
    function pairs(L) { var k = clamp(Math.floor(L * 10), 0, 4000); return cum[k]; }
    var tri = [850, 830, 806, 776, 750, 725];
    var labels = ['1, 2', '1, 2, 3', '1, 2, 4', '1, 2, 5', '1, 2, 6', '1, 2, 7', '1, 2, 8'];
    return function (g, w, h, t) {
      var L = 3 + t * 11;
      var P = pairs(L), counts = [P];
      tri.forEach(function (v) { counts.push(v * Math.max(0, L - 7)); });

      // Pattern list
      // Rows tighten in short windows (the home page app) so the rate plot below keeps room.
      var rowH = clamp(Math.round((h - 150) / 7.5), 13, 20), top = 10;
      g.font = '11.5px ' + FONT;
      g.textBaseline = 'middle';
      var barL = 64, barR = w - 84;
      for (var k = 0; k < 7; k++) {
        var y = top + k * rowH + 9;
        if (k === 0) dot(g, 14, y, 3, '#6ea8e6');
        g.fillStyle = '#d4d4d4';
        g.textAlign = 'left';
        g.fillText(labels[k], 22, y);
        if (k === 0) {
          var bwid = P > 0 ? (barR - barL) : 0;
          g.fillStyle = '#aab6e0';
          g.beginPath();
          if (g.roundRect) g.roundRect(barL, y - 5, Math.max(0, bwid), 10, 5); else g.rect(barL, y - 5, Math.max(0, bwid), 10);
          g.fill();
        } else {
          g.fillStyle = '#57c2bc';
          g.fillRect(barL, y - 6, P > 0 ? Math.max(1.5, (barR - barL) * counts[k] / P) : 0, 12);
        }
        g.fillStyle = '#d4d4d4';
        g.textAlign = 'right';
        g.fillText(counts[k] < 1 ? '0' : si(counts[k], k === 0 ? 1 : 1), w - 14, y);
      }
      var div = top + 7 * rowH + 8;
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.moveTo(0, div + 0.5); g.lineTo(w, div + 0.5); g.stroke();
      legend(g, [{ kind: 'box', color: '#aab6e0', label: 'Pairs' }, { kind: 'box', color: '#57c2bc', label: '3 inputs' }], 'left', div + 16, DARK, 14);

      var box = { l: 58, t: div + 34, r: w - 16, b: h - 30 };
      var span = Math.max(24, L);
      var sx = lin(3, span, box.l, box.r), sy = lin(0, 1.1e6, box.b, box.t);
      var stp = span > 50 ? 5 : span > 30 ? 5 : 2;
      if ((box.r - box.l) / ((span - 3) / stp) < 46) stp *= 2;
      var xt = range(stp, span, stp).map(function (v) { return [v, clock(v)]; });
      var every = box.b - box.t < 240 ? 200e3 : 100e3;
      var yt = range(0, 1.1e6, 100e3).map(function (v) { return [v, Math.round(v) % every === 0 || v >= 1.1e6 - 1 ? siTick(v) : '']; });
      axes(g, box, DARK, { sx: sx, sy: sy, xt: xt, yt: yt, yTitle: 'per second', yTitleX: 10 });
      g.save();
      g.beginPath(); g.rect(box.l, box.t - 2, box.r - box.l, box.b - box.t + 3); g.clip();
      g.lineWidth = 1.6;
      g.strokeStyle = '#57c2bc';
      g.beginPath(); g.moveTo(sx(3), sy(0)); g.lineTo(sx(L), sy(L > 7 ? 850 : 0)); g.stroke();
      g.strokeStyle = '#6ea8e6';
      g.lineJoin = 'round';
      g.beginPath();
      for (var s = 3; s <= L; s += 1) { if (s === 3) g.moveTo(sx(s), sy(rate(s))); else g.lineTo(sx(s), sy(rate(s))); }
      g.lineTo(sx(L), sy(rate(L)));
      g.stroke();
      g.restore();

      c.live('live', L.toFixed(1) + ' s');
      c.live('coinc', si(P + counts.slice(1).reduce(function (a, b) { return a + b; }, 0), 1));
    };
  };

  // GUI: Intensity Correlator, multi-tau (log lag) and linear lag side by side.
  DEFS.corr = function (c) {
    var PERIOD = 104, FIRST = 92, H = 13.9, HALF = 8;
    function g2(tau) {
      if (tau < FIRST - HALF) return 0;
      var k = Math.round((tau - FIRST) / PERIOD), d = Math.abs(tau - (FIRST + k * PERIOD));
      return k >= 0 && d < HALF ? H * (1 - d / HALF) : 0;
    }
    function avg(a, b) {
      var n = 48, s = 0;
      for (var i = 0; i < n; i++) s += g2(a + (b - a) * (i + 0.5) / n);
      return s / n;
    }
    // Multi-tau bins: 16 of 8 ns centred on the spikes, then 8 per level with doubling width.
    var mt = [], tau = 8, width = 8, i;
    for (i = 0; i < 16; i++) { mt.push([tau + width / 2, g2(tau + width / 2)]); tau += width; }
    while (tau < 30000) {
      width *= 2;
      for (i = 0; i < 8 && tau < 30000; i++) { mt.push([tau + width / 2, avg(tau, tau + width)]); tau += width; }
    }
    var linear = [];
    for (var v = 4; v <= 632; v += 8) linear.push([v, g2(v)]);
    var r = seeded(41), jit = [];
    for (i = 0; i < 400; i++) jit.push(normal(r));

    function panel(g, box, sx, xt, title, pts, t, isLog, fit) {
      var sy = lin(-1, 15, box.b, box.t);
      var yt = range(-1, 15, 1).map(function (y) { return [y, String(y)]; });
      axes(g, box, DARK, { sx: sx, sy: sy, xt: xt, yt: yt, xTitle: title, yTitle: 'g²(τ)', yTitleX: box.l - 40 });
      g.strokeStyle = 'rgba(200,200,200,0.35)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(box.l, Math.round(sy(1)) + 0.5); g.lineTo(box.r, Math.round(sy(1)) + 0.5); g.stroke();
      var reveal = ease(t / 1.5);
      g.save();
      g.beginPath(); g.rect(box.l, box.t - 2, (box.r - box.l) * reveal, box.b - box.t + 3); g.clip();
      if (fit) {
        g.strokeStyle = '#e57373';
        g.setLineDash([4, 3]);
        g.lineWidth = 1.2;
        g.beginPath();
        for (var f = 8; f <= 30000; f *= 1.12) {
          var y = sy(1.05 + 0.2 * Math.exp(-f / 60));
          if (f === 8) g.moveTo(sx(f), y); else g.lineTo(sx(f), y);
        }
        g.stroke();
        g.setLineDash([]);
      }
      var phase = Math.floor(t / 0.45);
      g.strokeStyle = '#8cc4ee';
      g.lineWidth = 1.7;
      g.lineJoin = 'round';
      g.beginPath();
      for (var k = 0; k < pts.length; k++) {
        var val = pts[k][1];
        if (val > 3 && t > 1.5) val *= 1 + jit[(k * 7 + phase) % jit.length] * 0.012;
        var x = sx(pts[k][0]), yy = sy(val);
        if (k === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
      g.restore();
    }

    return function (g, w, h, t) {
      var mid = Math.round(w / 2);
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.moveTo(mid + 0.5, 0); g.lineTo(mid + 0.5, h); g.stroke();
      var a = { l: 58, t: 14, r: mid - 16, b: h - 46 };
      var b = { l: mid + 54, t: 14, r: w - 16, b: h - 46 };
      var sxa = logScale(1, 30000, a.l, a.r);
      var xta = [[1, '1 ns'], [10, '10 ns'], [100, '100 ns'], [1000, '1 µs'], [10000, '10 µs']];
      panel(g, a, sxa, xta, 'Multi-tau · Lag time', mt, t, true, true);
      legend(g, [{ kind: 'line', color: '#8cc4ee', label: 'Multi-tau' }, { kind: 'dash', color: '#e57373', label: 'Fit' }], 'right', a.t + 14, DARK, a.r - 10);
      var sxb = lin(0, 632, b.l, b.r);
      var xtb = range(0, 600, 100).map(function (v) { return [v, v ? v + ' ns' : '0']; });
      panel(g, b, sxb, xtb, 'Linear · Lag time', linear, t, false, false);
      c.live('live', (12 + t * 5.2).toFixed(1) + ' s');
    };
  };

  // ---------- MATLAB results ----------

  function labBox(w, h) { return { l: 70, t: 18, r: w - 24, b: h - 54 }; }

  // Points plotted left to right with a line; the newest point glows.
  function pointSeries(g, pts, t, color, opts) {
    var n = pts.length * ease(t / 1.6);
    g.strokeStyle = color;
    g.lineWidth = opts.line || 1.1;
    g.lineJoin = 'round';
    if (opts.connect !== false) path(g, pts, n);
    var k = Math.floor(n);
    for (var i = 0; i < k && i < pts.length; i++) {
      if (opts.hollow === i) {
        g.lineWidth = 1.2;
        g.strokeStyle = color;
        g.fillStyle = '#fff';
        dot(g, pts[i][0], pts[i][1], 4.2, '#fff');
        dot(g, pts[i][0], pts[i][1], 4.2);
      } else {
        dot(g, pts[i][0], pts[i][1], opts.r || 2.3, color);
      }
    }
    if (k > 0 && k < pts.length) {
      var p = pts[k - 1];
      g.fillStyle = rgba(color, 0.22);
      dot(g, p[0], p[1], 7, rgba(color, 0.22));
    }
  }

  DEFS.antibunching = function () {
    var r = seeded(5), raw = [];
    for (var x = -12; x <= 12.001; x += 0.25) {
      var v = 1 - 0.86 * Math.exp(-Math.abs(x) / 1.55);
      raw.push([x, Math.abs(x) < 0.01 ? 0.14 : v + normal(r) * 0.018]);
    }
    return function (g, w, h, t) {
      var box = labBox(w, h);
      var sx = lin(-13, 13, box.l, box.r), sy = lin(0, 1.25, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy, gridX: false,
        xt: [-12, -6, 0, 6, 12].map(function (v) { return [v, v < 0 ? '−' + (-v) : String(v)]; }),
        yt: [[0, '0'], [0.5, '0.5'], [1, '1']],
        xTitle: 'Detection-time difference (ns)', yTitle: 'g⁽²⁾(τ)', yTitleX: 18
      });
      g.strokeStyle = '#9aa5ab'; g.setLineDash([6, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(box.l, Math.round(sy(1)) + 0.5); g.lineTo(box.r, Math.round(sy(1)) + 0.5); g.stroke();
      g.setLineDash([]);
      var pts = raw.map(function (p) { return [sx(p[0]), sy(p[1])]; });
      pointSeries(g, pts, t, '#4a55c8', { hollow: 48 });
    };
  };

  DEFS.tof = function () {
    var r = seeded(7), bins = [];
    for (var x = 4.6; x < 8.8; x += 0.1) {
      var m = x + 0.05, v = 478 * Math.exp(-(m - 6.67) * (m - 6.67) / (2 * 0.36 * 0.36));
      bins.push([x, Math.max(0, v + normal(r) * Math.sqrt(v + 1) * 0.9)]);
    }
    return function (g, w, h, t) {
      var box = labBox(w, h);
      var sx = lin(4.5, 8.9, box.l, box.r), sy = lin(0, 520, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy,
        xt: [[5, '5'], [6, '6'], [7, '7'], [8, '8']],
        yt: range(0, 500, 100).map(function (v) { return [v, String(v)]; }),
        xTitle: 'Corrected flight time (ns)', yTitle: 'Coincidences per bin', yTitleX: 14
      });
      var bw = sx(0.1) - sx(0);
      bins.forEach(function (b, i) {
        var k = ease((t - 0.25 - i * 0.022) / 0.55);
        if (k <= 0) return;
        var y = sy(b[1] * k);
        g.fillStyle = '#2b8c9c';
        g.fillRect(sx(b[0]) + 0.5, y, bw - 1, sy(0) - y);
      });
      var fa = ease((t - 1.3) / 0.9);
      if (fa > 0) {
        g.save();
        g.beginPath(); g.rect(box.l, box.t, (box.r - box.l) * fa, box.b - box.t); g.clip();
        g.strokeStyle = '#d2703a'; g.lineWidth = 1.7;
        g.beginPath();
        for (var p = 4.6; p <= 8.8; p += 0.02) {
          var y = sy(478 * Math.exp(-(p - 6.67) * (p - 6.67) / (2 * 0.36 * 0.36)));
          if (p === 4.6) g.moveTo(sx(p), y); else g.lineTo(sx(p), y);
        }
        g.stroke();
        g.restore();
      }
    };
  };

  DEFS.lifetime = function () {
    var r = seeded(9), raw = [];
    function model(x) {
      var rise = 1 / (1 + Math.exp(-(x - 0.86) / 0.07));
      return 7.5 + 2250 * rise * Math.exp(-Math.max(0, x - 1.05) / 2.74);
    }
    for (var x = 0.05; x <= 25; x += 0.1) {
      var v = model(x);
      raw.push([x, Math.max(2.5, v + normal(r) * Math.sqrt(v) * 1.1)]);
    }
    return function (g, w, h, t) {
      var box = labBox(w, h);
      var sx = lin(0, 25, box.l, box.r), sy = logScale(1, 4000, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy,
        xt: range(0, 25, 5).map(function (v) { return [v, String(v)]; }),
        yt: [[1, '10⁰'], [10, '10¹'], [100, '10²'], [1000, '10³']],
        xTitle: 'Time after excitation (ns)', yTitle: 'Photons per bin', yTitleX: 14
      });
      var pts = raw.map(function (p) { return [sx(p[0]), sy(p[1])]; });
      pointSeries(g, pts, t, '#1d6f7a', { connect: false, r: 1.8 });
      var fa = ease((t - 1.4) / 0.9);
      if (fa > 0) {
        g.save();
        g.beginPath(); g.rect(box.l, box.t, (box.r - box.l) * fa, box.b - box.t); g.clip();
        g.strokeStyle = '#d2703a'; g.lineWidth = 1.6;
        g.beginPath();
        for (var p = 0; p <= 25; p += 0.05) {
          var y = sy(model(p));
          if (p === 0) g.moveTo(sx(p), y); else g.lineTo(sx(p), y);
        }
        g.stroke();
        g.restore();
      }
    };
  };

  DEFS.bell = function () {
    var E = [0.69, -0.68, 0.68, 0.67], ERR = [0.022, 0.012, 0.012, 0.022];
    var LAB = ['0 / 22.5', '0 / 67.5', '45 / 22.5', '45 / 67.5'];
    return function (g, w, h, t) {
      var box = labBox(w, h);
      var sx = lin(0, 4, box.l, box.r), sy = lin(-1, 1, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy, gridX: false,
        xt: LAB.map(function (l, i) { return [i + 0.5, l]; }), thin: false,
        yt: [[-1, '−1'], [-0.5, '−0.5'], [0, '0'], [0.5, '0.5'], [1, '1']],
        xTitle: 'Alice / Bob analyzer angles (deg)', yTitle: 'Correlation E', yTitleX: 14
      });
      var bw = (sx(1) - sx(0)) * 0.5;
      E.forEach(function (e, i) {
        var k = ease((t - 0.2 - i * 0.18) / 0.7);
        if (k <= 0) return;
        var x = sx(i + 0.5) - bw / 2, y0 = sy(0), y1 = sy(e * k);
        g.fillStyle = e < 0 ? '#8e4fbf' : '#4a55c8';
        g.fillRect(x, Math.min(y0, y1), bw, Math.abs(y1 - y0));
        var ea = ease((t - 1.1 - i * 0.1) / 0.4);
        if (ea > 0) {
          g.strokeStyle = 'rgba(20,24,30,' + (0.85 * ea) + ')';
          g.lineWidth = 1.2;
          var cx = sx(i + 0.5), ya = sy(e + ERR[i]), yb = sy(e - ERR[i]);
          g.beginPath();
          g.moveTo(cx, ya); g.lineTo(cx, yb);
          g.moveTo(cx - 5, ya); g.lineTo(cx + 5, ya);
          g.moveTo(cx - 5, yb); g.lineTo(cx + 5, yb);
          g.stroke();
        }
      });
      g.strokeStyle = '#7f8b90';
      g.beginPath(); g.moveTo(box.l, Math.round(sy(0)) + 0.5); g.lineTo(box.r, Math.round(sy(0)) + 0.5); g.stroke();
    };
  };

  DEFS.qkd = function () {
    var V = [2.06, 3.30], IN = ['125 / 6080', '196 / 5937'], COL = ['#4655c8', '#0f8f6e'];
    return function (g, w, h, t) {
      var box = labBox(w, h);
      var sx = lin(0, 2, box.l, box.r), sy = lin(0, 5, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy, gridX: false,
        xt: [[0.5, 'Z basis'], [1.5, 'X basis']],
        yt: range(0, 5, 1).map(function (v) { return [v, String(v)]; }),
        yTitle: 'Bit error rate (%)', yTitleX: 14
      });
      var bw = (sx(1) - sx(0)) * 0.54;
      V.forEach(function (v, i) {
        var k = ease((t - 0.2 - i * 0.3) / 0.9);
        if (k <= 0) return;
        var x = sx(i + 0.5) - bw / 2, y = sy(v * k);
        g.fillStyle = COL[i];
        g.fillRect(x, y, bw, sy(0) - y);
        g.textAlign = 'center';
        g.fillStyle = '#1e2730';
        g.font = '700 ' + Math.round(LIGHT.size * 1.45) + 'px ' + FONT;
        g.textBaseline = 'bottom';
        g.fillText((v * k).toFixed(2) + '%', sx(i + 0.5), y - 6);
        if (k > 0.6) {
          g.fillStyle = 'rgba(255,255,255,' + ease((k - 0.6) / 0.4) + ')';
          g.font = LIGHT.size + 'px ' + FONT;
          g.fillText(IN[i], sx(i + 0.5), sy(0) - 10);
        }
      });
    };
  };

  DEFS.hom = function () {
    var r = seeded(13), raw = [];
    for (var x = -8; x <= 8.001; x += 0.4) {
      var v = 1100 * (1 - 0.876 * Math.exp(-x * x / (2 * 1.45 * 1.45)));
      raw.push([x, Math.abs(x) < 0.01 ? 136 : v + normal(r) * 22]);
    }
    return function (g, w, h, t) {
      var box = labBox(w, h);
      var sx = lin(-8.6, 8.6, box.l, box.r), sy = lin(0, 1350, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy, gridX: false,
        xt: [-8, -4, 0, 4, 8].map(function (v) { return [v, v < 0 ? '−' + (-v) : String(v)]; }),
        yt: [[0, '0'], [400, '400'], [800, '800'], [1200, '1200']],
        xTitle: 'Scanned optical delay (ps)', yTitle: 'Coincidences / s', yTitleX: 14
      });
      g.strokeStyle = '#9aa5ab'; g.setLineDash([6, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(box.l, Math.round(sy(1100)) + 0.5); g.lineTo(box.r, Math.round(sy(1100)) + 0.5); g.stroke();
      g.setLineDash([]);
      var pts = raw.map(function (p) { return [sx(p[0]), sy(p[1])]; });
      pointSeries(g, pts, t, '#c8551e', { hollow: 20, r: 2.6 });
    };
  };

  // Measured two-channel timing histogram (UTT810): 49 ps FWHM coincidence peak at
  // 1388 ps, drawn as in the measurement plot with a zoomed view of the peak.
  DEFS.accuracy = function () {
    var r = seeded(17), MU = 1388, SIG = 20.81, bins = [];
    function fit(x) { return Math.exp(-(x - MU) * (x - MU) / (2 * SIG * SIG)); }
    for (var x = 1330; x < 1455; x += 2) bins.push([x, fit(x + 1) * (1 + normal(r) * 0.012), normal(r)]);
    var BAR = 'rgba(112,112,236,0.8)', FIT = '#d62728';
    function bars(g, sx, sy, frac, x0, x1) {
      var bw = sx(2) - sx(0);
      g.fillStyle = BAR;
      bins.forEach(function (b) {
        if (b[0] + 2 < x0 || b[0] > x1) return;
        var v = b[1] * frac * (1 + b[2] * 0.2 * Math.pow(1 - frac, 2));
        var y = sy(v);
        g.fillRect(sx(b[0]) + (bw > 4 ? 0.5 : 0), y, Math.max(1, bw - (bw > 4 ? 1 : 0)), sy(0) - y);
      });
    }
    function curve(g, sx, sy, frac, x0, x1) {
      g.strokeStyle = FIT;
      g.lineWidth = 2;
      g.beginPath();
      for (var p = x0; p <= x1; p += 0.5) {
        var y = sy(fit(p) * frac);
        if (p === x0) g.moveTo(sx(p), y); else g.lineTo(sx(p), y);
      }
      g.stroke();
    }
    return function (g, w, h, t) {
      var frac = 1 - Math.exp(-t / 0.7);
      var box = labBox(w, h);
      var sx = lin(1330, 1455, box.l, box.r), sy = lin(0, 1.06, box.b, box.t);
      axes(g, box, LIGHT, {
        sx: sx, sy: sy,
        xt: [[1350, '1350'], [1400, '1400'], [1450, '1450']],
        yt: [[0, '0.0'], [0.5, '0.5'], [1, '1.0']],
        xTitle: 'Time delay (ps)', yTitle: 'Counts (×10⁶)', yTitleX: 14
      });
      bars(g, sx, sy, frac, 1330, 1455);
      var fa = ease((t - 0.9) / 0.9);
      if (fa > 0) {
        g.save();
        g.beginPath(); g.rect(box.l, box.t, (box.r - box.l) * fa, box.b - box.t); g.clip();
        curve(g, sx, sy, frac, 1332, 1454);
        g.restore();
      }
      // Zoom on the peak
      var za = ease((t - 1.7) / 0.7);
      if (za <= 0) return;
      g.globalAlpha = za;
      var ex = sx(MU), ey = sy(0.82), rx = sx(MU + 15) - ex, ry = (sy(0.6) - sy(1.04)) / 2;
      g.strokeStyle = 'rgba(112,112,236,0.75)';
      g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2); g.stroke();
      var ib = { l: box.l + (box.r - box.l) * 0.64, t: box.t + 10, r: box.r - 10, b: box.t + (box.b - box.t) * 0.46 };
      g.beginPath(); g.moveTo(ex + rx, ey); g.lineTo(ib.l, (ib.t + ib.b) / 2); g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(ib.l, ib.t, ib.r - ib.l, ib.b - ib.t);
      g.save();
      g.beginPath(); g.rect(ib.l, ib.t, ib.r - ib.l, ib.b - ib.t); g.clip();
      var zx = lin(MU - 14, MU + 14, ib.l, ib.r), zy = lin(0.6, 1.02, ib.b, ib.t);
      bars(g, zx, zy, frac * (0.6 + 0.4 * za), MU - 16, MU + 16);
      curve(g, zx, zy, frac, MU - 14, MU + 14);
      g.restore();
      g.strokeStyle = '#2b3338';
      g.lineWidth = 1;
      g.strokeRect(Math.round(ib.l) + 0.5, Math.round(ib.t) + 0.5, Math.round(ib.r - ib.l), Math.round(ib.b - ib.t));
      g.globalAlpha = 1;
    };
  };

  // The MCP result: g2 between inputs 1 and 2 with 1 ns bins, in the dark theme. It waits for the typed
  // prompt to finish, draws in once and then holds still (SETTLE stops the redraws).
  DEFS.g2live = function (c) {
    var r = seeded(5), xs = [], noise = [];
    for (var x = -30; x <= 30; x += 1) {
      xs.push(x);
      var row = [];
      for (var k = 0; k < 48; k++) row.push(normal(r));
      noise.push(row);
    }
    function model(x) { return Math.abs(x) < 0.01 ? 0.14 : 1 - 0.86 * Math.exp(-Math.abs(x) / 3.4); }
    var prompt = c.cv.closest('.tt-mcp');
    prompt = prompt && prompt.querySelector('[data-typed]');
    var start = -1;
    var GREEN = '#46c98a', GOLD = '#fac450', MID = 30; // 1 ns bins, zero delay at index 30
    return function (g, w, h, t) {
      var box = { l: 62, t: 16, r: w - 20, b: h - 50 };
      var sx = lin(-32, 32, box.l, box.r), sy = lin(0, 1.3, box.b, box.t);
      axes(g, box, DARK, {
        sx: sx, sy: sy, gridX: false,
        xt: [-30, -15, 0, 15, 30].map(function (v) { return [v, v < 0 ? '−' + (-v) : String(v)]; }),
        yt: [[0, '0'], [0.5, '0.5'], [1, '1']],
        xTitle: 'Detection-time difference (ns)', yTitle: 'g⁽²⁾(τ)', yTitleX: 12
      });
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.setLineDash([6, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(box.l, Math.round(sy(1)) + 0.5); g.lineTo(box.r, Math.round(sy(1)) + 0.5); g.stroke();
      g.setLineDash([]);
      var waiting = prompt && !prompt.classList.contains('is-done');
      if (waiting) {
        start = -1;
        g.fillStyle = 'rgba(214,228,232,0.55)';
        g.font = '13px ' + FONT;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        var dots = '...'.slice(0, 1 + Math.floor(t * 2.5) % 3);
        g.fillText('Waiting for the agent' + dots, (box.l + box.r) / 2, (box.t + box.b) / 2);
        return;
      }
      if (start < 0) start = t;
      var tt = still ? 30 : t - start;
      // One fixed set of measured points: the curve draws in and stays put, no shimmer.
      var pts = xs.map(function (x, i) {
        var v = Math.abs(x) < 0.01 ? 0.14 : model(x) + noise[i][0] * 0.018;
        return [sx(x), sy(v)];
      });
      var n = pts.length * ease(tt / 1.6);
      g.save();
      g.shadowColor = 'rgba(70,201,138,0.8)';
      g.shadowBlur = 8;
      g.strokeStyle = GREEN;
      g.lineWidth = 1.6;
      g.lineJoin = 'round';
      path(g, pts, n);
      g.restore();
      var k = Math.floor(n);
      for (var i = 0; i < k && i < pts.length; i++) {
        if (i === MID) continue;
        dot(g, pts[i][0], pts[i][1], 2.4, '#a6f0c8');
      }
      if (k > 0 && k < pts.length) dot(g, pts[k - 1][0], pts[k - 1][1], 7, 'rgba(70,201,138,0.25)');
      var ca = ease((tt - 0.9) / 0.5);
      if (ca > 0 && k > MID) {
        var p0 = pts[MID];
        g.globalAlpha = ca;
        dot(g, p0[0], p0[1], 10, 'rgba(250,196,80,0.18)');
        g.strokeStyle = GOLD; g.lineWidth = 1.6;
        dot(g, p0[0], p0[1], 4.5);
        g.font = '600 12.5px ' + FONT;
        g.fillStyle = '#ffe3a1';
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText('g²(0) = 0.14', p0[0] + 12, p0[1] - 2);
        g.globalAlpha = 1;
      }
    };
  };

  // ---------- runner ----------

  var charts = [];
  document.querySelectorAll('canvas[data-chart]').forEach(function (cv) {
    var make = DEFS[cv.getAttribute('data-chart')];
    if (!make) return;
    var scope = cv.closest('.tt-guiwin, .tt-plotwin, figure') || cv.parentNode;
    var c = { cv: cv, g: cv.getContext('2d'), w: 0, h: 0, on: false, t0: 0, cache: {} };
    c.live = function (key, text) {
      if (c.cache[key] === text) return;
      c.cache[key] = text;
      var el = scope.querySelector('[data-live="' + key + '"]');
      if (el) el.textContent = text;
    };
    c.draw = make(c);
    charts.push(c);
  });
  if (!charts.length) return;

  // Experiment plots, the MCP result and the histogram stop redrawing once plotted; the other GUI views stay live.
  var SETTLE = { tihi: 6, g2live: 2.8, antibunching: 3.6, tof: 3.6, lifetime: 3.6, bell: 3.6, qkd: 3.6, hom: 3.6, accuracy: 3.6 };
  charts.forEach(function (c) {
    c.settle = SETTLE[c.cv.getAttribute('data-chart')] || 0;
    c.inView = !('IntersectionObserver' in window);
  });
  if ('IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        charts.forEach(function (c) { if (c.cv === e.target) c.inView = e.isIntersecting; });
      });
      wake();
    });
    charts.forEach(function (c) { seen.observe(c.cv); });
  }

  var raf = 0;
  function visible(c) {
    return c.inView && c.cv.clientWidth > 0 && !c.cv.closest('[hidden], .is-off');
  }

  function frame(now) {
    raf = 0;
    var busy = false;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    charts.forEach(function (c) {
      if (!visible(c)) { c.on = false; return; }
      var w = c.cv.clientWidth, h = c.cv.clientHeight;
      var resized = false;
      if (Math.round(w * dpr) !== c.cv.width || Math.round(h * dpr) !== c.cv.height) {
        c.cv.width = Math.round(w * dpr);
        c.cv.height = Math.round(h * dpr);
        resized = true;
      }
      if (!c.on) { c.on = true; c.t0 = now; c.final = false; resized = true; }
      // tt-setup.js holds an experiment plot (empty axes) until its gold pulse reaches it.
      var held = c.cv.classList.contains('is-held');
      if (held) {
        c.t0 = now;
        c.final = false;
        if (c.wasHeld && !resized) return;
        c.wasHeld = true;
      } else if (c.wasHeld) {
        c.wasHeld = false;
        c.t0 = now;
        c.final = false;
      }
      var t = still ? 30 : (now - c.t0) / 1000;
      if ((still || c.final) && !resized) return;
      if (c.settle && t > c.settle) c.final = true;
      if (!still && !c.final && !held) busy = true;
      c.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.g.clearRect(0, 0, w, h);
      c.draw(c.g, w, h, t);
    });
    if (busy) { asked = Date.now(); raf = requestAnimationFrame(frame); }
  }

  var asked = 0;
  function wake() {
    // A frame requested while the page was hidden or loading can be dropped; ask again.
    if (raf && Date.now() - asked > 500) { cancelAnimationFrame(raf); raf = 0; }
    if (!raf) { asked = Date.now(); raf = requestAnimationFrame(frame); }
  }
  ['scroll', 'resize', 'load'].forEach(function (e) { window.addEventListener(e, wake, { passive: true }); });
  document.addEventListener('click', function () { setTimeout(wake, 30); });
  document.addEventListener('keydown', function () { setTimeout(wake, 30); });
  // Tab changes made by the timer also show a new chart.
  if ('MutationObserver' in window) {
    new MutationObserver(wake).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  wake();
}());
