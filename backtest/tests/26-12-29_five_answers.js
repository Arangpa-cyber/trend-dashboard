// 26-12-29: 다섯 답(무엇을 · 언제 · 얼마나 · 몇 종목 · 언제 팔까)이 최적인가 (사용자 질문)
// 방법: 지금 답을 기준으로 두고 한 번에 한 가지만 바꿔 계좌를 견줌(최대 5종목 20%씩, 비용 0.5%, 빈 자리 현금 이자, 세금 전)
//   신호를 무작위로 20% 빼기를 되풀이해(같은 종목 · 같은 날은 모든 답에서 똑같이 빠짐) 가운데 값을 보고,
//   되풀이 평균 월 수익의 차이(바꾼 답 − 지금 답)로 t를 잼 → |t| 2 미만이면 20년 자료로는 어느 쪽이 나은지 못 가림
// 아무 날 사기: 같은 조건을 만족하는 종목 · 날을 신호 수만큼 무작위로 골라 같은 규칙으로 팖(되풀이마다 새로 뽑음)
// 약점: 대안 숫자를 20개 넘게 보므로 우연히 좋은 것 하나는 나오는 것이 정상. 가장 좋은 것을 고르려고 쓰지 않음
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_five_answers.js new|sp [되풀이=60]
const { SEGS } = require('../lib/periods.js'), { med, mean } = require('../lib/stats.js'), Bd = require('../lib/data.js');
const U = require('./26-12-29_base52_unify.js'), { run, cut, irx } = require('./26-12-29_size_slots.js');
const nm = process.argv[2] || 'new', REP = +process.argv[3] || 60, SP = nm === 'sp', which = SP ? 'sp' : 'ndx';
const B = U.build(nm, { lead: false, rsMin: 0, market: false }), { W, S, M200 } = B, ALL = B.oldBox(15);
const mkOk = (e) => e.mk === 'go' || e.mk === 'wait' || e.box === 1, leadOk = (e) => SP || e.lead, base = (e) => e.rs >= 80 && leadOk(e) && mkOk(e);
// 파는 규칙(기본값 = 화면 12-06): st 처음 손절 한도 · tr 둘째 박스부터 고점 −x · tr1 첫 박스도 고점 −x · ma 200일선 · be +2R 본전 · rsx RS 아래면 팖 · max 최대 보유일
function sell(e, { st = 0.1, tr = 0.2, tr1 = 0, ma = true, be = true, rsx = 0, max = 0, own = true } = {}) {
  const d = W.D[e.t], m = M200[e.t], en = e.en, s0 = st ? (own ? Math.max(en * (1 - Math.min(st, e.risk)), en * (1 - st)) : en * (1 - st)) : 0, R = en - s0, first = e.first; let mx = en;
  for (let j = e.i + 1; j < d.length; j++) { const c = d[j].c; mx = Math.max(mx, c); const T = first ? tr1 : tr; let cs = T ? Math.max(s0, mx * (1 - T)) : s0; if (first && be && st && mx >= en + 2 * R) cs = Math.max(cs, en);
    if (c < cs || (ma && m[j] != null && c < m[j]) || (max && j - e.i >= max)) return j;
    if (rsx) { const q = W.qIdx[d[j].t], r = q != null && S.RSd[q] ? S.RSd[q][e.t] : null; if (r != null && r < rsx) return j; } }
  return d.length - 1;
}
{ const bad = ALL.filter((e) => sell(e) !== e.exitI).length; console.log(`파는 규칙 다시 쓴 것 확인: ${ALL.length}건 중 다른 것 ${bad}건`); }
const h = (e, r) => { let x = (r + 1) * 2654435761 >>> 0; for (const ch of e.t + e.day) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
const group = (E) => { const by = new Map(); for (const e of [...E].sort((a, b) => b.rs - a.rs)) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); } return by; };
const FIVE = { n: 5, f: 0.2 }, mEnd = (eq) => { const o = new Map(); for (const [d, v] of eq) o.set(d.slice(0, 7), v); return [...o.values()]; };
const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%';
let REF = null;
function show(lb, gen, o = FIVE) {   // gen(r) → r번째 되풀이의 신호
  const eqs = []; let k = [], us = []; for (let r = 0; r < REP; r++) { const x = run(W, group(gen(r)), null, o); eqs.push(x.eq); k.push(x.k); us.push(x.used); } return line(lb, eqs, med(k), med(us)); }
