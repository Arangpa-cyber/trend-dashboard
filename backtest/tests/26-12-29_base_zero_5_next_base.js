// 26-12-29: 제로베이스 베이스 정의 5 — 베이스를 넘은 날 사서 '다음 베이스가 생길 때까지'의 상승만 가져가면 돈이 되나 (사용자 전략)
// 사용자 반론: "베이스가 있다"로 종목을 고르자는 것이 아니라, 베이스를 상향 돌파한 종목이 다음 베이스를 만들 때까지의 상승을 수익화하자는 것
// 정의(사는 쪽과 파는 쪽이 같은 말을 씀, N = 쉼으로 치는 거래일)
//   돌파   종가가 최근 126일 최고 종가를 넘음 · 그 꼭대기 뒤 N일 넘게 쉬었음 → 그날 종가에 삼
//   다음 베이스  산 뒤 최고 종가를 N일 동안 못 넘음 → N일째 종가에 팖(꼭대기는 지나고 나서야 알 수 있으니 확인된 날에 팖)
//   실패한 돌파  새 고점을 못 만들고 N일이 지나거나 종가가 산 값 −10% 아래 → 팖. 모두 넣음
// N = 15(화면 최소 베이스 기간)를 본 시험으로 미리 정하고 10 · 20 · 30은 결과가 고른지만 봄
// 검증 질문:
//   1) 돌파 → 다음 꼭대기까지(지나고 나서 본 상승)와 실제로 판 값의 차이 · 실패한 돌파의 비율
//   2) 같은 날수 동안 같은 돈을 구성 종목 전체에 나눠 둔 것보다 나은가(비용 왕복 0.5%, 기회비용까지 셈) → 기간 틀 판정
//   3) 쉬기 전 상승 폭 · N을 바꾸면
//   4) 돈이 '돌파 뒤 상승 구간'에 있을 때와 '베이스 구간'에 있을 때의 하루 효율(가설의 핵심: 상승 구간만 골라 타기)
//   5) 자리 5 · 10개 계좌: 다음 베이스에서 팔기 대 베이스를 견디며 들고 가기(최고 종가 −20% · −25% · 화면 규칙)
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_base_zero_5_next_base.js
const { compare, verdict, acct, SEGS, inSeg } = require('../lib/periods.js');
const { mean, med, P } = require('../lib/stats.js');
const U = require('./26-12-29_base52_unify.js');
const COST = 0.005, pc = (a, f) => Math.round((100 * a.filter(f).length) / a.length) + '%';

function prep(nm) {
  const B = U.build(nm, { lead: false, rsMin: 0 }), W = B.W, C = {};
  for (const t of W.TK) C[t] = W.D[t].map((r) => r.c);
  // 같은 돈을 구성 종목 전체에 나눠 둔 지수(날마다 같은 비중)
  const M = new Array(W.Q.length).fill(1), R = W.Q.map(() => [0, 0]);
  for (const t of W.TK) for (let i = 1; i < C[t].length; i++) { const q = W.qIdx[W.D[t][i].t]; if (q == null || q < W.qi0 || !W.isMem(t, W.D[t][i - 1].t)) continue; R[q][0] += C[t][i] / C[t][i - 1] - 1; R[q][1]++; }
  for (let q = 1; q < M.length; q++) M[q] = M[q - 1] * (1 + (R[q][1] ? R[q][0] / R[q][1] : 0));
  return { nm, which: nm === 'sp' ? 'sp' : 'ndx', B, W, C, M, R };
}
const mOf = (Z, t, i) => { let q = Z.W.qIdx[Z.W.D[t][i].t]; return q == null ? null : Z.M[q]; };
// 산 날 i 뒤 다음 베이스(최고 종가를 N일 못 넘음) 또는 −stop 에서 팖
function toNext(c, i, N, stop) { let pk = i; for (let j = i + 1; j < c.length; j++) { if (c[j] > c[pk]) pk = j; if (stop && c[j] < c[i] * (1 - stop)) return { x: j, pk, why: 'stop' }; if (j - pk >= N) return { x: j, pk, why: 'base' }; } return { x: c.length - 1, pk, why: 'open' }; }
const trail = (c, i, T, stop) => { let mx = c[i]; for (let j = i + 1; j < c.length; j++) { mx = Math.max(mx, c[j]); if (c[j] < mx * (1 - T) || c[j] < c[i] * (1 - stop)) return { x: j }; } return { x: c.length - 1 }; };
function events(Z, N, stop = 0.1) {
  const { W, C, B } = Z, out = [], from = W.Q[W.qi0].t;
  for (const t of W.TK) { const c = C[t], d = W.D[t];
    for (let i = 252; i < c.length - 1; i++) { const day = d[i].t; if (day < from || !W.isMem(t, day) || c[i] <= c[i - 1]) continue;
      let q = i - 126; for (let k = i - 126; k < i; k++) if (c[k] >= c[q]) q = k; if (!(c[i] > c[q]) || i - q < N) continue;
      let m = Infinity; for (let k = Math.max(0, q - 126); k <= q; k++) if (c[k] < m) m = c[k];
      const e = toNext(c, i, N, stop), m0 = mOf(Z, t, i), m1 = mOf(Z, t, e.x), ret = c[e.x] / c[i] - 1 - COST, qi = W.qIdx[day], rs = B.S.RSd[qi] ? B.S.RSd[qi][t] : null;
      out.push({ t, i, day, en: c[i], exitI: e.x, ret, ex: m0 && m1 ? ret - (m1 / m0 - 1) : null, days: e.x - i, top: c[e.pk] / c[i] - 1, why: e.why, age: i - q, adv: c[q] / m - 1, rs: rs == null ? 0 : rs, mk: 'go', first: true, next: e.pk > i }); } }
  return out;
}
const N0 = 15, ZN = prep('new'), ZS = prep('sp'), EN = events(ZN, N0), ES = events(ZS, N0);

