// 박스 순번 · 200일선 이격도로 파는 규칙을 나누면(26-12-06, 사용자 제안) + 넷째 박스 이후는 어떤 경향일 때 사나
// 사용자 제안: 첫 박스 돌파로 산 것은 '200일선 · 처음 손절 · +2R 본전'까지 들고 감.
//            둘째·셋째 박스 돌파로 산 것 중 200일선 이격도가 크게 벌어져 있으면 '고점 대비 −X%'에 팖. 이격도 E와 X는 데이터로 찾기.
// 사는 때: 26-12-05_entry_timing.js의 박스(200일선을 넘은 날 또는 앞 돌파부터의 최고가 = 피벗, 15거래일 넘게 지나 종가가 넘으면 돌파,
//   200일선 아래로 내려가면 순번을 처음부터, 피벗 +5% 안) 중 RS 80+ · 주도 산업 · 1층 공격·대기.
//   12-06 사용자 결정 '시장 방어 때 첫 박스 돌파는 평소처럼 허용'을 넣은 것이 기본, 뺀 것도 함께 봄.
// 파는 규칙:
//   app   지금 앱 손절선(구조 손절선 따라 올림, 최대 250일)
//   x200b 200일선 아래 또는 처음 손절선(구조 손절선 또는 −10% 중 가까운 것), +2R 닿으면 본전
//   trX   200일선 아래 또는 산 뒤 최고 종가에서 −X%
//   cond(E, X)  첫 박스 = x200b, 둘째 이후 중 이격도 > E면 trX, 아니면 x200b (사용자 제안, 넷째 이후도 같게)
//   ext(E, X)   박스 순번 상관없이 이격도 > E면 trX (순번이 정말 필요한지 보려고)
// 조합 고르기: 2007-2018에서 가장 좋은 조합을 고르고 2019-2026에서 확인(INDEX 규칙)
// 넷째 이후 경향: 이격도 · 박스 깊이 · 박스 길이 · 200일선 넘은 뒤 지난 날 · 앞 60일 상승 · 거래량 · RS 90+ · 시장
// 5) (26-12-06 덧붙임) 고점 −X%에 처음 손절선(−10% 상한)을 함께 두면: tsX = 200일선 · 처음 손절 · 고점 −X%, tsbX = 거기에 +2R 본전.
//    넷째 박스 이후를 거르면(모두 뺌 · 이격 20% 넘으면 뺌) 포트폴리오가 어떻게 되나
// 7) (26-12-06 덧붙임) 빈 자리 QQQ를 실제로 굴리면: 남는 돈 = QQQ + 현금을 따로 들고, 종목을 사거나 팔 때와 1층 판정이 바뀔 때만 1층 비율로 맞춤
//    (6은 날마다 비율을 맞춘 근사). QQQ를 사고팔 때 수수료 0 · 0.1% · 0.25%(한쪽), 대기 때 종목을 절반 크기로 사면(원칙) 함께. 사려는 날 자리가 다 차 못 산 건수도.
// 6) (26-12-06 덧붙임) 빈 자리를 QQQ 1층 판정대로(대기 절반, 나머지 현금 이자) 채우면 파는 규칙 비교가 바뀌나(26-12-06_idle_assets.js와 같은 방식)
// node backtest/tests/26-12-06_exit_by_base.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { appExit, portfolio } = require('../lib/sim.js');
const { sum, mean, med, pct, P, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');

const MK0 = Bd.market(), irx = new Map(MK0.series['^IRX'].map((r) => [r[0], r[3]])), IRXD = [...irx.keys()].sort();
const RATE = new Map(); { let lr = 0, k = 0; for (const r of Bd.toD(MK0.series.QQQ)) { while (k < IRXD.length && IRXD[k] <= r.t) lr = irx.get(IRXD[k++]); RATE.set(r.t, lr); } }
const rate = (day) => RATE.get(day) || 0;
const XS = [0.10, 0.15, 0.20, 0.25, 0.30];

function run(W) {
  const S = state(W), A = W.A, d0 = W.Q[W.qi0].t, d1 = W.Q[W.qi1].t, EV = [], M200 = {};
  for (const t of W.TK) {
    const d = W.D[t], cl = d.map((r) => r.c), m200 = A.smaArr(cl, 200), v50 = A.smaArr(d.map((r) => r.v), 50); M200[t] = m200;
    let below = 0, seg = null;
    for (let i = 1; i < d.length; i++) {
      if (m200[i] == null) continue;
      const c = cl[i];
      if (!(c > m200[i])) { seg = null; below++; continue; }
      if (!seg) { if (below === 0) continue; seg = { H: d[i].h, hI: i, L: d[i].l, n: 0, i0: i }; below = 0; continue; }
      if (i - seg.hI >= 15 && c > seg.H) {
        seg.n++;
        const day = d[i].t;
        if (day >= d0 && day <= d1 && W.isMem(t, day) && c <= seg.H * 1.05) {
          const qi = W.qIdx[day], grp = W.grpOf[t] || null;
          EV.push({ t, i, day, yr: day.slice(0, 4), rs: S.RSd[qi][t] ?? null, mk: S.MK[qi], lead: grp === A.SOLO_G || (grp != null && S.LEADd[qi].has(grp)),
            n: seg.n, ext: c / m200[i] - 1, depth: 1 - seg.L / seg.H, len: i - seg.hI, age: i - seg.i0, run60: i >= 60 ? c / cl[i - 60] - 1 : null, vr: v50[i - 1] ? d[i].v / v50[i - 1] : null });
        }
        seg.H = d[i].h; seg.hI = i; seg.L = d[i].l;
      } else if (d[i].h >= seg.H) { seg.H = d[i].h; seg.hI = i; seg.L = d[i].l; } else seg.L = Math.min(seg.L, d[i].l);
    }
  }
  // 파는 규칙 미리 계산
  for (const e of EV) {
    const d = W.D[e.t], m200 = M200[e.t], en = d[e.i].c;
    let s0 = en * 0.9; const hs0 = S.info(e.t, e.i).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
    const R = en - s0, X = {};
    const walk = (hit) => { let mx = en; for (let j = e.i + 1; j < d.length; j++) { const c = d[j].c; mx = Math.max(mx, c); if ((m200[j] != null && c < m200[j]) || hit(c, mx)) return { ret: c / en - 1, j, days: j - e.i }; } const j = d.length - 1; return { ret: d[j].c / en - 1, j, days: j - e.i, open: 1 }; };
    X.x200b = walk((c, mx) => c < (mx >= en + 2 * R ? Math.max(s0, en) : s0));
    for (const x of XS) X['tr' + Math.round(x * 100)] = walk((c, mx) => c <= mx * (1 - x));
    for (const x of [0.15, 0.2, 0.25]) { X['ts' + Math.round(x * 100)] = walk((c, mx) => c < s0 || c <= mx * (1 - x)); X['tsb' + Math.round(x * 100)] = walk((c, mx) => c < (mx >= en + 2 * R ? Math.max(s0, en) : s0) || c <= mx * (1 - x)); }
    const a = appExit(W, S, e.t, e.i); X.app = { ret: a.ret, j: a.j, days: a.days };
    e.X = X;
  }
  return { W, EV };
}

const t0 = Date.now();
const RN = run(world('new')), RO = run(world('old'));
const base = (e) => e.rs != null && e.rs >= 80 && e.lead;
const MAIN = (R) => R.EV.filter((e) => base(e) && (e.mk === 'go' || e.mk === 'wait' || (e.mk === 'stop' && e.n === 1)));
const NOSTOP = (R) => R.EV.filter((e) => base(e) && (e.mk === 'go' || e.mk === 'wait'));
const pick = (e, rule) => {
  if (rule.k === 'one') return e.X[rule.x];
  if (rule.k === 'cond') return e.n >= 2 && e.ext > rule.E ? e.X['tr' + rule.X] : e.X.x200b;
  if (rule.k === 'cond3') return e.n >= 2 && e.n <= 3 && e.ext > rule.E ? e.X['tr' + rule.X] : e.n >= 4 ? e.X['tr' + rule.X] : e.X.x200b;
  if (rule.k === 'ext') return e.ext > rule.E ? e.X['tr' + rule.X] : e.X.x200b;
  if (rule.k === 'one2') return e.X[rule.x];
  if (rule.k === 'condK') return e.n >= 2 ? e.X[rule.x] : e.X.x200b;
};
const rn = (r) => (r.k === 'one' ? { app: '지금 앱 손절선', x200b: '200일선·처음 손절·본전' }[r.x] || `고점 −${r.x.slice(2)}% (모두)` : r.k === 'cond' ? `첫 박스 x200b · 둘째+ 이격 >${r.E * 100}%면 −${r.X}%` : r.k === 'cond3' ? `cond3 E${r.E * 100} X${r.X}` : `순번 무관 이격 >${r.E * 100}%면 −${r.X}%`);

// 1) 이격도 분포
{ const ev = MAIN(RN); console.log('\n== 이격도(돌파 날 종가 ÷ 200일선 − 1) 분포 · 실제 구성 2007-2026 · RS 80+ · 주도 산업 · 시장 공격·대기(방어 때 첫 박스 포함) ==');
  for (const [nm, f] of [['첫 박스', (e) => e.n === 1], ['둘째', (e) => e.n === 2], ['셋째', (e) => e.n === 3], ['넷째 이후', (e) => e.n >= 4]]) {
    const x = ev.filter(f).map((e) => e.ext); console.log(`${nm.padEnd(8)} ${String(x.length).padStart(4)}건 · 아래 25% ${P(pct(x, 0.25))} · 중앙 ${P(med(x))} · 위 25% ${P(pct(x, 0.75))} · 위 10% ${P(pct(x, 0.9))}`); } }

// 2) 한 건씩: 박스 순번 × 이격도 구간, 파는 규칙별
const BK = [['10% 안', (x) => x <= 0.10], ['10-20%', (x) => x > 0.10 && x <= 0.20], ['20-30%', (x) => x > 0.20 && x <= 0.30], ['30-50%', (x) => x > 0.30 && x <= 0.50], ['50% 넘음', (x) => x > 0.50]];
const c3 = (xs, k) => { const v = xs.map((e) => e.X[k].ret), s = sum(v); return `${P(s.mean).padStart(7)} ${P(s.med).padStart(7)}`; };
function perTrade(title, ev) {
  console.log(`\n== 한 건씩 · ${title} · 평균 중앙 ==`);
  console.log('묶음'.padEnd(22) + '   n | 200일선·처음손절·본전 |  고점 −15%       |  고점 −20%       |  지금 앱         | −15% − x200b 평균 · 중앙');
  for (const [gn, gf] of [['첫 박스', (e) => e.n === 1], ['둘째·셋째', (e) => e.n === 2 || e.n === 3], ['넷째 이후', (e) => e.n >= 4]]) {
    for (const [bn, bf] of [['전체', () => true], ...BK]) {
      const xs = ev.filter((e) => gf(e) && bf(e.ext)); if (xs.length < 5) { if (xs.length) console.log(`${(gn + ' · ' + bn).padEnd(22)} ${String(xs.length).padStart(4)}`); continue; }
      const dl = xs.map((e) => e.X.tr15.ret - e.X.x200b.ret);
      console.log(`${(gn + ' · ' + bn).padEnd(22)} ${String(xs.length).padStart(4)} | ${c3(xs, 'x200b')}       | ${c3(xs, 'tr15')} | ${c3(xs, 'tr20')} | ${c3(xs, 'app')} | ${P(mean(dl))} · ${P(med(dl))}`);
    }
  }
}
perTrade('실제 구성 2007-2026 · RS 80+ · 주도 산업 · 시장 공격·대기(방어 때 첫 박스 포함)', MAIN(RN));
perTrade('실제 구성 2007-2018', MAIN(RN).filter((e) => e.day < '2019'));
perTrade('실제 구성 2019-2026', MAIN(RN).filter((e) => e.day >= '2019'));
perTrade('지금 100종목 21-12부터(참고, 부풀려짐)', MAIN(RO));

// 3) 포트폴리오
function window(W, from, to) { let a = from ? W.Q.findIndex((r) => r.t >= from) : W.qi0, b = W.qi1; if (to) while (b > 0 && W.Q[b].t > to) b--; return { ...W, qi0: Math.max(a, W.qi0), qi1: b }; }
const PER = [['전체', null, null], ['07-18', null, '2018-12-31'], ['19-26', '2019-01-01', null]];
function pf(R, ev, rule, per) { const Wp = window(R.W, per[1], per[2]); const tr = ev.filter((e) => e.day >= Wp.Q[Wp.qi0].t && e.day <= Wp.Q[Wp.qi1].t).map((e) => ({ t: e.t, day: e.day, rs: e.rs || 0, j: pick(e, rule).j }));
  const p = portfolio(Wp, tr, { cashRate: rate }); return { ...cagrMdd(p.eq), inv: p.inv, eq: p.eq }; }
const yearly = (eq) => { const m = new Map(); let prev = eq[0][1]; for (const [d, v] of eq) { const y = d.slice(0, 4); if (!m.has(y)) m.set(y, { s: prev }); m.get(y).e = v; prev = v; } return new Map([...m].map(([y, o]) => [y, o.e / o.s - 1])); };
const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
const RULES = [{ k: 'one', x: 'app' }, { k: 'one', x: 'x200b' }, ...XS.map((x) => ({ k: 'one', x: 'tr' + Math.round(x * 100) }))];
for (const E of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) for (const X of [10, 15, 20, 25]) RULES.push({ k: 'cond', E, X });
for (const E of [0.2, 0.3, 0.4]) for (const X of [15, 20]) RULES.push({ k: 'ext', E, X });
for (const [setName, evf] of [['RS 80+ · 주도 산업 · 공격·대기 + 방어 때 첫 박스', MAIN], ['방어 때 첫 박스 뺌', NOSTOP]]) {
  const ev = evf(RN), rows = [];
  const baseY = yearly(pf(RN, ev, RULES[0], PER[0]).eq);
  for (const r of RULES) { const cells = PER.map((p) => pf(RN, ev, r, p)); const ys = yearly(cells[0].eq); rows.push({ r, cells, beat: [...ys.keys()].filter((y) => ys.get(y) > baseY.get(y)).length + '/' + ys.size }); }
  console.log(`\n== 자리 10개 · 실제 구성 · ${setName} (${ev.length}건) · 빈 자리 현금 이자 · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
  console.log(''.padEnd(34) + PER.map(([n]) => n.padEnd(24)).join('') + '투자 · 지금 앱보다 나은 해');
  for (const { r, cells, beat } of rows) console.log(rn(r).padEnd(34) + cells.map(fm).join('') + `${Math.round(cells[0].inv * 100)}% · ${beat}`);
  const ratio = (c) => c.cagr / -c.mdd, cand = rows.filter((x) => x.r.k !== 'one');
  const best = [...cand].sort((a, b) => ratio(b.cells[1]) - ratio(a.cells[1]))[0], bestRet = [...cand].sort((a, b) => b.cells[1].cagr - a.cells[1].cagr)[0];
  console.log(`-- 2007-2018 수익÷낙폭 1등: ${rn(best.r)} → 2019-2026 ${fm(best.cells[2])} (지금 앱 ${fm(rows[0].cells[2])}, x200b ${fm(rows[1].cells[2])})`);
  console.log(`-- 2007-2018 수익 1등: ${rn(bestRet.r)} → 2019-2026 ${fm(bestRet.cells[2])}`);
  const rk = cand.map((x) => ({ x, a: ratio(x.cells[1]), b: ratio(x.cells[2]) }));
  const corr = (() => { const a = rk.map((o) => o.a), b = rk.map((o) => o.b), ma = mean(a), mb = mean(b); let s = 0, sa = 0, sb = 0; a.forEach((v, i) => { s += (v - ma) * (b[i] - mb); sa += (v - ma) ** 2; sb += (b[i] - mb) ** 2; }); return s / Math.sqrt(sa * sb); })();
  console.log(`-- 조합들의 2007-2018 수익÷낙폭과 2019-2026 수익÷낙폭 상관 ${corr.toFixed(2)} (1에 가까우면 앞에서 좋은 조합이 뒤에서도 좋음)`);
}

// 4) 넷째 박스 이후: 어떤 경향일 때 나았나 (RS 80+ · 시장 공격·대기, 주도 산업 안팎 함께)
{ const ev = RN.EV.filter((e) => e.rs != null && e.rs >= 80 && (e.mk === 'go' || e.mk === 'wait'));
  const late = ev.filter((e) => e.n >= 4), early = ev.filter((e) => e.n <= 3);
  console.log(`\n== 넷째 박스 이후(RS 80+ · 공격·대기, 실제 구성) ${late.length}건 대 첫째-셋째 ${early.length}건 · 평균 중앙 · 이김 ==`);
  console.log('나눔'.padEnd(30) + '   n | 200일선·처음손절·본전 이김 | 고점 −15%  이김 | 지금 앱 이김 | +50% 승자');
  const row = (nm, xs) => { if (xs.length < 5) { console.log(`${nm.padEnd(30)} ${String(xs.length).padStart(4)}`); return; } const w = (k) => Math.round(xs.filter((e) => e.X[k].ret > 0).length / xs.length * 100); const b = Math.round(xs.filter((e) => e.X.x200b.ret >= 0.5).length / xs.length * 100);
    console.log(`${nm.padEnd(30)} ${String(xs.length).padStart(4)} | ${c3(xs, 'x200b')} ${w('x200b')}% | ${c3(xs, 'tr15')} ${w('tr15')}% | ${c3(xs, 'app')} ${w('app')}% | ${b}%`); };
  row('첫째-셋째 전체', early); row('넷째 이후 전체', late);
  const splits = [
    ['주도 산업 안', (e) => e.lead], ['주도 산업 밖', (e) => !e.lead],
    ['이격 20% 안', (e) => e.ext <= 0.2], ['이격 20-40%', (e) => e.ext > 0.2 && e.ext <= 0.4], ['이격 40% 넘음', (e) => e.ext > 0.4],
    ['박스 깊이 10% 안', (e) => e.depth <= 0.10], ['박스 깊이 10-20%', (e) => e.depth > 0.10 && e.depth <= 0.20], ['박스 깊이 20% 넘음', (e) => e.depth > 0.20],
    ['박스 길이 15-25일', (e) => e.len <= 25], ['박스 길이 26-50일', (e) => e.len > 25 && e.len <= 50], ['박스 길이 50일 넘음', (e) => e.len > 50],
    ['200일선 넘은 뒤 1년 안', (e) => e.age <= 252], ['1-2년', (e) => e.age > 252 && e.age <= 504], ['2년 넘음', (e) => e.age > 504],
    ['앞 60일 +20% 안', (e) => e.run60 != null && e.run60 <= 0.2], ['앞 60일 +20% 넘음', (e) => e.run60 != null && e.run60 > 0.2],
    ['거래량 1.4배 이상', (e) => e.vr >= 1.4], ['거래량 1.4배 아래', (e) => e.vr < 1.4],
    ['RS 90+', (e) => e.rs >= 90], ['RS 80-89', (e) => e.rs < 90],
    ['시장 공격', (e) => e.mk === 'go'], ['시장 대기', (e) => e.mk === 'wait'],
    ['2007-2018', (e) => e.day < '2019'], ['2019-2026', (e) => e.day >= '2019'],
  ];
  for (const [nm, f] of splits) { row('넷째+ · ' + nm, late.filter(f)); row('  (첫째-셋째 · ' + nm + ')', early.filter(f)); }
  const hits = (a, b, k) => { const ys = [...new Set(a.map((e) => e.yr))].sort(); let w = 0, n = 0; for (const y of ys) { const x = a.filter((e) => e.yr === y).map((e) => e.X[k].ret), z = b.filter((e) => e.yr === y).map((e) => e.X[k].ret); if (x.length < 3 || z.length < 3) continue; n++; if (mean(x) > mean(z)) w++; } return `${w}/${n}`; };
  console.log(`넷째+ − 첫째-셋째 맞은 해(3건 넘는 해): x200b ${hits(late, early, 'x200b')} · −15% ${hits(late, early, 'tr15')} · 앱 ${hits(late, early, 'app')}`);
  const deep = late.filter((e) => e.depth > 0.2), shallow = late.filter((e) => e.depth <= 0.2);
  console.log(`넷째+ 깊은 박스(20% 넘음) − 얕은 박스 맞은 해: x200b ${hits(deep, shallow, 'x200b')} · −15% ${hits(deep, shallow, 'tr15')}`);
  const lo = late.filter((e) => e.ext <= 0.2), hi = late.filter((e) => e.ext > 0.2);
  console.log(`넷째+ 이격 20% 안 − 넘음 맞은 해: x200b ${hits(lo, hi, 'x200b')} · −15% ${hits(lo, hi, 'tr15')}`);
  const lateO = RO.EV.filter((e) => e.rs != null && e.rs >= 80 && (e.mk === 'go' || e.mk === 'wait') && e.n >= 4);
  console.log('-- 지금 100종목(참고)'); row('넷째+ 전체', lateO); for (const [nm, f] of splits.slice(2, 8)) row('넷째+ · ' + nm, lateO.filter(f));
}
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);

// 5) 처음 손절선을 지키는 고점 −X% · 넷째 박스 거르기
{ const RU = [['200일선·처음 손절·본전 (모두)', { k: 'one', x: 'x200b' }], ['고점 −20% (모두, 처음 손절 없음)', { k: 'one', x: 'tr20' }],
    ['처음 손절 + 고점 −20% (모두)', { k: 'one2', x: 'ts20' }], ['처음 손절 + 본전 + 고점 −20% (모두)', { k: 'one2', x: 'tsb20' }],
    ['첫 박스 x200b · 둘째+ 고점 −20%', { k: 'cond', E: 0, X: 20 }], ['첫 박스 x200b · 둘째+ 처음 손절 + 고점 −15%', { k: 'condK', x: 'ts15' }],
    ['첫 박스 x200b · 둘째+ 처음 손절 + 고점 −20%', { k: 'condK', x: 'ts20' }], ['첫 박스 x200b · 둘째+ 처음 손절 + 고점 −25%', { k: 'condK', x: 'ts25' }],
    ['첫 박스 x200b · 둘째+ 처음 손절 + 본전 + 고점 −20%', { k: 'condK', x: 'tsb20' }]];
  const FL = [['넷째 박스도 삼', () => true], ['넷째부터 이격 20% 넘으면 안 삼', (e) => !(e.n >= 4 && e.ext > 0.2)], ['넷째부터 안 삼', (e) => e.n <= 3]];
  for (const [setName, evf] of [['공격·대기 + 방어 때 첫 박스', MAIN], ['방어 때 첫 박스 뺌', NOSTOP]]) for (const [fn, ff] of FL) {
    const ev = evf(RN).filter(ff);
    console.log(`\n== 5) 자리 10개 · ${setName} · ${fn} (${ev.length}건) · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
    console.log(''.padEnd(44) + PER.map(([n]) => n.padEnd(24)).join('') + '투자');
    for (const [nm, r] of RU) { const cells = PER.map((p) => pf(RN, ev, r, p)); console.log(nm.padEnd(44) + cells.map(fm).join('') + `${Math.round(cells[0].inv * 100)}%`); }
  }
  // 한 건씩: 처음 손절을 두면 진 거래가 얼마나 작아지나
  const ev = MAIN(RN);
  for (const [gn, gf] of [['첫 박스', (e) => e.n === 1], ['둘째·셋째', (e) => e.n === 2 || e.n === 3]]) {
    const xs = ev.filter(gf), row = (k) => { const v = xs.map((e) => e.X[k].ret), s = sum(v); const lo = v.filter((x) => x < 0); return `${P(s.mean)} ${P(s.med)} 진 거래 평균 ${P(mean(lo))} 가장 나쁨 ${P(Math.min(...v))}`; };
    console.log(`\n${gn} ${xs.length}건 · x200b ${row('x200b')}\n   고점 −20% ${row('tr20')}\n   처음 손절 + 고점 −20% ${row('ts20')}`);
  }
}

