// 사는 자리: 50일선 눌림 대 200일선 이격도 눌림(26-12-06, 사용자 생각 '50일선 눌림보다 200일선과의 이격도로 사는 자리를 찾는 게 낫겠다')
// 같은 상태: 단순 박스 돌파(26-12-06 계좌 시험과 같은 박스) 뒤 60거래일 안 · 200일선 위(박스가 살아 있음) · 그날 RS 80+ ·
//   주도 산업(단독 면제) · 1층 공격·대기 · 그날 나스닥100 구성 종목 · 돌파한 날 아님
// 눌림(돌파 하나에 종류마다 한 번):
//   그 평균선에서 b% 넘게 떴다가(돌파한 날부터) 처음으로 평균선 위 a-b% 안에 들어왔고, 돌파 뒤 최고 종가에서 5% 넘게 밀린 날
//   (5%는 스윙 기준 SWING_PCT와 같음. 없으면 돌파 바로 다음 날의 작은 흔들림도 '눌림'이 됨)
//   50일선 0-5%(지금 화면의 50일선 눌림과 같은 폭) · 200일선 0-5 · 5-10 · 10-15 · 15-20 · 20-30 · 30-40% · 200일선 b% 안(0-10 · 0-15 · 0-20)
// 견줄 것: 돌파(계좌 시험의 사는 후보 그대로, 방어 때 첫 박스 포함) · 같은 상태 아무 날(5거래일마다 하나)
// 파는 것: 12-06 규칙(그날 박스 순번으로: 첫 박스 = 200일선 · 처음 손절 · +2R 본전, 둘째부터 = 처음 손절 · 산 뒤 최고 종가 −20% · 200일선)
//   처음 손절 = max(앱 구조 손절선, 산 값 −10%)
// 보는 것: 건당(파는 규칙대로 끝까지 · 60일 고정(−10% 손절) · 60일 QQQ 대비) · 첫 파는 선까지 거리와 R · 시기별 · 해마다 아무 날보다 나은 해
//          계좌(26-12-06_slots5_swap_tax.js의 sim: 자리 5 · 빈 자리 현금 · 0.25% · 세금 1억 · 대기 절반(첫 박스 돌파는 평소)):
//          돌파만 대 돌파 + 눌림 한 종류
//          곁: 돌파 날 200일선 이격도별 건당(이격도를 '거르는 조건'으로 쓰면)
// 판단: new(2007-2026, 앞 2007-2018 · 뒤 2019-2026) · old(지금 100종목 2021-12부터)는 방향만
// node backtest/tests/26-12-06_entry_ma200_gap.js [돌파 뒤 며칠 안, 기본 60]   (1분 안팎)
// R 평균은 첫 선이 아주 가까운 건(거리 1% 안)에서 튀어 안 씀, R 중앙과 +50% 넘은 큰 승자 비율을 봄
const { world } = require('../lib/world.js');
const { fixed, vsQ } = require('../lib/sim.js');
const { P, mean, med } = require('../lib/stats.js');
const { run, sim } = require('./26-12-06_slots5_swap_tax.js');

const WIN = +(process.argv[2] || 60), DEPTH = 0.05;   // node ... 250 = 돌파 뒤 250거래일 안까지(민감도)
const BANDS = [
  ['50일선 0-5%', 50, 0, 0.05],
  ['200일선 0-5%', 200, 0, 0.05], ['200일선 5-10%', 200, 0.05, 0.10], ['200일선 10-15%', 200, 0.10, 0.15], ['200일선 15-20%', 200, 0.15, 0.20],
  ['200일선 20-30%', 200, 0.20, 0.30], ['200일선 30-40%', 200, 0.30, 0.40],
  ['200일선 10% 안', 200, 0, 0.10], ['200일선 15% 안', 200, 0, 0.15], ['200일선 20% 안', 200, 0, 0.20],
];

