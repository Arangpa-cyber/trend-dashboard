// 사용자 질문(26-12-06): 1층 "52주 최고 종가 −12%"처럼 보통보다 깊은 조정 = 김진의 셀 사인(상승 추세 끝)을 알 수 있는 조건과 값,
// 그리고 숏 사인(하락 추세 시작)을 알 수 있는 조건. 재료 넷: 200일선 기울기 · 종가와 200일선 위치 · 고점 대비 조정률 · 짧은 평균선 기울기(21 EMA · 50일선)
// + 김진의 말 그대로("직전 상승보다 가파른 하락" = X일 오른 것을 Y일 만에 다 지움)
// 데이터: 나스닥100(^NDX 1985-10부터, QQQ가 따라가는 지수) · 나스닥 종합(^IXIC 1971부터) · QQQ(1999부터, 배당 포함)
// 찾는 기간 1985-2006(나스닥100) → 확인 2007-2026, 나스닥 종합 1972-1984는 따로 한 번 더
// node backtest/tests/26-12-06_sell_short_sign.js [part]   part = depth | atoms | cross | short | sell | events | system | robust | mid | all(기본)
// 결론(26-12-06): 셀 사인 = 52주 최고 종가 −12%(12-15% 평평), 한 번 켜지면 −5% 안으로 돌아올 때까지 유지(래치)하면 모든 시기에서 같거나 나음.
//   숏 사인 = 200일선 20일 변화 −1%↓(켜진 날 지수가 모든 기간에서 내림, 55년 헛신호 0, 대신 고점 −28%쯤에 늦게 켜지고 V자 급락은 못 잡음).
//   200일선 아래는 숏 사인이 아니라 보험(1996년부터는 비용, 1972-1995에는 도움). 21EMA·50일선 기울기는 규칙으로 더해 주는 것 없음, 빠진 속도는 경향.
const B = require('../lib/data.js');
const { P, mean, med } = require('../lib/stats.js');
const M = B.market();
const PART = process.argv[2] || 'all';
const COST = 0.001;   // 한쪽 0.1%(비중 1을 바꿀 때)

const irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]]));
const rateOf = (() => { let last = 5; const m = new Map(); return (day) => { if (m.has(day)) return m.get(day); const v = irx.get(day); if (v != null) last = v; m.set(day, last); return last; }; })();

