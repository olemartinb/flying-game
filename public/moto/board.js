// The leaderboards, seen from the phone. They live on the game's own site; anywhere else the game just plays without them.
// What goes up is the run's key presses and the name the player chose. A random id, kept on the device, ties their runs together.
export function cleanName(name) {
  const s = [...String(name ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
  return /[\p{L}\p{N}]/u.test(s) ? s : '';
}

export function boards(store) {
  let id = store.get('id');
  if (typeof id !== 'string') { id = [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('id', id); }
  const ask = async (level, body, run) => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000);
    try {
      const r = await fetch(!level ? 'api/records' : 'api/board?level=' + encodeURIComponent(level) + (run ? '&run=' + run : ''), { method: body ? 'POST' : 'GET', headers: { 'x-player': id, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body), signal: stop.signal });
      const out = await r.json(); if (!r.ok) return { error: String(out.error || 'Something went wrong.'), final: r.status < 500 && r.status !== 429 };
      return Array.isArray(out.rows) || typeof out.keys === 'string' || out.records ? out : { error: 'offline', offline: true };
    } catch { return { error: 'offline', offline: true }; } finally { clearTimeout(timer); }
  };
  return { top: level => ask(level), send: (level, run) => ask(level, run), run: (level, id) => ask(level, null, id), records: () => ask('') };
}
