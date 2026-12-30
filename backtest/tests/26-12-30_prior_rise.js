// 26-12-30: "앞서 오른 종목이 뒤에도 더 오른다"는 가설이 기각된 것인가 (사용자 질문)
// 사용자 반론: 나스닥100을 뺀 S&P 500에서 약한 것은 주도주를 빼고 쟀기 때문이고, 오히려 가설을 받쳐 주는 근거 아닌가
// 앞 시험의 흠: world('sp')는 나스닥100에 '한 번이라도' 있던 종목을 전 기간에서 뺌 → 나중에 커서 들어갈 종목을 미리 알고 뺀 셈(앞날을 봄)
// 정의(돌리기 전에 정함): 앞 상승 = 126거래일 수익률, 그날 무리 안 위 20% · 결과 = 다음 63거래일 수익 − 같은 날 같은 무리 나머지 평균 · 5거래일마다 잼
//   t = 5거래일 간격 줄의 뉴이-웨스트(겹치는 기간만큼). 숫자를 고르지 않으려고 앞 기간 3 × 위 몫 2 × 뒤 기간 3 = 18칸을 함께 봄
// 무리: S&P 500 전체 · 그날 나스닥100이던 종목만 뺌(앞날을 안 봄, 2007-02부터) · 한 번이라도 있던 종목 뺌(앞 시험) · 겹치는 종목만 · 나스닥100
// 의심하기: 나중에 들어간 종목의 몫 · 아무 종목이나 같은 수만큼 빼기 · 문턱을 S&P 500 전체로 고정 · +80% 넘게 오른 종목 · 큰 5종목 빼기 · 프렌치 자료(미국 1927-, 유럽 · 일본 · 아시아)
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-30_prior_rise.js [아무 종목 빼기 되풀이, 기본 200]
const fs = require('fs'), path = require('path'), B = require('../lib/data.js'), { mean, med, pct, P } = require('../lib/stats.js');
const NR = +process.argv[2] || 200, STEP = 5, FROM = '1996-01-02', ND0 = '2007-02-01', LB = { '3개월': [63, 0], '6개월': [126, 0], '12개월(최근 1달 뺌)': [252, 21] }, HZ = [21, 63, 126];
const Z = B.sp500(), M = B.members(), cal = B.market().series['^IXIC'].map((r) => r[0]).filter((d) => d >= FROM);
const inIv = (iv, d) => !!iv && iv.some(([a, e]) => (a === null || a <= d) && (e === null || d < e)), ever = (t) => !!M.periods[t], later = (t, d) => M.periods[t].some(([a]) => a !== null && a > d);

// 한 줄 = 종목 · 날. 이상한 하루 등락(조정 안 된 분할 · 티커 재사용) 옆은 뺌. 사라진 종목은 마지막 종가까지
function build(series, iv, dual = {}) {
  const by = new Map(); cal.forEach((d, k) => { if (k % STEP === 0) by.set(d, []); });
  for (const t in iv) { const D = series[t]; if (!D || D.length < 300 || dual[t]) continue; const c = D.map((r) => r[3]), L = c.length, gone = D[L - 1][0] < '2026-12-01', J = [0]; for (let k = 1; k < L; k++) J.push(J[k - 1] + (c[k] / c[k - 1] > 2.2 || c[k] / c[k - 1] < 0.3 ? 1 : 0));
    for (let i = 252; i < L; i++) { const d = D[i][0], a = by.get(d); if (!a || !inIv(iv[t], d) || J[Math.min(L - 1, i + 126)] - J[i - 252]) continue;
      const o = { t, d, p: {}, f: {} }; o.p.RS = 0.4 * Math.log(c[i] / c[i - 63]) + 0.2 * Math.log(c[i] / c[i - 126]) + 0.2 * Math.log(c[i] / c[i - 189]) + 0.2 * Math.log(c[i] / c[i - 252]); { let v = 0, a2 = 0; for (let k = i - 49; k <= i; k++) v += c[k] * (D[k][4] || 0); for (let k = i - 125; k <= i; k++) a2 += Math.log(c[k] / c[k - 1]) ** 2; o.dv = v / 50; o.sd = Math.sqrt(a2 / 126); } for (const n in LB) o.p[n] = c[i - LB[n][1]] / c[i - LB[n][0]] - 1; for (const h of HZ) o.f[h] = i + h < L ? c[i + h] / c[i] - 1 : gone && i < L - 1 ? c[L - 1] / c[i] - 1 : null;
      a.push(o); } }
  return by; }
