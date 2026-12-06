// 자리 5개(한 종목 20%) · 약한 종목을 팔고 갈아타기 · 수수료 · 한국 양도소득세를 넣으면 빈 자리는 현금과 QQQ 중 어느 쪽이 나은가(26-12-06, 사용자 요청)
// 사는 것: 26-12-06_exit_by_base.js와 같은 박스 돌파(RS 80+ · 주도 산업 · 1층 공격·대기 + 방어 때 첫 박스), 대기 때는 원칙대로 절반 크기.
// 파는 것: 12-06 정한 규칙 = 첫 손절선 지킴, 첫 박스는 200일선 · +2R 본전, 둘째 박스부터는 산 뒤 최고 종가 −20% 또는 200일선.
// 자리가 다 찼을 때 새 후보가 나오면(갈아타기):
//   (쓸 돈이 살 크기의 절반이 안 되면 자리가 남아도 찬 것으로 봄)
//   none   안 삼(지금까지 시험과 같음)
//   rsLow  RS가 가장 낮은 보유를 팔고 삼
//   retLow 산 뒤 수익이 가장 낮은 보유를 팔고 삼
//   rs80   RS 80 아래인 보유가 있을 때만 그중 가장 낮은 것
//   loss   손실 중인 보유가 있을 때만 그중 가장 나쁜 것
//   rsGap  새 후보 RS가 가장 약한 보유보다 10 이상 높을 때만
// 빈 자리: 현금(13주 국채 이자) 또는 QQQ를 1층 판정대로(공격 전부 · 대기 절반 · 방어 0, 나머지 현금). 종목을 사고팔 때와 판정이 바뀔 때만 비율을 맞춤.
//   종목 살 돈은 현금부터, 모자라면 QQQ를 팔아 마련.
// 수수료: 한쪽 0 · 0.1% · 0.25%(종목과 QQQ 모두, 슬리피지 포함으로 봄).
// 세금(가정, 2026년 한국 일반 계좌):
//   해외 주식 양도소득세 22%(지방세 포함), 1년(1-12월) 동안 판 것의 손익을 모두 합쳐 연 250만 원 공제 뒤, 손실은 다음 해로 안 넘어감.
//   수수료는 필요경비로 뺌. 취득가는 종목별 실제 값, QQQ는 이동평균. 다음 해 5월 말에 냄(현금 → QQQ → 종목 비율대로 팔아 마련, 그 매도도 손익에 들어감).
//   환율은 고정으로 봄(실제는 원화 기준이라 환율 변동도 손익에 들어감). 계좌 시작 1억 원(공제 250만 원 = 시작 자본의 2.5%), 큰 계좌 비교로 5억 원.
//   현금 이자는 이자소득세 15.4%, QQQ 배당은 미국 원천징수 15%(배당 몫 = 배당 포함 종가와 종가 수익의 차이).
//   끝날 때 모두 팔고 그 해 세금까지 낸 값으로 연 수익을 냄(QQQ 그냥 보유는 미룬 세금을 끝에 한 번에 냄). 낙폭은 낼 세금을 빼고 잰 계좌 값으로.
// node backtest/tests/26-12-06_slots5_swap_tax.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { P, cagrMdd, mean, med } = require('../lib/stats.js');
const Bd = require('../lib/data.js');

const M = Bd.market(), A0 = require('../lib/world.js').app();
const QA = new Map(M.adj.QQQ.filter((r) => r[1] != null).map((r) => [r[0], r[1]])), QC = new Map(M.series.QQQ.map((r) => [r[0], r[3]]));
const QD = Bd.toD(M.series.QQQ), irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]]));
const RT = new Map(), WG = new Map();
{ let lr = 0; const cl = QD.map((r) => r.c), ma = A0.smaArr(cl, 200);
  QD.forEach((r, i) => { const v = irx.get(r.t); if (v != null) lr = v; RT.set(r.t, lr / 100 / 252); if (i < 220) return; let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const stop = !(cl[i] > ma[i]) || ma[i] / ma[i - 20] - 1 <= -A0.RG_FLAT; WG.set(r.t, stop ? 0 : cl[i] <= hi * (1 - A0.CORR_52W) ? 0.5 : 1); }); }
