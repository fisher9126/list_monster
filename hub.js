/* hub.js — giao diện ngoài trận: đăng nhập, tạo nhân vật, tân thủ, trang chủ (hòn đảo), shop, nhiệm vụ,
   sự kiện, vòng quay, huy chương, túi, hồ sơ. Kho Quái, gacha, phòng chờ, chat, Phụ Bản nằm ở feat.js.
   Nói chuyện với trận đấu qua đối tượng BB (xem index.html). */
import { ROSTER, BY_ID } from './roster.js';
import * as M from './meta.js';
import { install } from './feat.js';
import * as N from './net.js';

const { G, fmt } = M;
let BB, root, isl = null, F = null, OL = null, screen = 'login', cur = null, popCb = null, popOpen = false, confCb = null, spinning = false, wheelRot = 0, showT = 0, shownCheckin = false, tutDone = false;
const popQ = [];
const q$ = (s) => root.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const curIcon = (c) => M.CUR[c].icon;
const rwIcon = (r) => (r.cg ? '🎁' : r.cb ? '📦' : r.dia ? '💎' : r.gold ? '🪙' : r.xu ? '🥈' : r.stone ? '💠' : r.book ? '📕' : r.exp ? '✨' : r.stam ? '⚡' : '🎫');
const tabsHTML = (act, list, on) => `<div class="tabs" style="margin-bottom:10px">${list.map(([k, t]) => `<button class="${k === on ? 'on' : ''}" data-a="${act}" data-t="${k}">${t}</button>`).join('')}</div>`;
const rarTag = (id) => { const r = M.RARITY[M.rarityOf(id)]; return `<span class="tg" style="background:${r.color}">${r.name}</span>`; };
const LOCK_MSG = 'Hãy đánh trận đầu tiên ở Đấu Trường để mở khoá các tính năng khác!';
const FTUE_OK = new Set(['play', 'arena', 'popok', 'cyes', 'cno', 'close', 'profile', 'logout', 'rename', 'testtog', 'reset']);
const locked = (a) => !!G.s && G.s.ftue === 2 && !FTUE_OK.has(a) && !/^(rm|chat|or|oinv|pk|inv)/.test(a);
const onl = () => !!(N.net.online && OL);

/* ---------- nền 3D riêng (hòn đảo) ---------- */
function setBg(mode) { if (isl) { isl.setMode(mode); BB.idle = mode !== 'off'; } else BB.idle = false; }
function islandPick(key) {
  if (G.s && G.s.ftue === 2 && key !== 'arena') { toast(LOCK_MSG); return; }
  const f = {
    arena: () => ACT.arena(), shop: () => ACT.shop({ t: 'mon' }), events: () => ACT.events(), hall: () => ACT.medals(),
    forge: () => ACT.garage({ t: 'enh' }), yacht: () => ACT.wheel(), portal: () => ACT.pve()
  }[key];
  if (f) f(); else toast('Tính năng này sắp ra mắt, đang làm.');
}

/* ---------- khởi tạo ---------- */
export async function initHub(bb) {
  BB = bb;
  try {
    const m = await import('./island.js');
    isl = m.createIsland({ onPick: islandPick, isBlocked: () => screen !== 'home' || !!cur || popOpen || spinning });
  } catch (e) { console.warn('[island] không dựng được nền 3D, dùng nền dự phòng:', e); isl = null; }
  root = document.createElement('div'); root.id = 'ui';
  root.innerHTML = '<div id="login" class="scr hidden"></div><div id="create" class="scr hidden"></div><div id="home" class="scr hidden"></div><div id="chat" class="pn hidden"></div><div id="modal" class="hidden"></div><div id="pop" class="hidden"></div><div id="toast"></div>';
  document.body.appendChild(root);

  BB.cardBadge = (r) => {
    if (!G.s) return {};
    const o = G.s.owned[r.id]; if (o) return { html: '★' + o.star + ' · ' + (r.id === G.s.sel ? 'đang dùng' : 'đã có') };
    const p = M.shopPrice(r.id); return { locked: true, html: `🔒 ${fmt(p.amt)} ${curIcon(p.cur)}` };
  };
  BB.onSelect = updatePickBtn;
  BB.pickerAction = (id) => {
    const s = G.s; if (!s) return;
    if (s.owned[id]) { s.sel = id; M.persist(); toast('Đã chọn ' + BY_ID[id].name); closePicker(); return; }
    const r = M.buyMonster(id);
    if (!r.ok) { toast(r.msg); return; }
    toast('Đã mua ' + BY_ID[id].name + '!'); BB.refreshPicker(); updatePickBtn();
  };
  BB.mods = (id) => M.mods(G.s, id);
  BB.canStart = (o) => { if (o && o.mode === 'pve') { const e = M.pveGuard(o); if (e) { toast(e); return false; } } return true; };
  BB.onForfeit = (o) => { if (o && o.mode === 'pve') M.forfeitPve(); if (o && o.mode === 'tutorial') tutDone = false; };
  BB.goHome = () => { if (G.s) { enterHome(); if (onl() && N.net.room && G.s.ftue >= 2) ACT.arena(); } else showLogin(); };
  BB.askLeave = () => confirmBox('Thoát trận?', 'Thoát giữa chừng sẽ không nhận thưởng' + (lastMode() === 'pve' ? ' và mất ' + M.PVE_LOSE + ' thể lực.' : '.'), 'THOÁT', () => BB.leave(), () => BB.resume(), 'TIẾP TỤC');
  BB.onMatchEnd = onMatchEnd;

  document.getElementById('pickBack').onclick = closePicker;
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-a]'); if (!t || t.disabled) return;
    if (locked(t.dataset.a)) { toast(LOCK_MSG); return; }
    const f = ACT[t.dataset.a]; if (f) f(t.dataset, t);
  });
  addEventListener('keydown', (e) => {
    if (!root) return;
    if (e.key === 'Enter') {
      if (e.target && e.target.tagName === 'INPUT') { if (screen === 'login') { e.preventDefault(); ACT.lgo(); } else if (screen === 'create') { e.preventDefault(); ACT.cgo(); } }
      else if (screen === 'home' && !cur && !popOpen) ACT.play();
    } else if (e.key === 'Escape') {
      if (popOpen && !confCb) ACT.popok(); else if (cur) ACT.close(); else if (screen === 'picker') closePicker();
    }
  });
  setInterval(() => { if (screen === 'home' && !cur && G.s) renderHome(); }, 15000);

  const ctx = {
    M, BB, ROSTER, BY_ID, ACT, esc, fmt, curIcon, rwIcon, rarTag, tabsHTML, toast, popup, rewardPopup, levelPopups, confirmBox, openModal, drawModal, refresh, root,
    startPvp, startPve, openPicker, closeModal: () => ACT.close(), N,
    beginMp: () => { cur = null; q$('#modal').classList.add('hidden'); goPlay(); },
    get screen() { return screen; }, get cur() { return cur; }, isBusy: () => popOpen || !!cur
  };
  F = install(ctx); ctx.F = F;

  /* có máy chủ (trang được phục vụ bởi server BangBang) thì bật chế độ online */
  await N.detect();
  if (N.net.online) {
    try { const om = await import('./online.js'); OL = om.installOnline(ctx); hookNet(); }
    catch (e) { console.warn('[online] không nạp được phần chơi mạng:', e); OL = null; }
  }
  if (onl()) {
    const r = await N.resume();
    if (r.ok && await startOnline(r)) return;
    showLogin(); return;
  }
  if (M.Acc.autoLogin()) enterHome(); else showLogin();
}

