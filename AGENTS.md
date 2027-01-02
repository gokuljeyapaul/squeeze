# AGENTS.md — squeeze

Browser driving game. Read `docs/BUILD_PLAN.md` first. Work test first, keep `docs/status.md` honest (never claim a check that did not run), one feature per pull request, no secrets or personal data.

- **Driving rules live in `core/sim.blood` only.** JavaScript never re-implements motion, contact or parking checks. After editing, run `bash scripts/build_core.sh` (Blood 0.0.19, clang 20) and commit `web/js/core-wasm.js` with it.
- **`web/` is the product.** No bundler, no network calls beyond its own files and the web font, no tracking. three.js is vendored at 0.180.0.
- **Effects must be measurable.** Each one has a check in `tests/effects.test.mjs` that compares it on and off, and each must cope with the lowest quality step in `view.js`.
- **New streets are data.** Add a pack JSON and list it in `web/packs/index.json`; format in `README.md`. `tests/packs.test.mjs` must prove each street can be finished. Never loosen the planner to pass a street; widen the street.
- **Story days are data too.** Add a pack under `stories` in `web/packs/index.json`; format in `README.md`. `tests/stories.test.mjs` must drive every one. Keep released day ids: players' progress is saved under them.
- **After any change under `web/`, run `node scripts/build_offline.mjs`.** It refreshes the fingerprints in `web/sw.js`, which installed copies use to update; a stale list stops the deploy.
- **Strings live in `web/js/copy.js`**, or in a pack, in the voice of `docs/PERSONALITY.md`. Fictional shop names only.
- `?test` exposes `window.game` for the browser suite. It adds no behaviour.
