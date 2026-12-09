/* My Property: the owner's own pins and areas, plus the property profile. Mockup.
   Everything the owner adds is kept in this browser only (localStorage) and is never sent: there is
   no upload, review service or network call. Items come from a fixed list per SAFE element, capped at
   25 (Level 1), each with a short note and up to 3 photos. A photo is shrunk and re-encoded in the
   browser, so the stored copy carries no location data; if the original has a GPS tag, the pin is
   placed from it using the encrypted map bounds. Status runs Draft -> Submitted -> Under review ->
   Added to profile / Needs more info / Not used; past Submitted it can only change through a
   "mockup reviewer" control that is labelled as a demo. Sharing with responders is off by default.
   An added item reads "Owner-reported", never as a SAFE finding. Nothing is made up. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var CAP = 25, PHOTOS = 3, NOTE_MAX = 280, LABEL_MAX = 60, PHOTO_PX = 480;
  var TABS = ['items', 'profile', 'log'];
  var tab = K.hashTab(TABS);
  // [id, label, element, geometry]
  var TYPES = [
    ['gate', 'Gate', 'S', 'pt'], ['entry', 'Entry point', 'S', 'pt'], ['blind-spot', 'Blind spot', 'S', 'pt'],
    ['device', 'Device', 'S', 'pt'], ['watch-spot', 'Spot I want watched', 'S', 'pt'],
    ['asset', 'Valuable asset', 'A', 'pt'], ['vehicle', 'Vehicle or equipment', 'A', 'pt'], ['fuel', 'Propane or fuel', 'A', 'pt'],
    ['shutoff', 'Utility shutoff', 'F', 'pt'], ['water', 'Water source', 'F', 'pt'], ['defensible', 'Plants near the house', 'F', 'pt'],
    ['burn-pile', 'Burn pile', 'F', 'pt'],
    ['drainage', 'Drainage', 'E', 'pt'], ['debris', 'Brush or yard waste', 'E', 'pt'], ['tree-trail', 'Tree or trail concern', 'E', 'pt'],
    ['irrigation', 'Irrigation', 'E', 'pt'],
    ['watch-area', 'Area to watch', 'Areas', 'poly'], ['off-limits', 'Sensitive or off-limits area', 'Areas', 'poly'],
    ['pet-child', 'Pet or child area', 'Areas', 'poly'], ['evac-route', 'Evacuation route', 'Areas', 'line'],
    ['staging', 'Suggested staging area', 'Areas', 'poly'], ['meet-point', 'Suggested meet point', 'Areas', 'pt']
  ];
  var STATUS = {draft: 'Draft', submitted: 'Submitted', review: 'Under review', added: 'Added to profile', info: 'Needs more info', unused: 'Not used'};
  var SHARE = [['no', 'Share with responders: No'], ['yes', 'Share with responders: Yes'], ['ask', 'Share with responders: Ask me']];
  var pick = {type: 'gate', label: ''};
  var DRAW = null, DRAWN = [], TEMP = 'own:drawing';

  function typeOf(id) { return TYPES.filter(function (t) { return t[0] === id; })[0] || TYPES[0]; }
  function db() { var d = K.store('property').get(null); if (!d || !Array.isArray(d.items)) d = {items: [], log: []}; if (!Array.isArray(d.log)) d.log = []; return d; }
  function save(d, what) {
    if (what) d.log.unshift({ts: Date.now(), text: what});
    d.log = d.log.slice(0, 200);
    if (!K.store('property').set(d)) K.toast('This browser is out of room; the last change is kept until you close the page.');
    drawItems();
    if (K.api) K.api.redraw();
  }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function dateOf(ts) { return new Date(ts).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'}); }

  // ------------------------------------------------------------ map drawing
  function featureFor(it) {
    var t = typeOf(it.type);
    return {key: 'own:' + it.id, layer: 'refs', kind: it.type, label: it.label || t[1], sub: 'Owner-reported',
      refs: [], facts: [STATUS[it.status] || 'Draft', 'Added by you · this browser only'], mine: 'review', shapes: [it.shape]};
  }
  function tagNode(node, cls) {
    if (!node) return;
    node.classList.add('mine'); node.classList.add('cx-own'); if (cls) node.classList.add(cls);
    var mk = node.querySelector('.mk');
    if (mk) mk.parentNode.insertBefore(K.api.svgEl('circle', {cx: 0, cy: 0, r: 14, 'class': 'cx-ring'}), mk.parentNode.firstChild);
  }
  function drawItems() {
    var A = K.api;
    if (!A) return;
    DRAWN.forEach(function (k) { A.removeFeature(k); });
    DRAWN = [];
    db().items.forEach(function (it) {
      if (!it.shape || !it.shape.pts || !it.shape.pts.length) return;
      var f = featureFor(it);
      tagNode(A.addFeature(f), it.shape.t === 'pt' ? '' : 'cx-own-area');
      DRAWN.push(f.key);
    });
    A.removeFeature(TEMP);
    if (DRAW && DRAW.pts.length) {
      var shape = DRAW.pts.length === 1 ? {t: 'pt', pts: DRAW.pts.slice()} : {t: DRAW.geom === 'poly' && DRAW.pts.length > 2 ? 'poly' : 'line', pts: DRAW.pts.slice()};
      tagNode(A.addFeature({key: TEMP, layer: 'refs', kind: 'drawing', label: 'Area being drawn', sub: 'Owner', refs: [], facts: [], shapes: [shape]}), 'cx-own-area');
    }
  }

  // ------------------------------------------------------------ adding
  function full() { return db().items.length >= CAP; }
  function newItem(shape, extra) {
    var d = db(), t = typeOf(pick.type);
    if (d.items.length >= CAP) { K.toast('Level 1 holds up to ' + CAP + ' items.'); return null; }
    var it = {id: uid(), type: t[0], el: t[2], label: (pick.label || '').trim().slice(0, LABEL_MAX) || t[1], note: '', photos: [],
      shape: shape || null, share: 'no', status: 'draft', created: Date.now(), updated: Date.now()};
    if (extra) Object.keys(extra).forEach(function (k) { it[k] = extra[k]; });
    d.items.push(it);
    pick.label = '';
    save(d, 'Added ' + t[1].toLowerCase() + ' "' + it.label + '"' + (shape ? '' : ' (not on the map yet)'));
    return it;
  }
  function placePin(itemId) {
    var t = typeOf(itemId ? (db().items.filter(function (x) { return x.id === itemId; })[0] || {}).type : pick.type);
    if (!itemId && full()) { K.toast('Level 1 holds up to ' + CAP + ' items.'); return; }
    K.place('Place: ' + t[1], function (x, y) {
      if (itemId) {
        var d = db(), it = d.items.filter(function (z) { return z.id === itemId; })[0];
        if (!it) return;
        it.shape = {t: 'pt', pts: [[x, y]]}; it.updated = Date.now();
        save(d, 'Placed "' + it.label + '" on the map');
      } else {
        newItem({t: 'pt', pts: [[x, y]]});
      }
    });
  }
  function drawArea() {
    if (full()) { K.toast('Level 1 holds up to ' + CAP + ' items.'); return; }
    var t = typeOf(pick.type);
    DRAW = {type: t[0], geom: t[3], pts: [], label: pick.label};
    nextPoint();
    K.api.redraw();
  }
  function nextPoint() {
    if (!DRAW) return;
    var n = DRAW.pts.length + 1;
    K.place('Draw ' + typeOf(DRAW.type)[1].toLowerCase() + ': point ' + n + (n > (DRAW.geom === 'line' ? 2 : 3) ? ' (or Done in the panel)' : ''), function (x, y) {
      if (!DRAW) return;
      DRAW.pts.push([x, y]);
      drawItems();
      K.api.redraw();
      nextPoint();
    });
  }
  function finishArea() {
    if (!DRAW) return;
    var need = DRAW.geom === 'line' ? 2 : 3;
    if (DRAW.pts.length < need) { K.toast('Add at least ' + need + ' points.'); return; }
    var shape = {t: DRAW.geom === 'line' ? 'line' : 'poly', pts: DRAW.pts.slice()};
    pick.type = DRAW.type; pick.label = DRAW.label || '';
    DRAW = null;
    if (K.placing()) K.stopPlacing();
    newItem(shape);
  }
  function cancelArea() { DRAW = null; if (K.placing()) K.stopPlacing(); drawItems(); K.api.redraw(); }

  // ------------------------------------------------------------ photos (local only)
  function exifGps(buf) {
    try {
      var v = new DataView(buf);
      if (v.getUint16(0) !== 0xFFD8) return null;
      var off = 2;
      while (off + 4 < v.byteLength) {
        var m = v.getUint16(off), len = v.getUint16(off + 2);
        if ((m & 0xFF00) !== 0xFF00) return null;
        if (m === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return tiffGps(v, off + 10);
        if (m === 0xFFDA) return null;
        off += 2 + len;
      }
    } catch (e) { return null; }
    return null;
  }
  function tiffGps(v, t) {
    var le = v.getUint16(t) === 0x4949;
    function u16(o) { return v.getUint16(t + o, le); }
    function u32(o) { return v.getUint32(t + o, le); }
    var ifd = u32(4), n = u16(ifd), gps = 0, i, e;
    for (i = 0; i < n; i++) { e = ifd + 2 + i * 12; if (u16(e) === 0x8825) gps = u32(e + 8); }
    if (!gps) return null;
    n = u16(gps);
    var tags = {};
    for (i = 0; i < n; i++) {
      e = gps + 2 + i * 12;
      var tag = u16(e), at = u32(e + 8);
      if (tag === 1 || tag === 3) tags[tag] = String.fromCharCode(v.getUint8(t + e + 8));
      if (tag === 2 || tag === 4) {
        var r = function (k) { var d = u32(at + k * 8 + 4); return d ? u32(at + k * 8) / d : 0; };
        tags[tag] = r(0) + r(1) / 60 + r(2) / 3600;
      }
    }
    if (tags[2] == null || tags[4] == null) return null;
    return {lat: tags[2] * (tags[1] === 'S' ? -1 : 1), lng: tags[4] * (tags[3] === 'W' ? -1 : 1)};
  }
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, PHOTO_PX / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.72));   // re-encoded: no EXIF or location in the stored copy
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }
  function addPhoto(itemId, file) {
    if (!file || !/^image\//.test(file.type || '')) { K.toast('Choose an image file.'); return; }
    var d0 = db(), it0 = d0.items.filter(function (z) { return z.id === itemId; })[0];
    if (!it0) return;
    if ((it0.photos || []).length >= PHOTOS) { K.toast('Up to ' + PHOTOS + ' photos per item.'); return; }
    var gpsP = file.arrayBuffer ? file.arrayBuffer().then(exifGps, function () { return null; }) : Promise.resolve(null);
    Promise.all([shrink(file), gpsP]).then(function (res) {
      var data = res[0], gps = res[1];
      var placeP = (gps && !it0.shape && K.api.geoFrac) ? K.api.geoFrac(gps.lat, gps.lng) : Promise.resolve(null);
      return placeP.then(function (pt) {
        var d = db(), it = d.items.filter(function (z) { return z.id === itemId; })[0];
        if (!it) return;
        it.photos = (it.photos || []).concat([data]).slice(0, PHOTOS);
        it.updated = Date.now();
        var msg = 'Added a photo to "' + it.label + '"';
        if (pt) { it.shape = {t: 'pt', pts: [pt]}; it.geotag = true; msg += ', placed from the photo\'s location'; }
        else if (gps && !it.shape) msg += '; the photo has a location, but it is outside this image or the map file is missing, so drop the pin yourself';
        save(d, msg);
      });
    }).catch(function () { K.toast('That photo could not be read.'); });
  }

  // ------------------------------------------------------------ panel
  function palette(panel) {
    var el = K.api.el, d = db(), box = el('section', 'cx-wn-block cx-own-palette');
    box.setAttribute('data-own', 'palette');
    box.appendChild(el('h3', '', 'Add an item · ' + d.items.length + ' of ' + CAP));
    var sel = el('select', 'cx-input'); sel.setAttribute('aria-label', 'Item type');
    ['S', 'A', 'F', 'E', 'Areas'].forEach(function (g) {
      var og = el('optgroup'); og.label = g === 'Areas' ? 'Areas and routes' : K.api.names[g];
      TYPES.filter(function (t) { return t[2] === g; }).forEach(function (t) { var o = el('option', '', t[1]); o.value = t[0]; if (pick.type === t[0]) o.selected = true; og.appendChild(o); });
      sel.appendChild(og);
    });
    sel.addEventListener('change', function () { pick.type = sel.value; K.api.redraw(); });
    var lab = el('input', 'cx-input'); lab.placeholder = 'Short label (optional)'; lab.maxLength = LABEL_MAX; lab.value = pick.label;
    lab.setAttribute('aria-label', 'Short label');
    lab.addEventListener('input', function () { pick.label = lab.value; });
    box.appendChild(K.row(sel));
    box.appendChild(K.row(lab));
    var t = typeOf(pick.type);
    if (DRAW) {
      box.appendChild(el('p', 'cx-wn-note', 'Drawing ' + typeOf(DRAW.type)[1].toLowerCase() + ': ' + DRAW.pts.length + ' point' + (DRAW.pts.length === 1 ? '' : 's') + '. Select points on the image.'));
      box.appendChild(K.row(K.btn('Done', finishArea), K.btn('Undo point', function () { DRAW.pts.pop(); drawItems(); K.api.redraw(); }, 'quiet'), K.btn('Cancel', cancelArea, 'quiet')));
    } else {
      var b1 = t[3] === 'pt' ? K.btn('Place a pin', function () { placePin(null); }) : K.btn(t[3] === 'line' ? 'Draw a route' : 'Draw an area', drawArea);
      b1.setAttribute('data-own-tool', t[3] === 'pt' ? 'pin' : 'area');
      var b2 = K.btn('Add from a photo', function () { fromPhoto.click(); }, 'quiet');
      var fromPhoto = el('input'); fromPhoto.type = 'file'; fromPhoto.accept = 'image/*'; fromPhoto.hidden = true;
      fromPhoto.setAttribute('data-own-from-photo', '1');
      fromPhoto.addEventListener('change', function () {
        var f = fromPhoto.files && fromPhoto.files[0]; if (!f) return;
        var it = newItem(null); if (it) addPhoto(it.id, f);
      });
      if (full()) { b1.disabled = true; b2.disabled = true; }
      box.appendChild(K.row(b1, b2));
      box.appendChild(fromPhoto);
      if (t[0] === 'device') box.appendChild(linkTo('Devices from your alarm system that are not on the map are listed on Monitor · Devices.', 'customer-devices.html', 'Open Devices'));
    }
    panel.appendChild(box);
  }
  function linkTo(text, file, label) {
    var el = K.api.el, p = el('div', 'cx-wn-note');
    p.appendChild(document.createTextNode(text + ' '));
    var a = el('a', '', label); a.href = K.href(file); p.appendChild(a);
    return p;
  }
  function suggestions(panel) {
    // Suggestions come only from gaps already in this report. They are not questions.
    var el = K.api.el, out = [], tk = K.takeaways(), asks = K.asks();
    var text = function (id) { var it = tk.filter(function (x) { return x.id === id; })[0]; return it ? (it.title + ' ' + it.takeaway) : ''; };
    if (/no gate or key box/i.test(text('S5'))) out.push(['gate', 'Add a gate, if you have one', 'No gate is on record.']);
    if (/staging|meet/i.test(text('S3'))) out.push(['meet-point', 'Mark a meet point', 'The staging plan on record is an estimate.']);
    if (asks.some(function (q) { return /propane|fuel tank/i.test(q.text || ''); })) out.push(['fuel', 'Add a propane or fuel tank', 'One is asked about on Assess · Questions.']);
    if (/hydrant|well/i.test(text('F1'))) out.push(['water', 'Add your water source or well', 'A water option for firefighting is assumed to be already in place.']);
    out.push(['shutoff', 'Add your utility shutoffs', 'None are on record.']);
    var un = K.namedUnplaced ? K.namedUnplaced().length : 0;
    if (un) out.push(['device', 'Place your alarm devices', un + ' ' + K.plural(un, 'device') + ' from the alarm system are not on the map.']);
    out = out.slice(0, 6);
    if (!out.length) return;
    var box = el('section', 'cx-wn-block');
    box.setAttribute('data-own', 'suggestions');
    box.appendChild(el('h3', '', 'Suggestions'));
    box.appendChild(el('p', 'meta', 'Ideas from what this report does not have. Not questions; skip any of them.'));
    out.forEach(function (s) {
      var r = el('div', 'cx-inline cx-suggest');
      r.setAttribute('data-suggest', s[0]);
      r.appendChild(el('span', '', s[1] + ' · ' + s[2]));
      r.appendChild(K.btn('Use', function () { pick.type = s[0]; K.api.redraw(); }, 'quiet'));
      box.appendChild(r);
    });
    panel.appendChild(box);
  }
  function itemCard(it) {
    var el = K.api.el, t = typeOf(it.type), c = el('article', 'cx-wn-card cx-own-item');
    c.setAttribute('data-own-item', it.id);
    c.setAttribute('data-own-status', it.status);
    var head = el('div', 'cx-wn-label', (t[2] === 'Areas' ? 'Area' : K.api.names[t[2]]) + ' · ' + t[1]);
    c.appendChild(head);
    c.appendChild(el('h3', 'cx-wn-head', it.label));
    var st = el('p', 'cx-own-status');
    st.appendChild(el('span', 'cx-chip cx-chip-own', it.status === 'added' ? 'Owner-reported, ' + dateOf(it.updated) : STATUS[it.status]));
    st.appendChild(el('span', 'cx-wn-note', ' ' + (it.shape ? (it.geotag ? 'On the map (from the photo\'s location)' : 'On the map') : 'Not on the map yet')));
    c.appendChild(st);
    var note = el('textarea', 'cx-input'); note.rows = 2; note.maxLength = NOTE_MAX; note.value = it.note || '';
    note.placeholder = 'Short note (up to ' + NOTE_MAX + ' characters)'; note.setAttribute('aria-label', 'Note for ' + it.label);
    note.addEventListener('change', function () { var d = db(), x = d.items.filter(function (z) { return z.id === it.id; })[0]; if (!x) return; x.note = note.value.slice(0, NOTE_MAX); x.updated = Date.now(); save(d, 'Edited the note on "' + x.label + '"'); });
    c.appendChild(note);
    var ph = el('div', 'cx-own-photos');
    (it.photos || []).forEach(function (src, i) {
      var f = el('figure', 'cx-own-photo');
      var im = el('img'); im.src = src; im.alt = 'Photo ' + (i + 1) + ' of ' + it.label; f.appendChild(im);
      f.appendChild(K.btn('Remove', function () { var d = db(), x = d.items.filter(function (z) { return z.id === it.id; })[0]; if (!x) return; x.photos.splice(i, 1); save(d, 'Removed a photo from "' + x.label + '"'); }, 'quiet'));
      ph.appendChild(f);
    });
    c.appendChild(ph);
    var inp = el('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.hidden = true; inp.setAttribute('data-own-photo', it.id);
    inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) addPhoto(it.id, f); });
    c.appendChild(inp);
    var addP = K.btn('Add photo (' + (it.photos || []).length + ' of ' + PHOTOS + ')', function () { inp.click(); }, 'quiet');
    if ((it.photos || []).length >= PHOTOS) addP.disabled = true;
    var share = el('select', 'cx-input'); share.setAttribute('aria-label', 'Share ' + it.label + ' with responders');
    SHARE.forEach(function (s) { var o = el('option', '', s[1]); o.value = s[0]; if ((it.share || 'no') === s[0]) o.selected = true; share.appendChild(o); });
    share.addEventListener('change', function () { var d = db(), x = d.items.filter(function (z) { return z.id === it.id; })[0]; if (!x) return; x.share = share.value; save(d, 'Set "' + x.label + '" sharing to ' + share.value); });
    c.appendChild(K.row(addP, it.shape ? K.btn('Show', function () { K.api.select({t: 'f', key: 'own:' + it.id}); }, 'quiet') : K.btn('Drop the pin', function () { placePin(it.id); }, 'quiet')));
    c.appendChild(K.row(share));
    var acts = K.row();
    if (it.status === 'draft' || it.status === 'info') {
      acts.appendChild(K.btn('Submit for review (mock)', function () {
        var d = db(), x = d.items.filter(function (z) { return z.id === it.id; })[0]; if (!x) return;
        x.status = 'submitted'; x.updated = Date.now(); save(d, 'Submitted "' + x.label + '" (Sample: kept in this browser, not sent)');
      }));
    }
    if (it.status !== 'draft') {
      var rv = el('select', 'cx-input cx-mock-reviewer'); rv.setAttribute('aria-label', 'Sample reviewer for ' + it.label);
      [['', 'Sample reviewer (demo only)'], ['review', 'Under review'], ['added', 'Added to profile'], ['info', 'Needs more info'], ['unused', 'Not used']].forEach(function (s) {
        var o = el('option', '', s[1]); o.value = s[0]; rv.appendChild(o);
      });
      rv.addEventListener('change', function () {
        if (!rv.value) return;
        var d = db(), x = d.items.filter(function (z) { return z.id === it.id; })[0]; if (!x) return;
        x.status = rv.value; x.updated = Date.now(); save(d, 'Sample reviewer set "' + x.label + '" to ' + STATUS[x.status]);
      });
      acts.appendChild(rv);
    }
    acts.appendChild(K.btn('Delete', function () {
      var d = db(); d.items = d.items.filter(function (z) { return z.id !== it.id; }); save(d, 'Deleted "' + it.label + '"');
    }, 'quiet'));
    c.appendChild(acts);
    return c;
  }
  function itemsTab(panel) {
    var el = K.api.el, d = db();
    palette(panel);
    suggestions(panel);
    panel.appendChild(el('h3', '', 'My items · ' + d.items.length));
    if (!d.items.length) panel.appendChild(el('p', 'cx-wn-note', 'No items yet. Pick a type, then place a pin, draw an area, or add from a photo.'));
    d.items.slice().reverse().forEach(function (it) { panel.appendChild(itemCard(it)); });
  }
  function profileTab(panel) {
    var A = K.api, el = A.el, v = A.view(), d = db(), dl = el('dl', 'cx-dl');
    dl.setAttribute('data-own', 'profile');
    var add = function (k, val) { dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', '', val)); };
    add('Property', v.lot_label || 'Not recorded');
    add('Level', 'Level ' + (K.level || 1) + ' · aerial image and public records');
    add('Aerial image', v.imagery && v.imagery.survey_date ? K.longDate(v.imagery.survey_date) : 'Not recorded');
    var tk = K.takeaways();
    add('Takeaways', ['S', 'A', 'F', 'E'].map(function (k) { return k + ' ' + tk.filter(function (x) { return x.el === k; }).length; }).join(' · '));
    add('Cameras', String(K.cameras().length));
    add('Alarm devices on the map', String(K.alarmDevices().length));
    add('Devices not on the map', String(K.namedUnplaced ? K.namedUnplaced().length : 0));
    var f5 = tk.filter(function (x) { return x.id === 'F5' && /fire/i.test(x.takeaway || ''); })[0];
    add('Fire district', f5 ? f5.takeaway : 'Not recorded');
    var counts = {};
    d.items.forEach(function (x) { counts[x.status] = (counts[x.status] || 0) + 1; });
    add('Your items', d.items.length ? Object.keys(counts).map(function (k) { return STATUS[k] + ' ' + counts[k]; }).join(' · ') : 'None yet');
    panel.appendChild(el('h3', '', 'Property profile'));
    panel.appendChild(dl);
    (v.property_notes || []).forEach(function (n) {
      var card = el('div', 'cx-note');
      if (n.title) card.appendChild(el('b', '', n.title));
      if (n.text) card.appendChild(el('p', '', n.text));
      panel.appendChild(card);
    });
  }
  function logTab(panel) {
    var el = K.api.el, d = db();
    panel.appendChild(el('h3', '', 'Change log'));
    panel.appendChild(el('p', 'meta', 'What you changed here, newest first. This browser only.'));
    if (!d.log.length) panel.appendChild(el('p', 'cx-wn-note', 'No changes yet.'));
    var ol = el('ol', 'cx-own-log');
    d.log.forEach(function (e) { var li = el('li'); li.appendChild(el('b', '', new Date(e.ts).toLocaleString())); li.appendChild(el('span', '', ' ' + e.text)); ol.appendChild(li); });
    panel.appendChild(ol);
    if (d.items.length || d.log.length) panel.appendChild(K.row(K.btn('Clear everything on this page', function () {
      if (global.confirm && !global.confirm('Remove all your items, photos and the log from this browser?')) return;
      K.store('property').set({items: [], log: []}); drawItems(); K.api.redraw();
    }, 'quiet')));
  }
  function overview(panel) {
    var el = K.api.el;
    K.start(panel, 'My Property');
    panel.appendChild(el('h2', '', 'My Property'));
    panel.appendChild(el('p', 'cx-mock-banner', 'Sample · everything here stays in this browser. Nothing is uploaded, sent or reviewed.'));
    var bar = K.tabs([['items', 'My items'], ['profile', 'Property profile'], ['log', 'Change log']], tab, function (next) {
      tab = next;
      try { history.replaceState(null, '', location.pathname + location.search + '#' + next); } catch (e) { /* optional */ }
      K.api.redraw();
    }, 'My Property sections');
    bar.className = 'cx-tabs cx-subtabs';
    panel.appendChild(bar);
    if (tab === 'profile') profileTab(panel);
    else if (tab === 'log') logTab(panel);
    else itemsTab(panel);
    return true;
  }
  function feature(f, panel) {
    if (!f || String(f.key).indexOf('own:') !== 0) return true;
    var id = String(f.key).slice(4), it = db().items.filter(function (z) { return z.id === id; })[0];
    if (!it) return true;
    K.start(panel, 'My Property');
    panel.appendChild(K.api.back());
    panel.appendChild(itemCard(it));
    return true;
  }

  function dockMapQa() {
    var stage = document.getElementById('stage'), sheet = document.getElementById('cx-intel');
    var toggle = document.getElementById('cx-toggle');
    var button = document.querySelector('.cx-fab'), chat = document.querySelector('.cx-chat');
    if (!stage || !button) return;
    var phone = global.matchMedia('(max-width: 900px)');
    function place() {
      var viewport = document.documentElement, map = stage.getBoundingClientRect();
      var bottom = phone.matches && sheet ? Math.min(map.bottom, sheet.getBoundingClientRect().top) : map.bottom;
      var right = Math.max(0, viewport.clientWidth - map.right) + 16;
      var inset = Math.max(0, viewport.clientHeight - bottom) + 16;
      if (phone.matches && toggle) {
        var control = toggle.getBoundingClientRect();
        var buttonRight = viewport.clientWidth - right;
        if (buttonRight - button.offsetWidth < control.right + 8 && buttonRight > control.left) {
          inset = Math.max(inset, viewport.clientHeight - control.top + 8);
        }
      }
      button.style.right = right + 'px';
      button.style.bottom = inset + 'px';
      if (chat) {
        chat.style.right = phone.matches ? '' : right + 'px';
        chat.style.bottom = phone.matches ? '' : inset + 'px';
      }
    }
    // The kit dispatches resize during the panel transition, including the phone sheet.
    global.addEventListener('resize', place);
    if (global.ResizeObserver) {
      var observer = new global.ResizeObserver(place);
      observer.observe(stage);
      observer.observe(button);
    }
    place();
  }

  K.page({
    id: 'property',
    title: 'My Property',
    cls: 'cx-property',
    layers: ['parcel'],
    badges: false,
    meta: function () { var n = db().items.length; return n + ' of ' + CAP + ' items · Sample · stored in this browser only'; },
    ready: function () { drawItems(); dockMapQa(); },
    overview: overview,
    feature: feature
  });
  global.addEventListener('hashchange', function () { var n = K.hashTab(TABS); if (n !== tab) { tab = n; if (K.api) K.api.redraw(); } });
})(window);
