/* Pass 2 page unlock. Same model as the Lane 1 reviewer:
   PBKDF2-SHA256 (iterations from review-config.js, 600000) and AES-GCM.
   The derived key is read from localStorage/sessionStorage at
   safe-aes-v1:<lot_key>, the slot the directory already fills.
   A stored key that does not open this page is left in place.
   Customer text is assigned with textContent and is not rewritten. */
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
  function render(view) {
    var lot = document.getElementById('lot-line');
    var title = document.getElementById('page-label');
    var meta = document.getElementById('meta');
    if (lot) lot.textContent = (view.lot_code || '') + ' · ' + (view.lot_label || '');
    if (title) title.textContent = view.label || '';
    if (meta) {
      meta.textContent = '';
      meta.appendChild(document.createTextNode('Pass 2 input v' + view.pass2_input_version + ' · sha '));
      meta.appendChild(el('code', '', view.pass2_input_sha_short || ''));
      meta.appendChild(document.createTextNode(' · assembled ' + (view.assembled_at || '')));
    }
    var assumptions = document.getElementById('assumptions');
    if (assumptions) {
      assumptions.textContent = '';
      assumptions.appendChild(el('h2', '', 'Assumptions'));
      assumptions.appendChild(el('p', 'note', 'Counts by kind.'));
      var counts = el('div', 'counts');
      var byKind = (view.assumptions && view.assumptions.by_kind) || {};
      KINDS.forEach(function (pair) {
        var cell = el('div', 'count');
        var n = byKind[pair[0]];
        cell.appendChild(el('div', 'n', String(typeof n === 'number' ? n : 0)));
        cell.appendChild(el('div', 'k', pair[1]));
        counts.appendChild(cell);
      });
      assumptions.appendChild(counts);
    }
    var host = document.getElementById('sections');
    if (host) {
      host.textContent = '';
      ['S', 'A', 'F', 'E'].forEach(function (key) {
        var section = (view.sections && view.sections[key]) || {};
        var card = el('section', 'card section');
        card.appendChild(el('h2', '', key + ' · ' + (NAMES[key] || key)));
        card.appendChild(el('p', 'note', NOTES[key] || ''));
        var findings = section.findings || [];
        if (!findings.length) card.appendChild(el('p', 'empty', 'No findings.'));
        findings.forEach(function (finding) {
          var block = el('article', 'finding');
          block.appendChild(el('h3', '', finding.title || ''));
          var tags = el('div', 'tags');
          if (finding.confidence) tags.appendChild(el('span', 'tag ' + finding.confidence, finding.confidence));
          if (key === 'A' && finding.group) tags.appendChild(el('span', 'tag', finding.group));
          block.appendChild(tags);
          block.appendChild(el('p', '', finding.customer_text || ''));
          card.appendChild(block);
        });
        var questions = section.questions || [];
        var list = el('ul', 'questions');
        if (!questions.length) card.appendChild(el('p', 'empty', 'No questions.'));
        questions.forEach(function (question) {
          var item = el('li');
          if (question.kind && QKIND[question.kind]) item.appendChild(el('div', 'tag', QKIND[question.kind]));
          item.appendChild(el('p', 'question', question.text || ''));
          list.appendChild(item);
        });
        if (questions.length) card.appendChild(list);
        host.appendChild(card);
      });
    }
    if (view.label) document.title = view.label + ' · SAFE';
    var lock = document.getElementById('lock');
    var app = document.getElementById('app');
    if (lock) lock.hidden = true;
    if (app) app.classList.add('show');
  }
  async function openWith(key) {
    var response = await fetch(dataUrl(), {cache: 'no-store'});
    if (!response.ok) throw new Error('open');
    var plain = await decryptBuf(key, await response.arrayBuffer());
    render(JSON.parse(new TextDecoder().decode(plain)));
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
