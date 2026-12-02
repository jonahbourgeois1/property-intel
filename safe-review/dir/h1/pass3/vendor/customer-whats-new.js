/* Customer view, What's new: a community-style dashboard, distinct from the map pages.
   Environment items are the report's own Environment takeaways, with their follow-ups, dated by
   the aerial survey they were read from, plus the report's build card. Community sections
   (Weather, Wildfire, Earthquakes, FEMA, Space Wx, More sources, and Community Live) have no
   data source yet: each is a marked empty state and lists nothing. No community feed is
   fetched and no posts, incidents, neighbors, events or figures are made up.
   A Local events log can be filtered by category. It lists only sourced items already
   present on the report (each with its original date and source). Categories with no
   such feed show "Source not connected yet". Nothing is fetched live. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  var sub = K.hashTab(['map', 'live']);
  /* Section labels and order follow the Property Intel Community tab (dashboard.js DASH_SOURCES,
     then Community Live on the Live sub-tab). Accents match that tab's source colors. */
  var COMMUNITY = [
    {id: 'weather', label: 'Weather', accent: '#3b82f6', wide: true,
     note: 'Neighborhood weather will show here once a source is connected. None is connected yet, so nothing is listed.'},
    {id: 'wildfire', label: 'Wildfire', accent: '#ef4444',
     note: 'Wildfire information will show here once a source is connected. None is connected yet, so nothing is listed.'},
    {id: 'earthquakes', label: 'Earthquakes', accent: '#f97316',
     note: 'Earthquake information will show here once a source is connected. None is connected yet, so nothing is listed.'},
    {id: 'fema', label: 'FEMA', accent: '#a78bfa',
     note: 'FEMA declarations will show here once a source is connected. None is connected yet, so nothing is listed.'},
    {id: 'space', label: 'Space Wx', accent: '#2dd4bf',
     note: 'Space weather will show here once a source is connected. None is connected yet, so nothing is listed.'},
    {id: 'info', label: 'More sources', accent: '#8a93a2', wide: true,
     note: 'Additional community data sources will show here once they are connected. None is connected yet, so nothing is listed.'}
  ];


  var EVENT_CATS = [
    {id: 'police', label: 'Police reports'},
    {id: 'news', label: 'Local news'},
    {id: 'wildfire', label: 'Wildfire'},
    {id: 'weather', label: 'Weather alerts'},
    {id: 'roads', label: 'Road closures'}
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
      return {category: cat, date: date, source: source, title: title, body: String(body || '').trim()};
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
    row.appendChild(el('h3', 'cx-wn-event-title', ev.title));
    if (ev.body) row.appendChild(el('p', 'cx-wn-note', ev.body));
    return row;
  }

  function eventEmpty(cat) {
    var el = K.api.el;
    var box = el('div', 'cx-wn-event-empty');
    box.setAttribute('data-wn-event-empty', cat.id);
    box.appendChild(el('b', '', cat.label));
    box.appendChild(el('p', '', 'Source not connected yet'));
    return box;
  }

  function eventsLog() {
    var el = K.api.el, all = localEvents(), wrap = el('section', 'cx-wn-block cx-wn-wide');
    wrap.setAttribute('data-wn-section', 'local-events');
    wrap.appendChild(el('h2', 'cx-wn-kicker', 'Local events log'));
    wrap.appendChild(el('p', 'meta', 'Police reports, local news, wildfire, weather alerts and road closures, when a sourced feed is on this report. Each item shows its date and source. No live feed is fetched.'));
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
    return wrap;
  }

  function surveyTs(v) {
    var d = v.imagery && v.imagery.survey_date;
    var t = d ? new Date(d + 'T12:00:00').getTime() : 0;
    return isNaN(t) ? 0 : t;
  }
  function feed() {
    var A = K.api, v = A.view(), out = [], survey = surveyTs(v);
    v.insights.filter(function (it) { return it.el === 'E' && (!K.isTakeaway || K.isTakeaway(it)); }).sort(function (a, b) {
      return (a.rank || 99) - (b.rank || 99);
    }).forEach(function (it) {
      out.push({type: 'environment', ts: survey, when: survey ? 'Aerial image of ' + K.longDate(v.imagery.survey_date) : '', head: it.title, body: it.takeaway, followup: (it.followup || '').trim(), ins: it});
    });
    if (v.built_at) {
      var built = new Date(v.built_at).getTime() || 0;
      out.push({type: 'report', ts: built, when: built ? K.when(built) : '', head: 'Your SAFE report was built',
        body: (v.counts && v.counts.insights || 0) + ' takeaways' + (v.imagery && v.imagery.survey_date ? ', read from the aerial image of ' + K.longDate(v.imagery.survey_date) : '') + '.'});
    }
    var order = {environment: 0, report: 1};
    return out.sort(function (a, b) { return order[a.type] - order[b.type] || b.ts - a.ts; });
  }

  function setSub(next) {
    if (next !== 'map' && next !== 'live') next = 'map';
    sub = next;
    try {
      var path = location.pathname + location.search + (next === 'live' ? '#live' : '#map');
      if (history && history.replaceState) history.replaceState(null, '', path);
      else location.hash = next;
    } catch (e) { /* hash is optional */ }
    if (K.api) K.api.redraw();
  }

  function subBar() {
    var box = K.tabs([['map', 'Map'], ['live', 'Live']], sub, function (next) { setSub(next); }, "What's new sections");
    box.className = 'cx-tabs cx-wn-bar';
    return box;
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

  function feedCard(i) {
    var A = K.api, el = A.el;
    var card = el('article', 'cx-wn-card cx-feed' + (i.type === 'environment' || i.type === 'report' ? ' cx-wn-wide' : ''));
    card.setAttribute('data-wn-kind', i.type);
    if (i.ins && i.ins.id) card.setAttribute('data-wn-id', i.ins.id);
    var accent = i.type === 'environment' ? A.colors.E : '#C9A96E';
    card.style.borderTopColor = accent;
    card.style.setProperty('--c', accent);
    var meta = el('div', 'cx-wn-label cx-feed-meta');
    meta.style.color = accent;
    meta.appendChild(el('span', '', i.type === 'environment' ? 'Environment' : 'Your report'));
    if (i.when) meta.appendChild(el('span', 'cx-wn-when', i.when));
    card.appendChild(meta);
    card.appendChild(el('h3', 'cx-wn-head', i.head));
    if (i.body) card.appendChild(el('p', 'take', i.body));
    if ((i.followup || '').trim()) card.appendChild(el('p', 'follow', i.followup.trim()));
    if (i.ins) {
      var r = K.row();
      var go = el('a', 'cx-btn', 'Open in SAFE Assessment');
      go.href = K.href('index.html');
      r.appendChild(go);
      r.appendChild(K.btn('Ask about this', function () { K.chat.about(i.ins.title, i.ins.takeaway, null); }, 'quiet'));
      card.appendChild(r);
    }
    return card;
  }

  function mapView(panel) {
    var el = K.api.el, items = feed(), env = items.filter(function (i) { return i.type === 'environment'; });
    var note = el('p', 'cx-wn-banner');
    note.setAttribute('data-wn-section', 'community-note');
    note.textContent = 'This property is not in a published community yet. Neighborhood conditions will show here once a source is connected. None is connected yet, so nothing is listed.';
    panel.appendChild(note);
    panel.appendChild(eventsLog());

    var report = el('section', 'cx-wn-block cx-wn-wide');
    report.setAttribute('data-wn-section', 'environment');
    report.appendChild(el('h2', 'cx-wn-kicker', 'Environment · from your SAFE report'));
    report.appendChild(el('p', 'meta', 'Observations from your report, not advice. These are the Environment takeaways, in rank order.'));
    items.forEach(function (i) { report.appendChild(feedCard(i)); });
    if (!env.length && !items.length) {
      report.appendChild(el('p', 'cx-wn-note', 'This report has no Environment takeaways yet.'));
    }
    panel.appendChild(report);

    var grid = el('div', 'cx-wn-grid');
    grid.setAttribute('data-wn-grid', 'community');
    COMMUNITY.forEach(function (spec) { grid.appendChild(emptyCard(spec)); });
    panel.appendChild(grid);
  }

  function liveView(panel) {
    var el = K.api.el;
    var card = el('article', 'cx-wn-card cx-wn-wide');
    card.setAttribute('data-wn-section', 'community-live');
    card.setAttribute('data-wn-empty', '1');
    card.style.borderTopColor = '#C9A96E';
    var label = el('div', 'cx-wn-label', 'Community Live');
    label.style.color = '#C9A96E';
    card.appendChild(label);
    card.appendChild(el('h2', 'cx-wn-head', 'Community Live'));
    card.appendChild(el('p', 'cx-wn-empty', 'Not connected yet'));
    card.appendChild(el('p', 'cx-wn-note', 'Community cameras will appear here. This property\u2019s camera feeds stay under Devices. None is connected yet, so nothing is listed.'));
    panel.appendChild(card);
  }

  function overview(panel) {
    var A = K.api, el = A.el;
    if (K.setIntel) K.setIntel(true);
    K.start(panel, "What's new", A.colors.E);
    panel.appendChild(subBar());
    panel.appendChild(el('h2', 'cx-wn-title', "What's new"));
    panel.appendChild(el('p', 'meta', 'Neighborhood context around this property, in the same layout as the Community tab: a Map of conditions, and Live for community cameras. Environment observations from your report are included. Community sources are not connected yet.'));
    if (sub === 'live') liveView(panel);
    else mapView(panel);
    return true;
  }

  K.page({
    id: 'whats-new',
    title: "What's new",
    cls: 'cx-whatsnew',
    layers: [],
    badges: false,
    meta: function () {
      var v = K.api.view();
      var n = v.insights.filter(function (it) { return it.el === 'E' && (!K.isTakeaway || K.isTakeaway(it)); }).length;
      return 'Community updates not connected yet · ' + n + ' environment observation' + (n === 1 ? '' : 's') +
        (v.imagery && v.imagery.survey_date ? ' from the aerial image of ' + K.longDate(v.imagery.survey_date) : '') + ' · observations, not advice';
    },
    ready: function () {
      if (K.setIntel) K.setIntel(true);
    },
    overview: overview
  });
})(window);
