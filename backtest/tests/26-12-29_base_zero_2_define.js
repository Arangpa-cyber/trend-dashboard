// 26-12-29: 제로베이스 베이스 정의 2 — 초수익이 나오는 쉼(베이스)은 무엇이 다른가
// 사전 지식(15일 · 35% · 200일선 · RS · 주도 산업)을 하나도 안 쓰고, 쉼의 특징을 하나씩 나눠 이후 성적을 봄. 자료판은 26-12-29_base_zero_panel.js
// 정의 후보 = 상승: 꼭대기(최근 126일 최고 종가)가 그 앞 126일 최저 종가의 1.8배 이상 · 쉼: 꼭대기 뒤 5-40거래일 새 고점 없음 · 돌파: 종가 > 꼭대기 종가
// 검증 질문:
//   1) 쉬기 전 상승 폭으로 나누면 초수익 확률 · 빠르기 · 시장 대비가 어떻게 달라지나
//   2) 재는 창(3 · 6 · 9 · 12개월)과 문턱을 바꿔도 같은가
//   3) 흔들림이 큰 종목이라서인가(흔들림 상위 40%끼리 · 짝 비교) · 그냥 많이 오른 종목을 아무 날 사도 같은가
//   4) 돌파 날이 쉬는 중에 사는 것보다 나은가 · 빠른가 (가설의 둘째 부분) · 오래 쉬면 어떻게 되나
//   5) 쉼의 모양(길이 · 깊이 · 조용함 · 거래량 · 저점 위치 …)이 그 안에서 더 가르나
//   6) 우연 · 몇 종목 · 몇 해 덕인가(해 단위로 다시 뽑기 2000번, 가장 많이 번 5종목 빼기, 해마다)
//   7) 1년에 2배 오른 구간 중 몇 %를 이 정의가 잡나
//   8) 지금 3층 신호(단순 박스 · RS 80 · 주도 산업 · 1층)를 이 기준으로 나누면
//   9) 계좌로 돌리면(파는 규칙 · 자리 수를 바꿔 가며)
// 실행: node backtest/tests/26-12-29_base_zero_2_define.js
const { build, SER, QD } = require('./26-12-29_base_zero_panel.js');
const { mean, med, P, ok, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');
const { rows } = build();
const PER = [['2007-2018', (o) => o.yr < 2019], ['2019-2026', (o) => o.yr >= 2019]];
const BASE = (o, x = 0.8) => o.nh && o.age >= 5 && o.age <= 40 && o.adv >= x;
const BO = rows.filter((o) => o.nh && o.age >= 5 && o.age <= 40);
// 달 단위로 묶은 표준오차(겹치는 날 · 같은 장세를 한 덩어리로)
function cl(a, f) { const m = new Map(); for (const o of a) if (o[f] != null) { const k = o.day.slice(0, 7), z = m.get(k) || [0, 0]; z[0] += o[f]; z[1]++; m.set(k, z); } let s = 0, n = 0, v = 0; for (const [x, y] of m.values()) { s += x; n += y; } const mu = s / n; for (const [x, y] of m.values()) v += (x - y * mu) ** 2; return [mu, mu / (Math.sqrt(v) / n)]; }
const yrs = (a, f) => { const m = new Map(); for (const o of a) if (o[f] != null) { const z = m.get(o.yr) || [0, 0]; z[0] += o[f]; z[1]++; m.set(o.yr, z); } return [...m.values()].filter(([x]) => x > 0).length + '/' + m.size; };
const g = (a, f) => { const [m, t] = cl(a, f); return `${P(m)}(t ${t.toFixed(1)})`; };
const pc = (a, f) => { const z = ok(a.map((o) => o[f])); return z.length ? Math.round(100 * mean(z)) + '%' : '-'; };
const line = (nm, a) => console.log(nm.padEnd(22), a.length < 15 ? `n=${a.length}` : `n=${String(a.length).padStart(6)} · ${String(new Set(a.map((o) => o.t)).size).padStart(3)}종목 | 126일 시장 대비 ${g(a, 'ex126').padStart(15)} 나은 해 ${yrs(a, 'ex126').padStart(5)} 중앙 ${P(med(ok(a.map((o) => o.ex126))))} 짝 대비 ${g(a, 'm126')} | +20% 먼저(60일) ${pc(a, 's20')} · +50% 먼저(126일) ${pc(a, 's50')} · 1년 안 2배 ${pc(a, 'big')} · 60일 안 −10% ${pc(a, 'dn')}`);
module.exports = { rows, BASE, cl, g };
if (require.main !== module) return;

console.log('== 1. 쉬기 전 상승 폭 (쉼 5-40일을 넘은 날 삼)');
for (const [nm, f] of PER) { console.log('-- ' + nm); line('모든 종목 · 모든 날', rows.filter(f)); for (const [a, b] of [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1], [1, 1.5], [1.5, 99]]) line(`상승 ${P(a, 0)}-${b > 9 ? '' : P(b, 0)}`, BO.filter(f).filter((o) => o.adv >= a && o.adv < b)); line('★ +80% 넘음', BO.filter(f).filter((o) => o.adv >= 0.8)); line('+40% 못 미침', BO.filter(f).filter((o) => o.adv < 0.4)); }

