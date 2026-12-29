// 26-12-29: 제로베이스 베이스 정의 4 — 얼마나 긴 기간을 어떻게 나눠 봐야 믿을 수 있나 + 처음 보는 자료로 다시 확인
// 자료: scripts/bt_fetch_long.py (S&P 500 실제 구성 1996- · 프렌치 교수 1926- 하루 자료)
// 정의와 문턱은 나스닥100 시험(1 · 2 · 3번)에서 정한 그대로 고정: 6개월 +80% · 쉼 5-40일 · 종가 돌파. 여기서 숫자를 다시 고르지 않음
// 검증 질문:
//   1) 100년 자료에서 창 길이마다 결론이 거꾸로 나올 확률(강한 종목이 더 오른다는, 이미 널리 확인된 효과로 잼)
//   2) 나스닥100 시험에서 +80% 돌파의 오차로 볼 때 몇 년이 있어야 하나 · 해마다 빠진 종목이 얼마나 되나 · 구간마다 큰 하락이 들어 있나
//   3) 나스닥100에 한 번도 없던 S&P 500 종목 1996-2026에서 같은 정의가 통하나(1996-2006은 처음 보는 기간)
//   4) 같은 자료에서 갈아타기(쉬는 종목을 팔고 돌파 종목으로) 계좌가 통하나
//   5) S&P 500에서 약해진 까닭이 '폭락 뒤 반등'인가(1년 새 고점 돌파인지 · 상승 전에 얼마나 빠져 있었는지로 나눔, 결과를 본 뒤 더한 질문)
// 실행: node backtest/tests/26-12-29_base_zero_4_period.js [되풀이 수, 기본 60]
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const Bd = require('../lib/data.js');
const { mean, med, pct, P, ok, cagrMdd } = require('../lib/stats.js');
const { run, exitOf } = require('./26-12-29_base_zero_3_wait_cost.js');
const N = +process.argv[2] || 60;
const tstat = (a) => { const m = mean(a), v = Math.sqrt(mean(a.map((x) => (x - m) ** 2))); return (m / v) * Math.sqrt(a.length); };

function cl(a, f) { const m = new Map(); for (const o of a) if (o[f] != null) { const k = o.day.slice(0, 7), z = m.get(k) || [0, 0]; z[0] += o[f]; z[1]++; m.set(k, z); } let s = 0, n = 0, v = 0; for (const [x, y] of m.values()) { s += x; n += y; } const mu = s / n; for (const [x, y] of m.values()) v += (x - y * mu) ** 2; return [mu, mu / (Math.sqrt(v) / n)]; }
const rest = (o, x) => !o.nh && o.adv >= x && o.age >= 5 && o.age <= 40, brk = (o, x) => o.nh && o.adv >= x && o.age >= 5 && o.age <= 40;

console.log('== 1. 창 길이마다 거꾸로 나올 확률 (앞 1년 가장 많이 오른 10% − 열 묶음 평균, 1927-2026)');
{ const Y = {}; let on = false; for (const l of fs.readFileSync(path.join(Bd.DIR, 'ff_momentum_daily.csv'), 'utf8').split(/\r?\n/)) { if (/Average Value Weighted/i.test(l)) { on = true; continue; } if (/Average Equal Weighted/i.test(l)) break; const p = l.split(',').map((x) => x.trim()); if (!on || !/^\d{8}$/.test(p[0])) continue; const v = p.slice(1, 11).map(Number); if (v.every((x) => x > -99)) (Y[+p[0].slice(0, 4)] = Y[+p[0].slice(0, 4)] || []).push((v[9] - mean(v)) / 100); }
  const ys = Object.keys(Y).map(Number).filter((y) => Y[y].length > 200), f = (a, b) => { const z = ys.filter((y) => y >= a && y <= b).flatMap((y) => Y[y]); return `${a}-${b} 연 ${P(mean(z) * 252)}p(t ${tstat(z).toFixed(1)})`; };
  console.log(['1927-2026', '1927-1949', '1950-1974', '1975-1999', '2000-2026', '2007-2018', '2019-2026'].map((s) => f(...s.split('-').map(Number))).join(' · '));
  console.log(`나은 해 ${ys.filter((y) => mean(Y[y]) > 0).length}/${ys.length}`);
  for (const w of [1, 3, 5, 8, 10, 12, 15, 20, 30]) { let n = 0, bad = 0, sig = 0; for (let i = 0; i + w <= ys.length; i++) { const z = ys.slice(i, i + w).flatMap((y) => Y[y]); n++; bad += mean(z) <= 0; sig += tstat(z) >= 2; } console.log(`${String(w).padStart(2)}년 창 ${n}개: 거꾸로 나옴 ${Math.round((100 * bad) / n)}% · t 2 넘음 ${Math.round((100 * sig) / n)}%`); } }