const nw = (x, lag) => { const n = x.length, m = mean(x), e = x.map((v) => v - m); let s = e.reduce((a, v) => a + v * v, 0); for (let l = 1; l <= lag; l++) { let g = 0; for (let i = l; i < n; i++) g += e[i] * e[i - l]; s += 2 * (1 - l / (lag + 1)) * g; } return m / (Math.sqrt(s) / n); };
// 날마다 위 q 평균 − 나머지 평균
function spread(by, keep, { lb = '6개월', q = 0.2, h = 63, from = FROM, to = '9999', min = 25, skip = null, own = true } = {}) {
  const S = []; for (const [d, all] of by) { if (d < from || d >= to) continue; const pool = own ? all.filter((o) => keep(o) && o.f[h] != null) : all.filter((o) => o.f[h] != null); if (pool.length < min) continue;
    const s = pool.map((o) => o.p[lb]).sort((a, b) => b - a), cut = s[Math.floor(q * s.length)], a = own ? pool : pool.filter(keep), up = a.filter((o) => o.p[lb] > cut && !(skip && skip.has(o.t))), dn = a.filter((o) => o.p[lb] <= cut); if (up.length < 3 || dn.length < 3) continue;
    S.push({ d, x: mean(up.map((o) => o.f[h])) - mean(dn.map((o) => o.f[h])), up, dn, h }); }
  return S; }
const sm = (S) => { const x = S.map((s) => s.x), h = S.length ? S[0].h : 63, Y = {}; for (const s of S) (Y[s.d.slice(0, 4)] = Y[s.d.slice(0, 4)] || []).push(s.x); const y = Object.values(Y); return { m: mean(x), t: nw(x, Math.ceil(h / STEP)), y: `${y.filter((v) => mean(v) > 0).length}/${y.length}`, n: S.length, k: mean(S.map((s) => s.up.length)) }; };
const f1 = (S) => { const r = sm(S); return `${P(r.m, 2)}p(t ${r.t.toFixed(1)}, ${r.y}년)`; };
const SP = build(Z.series, Z.intervals), ND = build(B.stocks().series, M.periods, M.dual);
const ALL = () => true, PIT = (o) => !inIv(M.periods[o.t], o.d), EV = (o) => !ever(o.t), BOTH = (o) => inIv(M.periods[o.t], o.d);
const U = [['S&P 500 전체', SP, ALL], ['그날 나스닥100인 종목만 뺌', SP, PIT], ['한 번이라도 나스닥100이면 뺌(앞 시험)', SP, EV], ['S&P 500이면서 나스닥100', SP, BOTH], ['나스닥100', ND, ALL]];
const SEG = [['1996-2002', '1996', '2003'], ['2003-2009', '2003', '2010'], ['2010-2019', '2010', '2020'], ['2020부터', '2020', '9999']];

console.log('== 1. 앞 6개월 위 20% − 나머지, 다음 63거래일 (2007-02부터, 같은 기간)');
for (const [n, by, k] of U) { const S = spread(by, k, { from: ND0 }), sum = {}; for (const s of S) for (const o of s.up) sum[o.t] = (sum[o.t] || 0) + (o.f[63] - mean(s.dn.map((x) => x.f[63]))) / s.up.length; const top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]);
  console.log(`${n}: ${f1(S)} · 위 종목 하루 평균 ${sm(S).k.toFixed(0)}개 · 큰 5종목(${top.join(' ')}) 빼면 ${f1(spread(by, k, { from: ND0, skip: new Set(top) }))} | ` + [['2007-2009', ND0, '2010'], ['2010-2019', '2010', '2020'], ['2020부터', '2020', '9999']].map(([l, a, b]) => `${l} ${f1(spread(by, k, { from: a, to: b }))}`).join(' · ')); }
console.log('1996년부터(나스닥100 구성을 아는 때는 2007년부터라 둘만): ' + [U[0], U[2]].map(([n, by, k]) => `${n} ${f1(spread(by, k))} | ` + SEG.map(([l, a, b]) => `${l} ${f1(spread(by, k, { from: a, to: b }))}`).join(' · ')).join('\n   '));

