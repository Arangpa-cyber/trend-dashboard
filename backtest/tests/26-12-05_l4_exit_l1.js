// 4층 파는 규칙: 종목에도 1층과 같은 세 조건을 쓰면(26-12-05, 앞 시험 26-12-05_l4_exit_long.js에서 이어짐)
// 질문: "QQQ도 종목도 1층과 같은 규칙으로 사고팔면 다른 전략보다 수익÷낙폭이 좋은가"
// 사는 때는 그대로 = 3층 매수 후보(2단계 · RS 80+ · 주도 산업 · 공격·대기, 돌파 매수 범위 + 돌파 뒤 60일 안 50일선 눌림 첫날)
// 종목용 1층(날마다 그 종목 종가로, QQQ 1층과 같은 식):
//   방어 = 종가 200일선 아래 또는 200일선 20일 변화 −1% 넘게 하락 → 모두 팖(거래 끝)
//   대기 = 52주 최고 종가에서 X% 넘게 빠짐 → 절반만 들고 있음, 선 위로 돌아오면 다시 다 채움(QQQ 1층처럼 오감)
//   공격 = 그 밖 → 다 들고 있음
//   X: 12%(QQQ와 같음) · 15 · 20 · 25 · 30% · 변동 맞춤(12% × 그 종목 1년 하루 변동 ÷ QQQ 1년 하루 변동, 12%에서 40% 사이)
// 비교: 같은 X에서 '절반' 대신 '모두 팖'(흔한 고점 대비 따라 올리는 손절) · 200일선만 · 200일선 + 기울기 ·
//       지금 앱(따라 올림) · 200일선 · 처음 손절 · +2R 본전(앞 시험에서 수익 가장 높음) · 종목용 1층 + 처음 손절
// 포트폴리오: 자리 10개, 한 자리 = 그때 자산의 10%, 절반 들 때 나머지 절반은 그 자리에 현금으로 둠(다른 종목을 안 삼, 1층 대기와 같음),
//   비중을 바꿀 때마다 비용(바꾼 금액의 0.25%), 빈 자리와 자리 안 현금은 현금 이자 또는 1층 판정대로 QQQ
// node backtest/tests/26-12-05_l4_exit_l1.js   (몇 분)
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { appExit } = require('../lib/sim.js');
const { sum, mean, med, pct, P, cagrMdd } = require('../lib/stats.js');
const B = require('../lib/data.js');

const M = B.market(), A0 = require('../lib/world.js').app();
const qAdj = new Map(M.adj.QQQ.map((r) => [r[0], r[1]]));
const QD = B.toD(M.series.QQQ), irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]])), RATE = new Map(), WGT = new Map();
{ let lr = 0; const cl = QD.map((r) => r.c), ma = A0.smaArr(cl, 200);
  QD.forEach((r, i) => { const v = irx.get(r.t); if (v != null) lr = v; RATE.set(r.t, lr / 100 / 252);
    if (i < 220) return; let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const stop = !(cl[i] > ma[i]) || ma[i] / ma[i - 20] - 1 <= -A0.RG_FLAT; WGT.set(r.t, stop ? 0 : cl[i] <= hi * (1 - A0.CORR_52W) ? 0.5 : 1); }); }
const ret = (a, b) => (qAdj.has(a) && qAdj.has(b) ? qAdj.get(b) / qAdj.get(a) - 1 : 0);
const SLEEVE = { cash: (a) => RATE.get(a) || 0, qqqL1: (a, b) => { const w = WGT.get(a) ?? 0; return w * ret(a, b) + (1 - w) * (RATE.get(a) || 0); } };

