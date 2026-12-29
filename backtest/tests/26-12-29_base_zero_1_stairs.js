// 26-12-29: 제로베이스 베이스 정의 1 — 가설 "크게 오른 주식은 상승 · 쉼 · 돌파를 계단처럼 되풀이한다"가 맞나
// 미리 정한 베이스 규칙(15일 · 35% · 200일선 · RS)은 하나도 안 씀. 쉼 = 새 최고 종가를 못 내는 동안(길이만 셈)
// 검증 질문:
//   1) 1년 안에 2배 넘게 오른 구간(실제 구성 2007-2026, 저점-고점)에 쉼이 몇 번 · 얼마나 길게 · 얼마나 깊게 있었나
//   2) 그 모양이 특별한가: 같은 구간의 하루 등락을 순서만 섞은 가짜 주가(시작 = 최저 · 끝 = 최고 조건 유지)와 견줌
//   3) 구간 상승분 중 새 최고 종가를 넘는 날 이후 붙은 몫, 첫 돌파 때 남아 있던 상승분
// 실행: node backtest/tests/26-12-29_base_zero_1_stairs.js
const B = require('../lib/data.js');
const { mean, med, pct, P } = require('../lib/stats.js');
const S = B.stocks().series, FROM = B.members().from, H = 252;
let sd = 7; const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// 종목마다 1년(252일) 안 최저 → 최고가 가장 큰 구간부터 겹치지 않게 뽑음
function runs(minX) {
  const out = [];
  for (const t of Object.keys(S)) {
    if (B.members().dual[t]) continue;
    const d = S[t], c = d.map((r) => r[3]), used = new Uint8Array(c.length), cand = [];
    for (let s = 0; s < c.length - 1; s++) { if (d[s][0] < FROM || !B.isMember(t, d[s][0])) continue; let bi = s; for (let e = s + 1; e < c.length && e <= s + H; e++) if (c[e] > c[bi]) bi = e; if (c[bi] / c[s] >= minX) cand.push([c[bi] / c[s], s, bi]); }
    cand.sort((a, b) => b[0] - a[0]);
    for (const [x, s, e] of cand) { let ok = true; for (let k = s; k <= e; k++) if (used[k]) { ok = false; break; } if (!ok) continue; for (let k = s; k <= e; k++) used[k] = 1; out.push({ t, s, e, x, day: d[s][0], end: d[e][0], c: c.slice(s, e + 1) }); }
  }
  return out;
}
const KS = [5, 10, 15, 20, 30, 40];
function shape(c) {
  let hi = c[0], hiI = 0, lo = c[0], hiN = 0; const rests = [];
  for (let i = 1; i < c.length; i++) { if (c[i] > hi) { if (i - hiI > 1) rests.push({ len: i - hiI, dep: 1 - lo / hi, at: i, piv: hi, px: c[i] }); hi = c[i]; hiI = i; lo = c[i]; hiN++; } else lo = Math.min(lo, c[i]); }
  const o = { n: c.length - 1, hiN: hiN / (c.length - 1), longest: Math.max(0, ...rests.map((r) => r.len)), deepest: Math.max(0, ...rests.map((r) => r.dep)), rests };
  for (const k of KS) { const r = rests.filter((r) => r.len >= k); o['n' + k] = r.length; o['t' + k] = r.reduce((s, r) => s + r.len, 0) / (c.length - 1); }
  return o;
}
function shuffled(c, block, want = 200, tries = 60000) {   // 하루 등락 순서만 섞기, 시작이 최저 · 끝이 최고인 것만
  const r = []; for (let i = 1; i < c.length; i++) r.push(Math.log(c[i] / c[i - 1]));
  const out = [], N = r.length, tot = Math.log(c[c.length - 1] / c[0]);
  for (let q = 0; q < tries && out.length < want; q++) {
    let p; if (block === 1) { p = r.slice(); for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } }
    else { const bl = []; const off = Math.floor(rnd() * block); bl.push(r.slice(0, off)); for (let i = off; i < N; i += block) bl.push(r.slice(i, i + block)); for (let i = bl.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bl[i], bl[j]] = [bl[j], bl[i]]; } p = bl.flat(); }
    let a = 0, ok = true; for (let i = 0; i < N; i++) { a += p[i]; if (a < -1e-9 || (i < N - 1 && a > tot + 1e-9)) { ok = false; break; } }
    if (!ok) continue; const x = [1]; for (const v of p) x.push(x[x.length - 1] * Math.exp(v)); out.push(shape(x));
  }
  return out;
}
module.exports = { runs, shape };
if (require.main !== module) return;

