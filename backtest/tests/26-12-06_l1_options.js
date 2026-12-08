// 1층 판정 세 가지를 반영하면 무엇이 바뀌나(26-12-06, 사용자 요청: 개념과 효과를 쉽게)
//   그대로    방어 = QQQ가 200일선 아래 또는 200일선 20일 −1%↓ · 대기 = 52주 최고 종가 −12% 넘게 빠진 날(선 위로 오면 바로 공격)
//   래치만    방어 같음 · 대기 = −12%에 닿으면 켜지고, 고점 −5% 안으로 돌아올 때까지 유지
//   래치+기울기 방어 = 200일선 20일 −1%↓만(200일선 아래는 방어 조건 아님) · 대기 = 래치
// 보는 것: ① QQQ 판정이 날마다 어떻게 나뉘나(공격·대기·방어 날 비율, 바뀜) ② QQQ 1층만 계좌 ③ 3층 종목 계좌(12-06 규칙: 자리 5개 · 빈 자리 현금 ·
//   RS 80+ · 주도 산업 · 박스 돌파 · 방어 때 첫 박스 · 대기 때 첫 박스는 평소 크기 · 12-06 파는 규칙)를 1층만 바꿔 다시 ④ 장면별 판정(설명 페이지용 JSON)
// node backtest/tests/26-12-06_l1_options.js [--json 경로] [--exit 6]   (--exit = 래치 끄는 기준 %, 기본 5 = 12-06 시험, 26-12-08 사용자 결정으로 앱은 6)
const { world } = require('../lib/world.js');
const { P, cagrMdd } = require('../lib/stats.js');
const SSS = require('./26-12-06_sell_short_sign.js');
const ACC = require('./26-12-06_slots5_swap_tax.js');
const B = require('../lib/data.js');

const EXIT = process.argv.includes('--exit') ? +process.argv[process.argv.indexOf('--exit') + 1] / 100 : 0.05;
const OPT = [['keep', '그대로'], ['latch', '래치만'], ['slope', '래치 + 200일선 아래 빼기']];
// 판정 배열(0 공격 · 1 대기 · 2 방어), 앱 analyzeMarket과 같은 부등호(위 = 종가 > 200일선, 하락 = 기울기 ≤ −1%, 깊음 = 종가 ≤ 고점 × 0.88)
function judge(S, kind) {
  const n = S.n, out = new Array(n).fill(null); let lat = 0;
  for (let i = 0; i < n; i++) {
    if (i < 220 || S.s200[i] == null || S.sl200[i] == null) continue;
    const above = S.c[i] > S.s200[i], falling = S.sl200[i] <= -0.01, deep = S.c[i] <= S.hi[i] * 0.88;
    if (!lat && deep) lat = 1; else if (lat && S.dd[i] > -EXIT) lat = 0;
    const stop = kind === 'slope' ? falling : !above || falling;
    const wait = kind === 'keep' ? deep : lat === 1;
    out[i] = stop ? 2 : wait ? 1 : 0;
  }
  return out;
}
const CLS = ['go', 'wait', 'stop'], WGT = [1, 0.5, 0];
const QQ = SSS.series('QQQ'), J = Object.fromEntries(OPT.map(([k]) => [k, judge(QQ, k)]));
const dayMap = (k) => new Map(QQ.t.map((d, i) => [d, J[k][i]]));

// 앱과 같은지: '그대로'가 slots5의 WG(앱 규칙)와 날마다 같아야 함
{ let diff = 0, n = 0; QQ.t.forEach((d, i) => { if (J.keep[i] == null || !ACC.WG.has(d)) return; n++; if (WGT[J.keep[i]] !== ACC.WG.get(d)) diff++; });
  console.log(`'그대로' 판정이 앱 규칙(WG)과 다른 날: ${diff}/${n}`); }