console.log('\n== 2. 18칸(앞 기간 3 × 위 10 · 20% × 뒤 21 · 63 · 126일): 플러스인 칸 · t 2 넘은 칸 · 63일로 맞춘 평균');
for (const [n, by, k] of U) for (const from of n === '나스닥100' || k === PIT || k === BOTH ? [ND0] : [FROM, ND0]) { const R = []; for (const lb in LB) for (const q of [0.1, 0.2]) for (const h of HZ) { const r = sm(spread(by, k, { lb, q, h, from })); R.push({ lb, q, h, m: r.m, t: r.t }); }
  console.log(`${n} ${from.slice(0, 4)}부터: ${R.filter((r) => r.m > 0).length}/18 · t 2 넘음 ${R.filter((r) => r.t >= 2).length} · t 범위 ${Math.min(...R.map((r) => r.t)).toFixed(1)}에서 ${Math.max(...R.map((r) => r.t)).toFixed(1)} · 평균 ${P(mean(R.map((r) => (r.m * 63) / r.h)), 2)}p | ` + Object.keys(LB).map((lb) => `${lb} 위 10% ${P(R.find((r) => r.lb === lb && r.q === 0.1 && r.h === 63).m)}p 20% ${P(R.find((r) => r.lb === lb && r.q === 0.2 && r.h === 63).m)}p`).join(' · ')); }

console.log('\n== 3. 누가 만들었나: S&P 500 전체에서 앞 6개월 위 20%(문턱 하나로 고정)를 나눠 봄 (2007-02부터, 나머지 80% 평균과 견줌)');
{ const G = { '그날 나스닥100': BOTH, '아직 아님 · 나중에 들어감': (o) => PIT(o) && ever(o.t) && later(o.t, o.d), '예전에 있었고 다시 안 들어감': (o) => PIT(o) && ever(o.t) && !later(o.t, o.d), '한 번도 없음': EV }, S = spread(SP, ALL, { from: ND0 }), tot = mean(S.map((s) => s.x));
  for (const g in G) { const x = [], w = [], b = []; for (const s of S) { const u = s.up.filter(G[g]), md = mean(s.dn.map((o) => o.f[63])), all = s.up.length + s.dn.length; w.push(u.length / s.up.length); b.push((u.length + s.dn.filter(G[g]).length) / all); if (u.length) x.push([mean(u.map((o) => o.f[63])) - md, u.length / s.up.length]); }
    const c = x.reduce((a, [v, k]) => a + v * k, 0) / S.length; console.log(`${g}: 위 20% 안 비율 ${P(mean(w), 0)} (전체에서는 ${P(mean(b), 0)}) · 나머지보다 ${P(mean(x.map((v) => v[0])), 2)}p(t ${nw(x.map((v) => v[0]), 13).toFixed(1)}) · 전체 차이 ${P(tot, 2)}p 가운데 보탠 몫 ${P(c, 2)}p`); }
  console.log('같은 네 무리의 앞 상승이 없던 종목(아래 80%)끼리: ' + Object.keys(G).map((g) => { const x = S.map((s) => { const u = s.dn.filter(G[g]); return u.length ? mean(u.map((o) => o.f[63])) - mean(s.dn.map((o) => o.f[63])) : null; }).filter((v) => v != null); return `${g} ${P(mean(x), 2)}p(t ${nw(x, 13).toFixed(1)})`; }).join(' · ')); }

console.log(`\n== 4. 아무 종목이나 같은 수만큼 빼면 (${NR}번)`);
{ const nm = [...new Set([...SP.values()].flat().map((o) => o.t))], n = nm.filter(ever).length, full = sm(spread(SP, ALL, { from: ND0 })).m, evr = sm(spread(SP, EV, { from: ND0 })).m; let s = 11; const rnd = () => ((s = Math.imul(s, 48271) % 2147483647), Math.abs(s) / 2147483647), R = [];
  for (let r = 0; r < NR; r++) { const z = [...nm]; for (let i = z.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [z[i], z[j]] = [z[j], z[i]]; } const X = new Set(z.slice(0, n)); R.push(sm(spread(SP, (o) => !X.has(o.t), { from: ND0 })).m); }
  console.log(`${nm.length}종목 가운데 ${n}종목을 뺌: 전체 ${P(full, 2)}p → 아무거나 빼면 가운데 ${P(med(R), 2)}p(5-95% ${P(pct(R, 0.05), 2)}p에서 ${P(pct(R, 0.95), 2)}p) · 나스닥100에 있던 종목을 빼면 ${P(evr, 2)}p(아무거나 뺀 것 중 더 낮은 비율 ${P(mean(R.map((x) => +(x <= evr))), 1)})`); }

