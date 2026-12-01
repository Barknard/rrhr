// RRHR service worker, for the PUBLISHED site only: tools/deploy.mjs copies this file into the built site with
// sw-manifest.json (every file of the build and its content hash), and only the published index.html registers it.
// The source folder served at home has neither, so nothing here ever runs there.
//
// The worker is a router; builds are data. Each build in the manifest is installed as ONE set: every file of the shell
// (the page, every module, the small data files) is fetched, checked against its hash and stored under
// its hash, and only then does the build become the current one. Files whose hash did not change are not fetched again.
//   - Every page load asks the network for version.txt (7 bytes, never cached). Same build: the whole page comes from
//     the cache, nothing else touches the network. A new build: it is installed whole before the page is served, so
//     the page that loads is the new build. If the new build cannot be installed whole, the page comes from the network,
//     as with no worker at all (never an old build once a new one is known). No network at all: the installed build.
//   - Each page (and each worker it starts) is pinned to the build it loaded with; every file it asks for afterwards
//     comes from that build, even after a newer build is installed for the next load. Never half old, half new.
//   - Audio, the gate video and the READMEs are cached the first time the game asks for them (whole, checked by hash).
//   - Nothing is stored that is not a whole 200 with the right hash. A range request is answered from the whole file.
//   - The registration uses updateViaCache 'none', so the browser always fetches this file itself fresh: a new sw.js
//     installs, takes over at once (skipWaiting + claim) and serves the pages that are open from their own pins.
//     To switch the worker off, publish a sw.js that unregisters itself and deletes the rrhr-sw-* caches.
const V = 'rrhr-sw-1';
const FILES = `${V}-files`, META = `${V}-meta`;
const SCOPE = new URL(self.registration.scope);
const BASE = SCOPE.pathname;
const NET = '-net'; // the pin of a page that runs from the network
const PROBE_MS = 4000, INSTALL_MS = 60000, PIN_GRACE_MS = 120000, PARALLEL = 12;
const site = path => new URL(path, SCOPE).href;
const keyOf = (path, hash) => `${site(path)}?sw-h=${hash}`;
const metaKey = name => `${SCOPE.origin}${BASE}__sw/${name}`;

let state = null; // { current, previous }
let pins = null;  // Map clientId -> { b: build, at: ms }
const builds = new Map(); // build -> manifest
let loading = null, installing = null, saving = Promise.resolve();

async function getMeta(name) {
  const r = await (await caches.open(META)).match(metaKey(name));
  return r ? r.json() : null;
}
async function putMeta(name, value) {
  await (await caches.open(META)).put(metaKey(name), new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } }));
}
const ready = () => (loading ??= (async () => {
  state = (await getMeta('state')) ?? { current: null, previous: null };
  pins = new Map(Object.entries((await getMeta('pins')) ?? {}));
})());
const savePins = () => (saving = saving.then(() => putMeta('pins', Object.fromEntries(pins))).catch(() => {}));
function pin(id, b) { if (id) { pins.set(id, { b, at: Date.now() }); return savePins(); } return Promise.resolve(); }
async function manifestOf(b) {
  if (!b || b === NET) return null;
  if (!builds.has(b)) { const m = await getMeta(`build-${b}`); if (m) builds.set(b, m); }
  return builds.get(b) ?? null;
}
const hashIn = (m, path) => m?.precache[path] ?? m?.lazy[path] ?? null;

async function digest(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  let s = '';
  for (const x of d) s += x.toString(16).padStart(2, '0');
  return s.slice(0, 20);
}

// A whole copy of `path` whose bytes hash to `hash`, as a fresh Response. The browser's own cache first (the first visit
// just loaded most of these), then the network at path?v=<hash>: Pages ignores the query, so it is the same file, but
// the CDN in front of Pages keys its cache by the whole address, so a copy it still holds from the last publish (it may,
// for up to its 10 minutes) is never what comes back. Throws if neither is right.
async function fetchVerified(path, hash) {
  for (const [url, cache] of [[site(path), 'force-cache'], [`${site(path)}?v=${hash}`, 'no-cache']]) {
    let r;
    try { r = await fetch(url, { cache, credentials: 'same-origin' }); } catch (e) { if (cache === 'no-cache') throw e; continue; }
    if (r.status !== 200) continue;
    const buf = await r.arrayBuffer();
    if ((await digest(buf)) === hash) return new Response(buf, { status: 200, headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } });
  }
  throw new Error(`${path}: no whole copy matching the build`);
}

// Installs the build the network's manifest names, whole, and makes it current. `expect` is the build version.txt named:
// a manifest that names another build means the site is mid-publish, so nothing is installed.
function installLatest(expect) {
  return (installing ??= (async () => {
    const r = await fetch(`${site('sw-manifest.json')}?v=${expect ?? Date.now()}`, { cache: 'no-store' }); // (the query: as above)
    if (r.status !== 200) throw new Error(`sw-manifest.json: ${r.status}`);
    const m = await r.json();
    if (typeof m?.build !== 'string' || typeof m.precache !== 'object' || typeof m.lazy !== 'object' || !m.precache['index.html']) throw new Error('bad manifest');
    if (expect && m.build !== expect) throw new Error(`the site is mid-publish (${expect} vs ${m.build})`);
    if (m.build === state.current && (await manifestOf(m.build))) return m;
    const files = await caches.open(FILES), todo = Object.entries(m.precache);
    let i = 0;
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      while (i < todo.length) {
        const [path, hash] = todo[i++];
        if (!(await files.match(keyOf(path, hash)))) await files.put(keyOf(path, hash), await fetchVerified(path, hash));
      }
    }));
    await putMeta(`build-${m.build}`, m);
    builds.set(m.build, m);
    if (state.current !== m.build) state = { current: m.build, previous: state.current };
    await putMeta('state', state);
    return m;
  })().finally(() => { installing = null; }));
}

