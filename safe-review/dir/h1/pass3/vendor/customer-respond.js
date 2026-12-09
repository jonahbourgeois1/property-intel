/* Respond · Action plan and Response plan. (Incidents moved to Monitor, Dec 4 10:01.) Owner-facing only; there is no responder view.
   Action plan: the report's own follow-ups, ranked and grouped by S/A/F/E, with an owner status kept
   in this browser. Nothing new is written.
   Response plan: emergency contacts (start empty, typed by the owner, this browser only), event
   checklists (templates pending Vyanet approval, with no steps yet), and a responder sheet whose
   fields quote this report's own takeaways, each with a status chip. Gate codes are opt-in and are
   never stored here. No video, stream or still links.
   An old Respond #incidents link goes to Monitor · Incidents. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var SUBS = ['plan', 'response'];
  // Older links to Respond · Incidents: Incidents now lives under Monitor.
  if (/^#incidents$/i.test(global.location.hash || '')) {
    global.location.replace(K.href('customer-monitor.html#incidents'));
  }
  var sub = K.hashTab(SUBS);
  var LET = ['S', 'A', 'F', 'E'];
  var STATUS = [['open', 'Open'], ['done', 'Done'], ['na', 'Not applicable']];
  var CHIP = {rec: 'Recorded', est: 'Estimated', own: 'Owner-reported', none: 'Not recorded'};
  // Responder sheet rows: each quotes one takeaway from this report, found by id and confirmed by
  // its own words. If that takeaway is missing or reads differently, the row says "Not recorded".
  var SHEET = [
    ['Street entrance', 'S2', /street entrance/i, 'est'],
    ['Way in, and the staging plan', 'S3', /driveway|way in/i, 'est'],
    ['Gate or key box', 'S5', /gate|key box/i, 'none'],
    ['Turnaround and second way out', null, null, 'none'],
    ['Water and hydrant', 'F1', /hydrant/i, 'rec'],
    ['Fire district', 'F5', /fire/i, 'rec'],
    ['Outdoor hazards', 'A1', /fire pit|pool/i, 'rec'],
    ['Decks, fire pit and chimneys', 'F4', /deck|chimney/i, 'rec'],
    ['Rooftop panels', 'A3', /panel/i, 'rec']
  ];
  var CHECKLISTS = ['Fire or smoke', 'Wildfire evacuation', 'Intrusion or alarm', 'Medical', 'Water or system trouble'];
  // Event categories treated as an incident card. Others are counted, not carded.
  var INCIDENT_TYPES = /verification|signal|alarm|intrusion|panic|fire|sensor/i;

  function plan() { return K.store('plan').get({}); }
  function setPlan(id, val) { var p = plan(); p[id] = val; K.store('plan').set(p); if (K.refreshRibbon) K.refreshRibbon(); }
  function resp() { return K.store('respond').get({contacts: [], gateOptIn: false, notes: {}}); }
  function saveResp(r) { K.store('respond').set(r); }
  function byId(id) { return K.takeaways().filter(function (it) { return it.id === id; })[0] || null; }
  function chip(kind) { var c = K.api.el('span', 'cx-chip cx-chip-' + kind, CHIP[kind]); c.setAttribute('data-chip', kind); return c; }
  function stamp(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '') : d.toLocaleString(undefined, {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'});
  }
  function disabledBtn(label) {
    var b = K.api.el('button', 'cx-btn', label); b.type = 'button'; b.disabled = true; b.setAttribute('aria-disabled', 'true');
    return b;
  }

  // ------------------------------------------------------------ Action plan
  function actionPlan(panel) {
    var A = K.api, el = A.el, st = plan();
    panel.appendChild(el('h2', 'cx-wn-title', 'Action plan'));
    panel.appendChild(el('p', 'meta', 'The follow-ups from your SAFE takeaways, in rank order. Mark each one; your marks stay in this browser.'));
    if (!K.takeaways().some(function (it) { return (it.followup || '').trim(); })) panel.appendChild(el('p', 'cx-wn-banner', 'No follow-ups are in this report.'));
    LET.forEach(function (k) {
      var its = K.takeaways().filter(function (it) { return it.el === k && (it.followup || '').trim(); })
        .sort(function (a, b) { return (a.rank || 99) - (b.rank || 99); });
      if (!its.length) return;
      var h = el('h3', '', A.names[k] + ' · ' + its.length); h.style.color = A.colors[k];
      panel.appendChild(h);
      its.forEach(function (it) {
        var c = el('article', 'cx-wn-card cx-wn-wide cx-act');
        c.setAttribute('data-act', it.id);
        c.style.borderTopColor = A.colors[k];
        c.appendChild(el('div', 'cx-wn-label', it.id + ' · ' + it.title));
        c.appendChild(el('p', 'follow', it.followup.trim()));
        var sel = el('select', 'cx-input cx-act-status');
        sel.setAttribute('aria-label', 'Status for ' + it.id);
        STATUS.forEach(function (s) { var o = el('option', '', s[1]); o.value = s[0]; if ((st[it.id] || 'open') === s[0]) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', function () { setPlan(it.id, sel.value); });
        c.appendChild(K.row(sel));
        panel.appendChild(c);
      });
    });
  }

  // ------------------------------------------------------------ Response plan
  function contacts(panel) {
    var el = K.api.el, r = resp();
    var box = el('section', 'cx-wn-block cx-wn-wide');
    box.setAttribute('data-resp', 'contacts');
    box.appendChild(el('h3', '', 'Emergency contacts · Sample'));
    box.appendChild(el('p', 'meta', 'Who is called, in order. You type these; they stay in this browser and are not sent anywhere.'));
    if (!r.contacts.length) box.appendChild(el('p', 'cx-wn-note', 'No contacts yet.'));
    r.contacts.forEach(function (c, i) {
      var line = el('div', 'cx-inline cx-contact');
      line.appendChild(el('span', '', (i + 1) + '. ' + c.name + (c.role ? ' · ' + c.role : '') + (c.phone ? ' · ' + c.phone : '')));
      line.appendChild(K.btn('Remove', function () { var rr = resp(); rr.contacts.splice(i, 1); saveResp(rr); K.api.redraw(); }, 'quiet'));
      box.appendChild(line);
    });
    var form = el('form', 'cx-inline');
    var name = el('input', 'cx-input'); name.placeholder = 'Name'; name.maxLength = 60; name.setAttribute('aria-label', 'Contact name');
    var role = el('input', 'cx-input'); role.placeholder = 'Role (e.g. owner, caretaker)'; role.maxLength = 60; role.setAttribute('aria-label', 'Contact role');
    var phone = el('input', 'cx-input'); phone.placeholder = 'Phone'; phone.maxLength = 30; phone.type = 'tel'; phone.setAttribute('aria-label', 'Contact phone');
    var add = el('button', 'cx-btn', 'Add contact'); add.type = 'submit';
    form.appendChild(name); form.appendChild(role); form.appendChild(phone); form.appendChild(add);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!name.value.trim()) return;
      var rr = resp(); rr.contacts.push({name: name.value.trim(), role: role.value.trim(), phone: phone.value.trim()}); saveResp(rr); K.api.redraw();
    });
    box.appendChild(form);
    panel.appendChild(box);
  }
  function checklists(panel) {
    var el = K.api.el, box = el('section', 'cx-wn-block cx-wn-wide');
    box.setAttribute('data-resp', 'checklists');
    box.appendChild(el('h3', '', 'Event checklists · Sample'));
    box.appendChild(el('p', 'meta', 'What to do for each kind of event. Vyanet writes and approves these steps.'));
    var grid = el('div', 'cx-wn-grid');
    CHECKLISTS.forEach(function (name) {
      var c = el('article', 'cx-wn-card');
      c.setAttribute('data-checklist', name);
      c.appendChild(el('div', 'cx-wn-label', name));
      c.appendChild(el('p', 'cx-wn-empty', 'Sample template, pending Vyanet approval'));
      c.appendChild(el('p', 'cx-wn-note', 'No steps yet.'));
      grid.appendChild(c);
    });
    box.appendChild(grid);
    panel.appendChild(box);
  }
  function sheetRow(label, kind, value, src) {
    var el = K.api.el, tr = el('tr');
    tr.setAttribute('data-sheet', label);
    tr.appendChild(el('th', '', label));
    var td = el('td');
    td.appendChild(chip(kind));
    td.appendChild(el('span', 'cx-sheet-val', value));
    if (src) td.appendChild(el('small', 'cx-sheet-src', src));
    tr.appendChild(td);
    return tr;
  }
  function sheet(panel) {
    var el = K.api.el, r = resp(), box = el('section', 'cx-wn-block cx-wn-wide');
    box.setAttribute('data-resp', 'sheet');
    box.appendChild(el('h3', '', 'Responder sheet (draft)'));
    box.appendChild(el('p', 'meta', 'What a responder would be told, from this report. Every field shows how it is known. You decide whether to share it. No video, stream or camera image is ever included.'));
    var t = el('table', 'cx-sheet');
    SHEET.forEach(function (s) {
      var it = s[1] ? byId(s[1]) : null;
      var ok = it && s[2] && s[2].test((it.title || '') + ' ' + (it.takeaway || ''));
      if (!ok) { t.appendChild(sheetRow(s[0], 'none', 'Not recorded', null)); return; }
      t.appendChild(sheetRow(s[0], s[3], it.takeaway, 'From takeaway ' + it.id));
    });
    var propane = K.asks().filter(function (q) { return /propane|fuel tank/i.test(q.text || ''); })[0];
    t.appendChild(sheetRow('Propane or fuel tank', 'none', 'Not recorded' + (propane ? ' · asked on Assess · Questions' : ''), null));
    var cams = K.cameras().length, devs = K.alarmDevices().length;
    t.appendChild(sheetRow('Devices', 'rec', cams + ' ' + K.plural(cams, 'camera') + ' and ' + devs + ' alarm ' + K.plural(devs, 'device') + ', names and map spots only', 'From the alarm system roster'));
    var shared = (K.store('property').get({items: []}).items || []).filter(function (x) { return x.share === 'yes' && x.status === 'added'; });
    t.appendChild(sheetRow('Your items', shared.length ? 'own' : 'none', shared.length ? shared.map(function (x) { return x.label; }).join(', ') : 'None shared. Items from My Property join only when you share them and they are added after review.', null));
    box.appendChild(t);

    var gate = el('div', 'cx-gate');
    gate.setAttribute('data-resp', 'gate-code');
    var lab = el('label', 'cx-inline');
    var cb = el('input'); cb.type = 'checkbox'; cb.setAttribute('data-gate-optin', '1'); cb.checked = !!r.gateOptIn;
    cb.addEventListener('change', function () { var rr = resp(); rr.gateOptIn = cb.checked; saveResp(rr); K.api.redraw(); });
    lab.appendChild(cb);
    lab.appendChild(el('span', '', 'Include a gate code line (Sample, opt-in, off by default)'));
    gate.appendChild(lab);
    gate.appendChild(el('p', 'cx-wn-note', r.gateOptIn ? 'Gate code: Provided on request. No code is stored in this Sample.' : 'Gate code: not included.'));
    box.appendChild(gate);
    var share = K.row(disabledBtn('Share a read-only link · Sample, not connected'), disabledBtn('Send to monitoring center · Sample, not connected'));
    box.appendChild(share);
    box.appendChild(el('p', 'cx-mock-note', 'Sample: sharing is off. Fire monitoring here adds to code-required alarm monitoring and never replaces it.'));
    panel.appendChild(box);
  }
  function responsePlan(panel) {
    var el = K.api.el;
    panel.appendChild(el('h2', 'cx-wn-title', 'Response plan'));
    panel.appendChild(el('p', 'meta', 'Plan ahead for a fire, medical emergency, or intrusion. Start with who to call and what information responders would need.'));
    contacts(panel);
    checklists(panel);
    sheet(panel);
  }

  function setSub(next) {
    sub = SUBS.indexOf(next) >= 0 ? next : 'plan';
    if (K.syncSubnav) K.syncSubnav();
    if (K.api) K.api.redraw();
  }
  function overview(panel) {
    if (K.setIntel) K.setIntel(true);
    K.start(panel, 'Respond', K.api.colors.F);
    if (sub === 'response') responsePlan(panel);
    else actionPlan(panel);
    return true;
  }

  K.page({
    id: 'respond',
    title: 'Respond',
    cls: 'cx-whatsnew cx-respond',
    layers: [],
    badges: false,
    sub: function () { return sub; },
    meta: function () { return 'Respond · for you, the owner · nothing here is sent'; },
    ready: function () { if (K.setIntel) K.setIntel(true); },
    overview: overview
  });
  global.addEventListener('hashchange', function () {
    if (/^#incidents$/i.test(global.location.hash || '')) { global.location.replace(K.href('customer-monitor.html#incidents')); return; }
    setSub(K.hashTab(SUBS));
  });
})(window);
