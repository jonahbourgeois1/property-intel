/* Takeaways page unlock and render, using the Lane 1 reviewer model:
   PBKDF2-SHA256 (iterations from review-config.js, 600000) and AES-GCM.
   The derived key is read from localStorage/sessionStorage at
   safe-aes-v1:<lot_key>, the slot the directory already fills.
   Layout follows the Pass 2 Highlands restyle: tab bar with the S/A/F/E band,
   an overview tab, and one tab per element with the Lane 1 vertical image
   beside the 5 takeaway items. Geo chips highlight the region or pin on the
   image (positions are image fractions 0..10000, never coordinates). A chip
   with no map position is text only, marked "not placed on map".
   Text is assigned with textContent and is not rewritten. */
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
  var KIND = {region: 'Region', pin: 'Camera', zone: 'Alarm zone', layer: 'Layer', text: 'Location'};
  var SVGNS = (function () { var d = document.createElement('div'); d.innerHTML = '<svg></svg>'; return d.firstChild.namespaceURI; })();
  var IMG = {};
  var MAPS = {};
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
  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }
  function geoKey(g) { return g && g.ref ? g.ref : null; }
  function isTakeaway(it) { return !it || it.role !== 'questions'; }
  function takeawaysOf(items) { return (items || []).filter(isTakeaway); }
  function questionsOf(it) { return (it && it.questions) || []; }
  function allQuestions(sections) {
    var out = [];
    TABS.slice(1).forEach(function (t) {
      ((sections[t[2]] || {}).items || []).forEach(function (it) {
        questionsOf(it).forEach(function (q) {
          out.push({el: t[2], item: it, id: q.id || it.id, text: q.text || q});
        });
      });
    });
    return out;
  }
  function mapPanel(key, view, element, items) {
    var fig = el('figure');
    var frame = el('div', 'frame');
    var box = el('div', 'mapbox');
    var img = el('img');
    img.alt = 'Property map';
    box.appendChild(img);
    var m = view.imagery && view.imagery.map;
    var svg = svgEl('svg', {viewBox: '0 0 10000 10000', preserveAspectRatio: 'none'});
    var shapes = {};
    var seen = {};
    ((view.imagery && view.imagery.parcel) || []).forEach(function (s) {
      var pts = (s.pts || []).map(function (p) { return p[0] + ',' + p[1]; }).join(' ');
      svg.appendChild(svgEl('polygon', {points: pts, 'class': 'parcel'}));
    });
    items.forEach(function (it) {
      (it.geo || []).forEach(function (g) {
        var k = geoKey(g);
        if (!k || seen[k] || !g.shapes || !g.shapes.length) return;
        seen[k] = true;
        shapes[k] = [];
        g.shapes.forEach(function (s) {
          var node;
          var pts = (s.pts || []).map(function (p) { return p[0] + ',' + p[1]; }).join(' ');
          if (s.t === 'pt') {
            node = svgEl('circle', {cx: s.pts[0][0], cy: s.pts[0][1], r: 110, 'class': 'g pt'});
          } else if (s.t === 'line') {
            node = svgEl('polyline', {points: pts, 'class': 'g'});
          } else {
            node = svgEl('polygon', {points: pts, 'class': 'g'});
          }
          svg.appendChild(node);
          shapes[k].push(node);
        });
      });
    });
    box.appendChild(svg);
    frame.appendChild(box);
    fig.appendChild(frame);
    var cap = el('figcaption', '', 'Vertical' + (view.imagery && view.imagery.survey_date ? ' · survey ' + view.imagery.survey_date : '') + ' · select a location to highlight it');
    fig.appendChild(cap);
    if (m && m.bin) {
      loadImage(key, m.bin).then(function (url) {
        if (url) img.src = url;
        else frame.replaceChildren(el('p', 'empty', 'Image did not open.'));
      });
    } else {
      frame.replaceChildren(el('p', 'empty', 'No Lane 1 vertical image for this lot.'));
    }
    MAPS[element] = shapes;
    return fig;
  }
  function highlight(element, refs) {
    var shapes = MAPS[element] || {};
    Object.keys(shapes).forEach(function (k) {
      var on = refs.indexOf(k) >= 0;
      shapes[k].forEach(function (n) {
        n.classList.toggle('on', on);
        if (on && n.parentNode) n.parentNode.appendChild(n);
      });
    });
  }
  function chip(element, g, card) {
    var placed = !!(g.placed && g.shapes && g.shapes.length);
    var c = el('button', 'chip' + (placed ? '' : ' text'));
    c.type = 'button';
    var name = (KIND[g.kind] || 'Location') + ' · ' + (g.label || g.ref || '');
    c.appendChild(document.createTextNode(name));
    var extra = g.note || '';
    if (!placed) extra = (extra ? extra + ' · ' : '') + (g.pin_text_only ? 'camera pin listed by name only' : 'not placed on map');
    if (extra) c.appendChild(el('small', '', extra));
    if (placed) {
      c.addEventListener('click', function () {
        var wasOn = c.classList.contains('on');
        document.querySelectorAll('.chip.on').forEach(function (x) { x.classList.remove('on'); });
        if (wasOn) { highlight(element, []); return; }
        c.classList.add('on');
        highlight(element, [g.ref]);
        if (card) card.classList.add('hot');
      });
    } else {
      c.disabled = true;
    }
    return c;
  }
  function itemCard(element, it, n) {
    var card = el('div', 'item');
    card.style.setProperty('--c', COLOR[element]);
    card.id = 'i-' + (it.id || element + n);
    var h = el('h3');
    h.appendChild(el('span', 'num', it.id || (element + n)));
    h.appendChild(document.createTextNode(it.title || ''));
    if (it.confidence) h.appendChild(el('span', 'tag ' + it.confidence, it.confidence + ' confidence'));
    card.appendChild(h);
    card.appendChild(el('p', 'take', it.takeaway || ''));
    if ((it.followup || '').trim()) card.appendChild(el('p', 'follow', it.followup.trim()));
    function list(title, rows, cls, collapsed) {
      if (!rows || !rows.length) return;
      var ul = el('ul', cls || '');
      rows.forEach(function (t) { ul.appendChild(el('li', '', t)); });
      if (collapsed) {
        var rests = el('details', 'rests');
        rests.appendChild(el('summary', '', title));
        rests.appendChild(ul);
        card.appendChild(rests);
        return;
      }
      card.appendChild(el('h4', '', title));
      card.appendChild(ul);
    }
    list('What it rests on', it.support, '', true);
    if (it.geo && it.geo.length) {
      card.appendChild(el('h4', '', 'Where'));
      var chips = el('div', 'chips');
      it.geo.forEach(function (g) { chips.appendChild(chip(element, g, card)); });
      card.appendChild(chips);
    }
    list('Questions for you', (it.questions || []).map(function (q) { return q.text || q; }), 'rec');
    list('Recommendations', it.recommendations, 'rec');
    var refs = (it.geo || []).map(geoKey).filter(Boolean);
    card.addEventListener('mouseenter', function () {
      if (!document.querySelector('.chip.on')) highlight(element, refs);
    });
    card.addEventListener('mouseleave', function () {
      card.classList.remove('hot');
      if (!document.querySelector('.chip.on')) highlight(element, []);
    });
    return card;
  }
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
  function render(view, key) {
    var tabs = document.getElementById('tabs');
    var pages = document.getElementById('pages');
    var lotLine = document.getElementById('lot-line');
    var labelEl = document.getElementById('page-label');
    var meta = document.getElementById('meta');
    if (lotLine) lotLine.textContent = view.lot_label || view.lot_code || '';
    var shown = (function () {
      var h = document.querySelector('#lock h1');
      var text = h && h.textContent && h.textContent.trim();
      return text || view.label || 'Lane 2 · Takeaways and recommendations';
    })();
    if (labelEl) labelEl.textContent = shown;
    var sections = view.sections || {};
    var qAll = allQuestions(sections);
    var takeN = 0;
    TABS.slice(1).forEach(function (t) { takeN += takeawaysOf(((sections[t[2]] || {}).items || [])).length; });
    if (meta) meta.textContent = takeN + ' takeaways · ' + qAll.length + ' questions for you · built ' + String(view.built_at || '').slice(0, 10);
    TABS.forEach(function (t) {
      var b = el('button', 'tab');
      b.type = 'button';
      b.id = 'tab-' + t[0];
      b.setAttribute('role', 'tab');
      if (t[2]) {
        b.style.setProperty('--c', COLOR[t[2]]);
        b.appendChild(el('span', 'k', t[2]));
      }
      b.appendChild(document.createTextNode(t[1]));
      if (t[2]) {
        var sec = sections[t[2]] || {};
        if (!sec.present) {
          b.appendChild(el('span', 'n', '–'));
        } else {
          var takes = takeawaysOf(sec.items || []);
          var qn = 0;
          (sec.items || []).forEach(function (it) { qn += questionsOf(it).length; });
          b.appendChild(el('span', 'n', qn ? (takes.length + ' · ' + qn) : String(takes.length)));
        }
      }
      b.addEventListener('click', function () { show(t[0], true); });
      if (tabs) tabs.appendChild(b);
    });
    // overview
    var ov = el('section', 'page');
    ov.id = 'p-overview';
    ov.appendChild(el('h2', '', 'Takeaways at a glance'));
    ov.appendChild(el('p', 'lede', 'Takeaways are observations about the property or recommendations. Questions that ask you for information are kept separate, with their SAFE tag (A is Assets), and they have no takeaway pin. Drawn only from existing Lanes 1-2 content for this property. Security includes access and emergency response. Environment items are observations for the owner to weigh.'));
    var row = el('div', 'overrow');
    TABS.slice(1).forEach(function (t) {
      var sec = sections[t[2]] || {};
      var b = el('button', 'ov');
      b.type = 'button';
      b.style.setProperty('--c', COLOR[t[2]]);
      var hd = el('div', 'hd');
      hd.appendChild(el('h3', '', t[1]));
      hd.appendChild(el('span', 'safe', t[2]));
      b.appendChild(hd);
      if (!sec.present) {
        b.appendChild(el('p', 'empty', 'Draft not in yet.'));
      } else {
        var ol = el('ol');
        takeawaysOf(sec.items || []).forEach(function (it) { ol.appendChild(el('li', '', it.title || it.takeaway || '')); });
        var qn = 0;
        (sec.items || []).forEach(function (it) { qn += questionsOf(it).length; });
        if (qn) b.appendChild(el('p', 'note', qn + (qn === 1 ? ' question for you' : ' questions for you')));
        b.appendChild(ol);
      }
      b.addEventListener('click', function () { show(t[0], true); });
      row.appendChild(b);
    });
    ov.appendChild(row);
    var all = [];
    TABS.slice(1).forEach(function (t) { takeawaysOf((sections[t[2]] || {}).items || []).forEach(function (it) { all.push(it); }); });
    var ovmap = el('div', 'split');
    var mc = el('div', 'mapcol');
    mc.appendChild(mapPanel(key, view, 'overview', all));
    ovmap.appendChild(mc);
    var side = el('div');
    TABS.slice(1).forEach(function (t) {
      takeawaysOf((sections[t[2]] || {}).items || []).forEach(function (it) {
        var s = el('div', 'syn');
        s.style.setProperty('--c', COLOR[t[2]]);
        var h = el('h3');
        h.appendChild(el('span', 'safe', it.id || t[2]));
        h.appendChild(document.createTextNode(it.title || ''));
        s.appendChild(h);
        s.appendChild(el('p', 'note', it.takeaway || ''));
        if ((it.followup || '').trim()) s.appendChild(el('p', 'follow', it.followup.trim()));
        var refs = (it.geo || []).map(geoKey).filter(Boolean);
        s.addEventListener('mouseenter', function () { highlight('overview', refs); });
        s.addEventListener('mouseleave', function () { highlight('overview', []); });
        h.addEventListener('click', function () { show(t[0], true); var tgt = document.getElementById('i-' + it.id); if (tgt) tgt.scrollIntoView({block: 'start'}); });
        side.appendChild(s);
      });
    });
    ovmap.appendChild(side);
    ov.appendChild(ovmap);
    if (qAll.length) {
      ov.appendChild(el('h2', '', 'Questions for you'));
      ov.appendChild(el('p', 'lede', 'Information only you can provide. Each keeps its SAFE tag and has no takeaway pin on the map.'));
      qAll.forEach(function (q) {
        var s = el('div', 'syn');
        s.style.setProperty('--c', COLOR[q.el]);
        var h = el('h3');
        h.appendChild(el('span', 'safe', q.id || q.el));
        h.appendChild(document.createTextNode(NAMES[q.el] || q.el));
        s.appendChild(h);
        s.appendChild(el('p', 'note', q.text));
        ov.appendChild(s);
      });
    }
    if (pages) pages.appendChild(ov);
    // sections
    TABS.slice(1).forEach(function (t) {
      var k = t[2];
      var sec = sections[k] || {};
      var pg = el('section', 'page');
      pg.id = 'p-' + t[0];
      pg.style.setProperty('--c', COLOR[k]);
      pg.appendChild(el('h2', '', t[1]));
      if (!sec.present) {
        pg.appendChild(el('p', 'pending', 'The ' + t[1] + ' takeaways are still being drafted.'));
        if (pages) pages.appendChild(pg);
        return;
      }
      if (k === 'A' && (view.assets_logged || []).length) {
        pg.appendChild(el('p', 'lede', 'Level 1 logs five assets. The takeaways below come from what the five show together, not one per asset. Open items that ask you for information are listed as questions, not takeaways.'));
        var al = el('div', 'assetlist');
        (view.assets_logged || []).forEach(function (a) {
          var c = el('div', 'asset');
          var b = el('b', '', (a.id ? a.id + ' · ' : '') + (a.title || ''));
          c.appendChild(b);
          if (a.text) c.appendChild(el('span', '', a.text));
          if (a.geo && a.geo.length) {
            var cs = el('div', 'chips');
            cs.style.marginTop = '8px';
            a.geo.forEach(function (g) { cs.appendChild(chip('A', g, null)); });
            c.appendChild(cs);
          }
          al.appendChild(c);
        });
        pg.appendChild(al);
      }
      if (k === 'E') pg.appendChild(el('p', 'lede', 'Observations only. Each recommendation is framed as a decision for the owner.'));
      var split = el('div', 'split');
      var mcol = el('div', 'mapcol');
      var mapItems = takeawaysOf(sec.items || []).slice();
      if (k === 'A') mapItems = mapItems.concat((view.assets_logged || []).map(function (a) { return {geo: a.geo || []}; }));
      mcol.appendChild(mapPanel(key, view, k, mapItems));
      split.appendChild(mcol);
      var panel = el('div');
      takeawaysOf(sec.items || []).forEach(function (it, i) { panel.appendChild(itemCard(k, it, i + 1)); });
      var onlyQ = (sec.items || []).filter(function (it) { return !isTakeaway(it); });
      if (onlyQ.length) {
        panel.appendChild(el('h3', '', 'Questions for you'));
        onlyQ.forEach(function (it, i) { panel.appendChild(itemCard(k, it, i + 1)); });
      }
      split.appendChild(panel);
      pg.appendChild(split);
      if (pages) pages.appendChild(pg);
    });
    var foot = document.getElementById('foot');
    var shaLine = Object.keys(view.drafts_sha_short || {}).map(function (k) { return k + ' ' + view.drafts_sha_short[k]; }).join(' · ');
    if (foot) foot.textContent = 'SAFE · Security, Assets, Fire, Environment · ' + (view.label || 'Takeaways') + ', drawn from Lanes 1-2' + (shaLine ? ' · drafts ' + shaLine : '');
    var zbox = document.getElementById('zoom');
    if (zbox) zbox.addEventListener('click', function () { zbox.classList.remove('on'); zbox.textContent = ''; });
    global.addEventListener('hashchange', function () { show(String(location.hash || '').slice(1), false); });
    show(String(location.hash || '').slice(1), false);
    document.title = shown;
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
