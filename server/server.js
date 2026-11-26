/* BangBang server — chạy bằng Node.js 18+ (cần gói `ws`).
   Một tiến trình làm 4 việc: phục vụ file game (thư mục cha), API tài khoản, WebSocket (bạn bè, thư, chat, phòng, đấu),
   và trang admin tại /admin. Dữ liệu lưu ở server/data/db.json.
   Trong trận, chủ phòng chạy mô phỏng và gửi snapshot; server chỉ chuyển tiếp (relay). */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 3000;
const ROOT = path.resolve(__dirname, '..');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
fs.mkdirSync(DATA, { recursive: true });

/* ---------------- lưu trữ ---------------- */
const DB_FILE = path.join(DATA, 'db.json');
let db = { accounts: {}, admin: null, sessions: {}, mailSeq: 1 };
try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch { /* lần chạy đầu */ }
let dirty = false;
const touch = () => { dirty = true; };
function flush() {
  if (!dirty) return; dirty = false;
  const tmp = DB_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, DB_FILE);
}
setInterval(flush, 2000);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });

function hashPw(pw, salt) { salt = salt || crypto.randomBytes(12).toString('hex'); return { salt, hash: crypto.scryptSync(pw, salt, 32).toString('hex') }; }
function checkPw(pw, rec) {
  if (!rec) return false; const h = crypto.scryptSync(pw, rec.salt, 32), b = Buffer.from(rec.hash, 'hex');
  return b.length === h.length && crypto.timingSafeEqual(h, b);
}
const argAt = process.argv.indexOf('--set-admin-password');
if (argAt > 0 && process.argv[argAt + 1]) { db.admin = hashPw(process.argv[argAt + 1]); dirty = true; flush(); console.log('Đã đặt lại mật khẩu admin.'); process.exit(0); }
if (!db.admin) {
  const pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
  db.admin = hashPw(pw); touch(); flush();
  console.log('==========================================================');
  console.log(' MẬT KHẨU ADMIN LẦN ĐẦU: ' + pw + '   (vào /admin rồi đổi ngay)');
  console.log('==========================================================');
}

const keyOf = (n) => String(n || '').trim().toLowerCase();
const getAcc = (n) => db.accounts[keyOf(n)];
const today = () => new Date().toISOString().slice(0, 10);
const NAME_RE = /^[\p{L}\p{N}_.\- ]{3,16}$/u;

/* ---------------- tiện ích ---------------- */
const ipOf = (req) => (TRUST_PROXY && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress) || '?';
const hits = new Map();
function limited(ip, max, ms) {
  const now = Date.now(), h = hits.get(ip) || { n: 0, t: now };
  if (now - h.t > ms) { h.n = 0; h.t = now; } h.n++; hits.set(ip, h); return h.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h.t > 600000) hits.delete(k); }, 60000);
const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function readBody(req, max = 300000) {
  return new Promise((ok, bad) => {
    let s = '', n = 0; req.on('data', (c) => { n += c.length; if (n > max) { bad(new Error('too big')); req.destroy(); } else s += c; });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { bad(e); } }); req.on('error', bad);
  });
}

/* ---------------- phiên đăng nhập ---------------- */
const SESSION_MS = 30 * 86400000;
function newSession(name) { const t = crypto.randomBytes(24).toString('hex'); db.sessions[t] = { name, at: Date.now() }; touch(); return t; }
function sessionUser(t) {
  const s = db.sessions[t]; if (!s) return null; if (Date.now() - s.at > SESSION_MS) { delete db.sessions[t]; touch(); return null; }
  return getAcc(s.name) || null;
}
const adminTokens = new Map();

/* ---------------- trực tuyến, thư, bạn bè ---------------- */
const online = new Map();            // tên thường -> ws
const userRoom = new Map();          // tên thường -> id phòng
const rooms = new Map();
const chatLog = [];
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const toUser = (n, o) => send(online.get(keyOf(n)), o);
const unread = (a) => a.mail.filter((m) => !m.claimed).length;
function statusOf(n) {
  if (!online.has(keyOf(n))) return 'offline';
  const r = rooms.get(userRoom.get(keyOf(n))); return r ? (r.state === 'play' ? 'match' : 'room') : 'online';
}
function friendsPayload(a) {
  const f = (list) => list.map((n) => { const x = getAcc(n); return { name: x ? x.name : n, lv: x && x.save ? x.save.lv || 1 : 1, st: statusOf(n) }; });
  return { friends: f(a.friends), inReq: a.inReq.map((n) => (getAcc(n) || { name: n }).name), outReq: a.outReq.map((n) => (getAcc(n) || { name: n }).name), recent: f(a.recent || []) };
}
const pushFriends = (n) => { const a = getAcc(n); if (a && online.has(keyOf(n))) toUser(n, { t: 'friends', ...friendsPayload(a) }); };
function presence(n) { const a = getAcc(n); if (a) for (const f of a.friends) toUser(f, { t: 'presence', name: a.name, st: statusOf(n) }); }
function giveMail(a, o) {
  a.mail.unshift({ id: db.mailSeq++, title: String(o.title || 'Quà tặng').slice(0, 60), body: String(o.body || '').slice(0, 300), from: String(o.from || 'Hệ thống').slice(0, 20), reward: sanitizeReward(o.reward || {}), at: Date.now(), claimed: false });
  if (a.mail.length > 80) a.mail.length = 80; touch(); toUser(a.name, { t: 'mail_new', n: unread(a) });
}
const REWARD_KEYS = ['xu', 'gold', 'dia', 'exp', 'cb', 'cg', 'stone', 'book', 'stam', 'bexp', 'bxu'];
function sanitizeReward(r) { const o = {}; for (const k of REWARD_KEYS) { const v = Math.floor(+r[k] || 0); if (v > 0) o[k] = Math.min(v, 100000000); } return o; }

