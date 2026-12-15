/* SAFE Portal hosted gate. Generic: holds no property data. The page itself is sealed (AES-GCM, key from
   PBKDF2-SHA256 of the passphrase) and is opened only after the passphrase checks out. The key is kept in the
   same browser slot the SAFE review directory uses (safe-aes-v1:<lot_key>). */
(function () {
  'use strict';
  var CFG = window.SAFE_REVIEW_CONFIG || {};
  var SLOT = 'safe-aes-v1:' + String(CFG.lot_key || '');
  var me = document.currentScript;
  var PAGE = me && me.getAttribute('data-p');
  var box = document.getElementById('gate');
  function b64(s) { var b = atob(s), u = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function enc(buf) { var u = new Uint8Array(buf), s = '', i; for (i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function dec(k, buf) { var u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); return crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, k, u.subarray(12)); }
  function stored() { var r = null; try { r = sessionStorage.getItem(SLOT); } catch (e) {} if (!r) { try { r = localStorage.getItem(SLOT); } catch (e) {} } return r; }
  function store(raw, remember) { try { sessionStorage.setItem(SLOT, raw); } catch (e) {} if (remember) { try { localStorage.setItem(SLOT, raw); } catch (e) {} } }
  function forget() { try { sessionStorage.removeItem(SLOT); } catch (e) {} try { localStorage.removeItem(SLOT); } catch (e) {} }
  function importRaw(raw) { return crypto.subtle.importKey('raw', b64(raw), {name: 'AES-GCM'}, false, ['decrypt']); }
  function say(t) { box.replaceChildren(); var p = document.createElement('p'); p.className = 'msg'; p.textContent = t; box.appendChild(p); }
  async function open(k) {
    await dec(k, b64(CFG.check || ''));
    var r = await fetch(PAGE + '?v=' + encodeURIComponent(String(CFG.build || '')), {cache: 'no-store'});
    if (!r.ok) throw new Error('page');
    var html = new TextDecoder().decode(await dec(k, await r.arrayBuffer()));
    document.open(); document.write(html); document.close();
  }
  function form(err) {
    box.replaceChildren();
    var f = document.createElement('form'); f.autocomplete = 'off';
    var h = document.createElement('h1'); h.textContent = 'SAFE Portal';
    var p = document.createElement('p'); p.className = 'msg'; p.textContent = err || 'Enter the passphrase to open this page.';
    var i = document.createElement('input'); i.type = 'password'; i.required = true; i.placeholder = 'Passphrase'; i.setAttribute('aria-label', 'Passphrase'); i.autocomplete = 'current-password';
    var l = document.createElement('label'); var c = document.createElement('input'); c.type = 'checkbox'; l.appendChild(c); l.appendChild(document.createTextNode(' Remember on this device'));
    var b = document.createElement('button'); b.type = 'submit'; b.textContent = 'Open';
    f.append(h, p, i, l, b); box.appendChild(f); i.focus();
    f.addEventListener('submit', async function (e) {
      e.preventDefault(); b.disabled = true; p.textContent = 'Checking…';
      try {
        var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(i.value), 'PBKDF2', false, ['deriveKey']);
        var k = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(CFG.salt || ''), iterations: CFG.iter || 600000, hash: 'SHA-256'},
          base, {name: 'AES-GCM', length: 256}, true, ['decrypt']);
        await dec(k, b64(CFG.check || ''));
        store(enc(await crypto.subtle.exportKey('raw', k)), c.checked);
        say('Opening SAFE…');
        await open(await importRaw(stored()));
      } catch (x) { b.disabled = false; p.textContent = 'That passphrase did not work. Try again.'; i.value = ''; i.focus(); }
    });
  }
  if (!PAGE || !window.crypto || !crypto.subtle) { say('This page needs a current browser with JavaScript.'); return; }
  var raw = stored();
  if (!raw) { form(); return; }
  say('Opening SAFE…');
  importRaw(raw).then(open).catch(function () { forget(); form(); });
})();
