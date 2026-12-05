// 시험 세계: 어떤 데이터로 · 날마다 어떤 종목을 보나
//   world('old')  backtest/prices.json.gz = 지금 100종목, 2020-02부터 2026-11-13까지(12월 이전 시험 재현용, 생존 종목만)
//   world('new')  backtest/data/ = 그날 실제 나스닥100 구성(2007-02부터), 2004년부터 일봉
//   옵션: { from: 'yyyy-mm-dd', to: 'yyyy-mm-dd', NS: 그날까지 볼 일봉 수(기본 470, 예전 시험과 같음) }
// 산업(grpOf)은 지금 UNIVERSE 종목만 있음. 옛 종목은 null → 주도 산업 조건을 쓰는 시험은 world.grpKnown(t)로 확인
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const B = require('./data.js');
const ROOT = path.join(__dirname, '..', '..');
let APP = null;
const app = () => APP || (APP = require('../app.js')(path.join(ROOT, 'index.html')));

function world(name = 'old', opt = {}) {
  const A = app(), NS = opt.NS || 470, NM = A.DAYS_MARKET;
  const D = {};
  let Q, isMem, TK, src;
  const grpOf = {};
  if (name === 'old') {
    const J = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'backtest', 'prices.json.gz'))));
    for (const t of Object.keys(J.series)) D[t] = B.toD(J.series[t]);
    Q = D.QQQ;
    A.UNIVERSE.forEach(([g, it]) => it.forEach(([t]) => { if (D[t]) grpOf[t] = g; }));
    TK = Object.keys(grpOf);
    isMem = () => true;
    src = 'backtest/prices.json.gz';
  } else if (name === 'new') {
    const S = B.stocks().series, M = B.members();
    for (const t of Object.keys(S)) D[t] = B.toD(S[t]);
    Q = B.toD(B.market().series.QQQ);
    A.UNIVERSE.forEach(([g, it]) => it.forEach(([t]) => { if (D[t]) grpOf[t] = g; }));
    TK = Object.keys(M.periods).filter((t) => D[t] && !M.dual[t]);
    isMem = B.isMember;
    src = 'backtest/data/ (스냅샷 ' + B.stocks().snapshot + ')';
  } else throw new Error('world: old 또는 new');

  const qIdx = {}; Q.forEach((r, i) => (qIdx[r.t] = i));
  const idx = {}; for (const t of TK) { idx[t] = {}; D[t].forEach((r, i) => (idx[t][r.t] = i)); }
  const GS = []; A.UNIVERSE.forEach(([g, it]) => { if (g !== A.SOLO_G) GS.push({ g, ts: it.map(([t]) => t).filter((t) => grpOf[t]) }); });
  // 시험 기간: old는 예전 시험과 같게 Q[NS]부터, new는 구성 기록 시작(2007-02-01)부터
  const first = opt.from || (name === 'old' ? Q[NS].t : B.members().from);
  let qi0 = Q.findIndex((r) => r.t >= first); if (qi0 < 0) qi0 = Q.length;
  let qi1 = Q.length - 1; if (opt.to) while (qi1 > 0 && Q[qi1].t > opt.to) qi1--;
  return {
    name, src, A, D, Q, qIdx, idx, TK, grpOf, GS, NS, NM, qi0, qi1, isMem,
    grpKnown: (t) => grpOf[t] != null,
    span: () => Q[qi0].t + ' - ' + Q[qi1].t,
  };
}

module.exports = { world, app };
