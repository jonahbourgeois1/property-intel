/* Monitor · Community (formerly What's new): community sections and the Local events log.
   The Environment takeaways moved to Assess (on the E filter); this page no longer repeats them.
   Community sections (Weather, Wildfire, Earthquakes, FEMA, Space Wx, and More sources) have no
   data source yet: each is a marked empty state and lists nothing. No posts, incidents,
   neighbors, events or figures are made up.
   The Local events log can be filtered by category. The public page lists only sourced items
   already present on the report (each with its original date and source); categories with no
   such feed show "Source not connected yet". A local-viewer overlay may fill it from a
   loopback feed. Nothing is fetched by this file. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  /* Section labels and order follow the Property Intel Community tab (dashboard.js DASH_SOURCES).
     Accents match that tab's source colors. Map and Live sub-tabs were removed: this is one page.
     Old #map and #live hashes still open this same page. */
  var COMMUNITY = [
    {id: 'weather', label: 'Weather', accent: '#3b82f6', wide: true,
     note: 'No weather source is connected. Nothing is listed.'},
    {id: 'wildfire', label: 'Wildfire', accent: '#ef4444',
     note: 'No wildfire source is connected. Nothing is listed.'},
    {id: 'earthquakes', label: 'Earthquakes', accent: '#f97316',
     note: 'No earthquake source is connected. Nothing is listed.'},
    {id: 'fema', label: 'FEMA', accent: '#a78bfa',
     note: 'No FEMA source is connected. Nothing is listed.'},
    {id: 'space', label: 'Space Wx', accent: '#2dd4bf',
     note: 'No space-weather source is connected. Nothing is listed.'},
    {id: 'info', label: 'More sources', accent: '#8a93a2', wide: true,
     note: 'No additional community sources are connected. Nothing is listed.'}
  ];


  var EVENT_CATS = [
    {id: 'police', label: 'Police reports'},
    {id: 'news', label: 'Local news'},
    {id: 'wildfire', label: 'Wildfire'},
    {id: 'weather', label: 'Weather alerts'},
    {id: 'roads', label: 'Roads'}
  ];
  var eventFilter = 'all';

  // Only real, already-sourced events on the unlocked report. Items without a
  // category, date and source are dropped. No feed is fetched and nothing is invented.
  function localEvents() {
    var v = K.api.view() || {};
    var raw = v.local_events || v.community_events || [];
    if (!Array.isArray(raw)) return [];
    var allowed = {};
    EVENT_CATS.forEach(function (c) { allowed[c.id] = true; });
    return raw.map(function (e) {
      if (!e || typeof e !== 'object') return null;
      var cat = e.category || e.kind || '';
      var date = e.date || e.when || '';
      var source = e.source || e.src || '';
      if (source && typeof source === 'object') source = source.name || source.text || '';
      var title = e.title || e.head || e.text || '';
      var body = e.body || e.summary || '';
      date = String(date == null ? '' : date).trim();
      source = String(source == null ? '' : source).trim();
      title = String(title == null ? '' : title).trim();
      if (!allowed[cat] || !date || !source || !title) return null;
      var link = e.link || e.url || e.href || '';
      link = String(link == null ? '' : link).trim();
      if (link && !/^https?:\/\//i.test(link)) link = '';
      return {category: cat, date: date, source: source, title: title, body: String(body || '').trim(), link: link};
    }).filter(Boolean);
  }

  function eventItem(ev) {
    var el = K.api.el;
    var row = el('article', 'cx-wn-event');
    row.setAttribute('data-wn-event', ev.category);
    row.setAttribute('data-wn-date', ev.date);
    row.setAttribute('data-wn-source', ev.source);
    var meta = el('div', 'cx-wn-event-meta');
    meta.appendChild(el('span', 'cx-wn-event-date', ev.date));
    meta.appendChild(el('span', 'cx-wn-event-source', ev.source));
    row.appendChild(meta);
    var title = el('h3', 'cx-wn-event-title');
    if (ev.link && /^https?:\/\//i.test(String(ev.link))) {
      var a = el('a', 'cx-wn-event-link', ev.title);
      a.href = ev.link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      title.appendChild(a);
    } else {
      title.appendChild(document.createTextNode(ev.title));
    }
    row.appendChild(title);
    if (ev.body) row.appendChild(el('p', 'cx-wn-note', ev.body));
    return row;
  }

  function eventEmpty(cat, message) {
    var el = K.api.el;
    var box = el('div', 'cx-wn-event-empty');
    box.setAttribute('data-wn-event-empty', cat.id);
    box.appendChild(el('b', '', cat.label));
    box.appendChild(el('p', '', message || 'Source not connected yet'));
    return box;
  }

  function eventsLog() {
    var el = K.api.el, all = localEvents(), wrap = el('section', 'cx-wn-block cx-wn-wide');
    wrap.setAttribute('data-wn-section', 'local-events');
    wrap.appendChild(el('h2', 'cx-wn-kicker', 'Local events log'));
    wrap.appendChild(el('p', 'meta', 'Police reports, local news, wildfire, weather alerts and road closures from sourced feeds on this report. Each item shows its date and source. No live feed is fetched.'));
    var chips = [['all', 'All']].concat(EVENT_CATS.map(function (c) { return [c.id, c.label]; }));
    var bar = K.tabs(chips, eventFilter, function (next) { eventFilter = next; K.api.redraw(); }, 'Filter local events');
    bar.className = 'cx-tabs cx-wn-chips';
    wrap.appendChild(bar);
    var list = el('div', 'cx-wn-event-list');
    var cats = eventFilter === 'all' ? EVENT_CATS : EVENT_CATS.filter(function (c) { return c.id === eventFilter; });
    if (!cats.length) cats = EVENT_CATS;
    cats.forEach(function (cat) {
      var mine = all.filter(function (e) { return e.category === cat.id; });
      if (!mine.length) list.appendChild(eventEmpty(cat));
      else mine.forEach(function (ev) { list.appendChild(eventItem(ev)); });
    });
    wrap.appendChild(list);
    if (global.SAFE_LOCAL_EVENTS && SAFE_LOCAL_EVENTS.decorate) {
      SAFE_LOCAL_EVENTS.decorate(wrap, {
        filter: eventFilter,
        cats: EVENT_CATS,
        packed: all,
        eventItem: eventItem,
        eventEmpty: eventEmpty,
        redraw: function () { if (K.api) K.api.redraw(); }
      });
    }
    return wrap;
  }

  // Retired Map | Live hashes used to switch sub-tabs. The page is one scroll now;
  // clear those hashes so a shared #live or #map link still lands here.
  function dropOldHash() {
    try {
      var h = (location.hash || '').replace(/^#/, '').toLowerCase();
      if (h === 'map' || h === 'live') {
        var path = location.pathname + location.search;
        if (history && history.replaceState) history.replaceState(null, '', path);
        else location.hash = '';
      }
    } catch (e) { /* hash is optional */ }
  }

  function emptyCard(spec) {
    var el = K.api.el;
    var card = el('article', 'cx-wn-card' + (spec.wide ? ' cx-wn-wide' : ''));
    card.setAttribute('data-wn-section', spec.id);
    card.setAttribute('data-wn-empty', '1');
    card.style.borderTopColor = spec.accent;
    var label = el('div', 'cx-wn-label', spec.label);
    label.style.color = spec.accent;
    card.appendChild(label);
    card.appendChild(el('p', 'cx-wn-empty', 'Not connected yet'));
    card.appendChild(el('p', 'cx-wn-note', spec.note));
    return card;
  }

  function pageView(panel) {
    var el = K.api.el;
    var note = el('p', 'cx-wn-banner');
    note.setAttribute('data-wn-section', 'community-note');
    note.textContent = 'This property is not in a published community. No neighborhood-condition source is connected, so nothing is listed.';
    panel.appendChild(note);
    panel.appendChild(eventsLog());

    var grid = el('div', 'cx-wn-grid');
    grid.setAttribute('data-wn-grid', 'community');
    COMMUNITY.forEach(function (spec) { grid.appendChild(emptyCard(spec)); });
    panel.appendChild(grid);
  }

  function overview(panel) {
    var A = K.api, el = A.el;
    if (K.setIntel) K.setIntel(true);
    K.start(panel, 'Monitor · Community', A.colors.E);
    dropOldHash();
    panel.appendChild(el('h2', 'cx-wn-title', 'Community'));
    panel.appendChild(el('p', 'meta', 'Local events and community sections when a source is connected. The Environment takeaways are on Assess, under E.'));
    pageView(panel);
    return true;
  }

  K.page({
    id: 'whats-new',
    title: 'Community',
    cls: 'cx-whatsnew',
    layers: [],
    badges: false,
    meta: function () {
      return 'Monitor · local events and community sections · items show their date and source · nothing is made up';
    },
    ready: function () {
      if (K.setIntel) K.setIntel(true);
      dropOldHash();
    },
    overview: overview
  });
})(window);
