# H1 Lane 3 viewer changes

## 2026-12-09 — Keep the passphrase form out of page transitions

- **What and why:** The encrypted shell shows “Opening SAFE…” instead of painting the passphrase form while the browser restores an existing session. If the session cannot be restored, the normal form appears.
- **Files and rebuild:** The encrypted HTML shells and both canvas engines carry the presentation state; preserve it in the upstream encrypted shell build. The design overlay does not manage these files. Key lookup, verification, decryption, sealing, and packaged data are unchanged.
- **Checks:** Reproduced the flash on the published baseline. Verified the fix in desktop and phone Chromium with delayed encrypted data, plus a fresh unlock, invalid saved session, and failed load. Checked the JavaScript-disabled notice.
