// 옛 종목(지금은 나스닥100 밖) 산업 초안 확인: 사업 논리로 고른 산업이 데이터로도 가까운가
// 방법(2026-11-21 산업 분류와 같은 생각): 시장 움직임을 뺀 일간 수익(종목 − 베타 × QQQ)의 상관을
//   그 종목이 나스닥100에 있던 기간 동안, 각 산업 종목들과 짝마다 재서 평균. 짝은 겹치는 날 120일 이상만.
//   비교 대상 = 지금 UNIVERSE 산업(단독 빼고) + 다른 옛 종목의 초안 산업. 같은 회사 일봉(HANS = MNST 등)은 뺌.
//   구성 기간이 500일 넘으면 앞뒤 절반도 따로 재서 1등 산업이 바뀌는지 봄.
// node backtest/tests/26-12-05_groups_old.js           결과만 찍음
// node backtest/tests/26-12-05_groups_old.js --write   backtest/groups_old.json의 corr 칸을 채움
const fs = require('fs'), path = require('path');
const { world } = require('../lib/world.js');
const B = require('../lib/data.js');
const FILE = path.join(__dirname, '..', 'groups_old.json');
const GO = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const W = world('new'), A = W.A, M = B.members();
const SOLO = A.SOLO_G, MIN_PAIR = 120, FROM = '2006-02-01';

// 종목별 산업: 지금 UNIVERSE + 옛 종목 초안
const grp = {};
A.UNIVERSE.forEach(([g, it]) => { if (g !== SOLO) it.forEach(([t]) => { if (W.D[t]) grp[t] = g; }); });
for (const [t, o] of Object.entries(GO.groups)) if (o.g !== SOLO && W.D[t]) grp[t] = o.g;
const GROUPS = [...new Set(Object.values(grp))];

// 날짜 → 일간 수익(QQQ 날짜 기준, 일봉이 이어진 날만)
const qr = {}; for (let i = 1; i < W.Q.length; i++) qr[W.Q[i].t] = W.Q[i].c / W.Q[i - 1].c - 1;
const RET = {};
for (const t of Object.keys(W.D)) { const d = W.D[t], m = new Map(); for (let i = 1; i < d.length; i++) if (qr[d[i].t] != null) m.set(d[i].t, d[i].c / d[i - 1].c - 1); RET[t] = m; }

// 기간 days 안에서 t의 시장을 뺀 수익(베타는 그 기간으로)
function resid(t, days) {
  const xs = [], ys = [], ds = [];
  for (const day of days) { const r = RET[t].get(day); if (r == null || !isFinite(r)) continue; xs.push(qr[day]); ys.push(r); ds.push(day); }
  if (xs.length < MIN_PAIR) return null;
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length, my = ys.reduce((s, x) => s + x, 0) / ys.length;
  let sxy = 0, sxx = 0; for (let k = 0; k < xs.length; k++) { sxy += (xs[k] - mx) * (ys[k] - my); sxx += (xs[k] - mx) ** 2; }
  const b = sxy / sxx, out = new Map();
  for (let k = 0; k < xs.length; k++) out.set(ds[k], ys[k] - b * xs[k]);
  return out;
}
function corr(a, b) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (const [day, x] of a) { const y = b.get(day); if (y == null) continue; n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; }
  if (n < MIN_PAIR) return null;
  const cov = sab / n - (sa / n) * (sb / n), va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
  return cov / Math.sqrt(va * vb);
}
// 같은 회사 일봉인지(원래 수익 상관 0.98 넘음)
function same(t, u, days) {
  let n = 0, k = 0; for (const day of days) { const a = RET[t].get(day), b = RET[u].get(day); if (a == null || b == null) continue; n++; if (Math.abs(a - b) < 1e-9) k++; }
  return n > 20 && k / n > 0.9;
}
// 기간 days에서 산업별 평균 상관
function score(t, days) {
  const rt = resid(t, days); if (!rt) return null;
  const by = {};
  for (const u of Object.keys(grp)) {
    if (u === t || same(t, u, days)) continue;
    const ru = resid(u, days); if (!ru) continue;
    const c = corr(rt, ru); if (c == null) continue;
    (by[grp[u]] = by[grp[u]] || []).push(c);
  }
  const s = Object.entries(by).map(([g, cs]) => ({ g, c: cs.reduce((x, y) => x + y, 0) / cs.length, n: cs.length })).sort((a, b) => b.c - a.c);
  return { s, n: rt.size };
}

