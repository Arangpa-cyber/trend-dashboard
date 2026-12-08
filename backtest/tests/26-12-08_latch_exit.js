// 래치 끄는 기준을 왜 −5%로? (26-12-08, 사용자 질문) — 지금 앱 판정(방어 = 200일선 20일 −1%↓만 · 대기 = −12%에 켜고 −h% 안에서 끔 · 대기 절반)에서 h만 바꿔 봄
// 결론: −5%는 최적값을 찾아 정한 값이 아님(12-06 시험은 −5%와 −8% 두 개만 비교). 다시 재 보니 −4%에서 −8%까지 평평한 언덕(41년 수익÷낙폭 0.52-0.53),
//   고점 쪽(−3% · −2% · −0.5%)으로 갈수록 대기가 길어져 모든 기간에서 나빠지고, −10%는 2016-2026 · QQQ에서 나빠짐. −5%는 언덕 안이라 그대로 둠(−6·−7%와 차이는 잡음 수준).
//   바로잡기: 12-06에 "래치는 모든 시기에서 같거나 나음"은 예전 방어(200일선 아래 포함)에 더했을 때. 지금 방어(기울기만)에서는 래치 없음 대비
//   1996-2005 · 2016-2026 · QQQ에서 낫고(QQQ 0.43 → 0.55, 2016-2026 0.56 → 0.75) 1986-1995(0.51 → 0.47) · 나스닥 종합 1972-1984(0.60 → 0.56)에서 못함, 41년은 같음(0.53).
//   래치의 확실한 몫은 바뀜 감소(41년 1년 5.6번 → 1.9번).
// 26-12-08 사용자 결정: −6%(−12%의 절반)로 바꿈. 아래 ②가 도움말 '2026-12-06 바꿈' 표를 −6%로 다시 잰 것(나스닥100 41년 +14.8%·−27.7% 2.0번 · QQQ +11.5%·−20.9%).
//   세금·수수료 0.25% QQQ 2007-2026과 3층 종목 계좌는 `node backtest/tests/26-12-06_l1_options.js --exit 6`(+11.5%·−26.5% · 계좌 0.40 그대로).
// node backtest/tests/26-12-08_latch_exit.js
const SSS = require('./26-12-06_sell_short_sign.js');
const NDX = SSS.series('^NDX'), IXIC = SSS.series('^IXIC'), QQQ = SSS.series('QQQ');
function W(S, h) { // h = null: 래치 없음(−12% 선 위로 오면 바로 끝)
  const w = new Float64Array(S.n); let lat = 0;
  for (let i = 0; i < S.n; i++) {
    if (S.s200[i] == null || S.sl200[i] == null || S.hi[i] == null) { w[i] = 1; continue; }
    const deep = S.c[i] <= S.hi[i] * 0.88;
    if (h == null) lat = deep ? 1 : 0; else if (!lat && deep) lat = 1; else if (lat && S.dd[i] > -h / 100) lat = 0;
    w[i] = S.sl200[i] <= -0.01 ? 0 : lat ? 0.5 : 1;
  }
  return w;
}
const PER = [['나스닥100 41년', NDX, null, null], ['1986-1995', NDX, null, '1995-12-31'], ['1996-2005', NDX, '1996-01-01', '2005-12-31'], ['2006-2015', NDX, '2006-01-01', '2015-12-31'],
  ['2016-2026', NDX, '2016-01-01', null], ['종합 1972-84', IXIC, '1972-03-01', '1984-12-31'], ['QQQ 2000-26', QQQ, '2000-02-01', null]];
const P = (x) => (x * 100).toFixed(1);
const HS = [null, 10, 8, 7, 6, 5, 4, 3, 2, 0.5];
console.log('끄는 기준'.padEnd(10) + PER.map((p) => p[0].padEnd(20)).join('') + '바뀜/년(41년) · 대기 날%(41년) | 다음 날 종가 41년 | 수수료 0.25% 41년');
for (const h of HS) {
  const r = PER.map(([, S, a, b]) => SSS.run(S, W(S, h), a, b));
  const w41 = W(NDX, h); const a = SSS.idx(NDX, null), b = SSS.idx(NDX, null, true); let wd = 0; for (let i = a; i < b; i++) if (w41[i] === 0.5) wd++;
  const late = SSS.run(NDX, w41, null, null, { delay: 1 }), c25 = SSS.run(NDX, w41, null, null, { cost: 0.0025 });
  console.log((h == null ? '래치 없음' : `−${h}%`).padEnd(10) + r.map((x) => `${P(x.cagr)}·${P(x.mdd)} ${x.ratio.toFixed(2)}`.padEnd(20)).join('') +
    `${r[0].flips.toFixed(1)} · ${(wd / (b - a) * 100).toFixed(0)}% | ${P(late.cagr)}·${P(late.mdd)} ${late.ratio.toFixed(2)} | ${P(c25.cagr)}·${P(c25.mdd)} ${c25.ratio.toFixed(2)}`);
}

// ② 26-12-08 사용자 결정: −6%(−12%의 절반)로 바꿈. 도움말 '2026-12-06 바꿈' 표를 다시 잼: 예전(방어 = 200일선 아래 또는 기울기 −1%↓ · 대기 = −12% 아래인 날만) 대 래치 −5% 대 −6%
function Wold(S) { const w = new Float64Array(S.n);
  for (let i = 0; i < S.n; i++) { if (S.s200[i] == null || S.sl200[i] == null || S.hi[i] == null) { w[i] = 1; continue; }
    w[i] = !(S.c[i] > S.s200[i]) || S.sl200[i] <= -0.01 ? 0 : S.c[i] <= S.hi[i] * 0.88 ? 0.5 : 1; } return w; }
console.log('\n== ② 예전 · 지금(−5%) · 바꿈(−6%) — 연 수익·최대 낙폭 수익÷낙폭 (바뀜/년) ==');
for (const [nm, S, a, b] of PER) {
  const f = (w) => { const x = SSS.run(S, w, a, b); return `${P(x.cagr)}·${P(x.mdd)} ${x.ratio.toFixed(2)} (${x.flips.toFixed(1)})`.padEnd(26); };
  console.log(nm.padEnd(16) + f(Wold(S)) + f(W(S, 5)) + f(W(S, 6)));
}
