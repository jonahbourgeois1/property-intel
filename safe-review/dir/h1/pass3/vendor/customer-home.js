/* Home: the owner-facing landing page (Level 1) and the default entry of the local viewer.
   A short purpose blurb, the local SAFE brand film (media/ in the local build only), and one card
   for each item in the top menu, in menu order: Assess, Monitor, Respond, My Property and SAFE Upgrades.
   Each card lists that page's own tabs or panels by the names the page uses.
   The page ends with a company credit.
   Each description names only what is on the site, and mocked parts are tagged Sample.
   Nothing is made up. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var VIDEO = 'media/safe-walkthrough-approved-video.bin';
  var CAPTIONS = 'media/safe-walkthrough-approved-captions.bin';
  var POSTER = 'media/safe-walkthrough-approved-poster.bin';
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
  // One card per item in the top menu, in menu order. Each list names that page's own tabs or panels.
  var CARDS = [
    {id: 'assess', step: '1 · Assess', title: 'Assess', href: 'customer-assessment.html',
      meaning: 'Understand your property\'s risks.',
      items: ['Assessment: a pin for each SAFE takeaway on the aerial image, with its finding and follow-up',
        'Questions: the questions in this report; answering and photos are a Sample and stay in this browser',
        'Views: 2D, 3D and Map']},
    {id: 'monitor', step: '2 · Monitor', title: 'Monitor', href: 'customer-monitor.html',
      meaning: 'Stay aware over time.',
      items: ['Opens on the aerial map. The button rail opens one panel at a time',
        'Activity: the alarm system\'s event log and incidents',
        'Cameras: the camera strip (live video is a Sample)',
        'Status: devices, incidents, and community, each in its own panel',
        'Community: local events (Sample)',
        'Layers: buildings and roof, hard surface, natural ground, tree canopy, and fuel bands',
        'Changes: property change log (Sample)',
        'Devices: every device and zone, on the map or not',
        'Q&A: the button at the bottom right of the map (Sample)']},
    {id: 'respond', step: '3 · Respond', title: 'Respond', href: 'customer-respond.html#plan',
      meaning: 'Be ready to act.',
      items: ['Action plan: the follow-ups from your takeaways, for you to mark',
        'Response plan: plan ahead for fire, medical emergencies, and intrusion. Contacts, event checklists, sharing and sending are Sample; the report supplies a draft responder sheet']},
    {id: 'property', step: 'Supporting', title: 'My Property', href: 'customer-property.html',
      meaning: 'Add what only you know about your property.',
      items: ['My items: pins and areas from a fixed list, up to 25 items, each with a note and up to 3 photos (Sample, stored in this browser only)',
        'Property profile: facts from this report',
        'Change log: what you changed here (Sample)']},
    {id: 'upgrades', step: 'Sample', title: 'SAFE Upgrades', href: 'customer-upgrades.html',
      meaning: 'See what is included and what you could add.',
      items: ['Included with your SAFE Assessment',
        'Turned on for your property',
        'Available upgrades']}
  ];

  // The page shell lays the cards out three across with My Property on its own row. With a fifth card,
  // My Property and SAFE Upgrades share the second row.
  function css() {
    if (document.getElementById('cx-home-menu-css')) return;
    var s = document.createElement('style');
    s.id = 'cx-home-menu-css';
    s.textContent = [
      '.cx-home-card[data-home-card=upgrades]{border-top-style:dashed}',
      '.cx-vy-foot{margin:30px 0 8px;padding:26px 0 0;border-top:1px solid var(--line);color:var(--ink2);font:13.5px/1.6 var(--sans)}',
      '.cx-vy-logo{display:inline-block;line-height:0;margin-bottom:22px}',
      '.cx-vy-logo img{display:block;width:240px;max-width:100%;height:auto}',
      '.cx-vy-cols{display:grid;grid-template-columns:1fr;gap:22px}',
      '@media (min-width:560px){.cx-vy-cols{grid-template-columns:repeat(2,1fr)}}',
      '@media (min-width:1000px){.cx-vy-cols{grid-template-columns:repeat(4,1fr);gap:32px}}',
      '.cx-vy-col h3{margin:0 0 10px;font:700 11px/1.2 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--ink)}',
      '.cx-vy-col p{margin:0}',
      '.cx-vy-col a{display:block;padding:3px 0;color:var(--gold);text-decoration:none}',
      '.cx-vy-col .cx-vy-gap{margin-top:10px}',
      '.cx-vy-col a:hover,.cx-vy-legal a:hover{text-decoration:underline}',
      '.cx-vy-legal{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin-top:24px;padding:14px 0 4px;border-top:1px solid var(--line);font:12px/1.5 var(--sans);color:var(--mut)}',
      '.cx-vy-legal a{color:var(--mut);text-decoration:none}',
      '@media (max-width:700px){.cx-vy-col a,.cx-vy-legal a{display:flex;align-items:center;min-height:44px;padding:0}}',
      '@media (min-width:1200px){.cx-home-grid{grid-template-columns:repeat(6,1fr)}' +
        '.cx-home-grid .cx-home-card{grid-column:span 2}' +
        '.cx-home-grid .cx-home-card[data-home-card=property],.cx-home-grid .cx-home-card[data-home-card=upgrades]{grid-column:span 3}}'
    ].join('\n');
    document.head.appendChild(s);
  }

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
    box.appendChild(el('h2', 'cx-wn-title', 'Meet SAFE by Vyanet'));
    box.appendChild(el('p', 'meta', 'See how SAFE helps you understand your property, review activity, and turn findings into next steps. 48 seconds · Sample portal.'));
    var v = el('video', 'cx-home-player');
    v.controls = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
    v.setAttribute('aria-label', 'Meet SAFE by Vyanet');
    var s = el('source'); s.type = 'video/mp4';
    var tr = el('track'); tr.kind = 'captions'; tr.srclang = 'en'; tr.label = 'English'; tr.default = true;
    var miss = el('p', 'cx-wn-note', 'The SAFE video is not in this build.');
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
    encBlob(POSTER, 'image/jpeg').then(function (u) { v.poster = u; }, function () {});
    return box;
  }
  function footer() {
    var box = K.api.el('div', 'cx-vy-foot', 'Vyanet Operating Group, Inc.');
    box.setAttribute('role', 'contentinfo');
    box.setAttribute('data-home', 'footer');
    return box;
  }

  function overview(panel) {
    var el = K.api.el;
    css();
    if (K.setIntel) K.setIntel(true);
    K.start(panel, 'Home');
    panel.appendChild(el('h2', 'cx-wn-title', 'Welcome to your SAFE property view'));
    var blurb = el('p', 'cx-home-blurb',
      'SAFE looks at your property through four lenses: Security (including access and emergency response), Assets, Fire, and ' +
      'Environment (observations only, not maintenance advice). This report is drawn from the aerial image, county records and your ' +
      'property\'s devices. It is organised in three steps: Assess, to understand your property\'s risks; Monitor, to stay aware over ' +
      'time; and Respond, to be ready to act. My Property is where you add what only you know. SAFE Upgrades shows what is ' +
      'included and what you could add; it is a Sample.');
    blurb.setAttribute('data-home', 'blurb');
    panel.appendChild(blurb);
    panel.appendChild(videoBlock());
    panel.appendChild(el('h2', 'cx-wn-title cx-home-h', 'Where to go'));
    var grid = el('div', 'cx-home-grid');
    CARDS.forEach(function (c) { grid.appendChild(card(c)); });
    panel.appendChild(grid);
    panel.appendChild(el('p', 'cx-mock-note', 'Aerial image and public records. Items marked Sample are not connected.'));
    panel.appendChild(footer());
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