// ---------- 지표 ----------
function sma(a, n) { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function ema(a, n) { const o = new Array(a.length).fill(null), k = 2 / (n + 1); let e = null; for (let i = 0; i < a.length; i++) { if (i === n - 1) { let s = 0; for (let j = 0; j < n; j++) s += a[j]; e = s / n; } else if (i >= n) e = a[i] * k + e * (1 - k); o[i] = e; } return o; }
function rollMax(a, n) { const o = new Array(a.length); const q = []; for (let i = 0; i < a.length; i++) { while (q.length && a[q[q.length - 1]] <= a[i]) q.pop(); q.push(i); if (q[0] <= i - n) q.shift(); o[i] = a[q[0]]; } return o; }

function series(name, from) {
  let rows = M.series[name].filter((r) => !from || r[0] >= from);
  const adj = name === 'QQQ' ? new Map(M.adj.QQQ) : null;
  const t = rows.map((r) => r[0]), c = rows.map((r) => r[3]);
  const px = adj ? t.map((d) => adj.get(d)) : c;   // 수익 계산용(QQQ는 배당 포함)
  const s200 = sma(c, 200), s50 = sma(c, 50), e21 = ema(c, 21), hi = rollMax(c, 252);
  const dd = c.map((x, i) => x / hi[i] - 1);
  const sl = (a, k) => a.map((x, i) => (i >= k && x != null && a[i - k] != null ? x / a[i - k] - 1 : null));
  return { name, t, c, px, s200, s50, e21, hi, dd, sl200: sl(s200, 20), sl50: { 10: sl(s50, 10), 20: sl(s50, 20) }, sle21: { 5: sl(e21, 5), 10: sl(e21, 10) }, i0: 272, n: t.length };
}

// ---------- 조건(true = 나쁜 상태) ----------
// 가족마다 값 여러 개. 김진(X, Y): 최근 Y일 안 최고 종가 p일, 지금 종가 < p일의 X일 전 종가 = X일 오른 것을 Y일 안에 다 지움
function atoms(S) {
  const { c, s200, s50, e21, dd, sl200, sl50, sle21, n } = S, A = [];
  const add = (fam, name, f) => { const a = new Uint8Array(n); for (let i = S.i0; i < n; i++) a[i] = f(i) ? 1 : 0; A.push({ fam, name, a }); };
  for (const z of [5, 7, 8, 10, 12, 15, 20, 25, 30]) add('dd', `고점 −${z}%`, (i) => dd[i] <= -z / 100);
  for (const y of [0, 2, 5]) add('p200', y ? `200일선 −${y}% 아래` : '200일선 아래', (i) => c[i] < s200[i] * (1 - y / 100));
  for (const s of [0, 0.5, 1, 2]) add('s200', s ? `200일선 기울기 −${s}%↓` : '200일선 기울기 <0', (i) => sl200[i] < -s / 100);
  for (const k of [10, 20]) for (const s of [0, 1, 2, 3]) add('s50', `50일선 ${k}일 ${s ? '−' + s + '%↓' : '<0'}`, (i) => sl50[k][i] < -s / 100);
  for (const k of [5, 10]) for (const s of [0, 1, 2, 3]) add('e21', `21EMA ${k}일 ${s ? '−' + s + '%↓' : '<0'}`, (i) => sle21[k][i] < -s / 100);
  add('x50', '50일선 < 200일선', (i) => s50[i] < s200[i]);
  add('p50', '50일선 아래', (i) => c[i] < s50[i]);
  add('pe21', '21EMA 아래', (i) => c[i] < e21[i]);
  const pk = (Y) => { const o = new Array(n); const q = []; for (let i = 0; i < n; i++) { while (q.length && c[q[q.length - 1]] <= c[i]) q.pop(); q.push(i); if (q[0] <= i - Y - 1) q.shift(); o[i] = q[0]; } return o; };
  for (const [X, Y] of [[20, 5], [20, 10], [60, 10], [60, 20], [60, 40], [120, 20], [120, 40], [120, 60]]) {
    const p = pk(Y); add('kj', `김진 ${X}일 상승을 ${Y}일 안에 지움`, (i) => p[i] - X >= 0 && c[i] < c[p[i] - X]);
  }
  return A;
}
const AND = (x, y) => { const a = new Uint8Array(x.length); for (let i = 0; i < a.length; i++) a[i] = x[i] & y[i]; return a; };
const OR = (x, y) => { const a = new Uint8Array(x.length); for (let i = 0; i < a.length; i++) a[i] = x[i] | y[i]; return a; };
// 확인 N일: N일 연속 켜져야 켜짐(끄는 것은 바로)
const confirm = (x, N) => { if (N <= 1) return x; const a = new Uint8Array(x.length); let run = 0; for (let i = 0; i < a.length; i++) { run = x[i] ? run + 1 : 0; a[i] = run >= N ? 1 : 0; } return a; };

// ---------- 시험 기간 ----------
const idx = (S, day, end = false) => { if (!day) return end ? S.n - 1 : S.i0; let i = S.t.findIndex((d) => d >= day); if (i < 0) i = S.n - 1; return end ? (S.t[i] > day ? i - 1 : i) : Math.max(i, S.i0); };

// 비중 w[i](종가 i에서 i+1까지), 나머지 현금(이자), 비중을 바꿀 때 비용. 그날 종가로 판정 → 그날 종가에 사고팖(delay = 1이면 다음 날 종가)
function run(S, w, from, to, { delay = 0, cost = COST } = {}) {
  const a = idx(S, from), b = idx(S, to, true);
  let v = 1, pk = 1, mdd = 0, flips = 0, inv = 0, prev = null;
  for (let i = a; i < b; i++) {
    const wi = i - delay >= 0 ? w[i - delay] : 1;
    if (prev != null && wi !== prev) { v *= 1 - cost * Math.abs(wi - prev); flips++; }
    prev = wi; inv += wi;
    v *= 1 + wi * (S.px[i + 1] / S.px[i] - 1) + (1 - wi) * rateOf(S.t[i]) / 100 / 252;
    pk = Math.max(pk, v); mdd = Math.min(mdd, v / pk - 1);
  }
  const yrs = (b - a) / 252, cagr = Math.pow(v, 1 / yrs) - 1;
  return { cagr, mdd, ratio: cagr / -mdd, flips: flips / yrs, inv: inv / (b - a) };
}
const wOf = (x, onW = 0) => { const w = new Float64Array(x.length); for (let i = 0; i < w.length; i++) w[i] = x[i] ? onW : 1; return w; };
const HOLD = (S) => new Float64Array(S.n).fill(1);

// 켜진 날 · 꺼진 날의 다음 날 지수 등락(연율, 로그 평균 × 252)
function stateRet(S, x, from, to) {
  const a = idx(S, from), b = idx(S, to, true); let on = [], off = [];
  for (let i = a; i < b; i++) (x[i] ? on : off).push(Math.log(S.px[i + 1] / S.px[i]));
  const ann = (r) => (r.length ? Math.exp(mean(r) * 252) - 1 : NaN), vol = (r) => Math.sqrt(mean(r.map((z) => z * z)) - mean(r) ** 2) * Math.sqrt(252);
  return { on: ann(on), off: ann(off), onDays: on.length / (b - a), volOn: vol(on), volOff: vol(off) };
}

// ---------- 조정 구간(52주 최고 종가에서 시작, 다시 52주 최고 종가가 되면 끝) ----------
function episodes(S, from, to) {
  const a = idx(S, from), b = idx(S, to, true), E = []; let cur = null, pk = a;
  for (let i = a; i <= b; i++) {
    if (S.dd[i] >= 0) { if (cur) { cur.end = i; E.push(cur); cur = null; } pk = i; continue; }
    if (!cur) cur = { peak: pk, trough: i, end: null };
    if (S.c[i] < S.c[cur.trough]) cur.trough = i;
  }
  if (cur) E.push(cur);
  for (const e of E) e.depth = S.c[e.trough] / S.c[e.peak] - 1;
  return E;
}

module.exports = { series, atoms, AND, OR, confirm, run, wOf, HOLD, stateRet, episodes, idx };
if (require.main !== module) return;

// =====================================================================
const NDX = series('^NDX'), IXIC = series('^IXIC'), QQQ = series('QQQ');
const PER = { find: ['1985-10-01', '2006-12-31'], check: ['2007-01-01', null], all: [null, null] };
const f3 = (r) => `${P(r.cagr)}·${P(r.mdd)} ${r.ratio.toFixed(2)}`;

if (PART === 'depth' || PART === 'all') {
  console.log('\n######## 1. 보통 조정은 몇 %까지인가: 52주 최고 종가에서 시작한 조정 구간의 깊이(구간 고점 대비 최저 종가) ########');
  for (const [S, from] of [[NDX, null], [IXIC, null]]) {
    const E = episodes(S, from, null).filter((e) => e.end != null);
    const yrs = (S.n - S.i0) / 252;
    console.log(`\n== ${S.name} ${S.t[S.i0]}부터 · 끝난 조정 ${E.length}개(${(E.length / yrs).toFixed(1)}/년) ==`);
    const bins = [[0, 5], [5, 10], [10, 15], [15, 20], [20, 30], [30, 100]];
    console.log('깊이 분포: ' + bins.map(([lo, hi]) => `${lo}-${hi}% ${E.filter((e) => -e.depth * 100 >= lo && -e.depth * 100 < hi).length}`).join(' · '));
    console.log('\n고점 −d%에 닿은 조정 중: 개수 · 20% 넘게 간 비율 · 30% 넘게 · 닿은 날 종가에서 더 빠진 중앙(평균) · 닿은 날부터 다시 52주 고점까지 중앙 일수 · 닿은 날부터 60·250일 등락 중앙');
    for (const d of [5, 8, 10, 12, 15, 20, 25]) {
      const R = E.filter((e) => e.depth <= -d / 100);
      const rows = R.map((e) => { let j = e.peak; while (S.c[j] / S.c[e.peak] - 1 > -d / 100) j++; return { e, j }; });
      const fur = rows.map(({ e, j }) => S.c[e.trough] / S.c[j] - 1), days = rows.map(({ e, j }) => e.end - j);
      const fw = (k) => med(rows.filter(({ j }) => j + k < S.n).map(({ j }) => S.c[j + k] / S.c[j] - 1));
      console.log(`  −${String(d).padStart(2)}%: ${String(R.length).padStart(3)}개 · 20%+ ${Math.round((R.filter((e) => e.depth <= -0.2).length / R.length) * 100)}% · 30%+ ${Math.round((R.filter((e) => e.depth <= -0.3).length / R.length) * 100)}% · 더 빠짐 ${P(med(fur))}(${P(mean(fur))}) · 회복 ${med(days)}일 · 60일 ${P(fw(60))} · 250일 ${P(fw(250))}`);
    }
    const big = E.filter((e) => e.depth <= -0.15).map((e) => `${S.t[e.peak].slice(0, 7)} ${P(e.depth, 0)}`);
    console.log('15% 넘은 조정: ' + big.join(' · '));
  }
}

// 조건 하나씩: 켜진 날 비율 · 1년에 바뀐 횟수 · 켜진 날/꺼진 날 지수 연 등락 · 켜지면 전부 현금(꺼지면 지수)일 때 연 수익·낙폭·수익÷낙폭
if (PART === 'atoms' || PART === 'all') {
  console.log('\n######## 2. 조건 하나씩(켜지면 현금, 꺼지면 지수 · 현금 이자 · 한쪽 0.1%) ########');
  for (const [S, P1, P2] of [[NDX, PER.find, PER.check], [IXIC, ['1972-03-01', '1984-12-31'], ['1985-01-01', null]]]) {
    const At = atoms(S);
    const h1 = run(S, HOLD(S), ...P1), h2 = run(S, HOLD(S), ...P2);
    console.log(`\n== ${S.name}: 앞 ${P1[0] || S.t[S.i0]}-${P1[1].slice(0, 4)} · 뒤 ${P2[0].slice(0, 4)}-${S.t[S.n - 1].slice(0, 4)} ==`);
    console.log('조건'.padEnd(30) + '켜진날 바뀜/년 | 앞: 켜짐 등락 꺼짐 등락 | 전략 연수익·낙폭 비 | 뒤: 켜짐 꺼짐 | 전략');
    console.log('그냥 보유'.padEnd(30) + '               |                         | ' + f3(h1).padEnd(22) + '|               | ' + f3(h2));
    for (const x of At) {
      const s1 = stateRet(S, x.a, ...P1), s2 = stateRet(S, x.a, ...P2), r1 = run(S, wOf(x.a), ...P1), r2 = run(S, wOf(x.a), ...P2);
      const all = run(S, wOf(x.a), null, null);
      console.log(x.name.padEnd(30) + `${String(Math.round(stateRet(S, x.a, null, null).onDays * 100)).padStart(3)}% ${all.flips.toFixed(1).padStart(5)} | ${P(s1.on).padStart(7)} ${P(s1.off).padStart(7)} | ${f3(r1).padEnd(22)}| ${P(s2.on).padStart(7)} ${P(s2.off).padStart(7)} | ${f3(r2)}`);
    }
  }
}

// 3. 조정이 −d%에 처음 닿은 날, 다른 재료의 상태로 "큰 하락(20%+)이 될 조정"을 가를 수 있나
// 재료: 200일선 기울기(20일) · 종가와 200일선 · 50일선 기울기(20일) · 21EMA 기울기(10일) · 빠진 속도(고점에서 닿기까지 일수) · 직전 상승(고점 전 250일 상승률)
function crossings(S, d, from, to) {
  return episodes(S, from, to).filter((e) => e.depth <= -d / 100).map((e) => {
    let j = e.peak; while (S.c[j] / S.c[e.peak] - 1 > -d / 100) j++;
    const lo250 = Math.min(...S.c.slice(Math.max(0, e.peak - 250), e.peak + 1));
    return { e, j, day: S.t[j], peakDay: S.t[e.peak], bear: e.depth <= -0.2, deep30: e.depth <= -0.3, fur: S.c[e.trough] / S.c[j] - 1,
      s200: S.sl200[j], pos200: S.c[j] / S.s200[j] - 1, s50: S.sl50[20][j], e21: S.sle21[10][j], days: j - e.peak, prior: S.c[e.peak] / lo250 - 1,
      f60: j + 60 < S.n ? S.c[j + 60] / S.c[j] - 1 : null, f250: j + 250 < S.n ? S.c[j + 250] / S.c[j] - 1 : null, rec: e.end == null ? null : e.end - j };
  });
}
function split(name, X, f) {
  const a = X.filter(f), b = X.filter((x) => !f(x));
  const s = (R) => R.length ? `${String(R.length).padStart(2)}개 큰 하락 ${String(Math.round(R.filter((x) => x.bear).length / R.length * 100)).padStart(3)}% · 더 빠짐 중앙 ${P(med(R.map((x) => x.fur)))} · 60일 중앙 ${P(med(R.map((x) => x.f60).filter((v) => v != null)))}` : ' 0개';
  console.log(`  ${name.padEnd(26)} 예: ${s(a)}  | 아니오: ${s(b)}`);
}
if (PART === 'cross' || PART === 'all') {
  console.log('\n######## 3. −d%에 처음 닿은 날의 다른 재료로 큰 하락(20%+)을 가를 수 있나 ########');
  for (const [S, from] of [[IXIC, null], [NDX, null]]) for (const d of [10, 12, 15]) {
    const X = crossings(S, d, from, null).filter((x) => x.e.end != null || x.e.depth <= -0.2);
    console.log(`\n== ${S.name} −${d}% (${X.length}개, 큰 하락 ${X.filter((x) => x.bear).length}개) ==`);
    split('200일선 기울기 < 0', X, (x) => x.s200 < 0);
    split('200일선 기울기 < +1%(평평·하락)', X, (x) => x.s200 < 0.01);
    split('200일선 아래', X, (x) => x.pos200 < 0);
    split('50일선 20일 < −2%', X, (x) => x.s50 < -0.02);
    split('50일선 20일 < 0', X, (x) => x.s50 < 0);
    split('21EMA 10일 < −3%', X, (x) => x.e21 < -0.03);
    split('빠르게(고점에서 20일 안)', X, (x) => x.days <= 20);
    split('느리게(고점에서 60일 넘게)', X, (x) => x.days > 60);
    split('직전 1년 50% 넘게 오름', X, (x) => x.prior > 0.5);
    if (d === 12) console.log('  사례: ' + X.map((x) => `${x.day.slice(0, 7)}${x.bear ? '★' : ''}(기울기 ${P(x.s200, 1)} 200선 ${P(x.pos200, 0)} ${x.days}일)`).join(' · '));
  }
}

// 4. 숏 사인(하락 추세 시작) 찾기: 켜진 날 지수가 실제로 내렸나(연율, 세 기간 모두), 조건 하나 + 두 조건 AND
// 기간: 나스닥100 1986-2006 · 2007-2026 · 나스닥 종합 1972-1984(나스닥100이 없던 때)
const PERIODS3 = [[NDX, '1985-10-01', '2006-12-31', 'N앞'], [NDX, '2007-01-01', null, 'N뒤'], [IXIC, '1972-03-01', '1984-12-31', 'C앞']];
function pool() {
  const AN = atoms(NDX), AC = atoms(IXIC), out = [];
  for (let k = 0; k < AN.length; k++) out.push({ name: AN[k].name, fam: [AN[k].fam], N: AN[k].a, C: AC[k].a });
  for (let p = 0; p < AN.length; p++) for (let q = p + 1; q < AN.length; q++) {
    if (AN[p].fam === AN[q].fam) continue;
    out.push({ name: AN[p].name + ' & ' + AN[q].name, fam: [AN[p].fam, AN[q].fam], N: AND(AN[p].a, AN[q].a), C: AND(AC[p].a, AC[q].a) });
  }
  return out;
}
function evalCand(c, onW = 0) {
  const r = PERIODS3.map(([S, a, b]) => { const x = S === NDX ? c.N : c.C; return { st: stateRet(S, x, a, b), run: run(S, wOf(x, onW), a, b) }; });
  const flips = run(NDX, wOf(c.N, onW), null, null).flips;
  return { ...c, r, flips, worst: Math.max(...r.map((z) => z.st.on)), minDays: Math.min(...r.map((z) => z.st.onDays)) };
}
const showCand = (e) => `${e.name.padEnd(46)} ${e.r.map((z) => `${P(z.st.on).padStart(7)}(${String(Math.round(z.st.onDays * 100)).padStart(2)}%)`).join(' ')} 바뀜 ${e.flips.toFixed(1).padStart(4)}/년 | 현금 전략 ${e.r.map((z) => z.run.ratio.toFixed(2)).join(' ')}`;
if (PART === 'short' || PART === 'all') {
  console.log('\n######## 4. 숏 사인 후보: 켜진 날 지수 연 등락(켜진 날 비율) · 나스닥100 1986-2006 · 2007-2026 · 나스닥 종합 1972-1984 ########');
  const E = pool().map((c) => evalCand(c));
  const H = PERIODS3.map(([S, a, b]) => run(S, HOLD(S), a, b).ratio.toFixed(2)).join(' ');
  console.log('그냥 보유 수익÷낙폭 ' + H + ' · 지금 방어(200일선 아래 또는 기울기 −1%↓) ' + evalCand({ name: '', N: OR(atoms(NDX)[9].a, atoms(NDX)[14].a), C: OR(atoms(IXIC)[9].a, atoms(IXIC)[14].a) }).r.map((z) => `${P(z.st.on)}(${Math.round(z.st.onDays * 100)}%) ${z.run.ratio.toFixed(2)}`).join(' · '));
  const ok = E.filter((e) => e.minDays >= 0.05 && e.flips <= 4 && e.worst < 0).sort((a, b) => a.worst - b.worst);
  console.log(`\n세 기간 모두 켜진 날 내림 · 켜진 날 5% 이상 · 1년 4번 이하로 바뀜: ${ok.length}개 / ${E.length}개 (가장 덜 내린 기간 기준 순)`);
  ok.slice(0, 40).forEach((e) => console.log('  ' + showCand(e)));
  const fams = {}; for (const e of ok) for (const f of e.fam) fams[f] = (fams[f] || 0) + 1;
  console.log('  들어간 가족 수: ' + Object.entries(fams).sort((a, b) => b[1] - a[1]).map(([f, n]) => f + ' ' + n).join(' · '));
}

// 5. 셀 사인(상승 추세 끝) 찾기: 숏 사인(방어 = 현금)을 정해 두고, 셀 사인이 켜지면 비중 w(절반 또는 0). 3단계 판정 전체의 연 수익·낙폭
const W3 = (short, sell, wSell) => { const w = new Float64Array(short.length); for (let i = 0; i < w.length; i++) w[i] = short[i] ? 0 : sell[i] ? wSell : 1; return w; };
function eval3(c, sh, wSell) {
  const r = PERIODS3.map(([S, a, b]) => run(S, W3(S === NDX ? sh.N : sh.C, S === NDX ? c.N : c.C, wSell), a, b));
  const all = run(NDX, W3(sh.N, c.N, wSell), null, null);
  return { ...c, r, all, minRatio: Math.min(...r.map((z) => z.ratio)) };
}
const show3 = (e) => `${e.name.padEnd(46)} ${e.r.map((z) => `${P(z.cagr)}·${P(z.mdd, 0)} ${z.ratio.toFixed(2)}`.padEnd(20)).join(' ')} | 41년 ${P(e.all.cagr)}·${P(e.all.mdd, 0)} 바뀜 ${e.all.flips.toFixed(1)}/년 투자 ${Math.round(e.all.inv * 100)}%`;
function shortSigns() {
  const AN = atoms(NDX), AC = atoms(IXIC), g = (A, nm) => A.find((x) => x.name === nm).a;
  const mk = (name, f) => ({ name, N: f(AN), C: f(AC) });
  return [
    mk('지금 방어: 200일선 아래 또는 기울기 −1%↓', (A) => OR(g(A, '200일선 아래'), g(A, '200일선 기울기 −1%↓'))),
    mk('200일선 기울기 −1%↓만', (A) => g(A, '200일선 기울기 −1%↓')),
    mk('200일선 아래 & 기울기 −1%↓', (A) => AND(g(A, '200일선 아래'), g(A, '200일선 기울기 −1%↓'))),
    mk('200일선 아래만', (A) => g(A, '200일선 아래')),
  ];
}
if (PART === 'sell' || PART === 'all') {
  const P0 = pool(), SH = shortSigns();
  for (const sh of SH.slice(0, 2)) for (const wSell of [0.5, 0]) {
    console.log(`\n######## 5. 셀 사인 후보 · 숏 사인 = ${sh.name} · 셀 사인 켜지면 비중 ${wSell} ########`);
    console.log('기간: 나스닥100 1986-2006 · 2007-2026 · 나스닥 종합 1972-1984 (연 수익·최대 낙폭 수익÷낙폭)');
    const none = eval3({ name: '셀 사인 없음(숏 사인만)', N: new Uint8Array(NDX.n), C: new Uint8Array(IXIC.n) }, sh, wSell);
    console.log('  ' + show3(none));
    const E = P0.map((c) => eval3(c, sh, wSell)).filter((e) => e.all.flips <= none.all.flips + 4).sort((a, b) => b.minRatio - a.minRatio);
    E.slice(0, 25).forEach((e) => console.log('  ' + show3(e)));
    const cur = E.find((e) => e.name === '고점 −12%'); if (cur) console.log('  (지금) ' + show3(cur) + ` · 순위 ${E.indexOf(cur) + 1}/${E.length}`);
    for (const nm of ['고점 −8%', '고점 −10%', '고점 −15%', '고점 −20%']) { const x = E.find((e) => e.name === nm); if (x) console.log('  (참고) ' + show3(x) + ` · 순위 ${E.indexOf(x) + 1}`); }
  }
}

// 6. 사건으로 보기: 조정 구간마다 처음 켜진 날 고점에서 몇 % 빠져 있었나(늦음) · 그 뒤 바닥까지 더 빠진 % (피한 하락) · 큰 하락(20%+)을 몇 번 잡았나 · 헛신호(20% 안 간 조정에서 켜짐)
// 그리고 켜진 동안(현금) 지수 등락: 음수면 피함, 양수면 놓침
function outRuns(S, x, a, b) { const R = []; let s = null; for (let i = a; i <= b; i++) { if (x[i] && s == null) s = i; if (!x[i] && s != null) { R.push([s, i]); s = null; } } if (s != null) R.push([s, b]); return R; }
function events(S, x, from, to) {
  const a = idx(S, from), b = idx(S, to, true), E = episodes(S, from, to).filter((e) => e.end != null || e.depth <= -0.2);
  const rows = E.map((e) => { const end = e.end ?? b; let f = -1; for (let i = e.peak + 1; i <= end; i++) if (x[i] && !x[i - 1]) { f = i; break; } if (f < 0 && x[e.peak + 1]) f = e.peak + 1;
    return { e, f, lag: f >= 0 ? S.c[f] / S.c[e.peak] - 1 : null, fur: f >= 0 && f <= e.trough ? S.c[e.trough] / S.c[f] - 1 : f >= 0 ? 0 : null }; });
  const big = rows.filter((r) => r.e.depth <= -0.2), small = rows.filter((r) => r.e.depth > -0.2);
  const runs = outRuns(S, x, a, b).map(([s, t]) => S.c[t] / S.c[s] - 1);
  return { big, small, runs, bigHit: big.filter((r) => r.f >= 0), smallHit: small.filter((r) => r.f >= 0) };
}
function showEv(name, S, x, from, to) {
  const v = events(S, x, from, to), yrs = (idx(S, to, true) - idx(S, from)) / 252;
  const bh = v.bigHit, sh = v.smallHit;
  console.log(`  ${name.padEnd(40)} 큰 하락 ${bh.length}/${v.big.length} 잡음 · 켜진 때 고점 대비 중앙 ${P(med(bh.map((r) => r.lag)), 0)} · 그 뒤 더 빠짐 중앙 ${P(med(bh.map((r) => r.fur)), 0)} | 헛신호 ${sh.length}번(${(sh.length / yrs).toFixed(2)}/년, 20% 안 간 조정 ${v.small.length}개 중) | 켜진 구간 ${v.runs.length}번: 그동안 지수 중앙 ${P(med(v.runs))} · 내린 비율 ${Math.round(v.runs.filter((r) => r < 0).length / v.runs.length * 100)}% · 합(로그) ${P(Math.exp(v.runs.reduce((s, r) => s + Math.log(1 + r), 0)) - 1, 0)}`);
  return v;
}
function bigTable(S, list, from, to) {
  const E = episodes(S, from, to).filter((e) => e.depth <= -0.2);
  console.log('  큰 하락'.padEnd(26) + list.map(([nm]) => nm.slice(0, 16).padEnd(18)).join(''));
  for (const e of E) {
    const cells = list.map(([, x]) => { const end = e.end ?? S.n - 1; let f = -1; for (let i = e.peak + 1; i <= end; i++) if (x[i] && !x[i - 1]) { f = i; break; } if (f < 0 && x[e.peak + 1]) f = e.peak + 1;
      return f < 0 ? '안 켜짐' : `${S.t[f].slice(2, 7)} ${P(S.c[f] / S.c[e.peak] - 1, 0)}`; });
    console.log(`  ${S.t[e.peak].slice(0, 7)}→${S.t[e.trough].slice(0, 7)} ${P(e.depth, 0)}`.padEnd(26) + cells.map((c) => c.padEnd(18)).join(''));
  }
}
if (PART === 'events' || PART === 'all') {
  const g = (S) => { const A = atoms(S), f = (nm) => A.find((x) => x.name === nm).a; return f; };
  for (const [S, from, to] of [[NDX, null, null], [IXIC, null, '1985-12-31']]) {
    const f = g(S);
    const SELL = [['고점 −10%', f('고점 −10%')], ['고점 −12%', f('고점 −12%')], ['고점 −15%', f('고점 −15%')], ['고점 −12% & 21EMA 10일 −2%↓', AND(f('고점 −12%'), f('21EMA 10일 −2%↓'))],
      ['고점 −15% & 21EMA 10일 −2%↓', AND(f('고점 −15%'), f('21EMA 10일 −2%↓'))], ['고점 −10% & 50일선 20일 <0', AND(f('고점 −10%'), f('50일선 20일 <0'))], ['김진 60일 상승을 20일 안에', f('김진 60일 상승을 20일 안에 지움')], ['김진 120일 상승을 60일 안에', f('김진 120일 상승을 60일 안에 지움')]];
    const SHORT = [['지금 방어(아래 또는 기울기)', OR(f('200일선 아래'), f('200일선 기울기 −1%↓'))], ['200일선 아래', f('200일선 아래')], ['200일선 기울기 <0', f('200일선 기울기 <0')], ['200일선 기울기 −0.5%↓', f('200일선 기울기 −0.5%↓')],
      ['200일선 기울기 −1%↓', f('200일선 기울기 −1%↓')], ['200일선 아래 & 기울기 −1%↓', AND(f('200일선 아래'), f('200일선 기울기 −1%↓'))], ['50일선 < 200일선', f('50일선 < 200일선')], ['기울기 <0 & 21EMA 10일 −2%↓', AND(f('200일선 기울기 <0'), f('21EMA 10일 −2%↓'))]];
    console.log(`\n######## 6. 사건으로 보기 · ${S.name} ${S.t[idx(S, from)]}부터 ${S.t[idx(S, to, true)]}까지 ########`);
    console.log('셀 사인 후보:'); for (const [nm, x] of SELL) showEv(nm, S, x, from, to);
    console.log('숏 사인 후보:'); for (const [nm, x] of SHORT) showEv(nm, S, x, from, to);
    console.log('\n큰 하락마다 처음 켜진 달과 그때 고점 대비(셀 사인):'); bigTable(S, SELL.slice(0, 5), from, to);
    console.log('\n큰 하락마다(숏 사인):'); bigTable(S, SHORT.slice(0, 6), from, to);
  }
}

// 7. 판정 전체 비교: 숏 사인(현금) + 셀 사인(비중 w). 셀 사인은 "켜지는 조건"과 "꺼지는 조건"을 따로(래치): 선 근처에서 들락날락하지 않게
// 꺼짐: 같은 선 위로(래치 없음) · 고점 −h% 위로 회복 · 50일선 위 · 21EMA 위 & 21EMA 10일 상승
const latch = (on, off) => { const a = new Uint8Array(on.length); let s = 0; for (let i = 0; i < a.length; i++) { if (!s && on[i]) s = 1; else if (s && off[i]) s = 0; a[i] = s; } return a; };
const NOT = (x) => x.map((v) => (v ? 0 : 1));
function sysParts(S) {
  const A = atoms(S), f = (nm) => A.find((x) => x.name === nm).a, n = S.n;
  const ddUp = (h) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = S.dd[i] > -h / 100 ? 1 : 0; return a; };
  const above50 = NOT(f('50일선 아래')), upE21 = AND(NOT(f('21EMA 아래')), NOT(f('21EMA 10일 <0')));
  const short = { '지금 방어(200일선 아래 또는 기울기 −1%↓)': OR(f('200일선 아래'), f('200일선 기울기 −1%↓')), '200일선 기울기 −1%↓': f('200일선 기울기 −1%↓'),
    '200일선 기울기 −0.5%↓': f('200일선 기울기 −0.5%↓'), '200일선 아래 & 기울기 <0': AND(f('200일선 아래'), f('200일선 기울기 <0')) };
  const sell = { '없음': new Uint8Array(n) };
  for (const z of [10, 12, 15]) {
    const on = f(`고점 −${z}%`), onFast = AND(on, f('21EMA 10일 −2%↓'));
    sell[`고점 −${z}%`] = on;
    for (const h of [5, 8]) if (h < z) sell[`고점 −${z}% → −${h}% 위로 회복까지`] = latch(on, ddUp(h));
    sell[`고점 −${z}% → 50일선 위까지`] = latch(on, above50);
    sell[`고점 −${z}% → 21EMA 위·상승까지`] = latch(on, upE21);
    sell[`고점 −${z}% & 21EMA 급락 → −5% 위까지`] = latch(onFast, ddUp(5));
  }
  return { short, sell };
}
if (PART === 'system' || PART === 'all') {
  const PN = sysParts(NDX), PC = sysParts(IXIC), PQ = sysParts(QQQ);
  const PER5 = [[NDX, PN, '1985-10-01', '2006-12-31'], [NDX, PN, '2007-01-01', null], [IXIC, PC, '1972-03-01', '1984-12-31'], [QQQ, PQ, '2000-02-01', null], [NDX, PN, null, null]];
  console.log('\n######## 7. 판정 전체: 숏 사인(현금) + 셀 사인(비중 절반 또는 0), 연 수익·최대 낙폭 수익÷낙폭 ########');
  console.log('기간: 나스닥100 1986-2006 | 2007-2026 | 나스닥 종합 1972-1984 | QQQ 2000-2026(배당 포함) | 나스닥100 41년 · 바뀜/년 · 다음 날 종가에 사고팔면 41년');
  const hold = PER5.map(([S, , a, b]) => run(S, HOLD(S), a, b));
  console.log('그냥 보유'.padEnd(58) + hold.map((r) => f3(r).padEnd(21)).join(''));
  const res = [];
  for (const sh of Object.keys(PN.short)) for (const sl of Object.keys(PN.sell)) for (const w of (sl === '없음' ? [1] : [0.5, 0])) {
    const r = PER5.map(([S, Pp, a, b]) => run(S, W3(Pp.short[sh], Pp.sell[sl], w), a, b));
    const late = run(NDX, W3(PN.short[sh], PN.sell[sl], w), null, null, { delay: 1 });
    res.push({ sh, sl, w, r, late, min: Math.min(r[0].ratio, r[1].ratio, r[2].ratio) });
  }
  for (const sh of Object.keys(PN.short)) {
    console.log(`\n-- 숏 사인: ${sh} --`);
    res.filter((x) => x.sh === sh).sort((a, b) => b.min - a.min).forEach((x) =>
      console.log(`  ${(x.sl === '없음' ? '셀 사인 없음' : x.sl + ' · 비중 ' + x.w).padEnd(56)}${x.r.map((r) => f3(r).padEnd(21)).join('')}${x.r[4].flips.toFixed(1).padStart(4)} · ${f3(x.late)}`));
  }
  console.log('\n세 기간(1986-2006 · 2007-2026 · 1972-1984) 중 가장 나쁜 수익÷낙폭 위 15개:');
  res.sort((a, b) => b.min - a.min).slice(0, 15).forEach((x) => console.log(`  ${(x.sh.slice(0, 18) + ' + ' + (x.sl === '없음' ? '셀 없음' : x.sl + ' · ' + x.w)).padEnd(60)} ${x.min.toFixed(2)} | 41년 ${f3(x.r[4])} · QQQ ${f3(x.r[3])}`));
}