console.log('\n== 2. 재는 창 × 문턱: 126일 시장 대비 · 나은 해 · 126일 안 +50% 먼저');
for (const [nm, f] of PER) { console.log('-- ' + nm); for (const w of [63, 126, 189, 252]) console.log(`${w}일`.padEnd(6), [0.2, 0.4, 0.6, 0.8, 1, 1.5, 2].map((x) => { const a = BO.filter(f).filter((o) => o.advW[w] >= x); return `${P(x, 0)}+ n${a.length}${a.length > 25 ? ` ${g(a, 'ex126')} ${yrs(a, 'ex126')} ${pc(a, 's50')}` : ''}`; }).join(' | ')); }

console.log('\n== 3. 흔들림 탓인가 · 그냥 많이 오른 종목이면 되나');
for (const [nm, f] of PER) { console.log('-- ' + nm + ' 흔들림 상위 40% 종목끼리'); for (const [a, b] of [[0, 0.4], [0.4, 0.8], [0.8, 99]]) line(`상승 ${P(a, 0)}-${b > 9 ? '' : P(b, 0)}`, BO.filter(f).filter((o) => o.ksd >= 0.6 && o.adv >= a && o.adv < b));
  line('6개월 +80% 아무 날', rows.filter(f).filter((o) => o.r126 >= 0.8)); line('6개월 상승 상위 5%', rows.filter(f).filter((o) => o.k126 >= 0.95)); }

console.log('\n== 4. 언제 사나 (상승 +80% 넘은 뒤)');
const ST = [['새 고점 · 쉼 1-4', (o) => o.nh && o.age < 5], ['돌파 · 쉼 5-40', (o) => o.nh && o.age >= 5 && o.age <= 40], ['돌파 · 쉼 41-126', (o) => o.nh && o.age > 40], ['쉬는 중 5-24일', (o) => !o.nh && o.age >= 5 && o.age < 25], ['쉬는 중 25-40일', (o) => !o.nh && o.age >= 25 && o.age <= 40], ['쉬는 중 41-126일', (o) => !o.nh && o.age > 40]];
for (const [nm, f] of PER) { console.log('-- ' + nm); for (const [lb, s] of ST) { const a = rows.filter((o) => f(o) && o.adv >= 0.8 && s(o)); line(lb, a); console.log(' '.repeat(22), `빠르기: 20일 시장 대비 ${g(a, 'ex20')} · 60일 ${g(a, 'ex60')}`); } }

