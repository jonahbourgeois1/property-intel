/* Local-viewer only: Monitor hub, one map-centered layout (mockup, Jonah Dec 4 13:12).
   Replaces the ten Monitor sub-tabs (Map, Today, Devices, Camera feeds, Event logs, Unplaced devices,
   Community, Changes, Patrol, Incidents) with:
     1. a status bar across the top (devices on the map, incidents in the log, new community items in 24 h, last updated);
     2. the 2D map stage in the centre with layer toggles (changes);
     3. a unified activity feed on the left (Property, Neighborhood, Changes chips + severity filter);
     4. a context drawer on the right (camera live view, device status and history, incident detail, change empty state);
     5. a camera strip along the bottom (one /mux connection to the loopback relay on 127.0.0.1:8766, expand);
     6. an "Unplaced devices" tray from a badge on the devices layer (never places or invents a pin).
   Every item comes from the event log packed in the report, the loopback events feed (127.0.0.1:8767), the
   device roster or the loopback relay. Nothing is made up. Community items show a rough distance band only.
   Jonah 9:32 Dec 7: the default view is the 2D aerial, the shared top bar and the zoom controls only.
   Status, Activity, the camera strip, Changes and the unplaced
   tray stay hidden until turned on from a compact button rail. Q&A stays in the
   bottom right of the map, the same corner button as Assess. Open state is kept for the session.
   Jonah 9:43 Dec 7: Run patrol, auto-cycling and Patrol details were removed.
   Jonah 9:44 Dec 7: Community bands (map rings and the rail button) are removed. A Community rail button
   opens the full Community dashboard as a floating panel.
   Jonah 10:05 Dec 7: Patrol route is removed. When the camera strip is expanded to the full grid, the
   top-right menu (the button rail and the zoom controls) hides; a Menu handle brings it back.
   Jonah 10:13 Dec 7: Wheel, touch and pointer events over floating panels are not passed to the map,
   and each panel list is a real scroll area.
   Jonah 10:16 Dec 7: Expanding cameras hides the rail and zoom; collapsing shows them again. No Menu handle.
  Jonah 15:24 Dec 7: only one item open at once. Opening a rail panel closes every other panel and the
  details drawer (a drawer opened from inside a panel keeps only that panel). Changes opens its drawer.
   Live tiles use /mux with an explicit camera list whenever Cameras is on (and on Expand).
   Dec 8 (honest build, Jonah): Status keeps device counts and relay status only. Incidents and the event log are a
   plain list (date, time, event, location). The Devices panel lists every device and zone (on the map or not; map
   positions are approximate) and a property with no devices says so and links to SAFE Upgrades. Events are tied to
   devices by device id only, through an encrypted map built from the saved activity log (d/event-devices.bin);
   two bridges from that log are listed as devices with no recorded location and never get a pin. */