// 규칙: slope = 200일선 기울기 방어 · X = 52주 고점 대비 % (v = 변동 맞춤) · mode half(절반) / all(모두 팖) · s0 = 앱 처음 손절 · be = +2R 본전
const RULES = {
  app250: { name: '지금 앱(따라 올림)', app: true },
  x200: { name: '200일선 아래만' },
  x200b: { name: '200일선 · 처음 손절 · 본전', s0: true, be: true },
  L1n: { name: '200일선 + 기울기(대기 없음)', slope: true },
  L1h12: { name: '종목 1층 · 고점 −12% 절반', slope: true, X: 0.12, mode: 'half' },
  L1h15: { name: '종목 1층 · −15% 절반', slope: true, X: 0.15, mode: 'half' },
  L1h20: { name: '종목 1층 · −20% 절반', slope: true, X: 0.20, mode: 'half' },
  L1h25: { name: '종목 1층 · −25% 절반', slope: true, X: 0.25, mode: 'half' },
  L1h30: { name: '종목 1층 · −30% 절반', slope: true, X: 0.30, mode: 'half' },
  L1hv: { name: '종목 1층 · 변동 맞춤 절반', slope: true, X: 'v', mode: 'half' },
  L1a12: { name: '200·기울기 · −12% 모두 팖', slope: true, X: 0.12, mode: 'all' },
  L1a15: { name: '200·기울기 · −15% 모두 팖', slope: true, X: 0.15, mode: 'all' },
  L1a20: { name: '200·기울기 · −20% 모두 팖', slope: true, X: 0.20, mode: 'all' },
  L1a25: { name: '200·기울기 · −25% 모두 팖', slope: true, X: 0.25, mode: 'all' },
  L1av: { name: '200·기울기 · 변동 맞춤 모두 팖', slope: true, X: 'v', mode: 'all' },
  L1h20s: { name: '종목 1층 −20% 절반 + 처음 손절', slope: true, X: 0.20, mode: 'half', s0: true },
};

// 1년 하루 변동(로그 수익 표준편차)
function vol(cl, i) { const r = []; for (let k = Math.max(1, i - 251); k <= i; k++) r.push(Math.log(cl[k] / cl[k - 1])); const m = mean(r); return Math.sqrt(mean(r.map((x) => (x - m) ** 2))); }
const QCL = QD.map((r) => r.c), QIX = {}; QD.forEach((r, i) => (QIX[r.t] = i));

