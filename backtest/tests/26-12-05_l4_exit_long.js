// 4층 파는 규칙 다시 보기(26-12-05, 앞 시험 26-12-05_ma200_cycle.js에서 이어짐): "지금 손절선(따라 올림)이 긴 추세를 충분히 들고 가나"
// 사는 때는 그대로 = 3층 매수 후보(2단계 · RS 80+ · 주도 산업 · 공격·대기, 돌파 매수 범위 + 돌파 뒤 60일 안 50일선 눌림 첫날, 26-12-05_system_robust.js와 같음)
// 파는 규칙:
//   app250  지금 앱: 처음 손절(구조 손절선 또는 −10% 중 가까운 것) → +2R 닿으면 본전 → 매수 뒤 구조 손절선 따라 올림, 최대 250일(지금까지 시험)
//   appInf  지금 앱, 기한 없음
//   x200    종가 200일선 아래(사용자 제안)
//   x200t   200일선 아래 또는 −10%
//   x200s   200일선 아래 또는 앱 처음 손절선
//   x200b   200일선 아래 또는 앱 처음 손절선(+2R 닿으면 본전으로 올림, 따라 올림은 안 함)
//   x200bm  x200b + 1층 판정이 방어가 되면 팖
//   (포트폴리오만) 반반: 지금 앱 50% + x200b 50%를 날마다 섞음(한 종목을 반씩 다른 규칙으로 파는 것의 근사)
// 결과: 한 건씩(평균 · 중앙 · 이김 · 큰 승자 · 진 거래 평균 · 아래 10%) · 자리 10개 포트폴리오(빈 자리 현금 이자 또는 1층 판정대로 QQQ) · 해마다
// 같이 봄: 주도 산업 조건의 값이 파는 규칙에 따라 달라지나(주도 산업 밖 RS 80+ 진입과 비교)
// node backtest/tests/26-12-05_l4_exit_long.js   (몇 분)
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { appExit, portfolio } = require('../lib/sim.js');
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

const RULES = { app250: '지금 앱(따라 올림 · 최대 250일)', appInf: '지금 앱 · 기한 없음', x200: '200일선 아래', x200t: '200일선 아래 또는 −10%', x200s: '200일선 아래 또는 앱 처음 손절', x200b: '200일선 · 처음 손절 · +2R 본전', x200bm: '위 + 1층 방어면 팖' };

