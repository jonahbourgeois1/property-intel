/* Passphrase helpers for the Lane 1 review directory.
   Derives a per-lot AES-GCM key (PBKDF2-SHA256, that lot's salt) and stores it
   as localStorage['safe-aes-v1:' + lot_key] (mirrored in the same sessionStorage
   slot) so one unlock lasts until the reviewer signs out or uses a new browser.
   Never logs or stores the passphrase, salt, check token, or raw key bytes
   outside those slots. */
(function (global) {
  'use strict';
  var HANDOFF_MS = 60000;

  function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function tob64(u) {
    var s = '', i;
    u = new Uint8Array(u);
    for (i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s);
  }
  function sessionName(lotKey) { return 'safe-aes-v1:' + String(lotKey || ''); }
  function handoffName(lotKey) { return 'safe-aes-handoff-v1:' + String(lotKey || ''); }
  function isUnlockStoreName(name) {
    name = String(name || '');
    return name.indexOf('safe-aes-v1:') === 0 || name.indexOf('safe-aes-handoff-v1:') === 0;
  }

  function parseConfig(text) {
    var m = String(text || '').match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
    if (!m) throw new Error('config');
    return JSON.parse(m[1]);
  }

  async function derive(pw, saltB64, iter) {
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(saltB64), iterations: iter || 600000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['decrypt', 'encrypt']
    );
  }

  async function verify(key, checkB64) {
    var u = b64(checkB64);
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12));
  }

  function storeGet(store, name) {
    try { return store.getItem(name); } catch (e) { return null; }
  }
  function storeSet(store, name, value) {
    try { store.setItem(name, value); return true; } catch (e) { return false; }
  }
  function storeDel(store, name) {
    try { store.removeItem(name); } catch (e) {}
  }

  function readStored(lotKey) {
    var name = sessionName(lotKey);
    return storeGet(sessionStorage, name) || storeGet(localStorage, name) || null;
  }

  function writeStored(lotKey, raw) {
    var name = sessionName(lotKey);
    storeSet(localStorage, name, raw);
    storeSet(sessionStorage, name, raw);
  }

  function persistExisting() {
    function keysOf(store) {
      var i, k, out = [];
      if (!store) return out;
      try {
        for (i = 0; i < store.length; i++) {
          k = store.key(i);
          if (k && k.indexOf('safe-aes-v1:') === 0) out.push(k);
        }
      } catch (e) {}
      return out;
    }
    keysOf(sessionStorage).forEach(function (k) {
      var v = storeGet(sessionStorage, k);
      if (v && !storeGet(localStorage, k)) storeSet(localStorage, k, v);
    });
    keysOf(localStorage).forEach(function (k) {
      var v = storeGet(localStorage, k);
      if (v && !storeGet(sessionStorage, k)) storeSet(sessionStorage, k, v);
    });
  }

  async function remember(lotKey, key) {
    var raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
    writeStored(lotKey, tob64(raw));
  }

  function hasSessionKey(lotKey) {
    persistExisting();
    return !!readStored(lotKey);
  }

  function writeHandoff(lotKey) {
    var raw = readStored(lotKey);
    if (!raw) return false;
    return storeSet(localStorage, handoffName(lotKey), JSON.stringify({ k: raw, exp: Date.now() + HANDOFF_MS }));
  }

  function clearAllStored() {
    function sweep(store) {
      var i, keys = [];
      if (!store) return;
      try {
        for (i = 0; i < store.length; i++) keys.push(store.key(i));
      } catch (e) { return; }
      keys.forEach(function (k) {
        if (isUnlockStoreName(k)) storeDel(store, k);
      });
    }
    sweep(sessionStorage);
    sweep(localStorage);
  }

  async function unlockConfig(pw, cfg) {
    if (!cfg || !cfg.lot_key || !cfg.salt || !cfg.check) throw new Error('config');
    var key = await derive(pw, cfg.salt, cfg.iter);
    try { await verify(key, cfg.check); } catch (e) { throw new Error('bad'); }
    await remember(cfg.lot_key, key);
    return cfg.lot_key;
  }

  function safeFromParam(value) {
    if (!value || typeof value !== 'string') return '';
    if (value.charAt(0) !== '/' || value.indexOf('//') === 0) return '';
    if (/[:\\]/.test(value) || value.indexOf('..') !== -1) return '';
    if (value.indexOf('/safe-review/') !== 0) return '';
    if (value.indexOf('/safe-review/dir') === 0) return '';
    return value;
  }

  function configUrl(lot, baseHref) {
    var href = (lot && (lot.href_local || lot.href_live)) || '';
    if (!href) return '';
    try { return new URL('review-config.js', new URL(href, baseHref || location.href)).href; }
    catch (e) { return String(href).replace(/\/?$/, '/') + 'review-config.js'; }
  }

  global.SafeUnlock = {
    parseConfig: parseConfig,
    unlockConfig: unlockConfig,
    remember: remember,
    hasSessionKey: hasSessionKey,
    writeHandoff: writeHandoff,
    persistExisting: persistExisting,
    clearAllStored: clearAllStored,
    readStored: readStored,
    sessionName: sessionName,
    safeFromParam: safeFromParam,
    configUrl: configUrl,
    HANDOFF_MS: HANDOFF_MS
  };
})(typeof window !== 'undefined' ? window : globalThis);