// 8. 튼튼함: 후보 몇 개를 10년씩 · 비용 0.25% · 다음 날 종가 · 나스닥 종합 전체 · QQQ, 해마다 지는 해
function sysList(S) {
  const A = atoms(S), f = (nm) => A.find((x) => x.name === nm).a, n = S.n;
  const ddUp = (h) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = S.dd[i] > -h / 100 ? 1 : 0; return a; };
  const cur = OR(f('200일선 아래'), f('200일선 기울기 −1%↓')), sl1 = f('200일선 기울기 −1%↓');
  const fast = OR(sl1, AND(f('200일선 기울기 <0'), f('21EMA 10일 −2%↓')));
  const d12 = f('고점 −12%'), d12L = latch(d12, ddUp(5)), d15 = f('고점 −15%');
  return [
    ['그냥 보유', HOLD(S)],
    ['B 지금 앱(방어 = 200일선 아래 또는 기울기 −1%↓ · 대기 −12% 절반)', W3(cur, d12, 0.5)],
    ['C 지금 앱 + 대기 래치(−12%에 켜고 −5% 안으로 오면 끔)', W3(cur, d12L, 0.5)],
    ['D 방어 = 기울기 −1%↓만 · 대기 −12% 절반', W3(sl1, d12, 0.5)],
    ['E 방어 = 기울기 −1%↓만 · 대기 래치 −12% → −5% 절반', W3(sl1, d12L, 0.5)],
    ['F E + 방어에 (기울기 <0 & 21EMA 10일 −2%↓) 더함', W3(fast, d12L, 0.5)],
    ['G 방어 = 기울기 −1%↓만 · 대기 −15% 전부 현금', W3(sl1, d15, 0)],
    ['H 방어 = 기울기 −1%↓만 · 대기 없음', W3(sl1, new Uint8Array(n), 0)],
  ];
}
if (PART === 'robust' || PART === 'all') {
  const LN = sysList(NDX), LC = sysList(IXIC), LQ = sysList(QQQ);
  const DEC = [['1986', '1995'], ['1996', '2005'], ['2006', '2015'], ['2016', '2026']];
  console.log('\n######## 8. 튼튼함: 나스닥100 10년씩 (연 수익·최대 낙폭 수익÷낙폭) ########');
  console.log(''.padEnd(62) + DEC.map(([a, b]) => `${a}-${b}`.padEnd(21)).join('') + '41년 비용 0.25%       41년 다음 날 종가');
  LN.forEach(([nm, w]) => console.log(nm.padEnd(62) + DEC.map(([a, b]) => f3(run(NDX, w, a + '-01-01', b + '-12-31')).padEnd(21)).join('') +
    f3(run(NDX, w, null, null, { cost: 0.0025 })).padEnd(21) + f3(run(NDX, w, null, null, { delay: 1 }))));
  console.log('\n나스닥 종합 1972-1984 · 1985-2026 · QQQ 2000-2026(배당 포함) · 바뀜/년(나스닥100 41년) · 투자 비율');
  LN.forEach(([nm, w], k) => { const all = run(NDX, w, null, null);
    console.log(nm.padEnd(62) + [run(IXIC, LC[k][1], '1972-03-01', '1984-12-31'), run(IXIC, LC[k][1], '1985-01-01', null), run(QQQ, LQ[k][1], '2000-02-01', null)].map((r) => f3(r).padEnd(21)).join('') + `${all.flips.toFixed(1)}/년 · ${Math.round(all.inv * 100)}%`); });
  // 해마다: B(지금 앱)보다 E가 나은 해
  const yr = (w, y) => run(NDX, w, y + '-01-01', y + '-12-31').cagr;
  const ys = []; for (let y = 1987; y <= 2025; y++) ys.push(String(y));
  const cmp = (k1, k2) => { const d = ys.map((y) => yr(LN[k1][1], y) - yr(LN[k2][1], y)); return `${d.filter((x) => x > 0.001).length}년 나음 · ${d.filter((x) => x < -0.001).length}년 못함 · 가장 못한 해 ${ys[d.indexOf(Math.min(...d))]} ${P(Math.min(...d))}p · 가장 나은 해 ${ys[d.indexOf(Math.max(...d))]} ${P(Math.max(...d))}p`; };
  console.log('\n해마다(나스닥100 1987-2025): E − B ' + cmp(4, 1) + '\n                              E − 그냥 보유 ' + cmp(4, 0) + '\n                              D − B ' + cmp(3, 1));
  console.log('해마다 연 수익: ' + ys.map((y) => `${y.slice(2)} 보유 ${P(yr(LN[0][1], y), 0)} B ${P(yr(LN[1][1], y), 0)} E ${P(yr(LN[4][1], y), 0)}`).join(' | '));
}

