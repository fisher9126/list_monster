/* net.js — kết nối tới server BangBang (HTTP cho đăng nhập, WebSocket cho mọi thứ còn lại).
   Nếu trang không được phục vụ bởi server (vd GitHub Pages) thì net.online = false và game chạy chế độ một mình.
   Có thể trỏ tới server khác bằng ?server=https://ten-mien.com */
const params = new URLSearchParams(location.search);
const customBase = params.get('server');
const BASE = (customBase || (location.protocol === 'http:' || location.protocol === 'https:' ? location.origin : '')).replace(/\/$/, '');
const TOKEN_KEY = 'bb1.token';

export const net = {
  online: false, base: BASE, token: '', name: '', ws: null, ready: false, room: null, friends: { friends: [], inReq: [], outReq: [], recent: [] }, unread: 0,
  handlers: new Map(), pending: new Map(), seq: 1, retry: 0, wantOpen: false, saveTimer: 0, lastSave: null
};

const wsUrl = () => BASE.replace(/^http/, 'ws') + '/ws';
export function on(type, fn) { if (!net.handlers.has(type)) net.handlers.set(type, new Set()); net.handlers.get(type).add(fn); return () => net.handlers.get(type).delete(fn); }
const emit = (type, d) => { const s = net.handlers.get(type); if (s) for (const f of s) { try { f(d); } catch (e) { console.warn('[net]', type, e); } } };

export async function detect() {
  if (!BASE) { net.online = false; return false; }
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 3500);
    const r = await fetch(BASE + '/api/ping', { signal: ctl.signal }); clearTimeout(to);
    const j = await r.json(); net.online = !!(j && j.ok && j.game === 'bangbang');
  } catch { net.online = false; }
  return net.online;
}
async function post(path, body) {
  try { const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json(); }
  catch { return { ok: false, msg: 'Không kết nối được máy chủ.' }; }
}
export async function login(name, pw) { const r = await post('/api/login', { name, pw }); if (r.ok) setSession(r); return r; }
export async function register(name, pw) { const r = await post('/api/register', { name, pw }); if (r.ok) setSession(r); return r; }
export async function resume() {
  let t = ''; try { t = localStorage.getItem(TOKEN_KEY) || ''; } catch { /* bỏ qua */ }
  if (!t) return { ok: false }; const r = await post('/api/session', { token: t });
  if (r.ok) { r.token = t; setSession(r); } else { try { localStorage.removeItem(TOKEN_KEY); } catch { /* bỏ qua */ } }
  return r;
}
function setSession(r) { net.token = r.token; net.name = r.name; try { localStorage.setItem(TOKEN_KEY, r.token); } catch { /* bỏ qua */ } }
export function logout() {
  net.wantOpen = false; clearTimeout(net.saveTimer); net.saveTimer = 0; flushSave();
  if (net.token) post('/api/logout', { token: net.token });
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* bỏ qua */ }
  if (net.ws) { try { net.ws.close(); } catch { /* bỏ qua */ } } net.ws = null; net.ready = false; net.token = ''; net.name = ''; net.room = null;
}

/* ---- WebSocket ---- */
export function connect() {
  net.wantOpen = true;
  return new Promise((ok) => {
    let done = false; const fin = (v) => { if (!done) { done = true; ok(v); } };
    const ws = new WebSocket(wsUrl()); net.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: net.token }));
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'hello') {
        if (!m.ok) { fin(false); emit('kicked', { msg: 'Phiên đăng nhập không hợp lệ.' }); return; }
        net.ready = true; net.retry = 0; net.unread = m.unread || 0; net.friends = { friends: m.friends, inReq: m.inReq, outReq: m.outReq, recent: m.recent }; fin(m); emit('hello', m); return;
      }
      if (m.t === 'res') { const p = net.pending.get(m.id); if (p) { net.pending.delete(m.id); clearTimeout(p.to); p.ok(m); } return; }
      if (m.t === 'friends') net.friends = { friends: m.friends, inReq: m.inReq, outReq: m.outReq, recent: m.recent };
      if (m.t === 'mail_new') net.unread = m.n;
      if (m.t === 'room') net.room = m.room;
      if (m.t === 'room_cancel') { if (net.room) net.room.state = 'wait'; }
      if (m.t === 'kicked_room') net.room = null;
      if (m.t === 'presence') { const f = net.friends.friends.find((x) => x.name === m.name); if (f) f.st = m.st; }
      emit(m.t, m);
    };
    ws.onclose = () => {
      net.ready = false; net.room = null; emit('disconnected', {}); for (const [, p] of net.pending) { clearTimeout(p.to); p.ok({ ok: false, msg: 'Mất kết nối.' }); } net.pending.clear(); fin(false);
      if (net.wantOpen && net.retry < 6) { net.retry++; emit('reconnecting', net.retry); setTimeout(() => { if (net.wantOpen) connect(); }, 1500 * net.retry); }
      else if (net.wantOpen) emit('offline', {});
    };
    ws.onerror = () => {};
  });
}
export function send(t, d) { if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify({ t, ...(d || {}) })); }
export function req(t, d) {
  return new Promise((ok) => {
    if (!net.ws || net.ws.readyState !== 1) { ok({ ok: false, msg: 'Chưa kết nối máy chủ.' }); return; }
    const id = net.seq++, to = setTimeout(() => { net.pending.delete(id); ok({ ok: false, msg: 'Máy chủ không phản hồi.' }); }, 8000);
    net.pending.set(id, { ok, to }); net.ws.send(JSON.stringify({ t, id, ...(d || {}) }));
  });
}
setInterval(() => { if (net.ready) send('ping'); }, 20000);

/* ---- lưu tiến trình lên server (gom lại, tối đa mỗi 3 giây một lần) ---- */
export function saveSoon(save) {
  net.lastSave = save; if (net.saveTimer) return;
  net.saveTimer = setTimeout(() => { net.saveTimer = 0; flushSave(); }, 3000);
}
export function flushSave() { if (net.lastSave && net.ready) { send('save', { save: net.lastSave }); net.lastSave = null; } }
addEventListener('pagehide', flushSave); addEventListener('beforeunload', flushSave);

/* bỏ kết nối tại máy, không gọi server và không lưu gì thêm (dùng khi bị kick, mất kết nối) */
export function drop() {
  net.wantOpen = false; clearTimeout(net.saveTimer); net.saveTimer = 0; net.lastSave = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* bỏ qua */ }
  if (net.ws) { try { net.ws.close(); } catch { /* bỏ qua */ } } net.ws = null; net.ready = false; net.token = ''; net.name = ''; net.room = null;
}
