// 26-12-29: 제로베이스 베이스 정의 3 — 베이스 안에서 미리 산 돈의 기회비용(사용자 반론)
// 반론: 베이스 중간에 사면 돌파까지 며칠을 기다릴지 모르고 이탈할 수도 있다. 그 돈으로 그때 돌파하는 다른 종목을 살 수 있었다.
// 앞 시험(2_define 4번)은 '산 날부터 6개월 수익'만 견줘 묶인 자리의 값을 빠뜨렸음 → 같은 돈 · 같은 자리 수로 다시 잼
// 검증 질문:
//   1) 쉬는 중에 사면 돌파까지 며칠 걸리나 · 그 전에 −10% · −20%를 먼저 맞을 확률 · 1년 안에 못 넘을 확률
//   2) 같은 날 한 종목은 돌파하고 다른 종목은 쉬고 있을 때, 돌파 종목 − 쉬는 종목의 20 · 60 · 126일 수익
//   3) 자리 5개 계좌: 돌파만 사고 없으면 현금 / 쉬는 중에만 삼 / 돌파 먼저 사고 빈 자리는 쉬는 종목(갈아타지 않음) / 돌파가 나오면 쉬는 종목을 팔고 갈아탐
//      대조 = 돌파가 나온 날 돌파 종목 대신 '다른 쉬는 종목'으로 갈아탐(판 덕인지 돌파 종목을 산 덕인지 가름)
//   같은 날 후보가 여럿이면 무작위로 고르기를 되풀이(중앙값 · 10-90%). 비용 왕복 0.5% · 빈 자리 현금 이자
// 실행: node backtest/tests/26-12-29_base_zero_3_wait_cost.js [되풀이 수, 기본 100]
const { mean, med, pct, P, ok, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');

// ── 계좌(4번 시험도 씀). BO · IN = 날짜 → [{ o: 자료판 한 줄, x: 파는 날 번호 }], w = 아직 돌파 못 한 종목이 차지한 자리의 몫 ──
let sd = 11; const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const exitOf = (SER, o, T, s0) => { const c = SER[o.t]; let mx = o.c; for (let j = o.i + 1; j < c.length; j++) { mx = Math.max(mx, c[j]); if (c[j] < mx * (1 - T) || (s0 && c[j] < o.c * (1 - s0))) return j; } return c.length - 1; };
const HALF = 0.0025;
function run({ SER, IDX, RATE, cal }, BO, IN, mode, slots, a, b) { let cash = 1, pos = [], inv = 0, sw = 0, w = 0, held = 0; const eq = [];
  for (const day of cal) { if (day < a || day >= b) continue; cash *= 1 + (RATE[day] || 0) / 100 / 252; const keep = [];
    for (const p of pos) { const i = IDX[p.t][day]; if (i != null) p.px = SER[p.t][i]; if (i != null && i >= p.x) cash += p.amt * (SER[p.t][p.x] / p.en - HALF); else { if (p.px > p.pk) p.out = true; keep.push(p); } } pos = keep;
    const val = () => pos.reduce((s, p) => s + (p.amt * p.px) / p.en, 0), e0 = cash + val();
    const buy = (e) => { const amt = Math.min(cash, e0 / slots); if (amt < e0 * 0.02) return false; cash -= amt * (1 + HALF); pos.push({ t: e.o.t, en: e.o.c, x: e.x, amt, px: e.o.c, pk: SER[e.o.t][e.o.q], out: e.o.nh }); return true; };
    const pick = (m) => { const C = (m.get(day) || []).filter((e) => !pos.some((p) => p.t === e.o.t)); for (let i = C.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [C[i], C[j]] = [C[j], C[i]]; } return C; };
    const drop = () => { const z = pos.filter((p) => !p.out); if (!z.length) return false; const p = z[Math.floor(rnd() * z.length)]; cash += p.amt * (p.px / p.en - HALF); pos = pos.filter((q) => q !== p); sw++; return true; };   // 아직 돌파 못 한 종목 하나를 팖
    const nb = pick(BO);
    if (mode === 'ctrl') { let k = 0; for (const e of pick(IN)) { if (k++ >= nb.length || (pos.length >= slots && !drop()) || !buy(e)) break; } }
    else if (mode !== 'in') for (const e of nb) { if ((pos.length >= slots && !(mode === 'swap' && drop())) || !buy(e)) break; }
    if (mode !== 'bo') for (const e of pick(IN)) if (pos.length >= slots || !buy(e)) break;
    const mv = val(); eq.push([day, cash + mv]); inv += mv / (cash + mv); held += pos.length; w += pos.filter((p) => !p.out).length; }
  return { ...cagrMdd(eq), inv: inv / eq.length, sw, w: held ? w / held : 0 }; }
module.exports = { run, exitOf };
if (require.main !== module) return;

const { build, SER, QD } = require('./26-12-29_base_zero_panel.js');
const { rows, by } = build(), FROM = Bd.members().from, N = +process.argv[2] || 100;
const PER = [['2007-2018', FROM, '2019'], ['2019-2026', '2019', '2027']], inP = (o, [, a, b]) => o.day >= a && o.day < b;
const rest = (o, x) => !o.nh && o.adv >= x && o.age >= 5 && o.age <= 40, brk = (o, x) => o.nh && o.adv >= x && o.age >= 5 && o.age <= 40;

console.log('== 1. 쉬는 중에 산 뒤 (상승 +80% 넘은 종목)');
function wait(o, H = 252) { const c = SER[o.t], pk = c[o.q]; let mn = 1; for (let j = o.i + 1; j < c.length && j <= o.i + H; j++) { mn = Math.min(mn, c[j] / o.c); if (c[j] > pk) return { d: j - o.i, g: c[j] / o.c - 1, mn }; } return o.i + H >= c.length ? null : { d: null, mn }; }
for (const p of PER) for (const [a, b] of [[5, 9], [10, 14], [15, 24], [25, 40], [5, 40]]) { const w = rows.filter((o) => inP(o, p) && rest(o, 0.8) && o.age >= a && o.age <= b).map((o) => wait(o)).filter(Boolean), h = w.filter((z) => z.d), q = (f) => Math.round((100 * w.filter(f).length) / w.length);
  console.log(`${p[0]} 쉼 ${a}-${b}일째 n=${w.length} | 돌파까지 중앙 ${med(h.map((z) => z.d))}일 · 넷 중 하나는 ${pct(h.map((z) => z.d), 0.75)}일 넘게 · 60일 안 돌파 ${q((z) => z.d && z.d <= 60)}% · 1년 안 못 넘음 ${q((z) => !z.d)}% · 돌파 전 −10% ${q((z) => z.mn <= 0.9)}% · −20% ${q((z) => z.mn <= 0.8)}% · 돌파했을 때 번 폭 중앙 ${P(med(h.map((z) => z.g)))}`); }

console.log('\n== 2. 같은 날 돌파 종목 − 쉬는 종목');
function cl(a, f) { const m = new Map(); for (const o of a) if (o[f] != null) { const k = o.day.slice(0, 7), z = m.get(k) || [0, 0]; z[0] += o[f]; z[1]++; m.set(k, z); } let s = 0, n = 0, v = 0; for (const [x, y] of m.values()) { s += x; n += y; } const mu = s / n; for (const [x, y] of m.values()) v += (x - y * mu) ** 2; return [mu, mu / (Math.sqrt(v) / n)]; }
for (const X of [0.8, 0.6, 0.4]) for (const p of PER) { const z = []; for (const a of by.values()) { if (!inP(a[0], p)) continue; const A = a.filter((o) => brk(o, X)), B = a.filter((o) => rest(o, X)); if (!A.length || !B.length) continue; const o = { day: a[0].day }; for (const h of [20, 60, 126]) { const u = ok(A.map((q) => q['f' + h])), v = ok(B.map((q) => q['f' + h])); o['d' + h] = u.length && v.length ? mean(u) - mean(v) : null; } z.push(o); }
  console.log(`상승 ${P(X, 0)} 넘음 ${p[0]} 그런 날 ${z.length} | ` + [20, 60, 126].map((h) => { const [m, t] = cl(z, 'd' + h); return `${h}일 ${P(m)}(t ${t.toFixed(1)})`; }).join(' · ')); }

console.log(`\n== 3. 자리 5개 계좌 (무작위 고르기 ${N}번의 중앙값, 괄호는 10-90%)`);
const IDX = {}; for (const t in SER) { IDX[t] = {}; Bd.stocks().series[t].forEach((r, i) => (IDX[t][r[0]] = i)); }
const RATE = {}; { const irx = Bd.market().series['^IRX']; let k = 0, l = 0; for (const r of QD) { while (k < irx.length && irx[k][0] <= r.t) l = irx[k++][3]; RATE[r.t] = l; } }
const ENV = { SER, IDX, RATE, cal: QD.map((r) => r.t) };
const win = { mix: [0, 0], ctrl: [0, 0], bo: [0, 0] }, gap = { mix: [], ctrl: [] };
for (const X of [0.8, 0.6, 0.4]) for (const [T, s0, l] of [[0.2, 0.1, '처음 −10% · 최고 종가 −20%'], [0.25, 0, '최고 종가 −25%']]) {
  console.log(`-- 상승 ${P(X, 0)} 넘음 · 파는 규칙 ${l}`);
  const mk = (f) => { const m = new Map(); for (const o of rows) if (f(o, X)) { if (!m.has(o.day)) m.set(o.day, []); m.get(o.day).push({ o, x: exitOf(SER, o, T, s0) }); } return m; }, BO = mk(brk), IN = mk(rest), R = {};
  for (const [m, n] of [['bo', '돌파만, 없으면 현금'], ['in', '쉬는 중에만'], ['mix', '돌파 먼저 + 쉬는 종목, 안 갈아탐'], ['ctrl', '다른 쉬는 종목으로 갈아탐'], ['swap', '돌파 종목으로 갈아탐']])
    console.log(n.padEnd(22), PER.map(([, a, b], j) => { const r = []; for (let k = 0; k < N; k++) r.push(run(ENV, BO, IN, m, 5, a, b)); const c = r.map((z) => z.cagr); (R[m] = R[m] || [])[j] = med(c); return `연 ${P(med(c))}(${P(pct(c, 0.1), 0)}에서 ${P(pct(c, 0.9), 0)}) 낙폭 ${P(med(r.map((z) => z.mdd)), 0)} 투자 ${Math.round(100 * med(r.map((z) => z.inv)))}% 돌파 기다리는 자리 ${Math.round(100 * med(r.map((z) => z.w)))}% 갈아탐 ${med(r.map((z) => z.sw))}`; }).join(' || '));
  for (const j of [0, 1]) { for (const m of ['mix', 'ctrl']) { win[m][0] += R.swap[j] > R[m][j]; win[m][1]++; gap[m].push(R.swap[j] - R[m][j]); } win.bo[0] += R.bo[j] > R.in[j]; win.bo[1]++; }
}
console.log(`\n돌파 종목으로 갈아탐이 나은 칸: 안 갈아탐보다 ${win.mix.join('/')} (평균 ${P(mean(gap.mix))}p) · 다른 쉬는 종목으로 갈아탐보다 ${win.ctrl.join('/')} (평균 ${P(mean(gap.ctrl))}p) | 돌파만이 쉬는 중에만보다 나은 칸 ${win.bo.join('/')} (칸끼리 자료가 겹쳐 서로 독립은 아님)`);
