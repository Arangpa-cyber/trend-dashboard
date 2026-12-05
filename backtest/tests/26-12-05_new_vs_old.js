// 새 데이터 확인: 같은 틀을 두 데이터에 돌림
// ① 같은 5년(2021-12-21부터 2026-11-13까지): 지금 100종목(생존 종목만) 대 그날 실제 나스닥100 구성
// ② 새 데이터 2007-02부터: 해마다 (판단은 4단계에서. 여기서는 틀이 긴 기간에서 도는지와 대략의 모양만)
// 상태 = 2단계 · RS 80+ · 시장 공격·대기. 주도 산업 조건은 뺌(이 시험 때는 옛 종목 산업을 아직 안 정함, 다시 돌려도 숫자 같음)
// node backtest/tests/26-12-05_new_vs_old.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, vsQ } = require('../lib/sim.js');
const { line, byYear, halves, P } = require('../lib/stats.js');
const B = require('../lib/data.js');
const CUR = new Set(require('../lib/world.js').app().UNIVERSE.flatMap(([, it]) => it.map(([t]) => t)));   // 지금 나스닥100(UNIVERSE)

function collect(W) {
  const S = state(W), EV = { BO: [], ANY: [] };
  S.scan((x) => {
    if (!(x.r === 2 && x.rs != null && x.rs >= 80 && x.mkOk)) return;
    const c = x.d[x.i].c, ev = { t: x.t, day: x.day, tr: fixed(x.d, x.i), f60: vsQ(W, x.d, x.i, 60), cur: CUR.has(x.t), mem: B.isMember(x.t, x.day) };
    if (x.isBO && c <= x.bo.top * 1.05) EV.BO.push(ev);
    EV.ANY.push(ev);
  });
  return EV;
}

const FROM = '2021-12-21', TO = '2026-11-13';
const O = collect(world('old')), N5 = collect(world('new', { from: FROM, to: TO }));
console.log(`== ① 같은 5년(${FROM}부터 ${TO}까지) · 2단계 · RS 80+ · 공격·대기 · 60일 −10% 손절 ==`);
line('지금 100종목 · 돌파(매수 범위)', O.BO.map((e) => e.tr), { vs: O.BO.map((e) => e.f60), width: 36 });
line('그날 실제 구성 · 돌파(매수 범위)', N5.BO.map((e) => e.tr), { vs: N5.BO.map((e) => e.f60), width: 36 });
line('  그중 지금은 빠진 종목', N5.BO.filter((e) => !e.cur).map((e) => e.tr), { width: 36 });
line('지금 100종목 · 아무 날', O.ANY.map((e) => e.tr), { vs: O.ANY.map((e) => e.f60), width: 36 });
line('그날 실제 구성 · 아무 날', N5.ANY.map((e) => e.tr), { vs: N5.ANY.map((e) => e.f60), width: 36 });
line('  그중 지금은 빠진 종목', N5.ANY.filter((e) => !e.cur).map((e) => e.tr), { width: 36 });
console.log('-- 지금 100종목을 그날 나스닥100에 있었나로 나눔(없던 날 = 나중에 편입된 종목의 편입 전)');
line('돌파 · 그날 구성 종목', O.BO.filter((e) => e.mem).map((e) => e.tr), { width: 36 });
line('돌파 · 그날은 아직 편입 전', O.BO.filter((e) => !e.mem).map((e) => e.tr), { width: 36 });
line('아무 날 · 그날 구성 종목', O.ANY.filter((e) => e.mem).map((e) => e.tr), { width: 36 });
line('아무 날 · 그날은 아직 편입 전', O.ANY.filter((e) => !e.mem).map((e) => e.tr), { width: 36 });
console.log('  편입 전 돌파 종목:', [...new Set(O.BO.filter((e) => !e.mem).map((e) => e.t))].join(' '));

const WN = world('new'), N = collect(WN);
console.log(`\n== ② 새 데이터 ${WN.span()} · 같은 상태 ==`);
line('돌파(매수 범위)', N.BO.map((e) => e.tr), { vs: N.BO.map((e) => e.f60), width: 36 });
line('아무 날', N.ANY.map((e) => e.tr), { vs: N.ANY.map((e) => e.f60), width: 36 });
process.stdout.write('돌파 해마다 평균(건수): '); byYear(N.BO, (e) => e.tr);
process.stdout.write('아무 날 해마다 평균(건수): '); byYear(N.ANY, (e) => e.tr);
const [h1, h2, mid] = halves(N.BO, (e) => e.tr);
console.log(`돌파 앞 절반(${mid} 전) ${P(h1.mean)} 중앙 ${P(h1.med)} (${h1.n}) · 뒤 절반 ${P(h2.mean)} 중앙 ${P(h2.med)} (${h2.n})`);
