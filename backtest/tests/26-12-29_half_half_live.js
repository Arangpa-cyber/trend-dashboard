// 26-12-29: '통일안 2%와 QQQ 1층 반반'을 어느 날 새로 시작했다면 하루하루 어떻게 바뀌었나 (사용자 질문, 2026년 첫 거래일부터 지금까지)
// 앞 시험(26-12-29_blank_compare.js)은 20년 내내 돌던 계좌의 숫자 → 빈 계좌로 시작하면 처음에는 종목이 없고 새 돌파만 삼
// 계좌 둘로 나눔(시작 때 반반, 뒤에는 서로 옮기지 않음 = 실제로 하기 쉬운 쪽. 날마다 · 달마다 반반으로 되돌린 값도 함께 찍음)
//   종목 반: 1층 공격일 때만 · 주도 산업 · 2단계 · RS 80+ · 박스 돌파 +5% 안 · 한 번에 잃을 돈 2%(손절 폭 + 1.5%p로 나눔, 한 종목 20% 이내) · 최대 5종목 · 12-06 파는 규칙
//   QQQ 반: 1층 공격 100% · 대기 50% · 방어 0%, 나머지는 현금. 전날 종가 판정으로 다음 날부터 바뀐 몫(앞 시험과 같음), QQQ는 배당 포함
// 신호가 난 날 종가에 사고 파는 것으로 봄 · 비용 한쪽 0.25% · 현금은 3개월 국채 이자 · 세금 없음 · 소수점 주식 허용
// 시험 자료 뒤 며칠은 화면의 data.json 일봉을 메모리에서만 이어 붙임(파일은 안 바꿈). 파는 날은 여기서 하루씩 다시 계산해 앞 시험의 계좌(run)와 맞는지 확인
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_half_half_live.js [시작일=2026-01-01] [시작 돈=1]
const fs = require('fs'), path = require('path'), Bd = require('../lib/data.js');
const DJ = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data.json'), 'utf8')).series, ST0 = process.argv[2] || '2026-01-01', M0 = +process.argv[3] || 1;
const join = (a, b) => { const l = a[a.length - 1][0]; for (const r of b) if (r[0] > l) a.push(r); }, MKT = Bd.market(), SER = Bd.stocks().series; { const q = MKT.series.QQQ, l = q[q.length - 1], aj = MKT.adj.QQQ, k = aj[aj.length - 1][1] / l[3]; for (const r of DJ.QQQ) if (r[0] > l[0]) aj.push([r[0], r[3] * k]); join(q, DJ.QQQ); } for (const t in SER) if (DJ[t]) join(SER[t], DJ[t]);
const U = require('./26-12-29_base52_unify.js'), { run, irx } = require('./26-12-29_size_slots.js'), { med } = require('../lib/stats.js');
const { W, S, M200, oldBox } = U.build('new', { lead: true }), Q = W.Q, q0 = Q.findIndex((r) => r.t >= ST0), q1 = Q.length - 1, F1 = 0.0025, KO = { go: '공격', wait: '대기', stop: '방어' }, WT = { go: 1, wait: 0.5, stop: 0 };
const EV = oldBox(15).filter((e) => e.mk === 'go' && e.day >= Q[q0].t), adj = new Map(MKT.adj.QQQ), rf = (day) => { while (!irx.has(day)) { const i = W.qIdx[day]; day = Q[i - 1].t; } return irx.get(day) / 100 / 252; };
const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%', $ = (x) => (M0 === 1 ? x.toFixed(4) : Math.round(x).toLocaleString('en-US')), group = (E) => { const m = new Map(); for (const e of [...E].sort((a, b) => b.rs - a.rs)) { if (!m.has(e.day)) m.set(e.day, []); m.get(e.day).push(e); } return m; };
// 하루씩: 들고 있는 종목마다 그날 종가를 파는 선과 견줌(exitI를 쓰지 않음)
function stockHalf(E, log) {
  const by = group(E); let cash = 1, pos = []; const eq = [];
  for (let q = q0; q <= q1; q++) { const day = Q[q].t; if (q > q0) cash *= 1 + rf(day); const keep = []; let mv = 0;
    for (const p of pos) { const i = W.idx[p.t][day]; if (i != null) { const c = W.D[p.t][i].c; p.px = c; p.mx = Math.max(p.mx, c); const R = p.en - p.s0, be = p.first && p.mx >= p.en + 2 * R, st = p.first ? (be ? Math.max(p.s0, p.en) : p.s0) : Math.max(p.s0, p.mx * 0.8), m = M200[p.t][i];
        const why = c < st ? (st === p.s0 ? '처음 손절선' : p.first ? '+2R 뒤 본전' : '고점 −20%') : m != null && c < m ? '200일선 아래' : ''; if (why) { const v = p.amt * (c / p.en - 0.005); cash += v; if (log) log.push({ q, day, k: '팖', t: p.t, px: c, amt: v, ret: c / p.en - 1 - 0.005, gain: v - p.amt, why, since: p.day }); continue; } }
      mv += p.amt * (p.px / p.en); keep.push(p); }
    pos = keep; const e0 = cash + mv;
    for (const e of by.get(day) || []) { if (pos.some((p) => p.t === e.t)) continue; if (pos.length >= 5) { if (log) log.push({ q, day, k: '못 삼(5종목 참)', t: e.t, px: e.en, rs: e.rs }); continue; }
      const amt = Math.min(cash, e0 * Math.min(0.2, 0.02 / (e.risk + 0.015))); if (amt < e0 * 0.02) { if (log) log.push({ q, day, k: '못 삼(현금 없음)', t: e.t, px: e.en, rs: e.rs }); continue; }
      cash -= amt; mv += amt; pos.push({ t: e.t, day, en: e.en, s0: e.en * (1 - e.risk), first: e.first, amt, px: e.en, mx: e.en }); if (log) log.push({ q, day, k: '삼', t: e.t, px: e.en, amt, rs: e.rs, box: e.box, stop: e.en * (1 - e.risk), sh: amt / e0 }); }
    eq.push({ day, v: cash + mv, cash, pos: pos.map((p) => ({ t: p.t, v: p.amt * (p.px / p.en), r: p.px / p.en - 1 })) }); }
  return eq; }
