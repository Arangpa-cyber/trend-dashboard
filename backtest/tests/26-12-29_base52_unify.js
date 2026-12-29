// 26-12-29: 베이스 규칙 하나로 통일(52주 신고가 종가 · 15거래일 · 종가 -35% · 재돌파 15거래일) 대 지금 단순 박스(200일선 위 전고점 15거래일)
// 검증 질문:
//   1) 사는 조건(2단계 · RS 80+ · 주도 산업 · 시장) · 처음 손절 · 파는 규칙(12-06) · 비용을 26-12-27 시험과 같게 두고 베이스 정의만 바꾸면 성적이 어떻게 달라지나
//   2) 최소 기간(12-40일) · 이탈 기준(-20%에서 없음까지) · 재돌파 간격(0-30일, 첫 시도만)을 바꿔도 결과가 고른가
//   3) world('new')(실제 구성 2007-2026)에서도 world('old')와 같은 방향인가. 앞 2007-2018 · 뒤 2019-2026 따로
// 실행: node backtest/tests/26-12-29_base52_unify.js   (backtest/data/ 가 없으면 old만 돌고, 현금 이자는 연 3%로 둠)
// scanBase52 는 화면(index.html)에 옮길 규칙 그대로. 새 규칙의 기준 구현으로 씀
const path = require('path'), fs = require('fs');
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { mean, med, P, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');
const HAS_NEW = fs.existsSync(path.join(Bd.DIR, 'stocks.json.gz'));
const WK52 = 252;

// ───── 새 규칙 ─────
// d: [{t,h,l,c,v}] · ma200: 200일선 배열 · i0: 세기 시작하는 날(일봉이 충분하면 251, 상장 1년 안이면 0)
// 돌려줌: bases[], cur(마지막 날 상태), seq[i](그날까지 센 박스 순번 n · old), signals[]
function scanBase52(d, ma200, { minDays = 15, maxDD = 0.35, cool = 15, firstOnly = false, brk = 0.05, i0 = WK52 - 1 } = {}) {
  const c = d.map((r) => r.c), N = d.length, bases = [], signals = [], seq = new Array(N).fill(null);
  const hiOf = (a, b) => { let m = -Infinity; for (let k = Math.max(0, a); k <= b; k++) if (c[k] > m) m = c[k]; return m; };
  let s = null, b = null, n = 0, seen = false;      // s: 형성 중 시작일 · b: 형성된 베이스 · n: 200일선을 넘은 뒤 확정된 돌파 수 · seen: 200일선 아래였던 적
  const close = (i, end) => { b.end = end; b.endI = i; bases.push(b); b = null; };
  for (let i = i0; i < N; i++) {
    const x = c[i];
    if (ma200[i] != null && !(x > ma200[i])) { n = 0; seen = true; }
    if (!b && s == null) { if (x >= hiOf(i - WK52 + 1, i)) s = i; }                       // 8 재시작 · 1 시작: 52주 신고가 종가
    else if (!b) {
      if (x > c[s]) s = i;                                                              // 2 형성 중: 넘으면 1일부터 다시
      else if (x < c[s] * (1 - maxDD)) s = null;                                        //   -35%를 깨면 흔적 없이 삭제
      else if (i - s >= minDays) {                                                      // 3 형성
        let lo = Infinity, loI = s; for (let k = s; k <= i; k++) if (c[k] < lo) { lo = c[k]; loI = k; }
        b = { s, H0: c[s], line: c[s], f: i, lo, loI, tries: [], now: null, lastTry: null }; s = null;
      }
    } else {
      if (x < b.lo) { b.lo = x; b.loI = i; }
      if (!b.now && i - b.s >= WK52) b.line = Math.min(b.line, hiOf(i - WK52, i - 1));    // 4 돌파선만 낮아짐(어제까지 52주 최고 종가), 이탈선 · 시작일 · 깊이는 최초 고점 그대로
      if (!b.now) {
        if (x > b.line) {                                                               // 5 돌파 시도
          const okCool = b.lastTry == null || i - b.lastTry >= cool, sig = x <= b.line * (1 + brk) && okCool && !(firstOnly && b.tries.length);
          const box = seen ? n + 1 : Math.max(2, n + 1), z = { i, line: b.line, sig, okCool, box, res: null, endI: null };
          b.tries.push(z); b.lastTry = i; b.now = z;                                      //   재돌파 간격은 신호가 안 난 시도까지 포함해 셈
          if (sig) signals.push({ i, from: b.s, top: b.line, box, len: i - b.s, dep: 1 - b.lo / b.H0, tryNo: b.tries.length });
          if (x > b.line * (1 + brk)) { z.res = 'ok'; z.endI = i; n++; close(i, 'break'); s = i; }   // 확정(+5% 초과) = 끝, 같은 날이 다음 베이스의 시작
        } else if (x < b.H0 * (1 - maxDD)) close(i, 'out');                              // 7 이탈
      } else if (x > b.now.line * (1 + brk)) { b.now.res = 'ok'; b.now.endI = i; n++; close(i, 'break'); s = i; }
      else if (x < b.now.line) { b.now.res = 'fail'; b.now.endI = i; b.now = null; }      // 6 돌파 실패: 같은 베이스 유지
    }
    seq[i] = { n: n + (b && b.now ? 1 : 0), old: !seen };
  }
  const cur = b ? { kind: 'base', b } : s != null ? { kind: 'forming', s, days: N - 1 - s } : { kind: 'none' };
  return { bases, cur, seq, signals };
}
module.exports = { scanBase52, WK52, build: (name, opt) => build(name, opt) };   // build: 26-12-29_base52_new_check.js 가 같은 신호 · 계좌를 다시 씀

// ───── 26-12-27 시험의 구조 손절선 · ATR 을 그대로 씀 ─────
const SRC = fs.readFileSync(path.join(__dirname, '26-12-27_box_unify_struct_stop.js'), 'utf8');
const cut = (a, b) => SRC.slice(SRC.indexOf(a), SRC.indexOf(b));
const calcAtr14 = new Function(cut('function calcAtr14', '// 새 통합 구조적') + ';return calcAtr14;')();
const structStopNew = new Function(cut('function structStopNew', 'function analyzeWorld') + ';return structStopNew;')();

const RATE = new Map();
if (HAS_NEW) {
  const MK0 = Bd.market(), irx = new Map(MK0.series['^IRX'].map((r) => [r[0], r[3]])), ks = [...irx.keys()].sort();
  let lr = 0, k = 0; for (const r of Bd.toD(MK0.series.QQQ)) { while (k < ks.length && ks[k] <= r.t) lr = irx.get(ks[k++]); RATE.set(r.t, lr); }
}
const rate = (day) => (RATE.size ? RATE.get(day) || 0 : 3);

// opt.lead false = 주도 산업 조건 뺌(산업이 없는 world('sp')용) · opt.rsMin = RS 문턱(기본 80) · opt.market false = 1층 판정으로 거르지 않음(신호에 mk · lead만 적음)
function build(name, { lead = true, rsMin = 80, market = true } = {}) {
  const W = world(name), S = state(W), A = W.A, M200 = {}, ATR = {};
  for (const t of W.TK) { M200[t] = A.smaArr(W.D[t].map((r) => r.c), 200); ATR[t] = calcAtr14(W.D[t]); }
  const gate = (t, i, box) => {
    const d = W.D[t], day = d[i].t, qi = W.qIdx[day];
    if (qi == null || qi < W.qi0 || qi > W.qi1 || !W.isMem(t, day)) return null;
    const mk = S.MK[qi], rs = S.RSd[qi][t]; if (rs == null || rs < rsMin) return null;
    const g = A.regimeOf(d.slice(Math.max(0, i + 1 - W.NS), i + 1)); if (!g) return null;
    if (!(g.r === 2 || (g.dist > 0 && g.s > 0))) return null;
    const grp = W.grpOf[t] || null, inLead = grp === A.SOLO_G || (grp != null && S.LEADd[qi].has(grp)); if (lead && !inLead) return null;
    return !market || mk === 'go' || mk === 'wait' || (mk === 'stop' && box === 1) ? { rs, mk, lead: inLead } : null;
  };
  const trade = (t, i, box, stop) => {
    const d = W.D[t], m = M200[t], en = d[i].c, s0 = Math.max(stop, en * 0.9), R = en - s0, first = box <= 1;
    let mx = en, x = d.length - 1, hit = false;
    for (let j = i + 1; j < d.length; j++) {
      const c = d[j].c; mx = Math.max(mx, c);
      const cs = first ? (mx >= en + 2 * R ? Math.max(s0, en) : s0) : Math.max(s0, mx * 0.8);
      if (c < cs) { x = j; hit = cs === s0; break; }
      if (m[j] != null && c < m[j]) { x = j; break; }
    }
    return { t, i, day: d[i].t, exitI: x, en, risk: R / en, first, hit, ret: d[x].c / en - 1 - 0.005 };
  };
  const add = (out, t, i, box, from, top, extra) => { const g = gate(t, i, box); if (g) out.push({ ...trade(t, i, box, structStopNew(A, W.D[t], from, i - 1, top, true).stop), ...g, box, ...extra }); };
  const oldBox = (minDays) => {
    const out = [];
    for (const t of W.TK) {
      const d = W.D[t], m = M200[t]; let below = 0, s = null;
      for (let i = 260; i < d.length; i++) {
        if (m[i] == null) continue; const c = d[i].c;
        if (!(c > m[i])) { s = null; below++; continue; }
        if (!s) { s = { H: d[i].h, hI: i, L: d[i].l, n: 0, old: below === 0 }; below = 0; continue; }
        if (i - s.hI >= minDays && c > s.H) { s.n++; if (c <= s.H * 1.05) add(out, t, i, s.old ? Math.max(2, s.n) : s.n, s.hI, s.H, { len: i - s.hI, dep: (s.H - s.L) / s.H }); s.H = d[i].h; s.hI = i; s.L = d[i].l; }
        else if (d[i].h >= s.H) { s.H = d[i].h; s.hI = i; s.L = d[i].l; } else s.L = Math.min(s.L, d[i].l);
      }
    }
    return out;
  };
  const newBase = (o) => { const out = []; for (const t of W.TK) if (W.D[t].length > WK52) for (const z of scanBase52(W.D[t], M200[t], o).signals) add(out, t, z.i, z.box, z.from, z.top, { len: z.len, dep: z.dep }); return out; };
  const port = (evs, slots, log) => {   // log: 배열을 주면 실제로 산 신호를 담음
    const by = new Map(); for (const e of evs) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); }
    let cash = 1, pos = [], eq = [];
    for (let qi = W.qi0; qi <= W.qi1; qi++) {
      const day = W.Q[qi].t; cash *= 1 + rate(day) / 100 / 252; const keep = [];
      for (const p of pos) { const i = W.idx[p.t][day]; if (i != null && i >= p.exitI) cash += p.amt * (W.D[p.t][p.exitI].c / p.en - 0.005); else keep.push(p); }
      pos = keep; let mv = 0; for (const p of pos) { const i = W.idx[p.t][day]; if (i != null) p.px = W.D[p.t][i].c; mv += p.amt * (p.px / p.en); }
      const e0 = cash + mv;
      for (const e of (by.get(day) || []).filter((e) => !pos.some((p) => p.t === e.t)).sort((a, b) => b.rs - a.rs)) {
        if (pos.length >= slots) break; const amt = Math.min(cash, (e0 / slots) * (e.mk === 'wait' && !e.first ? 0.5 : 1)); if (amt < e0 * 0.02) continue;
        cash -= amt; pos.push({ t: e.t, en: e.en, exitI: e.exitI, amt, px: e.en }); mv += amt; if (log) log.push(e);
      }
      eq.push([day, cash + mv]);
    }
    return eq;
  };
  return { W, S, M200, gate, add, oldBox, newBase, port };
}
function run(name) {
  const { W, oldBox, newBase, port } = build(name);
  const SL = [5, 6, 7, 8, 10, 12, 15], cm = (z) => `${P(z.cagr)}/${P(z.mdd)}`;
  const show = (nm, e) => {
    const r = e.map((x) => x.ret), top = [...r].sort((a, b) => b - a), Q = SL.map((k) => port(e, k)), M = Q.map(cagrMdd);
    let s = `${nm.padEnd(24)} n=${String(e.length).padStart(4)} 평균 ${P(mean(r))} 큰5뺌 ${P(mean(top.slice(5)))} 중앙 ${P(med(r))} 이김 ${Math.round((100 * r.filter((x) => x > 0).length) / r.length)}% 손절 ${Math.round((100 * e.filter((x) => x.hit).length) / e.length)}% | 5자리 ${cm(M[0])} 10자리 ${cm(M[4])} 5-15자리 평균 ${P(mean(M.map((z) => z.cagr)))}/${P(mean(M.map((z) => z.mdd)))}`;
    if (name === 'new') for (const [lb, f] of [['07-18', (q) => q[0] < '2019'], ['19-26', (q) => q[0] >= '2019']]) { const z = Q.map((q) => cagrMdd(q.filter(f))); s += ` | ${lb} 5자리 ${cm(z[0])} 평균 ${P(mean(z.map((y) => y.cagr)))}/${P(mean(z.map((y) => y.mdd)))}`; }
    console.log(s);
  };
  console.log(`\n==================== ${name} (${W.span()}) · 현금 이자 ${RATE.size ? '^IRX' : '연 3% 고정'} ====================`);
  show('지금 단순 박스', oldBox(15));
  show('★ 통일 규칙', newBase({}));
  console.log('-- 재돌파 간격'); for (const k of [0, 5, 10, 15, 20, 30]) show(`간격 ${k}일`, newBase({ cool: k })); show('베이스마다 첫 시도만', newBase({ firstOnly: true }));
  console.log('-- 최소 기간'); for (const k of [12, 13, 14, 15, 16, 17, 18, 20, 25, 30, 35, 40]) show(`${k}일`, newBase({ minDays: k }));
  console.log('-- 이탈 기준'); for (const k of [0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.99]) show(k > 0.9 ? '없음' : `-${Math.round(k * 100)}%`, newBase({ maxDD: k }));
  const U = newBase({ maxDD: 0.99, firstOnly: true });
  const grp = (nm, e) => { const r = e.map((x) => x.ret); if (r.length) console.log(`${nm.padEnd(12)} n=${String(r.length).padStart(4)} 평균 ${P(mean(r))} 큰3뺌 ${P(mean([...r].sort((a, b) => b - a).slice(3)))} 이김 ${Math.round((100 * r.filter((x) => x > 0).length) / r.length)}%`); };
  console.log('-- 깊이별(이탈 없음 · 첫 시도만)'); for (const [a, b] of [[0, 0.1], [0.1, 0.2], [0.2, 0.35], [0.35, 1]]) grp(`${a * 100}-${b * 100}%`, U.filter((e) => e.dep >= a && e.dep < b));
  const V = newBase({ firstOnly: true });
  console.log('-- 길이별(첫 시도만)'); for (const [a, b] of [[15, 20], [20, 35], [35, 9999]]) grp(`${a}-${b === 9999 ? '' : b - 1}일`, V.filter((e) => e.len >= a && e.len < b));
}
if (require.main === module) { if (HAS_NEW) run('new'); else console.log('backtest/data/ 없음 → world(new) 건너뜀 (python3 scripts/bt_fetch.py --fresh 로 받기)'); run('old'); }
