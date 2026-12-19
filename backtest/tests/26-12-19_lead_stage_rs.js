// 26-12-19: 메모리·스토리지 오판 문제 — 선형 RS vs 로그 RS, 2층 3·4단계 제외 + RS 75+ 유지(안 B)
// 추세 추종 홀드 기본 평가 틀 적용(12-06 파는 규칙 x200b/ts20 + 자리 5·10개 계좌 + 갈아타기, 산업 회전, 60·200일 고정 창 보조 참고)
// node backtest/tests/26-12-19_lead_stage_rs.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { portfolio } = require('../lib/sim.js');
const { mean, med, P, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');

const MK0 = Bd.market(), irx = new Map(MK0.series['^IRX'].map((r) => [r[0], r[3]])), IRXD = [...irx.keys()].sort();
const RATE = new Map();
{
  let lr = 0, k = 0;
  for (const r of Bd.toD(MK0.series.QQQ)) {
    while (k < IRXD.length && IRXD[k] <= r.t) lr = irx.get(IRXD[k++]);
    RATE.set(r.t, lr);
  }
}
const rate = (day) => RATE.get(day) || 0;

function prepWorld(W) {
  const { A, D, Q, TK, idx } = W;
  const ST = {}, M200 = {};
  for (const t of TK) {
    const rg = A.regimeOf(D[t]);
    ST[t] = rg ? rg.hist : null;
    M200[t] = A.smaArr(D[t].map((r) => r.c), 200);
  }
  const makeRS = (mode) => Q.map((q) => {
    const sc = {};
    for (const t of TK) {
      if (!W.isMem(t, q.t)) continue;
      const i = idx[t][q.t];
      if (i == null || i < 252) continue;
      const d = D[t], c = d[i].c;
      sc[t] = mode === 'log'
        ? 0.4 * Math.log(c / d[i - 63].c) + 0.2 * Math.log(c / d[i - 126].c) + 0.2 * Math.log(c / d[i - 189].c) + 0.2 * Math.log(c / d[i - 252].c)
        : 0.4 * (c / d[i - 63].c) + 0.2 * (c / d[i - 126].c) + 0.2 * (c / d[i - 189].c) + 0.2 * (c / d[i - 252].c);
    }
    return A.ratings(sc);
  });
  const RS = { cur: makeRS('cur'), log: makeRS('log') };
  const S = state(W);
  const d0 = Q[W.qi0].t, d1 = Q[W.qi1].t, EV = [];
  for (const t of TK) {
    const d = D[t], cl = d.map((r) => r.c), m200 = M200[t];
    let below = 0, seg = null;
    for (let i = 1; i < d.length; i++) {
      if (m200[i] == null) continue;
      const c = cl[i];
      if (!(c > m200[i])) { seg = null; below++; continue; }
      if (!seg) { if (below === 0) continue; seg = { H: d[i].h, hI: i, L: d[i].l, n: 0 }; below = 0; continue; }
      if (i - seg.hI >= 15 && c > seg.H) {
        seg.n++;
        const day = d[i].t;
        if (day >= d0 && day <= d1 && W.isMem(t, day) && c <= seg.H * 1.05) {
          const qi = W.qIdx[day], grp = W.grpOf[t] || null, en = c;
          let s0 = en * 0.9;
          const hs0 = S.info(t, i).hs;
          if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
          const R = en - s0;
          let mx = en, exitJ = d.length - 1, exitRet = d[d.length - 1].c / en - 1;
          let firstCurDrop = null, firstLogDrop = null;
          for (let j = i + 1; j < d.length; j++) {
            const cj = cl[j]; mx = Math.max(mx, cj);
            const qj = W.qIdx[d[j].t];
            if (qj != null) {
              if (firstCurDrop == null && RS.cur[qj][t] != null && RS.cur[qj][t] < 80) firstCurDrop = { j, c: cj };
              if (firstLogDrop == null && RS.log[qj][t] != null && RS.log[qj][t] < 80) firstLogDrop = { j, c: cj };
            }
            const stopHit = seg.n === 1 ? cj < (mx >= en + 2 * R ? Math.max(s0, en) : s0) : (cj < s0 || cj <= mx * 0.8);
            if ((m200[j] != null && cj < m200[j]) || stopHit) { exitJ = j; exitRet = cj / en - 1; break; }
          }
          const exitC = cl[exitJ];
          EV.push({
            t, i, qi, day, yr: day.slice(0, 4), grp, mk: S.MK[qi], n: seg.n, exitJ, exitRet, days: exitJ - i,
            afterCurDrop: firstCurDrop && firstCurDrop.j < exitJ ? exitC / firstCurDrop.c - 1 : null,
            afterLogDrop: firstLogDrop && firstLogDrop.j < exitJ ? exitC / firstLogDrop.c - 1 : null,
          });
        }
        seg.H = d[i].h; seg.hI = i; seg.L = d[i].l;
      } else if (d[i].h >= seg.H) { seg.H = d[i].h; seg.hI = i; seg.L = d[i].l; } else seg.L = Math.min(seg.L, d[i].l);
    }
  }
  return { W, ST, RS, MK: S.MK, EV };
}

function runLead(P0, rsMode, lf, stayMode) {
  const { W, ST, RS } = P0, { Q, GS, idx } = W, RSd = RS[rsMode];
  const SC = [], META = [];
  for (let qi = 0; qi < Q.length; qi++) {
    const now = RSd[qi], day = Q[qi].t;
    const row = GS.map(({ ts }) => {
      const a = ts.filter((t) => now[t] != null && idx[t][day] != null);
      if (!a.length) return { r: null, avg: null, num: 0, num75: 0 };
      const stOf = (t) => (ST[t] ? ST[t][idx[t][day]] : null);
      const okSt = (t) => (lf === 's2' ? stOf(t) === 2 : lf === 's12' ? (stOf(t) == null || stOf(t) <= 2) : true);
      const num = a.filter((t) => now[t] >= 80 && okSt(t)).length;
      const num75 = a.filter((t) => now[t] >= 75 && okSt(t)).length;
      return { r: num / a.length, avg: mean(a.map((t) => now[t])), num, num75 };
    });
    const sc = new Array(GS.length).fill(null);
    row.map((r, j) => [r, j]).filter(([r]) => r.r != null)
      .sort((x, y) => y[0].r - x[0].r || y[0].avg - x[0].avg)
      .forEach(([, j], k) => (sc[j] = -k));
    SC.push(sc); META.push(row);
  }
  const LEADd = [], runs = [], activeLen = new Array(GS.length).fill(0);
  let cur = new Set();
  for (let qi = 0; qi < Q.length; qi++) {
    const sm = GS.map((_, j) => {
      const v = [];
      for (let k = Math.max(0, qi - 9); k <= qi; k++) if (SC[k][j] != null) v.push(SC[k][j]);
      return v.length ? mean(v) : null;
    });
    const ord = sm.map((v, j) => [v, j]).filter(([v]) => v != null).sort((a, b) => b[0] - a[0]).map(([, j]) => j);
    const pos = new Map(ord.map((j, r) => [j, r]));
    const canEnter = (j) => (stayMode === 'none' ? true : META[qi][j].num >= 1);
    const canStay = (j) => (stayMode === 'none' ? true : stayMode === 'num75>=1' ? META[qi][j].num75 >= 1 : META[qi][j].num >= 1);
    const next = new Set();
    for (const j of cur) if (pos.has(j) && pos.get(j) < 7 && canStay(j)) next.add(j);
    for (const j of ord.slice(0, 5)) if (canEnter(j)) next.add(j);
    if (qi >= W.qi0 && qi <= W.qi1) {
      GS.forEach((_, j) => {
        if (next.has(j)) activeLen[j]++;
        else if (activeLen[j] > 0) { runs.push(activeLen[j]); activeLen[j] = 0; }
      });
    }
    cur = next; LEADd.push(new Set([...cur].map((j) => GS[j].g)));
  }
  return { LEADd, medStay: runs.length ? med(runs) : 0 };
}

function evalLayer3(P0, rsMode, LEADd, ignoreLead = false) {
  const { W, RS, EV } = P0, RSd = RS[rsMode], A = W.A;
  const inEv = [], outEv = [], inByY = new Map(), outByY = new Map();
  for (const e of EV) {
    const rs = RSd[e.qi][e.t];
    if (rs == null || rs < 80) continue;
    if (!(e.mk === 'go' || e.mk === 'wait' || (e.mk === 'stop' && e.n === 1))) continue;
    const isLead = ignoreLead ? true : (e.grp === A.SOLO_G || (e.grp != null && LEADd[e.qi].has(e.grp)));
    const rec = { ...e, rs };
    if (isLead) {
      inEv.push(rec);
      if (!inByY.has(e.yr)) inByY.set(e.yr, []);
      inByY.get(e.yr).push(e.exitRet);
    } else {
      outEv.push(rec);
      if (!outByY.has(e.yr)) outByY.set(e.yr, []);
      outByY.get(e.yr).push(e.exitRet);
    }
  }
  let inWinY = 0, bothY = 0;
  for (const [y, a] of inByY) {
    const b = outByY.get(y);
    if (!b || !b.length) continue;
    bothY++;
    if (mean(a) > mean(b)) inWinY++;
  }
  const tr = inEv.map((e) => ({ t: e.t, day: e.day, rs: e.rs, j: e.exitJ }));
  const p5 = portfolio(W, tr, { slots: 5, cashRate: rate });
  const p10 = portfolio(W, tr, { slots: 10, cashRate: rate });
  return {
    inN: inEv.length, inMean: mean(inEv.map((x) => x.exitRet)), inMed: med(inEv.map((x) => x.exitRet)),
    outMean: outEv.length ? mean(outEv.map((x) => x.exitRet)) : 0,
    inWinY, bothY, s5: cagrMdd(p5.eq), s10: cagrMdd(p10.eq),
  };
}

function evalIndustryRotation(P0, LEADd) {
  const { W } = P0, { D, idx, Q, GS, TK } = W;
  let eqL = 1, eqAll = 1;
  const arrL = [], arrAll = [], byY = new Map();
  for (let qi = W.qi0; qi < W.qi1; qi++) {
    const t0 = Q[qi].t, t1 = Q[qi + 1].t, LD = LEADd[qi], dr = {};
    for (const t of TK) {
      if (!W.isMem(t, t0)) continue;
      const i = idx[t][t0], j = idx[t][t1];
      if (i != null && j != null) dr[t] = D[t][j].c / D[t][i].c - 1;
    }
    const allR = Object.values(dr);
    if (allR.length < 20) continue;
    const rAll = mean(allR), Lr = [];
    for (const { g, ts } of GS) {
      if (!LD.has(g)) continue;
      const f = ts.filter((t) => dr[t] != null);
      if (f.length) Lr.push(mean(f.map((t) => dr[t])));
    }
    const rL = Lr.length ? mean(Lr) : rate(t0) / 100 / 252;
    eqL *= 1 + rL; eqAll *= 1 + rAll;
    arrL.push([t1, eqL]); arrAll.push([t1, eqAll]);
    const y = t1.slice(0, 4);
    if (!byY.has(y)) byY.set(y, { l: 1, a: 1 });
    byY.get(y).l *= 1 + rL; byY.get(y).a *= 1 + rAll;
  }
  const sL = cagrMdd(arrL), sA = cagrMdd(arrAll);
  const posY = [...byY].filter(([, v]) => v.l > v.a).length;
  return { cagr: sL.cagr, mdd: sL.mdd, excess: sL.cagr - sA.cagr, posY, totY: byY.size };
}

function evalHorizon(P0, LEADd, h) {
  const { W } = P0, { D, idx, Q, GS, TK } = W;
  const dayVal = (qi) => {
    const t0 = Q[qi].t, t1 = Q[qi + h] && Q[qi + h].t;
    if (!t1) return null;
    const LD = LEADd[qi], fr = {};
    for (const t of TK) {
      if (!W.isMem(t, t0)) continue;
      const i = idx[t][t0], j = idx[t][t1];
      if (i != null && j != null) fr[t] = D[t][j].c / D[t][i].c - 1;
    }
    const all = Object.values(fr);
    if (all.length < 20) return null;
    const base = mean(all), L = [], N = [];
    for (const { g, ts } of GS) {
      const f = ts.filter((t) => fr[t] != null);
      if (!f.length) continue;
      const ex = mean(f.map((t) => fr[t])) - base;
      if (LD.has(g)) L.push(ex); else N.push(ex);
    }
    return L.length && N.length ? mean(L) - mean(N) : null;
  };
  const per = [];
  for (let o = 0; o < 20; o++) {
    const v = [];
    for (let qi = W.qi0 + o; qi + h <= W.qi1; qi += h) { const r = dayVal(qi); if (r != null) v.push(r); }
    if (v.length) per.push(mean(v));
  }
  const by = new Map();
  for (let qi = W.qi0; qi + h <= W.qi1; qi += 5) {
    const r = dayVal(qi);
    if (r == null) continue;
    const y = Q[qi].t.slice(0, 4);
    if (!by.has(y)) by.set(y, []);
    by.get(y).push(r);
  }
  return { diff: per.length ? med(per) : 0, posY: [...by].filter(([, v]) => mean(v) > 0).length, totY: by.size };
}

const t0 = Date.now();
const PO = prepWorld(world('old')), PN = prepWorld(world('new'));
const CASES = [
  ['현재 (선형RS · 전체RS80+)', 'cur', 'all', 'none', false],
  ['안A (로그RS만)', 'log', 'all', 'none', false],
  ['안B (로그RS · 1·2단계 · RS75+유지)', 'log', 's12', 'num75>=1', false],
  ['안C (선형RS · 1·2단계 · RS75+유지)', 'cur', 's12', 'num75>=1', false],
  ['참고 (로그RS · 2단계전용 · RS75+)', 'log', 's2', 'num75>=1', false],
  ['참고 (주도산업 조건 제외 · 로그RS)', 'log', 'all', 'none', true],
];

for (const [wName, P0] of [['new (실제 나스닥100 2007-2026)', PN], ['old (지금 100종목 2021-2026)', PO]]) {
  console.log(`\n=== [추세 추종 홀드 3층·4층] ${wName} ===`);
  console.log('규칙'.padEnd(34), '| 안 건수·평균(중앙) | 밖 평균 | 안-밖(이긴해)   | 자리5 연복리·낙폭(비율) | 자리10 연복리·낙폭(비율)');
  for (const [label, m, lf, sm, ign] of CASES) {
    const { LEADd } = runLead(P0, m, lf, sm);
    const r = evalLayer3(P0, m, LEADd, ign);
    const diff = ign ? '-' : `${P(r.inMean - r.outMean)}(${r.inWinY}/${r.bothY})`;
    console.log(
      label.padEnd(34),
      '|', `${String(r.inN).padStart(3)}건 ${P(r.inMean)}(${P(r.inMed)})`.padEnd(18),
      '|', (ign ? '-' : P(r.outMean)).padStart(7),
      '|', diff.padStart(14),
      '|', `${P(r.s5.cagr)}·${P(r.s5.mdd)}(${(r.s5.cagr / -r.s5.mdd).toFixed(2)})`.padEnd(23),
      '|', `${P(r.s10.cagr)}·${P(r.s10.mdd)}(${(r.s10.cagr / -r.s10.mdd).toFixed(2)})`
    );
  }
}

console.log('\n=== [2층 산업 회전(추세 추종) 및 보조 60일·200일 고정 창] ===');
console.log('규칙'.padEnd(34), '| new 회전(초과, 해)         | old 회전(초과)       | new 60d / 200d | 머문일');
for (const [label, m, lf, sm, ign] of CASES) {
  if (ign) continue;
  const lo = runLead(PO, m, lf, sm), ln = runLead(PN, m, lf, sm);
  const rn = evalIndustryRotation(PN, ln.LEADd), ro = evalIndustryRotation(PO, lo.LEADd);
  const h60 = evalHorizon(PN, ln.LEADd, 60), h200 = evalHorizon(PN, ln.LEADd, 200);
  console.log(
    label.padEnd(34),
    '|', `${P(rn.cagr)}·${P(rn.mdd)}(${P(rn.excess)}, ${rn.posY}/${rn.totY})`.padEnd(26),
    '|', `${P(ro.cagr)}(${P(ro.excess)})`.padEnd(19),
    '|', `${P(h60.diff, 2)} / ${P(h200.diff, 2)}`.padEnd(14),
    '|', `${Math.round(ln.medStay)}일`
  );
}
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
