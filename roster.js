/* Danh sách 50 quái từ repo fisher9126/list_monster (Quaternius Ultimate Monsters, CC0)
   + bộ kỹ năng theo nhóm + bộ nạp model từ web.
   Nhóm  Big -> Đỡ Đòn (tanker) · Blob -> Đấu Sĩ (fighter) · Flying -> Xạ Thủ (marksman) */
import { parseGLTF } from './gltf_lite.js';

const params = new URLSearchParams(location.search);
export const YAW = (parseFloat(params.get('yaw') || '0') || 0) * Math.PI / 180;

/* Nơi tìm model, thử lần lượt. ?base=https://... để đặt thư mục riêng (chứa Big/ Blob/ Flying/). */
const BASES = [params.get('base'), './', 'https://raw.githubusercontent.com/fisher9126/list_monster/main/', 'https://cdn.jsdelivr.net/gh/fisher9126/list_monster@main/']
  .filter((b) => b).map((b) => (b.endsWith('/') ? b : b + '/'));

export const KITS = {
  marksman: {
    role: 'Xạ Thủ', tag: 'Flying', hp: 1500, atk: 150, def: 30, spd: 4.6, aspd: 1.6, range: 9, crit: .12, scale: 1, fit: 1.45, hover: .5, cdQ: 6, cdE: 8,
    blurb: 'Máu giấy, bắn xa, bắn tia đôi, kỹ năng xuyên mục tiêu.',
    skills: [
      { key: 'LMB', icon: '🔹', name: 'Laser Đôi', desc: '2 viên đạn song song, mỗi viên 55% ATK, tầm 9 tile.' },
      { key: 'Q', icon: '⚡', name: 'Bắn Tỉa Xuyên Thấu', desc: 'Tia xuyên 11 tile, 180% ATK, giảm 20% mỗi mục tiêu. Hồi 6s.' },
      { key: 'E', icon: '💨', name: 'Lùi Chiến Thuật', desc: 'Nhảy lùi 3 tile, để lại khói làm chậm 40% trong 2.5s. Hồi 8s.' },
      { key: 'R', icon: '🚀', name: 'Mưa Tên Lửa', desc: 'Vùng bán kính 3.5 tile, 3s, mỗi 0.3s rơi 1 tên lửa 60% ATK. Cần 100 nộ.' }
    ]
  },
  tanker: {
    role: 'Đỡ Đòn', tag: 'Big', hp: 2500, atk: 115, def: 80, spd: 3.6, aspd: .9, range: 4.5, crit: .08, scale: 1.15, fit: 1.9, hover: 0, cdQ: 6, cdE: 9,
    blurb: 'Máu cực cao, to hơn 15%, đánh gần, có khiên, ném đá, nhảy nghiền.',
    skills: [
      { key: 'LMB', icon: '👊', name: 'Đấm Xung Kích', desc: 'Sóng xung kích tầm 4.5 tile, bề rộng lớn, 110% ATK, xuyên mục tiêu.' },
      { key: 'Q', icon: '🪨', name: 'Ném Tảng Đá', desc: 'Ném đá tới vị trí chuột, 150% ATK, bán kính 1.8, làm chậm 35% trong 2s. Hồi 6s.' },
      { key: 'E', icon: '🛡️', name: 'Gầm Thét Giáp Sắt', desc: 'Khiên 25% máu tối đa trong 3s, khiêu khích bot trong 2.5 tile. Hồi 9s.' },
      { key: 'R', icon: '💥', name: 'Nghiền Nát', desc: 'Nhảy tới 6 tile, giậm 240% ATK, choáng 1.5s bán kính 2.5. Cần 100 nộ.' }
    ]
  },
  fighter: {
    role: 'Đấu Sĩ', tag: 'Blob', hp: 1750, atk: 130, def: 45, spd: 4.4, aspd: 1.5, range: 3.3, crit: .1, scale: 1, fit: 1.3, hover: 0, cdQ: 6, cdE: 8,
    blurb: 'Cận chiến nhanh nhẹn, lao tới, xoay vòng gây sát thương diện rộng.',
    skills: [
      { key: 'LMB', icon: '🗡️', name: 'Chém Nhanh', desc: 'Đòn chém tầm gần 3.3 tile, đánh nhanh, 100% ATK, xuyên mục tiêu.' },
      { key: 'Q', icon: '💨', name: 'Lao Chém', desc: 'Lao tới 3.6 tile theo hướng chuột, 160% ATK cho kẻ địch trên đường. Hồi 6s.' },
      { key: 'E', icon: '🌀', name: 'Xoay Vòng', desc: 'Xoay quanh bản thân bán kính 1.9 tile, 120% ATK, làm chậm 30% trong 1.5s. Hồi 8s.' },
      { key: 'R', icon: '⚔️', name: 'Cú Lao Tối Thượng', desc: 'Tăng tốc 2.5s, lao 5 tile gây 300% ATK, choáng 0.8s. Cần 100 nộ.' }
    ]
  }
};