console.log('\n== 2. 나스닥100 자료: 해마다 일봉 있는 비율 · 필요한 햇수 · 구간');
{ const S = Bd.stocks().series, have = {}; for (const t in S) have[t] = new Set(S[t].map((r) => r[0])); const cal = Bd.market().series.QQQ.map((r) => r[0]).filter((d) => d >= Bd.members().from), c = {}; cal.forEach((d, i) => { if (i % 10) return; const z = (c[d.slice(0, 4)] = c[d.slice(0, 4)] || [0, 0]); for (const t of Bd.membersOn(d)) { z[1]++; z[0] += !!(have[t] && have[t].has(d)); } }); console.log(Object.entries(c).map(([y, [a, b]]) => `${y} ${Math.round((100 * a) / b)}%`).join(' · '));
  const X = Bd.market().series['^NDX']; for (const [a, b] of [['1996', '2003'], ['2003', '2010'], ['2010', '2020'], ['2020', '2027']]) { const z = X.filter((r) => r[0] >= a && r[0] < b).map((r) => [r[0], r[3]]), k = cagrMdd(z); console.log(`${a}-${+b - 1} 나스닥100 연 ${P(k.cagr)} 낙폭 ${P(k.mdd, 0)}`); } }

const P0 = require('./26-12-29_base_zero_panel.js'), NDXROWS = P0.build().rows;
{ const z = NDXROWS.filter((o) => brk(o, 0.8) && o.ex126 != null), [m, t] = cl(z, 'ex126'), se = m / t, need = (e, k) => Math.round(20 * ((k * se) / e) ** 2); console.log(`나스닥100 +80% 돌파 20년 평균 ${P(m)} 오차 ${P(se)} → 진짜 차이가 7.5%면 t 2에 ${need(0.075, 2)}년 · t 3에 ${need(0.075, 3)}년, 절반(3.75%)이면 ${need(0.0375, 2)}년 · ${need(0.0375, 3)}년`); }

console.log('\n== 3. 처음 보는 종목: S&P 500 실제 구성, 나스닥100에 한 번이라도 있었던 종목은 뺌');
const Z = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(Bd.DIR, 'sp500.json.gz')))), NDX = new Set(Object.keys(Bd.members().periods));
const cal = Bd.market().series['^IXIC'].map((r) => r[0]).filter((d) => d >= '1996-01-02'), SER = {}, IDX = {}, rows = [], by = new Map(), cov = {};
let nT = 0, nJump = 0;
for (const t in Z.intervals) {
  const mem = (d) => Z.intervals[t].some(([s, e]) => s <= d && (e === null || d < e)), D = Z.series[t] || [], idx = {}; D.forEach((r, i) => (idx[r[0]] = i));
  for (let k = 0; k < cal.length; k += 21) if (mem(cal[k])) { const z = (cov[cal[k].slice(0, 4)] = cov[cal[k].slice(0, 4)] || [0, 0]); z[1]++; z[0] += idx[cal[k]] != null; }
  if (NDX.has(t) || D.length < 300) continue;
  const c = D.map((r) => r[1]), L = c.length, gone = D[L - 1][0] < '2026-12-01'; SER[t] = c; IDX[t] = idx; nT++;
  const jump = [0]; for (let k = 1; k < L; k++) jump.push(jump[k - 1] + (c[k] / c[k - 1] > 2.2 || c[k] / c[k - 1] < 0.3 ? 1 : 0));          // 티커 재사용 · 조정 안 된 분할 의심
  for (let i = 252; i < L; i++) { const day = D[i][0]; if (day < '1996' || !mem(day)) continue; if (jump[Math.min(L - 1, i + 126)] - jump[i - 252]) { nJump++; continue; }
    const x = c[i]; let q = i - 126; for (let k = i - 126; k < i; k++) if (c[k] >= c[q]) q = k; let m = Infinity; for (let k = q - 126; k <= q; k++) if (c[k] < m) m = c[k];
    const o = { t, i, q, day, yr: +day.slice(0, 4), c: x, age: i - q, nh: x > c[q], adv: c[q] / m - 1 };
    for (const h of [20, 60, 126]) o['f' + h] = i + h < L ? c[i + h] / x - 1 : gone && i < L - 1 ? c[L - 1] / x - 1 : null;                 // 사라진 종목은 마지막 종가까지
    if (o.age >= 5 && o.age <= 40) { o.s50 = i + 126 < L || gone ? 0 : null; if (o.s50 === 0) for (let k = i + 1; k <= i + 126 && k < L; k++) { if (c[k] <= x * 0.85) break; if (c[k] >= x * 1.5) { o.s50 = 1; break; } } }
    rows.push(o); if (!by.has(day)) by.set(day, []); by.get(day).push(o); } }