function run(W) {
  const S = state(W), A = W.A, M50 = {}, M200 = {}, HI = {};
  for (const t of W.TK) {
    const cl = W.D[t].map((r) => r.c); M50[t] = A.smaArr(cl, 50); M200[t] = A.smaArr(cl, 200);
    const hi = new Array(cl.length), dq = []; // 252일 최고 종가(그날 포함), 단조 덱
    for (let k = 0; k < cl.length; k++) { while (dq.length && cl[dq[dq.length - 1]] <= cl[k]) dq.pop(); dq.push(k); if (dq[0] <= k - 252) dq.shift(); hi[k] = cl[dq[0]]; }
    HI[t] = hi;
  }
  const EN = [], p50 = {};
  S.scan((x) => {
    const { d, i, t, cls } = x, c = d[i].c;
    if (x.isBO) p50[t] = false;
    if (!(x.r === 2 && x.rs != null && x.rs >= 80 && x.lead && x.mkOk && x.bo && x.sinceBO <= 60 && cls.pos !== 'out')) return;
    const m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null, ev = { t, i, day: x.day, yr: x.yr, rs: x.rs };
    if (x.isBO) { if (c <= x.bo.top * 1.05) EN.push({ ...ev, k: 'BO' }); return; }
    const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
    if (p50[t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[t] = true; EN.push({ ...ev, k: 'P50' }); }
  });
  const last = W.Q[W.Q.length - 1].t;

  // 한 거래의 날마다 비중 w[k](k = i0..j, 그날 종가에 정한 비중 = 다음 날까지 들고 있는 몫), j = 다 판 날
  function path(t, i0, ru) {
    const d = W.D[t], cl = d.map((r) => r.c), m200 = M200[t], hi = HI[t], en = cl[i0];
    let s0 = en * 0.9; if (ru.s0) { const hs0 = S.info(t, i0).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9); }
    const R = en - s0;
    let X = ru.X; if (X === 'v') { const qi = QIX[d[i0].t]; X = qi == null ? 0.12 : Math.min(0.40, Math.max(0.12, 0.12 * vol(cl, i0) / vol(QCL, qi))); }
    const wt = (k, mx) => {
      const c = cl[k];
      if (m200[k] != null && !(c > m200[k])) return 0;
      if (ru.slope && k >= 20 && m200[k - 20] != null && m200[k] / m200[k - 20] - 1 <= -A.RG_FLAT) return 0;
      if (ru.s0 && c < (ru.be && mx >= en + 2 * R ? Math.max(s0, en) : s0)) return 0;
      if (X && c <= hi[k] * (1 - X)) return ru.mode === 'all' ? 0 : 0.5;
      return 1;
    };
    const w0 = X && ru.mode === 'half' && cl[i0] <= hi[i0] * (1 - X) ? 0.5 : 1; // 사는 날 이미 고점 −X% 아래면 절반으로 삼(눌림 진입)
    const w = [w0]; let mx = en;
    for (let k = i0 + 1; k < d.length; k++) { mx = Math.max(mx, cl[k]); const v = wt(k, mx); w.push(v); if (v === 0) return { j: k, w, X, open: 0 }; }
    return { j: d.length - 1, w, X, open: d[d.length - 1].t === last ? 1 : 0 };
  }
  // 거래 수익(이자·비용 없음): 비중을 바꿀 때만 다시 맞춤, 그 사이 주식 몫은 값대로 움직임
  function tradeRet(t, i0, p) {
    const cl = W.D[t].map((r) => r.c); let sh = p.w[0] / cl[i0], sc = 1 - p.w[0], wsum = 0, mx = 1;
    for (let k = i0 + 1; k <= p.j; k++) {
      const V = sh * cl[k] + sc; mx = Math.max(mx, V); const w = p.w[k - i0]; wsum += p.w[k - i0 - 1];
      if (w !== p.w[k - i0 - 1]) { sh = (w * V) / cl[k]; sc = V - w * V; }
    }
    const V = sh * cl[p.j] + sc; return { ret: V - 1, days: p.j - i0, open: p.open, j: p.j, avgW: p.j > i0 ? wsum / (p.j - i0) : 1, peak: mx - 1 };
  }
  const EX = {}, PA = {};
  for (const [r, ru] of Object.entries(RULES)) {
    PA[r] = EN.map((e) => { if (ru.app) { const a = appExit(W, S, e.t, e.i, { max: 250 }); return { j: a.j, w: new Array(a.j - e.i + 1).fill(1).map((v, k) => (k === a.j - e.i ? 0 : 1)), open: a.open }; } return path(e.t, e.i, ru); });
    EX[r] = EN.map((e, n) => tradeRet(e.t, e.i, PA[r][n]));
  }
  return { W, EN, EX, PA };
}

// 비중이 바뀌는 자리 포트폴리오(sim.portfolio와 같은 줄 세우기·자리 크기, w가 늘 1이면 같은 값)
function pfW(Wp, R, r, sleeveF, { slots = 10, cost = 0.005 } = {}) {
  const fee = cost / 2, d0 = Wp.Q[Wp.qi0].t, d1 = Wp.Q[Wp.qi1].t;
  const T = R.EN.map((e, n) => ({ ...e, p: R.PA[r][n] })).filter((e) => e.day >= d0 && e.day <= d1).sort((a, b) => a.day.localeCompare(b.day) || (b.rs || 0) - (a.rs || 0));
  let cash = 1, held = [], eq = [], inv = 0, ti = 0, nCh = 0;
  for (let qi = Wp.qi0; qi <= Wp.qi1; qi++) {
    const day = Wp.Q[qi].t, cr = qi > Wp.qi0 ? sleeveF(Wp.Q[qi - 1].t, day) || 0 : 0;
    cash *= 1 + cr;
    held = held.filter((h) => {
      h.sc *= 1 + cr;
      const i = Wp.idx[h.t][day]; if (i == null) return true;
      const c = Wp.D[h.t][i].c; h.last = c;
      if (i >= h.p.j) { cash += h.sh * c * (1 - fee) + h.sc; return false; }
      const w = h.p.w[i - h.i0], wp = h.w;
      if (w !== wp) { const V = h.sh * c + h.sc, diff = w * V - h.sh * c; // diff < 0 팖, > 0 삼
        if (diff < 0) { h.sc += -diff * (1 - fee); h.sh += diff / c; } else { h.sh += (diff * (1 - fee)) / c; h.sc -= diff; }
        h.w = w; nCh++; }
      return true;
    });
    let val = cash + held.reduce((s, h) => s + h.sh * h.last + h.sc, 0);
    while (ti < T.length && T[ti].day < day) ti++;
    while (ti < T.length && T[ti].day === day) {
      const e = T[ti++];
      if (held.length >= slots || held.some((h) => h.t === e.t)) continue;
      const amt = Math.min(cash, val / slots); if (amt <= 0) continue;
      const i0 = Wp.idx[e.t][day], c = Wp.D[e.t][i0].c, w0 = e.p.w[0];
      cash -= amt; held.push({ t: e.t, i0, p: e.p, w: w0, sh: (amt * w0 * (1 - fee)) / c, sc: amt * (1 - w0), last: c });
    }
    val = cash + held.reduce((s, h) => s + h.sh * h.last + h.sc, 0);
    eq.push([day, val]); inv += held.reduce((s, h) => s + h.sh * h.last, 0) / val;
  }
  return { eq, inv: inv / eq.length, nCh };
}

