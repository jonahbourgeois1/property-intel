/* Local-viewer only: fill the What's new Local events log from a loopback
   service at 127.0.0.1:8767. Fetches once on load, never per scroll. If the
   service is off, the page keeps its empty "Source not connected yet" states.
   This file is not part of the public customer-view template. */
(function (global) {
  'use strict';
  var SERVICE = 'http://127.0.0.1:8767';
  var LB_LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(String(global.location && global.location.hostname || ''));
  function lbFetch(u, o) { return LB_LOCAL ? fetch(u, o) : Promise.reject(new Error('local viewer only')); }

  var DESCHUTES_ALERTS = {
    id: 'deschutes-alerts',
    name: 'Deschutes Alerts',
    link: 'https://sheriff.deschutes.org/services/emergency-management/alerts/'
  };
  var ALLOWED = {police: true, news: true, wildfire: true, weather: true, roads: true};
  var cache = {health: null, items: null, error: false, pending: null, loaded: false};

  function loadOnce() {
    if (cache.loaded || cache.pending) return cache.pending || Promise.resolve();
    var ctrl, timer;
    try { ctrl = new AbortController(); } catch (e) { ctrl = null; }
    timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 1500);
    var opts = {signal: ctrl ? ctrl.signal : undefined, cache: 'no-store', mode: 'cors'};
    cache.pending = Promise.all([
      lbFetch(SERVICE + '/health', opts).then(function (r) { return r.ok ? r.json() : Promise.reject(); }),
      lbFetch(SERVICE + '/events?category=all', opts).then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    ]).then(function (pair) {
      cache.health = pair[0] && pair[0].ok ? pair[0] : null;
      cache.items = normalize(pair[1] && pair[1].items);
      cache.error = !cache.health;
      cache.loaded = true;
    }).catch(function () {
      cache.health = null;
      cache.items = null;
      cache.error = true;
      cache.loaded = true;
    }).then(function () {
      clearTimeout(timer);
      cache.pending = null;
    });
    return cache.pending;
  }

  function normalize(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map(function (e) {
      if (!e || typeof e !== 'object') return null;
      var cat = String(e.category || '').trim();
      var date = String(e.date || '').trim();
      var source = e.source;
      if (source && typeof source === 'object') source = source.name || source.text || '';
      source = String(source == null ? '' : source).trim();
      var title = String(e.title || '').trim();
      var link = String(e.link || e.url || '').trim();
      if (link && !/^https?:\/\//i.test(link)) link = '';
      if (!ALLOWED[cat] || !date || !source || !title) return null;
      var tags = Array.isArray(e.tags) ? e.tags.map(function (t) { return String(t || '').toLowerCase(); }) : [];
      return {id: e.id || '', category: cat, date: date, source: source, title: title, link: link, area: e.area || '', tags: tags};
    }).filter(Boolean);
  }

  function hasNewsTag(e) {
    var tags = (e && e.tags) || [], i;
    for (i = 0; i < tags.length; i++) {
      if (String(tags[i] || '').toLowerCase() === 'news') return true;
    }
    return false;
  }

  function matchesCat(e, catId) {
    if (!e) return false;
    if (catId === 'news') return hasNewsTag(e) || e.category === 'news';
    return e.category === catId;
  }

  function sourceStatus(health, cat) {
    var rows = (health && health.sources) || [], i, s, status, found = '', anyOk = false, anyEmpty = false;
    if (cat === 'news' && health && health.notes && health.notes.news) found = 'ok';
    for (i = 0; i < rows.length; i++) {
      s = rows[i];
      if (!s) continue;
      var sid = String(s.id || '').toLowerCase();
      var sname = String(s.name || '').toLowerCase();
      var isNewsSrc = (cat === 'news' && (sid.indexOf('news') >= 0 || sid.indexOf('flashalert') >= 0 || sname.indexOf('news') >= 0));
      if (s.category === cat || s.id === cat || isNewsSrc) {
        status = String(s.status || '').toLowerCase();
        if (status === 'ok' || status === 'ready' || status === 'connected' || status === 'up') anyOk = true;
        else if (status === 'empty' || status === 'link-only') anyEmpty = true;
        else if (status && !found) found = status;
      }
    }
    if (anyOk) return 'ok';
    if (anyEmpty || found === 'ok') return found === 'ok' ? 'ok' : 'empty';
    return found;
  }

  // The sources the feed itself reports for one category (roads lists every road source it has).
  function sourcesFor(health, catId) {
    var rows = (health && health.sources) || [];
    return rows.filter(function (s) {
      if (!s || !s.name) return false;
      if (catId === 'news') return /news|flashalert|fire information/i.test(String(s.name) + ' ' + String(s.id || ''));
      return s.category === catId && String(s.status || '') !== 'link-only';
    }).map(function (s) {
      return s.name + (s.status ? ' (' + s.status + (s.count != null ? ', ' + s.count : '') + ')' : '');
    });
  }

  function emptyMessage(cat, status) {
    if (status === 'ok' || status === 'empty' || status === 'link-only') {
      return cat.id === 'weather' ? 'No active alerts' : 'No recent items';
    }
    return 'Source not connected yet';
  }

  function newsNote(health) {
    var n = health && health.notes && health.notes.news;
    if (n && String(n).trim()) return String(n).trim();
    return '';
  }

  function sourcesLine(el, health) {
    var box = el('div', 'cx-wn-sources');
    box.setAttribute('data-wn-sources', '1');
    var head = el('p', 'meta', 'Sources');
    box.appendChild(head);
    var list = el('ul', 'cx-wn-source-list');
    var seen = {};
    var rows = (health && health.sources) || [];
    rows.forEach(function (s) {
      if (!s || !s.name) return;
      var li = el('li');
      var label = s.name + (s.status ? ' · ' + s.status : '') + (s.count != null ? ' · ' + s.count : '');
      if (s.link && /^https?:\/\//i.test(String(s.link))) {
        var a = el('a', 'cx-wn-event-link', label);
        a.href = s.link;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        li.appendChild(a);
      } else {
        li.appendChild(document.createTextNode(label));
      }
      list.appendChild(li);
      var key = String(s.name || s.id || '').toLowerCase();
      seen[key] = true;
      if (key.indexOf('deschutes') >= 0) seen.deschutes = true;
    });
    if (!seen['deschutes alerts'] && !seen['deschutes-alerts'] && !seen[DESCHUTES_ALERTS.id] && !seen.deschutes) {
      var li = el('li');
      var a = el('a', 'cx-wn-event-link', DESCHUTES_ALERTS.name);
      a.href = DESCHUTES_ALERTS.link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.appendChild(a);
      li.appendChild(document.createTextNode(' · link only'));
      list.appendChild(li);
    }
    box.appendChild(list);
    var note = newsNote(health) || 'Local news outlets require permission.';
    var np = el('p', 'cx-wn-note', note);
    np.setAttribute('data-wn-news-note', '1');
    box.appendChild(np);
    return box;
  }

  function decorate(wrap, api) {
    var K = global.SAFE_CUSTOMER;
    var el = K && K.api && K.api.el;
    if (!wrap || !el || !api) return;
    if (!cache.loaded) {
      loadOnce().then(function () { if (api.redraw) api.redraw(); });
      return;
    }
    if (cache.error || !cache.health) return;
    var list = wrap.querySelector('.cx-wn-event-list');
    if (!list) return;
    list.replaceChildren();
    var filter = api.filter || 'all';
    var cats = api.cats || [];
    var show = filter === 'all' ? cats : cats.filter(function (c) { return c.id === filter; });
    if (!show.length) show = cats;
    show.forEach(function (cat) {
      var mine = (cache.items || []).filter(function (e) { return matchesCat(e, cat.id); });
      var packed = (api.packed || []).filter(function (e) { return matchesCat(e, cat.id); });
      if (!mine.length && packed.length) mine = packed;
      if (!mine.length) {
        var status = sourceStatus(cache.health, cat.id);
        var msg = emptyMessage(cat, status);
        list.appendChild(api.eventEmpty(cat, msg));
      } else {
        mine.forEach(function (ev) { list.appendChild(api.eventItem(ev)); });
      }
      var srcs = sourcesFor(cache.health, cat.id);
      if (srcs.length) {
        var line = el('p', 'cx-wn-cat-sources', 'Sources: ' + srcs.join(' · '));
        line.setAttribute('data-wn-cat-sources', cat.id);
        list.appendChild(line);
      }
    });
    var prev = wrap.querySelector('[data-wn-sources]');
    if (prev) prev.remove();
    wrap.appendChild(sourcesLine(el, cache.health));
  }

  global.SAFE_LOCAL_EVENTS = {decorate: decorate};
})(window);