/* ---------------- phòng ---------------- */
const TIMERS = Symbol('timers');
function roomId() { let id; do { id = 1000 + Math.floor(Math.random() * 9000); } while (rooms.has(id)); return id; }
function blankSlots(size) { const mk = () => Array.from({ length: 3 }, (_, i) => ({ k: i < size ? 'empty' : 'off' })); return { blue: mk(), red: mk() }; }
function createRoom(host, o) {
  const size = clamp(o.size || 3, 1, 3) | 0 || 3;
  const r = { id: roomId(), name: String(o.name || 'Phòng của ' + host.name).slice(0, 30), host: host.name, size, goal: [15, 25, 40].includes(+o.goal) ? +o.goal : 25, time: [3, 4, 5].includes(+o.time) ? +o.time : 4, priv: !!o.priv, state: 'wait', slots: blankSlots(size), pickEnd: 0, m: null, [TIMERS]: [], botN: 0 };
  rooms.set(r.id, r); seat(r, host, 'blue', 0); return r;
}
function seat(r, acc, side, i) {
  r.slots[side][i] = { k: 'human', name: acc.name, lv: acc.save ? acc.save.lv || 1 : 1, tank: null, mods: null, ready: false };
  userRoom.set(keyOf(acc.name), r.id);
}
const humans = (r) => ['blue', 'red'].flatMap((s) => r.slots[s]).filter((x) => x.k === 'human');
const occupied = (r, side) => r.slots[side].filter((x) => x.k === 'human' || x.k === 'bot').length;
function roomPub(r) {
  const cl = (x) => (x.k === 'human' ? { k: 'human', name: x.name, lv: x.lv, tank: x.tank, ready: x.ready } : x.k === 'bot' ? { k: 'bot', name: x.name } : { k: x.k });
  return { id: r.id, name: r.name, host: r.host, size: r.size, goal: r.goal, time: r.time, priv: r.priv, state: r.state, pickEnd: r.pickEnd, slots: { blue: r.slots.blue.map(cl), red: r.slots.red.map(cl) } };
}
function pushRoom(r) { const p = { t: 'room', room: roomPub(r) }; for (const h of humans(r)) toUser(h.name, p); }
function clearTimers(r) { for (const t of r[TIMERS]) clearTimeout(t); r[TIMERS] = []; }
function cancelRoundSetup(r, why) {
  clearTimers(r); r.state = 'wait'; r.m = null; r.pickEnd = 0; for (const h of humans(r)) h.ready = false;
  for (const h of humans(r)) toUser(h.name, { t: 'room_cancel', why: why || '' }); pushRoom(r);
}
function dropRoom(r) { clearTimers(r); rooms.delete(r.id); for (const [k, v] of userRoom) if (v === r.id) userRoom.delete(k); }
function leaveRoom(name, reason) {
  const k = keyOf(name), r = rooms.get(userRoom.get(k)); userRoom.delete(k); if (!r) return;
  let wasHost = r.host.toLowerCase() === k;
  for (const side of ['blue', 'red']) r.slots[side].forEach((x, i) => { if (x.k === 'human' && keyOf(x.name) === k) r.slots[side][i] = { k: 'empty' }; });
  const rest = humans(r);
  if (!rest.length) { dropRoom(r); return; }
  if (r.state === 'play' && r.m && keyOf(r.m.host) === k) { endMatch(r, null, true, 'Chủ phòng đã thoát, trận kết thúc.'); }
  else if (r.state === 'play' && r.m) toUser(r.m.host, { t: 'pdrop', name });
  else if (r.state === 'pick' || r.state === 'count') cancelRoundSetup(r, `${name} đã rời phòng.`);
  if (wasHost) r.host = rest[0].name;
  pushRoom(r);
}
function joinRoom(acc, id, force) {
  const r = rooms.get(+id); if (!r) return { ok: false, msg: 'Không tìm thấy phòng.' };
  if (userRoom.get(keyOf(acc.name)) === r.id) return { ok: true, room: roomPub(r) };
  if (r.state !== 'wait') return { ok: false, msg: 'Phòng đang đấu hoặc đang chuẩn bị.' };
  leaveRoom(acc.name);
  const cnt = { blue: occupied(r, 'blue'), red: occupied(r, 'red') }, order = cnt.blue <= cnt.red ? ['blue', 'red'] : ['red', 'blue'];
  for (const side of order) { const i = r.slots[side].findIndex((x) => x.k === 'empty'); if (i >= 0) { seat(r, acc, side, i); pushRoom(r); return { ok: true, room: roomPub(r) }; } }
  return { ok: false, msg: 'Phòng đã đầy.' };
}
function sanitizeMods(m) {
  m = m || {}; const g = (k, lo, hi, d) => clamp(m[k] === undefined ? d : m[k], lo, hi);
  return { hp: g('hp', .5, 8, 1), atk: g('atk', .5, 8, 1), def: g('def', 0, 200, 0), spd: g('spd', .5, 2, 1), aspd: g('aspd', .5, 2.5, 1), cdq: g('cdq', .3, 1, 1), cde: g('cde', .3, 1, 1), rage: g('rage', .5, 3, 1) };
}
function startCount(r) {
  clearTimers(r); const hs = humans(r);
  r.state = 'count'; pushRoom(r);
  const plan = [];
  [['blue', 0], ['red', 1]].forEach(([side, team]) => r.slots[side].forEach((x, i) => {
    if (x.k === 'human') plan.push({ team, slot: i, kind: 'human', name: x.name, tank: x.tank || null, mods: x.mods || sanitizeMods(), lv: x.lv });
    else if (x.k === 'bot') plan.push({ team, slot: i, kind: 'bot', name: x.name, tank: null, mods: null, lv: 1 });
  }));
  const host = r.host, seed = Math.floor(Math.random() * 1e9);
  r.m = { host, plan, seed };
  for (const h of hs) { const a = getAcc(h.name); if (a) { a.recent = [...new Set([...hs.map((z) => z.name).filter((n) => keyOf(n) !== keyOf(a.name)), ...(a.recent || [])])].slice(0, 20); } }
  touch();
  const all = (o) => { for (const h of humans(r)) toUser(h.name, o); };
  all({ t: 'prep', plan, seed, host, goal: r.goal, time: r.time * 60, roomId: r.id });
  r[TIMERS].push(setTimeout(() => all({ t: 'count', n: 3 }), 2000), setTimeout(() => all({ t: 'count', n: 2 }), 3000), setTimeout(() => all({ t: 'count', n: 1 }), 4000),
    setTimeout(() => { r.state = 'play'; all({ t: 'go' }); pushRoom(r); }, 5000));
}
function endMatch(r, out, abort, msg) {
  clearTimers(r); r.state = 'wait'; r.m = null; for (const h of humans(r)) h.ready = false;
  for (const h of humans(r)) toUser(h.name, { t: 'mend', out, abort: !!abort, msg: msg || '' }); pushRoom(r);
}