// 6) 빈 자리를 QQQ 1층으로
{ const M = Bd.market(), A0 = require('../lib/world.js').app();
  const QA = new Map(M.adj.QQQ.filter((r) => r[1] != null).map((r) => [r[0], r[1]])), QD = Bd.toD(M.series.QQQ), irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]]));
  const RT = new Map(), WG = new Map(); let lr = 0; const cl = QD.map((r) => r.c), ma = A0.smaArr(cl, 200);
  QD.forEach((r, i) => { const v = irx.get(r.t); if (v != null) lr = v; RT.set(r.t, lr / 100 / 252); if (i < 220) return; let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const stop = !(cl[i] > ma[i]) || ma[i] / ma[i - 20] - 1 <= -A0.RG_FLAT; WG.set(r.t, stop ? 0 : cl[i] <= hi * (1 - A0.CORR_52W) ? 0.5 : 1); });
  const qr = (a, b) => (QA.has(a) && QA.has(b) ? QA.get(b) / QA.get(a) - 1 : 0);
  const pfQ = (R, ev, rule, per) => { const Wp = window(R.W, per[1], per[2]); const tr = ev.filter((e) => e.day >= Wp.Q[Wp.qi0].t && e.day <= Wp.Q[Wp.qi1].t).map((e) => ({ t: e.t, day: e.day, rs: e.rs || 0, j: pick(e, rule).j }));
    const p = portfolio(Wp, tr, { cashRet: (qi) => { const a = Wp.Q[qi - 1].t, b = Wp.Q[qi].t, w = WG.get(a) ?? 0; return w * qr(a, b) + (1 - w) * (RT.get(a) || 0); } }); return { ...cagrMdd(p.eq), inv: p.inv }; };
  const RU = [['지금 앱 손절선', { k: 'one', x: 'app' }], ['200일선·처음 손절·본전 (모두)', { k: 'one', x: 'x200b' }], ['고점 −20% (모두)', { k: 'one', x: 'tr20' }],
    ['처음 손절 + 고점 −20% (모두)', { k: 'one2', x: 'ts20' }], ['첫 박스 x200b · 둘째+ 고점 −20%', { k: 'cond', E: 0, X: 20 }], ['첫 박스 x200b · 둘째+ 처음 손절 + 고점 −20%', { k: 'condK', x: 'ts20' }]];
  const FL6 = [['넷째 박스도 삼', () => true], ['넷째부터 이격 20% 넘으면 안 삼', (e) => !(e.n >= 4 && e.ext > 0.2)], ['넷째부터 안 삼', (e) => e.n <= 3]];
  for (const [setName, evf] of [['공격·대기 + 방어 때 첫 박스', MAIN], ['방어 때 첫 박스 뺌', NOSTOP]]) for (const [fn, ff] of FL6) {
    const ev = evf(RN).filter(ff);
    console.log(`\n== 6) 자리 10개 · ${setName} · ${fn} (${ev.length}건) · 빈 자리 = QQQ 1층 판정대로 · 연 수익·최대 낙폭 (수익÷낙폭) ==`);
    console.log(''.padEnd(44) + PER.map(([n]) => n.padEnd(24)).join(''));
    for (const [nm, r] of RU) console.log(nm.padEnd(44) + PER.map((p) => fm(pfQ(RN, ev, r, p))).join(''));
  }

  // 7) 남는 돈을 QQQ + 현금으로 실제로 굴리기
  const pfPool = (Wp, trades, { slots = 10, cost = 0.005, k = 0, halfWait = false } = {}) => {
    const T = [...trades].sort((a, b) => a.day.localeCompare(b.day) || (b.rs || 0) - (a.rs || 0)), fee = 1 - cost / 2;
    let q = 0, c = 1, held = [], eq = [], ti = 0, nBuy = 0, nFull = 0, nSellQ = 0, qTurn = 0, qTurnW = 0, lastW = null, fees = 0;
    for (let qi = Wp.qi0; qi <= Wp.qi1; qi++) {
      const day = Wp.Q[qi].t, w = WG.get(day) ?? 0;
      if (qi > Wp.qi0) { const a = Wp.Q[qi - 1].t; q *= 1 + qr(a, day); c *= 1 + (RT.get(a) || 0); }
      const q0 = q; let traded = false;
      held = held.filter((h) => { const i = Wp.idx[h.t][day]; if (i != null) h.last = Wp.D[h.t][i].c; if (i != null && i >= h.j) { c += h.sh * h.last * fee; traded = true; return false; } return true; });
      let val = q + c + held.reduce((x, h) => x + h.sh * h.last, 0);
      while (ti < T.length && T[ti].day < day) ti++;
      while (ti < T.length && T[ti].day === day) {
        const e = T[ti++];
        if (held.some((h) => h.t === e.t)) continue;
        if (held.length >= slots) { nFull++; continue; }
        const amt = Math.min(q + c, (val / slots) * (halfWait && w === 0.5 ? 0.5 : 1)); if (amt <= 0) continue;
        if (q > 0 && amt > c) nSellQ++;
        const P0 = q + c; q -= amt * (q / P0); c -= amt * (c / P0);   // 남는 돈에서 비율대로(아래에서 다시 맞춤)
        const pr = Wp.D[e.t][Wp.idx[e.t][day]].c; held.push({ t: e.t, sh: amt * fee / pr, last: pr, j: e.j }); nBuy++; traded = true;
      }
      if (traded || w !== lastW) { const Pn = q + c, tq = w * Pn; const f = Math.abs(tq - q) * k; q = tq; c = Pn - tq - f; fees += f; qTurn += Math.abs(tq - q0) / val; if (!traded) qTurnW += Math.abs(tq - q0) / val; }
      lastW = w;
      val = q + c + held.reduce((x, h) => x + h.sh * h.last, 0); eq.push([day, val]);
    }
    const yrs = eq.length / 252; return { ...cagrMdd(eq), nBuy: nBuy / yrs, nFull: nFull / yrs, nSellQ: nSellQ / yrs, qTurn: qTurn / yrs, qTurnW: qTurnW / yrs };
  };
  { const rule = { k: 'condK', x: 'ts20' }, ev = MAIN(RN);
    console.log(`\n== 7) 정한 파는 규칙(처음 손절 + 첫 박스 200일선·본전 · 둘째부터 고점 −20%) · 남는 돈을 QQQ + 현금으로 실제로 굴림 · 연 수익·최대 낙폭 (수익÷낙폭) · 1년에: 종목 삼 · 그중 QQQ를 팔아 삼 · 자리가 차 못 삼 ==`);
    console.log(''.padEnd(40) + PER.map(([n]) => n.padEnd(24)).join(''));
    for (const [nm, o] of [['날마다 맞춤 근사(6과 같음)', null], ['QQQ 수수료 0', { k: 0 }], ['QQQ 수수료 0.1%', { k: 0.001 }], ['QQQ 수수료 0.25%', { k: 0.0025 }], ['0.25% + 대기 때 종목 절반 크기', { k: 0.0025, halfWait: true }], ['현금만(비교)', 'cash']]) {
      let extra = '';
      const cells = PER.map((pp, pi) => { const Wp = window(RN.W, pp[1], pp[2]); const tr = ev.filter((e) => e.day >= Wp.Q[Wp.qi0].t && e.day <= Wp.Q[Wp.qi1].t).map((e) => ({ t: e.t, day: e.day, rs: e.rs || 0, j: pick(e, rule).j }));
        if (o === null) return fm(pfQ(RN, ev, rule, pp));
        if (o === 'cash') return fm(cagrMdd(portfolio(Wp, tr, { cashRet: (qi) => RT.get(Wp.Q[qi - 1].t) || 0 }).eq));
        const r = pfPool(Wp, tr, o); if (pi === 0) extra = `  삼 ${r.nBuy.toFixed(1)} · QQQ 팔아 삼 ${r.nSellQ.toFixed(1)} · 못 삼 ${r.nFull.toFixed(1)} · QQQ 사고판 몫 계좌의 ${(r.qTurn * 100).toFixed(0)}%(그중 판정 바뀜 ${(r.qTurnW * 100).toFixed(0)}%)`; return fm(r); });
      console.log(nm.padEnd(40) + cells.join('') + extra);
    } }
}