for (const a of by.values()) for (const h of [20, 60, 126]) { const z = ok(a.map((o) => o['f' + h])), m = mean(z); for (const o of a) o['ex' + h] = o['f' + h] != null && z.length > 50 ? o['f' + h] - m : null; }
console.log(`${nT}종목 · ${rows.length}줄(이상한 하루 등락 옆이라 뺀 줄 ${nJump}) | S&P 500 전체 해마다 일봉 있는 비율: ` + Object.entries(cov).map(([y, [a, b]]) => `${y} ${Math.round((100 * a) / b)}%`).join(' · '));
const g = (a, f) => { const [m, t] = cl(a, f); return `${P(m)}(t ${t.toFixed(1)})`; };
const yrs = (a) => { const m = {}; for (const o of a) if (o.ex126 != null) (m[o.yr] = m[o.yr] || []).push(o.ex126); const v = Object.values(m); return `${v.filter((x) => mean(x) > 0).length}/${v.length}`; };
const PER = [['1996-2002', '1996', '2003'], ['2003-2009', '2003', '2010'], ['2010-2019', '2010', '2020'], ['2020-2026', '2020', '2027'], ['| 1996-2006', '1996', '2007'], ['| 2007-2018', '2007', '2019'], ['| 2019-2026', '2019', '2027'], ['| 전체', '1996', '2027']];
for (const [nm, a, b] of PER) { const f = (o) => o.day >= a && o.day < b, H = rows.filter((o) => f(o) && brk(o, 0.8)), W = rows.filter((o) => f(o) && o.nh && o.age >= 5 && o.age <= 40 && o.adv < 0.4), R = rows.filter((o) => f(o) && rest(o, 0.8)), s = (z) => Math.round(100 * mean(ok(z.map((o) => o.s50)))) + '%';
  const bt = {}; for (const o of H) if (o.ex126 != null) bt[o.t] = (bt[o.t] || 0) + o.ex126; const top = Object.entries(bt).sort((x, y) => y[1] - x[1]).slice(0, 5).map((x) => x[0]);
  console.log(`${nm.padEnd(12)} +80% 돌파 n${H.length} 126일 시장 대비 ${g(H, 'ex126')} 나은 해 ${yrs(H)} 큰 5종목 빼면 ${g(H.filter((o) => !top.includes(o.t)), 'ex126')} · +50% 먼저 ${s(H)} | +40% 미만 돌파 n${W.length} ${g(W, 'ex126')} · ${s(W)} | +80% 쉬는 중 ${g(R, 'ex126')}`); }
console.log('같은 날 돌파 − 쉬는 종목(+80%):', PER.map(([nm, a, b]) => { const z = []; for (const [d, A] of by) { if (d < a || d >= b) continue; const u = A.filter((o) => brk(o, 0.8)), v = A.filter((o) => rest(o, 0.8)); if (!u.length || !v.length) continue; const o = { day: d }; for (const h of [20, 60]) { const p = ok(u.map((q) => q['f' + h])), q = ok(v.map((q) => q['f' + h])); o['d' + h] = p.length && q.length ? mean(p) - mean(q) : null; } z.push(o); } return `${nm} 20일 ${g(z, 'd20')} 60일 ${g(z, 'd60')}`; }).join(' · '));

