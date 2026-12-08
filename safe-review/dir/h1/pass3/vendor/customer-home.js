/* Home: the owner-facing landing page (Level 1) and the default entry of the local viewer.
   A short purpose blurb, the local walkthrough video (media/ in the local build only), and one card
   for each area. The cards lead with the Assess -> Monitor -> Respond idea; My Property supports it.
   Each description names only what is on the site, and mocked parts are labelled as mockups.
   Nothing is made up. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var VIDEO = 'media/safe-walkthrough-video.bin', CAPTIONS = 'media/safe-walkthrough-captions.bin';
  var SS_KEY = 'safe-aes-v1:' + String((global.SAFE_REVIEW_CONFIG || {}).lot_key || '');
  function encBlob(rel, type) {
    var raw = null;
    try { raw = sessionStorage.getItem(SS_KEY) || localStorage.getItem(SS_KEY); } catch (e) { raw = null; }
    if (!raw || !global.crypto || !crypto.subtle) return Promise.reject(new Error('locked'));
    var kb = Uint8Array.from(atob(raw), function (c) { return c.charCodeAt(0); });
    return Promise.all([crypto.subtle.importKey('raw', kb, {name: 'AES-GCM'}, false, ['decrypt']),
      fetch(K.href(rel), {cache: 'no-store'}).then(function (r) { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); })])
      .then(function (kb2) { var u = new Uint8Array(kb2[1]); return crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, kb2[0], u.subarray(12)); })
      .then(function (p) { return URL.createObjectURL(new Blob([p], {type: type})); });
  }
  var CARDS = [
    {id: 'assess', step: '1 · Assess', title: 'Assess', href: 'customer-assessment.html',
      meaning: 'Understand your property\'s risks.',
      items: ['Findings: a pin for each SAFE takeaway on the aerial image, with its highlight',
        'Questions: up to 10 that change a takeaway or the emergency response, each with a photo you can attach (mockup, stays in this browser)']},
    {id: 'monitor', step: '2 · Monitor', title: 'Monitor', href: 'customer-monitor.html#today',
      meaning: 'Stay aware over time.',
      items: ['Today: a short digest from this report and the alarm system\'s event log',
        'Devices: the device map, camera feeds and the event log',
        'Community: local events with their date and source',
        'Changes (mockup) and Patrol (Above Level 1 · preview)',
        'Incidents: built only from the event log']},
    {id: 'respond', step: '3 · Respond', title: 'Respond', href: 'customer-respond.html#plan',
      meaning: 'Be ready to act.',
      items: ['Action plan: the follow-ups from your takeaways, for you to mark',
        'Response plan: contacts, checklist templates (pending Vyanet approval) and a responder sheet',
        'Sharing and sending are not connected (mockup)']},
    {id: 'property', step: 'Supporting', title: 'My Property', href: 'customer-property.html',
      meaning: 'Add what only you know about your property.',
      items: ['Pins and areas from a fixed list, up to 25 items, each with a note and up to 3 photos',
        'Status from Draft to Added to profile; share with responders is off by default',
        'Stored in this browser only (mockup)']}
  ];

  function card(c) {
    var el = K.api.el, a = el('a', 'cx-home-card');
    a.href = K.href(c.href);
    a.setAttribute('data-home-card', c.id);
    a.appendChild(el('div', 'cx-home-step', c.step));
    a.appendChild(el('h3', '', c.title));
    a.appendChild(el('p', 'cx-home-meaning', c.meaning));
    var ul = el('ul', 'cx-home-list');
    c.items.forEach(function (t) { ul.appendChild(el('li', '', t)); });
    a.appendChild(ul);
    a.appendChild(el('span', 'cx-home-go', 'Open ' + c.title + ' →'));
    return a;
  }
  function videoBlock() {
    var el = K.api.el, box = el('section', 'cx-home-video');
    box.setAttribute('data-home', 'video');
    box.appendChild(el('h2', 'cx-wn-title', 'Walkthrough video'));
    box.appendChild(el('p', 'meta', 'SAFE at Level 1: Assess, then Monitor, then Respond, then My Property. About 30 seconds. Captions are on by default.'));
    var v = el('video', 'cx-home-player');
    v.controls = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
    v.setAttribute('aria-label', 'SAFE walkthrough video');
    var s = el('source'); s.type = 'video/mp4';
    var tr = el('track'); tr.kind = 'captions'; tr.srclang = 'en'; tr.label = 'English'; tr.default = true;
    var miss = el('p', 'cx-wn-note', 'The walkthrough video is not in this build.');
    miss.hidden = true; miss.setAttribute('data-home', 'video-missing');
    // A missing file fires an error on the source element, not always on the player: check both.
    function gone() { miss.hidden = false; v.hidden = true; }
    v.addEventListener('error', gone);
    s.addEventListener('error', gone);
    box.appendChild(v);
    box.appendChild(miss);
    encBlob(VIDEO, 'video/mp4').then(function (u) {
      s.src = u; v.appendChild(s);
      return encBlob(CAPTIONS, 'text/vtt').then(function (c) { tr.src = c; v.appendChild(tr); }, function () {});
    }).then(function () { v.load(); }, gone);
    return box;
  }
  function overview(panel) {
    var el = K.api.el;
    if (K.setIntel) K.setIntel(true);
    K.start(panel, 'Home');
    panel.appendChild(el('h2', 'cx-wn-title', 'Welcome to your SAFE property view'));
    var blurb = el('p', 'cx-home-blurb',
      'SAFE looks at your property through four lenses: Security (including access and emergency response), Assets, Fire, and ' +
      'Environment (observations only, not maintenance advice). This report is drawn from the aerial image, county records and your ' +
      'property\'s devices. It is organised in three steps: Assess, to understand your property\'s risks; Monitor, to stay aware over ' +
      'time; and Respond, to be ready to act. My Property is where you add what only you know.');
    blurb.setAttribute('data-home', 'blurb');
    panel.appendChild(blurb);
    panel.appendChild(videoBlock());
    panel.appendChild(el('h2', 'cx-wn-title cx-home-h', 'Where to go'));
    var grid = el('div', 'cx-home-grid');
    CARDS.forEach(function (c) { grid.appendChild(card(c)); });
    panel.appendChild(grid);
    panel.appendChild(el('p', 'cx-mock-note', 'Level 1: aerial image and public records. Items marked mockup or preview are not connected.'));
    return true;
  }
  K.page({
    id: 'home',
    title: 'Home',
    cls: 'cx-whatsnew cx-home',
    layers: [],
    badges: false,
    meta: function () { return 'Level 1 · owner view · Assess, Monitor and Respond'; },
    ready: function () { if (K.setIntel) K.setIntel(true); },
    overview: overview
  });
})(window);