console.log('\n== 5. 쉼의 모양이 더 가르나 (상승 +60% 넘은 돌파, 특징마다 큰 절반 − 작은 절반의 126일 시장 대비)');
const FE = [['adv', '★ 쉬기 전 상승 폭'], ['age', '쉰 날 수'], ['bd', '깊이'], ['Dn', '깊이 ÷ 평소 흔들림'], ['loPos', '저점 위치(뒤쪽)'], ['uph', '위쪽 절반에 머문 비율'], ['vr', '쉬는 동안 흔들림 비율'], ['t10', '돌파 전 10일 흔들림'], ['rng10', '돌파 전 10일 폭'], ['volR', '쉬는 동안 거래량 비율'], ['volB', '돌파 날 거래량 배수'], ['day1', '돌파 날 상승률'], ['gap', '꼭대기를 넘은 폭'], ['oh', '1년 최고까지 남은 거리']];
const half = (a, k) => { const s = a.filter((o) => o[k] != null && isFinite(o[k])).sort((x, y) => x[k] - y[k]), h = s.length >> 1, lo = s.slice(0, h), hi = s.slice(h); const [m1, t1] = cl(hi, 'ex126'), [m0, t0] = cl(lo, 'ex126'); const se = Math.hypot(m1 / t1, m0 / t0); return [m1 - m0, (m1 - m0) / se]; };
for (const [k, lb] of FE) { const r = PER.map(([, f]) => half(rows.filter((o) => f(o) && BASE(o, 0.6)), k)); console.log(lb.padEnd(18), PER.map(([nm], j) => `${nm} ${P(r[j][0])} (t ${r[j][1].toFixed(1)})`).join(' · '), r[0][0] * r[1][0] > 0 ? '같은 방향' : '방향 바뀜', Math.min(...r.map((x) => Math.abs(x[1]))) >= 1.5 && r[0][0] * r[1][0] > 0 ? '← 둘 다 뚜렷' : ''); }

console.log('\n== 6. 우연인가 · 몇 종목 덕인가');
let sd = 29; const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const boot = (A, B, f = 'ex126') => { const Y = [...new Set([...A, ...B].map((o) => o.yr))], sum = (Z) => { const m = {}; for (const y of Y) m[y] = [0, 0]; for (const o of Z) if (o[f] != null) { m[o.yr][0] += o[f]; m[o.yr][1]++; } return m; }, a = sum(A), b = sum(B), d = []; for (let n = 0; n < 2000; n++) { let as = 0, an = 0, bs = 0, bn = 0; for (let k = 0; k < Y.length; k++) { const y = Y[Math.floor(rnd() * Y.length)]; as += a[y][0]; an += a[y][1]; bs += b[y][0]; bn += b[y][1]; } if (an && bn) d.push(as / an - bs / bn); } d.sort((x, y) => x - y); return `${P(cl(A, f)[0] - cl(B, f)[0])} (95% 구간 ${P(d[Math.floor(0.025 * d.length)])}에서 ${P(d[Math.floor(0.975 * d.length)])}, 0보다 클 확률 ${Math.round((100 * d.filter((x) => x > 0).length) / d.length)}%)`; };
const SUP = BO.filter((o) => o.adv >= 0.8), WEAK = BO.filter((o) => o.adv < 0.4), REST = rows.filter((o) => !o.nh && o.adv >= 0.8 && o.age >= 5 && o.age <= 40);
for (const [nm, f] of [['전체', () => true], ...PER]) { console.log('-- ' + nm); console.log('상승 +80% 돌파 − +40% 못 미친 돌파', boot(SUP.filter(f), WEAK.filter(f))); console.log('상승 +80% 돌파 − 같은 상태로 쉬는 중 아무 날:', boot(SUP.filter(f), REST.filter(f)), '| 20일', boot(SUP.filter(f), REST.filter(f), 'ex20'));
  const by = {}; for (const o of SUP.filter(f)) if (o.ex126 != null) by[o.t] = (by[o.t] || 0) + o.ex126; const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]); console.log(`가장 많이 번 5종목(${top.join(' · ')}) 빼면`, g(SUP.filter(f).filter((o) => !top.includes(o.t)), 'ex126'), '| 그대로', g(SUP.filter(f), 'ex126')); }
