/* Local-viewer only: customer-facing SAFE Upgrades page (Jonah Dec 7 1:32).
   Plain language. No source or vendor names in visible text. Nothing is fetched.
   The whole page is outside base SAFE, so the page and each section carry a Sample tag.
   Device and event cards are shown only when the report's roster or event log has them. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;

  function css() {
    if (document.getElementById('cx-upgrades-css')) return;
    var s = document.createElement('style');
    s.id = 'cx-upgrades-css';
    s.textContent = [
      '#app.cx-upgrades nav.bar,#app.cx-upgrades #stage,#app.cx-upgrades .cx-opts,#app.cx-upgrades .cx-intel-tools,#app.cx-upgrades .cx-level{display:none!important}',
      '#app.cx-upgrades{overflow:hidden}',
      '#app.cx-upgrades main.grid,#app.cx-upgrades main.w{display:block!important;width:100%;max-width:none;margin:0;padding:0;height:auto;flex:1 1 auto;min-height:0;overflow:auto;background:var(--bg)}',
      '#app.cx-upgrades #cx-intel, #app.cx-upgrades aside.intel, #app.cx-upgrades #panel{position:static!important;width:100%!important;max-width:none!important;height:auto!important;min-height:0;overflow:visible!important;border:0!important;background:transparent!important;box-shadow:none!important;padding:0!important}',
      '#app.cx-upgrades #foot, #app.cx-upgrades .ft-foot{display:none!important}',
      '#app.cx-upgrades .cx-ug{max-width:1080px;margin:0 auto;padding:36px 32px 80px;color:var(--ink)}',
      '#app.cx-upgrades .cx-ug-title{margin:0 0 10px;font:500 34px/1.15 var(--serif);letter-spacing:.06em;text-transform:uppercase;color:var(--ink)}',
      '#app.cx-upgrades .cx-ug-lead{margin:0 0 8px;max-width:640px;font:17px/1.55 var(--sans);color:var(--ink2)}',
      '#app.cx-upgrades .cx-ug-h{margin:42px 0 16px;font:500 22px/1.25 var(--serif);letter-spacing:.04em;text-transform:none;color:var(--ink)}',
      '#app.cx-upgrades .cx-ug-grid{display:grid;grid-template-columns:1fr;gap:16px}',
      '@media (min-width:800px){#app.cx-upgrades .cx-ug-grid{grid-template-columns:repeat(2,1fr)}}',
      '@media (min-width:1100px){#app.cx-upgrades .cx-ug-grid.cx-ug-3{grid-template-columns:repeat(3,1fr)}}',
      '#app.cx-upgrades .cx-ug-card{display:flex;flex-direction:column;gap:8px;min-height:132px;padding:22px 22px 20px;border:1px solid var(--line);border-radius:12px;background:var(--bg3)}',
      '#app.cx-upgrades .cx-ug-card h3{margin:0;font:500 20px/1.3 var(--serif);letter-spacing:0;text-transform:none;color:var(--ink)}',
      '#app.cx-upgrades .cx-ug-card p{margin:0;font:15px/1.5 var(--sans);color:var(--ink2)}',
      '#app.cx-upgrades .cx-ug-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
      '#app.cx-upgrades .cx-ug-badge{display:inline-flex;align-items:center;gap:6px;min-height:26px;padding:3px 10px;border-radius:999px;font:600 12px/1.2 var(--sans);white-space:nowrap}',
      '#app.cx-upgrades .cx-ug-active{border:1px solid #7dba8a;color:#d7f0dc;background:rgba(91,154,107,.18)}',
      '#app.cx-upgrades .cx-ug-soon{border:1px solid var(--gold);color:#f1e3c4;background:rgba(201,169,110,.12)}',
      '#app.cx-upgrades .cx-ug-ask{border:1px solid rgba(214,209,198,.45);color:var(--ink2);background:transparent}',
      '#app.cx-upgrades .cx-ug-check{font-size:13px;line-height:1}',
      '#app.cx-upgrades .cx-ug-sample{display:inline-flex;align-items:center;min-height:24px;margin-left:12px;padding:2px 10px;border:1px dashed var(--gold);border-radius:999px;color:#f1e3c4;background:rgba(201,169,110,.12);font:600 12px/1.2 var(--sans);letter-spacing:.04em;text-transform:none;vertical-align:middle;white-space:nowrap}',
      '#app.cx-upgrades .cx-ug-banner{margin:14px 0 0;max-width:640px;padding:10px 14px;border:1px dashed var(--gold);border-radius:10px;font:14px/1.5 var(--sans);color:var(--ink2)}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null && text !== '') n.textContent = text;
    return n;
  }

  function badge(kind, text, check) {
    var b = el('span', 'cx-ug-badge ' + kind);
    if (check) {
      var c = el('span', 'cx-ug-check', '\u2713');
      c.setAttribute('aria-hidden', 'true');
      b.appendChild(c);
    }
    b.appendChild(document.createTextNode(text));
    return b;
  }

  function card(spec) {
    var art = el('article', 'cx-ug-card');
    var top = el('div', 'cx-ug-top');
    top.appendChild(el('h3', '', spec.title));
    if (spec.badge) top.appendChild(badge(spec.badgeCls, spec.badge, spec.check));
    art.appendChild(top);
    if (spec.text) art.appendChild(el('p', '', spec.text));
    return art;
  }

  function sampleTag() { return el('span', 'cx-ug-sample', 'Sample'); }

  function section(root, title, items, three) {
    var h = el('h2', 'cx-ug-h', title);
    h.appendChild(sampleTag());
    root.appendChild(h);
    var grid = el('div', 'cx-ug-grid' + (three ? ' cx-ug-3' : ''));
    items.forEach(function (it) { grid.appendChild(card(it)); });
    root.appendChild(grid);
  }

  var INCLUDED = [
    {title: 'Aerial imagery', text: 'Aerial views of your property, including an overview and angled shots. A sharper aerial is shown only when this report includes that layer.'},
    {title: 'Property layers', text: 'Buildings and roofs, hard surfaces, natural ground and tree canopy within about 50 ft of the buildings, and fuel bands around the house.'},
    {title: '3D model', text: 'A 3D model of your property.'},
    {title: 'Property records', text: 'County records such as parcel, zoning, year built, construction, roof, values and fire district, plus soils, landslide and wildfire hazard area records.'},
    {title: 'Community updates', text: 'Sample. Nearby police calls and news, wildfire incidents, weather alerts, city road closures, highway incidents, and a link to emergency alerts.'},
    {title: 'Your SAFE report', text: 'Takeaways and follow-up questions from your report.'}
  ];

  var ACTIVE_BADGE = {badge: 'Active on your property', badgeCls: 'cx-ug-active', check: true};
  function active(title, text) { return {title: title, text: text, badge: ACTIVE_BADGE.badge, badgeCls: ACTIVE_BADGE.badgeCls, check: ACTIVE_BADGE.check}; }
  // Cameras, alarm devices and event history are listed only when this report has them.
  function activeCards() {
    var cams = 0, alarm = 0, events = 0, out = [];
    try { cams = K.cameras().length; alarm = K.alarmDevices().length; } catch (e) { cams = 0; alarm = 0; }
    try { var v = K.view(); events = Array.isArray(v.events) ? v.events.length : 0; } catch (e2) { events = 0; }
    if (cams) out.push(active('Cameras', cams + ' ' + K.plural(cams, 'camera') + ' on record. Live video is a Sample.'));
    if (alarm) out.push(active('Alarm devices and zones', 'Your alarm devices and zones, on the map and in the device list.'));
    if (events) out.push(active('Event history', 'A history of events for your property.'));
    return out;
  }

  var UPGRADES = [
    {title: 'Virtual Patrol', text: 'A patrol of your property using your cameras.', badge: 'Coming soon', badgeCls: 'cx-ug-soon'},
    {title: 'More detailed assessment', text: 'A closer look at your property, with one zoomed-in image for each finding and more takeaways.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'Camera analytics', text: 'More insight from your camera views.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'Drone imagery', text: 'Detailed imagery from a drone.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'Airplane imagery', text: 'Aerial imagery from an airplane.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'Ring and camera imagery', text: 'Bring Ring or other camera imagery into your SAFE view.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'Drone detection', text: 'See drone activity near your property.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'Weather and fire sensors', text: 'Weather and fire readings for your area.', badge: 'Ask us', badgeCls: 'cx-ug-ask'},
    {title: 'SAFE sensor device', text: 'A device that collects imagery and sensor readings.', badge: 'Ask us', badgeCls: 'cx-ug-ask'}
  ];

  function overview(panel) {
    css();
    if (K.setIntel) K.setIntel(true);
    if (K.start) K.start(panel, 'SAFE Upgrades');
    while (panel.firstChild) panel.removeChild(panel.firstChild);

    var root = el('div', 'cx-ug');
    var title = el('h2', 'cx-ug-title', 'SAFE Upgrades');
    title.appendChild(sampleTag());
    root.appendChild(title);
    root.appendChild(el('p', 'cx-ug-lead', 'What is included, what is already on for your property, and what you can add.'));
    root.appendChild(el('p', 'cx-ug-banner', 'Sample page. Cameras, alarm devices and event history are counted from this report. Everything else on this page is a sample and is not connected.'));

    section(root, 'Included with your SAFE Assessment', INCLUDED, true);
    section(root, 'Turned on for your property', activeCards(), false);
    section(root, 'Available upgrades', UPGRADES, true);

    panel.appendChild(root);
    var host = document.querySelector('#app.cx-upgrades main, #app.cx-upgrades #cx-intel, #app.cx-upgrades #panel');
    if (host && host.addEventListener) {
      try { host.addEventListener('wheel', function (ev) { ev.stopPropagation(); }, { passive: true }); } catch (e) {}
      try { host.addEventListener('touchmove', function (ev) { ev.stopPropagation(); }, { passive: true }); } catch (e2) {}
    }
    return true;
  }

  function ready() {
    css();
    if (K.setIntel) K.setIntel(true);
    var nav = document.querySelector('header.top .cx-nav');
    if (nav) {
      nav.querySelectorAll('.cx-level').forEach(function (n) { n.parentNode.removeChild(n); });
      var opts = nav.querySelector('.cx-opts');
      if (opts) opts.hidden = true;
    }
  }

  K.page({
    id: 'upgrades',
    title: 'SAFE Upgrades',
    cls: 'cx-whatsnew cx-upgrades',
    layers: [],
    badges: false,
    meta: function () { return 'Sample · included, turned on, and available to add'; },
    ready: ready,
    overview: overview
  });
})(window);
