# TEDDY-XMD-ULTRA Frontend Launcher
Downloads the public `imteddytech/Teddyxmdbackend` archive at runtime, extracts it under a hidden 50-layer directory, installs backend dependencies, and launches `index.js`. No GitHub token is required.

The launcher detects GitHub-style dependencies in the backend `dependencies` and `optionalDependencies` and rewrites them to public codeload tarball URLs before npm installation. This avoids npm's Heroku `EALLOWGIT` rejection for public GitHub dependencies such as `github:eminentboy11/jxb-dist`. The repository's default branch is queried from GitHub when the dependency does not specify a ref.

Set `SESSION_ID` in Heroku Config Vars. Optional launcher overrides can be set manually: `BACKEND_REPO_OWNER`, `BACKEND_REPO_NAME`, `BACKEND_REPO_BRANCH`.