/* ---------------- WebSocket ---------------- */
function onMsg(ws, msg) {
  const acc = ws.acc, id = msg.id, res = (o) => send(ws, { t: 'res', id, ...o });
  const r = rooms.get(userRoom.get(keyOf(acc.name)));
  switch (msg.t) {
    case 'ping': return send(ws, { t: 'pong' });
    case 'save': {
      if (!msg.save || typeof msg.save !== 'object') return;
      const s = JSON.stringify(msg.save); if (s.length > 300000) return;
      acc.save = msg.save; touch(); return;
    }
    case 'pw_change': {
      if (!checkPw(String(msg.old || ''), acc)) return res({ ok: false, msg: 'Sai mật khẩu hiện tại.' });
      const np = String(msg.pw || ''); if (np.length < 4 || np.length > 64) return res({ ok: false, msg: 'Mật khẩu mới cần 4–64 ký tự.' });
      Object.assign(acc, hashPw(np)); touch(); return res({ ok: true });
    }
    case 'mail_list': return res({ ok: true, mail: acc.mail.slice(0, 50) });
    case 'mail_claim': {
      const m = acc.mail.find((x) => x.id === +msg.mid); if (!m) return res({ ok: false, msg: 'Không tìm thấy thư.' });
      if (m.claimed) return res({ ok: false, msg: 'Thư này đã nhận rồi.' });
      m.claimed = true; touch(); return res({ ok: true, reward: m.reward, n: unread(acc) });
    }
    case 'mail_claim_all': {
      const tot = {}; let c = 0;
      for (const m of acc.mail) if (!m.claimed) { m.claimed = true; c++; for (const k of Object.keys(m.reward)) tot[k] = (tot[k] || 0) + m.reward[k]; }
      touch(); return res({ ok: true, reward: tot, count: c, n: 0 });
    }
    case 'mail_del': { acc.mail = acc.mail.filter((x) => !(x.id === +msg.mid && x.claimed)); touch(); return res({ ok: true }); }
    case 'friends': return res({ ok: true, ...friendsPayload(acc) });
    case 'friend_add': {
      const o = getAcc(msg.name); if (!o) return res({ ok: false, msg: 'Không có người chơi này.' });
      if (o === acc) return res({ ok: false, msg: 'Không thể kết bạn với chính mình.' });
      if (acc.friends.includes(keyOf(o.name))) return res({ ok: false, msg: 'Hai bạn đã là bạn bè.' });
      if (acc.friends.length >= 100) return res({ ok: false, msg: 'Danh sách bạn bè đã đầy (100).' });
      if (acc.inReq.includes(keyOf(o.name))) { befriend(acc, o); return res({ ok: true, msg: `Đã kết bạn với ${o.name}.`, ...friendsPayload(acc) }); }
      if (!o.inReq.includes(keyOf(acc.name))) { o.inReq.push(keyOf(acc.name)); acc.outReq.push(keyOf(o.name)); touch(); }
      toUser(o.name, { t: 'req', from: acc.name }); pushFriends(o.name); return res({ ok: true, msg: `Đã gửi lời mời tới ${o.name}.`, ...friendsPayload(acc) });
    }
    case 'friend_accept': {
      const o = getAcc(msg.name); if (!o || !acc.inReq.includes(keyOf(o.name))) return res({ ok: false, msg: 'Không có lời mời này.' });
      befriend(acc, o); return res({ ok: true, ...friendsPayload(acc) });
    }
    case 'friend_decline': {
      const o = getAcc(msg.name); if (o) { acc.inReq = acc.inReq.filter((x) => x !== keyOf(o.name)); o.outReq = o.outReq.filter((x) => x !== keyOf(acc.name)); touch(); pushFriends(o.name); }
      return res({ ok: true, ...friendsPayload(acc) });
    }
    case 'friend_remove': {
      const o = getAcc(msg.name); if (o) { acc.friends = acc.friends.filter((x) => x !== keyOf(o.name)); o.friends = o.friends.filter((x) => x !== keyOf(acc.name)); touch(); pushFriends(o.name); }
      return res({ ok: true, ...friendsPayload(acc) });
    }
    case 'friend_gift': {
      const o = getAcc(msg.name); if (!o || !acc.friends.includes(keyOf(o.name))) return res({ ok: false, msg: 'Chỉ tặng được cho bạn bè.' });
      acc.giftDay = acc.giftDay || {}; if (acc.giftDay[keyOf(o.name)] === today()) return res({ ok: false, msg: 'Hôm nay bạn đã tặng người này rồi.' });
      acc.giftDay[keyOf(o.name)] = today(); giveMail(o, { title: 'Quà từ bạn bè', body: `${acc.name} tặng bạn 5 thể lực.`, from: acc.name, reward: { stam: 5 } });
      return res({ ok: true, msg: `Đã tặng ${o.name} 5 thể lực.` });
    }
    case 'chat': {
      const text = String(msg.text || '').trim().slice(0, 120); if (!text) return;
      if (acc.muted) return res({ ok: false, msg: 'Bạn đang bị cấm chat.' });
      if (msg.ch === 'world') {
        const now = Date.now(); if (now - (ws.lastWorld || 0) < 30000) return res({ ok: false, msg: `Chat Thế Giới phải chờ ${Math.ceil((30000 - (now - ws.lastWorld)) / 1000)} giây.` });
        ws.lastWorld = now; const o = { t: 'chat', ch: 'world', from: acc.name, text }; chatLog.push(o); if (chatLog.length > 40) chatLog.shift();
        for (const w of online.values()) send(w, o); return res({ ok: true });
      }
      if (msg.ch === 'priv') {
        const to = getAcc(msg.to); if (!to || !online.has(keyOf(to.name))) return res({ ok: false, msg: 'Người này không trực tuyến.' });
        const o = { t: 'chat', ch: 'priv', from: acc.name, to: to.name, text }; toUser(to.name, o); send(ws, o); return res({ ok: true });
      }
      if (msg.ch === 'team') {
        if (!r) return res({ ok: false, msg: 'Bạn chưa ở trong phòng nào.' });
        const o = { t: 'chat', ch: 'team', from: acc.name, text }; for (const h of humans(r)) toUser(h.name, o); return res({ ok: true });
      }
      return res({ ok: false, msg: 'Kênh không hợp lệ.' });
    }
    case 'room_list': return res({ ok: true, rooms: [...rooms.values()].filter((x) => !x.priv).map((x) => ({ id: x.id, name: x.name, host: x.host, size: x.size, goal: x.goal, time: x.time, state: x.state, n: humans(x).length, bots: ['blue', 'red'].flatMap((s) => x.slots[s]).filter((z) => z.k === 'bot').length })) });
    case 'room_create': { if (r) leaveRoom(acc.name); const nr = createRoom(acc, msg); pushRoom(nr); return res({ ok: true, room: roomPub(nr) }); }
    case 'room_join': return res(joinRoom(acc, msg.id));
    case 'room_leave': leaveRoom(acc.name); return res({ ok: true });
    case 'room_me': return res({ ok: true, room: r ? roomPub(r) : null });
    case 'room_cfg': {
      if (!r || keyOf(r.host) !== keyOf(acc.name) || r.state !== 'wait') return res({ ok: false, msg: 'Chỉ chủ phòng chỉnh được khi đang chờ.' });
      if (msg.size) {
        const size = clamp(msg.size, 1, 3) | 0;
        for (const side of ['blue', 'red']) for (let i = size; i < 3; i++) if (r.slots[side][i].k === 'human') return res({ ok: false, msg: 'Có người đang ở ô sẽ bị bỏ. Hãy chuyển họ sang ô khác trước.' });
        for (const side of ['blue', 'red']) for (let i = 0; i < 3; i++) { const x = r.slots[side][i]; if (i >= size) { if (x.k !== 'human') r.slots[side][i] = { k: 'off' }; } else if (x.k === 'off') r.slots[side][i] = { k: 'empty' }; }
        r.size = size;
      }
      if ([15, 25, 40].includes(+msg.goal)) r.goal = +msg.goal; if ([3, 4, 5].includes(+msg.time)) r.time = +msg.time;
      if (typeof msg.name === 'string' && msg.name.trim()) r.name = msg.name.trim().slice(0, 30); if (msg.priv !== undefined) r.priv = !!msg.priv;
      pushRoom(r); return res({ ok: true });
    }
    case 'room_slot': {
      if (!r || keyOf(r.host) !== keyOf(acc.name) || r.state !== 'wait') return res({ ok: false, msg: 'Chỉ chủ phòng làm được khi đang chờ.' });
      const side = msg.side === 'red' ? 'red' : 'blue', i = clamp(msg.i, 0, 2) | 0, x = r.slots[side][i];
      if (msg.act === 'bot' && x.k === 'empty') { r.botN++; r.slots[side][i] = { k: 'bot', name: 'Bot ' + r.botN }; }
      else if (msg.act === 'clear' && x.k === 'bot') r.slots[side][i] = { k: 'empty' };
      else if (msg.act === 'lock' && x.k === 'empty') r.slots[side][i] = { k: 'lock' };
      else if (msg.act === 'unlock' && x.k === 'lock') r.slots[side][i] = { k: 'empty' };
      else if (msg.act === 'kick' && x.k === 'human' && keyOf(x.name) !== keyOf(acc.name)) { const n = x.name; leaveRoom(n); toUser(n, { t: 'kicked_room' }); return res({ ok: true }); }
      else return res({ ok: false, msg: 'Không làm được thao tác này.' });
      pushRoom(r); return res({ ok: true });
    }
    case 'room_move': {
      if (!r || r.state !== 'wait') return res({ ok: false, msg: 'Không đổi chỗ được lúc này.' });
      const side = msg.side === 'red' ? 'red' : 'blue', i = clamp(msg.i, 0, 2) | 0;
      if (r.slots[side][i].k !== 'empty') return res({ ok: false, msg: 'Ô này không trống.' });
      for (const s of ['blue', 'red']) r.slots[s].forEach((x, j) => { if (x.k === 'human' && keyOf(x.name) === keyOf(acc.name)) r.slots[s][j] = { k: 'empty' }; });
      seat(r, acc, side, i); pushRoom(r); return res({ ok: true });
    }
    case 'room_invite': {
      if (!r) return res({ ok: false, msg: 'Bạn chưa ở trong phòng.' });
      const o = getAcc(msg.name); if (!o || !acc.friends.includes(keyOf(o.name))) return res({ ok: false, msg: 'Chỉ mời được bạn bè.' });
      if (!online.has(keyOf(o.name))) return res({ ok: false, msg: `${o.name} đang ngoại tuyến.` });
      toUser(o.name, { t: 'invite', from: acc.name, roomId: r.id, roomName: r.name }); return res({ ok: true, msg: `Đã mời ${o.name}.` });
    }
    case 'room_start': {
      if (!r || keyOf(r.host) !== keyOf(acc.name) || r.state !== 'wait') return res({ ok: false, msg: 'Chỉ chủ phòng bắt đầu được.' });
      if (!occupied(r, 'blue') || !occupied(r, 'red')) return res({ ok: false, msg: 'Mỗi phe cần ít nhất 1 người hoặc bot.' });
      r.state = 'pick'; r.pickEnd = Date.now() + 30000; for (const h of humans(r)) { h.ready = false; h.tank = null; }
      clearTimers(r); r[TIMERS].push(setTimeout(() => { if (r.state === 'pick') startCount(r); }, 31000));
      pushRoom(r); return res({ ok: true });
    }
    case 'pick_set': {
      if (!r || r.state !== 'pick') return res({ ok: false });
      for (const side of ['blue', 'red']) for (const x of r.slots[side]) if (x.k === 'human' && keyOf(x.name) === keyOf(acc.name)) { x.tank = String(msg.tank || '').slice(0, 40); x.mods = sanitizeMods(msg.mods); x.ready = false; }
      pushRoom(r); return res({ ok: true });
    }
    case 'pick_ready': {
      if (!r || r.state !== 'pick') return res({ ok: false });
      for (const side of ['blue', 'red']) for (const x of r.slots[side]) if (x.k === 'human' && keyOf(x.name) === keyOf(acc.name) && x.tank) x.ready = !!msg.on;
      if (humans(r).every((h) => h.ready)) startCount(r); else pushRoom(r);
      return res({ ok: true });
    }
    case 'in': { if (r && r.state === 'play' && r.m && keyOf(r.m.host) !== keyOf(acc.name)) toUser(r.m.host, { t: 'in', from: acc.name, d: msg.d }); return; }
    case 'snap': { if (r && r.state === 'play' && r.m && keyOf(r.m.host) === keyOf(acc.name)) for (const h of humans(r)) if (keyOf(h.name) !== keyOf(acc.name)) toUser(h.name, { t: 'snap', d: msg.d }); return; }
    case 'mend': { if (r && r.state === 'play' && r.m && keyOf(r.m.host) === keyOf(acc.name)) endMatch(r, msg.out, false, ''); return; }
    default: return;
  }
}
function befriend(a, b) {
  const ka = keyOf(a.name), kb = keyOf(b.name);
  for (const [x, y, kx, ky] of [[a, b, ka, kb], [b, a, kb, ka]]) { x.inReq = x.inReq.filter((n) => n !== ky); x.outReq = x.outReq.filter((n) => n !== ky); if (!x.friends.includes(ky)) x.friends.push(ky); }
  touch(); pushFriends(a.name); pushFriends(b.name);
}

