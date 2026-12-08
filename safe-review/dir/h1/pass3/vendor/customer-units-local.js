/* Local-viewer only: US units at runtime (Jonah Dec 8 07:27: "why are you still using the metric system?").
   Rewrites displayed metric text to US units on the customer pages, in this browser only. Stored data,
   the report and the local events feed are not changed.
   - The community distance bands come from the local events feed, which sends only a band id per item
     (no distance). So the band labels are converted on the same edges the feed uses:
       Under 1 km -> Under 0.6 mi, 1-5 km -> 0.6-3.1 mi, 5-25 km -> 3.1-15.5 mi, Over 25 km -> Over 15.5 mi.
     The counts stay the feed's counts for those same edges.
   - Coverage lines from the feed: "within 3 km" -> "within 1.9 mi", "within 25 km" -> "within 15.5 mi".
   - Vegetation class heights in region tooltips: 0.5 m -> 1.6 ft, 2 m -> 6.6 ft.
   - Any other number followed by km / m / sq m / hectares / degrees C / km/h is converted the same way. */
(function (global) {
  'use strict';
  var KM_MI = 0.621371, M_FT = 3.28084, M2_FT2 = 10.7639, HA_AC = 2.47105;
  function num(x) {
    var v = parseFloat(String(x).replace(/,/g, ''));
    if (!isFinite(v)) return String(x);
    var r = Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
    return String(r);
  }
  function fToC(x) { return x; }
  var N = '(\\d[\\d,]*(?:\\.\\d+)?)';
  var RULES = [
    // ranges: 1-5 km, 0.5m-2m, 3 to 10 m
    [new RegExp('(^|[^\\w.])' + N + '\\s?(km)?\\s?([\\u2013-]|to)\\s?' + N + '\\s?km\\b', 'g'), function (m, pre, a, u, sep, b) { return pre + num(parseFloat(a.replace(/,/g, '')) * KM_MI) + (sep === 'to' ? ' to ' : '\u2013') + num(parseFloat(b.replace(/,/g, '')) * KM_MI) + ' mi'; }],
    [new RegExp('(^|[^\\w.\\u2013-])' + N + '\\s?m?\\s?([\\u2013-]|to)\\s?' + N + '\\s?m\\b(?![\\w\\u00b2/])', 'g'), function (m, pre, a, sep, b) { return pre + num(parseFloat(a.replace(/,/g, '')) * M_FT) + (sep === 'to' ? ' to ' : '\u2013') + num(parseFloat(b.replace(/,/g, '')) * M_FT) + ' ft'; }],
    [new RegExp(N + '\\s?km/h\\b', 'g'), function (m, a) { return num(parseFloat(a.replace(/,/g, '')) * KM_MI) + ' mph'; }],
    [new RegExp(N + '\\s?(?:m\\u00b2|sq\\.? ?m|m2)(?![\\w])', 'g'), function (m, a) { return num(parseFloat(a.replace(/,/g, '')) * M2_FT2) + ' sq ft'; }],
    [new RegExp(N + '\\s?(?:hectares?|ha)\\b', 'g'), function (m, a) { return num(parseFloat(a.replace(/,/g, '')) * HA_AC) + ' acres'; }],
    [new RegExp(N + '\\s?\\u00b0\\s?C\\b', 'g'), function (m, a) { return num(parseFloat(a.replace(/,/g, '')) * 9 / 5 + 32) + ' \u00b0F'; }],
    [new RegExp(N + '\\s?km\\b', 'g'), function (m, a) { return num(parseFloat(a.replace(/,/g, '')) * KM_MI) + ' mi'; }],
    // metres: "30 m", ">2m"; not "0.5mi" already converted, not tokens like "gen6m"
    [new RegExp('(^|[^\\w.])' + N + '\\s?m\\b(?![\\w\\u00b2/])', 'g'), function (m, pre, a) { return pre + num(parseFloat(a.replace(/,/g, '')) * M_FT) + ' ft'; }]
  ];
  function convert(s) {
    if (!s || !/\d/.test(s) || !/(km|\bm\b|m\b|m\u00b2|hectare|\bha\b|\u00b0\s?C)/.test(s)) return s;
    var out = s;
    RULES.forEach(function (r) { out = out.replace(r[0], r[1]); });
    return out;
  }
  var SKIP = {SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, NOSCRIPT: 1};
  function fixText(node) {
    var p = node.parentNode;
    if (!p || SKIP[p.nodeName] || (p.isContentEditable)) return;
    var v = node.nodeValue, c = convert(v);
    if (c !== v) node.nodeValue = c;
  }
  function fixAttrs(elm) {
    ['title', 'aria-label', 'placeholder', 'alt'].forEach(function (a) {
      if (!elm.hasAttribute || !elm.hasAttribute(a)) return;
      var v = elm.getAttribute(a), c = convert(v);
      if (c !== v) elm.setAttribute(a, c);
    });
    if (elm.nodeName === 'title' && elm.childNodes.length === 1 && elm.firstChild.nodeType === 3) fixText(elm.firstChild);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11 && root.nodeType !== 9) return;
    if (root.nodeType === 1) {
      if (SKIP[root.nodeName]) return;
      fixAttrs(root);
    }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) { return n.nodeType === 1 && SKIP[n.nodeName] ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; }
    });
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
  }
  var queued = [];
  var timer = 0;
  function flush() {
    timer = 0;
    var list = queued; queued = [];
    list.forEach(function (n) { try { walk(n); } catch (e) { /* ignore */ } });
  }
  function start() {
    walk(document.body);
    if (!global.MutationObserver) return;
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'characterData') queued.push(m.target);
        else if (m.type === 'attributes') queued.push(m.target);
        else Array.prototype.forEach.call(m.addedNodes, function (n) { queued.push(n); });
      });
      if (!timer && queued.length) timer = setTimeout(flush, 40);
    }).observe(document.documentElement, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder', 'alt']});
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  global.SAFE_UNITS_CONVERT = convert;
})(window);