console.log(`== 1. 지나고 나서 본 상승 대 실제로 판 값 (N = ${N0}일, 산 값 −10% 손절)`);
for (const [Z, E] of [[ZN, EN], [ZS, ES]]) for (const s of [...SEGS[Z.which], ['전체', '0', '9999']]) { const z = E.filter((e) => inSeg(e, s)), r = z.map((e) => e.ret), w = r.filter((x) => x > 0), l = r.filter((x) => x <= 0);
  console.log(`${Z.nm === 'sp' ? 'S&P 500' : '나스닥100'} ${s[0]} n${z.length} | 꼭대기까지 평균 ${P(mean(z.map((e) => e.top)))} → 실제 ${P(mean(r))} 중앙 ${P(med(r))} · 이김 ${pc(r, (x) => x > 0)}(평균 ${P(mean(w))}) 짐(평균 ${P(mean(l))}) · 새 고점 못 만듦 ${pc(z, (e) => !e.next)} · −10% 손절 ${pc(z, (e) => e.why === 'stop')} · +20% 넘게 번 것 ${pc(r, (x) => x >= 0.2)} · 보유 중앙 ${med(z.map((e) => e.days))}일 | 같은 날수 시장보다 ${P(mean(z.filter((e) => e.ex != null).map((e) => e.ex)))}`); }

console.log('\n== 2. 기간 틀 판정: 같은 날수 동안 시장(구성 종목 같은 비중)보다 더 번 몫, 비용 뺀 뒤');
const both = (nm, a, b, A0 = null, B0 = null) => { const n = compare(nm, a, A0, { val: 'ex' }), s = compare(nm, b, B0, { val: 'ex', which: 'sp' }); console.log('→ ' + verdict(n, s)); };
both('돌파 → 다음 베이스', EN, ES);

console.log('\n== 3. 쉬기 전 상승 폭 · N을 바꾸면');
for (const [a, b] of [[0, 0.2], [0.2, 0.4], [0.4, 0.8], [0.8, 99]]) both(`상승 ${P(a, 0)}에서 ${b > 9 ? '위' : P(b, 0)}`, EN.filter((e) => e.adv >= a && e.adv < b), ES.filter((e) => e.adv >= a && e.adv < b));
for (const N of [10, 20, 30]) both(`N ${N}일`, events(ZN, N), events(ZS, N));
both('N 15일 · −10% 손절 없음', events(ZN, N0, 0), events(ZS, N0, 0));

