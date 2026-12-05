// 4단계 뒤 확인: "실제 구성에서는 종목 고르기(3층 매수 후보 + 4층 손절)가 QQQ + 1층 판정보다 낫지 않다"가 튼튼한가
// 한 번에 하나씩 바꿔 봄(기준 = 3층 매수 후보 · 앱 손절선 따라 올림 최대 250일 · 자리 10개 · 비용 왕복 0.5% · 빈 자리는 현금 이자):
//   자리 수 5 · 20 / 파는 때: 최대 500일 · 따라 올림 뺌 · 60일 −10%(예전 모의 매매) / 사는 때: 주도 산업 조건 뺌 · 돌파만 · 50일선 눌림만
//   섞기: 빈 자리를 1층 판정대로 QQQ에(대기 절반) · 기준 50% + QQQ 1층 50%(날마다 맞춤)
// 비교: QQQ 그냥 보유(배당 포함) · QQQ 1층 판정(대기 절반, 배당 · 현금 이자) · 나스닥100 동일 비중(^NDXE, 배당 없음) 보유 · 그것을 1층 판정대로
//   (우리 포트폴리오는 종목마다 같은 금액이라 시가총액 비중인 QQQ보다 동일 비중 지수가 같은 조건의 비교)
// node backtest/tests/26-12-05_system_robust.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { appExit, portfolio } = require('../lib/sim.js');
const { P, cagrMdd } = require('../lib/stats.js');
const B = require('../lib/data.js');

const M = B.market(), A0 = require('../lib/world.js').app();
const qAdj = new Map(M.adj.QQQ.map((r) => [r[0], r[1]])), ndxe = new Map(M.series['^NDXE'].map((r) => [r[0], r[3]]));
// 날짜별 현금 금리(^IRX, 빈 날은 앞 값) · 1층 판정 비중(QQQ 일봉, 그날 종가로 판정 → 다음 날 적용)
const QD = B.toD(M.series.QQQ), irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]])), RATE = new Map(), WGT = new Map();
{ let lr = 0; const cl = QD.map((r) => r.c), ma = A0.smaArr(cl, 200);
  QD.forEach((r, i) => { const v = irx.get(r.t); if (v != null) lr = v; RATE.set(r.t, lr / 100 / 252);
    if (i < 220) return; let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const stop = !(cl[i] > ma[i]) || ma[i] / ma[i - 20] - 1 <= -A0.RG_FLAT; WGT.set(r.t, stop ? 0 : cl[i] <= hi * (1 - A0.CORR_52W) ? 0.5 : 1); }); }
const ret = (m, a, b) => (m.has(a) && m.has(b) ? m.get(b) / m.get(a) - 1 : 0);
// 하루 수익 함수(a → b 날짜)
const DAY = {
  cash: (a) => RATE.get(a) || 0,
  qqq: (a, b) => ret(qAdj, a, b),
  qqqL1: (a, b) => { const w = WGT.get(a) ?? 0; return w * ret(qAdj, a, b) + (1 - w) * (RATE.get(a) || 0); },
  ndxe: (a, b) => ret(ndxe, a, b),
  ndxeL1: (a, b) => { const w = WGT.get(a) ?? 0; return w * ret(ndxe, a, b) + (1 - w) * (RATE.get(a) || 0); },
};

function fixedJ(d, i0, hold = 60, stop = 0.1) { const en = d[i0].c; for (let j = i0 + 1; j < d.length && j <= i0 + hold; j++) if (d[j].c < en * (1 - stop)) return j; return Math.min(d.length - 1, i0 + hold); }

