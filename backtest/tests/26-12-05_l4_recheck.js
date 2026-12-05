// 4단계: 4층 파는 규칙을 새 데이터(그날 실제 나스닥100 구성, 2007-02부터)로 다시 확인
// 11-19·20 결론(지금 100종목 5년): 손절선 따라 올림 거래당 +8.9% · 뺌 +17.3%. 자리 10개 포트폴리오: 따라 올림 연 +22.9%·낙폭 −26.3%,
//   뺌 + RS 80 정리 +35.6%·−36.8%, 따라 올림 + RS 80 정리 +22.2%·−27.5% → 사용자는 낙폭을 택해 따라 올림 유지.
// 사는 때 = 3층 매수 후보(돌파 매수 범위 + 50일선 눌림 첫날, 공통 틀 frame_check와 같음). 파는 때(그날 종가):
//   따라 올림(지금 앱) · 뺌(처음 손절선만) · 각각 + RS 80 아래 정리 · 따라 올림 + 50일선 아래 · 따라 올림 + 시장 방어. 최대 250일
// 포트폴리오: 자리 10개 · 비용 왕복 0.5% · 현금 이자 없음(예전과 같음)과 있음(^IRX)
// node backtest/tests/26-12-05_l4_recheck.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { appExit, portfolio } = require('../lib/sim.js');
const { sum, P, cagrMdd } = require('../lib/stats.js');
const B = require('../lib/data.js');

const irx = new Map(B.market().series['^IRX'].map((r) => [r[0], r[3]]));
let lastR = 0; const rate = (day) => { const v = irx.get(day); if (v != null) lastR = v; return lastR; };

// 비교: QQQ 그냥 보유(배당 포함) · QQQ를 1층 판정대로(대기 절반, 배당 · 현금 이자 포함). 기간 = 첫날부터 끝날까지
function qqqBench(A, from, to) {
  const M = B.market(), d = B.toD(M.series.QQQ), adj = new Map(M.adj.QQQ.map((r) => [r[0], r[1]])), cl = d.map((r) => r.c), ma = A.smaArr(cl, 200);
  const sg = d.map((r, i) => { if (i < 220) return null; const ab = cl[i] > ma[i], fa = ma[i] / ma[i - 20] - 1 <= -A.RG_FLAT; let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    return !ab || fa ? 0 : cl[i] <= hi * (1 - A.CORR_52W) ? 0.5 : 1; });
  let h = 1, v = 1; const eh = [1], ev = [1];
  for (let i = 0; i + 1 < d.length; i++) { if (d[i].t < from || d[i + 1].t > to) continue; const r = adj.get(d[i + 1].t) / adj.get(d[i].t) - 1, w = sg[i];
    h *= 1 + r; v *= 1 + w * r + (1 - w) * rate(d[i].t) / 100 / 252; eh.push(h); ev.push(v); }
  const a = cagrMdd(eh), b = cagrMdd(ev); return `비교: QQQ 그냥 보유(배당 포함) ${P(a.cagr)}·${P(a.mdd)} · QQQ 1층 판정(대기 절반, 배당·이자) ${P(b.cagr)}·${P(b.mdd)}`;
}

const RULES = [
  ['trail', '따라 올림(지금 앱)', { trail: true }],
  ['plain', '뺌(처음 손절선만)', { trail: false }],
  ['trailRS', '따라 올림 + RS 80 아래', { trail: true, rs: true }],
  ['plainRS', '뺌 + RS 80 아래', { trail: false, rs: true }],
  ['trail50', '따라 올림 + 50일선 아래', { trail: true, ma50: true }],
  ['trailMk', '따라 올림 + 시장 방어', { trail: true, mk: true }],
];