// QQQ 하루 수익: 값 + 배당(세금 15% 뗄 수 있게 나눔)
const qRet = (a, b) => { if (!QA.has(a) || !QA.has(b)) return { px: 0, dv: 0 }; const all = QA.get(b) / QA.get(a) - 1, px = QC.get(b) / QC.get(a) - 1; return { px, dv: Math.max(0, all - px) }; };
if (!QC.size || QC.get(QD[300].t) !== QD[300].c) throw new Error('QQQ 종가 열 확인');

// 사는 때 · 파는 때(26-12-06_exit_by_base.js와 같음)
function run(W, o = {}) {
  const S = state(W), A = W.A;
  if (o.mk) S.MK = W.Q.map((q) => o.mk(q.t));   // 1층 판정을 바꿔 시험(26-12-06_l1_options.js)
  const d0 = W.Q[W.qi0].t, d1 = W.Q[W.qi1].t, EV = [], M200 = {};
  for (const t of W.TK) {
    const d = W.D[t], cl = d.map((r) => r.c), m200 = A.smaArr(cl, 200); M200[t] = m200;
    let below = 0, seg = null;
    for (let i = 1; i < d.length; i++) {
      if (m200[i] == null) continue;
      const c = cl[i];
      if (!(c > m200[i])) { seg = null; below++; continue; }
      if (!seg) { if (below === 0) continue; seg = { H: d[i].h, hI: i, n: 0 }; below = 0; continue; }
      if (i - seg.hI >= 15 && c > seg.H) {
        seg.n++;
        const day = d[i].t;
        if (day >= d0 && day <= d1 && W.isMem(t, day) && c <= seg.H * 1.05) {
          const qi = W.qIdx[day], grp = W.grpOf[t] || null;
          EV.push({ t, i, day, rs: S.RSd[qi][t] ?? null, mk: S.MK[qi], lead: grp === A.SOLO_G || (grp != null && S.LEADd[qi].has(grp)), n: seg.n });
        }
        seg.H = d[i].h; seg.hI = i;
      } else if (d[i].h >= seg.H) { seg.H = d[i].h; seg.hI = i; }
    }
  }
  for (const e of EV) {
    const d = W.D[e.t], m200 = M200[e.t], en = d[e.i].c;
    let s0 = en * 0.9; const hs0 = S.info(e.t, e.i).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
    const R = en - s0;
    const walk = (hit) => { let mx = en; for (let j = e.i + 1; j < d.length; j++) { const c = d[j].c; mx = Math.max(mx, c); if ((m200[j] != null && c < m200[j]) || hit(c, mx)) return j; } return d.length - 1; };
    e.j = e.n === 1 ? walk((c, mx) => c < (mx >= en + 2 * R ? Math.max(s0, en) : s0)) : walk((c, mx) => c < s0 || c <= mx * 0.8);
  }
  return { W, S, EV: EV.filter((e) => e.rs != null && e.rs >= 80 && e.lead && (e.mk === 'go' || e.mk === 'wait' || (e.mk === 'stop' && e.n === 1))) };
}

