// 21 EMA 시험: 3층 매수 후보와 같은 상태(2단계 · RS 80+ · 주도 산업(단독 면제) · 시장 공격·대기 · 돌파 뒤 60거래일 안)에서
// ① 21 EMA 눌림에 산 날이 그 상태의 아무 날보다 나은가 ② 21 EMA에서 멀리 뜬 날이 나쁜가 ③ 21 EMA 아래인 날이 나쁜가
const fs = require('fs'), zlib = require('zlib');
const ROOT = require('path').join(__dirname, '..', '..');
const A = require(ROOT + '/backtest/app.js')(ROOT + '/index.html');
const J = JSON.parse(zlib.gunzipSync(fs.readFileSync(ROOT + '/backtest/prices.json.gz')));
const toD = (rows) => rows.map((r) => ({ t: r[0], h: r[1], l: r[2], c: r[3], v: r[4] }));
const D = {}; for (const t of Object.keys(J.series)) D[t] = toD(J.series[t]);
const Q = D.QQQ, NS = 470, NM = A.DAYS_MARKET, HOLD = 60;
const G = A.UNIVERSE.map(([g, it]) => ({ g, ts: it.map(([t]) => t).filter((t) => D[t]) }));
const grpOf = {}; G.forEach(({ g, ts }) => ts.forEach((t) => (grpOf[t] = g)));
const TK = Object.keys(grpOf);
const GS = G.filter((x) => x.g !== A.SOLO_G);
const idx = {}; for (const t of TK) { idx[t] = {}; D[t].forEach((r, i) => (idx[t][r.t] = i)); }
const qIdx = {}; Q.forEach((r, i) => (qIdx[r.t] = i));
// emaArr는 이 시험 뒤(커밋 a75f08d) index.html에서 지워져 여기에 그대로 옮겨 둠
function emaArr(vals, n) {
  const out = new Array(vals.length).fill(null), k = 2 / (n + 1);
  if (vals.length < n) return out;
  let e = 0; for (let i = 0; i < n; i++) e += vals[i]; e /= n; out[n - 1] = e;
  for (let i = n; i < vals.length; i++) { e = vals[i] * k + e * (1 - k); out[i] = e; }
  return out;
}
const E21 = {}, M50 = {}; for (const t of TK) { const cl = D[t].map((r) => r.c); E21[t] = emaArr(cl, 21); M50[t] = A.smaArr(cl, 50); }

// 날마다 RS
const RSd = Q.map((q) => { const sc = {}; for (const t of TK) { const i = idx[t][q.t]; if (i == null) continue; sc[t] = A.rsScore(D[t], D[t].length - 1 - i); } return A.ratings(sc); });
// 날마다 주도 산업(앱 computeLead와 같은 규칙: 주도주 비율 순위, 같으면 평균 RS · 10일 평균 · 5위 진입 7위 밖 이탈)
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

function fwd(d, i, h) { if (i + h >= d.length) return null; const a = qIdx[d[i].t], b = qIdx[d[i + h].t]; if (a == null || b == null) return null; return d[i + h].c / d[i].c - 1 - (Q[b].c / Q[a].c - 1); }
function sim(d, i0) { const en = d[i0].c; for (let j = i0 + 1; j < d.length && j <= i0 + HOLD; j++) if (d[j].c < en * 0.9) return d[j].c / en - 1; if (i0 + HOLD >= d.length) return null; return d[i0 + HOLD].c / en - 1; }

