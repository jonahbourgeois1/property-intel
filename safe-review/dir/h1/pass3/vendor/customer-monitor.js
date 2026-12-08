/* Monitor · Today, Changes, Patrol and Incidents. Devices and Community are their own pages under Monitor.
   Today is a short digest built only from facts already in the unlocked report: the alarm system's event
   log packed into the encrypted payload, the device roster and the aerial survey date. It is not
   live. Incidents (moved here from Respond, Dec 4 10:01): cards built only from the alarm system's event log; each
   step shows a time only when one is recorded; sending is disabled. Changes is a marked mockup: Level 1 change detection needs a second aerial image, and none
   exists, so it lists nothing. Patrol is shown as above Level 1 and is a marked preview. Nothing is
   fetched by this file and nothing is made up. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var SUBS = ['today', 'changes', 'patrol', 'incidents'];
  var sub = K.hashTab(SUBS);
  var WATCH = [
    ['vegetation', 'Vegetation growth'],
    ['construction', 'New construction'],
    ['roof', 'Roof'],
    ['access', 'Access and the driveway']
  ];

  function events() { var v = K.api.view(); return Array.isArray(v.events) ? v.events : []; }
  function day(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '').slice(0, 10) : d.toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'});
  }
  function stamp(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '') : d.toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  }
  function countBy(rows, f) {
    var out = {};
    rows.forEach(function (r) { var k = f(r); if (k) out[k] = (out[k] || 0) + 1; });
    return Object.keys(out).map(function (k) { return [k, out[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function card(kind, head, body, meta) {
    var el = K.api.el, c = el('article', 'cx-wn-card cx-wn-wide cx-mon-card');
    c.setAttribute('data-mon-item', kind);
    var m = el('div', 'cx-wn-label cx-feed-meta');
    m.appendChild(el('span', '', meta || 'From this report'));
    c.appendChild(m);
    c.appendChild(el('h3', 'cx-wn-head', head));
    if (body) c.appendChild(el('p', 'take', body));
    return c;
  }

  // Today: at most 5 items, each a recorded fact. With no event log, it says so.
  function todayItems() {
    var v = K.api.view(), ev = events(), out = [];
    if (ev.length) {
      var last = ev[0];
      out.push(['latest', 'Latest logged event: ' + last.type,
        (last.name ? last.name + ' · ' : '') + stamp(last.ts) + ' · alarm system event log', 'Event log']);
      var first = ev[ev.length - 1];
      out.push(['summary', ev.length + ' events in the log',
        day(first.ts) + ' to ' + day(last.ts) + ': ' + countBy(ev, function (r) { return r.type; }).map(function (x) { return x[0] + ' ' + x[1]; }).join(', ') + '.',
        'Event log']);
      var trouble = ev.filter(function (r) { return /trouble/i.test(r.type) && r.name; });
      if (trouble.length) {
        var top = countBy(trouble, function (r) { return r.name; })[0];
        out.push(['trouble', 'Most Trouble events come from one device or zone',
          top[0] + ': ' + top[1] + ' of ' + trouble.length + ' Trouble events in the log.', 'Event log']);
      }
    }
    var cams = K.cameras().length, devs = K.alarmDevices().length;
    out.push(['devices', cams + ' ' + K.plural(cams, 'camera') + ' and ' + devs + ' alarm ' + K.plural(devs, 'device') + ' on the map',
      'Camera stills, the event log and devices not on the map are on Monitor · Devices.', 'Devices']);
    var d = v.imagery && v.imagery.survey_date;
    if (d) out.push(['survey', 'Aerial image of ' + K.longDate(d), 'The assessment was read from this image. No newer image is on record.', 'Assess']);
    return out.slice(0, 5);
  }

  function today(panel) {
    var el = K.api.el;
    panel.appendChild(el('h2', 'cx-wn-title', 'Today'));
    panel.appendChild(el('p', 'meta', 'A short digest from this report: the alarm system\'s event log, the device roster and the survey date. Not live; the log is as of when the report was built.'));
    var items = todayItems();
    if (!events().length) panel.appendChild(el('p', 'cx-wn-banner', 'No event log is in this report.'));
    items.forEach(function (x) { panel.appendChild(card(x[0], x[1], x[2], x[3])); });
    var r = K.row();
    var a = el('a', 'cx-btn', 'Open Devices'); a.href = K.href('customer-devices.html'); r.appendChild(a);
    var b = el('a', 'cx-btn', 'Open Community'); b.href = K.href('customer-whats-new.html'); r.appendChild(b);
    panel.appendChild(r);
  }

  function changes(panel) {
    var el = K.api.el, v = K.api.view(), d = v.imagery && v.imagery.survey_date;
    panel.appendChild(el('h2', 'cx-wn-title', 'Changes'));
    panel.appendChild(el('p', 'cx-mock-banner', 'Mockup · not connected. Change detection compares a newer aerial image with this one. No newer image exists, so nothing is listed.'));
    var info = el('dl', 'cx-dl');
    info.appendChild(el('dt', '', 'Last aerial image'));
    info.appendChild(el('dd', '', d ? K.longDate(d) : 'Not recorded'));
    info.appendChild(el('dt', '', 'Next update'));
    info.appendChild(el('dd', '', 'Not scheduled'));
    panel.appendChild(info);
    var grid = el('div', 'cx-wn-grid');
    grid.setAttribute('data-mon-changes', '1');
    WATCH.forEach(function (w) {
      var c = el('article', 'cx-wn-card');
      c.setAttribute('data-change', w[0]);
      c.appendChild(el('div', 'cx-wn-label', w[1]));
      c.appendChild(el('p', 'cx-wn-empty', 'No comparison yet'));
      c.appendChild(el('p', 'cx-wn-note', 'Needs a second aerial image.'));
      grid.appendChild(c);
    });
    panel.appendChild(grid);
  }

  function patrol(panel) {
    var el = K.api.el, cams = K.cameras().length;
    panel.appendChild(el('h2', 'cx-wn-title', 'Patrol'));
    panel.appendChild(el('p', 'cx-mock-banner cx-above', 'Above Level 1 · preview mockup. Virtual Patrol is not part of this report and is not connected.'));
    panel.appendChild(el('p', 'meta', 'Virtual Patrol would check the cameras on a schedule and report what changed. The level it belongs to is not decided yet.'));
    panel.appendChild(card('patrol-cams', cams + ' ' + K.plural(cams, 'camera') + ' on record', 'These are the cameras a patrol could check. No patrol has run.', 'Devices'));
    var items = (K.store('property').get({items: []}).items || []).filter(function (x) { return x.type === 'watch-area' || x.type === 'watch-spot'; });
    panel.appendChild(el('h3', '', 'Your watch areas'));
    if (!items.length) panel.appendChild(el('p', 'cx-wn-note', 'None yet. Add an "Area to watch" or a "Spot I want watched" on My Property.'));
    items.forEach(function (x) { panel.appendChild(el('p', 'cx-wn-note', (x.label || 'Untitled') + ' · ' + (x.status || 'draft') + ' · owner-reported, this browser only')); });
    var r = K.row(), a = el('a', 'cx-btn', 'Open My Property'); a.href = K.href('customer-property.html'); r.appendChild(a);
    panel.appendChild(r);
  }

  // Incidents helpers: same storage key ('respond') as before the move, so saved after-action notes stay.
  function incResp() { return K.store('respond').get({contacts: [], gateOptIn: false, notes: {}}); }
  function incSaveResp(x) { K.store('respond').set(x); }
  function incidentStamp(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '') : d.toLocaleString(undefined, {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'});
  }
  function disabledBtn(label) {
    var b = K.api.el('button', 'cx-btn', label); b.type = 'button'; b.disabled = true; b.setAttribute('aria-disabled', 'true');
    return b;
  }
  // Event categories treated as an incident card. Others are counted, not carded.
  var INCIDENT_TYPES = /verification|signal|alarm|intrusion|panic|fire|sensor/i;

  // ------------------------------------------------------------ Incidents
  function incidentCard(ev, idx) {
    var el = K.api.el, r = incResp(), c = el('article', 'cx-wn-card cx-wn-wide cx-incident');
    c.setAttribute('data-incident', ev.type);
    c.appendChild(el('div', 'cx-wn-label', ev.type + ' · alarm system event log'));
    c.appendChild(el('h3', 'cx-wn-head', (ev.name || 'Device or zone not named') + ' · ' + incidentStamp(ev.ts)));
    var dl = el('dl', 'cx-dl');
    dl.appendChild(el('dt', '', 'Where'));
    dl.appendChild(el('dd', '', ev.key ? 'Matched to a device on the map' : 'Not matched to a device on the map'));
    dl.appendChild(el('dt', '', 'Who was notified'));
    dl.appendChild(el('dd', '', 'Not connected'));
    c.appendChild(dl);
    var tl = el('ol', 'cx-timeline');
    [['Detected', ev.ts], ['Verified', null], ['Notified', null], ['Responder dispatched', null], ['Resolved', null]].forEach(function (s) {
      var li = el('li', s[1] ? 'on' : '');
      li.appendChild(el('b', '', s[0]));
      li.appendChild(el('span', '', s[1] ? incidentStamp(s[1]) : 'Not recorded'));
      tl.appendChild(li);
    });
    c.appendChild(tl);
    c.appendChild(el('p', 'cx-wn-note', 'What to do now: event checklists are templates pending Vyanet approval.'));
    var noteKey = ev.ts + '|' + ev.type + '|' + (ev.name || '');
    var ta = el('textarea', 'cx-input');
    ta.rows = 2; ta.maxLength = 500; ta.placeholder = 'After-action note (this browser only)';
    ta.setAttribute('aria-label', 'After-action note');
    ta.value = (r.notes || {})[noteKey] || '';
    ta.addEventListener('change', function () { var rr = incResp(); rr.notes = rr.notes || {}; rr.notes[noteKey] = ta.value; incSaveResp(rr); });
    c.appendChild(ta);
    var go = el('a', 'cx-btn', 'Add a property item'); go.href = K.href('customer-property.html');
    c.appendChild(K.row(go, disabledBtn('Send · Not connected')));
    return c;
  }
  function incidents(panel) {
    var el = K.api.el, v = K.api.view(), ev = Array.isArray(v.events) ? v.events : [];
    panel.appendChild(el('h2', 'cx-wn-title', 'Incidents'));
    panel.appendChild(el('p', 'meta', 'Built only from your alarm system\'s event log in this report. Each step shows a time only when one is recorded. Nothing is sent.'));
    if (!ev.length) { panel.appendChild(el('p', 'cx-wn-banner', 'No event log is in this report, so there are no incidents.')); return; }
    var cards = ev.filter(function (e) { return INCIDENT_TYPES.test(e.type || ''); });
    var rest = {};
    ev.forEach(function (e) { if (!INCIDENT_TYPES.test(e.type || '')) rest[e.type] = (rest[e.type] || 0) + 1; });
    if (!cards.length) panel.appendChild(el('p', 'cx-wn-note', 'No verification, signal or alarm events are in the log.'));
    cards.forEach(function (e, i) { panel.appendChild(incidentCard(e, i)); });
    var keys = Object.keys(rest);
    if (keys.length) {
      var sum = el('section', 'cx-wn-block cx-wn-wide');
      sum.setAttribute('data-incident-other', '1');
      sum.appendChild(el('h3', '', 'Other logged events, not carded'));
      sum.appendChild(el('p', 'cx-wn-note', keys.sort(function (a, b) { return rest[b] - rest[a]; }).map(function (k) { return k + ' ' + rest[k]; }).join(' · ') + '. They are listed on Monitor · Devices.'));
      panel.appendChild(sum);
    }
  }

  function setSub(next) {
    sub = SUBS.indexOf(next) >= 0 ? next : 'today';
    if (K.syncSubnav) K.syncSubnav();
    if (K.api) K.api.redraw();
  }

  function overview(panel) {
    var A = K.api;
    if (K.setIntel) K.setIntel(true);
    K.start(panel, 'Monitor', A.colors.S);
    if (sub === 'changes') changes(panel);
    else if (sub === 'patrol') patrol(panel);
    else if (sub === 'incidents') incidents(panel);
    else today(panel);
    return true;
  }

  K.page({
    id: 'monitor',
    title: 'Monitor',
    cls: 'cx-whatsnew cx-monitor',
    layers: [],
    badges: false,
    sub: function () { return sub; },
    meta: function () { return 'Monitor · what is being watched at this property, from this report · not live'; },
    ready: function () { if (K.setIntel) K.setIntel(true); },
    overview: overview
  });
  global.addEventListener('hashchange', function () { setSub(K.hashTab(SUBS)); });
})(window);