// 계좌 흉내
function sim(R, per, o) {
  const { W, S } = R, { slots = 5, fee = 0.0025, tax = true, ded = 0.025, idle = 'cash', swap = 'none', halfWait = true, stocks = true, half = 0.5 } = o;
  let a0 = per[1] ? W.Q.findIndex((r) => r.t >= per[1]) : W.qi0, a1 = W.qi1; if (per[2]) while (W.Q[a1].t > per[2]) a1--; a0 = Math.max(a0, W.qi0);
  const T = stocks ? R.EV.filter((e) => e.day >= W.Q[a0].t && e.day <= W.Q[a1].t).sort((x, y) => x.day.localeCompare(y.day) || y.rs - x.rs) : [];
  const wOf = (day) => (idle === 'cash' ? 0 : idle === 'hold' ? 1 : WG.get(day) ?? 0);
  let c = 1, q = 0, qB = 0, held = [], eq = [], ti = 0, lastW = null, real = 0, owe = 0, paidTax = 0, paidFee = 0, nBuy = 0, nSwap = 0, nFull = 0, curY = W.Q[a0].t.slice(0, 4), paidY = null;
  const sellQ = (x) => { if (x <= 0 || q <= 0) return 0; x = Math.min(x, q); const pr = x * (1 - fee); paidFee += x * fee; real += pr - qB * (x / q); qB *= 1 - x / q; q -= x; c += pr; return pr; };
  const buyQ = (x) => { x = Math.min(x, c); if (x <= 0) return; c -= x; q += x * (1 - fee); qB += x; paidFee += x * fee; };
  const sellH = (h, frac = 1) => { const v = h.sh * frac * h.last, pr = v * (1 - fee); paidFee += v * fee; real += pr - h.b * frac; c += pr; h.sh *= 1 - frac; h.b *= 1 - frac; };
  const raise = (x) => { if (c < x) sellQ((x - c) / (1 - fee) + 1e-12); if (c < x && held.length) { const hv = held.reduce((s, h) => s + h.sh * h.last, 0), need = (x - c) / (1 - fee); const f = Math.min(1, need / hv); for (const h of held) sellH(h, f); held = held.filter((h) => h.sh > 1e-12); } c -= Math.min(c, x); };
  const yearEnd = () => { if (tax) owe += 0.22 * Math.max(0, real - ded); real = 0; };
  const value = () => q + c + held.reduce((s, h) => s + h.sh * h.last, 0);
  for (let qi = a0; qi <= a1; qi++) {
    const day = W.Q[qi].t, y = day.slice(0, 4), w = wOf(day);
    if (qi > a0) { const a = W.Q[qi - 1].t, r = qRet(a, day); const dvn = r.dv * (tax ? 0.85 : 1); qB += q * dvn; q *= 1 + r.px + dvn; c *= 1 + (RT.get(a) || 0) * (tax ? 1 - 0.154 : 1); }
    if (y !== curY) { yearEnd(); curY = y; }
    if (owe > 0 && day.slice(5) >= '05-31' && paidY !== y) { raise(owe); paidTax += owe; owe = 0; paidY = y; }
    let traded = false;
    for (const h of held) { const i = W.idx[h.t][day]; if (i != null) h.last = W.D[h.t][i].c; }
    held = held.filter((h) => { const i = W.idx[h.t][day]; if (i != null && i >= h.j) { sellH(h); traded = true; return false; } return true; });
    while (ti < T.length && T[ti].day < day) ti++;
    while (ti < T.length && T[ti].day === day) {
      const e = T[ti++];
      if (held.some((h) => h.t === e.t)) continue;
      // 대기면 절반 크기(빈 자리를 무엇으로 채우든 1층 판정으로). halfWait 'notFirst' = 대기여도 첫 박스 돌파는 평소 크기(5번, 12-06 사용자 결정)
      const want = value() / slots * (halfWait && WG.get(day) === 0.5 && !(halfWait === 'notFirst' && e.n === 1) ? 0.5 : 1);
      // 자리가 남아도 쓸 돈(현금 + QQQ)이 살 크기의 절반이 안 되면 자리가 찬 것으로 봄(아주 작은 종목이 자리를 차지하지 않게)
      if (held.length >= slots || c + q * (1 - fee) < want * half) {
        let v = null; const rsOf = (h) => S.RSd[qi][h.t] ?? -1, retOf = (h) => h.last / h.p0 - 1;
        const by = (xs, f) => xs.reduce((m, h) => (m == null || f(h) < f(m) ? h : m), null);
        if (swap === 'rsLow') v = by(held, rsOf);
        else if (swap === 'retLow') v = by(held, retOf);
        else if (swap === 'rs80') v = by(held.filter((h) => rsOf(h) < 80), rsOf);
        else if (swap === 'loss') v = by(held.filter((h) => retOf(h) < 0), retOf);
        else if (swap === 'rsGap') { const m = by(held, rsOf); if (m && e.rs - rsOf(m) >= 10) v = m; }
        if (!v) { nFull++; continue; }
        sellH(v); held = held.filter((h) => h !== v); nSwap++; traded = true;
      }
      const amt = Math.min(want, c + q * (1 - fee));
      if (amt <= 1e-9) continue;
      if (c < amt) sellQ((amt - c) / (1 - fee) + 1e-12);
      const x = Math.min(amt, c); c -= x; paidFee += x * fee;
      const pr = W.D[e.t][W.idx[e.t][day]].c; held.push({ t: e.t, sh: x * (1 - fee) / pr, b: x, last: pr, p0: pr, j: e.j }); nBuy++; traded = true;
    }
    if (traded || w !== lastW) { const tq = w * (q + c), val = value(); if (Math.abs(tq - q) > 0.005 * val || (w === 0 && q > 0)) { if (tq < q) sellQ(q - tq); else buyQ(tq - q); } }
    lastW = w;
    eq.push([day, value() - owe - (tax ? 0.22 * Math.max(0, real - ded) : 0)]);
  }
  // 끝: 모두 팔고 세금
  for (const h of held) sellH(h); held = []; sellQ(q);
  const finalTax = tax ? owe + 0.22 * Math.max(0, real - ded) : 0; paidTax += finalTax;
  const fin = c - finalTax, yrs = eq.length / 252, s = cagrMdd(eq);
  return { cagr: Math.pow(fin, 1 / yrs) - 1, mdd: s.mdd, buy: nBuy / yrs, swap: nSwap / yrs, full: nFull / yrs, taxK: paidTax / fin, feeK: paidFee / fin, eq };
}

