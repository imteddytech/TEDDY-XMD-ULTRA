# TEDDY-XMD-ULTRA Frontend Launcher

This Heroku app downloads the **public** `imteddytech/Teddyxmdbackend` repository as a ZIP at runtime, extracts it under a hidden `.npm/xcache/.x1/.../.x50` directory, optionally copies a local `settings.js`, installs the backend dependencies, and starts its `index.js`.

No GitHub token is required. Set `SESSION_ID` in Heroku Config Vars if the backend uses it. Optional overrides: `BACKEND_REPO_OWNER`, `BACKEND_REPO_NAME`, and `BACKEND_REPO_BRANCH`.

The frontend itself has no obfuscator build step. The Heroku web process exposes `/` and `/health` and runs the backend as a child process.

**Dependency note:** if the backend's own `package.json` contains a Git-based dependency (for example `github:user/repo` or `git+https://...`), npm may still require Git. Those dependency declarations must be changed in the backend repository to compatible HTTPS package tarballs or published npm packages; the launcher cannot safely guess arbitrary Git refs.
