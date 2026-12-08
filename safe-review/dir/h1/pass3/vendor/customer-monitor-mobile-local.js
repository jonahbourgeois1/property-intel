/* Lane 3 Monitor: phone layout (Dec 8 2026). Only applies at 700 px wide and below.
   Desktop layout is untouched. Display only: no data, labels or content are changed. */
(function () {
  'use strict';
  var MQ = '(max-width: 700px)';
  function isMonitor() { return !!document.querySelector('script[src*="customer-monitor-hub-local.js"]'); }
  function css() {
    if (document.getElementById('cx-mob-css')) return;
    var s = document.createElement('style'); s.id = 'cx-mob-css';
    s.textContent = [
      /* the Menu toggle is hidden on desktop */
      '.cx-mob-toggle{display:none}',
      '@media ' + MQ + '{',
      /* page never scrolls sideways */
      'html,body{overflow-x:hidden!important}',
      /* top bar: title row, then the page tabs wrap onto their own rows */
      'header.top.cx-topbar{flex-wrap:wrap!important;row-gap:6px!important;padding:6px 10px 8px!important}',
      'header.top.cx-topbar>.cx-topbar-id{flex:1 1 100%!important;flex-wrap:wrap!important}',
      'header.top.cx-topbar>.cx-nav{flex:1 1 100%!important;width:100%!important;max-width:100%!important;margin-left:0!important;flex-wrap:wrap!important;gap:6px!important;overflow:visible!important}',
      'header.top.cx-topbar .cx-nav a.tg{min-height:44px!important;padding:8px 12px!important;font-size:14px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}',
      /* tap targets at least 44 px */
      '#app.cx-hub .zoom button,.cx .zoom button{width:44px!important;height:44px!important;line-height:42px!important;font-size:18px!important}',
      '#app.cx-hub .cx-hub-rail-btn{min-height:44px!important;font-size:14px!important;padding:6px 10px!important}',
      '#app.cx-hub .cx-hub-btn,#app.cx-hub .cx-hub-chip,#app.cx-hub .cx-hub-layer,#app.cx-hub .cx-hub-stat,#app.cx-hub .cx-hub-seg button,#app.cx-hub .cx-aerial button,.cx-mob-toggle{min-height:44px!important}',
      '#app.cx-hub .cx-hub-chip,#app.cx-hub .cx-hub-layer,#app.cx-hub .cx-hub-btn{padding-top:6px!important;padding-bottom:6px!important}',
      '#app.cx-hub .cx-hub-item,#app.cx-hub .cx-hub-urow,#app.cx-hub .cx-hub-stackrow,#app.cx-hub button.cx-hub-evrow{min-height:44px!important}',
      '#app.cx-hub .cx-hub-sev select{min-height:44px!important}',
      '#app.cx-hub .cx-chg-chip,#app.cx-hub .cx-chg-btn{min-height:44px!important}',
      '#app.cx-hub a.cx-ld-link{display:inline-flex!important;align-items:center!important;min-height:44px!important;min-width:44px!important;justify-content:center!important;padding:0 4px!important}',
      /* the sidebar (rail) is a collapsible menu behind the Menu button */
      '#app.cx-hub .cx-hub-rail{display:none!important}',
      '#app.cx-hub.cx-mob-menu .cx-hub-rail{display:flex!important;top:60px!important;left:8px!important;right:8px!important;width:auto!important;max-width:none!important;max-height:calc(100% - 72px)!important;z-index:45!important;background:rgba(10,14,20,.94)!important}',
      '.cx-mob-toggle{position:absolute;z-index:46;top:8px;left:8px;align-items:center;gap:8px;min-width:44px;padding:6px 14px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(10,14,20,.82);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#f0f2f5;font:600 14px/1 "DM Sans","Helvetica Neue",Arial,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.4)}',
      '#app.cx-hub .cx-mob-toggle{display:inline-flex}',
      '.cx-mob-toggle .hb{font-size:18px;line-height:1}',
      '.cx-mob-toggle[aria-expanded="true"]{border-color:rgba(201,169,110,.8);background:rgba(201,169,110,.2);color:#f1e3c4}',
      '.cx-mob-toggle:focus-visible{outline:2px solid #C9A96E;outline-offset:2px}',
      /* status chips sit under the Menu button */
      '#app.cx-hub .cx-hub-status{top:60px!important;left:8px!important;right:8px!important}',
      /* panels stack: full width along the bottom, map stays visible above */
      '#app.cx-hub .cx-hub-feed,#app.cx-hub .cx-hub-changes{left:8px!important;right:8px!important;width:auto!important;max-width:none!important;top:auto!important;bottom:8px!important;height:46%!important;max-height:46%!important}',
      '#app.cx-hub .cx-hub-feed.collapsed{height:auto!important}',
      '#app.cx-hub .cx-hub-community,#app.cx-hub.cx-hub-on-activity .cx-hub-community,#app.cx-hub.cx-hub-dopen .cx-hub-community{left:8px!important;right:8px!important;width:auto!important;max-width:none!important;top:auto!important;bottom:8px!important;height:58%!important}',
      '#app.cx-hub .cx-hub-tray{left:8px!important;right:8px!important;width:auto!important;max-width:none!important;top:auto!important;bottom:8px!important;height:52%!important;max-height:52%!important}',
      '#app.cx-hub .cx-hub-drawer,#app.cx-hub .cx-hub-drawer.dash{left:8px!important;right:8px!important;width:auto!important;max-width:none!important;top:auto!important;bottom:8px!important;height:58%!important}',
      '#app.cx-hub .cx-hub-note{left:8px!important;right:8px!important;max-width:none!important}',
      /* layer chips under the Menu button, clear of the zoom column */
      '#app.cx-hub .cx-hub-layers,#app.cx-hub.cx-hub-feedmin .cx-hub-layers{top:60px!important;left:8px!important;right:60px!important;max-width:none!important}',
      /* camera strip: bottom, full width */
      '#app.cx-hub .cx-hub-strip{left:8px!important;right:8px!important;bottom:8px!important}',
      '#app.cx-hub .cx-hub-strip-bar{flex-wrap:wrap!important}',
      /* stacked-pin list: full width */
      '#app.cx-hub .cx-hub-stacklist{left:8px!important;right:8px!important;width:auto!important;max-width:none!important}',
      '}'
    ].join('\n');
    document.head.appendChild(s);
  }
  var mq = window.matchMedia(MQ);
  var SHEETS = '.cx-hub-feed,.cx-hub-changes,.cx-hub-community,.cx-hub-tray,.cx-hub-drawer,.cx-hub-strip';
  function visible(e) {
    if (!e || e.hidden) return false;
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function ensureToggle(st) {
    var t = st.querySelector(':scope > .cx-mob-toggle');
    if (t) return t;
    t = document.createElement('button');
    t.type = 'button';
    t.className = 'cx-mob-toggle';
    t.setAttribute('aria-expanded', 'false');
    t.setAttribute('aria-label', 'Menu: panels and layers');
    var ic = document.createElement('span'); ic.className = 'hb'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = '\u2630';
    var tx = document.createElement('span'); tx.textContent = 'Menu';
    t.appendChild(ic); t.appendChild(tx);
    t.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setMenu(!document.getElementById('app').classList.contains('cx-mob-menu'));
    });
    st.appendChild(t);
    return t;
  }
  function setMenu(open) {
    var a = document.getElementById('app'); if (!a) return;
    a.classList.toggle('cx-mob-menu', !!open && mq.matches);
    var t = document.querySelector('.cx-mob-toggle');
    if (t) t.setAttribute('aria-expanded', String(a.classList.contains('cx-mob-menu')));
  }
  function sync() {
    var a = document.getElementById('app'), st = document.getElementById('stage');
    if (!a || !st || !st.querySelector('.cx-hub-rail')) return;
    ensureToggle(st);
    if (!mq.matches && a.classList.contains('cx-mob-menu')) setMenu(false);
    var sheet = false;
    if (mq.matches) {
      Array.prototype.forEach.call(st.querySelectorAll(SHEETS), function (e) { if (visible(e)) sheet = true; });
    }
    a.classList.toggle('cx-mob-sheet', sheet);
  }
  function wire(st) {
    if (st.getAttribute('data-cx-mob') === '1') return;
    st.setAttribute('data-cx-mob', '1');
    st.addEventListener('click', function (ev) {
      if (!mq.matches) return;
      var t = ev.target;
      if (t && t.closest && t.closest('.cx-hub-rail-btn')) setTimeout(function () { setMenu(false); sync(); }, 0);
    }, true);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') setMenu(false); });
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { sync(); });
      mo.observe(st, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
      mo.observe(document.getElementById('app'), { attributes: true, attributeFilter: ['class'] });
    }
    if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync);
  }
  var tries = 0;
  function boot() {
    if (!isMonitor()) return;
    css();
    var st = document.getElementById('stage');
    if (st && st.querySelector('.cx-hub-rail')) { wire(st); sync(); return; }
    if (++tries < 600) setTimeout(boot, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