console.log('해마다(건수):', [...new Set(SUP.map((o) => o.yr))].sort().map((y) => { const a = ok(SUP.filter((o) => o.yr === y).map((o) => o.ex126)); return `${y} ${a.length ? P(mean(a), 0) : '-'}(${SUP.filter((o) => o.yr === y).length})`; }).join(' · '));

console.log('\n== 7. 1년에 2배 넘게 오른 구간 중 잡은 것');
{ const R = require('./26-12-29_base_zero_1_stairs.js').runs(2), at = new Map(); for (const o of rows) { if (!at.has(o.t)) at.set(o.t, []); at.get(o.t).push(o); }
  for (const x of [0.4, 0.6, 0.8, 1]) { const h = R.map((r) => { const o = (at.get(r.t) || []).find((o) => o.i > r.s && o.i < r.e && BASE(o, x)); return o ? SER[r.t][r.e] / o.c - 1 : null; }), z = ok(h); console.log(`상승 ${P(x, 0)}+ 돌파가 구간 안에 있던 비율 ${Math.round((100 * z.length) / R.length)}% (${z.length}/${R.length}) · 첫 돌파 뒤 구간 꼭대기까지 남은 상승 중앙 ${P(med(z), 0)}`); } }

console.log('\n== 8. 지금 3층 신호를 쉬기 전 상승 폭으로 나누면 (12-06 파는 규칙 그대로)');
{ const B = require('./26-12-29_base52_unify.js').build('new'), OLD = B.oldBox(15), adv = (e) => { const c = SER[e.t]; let q = e.i - 126; for (let k = e.i - 126; k < e.i; k++) if (c[k] >= c[q]) q = k; let m = Infinity; for (let k = Math.max(0, q - 126); k <= q; k++) m = Math.min(m, c[k]); return c[q] / m - 1; }; for (const e of OLD) e.adv = adv(e);
  for (const [nm, f] of [['2007-2018', (e) => e.day < '2019'], ['2019-2026', (e) => e.day >= '2019']]) { console.log('-- ' + nm); for (const [a, b] of [[0, 0.3], [0.3, 0.5], [0.5, 0.8], [0.8, 99]]) { const z = OLD.filter((e) => f(e) && e.adv >= a && e.adv < b), r = z.map((e) => e.ret); console.log(`상승 ${P(a, 0)}-${b > 9 ? '' : P(b, 0)}`.padEnd(14), `n=${r.length} 평균 ${P(mean(r))} 큰5뺌 ${P(mean([...r].sort((x, y) => y - x).slice(5)))} 중앙 ${P(med(r))} 이김 ${Math.round((100 * r.filter((x) => x > 0).length) / r.length)}% +50% 넘음 ${Math.round((100 * r.filter((x) => x >= 0.5).length) / r.length)}% 보유 중앙 ${med(z.map((e) => e.exitI - e.i))}일`); } }
  const ac = (E, k) => { const e = B.port(E, k), a = cagrMdd(e.filter((x) => x[0] < '2019')), b = cagrMdd(e.filter((x) => x[0] >= '2019')); return `${k}자리 ${P(a.cagr)}/${P(a.mdd)} · ${P(b.cagr)}/${P(b.mdd)}`; };
  for (const x of [0, 0.3, 0.4, 0.5, 0.6, 0.8]) { const E = OLD.filter((e) => e.adv >= x); console.log(`3층 신호 중 상승 ${P(x, 0)}+ n=${E.length}`.padEnd(30), ac(E, 5), '|', ac(E, 10)); } }