(function (global) {
  'use strict';
  var K = global.SAFE_CUSTOMER;
  if (!K) return;
  var path = (global.location.pathname || '').toLowerCase();
  if (!/customer-monitor\.html$/.test(path)) return;

  var RELAY = 'http://127.0.0.1:8766';
  var FEED = 'http://127.0.0.1:8767';
  var LOCAL_VIEWER = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(global.location.hostname);
  var SVGNS = 'http://www.w3.org/2000/svg';
  var INCIDENT_TYPES = /verification|signal|alarm|intrusion|panic|fire|sensor/i;
  var BAND_LABEL = {lt05: 'Under 0.5 mi', '05to3': '0.5–3 mi', '3to15': '3–15 mi', gt15: 'Over 15 mi', none: 'Area-wide (no point location)'};
  var CAT_LABEL = {police: 'Police', wildfire: 'Wildfire', roads: 'Roads', weather: 'Weather', alerts: 'Alerts'};
  var WATCH = ['Vegetation growth', 'New construction', 'Roof', 'Access and the driveway'];
  var S = {
    chip: {property: true, neighborhood: true, changes: true},
    sev: 'all',
    only24: false,
    base: {},
    drawer: null,
    statusOpen: {health: false, incidents: false, nb24: false},
    tray: false,
    trayView: 'all',
    stripOpen: false,
    ui: {activity: false, cameras: false, status: false, community: false, layers: false, changes: false, unplaced: false}
  };
  var UI_KEYS = ['activity', 'cameras', 'status', 'community', 'layers', 'changes', 'unplaced'];
  var UI_LABEL = {
    activity: ['Activity', 'Activity feed'],
    cameras: ['Cameras', 'Camera strip (Sample: live video needs the relay on this PC)'],
    status: ['Status', 'Status counts'],
    community: ['Community', 'Community dashboard (Sample: needs the events feed on this PC)'],
    layers: ['Layers', 'Property layers from the aerial imagery'],
    changes: ['Changes', 'Changes overlay'],
    unplaced: ['Devices', 'Devices list']
  };
  var UI_ICON = {activity: '\u2630', cameras: '\u25A3', status: '\u24D8', community: '\u25A6', layers: '\u25A4', changes: '\u25D1', unplaced: '\u25C7'};
  var feed = {data: null, failed: !LOCAL_VIEWER};
  var relay = {ok: false, probed: !LOCAL_VIEWER, available: {}};
  var ui = {};
  var built = false;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function svgEl(tag, attrs) { var n = document.createElementNS(SVGNS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); return n; }
  function app() { return document.getElementById('app'); }
  function stage() { return document.getElementById('stage'); }
  function hash() { return decodeURIComponent((global.location.hash || '').slice(1)).toLowerCase(); }
  function view() { return (K.api && K.api.view && K.api.view()) || {}; }
  function events() { var v = view(); return Array.isArray(v.events) ? v.events : []; }
  // Recorded "Live Video" events are labelled "Video event" (Jonah 2:02 PM Dec 8). Display only; the stored type is unchanged.
  function evTypeLabel(t) { return /^live video$/i.test(String(t || '').trim()) ? 'Video event' : t; }
  function stamp(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '') : d.toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago'}) + ' CT';
  }
  function shortStamp(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '') : d.toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago'});
  }
  function plural(n, one, many) { return K.plural ? K.plural(n, one, many) : (n === 1 ? one : (many || one + 's')); }
  function lc(s) { return String(s || '').trim().toLowerCase(); }

  // ------------------------------------------------------------------ CSS
  function css() {
    if (document.getElementById('cx-hub-css')) return;
    var s = document.createElement('style'); s.id = 'cx-hub-css';
    var glass = 'background:rgba(10,14,20,.74);-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15);border:1px solid rgba(255,255,255,.14);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.45)';
    s.textContent = [
      '#app.cx-hub #cx-intel{display:none!important}',
      '#app.cx-hub .cx-ms-tabs{display:none!important}',
      '#app.cx-hub #stage{position:relative}',
      '#app.cx-hub .cx-hub-status,#app.cx-hub .cx-hub-feed,#app.cx-hub .cx-hub-strip,#app.cx-hub .cx-hub-layers{display:none!important}',
      '#app.cx-hub.cx-hub-on-status .cx-hub-status{display:flex!important}',
      '#app.cx-hub.cx-hub-on-layers .cx-hub-layers{display:flex!important}',
      '#app.cx-hub.cx-hub-on-activity .cx-hub-feed{display:flex!important}',
      '#app.cx-hub .cx-hub-changes{display:none!important}',
      '#app.cx-hub.cx-hub-on-changes .cx-hub-changes{display:flex!important}',
      '#app.cx-hub .cx-hub-community{display:none!important}',
      '#app.cx-hub.cx-hub-on-community .cx-hub-community{display:flex!important}',
      '#app.cx-hub.cx-hub-on-cameras .cx-hub-strip{display:flex!important}',
      'body:has(#app.cx-hub-on-cameras) > .cx-fab{display:none!important}',
      '@media (min-width:901px){body.cx-hub-page .cx-fab,body.cx-hub-page .cx-chat{right:16px!important;bottom:calc(var(--hub-strip,12px) + 16px)!important}}',
      '.cx-hub-rail{position:absolute;z-index:25;top:var(--hub-top,12px);right:56px;display:flex;flex-direction:column;gap:4px;width:220px;max-height:calc(100% - var(--hub-strip,12px) - 24px);overflow:auto;overscroll-behavior:contain;padding:6px;box-sizing:border-box;background:rgba(10,14,20,.74);-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15);border:1px solid rgba(255,255,255,.14);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.45)}',
      '#app.cx-hub.cx-hub-dopen .cx-hub-rail{right:calc(min(380px,32%) + 70px)}',
      '.cx-hub-rail-btn{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:6px;min-height:28px;padding:4px 8px;border:1px solid transparent;border-radius:7px;color:#c6cdd7;font:500 11.5px/1.2 "DM Sans",sans-serif;white-space:nowrap}',
      '.cx-hub-rail-btn:hover{background:rgba(255,255,255,.08);color:#f0f2f5}',
      '.cx-hub-rail-btn.on{background:rgba(201,169,110,.22);border-color:rgba(201,169,110,.75);color:#f1e3c4}',
      '.cx-hub-rail-btn:focus-visible{outline:2px solid #C9A96E;outline-offset:2px}',
      '.cx-hub-rail-btn .ic{width:16px;flex:none;text-align:center;font-size:13px;line-height:1}',
      '.cx-hub-rail-btn .ab{margin-left:2px}',
      '.cx-hub-rail-aerial{margin-top:2px;padding-top:6px;border-top:1px solid rgba(255,255,255,.1)}',
      '#app.cx-hub .cx-aerial{display:none!important}',
      '#app.cx-hub .cx-hub-rail .cx-aerial,#app.cx-hub.cx-hub-dopen .cx-hub-rail .cx-aerial{display:flex!important;position:static!important;right:auto!important;bottom:auto!important;flex-direction:row;flex-wrap:wrap;align-items:center;gap:4px;padding:2px 0 0;border:0;background:transparent;box-shadow:none;width:auto}',
      '.cx-hub-rail-btn .badge{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;margin-left:2px;border-radius:999px;background:#C9A96E;color:#14110b;font:700 10px/1 "DM Sans",sans-serif}',
      '.cx-hub-rail .cx-aerial .k{padding:0}',
      '.cx-hub-rail .cx-aerial .lbl{flex:1 1 100%;font-size:10px;line-height:1.3;white-space:normal;max-width:none;opacity:.85}',
      '#app.cx-mapstage.cx-hub.cx-hub-grid .zoom,#app.cx-hub.cx-hub-grid .cx-hub-rail{display:none!important}',
      '#app.cx-hub:not(.cx-hub-on-activity):not(.cx-hub-on-changes) .cx-hub-tray,#app.cx-hub:not(.cx-hub-on-activity):not(.cx-hub-on-changes) .cx-hub-note{left:12px}',
      '#app.cx-hub:not(.cx-hub-on-cameras){--hub-strip:12px}',
      '#app.cx-hub .legend{display:none!important}',
      '.cx-hub-status{position:absolute;z-index:22;top:10px;left:12px;right:290px;display:flex;flex-wrap:nowrap;overflow-x:auto;align-items:center;gap:6px}',
      
      '.cx-hub-stat{all:unset;box-sizing:border-box;flex:none;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:34px;padding:6px 12px;' + glass + ';color:#f0f2f5;font:500 12.5px/1.25 "DM Sans",sans-serif}',
      '.cx-hub-stat .n{font:600 17px/1 "DM Sans",sans-serif;color:#f1e3c4}',
      '.cx-hub-stat .k{color:#c6cdd7}',
      '.cx-hub-stat:hover{border-color:rgba(201,169,110,.6)}',
      '.cx-hub-stat.on{border-color:rgba(201,169,110,.8);background:rgba(201,169,110,.16)}',
      '.cx-hub-stat.plain{cursor:default}',
      '.cx-hub-feed{position:absolute;z-index:20;top:var(--hub-top,56px);left:12px;bottom:calc(var(--hub-strip,150px) + 12px);width:min(340px,30%);display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      '.cx-hub-feed.collapsed .cx-hub-feed-body,.cx-hub-feed.collapsed .cx-hub-filters{display:none}',
      /* Dec 8 09:03 (Jonah): the Changes tab opens on the left, same box, header and scroll as Activity */
      '.cx-hub-changes{position:absolute;z-index:20;top:var(--hub-top,56px);left:12px;bottom:calc(var(--hub-strip,150px) + 12px);width:min(340px,30%);flex-direction:column;overflow:hidden;' + glass + '}',
      '.cx-hub-changes-body{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:10px 14px 18px;color:#e6e1d6;font:400 13px/1.45 "DM Sans",sans-serif}',
      '.cx-hub-feed.collapsed{bottom:auto}',
      '.cx-hub-head{flex:none;display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(8,11,16,.5)}',
      '.cx-hub-head h2{font:600 15px/1.2 "DM Sans",sans-serif!important;margin:0 auto 0 0!important;color:#f0f2f5!important;letter-spacing:0!important}',
      '.cx-hub-btn{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:4px 10px;border:1px solid rgba(255,255,255,.16);border-radius:6px;background:rgba(255,255,255,.05);color:#f0f2f5;font:500 12px/1.2 "DM Sans",sans-serif}',
      '.cx-hub-btn:hover{background:rgba(255,255,255,.12)}',
      '.cx-hub-btn[disabled]{opacity:.5;cursor:not-allowed}',
      '.cx-hub-filters{flex:none;display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.08)}',
      '.cx-hub-chip{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:5px;min-height:26px;padding:3px 10px;border:1px solid rgba(255,255,255,.18);border-radius:999px;color:#c6cdd7;font:500 12px/1.2 "DM Sans",sans-serif;opacity:.7}',
      '.cx-hub-chip.on{opacity:1;background:rgba(201,169,110,.18);border-color:rgba(201,169,110,.7);color:#f1e3c4}',
      '.cx-hub-chip .c{font-weight:600}',
      '.cx-hub-chip.nb.on{background:rgba(59,130,246,.2);border-color:rgba(59,130,246,.7);color:#bfdbfe}',
      '.cx-hub-chip.expand{margin-left:auto;opacity:1;border-style:dashed}',
      '.cx-hub-sev{display:flex;align-items:center;gap:6px;width:100%;color:#8a93a2;font:500 11.5px/1.2 "DM Sans",sans-serif}',
      '.cx-hub-sev select{background:#12161b;color:#f0f2f5;border:1px solid rgba(255,255,255,.18);border-radius:6px;padding:3px 6px;font:500 12px/1.2 "DM Sans",sans-serif}',
      '.cx-hub-feed-body{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:6px 8px 10px}',
      '.cx-hub-day{padding:8px 6px 3px;color:#8a93a2;font:600 11px/1.2 "DM Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase}',
      '.cx-hub-item{display:block;width:100%;text-align:left;cursor:pointer;margin:0 0 4px;padding:7px 9px;border:1px solid rgba(255,255,255,.08);border-left:3px solid var(--c,#8a93a2);border-radius:7px;background:rgba(18,22,27,.72);color:#f0f2f5;font:500 12.5px/1.35 "DM Sans",sans-serif}',
      '.cx-hub-item:hover{border-color:rgba(201,169,110,.5)}',
      '.cx-hub-item.sel{box-shadow:0 0 0 2px rgba(201,169,110,.8)}',
      '.cx-hub-item .m{display:flex;flex-wrap:wrap;gap:4px 8px;color:#8a93a2;font:500 11px/1.3 "DM Sans",sans-serif;margin-bottom:2px}',
      '.cx-hub-item .tag{color:var(--c,#c6cdd7);font-weight:600;text-transform:uppercase;letter-spacing:.06em;font-size:10px}',
      '.cx-hub-empty{padding:10px;color:#c6cdd7;font:500 12.5px/1.4 "DM Sans",sans-serif}',
      '.cx-hub-layers{position:absolute;z-index:21;top:var(--hub-top,56px);left:12px;right:300px;display:flex;flex-wrap:wrap;gap:6px}',
      '#app.cx-hub.cx-hub-feedmin .cx-hub-layers{left:12px}',
      '.cx-hub-layer{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:4px 10px;' + glass + ';border-radius:999px;color:#c6cdd7;font:500 12px/1.2 "DM Sans",sans-serif}',
      '.cx-hub-layer.on{background:rgba(201,169,110,.22);border-color:rgba(201,169,110,.75);color:#f1e3c4}',
      '.cx-hub-layer.base i{width:9px;height:9px;border-radius:2px;background:var(--c,#C9A96E);display:inline-block}',
      /* Natural ground and hard surface were thin strokes on the aerial. A tint plus a solid edge keeps them readable. Fuel bands stay the original dashed orange rings. */
      '#app.cx-hub svg.overlay .L.ground polygon{fill:rgba(94,200,230,.42)!important;stroke:#b8f3ff!important;stroke-width:2.5!important;stroke-dasharray:none!important;opacity:1!important;vector-effect:non-scaling-stroke}',
      '#app.cx-hub svg.overlay .L.surf polygon{fill:rgba(214,224,236,.55)!important;stroke:#f4f7fb!important;stroke-width:2.75!important;opacity:1!important;vector-effect:non-scaling-stroke}',
      '#app.cx-hub svg.overlay .L.fuel polygon{fill:none!important;stroke:#D9824A!important;stroke-width:3.2!important;stroke-dasharray:8 5!important;opacity:.85!important}',
      '.cx-hub-basenote{flex-basis:100%;max-width:min(520px,100%);margin:0;padding:6px 10px;border-radius:10px;background:rgba(20,17,11,.78);color:#e9dcc0;font:500 11.5px/1.35 "DM Sans",sans-serif}',
      '.cx-hub-layer .badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:#C9A96E;color:#14110b;font:700 11px/1 "DM Sans",sans-serif}',
      '.cx-hub-above{font:600 10px/1 "DM Sans",sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:2px 5px;border:1px solid rgba(201,169,110,.6);border-radius:4px;color:#f1e3c4}',
      '.cx-hub-note{position:absolute;z-index:19;left:calc(min(340px,30%) + 24px);bottom:calc(var(--hub-strip,150px) + 14px);max-width:42%;padding:6px 10px;' + glass + ';border-radius:8px;color:#e6e1d6;font:500 12px/1.4 "DM Sans",sans-serif;pointer-events:none}',
      '.cx-hub-note:empty{display:none}',
      '#app.cx-hub .cx-aerial{bottom:calc(var(--hub-strip,150px) + 12px)!important;right:14px!important}',
      '#app.cx-hub.cx-hub-dopen .cx-aerial{right:calc(min(380px,32%) + 26px)!important}',
      '#app.cx-hub.cx-hub-dopen .cx-hub-status{right:calc(min(380px,32%) + 300px)}',
      '.cx-hub-drawer{position:absolute;z-index:23;top:var(--hub-top,56px);right:12px;bottom:calc(var(--hub-strip,150px) + 12px);width:min(380px,32%);display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      /* An event opened from Activity sits against that panel, not on the far edge of the map. */
      '@media (min-width:901px){#app.cx-hub.cx-hub-on-activity .cx-hub-drawer{left:calc(min(340px,30%) + 24px);right:auto}#app.cx-hub.cx-hub-on-activity.cx-hub-dopen .cx-hub-rail{right:56px}#app.cx-hub.cx-hub-on-activity.cx-hub-dopen .cx-hub-note{left:calc(min(340px,30%) + min(380px,32%) + 36px)}}',
      '.cx-hub-drawer[hidden]{display:none}',
      /* Status: Devices, Incidents and Community each open on their own, packed from the far left in that order. Width matches the details drawer so the lists are not crushed; three at once narrow just enough to stay clear of the menu. */
      '#app.cx-hub{--st-w:min(380px,32%)}',
      '#app.cx-hub.cx-st-health.cx-st-incidents.cx-st-nb24{--st-w:min(380px,calc((100% - 324px) / 3))}',
      '.cx-hub-status-pane{position:absolute;z-index:21;top:var(--hub-top,56px);left:12px;bottom:calc(var(--hub-strip,12px) + 12px);width:var(--st-w);display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      '.cx-hub-status-pane[hidden]{display:none!important}',
      '#app.cx-st-health .cx-hub-status-pane[data-kind="incidents"]{left:calc(12px + var(--st-w) + 12px)}',
      '#app.cx-st-health .cx-hub-status-pane[data-kind="nb24"],#app.cx-st-incidents .cx-hub-status-pane[data-kind="nb24"]{left:calc(12px + var(--st-w) + 12px)}',
      '#app.cx-st-health.cx-st-incidents .cx-hub-status-pane[data-kind="nb24"]{left:calc(12px + (var(--st-w) + 12px) * 2)}',
      '.cx-hub-status-pane .cx-hub-dl{grid-template-columns:minmax(0,max-content) minmax(108px,1fr)}',
      '.cx-hub-status-pane .cx-hub-dl dt{white-space:normal}',
      '.cx-hub-drawer.dash{width:min(640px,50%);top:var(--hub-top,56px)}',
      '.cx-hub-community{position:absolute;z-index:22;top:var(--hub-top,12px);left:12px;right:290px;bottom:calc(var(--hub-strip,12px) + 12px);max-width:960px;display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      '#app.cx-hub.cx-hub-on-activity .cx-hub-community{left:calc(min(340px,30%) + 24px)}',
      '#app.cx-hub.cx-hub-dopen .cx-hub-community{right:calc(min(380px,32%) + 26px)}',
      '.cx-hub-community[hidden]{display:none}',
      '.cx-hub-community-body{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain}',
      '#app.cx-hub .cx-hub-community .cx-ld{margin:0;border:0;background:transparent;padding:8px 12px 16px}',
      '.cx-hub-drawer-body{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:10px 14px 18px;color:#e6e1d6;font:400 13px/1.45 "DM Sans",sans-serif}',
      '.cx-hub-drawer-body h3{font:600 17px/1.25 "DM Sans",sans-serif!important;margin:4px 0 6px!important;color:#f0f2f5!important;letter-spacing:0!important}',
      '.cx-hub-kicker{color:#C9A96E;font:600 10.5px/1.3 "DM Sans",sans-serif;letter-spacing:.12em;text-transform:uppercase;margin-top:8px}',
      '.cx-hub-drawer-body p{margin:6px 0}',
      '.cx-hub-dl{display:grid;grid-template-columns:minmax(84px,max-content) 1fr;gap:4px 12px;margin:8px 0}',
      '.cx-hub-dl dt{white-space:nowrap}',
      '.cx-hub-dl dt{color:#8a93a2}.cx-hub-dl dd{margin:0;color:#f0f2f5}',
      '.cx-hub-drawer-body ul,.cx-hub-drawer-body ol:not(.cx-hub-tl){margin:4px 0 8px;padding-left:18px}',
      '.cx-hub-live{position:relative;width:100%;aspect-ratio:16/9;background:#05070a;border-radius:8px;overflow:hidden;border:1px solid rgba(255,255,255,.1);margin:6px 0}',
      '.cx-hub-live canvas,.cx-hub-live img,.cx-hub-live video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}',
      '.cx-hub-live .cx-still,.cx-hub-live>div,.cx-hub-live>figure{position:absolute;inset:0;width:100%;height:100%;margin:0}',
      '.cx-hub-live .msg{position:absolute;left:8px;bottom:8px;padding:3px 8px;border-radius:6px;background:rgba(5,7,10,.75);color:#e6e1d6;font:500 11.5px/1.3 "DM Sans",sans-serif}',
      '.cx-hub-live .cx-still-tag{display:none!important}',
      '.cx-hub-live .badge{position:absolute;left:8px;top:8px;padding:3px 8px;border-radius:6px;background:rgba(5,7,10,.75);color:#f1e3c4;font:600 11px/1.3 "DM Sans",sans-serif}',
      '.cx-hub-banner{padding:7px 10px;border:1px dashed rgba(201,169,110,.55);border-radius:8px;color:#f1e3c4;background:rgba(201,169,110,.08);margin:6px 0}',
      '.cx-hub-hist{display:grid;gap:2px;margin:4px 0}',
      '.cx-hub-hist div{display:grid;grid-template-columns:120px 1fr;gap:8px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:12px}',
      '.cx-hub-hist .t{color:#8a93a2}',
      'ol.cx-hub-tl{list-style:none;margin:6px 0;padding:0;display:grid;gap:4px}',
      'ol.cx-hub-tl li{display:flex;justify-content:space-between;gap:10px;padding:4px 8px;border-left:3px solid #3a3833;background:rgba(255,255,255,.03);border-radius:4px}',
      'ol.cx-hub-tl li.on{border-left-color:#C9A96E}',
      'ol.cx-hub-tl span{color:#8a93a2}',
      '.cx-hub-drawer-body textarea.cx-input{width:100%;box-sizing:border-box;margin:6px 0}',
      '.cx-hub-strip{position:absolute;z-index:21;left:12px;right:12px;bottom:10px;display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      '.cx-hub-strip-bar{flex:none;display:flex;align-items:center;gap:8px;padding:6px 10px}',
      '.cx-hub-strip-bar .t{font:600 13px/1.2 "DM Sans",sans-serif;color:#f0f2f5}',
      '.cx-hub-strip-bar .s{color:#8a93a2;font:500 11.5px/1.2 "DM Sans",sans-serif;margin-right:auto}',
      '.cx-hub-tiles{flex:1;min-height:0;display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;overscroll-behavior:contain;padding:0 10px 8px}',
      '.cx-hub-strip.grid .cx-hub-tiles{flex:1;min-height:0;display:grid;grid-template-columns:repeat(4,1fr);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain}',
      '.cx-hub-strip.grid{top:var(--hub-top,56px)}',
      '@media(max-width:700px){#app.cx-hub .cx-hub-strip.grid{top:max(var(--hub-top,56px),60px)}.cx-hub-strip.grid .cx-hub-tiles{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:max-content;align-content:start}}',
      '.cx-hub-tile{flex:none;width:168px;cursor:pointer;border:1px solid rgba(255,255,255,.12);border-radius:8px;overflow:hidden;background:#05070a;position:relative}',
      '.cx-hub-strip.grid .cx-hub-tile{width:auto}',
      '.cx-hub-tile .pic{position:relative;width:100%;aspect-ratio:16/9;background:#05070a}',
      '.cx-hub-tile canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;z-index:1}',
      '.cx-hub-tile .pic .cx-still{position:absolute;inset:0;display:block}.cx-hub-tile .pic .cx-still img{width:100%;height:100%;object-fit:cover;display:block}.cx-hub-tile .pic .cx-still-tag,.cx-hub-tile .pic .cx-still-empty{display:none}',
      '.cx-hub-strip.cx-hosted-sample .cx-still-empty{height:100%;display:grid;place-items:center;padding:8px;color:#aab4c3;font:500 12px/1.3 "DM Sans",sans-serif;text-align:center}',
      '.cx-hub-tile .nm{display:flex;justify-content:space-between;gap:6px;padding:3px 7px;color:#e6e1d6;font:500 11.5px/1.3 "DM Sans",sans-serif;background:rgba(8,11,16,.85)}',
      '.cx-hub-tile .st{color:#8a93a2}',
      '.cx-hub-tile.on{border-color:#C9A96E;box-shadow:0 0 0 2px rgba(201,169,110,.7)}',
      '.cx-hub-tile .ord{position:absolute;right:6px;top:6px;min-width:18px;height:18px;border-radius:999px;background:rgba(201,169,110,.9);color:#14110b;font:700 11px/18px "DM Sans",sans-serif;text-align:center}',
      '.cx-hub-tray{position:absolute;z-index:24;top:calc(var(--hub-top,56px) + 40px);left:calc(min(340px,30%) + 24px);width:min(340px,32%);max-height:calc(100% - var(--hub-strip,150px) - 120px);display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      '.cx-hub-tray[hidden]{display:none}',
      '.cx-hub-tray-body{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:6px 12px 12px;color:#e6e1d6;font:400 12.5px/1.4 "DM Sans",sans-serif}',
      '.cx-hub-tray h4{margin:8px 0 3px;color:#C9A96E;font:600 11px/1.3 "DM Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase}',
      '.cx-hub-urow{display:block;width:100%;text-align:left;cursor:pointer;padding:5px 8px;margin:2px 0;border:1px solid rgba(255,255,255,.08);border-radius:6px;background:rgba(255,255,255,.03);color:#f0f2f5;font:500 12.5px/1.3 "DM Sans",sans-serif}',
      '.cx-hub-urow:hover{border-color:rgba(201,169,110,.5)}',
      'svg.overlay g.ft.cx-hub-hl{filter:drop-shadow(0 0 9px rgba(201,169,110,1))}',
      'svg.overlay g.ft.cx-hub-hl circle.mk,svg.overlay g.ft.cx-hub-hl polygon.mk{stroke:#f7edd4;stroke-width:3}',
      'body.cx-hub-page .cx-chat .cx-log{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}',
      /* Dec 8: field-of-view cones never take clicks; they are reachable only through their camera pin */
      'svg.overlay polygon.cone,svg.overlay .cone{pointer-events:none!important}',
      'svg.overlay g.ft line{pointer-events:none!important}',
      /* Dec 8 10:26 (Jonah, option 1): devices that share one exact recorded spot are drawn as one pin with a count badge */
      'svg.overlay .cx-hub-stack-badges > g{pointer-events:auto;cursor:pointer}',
      '.cx-hub-stacklist{position:absolute;z-index:26;width:250px;max-height:300px;display:flex;flex-direction:column;overflow:hidden;' + glass + '}',
      '.cx-hub-stacklist[hidden]{display:none}',
      '.cx-hub-stacklist-body{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:6px 8px 8px}',
      '.cx-hub-stacklist .cx-hub-head h2{font-size:13px!important}',
      '.cx-hub-stackrow{display:flex;align-items:center;gap:7px;width:100%;text-align:left;cursor:pointer;padding:5px 8px;margin:2px 0;border:1px solid rgba(255,255,255,.08);border-radius:6px;background:rgba(255,255,255,.03);color:#f0f2f5;font:500 12.5px/1.3 "DM Sans",sans-serif}',
      '.cx-hub-stackrow:hover{border-color:rgba(201,169,110,.5)}',
      '.cx-hub-stackrow .sw{width:10px;height:10px;flex:none;border:1px solid rgba(255,255,255,.5)}',
      '.cx-hub-stackrow .sw.dia{transform:rotate(45deg);border-radius:1px}',
      '.cx-hub-stackrow .sw.cir{border-radius:50%}',
      '.cx-hub-stackrow .tp{margin-left:auto;color:#9aa1ad;font-size:11px;white-space:nowrap}',
      '.cx-hub-evlog{display:grid;margin:6px 0}',
      '.cx-hub-evrow{all:unset;box-sizing:border-box;display:grid;grid-template-columns:78px 62px minmax(0,.8fr) minmax(0,1.3fr);gap:2px 8px;padding:5px 6px;border-bottom:1px solid rgba(255,255,255,.07);font:400 12px/1.35 "DM Sans",sans-serif;color:#e6e1d6}',
      'button.cx-hub-evrow{cursor:pointer}',
      'button.cx-hub-evrow:hover,.cx-hub-evrow.sel{background:rgba(201,169,110,.14)}',
      '.cx-hub-evrow.head{color:#8a93a2;font-weight:600;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;position:sticky;top:0;background:rgba(18,22,27,.96)}',
      '.cx-hub-evrow .loc em{color:#fbbf24;font-style:normal;font-size:11px}',
      '.cx-hub-small{margin:4px 0;color:#8a93a2;font-size:11.5px}',
      '.cx-hub-nodev h3{margin:6px 0!important}',
      '.cx-hub-seg{display:flex;gap:4px;margin:0 0 8px}',
      '.cx-hub-seg button{all:unset;box-sizing:border-box;cursor:pointer;flex:1;text-align:center;padding:5px 6px;border:1px solid rgba(255,255,255,.16);border-radius:6px;color:#c6cdd7;font:600 12px/1.2 "DM Sans",sans-serif}',
      '.cx-hub-seg button.on{background:rgba(201,169,110,.22);border-color:rgba(201,169,110,.75);color:#f1e3c4}',
      '.cx-hub-urow{display:flex;align-items:center;gap:6px}',
      '.cx-hub-urow .sw{flex:none;width:10px;height:10px;border-radius:2px;background:#6b7280;transform:rotate(45deg)}',
      '.cx-hub-urow .nm{flex:1;min-width:0}',
      '.cx-hub-urow .tg{flex:none;font:500 10.5px/1.2 "DM Sans",sans-serif;color:#8a93a2;text-align:right}',
      '.cx-hub-urow .tg.off{color:#fbbf24}',
      '@media (max-width:900px){.cx-hub-feed{width:calc(100% - 24px);bottom:auto;max-height:40%}.cx-hub-drawer{width:calc(100% - 24px)}.cx-hub-layers{left:12px;right:12px}.cx-hub-status-pane{left:8px!important;right:8px!important;width:auto!important;top:auto!important;bottom:8px!important;height:46%!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ data helpers
  function camerasOrdered() {
    var cams = (K.cameras ? K.cameras() : []).slice();
    cams.sort(function (a, b) { return (typeof a.n === 'number' ? a.n : 999) - (typeof b.n === 'number' ? b.n : 999); });
    return cams;
  }
  function placedDevices() {
    var rows = [];
    if (K.cameras) rows = rows.concat(K.cameras());
    if (K.alarmDevices) rows = rows.concat(K.alarmDevices());
    return rows.filter(function (f) { return f && f.key && K.api.node && K.api.node(f.key); });
  }
  function devicesNamed(name) {
    var want = lc(name);
    if (!want) return [];
    var hits = [];
    placedDevices().forEach(function (f) { if (lc(f.label) === want && hits.indexOf(f.key) < 0) hits.push(f.key); });
    return hits;
  }
  function matchForEvent(e) {
    // device id only (no name or zone-number matching): the saved log's device, if it has a pin on the map
    var k = deviceKeyOf(e);
    return k && K.api.node && K.api.node(k) ? [k] : [];
  }
  function featureByKey(key) {
    var v = view();
    var f = (v.features || []).filter(function (x) { return x.key === key; })[0];
    if (f) return f;
    var u = (v.unplaced || []).filter(function (x) { return x.key === key; })[0];
    return u || devMap.extras.filter(function (x) { return x.key === key; })[0] || null;
  }
  function isCamera(f) { return !!(f && f.layer === 'cameras' && f.kind !== 'recorder'); }
  // Events to devices by device id, from the saved activity log (d/event-devices.bin, same lock as the report).
  var devMap = {loaded: false, tries: 0, byEvent: {}, extras: []};
  function evSig(e) { return String(e.ts || '') + '|' + lc(e.name) + '|' + lc(e.type); }
  function stored() {
    var CFG = global.SAFE_REVIEW_CONFIG || {}, k = 'safe-aes-v1:' + String(CFG.lot_key || ''), raw = null;
    try { raw = sessionStorage.getItem(k); } catch (e) { raw = null; }
    if (raw) return raw;
    try { raw = localStorage.getItem(k); } catch (e) { raw = null; }
    return raw;
  }
  function loadDevMap() {
    var raw = stored();
    if (!raw || !global.crypto || !crypto.subtle) return Promise.resolve();
    var CFG = global.SAFE_REVIEW_CONFIG || {};
    return crypto.subtle.importKey('raw', Uint8Array.from(atob(raw), function (c) { return c.charCodeAt(0); }), {name: 'AES-GCM'}, false, ['decrypt'])
      .then(function (key) {
        return fetch((CFG.data_base || 'd/') + 'event-devices.bin', {cache: 'no-store'}).then(function (r) {
          if (!r.ok) throw new Error('none');
          return r.arrayBuffer();
        }).then(function (buf) {
          var u = new Uint8Array(buf);
          return crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, key, u.subarray(12));
        });
      }).then(function (plain) {
        var doc = JSON.parse(new TextDecoder().decode(plain));
        var by = {};
        (doc.events || []).forEach(function (r) { if (r && r[3]) by[String(r[0]) + '|' + lc(r[1]) + '|' + lc(r[2])] = r[3]; });
        devMap.byEvent = by;
        devMap.extras = Array.isArray(doc.extra_devices) ? doc.extra_devices.filter(function (d) { return d && d.key && d.label; }) : [];
        devMap.loaded = true;
        if (built) { renderLayers(); renderStatus(); renderFeed(); if (S.ui.unplaced) renderTray(); if (S.drawer) renderDrawer(); }
      }).catch(function () {
        if (devMap.tries++ < 3) return new Promise(function (res) { setTimeout(res, 1500); }).then(loadDevMap);
      });
  }
  function deviceKeyOf(e) { return (e && devMap.byEvent[evSig(e)]) || null; }
  function eventsFor(key) { return events().filter(function (e) { return deviceKeyOf(e) === key; }); }
  function unplaced() { return (K.toPlace ? K.toPlace() : []).concat(devMap.extras); }
  function rosterCounts() {
    var c = camerasOrdered().length, z = (K.alarmDevices ? K.alarmDevices() : []).length, u = unplaced().length;
    return {cams: c, zones: z, up: u, total: c + z + u};
  }
  function noCams() { return camerasOrdered().length === 0; }
  function upgradesLink(label) {
    var a = el('a', 'cx-hub-btn', label || 'See SAFE Upgrades'); a.href = K.href('customer-upgrades.html');
    return a;
  }
  function noDevicesBlock(what) {
    var wrap = el('div', 'cx-hub-nodev');
    wrap.appendChild(el('h3', '', what === 'cameras' && rosterCounts().total ? 'This property has no active cameras' : 'This property has no active devices'));
    wrap.appendChild(el('p', '', 'Nothing is listed here because no devices are recorded for this property. You can add devices through SAFE Upgrades.'));
    wrap.appendChild(upgradesLink('See SAFE Upgrades'));
    return wrap;
  }

  function severityOfEvent(e) {
    if (INCIDENT_TYPES.test(e.type || '')) return 'incident';
    if (/trouble/i.test(e.type || '')) return 'trouble';
    return 'info';
  }
  var SEV_COLOR = {incident: '#f87171', trouble: '#fbbf24', info: '#8a93a2'};

  function activityItems() {
    var out = [];
    events().forEach(function (e, i) {
      var sev = severityOfEvent(e);
      out.push({id: 'p' + i, chip: 'property', sev: sev, ts: e.ts, t: Date.parse(e.ts) || 0,
        tag: (sev === 'incident' ? 'Incident · ' : '') + (evTypeLabel(e.type) || 'Event'),
        title: e.name || 'Device or zone not named', ev: e});
    });
    if (feed.data && Array.isArray(feed.data.items)) {
      feed.data.items.forEach(function (it, i) {
        out.push({id: 'n' + (it.id || i), chip: 'neighborhood', sev: 'info', ts: it.date, t: Date.parse(it.date) || 0,
          tag: 'Neighborhood · Sample · ' + (CAT_LABEL[it.category] || it.category || ''), title: it.title || '', nb: it});
      });
    }
    out.push({id: 'c0', chip: 'changes', sev: 'info', ts: null, t: 0, tag: 'Changes · Sample', title: 'No comparison yet', change: true});
    out.sort(function (a, b) { return b.t - a.t; });
    return out;
  }
  function filteredItems() {
    var now = Date.now();
    return activityItems().filter(function (it) {
      if (!S.chip[it.chip]) return false;
      if (S.sev === 'incident' && it.sev !== 'incident') return false;
      if (S.sev === 'trouble' && it.sev !== 'trouble') return false;
      if (S.only24 && !(it.t && it.t <= now && now - it.t <= 86400000)) return false;
      return true;
    });
  }
  function nbLast24() {
    if (!feed.data || !Array.isArray(feed.data.items)) return null;
    var now = Date.now(), n = 0;
    feed.data.items.forEach(function (it) { var t = Date.parse(it.date); if (t && t <= now && now - t <= 86400000) n++; });
    return n;
  }

  // ------------------------------------------------------------------ loopback services
  function timedFetch(url, ms) {
    var ctrl; try { ctrl = new AbortController(); } catch (e) { ctrl = null; }
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 4000);
    return fetch(url, {signal: ctrl ? ctrl.signal : undefined, cache: 'no-store', mode: 'cors', referrerPolicy: 'no-referrer'})
      .then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }
  function loadFeed() {
    return timedFetch(FEED + '/dashboard', 6000).then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (j) { feed.data = j; feed.failed = false; })
      .catch(function () { feed.failed = true; })
      .then(function () { renderStatus(); renderFilters(); renderFeed(); drawLayers(); if (S.statusOpen.nb24) fillStatusPane('nb24'); });
  }
  function probeRelay() {
    return timedFetch(RELAY + '/health', 3000).then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (j) {
        relay.ok = !!(j && j.ok); relay.probed = true;
        var avail = {};
        if (j && Array.isArray(j.cameras)) j.cameras.forEach(function (c) { if (c && typeof c.n === 'number') avail[c.n] = c.available !== false; });
        relay.available = avail;
      })
      .catch(function () { relay.ok = false; relay.probed = true; relay.available = {}; })
      .then(function () { renderStatus(); renderStripState(); renderDrawerLive(); if (S.statusOpen.health) fillStatusPane('health'); });
  }

  // One /mux connection carries every camera shown in the strip and the drawer.
  var mux = {ctrl: null, gen: 0, attempt: 0, timer: 0, state: 'idle', key: null};
  var sinks = {}; // n -> [canvas]
  function addSink(n, canvas) {
    if (!(n >= 0)) return;
    sinks[n] = sinks[n] || [];
    if (sinks[n].indexOf(canvas) < 0) sinks[n].push(canvas);
  }
  function muxKey() {
    var ns = [];
    camerasOrdered().forEach(function (f) {
      if (typeof f.n === 'number' && ns.indexOf(f.n) < 0) ns.push(f.n);
    });
    ns.sort(function (a, b) { return a - b; });
    return ns.join(',');
  }
  function closeMux() {
    mux.gen++;
    if (mux.timer) { clearTimeout(mux.timer); mux.timer = 0; }
    if (mux.ctrl) { try { mux.ctrl.abort(); } catch (e) { /* ignore */ } }
    mux.ctrl = null;
    mux.key = null;
    mux.state = 'idle';
    renderStripState();
  }
  function syncMux() {
    if (!LOCAL_VIEWER) return;
    if (!S.ui.cameras) { if (mux.ctrl || mux.timer || mux.key) closeMux(); return; }
    var key = muxKey();
    if (!key) { if (mux.ctrl || mux.timer || mux.key) closeMux(); return; }
    if (key === mux.key && (mux.ctrl || mux.timer)) return;
    closeMux();
    mux.key = key;
    mux.attempt = 0;
    probeRelay().then(function () {
      if (mux.key === key && S.ui.cameras && relay.ok) openMux(key, mux.gen);
    });
  }
  function openMux(key, gen) {
    if (!LOCAL_VIEWER || !relay.ok || !key) return;
    if (gen == null) gen = mux.gen;
    try { mux.ctrl = new AbortController(); } catch (e) { mux.ctrl = null; }
    mux.state = 'connecting';
    renderStripState();
    fetch(RELAY + '/mux?cams=' + encodeURIComponent(key) + '&c=' + Date.now().toString(36), {mode: 'cors', cache: 'no-store', referrerPolicy: 'no-referrer', signal: mux.ctrl ? mux.ctrl.signal : undefined})
      .then(function (r) {
        if (gen !== mux.gen) { try { r.body.cancel(); } catch (e) { /* ignore */ } return; }
        if (!r.ok || !r.body) { muxFailed(key, gen); return; }
        mux.state = 'live'; mux.attempt = 0; renderStripState();
        readMux(r.body.getReader(), gen);
      }).catch(function () { muxFailed(key, gen); });
  }
  function muxFailed(key, gen) {
    if (gen !== mux.gen) return;
    mux.ctrl = null; mux.state = 'retry'; renderStripState();
    var wait = [2000, 4000, 8000, 15000][Math.min(mux.attempt, 3)];
    mux.attempt++;
    if (mux.timer) clearTimeout(mux.timer);
    mux.timer = setTimeout(function () {
      mux.timer = 0;
      if (gen !== mux.gen) return;
      probeRelay().then(function () {
        if (gen !== mux.gen) return;
        if (relay.ok && S.ui.cameras && key) openMux(key, gen);
        else muxFailed(key, gen);
      });
    }, wait);
  }
  function readMux(reader, gen) {
    var buf = new Uint8Array(0);
    function step() {
      return reader.read().then(function (res) {
        if (gen !== mux.gen) { try { reader.cancel(); } catch (e) { /* ignore */ } return; }
        if (res.done) { muxFailed(gen); return; }
        var v = res.value, nb = new Uint8Array(buf.length + v.length);
        nb.set(buf, 0); nb.set(v, buf.length); buf = nb;
        while (buf.length >= 10) {
          if (!(buf[0] === 0x53 && buf[1] === 0x4D && buf[2] === 0x58 && buf[3] === 0x31)) {
            var k = -1;
            for (var i = 1; i + 3 < buf.length; i++) {
              if (buf[i] === 0x53 && buf[i + 1] === 0x4D && buf[i + 2] === 0x58 && buf[i + 3] === 0x31) { k = i; break; }
            }
            if (k < 0) { buf = buf.slice(Math.max(0, buf.length - 3)); break; }
            buf = buf.slice(k);
            if (buf.length < 10) break;
          }
          var n = buf[4], type = buf[5];
          var len = ((buf[6] << 24) >>> 0) + (buf[7] << 16) + (buf[8] << 8) + buf[9];
          if (buf.length < 10 + len) break;
          if (type === 0 && len > 0) drawFrame(n, buf.slice(10, 10 + len));
          buf = buf.slice(10 + len);
        }
        if (buf.length > 8 * 1024 * 1024) buf = new Uint8Array(0);
        return step();
      });
    }
    return step().catch(function () { muxFailed(gen); });
  }
  var decoding = {};
  function drawFrame(n, jpg) {
    var list = sinks[n];
    if (!list || !list.length) return;
    if (decoding[n]) { decoding[n].pending = jpg; return; }
    decoding[n] = {pending: null};
    createImageBitmap(new Blob([jpg], {type: 'image/jpeg'})).then(function (bm) {
      (sinks[n] || []).forEach(function (c) {
        if (!c.isConnected) return;
        if (c.width !== bm.width || c.height !== bm.height) { c.width = bm.width; c.height = bm.height; }
        c.getContext('2d').drawImage(bm, 0, 0);
        if (c.getAttribute('data-live') !== '1') { c.setAttribute('data-live', '1'); renderStripState(); renderDrawerLive(); }
      });
      bm.close();
      var p = decoding[n].pending; decoding[n] = null;
      if (p) drawFrame(n, p);
    }).catch(function () { decoding[n] = null; });
  }

  // ------------------------------------------------------------------ map highlights and layers
  var SVG_OVERLAY = null;
  function overlaySvg() {
    if (SVG_OVERLAY && SVG_OVERLAY.isConnected) return SVG_OVERLAY;
    SVG_OVERLAY = document.querySelector('#view2d svg.overlay') || document.querySelector('svg.overlay');
    return SVG_OVERLAY;
  }
  function clearHl() {
    Array.prototype.forEach.call(document.querySelectorAll('svg.overlay g.ft.cx-hub-hl'), function (n) { n.classList.remove('cx-hub-hl'); });
  }
  function highlight(keys) {
    clearHl();
    var found = [];
    (keys || []).forEach(function (k) {
      var node = K.api.node && K.api.node(k);
      if (node) { node.classList.add('cx-hub-hl'); if (node.parentNode) node.parentNode.appendChild(node); found.push(k); }
    });
    return found;
  }
  function note(text) { if (ui.note) ui.note.textContent = text || ''; }

  function markerPoint(key) {
    var node = K.api.node && K.api.node(key);
    if (!node) return null;
    var inner = node.querySelector(':scope > g[transform]');
    var tr = (inner && inner.getAttribute('transform')) || '';
    var m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(tr);
    return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
  }
  function parcelCenter() {
    var pl = document.querySelector('svg.overlay g.L.parcel polyline, svg.overlay g.L.parcel polygon');
    if (!pl) return null;
    var pts = (pl.getAttribute('points') || '').trim().split(/\s+/).map(function (p) { return p.split(',').map(Number); }).filter(function (p) { return p.length === 2 && !isNaN(p[0]) && !isNaN(p[1]); });
    if (!pts.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return {cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half: Math.max(x1 - x0, y1 - y0) / 2};
  }
  var layerG = null;
  function ensureLayerG() {
    var svg = overlaySvg();
    if (!svg) return null;
    if (layerG && layerG.isConnected) return layerG;
    layerG = svgEl('g', {'class': 'cx-hub-layers-g'});
    svg.insertBefore(layerG, svg.firstChild);
    if (global.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var t = muts[i].target;
          if (t === layerG || (t.parentNode && t.parentNode === layerG)) continue;
          if (stackLayer && (t === stackLayer || stackLayer.contains(t))) continue; // our own count badges
          scheduleLayerRedraw(); return;
        }
      }).observe(svg, {attributes: true, subtree: true, attributeFilter: ['transform', 'points']});
    }
    return layerG;
  }
  var redrawQueued = false;
  function scheduleLayerRedraw() {
    if (redrawQueued) return;
    redrawQueued = true;
    global.requestAnimationFrame(function () { redrawQueued = false; drawLayers(); });
  }
  function hubNode(n) { n.__hub = true; layerG.appendChild(n); return n; }
  // Dec 8 08:52 (Jonah: "pins broken"): the ring fan-out added earlier today moved pins 16-40 units off their recorded
  // spot. It is removed. Every pin is drawn where the map stage puts it, at its own recorded roster location.
  function drawLayers() {
    var g = ensureLayerG();
    if (!g) return;
    Array.prototype.slice.call(g.childNodes).forEach(function (n) { if (n.__hub) n.remove(); });
    drawStackBadges();
  }
  // The map is fitted while Monitor still has the side panel, then the hub hides that panel and the
  // stage grows. The pin overlay stretches to the new box until something refits it. Fit as soon as
  // the hub layout is in place, and again whenever the map box changes size.
  function settlePins() {
    var box = document.getElementById('view2d');
    function nudge() { global.dispatchEvent(new Event('resize')); }
    if (box && !box.__hubFit && global.ResizeObserver) {
      box.__hubFit = true;
      var pending = false;
      new ResizeObserver(function () {
        if (pending) return;
        pending = true;
        global.requestAnimationFrame(function () { pending = false; nudge(); });
      }).observe(box);
    }
    nudge();
    if (global.requestAnimationFrame) global.requestAnimationFrame(nudge);
  }

  // ------------------------------------------------------------------ stacked pins (Jonah Dec 8 10:26, option 1)
  // Devices that share one exact recorded spot are shown as one pin with a count badge at that exact spot. Clicking it
  // opens a small list of those devices; picking one opens its detail like a normal pin. No pin is moved.
  var stackLayer = null, stackList = null, stackOpen = null, badgeDown = null, badgeTapHooked = false;
  function hookBadgeTap() {
    if (badgeTapHooked) return;
    badgeTapHooked = true;
    document.addEventListener('pointerup', function (ev) {
      var d = badgeDown; badgeDown = null;
      if (!d || Math.abs(ev.clientX - d.x) + Math.abs(ev.clientY - d.y) > 4) return;
      var g = d.g;
      setTimeout(function () {
        if (stackList && !stackList.hidden && stackOpen && stackOpen.x === g.x && stackOpen.y === g.y) closeStackList(); else openStackList(g);
      }, 0);
    }, true);
  }
  function stackGroups() {
    var groups = {}, order = [];
    placedDevices().forEach(function (f) {
      var node = K.api.node(f.key), inner = node && node.querySelector(':scope > g[transform]');
      if (!inner) return;
      var m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(inner.getAttribute('transform') || '');
      if (!m) return;
      var k = parseFloat(m[1]).toFixed(2) + ',' + parseFloat(m[2]).toFixed(2);
      if (!groups[k]) { groups[k] = {x: parseFloat(m[1]), y: parseFloat(m[2]), items: []}; order.push(k); }
      groups[k].items.push({key: f.key, f: f, node: node});
    });
    return order.map(function (k) { return groups[k]; }).filter(function (g) { return g.items.length > 1; });
  }
  function ensureStackLayer() {
    var svg = overlaySvg();
    if (!svg) return null;
    if (stackLayer && stackLayer.isConnected) return stackLayer;
    stackLayer = svgEl('g', {'class': 'cx-hub-stack-badges'});
    svg.appendChild(stackLayer);
    return stackLayer;
  }
  function drawStackBadges() {
    var lay = ensureStackLayer();
    if (!lay) return;
    hookBadgeTap();
    lay.replaceChildren();
    stackGroups().forEach(function (g) {
      var b = svgEl('g', {transform: 'translate(' + (g.x + 9) + ' ' + (g.y - 9) + ')'});
      // the badge is clickable too, so a stack stays reachable when another pin (a nearby camera) covers its marker
      // The map captures the pointer on pointerdown, so a tap on the badge never becomes a click on it. Resolve the tap
      // on pointerup, the same way the map resolves taps on pins.
      b.addEventListener('pointerdown', function (ev) { badgeDown = {x: ev.clientX, y: ev.clientY, g: g}; });
      b.appendChild(svgEl('circle', {cx: 0, cy: 0, r: 7.5, fill: '#14110b', stroke: '#f7edd4', 'stroke-width': 1.3}));
      var t = svgEl('text', {x: 0, y: 0.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#f7edd4', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'DM Sans, sans-serif'});
      t.textContent = String(g.items.length);
      b.appendChild(t);
      var ti = svgEl('title', {}); ti.textContent = g.items.length + ' devices share this recorded spot. Select the pin to list them.';
      b.appendChild(ti);
      lay.appendChild(b);
    });
  }
  var lastTap = null;
  document.addEventListener('pointerdown', function (ev) { lastTap = {x: ev.clientX, y: ev.clientY}; }, true);
  // Which device pins (g.ft) are under a screen point, whether or not something is painted above them.
  function featuresUnder(x, y) {
    var els = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
    var out = [];
    Array.prototype.forEach.call(els, function (e) {
      var ft = e.closest && e.closest('svg.overlay g.ft');
      if (ft && out.indexOf(ft) < 0) out.push(ft);
    });
    return out;
  }
  function markerCenter(node) {
    var mk = node && node.querySelector('.mk');
    if (!mk) return null;
    var r = mk.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2};
  }
  // Dec 8 11:31: opening a pin's detail highlights that pin and moves it to the end of its SVG layer, so it is painted
  // over nearby pins (Garage Corner Driveway over Garage Exterior). A tap on the nearby pin then lands on the open pin.
  // General nearest-pin rule: look at every device pin under the tap point, whether painted on top or covered, and take
  // the one whose marker center is nearest the tap. Pins sharing one exact spot count as their stack. Nothing is moved.
  function pinUnitsAt(pt) {
    var under = featuresUnder(pt.x, pt.y);
    var stacks = stackGroups();
    var units = [], seen = [];
    placedDevices().forEach(function (f) {
      var node = K.api.node(f.key);
      if (!node || under.indexOf(node) < 0) return;
      var g = null;
      stacks.forEach(function (s) { if (s.items.some(function (it) { return it.key === f.key; })) g = s; });
      var id = g ? 's' + g.x + ',' + g.y : 'k' + f.key;
      if (seen.indexOf(id) >= 0) return;
      seen.push(id);
      var c = markerCenter(g ? g.items[0].node : node);
      if (!c) return;
      units.push({g: g, key: f.key, d: Math.hypot(pt.x - c.x, pt.y - c.y)});
    });
    return units;
  }
  function nearestPinAt(pt, tappedKey) {
    if (!pt || !K.api.node) return null;
    var units = pinUnitsAt(pt);
    if (!units.length) return null;
    var tappedStack = stackOf(tappedKey);
    function isTapped(u) { return u.g ? u.g === tappedStack : (!tappedStack && u.key === tappedKey); }
    var tapped = null;
    units.forEach(function (u) { if (isTapped(u)) tapped = u; });
    if (!tapped) return null;
    var best = null;
    units.forEach(function (u) { if (!isTapped(u) && u.d < tapped.d && (!best || u.d < best.d)) best = u; });
    return best;
  }
  function stackOf(key) {
    var hit = null;
    stackGroups().forEach(function (g) { if (g.items.some(function (it) { return it.key === key; })) hit = g; });
    return hit;
  }
  function closeStackList() {
    stackOpen = null;
    if (stackList) stackList.hidden = true;
  }
  function buildStackList() {
    var st = stage();
    if (!st || (stackList && stackList.isConnected)) return;
    stackList = el('div', 'cx-hub-stacklist');
    stackList.hidden = true;
    stackList.setAttribute('role', 'dialog');
    stackList.setAttribute('aria-label', 'Devices at this spot');
    st.appendChild(stackList);
    document.addEventListener('pointerdown', function (ev) {
      if (!stackList || stackList.hidden) return;
      if (stackList.contains(ev.target)) return;
      var ft = ev.target && ev.target.closest ? ev.target.closest('svg.overlay g.ft') : null;
      if (ft) return; // a pin click is handled by the pin hook
      closeStackList();
    }, true);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeStackList(); });
  }
  function pinScreenPoint(node) {
    var mk = node.querySelector('.mk') || node;
    var r = mk.getBoundingClientRect();
    var st = stage().getBoundingClientRect();
    return {x: r.left + r.width / 2 - st.left, y: r.top + r.height / 2 - st.top};
  }
  function openStackList(g) {
    // Dec 8 11:31: the stack list is this spot's detail, so a pin detail that is open gives way to it.
    if (S.drawer && (S.drawer.kind === 'camera' || S.drawer.kind === 'device')) closeDrawer({keepUi: true});
    buildStackList();
    if (!stackList) return;
    stackOpen = g;
    stackList.replaceChildren();
    var hd = el('div', 'cx-hub-head');
    hd.appendChild(el('h2', '', g.items.length + ' devices at this spot'));
    var c = el('button', 'cx-hub-btn', 'Close'); c.type = 'button';
    c.addEventListener('click', function () { closeStackList(); });
    hd.appendChild(c);
    stackList.appendChild(hd);
    var body = el('div', 'cx-hub-stacklist-body');
    g.items.forEach(function (it) {
      var r = el('button', 'cx-hub-stackrow'); r.type = 'button';
      var cam = isCamera(it.f);
      var sw = el('span', 'sw ' + (cam ? 'cir' : 'dia'));
      var fl = pinFill(it.key); if (fl) sw.style.background = fl;
      r.appendChild(sw);
      r.appendChild(el('span', 'nm', it.f.label || 'Device'));
      r.appendChild(el('span', 'tp', it.f.sub || (cam ? 'Camera' : 'Alarm device')));
      r.addEventListener('click', function () { closeStackList(); openDevice(it.key); });
      body.appendChild(r);
    });
    stackList.appendChild(body);
    stackList.hidden = false;
    placeStackList(g);
  }
  // Dec 8 11:31: the list used to open just right of its pin and could lie over nearby pins (the stack of 14's list over
  // the Lower Deck cameras), so a click on one of those pins hit the list instead. Try spots around the stack's pin and
  // use the first that covers no other pin or count badge; if every spot covers something, use the one covering least.
  function placeStackList(g) {
    var p = pinScreenPoint(g.items[g.items.length - 1].node);
    var st = stage().getBoundingClientRect();
    var w = stackList.offsetWidth, h = stackList.offsetHeight;
    var gap = 18, cands = [];
    [gap, gap + 28, gap + 64, gap + 110, gap + 170].forEach(function (gp) {
      cands.push([p.x + gp, p.y - 12]);
      cands.push([p.x - gp - w, p.y - 12]);
      [-60, -120, 40, 90].forEach(function (dy) {
        cands.push([p.x + gp, p.y - 12 + dy]);
        cands.push([p.x - gp - w, p.y - 12 + dy]);
      });
      cands.push([p.x - w / 2, p.y + gp]);
      cands.push([p.x - w / 2, p.y - gp - h]);
      [-60, 60].forEach(function (dx) {
        cands.push([p.x - w / 2 + dx, p.y + gp]);
        cands.push([p.x - w / 2 + dx, p.y - gp - h]);
      });
    });
    var pins = [];
    placedDevices().forEach(function (f) {
      var node = K.api.node(f.key), mk = node && node.querySelector('.mk');
      if (!mk) return;
      var r = mk.getBoundingClientRect();
      pins.push({x: r.left + r.width / 2 - st.left, y: r.top + r.height / 2 - st.top});
    });
    if (stackLayer) Array.prototype.forEach.call(stackLayer.children, function (b) {
      var r = b.getBoundingClientRect();
      pins.push({x: r.left + r.width / 2 - st.left, y: r.top + r.height / 2 - st.top});
    });
    var best = null, bestN = Infinity;
    cands.forEach(function (c) {
      var left = c[0], top = c[1];
      if (left < 8 || top < 8 || left + w > st.width - 8 || top + h > st.height - 8) return;
      var n = 0;
      pins.forEach(function (q) { if (q.x >= left - 10 && q.x <= left + w + 10 && q.y >= top - 10 && q.y <= top + h + 10) n++; });
      if (n < bestN) { bestN = n; best = [left, top]; }
    });
    if (!best) {
      var left = p.x + gap, top = p.y - 12;
      if (left + w > st.width - 8) left = p.x - gap - w;
      if (left < 8) left = 8;
      if (top + h > st.height - 8) top = st.height - 8 - h;
      if (top < 8) top = 8;
      best = [left, top];
    }
    stackList.style.left = Math.round(best[0]) + 'px';
    stackList.style.top = Math.round(best[1]) + 'px';
  }


  // ------------------------------------------------------------------ chrome toggles (Jonah 9:32 Dec 7)
  function uiStoreKey() {
    var v = view();
    return 'safe-monitor-hub-ui:' + String((v && v.lot_code) || 'lot');
  }
  function loadUi() {
    try {
      var raw = sessionStorage.getItem(uiStoreKey());
      if (!raw) return;
      var o = JSON.parse(raw);
      var one = null;
      UI_KEYS.forEach(function (k) { S.ui[k] = false; if (o[k] === true && !one) one = k; });
      if (one) S.ui[one] = true;
    } catch (e) { /* session only */ }
  }
  function saveUi() {
    try { sessionStorage.setItem(uiStoreKey(), JSON.stringify(S.ui)); } catch (e) { /* session only */ }
  }
  function soloUi(key) {
    UI_KEYS.forEach(function (k) { S.ui[k] = k === key; });
  }
  function setUi(key, on, opts) {
    opts = opts || {};
    if (on) {
      soloUi(key);
      if (S.drawer && !(opts.keepDrawer || (key === 'changes' && S.drawer.kind === 'change'))) closeDrawer({keepUi: true});
    } else {
      S.ui[key] = false;
      // Closing Activity also closes the event it had open.
      if (key === 'activity' && S.drawer) closeDrawer({keepUi: true});
      if (key === 'changes' && S.drawer && S.drawer.kind === 'change') closeDrawer({keepUi: true});
      if (S.drawer && S.drawer.kind === 'nodevices') closeDrawer({keepUi: true});
    }
    if (!S.ui.cameras && S.stripOpen) expandStrip(false);
    saveUi();
    applyChrome(opts);
    if (key === 'cameras' && on && noCams() && !(S.drawer && S.drawer.kind === 'nodevices')) openDrawer({kind: 'nodevices', what: 'cameras'}, 'cameras');
  }
  function toggleUi(key) { setUi(key, !S.ui[key]); }
  function applyChrome(opts) {
    opts = opts || {};
    var a = app();
    if (!a) return;
    document.body.classList.add('cx-hub-page');
    UI_KEYS.forEach(function (k) { a.classList.toggle('cx-hub-on-' + k, !!S.ui[k]); });
    a.classList.toggle('cx-hub-on-cameras', !!S.ui.cameras && !noCams());
    S.tray = !!S.ui.unplaced;
    if (ui.tray) {
      ui.tray.hidden = !S.ui.unplaced;
      if (S.ui.unplaced) renderTray();
    }
    if (ui.strip) ui.strip.hidden = !S.ui.cameras || noCams();
    syncMux();
    if (ui.status) ui.status.hidden = !S.ui.status;
    if (ui.feed) { var wasHidden = ui.feed.hidden; ui.feed.hidden = !S.ui.activity; if (wasHidden && S.ui.activity && ui.feedBody) { ui.feedBody.__fresh = true; global.requestAnimationFrame(alignFeed); } }
    if (ui.community) {
      ui.community.hidden = !S.ui.community;
      if (S.ui.community) mountCommunity();
    }
    if (ui.changesBody && S.ui.changes && !ui.changesBody.querySelector(':scope > [data-chg-panel]')) renderChangeDrawer(ui.changesBody);
    if (!opts.silentNotes) {
      if (S.ui.changes) note(CHANGES_NOTE);
      else if (!S.drawer) note('');
    }
    paintRail();
    adoptAerial();
    drawLayers();
    applyMenuChrome();
    layoutStripVar();
    layoutStatusPanes();
    guardKnownHosts();
  }
  function camerasExpanded() {
    return !!(S.ui.cameras && S.stripOpen && ui.strip && !ui.strip.hidden);
  }
  function applyMenuChrome() {
    var a = app();
    if (!a) return;
    a.classList.toggle('cx-hub-grid', camerasExpanded());
  }
  function adoptAerial() {
    if (!ui.railAerial) return;
    var box = document.querySelector('.cx-aerial');
    if (box && box.parentNode !== ui.railAerial) ui.railAerial.appendChild(box);
  }
  function paintRail() {
    if (!ui.rail) return;
    Array.prototype.forEach.call(ui.rail.querySelectorAll('[data-hub-ui]'), function (b) {
      var k = b.getAttribute('data-hub-ui');
      var on = !!S.ui[k];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function buildRail() {
    var st = stage();
    if (!st || ui.rail) return;
    ui.rail = el('nav', 'cx-hub-rail');
    ui.rail.setAttribute('aria-label', 'Monitor layers and panels');
    UI_KEYS.forEach(function (k) {
      var meta = UI_LABEL[k];
      var b = el('button', 'cx-hub-rail-btn');
      b.type = 'button';
      b.setAttribute('data-hub-ui', k);
      b.setAttribute('aria-pressed', 'false');
      b.title = meta[1];
      b.appendChild(el('span', 'ic', UI_ICON[k]));
      b.appendChild(el('span', '', meta[0]));
      if (k === 'unplaced') {
        var badge = el('span', 'badge', '');
        badge.setAttribute('data-hub-unplaced-n', '1');
        b.appendChild(badge);
      }
      b.addEventListener('click', function () { toggleUi(k); });
      ui.rail.appendChild(b);
    });
    ui.railAerial = el('div', 'cx-hub-rail-aerial');
    ui.railAerial.setAttribute('aria-label', 'Aerial base layer');
    ui.rail.appendChild(ui.railAerial);
    st.appendChild(ui.rail);
    var n = unplaced().length;
    var badge = ui.rail.querySelector('[data-hub-unplaced-n]');
    if (badge) { badge.textContent = String(n); badge.title = n + ' unplaced ' + plural(n, 'device'); }
    adoptAerial();
    if (!ui.aerialWatch && global.MutationObserver) {
      ui.aerialWatch = true;
      new MutationObserver(function () { adoptAerial(); }).observe(st, {childList: true});
    }
  }
  function stopMapGesture(ev) { ev.stopPropagation(); }
  function guardScrollHost(el) {
    if (!el || el.getAttribute('data-hub-scroll') === '1') return;
    el.setAttribute('data-hub-scroll', '1');
    ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'pointermove'].forEach(function (type) {
      el.addEventListener(type, stopMapGesture, {passive: true, capture: false});
    });
  }
  function guardKnownHosts() {
    ['feed', 'community', 'drawer', 'tray', 'strip', 'rail', 'status'].forEach(function (k) {
      if (ui[k]) guardScrollHost(ui[k]);
    });
    if (ui.statusPanes) Object.keys(ui.statusPanes).forEach(function (k) { guardScrollHost(ui.statusPanes[k]); });
    var chat = document.querySelector('.cx-chat');
    if (chat) guardScrollHost(chat);
  }

  // ------------------------------------------------------------------ build UI
  function build() {
    var st = stage(), a = app();
    if (!st || !a || built) return built;
    built = true;
    css();
    a.classList.add('cx-hub');
    document.body.classList.add('cx-hub-page');
    loadUi();
    ui.status = el('div', 'cx-hub-status');
    ui.status.setAttribute('role', 'toolbar');
    ui.status.setAttribute('aria-label', 'Monitor status');
    st.appendChild(ui.status);
    ui.layers = el('div', 'cx-hub-layers');
    ui.layers.setAttribute('role', 'group');
    ui.layers.setAttribute('aria-label', 'Map layers');
    st.appendChild(ui.layers);
    ui.feed = el('aside', 'cx-hub-feed');
    ui.feed.setAttribute('aria-label', 'Activity feed');
    var fh = el('div', 'cx-hub-head');
    fh.appendChild(el('h2', '', 'Activity'));
    ui.feedToggle = el('button', 'cx-hub-btn', 'Collapse'); ui.feedToggle.type = 'button';
    ui.feedToggle.addEventListener('click', function () {
      var c = ui.feed.classList.toggle('collapsed');
      ui.feedToggle.textContent = c ? 'Expand' : 'Collapse';
      a.classList.toggle('cx-hub-feedmin', c);
    });
    fh.appendChild(ui.feedToggle);
    ui.feed.appendChild(fh);
    ui.filters = el('div', 'cx-hub-filters');
    ui.feed.appendChild(ui.filters);
    ui.feedBody = el('div', 'cx-hub-feed-body');
    ui.feed.appendChild(ui.feedBody);
    st.appendChild(ui.feed);
    ui.changesPanel = el('aside', 'cx-hub-changes');
    ui.changesPanel.setAttribute('aria-label', 'Changes');
    var gh = el('div', 'cx-hub-head');
    gh.appendChild(el('h2', '', 'Changes'));
    var gc = el('button', 'cx-hub-btn', 'Close'); gc.type = 'button';
    gc.addEventListener('click', function () { setUi('changes', false); });
    gh.appendChild(gc);
    ui.changesPanel.appendChild(gh);
    ui.changesBody = el('div', 'cx-hub-changes-body');
    ui.changesPanel.appendChild(ui.changesBody);
    st.appendChild(ui.changesPanel);
    ui.drawer = el('aside', 'cx-hub-drawer');
    ui.drawer.hidden = true;
    ui.drawer.setAttribute('aria-label', 'Details');
    var dh = el('div', 'cx-hub-head');
    ui.drawerTitle = el('h2', '', 'Details');
    dh.appendChild(ui.drawerTitle);
    var dc = el('button', 'cx-hub-btn', 'Close'); dc.type = 'button';
    dc.addEventListener('click', function () { closeDrawer(); });
    dh.appendChild(dc);
    ui.drawer.appendChild(dh);
    ui.drawerBody = el('div', 'cx-hub-drawer-body');
    ui.drawer.appendChild(ui.drawerBody);
    st.appendChild(ui.drawer);
    ui.statusPanes = {};
    [['health', 'Devices'], ['incidents', 'Incidents'], ['nb24', 'Community']].forEach(function (row) {
      var kind = row[0];
      var pane = el('aside', 'cx-hub-status-pane');
      pane.hidden = true;
      pane.setAttribute('data-kind', kind);
      pane.setAttribute('aria-label', row[1]);
      var hd = el('div', 'cx-hub-head');
      var title = el('h2', '', row[1]);
      hd.appendChild(title);
      var c = el('button', 'cx-hub-btn', 'Close'); c.type = 'button';
      c.addEventListener('click', function () { toggleStatusPane(kind); });
      hd.appendChild(c);
      pane.appendChild(hd);
      var body = el('div', 'cx-hub-drawer-body');
      pane.appendChild(body);
      pane.__title = title;
      pane.__body = body;
      st.appendChild(pane);
      ui.statusPanes[kind] = pane;
    });
    ui.community = el('aside', 'cx-hub-community');
    ui.community.hidden = true;
    ui.community.setAttribute('aria-label', 'Community dashboard');
    var ch = el('div', 'cx-hub-head');
    ch.appendChild(el('h2', '', 'Community · Sample'));
    var cc = el('button', 'cx-hub-btn', 'Close'); cc.type = 'button';
    cc.addEventListener('click', function () { setUi('community', false); });
    ch.appendChild(cc);
    ui.community.appendChild(ch);
    ui.communityBody = el('div', 'cx-hub-community-body');
    ui.community.appendChild(ui.communityBody);
    st.appendChild(ui.community);
    ui.tray = el('aside', 'cx-hub-tray');
    ui.tray.hidden = true;
    ui.tray.setAttribute('aria-label', 'Devices');
    st.appendChild(ui.tray);
    ui.strip = el('section', 'cx-hub-strip');
    ui.strip.setAttribute('aria-label', 'Camera strip');
    st.appendChild(ui.strip);
    ui.note = el('div', 'cx-hub-note');
    st.appendChild(ui.note);

    buildStrip();
    buildRail();
    renderLayers();
    renderStatus();
    renderFilters();
    renderFeed();
    applyChrome({silentNotes: true});
    layoutStripVar();
    if (global.ResizeObserver) { var ro = new ResizeObserver(layoutStripVar); ro.observe(ui.strip); ro.observe(ui.status); }
    applyHash();
    applyChrome({silentNotes: !!hash()});
    if (S.ui.cameras && noCams() && !S.drawer) openDrawer({kind: 'nodevices', what: 'cameras'}, 'cameras');
    guardKnownHosts();
    settlePins();
    loadDevMap();
    if (LOCAL_VIEWER) {
      loadFeed();
      probeRelay().then(function () { syncMux(); });
      setInterval(loadFeed, 5 * 60000);
    }
    return true;
  }
  function layoutStripVar() {
    var st = stage();
    if (!st || !ui.strip) return;
    var h = 12;
    if (S.ui.cameras && ui.strip && !ui.strip.hidden) {
      h = ui.strip.classList.contains('grid') ? 150 : Math.max(60, Math.round(ui.strip.getBoundingClientRect().height) || 60);
    }
    st.style.setProperty('--hub-strip', h + 'px');
    document.body.style.setProperty('--hub-strip', h + 'px');
    var top = 12;
    if (S.ui.status && ui.status && !ui.status.hidden) {
      var sb = ui.status.getBoundingClientRect(), stb = st.getBoundingClientRect();
      if (sb.height) top = Math.round(sb.bottom - stb.top + 8);
    }
    st.style.setProperty('--hub-top', top + 'px');
  }

  // ------------------------------------------------------------------ status bar
  function statBtn(n, label, onClick, cls) {
    var b = el('button', 'cx-hub-stat' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    if (n != null) b.appendChild(el('span', 'n', String(n)));
    b.appendChild(el('span', 'k', label));
    if (onClick) b.addEventListener('click', onClick); else { b.classList.add('plain'); b.tabIndex = -1; }
    return b;
  }
  function paneTitle(titleEl, text) {
    if (titleEl) titleEl.textContent = text;
    else if (ui.drawerTitle) ui.drawerTitle.textContent = text;
  }
  function layoutStatusPanes() {
    var a = app(), st = stage();
    if (!a || !st || !ui.statusPanes) return;
    if (!S.ui.status) {
      S.statusOpen.health = false;
      S.statusOpen.incidents = false;
      S.statusOpen.nb24 = false;
    }
    var n = 0;
    ['health', 'incidents', 'nb24'].forEach(function (k) {
      var on = !!S.statusOpen[k];
      a.classList.toggle('cx-st-' + k, on);
      if (on) n++;
      ui.statusPanes[k].hidden = !on;
    });
    a.classList.toggle('cx-st-any', n > 0);
  }
  function fillStatusPane(kind) {
    var pane = ui.statusPanes && ui.statusPanes[kind];
    if (!pane) return;
    pane.__body.replaceChildren();
    if (kind === 'health') renderHealthDrawer(pane.__body, pane.__title);
    else renderListDrawer(pane.__body, kind, pane.__title);
  }
  function toggleStatusPane(kind) {
    S.statusOpen[kind] = !S.statusOpen[kind];
    if (S.statusOpen[kind]) fillStatusPane(kind);
    layoutStatusPanes();
    renderStatus();
  }
  function listRow(it) {
    var b = el('button', 'cx-hub-item');
    b.type = 'button';
    b.setAttribute('data-hub-item', it.id);
    b.style.setProperty('--c', it.chip === 'neighborhood' ? '#60a5fa' : SEV_COLOR[it.sev]);
    var m = el('div', 'm');
    m.appendChild(el('span', 'tag', it.tag));
    if (it.ts) m.appendChild(el('span', '', shortStamp(it.ts)));
    if (it.nb) {
      if (it.nb.source) m.appendChild(el('span', '', it.nb.source));
      m.appendChild(el('span', '', BAND_LABEL[it.nb.band && it.nb.band !== 'none' ? it.nb.band : 'none']));
    }
    b.appendChild(m);
    b.appendChild(el('div', '', it.title));
    b.addEventListener('click', function () {
      if (it.chip === 'neighborhood') openDrawer({kind: 'community', nb: it.nb, itemId: it.id, back: 'nb24'}, 'status');
    });
    return b;
  }
  // Plain event log: date, time, event, location. Times are Central.
  function evDate(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts || '') : d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago'});
  }
  function evTime(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago'});
  }
  function evLocation(e) {
    var k = deviceKeyOf(e), f = k ? featureByKey(k) : null;
    return {name: (f && f.label) || e.name || 'Not named', key: k, onMap: matchForEvent(e).length > 0, known: !!k};
  }
  function evTable(list, opts) {
    opts = opts || {};
    var t = el('div', 'cx-hub-evlog');
    t.setAttribute('role', 'table');
    var h = el('div', 'cx-hub-evrow head');
    ['Date', 'Time', 'Event', 'Location'].forEach(function (x) { h.appendChild(el('span', '', x)); });
    t.appendChild(h);
    list.forEach(function (e) {
      var loc = evLocation(e);
      var r = el(opts.pick ? 'button' : 'div', 'cx-hub-evrow');
      if (opts.pick) r.type = 'button';
      r.appendChild(el('span', '', evDate(e.ts)));
      r.appendChild(el('span', '', evTime(e.ts)));
      r.appendChild(el('span', '', evTypeLabel(e.type) || 'Event'));
      var l = el('span', 'loc', opts.hideLocationName ? '' : loc.name);
      if (!loc.onMap) l.appendChild(el('em', '', (opts.hideLocationName ? '' : ' · ') + 'not on the map'));
      r.appendChild(l);
      if (opts.pick) r.addEventListener('click', function () { opts.pick(e, r, loc); });
      t.appendChild(r);
    });
    return t;
  }
  function pickEventRow(e, row, loc) {
    Array.prototype.forEach.call(document.querySelectorAll('.cx-hub-evrow.sel'), function (n) { n.classList.remove('sel'); });
    row.classList.add('sel');
    var hits = highlight(matchForEvent(e));
    note(hits.length ? loc.name + ' is highlighted on the map (approximate position).' : (loc.name + ' is not on the map.'));
  }
  function renderListDrawer(body, kind, titleEl) {
    var rows;
    if (kind === 'incidents') {
      paneTitle(titleEl, 'Incidents');
      var evs = events().filter(function (e) { return INCIDENT_TYPES.test(e.type || ''); });
      body.appendChild(el('div', 'cx-hub-kicker', 'Status · event log'));
      body.appendChild(el('h3', '', evs.length + ' ' + plural(evs.length, 'incident') + ' in the event log'));
      if (!evs.length) { body.appendChild(el('p', 'cx-hub-empty', 'No incidents are recorded in the event log.')); return; }
      body.appendChild(el('p', 'cx-hub-small', 'Newest first. Times are Central. Select a row to highlight its device on the map.'));
      body.appendChild(evTable(evs, {pick: pickEventRow}));
      return;
    } else {
      paneTitle(titleEl, 'Community · Sample');
      var now = Date.now();
      body.appendChild(el('div', 'cx-hub-kicker', 'Status · local events feed'));
      if (!feed.data || !Array.isArray(feed.data.items)) {
        body.appendChild(el('h3', '', feed.failed ? 'Community feed · Sample' : 'Loading the community feed…'));
        body.appendChild(el('p', 'cx-hub-empty', feed.failed ? 'The community feed is a Sample and is not connected here.' : 'Reading the local events feed.'));
        return;
      }
      rows = activityItems().filter(function (it) { return it.chip === 'neighborhood' && it.t && it.t <= now && now - it.t <= 86400000; });
      body.appendChild(el('h3', '', rows.length + ' community ' + plural(rows.length, 'item') + ' in the last 24 h'));
      if (!rows.length) body.appendChild(el('p', 'cx-hub-empty', 'No community items in the last 24 h. The local events feed is connected and lists ' + feed.data.items.length + ' ' + plural(feed.data.items.length, 'item') + ' in all.'));
    }
    rows.forEach(function (it) { body.appendChild(listRow(it)); });
  }
  function renderStatus() {
    if (!ui.status) return;
    ui.status.replaceChildren();
    var drawn = placedDevices().length, up = unplaced().length;
    var relayTxt = !relay.probed ? 'relay: checking' : (relay.ok ? 'relay connected' : 'relay not connected');
    var dev = statBtn(drawn, 'devices on map · ' + up + ' unplaced · ' + relayTxt, function () { toggleStatusPane('health'); }, S.statusOpen.health ? 'on' : '');
    dev.title = 'Cameras and alarm devices placed on the map, devices not on the map, and whether the local relay answers.';
    ui.status.appendChild(dev);
    var inc = events().filter(function (e) { return INCIDENT_TYPES.test(e.type || ''); }).length;
    // Jonah Dec 8 07:29: each Status count opens its list in the details drawer and closes it on a second click.
    ui.status.appendChild(statBtn(inc, plural(inc, 'incident') + ' in the event log', function () { toggleStatusPane('incidents'); }, S.statusOpen.incidents ? 'on' : ''));
    var n24 = nbLast24();
    ui.status.appendChild(statBtn(n24 == null ? '–' : n24, n24 == null && feed.failed ? 'community · Sample · last 24 h · feed not reachable' : 'community · Sample · last 24 h', function () { toggleStatusPane('nb24'); }, S.statusOpen.nb24 ? 'on' : ''));
    var upd = [];
    if (feed.data && feed.data.generated_at) upd.push('community ' + shortStamp(feed.data.generated_at));
    var b = view().built_at;
    if (b) upd.push('event log ' + shortStamp(b));
    var ub2 = statBtn(null, 'Updated: ' + (upd.join(' · ') || 'not recorded'));
    ub2.title = 'Community feed read time and the time the report (with its event log) was built.';
    ui.status.appendChild(ub2);
  }

  // ------------------------------------------------------------------ layer toggles
  function renderLayers() {
    if (!ui.layers) return;
    ui.layers.replaceChildren();
    var up = unplaced().length;
    BASE_LAYERS.forEach(function (L) {
      var bb = el('button', 'cx-hub-layer base' + (S.base[L[0]] ? ' on' : ''));
      bb.type = 'button';
      bb.setAttribute('data-hub-layer', 'base-' + L[0]);
      bb.setAttribute('aria-pressed', String(!!S.base[L[0]]));
      bb.style.setProperty('--c', L[2]);
      bb.appendChild(el('i'));
      bb.appendChild(document.createTextNode(L[1]));
      bb.title = L[3];
      bb.addEventListener('click', function () { toggleBase(L[0]); });
      ui.layers.appendChild(bb);
    });
    if (S.base.fuel) ui.layers.appendChild(el('p', 'cx-hub-basenote', 'Fuel bands: the aerial data covers about 50 ft around the buildings. The 0–5 and 5–30 ft bands are complete; the 30–100 ft band is measured only out to about 50 ft.'));
    var railBadge = ui.rail && ui.rail.querySelector('[data-hub-unplaced-n]');
    if (railBadge) { railBadge.textContent = String(up); railBadge.title = up + ' unplaced ' + plural(up, 'device'); }
  }
  // Layers drawn from the aerial imagery of this property, within about 50 ft of the buildings.
  var BASE_LAYERS = [
    ['bld', 'Buildings and roof', '#e8d9b0', 'Building and roof outlines from the aerial imagery.'],
    ['surf', 'Hard surface', '#d6e0ec', 'Paved and other hard surfaces within about 50 ft of the buildings.'],
    ['ground', 'Natural ground', '#5ec8e6', 'Bare or planted natural ground within about 50 ft of the buildings.'],
    ['canopy', 'Tree canopy', '#6B9A6B', 'Tree canopy within about 50 ft of the buildings.'],
    ['fuel', 'Fuel bands', '#D9824A', 'Rings around the house at 5, 30 and about 50 ft, with the tree canopy in each. Aerial data covers about 50 ft from the buildings.']
  ];
  var MAP_BASE = ['cameras', 'zones', 'access', 'parcel'];
  function toggleBase(id) {
    S.base[id] = !S.base[id];
    var ids = MAP_BASE.concat(BASE_LAYERS.map(function (L) { return L[0]; }).filter(function (k) { return S.base[k]; }));
    try { if (K.api && K.api.showLayers) K.api.showLayers(ids); } catch (e) { /* layers are additive */ }
    renderLayers();
  }
  var CHANGES_NOTE = 'Changes: No comparison yet. Change detection needs a second aerial image, and none is on record.';

  // ------------------------------------------------------------------ activity feed
  function chip(id, label, count) {
    var b = el('button', 'cx-hub-chip' + (id === 'neighborhood' ? ' nb' : '') + (S.chip[id] ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('data-hub-chip', id);
    b.setAttribute('aria-pressed', String(!!S.chip[id]));
    b.appendChild(document.createTextNode(label));
    if (count != null) b.appendChild(el('span', 'c', String(count)));
    b.addEventListener('click', function () { S.chip[id] = !S.chip[id]; renderFilters(); renderFeed(); });
    return b;
  }
  function renderFilters() {
    if (!ui.filters) return;
    ui.filters.replaceChildren();
    var all = activityItems();
    var cnt = {property: 0, neighborhood: 0, changes: 0};
    all.forEach(function (it) { cnt[it.chip]++; });
    ui.filters.appendChild(chip('property', 'Property', cnt.property));
    ui.filters.appendChild(chip('neighborhood', 'Neighborhood · Sample', feed.data ? cnt.neighborhood : null));
    ui.filters.appendChild(chip('changes', 'Changes', cnt.changes));
    var ex = el('button', 'cx-hub-chip expand', 'Dashboard ⤢');
    ex.type = 'button';
    ex.title = 'Open the Community local events dashboard';
    ex.addEventListener('click', function () { setUi('community', true); });
    ui.filters.appendChild(ex);
    var sev = el('label', 'cx-hub-sev');
    sev.appendChild(el('span', '', 'Severity'));
    var sel = el('select', '');
    [['all', 'All'], ['incident', 'Incidents only'], ['trouble', 'Trouble only']].forEach(function (o) {
      var op = el('option', '', o[1]); op.value = o[0]; if (S.sev === o[0]) op.selected = true; sel.appendChild(op);
    });
    sel.addEventListener('change', function () { S.sev = sel.value; renderFeed(); renderStatus(); });
    sev.appendChild(sel);
    if (S.only24) {
      var c24 = el('button', 'cx-hub-chip on', 'Last 24 h ✕'); c24.type = 'button';
      c24.addEventListener('click', function () { S.only24 = false; renderFilters(); renderFeed(); renderStatus(); });
      sev.appendChild(c24);
    }
    ui.filters.appendChild(sev);
  }
  function dayLabel(ts) {
    var d = new Date(ts);
    return isNaN(d.getTime()) ? 'Undated' : d.toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago'});
  }
  function renderFeed() {
    if (!ui.feedBody) return;
    var body = ui.feedBody, keep = body.scrollTop;
    body.replaceChildren();
    var rows = filteredItems();
    if (S.chip.neighborhood && !feed.data) {
      body.appendChild(el('p', 'cx-hub-empty', feed.failed ? 'Neighborhood · Sample: the community feed is not connected here.' : 'Neighborhood: loading the local events feed…'));
    }
    var shown = rows.filter(function (it) { return !(it.chip === 'neighborhood' && !feed.data); });
    if (!shown.length && !(S.chip.neighborhood && !feed.data)) { body.appendChild(el('p', 'cx-hub-empty', 'No items in this filter.')); return; }
    var day = null;
    shown.forEach(function (it) {
      var up = !it.change && it.t > Date.now();
      var dl = it.change ? 'No date · changes' : (up ? 'Upcoming · ' : '') + dayLabel(it.ts);
      if (dl !== day) { day = dl; var dh = el('div', 'cx-hub-day', dl); dh.setAttribute('data-up', up ? '1' : '0'); body.appendChild(dh); }
      var b = el('button', 'cx-hub-item');
      b.type = 'button';
      b.setAttribute('data-hub-item', it.id);
      b.style.setProperty('--c', it.chip === 'neighborhood' ? '#60a5fa' : it.chip === 'changes' ? '#a78bfa' : SEV_COLOR[it.sev]);
      var m = el('div', 'm');
      m.appendChild(el('span', 'tag', it.tag));
      if (!it.change) m.appendChild(el('span', '', shortStamp(it.ts)));
      if (it.nb) {
        if (it.nb.source) m.appendChild(el('span', '', it.nb.source));
        m.appendChild(el('span', '', BAND_LABEL[it.nb.band && it.nb.band !== 'none' ? it.nb.band : 'none']));
      }
      b.appendChild(m);
      b.appendChild(el('div', '', it.title));
      if (S.drawer && S.drawer.itemId === it.id) b.classList.add('sel');
      b.addEventListener('click', function () { openItem(it); });
      body.appendChild(b);
    });
    body.scrollTop = keep;
    body.__fresh = !keep;
    alignFeed();
  }
  // Dec 8: the feed opens on the most recent PAST item; upcoming items sit above it (scroll up to see them).
  function alignFeed() {
    var body = ui.feedBody;
    if (!body || !body.__fresh || !ui.feed || ui.feed.hidden || !body.offsetHeight) return;
    var days = body.querySelectorAll('.cx-hub-day');
    var first = null;
    for (var i = 0; i < days.length; i++) { if (days[i].getAttribute('data-up') === '0') { first = days[i]; break; } }
    body.__fresh = false;
    if (!first || first === days[0]) return;
    body.scrollTop = first.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
  }
  function markSelected(id) {
    if (!ui.feedBody) return;
    Array.prototype.forEach.call(ui.feedBody.querySelectorAll('.cx-hub-item'), function (n) { n.classList.toggle('sel', !!id && n.getAttribute('data-hub-item') === id); });
  }

  function openItem(it) {
    // A second click on the open event closes its panel.
    if (S.drawer && S.drawer.itemId === it.id) { closeDrawer(); return; }
    if (it.chip === 'property') {
      if (it.sev === 'incident') openDrawer({kind: 'incident', ev: it.ev, itemId: it.id}, 'activity');
      else openDrawer({kind: 'event', ev: it.ev, itemId: it.id}, 'activity');
      var hits = highlight(matchForEvent(it.ev));
      note(hits.length ? 'Matched to a recorded device on the map (same name).' : 'Not matched to a device on the map.');
    } else if (it.chip === 'neighborhood') {
      openDrawer({kind: 'community', nb: it.nb, itemId: it.id}, 'activity');
      clearHl();
      note('');
    } else {
      openDrawer({kind: 'change', itemId: it.id}, 'activity');
      clearHl();
      note(CHANGES_NOTE);
    }
    markSelected(it.id);
  }

  // ------------------------------------------------------------------ drawer
  function dl(rows) {
    var d = el('dl', 'cx-hub-dl');
    rows.forEach(function (r) { d.appendChild(el('dt', '', r[0])); d.appendChild(el('dd', '', r[1])); });
    return d;
  }
  function openDrawer(d, owner) {
    // one item at a time: a drawer keeps only the panel it was opened from
    var changed = false;
    UI_KEYS.forEach(function (k) { if (S.ui[k] && k !== owner) { S.ui[k] = false; changed = true; } });
    if (owner && !S.ui[owner]) { S.ui[owner] = true; changed = true; }
    if (changed) { if (!S.ui.cameras && S.stripOpen) expandStrip(false); saveUi(); applyChrome({silentNotes: true}); }
    S.drawer = d;
    ui.drawer.hidden = false;
    app().classList.add('cx-hub-dopen');
    renderDrawer();
    renderStatus();
  }
  function closeDrawer(opts) {
    var was = S.drawer;
    S.drawer = null;
    if (was && was.kind === 'change' && S.ui.changes && !(opts && opts.keepUi)) { S.ui.changes = false; saveUi(); applyChrome({silentNotes: true}); }
    if (was && was.kind === 'nodevices' && was.what === 'cameras' && S.ui.cameras && !(opts && opts.keepUi)) { S.ui.cameras = false; saveUi(); applyChrome({silentNotes: true}); }
    ui.drawer.hidden = true;
    app().classList.remove('cx-hub-dopen');
    clearHl();
    note('');
    markSelected(null);
    drawLayers();
    renderStatus();
    stripHighlight(null);
  }
  function renderDrawer() {
    var d = S.drawer, body = ui.drawerBody;
    if (!d) return;
    body.replaceChildren();
    if (d.kind === 'camera' || d.kind === 'device') renderDeviceDrawer(body, d);
    else if (d.kind === 'incident') renderIncidentDrawer(body, d.ev);
    else if (d.kind === 'event') renderEventDrawer(body, d.ev);
    else if (d.kind === 'community') renderCommunityDrawer(body, d.nb);
    else if (d.kind === 'change') { closeDrawer({keepUi: true}); soloUi('changes'); saveUi(); applyChrome({silentNotes: true}); return; }
    else if (d.kind === 'dashboard') { closeDrawer(); setUi('community', true); return; }
    else if (d.kind === 'health') renderHealthDrawer(body);
    else if (d.kind === 'nodevices') { ui.drawerTitle.textContent = 'Cameras'; body.appendChild(noDevicesBlock(d.what)); }
    else if (d.kind === 'incidents' || d.kind === 'nb24') renderListDrawer(body, d.kind);
    if (S.drawer && S.drawer.back) {
      var bk = el('button', 'cx-hub-btn', S.drawer.back === 'nb24' ? '‹ Back to Community · last 24 h' : '‹ Back to Incidents'); bk.type = 'button';
      (function (back) { bk.addEventListener('click', function () { openDrawer({kind: back}, 'status'); }); })(S.drawer.back);
      body.insertBefore(bk, body.firstChild);
    }
  }
  function liveBox(f) {
    var box = el('div', 'cx-hub-live');
    var n = typeof f.n === 'number' && isCamera(f) ? f.n : -1;
    var still = null;
    try { still = K.stillBox ? K.stillBox(f, {big: true, label: ''}) : null; } catch (e) { still = null; }
    if (still) box.appendChild(still);
    var c = document.createElement('canvas');
    box.appendChild(c);
    box.appendChild(el('span', 'badge', 'Still image'));
    box.appendChild(el('span', 'msg', ''));
    if (n >= 0) addSink(n, c);
    box.__n = n;
    return box;
  }
  function liveMessage(box) {
    if (!box || box.__n < 0) return;
    var n = box.__n;
    var canvas = box.querySelector('canvas');
    var msg = box.querySelector('.msg'), badge = box.querySelector('.badge');
    if (canvas && canvas.getAttribute('data-live') === '1' && relay.ok) {
      msg.hidden = true; badge.textContent = 'Live · Sample (local relay)'; return;
    }
    var t;
    if (!relay.probed) t = 'Checking the local relay…';
    else if (!relay.ok) t = 'Live video is not connected · showing the recorded still when available';
    else if (n in relay.available && !relay.available[n]) t = 'This camera is not available from the local relay · showing the recorded still';
    else t = 'Waiting for live video from the local relay · showing the recorded still';
    msg.textContent = t;
    msg.hidden = false;
    badge.textContent = 'Still image · not live';
  }
  function renderDrawerLive() {
    Array.prototype.forEach.call(document.querySelectorAll('.cx-hub-live'), liveMessage);
  }
  function historyFor(f) {
    var want = lc(f.label);
    return events().filter(function (e) { return lc(e.name) === want; });
  }
  function historyList(rows, max) {
    var h = el('div', 'cx-hub-hist');
    rows.slice(0, max || 12).forEach(function (e) {
      var r = el('div', '');
      r.appendChild(el('span', 't', shortStamp(e.ts)));
      r.appendChild(el('span', '', evTypeLabel(e.type) || ''));
      h.appendChild(r);
    });
    return h;
  }
  function renderDeviceDrawer(body, d) {
    var f = featureByKey(d.key) || d.f || {};
    var cam = isCamera(f);
    var placed = !!(K.api.node && K.api.node(f.key));
    ui.drawerTitle.textContent = cam ? 'Camera' : 'Device';
    body.appendChild(el('div', 'cx-hub-kicker', (f.sub || (cam ? 'Camera' : 'Device')) + (placed ? '' : ' · not placed on the map')));
    body.appendChild(el('h3', '', f.label || 'Device'));
    if (cam) {
      var box = liveBox(f);
      body.appendChild(box);
      liveMessage(box);
      stripHighlight(f.key);
    }
    var rows = [];
    rows.push(['Place on the map', placed ? (f.status === 'estimated' || !f.status ? 'On the map · approximate' : 'On the map') : (f.kind === 'bridge' ? 'No recorded location' : 'Not on the map')]);
    if (!placed && f.reason) rows.push(['Why', f.reason]);
    if (cam) rows.push(['Live video · Sample', !relay.probed ? 'Checking the local relay' : relay.ok ? 'Local relay connected' : 'Local relay not connected']);
    body.appendChild(dl(rows));
    if (Array.isArray(f.facts) && f.facts.length) {
      var ul = el('ul', '');
      f.facts.forEach(function (x) { ul.appendChild(el('li', '', x)); });
      body.appendChild(ul);
    }
    var hist = eventsFor(f.key);
    body.appendChild(el('div', 'cx-hub-kicker', 'Event log · ' + hist.length + ' ' + plural(hist.length, 'event')));
    if (!devMap.loaded) body.appendChild(el('p', 'cx-hub-small', 'Events are not matched to devices yet.'));
    else if (!hist.length) body.appendChild(el('p', '', 'No logged events for this device.'));
    else {
      body.appendChild(el('p', 'cx-hub-small', 'Newest first. Times are Central.' + (hist.length > 25 ? ' Showing the newest 25.' : '')));
      body.appendChild(evTable(hist.slice(0, 25)));
    }
    if (!placed) body.appendChild(el('p', 'cx-hub-banner', 'This device has no recorded location, so no pin is shown. It is listed in the Devices list.'));
  }

  // Plain event log entry: date, time, event, location.
  function renderEventDrawer(body, ev) {
    ui.drawerTitle.textContent = 'Event';
    var loc = evLocation(ev);
    body.appendChild(el('div', 'cx-hub-kicker', 'Event log'));
    body.appendChild(el('h3', '', evTypeLabel(ev.type) || 'Event'));
    body.appendChild(dl([['Date', evDate(ev.ts)], ['Time', evTime(ev.ts) + ' CT'], ['Event', evTypeLabel(ev.type) || 'Event'],
      ['Location', loc.name + (loc.onMap ? '' : ' · not on the map')]]));
    if (loc.key && featureByKey(loc.key)) {
      var f = featureByKey(loc.key);
      var b = el('button', 'cx-hub-btn', 'Open ' + (f.label || 'device') + ' details'); b.type = 'button';
      b.addEventListener('click', function () { openDevice(loc.key, S.ui.activity ? 'activity' : null); });
      body.appendChild(b);
    }
  }
  function renderIncidentDrawer(body, ev) { renderEventDrawer(body, ev); ui.drawerTitle.textContent = 'Incident'; }
  function renderCommunityDrawer(body, it) {
    ui.drawerTitle.textContent = 'Neighborhood · Sample';
    body.appendChild(el('div', 'cx-hub-kicker', 'Community · ' + (CAT_LABEL[it.category] || it.category || '') + (it.source ? ' · ' + it.source : '')));
    body.appendChild(el('h3', '', it.title || ''));
    var band = it.band && it.band !== 'none' ? it.band : 'none';
    body.appendChild(dl([['Date', it.date ? stamp(it.date) : 'Not recorded'], ['Distance', BAND_LABEL[band]], ['Position', 'Rough band only; no exact position is shown']]));
    var row = el('div', '');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
    if (it.link && /^https?:\/\//i.test(it.link)) {
      var a = el('a', 'cx-hub-btn', 'Open source ↗'); a.href = it.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
      row.appendChild(a);
    }
    var d = el('button', 'cx-hub-btn', 'Open Community dashboard'); d.type = 'button';
    d.addEventListener('click', function () { setUi('community', true); });
    row.appendChild(d);
    body.appendChild(row);
  }
  function renderChangeDrawer(body) {
    if (body === ui.drawerBody) ui.drawerTitle.textContent = 'Changes';
    body.replaceChildren();
    body.appendChild(el('div', 'cx-hub-kicker', 'Changes · Sample'));
    body.appendChild(el('h3', '', 'No comparison yet'));
    body.appendChild(el('p', 'cx-hub-banner', 'Sample · not connected. Change detection compares a newer aerial image with this one. No newer image exists, so nothing is listed.'));
    var v = view(), sd = v.imagery && v.imagery.survey_date;
    body.appendChild(dl([['Last aerial image', sd && K.longDate ? K.longDate(sd) : (sd || 'Not recorded')], ['Next update', 'Not scheduled']]));
    var ul = el('ul', '');
    WATCH.forEach(function (w) { ul.appendChild(el('li', '', w + ' · No comparison yet · needs a second aerial image')); });
    body.appendChild(ul);
  }
  function mountCommunity() {
    if (!ui.communityBody) return;
    var api = global.SAFE_LOCAL_DASHBOARD;
    if (api && typeof api.mountInto === 'function') {
      api.mountInto(ui.communityBody);
      return;
    }
    var existing = document.querySelector('.cx-ld');
    if (existing && existing.parentNode !== ui.communityBody) ui.communityBody.appendChild(existing);
  }
  function renderHealthDrawer(body, titleEl) {
    paneTitle(titleEl, 'Devices');
    var rc = rosterCounts();
    if (!rc.total) { body.appendChild(noDevicesBlock('devices')); return; }
    var placed = placedDevices(), camsOn = placed.filter(isCamera).length;
    body.appendChild(el('div', 'cx-hub-kicker', 'From the device roster and the local relay'));
    body.appendChild(el('h3', '', placed.length + ' ' + plural(placed.length, 'device') + ' on the map'));
    body.appendChild(dl([
      ['Cameras on the map', String(camsOn)],
      ['Alarm devices and zones on the map', String(placed.length - camsOn)],
      ['Not on the map', String(rc.up)],
      ['Live relay · Sample', !relay.probed ? 'Checking' : relay.ok ? 'Connected' : 'Not connected']
    ]));
    body.appendChild(el('p', 'cx-hub-small', 'Pin positions are approximate. This panel shows counts and whether the local relay answers; it does not report device condition.'));
    var b = el('button', 'cx-hub-btn', 'Open the Devices list'); b.type = 'button';
    b.addEventListener('click', function () { toggleTray(true); });
    body.appendChild(b);
  }
  function openDevice(key, owner) {
    var f = featureByKey(key);
    if (!f) return;
    // from a map pin: keep Cameras only for a camera (its live view rides the camera connection)
    if (owner === undefined) owner = isCamera(f) && S.ui.cameras ? 'cameras' : null;
    openDrawer({kind: isCamera(f) ? 'camera' : 'device', key: key, f: f}, owner);
    markSelected(null);
    if (K.api.node && K.api.node(key)) { highlight([key]); note(''); }
    else { clearHl(); note((f.label || 'This device') + ' has no recorded place on the image, so no pin is shown.'); }
  }

  // ------------------------------------------------------------------ unplaced tray
  function toggleTray(force) {
    var on = typeof force === 'boolean' ? force : !S.ui.unplaced;
    setUi('unplaced', on);
    renderLayers();
  }
  var TYPE_ORDER = ['Camera'];
  function pinFill(key) {
    var n = K.api.node && K.api.node(key), mk = n && n.querySelector('.mk');
    return mk ? (mk.getAttribute('fill') || '') : '';
  }
  function renderTray() {
    var t = ui.tray;
    t.replaceChildren();
    var hd = el('div', 'cx-hub-head');
    hd.appendChild(el('h2', '', 'Devices'));
    var c = el('button', 'cx-hub-btn', 'Close'); c.type = 'button';
    c.addEventListener('click', function () { toggleTray(false); });
    hd.appendChild(c);
    t.appendChild(hd);
    var body = el('div', 'cx-hub-tray-body');
    var rc = rosterCounts();
    if (!rc.total) {
      body.appendChild(noDevicesBlock('devices'));
      t.appendChild(body);
      return;
    }
    var placed = placedDevices(), notOn = unplaced();
    var seg = el('div', 'cx-hub-seg');
    [['all', 'All · ' + (placed.length + notOn.length)], ['unplaced', 'Not on the map · ' + notOn.length]].forEach(function (o) {
      var b = el('button', S.trayView === o[0] ? 'on' : '', o[1]); b.type = 'button';
      b.addEventListener('click', function () { S.trayView = o[0]; renderTray(); });
      seg.appendChild(b);
    });
    body.appendChild(seg);
    var counts = {};
    events().forEach(function (e) { var k = deviceKeyOf(e); if (k) counts[k] = (counts[k] || 0) + 1; });
    function row(u, isPlaced) {
      var r = el('button', 'cx-hub-urow'); r.type = 'button';
      var sw = el('span', 'sw'); if (isPlaced) { var fl = pinFill(u.key); if (fl) sw.style.background = fl; } else sw.style.opacity = '.35';
      r.appendChild(sw);
      r.appendChild(el('span', 'nm', (u.label || 'Device') + (counts[u.key] ? ' · ' + counts[u.key] + ' ' + plural(counts[u.key], 'event') : '')));
      r.appendChild(el('span', 'tg' + (isPlaced ? '' : ' off'), isPlaced ? 'On map · approximate' : (u.kind === 'bridge' ? 'No recorded location' : 'Not on the map')));
      r.addEventListener('click', function () { openDevice(u.key, 'unplaced'); });
      return r;
    }
    function groups(list) {
      var g = {}, order = [];
      list.forEach(function (x) { var k = x.u.sub || x.u.kind || 'Device'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(x); });
      order.sort(function (a, b) { var w = function (k) { return k === 'Camera' ? 0 : (k === 'Recorder' ? 8 : (k === 'Bridge' ? 9 : 1)); }; return w(a) - w(b); });
      return {g: g, order: order};
    }
    if (S.trayView === 'unplaced') {
      body.appendChild(el('p', '', notOn.length + ' ' + plural(notOn.length, 'device') + ' with no pin on the map. No pin is added for them.'));
    } else {
      body.appendChild(el('p', '', placed.length + ' on the map and ' + notOn.length + ' not on the map. Pins are at approximate positions. Select a device to highlight it on the map.'));
    }
    var list = [];
    if (S.trayView !== 'unplaced') placed.forEach(function (f) { list.push({u: f, p: true}); });
    notOn.forEach(function (f) { list.push({u: f, p: false}); });
    var gr = groups(list);
    gr.order.forEach(function (k) {
      body.appendChild(el('h4', '', k + ' (' + gr.g[k].length + ')'));
      gr.g[k].forEach(function (x) { body.appendChild(row(x.u, x.p)); });
    });
    if (S.trayView === 'unplaced') {
      var asks = [];
      try { asks = K.asks ? K.asks() : []; } catch (e) { asks = []; }
      var askIds = {}; asks.forEach(function (q) { if (q && q.id) askIds[q.id] = true; });
      var linked = 0;
      notOn.forEach(function (u) {
        (u.refs || []).filter(function (id) { return askIds[id]; }).forEach(function (id) {
          linked++;
          var a = el('a', 'cx-hub-btn', 'Question ' + id + ' · ' + (u.label || 'device')); a.href = K.href('customer-assessment.html#questions');
          body.appendChild(a);
        });
      });
      if (!linked) body.appendChild(el('p', 'cx-hub-small', 'No question on the customer Questions page is recorded for these devices, so none is linked.'));
    }
    t.appendChild(body);
  }

  // ------------------------------------------------------------------ camera strip
  var tiles = {};
  function buildStrip() {
    var s = ui.strip;
    s.replaceChildren();
    s.classList.toggle('cx-hosted-sample', !LOCAL_VIEWER);
    var bar = el('div', 'cx-hub-strip-bar');
    bar.appendChild(el('span', 't', 'Cameras · Sample'));
    ui.stripState = el('span', 's', '');
    bar.appendChild(ui.stripState);
    ui.expandBtn = el('button', 'cx-hub-btn', 'Expand'); ui.expandBtn.type = 'button';
    ui.expandBtn.addEventListener('click', function () { expandStrip(!S.stripOpen); });
    bar.appendChild(ui.expandBtn);
    s.appendChild(bar);
    ui.tiles = el('div', 'cx-hub-tiles');
    s.appendChild(ui.tiles);
    tiles = {};
    camerasOrdered().forEach(function (f, i) {
      var t = el('div', 'cx-hub-tile');
      t.setAttribute('role', 'button'); t.tabIndex = 0;
      var pic = el('div', 'pic');
      var still = null;
      try { still = K.stillBox ? K.stillBox(f, {big: false, label: ''}) : null; } catch (e) { still = null; }
      if (still) pic.appendChild(still);
      var c = LOCAL_VIEWER ? document.createElement('canvas') : null;
      if (c) pic.appendChild(c);
      t.appendChild(pic);
      var nm = el('div', 'nm');
      nm.appendChild(el('span', '', f.label));
      nm.appendChild(el('span', 'st', ''));
      t.appendChild(nm);
      var ord = el('span', 'ord', String(i + 1));
      ord.hidden = true;
      t.appendChild(ord);
      t.__ord = ord;
      function go() { openDevice(f.key, 'cameras'); }
      t.addEventListener('click', go);
      t.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
      ui.tiles.appendChild(t);
      tiles[f.key] = t;
      if (c && typeof f.n === 'number') addSink(f.n, c);
    });
    renderStripState();
  }
  function renderStripState() {
    if (!ui.stripState) return;
    var cams = camerasOrdered().length;
    var t = cams + ' recorded ' + plural(cams, 'camera') + ' · live video is a Sample · ';
    if (!LOCAL_VIEWER) t += 'saved stills only, when available';
    else if (!relay.probed) t += 'checking the local relay';
    else if (!relay.ok) t += 'local relay not connected';
    else if (mux.state === 'live') t += 'live through the local relay (one connection)';
    else t += 'connecting to the local relay…';
    ui.stripState.textContent = t;
    Array.prototype.forEach.call(ui.tiles.querySelectorAll('.cx-hub-tile'), function (tile) {
      var st = tile.querySelector('.st');
      var c = tile.querySelector('canvas');
      if (!st) return;
      if (!LOCAL_VIEWER) st.textContent = 'Not live';
      else if (c && c.getAttribute('data-live') === '1' && relay.ok) st.textContent = 'Live';
      else st.textContent = !relay.probed ? '' : (relay.ok ? 'Waiting' : 'Relay off');
    });
  }
  function expandStrip(on) {
    S.stripOpen = on;
    if (ui.strip) ui.strip.classList.toggle('grid', on);
    if (ui.expandBtn) ui.expandBtn.textContent = on ? 'Collapse to strip' : 'Expand';
    applyMenuChrome();
    layoutStripVar();
    syncMux();
  }
  function stripHighlight(key) {
    Object.keys(tiles).forEach(function (k) { tiles[k].classList.toggle('on', k === key); });
    if (key && tiles[key] && tiles[key].scrollIntoView && !S.stripOpen) tiles[key].scrollIntoView({block: 'nearest', inline: 'nearest'});
  }
  // ------------------------------------------------------------------ pin selection -> drawer
  function hookFeature() {
    var ext = global.SAFE_PASS3_EXT;
    if (!ext || ext.__hub) return;
    var orig = ext.feature;
    ext.feature = function (f) {
      try {
        if (built && f && f.key) {
          var g = stackOf(f.key), key = f.key;
          // Dec 8 10:52 / 11:31: a pin painted above another (a camera over a stack, or the open pin raised over a nearby
          // pin) can take the tap. If a covered pin or stack under the tap is nearer the tap, use that one instead.
          var near = nearestPinAt(lastTap, f.key);
          if (near) { g = near.g; key = near.key; }
          if (g) {
            if (stackList && !stackList.hidden && stackOpen && stackOpen.x === g.x && stackOpen.y === g.y) closeStackList(); else openStackList(g);
            return true;
          }
          closeStackList();
          openDevice(key); return true;
        }
      } catch (e) { /* fall through */ }
      return orig ? orig.apply(this, arguments) : false;
    };
    ext.__hub = true;
  }
  // A tap on the map, not a drag and not a pin, closes the open event and leaves Activity up.
  function hookMapClick() {
    var ext = global.SAFE_PASS3_EXT;
    if (!ext || ext.__hubClick) return;
    var orig = ext.canvasClick;
    ext.canvasClick = function (pt) {
      var taken = orig ? orig.apply(this, arguments) : false;
      if (taken || (pt && pt.dragged)) return !!taken;
      if (S.ui.activity && S.drawer) closeDrawer({keepUi: true});
      return false;
    };
    ext.__hubClick = true;
  }

  // ------------------------------------------------------------------ old anchors
  function applyHash() {
    var h = hash();
    if (!h) return;
    if (h === 'incidents') {
      soloUi('activity');
      S.chip = {property: true, neighborhood: false, changes: false}; S.sev = 'incident';
      saveUi(); applyChrome({silentNotes: true});
      renderFilters(); renderFeed(); renderStatus();
      var first = filteredItems()[0];
      if (first) openItem(first);
    } else if (h === 'changes') {
      soloUi('changes');
      S.chip = {property: false, neighborhood: false, changes: true};
      saveUi(); applyChrome({silentNotes: true});
      renderFilters(); renderFeed();
      note(CHANGES_NOTE);
    } else if (h === 'neighborhood' || h === 'community') {
      setUi('community', true, {silentNotes: true});
    } else if (h === 'unplaced') {
      setUi('unplaced', true);
    } else if (h === 'cameras' || h === 'feeds') {
      setUi('cameras', true);
      expandStrip(true);
    } else if (h === 'property' || h === 'events' || h === 'logs') {
      soloUi('activity');
      if (S.drawer) closeDrawer({keepUi: true});
      S.chip = {property: true, neighborhood: false, changes: false};
      saveUi(); applyChrome({silentNotes: true});
      renderFilters(); renderFeed();
    }
    // today, devices, map, patrol: the default hub view (patrol route was removed)
  }

  // ------------------------------------------------------------------ boot
  hookFeature();
  hookMapClick();
  var tries = 0;
  (function wait() {
    hookFeature();
    hookMapClick();
    if (K.api && stage() && app() && overlaySvg() && camerasOrdered().length >= 0 && document.querySelector('header.top')) { build(); return; }
    if (tries++ < 400) setTimeout(wait, 150);
  })();
  global.addEventListener('hashchange', function () { if (built) applyHash(); });
  global.addEventListener('resize', function () { if (built && S.ui.status) layoutStatusPanes(); });
})(window);
