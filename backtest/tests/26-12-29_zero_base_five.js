// 26-12-29: 제로베이스에서 다섯 질문(무엇을 · 언제 · 얼마나 · 몇 종목 · 언제 팔까)을 풀면 지금 답과 다른가 (사용자 질문)
// 방법: 지금 규칙을 출발점으로 쓰지 않고 질문마다 단순한 답을 늘어놓아 모든 조합(4,800개)을 돌림
//   무엇을 10(순위 매기는 법) × 사는 때 3 × 시장 4 × 언제 팔까 5 × 몇 종목 4 × 크기 2
//   5거래일마다 고름 · 순위 위 3분의 1 안에서만 · 종가 매매 · 비용 한쪽 0.25% · 빈 돈은 현금 이자 · 일봉 252일 있는 그날 구성 종목만
// 점수 = 현금보다 더 번 월 수익 평균 ÷ 월 수익의 흔들림(연율). 수익만 보면 흔들림 큰 답이 우연히 1등이 되기 쉬워서
// 검증 질문:
//   1) 질문마다 답별 평균(다른 답은 모두 섞어 평균 → 우연히 좋은 조합 하나에 속지 않음), 구간마다 같은 답이 이기나
//   2) 한 구간에서 1등인 조합이 다른 구간 · S&P 500에서 몇 등쯤 하나(최적을 뽑는 일이 통하나)
//   3) 지금 다섯 답과 'QQQ를 1층 판정대로'는 4,800개 사이에서 어디쯤인가
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_zero_base_five.js
const { SEGS } = require('../lib/periods.js'), { med, mean } = require('../lib/stats.js');
const U = require('./26-12-29_base52_unify.js'), { run, irx } = require('./26-12-29_size_slots.js');
const F = ['1개월 상승', '3개월 상승', '6개월 상승', '1년 상승', '1년 상승(마지막 1개월 뺌)', '52주 고점에 가까움', '덜 흔들림', '거래대금 큼', '1년 하락', '무작위'];
const T = ['아무 때나', '126일 새 고점 5일 안', '고점에서 5-20% 눌림'], M = ['시장 안 봄', '공격 아니면 새로 안 삼', '공격 아니면 모두 현금', '지수 200일선 아래면 모두 현금'];
const X = ['순위 절반 밖', '고점 −20%', '200일선 아래', '63일 뒤', '252일 뒤'], N = [3, 5, 10, 20], Z = ['똑같이', '덜 흔들리면 크게'];
const DIM = [['무엇을', F], ['언제(종목)', T], ['언제(시장)', M], ['언제 팔까', X], ['몇 종목', N.map((n) => n + '종목')], ['얼마나', Z]], STEP = 5;
const hash = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; x ^= x >>> 15; return Math.imul(x, 2246822519) >>> 0; };
function load(nm) {
  const B = U.build(nm, { lead: nm !== 'sp' }), { W, S } = B, nT = W.TK.length, nQ = W.Q.length, P = [], V = [], first = [], last = [], MA = [];
  W.TK.forEach((t) => { const p = new Float64Array(nQ), v = new Float64Array(nQ), m = new Float64Array(nQ); let a = -1, b = -1; for (const r of W.D[t]) { const q = W.qIdx[r.t]; if (q == null) continue; p[q] = r.c; v[q] = r.c * (r.v || 0); if (a < 0) a = q; b = q; }
    if (a >= 0) { for (let q = a + 1; q <= b; q++) if (!p[q]) p[q] = p[q - 1]; let s = 0; for (let q = a; q <= b; q++) { s += p[q]; if (q - a >= 200) s -= p[q - 200]; m[q] = q - a >= 199 ? s / 200 : 0; } } P.push(p); V.push(v); MA.push(m); first.push(a); last.push(b); });
  const idx = W.Q.map((r) => r.c), im = idx.map((_, q) => (q >= 199 ? mean(idx.slice(q - 199, q + 1)) : 0)), dec = []; for (let q = W.qi0; q <= W.qi1; q += STEP) dec.push(q);
  const list = F.map(() => []), rank = F.map(() => []), info = [];
  for (const q of dec) { const day = W.Q[q].t, C = [];
    for (let i = 0; i < nT; i++) { if (first[i] < 0 || q - first[i] < 252 || q > last[i] || !W.isMem(W.TK[i], day)) continue; const p = P[i], c = p[q]; let h = 0, hq = 0, y = 0, s = 0, s2 = 0, dv = 0;
      for (let k = q - 251; k <= q; k++) if (p[k] > y) y = p[k]; for (let k = q - 125; k <= q; k++) { if (p[k] >= h) { h = p[k]; hq = k; } const r = Math.log(p[k] / p[k - 1]); s += r; s2 += r * r; } for (let k = q - 62; k <= q; k++) dv += V[i][k];
      const vol = Math.sqrt(s2 / 126 - (s / 126) ** 2) || 1e-4; C.push({ i, vol, hi: q - hq < 5, dip: c / h <= 0.95 && c / h >= 0.8, f: [c / p[q - 21], c / p[q - 63], c / p[q - 126], c / p[q - 252], p[q - 21] / p[q - 252], c / y, -vol, dv, -c / p[q - 252], hash(W.TK[i] + day.slice(0, 4)) / 4294967296] }); }
    const mv = C.length ? med(C.map((x) => x.vol)) : 1, vw = new Float32Array(nT), hi = new Uint8Array(nT), dip = new Uint8Array(nT); for (const x of C) { vw[x.i] = Math.min(2, mv / x.vol); hi[x.i] = +x.hi; dip[x.i] = +x.dip; } info.push({ n: C.length, vw, hi, dip });
    F.forEach((_, f) => { const L = C.slice().sort((a, b) => b.f[f] - a.f[f]).map((x) => x.i), r = new Int16Array(nT).fill(32000); L.forEach((i, k) => (r[i] = k)); list[f].push(Int16Array.from(L)); rank[f].push(r); }); }
  const rf = new Float64Array(nQ); let lr = 0; for (let q = 0; q < nQ; q++) { if (irx.has(W.Q[q].t)) lr = irx.get(W.Q[q].t); rf[q] = lr / 100 / 252; }
  const SG = SEGS[nm === 'sp' ? 'sp' : 'ndx'], sg = new Int8Array(nQ).fill(-1), me = new Uint8Array(nQ); for (let q = W.qi0; q <= W.qi1; q++) { sg[q] = SG.findIndex((s) => W.Q[q].t >= s[1] && W.Q[q].t < s[2]); me[q] = +(q === W.qi1 || W.Q[q].t.slice(0, 7) !== W.Q[q + 1].t.slice(0, 7)); }
  return { nm, B, W, S, P, MA, last, dec, list, rank, info, rf, SG, sg, me, go: W.Q.map((_, q) => S.MK[q] === 'go'), up: idx.map((c, q) => c > im[q]) };
}
function scorer(w) {   // 날마다 계좌 값을 받아 구간마다 점수 · 연 수익 · 낙폭
  const K = w.SG.length + 1, R = Array.from({ length: K }, () => ({ m: [], a: 0, b: 0, n: 0, pk: 0, dd: 0 })); let pm = 1, cr = 0, pv = 1;
  return { day(q, v) { cr += w.rf[q]; for (const k of [w.sg[q], K - 1]) { if (k < 0) continue; const z = R[k]; if (!z.n) { z.a = pv; z.pk = pv; } z.b = v; z.n++; if (v > z.pk) z.pk = v; else if (v / z.pk - 1 < z.dd) z.dd = v / z.pk - 1; } if (w.me[q]) { const x = Math.log(v / pm) - cr; for (const k of [w.sg[q], K - 1]) if (k >= 0) R[k].m.push(x); pm = v; cr = 0; } pv = v; },
    end: () => R.map((z) => { const a = mean(z.m), s = Math.sqrt(mean(z.m.map((x) => (x - a) ** 2))) || 1; return { s: (a / s) * Math.sqrt(12), c: Math.pow(z.b / z.a, 252 / z.n) - 1, d: z.dd }; }) }; }