// 파는 날(12-06 규칙) · 첫 파는 선 거리
function exitOf(W, S, m200, e) {
  const d = W.D[e.t], en = d[e.i].c;
  let s0 = en * 0.9; const hs0 = S.info(e.t, e.i).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
  const R = en - s0;
  const walk = (hit) => { let mx = en; for (let j = e.i + 1; j < d.length; j++) { const c = d[j].c; mx = Math.max(mx, c); if ((m200[j] != null && c < m200[j]) || hit(c, mx)) return j; } return d.length - 1; };
  e.j = e.n === 1 ? walk((c, mx) => c < (mx >= en + 2 * R ? Math.max(s0, en) : s0)) : walk((c, mx) => c < s0 || c <= mx * 0.8);
  e.ret = d[e.j].c / en - 1; e.hold = e.j - e.i;
  e.risk = 1 - Math.max(s0, m200[e.i]) / en; e.R = e.ret / e.risk;
  e.f60 = fixed(d, e.i); e.g60 = vsQ(W, d, e.i, 60);
  e.yr = e.day.slice(0, 4);
}

function build(W, R) {
  const { S } = R, A = W.A, d0 = W.Q[W.qi0].t, d1 = W.Q[W.qi1].t, PB = BANDS.map(() => []), ANY = [], M200 = {};
  for (const t of W.TK) {
    const d = W.D[t], cl = d.map((r) => r.c), m200 = A.smaArr(cl, 200), m50 = A.smaArr(cl, 50); M200[t] = m200;
    let below = 0, seg = null;
    for (let i = 1; i < d.length; i++) {
      if (m200[i] == null) continue;
      const c = cl[i];
      if (!(c > m200[i])) { seg = null; below++; continue; }
      if (!seg) { if (below === 0) continue; seg = { H: d[i].h, hI: i, n: 0, bI: null }; below = 0; continue; }
      let isBO = false;
      if (i - seg.hI >= 15 && c > seg.H) { seg.n++; isBO = true; seg.bI = i; seg.mxC = c; seg.arm = BANDS.map(() => false); seg.done = BANDS.map(() => false); seg.H = d[i].h; seg.hI = i; }
      else if (d[i].h >= seg.H) { seg.H = d[i].h; seg.hI = i; }
      if (seg.bI == null || i - seg.bI > WIN) continue;
      seg.mxC = Math.max(seg.mxC, c);
      const day = d[i].t, gap = { 50: m50[i] ? c / m50[i] - 1 : null, 200: c / m200[i] - 1 }, depth = 1 - c / seg.mxC;
      let ok = false, rs = null, mk = null;
      if (!isBO && day >= d0 && day <= d1 && W.qIdx[day] != null && W.isMem(t, day)) {
        const qi = W.qIdx[day], grp = W.grpOf[t] || null, lead = grp === A.SOLO_G || (grp != null && S.LEADd[qi].has(grp));
        rs = S.RSd[qi][t] ?? null; mk = S.MK[qi];
        ok = rs != null && rs >= 80 && lead && (mk === 'go' || mk === 'wait');
      }
      const base = { t, i, day, rs, mk, n: seg.n, since: i - seg.bI, depth, g50: gap[50], g200: gap[200] };
      BANDS.forEach(([, ma, lo, hi], k) => {
        const v = gap[ma]; if (v == null) return;
        if (v > hi) { seg.arm[k] = true; return; }
        if (ok && seg.arm[k] && !seg.done[k] && v > lo && depth > DEPTH) { seg.done[k] = true; PB[k].push({ ...base, k }); }
      });
      if (ok && (i - seg.bI) % 5 === 0) ANY.push(base);
    }
  }
  const BO = R.EV.map((e) => ({ ...e, since: 0, depth: 0, g200: W.D[e.t][e.i].c / M200[e.t][e.i] - 1, g50: null }));
  for (const e of [...BO, ...ANY, ...PB.flat()]) exitOf(W, S, M200[e.t], e);
  return { BO, ANY, PB };
}