const EV = { BO: [], ANY: [], P50: [], P21: [], P21T: [] };
const prev = {}, bo = {}, ext = {}, p50done = {};
const start = qIdx[Object.keys(qIdx).find((k) => qIdx[k] >= NS)] ;
for (let qi = NS; qi < Q.length; qi++) {
  const day = Q[qi].t, mk = A.analyzeMarket(Q.slice(Math.max(0, qi + 1 - NM), qi + 1)).cls, RS = RSd[qi], LD = LEADd[qi];
  for (const t of TK) {
    const i = idx[t][day]; if (i == null || i < NS) continue;
    const d = D[t], dd = d.slice(i + 1 - NS, i + 1), rg = A.regimeOf(dd), cls = A.classify(dd, RS[t]);
    const p = prev[t]; prev[t] = { cls, i, r: rg && rg.r };
    const c = d[i].c, e = E21[t][i], m50 = M50[t][i];
    // 돌파일: 어제 2단계 · 어제 베이스 상단을 오늘 종가가 넘음
    let isBO = false;
    if (p && p.i === i - 1 && p.r === 2 && p.cls.box) { const top = p.cls.box.top; if (d[i - 1].c <= top && c > top) { isBO = true; bo[t] = { i, top }; ext[t] = false; p50done[t] = false; } }
    const r = rg && rg.r, rs = RS[t];
    const lead = grpOf[t] === A.SOLO_G || LD.has(grpOf[t]);
    const inS = r === 2 && rs != null && rs >= 80 && lead && (mk === 'go' || mk === 'wait') && bo[t] && i - bo[t].i <= 60 && cls.pos !== 'out';
    if (e != null && c >= e * 1.05 && bo[t]) ext[t] = true;   // 21 EMA 위 5% 이상 뜬 적 있음(눌림의 앞 조건)
    if (!inS) continue;
    const d21 = c / e - 1, d50 = m50 ? c / m50 - 1 : null;
    const flagged = (cls.pos === 'break' && !cls.chase) || (cls.pos === 'form' && cls.near) || (d50 != null && d50 >= 0 && d50 <= 0.05);   // 앱이 이미 매수 후보로 보이는 날
    const ev = { t, day, yr: day.slice(0, 4), d21, f20: fwd(d, i, 20), f60: fwd(d, i, 60), tr: sim(d, i), mk, flagged };
    if (isBO) { if (c <= bo[t].top * 1.05) EV.BO.push(ev); continue; }
    EV.ANY.push(ev);
    if (!p50done[t] && d50 != null && d50 >= 0 && d50 <= 0.05 && !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near)) { p50done[t] = true; EV.P50.push(ev); }
    if (ext[t] && d21 >= 0 && d21 <= 0.02) { EV.P21.push(ev); }
    if (ext[t] && d[i].l <= e && c >= e) { EV.P21T.push(ev); }
    if (ext[t] && d21 <= 0.02) ext[t] = false;   // 한 번 눌리면 다시 5% 뜰 때까지 새 눌림 안 셈
  }
}
fs.writeFileSync((fs.mkdirSync(ROOT + '/backtest/out', { recursive: true }), ROOT + '/backtest/out/ema21_ev.json'), JSON.stringify(EV));
const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const P = (x) => (isNaN(x) ? '   -  ' : (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%');
function row(n, ev) {
  const tr = ev.map((e) => e.tr).filter((x) => x != null), g = ev.map((e) => e.f60).filter((x) => x != null), f = ev.map((e) => e.f20).filter((x) => x != null);
  const trim = [...tr].sort((a, b) => b - a).slice(10);
  console.log(n.padEnd(30), 'n=' + String(ev.length).padStart(5), '| 매매 평균', P(mean(tr)), '중앙', P(med(tr)), '이김', (tr.length ? Math.round(tr.filter((x) => x > 0).length / tr.length * 100) : '-') + '%', '큰10뺌', P(mean(trim)), '| QQQ대비 20일', P(mean(f)), '60일', P(mean(g)), '중앙', P(med(g)));
}
console.log('기간', Q[NS].t, '-', Q[Q.length - 1].t);
console.log('== ① 사는 날: 같은 상태(주도 산업 · 2단계 · RS 80+ · 공격·대기 · 돌파 뒤 60일 안) ==');
row('돌파일(매수 범위)', EV.BO); row('아무 날(기준)', EV.ANY); row('50일선 눌림(첫날)', EV.P50);
row('21 EMA 눌림(위 0-2%)', EV.P21); row('21 EMA 닿고 위 마감', EV.P21T);
row('21 EMA 눌림 · 앱 후보 아닌 날', EV.P21.filter((e) => !e.flagged)); row('아무 날 · 앱 후보 아닌 날', EV.ANY.filter((e) => !e.flagged));
console.log('\n== ② 21 EMA에서 얼마나 떠 있나(아무 날) ==');
[[-1, 0, '21 EMA 아래'], [0, 0.02, '위 0-2%'], [0.02, 0.05, '위 2-5%'], [0.05, 0.10, '위 5-10%'], [0.10, 9, '위 10% 넘게']].forEach(([a, b, n]) => row(n, EV.ANY.filter((e) => e.d21 >= a && e.d21 < b)));
console.log('\n== 해마다: 21 EMA 눌림 대 아무 날 ==');
for (const y of ['2021', '2022', '2023', '2024', '2025', '2026']) { row(y + ' 21 EMA 눌림', EV.P21.filter((e) => e.yr === y)); row(y + ' 아무 날', EV.ANY.filter((e) => e.yr === y)); row(y + ' 21 EMA 아래', EV.ANY.filter((e) => e.yr === y && e.d21 < 0)); }
