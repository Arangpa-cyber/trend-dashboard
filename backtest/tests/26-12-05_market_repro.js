// 1층 시장 판정 41년 시험 다시 만들기(11-18·19 스크립트는 사라지고 결과만 CLAUDE.md에 있음)
// 판정대로 지수를 들고 있거나 현금: 그날 종가로 판정 → 다음 날 등락에 적용. 예전 방식 = 이자·배당 없음
// 더한 것: 현금 이자(^IRX 13주 국채) · QQQ 배당 포함 · 지금 앱 규칙(공격 1 · 대기 0.5 · 방어 0)
// node backtest/tests/26-12-05_market_repro.js
const { app } = require('../lib/world.js');
const B = require('../lib/data.js');
const { P, cagrMdd } = require('../lib/stats.js');
const A = app(), M = B.market();
const END = '2026-11-18';   // 예전 시험을 한 날과 맞춤

const irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]]));
let lastR = 0; const rate = (day) => { const v = irx.get(day); if (v != null) lastR = v; return lastR; };

// 판정(앱 analyzeMarket과 같은 규칙을 배열로): 200일선 위 · 200일선 20일 변화 −1% 넘게 하락 아님 · 52주 최고 종가 −12% 위
function signals(d) {
  const cl = d.map((r) => r.c), ma = A.smaArr(cl, 200), out = [];
  for (let i = 0; i < d.length; i++) {
    if (i < 220) { out.push(null); continue; }
    const above = cl[i] > ma[i], falling = ma[i] / ma[i - 20] - 1 <= -A.RG_FLAT;
    let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const deep = cl[i] <= hi * (1 - A.CORR_52W);
    out.push({ above, falling, deep, cls: !above || falling ? 'stop' : deep ? 'wait' : 'go' });
  }
  return out;
}
// 앱 함수와 같은지 확인(QQQ 전 기간)
function checkApp(d, sg) {
  let diff = 0;
  for (let i = 220; i < d.length; i++) if (A.analyzeMarket(d.slice(Math.max(0, i + 1 - A.DAYS_MARKET), i + 1)).cls !== sg[i].cls) diff++;
  return diff;
}

const RULES = {
  hold: () => 1,
  ma200: (s) => (s.above ? 1 : 0),
  slope: (s) => (s.above && !s.falling ? 1 : 0),
  full: (s) => (s.cls === 'go' ? 1 : 0),
  app: (s) => ({ go: 1, wait: 0.5, stop: 0 })[s.cls],
};
// w = 들고 있는 비율, 나머지는 현금(cash = true면 이자). price(i) = 그날 값(배당 포함이면 adj)
function run(d, sg, rule, { cash = false, price = null, from = null, to = END } = {}) {
  const px = price || ((i) => d[i].c);
  let i0 = sg.findIndex((s) => s); if (from) i0 = Math.max(i0, d.findIndex((r) => r.t >= from));
  let v = 1; const eq = [1];
  for (let i = i0; i + 1 < d.length && d[i + 1].t <= to; i++) {
    const w = RULES[rule](sg[i]), r = px(i + 1) / px(i) - 1, c = cash ? rate(d[i].t) / 100 / 252 : 0;
    v *= 1 + w * r + (1 - w) * c; eq.push(v);
  }
  return { ...cagrMdd(eq), from: d[i0].t };
}

const toD = (s, from) => B.toD(M.series[s].filter((r) => !from || r[0] >= from));
const NDX = toD('^NDX'), IXIC = toD('^IXIC', '1985-01-01'), QQQ = toD('QQQ');
const qAdj = new Map(M.adj.QQQ.map(([t, v]) => [t, v]));
const SG = { NDX: signals(NDX), IXIC: signals(IXIC), QQQ: signals(QQQ) };
console.log('앱 analyzeMarket과 판정이 다른 날(QQQ 전 기간):', checkApp(QQQ, SG.QQQ));

const fmt = (r) => P(r.cagr) + '·' + P(r.mdd);
const want = { 'NDX hold': '+14.1%·-82.9%', 'NDX ma200': '+11.3%·-58.6%', 'NDX slope': '+12.0%·-42.2%', 'NDX full': '+11.8%·-25.3%', 'IXIC full': '+10.9%·-23.7%', 'QQQ full': '+7.9%·-21.3%' };
const NAMES = { hold: '그냥 보유', ma200: '200일선만', slope: '+ 기울기', full: '+ 52주 고점 −12% (공격만)', app: '지금 앱(대기 절반)' };
const bad = [];
for (const [k, d] of [['NDX', NDX], ['IXIC', IXIC], ['QQQ', QQQ]]) {
  console.log(`\n== ${k} (${run(d, SG[k], 'hold').from}부터 ${END}까지) 연 수익·최대 낙폭 ==`);
  console.log('규칙'.padEnd(24), '예전 방식(이자·배당 없음)'.padEnd(20), '현금 이자', k === 'QQQ' ? '  이자 + 배당' : '');
  for (const rule of Object.keys(RULES)) {
    const a = run(d, SG[k], rule), b = run(d, SG[k], rule, { cash: true });
    let s = NAMES[rule].padEnd(24) + ' ' + fmt(a).padEnd(20) + ' ' + fmt(b);
    if (k === 'QQQ') s += '  ' + fmt(run(d, SG[k], rule, { cash: true, price: (i) => qAdj.get(d[i].t) }));
    const w = want[k + ' ' + rule];
    if (w) { s += '   (예전 ' + w + ')'; const [wc, wm] = w.split('·'); bad.push([P(a.mdd) === wm, Math.abs(a.cagr * 100 - parseFloat(wc))]); }
    console.log(s);
  }
}
console.log('\n== 나스닥100 시기별(예전 방식) ==');
for (const [f, t] of [['2000-01-01', '2009-12-31'], ['2010-01-01', '2019-12-31'], ['2020-01-01', END]])
  console.log(f.slice(0, 4) + '-' + t.slice(0, 4), Object.keys(RULES).map((r) => NAMES[r] + ' ' + fmt(run(NDX, SG.NDX, r, { from: f, to: t }))).join(' · '));
// 예전 스크립트의 시작·끝 날짜와 1년 세는 법이 기록에 없어 전체 연 수익은 조금 다를 수 있음. 낙폭·시기별 숫자로 판정이 같은지 봄
console.log(`\n예전과 비교: 최대 낙폭 같음 ${bad.filter((b) => b[0]).length}/${bad.length} · 전체 연 수익 차이 최대 ${Math.max(...bad.map((b) => b[1])).toFixed(1)}%p` +
  ' (시기별 2000-2009 +3.8%·−21.9% · 2020-2026 공격만 13.6% 대 기울기 15.9%도 예전 기록과 비교)');