const t0 = Date.now();
const RN = run(world('new')), RO = run(world('old'));
function tradeLine(name, xs) {
  const r = xs.map((x) => x.ret), s = sum(r), big = (v) => Math.round(r.filter((x) => x >= v).length / r.length * 100);
  return `${name.padEnd(28)} ${String(s.n).padStart(4)}건 평균 ${P(s.mean)} 중앙 ${P(s.med)} 이김 ${Math.round(s.win * 100)}% | 진 거래 ${P(s.loss)} · 아래 10% ${P(pct(r, 0.1))} | +100% ${big(1)}% | 보유 중앙 ${med(xs.map((x) => x.days))}일 · 든 비중 ${Math.round(mean(xs.map((x) => x.avgW)) * 100)}% | 고점에서 돌려준 몫 중앙 ${P(med(xs.map((x) => (1 + x.ret) / (1 + x.peak) - 1)))}`;
}
for (const [nm, R] of [['실제 구성 2007-2026', RN], ['지금 100종목 21-12부터(참고, 부풀려짐)', RO]]) {
  console.log(`\n== 한 건씩 · ${nm} · 3층 매수 후보 · 이자·비용 없음 ==`);
  for (const [r, ru] of Object.entries(RULES)) console.log(tradeLine(ru.name, R.EX[r]));
}
{ const xs = RN.PA.L1hv.map((p) => p.X); console.log(`변동 맞춤 X: 중앙 ${P(med(xs))} · 아래 10% ${P(pct(xs, 0.1))} · 위 10% ${P(pct(xs, 0.9))}`); }