function run(W) {
  const S = state(W), A = W.A, M50 = {}; for (const t of W.TK) M50[t] = A.smaArr(W.D[t].map((r) => r.c), 50);
  const EN = { lead: [], nolead: [] }, p50 = { lead: {}, nolead: {} };
  S.scan((x) => {
    const { d, i, t, cls } = x, c = d[i].c;
    if (x.isBO) { p50.lead[t] = false; p50.nolead[t] = false; }
    const base = x.r === 2 && x.rs != null && x.rs >= 80 && x.mkOk && x.bo && x.sinceBO <= 60 && cls.pos !== 'out';
    if (!base) return;
    const m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null, ev = { t, i, day: x.day, rs: x.rs };
    for (const k of x.lead ? ['lead', 'nolead'] : ['nolead']) {
      if (x.isBO) { if (c <= x.bo.top * 1.05) EN[k].push({ ...ev, k: 'BO' }); continue; }
      const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
      if (p50[k][t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[k][t] = true; EN[k].push({ ...ev, k: 'P50' }); }
    }
  });
  // 파는 날(j) 기억: 사는 때 묶음 × 파는 규칙
  const J = {};
  const exitJ = (k, x) => (J[k + x] = J[k + x] || EN[k].map((e) => (x === 'fixed60' ? fixedJ(W.D[e.t], e.i) : appExit(W, S, e.t, e.i, x === 'app500' ? { max: 500 } : x === 'plain' ? { trail: false } : {}).j)));
  return { W, EN, exitJ };
}

const VAR = [
  ['기준(3층 매수 후보 · 앱 손절 · 자리 10)', {}],
  ['자리 5', { slots: 5 }],
  ['자리 20', { slots: 20 }],
  ['파는 때: 최대 500일', { exit: 'app500' }],
  ['파는 때: 따라 올림 뺌', { exit: 'plain' }],
  ['파는 때: 60일 −10%', { exit: 'fixed60' }],
  ['사는 때: 주도 산업 조건 뺌', { ent: 'nolead' }],
  ['사는 때: 돌파만', { only: 'BO' }],
  ['사는 때: 50일선 눌림만', { only: 'P50' }],
  ['섞기: 빈 자리는 QQQ 1층', { sleeve: 'qqqL1' }],
  ['섞기: 주도 산업 뺌 + 빈 자리 QQQ 1층', { ent: 'nolead', sleeve: 'qqqL1' }],
  ['섞기: 기준 50% + QQQ 1층 50%', { mix: 'qqqL1' }],
];
const BENCH = [['QQQ 그냥 보유(배당 포함)', 'qqq'], ['QQQ 1층 판정(대기 절반)', 'qqqL1'], ['동일 비중 ^NDXE 그냥 보유', 'ndxe'], ['동일 비중 ^NDXE 1층 판정', 'ndxeL1']];

function window(W, from, to) { let a = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, b = W.qi1; if (to) while (b > 0 && W.Q[b].t > to) b--; return { ...W, qi0: Math.max(a, W.qi0), qi1: b }; }
function benchEq(Wp, f) { let v = 1; const eq = [[Wp.Q[Wp.qi0].t, 1]]; for (let qi = Wp.qi0 + 1; qi <= Wp.qi1; qi++) { v *= 1 + f(Wp.Q[qi - 1].t, Wp.Q[qi].t); eq.push([Wp.Q[qi].t, v]); } return eq; }
function sysEq(R, Wp, o) {
  const k = o.ent || 'lead', js = R.exitJ(k, o.exit || 'app');
  const tr = R.EN[k].map((e, n) => ({ ...e, j: js[n] })).filter((e) => e.day >= Wp.Q[Wp.qi0].t && e.day <= Wp.Q[Wp.qi1].t && (!o.only || e.k === o.only));
  const f = DAY[o.sleeve || 'cash'], pf = portfolio(Wp, tr, { slots: o.slots || 10, cashRet: (qi) => f(Wp.Q[qi - 1].t, Wp.Q[qi].t) });
  if (!o.mix) return { eq: pf.eq, inv: pf.inv, n: tr.length };
  const be = benchEq(Wp, DAY[o.mix]); let v = 1; const eq = [[pf.eq[0][0], 1]];
  for (let q = 1; q < pf.eq.length; q++) { v *= 1 + 0.5 * (pf.eq[q][1] / pf.eq[q - 1][1] - 1) + 0.5 * (be[q][1] / be[q - 1][1] - 1); eq.push([pf.eq[q][0], v]); }
  return { eq, inv: null, n: tr.length };
}

const t0 = Date.now();
const RO = run(world('old')), RN = run(world('new'));
const PER = [
  ['전체 07-26', RN, null, null], ['07-2018', RN, null, '2018-12-31'], ['2019-26', RN, '2019-01-01', null], ['같은 5년', RN, '2021-12-21', '2026-11-13'], ['old 5년', RO, null, null],
];
const f = (s) => `${P(s.cagr)}·${P(s.mdd)}`.padEnd(15);
console.log('연 수익·최대 낙폭 (실제 구성 = new, 마지막 칸만 지금 100종목 old)');
console.log(''.padEnd(34) + PER.map(([n]) => n.padEnd(15)).join(' '));
const KEEP = {};
for (const [name, o] of VAR) {
  const cells = PER.map(([pn, R, a, b]) => { const r = sysEq(R, window(R.W, a, b), o); if (pn === '전체 07-26') KEEP[name] = r.eq; return f(cagrMdd(r.eq)); });
  console.log(name.padEnd(34) + cells.join(' '));
}
console.log('-- 비교');
for (const [name, k] of BENCH) {
  const cells = PER.map(([pn, R, a, b]) => { const eq = benchEq(window(R.W, a, b), DAY[k]); if (pn === '전체 07-26') KEEP[name] = eq; return f(cagrMdd(eq)); });
  console.log(name.padEnd(34) + cells.join(' '));
}
// 수익 ÷ 낙폭(전체)
console.log('\n== 전체 07-26: 연 수익 ÷ |최대 낙폭| ==');
console.log(Object.entries(KEEP).map(([n, eq]) => { const s = cagrMdd(eq); return [n, s.cagr / -s.mdd]; }).sort((a, b) => b[1] - a[1]).map(([n, r]) => `${n} ${r.toFixed(2)}`).join(' · '));
// 해마다(전체)
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };
const SHOW = ['기준(3층 매수 후보 · 앱 손절 · 자리 10)', '섞기: 빈 자리는 QQQ 1층', '섞기: 기준 50% + QQQ 1층 50%', 'QQQ 그냥 보유(배당 포함)', 'QQQ 1층 판정(대기 절반)', '동일 비중 ^NDXE 그냥 보유'];
const YS = SHOW.map((n) => yearly(KEEP[n]));
console.log('\n== 해마다(실제 구성) ==\n해   ' + ['기준', '빈 자리 QQQ1층', '50:50', 'QQQ 보유', 'QQQ 1층', 'NDXE 보유'].map((s) => s.padStart(14)).join(''));
for (const y of YS[0].keys()) console.log(y + ' ' + YS.map((m) => P(m.get(y)).padStart(14)).join(''));
const beat = (a, b) => [...YS[a].keys()].filter((y) => YS[a].get(y) > YS[b].get(y)).length;
console.log(`기준이 QQQ 1층보다 나은 해 ${beat(0, 4)}/${YS[0].size} · 빈 자리 QQQ 1층이 QQQ 1층보다 나은 해 ${beat(1, 4)}/${YS[0].size} · 기준이 NDXE 보유보다 나은 해 ${beat(0, 5)}/${YS[0].size}`);
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