// 다른 시험이 run · sim을 빌려 씀(26-12-06_entry_ma200_gap.js)
module.exports = { run, sim, WG };   // WG = 날마다 1층 QQQ 비중(다른 판정으로 바꿔 넣을 수 있게 내보냄)
if (require.main !== module) return;

const R = run(world('new'));
const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
const BASE = [['현금만', { stocks: false, idle: 'cash' }], ['QQQ 그냥 보유', { stocks: false, idle: 'hold' }], ['QQQ 1층만', { stocks: false, idle: 'qqq1' }]];
const SW = [['안 갈아탐', 'none'], ['RS 가장 낮은 것', 'rsLow'], ['산 뒤 수익 가장 낮은 것', 'retLow'], ['RS 80 아래일 때만', 'rs80'], ['손실 중일 때만', 'loss'], ['RS 10 넘게 차이 날 때만', 'rsGap']];
const STR = [];
for (const [idn, idle] of [['빈 자리 현금', 'cash'], ['빈 자리 QQQ 1층', 'qqq1']]) for (const [swn, swap] of SW) STR.push([`종목 5 · ${idn} · ${swn}`, { idle, swap }]);
const ALL = [...BASE, ['종목 10 · 빈 자리 현금 · 안 갈아탐(참고)', { slots: 10, idle: 'cash' }], ['종목 10 · 빈 자리 QQQ 1층 · 안 갈아탐(참고)', { slots: 10, idle: 'qqq1' }], ...STR];

const SC = [['수수료 0 · 세금 없음', { fee: 0, tax: false }], ['0.1% · 세금 없음', { fee: 0.001, tax: false }], ['0.25% · 세금 없음', { fee: 0.0025, tax: false }],
  ['0.1% · 세금(1억)', { fee: 0.001, tax: true }], ['0.25% · 세금(1억)', { fee: 0.0025, tax: true }], ['0.25% · 세금(5억)', { fee: 0.0025, tax: true, ded: 0.005 }]];

