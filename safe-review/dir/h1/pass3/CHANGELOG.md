# H1 Lane 3 viewer changes

## 2026-12-15 — Publish the current H1 viewer (portal 20.21), locked

- **What and why:** Jonah's Dec 15 go to publish the current local viewer. Every page now opens behind the SAFE passphrase gate. The page itself, its scripts, the report data and all imagery, stills, models and video are sealed with the lot key and opened in the browser only after the passphrase checks out.
- **Files and rebuild:** Each HTML file is a generic gate. `s/*.bin` holds the sealed pages and media under opaque names, `d/*.bin` the sealed report data, and `review-config.js` is unchanged. `vendor/hosted-gate.js` is the only plain script, and it holds no property data.
- **Hosted differences:** The live camera relay, the events feed and the local brand film need the local services. On this site they show the last saved still or "Live feed available in local viewer".

## 2026-12-09 — Keep Q&A clear of Cameras

- **What and why:** The floating Q&A button hides while the Cameras strip or expanded grid is open. It returns when Cameras closes.
- **Files and checks:** The Monitor script and its cache tag changed. Verified both camera layouts, closing and reopening Cameras, and Q&A on Community in desktop and phone Chromium.

## 2026-12-09 — Keep the hosted Monitor Samples clear

- **What and why:** The hosted Community panel explains where to find public updates. The camera strip shows saved stills or an explicit placeholder, never a live connection. On phones the expanded strip leaves room for Menu above its Sample label.
- **Files and rebuild:** Three Monitor/Devices scripts from the Lane 3 design freeze and their cache tags. No packaged data, answers, or unlock code changed.
- **Checks:** Verified both Samples in desktop and phone Chromium, including the phone label, with zero console errors, failed requests, or loopback requests.

## 2026-12-09 — Keep the passphrase form out of page transitions

- **What and why:** The encrypted shell shows “Opening SAFE…” instead of painting the passphrase form while the browser restores an existing session. If the session cannot be restored, the normal form appears.
- **Files and rebuild:** The encrypted HTML shells and both canvas engines carry the presentation state; preserve it in the upstream encrypted shell build. The design overlay does not manage these files. Key lookup, verification, decryption, sealing, and packaged data are unchanged.
- **Checks:** Reproduced the flash on the published baseline. Verified the fix in desktop and phone Chromium with delayed encrypted data, plus a fresh unlock, invalid saved session, and failed load. Checked the JavaScript-disabled notice.
