import { peerIdFor } from './protocol.js';

// The internet transport: WebRTC data channels via PeerJS, with the free public PeerJS broker only used to
// find each other by room code. Same shape as the transports in transport.js. Browser-only: PeerJS (window.Peer)
// is loaded by loadPeer the first time a player hosts or joins, never for offline play. Optional relay (TURN) servers
// for strict networks: set window.RRHR_ICE_SERVERS to an RTCIceServer list before the game starts.
const peerOptions = () => (globalThis.RRHR_ICE_SERVERS ? { config: { iceServers: globalThis.RRHR_ICE_SERVERS } } : {});

// The one external script, pinned to a version and checked by its hash (the browser refuses it if a byte differs).
export const PEERJS = {
  src: 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  integrity: 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR',
};
let peerLoad = null;

// Resolves window.Peer, adding the PeerJS script tag on the first call. Rejects with 'offline' if it cannot load (no
// internet, unpkg down, a changed file, past timeoutMs), so the screens show their usual "could not reach the
// internet" message; the next host or join tries again. With no document (tests, node) it rejects 'unsupported'.
export function loadPeer({ doc = globalThis.document, timeoutMs = 15000 } = {}) {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  if (!doc?.createElement) return Promise.reject(new Error('unsupported'));
  return (peerLoad ??= new Promise((resolve, reject) => {
    const s = doc.createElement('script');
    let timer = null;
    const done = err => {
      clearTimeout(timer); s.onload = s.onerror = null; peerLoad = null; // loaded: later calls find window.Peer
      if (!err && globalThis.Peer) { resolve(globalThis.Peer); return; }
      s.remove?.(); reject(new Error('offline'));
    };
    s.src = PEERJS.src; s.integrity = PEERJS.integrity; s.crossOrigin = 'anonymous'; s.async = true;
    s.onload = () => done(null);
    s.onerror = () => done(new Error('load'));
    timer = setTimeout(() => done(new Error('timeout')), timeoutMs);
    (doc.head ?? doc.documentElement ?? doc.body).appendChild(s);
  }));
}

// The Peer class to use: the one given (tests), else PeerJS, loaded now if it is not yet.
const peerClass = Peer => (Peer ? Promise.resolve(Peer) : loadPeer());

// Plain-word reasons for the join and host screens.
const reason = err => ({
  'peer-unavailable': 'no-host', 'unavailable-id': 'code-taken', network: 'offline', 'server-error': 'offline',
  'socket-error': 'offline', 'socket-closed': 'offline', 'browser-incompatible': 'unsupported',
}[err?.type] ?? 'failed');

function wrap(conn) {
  const peer = {
    id: conn.peer,
    send(msg) { if (conn.open) conn.send(msg); },
    onMessage(fn) { conn.on('data', fn); },
    onClose(fn) { conn.on('close', fn); },
    close() { conn.close(); },
  };
  return peer;
}

// Resolves once the broker has given us the room's id; rejects with 'code-taken' (pick another code) or 'offline'.
export async function createPeerHost(code, { Peer = globalThis.Peer } = {}) {
  Peer = await peerClass(Peer);
  return new Promise((resolve, reject) => {
    const p = new Peer(peerIdFor(code), peerOptions()), joins = [], leaves = [];
    let open = false;
    p.on('open', () => {
      open = true;
      resolve({ code, onJoin: fn => joins.push(fn), onLeave: fn => leaves.push(fn), close: () => p.destroy() });
    });
    p.on('connection', conn => {
      conn.on('open', () => { const peer = wrap(conn); for (const fn of joins) fn(peer); });
      conn.on('close', () => { for (const fn of leaves) fn(conn.peer); });
    });
    p.on('error', err => { if (!open) { p.destroy(); reject(new Error(reason(err))); } });
  });
}

// Resolves with the host's peer; rejects with 'no-host' (wrong code or the race is gone), 'offline' or 'timeout'.
export async function connectPeer(code, { Peer = globalThis.Peer, timeoutMs = 10000 } = {}) {
  Peer = await peerClass(Peer);
  return new Promise((resolve, reject) => {
    const p = new Peer(undefined, peerOptions());
    let done = false;
    const fail = why => { if (!done) { done = true; p.destroy(); reject(new Error(why)); } };
    const timer = setTimeout(() => fail('timeout'), timeoutMs);
    p.on('open', () => {
      const conn = p.connect(peerIdFor(code), { reliable: true, serialization: 'json' });
      conn.on('open', () => {
        if (done) return;
        done = true; clearTimeout(timer);
        const peer = wrap(conn);
        const close = peer.close;
        peer.close = () => { close(); p.destroy(); };
        resolve(peer);
      });
    });
    p.on('error', err => fail(reason(err)));
  });
}