console.log(`\n== 4. 갈아타기 계좌 · 자리 5개 · 처음 보는 종목 (무작위 고르기 ${N}번 중앙값)`);
const RATE = {}; { const irx = Bd.market().series['^IRX']; let k = 0, l = 0; for (const d of cal) { while (k < irx.length && irx[k][0] <= d) l = irx[k++][3]; RATE[d] = l; } }
const ENV = { SER, IDX, RATE, cal }, A4 = PER.slice(0, 4), win = { mix: [], ctrl: [], bo: [] };
for (const X of [0.8, 0.6]) for (const [T, s0, l] of [[0.2, 0.1, '처음 −10% · 최고 종가 −20%'], [0.25, 0, '최고 종가 −25%']]) { console.log(`-- 상승 ${P(X, 0)} 넘음 · ${l} | ` + A4.map((p) => p[0]).join(' · '));
  const mk = (f) => { const m = new Map(); for (const o of rows) if (f(o, X)) { if (!m.has(o.day)) m.set(o.day, []); m.get(o.day).push({ o, x: exitOf(SER, o, T, s0) }); } return m; }, BO = mk(brk), IN = mk(rest), R = {};
  for (const [m, n] of [['bo', '돌파만, 없으면 현금'], ['in', '쉬는 중에만'], ['mix', '안 갈아탐'], ['ctrl', '다른 쉬는 종목으로'], ['swap', '돌파 종목으로 갈아탐']]) console.log(n.padEnd(14), A4.map(([, a, b], j) => { const r = []; for (let k = 0; k < N; k++) r.push(run(ENV, BO, IN, m, 5, a, b)); (R[m] = R[m] || [])[j] = med(r.map((z) => z.cagr)); return `${P(R[m][j])}/${P(med(r.map((z) => z.mdd)), 0)} 투자 ${Math.round(100 * med(r.map((z) => z.inv)))}%`; }).join(' · '));
  for (const j of [0, 1, 2, 3]) { win.mix.push(R.swap[j] - R.mix[j]); win.ctrl.push(R.swap[j] - R.ctrl[j]); win.bo.push(R.bo[j] - R.in[j]); } }
for (const [k, n] of [['mix', '갈아탐 − 안 갈아탐'], ['ctrl', '갈아탐 − 다른 쉬는 종목으로'], ['bo', '돌파만 − 쉬는 중에만']]) console.log(`${n}: 나은 칸 ${win[k].filter((x) => x > 0).length}/${win[k].length} 평균 ${P(mean(win[k]))}p`);

console.log('\n== 5. 폭락 뒤 반등이라서인가 (+80% 돌파, 126일 시장 대비)');
for (const [nm, RW, S] of [['S&P 500(나스닥100 밖)', rows, SER], ['나스닥100', NDXROWS, P0.SER]]) { const H = RW.filter((o) => brk(o, 0.8));
  for (const o of H) { const c = S[o.t]; let h = 0; for (let k = Math.max(0, o.i - 252); k < o.i; k++) h = Math.max(h, c[k]); o.nh1 = o.c >= h; let lo = o.q; for (let k = Math.max(0, o.q - 126); k <= o.q; k++) if (c[k] < c[lo]) lo = k; let ph = 0; for (let k = Math.max(0, lo - 252); k <= lo; k++) ph = Math.max(ph, c[k]); o.fall = 1 - c[lo] / ph; }
  console.log(nm + ' | ' + [['1년 새 고점 돌파', (o) => o.nh1], ['새 고점 아님', (o) => !o.nh1], ['상승 전 50% 넘게 빠졌던 종목', (o) => o.fall > 0.5], ['30-50%', (o) => o.fall > 0.3 && o.fall <= 0.5], ['30% 안', (o) => o.fall <= 0.3]].map(([l, f]) => { const z = H.filter(f); return `${l} n${z.length} ${g(z, 'ex126')}`; }).join(' · ')); }