console.log('\n== 3-2. 베이스를 더 빨리 알아채거나(3 · 5일) 목표가에 먼저 팔면(못 닿으면 다음 베이스에서)');
const early = (Z, E, g) => E.map((e) => { const x = g(Z.C[e.t], e), m0 = mOf(Z, e.t, e.i), m1 = mOf(Z, e.t, x), ret = Z.C[e.t][x] / e.en - 1 - COST; return { ...e, exitI: x, ret, ex: m0 && m1 ? ret - (m1 / m0 - 1) : null }; });
const goal = (T) => (c, e) => { for (let j = e.i + 1; j <= e.exitI; j++) if (c[j] >= e.en * (1 + T)) return j; return e.exitI; };
for (const [lb, g] of [['꼭대기 뒤 3일', (c, e) => toNext(c, e.i, 3, 0.1).x], ['꼭대기 뒤 5일', (c, e) => toNext(c, e.i, 5, 0.1).x], ['목표 +10%', goal(0.1)], ['목표 +20%', goal(0.2)]]) { const a = early(ZN, EN, g), b = early(ZS, ES, g); console.log(`${lb}: 건당 나스닥100 ${P(mean(a.map((e) => e.ret)))} · S&P 500 ${P(mean(b.map((e) => e.ret)))}`); both(lb, a.filter((e) => e.ex != null), b.filter((e) => e.ex != null)); for (const k of [5, 10]) acct(`  나스닥100 ${lb} ${k}자리`, ZN.B.port(a, k)); }

console.log('\n== 4. 돈의 하루 효율: 그 상태인 종목을 모두 같은 돈으로 들 때, 시장보다 더 번 몫(연율, 비용 안 뺌)');
function dayEff(Z, N, minAdv) {   // 상승 구간 = 돌파 다음 날부터 최고 종가를 N일 못 넘을 때까지 · 베이스 구간 = N일째부터 다시 넘는 날까지(꼭대기가 126일 안일 때)
  const { W, C, R } = Z, A = new Map();
  for (const t of W.TK) { const c = C[t], d = W.D[t]; let up = false, pk = 0;
    for (let i = 252; i < c.length - 1; i++) { let q = i - 126; for (let k = i - 126; k < i; k++) if (c[k] >= c[q]) q = k; const nh = c[i] > c[q], age = nh ? 0 : i - q;
      if (nh && i - q >= N) { up = true; pk = i; } else if (up) { if (c[i] > c[pk]) pk = i; if (i - pk >= N) up = false; }
      const day = d[i].t; if (day < W.Q[W.qi0].t || !W.isMem(t, day)) continue; const st = up ? 'up' : age >= N ? 'base' : null; if (!st) continue;
      if (minAdv) { const p = nh ? i : q; let m = Infinity; for (let k = Math.max(0, p - 126); k <= p; k++) if (c[k] < m) m = c[k]; if (c[p] / m - 1 < minAdv) continue; }
      const qi = W.qIdx[d[i + 1].t]; if (qi == null || !R[qi][1]) continue; const k = d[i + 1].t; if (!A.has(k)) A.set(k, { up: [0, 0], base: [0, 0], m: R[qi][0] / R[qi][1] }); const z = A.get(k)[st]; z[0] += c[i + 1] / c[i] - 1; z[1]++; } }
  const out = { up: [], base: [], gap: [] }; for (const [day, z] of A) { const u = z.up[1] ? z.up[0] / z.up[1] : null, b = z.base[1] ? z.base[0] / z.base[1] : null; if (u != null) out.up.push({ t: '-', day, v: (u - z.m) * 252 }); if (b != null) out.base.push({ t: '-', day, v: (b - z.m) * 252 }); if (u != null && b != null) out.gap.push({ t: '-', day, v: (u - b) * 252 }); }
  return out; }
for (const [nm, a] of [['모든 종목', 0], ['6개월 +80% 넘게 오른 종목', 0.8]]) { const x = dayEff(ZN, N0, a), y = dayEff(ZS, N0, a); for (const [k, l] of [['up', '상승 구간 − 시장'], ['base', '베이스 구간 − 시장'], ['gap', '상승 구간 − 베이스 구간']]) { const n = compare(`${nm} ${l}`, x[k], null, { val: 'v', quiet: true }), s = compare(`${nm} ${l}`, y[k], null, { val: 'v', which: 'sp', quiet: true }); const f = (r) => r.segs.map((z) => `${z.seg} ${P(z.d)}`).join(' · ') + ` | 전체 ${P(r.all.d)}(t ${r.all.t.toFixed(1)}) 나은 해 ${r.years.join('/')}`; console.log(`${nm} · ${l}\n   나스닥100 ${f(n)}\n   S&P 500  ${f(s)}\n   → ${verdict(n, s)}`); } }

