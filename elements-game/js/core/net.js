// Downloads that survive a weak connection (mobile data outside, a busy home Wi-Fi, switching between the two):
// every request has a time limit, a failed or stalled one is tried again with growing pauses, and while the device
// reports that it is offline the game waits for the connection to come back instead of giving up.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const net = { slow: false, fails: 0, listeners: new Set() };
const tell = (s) => { for (const f of net.listeners) try { f(s); } catch (e) { /* */ } };
function waitOnline() {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) return Promise.resolve();
  tell('offline');
  return new Promise((res) => { const on = () => { removeEventListener('online', on); tell('online'); res(); }; addEventListener('online', on); });
}
// fetch with retries. A stall (no complete answer within `timeout`, which grows on each try) counts as a failure.
// An HTTP 404 is final (the file is not there); other errors are tried again, up to `tries` times.
export async function fetchRetry(url, { tries = 6, timeout = 40000, as = 'text' } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    await waitOnline();
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null, lim = timeout * (1 + i * 0.75);
    const t = setTimeout(() => ac?.abort(), lim);
    try {
      const r = await fetch(url, { signal: ac?.signal, cache: i ? 'reload' : 'default' });
      if (r.status === 404) { const e = new Error('404 ' + url); e.final = true; throw e; }
      if (!r.ok) throw new Error(r.status + ' ' + url);
      const out = as === 'json' ? await r.json() : as === 'blob' ? await r.blob() : as === 'buffer' ? await r.arrayBuffer() : await r.text();
      clearTimeout(t); if (i) { net.fails = Math.max(0, net.fails - 1); tell('ok'); }
      return out;
    } catch (e) {
      clearTimeout(t); last = e; if (e?.final) throw e;
      net.fails++; net.slow = true; tell('retry');
      if (i < tries - 1) await sleep(Math.min(12000, 800 * 2 ** i));
    }
  }
  throw last;
}
// a module import that is tried again on failure (a failed import is remembered by the browser, so each retry asks for
// the same file under a slightly different address)
export async function importRetry(href, tries = 5) {
  let last;
  for (let i = 0; i < tries; i++) {
    await waitOnline();
    try { return await import(i ? `${href}${href.includes('?') ? '&' : '?'}r=${i}` : href); }
    catch (e) { last = e; net.fails++; tell('retry'); if (i < tries - 1) await sleep(Math.min(12000, 1000 * 2 ** i)); }
  }
  throw last;
}