function run(W) {
  const S = state(W), A = W.A, M50 = {}, M200 = {};
  for (const t of W.TK) { const cl = W.D[t].map((r) => r.c); M50[t] = A.smaArr(cl, 50); M200[t] = A.smaArr(cl, 200); }
  const EN = { lead: [], out: [] }, p50 = { lead: {}, out: {} };
  S.scan((x) => {
    const { d, i, t, cls } = x, c = d[i].c;
    if (x.isBO) { p50.lead[t] = false; p50.out[t] = false; }
    if (!(x.r === 2 && x.rs != null && x.rs >= 80 && x.mkOk && x.bo && x.sinceBO <= 60 && cls.pos !== 'out')) return;
    const k = x.lead ? 'lead' : 'out', m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null, ev = { t, i, day: x.day, yr: x.yr, rs: x.rs };
    if (x.isBO) { if (c <= x.bo.top * 1.05) EN[k].push({ ...ev, k: 'BO' }); return; }
    const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
    if (p50[k][t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[k][t] = true; EN[k].push({ ...ev, k: 'P50' }); }
  });
  const last = W.Q[W.Q.length - 1].t;
  function exitBy(t, i0, rule) {
    const d = W.D[t], en = d[i0].c, m200 = M200[t];
    let s0 = en * 0.9; const hs0 = S.info(t, i0).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
    const R = en - s0; let mx = en;
    for (let j = i0 + 1; j < d.length; j++) {
      const c = d[j].c; mx = Math.max(mx, c);
      const below = m200[j] != null && c < m200[j];
      let hit = below;
      if (rule === 'x200t') hit = hit || c < en * 0.9;
      if (rule === 'x200s') hit = hit || c < s0;
      if (rule === 'x200b' || rule === 'x200bm') hit = hit || c < (mx >= en + 2 * R ? Math.max(s0, en) : s0);
      if (rule === 'x200bm') hit = hit || S.MK[W.qIdx[d[j].t]] === 'stop';
      if (hit) return { ret: c / en - 1, j, days: j - i0, open: 0 };
    }
    const j = d.length - 1; return { ret: d[j].c / en - 1, j, days: j - i0, open: d[j].t === last ? 1 : 0 };
  }
  const EX = {};
  for (const k of ['lead', 'out']) {
    EX[k] = {};
    for (const r of Object.keys(RULES)) EX[k][r] = EN[k].map((e) => (r === 'app250' ? appExit(W, S, e.t, e.i) : r === 'appInf' ? appExit(W, S, e.t, e.i, { max: 100000 }) : exitBy(e.t, e.i, r)));
  }
  return { W, EN, EX };
}

const t0 = Date.now();
const RN = run(world('new')), RO = run(world('old'));
function tradeLine(name, xs) {
  const r = xs.map((x) => x.ret), s = sum(r), big = (v) => Math.round(r.filter((x) => x >= v).length / r.length * 100);
  return `${name.padEnd(30)} ${String(s.n).padStart(4)}건 평균 ${P(s.mean)} 중앙 ${P(s.med)} 이김 ${Math.round(s.win * 100)}% 큰10뺌 ${P(s.trim)} | 진 거래 평균 ${P(s.loss)} · 아래 10% ${P(pct(r, 0.1))} | +50% ${big(0.5)}% · +100% ${big(1)}% | 보유 중앙 ${med(xs.map((x) => x.days))}일 · 안 팔림 ${xs.filter((x) => x.open).length}`;
}
for (const [nm, R] of [['실제 구성 2007-2026', RN], ['지금 100종목 21-12부터(참고, 부풀려짐)', RO]]) {
  console.log(`\n== 한 건씩 · ${nm} · 3층 매수 후보 ==`);
  for (const [r, rn] of Object.entries(RULES)) console.log(tradeLine(rn, R.EX.lead[r]));
}
console.log('\n== 주도 산업 조건의 값(실제 구성): 같은 2단계 · RS 80+ · 공격·대기 진입, 주도 산업 안 − 밖 평균 · 중앙 ==');
for (const [r, rn] of Object.entries(RULES)) {
  const a = RN.EX.lead[r].map((x) => x.ret), b = RN.EX.out[r].map((x) => x.ret);
  console.log(`${rn.padEnd(30)} 안 ${P(mean(a))}(${a.length}) 밖 ${P(mean(b))}(${b.length}) · 차이 평균 ${P(mean(a) - mean(b))} · 중앙 ${P(med(a) - med(b))}`);
}

// 포트폴리오
function window(W, from, to) { let a = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, b = W.qi1; if (to) while (b > 0 && W.Q[b].t > to) b--; return { ...W, qi0: Math.max(a, W.qi0), qi1: b }; }
function pfEq(R, k, r, Wp, sleeve) {
  const tr = R.EN[k].map((e, n) => ({ ...e, j: R.EX[k][r][n].j })).filter((e) => e.day >= Wp.Q[Wp.qi0].t && e.day <= Wp.Q[Wp.qi1].t);
  const f = SLEEVE[sleeve]; return portfolio(Wp, tr, { cashRet: (qi) => f(Wp.Q[qi - 1].t, Wp.Q[qi].t) });
}
function benchEq(Wp, f) { let v = 1; const eq = [[Wp.Q[Wp.qi0].t, 1]]; for (let qi = Wp.qi0 + 1; qi <= Wp.qi1; qi++) { v *= 1 + f(Wp.Q[qi - 1].t, Wp.Q[qi].t); eq.push([Wp.Q[qi].t, v]); } return eq; }
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };
const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
const f = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
for (const sleeve of ['cash', 'qqqL1']) {
  console.log(`\n== 자리 10개 포트폴리오(실제 구성, 비용 왕복 0.5%) · 빈 자리: ${sleeve === 'cash' ? '현금 이자' : '1층 판정대로 QQQ'} · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
  console.log(''.padEnd(32) + PER.map(([n]) => n.padEnd(24)).join('') + '투자 비율 · 해마다 지금 앱보다 나은 해');
  const base = yearly(pfEq(RN, 'lead', 'app250', RN.W, sleeve).eq);
  for (const [r, rn] of Object.entries(RULES)) {
    let inv = null, ys = null;
    const cells = PER.map(([pn, a, b]) => { const p = pfEq(RN, 'lead', r, window(RN.W, a, b), sleeve); if (pn === '전체 07-26') { inv = p.inv; ys = yearly(p.eq); } return f(cagrMdd(p.eq)); });
    const beat = r === 'app250' ? '' : `${[...ys.keys()].filter((y) => ys.get(y) > base.get(y)).length}/${ys.size}`;
    console.log(rn.padEnd(32) + cells.join('') + `${Math.round(inv * 100)}% · ${beat}`);
  }
}
const dd = (eq) => { let pk = eq[0][1], pd = eq[0][0], best = { m: 0 }; for (const [d, v] of eq) { if (v > pk) { pk = v; pd = d; } const m = v / pk - 1; if (m < best.m) best = { m, a: pd, b: d }; } return best; };
console.log('\n== 최대 낙폭이 생긴 때(현금 이자, 전체) · 두 번째로 큰 낙폭(첫째와 겹치지 않는 때) ==');
for (const [r, rn] of Object.entries(RULES)) {
  const eq = pfEq(RN, 'lead', r, RN.W, 'cash').eq, a = dd(eq), rest = [eq.filter(([d]) => d < a.a), eq.filter(([d]) => d > a.b)].filter((x) => x.length > 1).map(dd).sort((x, y) => x.m - y.m)[0];
  console.log(`${rn.padEnd(32)} ${P(a.m)} (${a.a} → ${a.b}) · 둘째 ${rest ? `${P(rest.m)} (${rest.a} → ${rest.b})` : '-'}`);
}
console.log('\n== 반반 섞기(지금 앱 50% + 200일선 · 처음 손절 · +2R 본전 50%, 날마다 맞춤) ==');
for (const sleeve of ['cash', 'qqqL1']) {
  const cells = PER.map(([, a, b]) => { const Wp = window(RN.W, a, b), x = pfEq(RN, 'lead', 'app250', Wp, sleeve).eq, y = pfEq(RN, 'lead', 'x200b', Wp, sleeve).eq; let v = 1; const eq = [[x[0][0], 1]];
    for (let q = 1; q < x.length; q++) { v *= 1 + 0.5 * (x[q][1] / x[q - 1][1] - 1) + 0.5 * (y[q][1] / y[q - 1][1] - 1); eq.push([x[q][0], v]); } return f(cagrMdd(eq)); });
  console.log(`반반 · 빈 자리 ${sleeve === 'cash' ? '현금 이자' : '1층 QQQ'}`.padEnd(32) + cells.join(''));
}
console.log('-- 비교');
for (const [nm, fn] of [['QQQ 그냥 보유(배당 포함)', (a, b) => ret(a, b)], ['QQQ 1층 판정대로', SLEEVE.qqqL1]])
  console.log(nm.padEnd(32) + PER.map(([, a, b]) => f(cagrMdd(benchEq(window(RN.W, a, b), fn)))).join(''));
// 해마다 표(현금 이자): 지금 앱 · 200일선 · 200일선 + 처음 손절 · QQQ 1층
{ const cols = [['지금 앱', 'app250'], ['200일선', 'x200'], ['200+처음 손절', 'x200s'], ['200+본전', 'x200b']];
  const YS = cols.map(([, r]) => yearly(pfEq(RN, 'lead', r, RN.W, 'cash').eq)); YS.push(yearly(benchEq(RN.W, SLEEVE.qqqL1)));
  console.log('\n== 해마다(현금 이자) ==\n해   ' + [...cols.map((c) => c[0]), 'QQQ 1층'].map((s) => s.padStart(14)).join(''));
  for (const y of YS[0].keys()) console.log(y + ' ' + YS.map((m) => P(m.get(y)).padStart(14)).join('')); }
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