const mdays = W.Q.map((r) => r.t).filter((d) => d >= FROM);
const rows = [];
for (const t of Object.keys(GO.groups)) {
  const o = GO.groups[t];
  const days = mdays.filter((d) => B.isMember(t, d) && RET[t] && RET[t].has(d));
  const all = score(t, days);
  if (!all) { rows.push({ t, o, all: null }); continue; }
  let h = null;
  if (days.length > 500) { const m = Math.floor(days.length / 2); h = [score(t, days.slice(0, m)), score(t, days.slice(m))]; }
  rows.push({ t, o, all, h, from: days[0], to: days[days.length - 1] });
}

const f2 = (x) => (x == null ? '  -  ' : (x >= 0 ? ' ' : '') + x.toFixed(2));
const rankOf = (sc, g) => (sc ? sc.s.findIndex((x) => x.g === g) + 1 : 0);
const cOf = (sc, g) => { const x = sc && sc.s.find((y) => y.g === g); return x ? x.c : null; };
let agree = 0, nn = 0; const notTop = [], weak = [];
console.log('티커  기간               초안 산업(상관·순위)               1등 산업(상관)                    2등 · 3등            | 앞 절반 1등 · 뒤 절반 1등');
for (const r of rows) {
  if (!r.all) { console.log(r.t.padEnd(5), '일봉 부족 → 초안 그대로 (' + r.o.g + ')'); continue; }
  const s = r.all.s, rk = rankOf(r.all, r.o.g), top = s[0];
  if (r.o.g !== SOLO) { nn++; if (rk === 1) agree++; else notTop.push(r.t); }
  if (top.c < 0.1) weak.push(r.t);
  const hs = r.h ? r.h.map((x) => (x && x.s[0] ? x.s[0].g + f2(x.s[0].c) : '-')).join(' · ') : '';
  console.log(r.t.padEnd(5), (r.from.slice(2) + '부터 ' + r.to.slice(2)).padEnd(18), (r.o.g + f2(cOf(r.all, r.o.g)) + ' ' + rk + '위').padEnd(32), (top.g + f2(top.c)).padEnd(32),
    s.slice(1, 3).map((x) => x.g + f2(x.c)).join(' · ').padEnd(40), '|', hs);
  r.o.corr = { from: r.from, to: r.to, days: r.all.n, top: s.slice(0, 3).map((x) => [x.g, +x.c.toFixed(2), x.n]), mine: [r.o.g, cOf(r.all, r.o.g) == null ? null : +cOf(r.all, r.o.g).toFixed(2), rk] };
  if (r.h) r.o.corr.halves = r.h.map((x) => (x && x.s[0] ? [x.s[0].g, +x.s[0].c.toFixed(2)] : null));
}
console.log(`\n정한 산업이 1등 ${agree}/${nn}(단독 빼고) · 1등 아님(가장 가까운 종목·사업 논리로 둠): ${notTop.join(' ')}`);
console.log(`어느 산업과도 0.1 미만(데이터로는 짝 없음, 사업 논리로만): ${weak.join(' ')}`);

// 산업 안 상관 기준(지금 UNIVERSE, 2024년부터): 옛 종목 숫자를 읽을 때 비교용
const recent = mdays.filter((d) => d >= '2024-01-01');
const inside = [];
for (const [g, it] of A.UNIVERSE) { if (g === SOLO) continue; const ts = it.map(([t]) => t).filter((t) => W.D[t]); const rs = ts.map((t) => resid(t, recent)).filter(Boolean);
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const c = corr(rs[i], rs[j]); if (c != null) inside.push(c); } }
inside.sort((a, b) => a - b);
console.log(`참고: 지금 산업 안 짝 상관(2024년부터) 중앙 ${inside[Math.floor(inside.length / 2)].toFixed(2)} · 아래 4분의 1 ${inside[Math.floor(inside.length / 4)].toFixed(2)}`);

if (process.argv.includes('--write')) { fs.writeFileSync(FILE, JSON.stringify(GO, null, 1) + '\n'); console.log('썼음:', path.relative(process.cwd(), FILE)); }