function sim(w, f, tm, mk, ex, n, zz) {
  const { W, P, MA, last, list, rank, info, rf, go, up } = w, out = scorer(w), FEE = 0.0025; let cash = 1, pos = [], k = -1;
  for (let q = W.qi0; q <= W.qi1; q++) { cash *= 1 + rf[q]; const dec = (q - W.qi0) % STEP === 0; if (dec) k++; const off = mk === 2 ? !go[q] : mk === 3 ? !up[q] : false; let mv = 0, j = 0;
    for (const p of pos) { const i = p.i, gone = q > last[i], c = gone ? P[i][last[i]] : P[i][q]; if (c > p.mx) p.mx = c; const age = q - p.q;
      if (gone || off || (ex === 0 ? dec && rank[f][k][i] >= info[k].n / 2 : ex === 1 ? c < p.mx * 0.8 : ex === 2 ? MA[i][q] && c < MA[i][q] : ex === 3 ? age >= 63 : age >= 252)) { cash += p.sh * c * (1 - FEE); continue; }
      mv += p.sh * c; pos[j++] = p; }
    pos.length = j;
    if (dec && j < n && !off && !(mk === 1 && !go[q])) { const L = list[f][k], I = info[k], top = Math.min(L.length, Math.max(Math.ceil(I.n / 3), n)), e0 = cash + mv;
      for (let a = 0; a < top && pos.length < n; a++) { const i = L[a]; if ((tm === 1 && !I.hi[i]) || (tm === 2 && !I.dip[i]) || pos.some((p) => p.i === i) || (ex === 2 && !(P[i][q] > MA[i][q]))) continue;
        const amt = Math.min(cash, (e0 / n) * (zz ? I.vw[i] : 1)); if (amt < e0 * 0.01) break; cash -= amt; const sh = amt * (1 - FEE) / P[i][q]; pos.push({ i, sh, mx: P[i][q], q }); mv += sh * P[i][q]; } }
    out.day(q, cash + mv); }
  return out.end();
}
const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%', s2 = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2);
const G = []; F.forEach((_, f) => T.forEach((_, t) => M.forEach((_, m) => X.forEach((_, x) => N.forEach((n, ni) => Z.forEach((_, z) => G.push([f, t, m, x, ni, z])))))));
const name = (g) => g.map((v, d) => DIM[d][1][v]).join(' / '), RES = {};
for (const nm of ['new', 'sp']) { const t0 = Date.now(), w = load(nm), r = G.map((g) => sim(w, g[0], g[1], g[2], g[3], N[g[4]], g[5])); RES[nm] = { w, r }; const K = w.SG.length, lab = [...w.SG.map((s) => s[0]), '전체'];
  console.log(`\n######## ${nm === 'sp' ? 'S&P 500(나스닥100에 없던 종목)' : '나스닥100'} · 조합 ${G.length}개 · ${((Date.now() - t0) / 1000).toFixed(0)}초`);
  console.log(`== 1. 답별 평균 점수(${lab.join(' · ')}) | 평균 연 수익/낙폭(전체)`);
  DIM.forEach(([dn, op], d) => { console.log(`[${dn}]`); const A = op.map((_, v) => { const z = r.filter((_, i) => G[i][d] === v); return [...Array(K + 1).keys()].map((k) => mean(z.map((x) => x[k].s))).concat(mean(z.map((x) => x[K].c)), mean(z.map((x) => x[K].d))); }); const bestIn = (k) => A.reduce((b, x, i) => (x[k] > A[b][k] ? i : b), 0), win = [...Array(K).keys()].map(bestIn);
    op.forEach((o, v) => console.log(`   ${o}: ${A[v].slice(0, K + 1).map(s2).join(' · ')} | ${p1(A[v][K + 1])}/${p1(A[v][K + 2])}${win.filter((x) => x === v).length ? ` ← ${win.filter((x) => x === v).length}구간 1등` : ''}`)); });
  const pct = (k, s) => r.filter((x) => x[k].s < s).length / r.length; console.log('== 2. 한 구간에서 뽑은 답이 다른 구간에서 몇 등(100 = 가장 좋음, 50 = 가운데)');
  for (let k = 0; k < K; k++) { const o = r.map((_, i) => i).sort((a, b) => r[b][k].s - r[a][k].s), oth = [...Array(K).keys()].filter((x) => x !== k); console.log(`${lab[k]}에서 1등: ${name(G[o[0]])} (${p1(r[o[0]][k].c)}/${p1(r[o[0]][k].d)}) → ${oth.map((x) => `${lab[x]} ${(100 * pct(x, r[o[0]][x].s)).toFixed(0)}등(${p1(r[o[0]][x].c)})`).join(' · ')} | 위 1% 묶음 평균 ${oth.map((x) => (100 * mean(o.slice(0, 48).map((i) => pct(x, r[i][x].s)))).toFixed(0)).join(' · ')}`); }
  console.log('== 3. 견줄 것이 조합들 사이에서 어디쯤'); const place = (lb, e) => console.log(`${lb}: 점수 ${e.map((x) => s2(x.s)).join(' · ')} | 위치 ${e.map((x, k) => (100 * pct(k, x.s)).toFixed(0)).join(' · ')} | 전체 ${p1(e[K].c)}/${p1(e[K].d)}`);
  const feed = (g) => { const o = scorer(w); let v = 1; for (let q = w.W.qi0; q <= w.W.qi1; q++) { v = g(q, v); o.day(q, v); } return o.end(); }, Q = w.W.Q, wt = { go: 1, wait: 0.5, stop: 0 };
  const E = new Map(); for (const e of [...w.B.oldBox(15)].sort((a, b) => b.rs - a.rs)) { if (!E.has(e.day)) E.set(e.day, []); E.get(e.day).push(e); } const eq = run(w.W, E, null, { n: 5, f: 0.2 }).eq; place('지금 다섯 답', feed((q) => eq[q - w.W.qi0][1]));
  place('지수 그냥 보유', feed((q, v) => (q === w.W.qi0 ? 1 : v * Q[q].c / Q[q - 1].c))); place('지수를 1층 판정대로', feed((q, v) => { if (q === w.W.qi0) return 1; const a = wt[w.S.MK[q - 1]]; return v * (1 + a * (Q[q].c / Q[q - 1].c - 1) + (1 - a) * w.rf[q] - 0.0025 * (q > w.W.qi0 + 1 ? Math.abs(a - wt[w.S.MK[q - 2]]) : 0)); })); 
  place('지수를 200일선 위에서만', feed((q, v) => { if (q === w.W.qi0) return 1; const a = +w.up[q - 1]; return v * (1 + a * (Q[q].c / Q[q - 1].c - 1) + (1 - a) * w.rf[q] - 0.0025 * (q > w.W.qi0 + 1 ? Math.abs(a - +w.up[q - 2]) : 0)); }));
  for (const g of [[2, 0, 1, 2, 2, 1], [2, 0, 1, 2, 3, 1], [2, 0, 1, 1, 2, 1], [2, 0, 1, 1, 3, 1]]) place(`답별 평균에서 고른 조합 ${name(g)}`, r[G.findIndex((x) => x.join() === g.join())]);
  place('조합 가운데 값', [...Array(K + 1).keys()].map((k) => ({ s: med(r.map((x) => x[k].s)), c: med(r.map((x) => x[k].c)), d: med(r.map((x) => x[k].d)) }))); }