function line(lb, eqs, k, u) {
  const all = eqs.map((q) => cut(q, '0', '9999')), M = eqs.map(mEnd), mr = M[0].slice(1).map((_, i) => mean(M.map((m) => Math.log(m[i + 1] / m[i])))), seg = SEGS[which].map((s) => { const z = eqs.map((q) => cut(q, s[1], s[2])); return [med(z.map((x) => x[0])), med(z.map((x) => x[1]))]; });
  let tx = ''; if (!REF) REF = { mr, seg }; else { const df = mr.map((x, i) => x - REF.mr[i]), a = mean(df), sdv = Math.sqrt(mean(df.map((x) => (x - a) ** 2))), t = a / (sdv / Math.sqrt(df.length)); const sg = seg.map((x, i) => Math.sign(x[0] - REF.seg[i][0])); tx = ` | 지금 답보다 연 ${p1(12 * a)} (t ${t.toFixed(1)}, 구간 ${sg.map((x) => (x > 0 ? '나음' : '못함')).join('·')})`; }
  console.log(`${lb}: ${p1(med(all.map((x) => x[0])))}/${p1(med(all.map((x) => x[1])))} 비율 ${med(all.map((x) => x[0] / -x[1])).toFixed(2)}${k != null ? ` 매수 ${k} 투자 ${(100 * u).toFixed(0)}%` : ''} | ${seg.map((x) => `${p1(x[0])}/${p1(x[1])}`).join(' · ')}${tx}`); }
const sub = (f, s) => { const E = ALL.filter(f).map((e) => (s ? { ...e, ...s(e) } : e)); return (r) => E.filter((e) => h(e, r) >= 0.2); }, ex = (o) => (e) => ({ exitI: sell(e, o) });
console.log(`######## ${SP ? 'S&P 500(산업 조건 뺌)' : '나스닥100'} · 되풀이 ${REP} · 구간 ${SEGS[which].map((s) => s[0]).join(' · ')}`);
show('지금 다섯 답(최대 5종목)', sub(base));
// 아무 날 사기: 200일선 위 · 2단계 조건을 날마다 다시 보면 느려 200일선 위이고 200일선이 오르는 날로 봄. 박스 순번은 그날까지 돌파 수
const BO = {}; for (const t of W.TK) { const d = W.D[t], m = M200[t], a = new Array(d.length).fill(-1); let below = 0, s = null; for (let i = 260; i < d.length; i++) { if (m[i] == null) continue; if (!(d[i].c > m[i])) { s = null; below++; continue; } if (!s) { s = { H: d[i].h, hI: i, n: 0, old: below === 0 }; below = 0; } else if (i - s.hI >= 15 && d[i].c > s.H) { s.n++; s.H = d[i].h; s.hI = i; } else if (d[i].h >= s.H) { s.H = d[i].h; s.hI = i; } a[i] = s.old ? Math.max(2, s.n) : s.n; } BO[t] = a; }
const days = (rsMin, needLead, mkt) => { const o = []; for (const t of W.TK) { const d = W.D[t], m = M200[t], g = W.grpOf[t]; for (let i = 260; i < d.length - 1; i++) { if (BO[t][i] < 0 || !(m[i] > m[i - 20])) continue; const q = W.qIdx[d[i].t]; if (q == null || q < W.qi0 || q > W.qi1 || !W.isMem(t, d[i].t)) continue; const rs = S.RSd[q][t]; if (rs == null || rs < rsMin) continue; const mk = S.MK[q], box = BO[t][i]; if (mkt && mk === 'stop' && box > 1) continue; if (needLead && !SP && !(g === W.A.SOLO_G || (g != null && S.LEADd[q].has(g)))) continue; o.push([t, i, rs, mk, box]); } } return o; };
let sd = 7; const rnd = () => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; };
const N0 = Math.round(0.8 * ALL.filter(base).length), pick = (P0, n) => () => { const o = []; for (let k = 0; k < n; k++) { const [t, i, rs, mk, box] = P0[Math.floor(rnd() * P0.length)], e = { t, i, day: W.D[t][i].t, en: W.D[t][i].c, rs, mk, box, first: box <= 1, risk: 0.1 }; e.exitI = sell(e); o.push(e); } return o; };
console.log('== 1. 무엇을');
if (!SP) { show('주도 산업 조건 뺌(RS 80+)', sub((e) => e.rs >= 80 && mkOk(e))); show('RS 조건 뺌(주도 산업만)', sub((e) => e.lead && mkOk(e))); }
show('RS 90+', sub((e) => e.rs >= 90 && leadOk(e) && mkOk(e))); show('RS 70+', sub((e) => e.rs >= 70 && leadOk(e) && mkOk(e))); show('RS · 산업 조건 모두 뺌', sub(mkOk)); show('RS 80 아래만', sub((e) => e.rs < 80 && mkOk(e)));
console.log('== 2. 언제');
show('1층 판정 안 봄(늘 평소 크기)', sub((e) => e.rs >= 80 && leadOk(e), () => ({ mk: 'go' }))); show('대기 · 방어 때 모두 안 삼', sub((e) => e.rs >= 80 && leadOk(e) && e.mk === 'go')); show('첫 · 둘째 박스만', sub((e) => base(e) && e.box <= 2));
show('돌파 대신 같은 조건의 아무 날', pick(days(80, true, true), N0)); show('나스닥 · S&P 구성 종목 아무거나 아무 날(200일선 위)', pick(days(0, false, true), N0));
console.log('== 3 · 4. 얼마나 · 몇 종목');
for (const [lb, o] of [['손실 1% · 최대 5종목', { n: 5, risk: 0.01, cap: 0.2 }], ['손실 2% · 최대 5종목', { n: 5, risk: 0.02, cap: 0.2 }], ['3종목', { n: 3, f: 1 / 3 }], ['8종목', { n: 8, f: 1 / 8 }], ['10종목', { n: 10, f: 0.1 }], ['5종목 + RS 낮은 보유와 갈아타기', { ...FIVE, swap: S.RSd }], ['8종목 + 갈아타기', { n: 8, f: 1 / 8, swap: S.RSd }], ['10종목 + 갈아타기', { n: 10, f: 0.1, swap: S.RSd }]]) show(lb, sub(base), o);
console.log('== 5. 언제 팔까');
for (const [lb, o] of [['고점 −15%(둘째 박스부터)', { tr: 0.15 }], ['고점 −25%', { tr: 0.25 }], ['고점 −30%', { tr: 0.3 }], ['고점 −20%를 첫 박스에도', { tr1: 0.2 }], ['고점 기준 없음(200일선 · 손절만)', { tr: 0 }], ['200일선 기준 없음', { ma: false, tr1: 0.2 }], ['+2R 본전 없음', { be: false }], ['처음 손절 −7%', { st: 0.07 }], ['처음 손절 −15%', { st: 0.15, own: false }], ['처음 손절 없음', { st: 0 }], ['RS 80 아래면 팖', { rsx: 80 }], ['RS 50 아래면 팖', { rsx: 50 }], ['250일 뒤 팖', { max: 250 }]]) show(lb, sub(base, ex(o)));
console.log('== 두 시험이 함께 가리킨 답만 바꾸면(공격 때만 새로 삼 · 종목 수)');
for (const n of [5, 8, 10]) show(`공격 때만 새로 삼 · 최대 ${n}종목`, sub((e) => e.rs >= 80 && leadOk(e) && e.mk === 'go'), { n, f: 1 / n });
console.log('== 견줄 것(지수, 비용 없음 · 배당 없음)');
{ const wt = { go: 1, wait: 0.5, stop: 0 }, idx = (ret, use) => { let v = 1, lr = 0; const eq = []; for (let q = W.qi0; q <= W.qi1; q++) { const day = W.Q[q].t; if (irx.has(day)) lr = irx.get(day); const w = use ? wt[S.MK[q - 1]] : 1; if (q > W.qi0) v *= 1 + w * ret(q) + (1 - w) * lr / 100 / 252; eq.push([day, v]); } return [eq]; };
  const R = W.Q.map(() => [0, 0]); for (const t of W.TK) { const d = W.D[t]; for (let i = 1; i < d.length; i++) { const q = W.qIdx[d[i].t]; if (q == null || q < W.qi0 || !W.isMem(t, d[i - 1].t)) continue; R[q][0] += d[i].c / d[i - 1].c - 1; R[q][1]++; } }
  const qr = (q) => W.Q[q].c / W.Q[q - 1].c - 1, er = (q) => (R[q][1] ? R[q][0] / R[q][1] : 0), n = SP ? '^NDX' : 'QQQ';
  line(`${n} 그냥 보유`, idx(qr, false)); line(`${n} 1층 판정대로(대기 절반 · 방어 현금)`, idx(qr, true)); line('구성 종목 똑같이 나눠 보유', idx(er, false)); line('구성 종목 똑같이 나눠 1층 판정대로', idx(er, true)); }
