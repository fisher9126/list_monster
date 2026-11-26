/* meta.js — dữ liệu & luật chơi ngoài trận: tài khoản, nhân vật, cấp độ, 3 loại tiền, quái sở hữu,
   Kho Quái (cường hóa, tiến hóa sao, kỹ năng), shop, gacha, Phụ Bản, thể lực, nhiệm vụ, huy chương, sự kiện.
   Không đụng tới DOM. Dữ liệu lưu trong localStorage của trình duyệt (mỗi tài khoản một bản).
   Khi có server trên VPS, chỉ cần thay phần "Lưu trữ" bằng gọi API. */
import { ROSTER, BY_ID } from './roster.js';

/* ---------- lưu trữ ---------- */
const mem = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v == null ? (k in mem ? mem[k] : null) : JSON.parse(v); } catch { return k in mem ? mem[k] : null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* trình duyệt chặn: giữ trong RAM */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch { /* bỏ qua */ } }
};
const K_ACC = 'bb1.acc', K_LAST = 'bb1.last', K_SAVE = (n) => 'bb1.save.' + n;

/* ---------- 3 loại tiền ---------- */
export const CUR = {
  xu: { name: 'Bạc', icon: '🥈', note: 'Kiếm từ trận đấu, Phụ Bản, nhiệm vụ. Dùng để cường hóa và mua quái thường.' },
  gold: { name: 'Xu Khóa', icon: '🪙', note: 'Kiếm từ sự kiện, điểm danh, huy chương, lên cấp. Mua đồ hỗ trợ và quái Sử Thi.' },
  dia: { name: 'Kim Cương', icon: '💎', note: 'Tiền nạp. Mua quái Huyền Thoại và quay Kho Báu cao cấp.' }
};

