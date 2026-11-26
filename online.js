/* online.js — các màn hình cần máy chủ: bạn bè, thư, phòng chơi chung, chọn tank, đếm ngược 3-2-1, lời mời.
   hub.js gọi installOnline(ctx) sau khi cài feat.js. Khi chưa kết nối server thì không làm gì (game chạy chế độ một mình). */
import * as N from './net.js';
const { net } = N;

export function installOnline(ctx) {
  const { M, BB, BY_ID, ACT, esc, fmt, tabsHTML, toast, popup, rewardPopup, openModal, drawModal, refresh, root, F } = ctx;
  const G = M.G, me = () => net.name, title = () => (ctx.cur ? ctx.cur.title : '');
  root.insertAdjacentHTML('beforeend', '<div id="invs"></div><div id="cdown" class="hidden"></div>');
  const setF = (r) => { if (r && r.friends) net.friends = { friends: r.friends, inReq: r.inReq, outReq: r.outReq, recent: r.recent }; };
  const live = () => net.ready && M.NET.on;
  const redrawIf = (...t) => { if (t.includes(title())) drawModal(); };

  /* =================================================================
     Bạn bè
  ================================================================= */
  let fTab = 'list';
  const ST = { online: ['Online', '#1fb35f'], room: ['Trong phòng', '#2f8cff'], match: ['Đang đấu', '#e5484d'], offline: ['Ngoại tuyến', '#9aa0b0'] };
  const ORDER = { match: 0, room: 1, online: 2, offline: 3 };
  const frow = (x, btns) => { const [t, c] = ST[x.st] || ST.offline; return `<div class="row"><div style="font-size:26px">${x.st === 'offline' ? '👤' : '🟢'}</div><div class="t">${esc(x.name)}<small>Lv.${x.lv} · <span style="color:${c}">${t}</span></small></div>${btns}</div>`; };
  function friendsHTML() {
    const f = net.friends;
    let h = tabsHTML('ftab', [['list', `Bạn bè (${f.friends.length})`], ['req', `Lời mời${f.inReq.length ? ' (' + f.inReq.length + ')' : ''}`], ['add', 'Thêm bạn'], ['recent', 'Gần đây']], fTab);
    if (fTab === 'list') {
      const list = f.friends.slice().sort((a, b) => ORDER[a.st] - ORDER[b.st] || a.name.localeCompare(b.name));
      h += list.length ? list.map((x) => frow(x, `<div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end">
        <button class="bt sm" title="Tặng 5 thể lực" data-a="fgift" data-n="${esc(x.name)}">🎁</button><button class="bt sm blue" data-a="fchat" data-n="${esc(x.name)}" ${x.st === 'offline' ? 'disabled' : ''}>💬</button>
        <button class="bt sm green" data-a="finv" data-n="${esc(x.name)}" ${x.st === 'offline' ? 'disabled' : ''}>MỜI</button><button class="bt sm red" data-a="fsolo" data-n="${esc(x.name)}" ${x.st === 'offline' ? 'disabled' : ''}>SOLO</button>
        <button class="bt sm gray" data-a="frm" data-n="${esc(x.name)}">✕</button></div>`)).join('') : '<div class="note" style="padding:24px">Chưa có bạn bè. Sang tab "Thêm bạn" để gửi lời mời.</div>';
      h += '<div class="note" style="text-align:left;margin-top:8px">🎁 tặng 5 thể lực (mỗi bạn một lần mỗi ngày) · 💬 chat riêng · MỜI vào phòng của bạn · SOLO tạo phòng 1v1 và mời luôn.</div>';
    } else if (fTab === 'req') {
      h += f.inReq.length ? `<div class="sec">NGƯỜI MUỐN KẾT BẠN</div>${f.inReq.map((n) => `<div class="row"><div style="font-size:26px">📨</div><div class="t">${esc(n)}</div><button class="bt sm green" data-a="facc" data-n="${esc(n)}">CHẤP NHẬN</button><button class="bt sm gray" data-a="fdec" data-n="${esc(n)}">TỪ CHỐI</button></div>`).join('')}` : '<div class="note" style="padding:16px">Không có lời mời nào.</div>';
      if (f.outReq.length) h += `<div class="sec">ĐÃ GỬI, CHỜ TRẢ LỜI</div>${f.outReq.map((n) => `<div class="row"><div class="t">${esc(n)}</div><button class="bt sm gray" data-a="fdec" data-n="${esc(n)}" data-out="1">HUỶ</button></div>`).join('')}`;
    } else if (fTab === 'add') {
      h += `<div class="sec">KẾT BẠN THEO TÊN TÀI KHOẢN</div><div class="bar" style="display:flex;gap:8px"><input class="ip" id="fadd" maxlength="16" placeholder="Nhập tên người chơi"><button class="bt green" data-a="fsend">GỬI LỜI MỜI</button></div><div class="note" style="text-align:left;margin-top:8px">Hai bên cùng đồng ý thì thành bạn. Bạn bè tối đa 100 người.</div>`;
    } else {
      h += f.recent.length ? `<div class="sec">NGƯỜI VỪA CHƠI CÙNG</div>${f.recent.map((x) => frow(x, f.friends.some((z) => z.name === x.name) ? '<span style="font-size:12px;opacity:.6">đã là bạn</span>' : `<button class="bt sm green" data-a="fsend" data-n="${esc(x.name)}">KẾT BẠN</button>`)).join('')}` : '<div class="note" style="padding:24px">Chưa có ai. Chơi một trận chung phòng để thấy tên ở đây.</div>';
    }
    return h;
  }
  async function reloadFriends() { const r = await N.req('friends'); if (r.ok) { setF(r); redrawIf('BẠN BÈ'); if (ctx.screen === 'home') refresh(); } }
  const friendActs = {
    friends() { if (!live()) { toast('Bạn bè cần kết nối máy chủ. Hãy mở game từ địa chỉ server của bạn.'); return; } openModal('BẠN BÈ', friendsHTML); reloadFriends(); },
    ftab(d) { fTab = d.t; drawModal(); },
    async fsend(d) {
      const n = d.n || (root.querySelector('#fadd') ? root.querySelector('#fadd').value.trim() : ''); if (!n) { toast('Nhập tên người chơi.'); return; }
      const r = await N.req('friend_add', { name: n }); toast(r.msg || 'Đã gửi.'); if (r.ok) { setF(r); const i = root.querySelector('#fadd'); if (i) i.value = ''; } drawModal(); refresh();
    },
    async facc(d) { const r = await N.req('friend_accept', { name: d.n }); if (r.ok) { setF(r); toast(`Đã kết bạn với ${d.n}.`); } else toast(r.msg); drawModal(); refresh(); },
    async fdec(d) { const r = await N.req('friend_decline', { name: d.n }); if (r.ok) setF(r); drawModal(); refresh(); },
    async frm(d) { if (!confirm(`Xóa ${d.n} khỏi danh sách bạn bè?`)) return; const r = await N.req('friend_remove', { name: d.n }); if (r.ok) setF(r); drawModal(); },
    async fgift(d) { const r = await N.req('friend_gift', { name: d.n }); toast(r.msg || (r.ok ? 'Đã tặng.' : 'Lỗi')); },
    fchat(d) { F.chatPriv(d.n); toast(`Chat riêng với ${d.n}: gõ ở khung chat góc dưới trái.`); ctx.closeModal(); },
    async finv(d) {
      if (!net.room) { const r = await N.req('room_create', { size: 3 }); if (!r.ok) { toast(r.msg); return; } net.room = r.room; }
      const r2 = await N.req('room_invite', { name: d.n }); toast(r2.msg || 'Đã mời.'); openArena();
    },
    async fsolo(d) {
      if (net.room) await N.req('room_leave');
      const r = await N.req('room_create', { size: 1, name: `Solo ${me()} vs ${d.n}` }); if (!r.ok) { toast(r.msg); return; } net.room = r.room;
      const r2 = await N.req('room_invite', { name: d.n }); toast(r2.msg || 'Đã mời.'); openArena();
    }
  };

  /* =================================================================
     Thư
  ================================================================= */
  let mails = [], mailBusy = false;
  const ago = (t) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.floor(m / 60) + ' giờ trước' : Math.floor(m / 1440) + ' ngày trước'; };
  function mailHTML() {
    const n = mails.filter((m) => !m.claimed).length;
    return `<div class="bar" style="display:flex;gap:8px;margin-bottom:8px"><button class="bt sm green" data-a="mall" ${n ? '' : 'disabled'}>NHẬN TẤT CẢ (${n})</button></div>` + (mails.length ? mails.map((m) => `<div class="row" style="${m.claimed ? 'opacity:.6' : ''}"><div style="font-size:26px">${m.claimed ? '📭' : '📬'}</div><div class="t"><b>${esc(m.title)}</b> <small style="display:inline">· ${esc(m.from)} · ${ago(m.at)}</small>${m.body ? `<small>${esc(m.body)}</small>` : ''}<small>🎁 ${M.rewardText(m.reward) || '—'}</small></div>${m.claimed ? `<button class="bt sm gray" data-a="mdel" data-id="${m.id}">XOÁ</button>` : `<button class="bt sm green" data-a="mget" data-id="${m.id}">NHẬN</button>`}</div>`).join('') : '<div class="note" style="padding:24px">Hộp thư trống.</div>');
  }
  async function loadMail() { const r = await N.req('mail_list'); if (r.ok) { mails = r.mail; net.unread = mails.filter((m) => !m.claimed).length; } redrawIf('THƯ'); if (ctx.screen === 'home') refresh(); }
  const mailActs = {
    mail() { if (!live()) { toast('Thư cần kết nối máy chủ.'); return; } openModal('THƯ', mailHTML); loadMail(); },
    async mget(d) {
      if (mailBusy) return; mailBusy = true; const r = await N.req('mail_claim', { mid: +d.id }); mailBusy = false;
      if (!r.ok) { toast(r.msg); return; } const m = mails.find((x) => x.id === +d.id); if (m) m.claimed = true; net.unread = r.n;
      const ups = M.grant(r.reward); rewardPopup('NHẬN THƯ', r.reward, ups); refresh();
    },
    async mall() {
      if (mailBusy) return; mailBusy = true; const r = await N.req('mail_claim_all'); mailBusy = false;
      if (!r.ok) { toast(r.msg); return; } for (const m of mails) m.claimed = true; net.unread = 0;
      const ups = M.grant(r.reward); rewardPopup(`NHẬN ${r.count} THƯ`, r.reward, ups); refresh();
    },
    async mdel(d) { await N.req('mail_del', { mid: +d.id }); mails = mails.filter((m) => m.id !== +d.id); drawModal(); }
  };

  /* =================================================================
     Đấu Trường online: danh sách phòng, phòng chờ
  ================================================================= */
  let rooms = [], rt = 0;
  async function loadRooms() { const r = await N.req('room_list'); if (r.ok) { rooms = r.rooms; redrawIf('ĐẤU SO TÀI'); } }
  function openArena() {
    openModal('ĐẤU SO TÀI', arenaHTML); loadRooms(); clearInterval(rt);
    rt = setInterval(() => { if (title() === 'ĐẤU SO TÀI' && !net.room) loadRooms(); else if (title() !== 'ĐẤU SO TÀI') clearInterval(rt); }, 5000);
  }
  function arenaHTML() {
    if (net.room) return roomHTML(net.room);
    return `<div class="sec">PHÒNG ĐANG MỞ · tạo phòng, mời bạn bè, thêm bot hoặc solo 1v1</div>
      <div class="rmh"><span>ID</span><span>Tên phòng</span><span>Chế độ</span><span>Cỡ</span><span>Người</span><span>Trạng thái</span><span></span></div>
      ${rooms.length ? rooms.map((x) => `<div class="rmr"><span>#${x.id}</span><span>${esc(x.name)}<small> · ${esc(x.host)}</small></span><span>Đấu Đội</span><span>${x.size}v${x.size}</span><span>${x.n}${x.bots ? '+' + x.bots + ' bot' : ''}</span><span style="color:${x.state === 'wait' ? '#0b7a43' : '#b3261e'}">${x.state === 'wait' ? 'Đang chờ' : 'Đang đấu'}</span>${x.state === 'wait' ? `<button class="bt sm green" data-a="orjoin" data-id="${x.id}">VÀO</button>` : '<span></span>'}</div>`).join('') : '<div class="note" style="padding:22px">Chưa có phòng nào. Hãy tạo phòng đầu tiên!</div>'}
      <div class="rmb"><input class="ip" id="rmid" placeholder="Nhập ID phòng" style="width:140px"><button class="bt sm blue" data-a="orfind">TÌM PHÒNG</button><button class="bt sm" data-a="orcreate">TẠO PHÒNG</button><button class="bt sm gray" data-a="orreload">LÀM MỚI</button><button class="bt" style="font-size:18px" data-a="rmquick">CHƠI NHANH (BOT)</button></div>`;
  }
  const slotHTML = (r, sl, side, i, host) => {
    const you = sl.k === 'human' && sl.name === me();
    if (sl.k === 'off') return '';
    if (sl.k === 'human') return `<div class="sl2 ${you ? 'you' : ''}"><b>${esc(sl.name)}${sl.name === r.host ? ' 👑' : ''}</b><small>Lv.${sl.lv}${you ? ' · bạn' : ''}</small>${host && !you ? `<button class="x" style="width:22px;height:22px;font-size:11px;position:absolute;right:4px;top:4px" data-a="orslot" data-side="${side}" data-i="${i}" data-act="kick">✕</button>` : ''}</div>`;
    if (sl.k === 'bot') return `<div class="sl2"><b>🤖 ${esc(sl.name)}</b><small>Bot AI</small>${host ? `<button class="x" style="width:22px;height:22px;font-size:11px;position:absolute;right:4px;top:4px" data-a="orslot" data-side="${side}" data-i="${i}" data-act="clear">✕</button>` : ''}</div>`;
    if (sl.k === 'lock') return `<div class="sl2 lk"><b>🔒 Đã khóa</b>${host ? `<button class="bt sm gray" data-a="orslot" data-side="${side}" data-i="${i}" data-act="unlock">MỞ</button>` : ''}</div>`;
    return `<div class="sl2 em"><button class="bt sm" data-a="ormove" data-side="${side}" data-i="${i}">VÀO Ô NÀY</button>${host ? `<div style="display:flex;gap:4px;margin-top:4px"><button class="bt sm blue" data-a="orslot" data-side="${side}" data-i="${i}" data-act="bot">+ BOT</button><button class="bt sm gray" data-a="orslot" data-side="${side}" data-i="${i}" data-act="lock">KHÓA</button></div>` : ''}</div>`;
  };
  function roomHTML(r) {
    const host = r.host === me(), chips = (k, vals, cur, fmtv) => `<div class="tabs">${vals.map((v) => `<button class="${cur === v ? 'on' : ''}" ${host ? `data-a="orcfg" data-k="${k}" data-v="${v}"` : ''}>${fmtv(v)}</button>`).join('')}</div>`;
    return `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap"><div><b style="font-size:18px">#${r.id} ${esc(r.name)}</b><div style="font-size:11px;opacity:.7">Chủ phòng: ${esc(r.host)} · Đấu Đội ${r.size}v${r.size} · Sân Cỏ${r.priv ? ' · Riêng tư' : ''}</div></div>
      <div style="display:flex;gap:6px"><button class="bt sm green" data-a="orinvite">MỜI BẠN</button><button class="bt sm gray" data-a="orleave">← RỜI PHÒNG</button></div></div>
      <div class="rmcols"><div><div class="sec" style="color:#d92b20;opacity:1">PHE ĐỎ</div>${r.slots.red.map((s, i) => slotHTML(r, s, 'red', i, host)).join('')}</div>
      <div class="rmmid"><div class="rmmap">🗺️<small>Sân Cỏ 36×24</small></div>
        <div class="sec" style="margin:6px 0 3px">CỠ TRẬN</div>${chips('size', [1, 2, 3], r.size, (v) => `${v}v${v}`)}
        <div class="sec" style="margin:6px 0 3px">HẠ GỤC ĐỂ THẮNG</div>${chips('goal', [15, 25, 40], r.goal, (v) => v)}
        <div class="sec" style="margin:6px 0 3px">THỜI GIAN (PHÚT)</div>${chips('time', [3, 4, 5], r.time, (v) => v)}
        ${host ? `<button class="bt sm" style="margin-top:8px" data-a="orcfg" data-k="priv" data-v="${r.priv ? 0 : 1}">${r.priv ? '🔒 Riêng tư (bấm để mở)' : '🌐 Công khai (bấm để ẩn)'}</button>` : ''}</div>
      <div><div class="sec" style="color:#0083c7;opacity:1">PHE XANH</div>${r.slots.blue.map((s, i) => slotHTML(r, s, 'blue', i, host)).join('')}</div></div>
      <div style="text-align:center;margin-top:12px">${host ? '<button class="bt xl" style="font-size:24px;padding:8px 40px" data-a="orstart">BẮT ĐẦU</button>' : '<div class="note" style="font-size:14px">Đang chờ chủ phòng bắt đầu…</div>'}</div>
      <div class="note" style="margin-top:8px">Bắt đầu xong, mọi người vào màn chọn tank và xác nhận. Đủ xác nhận thì đếm ngược 3-2-1 rồi vào trận. Phe nào cũng có thể thêm bot. Muốn bạn bè solo với nhau: chọn cỡ 1v1.</div>`;
  }
  const arenaActs = {
    arena() { if (!live()) { offlineArena(); return; } openArena(); },
    orreload() { loadRooms(); },
    async orcreate() { const r = await N.req('room_create', { size: 3, name: 'Phòng của ' + me() }); if (!r.ok) { toast(r.msg); return; } net.room = r.room; drawModal(); },
    async orjoin(d) { await joinRoom(+d.id); },
    async orfind() { const v = +(root.querySelector('#rmid') || {}).value; if (!v) { toast('Nhập ID phòng.'); return; } await joinRoom(v); },
    async orleave() { await N.req('room_leave'); net.room = null; loadRooms(); drawModal(); },
    async ormove(d) { const r = await N.req('room_move', { side: d.side, i: +d.i }); if (!r.ok) toast(r.msg); },
    async orslot(d) { const r = await N.req('room_slot', { side: d.side, i: +d.i, act: d.act }); if (!r.ok) toast(r.msg); },
    async orcfg(d) { const v = d.k === 'priv' ? !!+d.v : +d.v, r = await N.req('room_cfg', { [d.k]: v }); if (!r.ok) toast(r.msg); },
    async orstart() { const r = await N.req('room_start'); if (!r.ok) toast(r.msg); },
    orinvite() {
      const list = net.friends.friends.filter((x) => x.st !== 'offline');
      popup(`<h3>MỜI BẠN BÈ</h3>${list.length ? list.map((x) => `<div class="row"><div class="t">${esc(x.name)}<small>Lv.${x.lv}</small></div><button class="bt sm green" data-a="oinv" data-n="${esc(x.name)}">MỜI</button></div>`).join('') : '<p>Chưa có bạn bè nào đang online.</p>'}`, 'ĐÓNG');
    },
    async oinv(d) { const r = await N.req('room_invite', { name: d.n }); toast(r.msg || (r.ok ? 'Đã mời.' : 'Lỗi')); },
    async invyes(d, el) { el.closest('.inv').remove(); await joinRoom(+d.id); },
    invno(d, el) { el.closest('.inv').remove(); }
  };
  const offlineArena = ACT.arena;
  async function joinRoom(id) {
    if (net.room && net.room.id === id) { openArena(); return; }
    const r = await N.req('room_join', { id }); if (!r.ok) { toast(r.msg); return; }
    net.room = r.room; if (title() === 'ĐẤU SO TÀI') drawModal(); else if (ctx.screen === 'home') { ctx.closeModal(); openArena(); }
  }

  /* =================================================================
     Chọn tank, xác nhận, đếm ngược
  ================================================================= */
  let pickOn = false, pickSel = null, pickT = 0, pickEnd = 0;
  function pickHTML() {
    const s = G.s, r = net.room; if (!r) return '';
    const owned = Object.keys(s.owned).sort((a, b) => M.power(s, b) - M.power(s, a)), mine = [...r.slots.blue, ...r.slots.red].find((x) => x.k === 'human' && x.name === me());
    const col = (side, c, n) => `<div><div class="sec" style="color:${c};opacity:1;margin:0 0 4px">${n}</div>${r.slots[side].filter((x) => x.k === 'human' || x.k === 'bot').map((x) => `<div class="row" style="padding:5px 9px;margin-bottom:5px"><div style="font-size:22px">${x.k === 'bot' ? '🤖' : x.tank && BY_ID[x.tank] ? BY_ID[x.tank].icon : '❔'}</div><div class="t" style="font-size:13px">${esc(x.name)}<small>${x.k === 'bot' ? 'Bot chọn ngẫu nhiên' : x.tank && BY_ID[x.tank] ? esc(BY_ID[x.tank].name) : 'đang chọn…'}</small></div>${x.k === 'human' ? (x.ready ? '<span style="color:#1fb35f;font-size:20px">✔</span>' : '<span style="opacity:.4">…</span>') : ''}</div>`).join('')}</div>`;
    return `<div class="split" style="height:auto"><div class="l" style="width:420px;max-height:420px"><div class="sec" style="margin-top:0">CHỌN QUÁI CỦA BẠN</div><div class="grid" style="grid-template-columns:repeat(3,1fr)">${owned.map((id) => { const q = BY_ID[id], o = s.owned[id]; return `<div class="gc ${id === pickSel ? 'sel' : ''}" data-a="pkpick" data-id="${id}" style="cursor:pointer;padding:6px 4px"><div class="em" style="background:${q.color};width:46px;height:46px;font-size:24px">${q.icon}</div><b style="font-size:12px">${esc(q.name)}</b><small>★${o.star} · ${fmt(M.power(s, id))}</small></div>`; }).join('')}</div></div>
      <div class="r">${col('red', '#d92b20', 'PHE ĐỎ')}${col('blue', '#0083c7', 'PHE XANH')}
      <div style="text-align:center;margin-top:10px"><div style="font-size:15px;margin-bottom:6px">Tự xác nhận sau <b id="pkT">${Math.max(0, Math.ceil((pickEnd - Date.now()) / 1000))}</b> giây</div>
      <button class="bt xl ${mine && mine.ready ? 'gray' : ''}" style="font-size:22px;padding:8px 30px" data-a="pkready">${mine && mine.ready ? 'HUỶ XÁC NHẬN' : 'XÁC NHẬN'}</button></div></div></div>`;
  }
  async function sendPick(id) { pickSel = id; const r = await N.req('pick_set', { tank: id, mods: M.mods(G.s, id) }); if (!r.ok && r.msg) toast(r.msg); }
  const pickActs = {
    pkpick(d) { sendPick(d.id); drawModal(); },
    async pkready() { const r = net.room, mine = r && [...r.slots.blue, ...r.slots.red].find((x) => x.k === 'human' && x.name === me()); await N.req('pick_ready', { on: !(mine && mine.ready) }); }
  };
  function onRoom(m) {
    const r = m.room; if (!r) return;
    if (r.state === 'pick' && !pickOn) {
      pickOn = true; pickEnd = Date.now() + 30000; ctx.closeModal(); pickSel = G.s.sel; sendPick(pickSel); openModal('CHỌN TANK', pickHTML);
      clearInterval(pickT); pickT = setInterval(() => { const e = root.querySelector('#pkT'); if (e) e.textContent = Math.max(0, Math.ceil((pickEnd - Date.now()) / 1000)); else clearInterval(pickT); }, 300);
    } else if (r.state !== 'pick' && pickOn) { pickOn = false; clearInterval(pickT); if (title() === 'CHỌN TANK') ctx.closeModal(); }
    else redrawIf('CHỌN TANK', 'ĐẤU SO TÀI');
    if (ctx.screen === 'home' && title() !== 'ĐẤU SO TÀI' && title() !== 'CHỌN TANK') refresh();
  }
  const cd = () => root.querySelector('#cdown');
  function showCd(t, big) { const e = cd(); e.textContent = t; e.className = big ? 'big' : ''; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }
  function hideCd() { cd().className = 'hidden'; }
  function onPrep(m) {
    pickOn = false; clearInterval(pickT); ctx.closeModal(); ctx.beginMp(); F.chatShow(false);
    showCd('Chuẩn bị…', false); M.persist();
    BB.startMatch({ mode: 'mp', role: m.host === me() ? 'host' : 'guest', me: me(), plan: m.plan, seed: m.seed, goal: m.goal, time: m.time });
  }
  const onCount = (m) => showCd(String(m.n), true);
  function onGo() { showCd('CHIẾN!', true); setTimeout(hideCd, 800); BB.netGo(); }
  function onEnd(m) { hideCd(); BB.netEnd(m.out, m.abort, m.msg); }

  /* =================================================================
     Lời mời, thông báo
  ================================================================= */
  function onInvite(m) {
    const box = root.querySelector('#invs'), d = document.createElement('div'); d.className = 'inv pn';
    d.innerHTML = `<div>🎮 <b>${esc(m.from)}</b> mời bạn vào phòng “${esc(m.roomName)}”</div><div style="display:flex;gap:6px;margin-top:6px"><button class="bt sm green" data-a="invyes" data-id="${m.roomId}">CHẤP NHẬN</button><button class="bt sm gray" data-a="invno">TỪ CHỐI</button></div>`;
    box.appendChild(d); setTimeout(() => d.remove(), 15000);
  }
  const pwActs = {
    async pwchg() {
      const o = root.querySelector('#pwo'), n = root.querySelector('#pwn'), n2 = root.querySelector('#pwn2'); if (!o) return;
      if (n.value !== n2.value) { toast('Hai mật khẩu mới không khớp.'); return; }
      const r = await N.req('pw_change', { old: o.value, pw: n.value }); toast(r.ok ? 'Đã đổi mật khẩu.' : r.msg); if (r.ok) { o.value = n.value = n2.value = ''; }
    }
  };

  Object.assign(ACT, friendActs, mailActs, arenaActs, pickActs, pwActs);
  return { onRoom, onPrep, onCount, onGo, onEnd, onInvite, reloadFriends, hideCd, loadMail };
}
