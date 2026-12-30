// 26-12-30: 3층 매수 후보의 RS 기준을 80에서 90으로 올리면 계좌가 나아지나 (사용자 요청 "RS 90 백테스트해")
// 배경: 26-12-30_prior_rise.js에서 앞서 오른 종목의 효과가 나스닥100 RS 90 넘는 칸에 몰리고 80-90 칸에는 없었음(63일 고정, 비용 없음, 사는 자리 안 봄)
//       26-12-29_five_answers.js에 'RS 90+' 줄이 하나 있었음(연 -0.2%p, t -0.2) → 처음 보는 결과가 아님
// 돌리기 전에 정한 것: RS 기준만 바꿈. 사는 자리(단순 박스 돌파 +5% 안 · 2단계 · 주도 산업) · 파는 규칙(12-06) · 최대 5종목 · 비용 0.5%는 그대로. 주도 산업 판정 안의 RS 80도 그대로
//   규칙 둘: 화면(공격 · 대기 절반 · 방어 첫 박스) · 통일안(공격 때만) / 크기 둘: 20%씩 · 손실 1%
// 검증 질문
//   1) 매매 하나하나: RS 90+ 돌파가 80-89 돌파보다 더 버나(12-06 파는 규칙 · 63일 뒤 같은 날 구성 종목 평균 대비)
//   2) 계좌: RS 기준 70 · 75 · 80 · 85 · 90 · 95, 신호 20%를 무작위로 빼기 100번의 가운데 값
//   3) 운: 매수를 줄인 효과인가 → RS 80+ 신호에서 90+와 같은 수를 아무거나 골라 만든 계좌와 비교
//   4) 자리 수를 바꿔도 같은가 · 크게 기여한 5종목을 빼도 같은가 · RS 80-89를 절반만 사면 · QQQ 1층과 섞으면
//   5) S&P 500(산업 조건 뺌)에서도 같은가
// 낙폭을 맞춘 수익 = 계좌와 현금을 섞어(필요하면 현금 이자로 빌려) 최대 낙폭을 −20%로 맞춘 연 수익
// 결과(26-12-30): 나아지지 않음. 80-89 돌파도 돈을 벌어서 빼면 현금만 남음, 80에서 90 사이는 평평 → RS 80 유지. 숫자는 backtest/INDEX.md
// 실행: node backtest/tests/26-12-30_rs90_account.js [되풀이=100]   (두 자료를 동시에 돌림, 20초 안팎) · 한쪽만: ... 100 new|sp [신호를 적을 파일]
const { fork } = require('child_process'), REP = +process.argv[2] || 100, nm = process.argv[3];
const { SEGS, compare, verdict } = require('../lib/periods.js');
if (!nm) {
  const out = {}, go = (n) => new Promise((ok, no) => { const c = fork(__filename, [REP, n], { silent: true, execArgv: ['--max-old-space-size=6000'] }); let s = '', r = null; c.stdout.on('data', (d) => (s += d)); c.stderr.on('data', (d) => (s += d)); c.on('message', (m) => (r = m)); c.on('exit', (k) => (k ? no(new Error(n + '\n' + s)) : ok((out[n] = { s, r })))); });
  Promise.all([go('new'), go('sp')]).then(() => { console.log(out.new.s + '\n' + out.sp.s + '\n== 판정(lib/periods.js)'); for (const k of Object.keys(out.new.r)) console.log(`${k}: ${verdict(out.new.r[k], out.sp.r[k])}`); }).catch((e) => { console.error(e.message); process.exit(1); });
} else main();

