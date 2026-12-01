/* Pass 2 page unlock, using the Lane 1 reviewer model:
   PBKDF2-SHA256 (iterations from review-config.js, 600000) and AES-GCM.
   The derived key is read from localStorage/sessionStorage at
   safe-aes-v1:<lot_key>, the slot the directory already fills.
   A stored key that does not open this page is left in place.
   Layout follows the Highlands viewers: tab bar with the S/A/F/E band,
   an overview tab, and one tab per element with the Lane 1 vertical image
   beside the findings. Images are separate encrypted parts (d/img-NN.bin)
   shown through blob URLs. Customer text is assigned with textContent
   and is not rewritten. */
(function (global) {
  'use strict';
  var CFG = global.SAFE_REVIEW_CONFIG || {};
  var SALT = CFG.salt || '';
  var ITER = CFG.iter || 600000;
  var CHECK = CFG.check || '';
  var LOT = String(CFG.lot_key || '');
  var SS_KEY = 'safe-aes-v1:' + LOT;
  var DATA = (CFG.data_base || 'd/') + 'data.bin';
  var BUILD = /^[0-9a-f]{6,64}$/.test(String(CFG.build || '')) ? String(CFG.build) : '';
  var NAMES = {S: 'Security', A: 'Assets', F: 'Fire', E: 'Environment'};
  var NOTES = {
    S: 'Security includes access and emergency response.',
    A: 'Hazard, concealment, and value.',
    F: 'Fuel and firefighting water.',
    E: 'Observations only.'
  };
  var KINDS = [
    ['unsure', 'Unsure'],
    ['layer_unknown', 'Layer unknown'],
    ['region_record_gap', 'Region record gap'],
    ['customer_to_place', 'Customer to place']
  ];
  var QKIND = {yes_no: 'Yes / no', open: 'Open'};

  function b64(s) {
    return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); });
  }
  function tob64(u) {
    var s = '', i;
    u = new Uint8Array(u);
    for (i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function readStored() {
    var raw = null;
    try { raw = sessionStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    if (raw) return raw;
    try { raw = localStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    return raw || null;
  }
  function writeStored(raw) {
    try { localStorage.setItem(SS_KEY, raw); } catch (e) {}
    try { sessionStorage.setItem(SS_KEY, raw); } catch (e) {}
  }
  async function derive(pw) {
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(SALT), iterations: ITER, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['decrypt', 'encrypt']
    );
  }
  async function importRaw(raw) {
    return crypto.subtle.importKey('raw', b64(raw), { name: 'AES-GCM' }, false, ['decrypt']);
  }
  async function decryptBuf(key, buf) {
    var u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12));
  }
  async function verify(key) {
    await decryptBuf(key, b64(CHECK));
  }
  function dataUrl() {
    return BUILD ? DATA + (DATA.indexOf('?') < 0 ? '?' : '&') + 'v=' + BUILD : DATA;
  }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  var TABS = [
    ['overview', 'Overview', null],
    ['security', 'Security', 'S'],
    ['assets', 'Assets', 'A'],
    ['fire', 'Fire', 'F'],
    ['environment', 'Environment', 'E']
  ];
  var COLOR = {S: 'var(--s)', A: 'var(--a)', F: 'var(--f)', E: 'var(--e)'};
  var ROLE_NAME = {broad: 'Broad', alpha: 'Alpha', bravo: 'Bravo', charlie: 'Charlie', delta: 'Delta'};
  var IMG = {};
  function binUrl(name) {
    var base = (CFG.data_base || 'd/') + name;
    return BUILD ? base + '?v=' + BUILD : base;
  }
  function loadImage(key, name) {
    if (!/^img-\d{2}\.bin$/.test(String(name || ''))) return Promise.resolve(null);
    if (!IMG[name]) {
      IMG[name] = (async function () {
        try {
          var response = await fetch(binUrl(name), {cache: 'no-store'});
          if (!response.ok) return null;
          var plain = await decryptBuf(key, await response.arrayBuffer());
          return URL.createObjectURL(new Blob([plain], {type: 'image/jpeg'}));
        } catch (e) {
          return null;
        }
      })();
    }
    return IMG[name];
  }
  function zoom(src) {
    var box = document.getElementById('zoom');
    if (!box) return;
    box.textContent = '';
    var img = el('img');
    img.src = src;
    img.alt = '';
    box.appendChild(img);
    box.classList.add('on');
  }
  function figure(key, name, caption) {
    var fig = el('figure');
    var frame = el('div', 'frame');
    var img = el('img');
    img.alt = caption || '';
    frame.appendChild(img);
    fig.appendChild(frame);
    if (caption) fig.appendChild(el('figcaption', '', caption));
    loadImage(key, name).then(function (url) {
      if (url) {
        img.src = url;
        img.addEventListener('click', function () { zoom(url); });
      } else {
        frame.replaceChildren(el('p', 'empty', 'Image did not open.'));
      }
    });
    return fig;
  }
  function mapCaption(imagery) {
    return 'Vertical' + (imagery && imagery.survey_date ? ' · survey ' + imagery.survey_date : '');
  }
  function viewCaption(row) {
    var name = ROLE_NAME[row.role] || row.role || '';
    return typeof row.heading_deg === 'number' ? name + ' · heading ' + row.heading_deg + '°' : name;
  }
  function counts(section) {
    return {f: (section.findings || []).length, q: (section.questions || []).length};
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function show(id, push) {
    var ok = TABS.some(function (t) { return t[0] === id; });
    if (!ok) id = 'overview';
    TABS.forEach(function (t) {
      var tab = document.getElementById('tab-' + t[0]);
      var pg = document.getElementById('p-' + t[0]);
      var on = t[0] === id;
      if (tab) { tab.classList.toggle('on', on); tab.setAttribute('aria-selected', on ? 'true' : 'false'); }
      if (pg) pg.classList.toggle('on', on);
    });
    if (push && global.history && history.replaceState) history.replaceState(null, '', '#' + id);
  }
  function findingCard(key, finding) {
    var block = el('article', 'finding');
    block.style.setProperty('--c', COLOR[key]);
    block.appendChild(el('h3', '', finding.title || ''));
    var tags = el('div', 'tags');
    var chip = el('span', 'safe', key + ' · ' + (NAMES[key] || key));
    chip.style.setProperty('--c', COLOR[key]);
    tags.appendChild(chip);
    if (finding.confidence) tags.appendChild(el('span', 'tag ' + finding.confidence, finding.confidence));
    if (key === 'A' && finding.group) tags.appendChild(el('span', 'tag', finding.group));
    block.appendChild(tags);
    block.appendChild(el('p', '', finding.customer_text || ''));
    return block;
  }
  function questionsBox(key, questions) {
    var box = el('div', 'qs');
    box.style.setProperty('--c', COLOR[key]);
    box.appendChild(el('h3', '', 'Questions'));
    if (!questions.length) {
      box.appendChild(el('p', 'empty', 'No questions.'));
      return box;
    }
    var list = el('ul', 'questions');
    questions.forEach(function (question) {
      var item = el('li');
      if (question.kind && QKIND[question.kind]) item.appendChild(el('div', 'tag', QKIND[question.kind]));
      item.appendChild(el('p', 'question', question.text || ''));
      list.appendChild(item);
    });
    box.appendChild(list);
    return box;
  }
  function split(key, imagery, mapNode) {
    var wrap = el('div', 'split' + (imagery && imagery.map ? '' : ' solo'));
    var left = el('div', 'mapcol');
    if (imagery && imagery.map) left.appendChild(mapNode());
    var right = el('div', 'panel');
    wrap.appendChild(left);
    wrap.appendChild(right);
    return {wrap: wrap, panel: right};
  }
  function render(view, key) {
    var sections = view.sections || {};
    var imagery = view.imagery || {};
    var mapNode = function () { return figure(key, imagery.map && imagery.map.bin, mapCaption(imagery)); };
    var lot = document.getElementById('lot-line');
    var title = document.getElementById('page-label');
    var meta = document.getElementById('meta');
    var roleLine = document.getElementById('role-line');
    if (lot) lot.textContent = (view.lot_code || '') + ' · ' + (view.lot_label || '');
    if (title) title.textContent = view.label || '';
    if (roleLine) roleLine.textContent = view.role || '';
    if (meta) {
      meta.textContent = '';
      meta.appendChild(document.createTextNode('Pass 2 input v' + view.pass2_input_version));
      meta.appendChild(el('i', '', '·'));
      meta.appendChild(document.createTextNode('sha '));
      meta.appendChild(el('code', '', view.pass2_input_sha_short || ''));
      meta.appendChild(el('i', '', '·'));
      meta.appendChild(document.createTextNode('assembled ' + (view.assembled_at || '')));
    }
    var tabs = document.getElementById('tabs');
    var pages = document.getElementById('pages');
    if (tabs) tabs.textContent = '';
    if (pages) pages.textContent = '';
    TABS.forEach(function (t) {
      var btn = el('button', 'tab');
      btn.type = 'button';
      btn.id = 'tab-' + t[0];
      btn.setAttribute('role', 'tab');
      if (t[2]) {
        btn.style.setProperty('--c', COLOR[t[2]]);
        btn.appendChild(el('span', 'k', t[2]));
      }
      btn.appendChild(el('span', '', t[1]));
      if (t[2]) btn.appendChild(el('span', 'n', String(counts(sections[t[2]] || {}).f)));
      btn.addEventListener('click', function () { show(t[0], true); global.scrollTo(0, 0); });
      if (tabs) tabs.appendChild(btn);
    });

    // Overview
    var over = el('section', 'page');
    over.id = 'p-overview';
    over.appendChild(el('h2', '', 'Overview'));
    var kpis = el('div', 'kpis');
    ['S', 'A', 'F', 'E'].forEach(function (k, i) {
      var c = counts(sections[k] || {});
      var card = el('button', 'kpi');
      card.type = 'button';
      card.style.setProperty('--c', COLOR[k]);
      card.appendChild(el('b', '', String(c.f)));
      card.appendChild(el('span', '', k + ' · ' + NAMES[k]));
      card.appendChild(el('p', '', plural(c.f, 'finding', 'findings') + ' · ' + plural(c.q, 'question', 'questions')));
      card.addEventListener('click', function () { show(TABS[i + 1][0], true); global.scrollTo(0, 0); });
      kpis.appendChild(card);
    });
    over.appendChild(kpis);
    var ov = split(null, imagery, mapNode);
    ['S', 'A', 'F', 'E'].forEach(function (k, i) {
      var syn = el('div', 'syn');
      syn.style.setProperty('--c', COLOR[k]);
      var h = el('h3');
      var chip = el('span', 'safe', k);
      chip.style.setProperty('--c', COLOR[k]);
      h.appendChild(chip);
      h.appendChild(document.createTextNode(NAMES[k]));
      h.addEventListener('click', function () { show(TABS[i + 1][0], true); global.scrollTo(0, 0); });
      syn.appendChild(h);
      syn.appendChild(el('p', 'note', NOTES[k] || ''));
      var findings = (sections[k] || {}).findings || [];
      if (!findings.length) syn.appendChild(el('p', 'empty', 'No findings.'));
      else {
        var ul = el('ul');
        findings.forEach(function (f) { ul.appendChild(el('li', '', f.title || '')); });
        syn.appendChild(ul);
      }
      ov.panel.appendChild(syn);
    });
    var assumptions = el('section', 'card');
    assumptions.id = 'assumptions';
    assumptions.appendChild(el('h3', '', 'Assumptions'));
    assumptions.appendChild(el('p', 'sub', 'Counts by kind.'));
    var byKind = (view.assumptions && view.assumptions.by_kind) || {};
    var max = 0;
    KINDS.forEach(function (pair) { var n = byKind[pair[0]]; if (typeof n === 'number' && n > max) max = n; });
    KINDS.forEach(function (pair) {
      var n = typeof byKind[pair[0]] === 'number' ? byKind[pair[0]] : 0;
      var row = el('div', 'bar');
      row.appendChild(el('span', 'l', pair[1]));
      var track = el('span', 't');
      var fill = el('i');
      fill.style.width = (max ? Math.round(100 * n / max) : 0) + '%';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'n', String(n)));
      assumptions.appendChild(row);
    });
    ov.panel.appendChild(assumptions);
    over.appendChild(ov.wrap);
    var views = imagery.views || [];
    if (views.length) {
      over.appendChild(el('h2', '', 'Oblique views'));
      var gal = el('div', 'gallery');
      views.forEach(function (row) { gal.appendChild(figure(key, row.bin, viewCaption(row))); });
      over.appendChild(gal);
    }
    if (pages) pages.appendChild(over);

    // One tab per element
    ['S', 'A', 'F', 'E'].forEach(function (k, i) {
      var section = sections[k] || {};
      var pg = el('section', 'page');
      pg.id = 'p-' + TABS[i + 1][0];
      pg.style.setProperty('--c', COLOR[k]);
      pg.appendChild(el('h2', '', k + ' · ' + NAMES[k]));
      pg.appendChild(el('p', 'lede', NOTES[k] || ''));
      var sp = split(k, imagery, mapNode);
      var findings = section.findings || [];
      if (!findings.length) sp.panel.appendChild(el('p', 'empty', 'No findings.'));
      findings.forEach(function (f) { sp.panel.appendChild(findingCard(k, f)); });
      sp.panel.appendChild(questionsBox(k, section.questions || []));
      pg.appendChild(sp.wrap);
      if (pages) pages.appendChild(pg);
    });

    var foot = document.getElementById('foot');
    if (foot) {
      foot.textContent = 'SAFE · Security, Assets, Fire, Environment · Pass 2 input v' + view.pass2_input_version +
        ' · sha ' + (view.pass2_input_sha_short || '');
    }
    var zbox = document.getElementById('zoom');
    if (zbox) zbox.addEventListener('click', function () { zbox.classList.remove('on'); zbox.textContent = ''; });
    global.addEventListener('hashchange', function () { show(String(location.hash || '').slice(1), false); });
    show(String(location.hash || '').slice(1), false);
    if (view.label) document.title = 'SAFE · Pass 2 · ' + view.label;
    var lockEl = document.getElementById('lock');
    var app = document.getElementById('app');
    if (lockEl) lockEl.hidden = true;
    if (app) app.classList.add('show');
  }
  async function openWith(key) {
    var response = await fetch(dataUrl(), {cache: 'no-store'});
    if (!response.ok) throw new Error('open');
    var plain = await decryptBuf(key, await response.arrayBuffer());
    render(JSON.parse(new TextDecoder().decode(plain)), key);
  }
  async function unlockFromSession() {
    var raw = readStored();
    if (!raw) return false;
    try {
      var key = await importRaw(raw);
      await verify(key);
      await openWith(key);
      return true;
    } catch (e) {
      return false;
    }
  }
  function showError(err, message) {
    if (err) err.textContent = message;
  }
  function bind() {
    var form = document.getElementById('lockform');
    var pw = document.getElementById('pw');
    var btn = document.getElementById('unl');
    var err = document.getElementById('err');
    if (!form) return;
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      showError(err, '');
      if (btn) { btn.disabled = true; btn.textContent = 'Unlocking…'; }
      try {
        var key = await derive(pw ? pw.value : '');
        await verify(key);
        if (!readStored()) {
          var raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
          writeStored(tob64(raw));
        }
        if (pw) pw.value = '';
        await openWith(key);
      } catch (e) {
        showError(err, e && e.message === 'open' ? 'Could not open this page.' : 'That passphrase did not work.');
        if (btn) { btn.disabled = false; btn.textContent = 'Unlock'; }
      }
    });
  }
  async function boot() {
    if (!global.crypto || !crypto.subtle || !SALT || !CHECK || !LOT) {
      showError(document.getElementById('err'), 'Could not open this page.');
      return;
    }
    if (await unlockFromSession()) return;
    bind();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
