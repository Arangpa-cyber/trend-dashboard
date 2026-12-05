// 50일선 시험: 사는 때(눌림 방식) · 거르는 조건(돌파 때 50일선 위치·기울기, QQQ 50일선) · 파는 때(50일선 이탈 규칙)
const fs = require('fs'), zlib = require('zlib');
const ROOT = require('path').join(__dirname, '..', '..');
const A = require(ROOT + '/backtest/app.js')(ROOT + '/index.html');
const J = JSON.parse(zlib.gunzipSync(fs.readFileSync(ROOT + '/backtest/prices.json.gz')));
const toD = (rows) => rows.map((r) => ({ t: r[0], h: r[1], l: r[2], c: r[3], v: r[4] }));
const D = {}; for (const t of Object.keys(J.series)) D[t] = toD(J.series[t]);
const Q = D.QQQ, NS = 470, NM = A.DAYS_MARKET;
const G = A.UNIVERSE.map(([g, it]) => ({ g, ts: it.map(([t]) => t).filter((t) => D[t]) }));
const grpOf = {}; G.forEach(({ g, ts }) => ts.forEach((t) => (grpOf[t] = g)));
const TK = Object.keys(grpOf), GS = G.filter((x) => x.g !== A.SOLO_G);
const idx = {}; for (const t of TK) { idx[t] = {}; D[t].forEach((r, i) => (idx[t][r.t] = i)); }
const qIdx = {}; Q.forEach((r, i) => (qIdx[r.t] = i));
const M50 = {}, M200 = {}, V50 = {}; for (const t of TK) { const cl = D[t].map((r) => r.c); M50[t] = A.smaArr(cl, 50); M200[t] = A.smaArr(cl, 200); V50[t] = A.smaArr(D[t].map((r) => r.v), 50); }
const QM50 = A.smaArr(Q.map((r) => r.c), 50);

const RSd = Q.map((q) => { const sc = {}; for (const t of TK) { const i = idx[t][q.t]; if (i == null) continue; sc[t] = A.rsScore(D[t], D[t].length - 1 - i); } return A.ratings(sc); });
const SC = RSd.map((now) => { const row = GS.map(({ ts }) => { const a = ts.filter((t) => now[t] != null), n80 = a.filter((t) => now[t] >= 80).length;
  return { r80: a.length ? n80 / a.length : null, avg: a.length ? a.reduce((s, t) => s + now[t], 0) / a.length : null }; });
  const sc = new Array(GS.length).fill(null);
  row.map((r, j) => [r, j]).filter(([r]) => r.r80 != null).sort((x, y) => y[0].r80 - x[0].r80 || y[0].avg - x[0].avg).forEach(([, j], k) => (sc[j] = -k));
  return sc; });
