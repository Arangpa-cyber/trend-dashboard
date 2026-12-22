// 시험 세계: 어떤 데이터로 · 날마다 어떤 종목을 보나
//   world('old')  backtest/prices.json.gz = 지금 100종목, 2020-02부터 2026-11-13까지(12월 이전 시험 재현용, 생존 종목만)
//   world('new')  backtest/data/ = 그날 실제 나스닥100 구성(2007-02부터), 2004년부터 일봉
//   옵션: { from: 'yyyy-mm-dd', to: 'yyyy-mm-dd', NS: 그날까지 볼 일봉 수(기본 470, 예전 시험과 같음) }
// 산업(grpOf): 지금 종목은 index.html UNIVERSE, new의 옛 종목(지금은 나스닥100 밖)은 backtest/groups_old.json
//   (사업 논리 + 시장 뺀 상관, tests/26-12-05_groups_old.js). groupsOld: false면 옛 종목 산업을 안 씀(예전처럼 null)
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const B = require('./data.js');
const ROOT = path.join(__dirname, '..', '..');
let APP = null, GOLD = null;
const groupsOld = () => GOLD || (GOLD = JSON.parse(fs.readFileSync(path.join(ROOT, 'backtest', 'groups_old.json'), 'utf8')));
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
    for (const [t, o] of Object.entries(groupsOld().groups)) if (D[t] && grpOf[t] == null) grpOf[t] = o.g;   // 나중에 나스닥100에서 빠진 종목도 이 파일에는 있음(26-12-21 정기 변경 5종목)
    TK = Object.keys(grpOf);
    isMem = () => true;
    src = 'backtest/prices.json.gz';
  } else if (name === 'new') {
    const S = B.stocks().series, M = B.members();
    for (const t of Object.keys(S)) D[t] = B.toD(S[t]);
    Q = B.toD(B.market().series.QQQ);
    A.UNIVERSE.forEach(([g, it]) => it.forEach(([t]) => { if (D[t]) grpOf[t] = g; }));
    if (opt.groupsOld !== false) for (const [t, o] of Object.entries(groupsOld().groups)) if (D[t] && grpOf[t] == null) grpOf[t] = o.g;
    TK = Object.keys(M.periods).filter((t) => D[t] && !M.dual[t]);
    isMem = B.isMember;
    src = 'backtest/data/ (스냅샷 ' + B.stocks().snapshot + ')';
  } else throw new Error('world: old 또는 new');

  const qIdx = {}; Q.forEach((r, i) => (qIdx[r.t] = i));
  const idx = {}; for (const t of TK) { idx[t] = {}; D[t].forEach((r, i) => (idx[t][r.t] = i)); }
  // 산업 순서 = UNIVERSE 순서(동률일 때 앞 산업이 이기지 않게 앱도 평균 RS로 가름), 종목 = 그 산업으로 정한 모든 종목
  const GS = []; A.UNIVERSE.forEach(([g]) => { if (g !== A.SOLO_G) GS.push({ g, ts: Object.keys(grpOf).filter((t) => grpOf[t] === g) }); });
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

module.exports = { world, app, groupsOld };