const ONLY5 = process.argv[2] === '5';   // node ... 5 = 5번만
console.log(`\n사는 후보 ${R.EV.length}건 (2007-2026)`);
if (!ONLY5) {
console.log('\n== 1) 전체 2007-2026 · 세후 연 수익·최대 낙폭 (수익÷낙폭), 끝에 모두 팔고 세금까지 낸 값 ==');
console.log(''.padEnd(44) + SC.map(([n]) => n.padEnd(24)).join(''));
const KEEP = {};
for (const [nm, o] of ALL) { const cells = SC.map(([sn, so]) => { const r = sim(R, PER[0], { ...o, ...so }); KEEP[nm + '|' + sn] = r; return fm(r); }); console.log(nm.padEnd(44) + cells.join('')); }

const MAIN = '0.25% · 세금(1억)';
console.log(`\n== 2) ${MAIN} · 시기별 · 1년에: 종목 삼 · 갈아탐 · 자리가 차 못 삼 · 낸 세금 · 낸 수수료(끝 계좌 대비) ==`);
console.log(''.padEnd(44) + PER.map(([n]) => n.padEnd(24)).join(''));
for (const [nm, o] of ALL) { const so = SC.find((x) => x[0] === MAIN)[1]; const cells = PER.map((p) => fm(sim(R, p, { ...o, ...so }))); const k = KEEP[nm + '|' + MAIN];
  console.log(nm.padEnd(44) + cells.join('') + `삼 ${k.buy.toFixed(1)} · 갈아탐 ${k.swap.toFixed(1)} · 못 삼 ${k.full.toFixed(1)} · 세금 ${(k.taxK * 100).toFixed(0)}% · 수수료 ${(k.feeK * 100).toFixed(0)}%`); }

// 3) 해마다: 갈아타기 − 안 갈아탐(같은 빈 자리), 0.25% · 세금(1억)
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };
{ const so = { fee: 0.0025, tax: true };
  console.log('\n== 3) 해마다 세후 수익 · 0.25% · 세금(1억) · 빈 자리 현금 ==');
  const rows = [['안 갈아탐', 'none'], ['RS 가장 낮은 것', 'rsLow'], ['RS 80 아래일 때만', 'rs80'], ['RS 10 넘게 차이', 'rsGap']].map(([n, sw]) => [n, yearly(sim(R, PER[0], { ...so, idle: 'cash', swap: sw }).eq)]);
  const rq = yearly(sim(R, PER[0], { ...so, idle: 'qqq1', swap: 'none' }).eq), rq80 = yearly(sim(R, PER[0], { ...so, idle: 'qqq1', swap: 'rs80' }).eq), rh = yearly(sim(R, PER[0], { ...so, stocks: false, idle: 'hold' }).eq);
  console.log('해      ' + [...rows.map((r) => r[0]), 'QQQ1층·안 갈아탐', 'QQQ1층·RS80 아래', 'QQQ 그냥 보유'].map((x) => x.padStart(14)).join(''));
  for (const y of rows[0][1].keys()) console.log(y + '   ' + [...rows.map((r) => r[1].get(y)), rq.get(y), rq80.get(y), rh.get(y)].map((v) => P(v).padStart(14)).join(''));
  for (const [n, m] of rows.slice(1)) { const ys = [...m.keys()], b = ys.filter((y) => m.get(y) > rows[0][1].get(y)).length; console.log(`${n} − 안 갈아탐: 나은 해 ${b}/${ys.length}`); }
  { const ys = [...rq.keys()]; console.log(`빈 자리 QQQ1층 − 현금(안 갈아탐): 나은 해 ${ys.filter((y) => rq.get(y) > rows[0][1].get(y)).length}/${ys.length}`); console.log(`빈 자리 QQQ1층 − 현금(RS 80 아래일 때만): 나은 해 ${ys.filter((y) => rq80.get(y) > rows[2][1].get(y)).length}/${ys.length}`); } }

// 4) 길 민감도: '쓸 돈이 살 크기의 몇 배 안 되면 찬 것으로 보나'를 바꾸면(0.3 · 0.5 · 0.7), 0.25% · 세금(1억)
{ console.log('\n== 4) 문턱(쓸 돈 ÷ 살 크기)을 바꾸면 · 0.25% · 세금(1억) · 전체 ==');
  for (const [nm, o] of [['빈 자리 현금 · 안 갈아탐', { idle: 'cash', swap: 'none' }], ['빈 자리 현금 · RS 가장 낮은 것', { idle: 'cash', swap: 'rsLow' }], ['빈 자리 현금 · RS 80 아래일 때만', { idle: 'cash', swap: 'rs80' }], ['빈 자리 현금 · RS 10 넘게 차이', { idle: 'cash', swap: 'rsGap' }],
    ['빈 자리 QQQ 1층 · 안 갈아탐', { idle: 'qqq1', swap: 'none' }], ['빈 자리 QQQ 1층 · RS 80 아래일 때만', { idle: 'qqq1', swap: 'rs80' }]])
    console.log(nm.padEnd(36) + [0.3, 0.5, 0.7].map((h) => `${h}: ${fm(sim(R, PER[0], { fee: 0.0025, tax: true, ...o, half: h }))}`).join('')); }
}

