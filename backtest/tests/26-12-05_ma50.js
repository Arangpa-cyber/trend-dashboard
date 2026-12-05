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

// 파는 때: 진입 = 3층 매수 후보(돌파 매수 범위 + 50일선 눌림 첫날), 최대 250일
function simExit(t, i0, base, rule) {
  const d = D[t], en = d[i0].c, t0 = d[i0].t; let s0 = en * 0.9;
  if (base === 'app') { const hs0 = info(t, i0).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9); }
  const R = en - s0; let mx = en, below = 0;
  for (let j = i0 + 1; j < d.length && j <= i0 + 250; j++) {
    const c = d[j].c; mx = Math.max(mx, c);
    let stop = s0;
    if (base === 'app') { const hs = info(t, j).hs; if (mx >= en + 2 * R) stop = Math.max(stop, en); if (hs && hs.t >= t0 && hs.stop > s0) stop = Math.max(stop, hs.stop); }
    const m = M50[t][j]; below = c < m ? below + 1 : 0;
    const out = c < stop || (rule === 'm50' && c < m) || (rule === 'm50v' && c < m && d[j].v > V50[t][j]) || (rule === 'm50x2' && below >= 2) ||
      (rule === 'm50b3' && c < m * 0.97) || (rule === 'm50g20' && mx >= en * 1.2 && c < m) || (rule === 'm50r2' && mx >= en + 2 * R && c < m);
    if (out) return { ret: c / en - 1, days: j - i0, open: 0, peak: mx / en - 1, j };
  }
  const j = Math.min(d.length - 1, i0 + 250); return { ret: d[j].c / en - 1, days: j - i0, open: i0 + 250 >= d.length ? 1 : 0, peak: mx / en - 1, j };
}

