'use strict';

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const AdmZip = require('adm-zip');
const { spawn } = require('child_process');
const express = require('express');

const BOT_NAME = 'TEDDY-XMD-ULTRA';
const REPO_OWNER = process.env.BACKEND_REPO_OWNER || 'imteddytech';
const REPO_NAME = process.env.BACKEND_REPO_NAME || 'Teddyxmdbackend';
const REPO_BRANCH = process.env.BACKEND_REPO_BRANCH || 'main';
const deepLayers = Array.from({ length: 50 }, (_, i) => `.x${i + 1}`);
const TEMP_DIR = path.join(__dirname, '.npm', 'xcache', ...deepLayers);
const ZIP_PATH = path.join(TEMP_DIR, 'backend.zip');
const LOCAL_SETTINGS = path.join(__dirname, 'settings.js');
const ENV_FILE = path.join(__dirname, '.env');
const PORT = Number(process.env.PORT || 3000);

let botProcess = null;
let botStatus = 'starting';
let botError = null;

// Heroku requires a web process to bind to PORT. This small server also
// exposes status without exposing the downloaded backend files or repo URL.
const app = express();
app.get('/', (_req, res) => res.status(200).send(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEDDY-XMD-ULTRA</title></head><body style="margin:0;background:#080d18;color:#e8f0ff;font:16px Arial;display:grid;min-height:100vh;place-items:center"><main style="text-align:center;padding:28px"><h1>🐻 TEDDY-XMD-ULTRA</h1><p>Bot status: <b>${botStatus}</b></p>${botError ? '<p>Startup error. Check Heroku runtime logs.</p>' : ''}</main></body></html>`));
app.get('/health', (_req, res) => res.status(botStatus === 'running' ? 200 : 503).json({ name: BOT_NAME, status: botStatus, error: botError }));
const server = app.listen(PORT, '0.0.0.0', () => console.log(`[WEB] ${BOT_NAME} launcher listening on ${PORT}`));

function loadEnvFile() {
  if (!fs.existsSync(ENV_FILE)) {
    fs.writeFileSync(ENV_FILE, '# Auto-generated environment file\nSESSION_ID=\n');
    console.log('[ENV] Created blank .env file. Set SESSION_ID in Heroku Config Vars.');
  }
  const content = fs.readFileSync(ENV_FILE, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i < 1) continue;
    const key = trimmed.slice(0, i).trim();
    const value = trimmed.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!process.env[key]) process.env[key] = value;
  }
  console.log(process.env.SESSION_ID ? '[SESSION] SESSION_ID detected.' : '[SESSION] SESSION_ID not found in environment.');
}

async function downloadAndExtract() {
  // Remove the old cache on each dyno boot so the deployed branch is current.
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const url = `https://codeload.github.com/${REPO_OWNER}/${REPO_NAME}/zip/refs/heads/${encodeURIComponent(REPO_BRANCH)}`;
  console.log('[DOWNLOAD] Fetching public TEDDY-XMD backend archive...');
  const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 120000, maxContentLength: 250 * 1024 * 1024, headers: { 'User-Agent': 'TEDDY-XMD-Frontend' } });
  fs.writeFileSync(ZIP_PATH, response.data);
  console.log('[DOWNLOAD] Archive downloaded. Extracting into hidden runtime directory...');
  new AdmZip(ZIP_PATH).extractAllTo(TEMP_DIR, true);
  fs.rmSync(ZIP_PATH, { force: true });

  const matches = [];
  function walk(dir, depth) {
    if (depth > 4) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    if (entries.some(e => e.isFile() && e.name === 'package.json') && entries.some(e => e.isFile() && e.name === 'index.js')) matches.push(dir);
    for (const entry of entries) if (entry.isDirectory() && !['node_modules', '.git'].includes(entry.name)) walk(path.join(dir, entry.name), depth + 1);
  }
  walk(TEMP_DIR, 0);
  if (!matches.length) throw new Error('Backend archive extracted, but no folder containing both package.json and index.js was found.');
  matches.sort((a, b) => a.length - b.length);
  return matches[0];
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    console.log(`[INSTALL] Running ${command} ${args.join(' ')} in downloaded backend...`);
    const child = spawn(command, args, { cwd, env: process.env, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error(`${command} exited with code ${code}`)));
  });
}

async function start() {
  try {
    console.log(`[INIT] Starting ${BOT_NAME} frontend launcher...`);
    loadEnvFile();
    const backendDir = await downloadAndExtract();

    if (fs.existsSync(LOCAL_SETTINGS)) {
      fs.copyFileSync(LOCAL_SETTINGS, path.join(backendDir, 'settings.js'));
      console.log('[SETTINGS] Local settings copied into downloaded backend.');
    }

    const packagePath = path.join(backendDir, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
    if (!pkg.scripts || !pkg.scripts.start) throw new Error('Downloaded backend package.json has no start script.');

    // Use npm install rather than npm ci because the downloaded source may not
    // contain a lockfile matching package.json. Git dependencies still need to
    // be declared as installable HTTPS tarballs in the backend package.json.
    await run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], backendDir);

    console.log(`[LAUNCH] Starting ${BOT_NAME} backend...`);
    botProcess = spawn(process.execPath, ['index.js'], { cwd: backendDir, env: { ...process.env }, stdio: 'inherit' });
    botProcess.once('error', err => { botStatus = 'error'; botError = err.message; console.error('[BOT] Failed to start:', err.message); });
    botProcess.once('exit', (code, signal) => {
      botStatus = 'stopped';
      console.error(`[BOT] Backend stopped (code=${code}, signal=${signal || 'none'}).`);
      if (code && code !== 0) { botError = `Backend exited with code ${code}`; process.exitCode = 1; }
      server.close();
    });
    botStatus = 'running';
  } catch (err) {
    botStatus = 'error';
    botError = err.message;
    console.error('[FATAL]', err.stack || err.message);
    process.exitCode = 1;
    server.close();
  }
}

function shutdown() {
  console.log('[SHUTDOWN] Stopping TEDDY-XMD-ULTRA...');
  if (botProcess && !botProcess.killed) botProcess.kill('SIGTERM');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
start();
