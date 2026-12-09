/* Customer views: the shared kit.
   These pages are the Pass 3 property canvas with a different side panel. The canvas, pins, cones,
   regions, badges, filters, layers, 2D/3D toggle, lock and payload all come from pass3-unlock.js
   (shipped here as customer-engine.js); this file only plugs into its extension point.

   What the customer does is kept in this browser's localStorage as keys, image fractions and the
   words they typed. Report text is never stored: labels are looked up in the unlocked payload each
   time. An addition shows at once, marked "Added by you · in review". There is no review service
   yet, so nothing here ever moves an addition past "in review".

   Nothing is made up: there are no sample events, community updates or reviews. The chat agent
   (Botpress) is not configured for this page, so the corner bubble is a marked placeholder that
   holds no bot id, key or endpoint. Text is assigned with textContent and is not rewritten. */
(function (global) {
  'use strict';
  var CFG = global.SAFE_REVIEW_CONFIG || {};
  var KEY = 'safe-customer-v1:' + String(CFG.lot_key || '');
  // Assess / Monitor / Respond / My Property (Option A). The level only sets how much each tab holds.
  // Jonah, Dec 3 14:01: everything is open up to Level 1; Virtual Patrol is shown as above Level 1.
  var LEVEL = 1;
  var TOP = [
    ['home', 'Home', 'index.html'],
    ['assess', 'Assess', 'customer-assessment.html'],
    ['monitor', 'Monitor', 'customer-monitor.html#today'],
    ['respond', 'Respond', 'customer-respond.html#plan'],
    ['property', 'My Property', 'customer-property.html']
  ];
  var GROUP_OF = {home: 'home', assessment: 'assess', monitor: 'monitor', devices: 'monitor', 'whats-new': 'monitor', respond: 'respond', property: 'property'};
  var SUBNAV = {
    assess: [['findings', 'Findings', 'customer-assessment.html#assessment'], ['questions', 'Questions', 'customer-assessment.html#questions']],
    monitor: [['today', 'Today', 'customer-monitor.html#today'], ['devices', 'Devices', 'customer-devices.html'],
      ['community', 'Community', 'customer-whats-new.html'], ['changes', 'Changes', 'customer-monitor.html#changes'],
      ['patrol', 'Patrol', 'customer-monitor.html#patrol'], ['incidents', 'Incidents', 'customer-monitor.html#incidents']],
    respond: [['plan', 'Action plan', 'customer-respond.html#plan'], ['response', 'Response plan', 'customer-respond.html#response']],
    property: []
  };
  var ASK = /^(please\s+|owner:\s*)?(tell us|confirm|mark|let us know)\b/i;
  var DOORS = {door: 1, overhead_door: 1};
  var A = null, PAGE = null, el = null;
  var BASE = {}, BASE_UN = {};
  var PLACING = null, hintBox = null, navBox = null;
  var K = {};

  // ---------------------------------------------------------------- state
  function fresh() { return {v: 1, adds: [], plan: {}, born: Date.now()}; }
  var mem = null;
  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (raw) { var o = JSON.parse(raw); if (o && o.v === 1 && Array.isArray(o.adds)) { delete o.events; delete o.news; delete o.reviews; return o; } }
    } catch (e) { /* storage unavailable: keep it in memory */ }
    return mem || fresh();
  }
  var S = load();
  function save() {
    mem = S;
    try { global.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* in memory only */ }
  }
  // A small JSON store per tab (Respond, My Property), in this browser only. Nothing is sent anywhere.
  var STORE_MEM = {};
  function store(name) {
    var k = 'safe-amr-v1:' + String(CFG.lot_key || '') + ':' + name;
    return {
      get: function (fallback) {
        try { var raw = global.localStorage.getItem(k); if (raw) return JSON.parse(raw); } catch (e) { /* memory only */ }
        return STORE_MEM[k] !== undefined ? STORE_MEM[k] : fallback;
      },
      set: function (val) {
        STORE_MEM[k] = val;
        try { global.localStorage.setItem(k, JSON.stringify(val)); return true; } catch (e) { return false; }
      }
    };
  }
  function uid() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function changed() {
    save();
    if (!A) return;
    applyAdds();
    syncChrome();
    A.redraw();
  }
  function add(a) {
    if (a.ref) S.adds = S.adds.filter(function (x) { return !(x.kind === a.kind && x.ref === a.ref); });
    if (a.kind === 'place' || a.kind === 'where') S.adds = S.adds.filter(function (x) { return !((x.kind === 'place' || x.kind === 'where') && x.ref === a.ref); });
    a.id = a.id || uid();
    a.ts = Date.now();
    a.stage = a.own ? 'own' : 'review';
    S.adds.push(a);
    changed();
    return a;
  }
  function removeAdd(id) { S.adds = S.adds.filter(function (x) { return x.id !== id; }); changed(); }
  function patchAdd(id, patch) {
    var a = S.adds.find(function (x) { return x.id === id; });
    if (!a) return;
    Object.keys(patch).forEach(function (k) { a[k] = patch[k]; });
    changed();
  }
  function findAdd(kind, ref) { return S.adds.find(function (x) { return x.kind === kind && x.ref === ref; }) || null; }
  function located(key) { return S.adds.find(function (x) { return (x.kind === 'place' || x.kind === 'where') && x.ref === key; }) || null; }
  function inReview() { return S.adds.filter(function (x) { return x.stage === 'review'; }); }

  // ---------------------------------------------------------------- words
  var WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  function word(n, cap) {
    var w = n >= 0 && n <= 10 ? WORDS[n] : String(n);
    return cap ? w.charAt(0).toUpperCase() + w.slice(1) : w;
  }
  function plural(n, one, many) { return n === 1 ? one : (many || one + 's'); }
  function joinList(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }
  function when(ts) {
    var now = new Date(), t = new Date(ts);
    var day = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var diff = Math.round((day(now) - day(t)) / 86400000);
    var time = t.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
    if (diff === 0) return 'Today, ' + time;
    if (diff === 1) return 'Yesterday, ' + time;
    return t.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
  }
  function longDate(iso) {
    var t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
    return isNaN(t.getTime()) ? String(iso || '') : t.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
  }

  // ---------------------------------------------------------------- the report, read from the unlocked payload
  function view() { return A.view(); }
  function baseOf(key) { return BASE[key] || BASE_UN[key] || null; }
  function labelOf(key) { var b = baseOf(key); return b ? b.label : 'this item'; }
  function cameras() { return view().features.filter(function (f) { return f.layer === 'cameras' && f.kind !== 'recorder' && BASE[f.key]; }); }
  function alarmDevices() { return view().features.filter(function (f) { return f.layer === 'zones' && BASE[f.key]; }); }
  function zoneBaseKey(key) {
    var m = /^(.*)~[^~]+$/.exec(key || '');
    return m ? m[1] : null;
  }
  // Fold a duplicate unplaced zone whose key is the other row plus ~… (the two well-pump rows) into one placement item.
  function foldNamedZones(rows) {
    var byKey = {};
    rows.forEach(function (u) { byKey[u.key] = u; });
    return rows.filter(function (u) {
      var base = zoneBaseKey(u.key);
      return !(base && byKey[base]);
    }).map(function (u) {
      var aliases = rows.filter(function (o) { return zoneBaseKey(o.key) === u.key; }).map(function (o) { return o.key; });
      if (!aliases.length) return u;
      var copy = Object.assign({}, u);
      copy.aliases = aliases;
      return copy;
    });
  }
  function placementLocated(u) {
    if (located(u.key)) return true;
    return (u.aliases || []).some(function (k) { return located(k); });
  }
  function namedUnplaced() {
    return foldNamedZones((view().unplaced || []).filter(function (u) { return u.layer === 'zones' && !u.group; }));
  }
  // Devices reviewers left off the image: unplaced cameras or recorders with no pin, plus named ungrouped zones.
  function customerDevices() { return (view().unplaced || []).filter(function (u) { return u.layer === 'cameras' && !u.group; }); }
  function customerPlacements() { return customerDevices().concat(namedUnplaced()); }
  function toPlace() { return customerPlacements().filter(function (u) { return !placementLocated(u); }); }
  function alarmToPlace() { return toPlace().filter(function (u) { return u.layer === 'zones'; }); }
  function alarmCountWord(n) {
    var words = {0:'No',1:'One',2:'Two',3:'Three',4:'Four',5:'Five',6:'Six',7:'Seven',8:'Eight',9:'Nine',10:'Ten',11:'Eleven',12:'Twelve',13:'Thirteen',14:'Fourteen',15:'Fifteen',16:'Sixteen',17:'Seventeen',18:'Eighteen',19:'Nineteen',20:'Twenty'};
    return words[n] || String(n);
  }
  function fillS2Count(text) {
    var n = alarmToPlace().length;
    return String(text || '').replace(/\b(?:Twenty|Nineteen|Eighteen|Seventeen|Sixteen|Fifteen|Fourteen|Thirteen|Twelve|Eleven|Ten|No|\d+)\s+alarm zones\b/i, alarmCountWord(n) + ' alarm zones');
  }
  function flags(f) {
    var facts = f.facts || [];
    return {
      noCam: facts.some(function (x) { return /no camera (covers|view)/i.test(x); }),
      inView: facts.filter(function (x) { return /^In camera view/i.test(x); })[0] || '',
      guess: f.status === 'estimated' && !findAdd('camera', f.key),
      mine: f.mine || ''
    };
  }
  function gaps() {
    return view().features.filter(function (f) { return f.layer === 'zones' && A.feature(f.key) && flags(A.feature(f.key)).noCam; })
      .concat(S.adds.filter(function (a) { return a.kind === 'place' && a.stage === 'report' && A.feature(a.ref) && flags(A.feature(a.ref)).noCam; })
        .map(function (a) { return A.feature(a.ref); }));
  }
  function camerasToCheck() { return cameras().filter(function (c) { return c.status === 'estimated' && !findAdd('camera', c.key); }); }
  var ASKS = null;
  var CUSTOMER_ASK_CAP = 10;
  function asks() {
    if (ASKS) return ASKS;
    ASKS = [];
    view().insights.forEach(function (it) {
      if (it.questions) {
        (it.questions || []).forEach(function (q) {
          var text = q && (q.text || q) || '';
          if (!text) return;
          if (q && q.customer === false) return;
          if (it.id === 'S2' || it.id === 'S2Q') text = fillS2Count(text);
          ASKS.push({id: q.id || (it.id + '.q'), ins: it, text: text, yn: /\b(whether|if)\b/i.test(text), el: it.el, count: q.count_in_finish !== false, options: q.options || null, look_at: q.look_at || '', customer: q.customer !== false});
        });
        return;
      }
      (it.recommendations || []).forEach(function (text, i) {
        var flags = it.customer_ask_flags;
        if (flags && flags[i] === false) return;
        if (ASK.test(text)) ASKS.push({id: it.id + '.' + (i + 1), ins: it, text: text, yn: /\b(whether|if)\b/i.test(text), el: it.el, count: true, customer: !flags || flags[i] !== false});
      });
    });
    if (ASKS.length > CUSTOMER_ASK_CAP) ASKS = ASKS.slice(0, CUSTOMER_ASK_CAP);
    return ASKS;
  }
  function openAsks() { return asks().filter(function (q) { return !findAdd('answer', q.id); }); }
  function asksFor(it) { return asks().filter(function (q) { return q.ins.id === it.id; }); }
  function otherRecs(it) {
    if (it.questions) return it.recommendations || [];
    return (it.recommendations || []).filter(function (text) { return !ASK.test(text); });
  }
  function isTakeaway(it) { return !it || it.role !== 'questions'; }
  function takeaways() { return (view().insights || []).filter(isTakeaway); }
  function infoItems() { return (view().insights || []).filter(function (it) { return it && it.role === 'questions'; }); }
  function groupOf(it) {
    if (asksFor(it).some(function (q) { return !findAdd('answer', q.id); })) return 'input';
    if ((it.geo || []).some(function (g) { return g.key && BASE_UN[g.key] && BASE_UN[g.key].layer === 'zones' && !BASE_UN[g.key].group && !located(g.key); })) return 'input';
    return it.el === 'E' ? 'none' : 'know';
  }

  // ---------------------------------------------------------------- additions drawn with the canvas's own markers
  function inPoly(x, y, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function seenBy(x, y) {
    return view().features.filter(function (f) { return f.layer === 'cameras'; }).map(function (f) { return A.feature(f.key) || f; })
      .filter(function (c) { return (c.shapes || []).some(function (sh) { return sh.t === 'poly' && inPoly(x, y, sh.pts); }); })
      .map(function (c) { return c.label; });
  }
  function outcome(a) {
    if (a.stage !== 'report') return '';
    if (a.kind === 'place') {
      var b = baseOf(a.ref) || {};
      if (!DOORS[b.kind]) return 'It is on your map.';
      var cams = seenBy(a.x, a.y);
      return cams.length ? 'It is in an estimated camera view: ' + cams.join(', ') + '.' : 'No estimated camera view reaches it, so it now counts as alarmed with no camera view.';
    }
    if (a.kind === 'where') return 'A reviewer has your description. It stays off the image because it is indoors.';
    if (a.kind === 'camera') return a.x != null ? 'Its new spot is confirmed, and what it sees was re-checked.' : 'Its spot is confirmed.';
    if (a.kind === 'answer') return 'Your answer is on the report for the takeaway that asked.';
    if (a.kind === 'question') return 'A reviewer has your question.';
    return 'A reviewer added it to your property notes.';
  }
  function titleOf(a) {
    if (a.kind === 'place') return 'You placed: ' + labelOf(a.ref);
    if (a.kind === 'where') return 'You described where this is: ' + labelOf(a.ref);
    if (a.kind === 'camera') return (a.x != null ? 'You moved: ' : 'You confirmed the spot of: ') + labelOf(a.ref);
    if (a.kind === 'answer') return 'You answered a question';
    if (a.kind === 'question') return 'You asked a question';
    if (a.kind === 'photo') return 'You added a photo';
    if (a.kind === 'meet') return 'You set your meeting spot';
    if (a.kind === 'exit') return 'You marked a second way out';
    return 'You added a note';
  }
  var DRAWN = [];
  // Ring the customer's own marker in gold (dashed while in review). The ring sits inside the
  // marker's own group, so it keeps its size on screen the way the canvas's markers do.
  function mark(node, a, f) {
    node.classList.add('mine');
    node.classList.toggle('mine-review', a.stage === 'review');
    var mk = node.querySelector('.mk');
    if (!mk) return;
    mk.parentNode.insertBefore(A.svgEl('circle', {cx: 0, cy: 0, r: 14, 'class': 'cx-ring'}), mk.parentNode.firstChild);
  }
  function applyAdds() {
    DRAWN.forEach(function (key) {
      A.removeFeature(key);
      if (BASE[key]) A.addFeature(BASE[key]);
    });
    DRAWN = [];
    S.adds.forEach(function (a) {
      var b = baseOf(a.ref), f = null;
      if (a.kind === 'place' && b && a.x != null) {
        var facts = a.stage === 'review' ? ['Added by you · in review', 'Which cameras see it is checked after review'] : ['Placed by you', outcome(a)];
        f = {key: a.ref, layer: 'zones', kind: b.kind, label: b.label, sub: b.sub, refs: b.refs || [], facts: facts,
          status: 'yours', mine: a.stage, shapes: [{t: 'pt', pts: [[a.x, a.y]]}]};
      } else if (a.kind === 'camera' && BASE[a.ref]) {
        var c = BASE[a.ref], pt = (c.shapes.filter(function (sh) { return sh.t === 'pt'; })[0] || {pts: [[0, 0]]}).pts[0];
        var dx = a.x != null ? a.x - pt[0] : 0, dy = a.x != null ? a.y - pt[1] : 0;
        f = {};
        Object.keys(c).forEach(function (k) { f[k] = c[k]; });
        f.shapes = c.shapes.map(function (sh) { return {t: sh.t, pts: sh.pts.map(function (p) { return [p[0] + dx, p[1] + dy]; })}; });
        f.facts = [a.stage === 'review' ? (a.x != null ? 'Moved by you · in review' : 'Confirmed by you · in review') : 'Spot confirmed by you']
          .concat((c.facts || []).filter(function (x) { return x !== 'Estimated position'; }));
        f.status = 'yours';
        f.mine = a.stage;
      } else if ((a.kind === 'note' || a.kind === 'photo' || a.kind === 'meet' || a.kind === 'exit') && a.x != null) {
        f = {key: 'mine:' + a.id, layer: 'refs', kind: a.kind, label: a.kind === 'meet' ? 'Your meeting spot' : a.kind === 'exit' ? 'Second way out (yours)' : (a.text || 'Your note'),
          sub: 'Added by you', refs: [], facts: [a.stage === 'review' ? 'Added by you · in review' : a.stage === 'own' ? 'Set by you' : 'Added by you'], mine: a.stage,
          shapes: [{t: 'pt', pts: [[a.x, a.y]]}]};
      }
      if (!f) return;
      mark(A.addFeature(f), a, f);
      DRAWN.push(f.key);
    });
  }

  // ---------------------------------------------------------------- small pieces, in the canvas's own look
  function btn(label, onClick, kind) {
    var b = el('button', 'cx-btn' + (kind ? ' cx-' + kind : ''), label);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function tag(text, kind) { return el('span', 'cx-tag' + (kind ? ' cx-tag-' + kind : ''), text); }
  function row() {
    var r = el('div', 'cx-row');
    Array.prototype.slice.call(arguments).forEach(function (n) { if (n) r.appendChild(n); });
    return r;
  }
  function stages(stage) {
    var steps = ['Added', 'In review', 'In the report'], at = stage === 'report' ? 2 : 1;
    var ol = el('ol', 'cx-stages');
    ol.setAttribute('aria-label', 'Review progress: ' + steps[at]);
    steps.forEach(function (s, i) { var li = el('li', i <= at ? 'on' : '', s); if (i === at) li.setAttribute('aria-current', 'step'); ol.appendChild(li); });
    return ol;
  }
  function bar(pct, label) {
    var b = el('div', 'cx-bar'), f = el('i');
    b.setAttribute('role', 'progressbar'); b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '100');
    b.setAttribute('aria-valuenow', String(pct)); b.setAttribute('aria-label', label);
    f.style.width = pct + '%';
    b.appendChild(f);
    return b;
  }
  function counts(rows) {
    var g = el('div', 'counts');
    rows.forEach(function (r) { var d = el('div'); d.appendChild(el('b', '', String(r[0]))); d.appendChild(el('span', '', r[1])); g.appendChild(d); });
    return g;
  }
  function start(panel, sub, color) {
    panel.replaceChildren();
    panel.style.setProperty('--c', color || '#C9A96E');
    panel.appendChild(el('div', 'sub', sub));
    var tabs = sectionTabs();
    if (tabs) panel.appendChild(tabs);
  }
  function tabs(items, current, pick, label) {
    var box = el('div', 'cx-tabs');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
    items.forEach(function (x) {
      var b = el('button', 'tg' + (current === x[0] ? ' on solo' : ''), x[1]);
      b.type = 'button'; b.setAttribute('aria-pressed', String(current === x[0]));
      b.addEventListener('click', function () { pick(x[0]); });
      box.appendChild(b);
    });
    return box;
  }
  function hashTab(allowed) {
    var h = (global.location.hash || '').slice(1);
    return allowed.indexOf(h) >= 0 ? h : allowed[0];
  }
  function cacheTag() {
    var scripts = document.getElementsByTagName('script'), i, s, m;
    for (i = 0; i < scripts.length; i++) {
      s = scripts[i].getAttribute('src') || '';
      m = s.match(/\?v=[0-9a-f]{6,64}/);
      if (m) return m[0];
    }
    return '';
  }
  // Local page link with the same cache-busting query the scripts use, hash after the query.
  function href(file, hash) {
    var path = file || '', q = '', h = hash || '', cut;
    cut = path.indexOf('#');
    if (cut >= 0) { if (!h) h = path.slice(cut + 1); path = path.slice(0, cut); }
    cut = path.indexOf('?');
    if (cut >= 0) { q = path.slice(cut); path = path.slice(0, cut); }
    if (!q) q = cacheTag();
    if (h && h.charAt(0) === '#') h = h.slice(1);
    return path + q + (h ? '#' + h : '');
  }

  function stillLabel(f, big) {
    var d = A.stillDate(f.key);
    return big && d ? 'Still image from ' + longDate(d) + ' · not live' : 'Still image · not live';
  }
  function stillBox(f, opts) {
    opts = opts || {};
    var el = A.el, big = !!opts.big, box = el('span', 'cx-still' + (big ? ' cx-still-big' : ''));
    if (A.stillDate(f.key) === null) {
      box.classList.add('cx-still-none');
      box.appendChild(el('span', 'cx-still-empty', 'No saved still for this camera'));
      return box;
    }
    var wait = el('span', 'cx-still-empty', 'Opening the still image…');
    box.appendChild(wait);
    A.still(f.key).then(function (url) {
      if (!url) { wait.textContent = 'The still image did not open.'; return; }
      var im = el('img');
      im.alt = 'Still image from ' + f.label + ' (not live)';
      im.src = url;
      box.replaceChildren(im, el('span', 'cx-still-tag', opts.label || stillLabel(f, big)));
    });
    return box;
  }
  // One question from the report: the takeaway bullet as written, and the owner's answer.
  var typing = null;
  function questionBox(q, withHead) {
    var box = el('div', withHead ? 'card cx-q' : 'cx-q');
    if (withHead) {
      box.style.setProperty('--c', A.colors[q.ins.el]);
      var hd = el('div', 'hd'), pill = el('span', 'cx-pill', q.ins.id);
      pill.style.background = A.colors[q.ins.el];
      hd.appendChild(pill); hd.appendChild(el('b', '', q.ins.title));
      hd.addEventListener('click', function () { A.select({t: 'i', id: q.ins.id}); });
      box.appendChild(hd);
    }
    box.appendChild(el('p', '', q.text));
    if (q.look_at) box.appendChild(el('p', 'meta', q.look_at));
    var ans = findAdd('answer', q.id);
    if (ans) {
      box.appendChild(row(tag('Answer: ' + ans.text + (ans.stage === 'review' ? ' · in review' : ' · in the report'), 'mine'),
        btn('Change', function () { removeAdd(ans.id); }, 'quiet')));
    } else if (typing === q.id) {
      var form = el('form', 'cx-inline'), input = el('input', 'cx-input');
      input.type = 'text'; input.setAttribute('aria-label', 'Answer');
      var saveBtn = el('button', 'cx-btn cx-primary', 'Save'); saveBtn.type = 'submit';
      form.appendChild(input); form.appendChild(saveBtn);
      form.appendChild(btn('Cancel', function () { typing = null; A.redraw(); }, 'quiet'));
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (!input.value.trim()) return;
        typing = null;
        add({kind: 'answer', ref: q.id, text: input.value.trim()});
      });
      box.appendChild(form);
      setTimeout(function () { input.focus(); }, 0);
    } else {
      var r = row();
      var opts = (q.options || []).filter(Boolean);
      if (opts.length) opts.forEach(function (v) { r.appendChild(btn(v, function () { add({kind: 'answer', ref: q.id, text: v}); }, 'chip')); });
      else if (q.yn) ['Yes', 'No'].forEach(function (v) { r.appendChild(btn(v, function () { add({kind: 'answer', ref: q.id, text: v}); }, 'chip')); });
      r.appendChild(btn('Not sure', function () { add({kind: 'answer', ref: q.id, text: 'Not sure'}); }, 'chip'));
      r.appendChild(btn('Type an answer', function () { typing = q.id; A.redraw(); }));
      box.appendChild(r);
    }
    return box;
  }
  // The takeaway panel every customer page uses: the report's own text, with its questions set apart.
  function insightPanel(it, panel) {
    // Takeaway pin: headline, the one-sentence finding, and its follow-up. Questions stay on the
    // Questions tab. Nearby-region context is omitted.
    panel.replaceChildren();
    panel.style.setProperty('--c', A.colors[it.el]);
    panel.appendChild(A.back());
    panel.appendChild(el('div', 'sub', A.names[it.el] + ' · ' + it.id));
    panel.appendChild(el('h2', '', it.title));
    panel.appendChild(el('p', 'take', it.id === 'S2' ? fillS2Count(it.takeaway) : it.takeaway));
    if ((it.followup || '').trim()) panel.appendChild(el('p', 'follow', it.followup.trim()));
    return true;
  }
  var toastTimer = null;
  function toast(text) {
    var t = document.getElementById('cx-toast');
    if (!t) { t = el('div', 'cx-toast'); t.id = 'cx-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 4200);
  }
  // Light the given places on the canvas without leaving the current panel.
  function show(keys) {
    A.clearLit();
    keys = keys.filter(function (k) { return A.node(k); });
    keys.forEach(function (k) { var n = A.node(k); n.classList.add('lit'); n.parentNode.appendChild(n); });
    if (keys.length) A.focus(keys);
  }

  // ---------------------------------------------------------------- choosing a spot on the canvas
  function place(label, done) {
    A.setMode('2d');
    PLACING = {label: label, done: done};
    document.getElementById('stage').classList.add('cx-placing');
    hintBox.replaceChildren(el('span', '', label + '. Select a point on the image.'), btn('Cancel', stopPlacing, 'quiet'));
    hintBox.hidden = false;
    if (isPhone()) setIntel(false);   // the map is what the owner taps, so the sheet goes down
  }
  function stopPlacing() {
    PLACING = null;
    document.getElementById('stage').classList.remove('cx-placing');
    hintBox.hidden = true;
    A.redraw();
  }
  function canvasClick(pt) {
    if (!PLACING) return false;
    if (pt.dragged) return true;
    var done = PLACING.done;
    PLACING = null;
    document.getElementById('stage').classList.remove('cx-placing');
    hintBox.hidden = true;
    done(pt.x, pt.y);
    return true;
  }

  // ---------------------------------------------------------------- the chat agent's place in the corner
  // The design puts the Botpress chat agent here. Nobody has configured it for this page, so the
  // bubble opens a marked placeholder: it says what the agent will do and which topic it would open on.
  // It holds no bot id, key, webhook or endpoint, sends nothing and answers nothing.
  var chat = {open: false, topic: null, fab: null, count: null, panel: null, body: null};
  function drawChat() {
    if (!chat.fab) return;
    var open = A ? openAsks().length : 0;
    chat.count.textContent = open ? String(open) : '';
    chat.count.hidden = !open;
    chat.fab.setAttribute('aria-label', 'Open Q&A (Sample, not connected)' + (open ? '. ' + open + ' ' + plural(open, 'question') + ' waiting' : ''));
    if (!chat.open) return;
    var b = chat.body;
    b.replaceChildren();
    b.appendChild(el('p', 'cx-qa-banner cx-chat-note', 'Sample · not connected'));
    b.appendChild(el('p', 'meta', 'This is a Sample of a Q&A chat with the SAFE assistant. Nothing is sent over the network, and no Botpress script, key or URL is loaded.'));
    if (chat.topic) {
      var t = el('div', 'cx-msg cx-bot');
      t.appendChild(el('span', 'cx-chat-lbl', 'It will open on'));
      t.appendChild(el('b', '', chat.topic));
      b.appendChild(t);
    }
    b.appendChild(el('p', 'meta', 'When connected, the assistant can walk through the questions in this report.'));
    var r = row();
    if (open) { var q = el('a', 'cx-btn cx-primary', 'Open ' + open + ' ' + plural(open, 'question') + ' in SAFE Assessment'); q.href = href('customer-assessment.html', 'questions'); r.appendChild(q); }
    if (r.children.length) b.appendChild(r);
  }
  function openChat() {
    if (chat.open) { drawChat(); return; }
    chat.open = true;
    chat.panel.hidden = false;
    chat.fab.hidden = true;
    drawChat();
    chat.panel.focus({preventScroll: true});
  }
  function closeChat() {
    if (!chat.open) return;
    chat.open = false;
    chat.topic = null;
    chat.panel.hidden = true;
    chat.fab.hidden = false;
    drawChat();
  }
  function buildChat() {
    chat.count = el('span', 'cx-count'); chat.count.hidden = true;
    chat.fab = el('button', 'cx-fab'); chat.fab.type = 'button';
    var fabLabel = el('span', 'cx-fab-label');
    fabLabel.appendChild(el('span', 'cx-fab-t', 'Q&A'));
    fabLabel.appendChild(el('span', 'cx-fab-s', 'Sample'));
    chat.fab.appendChild(fabLabel);
    chat.fab.appendChild(chat.count);
    chat.fab.addEventListener('click', function () { chat.topic = null; openChat(); });
    var head = el('div', 'cx-chat-head'), title = el('div');
    title.appendChild(el('b', '', 'SAFE assistant'));
    title.appendChild(el('small', '', 'Sample · not connected'));
    head.appendChild(title); head.appendChild(btn('Close', closeChat, 'quiet'));
    chat.body = el('div', 'cx-log');
    var form = el('form', 'cx-form cx-qa-form'), input = el('input', 'cx-input');
    input.type = 'text'; input.placeholder = 'Message (Sample, not sent)'; input.setAttribute('aria-label', 'Message (Sample, not connected)');
    var send = el('button', 'cx-btn cx-primary', 'Send (mock)'); send.type = 'submit';
    form.appendChild(input); form.appendChild(send);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var text = (input.value || '').trim();
      if (!text || !chat.body) return;
      var you = el('div', 'cx-msg cx-you');
      you.appendChild(el('span', 'cx-chat-lbl', 'You · Sample, not sent'));
      you.appendChild(el('p', '', text));
      chat.body.appendChild(you);
      var bot = el('div', 'cx-msg cx-bot');
      bot.appendChild(el('span', 'cx-chat-lbl', 'SAFE assistant · Sample, not connected'));
      bot.appendChild(el('p', '', 'This Sample is not connected, so nothing was sent and no answer was returned.'));
      chat.body.appendChild(bot);
      input.value = '';
      if (chat.body.scrollTop != null) chat.body.scrollTop = chat.body.scrollHeight;
    });
    chat.panel = el('section', 'cx-chat'); chat.panel.hidden = true; chat.panel.tabIndex = -1;
    chat.panel.setAttribute('data-qa-mock', '1');
    chat.panel.setAttribute('role', 'dialog'); chat.panel.setAttribute('aria-label', 'Q&A (Sample, not connected)');
    chat.panel.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); closeChat(); chat.fab.focus(); } });
    chat.panel.appendChild(head); chat.panel.appendChild(chat.body); chat.panel.appendChild(form);
    chat.panel.appendChild(el('p', 'cx-chat-foot', 'This chat is not monitored for emergencies. In an emergency, call 911.'));
    document.body.appendChild(chat.fab); document.body.appendChild(chat.panel);
  }

  // ---------------------------------------------------------------- page chrome: the page nav and the hint bar
  function syncChrome() {
    var meta = document.getElementById('meta');
    if (meta && PAGE && PAGE.meta) meta.textContent = PAGE.meta();
    drawChat();
  }
  // ---------------------------------------------------------------- the shell
  // The header (title, subtitle, page tabs, View toggle) stays the Pass 3 header. The map fills the
  // rest of the screen, with the dark intel panel on the right (a bottom sheet on a phone) and Hide intel.
  var intel = {open: true, box: null, btn: null, tools: null, main: null};
  var refitGen = 0;
  function isPhone() { return global.matchMedia('(max-width: 900px)').matches; }
  // The side panel animates its width for 300ms. The pin layer is an SVG stretched to the map
  // box, and the canvas only places pins on a window resize. One resize after the animation lets
  // the pins slide sideways and then snap back. Refit on each frame so they stay on the image.
  function refitMap() {
    var gen = ++refitGen;
    var now0 = global.performance && performance.now ? performance.now() : Date.now();
    function frame(now) {
      if (gen !== refitGen) return;
      global.dispatchEvent(new Event('resize'));
      if ((now || Date.now()) - now0 < 360 && global.requestAnimationFrame) global.requestAnimationFrame(frame);
    }
    if (global.requestAnimationFrame) global.requestAnimationFrame(frame);
    setTimeout(function () {
      if (gen !== refitGen) return;
      global.dispatchEvent(new Event('resize'));
    }, 380);
  }
  function placeToggle(open) {
    if (!intel.btn) return;
    if (isPhone() || !open) {
      if (intel.main) intel.main.appendChild(intel.btn);
    } else if (intel.tools) {
      intel.tools.appendChild(intel.btn);
    }
  }
  function setIntel(open) {
    if (!intel.box) return;
    var phone = isPhone();
    intel.open = open;
    intel.box.classList.toggle('hidden', !open && !phone);
    intel.box.classList.toggle('mobile-open', open && phone);
    intel.btn.classList.toggle('panel-open', open && phone);
    if (intel.main) intel.main.classList.toggle('intel-off', !open && !phone);
    intel.btn.setAttribute('aria-expanded', String(open));
    intel.btn.replaceChildren();
    if (!phone) intel.btn.appendChild(el('i'));
    intel.btn.appendChild(document.createTextNode(phone ? (open ? '✕ Hide intel' : '☰ View intel') : (open ? 'Hide intel' : 'View intel')));
    placeToggle(open);
    refitMap();
  }
  function revealIntel() { if (isPhone() && !intel.open) setIntel(true); }
  // Which sub-section this page shows: a page id, or the hash for pages with in-page sections.
  function currentSub() {
    if (!PAGE) return '';
    if (PAGE.id === 'devices') return 'devices';
    if (PAGE.id === 'whats-new') return 'community';
    if (PAGE.sub) return PAGE.sub();
    return '';
  }
  function syncSubnav() {
    var sn = document.querySelector('nav.cx-panel-subs');
    if (!sn) return;
    var cur = currentSub();
    Array.prototype.forEach.call(sn.querySelectorAll('a'), function (a) {
      var on = a.getAttribute('data-sub') === cur;
      a.classList.toggle('on', on); a.classList.toggle('solo', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  // Section links live in the panel (not under the top tabs). Assess already draws its own
  // Assessment / Questions tabs, so it is skipped here.
  function sectionTabs() {
    var group = PAGE ? GROUP_OF[PAGE.id] : '';
    var subs = SUBNAV[group] || [];
    if (!subs.length || (PAGE && PAGE.id === 'assessment')) return null;
    var sn = el('nav', 'cx-tabs cx-subtabs cx-panel-subs');
    sn.setAttribute('aria-label', 'Sections');
    var cur = currentSub();
    subs.forEach(function (s) {
      var a = el('a', 'tg' + (s[0] === cur ? ' on solo' : ''), s[1]);
      a.href = href(s[2]);
      a.setAttribute('data-sub', s[0]);
      if (s[0] === cur) a.setAttribute('aria-current', 'page');
      sn.appendChild(a);
    });
    return sn;
  }
  function refreshRibbon() { /* ribbon removed Dec 3 14:43 */ }
  function buildChrome() {
    var byId = function (id) { return document.getElementById(id); };
    var top = document.querySelector('header.top'), stage = byId('stage'), main = document.querySelector('main.grid');
    intel.main = main;
    navBox = el('nav', 'cx-nav'); navBox.setAttribute('aria-label', 'Home, Assess, Monitor, Respond and My Property');
    var group = PAGE ? GROUP_OF[PAGE.id] : '';
    TOP.forEach(function (p) {
      var a = el('a', 'tg cx-top' + (group === p[0] ? ' on solo' : ''), p[1]);
      a.href = href(p[2]);
      a.setAttribute('data-amr', p[0]);
      if (group === p[0]) a.setAttribute('aria-current', 'page');
      navBox.appendChild(a);
    });
    var lv = el('span', 'cx-level', 'Level ' + LEVEL);
    lv.title = 'SAFE Level 1: aerial imagery and public records. Everything below is open up to Level 1.';
    navBox.appendChild(lv);
    // On a phone the SAFE filters, layers and 2D/3D/Map toggle fold behind one button, so the image comes first.
    var bar = document.querySelector('nav.bar');
    var opts = el('button', 'tg cx-opts', 'Map options'); opts.type = 'button'; opts.setAttribute('aria-expanded', 'false');
    opts.addEventListener('click', function () { var on = bar.classList.toggle('cx-open'); opts.setAttribute('aria-expanded', String(on)); opts.classList.toggle('on', on); });
    navBox.appendChild(opts);
    top.appendChild(navBox);

    intel.box = el('aside', 'intel'); intel.box.id = 'cx-intel';
    intel.tools = el('div', 'cx-intel-tools');
    intel.btn = el('button', ''); intel.btn.id = 'cx-toggle'; intel.btn.type = 'button';
    intel.btn.setAttribute('aria-controls', 'cx-intel');
    intel.btn.addEventListener('click', function () { setIntel(!intel.open); });
    intel.tools.appendChild(intel.btn);
    intel.box.appendChild(intel.tools);
    intel.box.appendChild(byId('panel'));
    intel.box.appendChild(byId('foot'));
    main.appendChild(intel.box);

    var zoom = stage.querySelector('.zoom');
    if (zoom) {
      var full = el('button', 'z-both cx-full', '⛶'); full.type = 'button';
      full.setAttribute('aria-label', 'Full screen'); full.title = 'Full screen';
      full.addEventListener('click', function () {
        var d = global.document;
        if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(function () {});
      });
      zoom.insertBefore(full, zoom.firstChild);
    }
    hintBox = el('div', 'cx-hint'); hintBox.hidden = true; hintBox.setAttribute('role', 'status');
    stage.appendChild(hintBox);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && PLACING) stopPlacing(); });
    setIntel(!isPhone());
    var mq = global.matchMedia('(max-width: 900px)');
    var again = function () { setIntel(!mq.matches); };
    if (mq.addEventListener) mq.addEventListener('change', again); else if (mq.addListener) mq.addListener(again);
  }
  function boot() {
    view().features.forEach(function (f) { BASE[f.key] = f; });
    (view().unplaced || []).forEach(function (u) { if (u.key && !BASE[u.key]) BASE_UN[u.key] = u; });
    document.getElementById('app').classList.add('cx');
    // A page that is not about the takeaways leaves their badges, and the SAFE filter that sorts them, off the image.
    if (PAGE && PAGE.badges === false) document.getElementById('app').classList.add('cx-nobadges');
    // A page may set its own look (the SAFE Assessment draws pins only, with the map on the other side).
    if (PAGE && PAGE.cls) String(PAGE.cls).split(/\s+/).filter(Boolean).forEach(function (c) { document.getElementById('app').classList.add(c); });
    if (PAGE) {
      document.getElementById('page-label').textContent = PAGE.title;
      document.title = PAGE.title + ' · ' + A.shown;
      document.getElementById('foot').textContent = 'SAFE · observations from the alarm system and an aerial image, not an inspection · in an emergency, call 911';
      if (PAGE.layers) A.showLayers(PAGE.layers);
    }
    buildChrome();
    buildChat();
    applyAdds();
    syncChrome();
    if (PAGE && PAGE.ready) PAGE.ready();
    A.redraw();
  }

  global.SAFE_PASS3_EXT = {
    ready: function (api) { A = api; el = api.el; K.api = api; boot(); },
    overview: function () { return A && PAGE && PAGE.overview ? PAGE.overview(A.panel()) : false; },
    insight: function (it) { revealIntel(); return A ? (PAGE && PAGE.insight ? PAGE.insight(it, A.panel()) : insightPanel(it, A.panel())) : false; },
    feature: function (f) { revealIntel(); return A && PAGE && PAGE.feature ? PAGE.feature(f, A.panel()) : false; },
    canvasClick: canvasClick
  };

  K.page = function (def) { PAGE = def; };
  K.state = function () { return S; };
  K.add = add; K.removeAdd = removeAdd; K.patchAdd = patchAdd; K.findAdd = findAdd; K.located = located;
  K.inReview = inReview; K.changed = changed;
  K.word = word; K.plural = plural; K.joinList = joinList; K.when = when; K.longDate = longDate;
  K.baseOf = baseOf; K.labelOf = labelOf; K.cameras = cameras; K.alarmDevices = alarmDevices; K.namedUnplaced = namedUnplaced;
  K.customerDevices = customerDevices; K.customerPlacements = customerPlacements; K.toPlace = toPlace; K.alarmToPlace = alarmToPlace; K.fillS2Count = fillS2Count; K.flags = flags; K.gaps = gaps; K.camerasToCheck = camerasToCheck;
  K.asks = asks; K.openAsks = openAsks; K.asksFor = asksFor; K.otherRecs = otherRecs; K.groupOf = groupOf; K.isTakeaway = isTakeaway; K.takeaways = takeaways; K.infoItems = infoItems;
  K.titleOf = titleOf; K.outcome = outcome;
  K.btn = btn; K.tag = tag; K.row = row; K.stages = stages; K.bar = bar; K.counts = counts; K.start = start; K.toast = toast; K.show = show;
  K.tabs = tabs; K.hashTab = hashTab; K.href = href; K.stillBox = stillBox; K.stillLabel = stillLabel; K.questionBox = questionBox; K.insightPanel = insightPanel;
  K.place = place; K.stopPlacing = stopPlacing; K.placing = function () { return !!PLACING; };
  K.setIntel = setIntel;
  K.store = store; K.level = LEVEL; K.refreshRibbon = refreshRibbon; K.syncSubnav = syncSubnav;
  K.view = view;
  K.chat = {
    open: function () { chat.topic = null; openChat(); },
    about: function (title) { chat.topic = title || null; openChat(); }
  };
  global.SAFE_CUSTOMER = K;
})(window);
