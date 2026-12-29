// 26-12-29: 베이스 규칙 통일(52주 베이스) 대 지금 단순 박스를 실제 나스닥100 구성(2007-2026)에서 두 시기로 나눠 자세히 비교
// 검증 질문 (신호 · 계좌는 26-12-29_base52_unify.js 의 build 그대로):
//   1) 자리 수(5-15개)마다 2007-2018 · 2019-2026 연수익 · 최대 낙폭 · 수익 ÷ 낙폭이 어떻게 다른가
//   2) 차이가 우연인가: 종목 · 달 단위로 신호 15%를 무작위로 빼고(두 규칙에서 같은 종목 · 달을 뺌) 500번 다시 돌리면 새 규칙이 이기는 비율은
//   3) 해마다 몇 해나 이기나
//   4) 차이는 어느 신호에서 오나: 두 규칙이 같이 산 것 · 지금 규칙만 · 새 규칙만(첫 시도 · 재돌파)
//   5) 화면에 옮길 때 달라지는 것: 상장 종목 세기 시작(i0 = 0) · 일봉 920개만 보기
//   6) 2019-2026 차이가 몇 거래에 달렸나(TSLA 2020-06 · 각자 큰 3건 빼기) · 투자 비중
//   7) 지금 규칙만 잡는 돌파가 52주 최고 종가 아래(크게 빠졌다 회복 중)에서 난 것인가 · 방어 때 첫 박스는 몇 건 남나
//   8) 이탈 기준 −35%를 늘리거나(−40%에서 −70%) 없애면 나아지나(사용자 질문) · 새로 들어오는 깊은 베이스(35% 넘음)의 성적 · MU · TSLA · AMD · BIDU가 살아나나
//   9) 이탈을 없애면 늘어난 큰 승자를 계좌가 실제로 사나(자리가 차 있으면 못 삼)
// 실행: node backtest/tests/26-12-29_base52_new_check.js
const { build, scanBase52, WK52 } = require('./26-12-29_base52_unify.js');
const { mean, med, P, cagrMdd } = require('../lib/stats.js');
const B = build('new'), { W, M200, port } = B;
const SL = [5, 6, 7, 8, 10, 12, 15];
const PER = [['전체', () => true], ['2007-2018', (d) => d < '2019'], ['2019-2026', (d) => d >= '2019']];
const OLD = B.oldBox(15), NEW = B.newBase({});
const rt = (z) => z.cagr / -z.mdd;
const f2 = (x) => x.toFixed(2);

console.log('== 1. 자리 수별 (지금 단순 박스 → 새 규칙) · ' + W.span());
const EQ = {}; for (const [nm, e] of [['old', OLD], ['new', NEW]]) EQ[nm] = SL.map((k) => port(e, k));
for (const [lb, f] of PER) {
  console.log('-- ' + lb);
  const M = {}; for (const nm of ['old', 'new']) M[nm] = EQ[nm].map((q) => cagrMdd(q.filter((x) => f(x[0]))));
  SL.forEach((k, j) => { const a = M.old[j], b = M.new[j]; console.log(`${String(k).padStart(2)}자리  ${P(a.cagr)} / ${P(a.mdd)} (${f2(rt(a))})  →  ${P(b.cagr)} / ${P(b.mdd)} (${f2(rt(b))})`); });
  const av = (z) => { const c = mean(z.map((x) => x.cagr)), d = mean(z.map((x) => x.mdd)); return `${P(c)} / ${P(d)} (${f2(c / -d)})`; };
  console.log(`평균    ${av(M.old)}  →  ${av(M.new)}`);
}

console.log('\n== 2. 신호 15% 무작위로 빼기 500번 (같은 종목 · 달을 두 규칙에서 함께 뺌)');
let sd = 20261229; const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const KEY = (e) => e.t + e.day.slice(0, 7), KEYS = [...new Set([...OLD, ...NEW].map(KEY))].sort();
const RES = {};
for (let n = 0; n < 500; n++) {
  const drop = new Set(KEYS.filter(() => rnd() < 0.15)), keep = (e) => !drop.has(KEY(e));
  for (const k of [5, 10]) { const a = port(OLD.filter(keep), k), b = port(NEW.filter(keep), k);
    for (const [lb, f] of PER) { const x = cagrMdd(a.filter((q) => f(q[0]))), y = cagrMdd(b.filter((q) => f(q[0]))); (RES[k + '자리 ' + lb] = RES[k + '자리 ' + lb] || []).push([x, y]); } }
}
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
for (const [nm, r] of Object.entries(RES)) {
  const dc = r.map(([x, y]) => y.cagr - x.cagr), pc = (g) => Math.round((100 * r.filter(g).length) / r.length) + '%';
  console.log(`${nm.padEnd(16)} 연수익 중앙 ${P(med(r.map((z) => z[0].cagr)))} → ${P(med(r.map((z) => z[1].cagr)))} · 낙폭 중앙 ${P(med(r.map((z) => z[0].mdd)))} → ${P(med(r.map((z) => z[1].mdd)))} · 비율 중앙 ${f2(med(r.map((z) => rt(z[0]))))} → ${f2(med(r.map((z) => rt(z[1]))))} | 연수익 차이 ${P(med(dc))} (90% 구간 ${P(q(dc, 0.05))}에서 ${P(q(dc, 0.95))}) | 새 규칙이 나은 비율: 연수익 ${pc(([x, y]) => y.cagr > x.cagr)} · 낙폭 ${pc(([x, y]) => y.mdd > x.mdd)} · 수익÷낙폭 ${pc(([x, y]) => rt(y) > rt(x))}`);
}