function window(W, from, to) { let a = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, b = W.qi1; if (to) while (b > 0 && W.Q[b].t > to) b--; return { ...W, qi0: Math.max(a, W.qi0), qi1: b }; }
function benchEq(Wp, f) { let v = 1; const eq = [[Wp.Q[Wp.qi0].t, 1]]; for (let qi = Wp.qi0 + 1; qi <= Wp.qi1; qi++) { v *= 1 + f(Wp.Q[qi - 1].t, Wp.Q[qi].t); eq.push([Wp.Q[qi].t, v]); } return eq; }
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };
const dd = (eq) => { let pk = eq[0][1], pd = eq[0][0], best = { m: 0 }; for (const [d, v] of eq) { if (v > pk) { pk = v; pd = d; } const m = v / pk - 1; if (m < best.m) best = { m, a: pd, b: d }; } return best; };
const dd2 = (eq) => { const a = dd(eq), rest = [eq.filter(([d]) => d < a.a), eq.filter(([d]) => d > a.b)].filter((x) => x.length > 1).map(dd).sort((x, y) => x.m - y.m)[0]; return [a, rest]; };
const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
const f = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
for (const sleeve of ['cash', 'qqqL1']) {
  console.log(`\n== 자리 10개(실제 구성, 비용 0.25% × 사고판 금액) · 빈 자리·자리 안 현금: ${sleeve === 'cash' ? '현금 이자' : '1층 판정대로 QQQ'} · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
  console.log(''.padEnd(30) + PER.map(([n]) => n.padEnd(24)).join('') + '투자 · 나은 해(지금 앱보다) · 비중 바꿈/년 · 이번 하락 빼고 가장 큰 낙폭');
  const base = yearly(pfW(RN.W, RN, 'app250', SLEEVE[sleeve]).eq);
  for (const [r, ru] of Object.entries(RULES)) {
    let inv = null, ys = null, nCh = 0, eqAll = null;
    const cells = PER.map(([pn, a, b]) => { const p = pfW(window(RN.W, a, b), RN, r, SLEEVE[sleeve]); if (pn === '전체 07-26') { inv = p.inv; ys = yearly(p.eq); nCh = p.nCh; eqAll = p.eq; } return f(cagrMdd(p.eq)); });
    const beat = r === 'app250' ? '  -  ' : `${[...ys.keys()].filter((y) => ys.get(y) > base.get(y)).length}/${ys.size}`;
    const [a, b] = dd2(eqAll), second = a.a >= '2026-01-01' ? b : a;
    console.log(ru.name.padEnd(30) + cells.join('') + `${Math.round(inv * 100)}% · ${beat} · ${(nCh / (eqAll.length / 252)).toFixed(1)} · ${second ? `${P(second.m)} (${second.a.slice(0, 7)} → ${second.b.slice(0, 7)})` : '-'}${a.a >= '2026-01-01' ? '' : ' [최대가 이번 아님]'}`);
  }
}
console.log('-- 비교');
for (const [nm, fn] of [['QQQ 그냥 보유(배당 포함)', (a, b) => ret(a, b)], ['QQQ 1층 판정대로', SLEEVE.qqqL1]]) {
  const eq = benchEq(RN.W, fn), [a, b] = dd2(eq), second = a.a >= '2026-01-01' ? b : a;
  console.log(nm.padEnd(30) + PER.map(([, x, y]) => f(cagrMdd(benchEq(window(RN.W, x, y), fn)))).join('') + `       · 최대 낙폭 때 ${a.a.slice(0, 7)} → ${a.b.slice(0, 7)} · 이번 빼고 ${second ? P(second.m) : '-'}`);
}
{ console.log('\n== 지금 100종목 21-12부터(참고, 부풀려짐) · 현금 이자 ==');
  for (const [r, ru] of Object.entries(RULES)) console.log(ru.name.padEnd(30) + f(cagrMdd(pfW(RO.W, RO, r, SLEEVE.cash).eq))); }
console.log('\n== 이번 하락(2026 안 고점 → 그 뒤 가장 낮은 때, 현금 이자) · 큰 승자(고점 +50% 넘은 거래)가 고점에서 돌려준 몫 ==');
for (const [r, ru] of Object.entries(RULES)) {
  const a = dd(pfW(RN.W, RN, r, SLEEVE.cash).eq.filter(([d]) => d >= '2026-01-01'));
  const big = RN.EX[r].filter((x) => x.peak >= 0.5), g = big.map((x) => (1 + x.ret) / (1 + x.peak) - 1);
  console.log(`${ru.name.padEnd(30)} 이번 ${P(a.m)} (${a.a} → ${a.b}) · 큰 승자 ${big.length}건 돌려준 몫 중앙 ${P(med(g))} · 남긴 수익 중앙 ${P(med(big.map((x) => x.ret)))}`);
}
{ const cols = [['지금 앱', 'app250'], ['200·본전', 'x200b'], ['1층 −12%', 'L1h12'], ['1층 −20%', 'L1h20'], ['−15% 모두', 'L1a15'], ['−20% 모두', 'L1a20'], ['−25% 모두', 'L1a25']];
  const YS = cols.map(([, r]) => yearly(pfW(RN.W, RN, r, SLEEVE.cash).eq)); YS.push(yearly(benchEq(RN.W, SLEEVE.qqqL1)));
  console.log('\n== 해마다(현금 이자) ==\n해   ' + [...cols.map((c) => c[0]), 'QQQ 1층'].map((s) => s.padStart(12)).join(''));
  for (const y of YS[0].keys()) console.log(y + ' ' + YS.map((m) => P(m.get(y)).padStart(12)).join('')); }
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