// 9. 절충: 200일선 아래를 방어에서 아주 빼지 않고 조건을 붙이면(1987 · 1970년대처럼 200일선 아래가 이어진 하락은 막고, 요즘의 V자 반등 휩쓸림은 줄이나)
if (PART === 'mid' || PART === 'all') {
  const mk = (S) => { const A = atoms(S), f = (nm) => A.find((x) => x.name === nm).a, n = S.n;
    const ddUp = (h) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = S.dd[i] > -h / 100 ? 1 : 0; return a; };
    const sl1 = f('200일선 기울기 −1%↓'), b200 = f('200일선 아래'), d12L = latch(f('고점 −12%'), ddUp(5));
    return [
      ['B 지금 앱', W3(OR(b200, sl1), f('고점 −12%'), 0.5)],
      ['E 기울기 −1%↓만 + 래치 대기', W3(sl1, d12L, 0.5)],
      ['200일선 아래 5일 연속 또는 기울기 + 래치', W3(OR(confirm(b200, 5), sl1), d12L, 0.5)],
      ['200일선 −3% 아래 또는 기울기 + 래치', W3(OR(f('200일선 −2% 아래').map((v, i) => (S.c[i] < S.s200[i] * 0.97 ? 1 : 0)), sl1), d12L, 0.5)],
      ['(200일선 아래 & 고점 −20%) 또는 기울기 + 래치', W3(OR(AND(b200, f('고점 −20%')), sl1), d12L, 0.5)],
      ['(200일선 아래 & 50일선 20일 −2%↓) 또는 기울기 + 래치', W3(OR(AND(b200, f('50일선 20일 −2%↓')), sl1), d12L, 0.5)],
      ['(200일선 아래 & 21EMA 10일 −2%↓) 또는 기울기 + 래치', W3(OR(AND(b200, f('21EMA 10일 −2%↓')), sl1), d12L, 0.5)],
      ['(200일선 아래 & 50일선<200일선) 또는 기울기 + 래치', W3(OR(AND(b200, f('50일선 < 200일선')), sl1), d12L, 0.5)],
    ]; };
  const LN = mk(NDX), LC = mk(IXIC), LQ = mk(QQQ);
  const DEC = [['1986', '1995'], ['1996', '2005'], ['2006', '2015'], ['2016', '2026']];
  console.log('\n######## 9. 절충: 방어의 200일선 아래에 조건을 붙이면 ########');
  console.log(''.padEnd(50) + DEC.map(([a, b]) => `${a}-${b}`.padEnd(21)).join('') + 'C 1972-1984          QQQ 2000-2026        41년 · 바뀜/년');
  LN.forEach(([nm, w], k) => { const all = run(NDX, w, null, null);
    console.log(nm.padEnd(50) + DEC.map(([a, b]) => f3(run(NDX, w, a + '-01-01', b + '-12-31')).padEnd(21)).join('') + f3(run(IXIC, LC[k][1], '1972-03-01', '1984-12-31')).padEnd(21) + f3(run(QQQ, LQ[k][1], '2000-02-01', null)).padEnd(21) + f3(all) + ' · ' + all.flips.toFixed(1)); });
}