console.log('\n######## 4. 나스닥100 전체에서 가장 좋은 답이 S&P 500에서는');
{ const a = RES.new.r, b = RES.sp.r, ka = a[0].length - 1, kb = b[0].length - 1, pb = (s) => (100 * b.filter((x) => x[kb].s < s).length) / b.length, o = a.map((_, i) => i).sort((x, y) => a[y][ka].s - a[x][ka].s);
  o.slice(0, 8).forEach((i, k) => console.log(`${k + 1}등 ${name(G[i])}: 나스닥100 ${p1(a[i][ka].c)}/${p1(a[i][ka].d)} 점수 ${s2(a[i][ka].s)} → S&P 500 ${p1(b[i][kb].c)}/${p1(b[i][kb].d)} 점수 ${s2(b[i][kb].s)} (${pb(b[i][kb].s).toFixed(0)}등)`));
  const h = o.slice(0, 48); console.log(`위 1% 48개 평균 위치 ${mean(h.map((i) => pb(b[i][kb].s))).toFixed(0)} · 연 수익 ${p1(mean(h.map((i) => a[i][ka].c)))} → ${p1(mean(h.map((i) => b[i][kb].c)))}`); DIM.forEach(([dn, op], d) => console.log(`위 1%에 든 답 [${dn}] ${op.map((x, v) => [x, h.filter((i) => G[i][d] === v).length]).filter((x) => x[1]).sort((x, y) => y[1] - x[1]).map((x) => `${x[0]} ${x[1]}`).join(' · ')}`)); }