function qqqHalf() { let v = 1 - F1 * WT[S.MK[q0]], w = WT[S.MK[q0]]; const eq = [{ day: Q[q0].t, v, w, mk: S.MK[q0] }]; for (let q = q0 + 1; q <= q1; q++) { const nw = WT[S.MK[q - 1]], r = adj.get(Q[q].t) / adj.get(Q[q - 1].t) - 1; v *= 1 + nw * r + (1 - nw) * rf(Q[q].t) - F1 * Math.abs(nw - w); w = nw; eq.push({ day: Q[q].t, v, w, mk: S.MK[q] }); } return eq; }
const LG = [], A = stockHalf(EV, LG), B = qqqHalf(), H = M0 / 2, T = A.map((x, i) => ({ day: x.day, v: H * x.v + H * B[i].v })), hold = A.map((x) => adj.get(x.day) / adj.get(A[0].day)), n = T.length;
const mix = (every) => { let v = 1, a = 0.5, b = 0.5; const o = [1 * (0.5 * A[0].v + 0.5 * B[0].v)]; a *= A[0].v; b *= B[0].v; for (let i = 1; i < n; i++) { a *= A[i].v / A[i - 1].v; b *= B[i].v / B[i - 1].v; v = a + b; if (every(i)) a = b = v / 2; o.push(v); } return o; }, dd = (z) => { let pk = 0, d = 0, at = ''; z.forEach((v, i) => { pk = Math.max(pk, v); if (v / pk - 1 < d) { d = v / pk - 1; at = T[i].day; } }); return [d, at]; };
console.log(`######## ${T[0].day}부터 ${T[n - 1].day}까지 ${n}거래일 · 신호 ${EV.length}건(1층 공격일 때만)`);
const line = (lb, z) => { const [d, at] = dd(z); console.log(`${lb}: ${p1(z[n - 1] / (lb.startsWith('QQQ 그냥') ? 1 : lb === '전체' ? M0 : 1) - 1)} · 최대 낙폭 ${p1(d)}(${at})`); };
line('전체', T.map((x) => x.v)); line('종목 반(통일안 2%)', A.map((x) => x.v)); line('QQQ 반(1층대로)', B.map((x) => x.v)); line('QQQ 그냥 보유', hold); line('날마다 반반으로 되돌림', mix(() => true)); line('달마다 반반으로 되돌림', mix((i) => i + 1 < n && T[i].day.slice(0, 7) !== T[i + 1].day.slice(0, 7)));
console.log('\n== 달마다 | 끝 돈 · 달 수익 · 시작부터 · 그때 고점 대비 | 종목 반 · QQQ 반 · QQQ 보유의 달 수익 | 1층 · QQQ 몫 | 보유'); let pi = -1, pk = 0;
for (let i = 0; i < n; i++) { pk = Math.max(pk, T[i].v); if (i < n - 1 && T[i].day.slice(0, 7) === T[i + 1].day.slice(0, 7)) continue; const g = (z, s) => z(i) / (pi < 0 ? s : z(pi)) - 1; console.log(`${T[i].day}: ${$(T[i].v)} · ${p1(g((k) => T[k].v, M0))} · ${p1(T[i].v / M0 - 1)} · ${p1(T[i].v / pk - 1)} | ${p1(g((k) => A[k].v, 1))} · ${p1(g((k) => B[k].v, 1))} · ${p1(g((k) => hold[k], 1))} | ${KO[B[i].mk]} ${100 * B[i].w}% | 종목 ${$(H * A[i].v)}(현금 ${$(H * A[i].cash)}) QQQ쪽 ${$(H * B[i].v)} | ${A[i].pos.map((p) => `${p.t} ${$(H * p.v)}(${p1(p.r)})`).join(' ') || '없음'}`); pi = i; }
console.log('\n== 기간마다'); for (const [lb, a, b] of [['1분기', ST0, '2026-03-31'], ['2분기', '2026-03-31', '2026-06-30'], ['3분기', '2026-06-30', '2026-09-30'], ['4분기', '2026-09-30', '9999'], ...[['최근 1달', 21], ['최근 3달', 63], ['최근 6달', 126]].map(([l, k]) => [l, T[Math.max(0, n - 1 - k)].day, '9999'])]) { const at = (d) => { let k = -1; T.forEach((x, i) => { if (x.day <= d) k = i; }); return k; }, i = at(a), j = at(b); if (j < 0) continue; const f = (z, s) => z(j) / (i < 0 ? s : z(i)) - 1; console.log(`${lb}(${i < 0 ? T[0].day : T[i].day} → ${T[j].day}): 전체 ${p1(f((k) => T[k].v, M0))} · 종목 반 ${p1(f((k) => A[k].v, 1))} · QQQ 반 ${p1(f((k) => B[k].v, 1))} · QQQ 보유 ${p1(f((k) => hold[k], 1))}`); }
console.log('\n== 1층이 바뀐 날'); for (let q = q0; q <= q1; q++) if (q === q0 || S.MK[q] !== S.MK[q - 1]) console.log(`${Q[q].t} ${KO[S.MK[q]]} (QQQ ${Q[q].c})`);
console.log('\n== 사고판 기록'); for (const x of LG) console.log(x.k === '삼' ? `${x.day} 삼 ${x.t} ${x.px} · ${$(H * x.amt)}(종목 반의 ${(100 * x.sh).toFixed(0)}%) · RS ${x.rs} · ${x.box}번째 박스 · 처음 손절 ${x.stop.toFixed(2)}` : x.k === '팖' ? `${x.day} 팖 ${x.t} ${x.px} · ${p1(x.ret)} · 손익 ${$(H * x.gain)} · ${x.why} · ${x.since}에 삼` : `${x.day} ${x.k} ${x.t} RS ${x.rs}`);
// 확인: 앞 시험의 계좌 함수를 같은 신호 · 같은 시작일로 돌린 값(마지막 날은 앞 함수가 모두 판 것으로 쳐서 하루 앞까지)
{ const o = run({ ...W, qi0: q0 }, group(EV), null, { n: 5, risk: 0.02, cap: 0.2 }).eq, k0 = 1 + rf(Q[q0].t); let e = 0, at = ''; for (let i = 0; i < n - 1; i++) { const x = Math.abs(o[i][1] / k0 / A[i].v - 1); if (x > e) { e = x; at = o[i][0]; } } console.log(`\n확인: 앞 시험 계좌와 가장 크게 어긋난 날 ${(100 * e).toFixed(4)}% ${at}`); }
// 운: 신호 20%를 무작위로 빼기 200번
{ let sd = 1; const rnd = () => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; }, z = Array.from({ length: 200 }, () => { const a = stockHalf(EV.filter(() => rnd() >= 0.2)); return a.map((x, i) => 0.5 * x.v + 0.5 * B[i].v); }), f = z.map((x) => x[n - 1] - 1).sort((a, b) => a - b), d = z.map((x) => dd(x)[0]).sort((a, b) => a - b); console.log(`신호 20%를 뺀 200번: 전체 수익 가운데 ${p1(med(f))}, 나쁜 쪽 10% ${p1(f[20])}, 좋은 쪽 10% ${p1(f[179])} · 낙폭 가운데 ${p1(med(d))}, 나쁜 쪽 10% ${p1(d[20])}`); }
if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify(T.map((x, i) => ({ day: x.day, all: +(100 * (x.v / M0 - 1)).toFixed(2), qqq: +(100 * (hold[i] - 1)).toFixed(2), a: +(100 * (A[i].v - 1)).toFixed(2), b: +(100 * (B[i].v - 1)).toFixed(2) }))));
