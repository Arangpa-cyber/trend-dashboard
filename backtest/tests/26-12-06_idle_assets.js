// 빈 자리를 무엇으로 채우나(26-12-06, 사용자 질문 "막스의 사이클 이론처럼 주식 · 채권 · 금을 사이클에 맞는 비중으로 채우면 어떤가")
// 데이터: backtest/data/assets.json.gz (scripts/bt_fetch_assets.py, Yahoo 배당·이자 반영 종가) IEF 국채 7-10년 · TLT 20년+ · SHY 1-3년 · GLD 금 · DBC 원자재
// 사이클 위치는 예측하지 않고 지금 가격으로만 읽음(1층과 같은 방식): QQQ는 1층 판정, 다른 자산은 '자기 200일선 위일 때만'.
// A) QQQ 1층 판정대로 + 남는 몫(방어 전부 · 대기 절반)을 무엇에: 현금 · SHY · IEF · TLT · GLD · DBC · IEF+GLD 반반 · IEF+GLD 각 200일선 위만
//    참고: QQQ 그냥 보유 · 60/40(QQQ 60 · IEF 40, 날마다 맞춤) · 4자산 추세(QQQ · IEF · GLD · DBC 각 25%, 각자 200일선 위일 때만, 아니면 현금)
// B) 종목 시스템(3층 매수 후보 + 지금 앱 손절, 자리 10개, 26-12-05_l4_exit_long.js와 같음)의 빈 자리를 위 A로 채우면
// 같이 봄: 1층이 방어인 날 각 자산이 낸 연 수익(그때 무엇이 올랐나) · 해마다
// node backtest/tests/26-12-06_idle_assets.js
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { appExit, portfolio } = require('../lib/sim.js');
const { mean, P, cagrMdd } = require('../lib/stats.js');
const B = require('../lib/data.js');

const M = B.market(), A0 = require('../lib/world.js').app();
const AS = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(B.DIR, 'assets.json.gz'))));
const ADJ = { QQQ: new Map(M.adj.QQQ.filter((r) => r[1] != null).map((r) => [r[0], r[1]])) };
for (const s of Object.keys(AS.adj)) ADJ[s] = new Map(AS.adj[s].filter((r) => r[1] != null).map((r) => [r[0], r[1]]));
const R = (s, a, b) => { const m = ADJ[s]; return m.has(a) && m.has(b) ? m.get(b) / m.get(a) - 1 : 0; };
const UP = {}; for (const s of Object.keys(ADJ)) { const ds = [...ADJ[s].keys()].sort(), v = ds.map((d) => ADJ[s].get(d)), ma = A0.smaArr(v, 200); UP[s] = new Set(ds.filter((d, i) => ma[i] != null && v[i] > ma[i])); }
const QD = B.toD(M.series.QQQ), irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]])), RATE = new Map(), WGT = new Map();
{ let lr = 0; const cl = QD.map((r) => r.c), ma = A0.smaArr(cl, 200);
  QD.forEach((r, i) => { const v = irx.get(r.t); if (v != null) lr = v; RATE.set(r.t, lr / 100 / 252);
    if (i < 220) return; let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const stop = !(cl[i] > ma[i]) || ma[i] / ma[i - 20] - 1 <= -A0.RG_FLAT; WGT.set(r.t, stop ? 0 : cl[i] <= hi * (1 - A0.CORR_52W) ? 0.5 : 1); }); }
const cash = (a) => RATE.get(a) || 0;
const tr = (s) => (a, b) => (UP[s].has(a) ? R(s, a, b) : cash(a));
const IDLE = {
  '현금': (a) => cash(a), 'SHY 1-3년': (a, b) => R('SHY', a, b), 'IEF 7-10년': (a, b) => R('IEF', a, b), 'TLT 20년+': (a, b) => R('TLT', a, b),
  'GLD 금': (a, b) => R('GLD', a, b), 'DBC 원자재': (a, b) => R('DBC', a, b), 'IEF+GLD 반반': (a, b) => 0.5 * R('IEF', a, b) + 0.5 * R('GLD', a, b),
  'IEF+GLD 각 200일선 위만': (a, b) => 0.5 * tr('IEF')(a, b) + 0.5 * tr('GLD')(a, b),
  'IEF·GLD·DBC 각 200일선 위만': (a, b) => (tr('IEF')(a, b) + tr('GLD')(a, b) + tr('DBC')(a, b)) / 3,
};
const qqqL1 = (f) => (a, b) => { const w = WGT.get(a) ?? 0; return w * R('QQQ', a, b) + (1 - w) * f(a, b); };
const REF = {
  'QQQ 그냥 보유': (a, b) => R('QQQ', a, b),
  '60/40 (QQQ 60 · IEF 40)': (a, b) => 0.6 * R('QQQ', a, b) + 0.4 * R('IEF', a, b),
  '4자산 추세(각 25%, 200일선 위만)': (a, b) => (tr('QQQ')(a, b) + tr('IEF')(a, b) + tr('GLD')(a, b) + tr('DBC')(a, b)) / 4,
};

const W = world('new');
function window(from, to) { let a = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, b = W.qi1; if (to) while (b > 0 && W.Q[b].t > to) b--; return { ...W, qi0: Math.max(a, W.qi0), qi1: b }; }
const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
const benchEq = (Wp, f) => { let v = 1; const eq = [[Wp.Q[Wp.qi0].t, 1]]; for (let qi = Wp.qi0 + 1; qi <= Wp.qi1; qi++) { v *= 1 + f(Wp.Q[qi - 1].t, Wp.Q[qi].t); eq.push([Wp.Q[qi].t, v]); } return eq; };
const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };

// 0) 1층 판정별로 각 자산이 낸 연 수익(그날 판정 → 다음 날 수익, 2007-02부터)
{ console.log('\n== 1층 판정별 각 자산 연 수익(그 판정인 날만 모아 연으로 환산, 2007-02부터) ==');
  const days = W.Q.slice(W.qi0).map((r) => r.t);
  for (const [nm, f] of [['공격', (w) => w === 1], ['대기', (w) => w === 0.5], ['방어', (w) => w === 0]]) {
    const ds = []; for (let k = 1; k < days.length; k++) if (f(WGT.get(days[k - 1]))) ds.push([days[k - 1], days[k]]);
    const ann = (s) => { let v = 1; for (const [a, b] of ds) v *= 1 + (s === 'cash' ? cash(a) : R(s, a, b)); return Math.pow(v, 252 / ds.length) - 1; };
    console.log(`${nm.padEnd(4)} ${String(ds.length).padStart(5)}일 · QQQ ${P(ann('QQQ'))} · 현금 ${P(ann('cash'))} · SHY ${P(ann('SHY'))} · IEF ${P(ann('IEF'))} · TLT ${P(ann('TLT'))} · GLD ${P(ann('GLD'))} · DBC ${P(ann('DBC'))}`);
  } }

// A) QQQ 1층 + 남는 몫
console.log('\n== A) QQQ를 1층 판정대로 + 남는 몫(방어 전부 · 대기 절반)을 무엇에 · 연 수익·최대 낙폭 (수익÷낙폭) ==');
console.log(''.padEnd(34) + PER.map(([n]) => n.padEnd(24)).join(''));
const AEQ = {};
for (const [nm, f] of Object.entries(IDLE)) { const g = qqqL1(f); AEQ[nm] = benchEq(W, g); console.log(('1층 + ' + nm).padEnd(34) + PER.map(([, a, b]) => fm(cagrMdd(benchEq(window(a, b), g)))).join('')); }
console.log('-- 참고');
for (const [nm, f] of Object.entries(REF)) { AEQ[nm] = benchEq(W, f); console.log(nm.padEnd(34) + PER.map(([, a, b]) => fm(cagrMdd(benchEq(window(a, b), f)))).join('')); }
{ const cols = ['현금', 'IEF 7-10년', 'GLD 금', 'IEF+GLD 반반', 'IEF+GLD 각 200일선 위만', 'QQQ 그냥 보유', '4자산 추세(각 25%, 200일선 위만)'];
  const YS = cols.map((c) => yearly(AEQ[c]));
  console.log('\n해마다(A) ' + ['1층+현금', '1층+IEF', '1층+GLD', '1층+반반', '1층+추세반반', 'QQQ 보유', '4자산 추세'].map((s) => s.padStart(11)).join(''));
  for (const y of YS[0].keys()) console.log(y + '      ' + YS.map((m) => P(m.get(y)).padStart(11)).join('')); }

// B) 종목 시스템의 빈 자리
const S = state(W), A = W.A, M50 = {};
for (const t of W.TK) M50[t] = A.smaArr(W.D[t].map((r) => r.c), 50);
const EN = [], p50 = {};
S.scan((x) => {
  const { d, i, t, cls } = x, c = d[i].c;
  if (x.isBO) p50[t] = false;
  if (!(x.r === 2 && x.rs != null && x.rs >= 80 && x.lead && x.mkOk && x.bo && x.sinceBO <= 60 && cls.pos !== 'out')) return;
  const m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null, ev = { t, i, day: x.day, rs: x.rs };
  if (x.isBO) { if (c <= x.bo.top * 1.05) EN.push(ev); return; }
  const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
  if (p50[t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[t] = true; EN.push(ev); }
});
const TR = EN.map((e) => ({ ...e, j: appExit(W, S, e.t, e.i).j }));
console.log(`\n== B) 종목 시스템(3층 매수 후보 ${TR.length}건 + 지금 앱 손절, 자리 10개, 비용 왕복 0.5%)의 빈 자리 · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
console.log(''.padEnd(34) + PER.map(([n]) => n.padEnd(24)).join(''));
const BEQ = {};
for (const [nm, f] of [['현금', IDLE['현금']], ...Object.entries(IDLE).map(([k, g]) => ['QQQ 1층 + ' + k, qqqL1(g)])]) {
  const cells = PER.map(([n, a, b]) => { const Wp = window(a, b); const p = portfolio(Wp, TR.filter((x) => x.day >= Wp.Q[Wp.qi0].t && x.day <= Wp.Q[Wp.qi1].t), { cashRet: (qi) => f(Wp.Q[qi - 1].t, Wp.Q[qi].t) }); if (n === '전체 07-26') BEQ[nm] = p.eq; return fm(cagrMdd(p.eq)); });
  console.log(nm.padEnd(34) + cells.join(''));
}
{ const cols = ['현금', 'QQQ 1층 + 현금', 'QQQ 1층 + IEF 7-10년', 'QQQ 1층 + GLD 금', 'QQQ 1층 + IEF+GLD 각 200일선 위만'];
  const YS = cols.map((c) => yearly(BEQ[c]));
  console.log('\n해마다(B) ' + ['현금', '+1층', '+1층·IEF', '+1층·GLD', '+1층·추세반반'].map((s) => s.padStart(11)).join(''));
  for (const y of YS[0].keys()) console.log(y + '      ' + YS.map((m) => P(m.get(y)).padStart(11)).join('')); }
