// 모의 매매 틀(예전 시험들과 같은 규칙)
//   fixed(d, i)            그날 종가에 사서 종가가 −10% 아래면 그날 종가에 팖, 아니면 60거래일 뒤 종가(기본)
//   vsQ(W, d, i, h)        h거래일 뒤 수익 − 같은 기간 QQQ 수익
//   appExit(W, S, t, i)    앱 손절선(처음 = 구조 손절선 또는 −10% 중 가까운 것, +2R 닿으면 본전, 매수 뒤 구조 손절선 따라 올림), 최대 250일
//   portfolio(W, trades)   자리 10개, 한 자리 = 그때 자산의 10%, 같은 날이면 RS 높은 순, 비용 왕복 0.5%(편도 0.25%)
function fixed(d, i0, hold = 60, stop = 0.10) {
  const en = d[i0].c;
  for (let j = i0 + 1; j < d.length && j <= i0 + hold; j++) if (d[j].c < en * (1 - stop)) return d[j].c / en - 1;
  if (i0 + hold >= d.length) return null;
  return d[i0 + hold].c / en - 1;
}

function vsQ(W, d, i, h) {
  if (i + h >= d.length) return null;
  const a = W.qIdx[d[i].t], b = W.qIdx[d[i + h].t];
  if (a == null || b == null) return null;
  return d[i + h].c / d[i].c - 1 - (W.Q[b].c / W.Q[a].c - 1);
}

// extra(j, ctx) 가 true 면 그날 종가에 팖(50일선 아래 같은 규칙 시험용)
function appExit(W, S, t, i0, { max = 250, trail = true, extra = null } = {}) {
  const d = W.D[t], en = d[i0].c, t0 = d[i0].t;
  let s0 = en * 0.9;
  const hs0 = S.info(t, i0).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
  const R = en - s0; let mx = en;
  for (let j = i0 + 1; j < d.length && j <= i0 + max; j++) {
    const c = d[j].c; mx = Math.max(mx, c);
    let stop = s0;
    if (trail) { const hs = S.info(t, j).hs; if (mx >= en + 2 * R) stop = Math.max(stop, en); if (hs && hs.t >= t0 && hs.stop > s0) stop = Math.max(stop, hs.stop); }
    if (c < stop || (extra && extra(j, { en, R, mx, stop }))) return { ret: c / en - 1, days: j - i0, open: 0, peak: mx / en - 1, j };
  }
  const j = Math.min(d.length - 1, i0 + max);
  return { ret: d[j].c / en - 1, days: j - i0, open: i0 + max >= d.length ? 1 : 0, peak: mx / en - 1, j };
}

// trades: [{ t, day, rs, j }] (j = 파는 날의 종목 일봉 번호). cashRate(day) 를 주면 현금에 그날 이자(연 % ÷ 252)
// cashRet(qi) 를 주면 빈 자리 현금이 그날(W.Q[qi-1] → W.Q[qi]) 그 수익을 냄(예: 1층 판정대로 QQQ), cashRate보다 먼저
function portfolio(W, trades, { slots = 10, cost = 0.005, cashRate = null, cashRet = null, from = null } = {}) {
  const T = [...trades].sort((a, b) => a.day.localeCompare(b.day) || (b.rs || 0) - (a.rs || 0));
  const fee = 1 - cost / 2;
  let cash = 1, held = [], eq = [], peak = 1, mdd = 0, inv = 0, nT = 0, ti = 0;
  const q0 = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0;
  for (let qi = q0; qi <= W.qi1; qi++) {
    const day = W.Q[qi].t;
    if (cashRet && qi > q0) cash *= 1 + (cashRet(qi) || 0);
    else if (cashRate && qi > q0) cash *= 1 + (cashRate(day) || 0) / 100 / 252;
    held = held.filter((h) => { const i = W.idx[h.t][day]; if (i != null) h.last = W.D[h.t][i].c; if (i != null && i >= h.j) { cash += h.sh * h.last * fee; return false; } return true; });
    let val = cash + held.reduce((s, h) => s + h.sh * h.last, 0);
    while (ti < T.length && T[ti].day < day) ti++;
    while (ti < T.length && T[ti].day === day) {
      const e = T[ti++];
      if (held.length >= slots || held.some((h) => h.t === e.t)) continue;
      const amt = Math.min(cash, val / slots); if (amt <= 0) continue;
      const p = W.D[e.t][W.idx[e.t][day]].c; cash -= amt; held.push({ t: e.t, sh: amt * fee / p, last: p, j: e.j }); nT++;
    }
    val = cash + held.reduce((s, h) => s + h.sh * h.last, 0);
    eq.push([day, val]); peak = Math.max(peak, val); mdd = Math.min(mdd, val / peak - 1); inv += 1 - cash / val;
  }
  const yrs = eq.length / 252, cagr = Math.pow(eq[eq.length - 1][1], 1 / yrs) - 1;
  return { cagr, mdd, inv: inv / eq.length, nT, eq };
}

module.exports = { fixed, vsQ, appExit, portfolio };