const pc = (v) => (v == null || Number.isNaN(v) ? '-' : P(v));
const win = (a) => (a.length ? Math.round((100 * a.filter((v) => v > 0).length) / a.length) + '%' : '-');
const ok = (a) => a.filter((v) => v != null && Number.isFinite(v));
function row(nm, ev) {
  const r = ev.map((e) => e.ret), f = ok(ev.map((e) => e.f60)), g = ok(ev.map((e) => e.g60)), rk = ev.map((e) => e.risk), RR = ev.map((e) => e.R);
  return nm.padEnd(18) + `${String(ev.length).padStart(5)}  ` +
    `${pc(mean(r)).padStart(7)} ${pc(mean(r.slice().sort((a, b) => b - a).slice(5))).padStart(7)} ${pc(med(r)).padStart(7)} ${win(r).padStart(4)} ${String(Math.round(med(ev.map((e) => e.hold)) || 0)).padStart(5)}일 │ ` +
    `${pc(mean(f)).padStart(7)} ${pc(med(f)).padStart(7)} ${pc(mean(g)).padStart(7)} │ ` +
    `${pc(med(rk)).padStart(6)} ${(med(RR) || 0).toFixed(2).padStart(6)} ${(Math.round(100 * r.filter((v) => v > 0.5).length / (r.length || 1)) + '%').padStart(6)} │ ` +
    `${String(Math.round(med(ev.map((e) => e.since)) || 0)).padStart(4)}일 ${pc(med(ev.map((e) => e.depth))).padStart(6)} ${pc(med(ok(ev.map((e) => e.g50)))).padStart(6)} ${pc(med(ev.map((e) => e.g200))).padStart(6)} ${String(Math.round(100 * ev.filter((e) => e.n === 1).length / (ev.length || 1))).padStart(4)}%`;
}
const HEAD = ''.padEnd(18) + '   건  ──── 파는 규칙대로 끝까지 ────   │ ─ 60일(−10% 손절) · QQQ 대비 ─ │ ─ 첫 선 · R · 큰 승자 ─ │ 돌파 뒤 · 고점 대비 · 50일선 · 200일선 이격 · 첫 박스\n' +
  ''.padEnd(18) + '      평균 큰5건뺌    중앙 이김  보유  │    평균    중앙  QQQ 대비 │   거리  R중앙 +50%↑ │';

function table(title, X, from = null, to = null) {
  const sel = (ev) => ev.filter((e) => (!from || e.day >= from) && (!to || e.day <= to));
  console.log(`\n== ${title} ==`); console.log(HEAD);
  console.log(row('돌파', sel(X.BO))); console.log(row('같은 상태 아무 날', sel(X.ANY)));
  BANDS.forEach(([nm], k) => console.log(row(nm, sel(X.PB[k]))));
}

// 해마다: 종류의 파는 규칙 평균 − 같은 해 아무 날 평균, 3건 넘는 해만
function yearly(X, title) {
  const ys = [...new Set(X.ANY.map((e) => e.yr))].sort(), byY = (ev) => { const m = new Map(); for (const e of ev) { if (!m.has(e.yr)) m.set(e.yr, []); m.get(e.yr).push(e.ret); } return m; };
  const any = byY(X.ANY);
  console.log(`\n== ${title} · 해마다 '파는 규칙대로' 평균 − 같은 해 같은 상태 아무 날 평균 (3건 이상인 해, 나은 해/센 해) ==`);
  console.log('종류'.padEnd(18) + ys.map((y) => y.slice(2).padStart(7)).join('') + '   나은 해');
  for (const [nm, ev] of [['돌파', X.BO], ...BANDS.map(([nm], k) => [nm, X.PB[k]])]) {
    const m = byY(ev); let b = 0, n = 0;
    const cells = ys.map((y) => { const a = m.get(y); if (!a || a.length < 3 || !any.get(y)) return '·'.padStart(7); const df = mean(a) - mean(any.get(y)); n++; if (df > 0) b++; return ((df >= 0 ? '+' : '') + (df * 100).toFixed(0)).padStart(7); });
    console.log(nm.padEnd(18) + cells.join('') + `   ${b}/${n}`);
  }
}