/* ---------- thời gian ---------- */
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function weekStart(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export const weekKey = (d = new Date()) => 'W' + dayKey(weekStart(d));
export const nextDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
export const nextWeek = (d = new Date()) => { const x = weekStart(d); x.setDate(x.getDate() + 7); return x; };
export function fmtLeft(ms) {
  if (ms <= 0) return 'đã kết thúc';
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d} ngày ${h} giờ` : h > 0 ? `${h} giờ ${m % 60} phút` : `${m} phút`;
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) { let a = typeof seed === 'string' ? hashStr(seed) : seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function seededPick(arr, seed, n) { const r = rng(seed), a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
export const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pickOf = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (n) => Math.round(n).toLocaleString('vi-VN');
export { fmt };

/* ---------- độ hiếm, giá ---------- */
export const RARITY = {
  common: { name: 'Thường', q: 0, color: '#8f9bb0' }, rare: { name: 'Hiếm', q: 1, color: '#2f8cff' },
  epic: { name: 'Sử Thi', q: 2, color: '#a855f7' }, legend: { name: 'Huyền Thoại', q: 3, color: '#ff9f1a' }
};
export const QUALITY = [{ name: 'Lục', color: '#3ec46d' }, { name: 'Lam', color: '#2f8cff' }, { name: 'Tím', color: '#a855f7' }, { name: 'Cam', color: '#ff9f1a' }];
export const STARTERS = ['Blob_GreenBlob', 'Big_Orc', 'Flying_Pigeon'];
const LEGEND = new Set(['Big_BlueDemon', 'Big_MushroomKing', 'Big_Orc_Skull', 'Flying_Dragon_Evolved', 'Flying_Ghost_Skull']);
const EPIC_EXTRA = new Set(['Flying_Dragon', 'Big_Demon', 'Flying_Demon']);
export function rarityOf(id) {
  const r = BY_ID[id]; if (!r) return 'common';
  if (LEGEND.has(id)) return 'legend';
  if (r.evolved || EPIC_EXTRA.has(id)) return 'epic';
  return r.group === 'Blob' ? 'common' : 'rare';
}
const RMULT = { common: 1, rare: 1.3, epic: 1.8, legend: 2.5 };
const BASE_PRICE = { common: { cur: 'xu', amt: 2500 }, rare: { cur: 'xu', amt: 7000 }, epic: { cur: 'gold', amt: 90 }, legend: { cur: 'dia', amt: 180 } };
const DUP_SHARDS = { common: 15, rare: 25, epic: 40, legend: 60 };
const COMBINE = { common: 40, rare: 60, epic: 120, legend: 200 };
export const combineNeed = (id) => COMBINE[rarityOf(id)];
export const monsOf = (tier) => ROSTER.filter((r) => rarityOf(r.id) === tier).map((r) => r.id);

/* ---------- Kho Quái: linh kiện, sao, kỹ năng ---------- */
export const PARTS = [
  { k: 'b', icon: '🔫', name: 'Nòng Pháo', eff: 'ATK +3% mỗi cấp' }, { k: 'a', icon: '🛡️', name: 'Thân Giáp', eff: 'HP +3% mỗi cấp' },
  { k: 't', icon: '⚙️', name: 'Bánh Xích', eff: 'Tốc chạy +1,5% mỗi cấp' }, { k: 'c', icon: '🔋', name: 'Lõi Năng Lượng', eff: 'Thủ +1,5 mỗi cấp' }
];
export const SKILLS = [
  { k: 'l', key: 'LMB', icon: '🖱️', name: 'Đòn Thường', eff: 'Tốc bắn +3% mỗi cấp' }, { k: 'q', key: 'Q', icon: '⚡', name: 'Kỹ năng Q', eff: 'Hồi chiêu -5% mỗi cấp' },
  { k: 'e', key: 'E', icon: '💨', name: 'Kỹ năng E', eff: 'Hồi chiêu -5% mỗi cấp' }, { k: 'r', key: 'R / Space', icon: '🚀', name: 'Chiêu Cuối', eff: 'Nạp nộ nhanh +5% mỗi cấp' }
];
export const MAX_PART = 40, MAX_SKILL = 10, MAX_STAR = 5;
export const partCap = (s = G.s) => Math.min(MAX_PART, Math.max(3, s.lv));
export const starNeed = (star) => [20, 40, 80, 120][star - 1] || 0;
export const starCost = (id, star) => Math.round(1500 * star * RMULT[rarityOf(id)]);
export const partCost = (id, lv) => ({ xu: Math.round(250 * lv * RMULT[rarityOf(id)]), stone: 1 + Math.floor(lv / 3) });
export const skillCost = (lv) => ({ xu: 600 * lv, book: lv });
function ensure(o) {
  if (!o.lv) o.lv = 1; if (!o.star) o.star = 1;
  o.p = { b: 1, a: 1, t: 1, c: 1, ...(o.p || {}) }; o.sk = { l: 1, q: 1, e: 1, r: 1, ...(o.sk || {}) }; return o;
}
const NEUTRAL = { hp: 1, atk: 1, def: 0, spd: 1, aspd: 1, cdq: 1, cde: 1, rage: 1 };
export function mods(s, id) {
  const o = s.owned[id]; if (!o) return { ...NEUTRAL };
  ensure(o);
  const base = (1 + .06 * (o.lv - 1)) * (1 + .1 * (o.star - 1));
  return {
    hp: base * (1 + .03 * (o.p.a - 1)), atk: base * (1 + .03 * (o.p.b - 1)), def: 1.5 * (o.p.c - 1) + 3 * (o.star - 1),
    spd: 1 + .015 * (o.p.t - 1), aspd: 1 + .03 * (o.sk.l - 1), cdq: Math.max(.5, 1 - .05 * (o.sk.q - 1)), cde: Math.max(.5, 1 - .05 * (o.sk.e - 1)), rage: 1 + .05 * (o.sk.r - 1)
  };
}
export const statMult = (s, id) => mods(s, id).atk;
export function power(s, id) { const r = BY_ID[id], m = mods(s, id); return Math.round((r.hp * m.hp / 10 + r.atk * m.atk * 2 + (r.def + m.def) * 4) * m.spd * m.aspd); }

/* ---------- cấp tài khoản ---------- */
export const MAX_LV = 60;
export const expNeed = (lv) => Math.round(100 + 55 * Math.pow(lv - 1, 1.3));
export const lvReward = (lv) => ({ xu: 300 + 100 * lv, gold: lv % 5 === 0 ? 20 : 3 });
export function titleOf(lv) { return lv < 5 ? 'Tân Binh' : lv < 10 ? 'Chiến Binh' : lv < 20 ? 'Đội Trưởng' : lv < 30 ? 'Tinh Anh' : lv < 45 ? 'Chỉ Huy' : 'Huyền Thoại'; }

/* ---------- nhân vật ---------- */
export const LOOKS = { m: ['👦', '🧑', '🧑‍🎤', '🧔'], f: ['👧', '👩', '👩‍🎤', '👱‍♀️'] };
export const charIcon = (s) => (LOOKS[s.char && s.char.gender] || LOOKS.m)[(s.char && s.char.look) || 0] || '🧑';
const BAD = ['admin', 'fuck', 'địt', 'đụ', 'cặc', 'vcl'];

/* ---------- thể lực ---------- */
export const STAM_MAX = 120, STAM_EVERY = 5 * 60 * 1000, PVE_COST = 10, PVE_LOSE = 2;
export function stam(s = G.s, now = Date.now()) {
  const st = s.stam;
  if (st.v >= STAM_MAX) { st.t = now; return st.v; }
  const gain = Math.floor((now - st.t) / STAM_EVERY);
  if (gain > 0) { st.v = Math.min(STAM_MAX, st.v + gain); st.t = st.v >= STAM_MAX ? now : st.t + gain * STAM_EVERY; }
  return st.v;
}
export function stamNext(s = G.s, now = Date.now()) { return stam(s, now) >= STAM_MAX ? 0 : Math.max(0, STAM_EVERY - (now - s.stam.t)); }
function spendStam(n, s = G.s, now = Date.now()) { const was = stam(s, now); if (was >= STAM_MAX) s.stam.t = now; s.stam.v = Math.max(0, was - n); }

/* ---------- nhiệm vụ ---------- */
export const QDEF = {
  d_play: { name: 'Chơi 3 trận', goal: 3, inc: () => 1, r: { xu: 600, exp: 80 } },
  d_win: { name: 'Thắng 1 trận', goal: 1, inc: (r) => r.outcome === 'win' ? 1 : 0, r: { xu: 800, gold: 5 } },
  d_kills: { name: 'Hạ gục 12 địch', goal: 12, inc: (r) => r.kills, r: { xu: 700 } },
  d_dmg: { name: 'Gây 15.000 sát thương', goal: 15000, inc: (r) => r.dmg, r: { xu: 700, exp: 60, stone: 2 } },
  d_ult: { name: 'Tung chiêu cuối 3 lần', goal: 3, inc: (r) => r.ults, r: { xu: 600, gold: 3 } },
  d_tank: { name: 'Chơi 2 trận bằng quái Đỡ Đòn', goal: 2, inc: (r) => r.kit === 'tanker' ? 1 : 0, r: { xu: 500, exp: 100 } },
  d_fight: { name: 'Chơi 2 trận bằng quái Đấu Sĩ', goal: 2, inc: (r) => r.kit === 'fighter' ? 1 : 0, r: { xu: 500, exp: 100 } },
  d_mark: { name: 'Chơi 2 trận bằng quái Xạ Thủ', goal: 2, inc: (r) => r.kit === 'marksman' ? 1 : 0, r: { xu: 500, exp: 100 } },
  d_mvp: { name: 'Đạt MVP 1 trận', goal: 1, inc: (r) => r.mvp ? 1 : 0, r: { xu: 300, gold: 8 } },
  w_win: { name: 'Thắng 10 trận', goal: 10, inc: (r) => r.outcome === 'win' ? 1 : 0, r: { xu: 3000, gold: 30 } },
  w_kills: { name: 'Hạ gục 100 địch', goal: 100, inc: (r) => r.kills, r: { xu: 5000, exp: 200, book: 2 } },
  w_play: { name: 'Chơi 25 trận', goal: 25, inc: () => 1, r: { xu: 4000, gold: 20, exp: 300 } }
};
const D_POOL = ['d_kills', 'd_dmg', 'd_ult', 'd_tank', 'd_fight', 'd_mark', 'd_mvp'];
export const DAILY_BONUS = { xu: 1500, gold: 10, cb: 1 };

/* ---------- huy chương ---------- */
export const MEDALS = [
  { id: 'kills', icon: '💀', name: 'Sát Thủ', unit: 'hạ gục', tiers: [50, 200, 1000, 5000], get: (s) => s.stats.kills },
  { id: 'wins', icon: '🏆', name: 'Bách Thắng', unit: 'trận thắng', tiers: [5, 25, 100, 300], get: (s) => s.stats.wins },
  { id: 'matches', icon: '🎮', name: 'Chiến Binh', unit: 'trận đã chơi', tiers: [10, 50, 200, 500], get: (s) => s.stats.matches },
  { id: 'level', icon: '⭐', name: 'Thăng Tiến', unit: 'cấp độ', tiers: [5, 10, 20, 30], get: (s) => s.lv },
  { id: 'collect', icon: '🧬', name: 'Nhà Sưu Tầm', unit: 'quái sở hữu', tiers: [5, 15, 30, 50], get: (s) => Object.keys(s.owned).length },
  { id: 'streak', icon: '🔥', name: 'Chuỗi Thắng', unit: 'thắng liên tiếp', tiers: [3, 5, 8, 12], get: (s) => s.stats.bestStreak },
  { id: 'dmg', icon: '💥', name: 'Phá Hoại', unit: 'sát thương', tiers: [50000, 300000, 1000000, 5000000], get: (s) => s.stats.dmg },
  { id: 'stars', icon: '🌟', name: 'Chinh Phục Phụ Bản', unit: 'sao Phụ Bản', tiers: [10, 30, 60, 90], get: (s) => totalStars(s) }
];
export const MEDAL_TIER_NAME = ['Đồng', 'Bạc', 'Vàng', 'Kim Cương'];
export const MEDAL_REWARD = [{ xu: 1000, gold: 10 }, { xu: 3000, gold: 25 }, { xu: 8000, gold: 60 }, { xu: 20000, gold: 150, dia: 10 }];

/* ---------- điểm danh & vòng quay ---------- */
export const CHECKIN = [
  { xu: 1000 }, { xu: 1500, exp: 100 }, { gold: 10 }, { xu: 2500, stone: 3 }, { cb: 1 }, { gold: 20, xu: 3000 }, { cg: 1, xu: 5000 }
];
export const WHEEL = [
  { label: '500 Bạc', r: { xu: 500 }, w: 26, icon: '🥈' }, { label: '5 Xu Khóa', r: { gold: 5 }, w: 14, icon: '🪙' },
  { label: '100 EXP', r: { exp: 100 }, w: 16, icon: '✨' }, { label: '1.500 Bạc', r: { xu: 1500 }, w: 16, icon: '🥈' },
  { label: 'Rương Đồng', r: { cb: 1 }, w: 10, icon: '📦' }, { label: '10 Xu Khóa', r: { gold: 10 }, w: 8, icon: '🪙' },
  { label: '3.000 Bạc', r: { xu: 3000 }, w: 7, icon: '💰' }, { label: 'Rương Vàng', r: { cg: 1 }, w: 3, icon: '🎁' }
];
export const WHEEL_PAID = 10;

/* ---------- sự kiện ---------- */
const WINTER = { id: 'winter', from: new Date(2026, 10, 27), to: new Date(2026, 11, 31, 23, 59, 59) };
export function featuredId(now = new Date()) {
  const pool = ROSTER.filter((r) => rarityOf(r.id) !== 'common' && !STARTERS.includes(r.id)).map((r) => r.id);
  return seededPick(pool, 'feat' + weekKey(now), 1)[0];
}
export function dailyDeals(now = new Date()) {
  return seededPick(ROSTER.filter((r) => !STARTERS.includes(r.id)).map((r) => r.id), 'deal' + dayKey(now), 3);
}
export function activeEvents(now = new Date()) {
  const out = [], h = now.getHours() + now.getMinutes() / 60, wd = now.getDay();
  if (h >= 18 && h < 22) {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 22);
    out.push({ id: 'golden', icon: '🌅', name: 'Giờ Vàng', desc: 'Từ 18:00 đến 22:00 mỗi ngày, mọi trận nhận gấp 1,5 lần EXP.', mult: { exp: 1.5 }, end });
  }
  if (wd === 0 || wd === 6) {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (wd === 6 ? 2 : 1));
    out.push({ id: 'weekend', icon: '🎉', name: 'Cuối Tuần Vui', desc: 'Thứ Bảy và Chủ Nhật, mọi trận nhận gấp 1,5 lần Bạc.', mult: { xu: 1.5 }, end });
  }
  if (now >= WINTER.from && now <= WINTER.to) {
    out.push({
      id: 'winter', icon: '❄️', name: 'Mùa Đông Quái Vật', desc: 'Đến hết 31/12/2026: mọi trận nhận thêm 20% Bạc. Thắng càng nhiều, quà càng lớn.',
      mult: { xu: 1.2 }, end: WINTER.to, track: { key: 'winter26', label: 'trận thắng', goal: [3, 6, 10], rewards: [{ xu: 2000 }, { gold: 15 }, { cg: 1, gold: 10 }] }
    });
  }
  out.push({
    id: 'weekly', icon: '🎯', name: 'Thử Thách Tuần', desc: 'Hạ gục địch trong tuần này để nhận quà. Làm mới vào Thứ Hai.', end: nextWeek(now),
    track: { key: 'wk' + weekKey(now), label: 'hạ gục', goal: [30, 60, 100], rewards: [{ xu: 2000 }, { gold: 10 }, { cb: 2 }] }
  });
  const fid = featuredId(now);
  out.push({ id: 'featured', icon: '🌟', name: 'Quái Tâm Điểm', desc: `${BY_ID[fid].name} đang giảm 30% trong shop. Chơi con này nhận thêm 25% Bạc.`, featured: fid, end: nextWeek(now) });
  return out;
}
export function rewardMult(now, id) {
  const m = { xu: 1, exp: 1, notes: [] };
  for (const e of activeEvents(now)) {
    if (e.mult) { if (e.mult.xu) { m.xu *= e.mult.xu; m.notes.push(`${e.name}: Bạc ×${e.mult.xu}`); } if (e.mult.exp) { m.exp *= e.mult.exp; m.notes.push(`${e.name}: EXP ×${e.mult.exp}`); } }
    if (e.featured && e.featured === id) { m.xu *= 1.25; m.notes.push('Quái Tâm Điểm: Bạc ×1,25'); }
  }
  return m;
}

/* ---------- giá shop ---------- */
export function shopPrice(id, now = new Date()) {
  const b = BASE_PRICE[rarityOf(id)]; let off = 0;
  if (dailyDeals(now).includes(id)) off = Math.max(off, 20);
  if (featuredId(now) === id) off = Math.max(off, 30);
  return { cur: b.cur, orig: b.amt, amt: Math.round(b.amt * (100 - off) / 100), off };
}
export const ITEMS = [
  { id: 'boost_exp', icon: '📘', name: 'Thẻ EXP ×2', desc: 'Nhân đôi EXP trong 3 trận kế tiếp.', cur: 'xu', amt: 800, give: { bexp: 3 } },
  { id: 'boost_xu', icon: '📗', name: 'Thẻ Bạc ×2', desc: 'Nhân đôi Bạc trong 3 trận kế tiếp.', cur: 'xu', amt: 800, give: { bxu: 3 } },
  { id: 'stone5', icon: '💠', name: 'Đá Cường Hóa ×5', desc: 'Nguyên liệu cường hóa linh kiện.', cur: 'xu', amt: 1500, give: { stone: 5 } },
  { id: 'book3', icon: '📕', name: 'Sách Kỹ Năng ×3', desc: 'Nguyên liệu nâng cấp kỹ năng.', cur: 'gold', amt: 20, give: { book: 3 } },
  { id: 'stam60', icon: '⚡', name: 'Bình Thể Lực +60', desc: 'Hồi 60 thể lực (tối đa 120).', cur: 'gold', amt: 30, give: { stam: 60 } },
  { id: 'cb', icon: '📦', name: 'Rương Đồng', desc: 'Bạc, Xu Khóa, thẻ, đôi khi ra một con quái.', cur: 'xu', amt: 1500, give: { cb: 1 } },
  { id: 'cg', icon: '🎁', name: 'Rương Vàng', desc: 'Chắc chắn ra một con quái mới (Hiếm trở lên).', cur: 'gold', amt: 60, give: { cg: 1 } },
  { id: 'x1', icon: '🥈', name: '5.000 Bạc', desc: 'Đổi Xu Khóa lấy Bạc.', cur: 'gold', amt: 10, give: { xu: 5000 } },
  { id: 'x2', icon: '💰', name: '30.000 Bạc', desc: 'Đổi Xu Khóa lấy Bạc, lời hơn.', cur: 'gold', amt: 50, give: { xu: 30000 } },
  { id: 'x3', icon: '🪙', name: '120 Xu Khóa', desc: 'Đổi Kim Cương lấy Xu Khóa.', cur: 'dia', amt: 10, give: { gold: 120 } }
];

/* ---------- save ---------- */
export const G = { s: null, key: null };
export const newOwned = () => ({ lv: 1, star: 1, p: { b: 1, a: 1, t: 1, c: 1 }, sk: { l: 1, q: 1, e: 1, r: 1 } });
function freshSave(name, test) {
  const s = {
    v: 2, name, created: Date.now(), lv: 1, exp: 0, xu: test ? 999999 : 2000, gold: test ? 9999 : 50, dia: test ? 9999 : 30, owned: {}, sel: STARTERS[0],
    shards: {}, pity: 0, inv: { cb: 0, cg: 0, stone: test ? 99 : 5, book: test ? 99 : 2, pick: 0 }, char: { gender: 'm', look: 0 }, ftue: 0,
    stam: { v: STAM_MAX, t: Date.now() }, pve: {},
    stats: { matches: 0, wins: 0, losses: 0, kills: 0, deaths: 0, dmg: 0, ults: 0, mvp: 0, streak: 0, bestStreak: 0, bestKills: 0, bestDmg: 0, kit: { tanker: 0, fighter: 0, marksman: 0 } },
    daily: null, weekly: null, medals: {}, checkin: { last: '', idx: 0 }, wheel: { last: '' }, boost: { exp: 0, xu: 0 }, ev: {}, test: !!test
  };
  if (test) for (const r of ROSTER) s.owned[r.id] = newOwned();
  return s;
}
/* Chế độ online: tiến trình nằm trên server; persist() đẩy lên server thay vì localStorage. */
export const NET = { on: false, push: null };
export function persist() {
  if (!G.s) return;
  if (NET.on) { if (NET.push) NET.push(G.s); return; }
  if (G.key) store.set(K_SAVE(G.key), G.s);
}
export function enterOnline(name, save) {
  NET.on = true; G.key = 'online';
  const s = save && typeof save === 'object' ? save : freshSave(name, false); s.name = name;
  G.s = migrate(s); refreshPeriods(G.s); persist();
}
export function leaveOnline() { NET.on = false; G.s = null; G.key = null; }
function migrate(s) {
  const legacy = s.ftue === undefined && s.v === 1;
  const f = freshSave(s.name || 'Người chơi', false);
  for (const k of Object.keys(f)) if (!(k in s)) s[k] = f[k];
  if (legacy) { s.ftue = 3; s.dia = s.dia || 30; }
  s.stats = { ...f.stats, ...s.stats }; s.stats.kit = { ...f.stats.kit, ...(s.stats.kit || {}) };
  s.inv = { ...f.inv, ...s.inv }; s.boost = { ...f.boost, ...s.boost }; s.stam = { ...f.stam, ...s.stam };
  for (const id of Object.keys(s.owned)) ensure(s.owned[id]);
  if (s.ftue >= 2 && !s.owned[s.sel]) s.sel = Object.keys(s.owned)[0] || STARTERS[0];
  s.v = 2; return s;
}
export function refreshPeriods(s = G.s, now = new Date()) {
  const dk = dayKey(now), wk = weekKey(now);
  if (!s.daily || s.daily.day !== dk) {
    const ids = ['d_play', 'd_win', ...seededPick(D_POOL, 'dq' + dk + s.name, 2)];
    s.daily = { day: dk, q: ids.map((id) => ({ id, p: 0, c: false })), bonus: false };
  }
  if (!s.weekly || s.weekly.wk !== wk) s.weekly = { wk, q: ['w_win', 'w_kills', 'w_play'].map((id) => ({ id, p: 0, c: false })) };
  return s;
}

/* ---------- tài khoản ---------- */
async function sha(t) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
  catch { let h = 5381; for (const c of t) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return 'x' + h.toString(16); }
}
const accounts = () => store.get(K_ACC) || {};
function enter(key, s, remember) {
  G.key = key; G.s = migrate(s); refreshPeriods(G.s); persist();
  if (remember) store.set(K_LAST, key); else store.del(K_LAST);
}
export function checkName(n) {
  n = (n || '').trim();
  if (n.length < 4 || n.length > 12) return 'Tên nhân vật dài 4–12 ký tự.';
  if (!/^[\p{L}\p{N}_ ]+$/u.test(n)) return 'Tên chỉ gồm chữ, số, dấu cách và dấu gạch dưới.';
  const low = n.toLowerCase(); if (BAD.some((b) => low.includes(b))) return 'Tên chứa từ không được phép.';
  return '';
}
export const Acc = {
  names: () => Object.values(accounts()).map((a) => a.name),
  hasLast() { const k = store.get(K_LAST); return !!(k && store.get(K_SAVE(k))); },
  autoLogin() { const k = store.get(K_LAST), s = k && store.get(K_SAVE(k)); if (!s) return false; enter(k, s, true); return true; },
  async register(name, pw, test, remember) {
    name = (name || '').trim();
    if (name.length < 3 || name.length > 16 || !/^[\p{L}\p{N}_.\- ]+$/u.test(name)) return { ok: false, msg: 'Tên đăng nhập 3–16 ký tự, chỉ gồm chữ, số, dấu _ . -' };
    if ((pw || '').length < 4) return { ok: false, msg: 'Mật khẩu cần ít nhất 4 ký tự.' };
    const key = name.toLowerCase(), acc = accounts();
    if (acc[key]) return { ok: false, msg: 'Tên này đã có người dùng trên trình duyệt này.' };
    const salt = Math.random().toString(36).slice(2, 10);
    acc[key] = { name, salt, hash: await sha(salt + pw) }; store.set(K_ACC, acc);
    enter(key, freshSave(name, test), remember); return { ok: true, first: true };
  },
  async login(name, pw, remember) {
    const key = (name || '').trim().toLowerCase(), a = accounts()[key];
    if (!a) return { ok: false, msg: 'Không tìm thấy tài khoản này.' };
    if (await sha(a.salt + pw) !== a.hash) return { ok: false, msg: 'Sai mật khẩu.' };
    enter(key, store.get(K_SAVE(key)) || freshSave(a.name, false), remember); return { ok: true };
  },
  guest(test) {
    const key = 'guest', old = store.get(K_SAVE(key));
    enter(key, old || freshSave('Khách' + ri(1000, 9999), test), false); return { ok: true, first: !old };
  },
  logout() { persist(); store.del(K_LAST); G.s = null; G.key = null; },
  rename(n) { if (NET.on) return { ok: false, msg: 'Tên nhân vật trùng với tên tài khoản, không đổi được.' }; const e = checkName(n); if (e) return { ok: false, msg: e }; G.s.name = n.trim(); persist(); return { ok: true }; },
  createChar(n, gender, look) {
    const s = G.s;
    if (!NET.on) { const e = checkName(n); if (e) return { ok: false, msg: e }; s.name = n.trim(); }
    s.char = { gender: gender === 'f' ? 'f' : 'm', look: Math.max(0, Math.min(3, look | 0)) }; if (s.ftue < 1) s.ftue = 1; persist(); return { ok: true };
  },
  reset() { if (!G.key) return; store.del(K_SAVE(G.key)); const f = freshSave(G.s.name, false); G.s = f; refreshPeriods(f); persist(); },
  setTest(on) {
    const s = G.s; s.test = !!on;
    if (on) { for (const r of ROSTER) if (!s.owned[r.id]) s.owned[r.id] = newOwned(); s.xu = Math.max(s.xu, 999999); s.gold = Math.max(s.gold, 9999); s.dia = Math.max(s.dia, 9999); s.inv.stone = Math.max(s.inv.stone, 99); s.inv.book = Math.max(s.inv.book, 99); }
    persist();
  }
};
/* tân thủ: bước 1 làm xong thì nhận rương chọn quái đầu tiên, bước 2 là trận đấu đầu tiên */
export function chooseStarter(id) {
  const s = G.s; if (!STARTERS.includes(id)) return { ok: false, msg: 'Quái này không nằm trong rương tân thủ.' };
  if (!s.owned[id]) s.owned[id] = newOwned(); s.sel = id; s.ftue = 2;
  const ups = grant({ xu: 1500, exp: 100, stone: 3 }, s); return { ok: true, ups };
}
export function skipTutorial() { const s = G.s; if (s.ftue < 2) { for (const id of STARTERS) if (!s.owned[id]) s.owned[id] = newOwned(); s.sel = STARTERS[0]; s.ftue = 3; persist(); } }

/* ---------- thưởng ---------- */
const RW_NAMES = { xu: 'Bạc', gold: 'Xu Khóa', dia: 'Kim Cương', exp: 'EXP', cb: 'Rương Đồng', cg: 'Rương Vàng', stone: 'Đá Cường Hóa', book: 'Sách Kỹ Năng', stam: 'Thể Lực', bexp: 'lượt Thẻ EXP ×2', bxu: 'lượt Thẻ Bạc ×2' };
export const rewardText = (r) => Object.entries(r).filter(([k]) => RW_NAMES[k]).map(([k, v]) => `${fmt(v)} ${RW_NAMES[k]}`).join(' · ');
export function addExp(s, n) {
  const ups = []; if (s.lv >= MAX_LV) return ups;
  s.exp += n;
  while (s.lv < MAX_LV && s.exp >= expNeed(s.lv)) {
    s.exp -= expNeed(s.lv); s.lv++; const r = lvReward(s.lv); s.xu += r.xu; s.gold += r.gold; ups.push({ lv: s.lv, ...r });
  }
  if (s.lv >= MAX_LV) s.exp = 0;
  return ups;
}
export function grant(r, s = G.s) {
  const ups = [];
  for (const k of ['xu', 'gold', 'dia']) if (r[k]) s[k] += r[k];
  if (r.cb) s.inv.cb += r.cb; if (r.cg) s.inv.cg += r.cg; if (r.stone) s.inv.stone += r.stone; if (r.book) s.inv.book += r.book;
  if (r.bexp) s.boost.exp += r.bexp; if (r.bxu) s.boost.xu += r.bxu;
  if (r.stam) { const v = stam(s); s.stam.v = Math.min(STAM_MAX, v + r.stam); }
  if (r.exp) ups.push(...addExp(s, r.exp));
  persist(); return ups;
}
const canPay = (s, cur, amt) => s[cur] >= amt;
const pay = (s, cur, amt) => { s[cur] -= amt; };
const NEED = (cur) => `Không đủ ${CUR[cur].name}.`;
function addShards(s, id, n) { s.shards[id] = (s.shards[id] || 0) + n; }

/* ---------- mua bán, Kho Quái ---------- */
export const owns = (id) => !!G.s.owned[id];
export function buyMonster(id) {
  const s = G.s; if (s.owned[id]) return { ok: false, msg: 'Bạn đã có quái này.' };
  const p = shopPrice(id); if (!canPay(s, p.cur, p.amt)) return { ok: false, msg: NEED(p.cur) };
  pay(s, p.cur, p.amt); s.owned[id] = newOwned(); persist(); return { ok: true };
}
export function buyItem(itemId) {
  const s = G.s, it = ITEMS.find((i) => i.id === itemId); if (!it) return { ok: false, msg: 'Không có vật phẩm này.' };
  if (it.give.stam && stam(s) >= STAM_MAX) return { ok: false, msg: 'Thể lực đang đầy.' };
  if (!canPay(s, it.cur, it.amt)) return { ok: false, msg: NEED(it.cur) };
  pay(s, it.cur, it.amt); const ups = grant(it.give, s); return { ok: true, ups };
}
export function upgradePart(id, k) {
  const s = G.s, o = s.owned[id]; if (!o) return { ok: false, msg: 'Bạn chưa có quái này.' }; ensure(o);
  const lv = o.p[k]; if (lv >= partCap(s)) return { ok: false, msg: `Linh kiện không vượt quá cấp nhân vật (${partCap(s)}).` };
  const c = partCost(id, lv); if (s.xu < c.xu) return { ok: false, msg: 'Không đủ Bạc.' }; if (s.inv.stone < c.stone) return { ok: false, msg: 'Không đủ Đá Cường Hóa.' };
  s.xu -= c.xu; s.inv.stone -= c.stone; o.p[k]++; persist(); return { ok: true, lv: o.p[k] };
}
export function upgradeStar(id) {
  const s = G.s, o = s.owned[id]; if (!o) return { ok: false, msg: 'Bạn chưa có quái này.' }; ensure(o);
  if (o.star >= MAX_STAR) return { ok: false, msg: 'Đã đạt 5 sao.' };
  const need = starNeed(o.star), c = starCost(id, o.star);
  if ((s.shards[id] || 0) < need) return { ok: false, msg: 'Chưa đủ mảnh.' }; if (s.xu < c) return { ok: false, msg: 'Không đủ Bạc.' };
  s.shards[id] -= need; s.xu -= c; o.star++; persist(); return { ok: true, star: o.star };
}
export function upgradeSkill(id, k) {
  const s = G.s, o = s.owned[id]; if (!o) return { ok: false, msg: 'Bạn chưa có quái này.' }; ensure(o);
  const lv = o.sk[k]; if (lv >= MAX_SKILL) return { ok: false, msg: 'Kỹ năng đã tối đa.' };
  const c = skillCost(lv); if (s.xu < c.xu) return { ok: false, msg: 'Không đủ Bạc.' }; if (s.inv.book < c.book) return { ok: false, msg: 'Không đủ Sách Kỹ Năng.' };
  s.xu -= c.xu; s.inv.book -= c.book; o.sk[k]++; persist(); return { ok: true, lv: o.sk[k] };
}
export function combine(id) {
  const s = G.s; if (s.owned[id]) return { ok: false, msg: 'Bạn đã có quái này.' };
  const need = combineNeed(id); if ((s.shards[id] || 0) < need) return { ok: false, msg: 'Chưa đủ mảnh.' };
  s.shards[id] -= need; s.owned[id] = newOwned(); persist(); return { ok: true };
}

/* ---------- rương và Kho Báu (gacha) ---------- */
function rollMonster(weights) {
  const s = G.s, tiers = Object.keys(weights); let pool = [];
  const total = tiers.reduce((a, t) => a + weights[t], 0); let roll = Math.random() * total, pick = tiers[0];
  for (const t of tiers) { roll -= weights[t]; if (roll <= 0) { pick = t; break; } }
  const order = [pick, ...tiers.filter((t) => t !== pick)];
  for (const t of order) { pool = ROSTER.filter((r) => rarityOf(r.id) === t && !s.owned[r.id]); if (pool.length) break; }
  return pool.length ? pool[ri(0, pool.length - 1)].id : null;
}
export function openChest(kind) {
  const s = G.s, k = kind === 'cg' ? 'cg' : 'cb';
  if (!s.inv[k]) return { ok: false, msg: 'Bạn không có rương này.' };
  s.inv[k]--; let r = {}, mon = null;
  if (k === 'cg') {
    mon = rollMonster({ rare: 70, epic: 24, legend: 6 }); r = { xu: ri(1500, 3500) };
    if (!mon) r = { gold: 50, xu: 3000 };
  } else {
    const x = Math.random();
    if (x < .55) r = { xu: ri(400, 1800) }; else if (x < .75) r = { gold: ri(3, 10) };
    else if (x < .9) r = Math.random() < .5 ? { bexp: 2 } : { bxu: 2 };
    else { mon = rollMonster({ common: 70, rare: 30 }); r = mon ? {} : { xu: 2500 }; }
  }
  if (mon) G.s.owned[mon] = newOwned();
  const ups = grant(r, s); return { ok: true, reward: r, monster: mon, ups };
}
export const POOLS = {
  gold: { name: 'Kho Báu Thường', cur: 'gold', one: 20, ten: 180, desc: 'Mảnh quái, Bạc, Đá, Sách. Ra quái Sử Thi với tỉ lệ thấp.' },
  dia: { name: 'Kho Báu Cao Cấp', cur: 'dia', one: 30, ten: 270, desc: 'Quái Hiếm, Sử Thi, đôi khi Huyền Thoại.' }
};
export const PITY_MAX = 100;
function wpick(w) { const t = w.reduce((a, b) => a + b, 0); let x = Math.random() * t; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; } return w.length - 1; }
function rollPrize(pool, minQ) {
  let q = pool === 'dia' ? wpick([0, 40, 45, 15]) : wpick([55, 30, 12, 3]); if (q < minQ) q = minQ;
  const x = Math.random(), low = [...monsOf('common'), ...monsOf('rare')];
  if (pool === 'gold') {
    if (q === 0) return x < .6 ? { q, r: { xu: ri(800, 2000) } } : { q, r: { stone: ri(2, 3) } };
    if (q === 1) return x < .5 ? { q, shard: pickOf(low), n: ri(5, 10) } : x < .8 ? { q, r: { book: 1 } } : { q, r: { bexp: 1, bxu: 1 } };
    if (q === 2) return x < .5 ? { q, shard: pickOf(monsOf('epic')), n: 20 } : x < .8 ? { q, r: { xu: ri(5000, 8000) } } : { q, mon: pickOf(monsOf('rare')) };
    return { q, mon: pickOf(monsOf('epic')) };
  }
  if (q <= 1) return x < .6 ? { q: 1, shard: pickOf(monsOf('rare')), n: 15 } : { q: 1, r: { xu: 5000, book: 2 } };
  if (q === 2) return x < .6 ? { q, mon: pickOf(monsOf('rare')) } : { q, shard: pickOf(monsOf('epic')), n: 25 };
  return x < .85 ? { q, mon: pickOf(monsOf('epic')) } : { q, mon: pickOf(monsOf('legend')) };
}
export function pull(pool, times) {
  const s = G.s, P = POOLS[pool]; if (!P) return { ok: false, msg: 'Kho báu không tồn tại.' };
  const cost = times === 10 ? P.ten : P.one; if (!canPay(s, P.cur, cost)) return { ok: false, msg: NEED(P.cur) };
  pay(s, P.cur, cost);
  const items = [], gain = {};
  for (let i = 0; i < times; i++) {
    let p = rollPrize(pool, 0);
    if (times === 10 && i === 9 && !items.some((x) => x.q >= 2) && p.q < 2) p = rollPrize(pool, 2);
    const it = { q: p.q };
    if (p.mon) {
      it.mon = p.mon;
      if (s.owned[p.mon]) { const n = DUP_SHARDS[rarityOf(p.mon)]; addShards(s, p.mon, n); it.dup = n; } else s.owned[p.mon] = newOwned();
    } else if (p.shard) { addShards(s, p.shard, p.n); it.shard = p.shard; it.n = p.n; }
    else { it.r = p.r; for (const k of Object.keys(p.r)) gain[k] = (gain[k] || 0) + p.r[k]; }
    items.push(it);
  }
  const ups = grant(gain, s);
  s.pity += times; let pick = 0; while (s.pity >= PITY_MAX) { s.pity -= PITY_MAX; s.inv.pick++; pick++; }
  persist(); return { ok: true, items, ups, pick };
}
export function claimPick(id) {
  const s = G.s; if (!s.inv.pick) return { ok: false, msg: 'Bạn không có rương này.' };
  if (rarityOf(id) !== 'epic' || s.owned[id]) return { ok: false, msg: 'Chỉ chọn được quái Sử Thi chưa sở hữu.' };
  s.inv.pick--; s.owned[id] = newOwned(); persist(); return { ok: true };
}
export function testTopup(n) { const s = G.s; if (!s.test) return { ok: false, msg: 'Chỉ tài khoản thử nghiệm mới nạp thử được.' }; s.dia += n; persist(); return { ok: true }; }

/* ---------- điểm danh, vòng quay ---------- */
export function checkinState(now = new Date()) { const c = G.s.checkin; return { idx: c.idx % 7, can: c.last !== dayKey(now), total: c.idx }; }
export function doCheckin(now = new Date()) {
  const s = G.s, st = checkinState(now); if (!st.can) return { ok: false, msg: 'Hôm nay bạn đã điểm danh rồi.' };
  const r = CHECKIN[st.idx]; s.checkin.last = dayKey(now); s.checkin.idx++;
  const ups = grant(r, s); return { ok: true, reward: r, day: st.idx + 1, ups };
}
export const wheelFree = (now = new Date()) => G.s.wheel.last !== dayKey(now);
export function spinWheel(paid, now = new Date()) {
  const s = G.s;
  if (paid) { if (s.gold < WHEEL_PAID) return { ok: false, msg: 'Không đủ Xu Khóa.' }; s.gold -= WHEEL_PAID; }
  else { if (!wheelFree(now)) return { ok: false, msg: 'Hết lượt quay miễn phí hôm nay.' }; s.wheel.last = dayKey(now); }
  const total = WHEEL.reduce((a, w) => a + w.w, 0); let x = Math.random() * total, idx = 0;
  for (let i = 0; i < WHEEL.length; i++) { x -= WHEEL[i].w; if (x <= 0) { idx = i; break; } }
  const ups = grant(WHEEL[idx].r, s); return { ok: true, idx, prize: WHEEL[idx], ups };
}

/* ---------- nhiệm vụ, huy chương, sự kiện: nhận thưởng ---------- */
export function claimQuest(scope, i) {
  const s = refreshPeriods(G.s), list = scope === 'w' ? s.weekly.q : s.daily.q, q = list[i];
  if (!q) return { ok: false, msg: 'Không có nhiệm vụ này.' };
  const d = QDEF[q.id]; if (q.p < d.goal) return { ok: false, msg: 'Chưa hoàn thành.' }; if (q.c) return { ok: false, msg: 'Đã nhận rồi.' };
  q.c = true; const ups = grant(d.r, s); return { ok: true, reward: d.r, ups };
}
export function dailyAllDone() { return G.s.daily.q.every((q) => q.p >= QDEF[q.id].goal); }
export function claimDailyBonus() {
  const s = refreshPeriods(G.s);
  if (s.daily.bonus) return { ok: false, msg: 'Đã nhận rồi.' }; if (!dailyAllDone()) return { ok: false, msg: 'Chưa xong hết nhiệm vụ ngày.' };
  s.daily.bonus = true; const ups = grant(DAILY_BONUS, s); return { ok: true, reward: DAILY_BONUS, ups };
}
export function medalInfo(m, s = G.s) {
  const v = m.get(s), got = s.medals[m.id] || 0;
  let ready = 0; for (let t = got; t < m.tiers.length; t++) if (v >= m.tiers[t]) ready++; else break;
  return { v, got, ready, next: got < m.tiers.length ? m.tiers[got] : null };
}
export function claimMedal(id) {
  const s = G.s, m = MEDALS.find((x) => x.id === id), i = medalInfo(m);
  if (!i.ready) return { ok: false, msg: 'Chưa đạt mốc.' };
  const r = MEDAL_REWARD[i.got]; s.medals[id] = i.got + 1; const ups = grant(r, s); return { ok: true, reward: r, tier: i.got, ups };
}
export function evState(e, s = G.s) { if (!e.track) return null; return s.ev[e.track.key] || { p: 0, c: [] }; }
export function claimEvent(e, i) {
  const s = G.s, t = e.track, st = s.ev[t.key] || (s.ev[t.key] = { p: 0, c: [] });
  if (st.p < t.goal[i]) return { ok: false, msg: 'Chưa đạt mốc.' }; if (st.c.includes(i)) return { ok: false, msg: 'Đã nhận rồi.' };
  st.c.push(i); const ups = grant(t.rewards[i], s); return { ok: true, reward: t.rewards[i], ups };
}
export function badges(now = new Date()) {
  const s = refreshPeriods(G.s, now);
  const q = s.daily.q.filter((x) => x.p >= QDEF[x.id].goal && !x.c).length + s.weekly.q.filter((x) => x.p >= QDEF[x.id].goal && !x.c).length + (!s.daily.bonus && dailyAllDone() ? 1 : 0);
  let ev = 0;
  for (const e of activeEvents(now)) if (e.track) { const st = evState(e, s) || { p: 0, c: [] }; e.track.goal.forEach((g, i) => { if (st.p >= g && !st.c.includes(i)) ev++; }); }
  return { quest: q, checkin: checkinState(now).can ? 1 : 0, wheel: wheelFree(now) ? 1 : 0, medal: MEDALS.reduce((a, m) => a + medalInfo(m, s).ready, 0), event: ev, chest: s.inv.cb + s.inv.cg + s.inv.pick, pve: stam(s) >= PVE_COST ? 1 : 0 };
}

/* ---------- Phụ Bản (PvE) ---------- */
export const CHAPTERS = [
  { id: 1, name: 'Rừng Rậm', icon: '🌲', pool: ['Blob_Chicken', 'Blob_Dog', 'Big_Frog', 'Big_Bunny', 'Flying_Pigeon'], bosses: ['Big_Dino', 'Big_MushroomKing'] },
  { id: 2, name: 'Sa Mạc', icon: '🏜️', pool: ['Blob_Cactoro', 'Big_Cactoro', 'Flying_Armabee', 'Big_Tribal', 'Blob_Cat'], bosses: ['Big_Orc_Skull', 'Flying_Dragon'] },
  { id: 3, name: 'Căn Cứ Cơ Khí', icon: '⚙️', pool: ['Blob_Alien', 'Big_Alien', 'Flying_Goleling', 'Flying_Hywirl', 'Blob_Ninja'], bosses: ['Big_BlueDemon', 'Flying_Ghost_Skull'] }
];
export function stageDef(ch, n) {
  const C = CHAPTERS[ch - 1], idx = (ch - 1) * 10 + n - 1, r = rng('stage' + ch + '-' + n), boss = n === 5 || n === 10, pow = 1 + idx * .05;
  const enemies = [];
  if (boss) enemies.push({ id: C.bosses[n === 5 ? 0 : 1], hpm: pow * 3.2, atkm: pow * 1.1, boss: true });
  const cnt = boss ? 2 : Math.min(5, 2 + Math.floor(n / 4));
  for (let i = 0; i < cnt; i++) enemies.push({ id: C.pool[Math.floor(r() * C.pool.length)], hpm: pow, atkm: pow, boss: false });
  return { ch, n, idx, boss, key: ch + '-' + n, name: `${C.name} ${ch}-${n}`, enemies, time: boss ? 240 : 180 };
}
export const totalStars = (s) => Object.values(s.pve || {}).reduce((a, b) => a + b, 0);
export function stageOpen(ch, n, s = G.s) {
  if (n > 1) return !!s.pve[ch + '-' + (n - 1)];
  return ch === 1 || !!s.pve[(ch - 1) + '-10'];
}
export function stageRewards(d, stars, first) {
  const k = stars === 3 ? 1.25 : 1, r = { xu: Math.round((400 + d.idx * 60) * k), exp: 60 + d.idx * 8, stone: 1 + Math.floor(d.n / 3) };
  if (d.boss) r.book = 2; else if (d.n % 2) r.book = 1;
  if (first) r.gold = d.boss ? 15 : 5;
  return r;
}
export function applyPve(res) {
  const s = G.s, d = stageDef(res.opts.ch, res.opts.n), win = res.outcome === 'win';
  const base = applyMatch(res); spendStam(win ? PVE_COST : PVE_LOSE, s);
  const out = { base, win, stage: d };
  if (win) {
    const stars = res.deaths === 0 ? 3 : res.deaths === 1 ? 2 : 1, first = !s.pve[d.key], rw = stageRewards(d, stars, first);
    s.pve[d.key] = Math.max(s.pve[d.key] || 0, stars);
    const en = pickOf(d.enemies.filter((e) => !e.boss).concat(d.enemies.filter((e) => e.boss))), n = d.boss ? ri(8, 12) : ri(3, 6);
    addShards(s, en.id, n); out.shard = { id: en.id, n }; out.stars = stars; out.first = first; out.rw = rw; out.ups = grant(rw, s);
  }
  persist(); return out;
}
export function pveGuard(opts, now = Date.now()) { return stam(G.s, now) >= PVE_COST ? '' : `Cần ${PVE_COST} thể lực để vào ải (hiện có ${stam(G.s, now)}).`; }
export function forfeitPve() { spendStam(PVE_LOSE); persist(); }

/* ---------- kết thúc trận đấu thường ---------- */
export function applyMatch(r, now = new Date()) {
  const s = refreshPeriods(G.s, now), st = s.stats, win = r.outcome === 'win', draw = r.outcome === 'draw';
  const before = new Set(); [...s.daily.q, ...s.weekly.q].forEach((q) => { if (q.p >= QDEF[q.id].goal) before.add(q); });
  st.matches++; st.kills += r.kills; st.deaths += r.deaths; st.dmg += r.dmg; st.ults += r.ults; st.kit[r.kit] = (st.kit[r.kit] || 0) + 1;
  if (r.mvp) st.mvp++; st.bestKills = Math.max(st.bestKills, r.kills); st.bestDmg = Math.max(st.bestDmg, r.dmg);
  if (win) { st.wins++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else if (!draw) { st.losses++; st.streak = 0; }
  const m = rewardMult(now, r.id);
  let xu = (win ? 150 : draw ? 90 : 80) + r.kills * 12 + Math.min(400, Math.floor(r.dmg / 200)) + (r.mvp ? 100 : 0) + (win ? Math.min(10, st.streak) * 20 : 0);
  let exp = (win ? 120 : draw ? 80 : 60) + r.kills * 6 + (r.mvp ? 50 : 0);
  const used = []; xu *= m.xu; exp *= m.exp;
  if (s.boost.xu > 0) { xu *= 2; s.boost.xu--; used.push('Thẻ Bạc ×2'); }
  if (s.boost.exp > 0) { exp *= 2; s.boost.exp--; used.push('Thẻ EXP ×2'); }
  xu = Math.round(xu); exp = Math.round(exp);
  for (const q of [...s.daily.q, ...s.weekly.q]) { const d = QDEF[q.id]; q.p = Math.min(d.goal, q.p + d.inc(r)); }
  const done = []; [...s.daily.q, ...s.weekly.q].forEach((q) => { if (q.p >= QDEF[q.id].goal && !before.has(q)) done.push(QDEF[q.id].name); });
  for (const e of activeEvents(now)) if (e.track) {
    const inc = e.id === 'winter' ? (win ? 1 : 0) : e.id === 'weekly' ? r.kills : 0;
    if (inc) { const x = s.ev[e.track.key] || (s.ev[e.track.key] = { p: 0, c: [] }); x.p += inc; }
  }
  s.xu += xu; const ups = addExp(s, exp); persist();
  return { xu, exp, ups, notes: m.notes, used, done, streak: st.streak };
}