// 섞기: 다섯 답 계좌와 'QQQ를 1층 판정대로'를 정한 몫으로 나누고 날마다 그 몫으로 맞춘다고 봄(맞추는 비용은 안 넣음)
if (!SP) { console.log('== 섞기: 다섯 답 계좌의 몫(나머지는 QQQ를 1층 판정대로)'); const wt = { go: 1, wait: 0.5, stop: 0 }, qx = []; let lr = 0;
  for (let q = W.qi0; q <= W.qi1; q++) { const day = W.Q[q].t; if (irx.has(day)) lr = irx.get(day); const w = wt[S.MK[q - 1]]; qx.push(q === W.qi0 ? 0 : w * (W.Q[q].c / W.Q[q - 1].c - 1) + (1 - w) * lr / 100 / 252); }
  const g = sub(base), E5 = Array.from({ length: REP }, (_, r) => run(W, group(g(r)), null, FIVE).eq);
  for (const a of [1, 0.75, 0.5, 0.25, 0]) line(`종목 ${100 * a}% + QQQ 1층 ${100 - 100 * a}%`, E5.map((eq) => { let v = 1; return eq.map(([d, x], i) => { if (i) v *= 1 + a * (x / eq[i - 1][1] - 1) + (1 - a) * qx[i]; return [d, v]; }); })); }
