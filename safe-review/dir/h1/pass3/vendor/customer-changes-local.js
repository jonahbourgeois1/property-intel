/* Local-viewer only: Monitor · Changes as a property change log on the 2D map (mockup, Jonah Dec 7 14:26).
   Replaces the "No comparison yet" Changes drawer with:
   - a summary at the top: since last visit (this browser) and since last capture;
   - filter chips by category: Imagery, Property, Devices, Report;
   - a timeline, newest first; each entry has a date, a category, a one-line description and its source;
     clicking an entry highlights the affected existing region outline on the map;
   - an imagery before/after compare on the map (slider or toggle) and a list of capture dates.
   Real entries come only from data on hand: the capture date, browser-saved Respond action-plan
   statuses, answered Assess questions, the My Property log, and the device roster as it stands.
   Everything else is marked "Sample". No second capture is on hand, so the compare shows the same
   aerial on both sides with a Sample tag. No camera images. Nothing is fetched or uploaded. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var CFG = global.SAFE_REVIEW_CONFIG || {};
  var LOT = String(CFG.lot_key || '');
  var VISIT_KEY = 'safe-changes-visit-v1:' + LOT;
  var CATS = ['Imagery', 'Property', 'Devices', 'Report'];
  var CAT_COLOR = {Imagery: '#a78bfa', Property: '#7fbf7f', Devices: '#60a5fa', Report: '#e0b25c'};
  var state = {filter: 'all', selected: null, compare: false, mode: 'slider', split: 50, show: 'split', visit: null};

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function view() { return (K && K.api && K.api.view && K.api.view()) || {}; }
  function lot() { return String((global.SAFE_REVIEW_CONFIG || {}).lot_key || ''); }
  function lsGet(key, fb) { try { var r = global.localStorage.getItem(key); return r ? JSON.parse(r) : fb; } catch (e) { return fb; } }
  function lsSet(key, v) { try { global.localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* memory only */ } }
  function fmtDate(ts) {
    var d = new Date(ts); if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'});
  }
  function longDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.toLocaleDateString(undefined, {month: 'long', day: 'numeric', year: 'numeric'});
  }
  function captureDate() { var v = view(); return (v.imagery && v.imagery.survey_date) || ''; }

  // ------------------------------------------------------------------ visits (this browser)
  function visitInfo() {
    if (state.visit) return state.visit;
    var key = 'safe-changes-visit-v1:' + lot();
    var v = lsGet(key, null) || {};
    var now = Date.now();
    state.visit = {prev: v.last || null, now: now};
    lsSet(key, {last: now, prev: v.last || null});
    return state.visit;
  }

  // ------------------------------------------------------------------ real entries from data on hand
  function planStatuses() { try { return (K.store && K.store('plan').get({})) || {}; } catch (e) { return {}; } }
  function kitAdds() { var s = lsGet('safe-customer-v1:' + lot(), null); return (s && Array.isArray(s.adds)) ? s.adds : []; }
  function propertyLog() { try { var d = K.store && K.store('property').get(null); return (d && Array.isArray(d.log)) ? d.log : []; } catch (e) { return []; } }
  function takeawayById(id) { return (K.takeaways ? K.takeaways() : []).filter(function (t) { return t.id === id; })[0] || null; }
  function highlightFor(id) {
    var t = takeawayById(id); var h = (t && t.highlight) || {};
    return Array.isArray(h.keys) ? h.keys.filter(function (k) { return /^region:/.test(k); }) : [];
  }
  var STATUS_LABEL = {open: 'Open', done: 'Done', na: 'Not applicable'};

  function realEntries() {
    var out = [];
    var sd = captureDate();
    if (sd) {
      out.push({id: 'cap', cat: 'Imagery', real: true, date: longDay(sd), sort: Date.parse(sd + 'T12:00:00') || 0,
        desc: 'Aerial capture on record. This is the baseline for later comparisons.',
        source: 'Aerial imagery capture date in this report', regions: []});
    }
    var plan = planStatuses();
    Object.keys(plan).forEach(function (id) {
      var st = plan[id];
      if (!st || st === 'open') return;
      var t = takeawayById(id);
      out.push({id: 'plan-' + id, cat: 'Report', real: true, date: 'Saved in this browser · no date kept', sort: 0,
        desc: 'Action-plan item ' + id + (t ? ' · ' + t.title : '') + ' marked ' + (STATUS_LABEL[st] || st) + '.',
        source: 'Respond · Action plan status, saved in this browser', regions: highlightFor(id)});
    });
    kitAdds().forEach(function (a) {
      if (a.kind !== 'answer') return;
      var q = (K.asks ? K.asks() : []).filter(function (x) { return x.id === a.ref; })[0];
      out.push({id: 'ans-' + a.ref, cat: 'Report', real: true, date: a.ts ? fmtDate(a.ts) : 'Saved in this browser', sort: a.ts || 0,
        desc: 'Question ' + a.ref + ' answered' + (q && q.text ? ': ' + q.text : '') + '.',
        source: 'Assess · Questions, saved in this browser', regions: []});
    });
    propertyLog().forEach(function (e, i) {
      out.push({id: 'plog-' + i, cat: 'Property', real: true, date: e.ts ? fmtDate(e.ts) : '', sort: e.ts || 0,
        desc: String(e.text || ''), source: 'My Property · Change log, saved in this browser', regions: []});
    });
    var cams = K.cameras ? K.cameras().length : 0, zones = K.alarmDevices ? K.alarmDevices().length : 0;
    if (cams || zones) {
      out.push({id: 'roster', cat: 'Devices', real: true, date: 'Current roster · no date recorded', sort: 0,
        desc: cams + ' cameras and ' + zones + ' alarm devices on the map. No earlier roster to compare, so no device changes are listed.',
        source: 'Alarm system device roster in this report', regions: []});
    }
    return out;
  }

  // ------------------------------------------------------------------ sample entries (always tagged Sample)
  function sampleEntries() {
    var S = 'Sample · no second capture';
    return [
      {id: 's-roof', cat: 'Imagery', real: false, type: 'Roof and structure', date: S,
        desc: 'A roof or structure change would be outlined here once a second aerial capture is compared.',
        source: 'Sample entry · imagery comparison not run', regions: ['region:r36']},
      {id: 's-veg', cat: 'Imagery', real: false, type: 'Vegetation near the house', date: S,
        desc: 'Vegetation growth or clearing around the house would be outlined here.',
        source: 'Sample entry · imagery comparison not run', regions: ['region:r104', 'region:r34', 'region:r169']},
      {id: 's-new', cat: 'Imagery', real: false, type: 'New structures or pavement', date: S,
        desc: 'A new structure or new paving would be outlined here.',
        source: 'Sample entry · imagery comparison not run', regions: ['region:rr-h1-driveway']},
      {id: 's-water', cat: 'Imagery', real: false, type: 'Water and irrigation', date: S,
        desc: 'A change in lawns or irrigation would be outlined here.',
        source: 'Sample entry · imagery comparison not run', regions: ['region:rr-h1-lawn-court-house', 'region:rr-h1-lawn-east']},
      {id: 's-dev', cat: 'Devices', real: false, type: 'Devices added, removed or offline', date: 'Sample',
        desc: 'A device added, removed or gone offline would be listed here. No earlier roster to compare.',
        source: 'Sample entry · no earlier device roster', regions: []},
      {id: 's-rep', cat: 'Report', real: false, type: 'Report changes', date: 'Sample',
        desc: 'A takeaway updated between report versions would be listed here.',
        source: 'Sample entry · one report version on hand', regions: []}
    ];
  }

  function allEntries() {
    var list = realEntries().concat(sampleEntries());
    // newest first: dated real entries by date, then undated real, then samples in listed order
    var dated = list.filter(function (e) { return e.real && e.sort; }).sort(function (a, b) { return b.sort - a.sort; });
    var undated = list.filter(function (e) { return e.real && !e.sort; });
    var samples = list.filter(function (e) { return !e.real; });
    return dated.concat(undated, samples);
  }

  // ------------------------------------------------------------------ region highlight (existing outlines only)
  function clearRegions() {
    document.querySelectorAll('svg.overlay g.ft.cx-chg-hl').forEach(function (n) { n.classList.remove('cx-chg-hl'); });
    document.querySelectorAll('svg.overlay g.L.cx-chg-on').forEach(function (n) { n.classList.remove('cx-chg-on'); });
  }
  function highlightRegions(keys) {
    clearRegions();
    var found = 0;
    (keys || []).forEach(function (k) {
      var n = K.api && K.api.node && K.api.node(k);
      if (!n) return;
      n.classList.add('cx-chg-hl');
      if (n.parentNode && n.parentNode.classList) n.parentNode.classList.add('cx-chg-on');
      found++;
    });
    return found;
  }

  // ------------------------------------------------------------------ css
  function css() {
    if (document.getElementById('cx-chg-css')) return;
    var s = el('style'); s.id = 'cx-chg-css';
    s.textContent = [
      'svg.overlay g.L.regions.cx-chg-on{display:inline!important}',
      'svg.overlay g.L.regions.cx-chg-on > g.ft{display:none!important}',
      'svg.overlay g.L.regions.cx-chg-on > g.ft.cx-chg-hl{display:inline!important}',
      'svg.overlay g.ft.cx-chg-hl polygon,svg.overlay g.ft.cx-chg-hl polyline{stroke:#f7d98a!important;stroke-width:5px!important;fill:rgba(241,196,84,.22)!important}',
      '.cx-chg{display:grid;gap:12px;font:13px/1.45 "DM Sans",sans-serif;color:#e8e4da}',
      '.cx-chg h3{margin:0;font:600 17px/1.3 "DM Sans",sans-serif;color:#f3efe6}',
      '.cx-chg h4{margin:4px 0 0;font:700 11px/1.3 "DM Sans",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#b9b2a3}',
      '.cx-chg-sum{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      '.cx-chg-card{padding:8px 10px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:rgba(255,255,255,.04)}',
      '.cx-chg-card b{display:block;font-size:12px;color:#f1e3c4;margin-bottom:2px}',
      '.cx-chg-card span{display:block;font-size:12px;color:#cfc8ba}',
      '.cx-chg-chips{display:flex;flex-wrap:wrap;gap:6px}',
      '.cx-chg-chip{border:1px solid rgba(255,255,255,.18);background:transparent;color:#d9d3c6;border-radius:999px;padding:3px 10px;font:600 12px/1.4 "DM Sans",sans-serif;cursor:pointer}',
      '.cx-chg-chip.on{background:rgba(201,169,110,.2);border-color:rgba(201,169,110,.75);color:#f1e3c4}',
      '.cx-chg-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}',
      '.cx-chg-item{display:block;width:100%;text-align:left;cursor:pointer;padding:8px 10px 8px 12px;border:1px solid #2a3040;border-left:3px solid var(--c,#8a93a2);border-radius:8px;background:#171b22;color:#e8e4da;font:13px/1.4 "DM Sans",sans-serif}',
      '.cx-chg-item:hover{border-color:#4b5568}',
      '.cx-chg-item.sel{box-shadow:0 0 0 2px #c9a96e}',
      '.cx-chg-top{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:3px}',
      '.cx-chg-date{font:600 11.5px/1.3 "DM Sans",sans-serif;color:#cfc8ba}',
      '.cx-chg-cat{font:700 10px/1.3 "DM Sans",sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--c,#c6cdd7);border:1px solid var(--c,#c6cdd7);border-radius:999px;padding:1px 7px}',
      '.cx-chg-tag{font:700 10px/1.3 "DM Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase;border-radius:4px;padding:1px 6px}',
      '.cx-chg-tag.sample{background:rgba(224,178,92,.18);border:1px dashed #e0b25c;color:#f1d49a}',
      '.cx-chg-tag.real{background:rgba(127,191,127,.16);border:1px solid #7fbf7f;color:#cdeed0}',
      '.cx-chg-type{font-weight:600;color:#f3efe6}',
      '.cx-chg-desc{display:block}',
      '.cx-chg-src{display:block;margin-top:3px;font-size:11.5px;color:#9aa1ad}',
      '.cx-chg-region{display:block;margin-top:3px;font-size:11.5px;color:#f1e3c4}',
      '.cx-chg-caps{list-style:none;margin:0;padding:0;display:grid;gap:4px}',
      '.cx-chg-caps li{display:flex;justify-content:space-between;gap:8px;padding:6px 8px;border:1px solid rgba(255,255,255,.1);border-radius:6px}',
      '.cx-chg-btn{border:1px solid rgba(201,169,110,.7);background:rgba(201,169,110,.14);color:#f1e3c4;border-radius:7px;padding:5px 10px;font:600 12px/1.3 "DM Sans",sans-serif;cursor:pointer}',
      '.cx-chg-btn.quiet{border-color:rgba(255,255,255,.2);background:transparent;color:#d9d3c6}',
      '.cx-chg-btn.on{background:rgba(201,169,110,.32)}',
      '.cx-chg-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.cx-chg-note{margin:0;font-size:12px;color:#b9b2a3}',
      /* compare on the map */
      '.cx-chg-cmp{position:absolute;inset:0;z-index:18;pointer-events:none}',
      '.cx-chg-cmp[hidden]{display:none}',
      '.cx-chg-cmp-line{position:absolute;top:0;bottom:0;width:3px;margin-left:-1.5px;background:#f7d98a;box-shadow:0 0 0 1px rgba(0,0,0,.45)}',
      '.cx-chg-cmp-handle{position:absolute;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#f7d98a;color:#1b1b1b;display:flex;align-items:center;justify-content:center;font:700 14px/1 "DM Sans",sans-serif;pointer-events:auto;cursor:ew-resize;box-shadow:0 2px 8px rgba(0,0,0,.5);touch-action:none}',
      '.cx-chg-cmp-range{position:absolute;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;opacity:0;pointer-events:auto;cursor:ew-resize}',
      '.cx-chg-cmp-lab{position:absolute;bottom:calc(var(--hub-strip,150px) + 62px);padding:5px 9px;border-radius:7px;background:rgba(18,22,27,.88);border:1px solid rgba(255,255,255,.16);color:#f0ece2;font:600 12px/1.3 "DM Sans",sans-serif;white-space:nowrap}',
      '.cx-chg-cmp-lab.left{right:calc(50% + 6px)}',
      '.cx-chg-cmp-lab.right{left:calc(50% + 6px)}',
      '.cx-chg-cmp-lab .cx-chg-tag{margin-left:6px}',
      '.cx-chg-cmp-bar{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--hub-strip,150px) + 14px);display:flex;gap:6px;align-items:center;padding:6px 8px;border-radius:9px;background:rgba(18,22,27,.9);border:1px solid rgba(255,255,255,.16);pointer-events:auto}',
      '.cx-chg-tint{position:absolute;top:0;bottom:0;right:0;background:rgba(120,140,170,.10)}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ compare overlay on the map
  var cmp = null;
  function stage() { return document.getElementById('stage'); }
  function buildCompare() {
    var st = stage(); if (!st) return null;
    if (cmp && cmp.isConnected) return cmp;
    cmp = el('div', 'cx-chg-cmp');
    cmp.hidden = true;
    cmp.setAttribute('aria-label', 'Before and after aerial compare');
    var tint = el('div', 'cx-chg-tint');
    var line = el('div', 'cx-chg-cmp-line');
    var handle = el('div', 'cx-chg-cmp-handle', '↔');
    handle.setAttribute('aria-hidden', 'true');
    var range = document.createElement('input');
    range.type = 'range'; range.min = '5'; range.max = '95'; range.value = String(state.split);
    range.className = 'cx-chg-cmp-range';
    range.setAttribute('aria-label', 'Move the before and after divider');
    var left = el('div', 'cx-chg-cmp-lab left');
    var right = el('div', 'cx-chg-cmp-lab right');
    var bar = el('div', 'cx-chg-cmp-bar');
    var bSlider = el('button', 'cx-chg-btn', 'Slider'); bSlider.type = 'button';
    var bToggle = el('button', 'cx-chg-btn', 'Toggle'); bToggle.type = 'button';
    var bBefore = el('button', 'cx-chg-btn quiet', 'Before'); bBefore.type = 'button';
    var bAfter = el('button', 'cx-chg-btn quiet', 'After'); bAfter.type = 'button';
    var bClose = el('button', 'cx-chg-btn quiet', 'Close compare'); bClose.type = 'button';
    [bSlider, bToggle, bBefore, bAfter, bClose].forEach(function (b) { bar.appendChild(b); });
    [tint, line, handle, range, left, right, bar].forEach(function (n) { cmp.appendChild(n); });
    st.appendChild(cmp);
    cmp.__ = {tint: tint, line: line, handle: handle, range: range, left: left, right: right, bSlider: bSlider, bToggle: bToggle, bBefore: bBefore, bAfter: bAfter};
    var drag = null;
    handle.addEventListener('pointerdown', function (ev) {
      var r = cmp.getBoundingClientRect();
      drag = {left: r.left, width: r.width || 1};
      try { handle.setPointerCapture(ev.pointerId); } catch (e) { /* optional */ }
      ev.preventDefault();
    });
    handle.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      state.split = Math.max(5, Math.min(95, Math.round((ev.clientX - drag.left) / drag.width * 100)));
      paintCompare();
    });
    function endDrag() { drag = null; }
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    range.addEventListener('input', function () { state.split = Number(range.value); paintCompare(); });
    bSlider.addEventListener('click', function () { state.mode = 'slider'; paintCompare(); });
    bToggle.addEventListener('click', function () { state.mode = 'toggle'; state.show = 'before'; paintCompare(); });
    bBefore.addEventListener('click', function () { state.show = 'before'; paintCompare(); });
    bAfter.addEventListener('click', function () { state.show = 'after'; paintCompare(); });
    bClose.addEventListener('click', function () { state.compare = false; paintCompare(); renderPanel(); });
    return cmp;
  }
  function setLab(n, text, sample) {
    n.replaceChildren();
    n.appendChild(document.createTextNode(text));
    if (sample) n.appendChild(el('span', 'cx-chg-tag sample', 'Sample'));
  }
  function paintCompare() {
    var c = buildCompare(); if (!c) return;
    c.hidden = !state.compare;
    if (!state.compare) return;
    var x = c.__, sd = longDay(captureDate());
    var slider = state.mode === 'slider';
    x.bSlider.classList.toggle('on', slider);
    x.bToggle.classList.toggle('on', !slider);
    x.bBefore.hidden = slider; x.bAfter.hidden = slider;
    x.bBefore.classList.toggle('on', state.show === 'before');
    x.bAfter.classList.toggle('on', state.show === 'after');
    var pct = slider ? state.split : (state.show === 'before' ? 100 : 0);
    x.line.hidden = !slider; x.handle.hidden = !slider; x.range.hidden = !slider;
    x.line.style.left = pct + '%'; x.handle.style.left = pct + '%';
    x.range.value = String(state.split);
    // Right side (or "After" in toggle) is where the second capture would be; none is on hand.
    x.tint.style.left = pct + '%';
    x.tint.hidden = pct >= 100;
    x.left.hidden = !slider && state.show === 'after';
    x.right.hidden = !slider && state.show === 'before';
    setLab(x.left, 'Before · ' + sd + ' · on record', false);
    setLab(x.right, 'After · second capture not pulled', true);
  }

  // ------------------------------------------------------------------ panel
  // Dec 8 09:03: the Changes tab opens in the left panel (.cx-hub-changes), like Activity. The right drawer is kept
  // as a fallback for older hub builds.
  function drawer() {
    var a = document.getElementById('app');
    var left = document.querySelector('aside.cx-hub-changes');
    if (left && a && a.classList.contains('cx-hub-on-changes') && getComputedStyle(left).display !== 'none') return left;
    var d = document.querySelector('.cx-hub-drawer');
    if (!d || d.hidden) return null;
    var head = d.querySelector('.cx-hub-head');
    if (!head || !/^\s*changes/i.test(head.textContent || '')) return null;
    return d;
  }
  function panelBody(d) {
    return d.querySelector('.cx-hub-changes-body') || d.querySelector('.cx-hub-drawer-body');
  }
  function summaryCard(title, lines) {
    var c = el('div', 'cx-chg-card');
    c.appendChild(el('b', '', title));
    lines.forEach(function (t) { c.appendChild(el('span', '', t)); });
    return c;
  }
  function renderPanel() {
    var d = drawer(); if (!d) return;
    var body = panelBody(d); if (!body) return;
    css();
    var entries = allEntries();
    var visit = visitInfo();
    var root = el('div', 'cx-chg');
    root.setAttribute('data-chg-panel', '1');
    root.appendChild(el('div', 'cx-chg-kicker', 'Property change log · mockup'));
    root.firstChild.style.cssText = 'font:700 10px/1.3 "DM Sans",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#b9b2a3';
    root.appendChild(el('h3', '', 'Changes over time'));

    var sinceVisit;
    if (!visit.prev) sinceVisit = 'First visit in this browser. Later visits will count changes from now.';
    else {
      var n = entries.filter(function (e) { return e.real && e.sort && e.sort > visit.prev; }).length;
      sinceVisit = n ? n + ' dated ' + (n === 1 ? 'change' : 'changes') + ' since ' + fmtDate(visit.prev) + '.' : 'No dated changes since ' + fmtDate(visit.prev) + '.';
    }
    var sum = el('div', 'cx-chg-sum');
    sum.appendChild(summaryCard('Since last visit', [sinceVisit]));
    sum.appendChild(summaryCard('Since last capture', ['Last aerial capture ' + longDay(captureDate()) + '. No newer capture on hand, so no imagery changes are measured.']));
    root.appendChild(sum);

    // filters
    var chips = el('div', 'cx-chg-chips');
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Filter changes by category');
    [['all', 'All']].concat(CATS.map(function (c) { return [c, c]; })).forEach(function (c) {
      var count = c[0] === 'all' ? entries.length : entries.filter(function (e) { return e.cat === c[0]; }).length;
      var b = el('button', 'cx-chg-chip' + (state.filter === c[0] ? ' on' : ''), c[1] + ' · ' + count);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.filter === c[0]));
      b.addEventListener('click', function () { state.filter = c[0]; renderPanel(); });
      chips.appendChild(b);
    });
    root.appendChild(chips);

    // timeline
    root.appendChild(el('h4', '', 'Timeline · newest first'));
    var ul = el('ul', 'cx-chg-list');
    entries.filter(function (e) { return state.filter === 'all' || e.cat === state.filter; }).forEach(function (e) {
      var li = el('li', '');
      var b = el('button', 'cx-chg-item' + (state.selected === e.id ? ' sel' : ''));
      b.type = 'button';
      b.setAttribute('data-chg', e.id);
      b.style.setProperty('--c', CAT_COLOR[e.cat]);
      var top = el('div', 'cx-chg-top');
      top.appendChild(el('span', 'cx-chg-date', e.date));
      top.appendChild(el('span', 'cx-chg-cat', e.cat));
      top.appendChild(el('span', 'cx-chg-tag ' + (e.real ? 'real' : 'sample'), e.real ? 'On record' : 'Sample'));
      b.appendChild(top);
      var desc = el('span', 'cx-chg-desc');
      if (e.type) { desc.appendChild(el('span', 'cx-chg-type', e.type + ' · ')); }
      desc.appendChild(document.createTextNode(e.desc));
      b.appendChild(desc);
      b.appendChild(el('span', 'cx-chg-src', 'Source: ' + e.source));
      if (state.selected === e.id) {
        var n = highlightRegions(e.regions);
        b.appendChild(el('span', 'cx-chg-region', e.regions.length && n ? 'Outlined on the map.' : 'No region outline on record for this entry.'));
      }
      b.addEventListener('click', function () {
        state.selected = state.selected === e.id ? null : e.id;
        if (!state.selected) clearRegions();
        renderPanel();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    root.appendChild(ul);
    if (state.selected == null) clearRegions();

    // imagery compare
    root.appendChild(el('h4', '', 'Imagery · before and after'));
    var caps = el('ul', 'cx-chg-caps');
    var li1 = el('li', ''); li1.appendChild(el('span', '', longDay(captureDate()))); li1.appendChild(el('span', 'cx-chg-tag real', 'On record'));
    var li2 = el('li', ''); li2.appendChild(el('span', '', 'Second capture · not pulled')); li2.appendChild(el('span', 'cx-chg-tag sample', 'Sample'));
    caps.appendChild(li1); caps.appendChild(li2);
    root.appendChild(caps);
    var row = el('div', 'cx-chg-row');
    var cb = el('button', 'cx-chg-btn' + (state.compare ? ' on' : ''), state.compare ? 'Hide before/after on map' : 'Show before/after on map');
    cb.type = 'button';
    cb.addEventListener('click', function () { state.compare = !state.compare; paintCompare(); renderPanel(); });
    row.appendChild(cb);
    root.appendChild(row);
    root.appendChild(el('p', 'cx-chg-note', 'Only one aerial capture is on hand (' + longDay(captureDate()) + '). Both sides of the compare show that same image; the "after" side is a Sample until a second capture is pulled.'));
    root.appendChild(el('p', 'cx-chg-note', 'Entries marked Sample are placeholders for the layout. They are not detected changes.'));

    body.replaceChildren(root);
    // bottom map note from the hub
    var note = document.querySelector('.cx-hub-note');
    if (note && /No comparison yet/.test(note.textContent || '')) note.textContent = 'Changes: one aerial capture on record (' + longDay(captureDate()) + '). Entries marked Sample are placeholders.';
  }

  function changesOpen() { var a = document.getElementById('app'); return !!(a && a.classList.contains('cx-hub-on-changes')) || !!drawer(); }
  function tick() {
    if (drawer()) {
      var body = panelBody(drawer());
      if (body && !body.querySelector(':scope > [data-chg-panel]')) renderPanel();
    } else {
      if (state.selected || document.querySelector('svg.overlay g.ft.cx-chg-hl')) { state.selected = null; clearRegions(); }
      if (state.compare) { state.compare = false; paintCompare(); }
    }
  }
  if (global.MutationObserver) {
    var queued = false;
    new MutationObserver(function () {
      if (queued) return; queued = true;
      setTimeout(function () { queued = false; tick(); }, 30);
    }).observe(document.documentElement, {childList: true, subtree: true});
  }
  setTimeout(tick, 400);
})(window);
