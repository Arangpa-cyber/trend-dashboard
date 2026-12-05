// 날마다 앱 판단: RS · 2층 주도 산업 · 1층 시장 판정, 그리고 종목·날마다 단계·위치·돌파를 차례로 보는 scan
// 모두 index.html 함수(A.*)를 그대로 쓰고, 그날까지의 일봉(W.NS개)으로만 판단
// const S = state(W); S.scan((x) => { if (x.inBuy) ... });   x = 아래 scan의 ctx
function state(W) {
  const { A, D, Q, TK, idx, qIdx, GS, NS, NM } = W;

  // RS: 그날 구성 종목끼리 1-99 순위(12개월 일봉이 있는 종목만, 앱 rsScore · ratings)
  const RSd = Q.map((q) => {
    const sc = {};
    for (const t of TK) { if (!W.isMem(t, q.t)) continue; const i = idx[t][q.t]; if (i == null) continue; sc[t] = A.rsScore(D[t], D[t].length - 1 - i); }
    return A.ratings(sc);
  });

  // 2층 주도 산업(앱 computeLead와 같은 규칙): 주도주(RS 80+) 비율 순위, 같으면 평균 RS · 10일 평균 · 5위 안 진입 · 7위 밖 이탈
  const SC = RSd.map((now) => {
    const row = GS.map(({ ts }) => { const a = ts.filter((t) => now[t] != null), n80 = a.filter((t) => now[t] >= 80).length;
      return { r80: a.length ? n80 / a.length : null, avg: a.length ? a.reduce((s, t) => s + now[t], 0) / a.length : null }; });
    const sc = new Array(GS.length).fill(null);
    row.map((r, j) => [r, j]).filter(([r]) => r.r80 != null).sort((x, y) => y[0].r80 - x[0].r80 || y[0].avg - x[0].avg).forEach(([, j], k) => (sc[j] = -k));
    return sc;
  });
  const LEADd = []; let cur = new Set();
  for (let qi = 0; qi < Q.length; qi++) {
    const sm = GS.map((_, j) => { const v = []; for (let k = Math.max(0, qi - 9); k <= qi; k++) if (SC[k][j] != null) v.push(SC[k][j]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
    const ord = sm.map((v, j) => [v, j]).filter(([v]) => v != null).sort((a, b) => b[0] - a[0]).map(([, j]) => j);
    const pos = new Map(ord.map((j, r) => [j, r])), next = new Set();
    for (const j of cur) if (pos.has(j) && pos.get(j) < 7) next.add(j);
    for (const j of ord.slice(0, 5)) next.add(j);
    cur = next; LEADd.push(new Set([...cur].map((j) => GS[j].g)));
  }

  // 1층 판정(앱 analyzeMarket): go 공격 · wait 대기 · stop 방어
  const MK = [];
  for (let qi = 0; qi < Q.length; qi++) MK.push(qi >= 220 ? A.analyzeMarket(Q.slice(Math.max(0, qi + 1 - NM), qi + 1)).cls : null);

  // 종목 정보(앱 구조 손절선까지), 파는 때 시험처럼 같은 날을 여러 번 볼 때 씀
  const INFO = new Map();
  function info(t, i) {
    const k = t + ':' + i; if (INFO.has(k)) return INFO.get(k);
    const dd = D[t].slice(Math.max(0, i + 1 - NS), i + 1), RS = RSd[qIdx[D[t][i].t]] || {};
    const cls = A.classify(dd, RS[t]), lp = A.lastPivot(dd, A.findBasesD(dd, cls.rg && cls.rg.hist));
    const hs = A.holdStopOf({ d: dd, cls, lp, t });
    const v = { cls, lp, hs }; INFO.set(k, v); return v;
  }

  // 종목·날마다 차례로: 그날 구성 종목이고 일봉이 NS개 넘는 날만
  // ctx: t i qi day d cls r(단계) rs grp lead mk mkOk isBO bo(마지막 돌파 {i, top}) sinceBO inBuy(3층 매수 후보 상태)
  // inBuy = 2단계 · RS 80+ · 주도 산업(단독 면제) · 시장 공격·대기 · 돌파 뒤 60거래일 안 · 이탈 아님 (예전 21 EMA·50일선 시험의 '같은 상태')
  function scan(fn) {
    const prev = {}, bo = {};
    for (let qi = W.qi0; qi <= W.qi1; qi++) {
      const day = Q[qi].t, mk = MK[qi], RS = RSd[qi], LD = LEADd[qi], mkOk = mk === 'go' || mk === 'wait';
      for (const t of TK) {
        if (!W.isMem(t, day)) continue;
        const i = idx[t][day]; if (i == null || i < NS) continue;
        const d = D[t], dd = d.slice(i + 1 - NS, i + 1), cls = A.classify(dd, RS[t]), r = cls.rg ? cls.rg.r : null;
        const p = prev[t]; prev[t] = { cls, i, r };
        let isBO = false;
        if (p && p.i === i - 1 && p.r === 2 && p.cls.box) { const top = p.cls.box.top; if (d[i - 1].c <= top && d[i].c > top) { isBO = true; bo[t] = { i, top }; } }
        const rs = RS[t], grp = W.grpOf[t] || null, lead = grp === A.SOLO_G || (grp != null && LD.has(grp));
        const sinceBO = bo[t] ? i - bo[t].i : null;
        const inBuy = r === 2 && rs != null && rs >= 80 && lead && mkOk && bo[t] && sinceBO <= 60 && cls.pos !== 'out';
        fn({ t, i, qi, day, yr: day.slice(0, 4), d, cls, r, rs, grp, lead, mk, mkOk, isBO, bo: bo[t], sinceBO, inBuy, prev: p });
      }
    }
  }

  return { RSd, LEADd, MK, info, scan };
}

module.exports = { state };