/* ---------- chế độ online ---------- */
async function startOnline(r) {
  const h = await N.connect();
  if (!h) { N.logout(); return false; }
  M.NET.push = N.saveSoon; M.enterOnline(N.net.name, r.save);
  for (const p of h.patches || []) Object.assign(G.s, p);
  if (h.patches && h.patches.length) M.persist();
  F.chatReset(h.chat);
  clearInterval(showT); q$('#login').classList.add('hidden'); shownCheckin = false; tutDone = false; enterHome();
  if (N.net.unread) setTimeout(() => toast(`📬 Bạn có ${N.net.unread} thư chưa nhận.`), 900);
  return true;
}
function leaveOnlineUi(msg) {
  N.drop(); M.leaveOnline(); M.NET.push = null; cur = null; shownCheckin = false;
  if (OL) OL.hideCd();
  if (BB.getState && BB.getState() !== 'lobby') { try { BB.netEnd(null, true, msg); } catch (e) { console.warn(e); } }
  q$('#modal').classList.add('hidden'); showLogin(); if (msg) setTimeout(() => popup(`<h3>THÔNG BÁO</h3><p>${esc(msg)}</p>`, 'OK'), 300);
}
function hookNet() {
  BB.netSendIn = (d) => N.send('in', { d });
  BB.netSendSnap = (d) => N.send('snap', { d });
  BB.netSendEnd = (out) => N.send('mend', { out });
  BB.netLeave = () => { N.send('room_leave'); N.net.room = null; };
  BB.netNotice = (msg) => toast(msg);
  N.on('kicked', (m) => leaveOnlineUi(m.msg));
  N.on('announce', (m) => popup(`<h3>📢 THÔNG BÁO</h3><p>${esc(m.text)}</p>`, 'OK'));
  N.on('patch', (m) => { if (!G.s) return; Object.assign(G.s, m.set); M.persist(); refresh(); toast('Admin vừa cập nhật tài khoản của bạn.'); });
  N.on('mail_new', () => { if (screen === 'home') { toast('📬 Bạn có thư mới!'); refresh(); } });
  N.on('req', (m) => { toast(`👋 ${m.from} muốn kết bạn với bạn.`); if (screen === 'home') OL.reloadFriends(); });
  N.on('friends', () => { if (cur && cur.title === 'BẠN BÈ') drawModal(); if (screen === 'home') renderHome(); });
  N.on('presence', () => { if (cur && cur.title === 'BẠN BÈ') drawModal(); });
  N.on('chat', (m) => F.chatNet(m));
  N.on('room', (m) => OL.onRoom(m));
  N.on('room_cancel', (m) => { OL.hideCd(); toast(m.why || 'Phòng đã huỷ vòng chuẩn bị.'); if (cur && cur.title === 'CHỌN TANK') ACT.arena(); });
  N.on('kicked_room', (m) => { toast(m.msg || 'Bạn đã rời khỏi phòng.'); if (cur && (cur.title === 'ĐẤU SO TÀI' || cur.title === 'CHỌN TANK')) { N.net.room = null; ACT.arena(); } });
  N.on('invite', (m) => OL.onInvite(m));
  N.on('prep', (m) => OL.onPrep(m));
  N.on('count', (m) => OL.onCount(m));
  N.on('go', () => OL.onGo());
  N.on('in', (m) => BB.netIn(m.from, m.d));
  N.on('snap', (m) => BB.netSnap(m.d));
  N.on('pdrop', (m) => BB.netDrop(m.name));
  N.on('mend', (m) => OL.onEnd(m));
  N.on('reconnecting', () => toast('Mất kết nối, đang thử lại…'));
  N.on('offline', () => leaveOnlineUi('Mất kết nối tới máy chủ. Hãy đăng nhập lại.'));
}
const lastMode = () => (BB.lastMode ? BB.lastMode() : '');

