/* feat.js — các màn hình lớn: Kho Quái, Kho Báu (gacha), Đấu Trường (danh sách phòng, phòng chờ, ghép trận),
   chat giả lập, Phụ Bản. hub.js gọi install(ctx) một lần lúc khởi động. */

export function install(ctx) {
  const { M, BB, ROSTER, BY_ID, ACT, esc, fmt, curIcon, rwIcon, rarTag, tabsHTML, toast, popup, levelPopups, openModal, drawModal, refresh, root, startPvp, startPve, openPicker } = ctx;
  const G = M.G;
  const NAMES = ['quang030', 'PPAP', 'GODA', 'uprat88', 'MooneRed', 'NinjaBu', 'BanhBao', 'SoiXam', 'KemDau', 'TraDao', 'HuyCan', 'MeoMun', 'Lizard9', 'BimBim'];
  const pickOf = (a) => a[Math.floor(Math.random() * a.length)];

  /* =================================================================
     Kho Quái (3 cột): danh sách · chi tiết · nâng cấp
  ================================================================= */
  let gSel = null, gTab = 'enh';
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(M.MAX_STAR - n);
  function garageOrder(s) {
    const owned = Object.keys(s.owned).sort((a, b) => (b === s.sel) - (a === s.sel) || M.power(s, b) - M.power(s, a));
    const rest = ROSTER.map((r) => r.id).filter((id) => !s.owned[id]).sort((a, b) => (s.shards[b] || 0) - (s.shards[a] || 0));
    return [...owned, ...rest];
  }
  function garageHTML() {
    const s = G.s, order = garageOrder(s); if (!gSel || !BY_ID[gSel]) gSel = s.sel;
    const id = gSel, r = BY_ID[id], o = s.owned[id], m = M.mods(s, id), sh = s.shards[id] || 0;
    const left = order.map((x) => {
      const q = BY_ID[x], oo = s.owned[x];
      return `<div class="lst ${x === id ? 'sel' : ''}" data-a="gsel" data-id="${x}" style="${oo ? '' : 'opacity:.62'}"><div class="em" style="background:${q.color}">${q.icon}</div><div style="flex:1;min-width:0">${esc(q.name)}${x === s.sel ? ' ✔' : ''}<br><small style="opacity:.65">${oo ? stars(oo.star) : `🔒 ${s.shards[x] || 0}/${M.combineNeed(x)} mảnh`}</small></div></div>`;
    }).join('');
    const row = (n, a, b, suf) => `<div class="row" style="padding:3px 9px;margin-bottom:4px"><div class="t" style="font-size:12px">${n}</div><b style="font-weight:400;font-size:13px">${a}${suf || ''}</b>${b ? `<span style="font-size:11px;color:#0b7a43">${b}</span>` : ''}</div>`;
    const pct = (v) => (v > 0 ? `+${Math.round(v * 100)}%` : '');
    const mid = `<div style="text-align:center"><div class="gav" style="background:${r.color}">${r.icon}</div><div style="font-size:20px">${esc(r.name)}</div>${rarTag(id)} <span style="font-size:12px;opacity:.7">${r.role}</span>
      <div style="font-size:20px;color:#f5a000;letter-spacing:2px">${o ? stars(o.star) : '☆☆☆☆☆'}</div>${o ? `<div style="font-size:12px">Lực chiến <b>${fmt(M.power(s, id))}</b></div>` : ''}</div>
      <div style="margin-top:6px">${row('HP', fmt(r.hp * m.hp), pct(m.hp - 1))}${row('ATK', fmt(r.atk * m.atk), pct(m.atk - 1))}${row('DEF', fmt(r.def + m.def), m.def ? '+' + Math.round(m.def * 10) / 10 : '')}${row('Tốc chạy', (r.spd * m.spd).toFixed(2), pct(m.spd - 1), ' t/s')}${row('Tốc bắn', (r.aspd * m.aspd).toFixed(2), pct(m.aspd - 1), '/s')}</div>
      <div class="sec" style="margin:6px 0 4px">KỸ NĂNG</div>${r.skills.map((k, i) => `<div class="skrow"><div class="ic">${k.icon}<em>${k.key}</em></div><div style="font-size:11px"><b style="font-size:12px">${k.name}${o ? ' · Lv.' + o.sk['lqer'[i]] : ''}</b>${k.desc}</div></div>`).join('')}
      <div style="display:flex;gap:6px;margin-top:8px;justify-content:center">${o && id !== s.sel ? `<button class="bt sm green" data-a="guse" data-id="${id}">DÙNG QUÁI NÀY</button>` : ''}<button class="bt sm blue" data-a="gview" data-id="${id}">XEM 3D</button></div>`;
    let right = tabsHTML('gtab', [['enh', 'Cường Hóa'], ['star', 'Tiến Hóa'], ['skl', 'Kỹ Năng'], ['pet', 'Linh Thú']], gTab);
    if (!o) {
      const p = M.shopPrice(id), need = M.combineNeed(id);
      right = `<div class="sec">CHƯA SỞ HỮU</div><div class="row"><div class="t">Mua trong Shop<small>${p.off ? `<s>${fmt(p.orig)}</s> ` : ''}${curIcon(p.cur)} ${fmt(p.amt)}${p.off ? ` (-${p.off}%)` : ''}</small></div><button class="bt sm green" data-a="gbuy" data-id="${id}">MUA</button></div>
        <div class="row"><div class="t">Ghép từ mảnh<small>🧩 ${sh}/${need} mảnh. Kiếm từ Phụ Bản và Kho Báu.</small><div class="pb"><i style="width:${Math.min(100, sh / need * 100)}%"></i></div></div><button class="bt sm" data-a="gcombine" data-id="${id}" ${sh >= need ? '' : 'disabled'}>GHÉP</button></div>`;
    } else if (gTab === 'enh') {
      const cap = M.partCap(s);
      right += `<div class="sec" style="margin-top:0">CẤP LINH KIỆN TỐI ĐA = CẤP NHÂN VẬT (${cap}) · 💠 ${s.inv.stone} đá</div>${M.PARTS.map((p) => {
        const lv = o.p[p.k], c = M.partCost(id, lv), full = lv >= cap;
        return `<div class="row"><div style="font-size:26px">${p.icon}</div><div class="t">${p.name} · Lv.${lv}<small>${p.eff}</small></div>${full ? '<span style="font-size:11px;opacity:.6">Tối đa</span>' : `<div style="font-size:11px;text-align:right;line-height:1.3">🥈 ${fmt(c.xu)}<br>💠 ${c.stone}</div><button class="bt sm green" data-a="gpart" data-id="${id}" data-k="${p.k}">LÊN</button>`}</div>`;
      }).join('')}`;
    } else if (gTab === 'star') {
      const need = M.starNeed(o.star), c = M.starCost(id, o.star), max = o.star >= M.MAX_STAR;
      right += `<div style="text-align:center;font-size:32px;color:#f5a000;letter-spacing:4px;margin:6px 0">${stars(o.star)}</div>
        ${max ? '<div class="note">Đã đạt 5 sao.</div>' : `<div class="row"><div class="t">🧩 Mảnh ${esc(r.name)}: ${sh}/${need}<div class="pb"><i style="width:${Math.min(100, sh / need * 100)}%"></i></div><small>Mỗi sao: +10% HP và ATK, +3 DEF. Tốn ${fmt(c)} 🥈.</small></div></div>
        <div style="text-align:center"><button class="bt xl" style="font-size:22px;padding:8px 30px" data-a="gstar" data-id="${id}" ${sh >= need ? '' : 'disabled'}>TIẾN HÓA</button></div>`}
        <div class="note" style="margin-top:8px;text-align:left">Mảnh rơi ra từ Phụ Bản, Kho Báu, và khi quay trúng quái đã có. Chưa có thay đổi ngoại hình theo sao.</div>`;
    } else if (gTab === 'skl') {
      right += `<div class="sec" style="margin-top:0">📕 ${s.inv.book} sách kỹ năng</div>${M.SKILLS.map((k) => {
        const lv = o.sk[k.k], c = M.skillCost(lv), full = lv >= M.MAX_SKILL;
        return `<div class="row"><div style="font-size:24px">${k.icon}</div><div class="t">${k.name} <small style="display:inline">(${k.key})</small> · Lv.${lv}<small>${k.eff}</small></div>${full ? '<span style="font-size:11px;opacity:.6">Tối đa</span>' : `<div style="font-size:11px;text-align:right;line-height:1.3">🥈 ${fmt(c.xu)}<br>📕 ${c.book}</div><button class="bt sm green" data-a="gskill" data-id="${id}" data-k="${k.k}">LÊN</button>`}</div>`;
      }).join('')}`;
    } else right += '<div class="note" style="padding:30px 10px">Tài xế và Linh Thú sắp ra mắt.</div>';
    return `<div class="g3"><div class="gl">${left}</div><div class="gmid">${mid}</div><div class="gr">${right}</div></div>`;
  }
  const garageActs = {
    garage(d) { if (d && d.t) gTab = d.t; gSel = G.s.sel; openModal('KHO QUÁI', garageHTML); },
    gsel(d) { gSel = d.id; drawModal(); },
    gtab(d) { gTab = d.t; drawModal(); },
    guse(d) { G.s.sel = d.id; M.persist(); toast('Đã chọn ' + BY_ID[d.id].name); BB.setSel(d.id); refresh(); },
    gview(d) { cur_close(); openPicker(d.id); },
    gbuy(d) { ACT.buy({ id: d.id }); },
    gcombine(d) { const r = M.combine(d.id); if (!r.ok) { toast(r.msg); return; } popup(`<h3>GHÉP THÀNH CÔNG!</h3><div class="big-i">${BY_ID[d.id].icon}</div><p><b>${esc(BY_ID[d.id].name)}</b> ${rarTag(d.id)}</p>`, 'TUYỆT'); refresh(); },
    gpart(d) { const r = M.upgradePart(d.id, d.k); if (!r.ok) { toast(r.msg); return; } toast('Cường hóa thành công! Lv.' + r.lv); refresh(); },
    gstar(d) { const r = M.upgradeStar(d.id); if (!r.ok) { toast(r.msg); return; } popup(`<h3>TIẾN HÓA!</h3><div class="big-i">${BY_ID[d.id].icon}</div><p style="font-size:26px;color:#f5a000">${stars(r.star)}</p><p>${esc(BY_ID[d.id].name)} lên ${r.star} sao</p>`, 'TUYỆT'); refresh(); },
    gskill(d) { const r = M.upgradeSkill(d.id, d.k); if (!r.ok) { toast(r.msg); return; } toast('Kỹ năng lên Lv.' + r.lv); refresh(); }
  };
  const cur_close = () => ctx.closeModal();

  /* =================================================================
     Kho Báu (gacha) và rương chọn quái
  ================================================================= */
  function gachaHTML() {
    const s = G.s;
    return `<div class="sec">KHO BÁU · mỗi lượt quay +1 điểm may mắn, đủ ${M.PITY_MAX} điểm nhận Rương Chọn Quái Sử Thi</div>
      <div class="row"><div class="t">Điểm may mắn: ${s.pity}/${M.PITY_MAX}<div class="pb"><i style="width:${s.pity / M.PITY_MAX * 100}%"></i></div></div>${s.inv.pick ? `<button class="bt sm green" data-a="pickchest">CÓ ${s.inv.pick} RƯƠNG CHỌN</button>` : ''}</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${Object.entries(M.POOLS).map(([k, P]) => `<div class="gc" style="padding:12px"><div class="em" style="background:${k === 'dia' ? '#e8f6ff' : '#fff3d6'};font-size:34px">${k === 'dia' ? '💎' : '🎁'}</div><b style="font-size:17px">${P.name}</b><small>${P.desc}</small>
        <small>Quay 10 lần bảo đảm có ít nhất 1 phẩm Tím trở lên.</small>
        <div style="display:flex;gap:8px;margin-top:4px"><button class="bt sm green" data-a="pull" data-p="${k}" data-n="1">QUAY ×1<br>${curIcon(P.cur)} ${P.one}</button><button class="bt sm" data-a="pull" data-p="${k}" data-n="10">QUAY ×10<br>${curIcon(P.cur)} ${P.ten}</button></div></div>`).join('')}</div>
      <div class="note" style="margin-top:10px;text-align:left">Trùng quái đã có sẽ đổi thành mảnh để tiến hóa sao. Phẩm: Lục, Lam, Tím, Cam.</div>`;
  }
  function itemCell(it) {
    const q = M.QUALITY[it.q] || M.QUALITY[0]; let ic, lb;
    if (it.mon) { const r = BY_ID[it.mon]; ic = r.icon; lb = esc(r.name) + (it.dup ? `<br><small>Trùng → +${it.dup} mảnh</small>` : '<br><small>QUÁI MỚI!</small>'); }
    else if (it.shard) { ic = '🧩'; lb = `Mảnh ${esc(BY_ID[it.shard].name)} ×${it.n}`; }
    else { ic = rwIcon(it.r); lb = M.rewardText(it.r); }
    return `<div class="pc" style="border-color:${q.color};background:${q.color}22"><div class="pi">${ic}</div><div class="pl">${lb}</div></div>`;
  }
  const gachaActs = {
    pull(d) {
      const r = M.pull(d.p, +d.n); if (!r.ok) { toast(r.msg); return; }
      popup(`<h3>KẾT QUẢ KHO BÁU</h3><div class="pg">${r.items.map(itemCell).join('')}</div>${r.pick ? '<p>🌟 Bạn nhận 1 <b>Rương Chọn Quái Sử Thi</b> (xem trong Túi)!</p>' : ''}`, 'NHẬN', () => levelPopups(r.ups), 'wide'); refresh();
    },
    pickchest() {
      openModal('RƯƠNG CHỌN QUÁI SỬ THI', () => {
        const list = M.monsOf('epic').filter((id) => !G.s.owned[id]);
        return `<div class="sec">Chọn 1 quái Sử Thi chưa sở hữu · còn ${G.s.inv.pick} rương</div>${list.length ? `<div class="grid">${list.map((id) => `<div class="gc"><div class="em" style="background:${BY_ID[id].color}">${BY_ID[id].icon}</div><b>${esc(BY_ID[id].name)}</b>${rarTag(id)}<small>${BY_ID[id].role}</small><button class="bt sm green" data-a="claimpick" data-id="${id}">CHỌN</button></div>`).join('')}</div>` : '<div class="note">Bạn đã sở hữu hết quái Sử Thi.</div>'}`;
      });
    },
    claimpick(d) { const r = M.claimPick(d.id); if (!r.ok) { toast(r.msg); return; } popup(`<h3>NHẬN QUÁI!</h3><div class="big-i">${BY_ID[d.id].icon}</div><p><b>${esc(BY_ID[d.id].name)}</b> ${rarTag(d.id)}</p>`, 'TUYỆT'); refresh(); }
  };

  /* =================================================================
     Chat giả lập (chưa có server): bot chat Thế Giới, giới hạn 30 giây/tin
  ================================================================= */
  const CHANNELS = { all: ['Tổng', '#ffffff'], world: ['Thế Giới', '#ffb347'], guild: ['Guild', '#6df08a'], team: ['Team', '#7cc4ff'], priv: ['Riêng', '#ff9ae6'] };
  const BOT_LINES = ['ai chơi đấu đội 3v3 không?', 'shop có quái giảm giá kìa', 'vừa quay ra con Dragon nè', 'cần 2 người đánh phụ bản 2-5', 'quái Đỡ Đòn đánh gần có khiên ngon lắm', 'sự kiện Giờ Vàng 18h nhé mọi người', 'mới chơi, cho mình hỏi cách nâng sao?', 'ai rank cao kèm mình với', 'hôm nay điểm danh chưa mọi người ơi', 'bụi cỏ ẩn thân trốn bắn ngon', 'xạ thủ máu giấy mà dame to', 'chốt đơn: mình chơi Đấu Sĩ lao chém', 'vòng quay miễn phí hôm nay ra rương vàng 😍'];
  const chat = { tab: 'all', lines: [], tall: false, lastWorld: 0, timer: 0, seeded: null, built: false };
  const chatEl = () => root.querySelector('#chat');
  function chatBuild() {
    chatEl().innerHTML = `<div class="cht" id="cht"></div><div class="chl" id="chl"></div><div class="chi"><input id="chin" maxlength="80" placeholder="Nhập nội dung chat..." autocomplete="off"><button class="bt sm blue" data-a="chatsend">GỬI</button><button class="bt sm gray" data-a="chattall" title="Mở rộng / thu gọn">⇕</button></div>`;
    chatEl().querySelector('#chin').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); chatSend(); } });
    chat.built = true;
  }
  function chatDraw() {
    if (!chat.built) return;
    const t = chatEl().querySelector('#cht'), l = chatEl().querySelector('#chl');
    t.innerHTML = Object.entries(CHANNELS).map(([k, [n, c]]) => `<button class="${k === chat.tab ? 'on' : ''}" data-a="chattab" data-t="${k}" style="color:${k === chat.tab ? '#1b1f3b' : c}">${n}</button>`).join('');
    const vis = chat.lines.filter((x) => chat.tab === 'all' || x.ch === chat.tab || x.ch === 'sys').slice(-(chat.tall ? 12 : 5));
    l.innerHTML = vis.map((x) => `<div><span style="color:${x.ch === 'sys' ? '#ffe14a' : CHANNELS[x.ch][1]}">[${x.ch === 'sys' ? 'Hệ thống' : CHANNELS[x.ch][0]}]</span> ${x.from ? `<b>${esc(x.from)}:</b> ` : ''}${esc(x.text)}</div>`).join('');
    l.scrollTop = l.scrollHeight; chatEl().classList.toggle('tall', chat.tall);
  }
  function chatPush(ch, from, text) { chat.lines.push({ ch, from, text }); if (chat.lines.length > 120) chat.lines.shift(); chatDraw(); }
  const live = () => !!(ctx.N && ctx.N.net.ready && M.NET.on);
  function chatSend() {
    const inp = chatEl().querySelector('#chin'), v = inp.value.trim(); if (!v) return;
    const tab = chat.tab === 'all' ? 'world' : chat.tab;
    if (live()) {
      if (tab === 'guild') { chatPush('sys', '', 'Guild chưa có trên máy chủ, sắp ra mắt.'); inp.value = ''; return; }
      if (tab === 'priv' && !chat.priv) { chatPush('sys', '', 'Mở BẠN BÈ rồi bấm 💬 cạnh tên để chat riêng.'); return; }
      ctx.N.req('chat', { ch: tab, to: chat.priv, text: v }).then((r) => { if (!r.ok) chatPush('sys', '', r.msg || 'Không gửi được.'); });
      inp.value = ''; return;
    }
    if (tab === 'world') {
      const wait = Math.ceil((30000 - (Date.now() - chat.lastWorld)) / 1000);
      if (wait > 0) { toast(`Chat Thế Giới phải chờ ${wait} giây nữa.`); return; }
      chat.lastWorld = Date.now(); chatPush('world', G.s.name, v);
      if (Math.random() < .5) setTimeout(() => chatPush('world', pickOf(NAMES), pickOf(BOT_LINES)), 2000 + Math.random() * 3000);
    } else if (tab === 'guild') chatPush('sys', '', 'Bạn chưa tham gia Guild nào. Guild sắp ra mắt.');
    else if (tab === 'team') chatPush('sys', '', 'Kênh Team chỉ dùng khi bạn đang ở trong phòng chờ.');
    else chatPush('sys', '', 'Chưa có bạn bè để chat riêng. Tính năng bạn bè cần máy chủ, sắp ra mắt.');
    inp.value = '';
  }
  function chatShow(on) {
    const el = chatEl(); el.classList.toggle('hidden', !on);
    if (!on) { clearInterval(chat.timer); chat.timer = 0; return; }
    if (!chat.built) chatBuild();
    if (chat.seeded !== G.key) {
      chat.seeded = G.key; chat.lines = [];
      for (const e of M.activeEvents()) chatPush('sys', '', `${e.icon} ${e.name} đang diễn ra, còn ${M.fmtLeft(e.end - new Date())}.`);
      if (live()) { for (const x of chat.hist || []) chatPush('world', x.from, x.text); chatPush('sys', '', 'Đã kết nối máy chủ. Chat Thế Giới có người chơi thật.'); }
      else for (let i = 0; i < 3; i++) chatPush('world', pickOf(NAMES), pickOf(BOT_LINES));
    }
    chatDraw();
    if (!chat.timer) chat.timer = setInterval(() => { if (!live() && ctx.screen === 'home' && Math.random() < .6) chatPush('world', pickOf(NAMES), pickOf(BOT_LINES)); }, 7000);
  }
  /* khi có máy chủ: tin nhắn thật đẩy vào đây */
  function chatNet(m) { if (m.ch === 'priv') { const other = m.from === G.s.name ? m.to : m.from; chat.priv = other; chatPush('priv', m.from === G.s.name ? `Bạn → ${m.to}` : `${m.from} → bạn`, m.text); } else chatPush(m.ch, m.from, m.text); }
  function chatPriv(name) { chat.priv = name; chat.tab = 'priv'; chatDraw(); const i = chatEl().querySelector('#chin'); if (i) { i.placeholder = 'Gửi riêng cho ' + name; i.focus(); } }
  function chatReset(hist) { chat.seeded = null; chat.hist = hist || []; chat.priv = ''; }
  const chatActs = {
    chattab(d) { chat.tab = d.t; chatDraw(); },
    chattall() { chat.tall = !chat.tall; chatDraw(); },
    chatsend() { chatSend(); }
  };

  /* =================================================================
     Đấu Trường: danh sách phòng, phòng chờ, đấu hạng
  ================================================================= */
  let rooms = [], rmTime = 0, room = null, rankT = 0;
  const ROOM_NAMES = ['Ai vào chiến', 'Solo nào', 'Tân thủ thân thiện', 'Đấu vui vẻ', 'Hạ gục 25', 'Team mạnh vào', 'Newbie welcome', 'Chơi chill', 'Săn quái hiếm'];
  function genRooms() {
    const now = Math.floor(Date.now() / 60000);
    if (rmTime === now && rooms.length) return; rmTime = now;
    const r = M.rng('rooms' + now);
    rooms = Array.from({ length: 7 }, (_, i) => { const p = 1 + Math.floor(r() * 5); return { id: 1000 + Math.floor(r() * 9000), name: ROOM_NAMES[Math.floor(r() * ROOM_NAMES.length)], host: NAMES[Math.floor(r() * NAMES.length)], p, state: r() < .3 ? 'play' : 'wait', goal: [15, 25, 25, 40][Math.floor(r() * 4)] }; });
  }
  const slot = (t, n, lv) => ({ t, n: n || '', lv: lv || 0 });
  const botSlot = () => slot('bot', pickOf(NAMES), 1 + Math.floor(Math.random() * 20));
  function newRoom(name, host, mine) {
    return { id: 1000 + Math.floor(Math.random() * 9000), name, host, mine, goal: 25, time: 4, blue: [slot('you', G.s.name, G.s.lv), slot('empty'), slot('empty')], red: [slot('empty'), slot('empty'), slot('empty')], count: 0 };
  }
  function arenaHTML() {
    if (room) return roomHTML();
    genRooms();
    const s = G.s;
    return `<div class="sec">DANH SÁCH PHÒNG (giả lập, chưa có người chơi thật) · lực chiến của bạn ${fmt(M.power(s, s.sel))}</div>
      <div class="rmh"><span>ID</span><span>Tên phòng</span><span>Chế độ</span><span>Bản đồ</span><span>Sĩ số</span><span>Trạng thái</span><span></span></div>
      ${rooms.map((x, i) => `<div class="rmr"><span>#${x.id}</span><span>${esc(x.name)}<small> · ${esc(x.host)}</small></span><span>Đấu Đội</span><span>Sân Cỏ</span><span>${x.p}/6</span><span style="color:${x.state === 'wait' ? '#0b7a43' : '#b3261e'}">${x.state === 'wait' ? 'Đang chờ' : 'Đang đấu'}</span>${x.state === 'wait' ? `<button class="bt sm green" data-a="rmjoin" data-i="${i}">VÀO</button>` : '<span></span>'}</div>`).join('')}
      <div class="rmb"><input class="ip" id="rmid" placeholder="Nhập ID phòng" style="width:150px"><button class="bt sm blue" data-a="rmfind">TÌM PHÒNG</button><button class="bt sm" data-a="rmnew">TẠO PHÒNG</button><button class="bt sm red" data-a="rmrank">ĐẤU HẠNG</button><button class="bt" style="font-size:18px" data-a="rmquick">CHƠI NHANH</button></div>`;
  }
  const slotHTML = (sl, side, i) => {
    const host = room.mine;
    if (sl.t === 'you') return `<div class="sl2 you"><b>${esc(sl.n)}</b><small>Lv.${sl.lv} · bạn</small></div>`;
    if (sl.t === 'bot') return `<div class="sl2"><b>${esc(sl.n)}</b><small>Lv.${sl.lv}</small>${host ? `<button class="x" style="width:22px;height:22px;font-size:11px;position:absolute;right:4px;top:4px" data-a="rmkick" data-s="${side}" data-i="${i}">✕</button>` : ''}</div>`;
    if (sl.t === 'lock') return `<div class="sl2 lk" ${host ? `data-a="rmlock" data-s="${side}" data-i="${i}"` : ''}><b>🔒 Đã khóa</b></div>`;
    return `<div class="sl2 em" ${host ? `data-a="rmslot" data-s="${side}" data-i="${i}"` : ''}><b>${host ? '＋ Thêm bot' : 'Trống'}</b>${host ? `<small><span data-a="rmlock" data-s="${side}" data-i="${i}">khóa ô</span></small>` : ''}</div>`;
  };
  function roomHTML() {
    const rm = room, host = rm.mine;
    return `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div><b style="font-size:18px">#${rm.id} ${esc(rm.name)}</b><div style="font-size:11px;opacity:.7">Chủ phòng: ${esc(rm.host)} · Đấu Đội · Sân Cỏ</div></div><button class="bt sm gray" data-a="rmback">← RỜI PHÒNG</button></div>
      <div class="rmcols"><div><div class="sec" style="color:#d92b20;opacity:1">PHE ĐỎ</div>${rm.red.map((sl, i) => slotHTML(sl, 'red', i)).join('')}</div>
      <div class="rmmid"><div class="rmmap">🗺️<small>Sân Cỏ 36×24</small></div>
        <div class="sec" style="margin:6px 0 3px">HẠ GỤC ĐỂ THẮNG</div><div class="tabs">${[15, 25, 40].map((g) => `<button class="${rm.goal === g ? 'on' : ''}" ${host ? `data-a="rmgoal" data-g="${g}"` : ''}>${g}</button>`).join('')}</div>
        <div class="sec" style="margin:6px 0 3px">THỜI GIAN (PHÚT)</div><div class="tabs">${[3, 4, 5].map((g) => `<button class="${rm.time === g ? 'on' : ''}" ${host ? `data-a="rmtime" data-g="${g}"` : ''}>${g}</button>`).join('')}</div>
        ${host ? '<button class="bt sm" style="margin-top:8px" data-a="rmfill">ĐIỀN BOT VÀO Ô TRỐNG</button>' : ''}</div>
      <div><div class="sec" style="color:#0083c7;opacity:1">PHE XANH</div>${rm.blue.map((sl, i) => slotHTML(sl, 'blue', i)).join('')}</div></div>
      <div style="text-align:center;margin-top:12px">${host ? `<button class="bt xl" style="font-size:24px;padding:8px 40px" data-a="rmstart">BẮT ĐẦU</button>` : `<button class="bt xl" style="font-size:24px;padding:8px 40px" data-a="rmready" ${rm.count ? 'disabled' : ''}>${rm.count ? `BẮT ĐẦU SAU ${rm.count}…` : 'SẴN SÀNG'}</button>`}</div>
      <div class="note" style="margin-top:8px">Chưa có máy chủ nên người chơi trong phòng là bot AI. Thẻ kỹ năng hỗ trợ (hồi máu, khiên, tăng tốc, tàng hình) chưa có.</div>`;
  }
  function launch(rm) {
    const na = rm.blue.filter((x) => x.t === 'you' || x.t === 'bot').length - 1, ne = rm.red.filter((x) => x.t === 'bot').length;
    if (ne < 1) { toast('Cần ít nhất 1 đối thủ ở Phe Đỏ.'); return; }
    startPvp({ nAllies: na, nEnemies: ne, goal: rm.goal, time: rm.time * 60 }); room = null;
  }
  const arenaActs = {
    arena() { room = null; openModal('ĐẤU SO TÀI', arenaHTML); },
    rmjoin(d) {
      const x = rooms[+d.i]; if (!x) return; room = newRoom(x.name, x.host, false); room.goal = x.goal;
      for (let k = 0; k < x.p; k++) { const side = k % 2 ? room.blue : room.red, j = side.findIndex((z) => z.t === 'empty'); if (j >= 0) side[j] = botSlot(); }
      drawModal();
    },
    rmfind() {
      const v = +root.querySelector('#rmid').value, x = rooms.findIndex((r) => r.id === v);
      if (x < 0) { toast('Không tìm thấy phòng có ID này.'); return; } ACT.rmjoin({ i: x });
    },
    rmnew() { room = newRoom('Phòng của ' + G.s.name, G.s.name, true); drawModal(); },
    rmback() { clearInterval(room && room.t); room = null; drawModal(); },
    rmslot(d) { const a = room[d.s], x = a[+d.i]; if (x.t === 'empty') a[+d.i] = botSlot(); drawModal(); },
    rmkick(d) { room[d.s][+d.i] = slot('empty'); drawModal(); },
    rmlock(d) { const a = room[d.s], x = a[+d.i]; a[+d.i] = x.t === 'lock' ? slot('empty') : x.t === 'empty' ? slot('lock') : x; drawModal(); },
    rmgoal(d) { room.goal = +d.g; drawModal(); },
    rmtime(d) { room.time = +d.g; drawModal(); },
    rmfill() { for (const side of [room.blue, room.red]) side.forEach((x, i) => { if (x.t === 'empty') side[i] = botSlot(); }); drawModal(); },
    rmstart() { launch(room); },
    rmready() {
      room.count = 3; drawModal();
      room.t = setInterval(() => {
        if (!room) return; room.count--; if (room.count <= 0) { clearInterval(room.t); const rm = room; rm.count = 0; for (const side of [rm.blue, rm.red]) side.forEach((x, i) => { if (x.t === 'empty' && i < 1) side[i] = botSlot(); }); launch(rm); } else drawModal();
      }, 1000);
    },
    rmquick() { startPvp({}); },
    rmrank() {
      let n = 0; openModal('ĐẤU HẠNG', () => `<div style="text-align:center;padding:20px"><div style="font-size:54px">🔎</div><div style="font-size:22px">Đang tìm trận… <span id="rkT">0</span>s</div><div class="note" style="margin:10px 0">Ghép theo lực chiến ${fmt(M.power(G.s, G.s.sel))}. Chưa có máy chủ nên sau vài giây hệ thống ghép với Bot AI có chỉ số tương đương.</div><button class="bt gray" data-a="rmcancel">HUỶ</button></div>`, true);
      clearInterval(rankT);
      rankT = setInterval(() => {
        n++; const e = root.querySelector('#rkT'); if (e) e.textContent = n;
        if (!e) { clearInterval(rankT); return; }
        if (n >= 6) { clearInterval(rankT); startPvp({ goal: 25 }); }
      }, 1000);
    },
    rmcancel() { clearInterval(rankT); ACT.close(); }
  };

  /* =================================================================
     Phụ Bản (PvE)
  ================================================================= */
  let pvCh = 1, pvN = null;
  function pveHTML() {
    const s = G.s, st = M.stam(s), nx = M.stamNext(s), C = M.CHAPTERS[pvCh - 1];
    if (!pvN || !M.stageOpen(pvCh, pvN)) { pvN = 1; for (let n = 1; n <= 10; n++) if (M.stageOpen(pvCh, n) && !s.pve[pvCh + '-' + n]) { pvN = n; break; } if (!M.stageOpen(pvCh, pvN)) pvN = 1; }
    const d = M.stageDef(pvCh, pvN), rw = M.stageRewards(d, 3, !s.pve[d.key]), open = M.stageOpen(pvCh, 1);
    const nodes = Array.from({ length: 10 }, (_, i) => {
      const n = i + 1, ok = M.stageOpen(pvCh, n), sc = s.pve[pvCh + '-' + n] || 0, boss = n === 5 || n === 10;
      return `<button class="nd ${ok ? '' : 'lk'} ${boss ? 'boss' : ''} ${n === pvN ? 'sel' : ''}" ${ok ? `data-a="pvstage" data-n="${n}"` : ''}><span>${ok ? (boss ? '💀' : n) : '🔒'}</span><small>${ok ? '★'.repeat(sc) + '☆'.repeat(3 - sc) : ''}</small></button>`;
    }).join('');
    return `<div class="row"><div style="font-size:26px">⚡</div><div class="t">Thể lực ${st}/${M.STAM_MAX}<div class="pb"><i style="width:${st / M.STAM_MAX * 100}%"></i></div><small>Hồi 1 điểm mỗi 5 phút${nx ? ` · điểm kế tiếp sau ${Math.ceil(nx / 60000)} phút` : ''}. Vào ải tốn ${M.PVE_COST}, thua giữa chừng chỉ trừ ${M.PVE_LOSE}.</small></div><button class="bt sm blue" data-a="shop" data-t="items">MUA</button></div>
      ${tabsHTML('pvch', M.CHAPTERS.map((c) => [String(c.id), `${c.icon} ${c.name}${M.stageOpen(c.id, 1) ? '' : ' 🔒'}`]), String(pvCh))}
      ${open ? `<div class="nds">${nodes}</div>
      <div class="mdc" style="margin-top:10px"><div class="h"><span class="i">${d.boss ? '💀' : C.icon}</span><div style="flex:1"><b style="font-weight:400;font-size:18px">${d.name}${d.boss ? ' · ẢI BOSS' : ''}</b><div style="font-size:11px;opacity:.7">Hạ hết địch trong ${d.time}s. Chết 3 lần là thua. Ba sao nếu không chết lần nào.</div></div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${d.enemies.map((e) => `<span class="tg" style="background:${e.boss ? '#c62828' : '#4a5568'};font-size:12px">${BY_ID[e.id].icon} ${esc(BY_ID[e.id].name)}${e.boss ? ' (Boss)' : ''}</span>`).join('')}</div>
        <div style="font-size:12px">Thưởng tối đa: ${M.rewardText(rw)} + mảnh quái rơi ngẫu nhiên</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="bt xl" style="font-size:20px;padding:8px 26px" data-a="pvgo" ${st >= M.PVE_COST ? '' : 'disabled'}>VÀO ẢI · ⚡${M.PVE_COST}</button><button class="bt sm blue" data-a="pvinv">MỜI NHANH</button></div>
        <div style="font-size:11px;opacity:.7">Bạn vào ải với ${esc(BY_ID[s.sel].name)} (lực chiến ${fmt(M.power(s, s.sel))}) cùng 2 bot đồng đội. Muốn mạnh hơn, vào Kho Quái để cường hóa.</div></div>`
        : `<div class="note" style="padding:24px">Hãy hoàn thành ải 10 của chương trước để mở chương này.</div>`}`;
  }
  const pveActs = {
    pve() { openModal('PHỤ BẢN', pveHTML); },
    pvch(d) { pvCh = +d.t; pvN = null; drawModal(); },
    pvstage(d) { pvN = +d.n; drawModal(); },
    pvgo() {
      const d = M.stageDef(pvCh, pvN);
      if (!M.stageOpen(pvCh, pvN)) { toast('Ải này chưa mở.'); return; }
      startPve({ ch: pvCh, n: pvN, enemies: d.enemies, time: d.time, nAllies: 2, banner: 'Ải ' + d.key });
    },
    pvinv() { const d = M.stageDef(pvCh, pvN); chatPush('world', G.s.name, `[Phụ Bản ${d.key}] cần thêm người, ai vào không?`); toast('Đã gửi lời mời lên kênh Thế Giới. Chưa có người chơi thật nên bot sẽ hỗ trợ bạn.'); }
  };
  function pveEnd(res) {
    const o = M.applyPve(res), b = o.base, lines = [];
    if (!o.win) lines.push(`<div class="big2">CHƯA QUA ẢI ${o.stage.key}</div><div>Mất ${M.PVE_LOSE} thể lực. Cường hóa quái trong Kho Quái rồi thử lại.</div>`, `<div>🥈 +${fmt(b.xu)} · ✨ +${fmt(b.exp)} EXP</div>`);
    else {
      const rw = o.rw;
      lines.push(`<div class="big2" style="color:#f5a000">${'★'.repeat(o.stars)}${'☆'.repeat(3 - o.stars)}</div>`, `<div>🥈 +${fmt(b.xu + (rw.xu || 0))} · ✨ +${fmt(b.exp + (rw.exp || 0))} EXP${rw.stone ? ` · 💠 +${rw.stone}` : ''}${rw.book ? ` · 📕 +${rw.book}` : ''}${rw.gold ? ` · 🪙 +${rw.gold} (lần đầu qua ải)` : ''}</div>`,
        `<div>🧩 Mảnh ${esc(BY_ID[o.shard.id].name)} ×${o.shard.n}</div>`, `<div>⚡ Tốn ${M.PVE_COST} thể lực</div>`);
      for (const u of o.ups || []) lines.push(`<div>⬆️ <b>Lên cấp ${u.lv}!</b></div>`);
    }
    for (const u of b.ups) lines.push(`<div>⬆️ <b>Lên cấp ${u.lv}!</b></div>`);
    if (b.done.length) lines.push(`<div>✅ Hoàn thành nhiệm vụ: ${b.done.map(esc).join(', ')}</div>`);
    return `<div class="rwd"><h4>KẾT QUẢ PHỤ BẢN</h4>${lines.join('')}</div>`;
  }

  Object.assign(ACT, garageActs, gachaActs, chatActs, arenaActs, pveActs);
  return { chatShow, gachaHTML, pveEnd, chatNet, chatPriv, chatReset, chatPush };
}