for (const minX of [2, 1.5]) {
  const R = runs(minX);
  console.log(`\n==== 1년 안에 ${minX}배 넘게 오른 구간 ${R.length}개 (${new Set(R.map((r) => r.t)).size}종목) · 상승 중앙 ${P(med(R.map((r) => r.x - 1)))} · 기간 중앙 ${med(R.map((r) => r.e - r.s))}일`);
  const Z = R.map((r) => ({ ...r, sh: shape(r.c) }));
  console.log('쉼이 한 번이라도 있던 비율:', KS.map((k) => `${k}일+ ${Math.round((100 * Z.filter((z) => z.sh['n' + k] > 0).length) / Z.length)}%`).join(' · '));
  console.log('한 구간에 쉼 횟수(평균):   ', KS.map((k) => `${k}일+ ${mean(Z.map((z) => z.sh['n' + k])).toFixed(1)}번`).join(' · '));
  console.log('가장 긴 쉼 25 · 50 · 75%:', [0.25, 0.5, 0.75].map((q) => pct(Z.map((z) => z.sh.longest), q) + '일').join(' · '), '| 가장 깊은 쉼', [0.25, 0.5, 0.75].map((q) => P(-pct(Z.map((z) => z.sh.deepest), q))).join(' · '));
  for (const k of [10, 20]) { const a = Z.flatMap((z) => z.sh.rests.filter((r) => r.len >= k)); console.log(`${k}일+ 쉼 ${a.length}개: 길이 25·50·75·90% ${[0.25, 0.5, 0.75, 0.9].map((q) => pct(a.map((r) => r.len), q)).join(' · ')}일 | 깊이 ${[0.25, 0.5, 0.75, 0.9].map((q) => P(-pct(a.map((r) => r.dep), q))).join(' · ')}`); }
  for (const k of [10, 20]) { const f = Z.map((z) => { const r = z.sh.rests.find((r) => r.len >= k); return r ? Math.log(z.x / (r.px / z.c[0])) / Math.log(z.x) : null; }).filter((v) => v != null); console.log(`첫 ${k}일+ 쉼을 넘는 날 사면 남아 있던 상승분(로그) 중앙 ${P(med(f))} · 25% ${P(pct(f, 0.25))} · 75% ${P(pct(f, 0.75))}`); }
  for (const block of [1, 5]) {
    const T = []; let skip = 0;
    for (const z of Z) { const a = shuffled(z.c, block, 100, 20000); if (a.length < 30) { skip++; continue; } T.push([z.sh, a]); }
    console.log(`-- 순서 섞은 가짜 주가와 비교(${block === 1 ? '하루' : block + '일 묶음'} 단위, 비교한 구간 ${T.length} · 뺀 구간 ${skip})`);
    for (const [k, nm] of [['hiN', '새 최고 종가 날 비율'], ['n10', '10일+ 쉼 횟수'], ['n20', '20일+ 쉼 횟수'], ['longest', '가장 긴 쉼(일)'], ['t10', '10일+ 쉼에 쓴 시간'], ['deepest', '가장 깊은 쉼']]) {
      const re = mean(T.map(([a]) => a[k])), fa = mean(T.map(([, b]) => mean(b.map((x) => x[k])))), pr = T.map(([a, b]) => (b.filter((x) => x[k] < a[k]).length + 0.5 * b.filter((x) => x[k] === a[k]).length) / b.length);
      const m = mean(pr), se = Math.sqrt(mean(pr.map((x) => (x - m) ** 2)) / pr.length); console.log(`   ${nm.padEnd(14)} 진짜 ${re.toFixed(3)} · 가짜 ${fa.toFixed(3)} · 가짜 속 순위 ${(100 * m).toFixed(0)}% (50%면 우연과 같음, z ${((m - 0.5) / se).toFixed(1)})`);
    }
  }
}