console.log('\n== 9. 계좌: 새 정의만으로 (비용 왕복 0.5%, 빈 자리 현금 이자, 자리가 모자라면 6개월 상승 순위 높은 것부터)');
const IDX = {}; for (const t in SER) { IDX[t] = {}; Bd.stocks().series[t].forEach((r, i) => (IDX[t][r[0]] = i)); }
const RATE = {}; { const irx = Bd.market().series['^IRX']; let k = 0, l = 0; for (const r of QD) { while (k < irx.length && irx[k][0] <= r.t) l = irx[k++][3]; RATE[r.t] = l; } }
const trade = (o, T, s0) => { const c = SER[o.t]; let mx = o.c, x = c.length - 1; for (let j = o.i + 1; j < c.length; j++) { mx = Math.max(mx, c[j]); if (c[j] < mx * (1 - T) || (s0 && c[j] < o.c * (1 - s0))) { x = j; break; } } return { t: o.t, day: o.day, yr: o.yr, en: o.c, exitI: x, days: x - o.i, ret: c[x] / o.c - 1 - 0.005, key: o.k126 }; };
function port(ev, slots) { const by = new Map(); for (const e of ev) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); } let cash = 1, pos = [], inv = 0; const eq = [];
  for (const { t: day } of QD) { if (day < Bd.members().from) continue; cash *= 1 + (RATE[day] || 0) / 100 / 252; const keep = []; for (const p of pos) { const i = IDX[p.t][day]; if (i != null && i >= p.exitI) cash += p.amt * (SER[p.t][p.exitI] / p.en - 0.005); else keep.push(p); } pos = keep; let mv = 0; for (const p of pos) { const i = IDX[p.t][day]; if (i != null) p.px = SER[p.t][i]; mv += (p.amt * p.px) / p.en; }
    const e0 = cash + mv; for (const e of (by.get(day) || []).filter((e) => !pos.some((p) => p.t === e.t)).sort((a, b) => b.key - a.key)) { if (pos.length >= slots) break; const amt = Math.min(cash, e0 / slots); if (amt < e0 * 0.02) continue; cash -= amt; pos.push({ t: e.t, en: e.en, exitI: e.exitI, amt, px: e.en }); mv += amt; } eq.push([day, cash + mv]); inv += mv / (cash + mv); }
  return { eq, inv: inv / eq.length }; }
const acct = (E, k) => { const { eq, inv } = port(E, k), a = cagrMdd(eq.filter((x) => x[0] < '2019')), b = cagrMdd(eq.filter((x) => x[0] >= '2019')); return `${k}자리 ${P(a.cagr)}/${P(a.mdd)} · ${P(b.cagr)}/${P(b.mdd)} (투자 ${Math.round(100 * inv)}%)`; };
for (const [T, s0, lb] of [[0.2, 0.1, '처음 −10% · 최고 종가 −20%'], [0.25, 0, '최고 종가 −25%'], [0.35, 0, '최고 종가 −35%']]) { console.log('-- 파는 규칙: ' + lb);
  for (const x of [0, 0.4, 0.6, 0.8, 1, 1.25]) { const E = BO.filter((o) => o.adv >= x).map((o) => trade(o, T, s0)); console.log(`상승 ${P(x, 0)}+ 돌파 n=${E.length}`.padEnd(24), acct(E, 5), '|', acct(E, 10), PER.map(([nm, f]) => { const z = E.filter(f), r = z.map((e) => e.ret); return `| ${nm} 건당 ${P(mean(r))} 중앙 ${P(med(r))} 이김 ${Math.round((100 * r.filter((v) => v > 0).length) / r.length)}% 보유 ${med(z.map((e) => e.days))}일`; }).join(' ')); }
  const E = rows.filter((o) => !o.nh && o.adv >= 0.8 && o.age === 10).map((o) => trade(o, T, s0)); console.log(`쉬는 중 10일째 n=${E.length}`.padEnd(24), acct(E, 5), '|', acct(E, 10)); }
const qq = QD.filter((r) => r.t >= Bd.members().from).map((r) => [r.t, r.c]); console.log('참고 QQQ 그냥 보유(배당 없음)', PER.map(([nm, f]) => { const z = cagrMdd(qq.filter((x) => f({ yr: +x[0].slice(0, 4) }))); return `${nm} ${P(z.cagr)}/${P(z.mdd)}`; }).join(' · '));