console.log('\n== 3. 해마다 (5자리 · 10자리 · 5-15자리 평균)');
const yret = (eq) => { const o = {}; let p = null, last = {}; for (const [d, v] of eq) last[d.slice(0, 4)] = v; for (const y of Object.keys(last).sort()) { o[y] = last[y] / (p == null ? eq[0][1] : p) - 1; p = last[y]; } return o; };
const YR = { old: EQ.old.map(yret), new: EQ.new.map(yret) }, YS = Object.keys(YR.old[0]).sort();
const at = (nm, y, k) => (k === 'avg' ? mean(YR[nm].map((o) => o[y])) : YR[nm][SL.indexOf(k)][y]);
for (const y of YS) console.log(y, [5, 10, 'avg'].map((k) => `${k === 'avg' ? '평균' : k + '자리'} ${P(at('old', y, k))} → ${P(at('new', y, k))} (${P(at('new', y, k) - at('old', y, k))})`).join(' | '));
for (const k of [5, 10, 'avg']) console.log(k === 'avg' ? '평균' : k + '자리', '새 규칙이 나은 해', PER.map(([lb, f]) => { const s = YS.filter(f); return `${lb} ${s.filter((y) => at('new', y, k) > at('old', y, k)).length}/${s.length}`; }).join(' · '));

console.log('\n== 4. 신호 종류별 (건당, 같은 종목 ±5거래일이면 같이 산 것)');
const TRY = new Map(); for (const t of W.TK) if (W.D[t].length > WK52) for (const z of scanBase52(W.D[t], M200[t], {}).signals) TRY.set(t + ':' + z.i, z.tryNo);
const near = (e, L) => L.some((x) => x.t === e.t && Math.abs(x.i - e.i) <= 5);
const grp = (nm, e) => { const r = e.map((x) => x.ret); if (!r.length) return console.log(nm.padEnd(26), 'n=0'); console.log(`${nm.padEnd(26)} n=${String(r.length).padStart(4)} 평균 ${P(mean(r))} 큰5뺌 ${P(mean([...r].sort((a, b) => b - a).slice(5)))} 중앙 ${P(med(r))} 이김 ${Math.round((100 * r.filter((x) => x > 0).length) / r.length)}% 손절 ${Math.round((100 * e.filter((x) => x.hit).length) / r.length)}% +50%넘음 ${r.filter((x) => x >= 0.5).length}`); };
for (const [lb, f] of PER) {
  const o = OLD.filter((e) => f(e.day)), n = NEW.filter((e) => f(e.day));
  console.log('-- ' + lb);
  grp('지금 규칙 전체', o); grp('새 규칙 전체', n);
  grp('  같이 삼(지금 규칙 쪽)', o.filter((e) => near(e, NEW))); grp('  같이 삼(새 규칙 쪽)', n.filter((e) => near(e, OLD)));
  grp('  지금 규칙만', o.filter((e) => !near(e, NEW)));
  grp('  새 규칙만 · 첫 시도', n.filter((e) => !near(e, OLD) && TRY.get(e.t + ':' + e.i) === 1)); grp('  새 규칙만 · 재돌파', n.filter((e) => !near(e, OLD) && TRY.get(e.t + ':' + e.i) > 1));
}

