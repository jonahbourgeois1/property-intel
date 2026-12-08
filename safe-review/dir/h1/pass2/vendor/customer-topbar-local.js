/* Local-viewer only: one shared, compact top bar for every customer page (mockup, Jonah Dec 4 13:13).
   Property name and page title on the left; the nav buttons (Home, Assess, Monitor, Respond,
   My Property and SAFE Upgrades) on the same row, on the right. Same height, styling and
   active state on every page. Page-level sub-navs stay inside the page. Nothing is fetched. */
(function (global) {
  'use strict';
  function css() {
    if (document.getElementById('cx-topbar-css')) return;
    var s = document.createElement('style'); s.id = 'cx-topbar-css';
    s.textContent = [
      'header.top.cx-topbar{width:100%!important;max-width:none!important;margin:0!important;padding:4px 16px!important;min-height:48px;box-sizing:border-box;display:flex!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:space-between!important;gap:16px!important;border-bottom:1px solid rgba(201,169,110,.22)}',
      'header.top.cx-topbar>.cx-topbar-id{display:flex!important;flex-direction:row!important;align-items:baseline!important;gap:12px!important;min-width:0;flex:0 1 auto}',
      'header.top.cx-topbar .eyebrow{font-size:11px!important;letter-spacing:.22em!important;white-space:nowrap;flex:none}',
      'header.top.cx-topbar h1{font-size:24px!important;line-height:1.1!important;margin:0!important;white-space:nowrap;flex:none}',
      'header.top.cx-topbar .meta{font-size:11.5px!important;line-height:1.3!important;margin:0!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;opacity:.85}',
      'header.top.cx-topbar>.cx-nav{flex:none!important;flex-basis:auto!important;margin-left:auto!important;display:flex!important;flex-wrap:nowrap!important;align-items:center!important;gap:6px!important}',
      'header.top.cx-topbar .cx-nav a.tg{min-height:30px;padding:6px 10px;font-size:13px;border-radius:7px}',
      'header.top.cx-topbar .cx-nav a.tg.on,header.top.cx-topbar .cx-nav a.tg.solo{background:rgba(201,169,110,.18)!important;border-color:rgba(201,169,110,.7)!important;color:#f1e3c4!important;opacity:1!important}',
      'header.top .cx-level, .cx-level{display:none!important}',
      '.cx-active-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0;font:14px/1.4 var(--sans)}',
      '.cx-active-badge{display:inline-flex;align-items:center;min-height:24px;padding:2px 9px;border:1px solid #7dba8a;border-radius:999px;color:#d7f0dc;background:rgba(91,154,107,.18);font:600 11px/1.2 var(--sans);white-space:nowrap}',
      'a.cx-see-upgrades{display:inline-block;margin-top:8px;color:var(--gold);font:600 13px/1.3 var(--sans);text-decoration:none}',
      'a.cx-see-upgrades:hover{text-decoration:underline}',
      '@media (max-width:900px){header.top.cx-topbar{flex-wrap:wrap!important;padding:6px 12px!important}header.top.cx-topbar .meta{display:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function upgradesHref() {
    var K = global.SAFE_CUSTOMER;
    if (K && K.href) return K.href('customer-upgrades.html');
    var a = document.querySelector('header.top .cx-nav a[data-amr]');
    var q = (a && a.search) ? a.search : '';
    return 'customer-upgrades.html' + q;
  }

  var REPLACEMENTS = [
    ['Changes (mockup) and Patrol (Above Level 1 · preview)', 'Changes (mockup) and Patrol (Coming soon)'],
    ['SAFE at Level 1: Assess, then Monitor, then Respond, then My Property.', 'SAFE: Assess, then Monitor, then Respond, then My Property.'],
    ['Level 1: aerial image and public records. Items marked mockup or preview are not connected.', 'Aerial image and public records. Items marked mockup or preview are not connected.'],
    ['Level 1 · owner view · Assess, Monitor and Respond', 'Owner view · Assess, Monitor and Respond'],
    ['Above Level 1 · preview mockup. Virtual Patrol is not part of this report and is not connected.', 'Coming soon. Virtual Patrol is not connected.'],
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

  function replaceLevelCard() {
    document.querySelectorAll('section.cx-level-card').forEach(function (box) {
      if (box.getAttribute('data-nolevel') === '1') return;
      box.setAttribute('data-nolevel', '1');
      while (box.firstChild) box.removeChild(box.firstChild);
      var h = document.createElement('h3');
      h.textContent = 'On this property';
      box.appendChild(h);
      var p = document.createElement('p');
      p.className = 'meta';
      p.textContent = 'Your SAFE assessment covers aerial imagery, property layers, the 3D model, property records, community updates and the report.';
      box.appendChild(p);
      [
        ['12 cameras, with the live feed', 'Cameras'],
        ['Alarm devices and zones', 'Alarm devices']
      ].forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'cx-active-row';
        var name = document.createElement('span');
        name.textContent = row[0];
        line.appendChild(name);
        line.appendChild(badge());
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
        else addUpgradesNav(top.querySelector(':scope > .cx-nav'));
      }
      sweep();
    }).observe(document.documentElement, {childList: true, subtree: true});
  }
})(window);