// Drops pins of pages that are gone, then every build no page uses (the current and the one before stay), and every
// stored file no kept build names. Audio a kept build still names (same hash) stays.
async function tidy() {
  await ready();
  const live = new Set((await self.clients.matchAll({ includeUncontrolled: true, type: 'all' })).map(c => c.id));
  const old = Date.now() - PIN_GRACE_MS;
  for (const [id, p] of pins) if (!live.has(id) && p.at < old) pins.delete(id);
  await savePins();
  const keep = new Set([state.current, state.previous, ...[...pins.values()].map(p => p.b)].filter(b => b && b !== NET));
  const wanted = new Set();
  for (const b of keep) { const m = await manifestOf(b); if (m) for (const part of [m.precache, m.lazy]) for (const [p, h] of Object.entries(part)) wanted.add(keyOf(p, h)); }
  const files = await caches.open(FILES);
  for (const req of await files.keys()) if (!wanted.has(req.url)) await files.delete(req);
  const meta = await caches.open(META);
  for (const req of await meta.keys()) {
    const name = req.url.slice(metaKey('').length);
    if (name.startsWith('build-') && !keep.has(name.slice(6))) { await meta.delete(req); builds.delete(name.slice(6)); }
  }
}

async function probe() {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), PROBE_MS);
  try {
    const r = await fetch(`${site('version.txt')}?t=${Date.now()}`, { cache: 'no-store', signal: ctl.signal }); // past every cache
    return r.status === 200 ? (await r.text()).trim() : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

const timeout = (p, ms) => {
  let timer;
  return Promise.race([p, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), ms); })]).finally(() => clearTimeout(timer));
};
const fromNetwork = url => fetch(url, { cache: 'no-cache', credentials: 'same-origin' });

async function navigate(e) {
  await ready();
  const latest = await probe();
  let build = state.current;
  if (latest && latest !== build) {
    try { build = (await timeout(installLatest(latest), INSTALL_MS)).build; e.waitUntil(tidy().catch(() => {})); }
    catch { build = null; } // a new build is out but could not be installed whole: the network, never the old build
  }
  const m = await manifestOf(build);
  const page = m && (await (await caches.open(FILES)).match(keyOf('index.html', m.precache['index.html'])));
  e.waitUntil(pin(e.resultingClientId, page ? build : NET));
  return page ?? fromNetwork(e.request.url);
}

// A range request (the gate video) is answered from the whole stored file.
async function ranged(req, res) {
  const range = req.headers.get('range');
  if (!range) return res;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  const buf = await res.arrayBuffer(), size = buf.byteLength, type = res.headers.get('Content-Type') || 'application/octet-stream';
  if (!m || (m[1] === '' && m[2] === '')) return new Response(buf, { status: 200, headers: { 'Content-Type': type } });
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
}

// A copy the network gave an unpinned page, kept when it is whole and matches the current build (audio on first play).
async function keep(path, res) {
  const hash = hashIn(await manifestOf(state.current), path);
  if (!hash) return;
  const buf = await res.arrayBuffer();
  if ((await digest(buf)) === hash) await (await caches.open(FILES)).put(keyOf(path, hash), new Response(buf, { status: 200, headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' } }));
}

async function file(e, path) {
  await ready();
  const b = pins.get(e.clientId)?.b ?? null;
  if (e.resultingClientId && b) e.waitUntil(pin(e.resultingClientId, b)); // a worker the page starts runs the page's build
  const m = await manifestOf(b);
  if (!m) { // a page loaded before the worker, or from the network: as with no worker
    try {
      const res = await (b === NET ? fromNetwork(e.request.url) : fetch(e.request));
      if (res.status === 200 && !e.request.headers.has('range')) e.waitUntil(keep(path, res.clone()).catch(() => {}));
      return res;
    } catch (err) { // no network: the installed build's copy
      const hit = await (await caches.open(FILES)).match(keyOf(path, hashIn(await manifestOf(state.current), path)));
      if (hit) return ranged(e.request, hit);
      throw err;
    }
  }
  const hash = hashIn(m, path);
  if (!hash) return fetch(e.request); // not a file of this build
  const files = await caches.open(FILES);
  let res = await files.match(keyOf(path, hash));
  if (!res) {
    try { res = await fetchVerified(path, hash); await files.put(keyOf(path, hash), res.clone()); }
    catch { return m.lazy[path] ? fetch(e.request) : Response.error(); } // a module of another build would mix builds
  }
  return ranged(e.request, res);
}

self.addEventListener('install', e => e.waitUntil(ready().then(() => installLatest(null)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('rrhr-sw-') && !name.startsWith(`${V}-`)) await caches.delete(name);
  await self.clients.claim();
  await tidy();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(BASE)) return; // PeerJS, the broker: not ours
  let path;
  try { path = decodeURIComponent(url.pathname.slice(BASE.length)); } catch { return; }
  if (path === 'sw.js' || path === 'sw-manifest.json') return; // always the network
  if (req.mode === 'navigate') { if (path === '' || path === 'index.html') e.respondWith(navigate(e)); return; }
  e.respondWith(file(e, path));
});
