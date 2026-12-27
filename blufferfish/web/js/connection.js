// The only bridge between the interface and the game. Both kinds take the same events and send the same messages.
globalThis.PUF = globalThis.PUF || {};
PUF.connect = {
  // Plays in this browser with the demo dealer. Used when there is no server, for example when you open index.html directly.
  demo(opts, onEvent) {
    const d = new PUF.DemoDealer({ ...opts, send: onEvent });
    d.run().catch(err => console.error(err));
    return { send: m => d.receive(m), close: () => d.stop(), demo: true };
  },
};

// Talks to the game server (server/main.py).
PUF.net = (() => {
  const base = () => new URL(PUF.config.server || './', location.href);
  const api = async (path, body) => {
    const r = await fetch(new URL('api/' + path, base()), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store', signal: AbortSignal.timeout?.(6000) });
    if (!r.ok) throw Object.assign(new Error('The server answered ' + r.status), { status: r.status });
    return r.json();
  };
  // Your seat in a room. Kept per browser tab, so a refresh brings you back, and two tabs can be two players.
  const seat = (code, token) => { try { const k = 'seat.' + code; if (token === undefined) return sessionStorage.getItem(k); token ? sessionStorage.setItem(k, token) : sessionStorage.removeItem(k); } catch { /* storage is off: a refresh takes a new seat */ } return null; };

  function join(code, hello, onEvent) {
    let ws, tries = 0, over = false, timer;
    const open = () => {
      clearTimeout(timer); if (over || ws?.readyState === 0 || ws?.readyState === 1) return;
      const url = new URL('ws/' + code, base()); url.protocol = url.protocol.replace('http', 'ws');
      const me = ws = new WebSocket(url);
      ws.onopen = () => me.send(JSON.stringify({ type: 'join', ...hello, token: seat(code) }));
      ws.onmessage = m => {
        const e = JSON.parse(m.data);
        if (e.type === 'welcome') { tries = 0; seat(code, e.token); }
        if (e.type === 'refused' || e.type === 'kicked') { over = true; seat(code, null); }
        onEvent(e);
      };
      ws.onclose = e => {
        if (over || me !== ws) return;
        if (e.code === 4000) { over = true; return onEvent({ type: 'elsewhere' }); }
        onEvent({ type: 'offline' }); timer = setTimeout(open, Math.min(5000, 400 * 2 ** tries++));
      };
    };
    const wake = () => { if (!document.hidden) open(); };          // phones drop the connection in the background
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake); open();
    return {
      send: m => ws.readyState === 1 && ws.send(JSON.stringify(m)),
      close(leave) { if (leave) { if (ws.readyState === 1) ws.send('{"type":"leave"}'); seat(code, null); } over = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); setTimeout(() => ws.close(), leave ? 300 : 0); },
    };
  }
  const ready = location.protocol.startsWith('http') ? api('status').then(s => !!s.ok, () => false) : Promise.resolve(false);
  return { ready, seat, join, create: o => api('rooms', o), look: code => api('rooms/' + code) };
})();