/* ---------- thông báo, popup ---------- */
function toast(msg) {
  const t = q$('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400);
}
function popup(html, ok, cb, cls) { popQ.push({ html, ok: ok || 'OK', cb, cls: cls || '' }); if (!popOpen) nextPop(); }
function nextPop() {
  const p = q$('#pop'), n = popQ.shift();
  if (!n) { popOpen = false; p.classList.add('hidden'); return; }
  popOpen = true; popCb = n.cb || null;
  p.innerHTML = `<div class="bx pn ${n.cls}">${n.html}<button class="bt" data-a="popok" style="margin-top:10px;font-size:18px;padding:8px 26px">${n.ok}</button></div>`;
  p.classList.remove('hidden');
}
function confirmBox(title, text, yes, onYes, onNo, no) {
  const p = q$('#pop'); popOpen = true; confCb = { yes: onYes, no: onNo };
  p.innerHTML = `<div class="bx pn"><h3>${title}</h3><p>${text}</p><div style="display:flex;gap:10px;justify-content:center;margin-top:12px"><button class="bt gray" data-a="cno">${no || 'HUỶ'}</button><button class="bt red" data-a="cyes">${yes}</button></div></div>`;
  p.classList.remove('hidden');
}
function levelPopups(ups) {
  for (const u of ups || []) popup(`<h3>LÊN CẤP ${u.lv}!</h3><div class="big-i">⬆️</div><p>Danh hiệu: <b>${M.titleOf(u.lv)}</b></p><p>Thưởng: ${M.rewardText({ xu: u.xu, gold: u.gold })}</p>`, 'TUYỆT');
}
function rewardPopup(title, r, ups, extra) {
  popup(`<h3>${title}</h3><div class="big-i">${rwIcon(r)}</div>${extra || ''}<p>${M.rewardText(r) || '—'}</p>`, 'NHẬN', () => levelPopups(ups));
}

/* ---------- đăng nhập ---------- */
let loginTab = 'in';
function showLogin() {
  screen = 'login'; cur = null; for (const id of ['#modal', '#home', '#create']) q$(id).classList.add('hidden'); BB.showPicker(false);
  if (F) F.chatShow(false);
  q$('#login').classList.remove('hidden'); drawLogin(); setBg('login');
  clearInterval(showT);
  if (!isl) { /* không có nền 3D: dùng tạm quái xoay của sân đấu */
    showT = setInterval(() => BB.showcase(ROSTER[Math.floor(Math.random() * ROSTER.length)].id), 5500);
    BB.showcase(ROSTER[Math.floor(Math.random() * ROSTER.length)].id);
  }
}
function drawLogin() {
  const on = onl(), names = on ? [] : M.Acc.names(), u = q$('#lu') ? q$('#lu').value : '';
  const up = loginTab === 'up';
  q$('#login').innerHTML = `<div class="hero"><div class="brand">BANGBANG<small>50 QUÁI VẬT · ĐẤU ĐỘI 3V3</small></div>
    <div class="feat"><span>🏝️ Hòn đảo của bạn</span><span>🧬 Sưu tầm 50 quái</span><span>⚔️ Đấu đội 3v3</span></div></div>
  <div class="lg pn">
    <div class="lt">${up ? 'Tạo tài khoản mới' : 'Chào mừng trở lại'}</div>
    ${on ? '<div class="onl">🟢 Đã kết nối máy chủ · chơi chung với bạn bè</div>' : ''}
    ${tabsHTML('ltab', [['in', 'Đăng nhập'], ['up', 'Đăng ký']], loginTab)}
    ${names.length && !up ? `<div class="recent">Trên máy này: ${names.map((n) => `<button data-a="lpick" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
    <label class="fld">Tên tài khoản<input type="text" id="lu" maxlength="16" autocomplete="username" value="${esc(u)}"></label>
    <label class="fld">Mật khẩu<input type="password" id="lp" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
    ${on ? '<input type="checkbox" id="lr" checked hidden><input type="checkbox" id="lt" hidden>' : `<label class="chk"><input type="checkbox" id="lr" checked> Ghi nhớ đăng nhập trên máy này</label>
    <label class="chk"><input type="checkbox" id="lt"> Tài khoản thử nghiệm: mở sẵn 50 quái, nhiều tiền để test</label>`}
    <div class="err" id="lerr"></div>
    <button class="bt" data-a="lgo" style="font-size:20px">${up ? 'TẠO TÀI KHOẢN' : 'ĐĂNG NHẬP'}</button>
    ${on ? '' : '<button class="bt blue" data-a="lguest">CHƠI NGAY (KHÁCH)</button>'}
    <div class="note">${on ? 'Tiến trình lưu trên máy chủ, đăng nhập ở máy nào cũng chơi tiếp được. Tên tài khoản cũng là tên hiển thị trong game.' : 'Tài khoản và tiến trình đang lưu ngay trong trình duyệt này, chưa lên máy chủ. Đổi máy hoặc xoá dữ liệu trình duyệt thì mất. Muốn chơi chung với bạn bè: mở game từ địa chỉ máy chủ của bạn (xem DEPLOY.md).'}</div>
  </div>`;
}
async function doLogin() {
  const n = q$('#lu').value, p = q$('#lp').value, rem = q$('#lr').checked, test = q$('#lt').checked, err = q$('#lerr');
  err.textContent = '';
  if (onl()) {
    err.textContent = 'Đang đăng nhập…';
    const r = loginTab === 'up' ? await N.register(n.trim(), p) : await N.login(n.trim(), p);
    if (!r.ok) { err.textContent = r.msg || 'Không đăng nhập được.'; return; }
    if (!await startOnline(r)) err.textContent = 'Không kết nối được máy chủ chơi mạng.';
    return;
  }
  const r = loginTab === 'up' ? await M.Acc.register(n, p, test, rem) : await M.Acc.login(n, p, rem);
  if (!r.ok) { err.textContent = r.msg; return; }
  if (loginTab === 'in' && test) M.Acc.setTest(true);
  afterLogin();
}
function afterLogin() { clearInterval(showT); q$('#login').classList.add('hidden'); shownCheckin = false; tutDone = false; enterHome(); }

/* ---------- tạo nhân vật, tân thủ ---------- */
let crGender = 'm', crLook = 0;
function showCreate() {
  screen = 'create'; setBg('login'); q$('#login').classList.add('hidden'); q$('#home').classList.add('hidden'); q$('#create').classList.remove('hidden'); F.chatShow(false);
  const keep = onl() ? G.s.name : q$("#cn") ? q$("#cn").value : (/^[\p{L}\p{N}_ ]{4,12}$/u.test(G.s.name) ? G.s.name : "");
  const looks = M.LOOKS[crGender];
  q$('#create').innerHTML = `<div class="cr pn"><div class="crl"><div class="crav">${looks[crLook]}</div><div class="crs">Quái khởi đầu sẽ được chọn sau màn tập luyện</div></div>
    <div class="crr"><h2>TẠO NHÂN VẬT</h2>
    <div class="fld">Giới tính</div><div class="tabs"><button class="${crGender === 'm' ? 'on' : ''}" data-a="cgen" data-g="m">Nam</button><button class="${crGender === 'f' ? 'on' : ''}" data-a="cgen" data-g="f">Nữ</button></div>
    <div class="fld" style="margin-top:8px">Kiểu nhân vật</div><div class="looks">${looks.map((l, i) => `<button class="${i === crLook ? 'on' : ''}" data-a="clook" data-i="${i}">${l}</button>`).join('')}</div>
    <label class="fld" style="margin-top:8px">${onl() ? "Tên nhân vật (theo tài khoản)" : "Tên nhân vật (4–12 ký tự)"}<input type="text" id="cn" maxlength="16" value="${esc(keep)}" autocomplete="off" ${onl() ? "readonly" : ""}></label>
    <div class="err" id="cerr"></div><button class="bt" style="font-size:20px" data-a="cgo">VÀO GAME</button></div></div>`;
}
function showTutIntro() {
  screen = 'tut'; setBg('login'); q$('#home').classList.add('hidden'); q$('#create').classList.remove('hidden'); F.chatShow(false);
  q$('#create').innerHTML = `<div class="cr pn" style="flex-direction:column;max-width:560px;align-items:stretch;gap:10px"><h2 style="text-align:center">MÀN TẬP LUYỆN</h2>
    <div class="row"><div style="font-size:26px">1️⃣</div><div class="t">Chạy qua 3 vòng sáng<small>Di chuyển bằng W A S D</small></div></div>
    <div class="row"><div style="font-size:26px">2️⃣</div><div class="t">Bắn hạ 3 bia tập<small>Ngắm bằng chuột, giữ chuột trái để bắn, thử Q và E</small></div></div>
    <div class="row"><div style="font-size:26px">3️⃣</div><div class="t">Hạ Boss bằng chiêu cuối<small>Khi thanh Nộ đầy, bấm Space (hoặc R)</small></div></div>
    <div class="note">Xong sẽ mở rương tân thủ, bạn chọn quái chính thức đầu tiên.</div>
    <div style="display:flex;gap:10px;justify-content:center"><button class="bt gray" data-a="tutskip">BỎ QUA</button><button class="bt xl" style="font-size:24px;padding:8px 36px" data-a="tutgo">BẮT ĐẦU</button></div></div>`;
}
function showStarterChest() {
  screen = 'chest'; setBg('login'); q$('#create').classList.remove('hidden'); F.chatShow(false);
  q$('#create').innerHTML = `<div class="cr pn" style="flex-direction:column;max-width:760px;align-items:stretch"><h2 style="text-align:center">🎁 RƯƠNG TÂN THỦ</h2><div class="note">Chọn quái chính thức đầu tiên của bạn. Các quái khác mua trong Shop hoặc quay Kho Báu.</div>
    <div class="grid" style="margin-top:6px">${M.STARTERS.map((id) => { const r = BY_ID[id];
    return `<div class="gc"><div class="em" style="background:${r.color}">${r.icon}</div><b>${esc(r.name)}</b><span class="tg" style="background:#1b1f3b">${r.role}</span><small style="min-height:46px">${r.blurb}</small><button class="bt sm green" data-a="starter" data-id="${id}">CHỌN</button></div>`; }).join('')}</div></div>`;
}

/* ---------- trang chủ ---------- */
function enterHome() {
  const s = G.s; cur = null; q$('#modal').classList.add('hidden'); q$('#login').classList.add('hidden'); BB.showPicker(false);
  if (s.ftue === 0) { showCreate(); return; }
  if (s.ftue === 1) { if (tutDone) showStarterChest(); else showTutIntro(); return; }
  q$('#create').classList.add('hidden'); screen = 'home';
  BB.setSel(s.sel); setBg('home'); renderHome(); q$('#home').classList.remove('hidden'); F.chatShow(true);
  if (isl) isl.setHighlight(s.ftue === 2 ? 'arena' : null);
  if (s.ftue === 2) toast('Vào Đấu Trường (nút CHIẾN NGAY) để đánh trận đầu tiên!');
  else if (!shownCheckin && M.checkinState().can) { shownCheckin = true; setTimeout(() => { if (screen === 'home' && !cur && !popOpen) ACT.checkin(); }, 500); }
}
const ib = (act, icon, label, n, extra) => `<button class="ib" data-a="${act}" ${extra || ''}><div class="i">${icon}</div><div class="l">${label}</div>${n ? `<span class="dot">${n}</span>` : ''}</button>`;
function renderHome() {
  const s = G.s, b = M.badges(), need = M.expNeed(s.lv), r = BY_ID[s.sel], o = s.owned[s.sel] || M.newOwned(), m = M.mods(s, s.sel);
  const pct = s.lv >= M.MAX_LV ? 100 : Math.min(100, s.exp / need * 100), st = M.stam(s);
  if (isl) isl.setBadges({ events: b.event + b.checkin, hall: b.medal, yacht: b.wheel, portal: b.pve ? 0 : 0 });
  const g = s.ftue === 2 ? ' glow' : '';
  q$('#home').innerHTML = `
    <div class="hm-tl pn" data-a="profile"><div class="av" style="background:${r.color}">${M.charIcon(s)}<b>${s.lv}</b></div>
      <div class="inf"><div class="nm">${esc(s.name)}</div><div class="tt">${M.titleOf(s.lv)}${s.test ? ' · Thử nghiệm' : ''}</div>
      <div class="xb"><i style="width:${pct}%"></i><span>${s.lv >= M.MAX_LV ? 'TỐI ĐA' : `EXP ${fmt(s.exp)}/${fmt(need)}`}</span></div>
      <div class="xb sb"><i style="width:${st / M.STAM_MAX * 100}%"></i><span>TH.LỰC ${st}/${M.STAM_MAX}</span></div></div></div>
    <div class="hm-left">${onl() ? `${ib('arena', '🏟️', 'PHÒNG ĐẤU', N.net.room ? '•' : 0)}${ib('friends', '👥', 'BẠN BÈ', N.net.friends.inReq.length)}${ib('mail', '✉️', 'THƯ', N.net.unread)}` : ''}${ib('events', '🌹', 'HOẠT ĐỘNG', b.event)}${ib('wheel', '🎡', 'VÒNG QUAY', b.wheel)}${ib('medals', '🏅', 'HUY CHƯƠNG', b.medal)}</div>
    <div class="hm-tr">
      <div class="cur"><div class="cc"><span class="ic">💎</span><b>${fmt(s.dia)}</b><button data-a="topup">+</button></div>
        <div class="cc"><span class="ic">🪙</span><b>${fmt(s.gold)}</b><button data-a="shop" data-t="items">+</button></div>
        <div class="cc"><span class="ic">🥈</span><b>${fmt(s.xu)}</b><button data-a="shop" data-t="items">+</button></div></div>
      <div class="ibr">${ib('checkin', '📅', 'ĐIỂM DANH', b.checkin)}${ib('quests', '📜', 'NHIỆM VỤ', b.quest)}${ib('profile', '👤', 'HỒ SƠ')}${ib('logout', '⏏️', 'ĐĂNG XUẤT')}</div></div>
    <div class="hm-c">
      <div class="mon pn" data-a="garage"><div class="em" style="background:${r.color}">${r.icon}</div><div><b>${esc(r.name)} · ${'★'.repeat(o.star)}</b><small>${r.role} · HP ${fmt(r.hp * m.hp)} · ATK ${fmt(r.atk * m.atk)} · lực chiến ${fmt(M.power(s, s.sel))}</small></div></div>
      ${s.boost.exp || s.boost.xu ? `<div class="bsts">${s.boost.exp ? `<span>📘 EXP ×2: ${s.boost.exp} trận</span>` : ''}${s.boost.xu ? `<span>📗 Bạc ×2: ${s.boost.xu} trận</span>` : ''}</div>` : ''}
      <button class="bt xl${g}" data-a="play">CHIẾN NGAY</button>
      <div style="font-size:12px;color:#fff;text-shadow:1px 1px 0 var(--ink),-1px -1px 0 var(--ink)">Chơi nhanh đấu đội 3v3 · hoặc vào Đấu Trường để chọn phòng</div>
    </div>
    <div class="hm-br"><button class="big or" data-a="shop" data-t="mon"><span class="i">🛒</span>SHOP</button><button class="big" data-a="garage"><span class="i">🦖</span>QUÁI</button>
      <button class="big" data-a="pve"><span class="i">🌀</span>PHỤ BẢN</button><button class="big" data-a="bag">${b.chest ? `<span class="dot">${b.chest}</span>` : ''}<span class="i">🎒</span>TÚI</button></div>`;
}

/* ---------- chọn quái 3D (bảng chọn cũ của game, dùng để xem model) ---------- */
function openPicker(id) {
  screen = 'picker'; cur = null; q$('#modal').classList.add('hidden'); q$('#home').classList.add('hidden'); F.chatShow(false); setBg('off');
  BB.setSel(id || G.s.sel); BB.showPicker(true); updatePickBtn();
}
function closePicker() { BB.showPicker(false); enterHome(); }
function updatePickBtn() {
  const b = document.getElementById('play'), s = G.s; if (!b || !s || screen !== 'picker') return;
  const id = BB.getSel();
  if (s.owned[id]) { b.textContent = id === s.sel ? 'ĐANG DÙNG ✓' : 'DÙNG QUÁI NÀY'; b.disabled = id === s.sel; }
  else { const p = M.shopPrice(id); b.textContent = `MUA · ${fmt(p.amt)} ${curIcon(p.cur)}`; b.disabled = false; }
}

/* ---------- bắt đầu trận ---------- */
function goPlay() { screen = 'play'; q$('#home').classList.add('hidden'); q$('#create').classList.add('hidden'); setBg('off'); F.chatShow(false); toast('Đang nạp trận đấu…'); }
function startPvp(o) { if (!G.s || (screen !== 'home' && screen !== 'room')) return; cur = null; q$('#modal').classList.add('hidden'); goPlay(); BB.startMatch({ mode: 'pvp', ...(o || {}) }); }
function startPve(o) {
  const e = M.pveGuard(o); if (e) { toast(e); return; }
  cur = null; q$('#modal').classList.add('hidden'); goPlay(); BB.startMatch({ mode: 'pve', ...o });
}
function onMatchEnd(res) {
  const s = G.s; if (!s) return '';
  if (res.mode === 'tutorial') { tutDone = true; return '<div class="rwd"><h4>TÂN THỦ XONG!</h4><div>Bạn đã hạ Boss. Bấm nút bên dưới để mở rương tân thủ và chọn quái chính thức đầu tiên.</div></div>'; }
  if (res.mode === 'pve') return F.pveEnd(res);
  const r = M.applyMatch(res), lines = [`<div class="big2">🥈 +${fmt(r.xu)} Bạc &nbsp; ✨ +${fmt(r.exp)} EXP</div>`];
  for (const u of r.ups) lines.push(`<div>⬆️ <b>Lên cấp ${u.lv}!</b> Thưởng ${M.rewardText({ xu: u.xu, gold: u.gold })}</div>`);
  if (res.outcome === 'win' && r.streak > 1) lines.push(`<div>🔥 Chuỗi thắng ${r.streak}</div>`);
  for (const n of r.notes) lines.push(`<div>• ${esc(n)}</div>`);
  for (const n of r.used) lines.push(`<div>• Đã dùng ${esc(n)}</div>`);
  if (r.done.length) lines.push(`<div>✅ Hoàn thành nhiệm vụ: ${r.done.map(esc).join(', ')}</div>`);
  if (s.ftue === 2) { s.ftue = 3; M.persist(); lines.push('<div>🔓 <b>Đã mở khoá toàn bộ tính năng!</b></div>'); }
  return `<div class="rwd"><h4>PHẦN THƯỞNG TRẬN NÀY</h4>${lines.join('')}</div>`;
}

/* ---------- modal ---------- */
function openModal(title, render, small) { cur = { title, render, small }; drawModal(); q$('#modal').classList.remove('hidden'); }
function drawModal() {
  if (!cur || spinning) return;
  const m = q$('#modal'), old = m.querySelector('.mbd'), top = old ? old.scrollTop : 0, s = G.s;
  m.innerHTML = `<div class="mb pn ${cur.small ? 'sm' : ''}"><div class="mh"><h2>${cur.title}</h2><div class="rs"><span>💎 ${fmt(s.dia)}</span><span>🪙 ${fmt(s.gold)}</span><span>🥈 ${fmt(s.xu)}</span></div><button class="x" data-a="close">✕</button></div><div class="mbd">${cur.render()}</div></div>`;
  const nb = m.querySelector('.mbd'); if (nb) nb.scrollTop = top;
}
function refresh() { if (screen === 'home') renderHome(); drawModal(); updatePickBtn(); }

/* ---- Shop ---- */
let shopTab = 'mon', shopFilter = 'all';
function monCard(id) {
  const r = BY_ID[id], p = M.shopPrice(id), own = G.s.owned[id];
  return `<div class="gc">${p.off && !own ? `<span class="off">-${p.off}%</span>` : ''}<div class="em" style="background:${r.color}">${r.icon}</div><b>${esc(r.name)}</b>${rarTag(id)}<small>${r.role} · nhóm ${r.group}</small>
    ${own ? `<small>✓ Đã sở hữu · ★${own.star}</small>` : `<div class="price">${p.off ? `<s>${fmt(p.orig)}</s>` : ''}${curIcon(p.cur)} ${fmt(p.amt)}</div><button class="bt sm green" data-a="buy" data-id="${id}">MUA</button>`}</div>`;
}
function shopHTML() {
  let h = tabsHTML('stab', [['mon', 'Quái vật'], ['gacha', 'Kho Báu'], ['items', 'Vật phẩm']], shopTab);
  if (shopTab === 'mon') {
    const now = new Date(), feat = M.featuredId(now), deals = [feat, ...M.dailyDeals(now).filter((d) => d !== feat)];
    h += `<div class="sec">ƯU ĐÃI · làm mới sau ${M.fmtLeft(M.nextDay(now) - now)} (🌟 Quái Tâm Điểm giảm 30%)</div><div class="grid">${deals.map(monCard).join('')}</div>`;
    h += `<div class="sec" style="margin-top:14px">TẤT CẢ QUÁI</div><div class="tabs" style="margin-bottom:10px;max-width:560px">${[['all', 'Tất cả'], ...Object.entries(M.RARITY).map(([k, v]) => [k, v.name])].map(([k, t]) => `<button class="${k === shopFilter ? 'on' : ''}" data-a="sfil" data-t="${k}">${t}</button>`).join('')}</div>`;
    h += `<div class="grid">${ROSTER.filter((r) => shopFilter === 'all' || M.rarityOf(r.id) === shopFilter).sort((a, b) => !!G.s.owned[a.id] - !!G.s.owned[b.id]).map((r) => monCard(r.id)).join('')}</div>`;
  } else if (shopTab === 'gacha') h += F.gachaHTML();
  else {
    h += `<div class="sec">VẬT PHẨM, RƯƠNG, ĐỔI TIỀN</div><div class="grid">${M.ITEMS.map((it) => `<div class="gc"><div class="em" style="background:#fff3d6">${it.icon}</div><b>${it.name}</b><small>${it.desc}</small><div class="price">${curIcon(it.cur)} ${fmt(it.amt)}</div><button class="bt sm green" data-a="item" data-id="${it.id}">MUA</button></div>`).join('')}</div>`;
  }
  return h;
}

/* ---- Nhiệm vụ ---- */
let questTab = 'd';
function questRow(q, i, scope) {
  const d = M.QDEF[q.id], done = q.p >= d.goal, pct = Math.min(100, q.p / d.goal * 100);
  return `<div class="row"><div style="font-size:26px">${done ? '✅' : '📜'}</div><div class="t">${d.name}<small>Thưởng: ${M.rewardText(d.r)}</small><div class="pb"><i style="width:${pct}%"></i></div></div>
    ${q.c ? '<span style="font-size:12px;opacity:.6">✓ Đã nhận</span>' : done ? `<button class="bt sm green" data-a="claimq" data-s="${scope}" data-i="${i}">NHẬN</button>` : `<span style="font-size:13px">${fmt(q.p)}/${fmt(d.goal)}</span>`}</div>`;
}
function questsHTML() {
  const s = M.refreshPeriods(G.s), now = new Date();
  let h = tabsHTML('qtab', [['d', 'Hằng ngày'], ['w', 'Hằng tuần']], questTab);
  if (questTab === 'd') {
    h += `<div class="sec">LÀM MỚI SAU ${M.fmtLeft(M.nextDay(now) - now).toUpperCase()}</div>${s.daily.q.map((q, i) => questRow(q, i, 'd')).join('')}`;
    const ok = M.dailyAllDone();
    h += `<div class="row" style="background:#fff3d6"><div style="font-size:26px">🎁</div><div class="t">Hoàn thành cả ${s.daily.q.length} nhiệm vụ ngày<small>Thưởng: ${M.rewardText(M.DAILY_BONUS)}</small></div>
      ${s.daily.bonus ? '<span style="font-size:12px;opacity:.6">✓ Đã nhận</span>' : `<button class="bt sm green" data-a="claimb" ${ok ? '' : 'disabled'}>NHẬN</button>`}</div>`;
  } else {
    h += `<div class="sec">LÀM MỚI SAU ${M.fmtLeft(M.nextWeek(now) - now).toUpperCase()}</div>${s.weekly.q.map((q, i) => questRow(q, i, 'w')).join('')}`;
  }
  return h;
}

/* ---- Sự kiện & điểm danh ---- */
let evTab = 'ev';
function eventsHTML() {
  const now = new Date(), s = G.s;
  let h = tabsHTML('etab', [['ev', 'Sự kiện'], ['ci', 'Điểm danh 7 ngày']], evTab);
  if (evTab === 'ci') {
    const st = M.checkinState(now);
    h += `<div class="sec">ĐIỂM DANH MỖI NGÀY · hết 7 ngày sẽ quay lại từ ngày 1</div><div class="days">${M.CHECKIN.map((r, i) => {
      const done = i < st.idx, isNow = i === st.idx && st.can;
      return `<div class="day ${done ? 'done' : ''} ${isNow ? 'now' : ''}"><div class="d">Ngày ${i + 1}</div><div class="i">${done ? '✅' : rwIcon(r)}</div><div style="font-size:11px">${M.rewardText(r)}</div></div>`;
    }).join('')}</div>
    <div style="text-align:center;margin-top:16px"><button class="bt xl" style="font-size:22px;padding:8px 30px" data-a="docheck" ${st.can ? '' : 'disabled'}>${st.can ? 'ĐIỂM DANH' : 'HẸN BẠN NGÀY MAI'}</button></div>`;
    return h;
  }
  h += M.activeEvents(now).map((e) => {
    const st = M.evState(e, s) || { p: 0, c: [] };
    const mult = e.mult ? Object.entries(e.mult).map(([k, v]) => `<span class="tg" style="background:#e5484d">${k === 'xu' ? 'Bạc' : 'EXP'} ×${v}</span>`).join(' ') : '';
    const trk = e.track ? `<div class="sec" style="margin:8px 0 4px">TIẾN ĐỘ: ${fmt(st.p)} ${e.track.label}</div>${e.track.goal.map((g, i) => {
      const got = st.c.includes(i), can = st.p >= g && !got;
      return `<div class="row" style="margin-bottom:5px;padding:5px 9px"><div class="t" style="font-size:13px">${e.track.label} ${fmt(g)} → ${M.rewardText(e.track.rewards[i])}<div class="pb"><i style="width:${Math.min(100, st.p / g * 100)}%"></i></div></div>${got ? '<span style="font-size:12px;opacity:.6">✓ Đã nhận</span>' : `<button class="bt sm green" data-a="claime" data-e="${e.id}" data-i="${i}" ${can ? '' : 'disabled'}>NHẬN</button>`}</div>`;
    }).join('')}` : '';
    const feat = e.featured ? `<div class="row" style="margin-top:6px"><div class="t">${BY_ID[e.featured].icon} <b>${esc(BY_ID[e.featured].name)}</b> ${rarTag(e.featured)}</div><button class="bt sm" data-a="shop" data-t="mon">XEM SHOP</button></div>` : '';
    return `<div class="mdc" style="margin-bottom:10px"><div class="h"><span class="i">${e.icon}</span><div style="flex:1"><b style="font-size:17px;font-weight:400">${e.name}</b> ${mult}<div style="font-size:11px;opacity:.7">còn ${M.fmtLeft(e.end - now)}</div></div></div><div style="font-size:13px">${e.desc}</div>${trk}${feat}</div>`;
  }).join('');
  return h;
}

/* ---- Vòng quay ---- */
const WCOL = ['#ffe28a', '#ffb3ae', '#b9e8ff', '#c8f5c1', '#ffd0f0', '#ffe28a', '#b9e8ff', '#ffb3ae'];
function wheelHTML() {
  const free = M.wheelFree(), grad = M.WHEEL.map((w, i) => `${WCOL[i]} ${i * 45}deg ${(i + 1) * 45}deg`).join(',');
  return `<div class="wheelw"><div class="ptr"></div><div class="wheel" id="wh" style="background:conic-gradient(${grad});transform:rotate(${wheelRot}deg);transition:none">${M.WHEEL.map((w, i) => `<div class="sl" style="transform:rotate(${(i + .5) * 45}deg)"><div><span class="i">${w.icon}</span>${w.label}</div></div>`).join('')}</div><div class="hub">🎡</div></div>
    <div style="text-align:center;display:flex;gap:10px;justify-content:center;margin-top:10px">
      <button class="bt green" style="font-size:18px" data-a="spin" data-p="0" ${free ? '' : 'disabled'}>${free ? 'QUAY MIỄN PHÍ' : 'HẾT LƯỢT MIỄN PHÍ'}</button>
      <button class="bt blue" style="font-size:18px" data-a="spin" data-p="1">QUAY · ${M.WHEEL_PAID} 🪙</button></div>`;
}

/* ---- Huy chương ---- */
function medalsHTML() {
  return `<div class="sec">HUY CHƯƠNG · đạt mốc rồi bấm nhận thưởng</div><div class="md">${M.MEDALS.map((m) => {
    const i = M.medalInfo(m), pct = i.next ? Math.min(100, i.v / i.next * 100) : 100;
    return `<div class="mdc"><div class="h"><span class="i">${m.icon}</span><div style="flex:1"><b style="font-weight:400;font-size:16px">${m.name}</b><div style="font-size:11px;opacity:.7">${i.got ? 'Hạng ' + M.MEDAL_TIER_NAME[i.got - 1] : 'Chưa có hạng'}</div></div></div>
      <div class="tiers">${m.tiers.map((_, t) => `<span class="${t < i.got ? 'on' : ''}"></span>`).join('')}</div>
      <div style="font-size:12px">${i.next ? `${fmt(i.v)}/${fmt(i.next)} ${m.unit}` : 'Đã đạt hạng cao nhất'}</div><div class="pb" style="margin:0"><i style="width:${pct}%"></i></div>
      ${i.next ? `<div style="font-size:11px;opacity:.7">Thưởng: ${M.rewardText(M.MEDAL_REWARD[i.got])}</div>` : ''}
      <button class="bt sm green" data-a="claimm" data-id="${m.id}" ${i.ready ? '' : 'disabled'}>${i.ready ? 'NHẬN' : 'CHƯA ĐẠT'}</button></div>`;
  }).join('')}</div>`;
}

/* ---- Túi ---- */
function bagHTML() {
  const s = G.s, n = Object.keys(s.owned).length;
  return `<div class="sec">RƯƠNG</div>
    <div class="row"><div style="font-size:30px">📦</div><div class="t">Rương Đồng × ${s.inv.cb}<small>Bạc, Xu Khóa, thẻ tăng thưởng, đôi khi ra quái</small></div><button class="bt sm green" data-a="chest" data-k="cb" ${s.inv.cb ? '' : 'disabled'}>MỞ</button></div>
    <div class="row"><div style="font-size:30px">🎁</div><div class="t">Rương Vàng × ${s.inv.cg}<small>Chắc chắn ra quái mới (Hiếm trở lên)</small></div><button class="bt sm green" data-a="chest" data-k="cg" ${s.inv.cg ? '' : 'disabled'}>MỞ</button></div>
    <div class="row"><div style="font-size:30px">🌟</div><div class="t">Rương Chọn Quái Sử Thi × ${s.inv.pick}<small>Nhận khi đủ 100 điểm may mắn ở Kho Báu. Tự chọn quái Sử Thi bạn thích.</small></div><button class="bt sm green" data-a="pickchest" ${s.inv.pick ? '' : 'disabled'}>CHỌN</button></div>
    <div class="sec">NGUYÊN LIỆU</div>
    <div class="row"><div style="font-size:30px">💠</div><div class="t">Đá Cường Hóa × ${s.inv.stone}<small>Dùng để cường hóa linh kiện trong Kho Quái. Kiếm từ Phụ Bản, nhiệm vụ.</small></div></div>
    <div class="row"><div style="font-size:30px">📕</div><div class="t">Sách Kỹ Năng × ${s.inv.book}<small>Dùng để nâng cấp kỹ năng. Kiếm từ Phụ Bản, nhiệm vụ tuần.</small></div></div>
    <div class="sec">THẺ TĂNG THƯỞNG (tự dùng ở trận kế tiếp)</div>
    <div class="row"><div style="font-size:30px">📘</div><div class="t">Thẻ EXP ×2<small>Còn ${s.boost.exp} trận</small></div></div>
    <div class="row"><div style="font-size:30px">📗</div><div class="t">Thẻ Bạc ×2<small>Còn ${s.boost.xu} trận</small></div></div>
    <div class="sec">BỘ SƯU TẬP</div><div class="row"><div style="font-size:30px">🧬</div><div class="t">${n}/${ROSTER.length} quái<div class="pb"><i style="width:${n / ROSTER.length * 100}%"></i></div></div></div>
    <div style="text-align:center"><button class="bt blue" data-a="shop" data-t="items">MUA THÊM TRONG SHOP</button></div>`;
}

/* ---- Hồ sơ ---- */
function profileHTML() {
  const s = G.s, st = s.stats, wr = st.matches ? Math.round(st.wins / st.matches * 100) : 0, kd = st.deaths ? (st.kills / st.deaths).toFixed(2) : st.kills;
  const tr = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  return `<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><div class="av" style="background:${BY_ID[s.sel].color}">${M.charIcon(s)}<b>${s.lv}</b></div><div style="flex:1"><div style="font-size:22px">${esc(s.name)}</div><div style="font-size:12px;opacity:.7">${M.titleOf(s.lv)} · tham gia ${new Date(s.created).toLocaleDateString('vi-VN')}</div></div></div>
    ${onl() ? '' : `<div style="display:flex;gap:8px;margin-bottom:10px"><input class="ip" id="rn" maxlength="12" value="${esc(s.name)}"><button class="bt sm blue" data-a="rename">ĐỔI TÊN</button></div>`}
    <table class="stt">${tr('Trận đã chơi', fmt(st.matches))}${tr('Thắng / Thua', `${fmt(st.wins)} / ${fmt(st.losses)} (${wr}%)`)}${tr('Chuỗi thắng hiện tại / dài nhất', `${st.streak} / ${st.bestStreak}`)}${tr('Hạ gục / Chết (K/D)', `${fmt(st.kills)} / ${fmt(st.deaths)} (${kd})`)}${tr('Tổng sát thương', fmt(st.dmg))}${tr('MVP', fmt(st.mvp))}${tr('Chiêu cuối đã dùng', fmt(st.ults))}${tr('Nhiều hạ gục nhất một trận', fmt(st.bestKills))}${tr('Sát thương cao nhất một trận', fmt(st.bestDmg))}${tr('Trận theo hệ (Đỡ Đòn / Đấu Sĩ / Xạ Thủ)', `${st.kit.tanker} / ${st.kit.fighter} / ${st.kit.marksman}`)}${tr('Sao Phụ Bản', fmt(M.totalStars(s)))}${tr('Quái sở hữu', `${Object.keys(s.owned).length}/${ROSTER.length}`)}</table>
    ${onl() ? `<div class="sec">ĐỔI MẬT KHẨU</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"><input class="ip" id="pwo" type="password" placeholder="Mật khẩu hiện tại" autocomplete="current-password"><input class="ip" id="pwn" type="password" placeholder="Mật khẩu mới" autocomplete="new-password"><input class="ip" id="pwn2" type="password" placeholder="Nhập lại mật khẩu mới" autocomplete="new-password"><button class="bt sm blue" data-a="pwchg">ĐỔI</button></div>`
    : `<label class="chk" style="margin:12px 0 8px"><input type="checkbox" data-a="testtog" ${s.test ? 'checked' : ''}> Chế độ thử nghiệm: mở sẵn 50 quái, cộng tiền (để test)</label>`}
    <div style="display:flex;gap:8px"><button class="bt sm gray" data-a="logout">ĐĂNG XUẤT</button><button class="bt sm red" data-a="reset">XOÁ TIẾN TRÌNH</button></div>`;
}

/* ---- Nạp ---- */
function topupHTML() {
  const s = G.s;
  return `<div class="sec">BA LOẠI TIỀN TRONG GAME</div>${Object.entries(M.CUR).map(([k, c]) => `<div class="row"><div style="font-size:30px">${c.icon}</div><div class="t">${c.name}: ${fmt(s[k])}<small>${c.note}</small></div></div>`).join('')}
    <div class="sec">NẠP KIM CƯƠNG</div>
    ${s.test ? `<div class="note" style="text-align:left;margin-bottom:8px">Tài khoản thử nghiệm: nạp thử miễn phí để test Kho Báu và quái Huyền Thoại.</div><div class="grid">${[[60, '🔹'], [300, '🔷'], [980, '💠']].map(([n, i]) => `<div class="gc"><div class="em" style="background:#e8f6ff">${i}</div><b>${n} 💎</b><button class="bt sm green" data-a="testtop" data-n="${n}">NẠP THỬ</button></div>`).join('')}</div>`
    : `<div class="row" style="background:#fff3d6"><div class="t">Bản này chưa có cổng thanh toán.<small>Kim Cương hiện có sẵn 30 khi tạo tài khoản. Muốn thử nhiều hơn, bật chế độ thử nghiệm trong Hồ sơ.</small></div><button class="bt sm blue" data-a="profile">MỞ HỒ SƠ</button></div>`}`;
}

/* ---------- hành động ---------- */
const ACT = {
  ltab(d) { loginTab = d.t; drawLogin(); },
  lpick(d) { q$('#lu').value = d.n; q$('#lp').focus(); },
  lgo() { doLogin(); },
  lguest() { const r = M.Acc.guest(q$('#lt').checked); if (r.ok) afterLogin(); },
  cgen(d) { const n = q$('#cn').value; crGender = d.g; crLook = 0; showCreate(); q$('#cn').value = n; },
  clook(d) { const n = q$('#cn').value; crLook = +d.i; showCreate(); q$('#cn').value = n; },
  cgo() {
    const r = M.Acc.createChar(q$('#cn').value, crGender, crLook);
    if (!r.ok) { const e = q$('#cerr'); if (e) e.textContent = r.msg; return; }
    enterHome();
  },
  tutgo() { const s = G.s; goPlay(); BB.setSel(s.sel); BB.startMatch({ mode: 'tutorial', banner: 'Tân thủ!' }); },
  tutskip() { confirmBox('Bỏ qua tân thủ?', 'Bạn sẽ nhận luôn cả 3 quái khởi đầu và vào sảnh chính.', 'BỎ QUA', () => { M.skipTutorial(); enterHome(); }); },
  starter(d) {
    const r = M.chooseStarter(d.id); if (!r.ok) { toast(r.msg); return; }
    tutDone = false; const c = BY_ID[d.id];
    rewardPopup('NHẬN QUÁI ĐẦU TIÊN!', { xu: 1500, exp: 100, stone: 3 }, r.ups, `<p><b>${c.icon} ${esc(c.name)}</b> ${rarTag(d.id)}</p>`);
    popup('<h3>BƯỚC TIẾP THEO</h3><div class="big-i">⚔️</div><p>Hãy vào <b>Đấu Trường</b> để đánh trận PvP đầu tiên. Xong trận, mọi tính năng sẽ mở khoá.</p>', 'ĐI THÔI', () => enterHome());
  },
  play() { if (!G.s || screen !== 'home') return; startPvp({}); },
  picker() { cur = null; openPicker(); },
  close() { cur = null; q$('#modal').classList.add('hidden'); refresh(); },
  popok() { const cb = popCb; popCb = null; nextPop(); if (cb) cb(); },
  cyes() { const c = confCb; confCb = null; q$('#pop').classList.add('hidden'); popOpen = false; if (c && c.yes) c.yes(); },
  cno() { const c = confCb; confCb = null; q$('#pop').classList.add('hidden'); popOpen = false; if (c && c.no) c.no(); },
  logout() { confirmBox('Đăng xuất?', 'Tiến trình đã được lưu sẵn.', 'ĐĂNG XUẤT', () => { if (onl() && N.net.token) { N.logout(); M.leaveOnline(); M.NET.push = null; } else M.Acc.logout(); cur = null; shownCheckin = false; showLogin(); }); },
  reset() { confirmBox('Xoá tiến trình?', 'Mất hết quái, tiền và cấp độ của tài khoản này. Không hoàn tác được.', 'XOÁ', () => { M.Acc.reset(); cur = null; q$('#modal').classList.add('hidden'); tutDone = false; enterHome(); toast('Đã xoá tiến trình.'); }); },
  shop(d) { if (d && d.t) shopTab = d.t; openModal('SHOP', shopHTML); },
  stab(d) { shopTab = d.t; drawModal(); },
  sfil(d) { shopFilter = d.t; drawModal(); },
  buy(d) {
    const r = M.buyMonster(d.id); if (!r.ok) { toast(r.msg); return; }
    const c = BY_ID[d.id]; popup(`<h3>MUA THÀNH CÔNG!</h3><div class="big-i">${c.icon}</div><p><b>${esc(c.name)}</b> ${rarTag(d.id)}</p><p style="font-size:12px;opacity:.7">Vào mục QUÁI để chọn dùng và nâng cấp.</p>`, 'TUYỆT'); refresh();
  },
  item(d) { const r = M.buyItem(d.id); if (!r.ok) { toast(r.msg); return; } toast('Đã mua ' + M.ITEMS.find((i) => i.id === d.id).name); levelPopups(r.ups); refresh(); },
  topup() { openModal('NẠP & TIỀN TỆ', topupHTML); },
  testtop(d) { const r = M.testTopup(+d.n); if (!r.ok) { toast(r.msg); return; } toast(`+${d.n} Kim Cương (nạp thử)`); refresh(); },
  quests() { M.refreshPeriods(); openModal('NHIỆM VỤ', questsHTML); },
  qtab(d) { questTab = d.t; drawModal(); },
  claimq(d) { const r = M.claimQuest(d.s, +d.i); if (!r.ok) { toast(r.msg); return; } rewardPopup('NHẬN THƯỞNG', r.reward, r.ups); refresh(); },
  claimb() { const r = M.claimDailyBonus(); if (!r.ok) { toast(r.msg); return; } rewardPopup('THƯỞNG NGÀY', r.reward, r.ups); refresh(); },
  events() { evTab = 'ev'; openModal('HOẠT ĐỘNG & SỰ KIỆN', eventsHTML); },
  checkin() { evTab = 'ci'; openModal('HOẠT ĐỘNG & SỰ KIỆN', eventsHTML); },
  etab(d) { evTab = d.t; drawModal(); },
  docheck() { const r = M.doCheckin(); if (!r.ok) { toast(r.msg); return; } rewardPopup(`ĐIỂM DANH NGÀY ${r.day}`, r.reward, r.ups); refresh(); },
  claime(d) {
    const e = M.activeEvents().find((x) => x.id === d.e), r = e && M.claimEvent(e, +d.i); if (!r || !r.ok) { toast((r && r.msg) || 'Lỗi'); return; }
    rewardPopup('QUÀ SỰ KIỆN', r.reward, r.ups); refresh();
  },
  wheel() { openModal('VÒNG QUAY MAY MẮN', wheelHTML, true); },
  spin(d) {
    if (spinning) return; const r = M.spinWheel(d.p === '1'); if (!r.ok) { toast(r.msg); return; }
    const wh = q$('#wh'); if (!wh) return; spinning = true;
    const target = (360 - (r.idx + .5) * 45 + 360) % 360, cr = wheelRot % 360;
    wheelRot += 360 * 5 + ((target - cr) + 360) % 360;
    wh.style.transition = 'transform 4s cubic-bezier(.12,.62,.08,1)'; wh.style.transform = `rotate(${wheelRot}deg)`;
    setTimeout(() => { spinning = false; rewardPopup('TRÚNG THƯỞNG!', r.prize.r, r.ups); refresh(); }, 4200);
  },
  medals() { openModal('HUY CHƯƠNG', medalsHTML); },
  claimm(d) { const r = M.claimMedal(d.id); if (!r.ok) { toast(r.msg); return; } rewardPopup('HUY CHƯƠNG ' + M.MEDAL_TIER_NAME[r.tier].toUpperCase(), r.reward, r.ups); refresh(); },
  bag() { openModal('TÚI ĐỒ', bagHTML); },
  chest(d) {
    const r = M.openChest(d.k); if (!r.ok) { toast(r.msg); return; }
    const mon = r.monster ? BY_ID[r.monster] : null;
    popup(`<h3>MỞ RƯƠNG!</h3><div class="big-i">${mon ? mon.icon : rwIcon(r.reward)}</div>${mon ? `<p>Quái mới: <b>${esc(mon.name)}</b> ${rarTag(mon.id)}</p>` : ''}<p>${M.rewardText(r.reward) || ''}</p>`, 'NHẬN', () => levelPopups(r.ups)); refresh();
  },
  profile() { openModal('HỒ SƠ', profileHTML); },
  rename() { const r = M.Acc.rename(q$('#rn').value); toast(r.ok ? 'Đã đổi tên.' : r.msg); refresh(); },
  testtog(d, el) { M.Acc.setTest(el.checked); toast(el.checked ? 'Đã bật chế độ thử nghiệm.' : 'Đã tắt (quái và tiền đã có vẫn giữ nguyên).'); refresh(); }
};