const MANIFEST = {
  Big: ['Alien', 'Birb', 'BlueDemon', 'Bunny', 'Cactoro', 'Demon', 'Dino', 'Fish', 'Frog', 'Monkroose', 'MushroomKing', 'Ninja', 'Orc', 'Orc_Skull', 'Tribal', 'Yeti'],
  Blob: ['Alien', 'Birb', 'Cactoro', 'Cat', 'Chicken', 'Dog', 'Fish', 'GreenBlob', 'GreenSpikyBlob', 'Mushnub', 'Mushnub_Evolved', 'Ninja', 'Orc', 'Pigeon', 'PinkBlob', 'Wizard', 'Yeti'],
  Flying: ['Alpaking', 'Alpaking_Evolved', 'Armabee', 'Armabee_Evolved', 'Demon', 'Dragon', 'Dragon_Evolved', 'Ghost', 'Ghost_Skull', 'Glub', 'Glub_Evolved', 'Goleling', 'Goleling_Evolved', 'Hywirl', 'Pigeon', 'Squidle', 'Tribal']
};
const KIT_OF = { Big: 'tanker', Blob: 'fighter', Flying: 'marksman' };
const ICON = {
  Alien: '👽', Birb: '🐦', BlueDemon: '👿', Bunny: '🐰', Cactoro: '🌵', Demon: '😈', Dino: '🦖', Fish: '🐟', Frog: '🐸', Monkroose: '🐵',
  MushroomKing: '🍄', Ninja: '🥷', Orc: '👹', Orc_Skull: '💀', Tribal: '🗿', Yeti: '❄️', Cat: '🐱', Chicken: '🐔', Dog: '🐶', GreenBlob: '🟢',
  GreenSpikyBlob: '🌿', Mushnub: '🍄', Pigeon: '🕊️', PinkBlob: '🩷', Wizard: '🧙', Alpaking: '🦙', Armabee: '🐝', Dragon: '🐉', Ghost: '👻',
  Ghost_Skull: '☠️', Glub: '🫧', Goleling: '🪨', Hywirl: '🌀', Squidle: '🦑'
};

const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
const pretty = (f) => f.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');

export const ROSTER = [];
for (const group of Object.keys(MANIFEST)) {
  const kit = KITS[KIT_OF[group]];
  for (const file of MANIFEST[group]) {
    const id = group + '_' + file, h = hash(id), hue = h % 360, evo = /Evolved/.test(file) ? 1.12 : 1;
    const v = .93 + ((h >> 5) % 15) / 100;
    const light = KIT_OF[group] === 'marksman';
    ROSTER.push({
      id, group, file, kit: KIT_OF[group], name: pretty(file), role: kit.role, evolved: evo > 1,
      icon: ICON[file] || ICON[file.split('_')[0]] || '👾', color: '#' + hsl(hue, .7, .55).toString(16).padStart(6, '0'),
      blurb: kit.blurb, skills: kit.skills,
      hp: Math.round(kit.hp * v * evo), atk: Math.round(kit.atk * v * evo), def: kit.def + ((h >> 3) % 9) - 4,
      spd: +(kit.spd * (.97 + ((h >> 9) % 7) / 100)).toFixed(2), aspd: kit.aspd, range: kit.range, crit: kit.crit,
      scale: kit.scale, fit: kit.fit * (evo > 1 ? 1.1 : 1), hover: kit.hover, cdQ: kit.cdQ, cdE: kit.cdE,
      /* màu dự phòng khi chưa nạp được model */
      body: light ? hsl(hue, .25, .92) : hsl(hue, .55, .5), accent: light ? hsl(hue, .8, .5) : 0xffffff,
      head: light ? 0xffffff : hsl(hue, .55, .4), fin: 0xffc928, proj: hsl(hue, .9, .6)
    });
  }
}
export const BY_ID = Object.fromEntries(ROSTER.map((r) => [r.id, r]));

/* ---------- nạp model ---------- */
let goodBase = null;
const textCache = new Map(), binCache = new Map();
async function fetchRes(rel, asText) {
  const cache = asText ? textCache : binCache;
  if (cache.has(rel)) return cache.get(rel);
  const p = (async () => {
    let last;
    const order = goodBase ? [goodBase, ...BASES.filter((b) => b !== goodBase)] : BASES;
    for (const base of order) {
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 30000);
        const res = await fetch(new URL(base + rel, location.href).href, { signal: ctl.signal });
        clearTimeout(to);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const out = asText ? await res.text() : await res.arrayBuffer();
        goodBase = base; return out;
      } catch (e) { last = e; }
    }
    throw new Error('Không tải được ' + rel + (last ? ' (' + (last.message || last) + ')' : ''));
  })();
  cache.set(rel, p);
  p.then(() => { if (asText && cache.size > 10) cache.delete(cache.keys().next().value); }, () => cache.delete(rel));
  return p;
}
export const modelBase = () => goodBase;

export async function loadMonster(cfg) {
  const dir = cfg.group + '/glTF/';
  const text = await fetchRes(dir + cfg.file + '.gltf', true);
  return parseGLTF(text, (uri) => fetchRes(dir + uri, false).catch(() => null));
}
