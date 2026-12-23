// Multiplayer over public MQTT brokers (secure WebSockets), so anyone with the link can play.
// Each player sends its own state about 15 times a second, plus events: shots (for drawing),
// hits (the shooter decides), deaths and pickups. Both brokers carry everything; duplicates
// are dropped. The room comes from the link: ...#crew is a separate arena "crew".
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const TOPIC = 'iron-pit-v1';
const TIMEOUT = 6000;

export const roomName = () => (decodeURIComponent(location.hash.slice(1)).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'main');

export async function createNet(onEvent) {
  const id = 'p' + Math.random().toString(36).slice(2, 10);
  const topic = `${TOPIC}/${roomName()}`;
  const peers = new Map();      // id -> { st, at, seen:Set }
  let seq = 0, clients = [];
  const net = {
    id, peers, room: roomName(),
    get connected() { return clients.some((c) => c.connected); },
    send(t, p) {
      const msg = JSON.stringify({ i: id, s: ++seq, t, p });
      for (const c of clients) if (c.connected) c.publish(topic, msg);
    },
  };
  function receive(buf) {
    if (buf.length > 4000) return;
    let m; try { m = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return; }
    if (!m || typeof m.i !== 'string' || m.i === id || m.i.length > 16 || !Number.isFinite(m.s) || typeof m.t !== 'string') return;
    let p = peers.get(m.i);
    if (!p) { p = { st: null, at: 0, seen: new Set(), last: 0 }; peers.set(m.i, p); }
    if (p.seen.has(m.s)) return;                       // the other broker's copy
    p.seen.add(m.s); if (p.seen.size > 200) p.seen.delete(p.seen.values().next().value);
    p.at = Date.now();
    if (m.t === 'st') { if (m.s <= p.last) return; p.last = m.s; p.st = m.p; }   // ignore late, older positions
    if (m.t === 'bye') { peers.delete(m.i); }
    onEvent(m.i, m.t, m.p);
  }
  try {
    const mqtt = (await import('../lib/mqtt.esm.js?v=202612231756')).default;
    clients = BROKERS.map((url) => {
      const c = mqtt.connect(url, { clientId: 'ip_' + id + '_' + Math.random().toString(36).slice(2, 6), clean: true, keepalive: 20, reconnectPeriod: 3000, connectTimeout: 8000 });
      c.on('connect', () => c.subscribe(topic));
      c.on('message', (_t, buf) => receive(buf));
      c.on('error', () => {});
      return c;
    });
  } catch (e) { /* offline: bots only */ }
  setInterval(() => {
    const now = Date.now();
    for (const [k, p] of peers) if (now - p.at > TIMEOUT) { peers.delete(k); onEvent(k, 'bye', null); }
  }, 1000);
  addEventListener('pagehide', () => net.send('bye'));
  addEventListener('hashchange', () => location.reload());
  return net;
}

// values from other players are untrusted
export const num = (v, lo, hi, d = 0) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, n) : '');
export const vec = (v, lim = 100) => (Array.isArray(v) && v.length === 3 ? v.map((x) => num(x, -lim, lim)) : [0, 0, 0]);
