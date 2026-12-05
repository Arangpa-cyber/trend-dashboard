// 사는 때 비교(26-12-05, 사용자 질문): 종목은 언제 사는 것이 가장 좋은 경향을 보이나
//   A  200일선을 넘는 날(전날 종가 200일선 아래 → 오늘 위). A20 = 200일선 아래 20일 넘게 있다가 넘은 것만
//   B  200일선을 넘은 뒤 만든 첫 베이스를 돌파하는 날(26-12-05_ma200_cycle.js의 첫 베이스와 같음)
//   C  200일선 위에서 아무 베이스나 돌파하는 날(첫째 · 둘째 · 셋째 · 넷째 이후로 나눔, B = C의 첫째)
//   베이스(B·C 같은 정의): 200일선을 넘은 날부터(또는 앞 돌파한 날부터) 최고가를 피벗으로 두고, 그 최고가 뒤 15거래일 넘게 지나 종가가 피벗을 넘으면 돌파.
//     종가가 200일선 아래로 내려가면 베이스 세기를 처음부터. 돌파 날 종가가 피벗 +5% 안(매수 범위)만 삼, 넘으면 추격(따로 셈)
//   참고: 앱 돌파(2단계 상자, 매수 범위) · 200일선 위 아무 날(5일에 하루씩)
// 파는 규칙 셋(보유 기간이 결론을 바꾸므로 함께 봄, 26-12-05_ma200_cycle.js):
//   f60  60거래일 뒤 또는 종가 −10% 아래(예전 틀)
//   tr15 종가 200일선 아래 또는 산 뒤 최고 종가에서 −15%(가까이 따라 올리는 손절, 26-12-05_l4_exit_l1.js에서 지금 앱과 수익÷낙폭 비슷)
//   x200 종가 200일선 아래(오래 들고 감)
// 나눠 봄: RS 80+ · 200일선 기울기(20일 +1% 넘게 오름 · 평평 · 내림) · 1층 판정 · 거래량(50일 평균 1.4배) · 기간 2007-2018 / 2019-2026 · 해마다
// 포트폴리오: 자리 10개, 같은 날이면 RS 높은 순, 비용 왕복 0.5%, 빈 자리 현금 이자(^IRX)
// node backtest/tests/26-12-05_entry_timing.js   (몇 분)
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, portfolio } = require('../lib/sim.js');
const { sum, mean, med, P, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');

const MK0 = Bd.market(), qAdj = new Map(MK0.adj.QQQ.map((r) => [r[0], r[1]]));
const irx = new Map(MK0.series['^IRX'].map((r) => [r[0], r[3]])), IRXD = [...irx.keys()].sort();
const RATE = new Map(); { let lr = 0, k = 0; for (const r of Bd.toD(MK0.series.QQQ)) { while (k < IRXD.length && IRXD[k] <= r.t) lr = irx.get(IRXD[k++]); RATE.set(r.t, lr); } }
const rate = (day) => RATE.get(day) || 0;
const qRet = (a, b) => (qAdj.has(a) && qAdj.has(b) ? qAdj.get(b) / qAdj.get(a) - 1 : null);

function run(W) {
  const S = state(W), A = W.A, d0 = W.Q[W.qi0].t, d1 = W.Q[W.qi1].t;
  const EV = [], ANY = [], M200 = {}, HI = {};
  const ctx = (t, i) => { const day = W.D[t][i].t, qi = W.qIdx[day], RS = qi != null ? S.RSd[qi] : {}, grp = W.grpOf[t] || null, LD = qi != null ? S.LEADd[qi] : new Set();
    return { t, i, day, yr: day.slice(0, 4), qi, rs: RS[t] ?? null, mk: qi != null ? S.MK[qi] : null, lead: grp === A.SOLO_G || (grp != null && LD.has(grp)) }; };
  for (const t of W.TK) {
    const d = W.D[t], cl = d.map((r) => r.c), m200 = A.smaArr(cl, 200), v50 = A.smaArr(d.map((r) => r.v), 50); M200[t] = m200;
    let below = 0, seg = null;
    const ok = (i) => d[i].t >= d0 && d[i].t <= d1 && W.isMem(t, d[i].t);
    const slope = (i) => (i >= 20 && m200[i - 20] ? m200[i] / m200[i - 20] - 1 : null);
    for (let i = 1; i < d.length; i++) {
      if (m200[i] == null) continue;
      const c = cl[i], above = c > m200[i];
      if (!above) { seg = null; below++; continue; }
      if (ok(i) && i % 5 === 0) ANY.push({ ...ctx(t, i), sl: slope(i) });
      if (!seg) {
        if (below === 0) continue;  // 데이터 처음부터 위에 있던 구간은 몇째 베이스인지 몰라 뺌
        seg = { H: d[i].h, hI: i, n: 0, bb: below };
        if (ok(i)) EV.push({ ...ctx(t, i), k: 'A', bb: below, sl: slope(i), vr: v50[i - 1] ? d[i].v / v50[i - 1] : null });
        below = 0; continue;
      }
      if (i - seg.hI >= 15 && c > seg.H) {
        seg.n++;
        if (ok(i)) EV.push({ ...ctx(t, i), k: 'C', n: seg.n, bb: seg.bb, sl: slope(i), vr: v50[i - 1] ? d[i].v / v50[i - 1] : null, chase: c > seg.H * 1.05, depth: null });
        seg.H = d[i].h; seg.hI = i;
      } else if (d[i].h >= seg.H) { seg.H = d[i].h; seg.hI = i; }
    }
  }
  // 앱 돌파(2단계 상자, 매수 범위) 참고
  S.scan((x) => { if (x.isBO && x.d[x.i].c <= x.bo.top * 1.05) EV.push({ ...ctx(x.t, x.i), k: 'APP', sl: (() => { const m = M200[x.t]; return x.i >= 20 && m[x.i - 20] ? m[x.i] / m[x.i - 20] - 1 : null; })() }); });

  function exits(e) {
    const d = W.D[e.t], m200 = M200[e.t], en = d[e.i].c, out = {};
    const f = fixed(d, e.i); let jf = null; if (f != null) { jf = e.i + 60; for (let j = e.i + 1; j <= e.i + 60; j++) if (d[j].c < en * 0.9) { jf = j; break; } }
    out.f60 = f == null ? null : { ret: f, j: jf, days: jf - e.i };
    for (const k of ['tr15', 'x200']) {
      let mx = en, jj = null;
      for (let j = e.i + 1; j < d.length; j++) { const c = d[j].c; mx = Math.max(mx, c); if ((m200[j] != null && c < m200[j]) || (k === 'tr15' && c <= mx * 0.85)) { jj = j; break; } }
      const open = jj == null; if (open) jj = d.length - 1;
      out[k] = { ret: d[jj].c / en - 1, j: jj, days: jj - e.i, open };
    }
    for (const k of ['f60', 'tr15', 'x200']) if (out[k]) { const q = qRet(e.day, d[out[k].j].t); out[k].ex = q == null ? null : out[k].ret - q; }
    return out;
  }
  for (const e of EV) e.X = exits(e);
  for (const e of ANY) e.X = exits(e);
  return { W, S, EV, ANY };
}

const t0 = Date.now();
const RN = run(world('new')), RO = run(world('old'));
const KS = ['f60', 'tr15', 'x200'];
const SETS = (R) => {
  const ev = R.EV, br = (e) => e.k === 'C' && !e.chase;
  return [
    ['A 200일선 넘는 날', ev.filter((e) => e.k === 'A')],
    ['A20 아래 20일 넘다 넘음', ev.filter((e) => e.k === 'A' && e.bb >= 20)],
    ['B 넘은 뒤 첫 베이스 돌파', ev.filter((e) => br(e) && e.n === 1)],
    ['B20 (20일 넘게 아래였던 뒤)', ev.filter((e) => br(e) && e.n === 1 && e.bb >= 20)],
    ['C 200일선 위 아무 베이스', ev.filter(br)],
    ['  C 둘째 베이스', ev.filter((e) => br(e) && e.n === 2)],
    ['  C 셋째 베이스', ev.filter((e) => br(e) && e.n === 3)],
    ['  C 넷째 이후', ev.filter((e) => br(e) && e.n >= 4)],
    ['  (추격: 피벗 +5% 넘음)', ev.filter((e) => e.k === 'C' && e.chase)],
    ['참고 앱 돌파(2단계 상자)', ev.filter((e) => e.k === 'APP')],
    ['참고 200일선 위 아무 날', R.ANY],
  ];
};
const cell = (xs, k) => { const v = xs.map((e) => e.X[k] && e.X[k].ret).filter((x) => x != null), s = sum(v); return `${P(s.mean).padStart(7)} ${P(s.med).padStart(7)} ${String(Math.round(s.win * 100)).padStart(3)}%`; };
const big = (xs, k, th = 1) => { const v = xs.map((e) => e.X[k].ret); return Math.round(v.filter((x) => x >= th).length / v.length * 1000) / 10; };
const exm = (xs, k) => P(mean(xs.map((e) => e.X[k] && e.X[k].ex).filter((x) => x != null)));
function table(title, sets) {
  console.log(`\n== ${title} ==`);
  console.log(''.padEnd(28) + '     n | 60일·−10%: 평균 중앙 이김 | 따라 올림 −15%: 평균 중앙 이김 · 보유 | 200일선까지: 평균 중앙 이김 · 보유 · +100% · QQQ 대비');
  for (const [nm, xs] of sets) {
    if (!xs.length) { console.log(nm.padEnd(28) + '     0'); continue; }
    console.log(`${nm.padEnd(28)} ${String(xs.length).padStart(5)} | ${cell(xs, 'f60')} | ${cell(xs, 'tr15')} · ${String(med(xs.map((e) => e.X.tr15.days))).padStart(4)}일 | ${cell(xs, 'x200')} · ${String(med(xs.map((e) => e.X.x200.days))).padStart(4)}일 · ${String(big(xs, 'x200')).padStart(4)}% · ${exm(xs, 'x200')}`);
  }
}
for (const [nm, R] of [['실제 구성 2007-2026', RN]]) {
  const SS = SETS(R);
  table(`${nm} · 모든 종목`, SS);
  table(`${nm} · RS 80+`, SS.map(([n, xs]) => [n, xs.filter((e) => e.rs != null && e.rs >= 80)]));
  table(`${nm} · RS 80 아래`, SS.map(([n, xs]) => [n, xs.filter((e) => e.rs != null && e.rs < 80)]));
  table(`${nm} · 200일선 오르는 중(20일 +1% 넘음)`, SS.map(([n, xs]) => [n, xs.filter((e) => e.sl != null && e.sl > 0.01)]));
  table(`${nm} · 200일선 평평(±1%)`, SS.map(([n, xs]) => [n, xs.filter((e) => e.sl != null && Math.abs(e.sl) <= 0.01)]));
  table(`${nm} · 200일선 내리는 중(−1% 넘음)`, SS.map(([n, xs]) => [n, xs.filter((e) => e.sl != null && e.sl < -0.01)]));
  table(`${nm} · 1층 공격·대기`, SS.map(([n, xs]) => [n, xs.filter((e) => e.mk === 'go' || e.mk === 'wait')]));
  table(`${nm} · 1층 방어`, SS.map(([n, xs]) => [n, xs.filter((e) => e.mk === 'stop')]));
  table(`${nm} · 2007-2018`, SS.map(([n, xs]) => [n, xs.filter((e) => e.day < '2019')]));
  table(`${nm} · 2019-2026`, SS.map(([n, xs]) => [n, xs.filter((e) => e.day >= '2019')]));
  { const B1 = SS[2][1], Cn = SS[4][1].filter((e) => e.n >= 2);
    table(`${nm} · 거래량(돌파 날 50일 평균 1.4배 이상 / 아래)`, [['B 첫 베이스 · 거래량', B1.filter((e) => e.vr >= 1.4)], ['B 첫 베이스 · 거래량 적음', B1.filter((e) => e.vr < 1.4)], ['C 둘째 이후 · 거래량', Cn.filter((e) => e.vr >= 1.4)], ['C 둘째 이후 · 거래량 적음', Cn.filter((e) => e.vr < 1.4)], ['A 넘는 날 · 거래량', SS[0][1].filter((e) => e.vr >= 1.4)], ['A 넘는 날 · 거래량 적음', SS[0][1].filter((e) => e.vr < 1.4)]]); }
}
table('지금 100종목 21-12부터(참고, 부풀려짐) · 모든 종목', SETS(RO));
table('지금 100종목 21-12부터(참고, 부풀려짐) · RS 80+', SETS(RO).map(([n, xs]) => [n, xs.filter((e) => e.rs != null && e.rs >= 80)]));

// 해마다: 평균이 앞서는 해 수(둘 다 5건 이상인 해만)
function hits(a, b, k) { const ys = [...new Set(a.map((e) => e.yr))].sort(); let w = 0, n = 0; const row = [];
  for (const y of ys) { const x = a.filter((e) => e.yr === y && e.X[k]).map((e) => e.X[k].ret), z = b.filter((e) => e.yr === y && e.X[k]).map((e) => e.X[k].ret); if (x.length < 5 || z.length < 5) continue; n++; const dlt = mean(x) - mean(z); if (dlt > 0) w++; row.push(`${y.slice(2)} ${P(dlt, 0)}`); }
  return `${w}/${n}  (${row.join(' · ')})`; }
{ const SS = SETS(RN), A1 = SS[0][1], B1 = SS[2][1], C2 = SS[4][1].filter((e) => e.n >= 2), C3 = SS[4][1].filter((e) => e.n >= 3), ANY = RN.ANY;
  const r80 = (xs) => xs.filter((e) => e.rs != null && e.rs >= 80);
  console.log('\n== 해마다 평균이 앞선 해(실제 구성, 둘 다 5건 넘는 해) ==');
  for (const k of KS) {
    console.log(`[${k}] B 첫 베이스 − C 둘째 이후 ${hits(B1, C2, k)}`);
    console.log(`[${k}] B 첫 베이스 − A 넘는 날  ${hits(B1, A1, k)}`);
    console.log(`[${k}] C 둘째 이후 − 아무 날     ${hits(C2, ANY, k)}`);
    console.log(`[${k}] RS 80+: B − C 둘째 이후   ${hits(r80(B1), r80(C2), k)}`);
    console.log(`[${k}] RS 80+: C 셋째 이후 − B   ${hits(r80(C3), r80(B1), k)}`);
    const C13 = SS[4][1].filter((e) => e.n <= 3), C4 = SS[4][1].filter((e) => e.n >= 4);
    console.log(`[${k}] C 넷째 이후 − 첫째-셋째  ${hits(C4, C13, k)}`);
    console.log(`[${k}] RS 80+: 넷째 이후 − 첫째-셋째 ${hits(r80(C4), r80(C13), k)}`);
  }
}

// 포트폴리오
function window(W, from, to) { let a = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, b = W.qi1; if (to) while (b > 0 && W.Q[b].t > to) b--; return { ...W, qi0: Math.max(a, W.qi0), qi1: b }; }
const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
function pfRows(R, title) {
  console.log(`\n== 자리 10개 · ${title} · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
  console.log(''.padEnd(36) + PER.map(([n]) => n.padEnd(24)).join('') + '투자 · 산 건수');
  const SS = SETS(R), pick = { A: SS[0][1], B: SS[2][1], C: SS[4][1], 'C 둘째 이후': SS[4][1].filter((e) => e.n >= 2), APP: SS[9][1] };
  const FL = [['', () => true], [' · RS 80+', (e) => e.rs != null && e.rs >= 80], [' · RS 80+ · 1층 공격·대기', (e) => e.rs != null && e.rs >= 80 && (e.mk === 'go' || e.mk === 'wait')]];
  for (const [fn, ff] of FL) for (const k of ['tr15', 'x200']) for (const [pn, xs] of Object.entries(pick)) {
    const tr = xs.filter(ff).map((e) => ({ t: e.t, day: e.day, rs: e.rs || 0, j: e.X[k].j }));
    let inv = 0, nT = 0;
    const cells = PER.map(([n, a, b]) => { const Wp = window(R.W, a, b), p = portfolio(Wp, tr.filter((x) => x.day >= Wp.Q[Wp.qi0].t && x.day <= Wp.Q[Wp.qi1].t), { cashRate: rate }); if (n === '전체 07-26') { inv = p.inv; nT = p.nT; } return fm(cagrMdd(p.eq)); });
    console.log(`${(pn + fn + ' · ' + (k === 'tr15' ? '따라 올림' : '200일선')).padEnd(36)}${cells.join('')}${Math.round(inv * 100)}% · ${nT}`);
  }
}
pfRows(RN, '실제 구성 2007-2026 · 빈 자리 현금 이자');
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
