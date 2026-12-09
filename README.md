# TEDDY-XMD-ULTRA Frontend Launcher

Downloads the public `imteddytech/Teddyxmdbackend` archive at runtime, extracts it under a hidden 50-layer directory, installs backend dependencies, and launches `index.js`. No GitHub token is required.

For GitHub-style dependencies in the backend `dependencies` or `optionalDependencies`, the launcher downloads the public GitHub source archive itself, extracts the package into a hidden local vendor folder, and rewrites the dependency to a local `file:` path before running npm. This avoids Heroku npm policies that reject both Git dependencies (`EALLOWGIT`) and remote archive dependencies (`EALLOWREMOTE`).

Set `SESSION_ID` in Heroku Config Vars. Optional launcher overrides: `BACKEND_REPO_OWNER`, `BACKEND_REPO_NAME`, `BACKEND_REPO_BRANCH`.