console.log('\n== 5. 크게 오른 종목만(6개월 +50% · +80%), 다음 63 · 126거래일을 같은 날 무리 평균과 견줌');
for (const [n, by, k] of U) { const o1 = []; for (const x0 of [0.5, 0.8]) for (const h of [63, 126]) { const X = []; let c = 0; for (const [d, all] of by) { if (d < ND0) continue; const a = all.filter((o) => k(o) && o.f[h] != null), u = a.filter((o) => o.p['6개월'] >= x0); if (a.length < 25 || !u.length) continue; c += u.length; X.push(mean(u.map((o) => o.f[h])) - mean(a.map((o) => o.f[h]))); } o1.push(`+${100 * x0}% ${h}일 ${P(mean(X), 1)}p(t ${nw(X, Math.ceil(h / STEP)).toFixed(1)}, ${c}줄)`); } console.log(`${n}: ${o1.join(' · ')}`); }

console.log('\n== 6. 앞 상승 순위 10칸(적게 오름 → 많이 오름)의 다음 63일 − 무리 평균 · 맨 위 두 칸의 t');
for (const [n, by, k, from] of [[U[0][0], SP, ALL, FROM], [U[1][0], SP, PIT, ND0], [U[2][0], SP, EV, FROM], [U[4][0], ND, ALL, ND0]]) for (const lb of ['6개월', 'RS']) { const D = Array.from({ length: 10 }, () => []); for (const [d, all] of by) { if (d < from) continue; const a = all.filter((o) => k(o) && o.f[63] != null).sort((x, y) => x.p[lb] - y.p[lb]); if (a.length < 50) continue; const m = mean(a.map((o) => o.f[63])); for (let j = 0; j < 10; j++) D[j].push(mean(a.slice(Math.floor((j * a.length) / 10), Math.floor(((j + 1) * a.length) / 10)).map((o) => o.f[63])) - m); } console.log(`${n} ${from.slice(0, 4)}부터 · ${lb === 'RS' ? '화면 RS 점수' : '6개월 상승'}: ${D.map((x) => P(mean(x))).join(' ')} | 80-90위 칸 t ${nw(D[8], 13).toFixed(1)} · 90위 넘는 칸 t ${nw(D[9], 13).toFixed(1)}`); }
{ const sum = {}, day = new Map(); for (const [d, all] of ND) { if (d < ND0) continue; const a = all.filter((o) => o.f[63] != null).sort((x, y) => y.p.RS - x.p.RS); if (a.length < 50) continue; const m = mean(a.map((o) => o.f[63])), u = a.slice(0, Math.ceil(a.length / 10)); day.set(d, [m, u]); for (const o of u) sum[o.t] = (sum[o.t] || 0) + (o.f[63] - m) / u.length; } const top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]), X = [...day.values()].map(([m, u]) => { const z = u.filter((o) => !top.includes(o.t)); return z.length ? mean(z.map((o) => o.f[63])) - m : null; }).filter((v) => v != null); { const all = [...day].map(([d, [m, u]]) => [d, mean(u.map((o) => o.f[63])) - m]), Y = {}; for (const [d, x] of all) (Y[d.slice(0, 4)] = Y[d.slice(0, 4)] || []).push(x); console.log('나스닥100 화면 RS 90위 넘는 칸: ' + [['2007-2009', '2007', '2010'], ['2010-2019', '2010', '2020'], ['2020부터', '2020', '9999']].map(([l, a, b]) => { const x = all.filter((r) => r[0] >= a && r[0] < b).map((r) => r[1]); return `${l} ${P(mean(x))}p(t ${nw(x, 13).toFixed(1)})`; }).join(' · ') + ` · 나은 해 ${Object.values(Y).filter((v) => mean(v) > 0).length}/${Object.keys(Y).length}`); }
  console.log(`나스닥100 화면 RS 90위 넘는 칸에서 큰 5종목(${top.join(' ')}) 빼면 ${P(mean(X))}p(t ${nw(X, 13).toFixed(1)})`); }

