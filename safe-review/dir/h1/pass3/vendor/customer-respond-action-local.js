/* Local-viewer only: Respond · Action plan expanded takeaway (mockup, Jonah Dec 7 14:10).
   When a takeaway is opened in the action plan, its detail gets room for the owner's description
   and photo attachments, reusing the Assess · Questions pattern: textarea.cx-qnote and the dashed
   div.cx-qphoto box with a file input, preview and "Remove photo". Photos are read in the browser
   and kept in this browser's local storage only. Nothing is uploaded. The takeaway text, finding,
   follow-up and status dropdown are not changed. */
(function (global) {
  'use strict';
  var NOTES = 'safe-customer-action-notes-v1:';
  var PHOTOS = 'safe-customer-action-photos-v1:';
  var mem = {notes: {}, photos: {}};

  function lot() { var cfg = global.SAFE_REVIEW_CONFIG || {}; return String(cfg.lot_key || ''); }
  function load(prefix, kind) {
    try { return JSON.parse(global.localStorage.getItem(prefix + lot()) || '{}') || {}; }
    catch (e) { return mem[kind]; }
  }
  function save(prefix, kind, id, val) {
    var all = load(prefix, kind);
    if (val) all[id] = val; else delete all[id];
    try { global.localStorage.setItem(prefix + lot(), JSON.stringify(all)); }
    catch (e) { mem[kind] = all; }
  }

  function extras(id) {
    var box = document.createElement('div');
    box.className = 'cx-rs-owner';
    box.setAttribute('data-rs-owner', id);

    var note = document.createElement('textarea');
    note.className = 'cx-qnote';
    note.rows = 3;
    note.placeholder = 'Your notes or response (optional)';
    note.setAttribute('aria-label', 'Your notes or response for ' + id + ' (optional, stays in this browser)');
    note.value = load(NOTES, 'notes')[id] || '';
    function keep() { save(NOTES, 'notes', id, note.value.trim() || null); }
    note.addEventListener('input', keep);
    note.addEventListener('change', keep);
    box.appendChild(note);

    var photo = document.createElement('div');
    photo.className = 'cx-qphoto';
    photo.setAttribute('data-photo-mock', '1');
    var lab = document.createElement('p');
    lab.className = 'meta';
    lab.textContent = 'Photos (Sample, stays in this browser only)';
    photo.appendChild(lab);
    var thumbs = document.createElement('div');
    thumbs.className = 'cx-rs-thumbs';
    var file = document.createElement('input');
    file.className = 'cx-qphoto-file';
    file.type = 'file';
    file.accept = 'image/*';
    file.multiple = true;
    file.setAttribute('aria-label', 'Add photos for ' + id + ' (Sample, not uploaded)');
    photo.appendChild(thumbs);
    photo.appendChild(file);
    box.appendChild(photo);

    function render() {
      while (thumbs.firstChild) thumbs.removeChild(thumbs.firstChild);
      var list = load(PHOTOS, 'photos')[id] || [];
      list.forEach(function (rec, i) {
        var t = document.createElement('div');
        t.className = 'cx-rs-thumb';
        var img = document.createElement('img');
        img.className = 'cx-qphoto-preview';
        img.alt = 'Attached photo ' + (i + 1) + ' for ' + id + ' (Sample, not uploaded)';
        img.src = rec.dataUrl;
        var rm = document.createElement('button');
        rm.className = 'cx-btn';
        rm.type = 'button';
        rm.textContent = 'Remove photo';
        rm.setAttribute('aria-label', 'Remove attached photo ' + (i + 1) + ' for ' + id);
        rm.addEventListener('click', function () {
          var cur = (load(PHOTOS, 'photos')[id] || []).slice();
          cur.splice(i, 1);
          save(PHOTOS, 'photos', id, cur.length ? cur : null);
          render();
        });
        t.appendChild(img);
        t.appendChild(rm);
        thumbs.appendChild(t);
      });
    }
    render();

    // Shrink large photos before storing, so this browser's storage is not filled.
    function shrink(dataUrl, done) {
      var img = new Image();
      img.onload = function () {
        var max = 1280, w = img.naturalWidth, h = img.naturalHeight;
        var s = Math.min(1, max / Math.max(w, h));
        if (s === 1 && dataUrl.length < 400000) { done(dataUrl); return; }
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { done(c.toDataURL('image/jpeg', 0.82)); } catch (e) { done(dataUrl); }
      };
      img.onerror = function () { done(dataUrl); };
      img.src = dataUrl;
    }
    file.addEventListener('change', function () {
      var files = Array.prototype.slice.call(file.files || []);
      file.value = '';
      files.forEach(function (f) {
        if (!/^image\//.test(f.type || '')) return;
        var reader = new FileReader();
        reader.onload = function () {
          shrink(String(reader.result || ''), function (url) {
            var cur = (load(PHOTOS, 'photos')[id] || []).slice();
            cur.push({name: f.name || 'photo', dataUrl: url});
            save(PHOTOS, 'photos', id, cur);
            render();
          });
        };
        reader.readAsDataURL(f);
      });
    });
    return box;
  }

  function css() {
    if (document.getElementById('cx-rs-owner-css')) return;
    var s = document.createElement('style'); s.id = 'cx-rs-owner-css';
    s.textContent = [
      '.cx-rs-owner{margin-top:10px}',
      '.cx-rs-owner .cx-qnote{min-height:72px}',
      '.cx-rs-thumbs{display:flex;flex-wrap:wrap;gap:10px}',
      '.cx-rs-thumbs:empty{display:none}',
      '.cx-rs-thumb{display:grid;gap:6px;justify-items:start}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function enhance() {
    document.querySelectorAll('section.cx-rs-detail[data-rs-detail]').forEach(function (d) {
      var id = d.getAttribute('data-rs-detail');
      var have = d.querySelector(':scope > .cx-rs-owner');
      if (have && have.getAttribute('data-rs-owner') === id) return;
      if (have) have.parentNode.removeChild(have);
      css();
      d.appendChild(extras(id));
    });
  }
  enhance();
  if (global.MutationObserver) {
    new MutationObserver(function () { enhance(); }).observe(document.documentElement, {childList: true, subtree: true});
  }
})(window);
