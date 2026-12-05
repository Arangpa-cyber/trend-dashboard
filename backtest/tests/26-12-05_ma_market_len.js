// 50·200일선 다시 논의(project-ma-revisit): 1층 판정의 200일선은 "200"이라서 좋은가, 긴 평균이면 다 비슷한가, 빼면 어떤가
// 1층 규칙(평균선 위 · 평균선 20일 변화 −1% 넘게 하락 아님 · 52주 최고 종가 −12% 위) 그대로 두고 평균선 길이만 바꿈
// 지금 앱 규칙(공격 1 · 대기 0.5 · 방어 0, 현금 이자 ^IRX) · 나스닥100(^NDX 1985-10부터) · 나스닥 종합(^IXIC 1985부터)
// 같이 봄: 평균선 없이 52주 고점 −12%만 · 평균선만(−12% 없이) · 1년에 판정이 몇 번 바뀌나 · 시기별(사이클마다 같은 순서인가)
// node backtest/tests/26-12-05_ma_market_len.js
const { app } = require('../lib/world.js');
const B = require('../lib/data.js');
const { P, cagrMdd } = require('../lib/stats.js');
const A = app(), M = B.market();

const irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]]));
let lastR = 0; const rate = (day) => { const v = irx.get(day); if (v != null) lastR = v; return lastR; };

// n = 평균선 길이(0이면 평균선 조건 없음), deepOn = 52주 고점 −12% 조건 사용
function signals(d, n, deepOn = true) {
  const cl = d.map((r) => r.c), ma = n ? A.smaArr(cl, n) : null, out = [];
  for (let i = 0; i < d.length; i++) {
    if (i < 272) { out.push(null); continue; }   // 250일선 + 20일 기울기 + 여유: 모든 길이를 같은 날부터 시작
    const above = !n || cl[i] > ma[i], falling = n ? ma[i] / ma[i - 20] - 1 <= -A.RG_FLAT : false;
    let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const deep = deepOn && cl[i] <= hi * (1 - A.CORR_52W);
    out.push(!above || falling ? 'stop' : deep ? 'wait' : 'go');
  }
  return out;
}
const W = { go: 1, wait: 0.5, stop: 0 };
function run(d, sg, from, to) {
  let i0 = sg.findIndex((s) => s); if (from) i0 = Math.max(i0, d.findIndex((r) => r.t >= from));
  let v = 1, sw = 0, n = 0; const eq = [1];
  for (let i = i0; i + 1 < d.length && (!to || d[i + 1].t <= to); i++) {
    const w = W[sg[i]], r = d[i + 1].c / d[i].c - 1;
    v *= 1 + w * r + (1 - w) * rate(d[i].t) / 100 / 252; eq.push(v); n++;
    if (i > i0 && sg[i] !== sg[i - 1]) sw++;
  }
  const s = cagrMdd(eq); return { ...s, sw: sw / (n / 252), ratio: s.cagr / -s.mdd };
}
function hold(d, sg, from, to) {
  let i0 = sg.findIndex((s) => s); if (from) i0 = Math.max(i0, d.findIndex((r) => r.t >= from));
  const eq = [1]; for (let i = i0; i + 1 < d.length && (!to || d[i + 1].t <= to); i++) eq.push(eq[eq.length - 1] * d[i + 1].c / d[i].c);
  const s = cagrMdd(eq); return { ...s, sw: 0, ratio: s.cagr / -s.mdd };
}

const toD = (s) => B.toD(M.series[s].filter((r) => r[0] >= '1985-01-01'));
const IDX = { '나스닥100': toD('^NDX'), '나스닥 종합': toD('^IXIC') };
const LENS = [50, 100, 150, 200, 250];
const ROWS = [['평균선 없음 · 52주 −12%만', 0, true], ...LENS.map((n) => [`${n}일선 + 기울기 + 52주 −12%`, n, true]), ...[150, 200].map((n) => [`${n}일선 + 기울기만(−12% 없음)`, n, false])];
const PERIODS = [[null, null, '전체'], ['1985-01-01', '1999-12-31', '1985-1999'], ['2000-01-01', '2009-12-31', '2000-2009'], ['2010-01-01', '2019-12-31', '2010-2019'], ['2020-01-01', null, '2020-2026']];
const f = (r) => `${P(r.cagr)}·${P(r.mdd)} (${r.ratio.toFixed(2)})`;

for (const [nm, d] of Object.entries(IDX)) {
  console.log(`\n== ${nm} ${d[272].t}부터 ${d[d.length - 1].t}까지 · 지금 앱 규칙(대기 절반, 현금 이자) · 연 수익·최대 낙폭 (수익÷낙폭) · 1년에 바뀐 횟수 ==`);
  const SG = ROWS.map(([, n, dp]) => signals(d, n, dp));
  console.log('규칙'.padEnd(26) + PERIODS.map((p) => p[2].padEnd(28)).join('') + '바뀜/년');
  console.log('그냥 보유'.padEnd(26) + PERIODS.map(([a, b]) => f(hold(d, SG[0], a, b)).padEnd(28)).join(''));
  ROWS.forEach(([name], k) => console.log(name.padEnd(26) + PERIODS.map(([a, b]) => f(run(d, SG[k], a, b)).padEnd(28)).join('') + run(d, SG[k]).sw.toFixed(1)));
}
