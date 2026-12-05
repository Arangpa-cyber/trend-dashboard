// 공통 틀(backtest/lib) 확인: 예전 데이터(prices.json.gz)로 12-05 21 EMA·50일선 시험의 숫자를 그대로 다시 내는가
// node backtest/tests/26-12-05_frame_check.js   → 마지막 줄 "모두 같음"이어야 함
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, vsQ, appExit, portfolio } = require('../lib/sim.js');
const { line, sum, P } = require('../lib/stats.js');

const W = world('old'), S = state(W), A = W.A;
const M50 = {}; for (const t of W.TK) M50[t] = A.smaArr(W.D[t].map((r) => r.c), 50);

// 3층 매수 후보 상태의 날들: 돌파일(매수 범위) · 아무 날 · 50일선 눌림 첫날(앱이 이미 후보로 보이는 날 빼고, 돌파마다 한 번)
const EV = { BO: [], ANY: [], P50: [] }, p50done = {};
S.scan((x) => {
  if (x.isBO) p50done[x.t] = false;
  if (!x.inBuy) return;
  const { d, i, t, cls } = x, c = d[i].c, m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null;
  const ev = { t, i, day: x.day, rs: x.rs, tr: fixed(d, i), f60: vsQ(W, d, i, 60) };
  if (x.isBO) { if (c <= x.bo.top * 1.05) EV.BO.push(ev); return; }
  EV.ANY.push(ev);
  const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
  if (!p50done[t] && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50done[t] = true; EV.P50.push(ev); }
});

console.log('세계', W.name, W.src, '기간', W.span());
const got = {};
for (const [k, n] of [['BO', '돌파일(매수 범위)'], ['ANY', '아무 날(기준)'], ['P50', '50일선 눌림(첫날)']])
  got[k] = line(n, EV[k].map((e) => e.tr), { vs: EV[k].map((e) => e.f60) });

// 파는 때: 앱 손절선만, 최대 250일 → 자리 10개 포트폴리오
const EN = [...EV.BO, ...EV.P50];
const OUT = EN.map((e) => appExit(W, S, e.t, e.i));
const ex = sum(OUT.map((x) => x.ret)), days = OUT.reduce((s, x) => s + x.days, 0) / OUT.length;
console.log('파는 때 앱 손절선만'.padEnd(30), 'n=' + OUT.length, '| 평균', P(ex.mean), '중앙', P(ex.med), '이김', Math.round(ex.win * 100) + '%', '보유', Math.round(days) + '일');
const pf = portfolio(W, EN.map((e, k) => ({ t: e.t, day: e.day, rs: e.rs, j: OUT[k].j })));
console.log('자리 10개 포트폴리오'.padEnd(30), '연', P(pf.cagr), '최대 낙폭', P(pf.mdd), '투자 비율', Math.round(pf.inv * 100) + '%', '매매', pf.nT + '번');

// 예전 출력(backtest/tests/26-12-05_ema21.js · 26-12-05_ma50.js, 12-05 실행)
const want = [
  ['돌파일 n', got.BO.n, 120], ['돌파일 평균', P(got.BO.mean), '+10.3%'], ['돌파일 중앙', P(got.BO.med), '+0.5%'],
  ['아무 날 n', got.ANY.n, 5928], ['아무 날 평균', P(got.ANY.mean), '+9.6%'], ['아무 날 중앙', P(got.ANY.med), '-5.8%'], ['아무 날 큰10뺌', P(got.ANY.trim), '+9.1%'],
  ['50일선 눌림 n', got.P50.n, 128], ['50일선 눌림 평균', P(got.P50.mean), '+10.1%'],
  ['파는 때 평균', P(ex.mean), '+17.8%'], ['파는 때 중앙', P(ex.med), '-3.2%'], ['파는 때 보유', Math.round(days), 57],
  ['포트폴리오 연', P(pf.cagr), '+36.4%'], ['포트폴리오 낙폭', P(pf.mdd), '-31.0%'], ['포트폴리오 매매', pf.nT, 116],
];
const bad = want.filter(([, g, w]) => g !== w);
console.log(bad.length ? '다름: ' + bad.map(([n, g, w]) => `${n} ${g} (예전 ${w})`).join(' · ') : `모두 같음 (${want.length}개)`);
