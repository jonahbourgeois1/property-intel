/* Customer view 1, SAFE Assessment: the report's takeaways sorted by what they are about. The four
   letters are Security (including access and emergency response), Assets, Fire and Environment.
   The image carries the takeaway pins. Camera pins and fields of view stay off this page (they
   remain on Devices). Other layers stay off the image, except the recorded highlight regions or
   bands of a selected takeaway, on the 2D view only. F1 opens the street map on the closest recorded hydrant. A takeaway pin opens a short panel: headline, finding,
   and follow-up. Questions belong on the Questions sub-tab only.
   Everything is read from the unlocked report: no device, camera or place is made up. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var LETTERS = ['S', 'A', 'F', 'E'];
  var chosen = null;   // the SAFE letter the list and the pins are narrowed to, or null for all four
  var sub = K.hashTab(['assessment', 'questions']);

  function appEl() { return document.getElementById('app'); }
  var wasPicked = false;
  function picked(on) {
    wasPicked = !!on;
    appEl().classList.toggle('cx-picked', !!on);
  }
  // Putting the image back to pins only also puts the view back to where it opened (a pin zooms to what it names).
  function refit() {
    var b = document.querySelector('.zoom button[aria-label="Reset the view"]');
    if (b) b.click();
  }
  function pins() { return K.api.view().insights.filter(function (it) { return it.badge && K.isTakeaway(it); }); }
  var regionFocused = false;
  function openFor(k) {
    return K.openAsks().filter(function (q) { return q.ins.el === k; }).length;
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
    t.appendChild(el('small', '', pinN + ' ' + K.plural(pinN, 'pin')));
    b.appendChild(t);
    b.addEventListener('click', function () { pick(k); });
    return b;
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
  function clearPinRegion() {
    var nodes = document.querySelectorAll('svg .ft.cx-pin-region, svg .ft.cx-pin-band');
    Array.prototype.forEach.call(nodes, function (n) {
      n.classList.remove('cx-pin-region', 'cx-pin-band', 'lit', 'sel');
      n.removeAttribute('data-cx-region');
    });
    var extra = document.querySelectorAll('svg .L:not(.cameras) .ft.lit, svg .L:not(.cameras) .ft.sel, svg .refs .ft.lit, svg .refs .ft.sel, svg .fuel .ft.lit, svg .fuel .ft.sel');
    Array.prototype.forEach.call(extra, function (n) { n.classList.remove('lit', 'sel'); });
  }
  var hydrantOpened = false;
  function clearHydrant() {
    var A = K.api;
    if (A && A.clearHydrantPin) A.clearHydrantPin();
    if (hydrantOpened && A && A.setMode) A.setMode('2d');
    hydrantOpened = false;
  }
  function showHydrant() {
    var A = K.api, ok;
    clearPinRegion();
    if (A && A.clearLit) A.clearLit();
    if (A && A.showHydrantPin) ok = A.showHydrantPin();
    else if (global.SAFE_PASS3_MAP && SAFE_PASS3_MAP.showHydrantPin) ok = SAFE_PASS3_MAP.showHydrantPin();
    if (ok) hydrantOpened = true;
    return !!ok;
  }
  function showHighlights(it) {
    var A = K.api, keys, i, key, node, cls, hl, bands, focusKeys;
    clearPinRegion();
    hl = (it && it.highlight) || {};
    if (hl.map === 'hydrant') {
      showHydrant();
      return;
    }
    clearHydrant();
    keys = highlightKeys(it);
    bands = hl.bands || [];
    for (i = 0; i < bands.length; i++) {
      if (keys.indexOf(bands[i]) < 0 && A.node(bands[i])) keys.push(bands[i]);
    }
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      node = A.node(key);
      if (!node) continue;
      cls = (key.indexOf('fuel:') === 0) ? 'cx-pin-band' : 'cx-pin-region';
      node.classList.add(cls, 'lit');
      node.setAttribute('data-cx-region', key);
      if (node.parentNode) node.parentNode.appendChild(node);
    }
    focusKeys = keys.slice();
    if (it && it.id) focusKeys.push(it.id);
    if (A.focus) A.focus(focusKeys);
    regionFocused = keys.length > 0;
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
    try {
      var path = location.pathname + location.search + (next === 'questions' ? '#questions' : '#assessment');
      if (history && history.replaceState) history.replaceState(null, '', path);
      else location.hash = next;
    } catch (e) { /* hash is optional in this mockup */ }
    if (next === 'questions' && K.api && K.api.select) K.api.select(null);
    if (K.syncSubnav) K.syncSubnav();
    if (K.api) K.api.redraw();
  }

  // Coverage: the Level x Assess/Monitor/Respond matrix from the SAFE framework draft (Nov 23-27 calls).
  // This report is Level 1. Cells are the draft's wording, shortened; nothing here is a finding.
  var COVERAGE = [
    [1, 'Baseline from the latest aerial image and public records, ranked concerns, interactive map',
        'Change detection on public data, digest alerts, owner confirmation',
        'Action items from the findings, a response plan, context if an incident occurs'],
    [2, 'Drone assessment, 3D model, perimeter walkaround, closes Level 1 open questions',
        'Scheduled or triggered re-flights; owner answers update the record',
        'Rapid drone support for an active incident; post-incident comparison'],
    [3, 'Technician-led ground and interior assessment',
        'Continuous monitoring; more devices on the canvas',
        'Monitoring center uses SAFE context for informed dispatch; post-event update']
  ];
  function levelCard() {
    var el = K.api.el, box = el('section', 'cx-level-card');
    box.setAttribute('data-level-card', String(K.level || 1));
    box.appendChild(el('h3', '', 'Your level · Level ' + (K.level || 1)));
    box.appendChild(el('p', 'meta', 'Level 1 uses an aerial image and public records. Everything on these pages is open up to Level 1. Virtual Patrol is above Level 1.'));
    var tbl = el('table', 'cx-cov'), head = el('tr');
    ['', 'Assess', 'Monitor', 'Respond'].forEach(function (h) { head.appendChild(el('th', '', h)); });
    tbl.appendChild(head);
    COVERAGE.forEach(function (r) {
      var tr = el('tr', r[0] === (K.level || 1) ? 'on' : '');
      tr.appendChild(el('th', '', 'Level ' + r[0] + (r[0] === (K.level || 1) ? ' · yours' : '')));
      for (var i = 1; i < 4; i++) tr.appendChild(el('td', '', r[0] <= (K.level || 1) ? r[i] : 'Included at Level ' + r[0] + ': ' + r[i]));
      tbl.appendChild(tr);
    });
    box.appendChild(tbl);
    box.appendChild(el('p', 'cx-mock-note', 'From the SAFE framework draft; levels above 1 are not part of this report.'));
    return box;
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

    var photo = el('div', 'cx-qphoto');
    photo.setAttribute('data-photo-mock', '1');
    photo.appendChild(el('p', 'meta', 'Photo (Sample, stays in this browser only)'));
    var file = el('input', 'cx-qphoto-file');
    file.type = 'file';
    file.accept = 'image/*';
    file.setAttribute('aria-label', 'Add a photo (Sample, not uploaded)');
    var preview = el('img', 'cx-qphoto-preview');
    preview.alt = 'Preview of the selected photo (Sample, not uploaded)';
    preview.hidden = true;
    var remove = el('button', 'cx-btn', 'Remove photo');
    remove.type = 'button';
    remove.hidden = true;
    function photosKey() {
      var cfg = global.SAFE_REVIEW_CONFIG || {};
      return 'safe-customer-qphotos-v1:' + String(cfg.lot_key || '');
    }
    function loadPhotos() {
      try { return JSON.parse(global.localStorage.getItem(photosKey()) || '{}') || {}; }
      catch (e) { return (global.__safeQPhotos = global.__safeQPhotos || {}); }
    }
    function savePhoto(id, rec) {
      var all = loadPhotos();
      if (rec) all[id] = rec;
      else delete all[id];
      try { global.localStorage.setItem(photosKey(), JSON.stringify(all)); }
      catch (e) { global.__safeQPhotos = all; }
    }
    function showRec(rec) {
      if (rec && rec.dataUrl) {
        preview.src = rec.dataUrl;
        preview.hidden = false;
        remove.hidden = false;
        file.hidden = true;
      } else {
        preview.removeAttribute('src');
        preview.hidden = true;
        remove.hidden = true;
        file.hidden = false;
        file.value = '';
      }
    }
    showRec(loadPhotos()[q.id]);
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var rec = {name: f.name || 'photo', dataUrl: String(reader.result || '')};
        savePhoto(q.id, rec);
        showRec(rec);
      };
      reader.readAsDataURL(f);
    });
    remove.addEventListener('click', function () {
      savePhoto(q.id, null);
      showRec(null);
    });
    photo.appendChild(file);
    photo.appendChild(preview);
    photo.appendChild(remove);
    box.appendChild(photo);

    var ask = el('button', 'cx-btn', 'Open in Q&A');
    ask.type = 'button';
    ask.addEventListener('click', function () {
      if (K.chat && K.chat.about) K.chat.about(q.text || '');
      else if (K.chat && K.chat.open) K.chat.open();
    });
    box.appendChild(K.row(ask));
  }

  function questionsOverview(panel) {
    var A = K.api, el = A.el, qs = K.asks();
    regionFocused = false;
    clearHydrant();
    clearPinRegion();
    picked(false);
    K.start(panel, 'SAFE Assessment');
    panel.appendChild(subTabs());
    panel.appendChild(el('h2', '', 'Questions'));
    panel.appendChild(el('p', 'meta', 'Questions in this report. Answering is a Sample: answers stay in this browser only.'));
    var open = K.openAsks().length;
    panel.appendChild(el('p', 'cx-open', open ? open + ' ' + K.plural(open, 'question') + ' open · ' + qs.length + ' ' + K.plural(qs.length, 'question') + ' in this report.' : (qs.length ? 'All questions in this report have answers.' : 'This report has no questions.')));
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
    var A = K.api, el = A.el, v = A.view(), list = K.takeaways();
    if (sub === 'questions') return questionsOverview(panel);
    if (wasPicked || regionFocused) refit();
    regionFocused = false;
    clearHydrant();
    clearPinRegion();
    picked(false);
    K.start(panel, 'SAFE Assessment');
    panel.appendChild(subTabs());
    panel.appendChild(el('h2', '', 'Security, Assets, Fire and Environment'));
    panel.appendChild(el('p', 'meta', 'Each takeaway has a pin. Questions are listed on the Questions tab. A takeaway pin opens its finding and follow-up.'));
    var grid = el('div', 'cx-cells');
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Narrow to one part of SAFE');
    LETTERS.forEach(function (k) { grid.appendChild(cell(k, list)); });
    panel.appendChild(grid);
    var open = K.openAsks().length, qs = K.asks();
    panel.appendChild(el('p', 'cx-open', open ? open + ' ' + K.plural(open, 'question') + ' are listed on the Questions tab.' : (qs.length ? 'All questions in this report have answers.' : 'This report has no questions.')));
    if (qs.length) {
      var go = el('button', 'cx-btn', 'Open Questions');
      go.type = 'button';
      go.addEventListener('click', function () { setSub('questions'); });
      panel.appendChild(K.row(go));
    }

    panel.appendChild(levelCard());
    panel.appendChild(el('p', 'meta', 'Cameras and alarm devices are on Monitor · Devices.'));
    var goDev = el('a', 'cx-btn', 'Open Devices');
    goDev.href = K.href('customer-devices.html');
    panel.appendChild(K.row(goDev));

    var notes = (v && v.property_notes) || [];
    if (notes.length) {
      panel.appendChild(el('h3', '', 'On record'));
      panel.appendChild(el('p', 'meta', 'Property information from this report, not a takeaway.'));
      notes.forEach(function (n) {
        var card = el('div', 'cx-note');
        if (n.title) card.appendChild(el('b', '', n.title));
        if (n.text) card.appendChild(el('p', '', n.text));
        panel.appendChild(card);
      });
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
        panel.appendChild(A.insRow(it));
      });
    });
    return true;
  }

  // A takeaway pin: headline, finding, and follow-up. The 2D view highlights its recorded regions or bands.
  // F1 switches to the street map and pins the closest recorded hydrant; it does not highlight the house.
  function insight(it, panel) {
    if (sub !== 'assessment') { sub = 'assessment'; }
    picked(false);
    K.insightPanel(it, panel);
    var hl = (it && it.highlight) || {};
    if (hl.map === 'hydrant') {
      if (K.api && K.api.clearLit) K.api.clearLit();
      clearPinRegion();
      setTimeout(function () { showHighlights(it); }, 0);
      return true;
    }
    clearHydrant();
    if (K.api && K.api.setMode) K.api.setMode('2d');
    // unlock select() lights every geo ref after this returns; keep only the packed highlight keys.
    setTimeout(function () { showHighlights(it); }, 0);
    return true;
  }

  // Camera features are not opened on this page. Other leftover feature clicks are ignored
  // so a highlighted region cannot replace the takeaway panel.
  function feature(f, panel) {
    if (sub !== 'assessment') { sub = 'assessment'; }
    if (f && f.layer === 'cameras') {
      if (K.api && K.api.select) setTimeout(function () { K.api.select(null); }, 0);
      return true;
    }
    return true;
  }

  // ------------------------------------------------------------ map controls
  // The switch that hides or shows the panel sits with the other map controls at the top right of the
  // map, as one more square button in the same style. That holds from 701 px up, whether the panel is
  // at the side (over 900 px) or a bottom sheet (701 to 900 px). On a phone (700 px and below) the
  // sheet keeps its own pill at the bottom, which is easier to reach with a thumb.
  // The Q&A button, and the Q&A window it opens, sit at the bottom right of the map instead of over
  // the side panel.
  function mapChromeCss() {
    if (document.getElementById('cx-assess-map-css')) return;
    var s = document.createElement('style');
    s.id = 'cx-assess-map-css';
    s.textContent = [
      '@media (min-width:701px){#app.cx-assess #cx-toggle,#app.cx-assess #cx-intel .cx-intel-tools{display:none!important}}',
      '@media (min-width:901px){html.cx-qa-on-map .cx-fab,html.cx-qa-on-map .cx-chat{right:calc(var(--cx-map-gap,0px) + 16px)}}',
      '@media (max-width:700px){#app.cx-assess .zoom button.cx-intel-btn{display:none!important}}',
      /* the map view keeps only Full screen from this column; the panel switch stays too */
      '#app.cx-assess .stage.mode-map .zoom button.cx-intel-btn{display:block}'
    ].join('\n');
    document.head.appendChild(s);
  }
  // At 900 px and below the panel is a bottom sheet, open when it carries mobile-open. Wider, it is a
  // side panel, open unless it carries hidden. Same test the kit uses.
  function intelOpen() {
    var box = document.getElementById('cx-intel');
    if (!box) return false;
    if (global.matchMedia('(max-width: 900px)').matches) return box.classList.contains('mobile-open');
    return !box.classList.contains('hidden');
  }
  function mapChrome() {
    var stage = document.getElementById('stage'), box = document.getElementById('cx-intel');
    var zoom = stage && stage.querySelector('.zoom');
    if (!stage || !box || !zoom || !K.setIntel || zoom.querySelector('.cx-intel-btn')) return;
    mapChromeCss();
    var b = K.api.el('button', 'z-both cx-intel-btn', '\u2630');
    b.type = 'button';
    b.setAttribute('aria-controls', 'cx-intel');
    b.addEventListener('click', function () { K.setIntel(!intelOpen()); });
    zoom.insertBefore(b, zoom.firstChild);
    function sync() {
      var open = intelOpen(), label = open ? 'Hide intel' : 'View intel';
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', label);
      b.title = label;
    }
    // How far the map's right edge is from the window's right edge: the width of the side panel, or 0.
    function place() {
      var gap = document.documentElement.clientWidth - stage.getBoundingClientRect().right;
      document.documentElement.style.setProperty('--cx-map-gap', Math.max(0, Math.round(gap)) + 'px');
    }
    document.documentElement.classList.add('cx-qa-on-map');
    if (global.MutationObserver) new MutationObserver(sync).observe(box, {attributes: true, attributeFilter: ['class']});
    if (global.ResizeObserver) new ResizeObserver(place).observe(stage);
    global.addEventListener('resize', place);
    sync();
    place();
  }

  K.page({
    id: 'assessment',
    title: 'SAFE Assessment',
    cls: 'cx-assess',
    layers: [],
    meta: function () {
      var open = K.openAsks().length;
      return pins().length + ' takeaway pins · ' +
        open + ' ' + K.plural(open, 'question') + ' · observations from aerial imagery and the alarm system, not an inspection';
    },
    ready: function () {
      mapChrome();
      // A pin picked a second time, Escape, or Back returns to the assessment list.
      var holder = K.api.badge(pins()[0] && pins()[0].id);
      if (holder && holder.parentNode) {
        holder.parentNode.addEventListener('click', function (ev) {
          var g = ev.target && ev.target.closest ? ev.target.closest('.badge') : null, sel = K.api.selected();
          if (!g || !sel || sel.t !== 'i') return;
          if (K.api.badge(sel.id) === g) { ev.stopPropagation(); K.api.select(null); }
        }, true);
      }
    },
    sub: function () { return sub === 'questions' ? 'questions' : 'findings'; },
    overview: overview,
    insight: insight,
    feature: feature
  });
  global.addEventListener('hashchange', function () {
    var h = (location.hash || '').slice(1);
    var next = h === 'questions' ? 'questions' : 'assessment';
    if (next !== sub) setSub(next);
  });
})(window);
