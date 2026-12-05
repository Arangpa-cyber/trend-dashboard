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

const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const P = (x) => (isNaN(x) ? '   -  ' : (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%');
// 50일선 위·아래에서 산 날의 다음 60일: 전체 · 2단계 · 3층 상태(주도 산업 · 2단계 · RS 80+ · 공격·대기)
const S = { all: { up: [], dn: [] }, st2: { up: [], dn: [] }, st2rs: { up: [], dn: [] }, lead: { up: [], dn: [] } };
for (let qi = NS; qi < Q.length; qi++) {
  const day = Q[qi].t, mk = mkCls[qi], RS = RSd[qi], LD = LEADd[qi];
  for (const t of TK) {
    const i = idx[t][day]; if (i == null || i < NS) continue;
    const d = D[t], m = M50[t][i]; if (!m) continue;
    const { cls } = info(t, i), r = cls.rg && cls.rg.r, rs = RS[t];
    const e = { yr: day.slice(0, 4), f60: fwd(d, i, 60), tr: sim60(d, i) }, k = d[i].c > m ? 'up' : 'dn';
    S.all[k].push(e);
    if (r === 2) S.st2[k].push(e);
    if (r === 2 && rs >= 80) S.st2rs[k].push(e);
    if (r === 2 && rs >= 80 && (mk === 'go' || mk === 'wait') && (grpOf[t] === A.SOLO_G || LD.has(grpOf[t]))) S.lead[k].push(e);
  }
}
const line = (ev) => { const tr = ev.map((x) => x.tr).filter((x) => x != null), g = ev.map((x) => x.f60).filter((x) => x != null);
  return 'n=' + String(ev.length).padStart(6) + ' 60일 매매 평균 ' + P(mean(tr)) + ' 중앙 ' + P(med(tr)) + ' 이김 ' + Math.round(tr.filter((x) => x > 0).length / tr.length * 100) + '% | QQQ 대비 60일 ' + P(mean(g)) + ' 중앙 ' + P(med(g)); };
for (const [k, n] of [['all', '모든 종목 · 모든 날'], ['st2', '2단계'], ['st2rs', '2단계 · RS 80+'], ['lead', '3층 상태(주도 산업까지)']]) {
  console.log('== ' + n + ' =='); console.log('  50일선 위  ', line(S[k].up)); console.log('  50일선 아래', line(S[k].dn));
  console.log('  해마다 QQQ 대비 60일 평균(위 − 아래):', ['2022', '2023', '2024', '2025', '2026'].map((y) => { const a = mean(S[k].up.filter((x) => x.yr === y).map((x) => x.f60).filter((x) => x != null)), b = mean(S[k].dn.filter((x) => x.yr === y).map((x) => x.f60).filter((x) => x != null)); return y + ' ' + P(a - b); }).join(' · '));
}
