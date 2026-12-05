// 4단계 · 50·200일선 다시 논의(project-ma-revisit ②): 종목 단계(regimeOf, 200일선 위치·기울기)가 사이클마다 다음 수익을 가르는가
// 그날 구성 종목 · 아무 날(5거래일마다) · 다음 60거래일 QQQ 대비 초과 수익, 단계별 · RS 구간별
// 같이 봄: RS 80+만으로 고른 것 대 2단계 · RS 80+ (단계 조건이 RS 위에 더해 주는 것이 있나)
// node backtest/tests/26-12-05_ma200_stage.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { vsQ } = require('../lib/sim.js');
const { sum, P, mean } = require('../lib/stats.js');

function collect(W) {
  const S = state(W), EV = [];
  S.scan((x) => { if ((x.qi - W.qi0) % 5) return; const f = vsQ(W, x.d, x.i, 60); if (f == null) return; EV.push({ day: x.day, r: x.r, rs: x.rs, f }); });
  return EV;
}
const t0 = Date.now();
const OLD = collect(world('old')), NEW = collect(world('new'));
const PER = [
  ['old  지금 100종목 21-12부터 26-11', OLD],
  ['new5 실제 구성 같은 5년', NEW.filter((e) => e.day >= '2021-12-21' && e.day <= '2026-11-13')],
  ['newA 실제 구성 2007-2018', NEW.filter((e) => e.day < '2019-01-01')],
  ['newB 실제 구성 2019-2026', NEW.filter((e) => e.day >= '2019-01-01')],
  ['new  실제 구성 전체', NEW],
];
const cell = (a) => { const s = sum(a.map((e) => e.f)); return `${P(s.mean)}·${P(s.med)}(${s.n})`; };
console.log('다음 60일 QQQ 대비 평균·중앙(건수)');
for (const [name, E] of PER) {
  console.log(`\n== ${name} ==`);
  console.log('단계별   ' + [1, 2, 3, 4].map((r) => `${r}단계 ${cell(E.filter((e) => e.r === r))}`).join(' · ') + ` · 판단 안 함 ${cell(E.filter((e) => e.r == null))}`);
  const r80 = E.filter((e) => e.rs != null && e.rs >= 80);
  console.log('RS 80+   ' + `모두 ${cell(r80)} · 2단계 ${cell(r80.filter((e) => e.r === 2))} · 2단계 아님 ${cell(r80.filter((e) => e.r !== 2))}`);
  const lo = E.filter((e) => e.rs != null && e.rs < 50);
  console.log('RS 50 아래 ' + `2단계 ${cell(lo.filter((e) => e.r === 2))} · 4단계 ${cell(lo.filter((e) => e.r === 4))}`);
}
// 해마다: 2단계 − 다른 단계, RS 80+ 안에서 2단계 − 아님
console.log('\n== 해마다(실제 구성): 2단계 − 다른 단계 · RS 80+ 안 2단계 − 아님 ==');
const ys = [...new Set(NEW.map((e) => e.day.slice(0, 4)))].sort(); let p1 = 0, p2 = 0, n2 = 0; const out = [];
for (const y of ys) {
  const E = NEW.filter((e) => e.day.startsWith(y)), a = mean(E.filter((e) => e.r === 2).map((e) => e.f)) - mean(E.filter((e) => e.r != null && e.r !== 2).map((e) => e.f));
  const R = E.filter((e) => e.rs != null && e.rs >= 80), nb = R.filter((e) => e.r !== 2);
  const b = nb.length >= 20 ? mean(R.filter((e) => e.r === 2).map((e) => e.f)) - mean(nb.map((e) => e.f)) : null;
  if (a > 0) p1++; if (b != null) { n2++; if (b > 0) p2++; }
  out.push(`${y} ${P(a)} · ${b == null ? '  - ' : P(b)}`);
}
for (let k = 0; k < out.length; k += 5) console.log(out.slice(k, k + 5).join(' | '));
console.log(`2단계가 나은 해 ${p1}/${ys.length} · RS 80+ 안에서 2단계가 나은 해 ${p2}/${n2}(2단계 아닌 RS 80+가 20건 넘는 해만)`);
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