/* ---------------- HTTP: API người chơi ---------------- */
async function api(req, res, p) {
  const ip = ipOf(req);
  if (p === '/api/ping') return json(res, 200, { ok: true, game: 'bangbang', v: 1, online: online.size });
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  let b; try { b = await readBody(req); } catch { return json(res, 400, { ok: false, msg: 'Dữ liệu không hợp lệ.' }); }
  if (p === '/api/register') {
    if (limited(ip, 8, 60000)) return json(res, 429, { ok: false, msg: 'Thử lại sau ít phút.' });
    const name = String(b.name || '').trim(), pw = String(b.pw || '');
    if (!NAME_RE.test(name)) return json(res, 200, { ok: false, msg: 'Tên đăng nhập 3–16 ký tự, chỉ gồm chữ, số, dấu cách và _ . -' });
    if (pw.length < 4 || pw.length > 64) return json(res, 200, { ok: false, msg: 'Mật khẩu cần 4–64 ký tự.' });
    if (getAcc(name)) return json(res, 200, { ok: false, msg: 'Tên này đã có người dùng.' });
    const a = { name, ...hashPw(pw), created: Date.now(), last: Date.now(), banned: false, banReason: '', muted: false, save: null, friends: [], inReq: [], outReq: [], recent: [], mail: [], patches: [], giftDay: {} };
    db.accounts[keyOf(name)] = a;
    giveMail(a, { title: 'Chào mừng tới BangBang!', body: 'Quà tặng tân thủ dành cho bạn.', reward: { xu: 1000, gold: 20, stone: 3 } });
    touch(); return json(res, 200, { ok: true, token: newSession(a.name), name: a.name, save: null });
  }
  if (p === '/api/login') {
    if (limited(ip, 12, 60000)) return json(res, 429, { ok: false, msg: 'Thử lại sau ít phút.' });
    const a = getAcc(b.name); if (!a || !checkPw(String(b.pw || ''), a)) return json(res, 200, { ok: false, msg: 'Sai tên hoặc mật khẩu.' });
    if (a.banned) return json(res, 200, { ok: false, msg: 'Tài khoản bị khóa' + (a.banReason ? ': ' + a.banReason : '.') });
    a.last = Date.now(); touch(); return json(res, 200, { ok: true, token: newSession(a.name), name: a.name, save: a.save });
  }
  if (p === '/api/session') {
    const a = sessionUser(String(b.token || '')); if (!a) return json(res, 200, { ok: false });
    if (a.banned) return json(res, 200, { ok: false, msg: 'Tài khoản bị khóa.' });
    a.last = Date.now(); touch(); return json(res, 200, { ok: true, name: a.name, save: a.save });
  }
  if (p === '/api/logout') { delete db.sessions[String(b.token || '')]; touch(); return json(res, 200, { ok: true }); }
  return json(res, 404, { ok: false });
}