// 계좌: 돌파만 대 돌파 + 눌림 한 종류
function account(R, X, PER, title) {
  const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
  const so = { fee: 0.0025, tax: true, idle: 'cash', halfWait: 'notFirst' };
  console.log(`\n== ${title} · 계좌(자리 5 · 빈 자리 현금 · 0.25% · 세금 1억 · 대기 절반, 첫 박스 돌파는 평소): 세후 연 수익·최대 낙폭 (수익÷낙폭) · 1년에 산 건수 ==`);
  console.log(''.padEnd(26) + PER.map(([n]) => n.padEnd(24)).join('') + '│ ' + PER.map(([n]) => ('RS 낮은 것 갈아탐 ' + n).padEnd(30)).join(''));
  const one = (nm, EV) => {
    const RR = { ...R, EV: EV.slice().sort((a, b) => a.day.localeCompare(b.day)) };
    const a = PER.map((p) => sim(RR, p, { ...so, swap: 'none' })), b = PER.map((p) => sim(RR, p, { ...so, swap: 'rsLow' }));
    console.log(nm.padEnd(26) + a.map(fm).join('') + '│ ' + b.map((s) => fm(s).trimEnd().padEnd(24) + `삼 ${s.buy.toFixed(0)}`.padEnd(6)).join(''));
  };
  one('돌파만', X.BO);
  BANDS.forEach(([nm], k) => one('돌파 + ' + nm, [...X.BO, ...X.PB[k]]));
}

const t0 = Date.now();
const Wn = world('new'), Rn = run(Wn), Xn = build(Wn, Rn);
console.log(`new 준비 ${((Date.now() - t0) / 1000).toFixed(0)}초 · 돌파 뒤 ${WIN}거래일 안 · 돌파 ${Xn.BO.length}건 · 아무 날 ${Xn.ANY.length}건`);
table('new 2007-2026 전체', Xn);
table('new 앞 2007-2018', Xn, null, '2018-12-31');
table('new 뒤 2019-2026', Xn, '2019-01-01', null);
yearly(Xn, 'new');
const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
account(Rn, Xn, PER, 'new');

// 곁: 돌파 날 200일선 이격도별(이격도를 거르는 조건으로 쓰면), 파는 규칙대로
{ console.log('\n== 곁: 돌파 날 200일선 이격도별 돌파(new) · 파는 규칙대로 평균 · 중앙 · 이김 · 건 (앞 2007-2018 / 뒤 2019-2026) ==');
  for (const [nm, lo, hi] of [['10% 안', 0, 0.1], ['10-20%', 0.1, 0.2], ['20-30%', 0.2, 0.3], ['30-50%', 0.3, 0.5], ['50% 넘음', 0.5, 9]]) {
    const ev = Xn.BO.filter((e) => e.g200 > lo && e.g200 <= hi), f = (xs) => { const r = xs.map((e) => e.ret); return `${pc(mean(r))} ${pc(med(r))} ${win(r)} ${xs.length}건`.padEnd(30); };
    console.log(nm.padEnd(10) + f(ev) + '│ ' + f(ev.filter((e) => e.day <= '2018-12-31')) + '│ ' + f(ev.filter((e) => e.day >= '2019-01-01')));
  } }

// old: 방향만
{ const t1 = Date.now(); const Wo = world('old'), Ro = run(Wo), Xo = build(Wo, Ro);
  console.log(`\nold 준비 ${((Date.now() - t1) / 1000).toFixed(0)}초`);
  table(`old 지금 100종목 ${Wo.span()}`, Xo); }