console.log('\n== 5. 계좌(비용 0.5%, 빈 자리 현금 이자, 같은 날이면 RS 높은 순): 같은 돌파를 사서 파는 때만 바꿈');
for (const [Z, E] of [[ZN, EN], [ZS, ES]]) for (const [lb, f] of [['모든 돌파', () => true], ['상승 +40% 넘음', (e) => e.adv >= 0.4], ['상승 +80% 넘음', (e) => e.adv >= 0.8]]) { const z = E.filter(f), c = (e) => Z.C[e.t];
  for (const [n, g] of [['다음 베이스에서 팔기', (e) => e.exitI], ['최고 종가 −20%', (e) => trail(c(e), e.i, 0.2, 0.1).x], ['최고 종가 −25%', (e) => trail(c(e), e.i, 0.25, 0.1).x]]) { const T = z.map((e) => ({ ...e, exitI: g(e) })), h = med(T.map((e) => e.exitI - e.i));
    for (const k of [5, 10]) acct(`${Z.nm === 'sp' ? 'S&P 500' : '나스닥100'} ${lb} · ${n}(보유 중앙 ${h}일) ${k}자리`, Z.B.port(T, k), { which: Z.which }); } }
{ // 화면 3층 신호(2단계 · RS 80+ · 주도 산업 · 1층)에서 파는 때만 바꿈, 산업 조건 때문에 나스닥100만
  const X = U.build('new'), E = X.oldBox(15); for (const N of [15, 20, 30]) { const T = E.map((e) => { const x = toNext(ZN.C[e.t], e.i, N, 0.1).x; return { ...e, exitI: x, ret: ZN.C[e.t][x] / e.en - 1 - COST }; }); console.log(`화면 신호 n${E.length} · 다음 베이스(${N}일) 건당 ${P(mean(T.map((e) => e.ret)))} 중앙 ${P(med(T.map((e) => e.ret)))} | 지금 파는 규칙 건당 ${P(mean(E.map((e) => e.ret)))} 중앙 ${P(med(E.map((e) => e.ret)))}`); for (const k of [5, 10]) acct(`  다음 베이스(${N}일)에서 팔기 ${k}자리`, X.port(T, k)); }
  for (const k of [5, 10]) acct(`  지금 파는 규칙 ${k}자리`, X.port(E, k)); }

console.log('\n== 6. 왜 계좌가 뒤지나: 다음 베이스에서 판 종목이 1년(252일) 안에 다시 돌파하면 판 값보다 얼마나 비싸게 다시 사나 · 큰 승자 비율');
for (const [Z, E, lb] of [[ZN, EN, '나스닥100'], [ZS, ES, 'S&P 500']]) { const sold = E.filter((e) => e.why === 'base' && e.exitI + 252 < Z.C[e.t].length), re = [];
  for (const e of sold) { const c = Z.C[e.t]; for (let j = e.exitI + 1; j <= e.exitI + 252; j++) { let mx = 0; for (let k = j - 126; k < j; k++) mx = Math.max(mx, c[k]); if (c[j] > mx) { re.push({ gap: c[j] / c[e.exitI] - 1, w: j - e.exitI }); break; } } }
  const big = (g) => E.map((e) => Z.C[e.t][g(e)] / e.en - 1 - COST), a = big((e) => e.exitI), b = big((e) => trail(Z.C[e.t], e.i, 0.2, 0.1).x);
  console.log(`${lb}: 다음 베이스에서 판 ${sold.length}건 중 1년 안 다시 돌파 ${Math.round(100 * re.length / sold.length)}% · 판 값보다 평균 ${P(mean(re.map((x) => x.gap)))}(중앙 ${P(med(re.map((x) => x.gap)))}) 비싸게 다시 삼 · 비싸게 산 비율 ${pc(re, (x) => x.gap > 0)} · 기다린 날 중앙 ${med(re.map((x) => x.w))}일 | +50% 넘게 번 매매: 다음 베이스 ${pc(a, (x) => x >= 0.5)}(${a.filter((x) => x >= 0.5).length}건) 대 최고 종가 −20% ${pc(b, (x) => x >= 0.5)}(${b.filter((x) => x >= 0.5).length}건) · 건당 ${P(mean(a))} 대 ${P(mean(b))}`); }
