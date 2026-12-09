/* Local-viewer only: Monitor · Community "Local events dashboard" (mockup, Jonah Dec 4 12:19).
   Reads the loopback events feed at 127.0.0.1:8767 (/dashboard). Every number shown comes from that
   feed; when the feed is off, the dashboard says so and lists nothing. Distance is shown only as a count by rough band from the feed; no coordinates reach this page. Not part of the public template. */
(function (global) {
  'use strict';
  var SERVICE = 'http://127.0.0.1:8767';
  var LOCAL_VIEWER = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(global.location.hostname);
  var CATS = [
    ['police', 'Police', '#60a5fa'],
    ['wildfire', 'Wildfire', '#f97316'],
    ['roads', 'Roads', '#facc15'],
    ['weather', 'Weather', '#2dd4bf'],
    ['alerts', 'Alerts', '#a78bfa']
  ];
  var RANGES = [['h24', 'Last 24 h', 1], ['d7', 'Last 7 d', 7], ['d14', 'Last 14 d', 14], ['all', 'All listed', 0]];
  var BANDS = [['lt05', 'Under 0.5 mi'], ['05to3', '0.5–3 mi'], ['3to15', '3–15 mi'], ['gt15', 'Over 15 mi'], ['none', 'Area-wide']];
  var FOOTER = [
    ['Bend PD Data Hub', 'https://policedata.bendoregon.gov/'],
    ['NIFC', 'https://www.nifc.gov/fire-information'],
    ['ODOT TripCheck', 'https://www.tripcheck.com/'],
    ['FlashAlert', 'https://flashalert.net/id/bendpolice'],
    ['Central Oregon Fire Info', 'https://centraloregonfire.org/'],
    ['InciWeb', 'https://inciweb.wildfire.gov/state/oregon'],
    ['City of Bend closures', 'https://bendoregon.maps.arcgis.com/apps/instant/sidebar/index.html?appid=a0a1b3840dfb49ccadc4faa3f2dbb77d'],
    ['NWS', 'https://www.weather.gov/pdt/'],
    ['Deschutes Alerts (link only)', 'https://www.deschutescounty.gov/288/Emergency-Alerts']
  ];
  var SVGNS = 'http://www.w3.org/2000/svg';
  var data = null, failed = false, loading = false, box = null, tries = 0;
  var F = {cat: 'all', source: 'all', range: 'd14'};

  function K() { return global.SAFE_CUSTOMER; }
  function el(tag, cls, text) { var n = K().api.el(tag, cls, text); return n; }
  function svg(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function catColor(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === id) return CATS[i][2]; return '#8a93a2'; }
  function catLabel(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === id) return CATS[i][1]; return id; }
  function bandLabel(id) { for (var i = 0; i < BANDS.length; i++) if (BANDS[i][0] === id) return BANDS[i][1]; return 'Area-wide'; }
  function link(href, text, cls) {
    var a = el('a', cls || 'cx-ld-link', text);
    if (/^https?:\/\//i.test(String(href || ''))) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  }
  function fmtDay(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'});
  }
  function itemTime(it) { var t = Date.parse(it.date || ''); return isNaN(t) ? null : t; }

  function load() {
    if (!LOCAL_VIEWER || loading || data || failed) return;
    loading = true;
    var ctrl = null;
    try { ctrl = new AbortController(); } catch (e) { ctrl = null; }
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    fetch(SERVICE + '/dashboard', {signal: ctrl ? ctrl.signal : undefined, cache: 'no-store', mode: 'cors'})
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (d) { data = d && d.ok ? d : null; failed = !data; })
      .catch(function () { failed = true; })
      .then(function () { clearTimeout(timer); loading = false; render(); });
  }

  function css() {
    if (document.getElementById('cx-ld-css')) return;
    var s = document.createElement('style'); s.id = 'cx-ld-css';
    s.textContent = [
      '.cx-ld{margin:4px 0 26px;padding:14px 16px 16px;border:1px solid #2a3040;border-radius:12px;background:#141820;color:#f0f2f5}',
      '.cx-ld h2{font:600 20px/1.3 "DM Sans",sans-serif;margin:0 0 4px;color:#f0f2f5}',
      '.cx-ld .cx-ld-sub{margin:0 0 12px;font:13px/1.5 "DM Sans",sans-serif;color:#8a93a2}',
      '.cx-ld-filters{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin:0 0 12px}',
      '.cx-ld-fgroup{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.cx-ld-fk{font:700 10px/1 "DM Sans",sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#8a93a2;margin-right:2px}',
      '.cx-ld-chip{all:unset;box-sizing:border-box;cursor:pointer;padding:5px 10px;border:1px solid rgba(255,255,255,.14);border-radius:999px;background:#1a1f27;color:#c6cdd7;font:500 12px/1.2 "DM Sans",sans-serif}',
      '.cx-ld-chip:hover{border-color:#C9A96E}',
      '.cx-ld-chip.on{background:rgba(59,130,246,.2);border-color:rgba(59,130,246,.6);color:#dbeafe}',
      '.cx-ld-chip:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}',
      '.cx-ld-tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:0 0 12px}',
      '.cx-ld-tile{padding:10px 10px 9px;border:1px solid #2a3040;border-top:3px solid var(--c,#8a93a2);border-radius:10px;background:#171b22}',
      '.cx-ld-tile.off{opacity:.45}',
      '.cx-ld-tname{font:700 11px/1.2 "DM Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--c,#c6cdd7)}',
      '.cx-ld-big{font:600 28px/1.1 "DM Sans",sans-serif;margin:6px 0 2px}',
      '.cx-ld-big small{font:500 11px/1 "DM Sans",sans-serif;color:#8a93a2;margin-left:4px}',
      '.cx-ld-wins{display:flex;gap:8px;flex-wrap:wrap;font:500 11.5px/1.3 "DM Sans",sans-serif;color:#c6cdd7}',
      '.cx-ld-wins span b{color:#f0f2f5}',
      '.cx-ld-cov{margin:6px 0 0;font:11px/1.4 "DM Sans",sans-serif;color:#8a93a2}',
      '.cx-ld-row{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:10px;margin:0 0 12px}',
      '.cx-ld-card{padding:10px 12px;border:1px solid #2a3040;border-radius:10px;background:#171b22}',
      '.cx-ld-card h3{font:700 11px/1.3 "DM Sans",sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#C9A96E;margin:0 0 6px}',
      '.cx-ld-legend{display:flex;flex-wrap:wrap;gap:4px 12px;font:500 11.5px/1.3 "DM Sans",sans-serif;color:#c6cdd7;margin:4px 0 0}',
      '.cx-ld-legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:-1px}',
      '.cx-ld-latest{margin:0 0 12px}',
      '.cx-ld-list{display:grid;gap:6px;margin:0;padding:0;list-style:none}',
      '.cx-ld-item{padding:8px 10px;border:1px solid #2a3040;border-left:3px solid var(--c,#8a93a2);border-radius:8px;background:#171b22;cursor:pointer}',
      '.cx-ld-item.on{box-shadow:0 0 0 2px #3b82f6}',
      '.cx-ld-ring-on{stroke:#C9A96E !important;stroke-width:2.5;stroke-dasharray:none}',
      '.cx-ld-meta{display:flex;flex-wrap:wrap;gap:4px 12px;font:500 11.5px/1.3 "DM Sans",sans-serif;color:#8a93a2;margin:0 0 3px}',
      '.cx-ld-src{color:#c6cdd7}',
      '.cx-ld-title{margin:0;font:600 14px/1.35 "DM Sans",sans-serif;color:#f0f2f5}',
      '.cx-ld-link{color:inherit;text-decoration:underline;text-underline-offset:2px}',
      '.cx-ld-empty{margin:0;padding:10px 12px;border:1px dashed #3a4252;border-radius:8px;font:13px/1.5 "DM Sans",sans-serif;color:#8a93a2}',
      '.cx-ld-sources{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 14px;margin:0;padding:0;list-style:none;font:12px/1.45 "DM Sans",sans-serif;color:#c6cdd7}',
      '.cx-ld-foot{margin:10px 0 0;padding:8px 0 0;border-top:1px solid #2a3040;font:12px/1.6 "DM Sans",sans-serif;color:#8a93a2}',
      '.cx-ld-foot a{margin-right:10px;color:#c6cdd7}',
      '@media (max-width:1100px){.cx-ld-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.cx-ld-row{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function rangeDays(id) { for (var i = 0; i < RANGES.length; i++) if (RANGES[i][0] === id) return RANGES[i][2]; return 0; }
  function rangeLabel(id) { for (var i = 0; i < RANGES.length; i++) if (RANGES[i][0] === id) return RANGES[i][1]; return id; }

  function inRange(it, rangeId, now) {
    var days = rangeDays(rangeId);
    if (!days) return true;
    var t = itemTime(it);
    if (t == null) return false;
    if (t > now) return true; // upcoming scheduled items (e.g. a closure starting later) are current
    return now - t <= days * 86400000;
  }
  function filtered(opts) {
    opts = opts || {};
    var now = Date.parse(data.generated_at) || Date.now();
    return (data.items || []).filter(function (it) {
      if (!opts.ignoreCat && F.cat !== 'all' && it.category !== F.cat) return false;
      if (!opts.ignoreSource && F.source !== 'all' && it.source_id !== F.source) return false;
      if (!opts.ignoreRange && !inRange(it, F.range, now)) return false;
      return true;
    });
  }
  function countWin(rows, days, now) {
    var n = 0;
    rows.forEach(function (it) {
      var t = itemTime(it);
      if (t == null || t > now) return;
      if (now - t <= days * 86400000) n++;
    });
    return n;
  }

  function chip(label, on, pick) {
    var b = el('button', 'cx-ld-chip' + (on ? ' on' : ''), label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(!!on));
    b.addEventListener('click', pick);
    return b;
  }

  function filters() {
    var wrap = el('div', 'cx-ld-filters');
    var g1 = el('div', 'cx-ld-fgroup');
    g1.appendChild(el('span', 'cx-ld-fk', 'Category'));
    [['all', 'All']].concat(CATS.map(function (c) { return [c[0], c[1]]; })).forEach(function (c) {
      g1.appendChild(chip(c[1], F.cat === c[0], function () { F.cat = c[0]; render(); }));
    });
    wrap.appendChild(g1);
    var g2 = el('div', 'cx-ld-fgroup');
    g2.appendChild(el('span', 'cx-ld-fk', 'Source'));
    g2.appendChild(chip('All', F.source === 'all', function () { F.source = 'all'; render(); }));
    (data.sources || []).forEach(function (s) {
      if (!s || s.status === 'link-only') return;
      var short = String(s.name || s.id).replace(/\s*\(.*\)\s*$/, '');
      g2.appendChild(chip(short, F.source === s.id, function () { F.source = s.id; render(); }));
    });
    wrap.appendChild(g2);
    var g3 = el('div', 'cx-ld-fgroup');
    g3.appendChild(el('span', 'cx-ld-fk', 'Time'));
    RANGES.forEach(function (r) {
      g3.appendChild(chip(r[1], F.range === r[0], function () { F.range = r[0]; render(); }));
    });
    wrap.appendChild(g3);
    return wrap;
  }

  function tiles() {
    var now = Date.parse(data.generated_at) || Date.now();
    var grid = el('div', 'cx-ld-tiles');
    grid.setAttribute('data-ld', 'tiles');
    CATS.forEach(function (c) {
      var rows = (data.items || []).filter(function (it) { return it.category === c[0] && (F.source === 'all' || it.source_id === F.source); });
      var t = el('div', 'cx-ld-tile' + (F.cat !== 'all' && F.cat !== c[0] ? ' off' : ''));
      t.style.setProperty('--c', c[2]);
      t.setAttribute('data-ld-tile', c[0]);
      t.appendChild(el('div', 'cx-ld-tname', c[1]));
      var sel = rows.filter(function (it) { return inRange(it, F.range, now); });
      var big = el('div', 'cx-ld-big', String(sel.length));
      big.appendChild(el('small', '', rangeLabel(F.range).toLowerCase()));
      t.appendChild(big);
      var w = el('div', 'cx-ld-wins');
      [['24 h', 1], ['7 d', 7], ['14 d', 14]].forEach(function (x) {
        var s = el('span', '');
        s.appendChild(document.createTextNode(x[0] + ' '));
        s.appendChild(el('b', '', String(countWin(rows, x[1], now))));
        w.appendChild(s);
      });
      var upcoming = rows.filter(function (it) { var tt = itemTime(it); return tt != null && tt > now; }).length;
      if (upcoming) { var u = el('span', ''); u.appendChild(document.createTextNode('upcoming ')); u.appendChild(el('b', '', String(upcoming))); w.appendChild(u); }
      t.appendChild(w);
      var cov = ((data.categories || []).filter(function (x) { return x.id === c[0]; })[0] || {}).coverage || [];
      var note = cov.join(' · ');
      if (c[0] === 'alerts') note = 'Deschutes Alerts is link only; no feed, so nothing is counted.';
      if (c[0] === 'weather' && !rows.length) note = 'No active alerts. ' + note;
      if (note) t.appendChild(el('p', 'cx-ld-cov', note));
      grid.appendChild(t);
    });
    return grid;
  }

  function trend() {
    var card = el('div', 'cx-ld-card');
    card.setAttribute('data-ld', 'trend');
    card.appendChild(el('h3', '', 'Trend · items per day, last 14 days'));
    var rows = filtered({ignoreRange: true});
    var days = (data.trend || []).map(function (d) { return d.day; });
    var cats = CATS.filter(function (c) { return F.cat === 'all' || F.cat === c[0]; });
    var per = days.map(function (day) {
      var o = {};
      cats.forEach(function (c) { o[c[0]] = 0; });
      return o;
    });
    rows.forEach(function (it) {
      var t = itemTime(it);
      if (t == null) return;
      var day = new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
      var i = days.indexOf(day);
      if (i >= 0 && per[i][it.category] != null) per[i][it.category]++;
    });
    var W = 560, H = 170, L = 26, B = 24, T = 8, R = 6;
    var max = 1;
    per.forEach(function (o) { var s = 0; cats.forEach(function (c) { s += o[c[0]]; }); if (s > max) max = s; });
    var s = svg('svg', {viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Items per day over the last 14 days'});
    var bw = (W - L - R) / Math.max(1, days.length);
    var step = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : 10;
    for (var g = 0; g <= max; g += step) {
      var y = T + (H - T - B) * (1 - g / max);
      s.appendChild(svg('line', {x1: L, x2: W - R, y1: y, y2: y, stroke: 'rgba(255,255,255,.08)'}));
      var tx = svg('text', {x: L - 5, y: y + 3, 'text-anchor': 'end', fill: '#8a93a2', 'font-size': 9});
      tx.textContent = String(g);
      s.appendChild(tx);
    }
    days.forEach(function (day, i) {
      var acc = 0;
      cats.forEach(function (c) {
        var v = per[i][c[0]];
        if (!v) return;
        var h = (H - T - B) * v / max;
        var y = T + (H - T - B) - (H - T - B) * acc / max - h;
        s.appendChild(svg('rect', {x: L + i * bw + bw * 0.18, y: y, width: bw * 0.64, height: h, fill: c[2], rx: 1}));
        acc += v;
      });
      if (i % 2 === 1 || i === days.length - 1) {
        var lb = svg('text', {x: L + i * bw + bw / 2, y: H - 8, 'text-anchor': 'middle', fill: '#8a93a2', 'font-size': 9});
        var p = day.split('-');
        lb.textContent = (p.length === 3 ? (parseInt(p[1], 10) + '/' + parseInt(p[2], 10)) : day);
        s.appendChild(lb);
      }
    });
    card.appendChild(s);
    var lg = el('div', 'cx-ld-legend');
    cats.forEach(function (c) { var sp = el('span', ''); var i = el('i'); i.style.background = c[2]; sp.appendChild(i); sp.appendChild(document.createTextNode(c[1])); lg.appendChild(sp); });
    card.appendChild(lg);
    card.appendChild(el('p', 'cx-ld-cov', 'By each item\'s own date (Pacific time). Older listed items fall outside these 14 days.'));
    return card;
  }

  function bandsList() {
    var card = el('div', 'cx-ld-card');
    card.setAttribute('data-ld', 'bands');
    card.appendChild(el('h3', '', 'Distance from the property · rough bands'));
    var rows = filtered();
    var counts = {};
    BANDS.forEach(function (b) { counts[b[0]] = 0; });
    rows.forEach(function (it) {
      var b = it.band && counts[it.band] != null ? it.band : 'none';
      counts[b]++;
    });
    var ul = el('ul', 'cx-ld-sources');
    BANDS.forEach(function (b) {
      var n = counts[b[0]];
      ul.appendChild(el('li', '', b[1] + ' · ' + n + (n === 1 ? ' item' : ' items')));
    });
    card.appendChild(ul);
    card.appendChild(el('p', 'cx-ld-cov', 'Counts only, from the local feed. No positions are shown.'));
    return card;
  }

  function pickItem(it, li) {
    Array.prototype.forEach.call(document.querySelectorAll('.cx-ld-item.on'), function (n) { n.classList.remove('on'); });
    if (li) li.classList.add('on');
  }

  function latest() {
    var box2 = el('div', 'cx-ld-latest');
    box2.setAttribute('data-ld', 'latest');
    // Dec 8: the list opens on the most recent PAST item. Items dated in the future are listed after it, under "Upcoming".
    var nowL = Date.now();
    var all = filtered().slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    function isUp(it) { var tt = itemTime(it); return tt != null && tt > nowL; }
    var rows = all.filter(function (it) { return !isUp(it); });
    var ups = all.filter(isUp).reverse();
    box2.appendChild(el('h3', 'cx-wn-kicker', 'Latest · ' + rows.length + ' ' + (rows.length === 1 ? 'item' : 'items') + ' · ' +
      (F.cat === 'all' ? 'all categories' : catLabel(F.cat)) + ' · ' + rangeLabel(F.range).toLowerCase()));
    if (!rows.length && !ups.length) {
      var msg = 'No items in this filter.';
      if (F.cat === 'weather') msg = 'Weather: 0 active alerts in this filter.';
      if (F.cat === 'alerts') msg = 'Alerts: Deschutes Alerts is link only; no feed is connected.';
      box2.appendChild(el('p', 'cx-ld-empty', msg));
      return box2;
    }
    var ul = el('ul', 'cx-ld-list');
    function addRows(ul, list) {
    list.forEach(function (it) {
      var li = el('li', 'cx-ld-item');
      li.style.setProperty('--c', catColor(it.category));
      li.setAttribute('data-ld-item', it.category);
      li.setAttribute('data-ld-band', it.band || 'none');
      li.setAttribute('role', 'button');
      li.tabIndex = 0;
      li.addEventListener('click', function (ev) { if (ev.target.closest('a') && /open source/i.test(ev.target.textContent || '')) return; ev.preventDefault(); pickItem(it, li); });
      li.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickItem(it, li); } });
      var m = el('div', 'cx-ld-meta');
      m.appendChild(el('span', '', fmtTime(it.date)));
      m.appendChild(el('span', 'cx-ld-src', it.source || ''));
      m.appendChild(el('span', '', bandLabel(it.band && it.band !== 'none' ? it.band : 'none')));
      if (it.link) m.appendChild(link(it.link, 'Open source ↗'));
      li.appendChild(m);
      var t = el('p', 'cx-ld-title');
      if (it.link && /^https?:\/\//i.test(it.link)) t.appendChild(link(it.link, it.title || ''));
      else t.appendChild(document.createTextNode(it.title || ''));
      li.appendChild(t);
      ul.appendChild(li);
    });
    }
    addRows(ul, rows.slice(0, 25));
    box2.appendChild(ul);
    if (rows.length > 25) box2.appendChild(el('p', 'cx-ld-cov', 'Showing the newest 25 of ' + rows.length + '. The full log is below.'));
    if (ups.length) {
      var uh = el('h3', 'cx-wn-kicker', 'Upcoming · ' + ups.length + ' ' + (ups.length === 1 ? 'item' : 'items') + ' · dated after now, soonest first');
      uh.setAttribute('data-ld', 'upcoming-head');
      box2.appendChild(uh);
      var ul2 = el('ul', 'cx-ld-list');
      ul2.setAttribute('data-ld', 'upcoming');
      addRows(ul2, ups);
      box2.appendChild(ul2);
    }
    return box2;
  }

  function sources() {
    var card = el('div', 'cx-ld-card');
    card.setAttribute('data-ld', 'sources');
    card.appendChild(el('h3', '', 'Updated · per source'));
    var ul = el('ul', 'cx-ld-sources');
    (data.sources || []).forEach(function (s) {
      var li = el('li', '');
      var name = s.link ? link(s.link, s.name) : document.createTextNode(s.name);
      li.appendChild(name);
      var st = s.status === 'link-only' ? 'link only' : (s.status || 'unknown');
      var when = s.fetched_at ? 'updated ' + fmtTime(s.fetched_at) : 'not updated';
      var cnt = s.status === 'link-only' ? '' : ' · ' + s.count + ' ' + (s.count === 1 ? 'item' : 'items');
      li.appendChild(document.createTextNode(' · ' + st + cnt + ' · ' + when));
      ul.appendChild(li);
    });
    card.appendChild(ul);
    return card;
  }

  function footer() {
    var f = el('p', 'cx-ld-foot', 'Sources: ');
    FOOTER.forEach(function (x) { f.appendChild(link(x[1], x[0])); });
    return f;
  }

  function render() {
    if (!box) return;
    box.replaceChildren();
    box.appendChild(el('h2', '', 'Local events dashboard · Sample'));
    if (!data) {
      var message = !LOCAL_VIEWER
        ? 'Live community updates are not connected in this viewer. Use the public sources below for police, wildfire, road, weather and emergency updates.'
        : (failed ? 'The local events feed is not reachable here.' : 'Loading the local events feed…');
      box.appendChild(el('p', 'cx-ld-sub', message));
      box.appendChild(footer());
      return;
    }
    box.appendChild(el('p', 'cx-ld-sub', 'Real items from the local events feed only. Counts use each item\'s own date. Feed read ' + fmtTime(data.generated_at) + '.'));
    box.appendChild(filters());
    box.appendChild(tiles());
    var row = el('div', 'cx-ld-row');
    row.appendChild(trend());
    row.appendChild(bandsList());
    box.appendChild(row);
    box.appendChild(latest());
    box.appendChild(sources());
    box.appendChild(footer());
  }

  function mount() {
    var log = document.querySelector('[data-wn-section="local-events"]');
    if (!log || !K() || !K().api) {
      if (tries++ < 240) setTimeout(mount, 250);
      return;
    }
    css();
    if (!box || !box.isConnected) {
      box = el('section', 'cx-ld');
      box.setAttribute('data-wn-section', 'local-dashboard');
      log.parentNode.insertBefore(box, log);
      var k = log.querySelector('.cx-wn-kicker');
      if (k && /Local events log/.test(k.textContent)) k.textContent = 'Local events log (full list)';
    }
    render();
    load();
    watch();
  }
  // The page redraws its panel (unlock, filters), which drops the dashboard: put it back above the log.
  var watching = false;
  function watch() {
    if (watching || !global.MutationObserver) return;
    var panel = document.getElementById('panel');
    if (!panel) return;
    watching = true;
    new MutationObserver(function () {
      var log = document.querySelector('[data-wn-section="local-events"]');
      if (log && (!box || !box.isConnected)) { tries = 0; mount(); }
    }).observe(panel, {childList: true, subtree: true});
  }
  global.SAFE_LOCAL_DASHBOARD = {
    mountInto: function (host) {
      if (!host || !K() || !K().api) return false;
      css();
      if (!box) {
        box = el('section', 'cx-ld');
        box.setAttribute('data-wn-section', 'local-dashboard');
      }
      if (box.parentNode !== host) host.appendChild(box);
      render();
      load();
      return true;
    }
  };
  mount();
})(window);