function run(W) {
  const S = state(W), A = W.A;
  const M50 = {}; for (const t of W.TK) M50[t] = A.smaArr(W.D[t].map((r) => r.c), 50);
  const EN = [], p50 = {};
  S.scan((x) => {
    if (x.isBO) p50[x.t] = false;
    if (!x.inBuy) return;
    const { d, i, t, cls } = x, c = d[i].c, m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null;
    const ev = { t, i, day: x.day, rs: x.rs };
    if (x.isBO) { if (c <= x.bo.top * 1.05) EN.push({ ...ev, k: 'BO' }); return; }
    const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
    if (p50[t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[t] = true; EN.push({ ...ev, k: 'P50' }); }
  });
  const OUT = {};
  for (const [k, , o] of RULES) {
    OUT[k] = EN.map((e) => appExit(W, S, e.t, e.i, {
      trail: o.trail,
      extra: (o.rs || o.ma50 || o.mk) ? (j) => {
        const day = W.D[e.t][j].t, qi = W.qIdx[day];
        if (o.rs) { const r = (S.RSd[qi] || {})[e.t]; if (r != null && r < 80) return true; }   // 나스닥100에서 빠져 RS가 없으면 신호 없음
        if (o.ma50 && M50[e.t][j] && W.D[e.t][j].c < M50[e.t][j]) return true;
        if (o.mk && S.MK[qi] === 'stop') return true;
        return false;
      } : null,
    }));
  }
  return { W, EN, OUT };
}

const t0 = Date.now();
const RO = run(world('old')), RN = run(world('new'));
const PER = [
  ['old  지금 100종목 21-12부터 26-11', RO, null, null],
  ['new5 실제 구성 같은 5년', RN, '2021-12-21', '2026-11-13'],
  ['newA 실제 구성 2007-2018', RN, null, '2018-12-31'],
  ['newB 실제 구성 2019-2026', RN, '2019-01-01', null],
  ['new  실제 구성 전체', RN, null, null],
];
const YR = {};
for (const [name, R, from, to] of PER) {
  const W = R.W, pick = R.EN.map((e, k) => k).filter((k) => (!from || R.EN[k].day >= from) && (!to || R.EN[k].day <= to));
  // 포트폴리오 기간만 보게 W를 좁힘
  let qi0 = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, qi1 = W.qi1; if (to) while (qi1 > 0 && W.Q[qi1].t > to) qi1--;
  const Wp = { ...W, qi0: Math.max(qi0, W.qi0), qi1 };
  const nB = pick.filter((k) => R.EN[k].k === 'BO').length;
  console.log(`\n========== ${name} · 사는 때 ${pick.length}건(돌파 ${nB} · 50일선 눌림 ${pick.length - nB}) ==========`);
  console.log('파는 규칙'.padEnd(22), '거래당 평균 · 중앙 · 진 거래 평균 · 보유 |  포트폴리오 연·낙폭(투자 비율) | 현금 이자 넣음');
  for (const [k, nm] of RULES) {
    const o = pick.map((j) => R.OUT[k][j]), s = sum(o.map((x) => x.ret)), days = o.reduce((a, x) => a + x.days, 0) / (o.length || 1);
    const tr = pick.map((j) => ({ t: R.EN[j].t, day: R.EN[j].day, rs: R.EN[j].rs, j: R.OUT[k][j].j }));
    const pf = portfolio(Wp, tr), pi = portfolio(Wp, tr, { cashRate: rate });
    console.log(nm.padEnd(22), `${P(s.mean)} · ${P(s.med)} · ${P(s.loss)} · ${Math.round(days)}일 | ${P(pf.cagr)}·${P(pf.mdd)}(${Math.round(pf.inv * 100)}%) | ${P(pi.cagr)}·${P(pi.mdd)}`);
    if (name.startsWith('new  ')) YR[k] = pf.eq;
  }
  console.log(qqqBench(W.A, W.Q[Wp.qi0].t, W.Q[Wp.qi1].t));
}
// 해마다 포트폴리오 수익(실제 구성 전체, 이자 없음)
console.log('\n== 해마다 포트폴리오 수익(실제 구성 전체) ==');
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return [...m].map(([y, o]) => [y, o.e / o.s - 1]); };
const ys = {}; for (const k of Object.keys(YR)) ys[k] = yearly(YR[k]);
console.log('해   ' + RULES.map(([, nm]) => nm.padEnd(14).slice(0, 14)).join(' '));
for (let r = 0; r < ys.trail.length; r++) console.log(ys.trail[r][0] + ' ' + RULES.map(([k]) => P(ys[k][r][1]).padStart(8).padEnd(14)).join(' '));
const best = (k) => ys[k].filter(([, v], r) => v > ys.trail[r][1]).length;
console.log('따라 올림보다 나은 해:', RULES.slice(1).map(([k, nm]) => nm + ' ' + best(k) + '/' + ys.trail.length).join(' · '));
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