function main() {
  const { med, mean } = require('../lib/stats.js'), U = require('./26-12-29_base52_unify.js'), { run, cut, irx } = require('./26-12-29_size_slots.js');
  const SP = nm === 'sp', which = SP ? 'sp' : 'ndx', B = U.build(nm, { lead: false, rsMin: 0, market: false }), { W, S } = B, Q = W.Q;
  const mkOk = (e) => e.mk === 'go' || e.mk === 'wait' || e.box === 1, ALL = B.oldBox(15).filter((e) => (SP || e.lead) && mkOk(e)).sort((a, b) => b.rs - a.rs);
  const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%', rf = []; { let l = 0; for (let q = W.qi0; q <= W.qi1; q++) { if (irx.has(Q[q].t)) l = irx.get(Q[q].t); rf.push(l / 100 / 252); } }
  // 같은 날 구성 종목 평균 63일 수익
  { const s = new Float64Array(Q.length), n = new Float64Array(Q.length); for (const t of W.TK) { const d = W.D[t]; for (let i = 0; i + 63 < d.length; i++) { const q = W.qIdx[d[i].t]; if (q == null || q < W.qi0 || !W.isMem(t, d[i].t)) continue; s[q] += d[i + 63].c / d[i].c - 1; n[q]++; } }
    for (const e of ALL) { const d = W.D[e.t], q = W.qIdx[e.day]; e.f63 = e.i + 63 < d.length && n[q] >= 20 ? d[e.i + 63].c / d[e.i].c - 1 - s[q] / n[q] : null; } }
  if (process.argv[4]) require('fs').writeFileSync(process.argv[4], JSON.stringify(ALL.map((e) => ({ t: e.t, day: e.day, exit: W.D[e.t][e.exitI].t, en: e.en, risk: e.risk, first: e.first, mk: e.mk, box: e.box, rs: e.rs, ret: e.ret, f63: e.f63 }))));
  console.log(`######## ${SP ? 'S&P 500(산업 조건 뺌)' : '나스닥100'} ${W.span()} · 되풀이 ${REP} · 구간 ${SEGS[which].map((s) => s[0]).join(' · ')}`);

  // 1) 매매 하나하나
  const hi = ALL.filter((e) => e.rs >= 90), lo = ALL.filter((e) => e.rs >= 80 && e.rs < 90), yrs = (W.qi1 - W.qi0 + 1) / 252;
  console.log('== 1. 매매 하나하나(화면 규칙이 사는 돌파)');
  for (const [lb, E] of [['RS 70-79', ALL.filter((e) => e.rs >= 70 && e.rs < 80)], ['RS 80-89', lo], ['RS 90+', hi], ['  90-94', hi.filter((e) => e.rs < 95)], ['  95+', hi.filter((e) => e.rs >= 95)]]) { const r = E.map((e) => e.ret), f = E.filter((e) => e.f63 != null).map((e) => e.f63);
    console.log(`${lb}: ${E.length}건(한 해 ${(E.length / yrs).toFixed(1)}) 평균 ${p1(mean(r))} 가운데 ${p1(med(r))} 이김 ${Math.round(100 * r.filter((x) => x > 0).length / r.length)}% 처음 손절 ${Math.round(100 * E.filter((e) => e.hit).length / E.length)}% +50% 넘게 번 매매 ${Math.round(100 * r.filter((x) => x > 0.5).length / r.length)}% 손절 폭 가운데 ${p1(med(E.map((e) => e.risk)))} | 63일 뒤 같은 날 평균보다 ${p1(mean(f))}(가운데 ${p1(med(f))})`); }
  const C = { '돌파 매매 수익 RS 90+ − 80-89': compare('돌파 매매 수익 RS 90+ − 80-89', hi, lo, { which }), '돌파 63일 뒤 RS 90+ − 80-89': compare('돌파 63일 뒤(같은 날 평균 대비) RS 90+ − 80-89', hi, lo, { which, val: 'f63' }) };

  // 계좌
  const h = (e, r) => { let x = (r + 1) * 2654435761 >>> 0; for (const ch of e.t + e.day) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  for (const e of ALL) e.h = Float64Array.from({ length: REP }, (_, r) => h(e, r));
  const group = (E) => { const by = new Map(); for (const e of E) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); } return by; };
  const mE = []; for (let q = W.qi0; q <= W.qi1; q++) if (q === W.qi1 || Q[q + 1].t.slice(0, 7) !== Q[q].t.slice(0, 7)) mE.push(q - W.qi0);
  const rets = (eq) => { const o = new Float64Array(eq.length); for (let i = 1; i < o.length; i++) o[i] = eq[i][1] / eq[i - 1][1] - 1; return o; };
  const sc = (r, k) => { let v = 1, pk = 1, dd = 0; for (let i = 1; i < r.length; i++) { v *= 1 + k * r[i] + (1 - k) * rf[i]; if (v > pk) pk = v; else if (v / pk - 1 < dd) dd = v / pk - 1; } return [Math.pow(v, 252 / (r.length - 1)) - 1, dd]; };
  const at = (r, D = 0.2) => { let a = 0, b = 4; for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (sc(r, m)[1] < -D) b = m; else a = m; } return sc(r, a)[0]; };
  const sharpe = (r) => { let s = 0, s2 = 0; const n = r.length - 1; for (let i = 1; i <= n; i++) { const x = r[i] - rf[i]; s += x; s2 += x * x; } return (s / n) / Math.sqrt(s2 / n - (s / n) ** 2) * Math.sqrt(252); };
  const one = (E, o, mixq = null) => { const x = run(W, group(E), null, o); let r = rets(x.eq); if (mixq) { r = r.map((y, i) => mixq.a * y + (1 - mixq.a) * mixq.x[i]); let v = 1; x.eq = x.eq.map(([d], i) => [d, i ? (v *= 1 + r[i]) : 1]); } const a = cut(x.eq, '0', '9999'); return { c: a[0], d: a[1], e: at(r), s: sharpe(r), k: x.k, u: x.used, m: mE.slice(1).map((q, j) => Math.log(x.eq[q][1] / x.eq[mE[j]][1])), g: SEGS[which].map((s) => cut(x.eq, s[1], s[2])) }; };
  const many = (E, o, mixq) => { const R = Array.from({ length: REP }, (_, r) => one(E.filter((e) => e.h[r] >= 0.2), o, mixq)); R.m = R[0].m.map((_, i) => mean(R.map((x) => x.m[i]))); return R; };
  const M = (R, f) => med(R.map(f)), diffT = (R, ref) => { const df = R.m.map((x, i) => x - ref.m[i]), a = mean(df), sd = Math.sqrt(mean(df.map((x) => (x - a) ** 2))); return [12 * a, a / (sd / Math.sqrt(df.length))]; };
  const say = (lb, R, ref) => { let t = ''; if (ref && ref !== R) { const [a, b] = diffT(R, ref); t = ` | 80+보다 연 ${p1(a)}p(t ${b.toFixed(1)}) · 낙폭 맞춘 수익이 나은 되풀이 ${Math.round(100 * R.filter((x, i) => x.e > ref[i].e).length / REP)}%`; }
    console.log(`  ${lb}: ${p1(M(R, (x) => x.c))}/${p1(M(R, (x) => x.d))} 비율 ${M(R, (x) => x.c / -x.d).toFixed(2)} 낙폭 맞춘 수익 ${p1(M(R, (x) => x.e))} 점수 ${M(R, (x) => x.s).toFixed(2)} 매수 ${M(R, (x) => x.k)} 투자 ${Math.round(100 * M(R, (x) => x.u))}% | ${SEGS[which].map((_, j) => `${p1(M(R, (x) => x.g[j][0]))}/${p1(M(R, (x) => x.g[j][1]))}`).join(' · ')}${t}`); return R; };
  const RULE = [['화면 규칙', ALL], ['통일안(공격 때만)', ALL.filter((e) => e.mk === 'go')]], SIZE = [['20%씩', { n: 5, f: 0.2 }], ['손실 1%', { n: 5, risk: 0.01, cap: 0.2 }]], K = {};
  console.log('== 2. 계좌(최대 5종목) RS 기준만 바꿈');
  for (const [rl, E] of RULE) for (const [sl, o] of SIZE) { console.log(`-- ${rl} · ${sl}`); const R = {}; for (const f of [70, 75, 80, 85, 90, 95]) R[f] = many(E.filter((e) => e.rs >= f), o); for (const f in R) say(`RS ${f}+`, R[f], R[80]); K[rl + sl] = R; }

  // 3) 운: 90+와 같은 수를 RS 80+에서 아무거나
  console.log('== 3. RS 80+ 신호에서 90+와 같은 수를 아무거나 골라 만든 계좌 200개와 비교'); let sd = 11; const rnd = () => { sd = Math.imul(sd, 48271) % 2147483647; return Math.abs(sd) / 2147483647; };
  for (const [rl, E] of RULE) for (const [sl, o] of SIZE) { const P = E.filter((e) => e.rs >= 80), n = Math.round(0.8 * P.filter((e) => e.rs >= 90).length), Z = Array.from({ length: 200 }, () => { const w = P.map((e) => [rnd(), e]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]).sort((a, b) => b.rs - a.rs); return one(w, o); }), R = K[rl + sl][90];
    const beat = (f) => { let w = 0; for (const x of R) for (const z of Z) w += f(x) > f(z); return Math.round(100 * w / (R.length * Z.length)); };
    console.log(`  ${rl} · ${sl}: 아무거나 ${p1(M(Z, (x) => x.c))}/${p1(M(Z, (x) => x.d))} 낙폭 맞춘 수익 ${p1(M(Z, (x) => x.e))} 대 RS 90+ ${p1(M(R, (x) => x.c))}/${p1(M(R, (x) => x.d))} ${p1(M(R, (x) => x.e))} · RS 90+가 이긴 짝: 수익 ${beat((x) => x.c)}% 낙폭 맞춘 수익 ${beat((x) => x.e)}%`); }

  // 4) 자리 수 · 큰 5종목 · 절반 · 섞기
  console.log('== 4. 다르게 해도 같은가(화면 규칙)'); const E = ALL, F = (f, X = E) => X.filter((e) => e.rs >= f);
  for (const n of [3, 8, 10]) { const o = { n, f: 1 / n }, a = many(F(80), o); say(`${n}종목 RS 80+`, a); say(`${n}종목 RS 90+`, many(F(90), o), a); }
  const top = C['돌파 매매 수익 RS 90+ − 80-89'].top, X5 = E.filter((e) => !top.includes(e.t)), five = SIZE[0][1]; { const a = many(F(80, X5), five); say(`${top.join(' ')} 빼고 RS 80+`, a); say('  같은 5종목 빼고 RS 90+', many(F(90, X5), five), a); }
  // 절반: run은 대기의 둘째 박스부터 절반으로 삼 → 크기를 줄이려면 신호마다 f를 달리 줘야 해 risk를 빌려 씀(크기 = 0.2 = r ÷ (손절 폭 + 1.5%p)가 되게 손절 폭 칸만 바꿈)
  { const half = F(80).map((e) => ({ ...e, risk: 0.2 / (e.rs >= 90 ? 0.2 : 0.1) - 0.015 })), o = { n: 5, risk: 0.2, cap: 0.2 }, full = F(80).map((e) => ({ ...e, risk: 1 - 0.015 })), a = many(full, o), a0 = K['화면 규칙20%씩'][80]; if (Math.abs(M(a, (x) => x.c) - M(a0, (x) => x.c)) > 1e-9) throw new Error('절반 크기 계산이 기준과 다름'); say('RS 80-89는 절반만(20%씩)', many(half, o), a0); }
  if (!SP) { const wt = { go: 1, wait: 0.5, stop: 0 }, x = [0]; for (let q = W.qi0 + 1; q <= W.qi1; q++) { const w = wt[S.MK[q - 1]]; x.push(w * (Q[q].c / Q[q - 1].c - 1) + (1 - w) * rf[q - W.qi0]); } const mq = { a: 0.25, x }, g = E.filter((e) => e.mk === 'go'), o = SIZE[1][1], a = many(F(80, g), o, mq); console.log('-- 종목 25%(통일안 · 손실 1%) + QQQ 1층 75%'); say('RS 80+', a); say('RS 90+', many(F(90, g), o, mq), a); }
  const gap = (Z) => { const d = [...new Set(Z.map((e) => W.qIdx[e.day]))].sort((a, b) => a - b); let m = 0, w = null; for (let i = 1; i < d.length; i++) if (d[i] - d[i - 1] > m) { m = d[i] - d[i - 1]; w = Q[d[i - 1]].t; } return `${m}거래일(${w}부터)`; }; console.log(`매수 신호가 하나도 없던 가장 긴 기간: RS 80+ ${gap(F(80))} · RS 90+ ${gap(F(90))}`);
  if (process.send) process.send(C);
}
