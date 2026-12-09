/* Local-viewer only: one shared, compact top bar for every customer page (mockup, Jonah Dec 4 13:13).
   Property name and page title on the left; the nav buttons (Home, Assess, Monitor, Respond,
   My Property and SAFE Upgrades) on the same row, on the right. Same height, styling and
   active state on every page. Page-level sub-navs stay inside the page. Nothing is fetched.
   The bar starts with the Vyanet wordmark, which links to Home. It is the wordmark from the top bar of
   vyanet.com in white, embedded so the page loads nothing from another site. */
(function (global) {
  'use strict';
  var VYANET_WORDMARK = 'data:image/png;base64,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';
  function css() {
    if (document.getElementById('cx-topbar-css')) return;
    var s = document.createElement('style'); s.id = 'cx-topbar-css';
    s.textContent = [
      'header.top.cx-topbar{width:100%!important;max-width:none!important;margin:0!important;padding:4px 16px!important;min-height:48px;box-sizing:border-box;display:flex!important;flex-wrap:wrap!important;align-items:center!important;justify-content:space-between!important;gap:4px 16px!important;border-bottom:1px solid rgba(201,169,110,.22)}',
      /* The title block grows to fill the row. The meta line takes only what is left over, so it never pushes the menu to a second row. */
      'header.top.cx-topbar>.cx-topbar-id{display:flex!important;flex-direction:row!important;align-items:baseline!important;gap:12px!important;min-width:0;flex:1 1 auto}',
      'header.top.cx-topbar .eyebrow{font-size:11px!important;letter-spacing:.22em!important;white-space:nowrap;flex:none}',
      'header.top.cx-topbar h1{font-size:24px!important;line-height:1.1!important;margin:0!important;white-space:nowrap;flex:none}',
      'header.top.cx-topbar .meta{font-size:11.5px!important;line-height:1.3!important;margin:0!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1 1 0;width:0;opacity:.85}',
      'header.top.cx-topbar>.cx-nav{flex:none!important;flex-basis:auto!important;margin-left:auto!important;display:flex!important;flex-wrap:nowrap!important;align-items:center!important;gap:6px!important}',
      'header.top.cx-topbar .cx-nav a.tg{min-height:30px;padding:6px 10px;font-size:13px;border-radius:7px}',
      'header.top.cx-topbar .cx-nav a.tg.on,header.top.cx-topbar .cx-nav a.tg.solo{background:rgba(201,169,110,.18)!important;border-color:rgba(201,169,110,.7)!important;color:#f1e3c4!important;opacity:1!important}',
      'header.top .cx-level, .cx-level{display:none!important}',
      'header.top.cx-topbar .cx-brand{flex:none;align-self:center;display:inline-flex;align-items:center;padding-right:14px;border-right:1px solid rgba(201,169,110,.3);line-height:0}',
      'header.top.cx-topbar .cx-brand img{display:block;height:16px;width:auto}',
      'header.top.cx-topbar .cx-brand:focus-visible{outline:2px solid #C9A96E;outline-offset:4px}',
      '.cx-active-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0;font:14px/1.4 var(--sans)}',
      '.cx-active-badge{display:inline-flex;align-items:center;min-height:24px;padding:2px 9px;border:1px solid #7dba8a;border-radius:999px;color:#d7f0dc;background:rgba(91,154,107,.18);font:600 11px/1.2 var(--sans);white-space:nowrap}',
      'a.cx-see-upgrades{display:inline-block;margin-top:8px;color:var(--gold);font:600 13px/1.3 var(--sans);text-decoration:none}',
      'a.cx-see-upgrades:hover{text-decoration:underline}',
      /* Q&A button: "Q&A · Sample" on one line; on a phone the tag sits under the name so the button stays clear of the View intel pill */
      '.cx-fab .cx-fab-label{display:inline-flex;align-items:baseline;gap:6px}',
      '.cx-fab .cx-fab-s:before{content:"\\00b7";margin-right:6px}',
      '@media (max-width:900px){.cx-fab{padding:0 14px!important}.cx-fab .cx-fab-label{flex-direction:column;align-items:flex-start;gap:3px}.cx-fab .cx-fab-s{font-size:9px;letter-spacing:.14em;opacity:.85}.cx-fab .cx-fab-s:before{content:none}}',
      '@media (max-width:900px){header.top.cx-topbar{flex-wrap:wrap!important;padding:6px 12px!important}header.top.cx-topbar .meta{display:none}}',
      /* Phone: the same top bar on every page as on Monitor. The title takes its own row and the page links wrap, so none sits off-screen. */
      '@media (max-width:700px){header.top.cx-topbar{row-gap:6px!important;padding:6px 10px 8px!important}' +
        'header.top.cx-topbar>.cx-topbar-id{flex:1 1 100%!important;flex-wrap:wrap!important}' +
        'header.top.cx-topbar>.cx-nav{flex:1 1 100%!important;width:100%!important;max-width:100%!important;margin-left:0!important;flex-wrap:wrap!important;overflow:visible!important}' +
        'header.top.cx-topbar .cx-nav a.tg{min-height:44px!important;padding:8px 12px!important;font-size:14px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function homeHref() {
    var K = global.SAFE_CUSTOMER;
    if (K && K.href) return K.href('index.html');
    var a = document.querySelector('header.top .cx-nav a[data-amr]');
    return 'index.html' + ((a && a.search) ? a.search : '');
  }
  // The Vyanet wordmark, first in the bar, before the property name and page title.
  function addBrand(id) {
    if (!id) return;
    var a = id.querySelector(':scope > a.cx-brand');
    if (!a) {
      a = document.createElement('a');
      a.className = 'cx-brand';
      a.setAttribute('aria-label', 'Vyanet. Go to Home');
      var img = document.createElement('img');
      img.src = VYANET_WORDMARK; img.alt = 'Vyanet'; img.width = 268; img.height = 25;
      a.appendChild(img);
      id.insertBefore(a, id.firstChild);
    }
    var href = homeHref();
    if (a.getAttribute('href') !== href) a.setAttribute('href', href);
  }
  function upgradesHref() {
    var K = global.SAFE_CUSTOMER;
    if (K && K.href) return K.href('customer-upgrades.html');
    var a = document.querySelector('header.top .cx-nav a[data-amr]');
    var q = (a && a.search) ? a.search : '';
    return 'customer-upgrades.html' + q;
  }

  var REPLACEMENTS = [
    ['SAFE at Level 1: Assess, then Monitor, then Respond, then My Property.', 'SAFE: Assess, then Monitor, then Respond, then My Property.'],
    ['Level 1 · owner view · Assess, Monitor and Respond', 'Owner view · Assess, Monitor and Respond'],
    ['Virtual Patrol would check the cameras on a schedule and report what changed. The level it belongs to is not decided yet.', 'Virtual Patrol would check the cameras on a schedule and report what changed.'],
    ['Level 1 logs five assets; the Assets takeaways come from what the five show together, so each one lists every takeaway that names its regions.', 'This assessment logs five assets; the Assets takeaways come from what the five show together, so each one lists every takeaway that names its regions.'],
    ['Level 1 logs five assets. The takeaways below come from what the five show together, not one per asset.', 'This assessment logs five assets. The takeaways below come from what the five show together, not one per asset.'],
    ['so the Level 1 asset picture carries these known gaps.', 'so the asset picture carries these known gaps.'],
    ['Open items bound the Level 1 picture', 'Open items bound the asset picture'],
    ['Level 1 holds up to ', 'This property holds up to ']
  ];

  function rewriteText(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var s = node.nodeValue;
      if (!s || !/Level|level/.test(s)) return;
      if (/multi-level/i.test(s) && !/\bLevel\s*[123]\b/.test(s) && !/Above Level/i.test(s)) return;
      var next = s;
      REPLACEMENTS.forEach(function (pair) {
        if (next.indexOf(pair[0]) >= 0) next = next.split(pair[0]).join(pair[1]);
      });
      if (next !== s) node.nodeValue = next;
    });
    root.querySelectorAll('[title],[aria-label]').forEach(function (n) {
      ['title', 'aria-label'].forEach(function (attr) {
        var v = n.getAttribute(attr);
        if (!v || !/Level|level/.test(v)) return;
        var next = v;
        REPLACEMENTS.forEach(function (pair) {
          if (next.indexOf(pair[0]) >= 0) next = next.split(pair[0]).join(pair[1]);
        });
        next = next.replace(/\bSAFE Level 1:[^.]*\.\s*/g, '');
        if (next !== v) n.setAttribute(attr, next);
      });
    });
  }

  function dropLevelRows() {
    document.querySelectorAll('dl dt').forEach(function (dt) {
      if ((dt.textContent || '').trim() !== 'Level') return;
      var dd = dt.nextElementSibling;
      if (dd && dd.tagName === 'DD') dd.parentNode.removeChild(dd);
      dt.parentNode.removeChild(dt);
    });
  }

  function upgradesLink() {
    var a = document.createElement('a');
    a.className = 'cx-see-upgrades';
    a.textContent = 'See upgrades';
    a.href = upgradesHref();
    return a;
  }

  function badge() {
    var b = document.createElement('span');
    b.className = 'cx-active-badge';
    b.textContent = '✓ Active on your property';
    return b;
  }

  // Device counts come from the report's roster. Null until the report is open.
  function rosterCounts() {
    var K = global.SAFE_CUSTOMER;
    try {
      if (!K || !K.cameras || !K.alarmDevices) return null;
      return {cameras: K.cameras().length, alarm: K.alarmDevices().length};
    } catch (e) { return null; }
  }

  function replaceLevelCard() {
    document.querySelectorAll('section.cx-level-card').forEach(function (box) {
      if (box.getAttribute('data-nolevel') === '1') return;
      var n = rosterCounts();
      if (!n) return; // try again on the next sweep, once the roster can be read
      box.setAttribute('data-nolevel', '1');
      while (box.firstChild) box.removeChild(box.firstChild);
      var h = document.createElement('h3');
      h.textContent = 'On this property';
      box.appendChild(h);
      var p = document.createElement('p');
      p.className = 'meta';
      p.textContent = 'Your SAFE assessment covers aerial imagery, property layers, the 3D model, property records and the report. Community updates and live camera video are a Sample.';
      box.appendChild(p);
      var rows = [];
      if (n.cameras) rows.push([n.cameras + (n.cameras === 1 ? ' camera' : ' cameras') + ' on record', true]);
      else rows.push(['No cameras are on record for this property.', false]);
      if (n.alarm) rows.push(['Alarm devices and zones', true]);
      rows.forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'cx-active-row';
        var name = document.createElement('span');
        name.textContent = row[0];
        line.appendChild(name);
        if (row[1]) line.appendChild(badge());
        box.appendChild(line);
      });
      var link = upgradesLink();
      box.appendChild(link);
    });
  }

  function patrolLink() {
    document.querySelectorAll('.cx-mock-banner.cx-above, p.cx-mock-banner').forEach(function (p) {
      if (p.getAttribute('data-nolevel-patrol') === '1') return;
      if (!/Coming soon/.test(p.textContent || '')) return;
      if (p.querySelector('a.cx-see-upgrades')) { p.setAttribute('data-nolevel-patrol', '1'); return; }
      p.setAttribute('data-nolevel-patrol', '1');
      p.appendChild(document.createTextNode(' '));
      p.appendChild(upgradesLink());
    });
  }

  function sweep() {
    document.querySelectorAll('.cx-level').forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    replaceLevelCard();
    dropLevelRows();
    rewriteText(document.body);
    patrolLink();
  }

  function isUpgradesPage() {
    return /customer-upgrades\.html$/.test((location.pathname || '').split('?')[0]);
  }
  function addUpgradesNav(nav) {
    if (!nav) return;
    var here = isUpgradesPage();
    var link = nav.querySelector('a[data-amr="upgrades"]');
    if (!link) {
      link = document.createElement('a');
      link.className = 'tg cx-top';
      link.setAttribute('data-amr', 'upgrades');
      link.textContent = 'SAFE Upgrades';
      var before = nav.querySelector('.cx-level, .cx-opts');
      if (before) nav.insertBefore(link, before);
      else nav.appendChild(link);
    }
    link.href = upgradesHref();
    link.classList.toggle('on', here);
    link.classList.toggle('solo', here);
    if (here) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
    nav.querySelectorAll('.cx-level').forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    if (here) {
      var opts = nav.querySelector('.cx-opts');
      if (opts) opts.hidden = true;
    }
    nav.setAttribute('aria-label', 'Home, Assess, Monitor, Respond, My Property and SAFE Upgrades');
  }
  function isReviewPage() {
    // Lane 3 canvas and Lane 2 takeaways: no customer top bar; only the level-wording sweep runs.
    return /\/canvas\.html$/.test((location.pathname || '').split('?')[0]) ||
      /\/pass2\/(index\.html)?$/.test((location.pathname || '').split('?')[0]);
  }
  function apply() {
    if (isReviewPage()) return false;
    var top = document.querySelector('header.top');
    if (!top) return false;
    var nav = top.querySelector(':scope > .cx-nav');
    css();
    top.classList.add('cx-topbar');
    var id = top.querySelector(':scope > div');
    if (id) id.classList.add('cx-topbar-id');
    addBrand(id);
    if (nav && top.lastElementChild !== nav) top.appendChild(nav);
    addUpgradesNav(nav);
    sweep();
    return true;
  }
  var tries = 0;
  (function wait() {
    if (apply()) return;
    sweep(); // review pages (Lane 3 canvas, Lane 2 takeaways) have no customer top bar
    if (tries++ < 200) setTimeout(wait, 150);
  })();
  // The kit builds the nav after unlock; re-apply if the header is rebuilt.
  if (global.MutationObserver) {
    new MutationObserver(function () {
      var top = isReviewPage() ? null : document.querySelector('header.top');
      if (top) {
        if (!top.classList.contains('cx-topbar')) apply();
        else { addUpgradesNav(top.querySelector(':scope > .cx-nav')); addBrand(top.querySelector(':scope > .cx-topbar-id')); }
      }
      sweep();
    }).observe(document.documentElement, {childList: true, subtree: true});
  }
})(window);