// 5) (26-12-06 덧붙임, 사용자 결정 '대기 때도 첫 박스 돌파는 평소 크기') 대기 때 크기: 모두 절반(원칙 그대로) · 첫 박스만 평소 크기 · 모두 평소 크기
{ const wf = R.EV.filter((e) => e.mk === 'wait'), wf1 = wf.filter((e) => e.n === 1), W0 = R.W;
  const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };
  console.log(`\n== 5) 대기 때 크기 · 사는 후보 중 대기 ${wf.length}건(그중 첫 박스 ${wf1.length}건) ==`);
  const yrsOf = (e) => e.map((x) => x.t + ' ' + x.day).join(' · ');
  console.log('대기 때 첫 박스: ' + yrsOf(wf1) + ' / 대기 둘째 이후: ' + yrsOf(wf.filter((e) => e.n >= 2)));
  const HW = [['대기 모두 절반', true], ['대기 첫 박스만 평소', 'notFirst'], ['대기 모두 평소', false]];
  for (const [sn, so] of [['0.25% · 세금(1억)', { fee: 0.0025, tax: true }], ['0.25% · 세금 없음', { fee: 0.0025, tax: false }]]) {
    console.log(`-- ${sn}` + ''.padEnd(26) + PER.map(([n]) => n.padEnd(24)).join(''));
    for (const [swn, o] of [['종목 5 · 현금 · 안 갈아탐', { idle: 'cash', swap: 'none' }], ['종목 5 · 현금 · RS 가장 낮은 것', { idle: 'cash', swap: 'rsLow' }], ['종목 10 · 현금 · 안 갈아탐', { slots: 10, idle: 'cash', swap: 'none' }]])
      for (const [hn, hw] of HW) console.log(`${swn} · ${hn}`.padEnd(44) + PER.map((p) => fm(sim(R, p, { ...so, ...o, halfWait: hw }))).join(''));
  }
  // 해마다: 첫 박스만 평소 − 모두 절반(종목 5 · 현금 · RS 가장 낮은 것, 0.25% · 세금)
  const so = { fee: 0.0025, tax: true, idle: 'cash', swap: 'rsLow' };
  const a = yearly(sim(R, PER[0], { ...so, halfWait: true }).eq), b = yearly(sim(R, PER[0], { ...so, halfWait: 'notFirst' }).eq);
  const ys = [...a.keys()], diff = ys.map((y) => [y, b.get(y) - a.get(y)]).filter(([, d]) => Math.abs(d) > 0.0005);
  console.log('해마다 첫 박스만 평소 − 모두 절반(차이 0.05%p 넘는 해): ' + diff.map(([y, d]) => `${y} ${d >= 0 ? '+' : ''}${(d * 100).toFixed(1)}%p`).join(' · '));
  // 대기 때 첫 박스 건당(파는 규칙대로 끝까지): 대기 때 둘째 이후와 비교
  const one = (xs) => { const r = xs.map((e) => W0.D[e.t][e.j].c / W0.D[e.t][e.i].c - 1); return `${xs.length}건 평균 ${P(mean(r))} 중앙 ${P(med(r))} 이김 ${Math.round(100 * r.filter((v) => v > 0).length / (r.length || 1))}%`; };
  console.log(`건당(파는 규칙대로): 대기 첫 박스 ${one(wf1)} · 대기 둘째 이후 ${one(wf.filter((e) => e.n >= 2))} · 공격 첫 박스 ${one(R.EV.filter((e) => e.mk === 'go' && e.n === 1))} · 공격 둘째 이후 ${one(R.EV.filter((e) => e.mk === 'go' && e.n >= 2))}`); }