console.log('\n== 5. 화면에 옮길 때');
const FIRST = Object.values(W.D).map((d) => d[0].t).sort()[0];
const ipo = (t) => W.D[t][0].t > FIRST.slice(0, 4) + '-02';   // 받은 기간 첫 달 뒤에 시작 = 상장(또는 분사)
const mk = (scanOf) => { const out = []; for (const t of W.TK) for (const z of scanOf(t)) B.add(out, t, z.i, z.box, z.from, z.top, {}); return out; };
const row = (nm, e) => console.log(nm.padEnd(24), `n=${e.length}`, PER.map(([lb, f]) => { const M = SL.map((k) => cagrMdd(port(e, k).filter((x) => f(x[0])))); return `${lb} 5자리 ${P(M[0].cagr)}/${P(M[0].mdd)} 평균 ${P(mean(M.map((z) => z.cagr)))}/${P(mean(M.map((z) => z.mdd)))}`; }).join(' | '));
row('시험 파일 그대로', NEW);
const NEW0 = mk((t) => scanBase52(W.D[t], M200[t], { i0: ipo(t) ? 0 : WK52 - 1 }).signals);
row('상장 종목은 i0 = 0', NEW0);
// 그날까지 920개만 본 화면이 같은 신호 · 같은 박스 순번(첫 / 둘째 이후)을 내나
let same = 0, lost = 0, boxDiff = 0;
for (const e of NEW0) { const a = Math.max(0, e.i - 919), d = W.D[e.t].slice(a, e.i + 1), m = W.A.smaArr(d.map((r) => r.c), 200), z = scanBase52(d, m, { i0: d.length < 920 && ipo(e.t) ? 0 : WK52 - 1 }).signals.find((x) => x.i === d.length - 1);
  if (!z) lost++; else if ((z.box <= 1) !== (e.box <= 1)) boxDiff++; else same++; }
console.log(`일봉 920개만 볼 때: 같은 신호 ${same} · 신호 없어짐 ${lost} · 첫 박스 여부가 다름 ${boxDiff} (모두 ${NEW0.length})`);

console.log('\n== 6. 몇 거래에 달렸나');
const big3 = (E, f) => new Set(E.filter((e) => f(e.day)).sort((a, b) => b.ret - a.ret).slice(0, 3));
const avgRow = (E, f) => { const M = SL.map((k) => cagrMdd(port(E, k).filter((x) => f(x[0])))), c = mean(M.map((z) => z.cagr)), d = mean(M.map((z) => z.mdd)); return `5자리 ${P(M[0].cagr)}/${P(M[0].mdd)} 10자리 ${P(M[4].cagr)}/${P(M[4].mdd)} 평균 ${P(c)}/${P(d)} (${f2(c / -d)})`; };
for (const [lb, f] of PER.slice(1)) {
  const kO = big3(OLD, f), kN = big3(NEW, f), nm = (K) => [...K].map((e) => `${e.t} ${e.day} ${P(e.ret, 0)}`).join(', ');
  console.log('-- ' + lb);
  console.log('그대로         지금', avgRow(OLD, f), '| 새', avgRow(NEW, f));
  if (lb === '2019-2026') console.log('TSLA 뺌        지금', avgRow(OLD.filter((e) => e.t !== 'TSLA'), f), '| 새', avgRow(NEW.filter((e) => e.t !== 'TSLA'), f));
  console.log('각자 큰 3건 뺌  지금', avgRow(OLD.filter((e) => !kO.has(e)), f), '| 새', avgRow(NEW.filter((e) => !kN.has(e)), f));
  console.log('  큰 3건: 지금', nm(kO), '| 새', nm(kN));
}

console.log('\n== 7. 돌파 날 종가가 52주 최고 종가 아래인가 · 방어 때 첫 박스');
const under = (e) => { const d = W.D[e.t]; let m = 0; for (let k = Math.max(0, e.i - WK52 + 1); k < e.i; k++) m = Math.max(m, d[k].c); return e.en < m; };
for (const [lb, f] of PER) {
  const o = OLD.filter((e) => f(e.day)), n = NEW.filter((e) => f(e.day)); console.log('-- ' + lb);
  grp('지금: 52주 고점 아래', o.filter(under)); grp('지금: 52주 신고가', o.filter((e) => !under(e)));
  grp('새: 52주 고점 아래', n.filter(under)); grp('새: 52주 신고가', n.filter((e) => !under(e)));
  grp('지금: 방어 때 첫 박스', o.filter((e) => e.mk === 'stop')); grp('새: 방어 때 첫 박스', n.filter((e) => e.mk === 'stop'));
}

