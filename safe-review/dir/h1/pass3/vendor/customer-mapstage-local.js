/* Local-viewer only: Monitor and Respond centred on the map (mockups, Jonah Dec 4 12:21 and 12:23).
   Monitor: the full 2D map stage (high-res aerial + pins) with the Monitor subtabs
   (Today, Devices, Community, Changes, Patrol, Incidents) as a tab bar floating over the map.
   Picking a subtab opens that page as a panel over the map; "Hide panel" gives the map back.
   Community, Patrol and Incidents float as a translucent, movable, collapsible card over the
   map (Jonah 12:56), so the map stays visible and usable behind them.
   On Devices, the Devices page (with its own Camera feeds / Event logs / Unplaced tabs and the
   loopback live relay) is the panel; with no tab picked the map shows on its own.
   Respond: laid out like the Lane 1 questions page: map on the left, a side list on the right.
   Action plan: each follow-up is a list item; clicking it shows the detail and highlights the
   finding's region or pin on the map the way Assess does (F1 opens the recorded hydrant).
   Response plan: contacts, checklists and the responder sheet stay in the side panel.
   Saved statuses use the existing browser storage keys. Nothing is fetched or made up here. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  if (!K) return;
  var path = (global.location.pathname || '').toLowerCase();
  var PAGE = /customer-monitor\.html$/.test(path) ? 'monitor'
    : /customer-devices\.html$/.test(path) ? 'devices'
    : /customer-whats-new\.html$/.test(path) ? 'community'
    : /customer-respond\.html$/.test(path) ? 'respond' : '';
  if (!PAGE) return;
  // Old Devices addresses open the same feature inside the Monitor hub.
  if (PAGE === 'devices') {
    var dh = hash();
    var to = dh === 'unplaced' ? 'unplaced' : (dh === 'events' || dh === 'logs') ? 'property' : 'cameras';
    try { global.location.replace('customer-monitor.html' + (global.location.search || '') + '#' + to); } catch (e) { /* stay */ }
    return;
  }
  if (PAGE === 'community') {
    try { global.location.replace('customer-monitor.html' + (global.location.search || '') + '#neighborhood'); } catch (e) { /* stay */ }
    return;
  }

  // The old Devices page is folded into the Monitor hub (camera strip, activity feed, unplaced tray).
  var MON_SUBS = [
    ['today', 'Today', 'customer-monitor.html#today'],
    ['devices', 'Devices', 'customer-monitor.html#devices'],
    ['community', 'Community', 'customer-monitor.html#neighborhood'],
    ['changes', 'Changes', 'customer-monitor.html#changes'],
    ['patrol', 'Patrol', 'customer-monitor.html#patrol'],
    ['incidents', 'Incidents', 'customer-monitor.html#incidents']
  ];
  var RESP_SUBS = [['plan', 'Action plan', 'customer-respond.html#plan'], ['response', 'Response plan', 'customer-respond.html#response']];
  var LET = ['S', 'A', 'F', 'E'];
  var STATUS = [['open', 'Open'], ['done', 'Done'], ['na', 'Not applicable']];

  function app() { return document.getElementById('app'); }
  function stage() { return document.getElementById('stage'); }
  function el(tag, cls, text) { return K.api.el(tag, cls, text); }
  function hash() { return decodeURIComponent((global.location.hash || '').slice(1)).toLowerCase(); }

  function css() {
    if (document.getElementById('cx-ms-css')) return;
    var s = document.createElement('style'); s.id = 'cx-ms-css';
    s.textContent = [
      /* undo the full-page "What's new" layout: map stage back, panel over or beside the map */
      '#app.cx-mapstage #stage{display:flex!important}',
      '#app.cx-mapstage main.grid{display:flex!important;overflow:hidden!important;position:relative}',
      '#app.cx-mapstage .zoom{display:flex!important}',
      '#app.cx-mapstage .legend{display:block!important}',
      /* Monitor group: panel floats over the right side of the map */
      '#app.cx-monmap #cx-intel,#app.cx-monmap #cx-intel.mobile-open{position:absolute!important;z-index:18;top:58px!important;right:12px!important;bottom:12px!important;left:auto!important;width:min(600px,52%)!important;max-width:calc(100% - 24px)!important;height:auto!important;min-height:0;border:1px solid rgba(255,255,255,.12)!important;border-radius:10px!important;box-shadow:0 8px 28px rgba(0,0,0,.45)!important;background:#12161b!important;overflow:hidden!important;transform:none!important;display:flex;flex-direction:column}',
      '#app.cx-monmap.cx-community #cx-intel{width:min(780px,64%)!important}',
      '#app.cx-monmap #cx-intel.hidden{width:0!important;transform:translateX(120%)!important;border:0!important;box-shadow:none!important;pointer-events:none}',
      '#app.cx-monmap #panel{overflow:auto!important;height:auto!important;max-width:none!important;margin:0!important;padding:10px 16px 28px!important;flex:1;min-height:0}',
      '#app.cx-monmap .cx-intel-tools{display:flex!important;justify-content:flex-end;padding:8px 12px 0}',
      '#app.cx-monmap.cx-feeds-open #cx-intel{position:fixed!important;z-index:80;inset:0!important;width:100%!important;max-width:none!important;border:0!important;border-radius:0!important}',
      /* floating subtab bar */
      '.cx-ms-tabs{position:absolute;z-index:19;top:12px;left:12px;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 120px)}',
      '.cx-ms-tabs .tg,.cx-ms-panelbtn{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;min-height:34px;padding:8px 12px;border:1px solid rgba(255,255,255,.14);border-radius:7px;background:rgba(18,22,27,.92);color:#f0f2f5;font:500 12px/1.2 "DM Sans",sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.5)}',
      '.cx-ms-tabs .tg:hover,.cx-ms-panelbtn:hover{background:#1a1f27}',
      '.cx-ms-tabs .tg:focus-visible,.cx-ms-panelbtn:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}',
      '.cx-ms-tabs .tg.on{background:rgba(59,130,246,.22);border-color:rgba(59,130,246,.6);color:#bfdbfe}',
      '#app.cx-respsplit .cx-ms-tabs .tg.on{background:rgba(201,169,110,.85);border-color:#C9A96E;color:#14110b}',
      '@media (min-width:901px){body:has(#app.cx-respsplit) .cx-fab,body:has(#app.cx-respsplit) .cx-chat{right:calc(var(--cx-map-gap,0px) + 16px)!important}}',
      '.cx-ms-tabs .tg.cx-ms-map.on{background:rgba(201,169,110,.22);border-color:rgba(201,169,110,.6);color:#f1e3c4}',
      '#app.cx-devices .cx-devtabs{top:58px!important}',
      '#app.cx-monmap nav.cx-panel-subs{display:none!important}',
      '#app.cx-monmap #cx-toggle{display:none!important}',
      /* Respond: Lane 1 questions-page split, map left, side list right */
      '#app.cx-respsplit #cx-intel,#app.cx-respsplit #cx-intel.hidden,#app.cx-respsplit #cx-intel.mobile-open{position:relative!important;inset:auto!important;flex:none;width:50%!important;max-width:none!important;height:auto!important;min-height:0;transform:none!important;border:0!important;border-left:1px solid rgba(255,255,255,.1)!important;border-radius:0!important;box-shadow:none!important;background:#111318!important;overflow:hidden!important;display:flex;flex-direction:column}',
      '#app.cx-respsplit #panel{overflow:auto!important;height:auto!important;max-width:none!important;margin:0!important;padding:10px 20px 40px!important;flex:1;min-height:0}',
      '#app.cx-respsplit #cx-toggle,.cx-respsplit .cx-intel-tools{display:none!important}',
      '.cx-rs-list{display:grid;gap:6px;margin:0 0 12px;padding:0;list-style:none}',
      '.cx-rs-item{display:block;width:100%;text-align:left;cursor:pointer;padding:9px 11px;border:1px solid #2a3040;border-left:3px solid var(--c,#8a93a2);border-radius:8px;background:#171b22;color:#f0f2f5;font:500 13px/1.4 "DM Sans",sans-serif}',
      '.cx-rs-item:hover{border-color:#3b82f6}',
      '.cx-rs-item.sel{box-shadow:0 0 0 2px #3b82f6}',
      '.cx-rs-item .k{display:block;font:700 10px/1.3 "DM Sans",sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--c,#c6cdd7);margin:0 0 3px}',
      '.cx-rs-item .st{float:right;font:600 11px/1.3 "DM Sans",sans-serif;color:#8a93a2}',
      '.cx-rs-detail{margin:0 0 14px;padding:12px 14px;border:1px solid rgba(59,130,246,.45);border-radius:10px;background:#141a24}',
      '.cx-rs-detail h3{font:600 16px/1.3 "DM Sans",sans-serif!important;letter-spacing:0!important;color:#f0f2f5!important;margin:0 0 6px}',
      '.cx-rs-mapnote{position:absolute;z-index:17;left:12px;bottom:14px;max-width:46%;padding:6px 10px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:rgba(18,22,27,.9);color:#c6cdd7;font:500 12px/1.4 "DM Sans",sans-serif}',
      /* highlight styles: same look as Assess (cx-assess) for a selected finding's regions */
      '#app.cx-respsplit svg .L{display:inline!important}',
      '#app.cx-respsplit svg .L:not(.cameras) .ft:not(.cx-pin-region):not(.cx-pin-band){display:none}',
      '#app.cx-respsplit svg .L .ft.cx-pin-region,#app.cx-respsplit svg .L .ft.cx-pin-band,#app.cx-respsplit svg .L .ft.cx-pin-region polygon,#app.cx-respsplit svg .L .ft.cx-pin-region path,#app.cx-respsplit svg .L .ft.cx-pin-band polygon,#app.cx-respsplit svg .L .ft.cx-pin-band path{display:inline!important}',
      '#app.cx-respsplit svg .tie,#app.cx-respsplit svg line.tie{display:none!important}',
      '#app.cx-respsplit svg .cameras,#app.cx-respsplit svg .cx-devpin{display:none!important}',
      '#app.cx-respsplit svg .ft.cx-pin-region,#app.cx-respsplit svg .ft.cx-pin-band{pointer-events:none;filter:drop-shadow(0 0 8px rgba(201,169,110,.95))}',
      '#app.cx-respsplit svg .ft.cx-pin-region polygon,#app.cx-respsplit svg .ft.cx-pin-region polyline,#app.cx-respsplit svg .ft.cx-pin-region path{fill:rgba(201,169,110,.42);stroke:#f7edd4;stroke-width:5;paint-order:stroke fill;vector-effect:non-scaling-stroke}',
      '#app.cx-respsplit svg .ft.cx-pin-band polygon,#app.cx-respsplit svg .ft.cx-pin-band polyline,#app.cx-respsplit svg .ft.cx-pin-band path{fill:rgba(201,169,110,.12);stroke:#f7edd4;stroke-width:3;stroke-dasharray:6 4;paint-order:stroke fill;vector-effect:non-scaling-stroke}',
      /* Community / Patrol / Incidents: translucent card over the map (Jonah 12:56) */
      '#app.cx-monmap.cx-floatover #cx-intel,#app.cx-monmap.cx-floatover #cx-intel.mobile-open{display:flex;flex-direction:column;max-width:none!important;background:rgba(10,14,20,.72)!important;-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15);border:1px solid rgba(255,255,255,.16)!important;box-shadow:0 10px 36px rgba(0,0,0,.5)!important;overflow:hidden!important}',
      '#app.cx-monmap.cx-floatover #panel{background:transparent!important}',
      '#app.cx-monmap.cx-floatover #panel .panel,#app.cx-monmap.cx-floatover .panel{background:transparent!important}',
      '#app.cx-monmap.cx-floatover .cx-ld,#app.cx-monmap.cx-floatover .cx-ld-card,#app.cx-monmap.cx-floatover .cx-ld-tile,#app.cx-monmap.cx-floatover .cx-ld-item,#app.cx-monmap.cx-floatover .cx-wn-card,#app.cx-monmap.cx-floatover .cx-wn-block{background:rgba(18,22,27,.78)!important}',
      '#app.cx-monmap.cx-floatover .cx-intel-tools,#app.cx-monmap.cx-floatover .cx-ms-panelbtn{display:none!important}',
      '#app.cx-monmap.cx-floatover.cx-float-min #panel,#app.cx-monmap.cx-floatover.cx-float-min #foot,#app.cx-monmap.cx-floatover.cx-float-min .cx-ms-resize{display:none!important}',
      '.cx-ms-floatbar{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 12px;background:rgba(8,11,16,.72);border-bottom:1px solid rgba(255,255,255,.08);cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none}',
      '.cx-ms-floatbar.is-drag{cursor:grabbing}',
      '.cx-ms-floatbar .cx-ms-ftitle{font:600 15px/1.2 "DM Sans",sans-serif;margin-right:auto;color:#f0f2f5}',
      '.cx-ms-floatbar .cx-btn{cursor:pointer;min-height:30px;padding:6px 10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);color:#f0f2f5;border-radius:6px;font:500 12px/1 "DM Sans",sans-serif}',
      '.cx-ms-floatbar .cx-btn:hover{background:rgba(255,255,255,.12)}',
      '.cx-ms-resize{position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,rgba(255,255,255,.35) 50%);border-radius:0 0 8px 0}',
      '.cx-ms-mapnote{position:absolute;z-index:17;left:12px;bottom:52px;max-width:46%;padding:6px 10px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:rgba(18,22,27,.9);color:#c6cdd7;font:500 12px/1.4 "DM Sans",sans-serif;pointer-events:none}',
      '#app.cx-monmap svg .ft.cx-pin-dev{filter:drop-shadow(0 0 8px rgba(201,169,110,.95))}',
      '#app.cx-monmap svg .ft.cx-pin-dev circle,#app.cx-monmap svg .ft.cx-pin-dev polygon,#app.cx-monmap svg .ft.cx-pin-dev path{stroke:#f7edd4;stroke-width:3}',
      '@media (max-width:900px){#app.cx-monmap #cx-intel{top:auto!important;left:0!important;right:0!important;bottom:0!important;width:100%!important;max-width:none!important;height:62dvh!important}#app.cx-monmap.cx-floatover #cx-intel{top:auto!important;left:0!important;right:0!important;width:100%!important;height:62dvh!important}#app.cx-respsplit main.grid{flex-direction:column}#app.cx-respsplit #cx-intel,#app.cx-respsplit #cx-intel.hidden,#app.cx-respsplit #cx-intel.mobile-open{width:100%!important;height:55%!important;border-left:0!important;border-top:1px solid rgba(255,255,255,.1)!important}#app.cx-respsplit #stage{flex:1 1 auto!important;min-height:0!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ Monitor group
  var panelOpen = null; // null = follow default
  function monCurrent() {
    if (PAGE === 'devices') return 'devices';
    if (PAGE === 'community') return 'community';
    var h = hash();
    return ['today', 'changes', 'patrol', 'incidents'].indexOf(h) >= 0 ? h : 'today';
  }
  function devicesInnerTab() {
    var h = hash();
    return PAGE === 'devices' && h && h !== 'map';
  }
  function intelHidden() {
    var b = document.getElementById('cx-intel');
    return !b || b.classList.contains('hidden');
  }
  function setPanel(open) {
    panelOpen = open;
    if (K.setIntel) K.setIntel(open);
    paintMonTabs();
  }
  var monBar = null;
  function buildMonTabs() {
    var st = stage();
    if (!st || monBar) return;
    monBar = el('div', 'cx-ms-tabs');
    monBar.setAttribute('role', 'tablist');
    monBar.setAttribute('aria-label', 'Monitor sections');
    var map = el('button', 'tg cx-ms-map', 'Map');
    map.type = 'button';
    map.setAttribute('data-ms', 'map');
    map.title = 'Show the map on its own';
    map.addEventListener('click', function () {
      if (PAGE === 'devices' && devicesInnerTab()) { global.location.href = K.href('customer-devices.html'); return; }
      setPanel(false);
    });
    monBar.appendChild(map);
    var cur = monCurrent();
    MON_SUBS.forEach(function (s) {
      var a = el('a', 'tg' + (s[0] === cur ? ' on' : ''), s[1]);
      a.href = K.href(s[2]);
      a.setAttribute('data-ms', s[0]);
      a.setAttribute('role', 'tab');
      if (s[0] === cur) a.setAttribute('aria-selected', 'true');
      a.addEventListener('click', function (ev) {
        if (s[0] !== cur) return; // other pages: follow the link
        ev.preventDefault();
        if (PAGE === 'devices') return;
        setPanel(true);
      });
      monBar.appendChild(a);
    });
    st.appendChild(monBar);
  }
  function paintMonTabs() {
    if (!monBar) return;
    var open = !intelHidden();
    var m = monBar.querySelector('[data-ms="map"]');
    if (m) m.classList.toggle('on', !open);
  }
  function panelButton() {
    var tools = document.querySelector('#cx-intel .cx-intel-tools');
    if (!tools || tools.querySelector('.cx-ms-panelbtn')) return;
    var b = el('button', 'cx-ms-panelbtn', 'Hide panel · show map');
    b.type = 'button';
    b.addEventListener('click', function () { setPanel(false); });
    tools.appendChild(b);
  }
  function monitorSetup() {
    var a = app();
    if (!a) return;
    css();
    // Monitor hub (Jonah 13:12): customer-monitor.html is the single map-centered hub, so the
    // floating Monitor subtab bar and the Today/Changes/Patrol/Incidents panel are not built there.
    if (PAGE === 'monitor') {
      a.classList.add('cx-mapstage', 'cx-hubhost');
      if (!a.getAttribute('data-hub-2d') && K.api && K.api.setMode) { a.setAttribute('data-hub-2d', '1'); try { K.api.setMode('2d'); } catch (e) { /* 2d is default */ } }
      if (K.api && K.api.showLayers) { try { K.api.showLayers(['cameras', 'zones', 'access', 'parcel']); } catch (e) { /* pins are additive */ } }
      return;
    }
    a.classList.add('cx-mapstage', 'cx-monmap');
    if (PAGE === 'community') a.classList.add('cx-community');
    if (!monBar && K.api && K.api.setMode) { try { K.api.setMode('2d'); } catch (e) { /* 2d is default */ } }
    buildMonTabs();
    panelButton();
    if (PAGE !== 'devices' && K.api && K.api.showLayers) {
      try { K.api.showLayers(['cameras', 'zones', 'access', 'parcel']); } catch (e) { /* pins are additive */ }
    }
    if (PAGE === 'devices') {
      // Devices keeps its own open/close (Camera feeds, Event logs, Unplaced).
    } else if (panelOpen === null) {
      if (K.setIntel) K.setIntel(true);
    }
    paintMonTabs();
    floatSetup();
  }

  // ------------------------------------------------------------------ Community / Patrol / Incidents float card
  var FLOAT_TITLES = {community: 'Community', patrol: 'Patrol', incidents: 'Incidents'};
  var BAND_LABEL = {lt05: 'Under 0.5 mi', '05to3': '0.5–3 mi', '3to15': '3–15 mi', gt15: 'Over 15 mi', none: 'Area-wide (no point location)'};
  var INCIDENT_TYPES = /verification|signal|alarm|intrusion|panic|fire|sensor/i;
  var floatMem = {}; // kind -> {box, collapsed}
  var floatBound = false;
  var floatBandBound = false;

  function floatKind() {
    if (PAGE === 'community') return 'community';
    if (PAGE !== 'monitor') return '';
    var h = hash();
    return (h === 'patrol' || h === 'incidents') ? h : '';
  }
  function gridBox() {
    var g = document.querySelector('#app main.grid') || stage();
    return g ? g.getBoundingClientRect() : {left: 0, top: 0, width: 1440, height: 780};
  }
  function defaultFloatBox(kind) {
    var g = gridBox(), w = g.width, h = g.height;
    if (kind === 'community') {
      var width = Math.min(800, Math.max(420, w - 40));
      return {left: 16, top: 58, width: width, height: Math.max(240, h - 70)};
    }
    var width = Math.min(520, Math.max(360, Math.round(w * 0.42)));
    return {left: Math.max(16, Math.round(w - width - 16)), top: 58, width: width, height: Math.max(240, Math.min(h - 70, 640))};
  }
  function applyFloatBox(box, collapsed) {
    var intel = document.getElementById('cx-intel');
    if (!intel || !box) return;
    var h = collapsed ? floatBarHeight() : box.height;
    intel.style.setProperty('left', Math.round(box.left) + 'px', 'important');
    intel.style.setProperty('top', Math.round(box.top) + 'px', 'important');
    intel.style.setProperty('width', Math.round(box.width) + 'px', 'important');
    intel.style.setProperty('height', Math.round(h) + 'px', 'important');
    intel.style.setProperty('right', 'auto', 'important');
    intel.style.setProperty('bottom', 'auto', 'important');
  }
  function clearFloatBox() {
    var intel = document.getElementById('cx-intel');
    if (!intel) return;
    ['left', 'top', 'width', 'height', 'right', 'bottom'].forEach(function (k) { intel.style.removeProperty(k); });
  }
  function floatBarHeight() {
    var b = document.querySelector('.cx-ms-floatbar');
    return b ? Math.max(44, b.offsetHeight) : 44;
  }
  function currentFloatBox() {
    var intel = document.getElementById('cx-intel');
    var g = gridBox();
    if (!intel) return defaultFloatBox(floatKind() || 'patrol');
    var r = intel.getBoundingClientRect();
    return {left: r.left - g.left, top: r.top - g.top, width: r.width, height: app().classList.contains('cx-float-min') ? ((floatMem[floatKind()] || {}).box || defaultFloatBox(floatKind())).height : r.height};
  }
  function clampBox(box, collapsed) {
    var g = gridBox();
    var minW = 320, minH = collapsed ? 44 : 160;
    var w = Math.min(g.width - 16, Math.max(minW, box.width));
    var h = collapsed ? floatBarHeight() : Math.min(g.height - 16, Math.max(minH, box.height));
    var left = Math.min(g.width - 80, Math.max(8, box.left));
    var top = Math.min(g.height - 40, Math.max(8, box.top));
    return {left: left, top: top, width: w, height: collapsed ? (box.height || defaultFloatBox(floatKind() || 'patrol').height) : h};
  }
  function saveFloat() {
    var kind = floatKind();
    if (!kind) return;
    var a = app();
    floatMem[kind] = {box: currentFloatBox(), collapsed: !!(a && a.classList.contains('cx-float-min'))};
  }
  function monMapNote(text) {
    var st = stage();
    if (!st) return;
    var n = st.querySelector('.cx-ms-mapnote');
    if (!text) { if (n) n.remove(); return; }
    if (!n) { n = el('div', 'cx-ms-mapnote'); st.appendChild(n); }
    n.textContent = text;
    var intel = document.getElementById('cx-intel'), g = gridBox();
    if (intel && !intel.classList.contains('hidden')) {
      var r = intel.getBoundingClientRect();
      if ((r.left + r.width / 2) < (g.left + g.width / 2)) { n.style.left = 'auto'; n.style.right = '12px'; }
      else { n.style.left = '12px'; n.style.right = 'auto'; }
    }
  }
  function clearDeviceHighlights() {
    Array.prototype.forEach.call(document.querySelectorAll('svg .ft.cx-pin-dev'), function (n) {
      n.classList.remove('cx-pin-dev', 'lit', 'sel');
    });
  }
  function highlightDeviceKeys(keys, note) {
    var A = K.api, i, node, found = [];
    clearDeviceHighlights();
    if (!A) { monMapNote(note || ''); return; }
    for (i = 0; i < keys.length; i++) {
      node = A.node && A.node(keys[i]);
      if (!node) continue;
      node.classList.add('cx-pin-dev', 'lit');
      if (node.parentNode) node.parentNode.appendChild(node);
      found.push(keys[i]);
    }
    if (A.focus && found.length) A.focus(found);
    monMapNote(note || (found.length ? 'Highlighted on the map.' : 'No place on the map is recorded for this item.'));
  }
  function devicesNamed(name) {
    var want = String(name || '').trim().toLowerCase();
    if (!want) return [];
    var hits = [], rows = [];
    if (K.cameras) rows = rows.concat(K.cameras());
    if (K.alarmDevices) rows = rows.concat(K.alarmDevices());
    rows.forEach(function (f) {
      if (f && f.key && String(f.label || '').trim().toLowerCase() === want && hits.indexOf(f.key) < 0) hits.push(f.key);
    });
    return hits;
  }
  function bindIncidentClicks() {
    var panel = document.getElementById('panel');
    if (!panel || floatKind() !== 'incidents') return;
    var evs = ((K.api.view() && K.api.view().events) || []).filter(function (e) { return INCIDENT_TYPES.test(e.type || ''); });
    var cards = panel.querySelectorAll('.cx-incident');
    Array.prototype.forEach.call(cards, function (c, i) {
      if (c.getAttribute('data-ms-map')) return;
      c.setAttribute('data-ms-map', '1');
      c.style.cursor = 'pointer';
      c.addEventListener('click', function (ev) {
        if (ev.target.closest('textarea, a, button, input, select')) return;
        Array.prototype.forEach.call(cards, function (x) { x.classList.toggle('sel', x === c); });
        var evn = evs[i];
        if (!evn) { highlightDeviceKeys([], 'No place on the map is recorded for this item.'); return; }
        if (evn.key && K.api.node && K.api.node(evn.key)) {
          highlightDeviceKeys([evn.key], 'Matched to a recorded device on the map.');
          return;
        }
        var hits = devicesNamed(evn.name);
        if (hits.length === 1) {
          highlightDeviceKeys(hits, 'A recorded device with this name is on the map.');
          return;
        }
        highlightDeviceKeys([], 'Not matched to a device on the map.');
      });
    });
  }
  function bindPatrolClicks() {
    var panel = document.getElementById('panel');
    if (!panel || floatKind() !== 'patrol') return;
    var card = panel.querySelector('[data-mon-item="patrol-cams"]');
    if (!card || card.getAttribute('data-ms-map')) return;
    card.setAttribute('data-ms-map', '1');
    card.style.cursor = 'pointer';
    card.addEventListener('click', function () {
      var keys = (K.cameras ? K.cameras() : []).map(function (c) { return c.key; }).filter(Boolean);
      highlightDeviceKeys(keys, keys.length ? 'Cameras on record, highlighted on the map. No patrol has run.' : 'No cameras are on record to show.');
    });
  }
  function onBand(ev) {
    if (floatKind() !== 'community') return;
    var d = (ev && ev.detail) || {};
    var band = d.band || 'none';
    var label = BAND_LABEL[band] || 'Unknown band';
    var lead = d.title ? (d.title + ' · ') : '';
    if (band === 'none') monMapNote(lead + 'Area-wide (no point location). No position is shown.');
    else monMapNote(lead + 'Rough band: ' + label + ' from the property. Not to scale; no exact position is shown.');
  }
  function ensureFloatChrome(kind) {
    var intel = document.getElementById('cx-intel');
    if (!intel) return;
    var bar = intel.querySelector('.cx-ms-floatbar');
    if (!bar) {
      bar = el('div', 'cx-ms-floatbar');
      var back = el('button', 'cx-btn', 'Back to map');
      back.type = 'button';
      back.addEventListener('click', function () { clearDeviceHighlights(); monMapNote(''); setPanel(false); });
      var title = el('b', 'cx-ms-ftitle', FLOAT_TITLES[kind] || '');
      title.setAttribute('data-ms-ftitle', '1');
      var col = el('button', 'cx-btn cx-ms-collapse', 'Collapse');
      col.type = 'button';
      col.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var a = app();
        var on = !a.classList.contains('cx-float-min');
        a.classList.toggle('cx-float-min', on);
        col.textContent = on ? 'Expand' : 'Collapse';
        var mem = floatMem[floatKind()] || {box: defaultFloatBox(kind)};
        applyFloatBox(mem.box || defaultFloatBox(kind), on);
        saveFloat();
      });
      bar.appendChild(back);
      bar.appendChild(title);
      bar.appendChild(col);
      intel.insertBefore(bar, intel.firstChild);
      if (!bar.getAttribute('data-ms-drag')) {
        bar.setAttribute('data-ms-drag', '1');
        bar.addEventListener('pointerdown', function (ev) {
          if (ev.button && ev.button !== 0) return;
          if (ev.target.closest('button')) return;
          ev.preventDefault();
          var intelEl = document.getElementById('cx-intel');
          var g = gridBox();
          var r = intelEl.getBoundingClientRect();
          var dx = ev.clientX - r.left, dy = ev.clientY - r.top;
          bar.classList.add('is-drag');
          function move(e) {
            var box = currentFloatBox();
            box.left = e.clientX - dx - g.left;
            box.top = e.clientY - dy - g.top;
            applyFloatBox(clampBox(box, app().classList.contains('cx-float-min')), app().classList.contains('cx-float-min'));
          }
          function up() {
            bar.classList.remove('is-drag');
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', up);
            saveFloat();
          }
          document.addEventListener('pointermove', move);
          document.addEventListener('pointerup', up);
        });
      }
    } else {
      var t = bar.querySelector('[data-ms-ftitle]');
      if (t) t.textContent = FLOAT_TITLES[kind] || '';
    }
    var rs = intel.querySelector('.cx-ms-resize');
    if (!rs) {
      rs = el('div', 'cx-ms-resize');
      rs.title = 'Resize';
      intel.appendChild(rs);
      rs.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var start = currentFloatBox();
        var x0 = ev.clientX, y0 = ev.clientY;
        function move(e) {
          var box = {left: start.left, top: start.top, width: start.width + (e.clientX - x0), height: start.height + (e.clientY - y0)};
          applyFloatBox(clampBox(box, false), false);
        }
        function up() {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          saveFloat();
        }
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
      });
    }
  }
  function removeFloatChrome() {
    var intel = document.getElementById('cx-intel');
    if (!intel) return;
    Array.prototype.forEach.call(intel.querySelectorAll('.cx-ms-floatbar, .cx-ms-resize'), function (n) { n.remove(); });
    clearFloatBox();
  }
  function floatSetup() {
    var a = app();
    var kind = floatKind();
    if (!a) return;
    var prev = a.getAttribute('data-float-kind') || '';
    if (kind !== prev) {
      clearDeviceHighlights();
      monMapNote('');
    }
    a.setAttribute('data-float-kind', kind);
    if (!kind) {
      a.classList.remove('cx-floatover', 'cx-float-min');
      removeFloatChrome();
      return;
    }
    a.classList.add('cx-floatover');
    if (K.setIntel) K.setIntel(true);
    ensureFloatChrome(kind);
    var mem = floatMem[kind] || {box: defaultFloatBox(kind), collapsed: false};
    if (!floatMem[kind]) floatMem[kind] = mem;
    a.classList.toggle('cx-float-min', !!mem.collapsed);
    var col = document.querySelector('.cx-ms-collapse');
    if (col) col.textContent = mem.collapsed ? 'Expand' : 'Collapse';
    applyFloatBox(mem.box || defaultFloatBox(kind), !!mem.collapsed);
    if (!floatBandBound) {
      floatBandBound = true;
      document.addEventListener('safe-ld-band', onBand);
    }
    bindIncidentClicks();
    bindPatrolClicks();
  }

  // ------------------------------------------------------------------ Respond
  var picked = null; // selected action-plan takeaway id
  function planStatus() { return K.store('plan').get({}); }
  function setPlan(id, val) { var p = planStatus(); p[id] = val; K.store('plan').set(p); }
  function followUps() {
    var out = [];
    LET.forEach(function (k) {
      K.takeaways().filter(function (it) { return it.el === k && (it.followup || '').trim(); })
        .sort(function (a, b) { return (a.rank || 99) - (b.rank || 99); })
        .forEach(function (it) { out.push(it); });
    });
    return out;
  }
  function highlightKeys(it) {
    var A = K.api, hl = (it && it.highlight) || {}, keys = [], i, k, rows, g, key;
    if (hl.keys && hl.keys.length) {
      for (i = 0; i < hl.keys.length; i++) {
        k = String(hl.keys[i] || '');
        if (k && A.node(k) && keys.indexOf(k) < 0) keys.push(k);
      }
      return keys;
    }
    if (hl.map) return [];
    rows = (it && it.geo) || [];
    for (i = 0; i < rows.length; i++) {
      g = rows[i];
      if (!g || !g.key) continue;
      key = String(g.key);
      if (g.kind !== 'region' && key.indexOf('region:') !== 0) continue;
      if (A.node(key)) return [key];
    }
    return [];
  }
  function clearHighlights() {
    var nodes = document.querySelectorAll('svg .ft.cx-pin-region, svg .ft.cx-pin-band');
    Array.prototype.forEach.call(nodes, function (n) {
      n.classList.remove('cx-pin-region', 'cx-pin-band', 'lit', 'sel');
      n.removeAttribute('data-cx-region');
    });
  }
  var hydrantShown = false;
  function clearHydrant() {
    var A = K.api;
    if (hydrantShown && A) {
      if (A.clearHydrantPin) A.clearHydrantPin();
      if (A.setMode) A.setMode('2d');
    }
    hydrantShown = false;
  }
  function refit() {
    var b = document.querySelector('.zoom button[aria-label="Reset the view"]');
    if (b) b.click();
  }
  function mapNote(text) {
    var st = stage();
    if (!st) return;
    var n = st.querySelector('.cx-rs-mapnote');
    if (!text) { if (n) n.remove(); return; }
    if (!n) { n = el('div', 'cx-rs-mapnote'); st.appendChild(n); }
    n.textContent = text;
  }
  // Same highlight as Assess: the finding's recorded regions/bands, or F1's recorded hydrant.
  function showOnMap(it) {
    var A = K.api, hl = (it && it.highlight) || {};
    clearHighlights();
    if (!it) { clearHydrant(); mapNote(''); return 'none'; }
    if (hl.map === 'hydrant') {
      clearHighlights();
      var ok = false;
      if (A.showHydrantPin) ok = A.showHydrantPin();
      else if (global.SAFE_PASS3_MAP && SAFE_PASS3_MAP.showHydrantPin) ok = SAFE_PASS3_MAP.showHydrantPin();
      hydrantShown = !!ok;
      mapNote(ok ? it.id + ': the closest recorded hydrant, on the street map (as on Assess).' : it.id + ': no hydrant is recorded to show.');
      return ok ? 'hydrant' : 'none';
    }
    clearHydrant();
    var keys = highlightKeys(it), bands = hl.bands || [], i, node;
    for (i = 0; i < bands.length; i++) if (keys.indexOf(bands[i]) < 0 && A.node(bands[i])) keys.push(bands[i]);
    for (i = 0; i < keys.length; i++) {
      node = A.node(keys[i]);
      if (!node) continue;
      node.classList.add(keys[i].indexOf('fuel:') === 0 ? 'cx-pin-band' : 'cx-pin-region', 'lit');
      node.setAttribute('data-cx-region', keys[i]);
      if (node.parentNode) node.parentNode.appendChild(node);
    }
    var badge = A.badge ? A.badge(it.id) : null;
    var focusKeys = keys.slice();
    if (badge) focusKeys.push(it.id);
    if (A.focus && focusKeys.length) A.focus(focusKeys);
    if (keys.length) mapNote(it.id + ': highlighted on the map, as on Assess.');
    else if (badge) mapNote(it.id + ': its takeaway pin is on the map.');
    else mapNote(it.id + ': no place on the map is recorded for this finding.');
    return keys.length ? 'region' : (badge ? 'pin' : 'none');
  }

  function statusSelect(it) {
    var st = planStatus();
    var sel = el('select', 'cx-input cx-act-status');
    sel.setAttribute('aria-label', 'Status for ' + it.id);
    STATUS.forEach(function (s) {
      var o = el('option', '', s[1]); o.value = s[0];
      if ((st[it.id] || 'open') === s[0]) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function (ev) { ev.stopPropagation(); setPlan(it.id, sel.value); paintStatuses(); });
    sel.addEventListener('click', function (ev) { ev.stopPropagation(); });
    return sel;
  }
  function statusLabel(id) {
    var v = planStatus()[id] || 'open';
    for (var i = 0; i < STATUS.length; i++) if (STATUS[i][0] === v) return STATUS[i][1];
    return 'Open';
  }
  function paintStatuses() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-rs-status]'), function (n) {
      n.textContent = statusLabel(n.getAttribute('data-rs-status'));
    });
  }

  function actionList(panel) {
    var A = K.api, items = followUps();
    var pickedIt = items.filter(function (it) { return it.id === picked; })[0] || null;
    if (pickedIt) {
      var d = el('section', 'cx-rs-detail');
      d.setAttribute('data-rs-detail', pickedIt.id);
      var back = el('button', 'cx-btn', '← All follow-ups');
      back.type = 'button';
      back.addEventListener('click', function () { picked = null; showOnMap(null); refit(); K.api.redraw(); });
      d.appendChild(K.row(back));
      var h = el('h3', '', pickedIt.id + ' · ' + pickedIt.title);
      h.style.color = A.colors[pickedIt.el] || '';
      d.appendChild(h);
      if ((pickedIt.takeaway || '').trim()) { d.appendChild(el('h4', 'cx-wn-kicker', 'Finding')); d.appendChild(el('p', 'take', pickedIt.takeaway.trim())); }
      d.appendChild(el('p', 'follow', pickedIt.followup.trim()));
      d.appendChild(K.row(statusSelect(pickedIt)));
      panel.appendChild(d);
    }
    var list = el('ul', 'cx-rs-list');
    list.setAttribute('data-rs-list', 'action');
    LET.forEach(function (k) {
      var mine = items.filter(function (it) { return it.el === k; });
      if (!mine.length) return;
      var hd = el('h3', '', A.names[k] + ' · ' + mine.length); hd.style.color = A.colors[k];
      list.appendChild(hd);
      mine.forEach(function (it) {
        var li = el('li', '');
        var b = el('button', 'cx-rs-item' + (picked === it.id ? ' sel' : ''));
        b.type = 'button';
        b.setAttribute('data-act', it.id);
        b.style.setProperty('--c', A.colors[k]);
        var st = el('span', 'st', statusLabel(it.id)); st.setAttribute('data-rs-status', it.id);
        b.appendChild(st);
        b.appendChild(el('span', 'k', it.id + ' · ' + it.title));
        b.appendChild(document.createTextNode(it.followup.trim()));
        b.addEventListener('click', function () {
          picked = picked === it.id ? null : it.id;
          if (picked) setTimeout(function () { showOnMap(it); }, 0); else { showOnMap(null); refit(); }
          K.api.redraw();
        });
        li.appendChild(b);
        list.appendChild(li);
      });
    });
    panel.appendChild(list);
    if (!pickedIt) showOnMap(null);
  }

  function respondCurrent() { return hash() === 'response' ? 'response' : 'plan'; }
  var respBar = null;
  function buildRespTabs() {
    var st = stage();
    if (!st || respBar) return;
    respBar = el('div', 'cx-ms-tabs');
    respBar.setAttribute('aria-label', 'Respond sections');
    var cur = respondCurrent();
    RESP_SUBS.forEach(function (s) {
      var a = el('a', 'tg' + (s[0] === cur ? ' on' : ''), s[1]);
      a.href = K.href(s[2]);
      a.setAttribute('data-ms', s[0]);
      respBar.appendChild(a);
    });
    st.appendChild(respBar);
  }
  function placeRespondQa() {
    var st = stage();
    if (!st) return;
    var gap = document.documentElement.clientWidth - st.getBoundingClientRect().right;
    document.documentElement.style.setProperty('--cx-map-gap', Math.max(0, Math.round(gap)) + 'px');
  }
  function respondSetup(panel) {
    var a = app();
    css();
    a.classList.add('cx-mapstage', 'cx-respsplit');
    if (K.api && K.api.setMode && !hydrantShown) { try { K.api.setMode('2d'); } catch (e) { /* default */ } }
    buildRespTabs();
    placeRespondQa();
    if (!a.__qaPlace) {
      a.__qaPlace = true;
      global.addEventListener('resize', placeRespondQa);
      if (global.ResizeObserver) new ResizeObserver(placeRespondQa).observe(stage());
    }
    Array.prototype.forEach.call(panel.querySelectorAll('nav.cx-panel-subs'), function (n) { n.remove(); });
    if (respondCurrent() === 'plan') {
      // replace the card list with the side list + detail (same storage key for statuses)
      var cards = Array.prototype.slice.call(panel.querySelectorAll('article.cx-act'));
      var heads = Array.prototype.slice.call(panel.children).filter(function (n) { return n.tagName === 'H3'; });
      cards.concat(heads).forEach(function (n) { n.remove(); });
      actionList(panel);
    } else {
      showOnMap(null);
    }
  }

  // ------------------------------------------------------------------ hook overview
  var ext = global.SAFE_PASS3_EXT;
  if (ext && !ext.__mapstage) {
    var orig = ext.overview;
    ext.overview = function () {
      var r = orig ? orig.apply(this, arguments) : false;
      try {
        var panel = K.api && K.api.panel ? K.api.panel() : document.getElementById('panel');
        if (PAGE === 'respond') respondSetup(panel);
        else monitorSetup();
      } catch (e) { /* layout is additive */ }
      return r;
    };
    ext.__mapstage = true;
  }
  global.addEventListener('hashchange', function () {
    if (respBar) {
      var cur = respondCurrent();
      Array.prototype.forEach.call(respBar.querySelectorAll('[data-ms]'), function (a) { a.classList.toggle('on', a.getAttribute('data-ms') === cur); });
    }
    if (monBar) {
      var c = monCurrent();
      Array.prototype.forEach.call(monBar.querySelectorAll('a[data-ms]'), function (a) { a.classList.toggle('on', a.getAttribute('data-ms') === c); });
      if (PAGE === 'monitor' || PAGE === 'community') floatSetup();
    }
  });
})(window);
