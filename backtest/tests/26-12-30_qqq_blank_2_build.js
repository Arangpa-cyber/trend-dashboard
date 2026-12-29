// 26-12-30: QQQ 하나만 사고파는 전략 뼈대를 한꺼번에 견줌 (앞 시험 _1_edges 에서 잰 재료 셋: 추세 = 흔들림을 가름 · 흔들림은 이어짐 · 약하게 끝난 날 뒤 되돌림)
// 1등 숫자를 고르지 않고 뼈대마다 숫자를 모두 돌려 평균과 가장 나쁜 값을 봄. 숫자 후보는 돌리기 전에 정함:
//   추세 T = 100 · 150 · 200 · 250일선 × 여유 0 · 2% (8) / 흔들림 V = 목표 연 12 · 16 · 20% × 지난 20 · 40 · 60일 (9) / 되돌림 R = 사는 신호 4 × 5일 평균 위에서 팔기 (4)
// 신호는 그날 종가, 사고파는 것은 다음 날 시가, 비용 한쪽 0.1%(따로 0.25%), 현금은 3개월 국채 이자, 빚 없음, 몫 차이 10%p 안이면 그냥 둠
// 상장일(1999-03-10)부터 돌리려고 평균선 준비에만 나스닥100 지수를 앞에 이어 씀. 실행: node backtest/tests/26-12-30_qqq_blank_2_build.js
const X = require('../lib/qqq.js'), Q = require('../lib/qqq_rules.js'), S = X.loadWarm(), { P } = X, a = S.i0, b = S.n, Z = Q.zip;
const at = (d) => { const i = S.day.findIndex((x) => x >= d); return i < 0 ? b : i; }, SEG = [[a, at('2003')], [at('2003'), at('2010')], [at('2010'), at('2020')], [at('2020'), b]], SL = '1999-2002 · 2003-2009 · 2010-2019 · 2020-지금';
const T = [100, 150, 200, 250].flatMap((k) => [0, 0.02].map((g) => [`${k}일선${g ? ' 2%' : ''}`, Q.trend(S, k, g)])), V = [0.12, 0.16, 0.2].flatMap((t) => [20, 40, 60].map((k) => [`목표 ${t * 100}% ${k}일`, Q.volw(S, t, k)])), R = Object.keys(Q.ENTRY).map((e) => [e, Q.dip(S, e, 'ma5')]);
const x2 = (A, B, f) => A.flatMap(([p, u]) => B.map(([q, w]) => [`${p} · ${q}`, Z(f, u, w)])), x3 = (f) => T.flatMap(([p, u]) => V.flatMap(([q, w]) => R.map(([s, y]) => [`${p} · ${q} · ${s}`, Z(f, u, w, y)])));
const one = S.c.map(() => 1), FAM = {
  '늘 보유': [['', one]], '화면 1층': [['', Q.layer1(S)]], 'T 추세만': T, 'V 흔들림만': V, 'R 되돌림만': R,
  'T×V 추세 위에서 흔들림만큼': x2(T, V, (t, v) => t * v), 'T 아니면 R(추세 아래서는 되돌림만)': x2(T, R, (t, r) => Math.max(t, r)), 'V + R 절반 더함': x2(V, R, (v, r) => Math.min(1, v + 0.5 * r)),
  'T×V, 아니면 R×V': x3((t, v, r) => v * Math.max(t, r)), 'T×V + R 절반': x3((t, v, r) => Math.min(1, t * v + 0.5 * r)), '(T+V)/2': x2(T, V, (t, v) => (t + v) / 2), '(T+V+R)/3': x3((t, v, r) => (t + v + r) / 3) };
const mean = (z) => z.reduce((p, q) => p + q, 0) / z.length, res = {}; let cnt = 0;
for (const f in FAM) res[f] = FAM[f].map(([lb, w]) => { cnt++; const r = X.account(S, w, { from: a, to: b }), r25 = X.account(S, w, { from: a, to: b, cost: 0.0025 }), rx = X.account(S, w, { from: a, to: b, cost: 0.0025, tax: 0.22 }); return { lb, w, r, all: X.stat(r.eq, S, a, b), m: X.atMdd(r.eq, S, a, b), seg: SEG.map(([p, q]) => X.stat(r.eq, S, p, q)), c25: X.stat(r25.eq, S, a, b), tx: X.stat(rx.eq, S, a, b), l10: X.stat(r.eq, S, at('2010'), b), l03: X.stat(r.eq, S, at('2003'), b) }; });
if (require.main === module) {
  console.log(`QQQ ${S.day[a]}부터 ${S.day[b - 1]}까지 · 뼈대 ${Object.keys(FAM).length}개 · 조합 ${cnt}개`);
  console.log(`\n== 뼈대마다 평균: 연 수익/최대 낙폭 (가장 나쁜 낙폭) · 점수(현금보다 더 번 수익 ÷ 흔들림) · 낙폭 −20%로 맞춘 연 수익 | 구간 점수 ${SL} | 평균 보유 몫 · 1년에 사고판 횟수 | 비용 0.25% · 거기에 세금 22%`);
  for (const f in res) { const z = res[f], g = (h) => mean(z.map(h)); console.log(`${f} (${z.length}): ${P(g((x) => x.all.cagr))}/${P(g((x) => x.all.mdd))} (${P(Math.min(...z.map((x) => x.all.mdd)))}) · ${g((x) => x.all.sh).toFixed(2)} · ${P(g((x) => x.m.cagr))} | ${SEG.map((_, k) => g((x) => x.seg[k].sh).toFixed(2)).join(' · ')} | ${Math.round(100 * g((x) => x.r.exp))}% · ${g((x) => x.r.nt).toFixed(0)}번 | ${P(g((x) => x.c25.cagr))}/${P(g((x) => x.c25.mdd))} · ${P(g((x) => x.tx.cagr))}/${P(g((x) => x.tx.mdd))}`); }
  console.log('\n== 시작이 언제냐에 따라(뼈대 평균, 연 수익/낙폭): 상장일부터 | 2003년부터 | 2010년부터'); for (const f in res) { const g = (h) => mean(res[f].map(h)); console.log(`${f}: ${P(g((x) => x.all.cagr))}/${P(g((x) => x.all.mdd))} | ${P(g((x) => x.l03.cagr))}/${P(g((x) => x.l03.mdd))} | ${P(g((x) => x.l10.cagr))}/${P(g((x) => x.l10.mdd))}`); }
  console.log('\n== 재료 하나하나'); for (const f of ['T 추세만', 'V 흔들림만', 'R 되돌림만']) for (const x of res[f]) console.log(`   ${f} ${x.lb}: ${P(x.all.cagr)}/${P(x.all.mdd)} · ${x.all.sh.toFixed(2)} · ${P(x.m.cagr)} | ${x.seg.map((s) => s.sh.toFixed(2)).join(' · ')} | ${Math.round(100 * x.r.exp)}% · ${x.r.nt.toFixed(0)}번 | 0.25% ${P(x.c25.cagr)}/${P(x.c25.mdd)}`);
}
module.exports = { S, a, b, SEG, SL, T, V, R, FAM, res, at, mean };
