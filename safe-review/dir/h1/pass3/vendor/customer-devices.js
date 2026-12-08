/* Customer view 2, Devices: a full-page 2D image of the devices the canvas already draws.
   3D and Map are not offered on this page. Camera feeds is an overlay on that image, the
   same open/close as Event logs and Unplaced devices, but it covers the whole viewport
   (header, page pills and in-page tabs included). The map stays mounted under it. Feeds are stills, not live (no stream).
   Event logs show the last 200 saved events packed in the report (newest first), when present.
   Camera feeds are stills; a local-only overlay may play a loopback relay when one is running.
   Unplaced devices are the same
   leftover placements: unplaced alarm zones and any recorder with
   no pin. Device facts come from the report. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var TABS = ['feeds', 'events', 'unplaced'];
  var TAB_LABEL = {feeds: 'Camera feeds', events: 'Event logs', unplaced: 'Unplaced devices'};
  var GROUP_ORDER = ['recorder', 'door', 'motion', 'well_pump', 'waterflow', 'smoke', 'co'];
  var tab = null;
  var tabBar = null;
  var nvr = {root: null, layout: 'all', page: 0, solo: null};
  var unplacedScroll = 0;
  var unplacedReturn = false;
  var feedsCloseTimer = 0;
  function restoreUnplacedScroll(panel) {
    if (!panel) return;
    var y = unplacedScroll;
    var apply = function () {
      var ae = document.activeElement;
      if (ae && panel.contains(ae) && ae !== panel && ae.blur) ae.blur();
      panel.scrollTop = y;
    };
    apply();
    var n = 0;
    var id = setInterval(function () {
      apply();
      if (++n >= 12) clearInterval(id);
    }, 16);
  }

  function readTab() {
    var h = decodeURIComponent((global.location.hash || '').slice(1));
    return TABS.indexOf(h) >= 0 ? h : null;
  }
  function setHash(next) {
    if (!global.history || !history.replaceState) return;
    var path = (global.location.pathname || '') + (global.location.search || '');
    history.replaceState(null, '', path + (next ? '#' + next : ''));
  }
  function setTab(next) {
    if (next === 'map') tab = null;
    else if (next && TABS.indexOf(next) >= 0) tab = tab === next ? null : next;
    else tab = null;
    nvr.solo = null;
    setHash(tab || '');
    paintTabs();
    if (tab === 'feeds') {
      showFeeds(true);
      if (K.api) K.api.select(null);
      renderNvr();
      return;
    }
    // Closing to the map keeps the full-width class through the slide-out; switching
    // to Event logs or Unplaced drops it immediately so that panel is the usual right sheet.
    showFeeds(false, !!tab);
    if (tab !== 'unplaced') { unplacedScroll = 0; unplacedReturn = false; }
    if (tab) {
      if (K.api) K.api.select(null);
      if (K.setIntel) K.setIntel(true);
    } else if (K.setIntel) {
      K.setIntel(false);
    }
    if (K.api) K.api.redraw();
  }
  function paintTabs() {
    if (!tabBar) return;
    Array.prototype.forEach.call(tabBar.querySelectorAll('[data-tab]'), function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.classList.toggle('on', on);
      b.classList.toggle('solo', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function buildTabs() {
    var stage = document.getElementById('stage');
    if (!stage || tabBar) return;
    var A = K.api, el = A.el;
    tabBar = el('div', 'cx-devtabs');
    tabBar.setAttribute('role', 'tablist');
    tabBar.setAttribute('aria-label', 'Device views');
    TABS.forEach(function (id) {
      var b = el('button', 'tg', TAB_LABEL[id]);
      b.type = 'button';
      b.setAttribute('data-tab', id);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { setTab(id); });
      tabBar.appendChild(b);
    });
    stage.appendChild(tabBar);
    paintTabs();
  }

  function glyph(f) {
    var A = K.api, svg = A.svgEl('svg', {viewBox: '0 0 14 14', 'class': 'cx-glyph', 'aria-hidden': 'true'});
    if (f.layer === 'cameras') svg.appendChild(A.svgEl('circle', {cx: 7, cy: 7, r: 5, fill: f.kind === 'recorder' ? '#9aa3ad' : '#5B8DC9'}));
    else svg.appendChild(A.svgEl('polygon', {points: '7,1 13,7 7,13 1,7', fill: A.zoneColors[f.kind] || '#e07a6e'}));
    return svg;
  }
  function typeIcon(kind) {
    var A = K.api, svg = A.svgEl('svg', {viewBox: '0 0 16 16', 'class': 'cx-gicon', 'aria-hidden': 'true'});
    function add(tag, attrs) { svg.appendChild(A.svgEl(tag, attrs)); }
    if (kind === 'recorder') {
      add('rect', {x: 3, y: 4, width: 10, height: 8, rx: 1.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
      add('circle', {cx: 8, cy: 8, r: 1.8, fill: 'currentColor'});
    } else if (kind === 'door') {
      add('rect', {x: 4, y: 2, width: 8, height: 12, rx: 0.8, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
      add('circle', {cx: 10, cy: 8, r: 0.9, fill: 'currentColor'});
    } else if (kind === 'motion') {
      add('circle', {cx: 8, cy: 8, r: 2, fill: 'currentColor'});
      add('circle', {cx: 8, cy: 8, r: 4.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2});
      add('circle', {cx: 8, cy: 8, r: 6.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1});
    } else if (kind === 'well_pump') {
      add('path', {d: 'M8 2.5C8 2.5 3.5 8 3.5 10.5a4.5 4.5 0 0 0 9 0C12.5 8 8 2.5 8 2.5z', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
    } else if (kind === 'waterflow') {
      add('path', {d: 'M2 6c1.5 0 1.5 2 3 2s1.5-2 3-2 1.5 2 3 2 1.5-2 3-2', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
      add('path', {d: 'M2 10c1.5 0 1.5 2 3 2s1.5-2 3-2 1.5 2 3 2 1.5-2 3-2', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
    } else if (kind === 'smoke') {
      add('path', {d: 'M6 13c-2-2-1-4 0-5 1.2-1.2 0-2.5-0.5-3.5 2 0.6 3 2.4 2.2 4C9 10 10 11 10 13', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
      add('path', {d: 'M11 13c-1-1.5-0.4-3 0.4-4', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3});
    } else if (kind === 'co') {
      add('circle', {cx: 6, cy: 8, r: 3, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3});
      add('circle', {cx: 11, cy: 8, r: 3, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3});
    } else {
      add('rect', {x: 3, y: 3, width: 10, height: 10, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4});
    }
    return svg;
  }
  function note(f, placed) {
    var fl = K.flags(f), mine = K.located(f.key);
    if (mine && mine.kind === 'where') return 'Described by you' + (mine.stage === 'review' ? ' · in review' : '');
    if (!placed) return 'Not on the map';
    if (fl.mine) return (f.layer === 'cameras' ? 'Checked by you' : 'Placed by you') + (fl.mine === 'review' ? ' · in review' : '');
    if (fl.noCam) return 'No camera view';
    if (f.layer === 'cameras' && fl.guess) return 'Best-guess spot';
    return fl.inView || '';
  }
  function deviceRow(f, placed) {
    var A = K.api, el = A.el, b = el('button', 'ins cx-dev');
    b.type = 'button';
    b.appendChild(typeIcon(f.kind) || glyph(f));
    var t = el('span', 't', f.label);
    t.appendChild(el('small', '', [f.sub, note(f, placed)].filter(Boolean).join(' · ')));
    b.appendChild(t);
    b.addEventListener('pointerdown', function () {
      var p = document.getElementById('panel');
      if (tab === 'unplaced' && p) unplacedScroll = p.scrollTop;
    });
    b.addEventListener('click', function () {
      var p = document.getElementById('panel');
      if (tab === 'unplaced' && p) {
        unplacedScroll = p.scrollTop;
        unplacedReturn = true;
      }
      A.select({t: 'f', key: f.key});
    });
    return b;
  }
  function shortDate(d) {
    if (!d) return '';
    var t = new Date(String(d).length === 10 ? d + 'T12:00:00' : d);
    return isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
  }
  function lists() {
    var A = K.api;
    var cams = K.cameras().map(function (f) { return A.feature(f.key) || f; });
    return {cams: cams, unplaced: K.toPlace()};
  }
  function eventList() {
    var v = K.api && K.api.view() || {};
    return Array.isArray(v.events) ? v.events.slice() : [];
  }
  function eventWhen(ts) {
    var t = new Date(ts);
    if (isNaN(t.getTime())) return String(ts || '');
    return t.toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago'});
  }
  function eventsForKey(key) {
    return eventList().filter(function (e) { return e && e.key && e.key === key; });
  }
  function renderEventRows(panel, rows, emptyText) {
    var el = K.api.el, list, i, row, line;
    if (!rows.length) {
      panel.appendChild(el('p', '', emptyText || 'No events to show.'));
      return;
    }
    list = el('div', 'cx-elog');
    list.setAttribute('data-elog', '1');
    for (i = 0; i < rows.length; i++) {
      row = rows[i];
      line = el('div', 'cx-elog-row');
      line.appendChild(el('span', 'cx-elog-date', eventWhen(row.ts)));
      line.appendChild(el('span', 'cx-elog-name', row.name || 'Unmatched'));
      line.appendChild(el('span', 'cx-elog-type', row.type || ''));
      list.appendChild(line);
    }
    panel.appendChild(list);
  }
  var eventFilter = 'all';
  function eventsTab(panel) {
    var el = K.api.el, rows = eventList(), types = [], seen = {}, chips, note, i;
    K.start(panel, 'Event logs', K.api.colors.S);
    panel.appendChild(el('h2', '', 'Event logs'));
    if (!rows.length) {
      panel.appendChild(el('p', 'meta', 'No event log is in this report.'));
      panel.appendChild(el('p', '', 'No events to show.'));
      return;
    }
    note = (K.api.view().event_log && K.api.view().event_log.note) || 'The last 200 events are shown.';
    panel.appendChild(el('p', 'meta', note + ' Newest first. Events match a device only when the recorded name or id is an exact match.'));
    rows.forEach(function (e) {
      if (e && e.type && !seen[e.type]) { seen[e.type] = true; types.push(e.type); }
    });
    types.sort();
    chips = el('div', 'cx-elog-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Filter events by category');
    function chip(id, label) {
      var b = el('button', 'cx-btn cx-chip' + (eventFilter === id ? ' on' : ''));
      b.type = 'button';
      b.setAttribute('data-elog-filter', id);
      b.setAttribute('aria-pressed', String(eventFilter === id));
      b.appendChild(document.createTextNode(label));
      b.addEventListener('click', function () { eventFilter = id; if (K.api) K.api.redraw(); });
      return b;
    }
    chips.appendChild(chip('all', 'All'));
    types.forEach(function (ty) { chips.appendChild(chip(ty, ty)); });
    panel.appendChild(chips);
    if (eventFilter !== 'all') {
      rows = rows.filter(function (e) { return e && e.type === eventFilter; });
    }
    renderEventRows(panel, rows, 'No events in this category.');
  }

  function groupUnplaced(rows) {
    var by = {};
    rows.forEach(function (u) {
      var k = u.kind || 'device';
      if (!by[k]) by[k] = [];
      by[k].push(u);
    });
    return Object.keys(by).sort(function (a, b) {
      var ia = GROUP_ORDER.indexOf(a), ib = GROUP_ORDER.indexOf(b);
      if (ia < 0) ia = 90;
      if (ib < 0) ib = 90;
      return ia === ib ? a.localeCompare(b) : ia - ib;
    }).map(function (k) { return {kind: k, label: by[k][0].sub || k, items: by[k]}; });
  }

  // ----- Camera feeds: full-viewport overlay on the map, opened with the same intel panel -----
  function showFeeds(on, immediate) {
    var app = document.getElementById('app');
    var root = ensureNvr();
    if (feedsCloseTimer) { clearTimeout(feedsCloseTimer); feedsCloseTimer = 0; }
    if (app) app.classList.remove('cx-devices-nvr');
    if (on) {
      if (app) app.classList.add('cx-feeds-open');
      root.hidden = false;
      if (K.setIntel) K.setIntel(true);
      if (global.SAFE_LOCAL_LIVE && SAFE_LOCAL_LIVE.onShow) SAFE_LOCAL_LIVE.onShow(renderNvr);
      return;
    }
    if (global.SAFE_LOCAL_LIVE && SAFE_LOCAL_LIVE.stop) SAFE_LOCAL_LIVE.stop();
    if (immediate) {
      root.hidden = true;
      if (app) app.classList.remove('cx-feeds-open');
      return;
    }
    if (K.setIntel) K.setIntel(false);
    feedsCloseTimer = setTimeout(function () {
      feedsCloseTimer = 0;
      if (tab === 'feeds') return;
      root.hidden = true;
      if (app) app.classList.remove('cx-feeds-open');
    }, 320);
  }
  function ensureNvr() {
    if (nvr.root) return nvr.root;
    var A = K.api, el = A.el;
    nvr.root = el('section', 'cx-nvr');
    nvr.root.id = 'cx-nvr';
    nvr.root.hidden = true;
    nvr.root.setAttribute('aria-label', 'Camera feeds');
    var intel = document.getElementById('cx-intel');
    if (intel) intel.appendChild(nvr.root);
    else {
      var main = document.querySelector('main.grid');
      if (main) main.appendChild(nvr.root);
    }
    global.addEventListener('resize', function () {
      if (tab === 'feeds' && !nvr.solo) renderNvr();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || tab !== 'feeds') return;
      ev.preventDefault();
      ev.stopPropagation();
      if (global.SAFE_LOCAL_LIVE && SAFE_LOCAL_LIVE.stop) SAFE_LOCAL_LIVE.stop();
      if (nvr.solo) { nvr.solo = null; renderNvr(); }
      else setTab('map');
    }, true);
    return nvr.root;
  }
  function allShape() {
    var root = nvr.root, bar = root && root.querySelector('.cx-nvr-bar');
    var w = root ? root.clientWidth : 0;
    var h = root ? Math.max(0, root.clientHeight - (bar ? bar.offsetHeight : 0)) : 0;
    if (w >= h) return {cols: 4, rows: 3};
    return {cols: 3, rows: 4};
  }
  function layoutSpec() {
    if (nvr.layout === '1x1') return {cols: 1, rows: 1};
    if (nvr.layout === '2x2') return {cols: 2, rows: 2};
    if (nvr.layout === '3x3') return {cols: 3, rows: 3};
    return allShape();
  }
  function nvrTile(f, opts, cams) {
    var A = K.api, el = A.el, b = el('div', 'cx-nvr-tile' + (opts && opts.solo ? ' solo' : ''));
    b.setAttribute('role', 'button');
    b.tabIndex = 0;
    b.appendChild(K.stillBox(f, {big: !!(opts && opts.solo), label: ''}));
    b.appendChild(el('span', 'cx-nvr-badge', 'Still image · not live'));
    b.appendChild(el('span', 'cx-nvr-name', f.label || ''));
    var d = A.stillDate(f.key), when = d ? shortDate(d) : '';
    if (when) b.appendChild(el('span', 'cx-nvr-time', when));
    if (!(opts && opts.solo)) {
      b.addEventListener('click', function () { nvr.solo = f.key; renderNvr(); });
      b.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); nvr.solo = f.key; renderNvr(); }
      });
    }
    if (global.SAFE_LOCAL_LIVE && SAFE_LOCAL_LIVE.decorateTile) {
      SAFE_LOCAL_LIVE.decorateTile(b, f, opts, cams || lists().cams, renderNvr);
    }
    return b;
  }
  function renderNvr() {
    var A = K.api, el = A.el, root = ensureNvr(), cams = lists().cams;
    var spec = layoutSpec(), per = spec.cols * spec.rows;
    if (global.SAFE_LOCAL_LIVE && SAFE_LOCAL_LIVE.beforeRender) {
      SAFE_LOCAL_LIVE.beforeRender(cams, nvr, spec);
    }
    var pages = Math.max(1, Math.ceil((cams.length || 1) / per));
    if (nvr.page >= pages) nvr.page = pages - 1;
    if (nvr.page < 0) nvr.page = 0;
    var solo = nvr.solo && cams.filter(function (c) { return c.key === nvr.solo; })[0];
    root.replaceChildren();
    root.style.setProperty('--nvr-cols', String(spec.cols));
    root.style.setProperty('--nvr-rows', String(spec.rows));

    function bar(extra) {
      var top = el('div', 'cx-nvr-bar');
      var back = el('button', 'cx-btn cx-nvr-back', solo ? 'Back' : 'Back to map');
      back.type = 'button';
      back.addEventListener('click', function () {
        if (nvr.solo) { nvr.solo = null; renderNvr(); }
        else setTab('map');
      });
      top.appendChild(back);
      top.appendChild(el('b', 'cx-nvr-title', solo ? (solo.label || 'Camera') : 'Camera feeds'));
      if (!solo) {
        var layouts = el('div', 'cx-nvr-layouts');
        layouts.setAttribute('role', 'group');
        layouts.setAttribute('aria-label', 'Feed layout');
        [['1x1', '1×1'], ['2x2', '2×2'], ['3x3', '3×3'], ['all', 'All']].forEach(function (row) {
          var b = el('button', 'tg' + (nvr.layout === row[0] ? ' on solo' : ''), row[1]);
          b.type = 'button';
          b.setAttribute('aria-pressed', String(nvr.layout === row[0]));
          b.addEventListener('click', function () { nvr.layout = row[0]; nvr.page = 0; renderNvr(); });
          layouts.appendChild(b);
        });
        top.appendChild(layouts);
        if (pages > 1) {
          var pager = el('div', 'cx-nvr-page');
          var prev = el('button', 'cx-btn', 'Previous'); prev.type = 'button'; prev.disabled = nvr.page === 0;
          prev.addEventListener('click', function () { nvr.page -= 1; renderNvr(); });
          var next = el('button', 'cx-btn', 'Next'); next.type = 'button'; next.disabled = nvr.page >= pages - 1;
          next.addEventListener('click', function () { nvr.page += 1; renderNvr(); });
          pager.appendChild(prev);
          pager.appendChild(el('span', '', 'Page ' + (nvr.page + 1) + ' of ' + pages));
          pager.appendChild(next);
          top.appendChild(pager);
        }
      }
      if (extra) extra.forEach(function (n) { top.appendChild(n); });
      return top;
    }

    if (solo) {
      root.appendChild(bar());
      var stage = el('div', 'cx-nvr-solo');
      stage.appendChild(nvrTile(solo, {solo: true}, cams));
      root.appendChild(stage);
      return;
    }
    root.appendChild(bar());
    var grid = el('div', 'cx-nvr-grid');
    var slice = cams.slice(nvr.page * per, nvr.page * per + per);
    if (!cams.length) {
      grid.appendChild(el('p', 'cx-nvr-empty', 'No cameras are on record for this property.'));
    } else {
      slice.forEach(function (f) { grid.appendChild(nvrTile(f, null, cams)); });
    }
    root.appendChild(grid);
  }

  function unplacedTab(panel) {
    var A = K.api, el = A.el, rows = K.toPlace(), groups = groupUnplaced(rows);
    K.start(panel, 'Unplaced devices', A.colors.S);
    panel.appendChild(el('h2', '', 'Unplaced devices'));
    panel.appendChild(el('p', 'meta', 'Alarm devices and recorders with no pin on the image.'));
    if (!rows.length) {
      panel.appendChild(el('p', '', 'All recorded devices have a place on the image.'));
      return;
    }
    panel.appendChild(el('p', 'meta', rows.length + ' ' + K.plural(rows.length, 'device') + ' with no place on the image.'));
    groups.forEach(function (g) {
      var hd = el('h3', 'cx-ugroup');
      hd.appendChild(typeIcon(g.kind));
      hd.appendChild(document.createTextNode((g.label || g.kind) + ' (' + g.items.length + ')'));
      panel.appendChild(hd);
      g.items.forEach(function (u) { panel.appendChild(deviceRow(u, false)); });
    });
    if (unplacedReturn) { unplacedReturn = false; restoreUnplacedScroll(panel); }
  }

  function overview(panel) {
    if (tab === 'feeds') return true;
    if (!tab) {
      if (K.setIntel) K.setIntel(false);
      return true;
    }
    if (tab === 'events') eventsTab(panel);
    else unplacedTab(panel);
    return true;
  }

  function feature(f, panel) {
    var A = K.api, el = A.el;
    if (f.layer !== 'cameras' && f.layer !== 'zones') return false;
    if (tab === 'feeds') return true;
    if (tab === 'unplaced') unplacedReturn = true;
    if (K.setIntel) K.setIntel(true);
    if (tab !== 'unplaced' && tab !== 'events') {
      tab = null;
      paintTabs();
    }
    var placed = !!A.feature(f.key), fl = K.flags(f), mine = K.located(f.key);
    panel.replaceChildren();
    panel.style.setProperty('--c', A.colors.S);
    var back = A.back();
    if (tab === 'unplaced') back.textContent = '← Unplaced devices';
    panel.appendChild(back);
    panel.appendChild(el('div', 'sub', (f.sub || A.layerName[f.layer] || '') + (placed ? '' : ' · not placed on map')));
    panel.appendChild(el('h2', '', f.label));
    var tags = K.row();
    if (fl.noCam) tags.appendChild(K.tag('No camera view', 'warn'));
    if (f.layer === 'cameras' && fl.guess) tags.appendChild(K.tag('Best-guess spot', 'warn'));
    if (fl.mine) tags.appendChild(K.tag(fl.mine === 'review' ? 'Added · in review' : 'In the report', 'mine'));
    if (mine && mine.kind === 'where') tags.appendChild(K.tag('Described in a note' + (mine.stage === 'review' ? ' · in review' : ''), 'mine'));
    if (tags.children.length) panel.appendChild(tags);

    if (f.layer === 'cameras' && f.kind !== 'recorder') {
      panel.appendChild(el('h3', '', 'Still image'));
      panel.appendChild(K.stillBox(f, {big: true, label: 'Still image · not live'}));
    } else if (f.layer === 'zones') {
      var live = el('div', 'cx-live');
      live.appendChild(el('b', '', 'Current state'));
      live.appendChild(el('span', '', 'Live alarm status is not connected.'));
      panel.appendChild(live);
    }

    var facts = (f.facts || []).slice();
    if (f.reason && !mine) facts.push(f.reason);
    if (mine && mine.kind === 'where') facts.push('Owner note: ' + mine.text);
    if (facts.length) { panel.appendChild(el('h3', '', 'From the SAFE report')); panel.appendChild(A.list(facts)); }

    panel.appendChild(el('h3', '', 'Event log'));
    var matchedEvents = eventsForKey(f.key);
    if (!eventList().length) {
      panel.appendChild(el('p', 'meta', 'No event log is in this report.'));
    } else if (!matchedEvents.length) {
      panel.appendChild(el('p', 'meta', 'No events in this report are matched to this device.'));
    } else {
      panel.appendChild(el('p', 'meta', 'Events whose recorded name or id matches this device exactly. Newest first.'));
      renderEventRows(panel, matchedEvents);
    }

    var ins = A.insightsFor(f.key);
    panel.appendChild(el('h3', '', ins.length ? 'Takeaways that name this (' + ins.length + ')' : 'No takeaway names this directly'));
    ins.forEach(function (it) { panel.appendChild(A.insCard(it)); });
    return true;
  }

  K.page({
    id: 'devices',
    title: 'Devices',
    cls: 'cx-devices',
    badges: false,
    layers: ['cameras', 'zones', 'access', 'parcel'],
    ready: function () {
      if (K.api && K.api.setMode) K.api.setMode('2d');
      buildTabs();
      ensureNvr();
      var h = decodeURIComponent((global.location.hash || '').slice(1));
      if (h && (h.indexOf('cam:') === 0 || h.indexOf('zone:') === 0)) {
        showFeeds(false);
        if (K.setIntel) K.setIntel(true);
        if (K.api.feature(h) || K.api.unplaced(h)) K.api.select({t: 'f', key: h});
        return;
      }
      tab = readTab();
      paintTabs();
      if (tab === 'feeds') {
        showFeeds(true);
        renderNvr();
        return;
      }
      showFeeds(false);
      if (tab && K.setIntel) K.setIntel(true);
      else if (K.setIntel) K.setIntel(false);
    },
    meta: function () {
      var off = K.toPlace().length;
      return K.cameras().length + ' cameras and ' + K.alarmDevices().length + ' alarm devices on the image' +
        (off ? ' · ' + off + ' ' + K.plural(off, 'device') + ' not on the image' : '') +
        ' · 2D only · camera spots and standard 90° views are estimates, not measured';
    },
    overview: overview,
    feature: feature
  });
})(window);