// ① 판정 나뉨: QQQ 2000-02부터
function split(k, from = '2000-02-01', to = null) {
  const a = QQ.t.findIndex((d) => d >= from), b = to ? QQ.t.findLastIndex((d) => d <= to) : QQ.n - 1, x = J[k];
  const cnt = [0, 0, 0]; let sw = 0, stopIn = 0, runs = { 1: [], 2: [] }, cur = null, len = 0;
  for (let i = a; i <= b; i++) { cnt[x[i]]++; if (i > a && x[i] !== x[i - 1]) { sw++; if (x[i] === 2) stopIn++; } if (x[i] === cur) len++; else { if (cur === 1 || cur === 2) runs[cur].push(len); cur = x[i]; len = 1; } }
  const yrs = (b - a) / 252, N = b - a + 1, medv = (v) => { const s = [...v].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  return { go: cnt[0] / N, wait: cnt[1] / N, stop: cnt[2] / N, sw: sw / yrs, stopIn: stopIn / yrs, waitRun: medv(runs[1]), stopRun: medv(runs[2]) };
}
if (!process.argv.includes('--json')) {
  console.log('\n== ① QQQ 판정 나뉨 2000-02부터 2026-12까지 (날 비율 · 1년에 바뀐 횟수 · 방어로 들어간 횟수 · 한 번 들어가면 머문 날 중앙) ==');
  for (const [k, nm] of OPT) { const s = split(k); console.log(`${nm.padEnd(24)} 공격 ${Math.round(s.go * 100)}% · 대기 ${Math.round(s.wait * 100)}% · 방어 ${Math.round(s.stop * 100)}% | 바뀜 ${s.sw.toFixed(1)}/년 · 방어 들어감 ${s.stopIn.toFixed(1)}/년 | 대기 머묾 ${s.waitRun}일 · 방어 머묾 ${s.stopRun}일`); }
  for (const [k, nm] of OPT) { const s = split(k, '2016-01-01'); console.log(`  2016부터 ${nm.padEnd(18)} 공격 ${Math.round(s.go * 100)}% · 대기 ${Math.round(s.wait * 100)}% · 방어 ${Math.round(s.stop * 100)}% | 바뀜 ${s.sw.toFixed(1)}/년`); }

  // ②③ 계좌: 1층만 바꿔 run · sim
  const W = world('new'), PER = [['2007-2026', null, null], ['2007-2018', null, '2018-12-31'], ['2019-2026', '2019-01-01', null]];
  const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
  const SET = [['수수료 0.1% · 세금 없음', { fee: 0.001, tax: false }], ['수수료 0.25% · 세금(1억)', { fee: 0.0025, tax: true }]];
  const ROWS = [['QQQ 1층만(종목 없음)', { stocks: false, idle: 'qqq1' }], ['종목 5 · 빈 자리 현금', { idle: 'cash', swap: 'none', halfWait: 'notFirst' }],
    ['종목 5 · 빈 자리 현금 · RS 낮은 것과 갈아탐', { idle: 'cash', swap: 'rsLow', halfWait: 'notFirst' }], ['종목 5 · 빈 자리 QQQ 1층', { idle: 'qqq1', swap: 'none', halfWait: 'notFirst' }]];
  const keepWG = new Map(ACC.WG);
  console.log('\n== ②③ 계좌(2007-02부터, 실제 나스닥100 구성) · 연 수익·최대 낙폭 (수익÷낙폭) ==');
  for (const [k, nm] of OPT) {
    const m = dayMap(k); ACC.WG.clear(); for (const [d, v] of m) if (v != null) ACC.WG.set(d, WGT[v]);
    const R = ACC.run(W, { mk: (d) => (m.get(d) == null ? null : CLS[m.get(d)]) });
    const byMk = { go: 0, wait: 0, stop: 0 }; R.EV.forEach((e) => byMk[e.mk]++);
    console.log(`\n-- ${nm}: 사는 후보 ${R.EV.length}건(공격 ${byMk.go} · 대기 ${byMk.wait} · 방어 첫 박스 ${byMk.stop}) --`);
    for (const [sn, so] of SET) { console.log('  ' + sn.padEnd(40) + PER.map(([p]) => p.padEnd(24)).join(''));
      for (const [rn, ro] of ROWS) { const r = PER.map((p) => ACC.sim(R, p, { ...so, ...ro })); console.log('  ' + rn.padEnd(40) + r.map(fm).join('') + (ro.stocks === false ? '' : `삼 ${r[0].buy.toFixed(1)}/년`)); } }
  }
  ACC.WG.clear(); for (const [d, v] of keepWG) ACC.WG.set(d, v);
}

// ④ 장면별 데이터(설명 페이지용): 종가 · 200일선 · 고점 −12% 선 · 고점 −5% 선 · 세 판정 · 세 계좌(장면 첫날 1, 현금 이자 · 한쪽 0.1%)
if (process.argv.includes('--json')) {
  const out = process.argv[process.argv.indexOf('--json') + 1];
  const NDX = SSS.series('^NDX'), JN = Object.fromEntries(OPT.map(([k]) => [k, judge(NDX, k)]));
  const irx = new Map(B.market().series['^IRX'].map((r) => [r[0], r[3]]));
  const EP = [
    ['now', '2026 지금', 'QQQ', '2025-10-01', null, '3월 V자 눌림과 11월 하락. 지금 판정이 세 방법에서 갈림'],
    ['2025', '2025 관세 급락', 'QQQ', '2024-11-01', '2025-09-30', '빠르게 빠지고 빠르게 회복한 V자'],
    ['2022', '2022 하락장', 'QQQ', '2021-09-01', '2023-09-29', '천천히 길게 빠진 하락 추세'],
    ['2020', '2020 코로나', 'QQQ', '2019-12-02', '2020-12-31', '한 달 만에 −28%, 바로 회복'],
    ['2018', '2018 4분기', 'QQQ', '2018-07-02', '2019-07-31', '석 달 −23%, 다음 해 회복'],
    ['2015', '2015-16 헛신호', 'QQQ', '2015-05-01', '2016-12-30', '큰 하락이 되지 않은 조정 두 번'],
    ['2008', '2008 금융위기', 'QQQ', '2007-07-02', '2009-12-31', '−54% 큰 하락 추세'],
    ['2000', '2000 닷컴', '^NDX', '1999-10-01', '2003-12-31', '−83% 가장 긴 하락'],
    ['1987', '1987 블랙 먼데이', '^NDX', '1987-06-01', '1988-12-30', '지금 방법이 가장 잘 막은 장면'],
  ];
  const r4 = (v) => (v == null ? null : Math.round(v * 100) / 100);
  const data = EP.map(([id, title, sym, from, to, note]) => {
    const S = sym === 'QQQ' ? QQ : NDX, JJ = sym === 'QQQ' ? J : JN;
    const a = S.t.findIndex((d) => d >= from), b = to ? S.t.findLastIndex((d) => d <= to) : S.n - 1;
    const eq = {}; for (const [k] of OPT) { let v = 1, last = 1; const arr = [1]; let rate = 5;
      for (let i = a; i < b; i++) { const w = WGT[JJ[k][i]]; if (i > a && w !== WGT[JJ[k][i - 1]]) v *= 1 - 0.001 * Math.abs(w - WGT[JJ[k][i - 1]]);
        const rr = irx.get(S.t[i]); if (rr != null) rate = rr; v *= 1 + w * (S.px[i + 1] / S.px[i] - 1) + (1 - w) * rate / 100 / 252; arr.push(Math.round(v * 10000) / 10000); } eq[k] = arr; }
    const sl = (x) => x.slice(a, b + 1);
    return { id, title, sym: sym === 'QQQ' ? 'QQQ' : '나스닥100', note, t: sl(S.t), c: sl(S.c).map(r4), m200: sl(S.s200).map(r4), l12: sl(S.hi).map((h) => r4(h * 0.88)), l5: sl(S.hi).map((h) => r4(h * 0.95)),
      sl200: sl(S.sl200).map((v) => Math.round(v * 10000) / 10000), st: Object.fromEntries(OPT.map(([k]) => [k, sl(JJ[k])])), eq, hold: sl(S.px).map((p, i, A) => Math.round(p / A[0] * 10000) / 10000) };
  });
  require('fs').writeFileSync(out, JSON.stringify(data));
  console.log('장면 ' + data.length + '개 → ' + out + ' (' + Math.round(require('fs').statSync(out).size / 1024) + 'KB)');
  for (const e of data) { const fin = (k) => P(e.eq[k][e.eq[k].length - 1] - 1, 0); console.log(`  ${e.title.padEnd(14)} 보유 ${P(e.hold[e.hold.length - 1] - 1, 0)} · ${OPT.map(([k, nm]) => nm.slice(0, 4) + ' ' + fin(k)).join(' · ')}`); }
}