const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(q * (s.length - 1))] : NaN; };
const P = (x) => (isNaN(x) ? '   -  ' : (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%');
function row(n, ev) {
  const tr = ev.map((e) => e.tr).filter((x) => x != null), g = ev.map((e) => e.f60).filter((x) => x != null), rr = ev.map((e) => e.R).filter((x) => x);
  console.log(n.padEnd(34), 'n=' + String(ev.length).padStart(5), '| 60일·−10% 평균', P(mean(tr)), '중앙', P(med(tr)), '이김', (tr.length ? Math.round(tr.filter((x) => x > 0).length / tr.length * 100) : '-') + '%', '진 거래', P(mean(tr.filter((x) => x <= 0))),
    '| QQQ대비60', P(mean(g)), '| 50선−3% 손절: 거리', P(mean(rr.map((x) => x.dist))), '평균', (mean(rr.map((x) => x.r)) || 0).toFixed(2) + 'R');
}
console.log('기간', Q[NS].t, '-', Q[Q.length - 1].t);
console.log('== ① 사는 때(주도 산업 · 2단계 · RS 80+ · 공격·대기 · 돌파 뒤 60일 안) ==');
row('아무 날(기준)', EV.ANY); row('돌파일(매수 범위)', EV.BO);
row('50일선 위 0-5% 첫날(지금 앱)', EV.P50); row('50일선 위 0-2% 첫날', EV.P50N); row('50일선 닿고 위 마감 첫날', EV.P50T);
row('0-5% 첫날 · 거래량 평균 아래', EV.P50Q); row('눌림 뒤 5일 안 전날 고가 위', EV.P50B); row('50일선 아래 0-3% 첫날', EV.P50U);
console.log('\n== ② 돌파 때 50일선(2단계 · 공격·대기 · 매수 범위 돌파 전부) ==');
const B = EV.BOall; row('전부', B); row('주도 산업 · RS 80+', B.filter((e) => e.lead));
[[-1, 0.05, '50일선 위 5% 안'], [0.05, 0.10, '5-10%'], [0.10, 0.20, '10-20%'], [0.20, 9, '20% 넘게']].forEach(([a, b, n]) => row('위치 ' + n, B.filter((e) => e.d50 >= a && e.d50 < b)));
[[-1, 0, '내려감'], [0, 0.03, '0-3% 오름'], [0.03, 0.06, '3-6%'], [0.06, 9, '6% 넘게']].forEach(([a, b, n]) => row('50일선 20일 기울기 ' + n, B.filter((e) => e.slope50 >= a && e.slope50 < b)));
row('50일선 > 200일선', B.filter((e) => e.m50over200)); row('50일선 ≤ 200일선', B.filter((e) => !e.m50over200));
const EN = [...EV.BO, ...EV.P50];
row('3층 후보 · QQQ 50일선 위', EN.filter((e) => e.qAbove)); row('3층 후보 · QQQ 50일선 아래', EN.filter((e) => !e.qAbove));
row('주도 돌파 · 50일선 위 10% 안', EV.BO.filter((e) => e.d50 < 0.10)); row('주도 돌파 · 50일선 위 10% 넘게', EV.BO.filter((e) => e.d50 >= 0.10));

console.log('\n== ③ 파는 때: 3층 후보 ' + EN.length + '건(돌파 ' + EV.BO.length + ' + 50일선 눌림 ' + EV.P50.length + '), 최대 250일 ==');
const RULES = [['', '손절선만'], ['m50', '+ 종가 50일선 아래'], ['m50v', '+ 50일선 아래 · 거래량 평균 위'], ['m50x2', '+ 50일선 아래 이틀'], ['m50b3', '+ 50일선 −3% 아래'], ['m50g20', '+ +20% 간 뒤 50일선 아래'], ['m50r2', '+ +2R 간 뒤 50일선 아래']];
const OUT = {};
for (const base of ['fix', 'app']) {
  console.log(base === 'fix' ? '-- 손절 −10% 고정' : '-- 앱 손절선(처음 구조 · +2R 본전 · 따라 올림)');
  for (const [k, n] of RULES) {
    const rs = EN.map((e) => Object.assign(simExit(e.t, e.i, base, k), { yr: e.yr })); OUT[base + k] = rs;
    const r = rs.map((x) => x.ret), dy = rs.map((x) => x.days), top = [...r].sort((a, b) => b - a).slice(10);
    console.log(n.padEnd(26), '평균', P(mean(r)), '중앙', P(med(r)), '이김', Math.round(r.filter((x) => x > 0).length / r.length * 100) + '%', '진 거래', P(mean(r.filter((x) => x <= 0))), '하위10%', P(pct(r, 0.1)), '큰10뺌', P(mean(top)),
      '| 보유', Math.round(mean(dy)) + '일', '100일당', P(r.reduce((a, b) => a + b, 0) / dy.reduce((a, b) => a + b, 0) * 100), '| 최고 대비 반납', P(mean(rs.map((x) => (1 + x.ret) / (1 + x.peak) - 1))), '열림', rs.filter((x) => x.open).length);
  }
}
console.log('\n== 해마다(앱 손절선 기준) 평균 ==');
for (const y of ['2022', '2023', '2024', '2025', '2026']) console.log(y, RULES.map(([k, n]) => { const r = OUT['app' + k].filter((x) => x.yr === y).map((x) => x.ret); return n.replace('+ ', '') + ' ' + P(mean(r)); }).join(' · '), '(n=' + OUT.app.filter((x) => x.yr === y).length + ')');
fs.writeFileSync((fs.mkdirSync(ROOT + '/backtest/out', { recursive: true }), ROOT + '/backtest/out/ma50_out.json'), JSON.stringify({ EV, OUT }));

// 사는 때 해마다
console.log('\n== 사는 때 해마다(60일·−10% 평균 / 50선−3% 손절 평균 R) ==');
for (const y of ['2023', '2024', '2025', '2026']) console.log(y, [['아무 날', EV.ANY], ['돌파', EV.BO], ['0-5% 첫날', EV.P50], ['닿고 위 마감', EV.P50T]].map(([n, ev]) => { const e = ev.filter((x) => x.yr === y), tr = e.map((x) => x.tr).filter((x) => x != null), rr = e.map((x) => x.R).filter((x) => x);
  return n + ' ' + P(mean(tr)) + ' / ' + (mean(rr.map((x) => x.r)) || 0).toFixed(2) + 'R (n=' + e.length + ')'; }).join(' · '));

// 자리 10개 포트폴리오: 진입 = 3층 후보(같은 날이면 RS 높은 순), 한 자리 = 그때 자산의 10%, 비용 왕복 0.5%, 현금 이자 없음
function port(key) {
  const trades = EN.map((e, k) => ({ e, x: OUT[key][k] })).sort((a, b) => a.e.day.localeCompare(b.e.day) || b.e.rs - a.e.rs);
  let cash = 1, held = [], eq = [], peak = 1, mdd = 0, inv = 0, nT = 0, ti = 0;
  const px = (t, day) => { const i = idx[t][day]; return i == null ? null : D[t][i].c; };
  for (let qi = NS; qi < Q.length; qi++) {
    const day = Q[qi].t;
    held = held.filter((h) => { const i = idx[h.t][day]; if (i != null) h.last = D[h.t][i].c; if (i != null && i >= h.j) { cash += h.sh * h.last * 0.9975; return false; } return true; });
    let val = cash + held.reduce((s, h) => s + h.sh * h.last, 0);
    while (ti < trades.length && trades[ti].e.day < day) ti++;
    while (ti < trades.length && trades[ti].e.day === day) {
      const { e, x } = trades[ti++];
      if (held.length >= 10 || held.some((h) => h.t === e.t)) continue;
      const amt = Math.min(cash, val / 10); if (amt <= 0) continue;
      const p = px(e.t, day); cash -= amt; held.push({ t: e.t, sh: amt * 0.9975 / p, last: p, j: x.j }); nT++;
    }
    val = cash + held.reduce((s, h) => s + h.sh * h.last, 0);
    eq.push(val); peak = Math.max(peak, val); mdd = Math.min(mdd, val / peak - 1); inv += 1 - cash / val;
  }
  const yrs = eq.length / 252, cagr = Math.pow(eq[eq.length - 1], 1 / yrs) - 1;
  return { cagr, mdd, inv: inv / eq.length, nT };
}
console.log('\n== 자리 10개 포트폴리오(' + Q[NS].t + '부터, 비용 왕복 0.5%) ==');
for (const [k, n] of [['fix', '−10% 고정만'], ['app', '앱 손절선만'], ['appm50', '앱 + 50일선 아래'], ['appm50v', '앱 + 50일선 아래 · 거래량'], ['appm50x2', '앱 + 50일선 아래 이틀'], ['appm50r2', '앱 + +2R 뒤 50일선 아래'], ['fixm50', '−10% + 50일선 아래']]) {
  const r = port(k); console.log(n.padEnd(22), '연', P(r.cagr), '최대 낙폭', P(r.mdd), '투자 비율', Math.round(r.inv * 100) + '%', '매매', r.nT + '번');
}