console.log('\n== 6-1. 나스닥100 안과 밖의 차이는 우연인가 · 주도주를 이름 대신 그날 아는 성질로 정해도 같은가 (앞 6개월 위 20% − 나머지, 63일, 2007-02부터)');
{ const m2 = (by, k) => new Map(spread(by, k, { from: ND0 }).map((s) => [s.d, s.x])), dif = (a, b) => { const x = [...a].filter(([d]) => b.has(d)).map(([d, v]) => v - b.get(d)); return `${P(mean(x), 2)}p(t ${nw(x, 13).toFixed(1)})`; };
  console.log(`S&P 500이면서 나스닥100 − 그날 나스닥100 아닌 종목: ${dif(m2(SP, BOTH), m2(SP, PIT))} · 나스닥100 − 그날 나스닥100 아닌 S&P 500: ${dif(m2(ND, ALL), m2(SP, PIT))}`);
  for (const [n, by, k0] of [['S&P 500 전체', SP, ALL], ['그날 나스닥100 아닌 S&P 500', SP, PIT], ['나스닥100', ND, ALL]]) for (const [l, f] of [['거래대금', 'dv'], ['흔들림', 'sd']]) { const cut = new Map(); for (const [d, all] of by) { const z = all.filter(k0).map((o) => o[f]).sort((a, b) => a - b); if (z.length) cut.set(d, [z[Math.floor(z.length / 3)], z[Math.floor((2 * z.length) / 3)]]); } const hi = (o) => k0(o) && o[f] > cut.get(o.d)[1], lo = (o) => k0(o) && o[f] <= cut.get(o.d)[0], A = m2(by, hi), C = m2(by, lo); console.log(`${n} · ${l} 위 3분의 1 안에서 ${f1(spread(by, hi, { from: ND0 }))} · 아래 3분의 1 안에서 ${f1(spread(by, lo, { from: ND0 }))} · 차이 ${dif(A, C)}`); } }

console.log('\n== 7. 나스닥100과 상관없는 자료: 프렌치 교수(사라진 회사 포함), 앞 12개월에서 최근 1달 뺌, 하루 수익의 연 환산 차이');
{ const read = (f, cols) => { const o = []; let on = false; for (const l of fs.readFileSync(path.join(B.DIR, f), 'utf8').split(/\r?\n/)) { if (/Average Value Weighted/i.test(l)) { on = true; continue; } if (/Average Equal Weighted/i.test(l)) break; const p = l.split(',').map((x) => x.trim()); if (on && /^\d{8}$/.test(p[0])) { const v = p.slice(1, cols + 1).map(Number); if (v.every((x) => x > -99)) o.push([p[0], v]); } } return o; };
  const g = (R, f, a = '0', b = '9') => { const x = R.filter((r) => r[0] >= a && r[0] < b).map((r) => f(r[1]) / 100), m = mean(x), s = Math.sqrt(mean(x.map((v) => (v - m) ** 2))); return `${P(m * 252)}p(t ${((m / s) * Math.sqrt(x.length)).toFixed(1)})`; };
  const us = read('ff_momentum_daily.csv', 10), hi = (v) => v[9] - mean(v), hl = (v) => (v[8] + v[9]) / 2 - mean(v.slice(0, 8)); console.log('미국 가장 많이 오른 10% − 열 묶음 평균: ' + [['1927-2026', '1927', '9'], ['1927-1970', '1927', '1971'], ['1971-1995', '1971', '1996'], ['1996-2006', '1996', '2007'], ['2007-2026', '2007', '9']].map(([l, a, b]) => `${l} ${g(us, hi, a, b)}`).join(' · ')); console.log('미국 위 20% − 나머지 80%: ' + [['1927-2026', '1927', '9'], ['1927-1970(나스닥이 생기기 전)', '1927', '1971'], ['2007-2026', '2007', '9']].map(([l, a, b]) => `${l} ${g(us, hl, a, b)}`).join(' · '));
  for (const [n, f] of [['유럽', 'Europe'], ['일본', 'Japan'], ['아시아태평양', 'Asia_Pacific_ex_Japan']]) { const r = read('ff/' + f + '_6_Portfolios_ME_Prior_250_20_daily.csv', 6); console.log(`${n} 큰 회사 가운데 많이 오른 30% − 나머지 두 묶음: ${r[0][0].slice(0, 4)}부터 ${g(r, (v) => v[5] - (v[3] + v[4]) / 2)} · 2007년부터 ${g(r, (v) => v[5] - (v[3] + v[4]) / 2, '2007')}`); } }