const LEADd = []; let cur = new Set();
for (let qi = 0; qi < Q.length; qi++) {
  const sm = GS.map((_, j) => { const v = []; for (let k = Math.max(0, qi - 9); k <= qi; k++) if (SC[k][j] != null) v.push(SC[k][j]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
  const ord = sm.map((v, j) => [v, j]).filter(([v]) => v != null).sort((a, b) => b[0] - a[0]).map(([, j]) => j);
  const pos = new Map(ord.map((j, r) => [j, r])), next = new Set();
  for (const j of cur) if (pos.has(j) && pos.get(j) < 7) next.add(j);
  for (const j of ord.slice(0, 5)) next.add(j);
  cur = next; LEADd.push(new Set([...cur].map((j) => GS[j].g)));
}
// 그날까지 일봉으로 본 종목 정보(앱 구조 손절선 포함), 기억해 두고 다시 씀
const INFO = {};
function info(t, i) {
  const k = t + ':' + i; if (INFO[k]) return INFO[k];
  const dd = D[t].slice(Math.max(0, i + 1 - NS), i + 1), RS = RSd[qIdx[D[t][i].t]] || {};
  const cls = A.classify(dd, RS[t]), lp = A.lastPivot(dd, A.findBasesD(dd, cls.rg && cls.rg.hist));
  const hs = A.holdStopOf({ d: dd, cls, lp, t });
  return (INFO[k] = { cls, lp, hs });
}
const mkCls = {}; for (let qi = NS; qi < Q.length; qi++) mkCls[qi] = A.analyzeMarket(Q.slice(Math.max(0, qi + 1 - NM), qi + 1)).cls;
function fwd(d, i, h) { if (i + h >= d.length) return null; const a = qIdx[d[i].t], b = qIdx[d[i + h].t]; if (a == null || b == null) return null; return d[i + h].c / d[i].c - 1 - (Q[b].c / Q[a].c - 1); }
// 사는 때 비교용: 60일 · −10% 손절(앞 시험들과 같은 틀) + 50일선 −3% 손절 틀(R 배수)
function sim60(d, i0) { const en = d[i0].c; for (let j = i0 + 1; j < d.length && j <= i0 + 60; j++) if (d[j].c < en * 0.9) return d[j].c / en - 1; if (i0 + 60 >= d.length) return null; return d[i0 + 60].c / en - 1; }
function simR(t, i0) { const d = D[t], en = d[i0].c, st = Math.max(M50[t][i0] * 0.97, en * 0.9), R = en - st; if (!(R > 0)) return null;
  for (let j = i0 + 1; j < d.length && j <= i0 + 60; j++) if (d[j].c < st) return { r: (d[j].c - en) / R, dist: R / en }; if (i0 + 60 >= d.length) return null; return { r: (d[i0 + 60].c - en) / R, dist: R / en }; }

const EV = { ANY: [], BO: [], P50: [], P50T: [], P50Q: [], P50B: [], P50N: [], P50U: [], BOall: [] };
const prev = {}, bo = {}, p50 = {};
for (let qi = NS; qi < Q.length; qi++) {
  const day = Q[qi].t, mk = mkCls[qi], RS = RSd[qi], LD = LEADd[qi], qAbove = Q[qi].c > QM50[qi];
  for (const t of TK) {
    const i = idx[t][day]; if (i == null || i < NS) continue;
    const d = D[t], { cls } = info(t, i), r = cls.rg && cls.rg.r;
    const p = prev[t]; prev[t] = { cls, i, r };
    const c = d[i].c, m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null, slope50 = M50[t][i - 20] ? m50 / M50[t][i - 20] - 1 : null;
    let isBO = false;
    if (p && p.i === i - 1 && p.r === 2 && p.cls.box) { const top = p.cls.box.top; if (d[i - 1].c <= top && c > top) { isBO = true; bo[t] = { i, top }; p50[t] = { done: false, doneT: false, doneU: false, setup: null }; } }
    const rs = RS[t], lead = grpOf[t] === A.SOLO_G || LD.has(grpOf[t]), mkOk = mk === 'go' || mk === 'wait';
    const ev = (extra) => Object.assign({ t, i, day, yr: day.slice(0, 4), d50, slope50, qAbove, f60: fwd(d, i, 60), tr: sim60(d, i), R: simR(t, i), mk, rs }, extra || {});
    if (isBO && r === 2 && mkOk && c <= bo[t].top * 1.05) EV.BOall.push(ev({ lead: lead && rs >= 80, m50over200: M200[t][i] && m50 > M200[t][i] }));
    const inS = r === 2 && rs != null && rs >= 80 && lead && mkOk && bo[t] && i - bo[t].i <= 60 && cls.pos !== 'out';
    if (!inS) continue;
    if (isBO) { if (c <= bo[t].top * 1.05) EV.BO.push(ev()); continue; }
    EV.ANY.push(ev());
    const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near), P = p50[t];
    const quiet = V50[t][i] && d[i].v < V50[t][i];
    if (P.setup != null && i - P.setup <= 5 && c > d[i - 1].h && d50 >= 0) { EV.P50B.push(ev()); P.setup = null; }   // 눌림 뒤 5일 안 전날 고가 위 마감(반등 확인)
    if (!P.done && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { P.done = true; P.setup = i; EV.P50.push(ev()); if (quiet) EV.P50Q.push(ev()); if (d50 <= 0.02) EV.P50N.push(ev()); }
    if (!P.doneT && m50 && d[i].l <= m50 * 1.01 && c >= m50 && app) { P.doneT = true; EV.P50T.push(ev()); }
    if (!P.doneU && d50 != null && d50 < 0 && d50 >= -0.03) { P.doneU = true; EV.P50U.push(ev()); }   // 50일선 살짝 아래(0-3%) 첫날
  }
}

const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const P = (x) => (isNaN(x) ? '   -  ' : (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%');
function run(t, i0, stopFn) { const d = D[t], en = d[i0].c, st = stopFn(t, i0, en), R = en - st; if (!(R > 0)) return null;
  for (let j = i0 + 1; j < d.length && j <= i0 + 60; j++) if (d[j].c < st) return { r: (d[j].c - en) / R, p: d[j].c / en - 1, dist: R / en };
  if (i0 + 60 >= d.length) return null; return { r: (d[i0 + 60].c - en) / R, p: d[i0 + 60].c / en - 1, dist: R / en }; }
const appStop = (t, i, en) => { const hs = info(t, i).hs; return hs && hs.stop < en ? Math.max(hs.stop, en * 0.9) : en * 0.9; };
const m50Stop = (t, i, en) => Math.max(M50[t][i] * 0.97, en * 0.9);
const tighter = (t, i, en) => Math.max(appStop(t, i, en), m50Stop(t, i, en));
for (const [n, ev] of [['돌파', EV.BO], ['50일선 눌림 첫날', EV.P50]]) {
  const c = { above: 0, far: 0, struct: 0 }, kinds = {}, dists = [], src = {};
  for (const e of ev) { const en = D[e.t][e.i].c, hs = info(e.t, e.i).hs;
    if (!hs || hs.stop >= en) c.above++; else if (hs.stop <= en * 0.9) c.far++; else { c.struct++; dists.push(1 - hs.stop / en); const k = hs.kind.split('(')[0]; kinds[k] = (kinds[k] || 0) + 1; const s = hs.src.split('(')[0]; src[s] = (src[s] || 0) + 1; } }
  console.log(n, 'n=' + ev.length, '| 구조 손절선이 매수가 위(→ −10%)', c.above, '| 구조가 10%보다 멂(→ −10%)', c.far, '| 구조 손절선 씀', c.struct, '평균 거리', P(-mean(dists)).replace('-', '−'), JSON.stringify(kinds), JSON.stringify(src));
}
