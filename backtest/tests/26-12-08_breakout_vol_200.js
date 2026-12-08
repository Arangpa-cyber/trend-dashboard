// 돌파일 거래량 확인을 50일 평균에서 200일 평균으로 바꾸면(26-12-08 사용자 결정: 대시보드의 거래량 기준을 모두 200일 평균으로)
// 같은 돌파(지금 3층에서 주도 산업 조건만 뺀 것 = 2단계 · RS 80+ · 공격·대기 · 피벗 +5% 안)를 두 기준으로 나눠 봄.
// 틀은 26-12-05_l3_cards.js와 같음(60일 −10% 손절 매매, 앞뒤 시기 2007-2018 / 2019-2026, 맞은 해).
// 묻는 것: ① 1.4배에 걸리는 돌파 비율이 얼마나 바뀌나 ② 200일 기준 1.4배도 50일 기준처럼 가르나 ③ 200일 기준 문턱 몇 배가 50일 1.4배와 같은 비율을 거르나
// node backtest/tests/26-12-08_breakout_vol_200.js [old]
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed } = require('../lib/sim.js');
const { sum, mean, P } = require('../lib/stats.js');

function collect(W) {
  const S = state(W), A = W.A, BO = [];
  S.scan((x) => {
    if (!x.isBO) return;
    const { t, d, i, rs } = x, c = d[i].c, top = x.bo.top;
    if (!(c <= top * 1.05) || rs == null || rs < 80 || !x.mkOk) return;
    const dd = d.slice(Math.max(0, i + 1 - W.NS), i + 1);
    BO.push({ t, day: x.day, yr: x.yr, lead: x.lead, f: fixed(d, i), v50: A.breakVol(dd, top, 50), v200: A.breakVol(dd, top, 200) });
  });
  return BO;
}

const which = process.argv[2] === 'old' ? 'old' : 'new';
const t0 = Date.now();
const BO = collect(world(which));
const vals = (a) => a.map((e) => e.f).filter((v) => v != null);
const yrs = [...new Set(BO.map((e) => e.yr))].sort();
function card(name, a, b) {
  const sa = sum(vals(a)), sb = sum(vals(b));
  let up = 0, n = 0; const miss = [];
  for (const y of yrs) { const ya = vals(a.filter((e) => e.yr === y)), yb = vals(b.filter((e) => e.yr === y)); if (ya.length < 5 || yb.length < 5) continue; n++; const df = mean(ya) - mean(yb); if (df > 0) up++; else miss.push(`${y.slice(2)}(${P(df, 0)})`); }
  const half = (f, t) => { const fa = vals(a.filter((e) => e.day >= f && e.day <= t)), fb = vals(b.filter((e) => e.day >= f && e.day <= t)); return fa.length && fb.length ? P(mean(fa) - mean(fb)) : '-'; };
  console.log(`\n■ ${name}`);
  console.log(`  A n=${sa.n} 평균 ${P(sa.mean)} 중앙 ${P(sa.med)} 이김 ${Math.round(sa.win * 100)}% | B n=${sb.n} 평균 ${P(sb.mean)} 중앙 ${P(sb.med)} 이김 ${Math.round(sb.win * 100)}%`);
  console.log(`  차이 평균 ${P(sa.mean - sb.mean)} · 중앙 ${P(sa.med - sb.med)} · 이김 ${Math.round((sa.win - sb.win) * 100)}%p · 맞은 해 ${up}/${n} · 틀린 해 ${miss.join(' ') || '없음'} · 2007-2018 ${half('2007', '2018-12-31')} · 2019-2026 ${half('2019', '2026-12-31')}`);
}

console.log(`돌파일 거래량 50일 대 200일 평균 · ${which === 'new' ? '실제 나스닥100 구성 2007-02부터' : '지금 100종목 2021-12부터'} · 2단계 · RS 80+ · 공격·대기 · 피벗 +5% 안 · 60일 −10% 매매`);
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const r = BO.map((e) => e.v200 / e.v50);
console.log(`돌파 ${BO.length}건 · 배수 중앙: 50일 ${med(BO.map((e) => e.v50)).toFixed(2)}배 · 200일 ${med(BO.map((e) => e.v200)).toFixed(2)}배 · (200일 배수 ÷ 50일 배수) 중앙 ${med(r).toFixed(2)}`);
const share = (k, th) => Math.round(BO.filter((e) => e[k] < th).length / BO.length * 100);
console.log(`1.4배 미만(주황 표시) 비율: 50일 ${share('v50', 1.4)}% · 200일 ${share('v200', 1.4)}%`);
console.log(`200일 문턱별 미만 비율: ${[1.2, 1.4, 1.6, 1.8, 2.0].map((th) => th + '배 ' + share('v200', th) + '%').join(' · ')}`);
const both = BO.filter((e) => (e.v50 >= 1.4) === (e.v200 >= 1.4)).length;
console.log(`두 기준이 같은 답(1.4배 위·아래): ${Math.round(both / BO.length * 100)}%`);

card('50일 평균 1.4배+ 대 아래(지금까지)', BO.filter((e) => e.v50 >= 1.4), BO.filter((e) => e.v50 < 1.4));
for (const th of [1.4, 1.6, 2.0]) card(`200일 평균 ${th}배+ 대 아래`, BO.filter((e) => e.v200 >= th), BO.filter((e) => e.v200 < th));
card('주도 산업 안만: 50일 1.4배+ 대 아래', BO.filter((e) => e.lead && e.v50 >= 1.4), BO.filter((e) => e.lead && e.v50 < 1.4));
card('주도 산업 안만: 200일 1.4배+ 대 아래', BO.filter((e) => e.lead && e.v200 >= 1.4), BO.filter((e) => e.lead && e.v200 < 1.4));
card('두 기준이 다른 돌파: 200일만 1.4배+(50일은 아래) 대 50일만 1.4배+(200일은 아래)',
  BO.filter((e) => e.v200 >= 1.4 && e.v50 < 1.4), BO.filter((e) => e.v50 >= 1.4 && e.v200 < 1.4));
console.log(`\n(${Math.round((Date.now() - t0) / 1000)}초)`);