console.log('\n== 8. 이탈 기준을 늘리거나 없애면');
const DDS = [0.35, 0.4, 0.45, 0.5, 0.6, 0.7, 0.99], ddn = (k) => (k > 0.9 ? '없음' : `-${Math.round(k * 100)}%`), DD = {};
for (const k of DDS) DD[k] = B.newBase({ maxDD: k, dep: 1 });
const slotRow = (E, f) => { const M = SL.map((k) => cagrMdd(port(E, k).filter((x) => f(x[0])))), c = mean(M.map((z) => z.cagr)), d = mean(M.map((z) => z.mdd)), z5 = M[0], z10 = M[4]; return `5자리 ${P(z5.cagr)}/${P(z5.mdd)} (${f2(rt(z5))}) · 10자리 ${P(z10.cagr)}/${P(z10.mdd)} (${f2(rt(z10))}) · 평균 ${P(c)}/${P(d)} (${f2(c / -d)})`; };
for (const [lb, f] of PER) {
  console.log('-- ' + lb); console.log('지금 단순 박스'.padEnd(12), `n=${OLD.filter((e) => f(e.day)).length}`, slotRow(OLD, f));
  for (const k of DDS) console.log(ddn(k).padEnd(12), `n=${DD[k].filter((e) => f(e.day)).length}`, slotRow(DD[k], f));
}
console.log('-- 깊은 베이스(깊이 35% 넘음)에서 난 신호만, 이탈 없음');
for (const [lb, f] of PER) { grp(lb + ' 35-50%', DD[0.99].filter((e) => f(e.day) && e.dep > 0.35 && e.dep <= 0.5)); grp(lb + ' 50% 넘음', DD[0.99].filter((e) => f(e.day) && e.dep > 0.5)); }
console.log('-- 신호 15% 무작위로 빼기 500번: 이탈 없음 대 지금 단순 박스 · 이탈 없음 대 -35%');
{
  const E = { old: OLD, a: NEW, z: DD[0.99] }, ks = [...new Set([...OLD, ...NEW, ...DD[0.99]].map(KEY))].sort(), R = {}; sd = 20261229;
  for (let n = 0; n < 500; n++) { const drop = new Set(ks.filter(() => rnd() < 0.15)), keep = (e) => !drop.has(KEY(e));
    for (const k of [5, 10]) { const Q = {}; for (const nm in E) Q[nm] = port(E[nm].filter(keep), k);
      for (const [lb, f] of PER) { const M = {}; for (const nm in Q) M[nm] = cagrMdd(Q[nm].filter((x) => f(x[0]))); (R[k + '자리 ' + lb] = R[k + '자리 ' + lb] || []).push(M); } } }
  for (const [nm, r] of Object.entries(R)) { const pc = (g) => Math.round((100 * r.filter(g).length) / r.length) + '%', md = (k, g) => med(r.map((m) => g(m[k])));
    console.log(`${nm.padEnd(16)} 비율 중앙 지금 ${f2(md('old', rt))} · -35% ${f2(md('a', rt))} · 없음 ${f2(md('z', rt))} | 연수익 중앙 ${P(md('old', (m) => m.cagr))} · ${P(md('a', (m) => m.cagr))} · ${P(md('z', (m) => m.cagr))} | 없음이 지금보다 나은 비율: 연수익 ${pc((m) => m.z.cagr > m.old.cagr)} · 낙폭 ${pc((m) => m.z.mdd > m.old.mdd)} · 수익÷낙폭 ${pc((m) => rt(m.z) > rt(m.old))} | 없음이 -35%보다: 수익÷낙폭 ${pc((m) => rt(m.z) > rt(m.a))}`); }
}
console.log('-- 급락 뒤 회복한 네 종목에서 난 매수(건당)');
for (const [t, a, z] of [['MU', '2025-01', '2026-01'], ['TSLA', '2020-04', '2020-12'], ['AMD', '2018-12', '2020-01'], ['BIDU', '2009-04', '2010-01']]) {
  const L = (E) => E.filter((e) => e.t === t && e.day >= a && e.day < z).map((e) => `${e.day} ${e.en.toFixed(2)} ${P(e.ret, 0)}`).join(', ') || '없음';
  console.log(t.padEnd(5), '지금:', L(OLD), '|', DDS.filter((k) => [0.35, 0.4, 0.5, 0.99].includes(k)).map((k) => ddn(k) + ': ' + L(DD[k])).join(' | '));
}

console.log('\n== 9. +100% 넘은 신호를 계좌가 실제로 샀나');
for (const [nm, E] of [['지금 단순 박스', OLD], ['-35%', NEW], ['-60%', DD[0.6]], ['없음', DD[0.99]]]) for (const k of [5, 10]) {
  const L = []; port(E, k, L); const S0 = new Set(L), big = E.filter((e) => e.ret >= 1), one = (t, a, z) => { const e = E.find((e) => e.t === t && e.day >= a && e.day < z); return `${t} ${e ? e.day + ' ' + P(e.ret, 0) + (S0.has(e) ? ' 삼' : ' 못 삼') : '신호 없음'}`; };
  console.log(`${nm.padEnd(10)} ${String(k).padStart(2)}자리 산 거래 ${L.length} / 신호 ${E.length} · +100% 넘은 신호 ${big.length}건 중 ${big.filter((e) => S0.has(e)).length}건 삼 | ${one('MU', '2025-09-01', '2025-10')} | ${one('TSLA', '2020-06-01', '2020-07')}`);
}
