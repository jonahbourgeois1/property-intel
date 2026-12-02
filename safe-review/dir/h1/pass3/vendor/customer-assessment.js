/* Customer view 1, SAFE Assessment: the report's takeaways sorted by what they are about. The four
   letters are Security (including access and emergency response), Assets, Fire and Environment.
   The image carries the takeaway pins and the existing device pins. No outline, zone, region
   or other layer is drawn until a takeaway pin is picked; then the pin shows only the things it names.
   Picking a device pin draws that device's field of view, if one is already mapped, and opens its
   panel (saved still, event log, and a link to Devices). Everything is read from the
   unlocked report: no device, camera or place is made up. Questions that ask for information only the owner can provide are listed
   in the Questions sub-tab, with no takeaway pin, and can also be answered in a pin's panel when they still belong to a takeaway. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var LETTERS = ['S', 'A', 'F', 'E'];
  var chosen = null;   // the SAFE letter the list and the pins are narrowed to, or null for all four
  var devTab = 'feed'; // Live feed or Event log on a device's panel
  var sub = K.hashTab(['assessment', 'questions']);
  var qaOpen = false;
  var qaPrefill = '';

  function appEl() { return document.getElementById('app'); }
  var wasPicked = false;
  function picked(on) {
    wasPicked = !!on;
    appEl().classList.toggle('cx-picked', !!on);
    if (on) appEl().classList.remove('cx-dev-on');
  }
  function deviceOn(on) {
    appEl().classList.toggle('cx-dev-on', !!on);
    if (on) { wasPicked = false; appEl().classList.remove('cx-picked'); }
  }
  // Putting the image back to pins only also puts the view back to where it opened (a pin zooms to what it names).
  function refit() {
    var b = document.querySelector('.zoom button[aria-label="Reset the view"]');
    if (b) b.click();
  }
  function pins() { return K.api.view().insights.filter(function (it) { return it.badge && K.isTakeaway(it); }); }
  // Roster devices already in the report: cameras on the image, plus any camera or recorder with no pin.
  function roster() {
    var A = K.api, placed = K.cameras().map(function (f) { return A.feature(f.key) || f; });
    var unplaced = (A.view().unplaced || []).filter(function (u) { return u.layer === 'cameras'; });
    return {placed: placed, unplaced: unplaced};
  }
  function hasFov(f) {
    return (f.shapes || []).some(function (sh) { return (sh.t === 'poly' || sh.t === 'polygon') && sh.pts && sh.pts.length >= 3; });
  }
  function openFor(k) {
    return K.openAsks().filter(function (q) { return q.ins.el === k; }).length;
  }
  function layerCounts(keys) {
    var A = K.api, by = {}, order = [];
    keys.forEach(function (key) {
      var f = A.feature(key);
      if (!f || f.layer === 'refs' || f.layer === 'parcel') return;
      var name = (A.layers.filter(function (L) { return L[0] === f.layer; })[0] || [])[1] || A.layerName[f.layer] || 'Other';
      if (!by[name]) { by[name] = 0; order.push(name); }
      by[name] += 1;
    });
    return order.map(function (n) { return n + ' · ' + by[n]; });
  }

  // The four SAFE cells double as the filter: one narrows the list and the pins to that letter, again lifts it.
  function pick(k) {
    var A = K.api, btn = document.getElementById('el-' + k);
    chosen = chosen === k ? null : k;
    if (btn) btn.click();
    A.redraw();
  }
  function cell(k, list) {
    var A = K.api, el = A.el, mine = list.filter(function (it) { return it.el === k; }), open = openFor(k);
    var pinN = mine.filter(function (it) { return it.badge; }).length;
    var b = el('button', 'cx-cell' + (chosen === k ? ' on' : ''));
    b.type = 'button';
    b.style.setProperty('--c', A.colors[k]);
    b.setAttribute('aria-pressed', String(chosen === k));
    b.appendChild(el('span', 'cx-cell-k', k));
    var t = el('span', 'cx-cell-t');
    t.appendChild(el('b', '', A.names[k]));
    t.appendChild(el('small', '', pinN + ' ' + K.plural(pinN, 'pin') + (open ? ' · ' + open + ' ' + K.plural(open, 'question') + ' for you' : '')));
    b.appendChild(t);
    b.addEventListener('click', function () { pick(k); });
    return b;
  }

  function deviceRow(f, placed) {
    var A = K.api, el = A.el, b = el('button', 'ins cx-dev');
    b.type = 'button';
    var t = el('span', 't', f.label);
    t.appendChild(el('small', '', placed ? (f.sub || 'Camera') : 'Not placed'));
    b.appendChild(t);
    b.addEventListener('click', function () { A.select({t: 'f', key: f.key}); });
    return b;
  }

  function questionNotesKey() {
    var cfg = global.SAFE_REVIEW_CONFIG || {};
    return 'safe-customer-qnotes-v1:' + String(cfg.lot_key || '');
  }
  function loadQuestionNotes() {
    try { return JSON.parse(global.localStorage.getItem(questionNotesKey()) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function saveQuestionNote(id, text) {
    var notes = loadQuestionNotes();
    if (text) notes[id] = text;
    else delete notes[id];
    try { global.localStorage.setItem(questionNotesKey(), JSON.stringify(notes)); }
    catch (e) { /* in memory only */ }
  }

  function setSub(next) {
    if (next !== 'assessment' && next !== 'questions') next = 'assessment';
    sub = next;
    qaOpen = qaOpen && next === 'questions';
    try {
      var path = location.pathname + location.search + (next === 'questions' ? '#questions' : '#assessment');
      if (history && history.replaceState) history.replaceState(null, '', path);
      else location.hash = next;
    } catch (e) { /* hash is optional in this mockup */ }
    if (next === 'questions' && K.api && K.api.select) K.api.select(null);
    if (K.api) K.api.redraw();
  }

  function isPlacementAsk(q) {
    return /\b(place|places|placing|pin|pins|pinning|mark on the map|finish the map)\b/i.test(q.text || '');
  }

  function subTabs() {
    var box = K.tabs([
      ['assessment', 'Assessment'],
      ['questions', 'Questions' + (K.asks().length ? ' · ' + K.asks().length : '')]
    ], sub, function (next) { setSub(next); }, 'SAFE Assessment sections');
    box.className = 'cx-tabs cx-subtabs';
    return box;
  }

  function attachQuestionExtras(box, q) {
    var el = K.api.el;
    if (isPlacementAsk(q)) {
      var place = el('button', 'cx-btn', 'Placement coming soon');
      place.type = 'button';
      place.disabled = true;
      place.setAttribute('aria-disabled', 'true');
      box.appendChild(K.row(place));
    }
    var note = el('textarea', 'cx-qnote');
    note.rows = 2;
    note.setAttribute('aria-label', 'Note (optional)');
    note.placeholder = 'Note (optional)';
    var notes = loadQuestionNotes();
    var ans = K.findAdd('answer', q.id);
    if (notes[q.id]) note.value = notes[q.id];
    else if (ans && ans.note) note.value = ans.note;
    note.addEventListener('change', function () {
      saveQuestionNote(q.id, note.value.trim());
    });
    box.appendChild(note);
    var ask = el('button', 'cx-btn', 'Ask in Q&A');
    ask.type = 'button';
    ask.addEventListener('click', function () {
      qaOpen = true;
      qaPrefill = q.text || '';
      if (sub !== 'questions') setSub('questions');
      else K.api.redraw();
    });
    box.appendChild(K.row(ask));
  }

  function qaMock(panel) {
    var el = K.api.el;
    var toggle = el('button', 'cx-btn cx-qa-toggle' + (qaOpen ? ' on' : ''), 'Q&A with the SAFE assistant (Botpress)');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', String(qaOpen));
    var box = el('div', 'cx-qa-mock');
    box.setAttribute('data-qa-mock', '1');
    box.hidden = !qaOpen;
    toggle.addEventListener('click', function () {
      qaOpen = !qaOpen;
      box.hidden = !qaOpen;
      toggle.classList.toggle('on', qaOpen);
      toggle.setAttribute('aria-expanded', String(qaOpen));
    });
    panel.appendChild(K.row(toggle));
    box.appendChild(el('p', 'cx-qa-banner', 'Not connected, mockup'));
    box.appendChild(el('p', 'meta', 'This is a mockup of a Q&A chat with the SAFE assistant. Nothing is sent over the network, and no Botpress script, key or URL is loaded.'));
    var thread = el('div', 'cx-qa-thread');
    var ex1 = el('div', 'cx-msg cx-bot');
    ex1.appendChild(el('span', 'cx-chat-lbl', 'Example'));
    ex1.appendChild(el('p', '', 'I can help you work through the questions in this report when the assistant is connected.'));
    var ex2 = el('div', 'cx-msg cx-you');
    ex2.appendChild(el('span', 'cx-chat-lbl', 'Example'));
    ex2.appendChild(el('p', '', 'How should I answer the open questions about the driveway?'));
    thread.appendChild(ex1);
    thread.appendChild(ex2);
    box.appendChild(thread);
    var form = el('form', 'cx-inline cx-qa-form');
    var input = el('input', 'cx-input');
    input.type = 'text';
    input.setAttribute('aria-label', 'Message to the SAFE assistant (mockup, not sent)');
    input.placeholder = 'Type a message… (not sent)';
    if (qaPrefill) input.value = qaPrefill;
    var send = el('button', 'cx-btn cx-primary', 'Send (mock)');
    send.type = 'submit';
    form.appendChild(input);
    form.appendChild(send);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var text = (input.value || '').trim();
      if (!text) return;
      var you = el('div', 'cx-msg cx-you');
      you.appendChild(el('span', 'cx-chat-lbl', 'You · mockup, not sent'));
      you.appendChild(el('p', '', text));
      thread.appendChild(you);
      var bot = el('div', 'cx-msg cx-bot');
      bot.appendChild(el('span', 'cx-chat-lbl', 'SAFE assistant · not connected, mockup'));
      bot.appendChild(el('p', '', 'This mockup is not connected, so nothing was sent and no answer was returned.'));
      thread.appendChild(bot);
      input.value = '';
      qaPrefill = '';
    });
    box.appendChild(form);
    panel.appendChild(box);
    if (qaPrefill) setTimeout(function () { input.focus(); }, 0);
  }

  function questionsOverview(panel) {
    var A = K.api, el = A.el, qs = K.asks();
    picked(false);
    deviceOn(false);
    K.start(panel, 'SAFE Assessment');
    panel.appendChild(subTabs());
    panel.appendChild(el('h2', '', 'Questions for you'));
    panel.appendChild(el('p', 'meta', 'Answer here the same way as on the Lane 1 questions tab, or start a Q&A with the SAFE assistant. Answers stay in this browser only.'));
    var open = K.openAsks().length;
    panel.appendChild(el('p', 'cx-open', open ? open + ' ' + K.plural(open, 'question') + ' still open · ' + qs.length + ' ' + K.plural(qs.length, 'question') + ' in this report.' : (qs.length ? 'Every question for you is answered.' : 'This report has no questions for you.')));
    qaMock(panel);
    LETTERS.forEach(function (k) {
      var mine = qs.filter(function (q) { return (q.el || (q.ins && q.ins.el)) === k; });
      if (!mine.length) return;
      var h = el('h3', '', A.names[k] + ' · ' + mine.length);
      h.setAttribute('data-el', k);
      h.style.color = A.colors[k];
      panel.appendChild(h);
      mine.forEach(function (q) {
        var box = K.questionBox(q, true);
        attachQuestionExtras(box, q);
        panel.appendChild(box);
      });
    });
    return true;
  }

  function overview(panel) {
    var A = K.api, el = A.el, v = A.view(), list = K.takeaways(), D = roster();
    if (sub === 'questions') return questionsOverview(panel);
    if (wasPicked) refit();
    picked(false);
    deviceOn(false);
    K.start(panel, 'SAFE Assessment');
    panel.appendChild(subTabs());
    panel.appendChild(el('h2', '', 'Security, Assets, Fire and Environment'));
    panel.appendChild(el('p', 'meta', 'The image shows a pin for each takeaway in your report, and a pin for each device that already has a place. Questions that need something only you know are listed separately, with no pin. Pick a takeaway to see what it covers. Pick a device to see its field of view and its still image.'));
    var grid = el('div', 'cx-cells');
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Narrow to one part of SAFE');
    LETTERS.forEach(function (k) { grid.appendChild(cell(k, list)); });
    panel.appendChild(grid);
    var open = K.openAsks().length, qs = K.asks();
    panel.appendChild(el('p', 'cx-open', open ? open + ' ' + K.plural(open, 'question') + ' for you are on the Questions tab, and any that still belong to a takeaway are also inside its pin.' : (qs.length ? 'Every question for you is answered.' : 'This report has no questions for you.')));
    if (qs.length) {
      var go = el('button', 'cx-btn', 'Open Questions');
      go.type = 'button';
      go.addEventListener('click', function () { setSub('questions'); });
      panel.appendChild(K.row(go));
    }

    panel.appendChild(el('h3', '', 'Devices · ' + D.placed.length + ' on the map' + (D.unplaced.length ? ' · ' + D.unplaced.length + ' not placed' : '')));
    if (D.placed.length) {
      panel.appendChild(el('p', 'meta', D.placed.length + ' ' + K.plural(D.placed.length, 'device is', 'devices are') + ' pinned from your existing device roster. Their places are the ones already on the Devices page.'));
    }
    if (D.unplaced.length) {
      panel.appendChild(el('p', 'meta', 'These devices have no pin on the image:'));
      D.unplaced.forEach(function (u) { panel.appendChild(deviceRow(u, false)); });
    }

    LETTERS.forEach(function (k) {
      var its = list.filter(function (it) { return it.el === k; });
      if (!its.length) return;
      var h = el('h3', '', A.names[k] + ' · ' + its.length);
      h.setAttribute('data-el', k); h.style.color = A.colors[k];
      panel.appendChild(h);
      var n = el('p', 'meta', A.notes[k]); n.setAttribute('data-el', k); n.style.cssText = 'margin:0 0 4px;font-size:12.5px';
      panel.appendChild(n);
      its.forEach(function (it) {
        var row = A.insRow(it), q = K.asksFor(it).filter(function (x) { return !K.findAdd('answer', x.id); }).length;
        if (q) row.querySelector('.t').appendChild(el('small', '', q + ' ' + K.plural(q, 'question') + ' for you'));
        panel.appendChild(row);
      });
    });
    return true;
  }

  // A pin's panel: the takeaway as on every page, topped by what the pin has put on the image.
  function insight(it, panel) {
    var A = K.api, el = A.el;
    if (sub !== 'assessment') { sub = 'assessment'; }
    picked(true);
    deviceOn(false);
    K.insightPanel(it, panel);
    var geo = (it.geo || []).map(function (g) { return g.key; }).filter(function (key) { return key && A.node(key); });
    var kinds = layerCounts(geo);
    var box = el('div', 'cx-shows');
    box.appendChild(el('b', '', kinds.length ? 'Now on the image, for this pin only' : 'This pin names nothing else on the image'));
    if (kinds.length) {
      var r = K.row();
      kinds.forEach(function (t) { r.appendChild(K.tag(t)); });
      box.appendChild(r);
    }
    box.appendChild(K.btn('Hide layers', function () { A.select(null); }));
    var take = panel.querySelector('p.take');
    var follow = panel.querySelector('p.follow');
    var after = follow || take;
    if (after) after.after(box); else panel.appendChild(box);
    return true;
  }

  function devicePanel(f, panel) {
    var A = K.api, el = A.el, placed = !!A.feature(f.key), fov = hasFov(f);
    deviceOn(true);
    panel.replaceChildren();
    panel.style.setProperty('--c', A.colors.S);
    panel.appendChild(A.back());
    panel.appendChild(el('div', 'sub', (f.sub || 'Device') + (placed ? '' : ' · not placed')));
    panel.appendChild(el('h2', '', f.label));
    if (!fov) {
      panel.appendChild(el('p', 'cx-open', 'No field of view has been mapped yet for this device.'));
    }
    panel.appendChild(K.tabs([
      ['feed', 'Live feed'],
      ['events', 'Event log']
    ], devTab, function (next) { devTab = next; A.redraw(); }, 'Device'));
    if (devTab === 'feed') {
      panel.appendChild(el('p', 'meta', 'Live video is not connected yet. This is a saved still image, not a live feed.'));
      if (f.kind === 'recorder') {
        panel.appendChild(el('p', '', 'A recorder has no camera still on this page.'));
      } else {
        panel.appendChild(K.stillBox(f, {big: true, label: 'Still image · not live'}));
      }
    } else {
      panel.appendChild(el('p', 'meta', 'Your alarm system\'s event log is not connected to this page yet, so no events are shown for this device.'));
      panel.appendChild(el('p', '', 'No events to show.'));
    }
    var go = el('a', 'cx-btn cx-primary', 'Open all alarms');
    go.href = K.href('customer-devices.html', encodeURIComponent(f.key));
    go.setAttribute('aria-label', 'Open all alarms on Devices, with this device selected');
    panel.appendChild(K.row(go));
    return true;
  }

  // A device pin (or a not-placed device in the list) opens the device panel. Other features, from a
  // takeaway pin, keep the canvas's own panel.
  function feature(f, panel) {
    if (sub !== 'assessment') { sub = 'assessment'; }
    if (f && f.layer === 'cameras') return devicePanel(f, panel);
    picked(true);
    return false;
  }

  // A distinct camera-body icon on each existing device pin, drawn in the marker group so it stays
  // aligned when the image zooms. No pin is added for a device that has no place.
  function decoratePins() {
    var A = K.api;
    K.cameras().forEach(function (c) {
      var node = A.node(c.key);
      if (!node || node.querySelector('.cx-devbody')) return;
      var circle = node.querySelector('circle');
      if (!circle) return;
      var g = circle.parentNode;
      node.classList.add('cx-devpin');
      Array.prototype.forEach.call(node.querySelectorAll('circle, line'), function (el) { el.setAttribute('display', 'none'); });
      g.appendChild(A.svgEl('rect', {x: -11, y: -8, width: 26, height: 16, rx: 3, fill: '#5B8DC9', stroke: '#f0f2f5', 'stroke-width': 1.8, 'class': 'cx-devbody mk'}));
      g.appendChild(A.svgEl('circle', {cx: 0, cy: 0, r: 3.6, fill: '#0f0f0e', stroke: '#ece8df', 'stroke-width': 1.1, 'class': 'cx-devlens'}));
      g.appendChild(A.svgEl('rect', {x: 9, y: -3.5, width: 5, height: 7, rx: 1, fill: '#4a7aac', stroke: '#f0f2f5', 'stroke-width': 1, 'class': 'cx-devnub'}));
    });
  }

  K.page({
    id: 'assessment',
    title: 'SAFE Assessment',
    cls: 'cx-assess',
    layers: [],
    meta: function () {
      var open = K.openAsks().length, D = roster();
      return pins().length + ' pins, one for each takeaway · ' + D.placed.length + ' devices on the map' +
        (D.unplaced.length ? ' · ' + D.unplaced.length + ' not placed' : '') + ' · ' +
        open + ' ' + K.plural(open, 'question') + ' for you · observations from aerial imagery and your alarm system, not an inspection';
    },
    ready: function () {
      decoratePins();
      // A pin picked a second time puts the image back to pins only (so do the empty image, Escape and the panel's button).
      var holder = K.api.badge(pins()[0] && pins()[0].id);
      if (holder && holder.parentNode) {
        holder.parentNode.addEventListener('click', function (ev) {
          var g = ev.target && ev.target.closest ? ev.target.closest('.badge') : null, sel = K.api.selected();
          if (!g || !sel || sel.t !== 'i') return;
          if (K.api.badge(sel.id) === g) { ev.stopPropagation(); K.api.select(null); }
        }, true);
      }
      var svg = document.querySelector('#view2d > svg.overlay, #view2d svg, .canvas svg');
      if (svg) {
        svg.addEventListener('click', function (ev) {
          var g = ev.target && ev.target.closest ? ev.target.closest('.cx-devpin, .cameras .ft') : null, sel = K.api.selected();
          if (!g || !sel || sel.t !== 'f') return;
          if (K.api.node(sel.key) === g) { ev.stopPropagation(); K.api.select(null); }
        }, true);
      }
    },
    overview: overview,
    insight: insight,
    feature: feature
  });
})(window);