/* ---------------- HTTP: API admin ---------------- */
function adminAuth(req) {
  const t = String(req.headers.authorization || '').replace(/^Bearer /, ''), s = adminTokens.get(t);
  if (!s || Date.now() - s > 12 * 3600000) { adminTokens.delete(t); return false; } return true;
}
function userView(a) {
  const s = a.save || {};
  return { name: a.name, created: a.created, last: a.last, banned: a.banned, banReason: a.banReason, muted: !!a.muted, online: online.has(keyOf(a.name)), lv: s.lv || 1, xu: s.xu || 0, gold: s.gold || 0, dia: s.dia || 0, owned: s.owned ? Object.keys(s.owned).length : 0, matches: s.stats ? s.stats.matches : 0, wins: s.stats ? s.stats.wins : 0, friends: a.friends.length, mail: unread(a), room: userRoom.get(keyOf(a.name)) || null };
}
async function adminApi(req, res, p) {
  if (p === '/admin/api/login') {
    if (limited(ipOf(req), 8, 60000)) return json(res, 429, { ok: false, msg: 'Thử lại sau ít phút.' });
    let b; try { b = await readBody(req); } catch { return json(res, 400, { ok: false }); }
    if (!checkPw(String(b.password || ''), db.admin)) return json(res, 200, { ok: false, msg: 'Sai mật khẩu admin.' });
    const t = crypto.randomBytes(24).toString('hex'); adminTokens.set(t, Date.now()); return json(res, 200, { ok: true, token: t });
  }
  if (!adminAuth(req)) return json(res, 401, { ok: false, msg: 'Chưa đăng nhập admin.' });
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET') {
    if (p === '/admin/api/stats') return json(res, 200, { ok: true, online: online.size, accounts: Object.keys(db.accounts).length, rooms: rooms.size, uptime: Math.floor(process.uptime()), mem: Math.round(process.memoryUsage().rss / 1048576) });
    if (p === '/admin/api/users') {
      const q = keyOf(url.searchParams.get('q')); let list = Object.values(db.accounts).filter((a) => !q || keyOf(a.name).includes(q)).map(userView);
      list.sort((x, y) => (y.online - x.online) || (y.last - x.last)); return json(res, 200, { ok: true, users: list.slice(0, 300), total: list.length });
    }
    if (p === '/admin/api/user') {
      const a = getAcc(url.searchParams.get('name')); if (!a) return json(res, 404, { ok: false, msg: 'Không có người này.' });
      const { salt, hash, ...rest } = a; return json(res, 200, { ok: true, user: { ...userView(a), ...rest } });
    }
    if (p === '/admin/api/rooms') return json(res, 200, { ok: true, rooms: [...rooms.values()].map((r) => ({ ...roomPub(r), humans: humans(r).map((h) => h.name) })) });
    return json(res, 404, { ok: false });
  }
  let b; try { b = await readBody(req); } catch { return json(res, 400, { ok: false, msg: 'Dữ liệu không hợp lệ.' }); }
  const target = b.name && b.name !== '*' ? getAcc(b.name) : null;
  switch (p) {
    case '/admin/api/password': {
      if (!checkPw(String(b.old || ''), db.admin)) return json(res, 200, { ok: false, msg: 'Sai mật khẩu hiện tại.' });
      const np = String(b.pw || ''); if (np.length < 6) return json(res, 200, { ok: false, msg: 'Mật khẩu admin cần ít nhất 6 ký tự.' });
      db.admin = hashPw(np); adminTokens.clear(); touch(); return json(res, 200, { ok: true });
    }
    case '/admin/api/user/gift': {
      const reward = sanitizeReward(b.reward || {}); if (!Object.keys(reward).length) return json(res, 200, { ok: false, msg: 'Chưa chọn phần thưởng nào.' });
      const o = { title: b.title || 'Quà từ Admin', body: b.body || '', from: 'Admin', reward };
      if (b.name === '*') { let n = 0; for (const a of Object.values(db.accounts)) { giveMail(a, o); n++; } return json(res, 200, { ok: true, msg: `Đã gửi quà cho ${n} người chơi.` }); }
      if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' }); giveMail(target, o); return json(res, 200, { ok: true, msg: `Đã gửi quà cho ${target.name}.` });
    }
    case '/admin/api/user/password': {
      if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' }); const np = String(b.pw || '');
      if (np.length < 4 || np.length > 64) return json(res, 200, { ok: false, msg: 'Mật khẩu 4–64 ký tự.' });
      Object.assign(target, hashPw(np)); for (const [t, s] of Object.entries(db.sessions)) if (keyOf(s.name) === keyOf(target.name)) delete db.sessions[t];
      toUser(target.name, { t: 'kicked', msg: 'Mật khẩu đã được admin đổi. Hãy đăng nhập lại.' }); touch(); return json(res, 200, { ok: true, msg: 'Đã đổi mật khẩu.' });
    }
    case '/admin/api/user/ban': {
      if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' });
      target.banned = !!b.banned; target.banReason = String(b.reason || '').slice(0, 80); touch();
      if (target.banned) { toUser(target.name, { t: 'kicked', msg: 'Tài khoản đã bị khóa.' }); const w = online.get(keyOf(target.name)); if (w) w.close(); }
      return json(res, 200, { ok: true, msg: target.banned ? 'Đã khóa.' : 'Đã mở khóa.' });
    }
    case '/admin/api/user/mute': { if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' }); target.muted = !!b.muted; touch(); return json(res, 200, { ok: true, msg: target.muted ? 'Đã cấm chat.' : 'Đã cho chat lại.' }); }
    case '/admin/api/user/kick': { if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' }); const w = online.get(keyOf(target.name)); if (w) { send(w, { t: 'kicked', msg: 'Bạn bị admin mời ra khỏi game.' }); w.close(); } return json(res, 200, { ok: true, msg: w ? 'Đã kick.' : 'Người này đang ngoại tuyến.' }); }
    case '/admin/api/user/delete': {
      if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' });
      const w = online.get(keyOf(target.name)); if (w) { send(w, { t: 'kicked', msg: 'Tài khoản đã bị xóa.' }); w.close(); }
      const k = keyOf(target.name); delete db.accounts[k]; for (const a of Object.values(db.accounts)) { for (const f of ['friends', 'inReq', 'outReq']) a[f] = a[f].filter((x) => x !== k); a.recent = (a.recent || []).filter((x) => x !== k); }
      for (const [t, s] of Object.entries(db.sessions)) if (keyOf(s.name) === k) delete db.sessions[t];
      touch(); return json(res, 200, { ok: true, msg: 'Đã xóa tài khoản.' });
    }
    case '/admin/api/user/patch': {
      if (!target) return json(res, 200, { ok: false, msg: 'Không có người này.' });
      const set = {}; for (const k of ['xu', 'gold', 'dia', 'lv', 'exp']) if (b.set && b.set[k] !== undefined && b.set[k] !== '') set[k] = Math.max(0, Math.min(1e9, Math.floor(+b.set[k] || 0)));
      if (!Object.keys(set).length) return json(res, 200, { ok: false, msg: 'Chưa nhập giá trị nào.' });
      if (target.save) Object.assign(target.save, set); target.patches.push(set); touch(); toUser(target.name, { t: 'patch', set }); if (online.has(keyOf(target.name))) target.patches = [];
      return json(res, 200, { ok: true, msg: 'Đã chỉnh số liệu.' });
    }
    case '/admin/api/announce': {
      const text = String(b.text || '').trim().slice(0, 200); if (!text) return json(res, 200, { ok: false, msg: 'Chưa nhập nội dung.' });
      for (const w of online.values()) send(w, { t: 'announce', text }); return json(res, 200, { ok: true, msg: `Đã gửi tới ${online.size} người đang online.` });
    }
    case '/admin/api/room/close': {
      const r = rooms.get(+b.id); if (!r) return json(res, 200, { ok: false, msg: 'Không có phòng này.' });
      for (const h of humans(r)) toUser(h.name, { t: 'kicked_room', msg: 'Admin đã đóng phòng.' }); dropRoom(r); return json(res, 200, { ok: true, msg: 'Đã đóng phòng.' });
    }
    default: return json(res, 404, { ok: false });
  }
}

/* ---------------- file tĩnh ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const ZIPPABLE = new Set(['.html', '.js', '.css', '.json', '.gltf', '.svg', '.txt']);
const BLOCK = new Set(['server', 'data', 'node_modules', '.git', '.github']);
const gzCache = new Map();
function serveStatic(req, res, p) {
  let rel; try { rel = decodeURIComponent(p); } catch { res.writeHead(400); return res.end(); }
  const parts = rel.split('/').filter(Boolean);
  if (parts.some((s) => s.startsWith('.') || BLOCK.has(s))) { res.writeHead(404); return res.end('Not found'); }
  let file = path.join(ROOT, ...parts); if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  let st; try { st = fs.statSync(file); if (st.isDirectory()) { file = path.join(file, 'index.html'); st = fs.statSync(file); } } catch { res.writeHead(404); return res.end('Not found'); }
  const ext = path.extname(file).toLowerCase(), type = MIME[ext] || 'application/octet-stream';
  const live = ext === '.html' || ext === '.js' || ext === '.css';
  const headers = { 'Content-Type': type, 'Cache-Control': live ? 'no-cache' : 'public, max-age=86400', 'Last-Modified': st.mtime.toUTCString() };
  if (req.headers['if-modified-since'] && live === false && new Date(req.headers['if-modified-since']) >= st.mtime) { res.writeHead(304, headers); return res.end(); }
  const gz = ZIPPABLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (gz) {
    const k = file + st.mtimeMs; let buf = gzCache.get(k);
    if (!buf) { buf = zlib.gzipSync(fs.readFileSync(file)); if (gzCache.size > 200) gzCache.clear(); gzCache.set(k, buf); }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': buf.length, Vary: 'Accept-Encoding' }); return res.end(req.method === 'HEAD' ? undefined : buf);
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size }); if (req.method === 'HEAD') return res.end(); fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  try {
    if (p.startsWith('/admin/api/')) return await adminApi(req, res, p);
    if (p === '/admin' || p === '/admin/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(path.join(__dirname, 'admin.html'))); }
    if (p.startsWith('/api/')) return await api(req, res, p);
    return serveStatic(req, res, p);
  } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { ok: false, msg: 'Lỗi máy chủ.' }); }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
server.on('upgrade', (req, sock, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws') return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit('connection', ws, req));
});
wss.on('connection', (ws, req) => {
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  const timer = setTimeout(() => { if (!ws.acc) ws.close(); }, 6000);
  ws.on('message', (data) => {
    let msg; try { msg = JSON.parse(data); } catch { return; }
    if (!ws.acc) {
      if (msg.t !== 'hello') return;
      const a = sessionUser(String(msg.token || '')); if (!a || a.banned) { send(ws, { t: 'hello', ok: false }); return ws.close(); }
      clearTimeout(timer); const k = keyOf(a.name), old = online.get(k);
      if (old && old !== ws) { send(old, { t: 'kicked', msg: 'Tài khoản đăng nhập ở nơi khác.' }); old.acc = null; old.close(); leaveRoom(a.name); }
      ws.acc = a; online.set(k, ws); a.last = Date.now();
      const patches = a.patches; a.patches = []; touch();
      send(ws, { t: 'hello', ok: true, name: a.name, patches, unread: unread(a), chat: chatLog.slice(-15), online: online.size, ...friendsPayload(a) });
      presence(a.name); return;
    }
    try { onMsg(ws, msg); } catch (e) { console.error('ws error', e); }
  });
  ws.on('close', () => {
    clearTimeout(timer); const a = ws.acc; if (!a) return;
    if (online.get(keyOf(a.name)) === ws) { online.delete(keyOf(a.name)); leaveRoom(a.name); presence(a.name); }
  });
  ws.on('error', () => {});
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000);

server.listen(PORT, () => console.log(`BangBang server chạy ở cổng ${PORT}. Game: http://localhost:${PORT}/  Admin: http://localhost:${PORT}/admin`));
