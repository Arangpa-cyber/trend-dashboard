// 사용자 제안 틀(26-12-05): "60거래일이 문제인 것 같다"
//   사는 때: 종가가 200일선을 처음 넘은 뒤 만든 첫 베이스를 거래량을 실어(50일 평균 1.4배 이상) 종가로 돌파한 날
//   파는 때: 종가가 200일선 아래로 내려간 날(그날 종가)
// 정의: "처음 넘음" = 200일선 아래에 20거래일 넘게 머문 뒤 종가가 200일선 위로 올라온 날(짧게 들락날락한 것은 새 시작으로 안 봄, 1일로 바꿔 봄)
//   베이스 = 그 뒤 가장 높은 고가에서 15거래일 넘게 새 고가가 없음(앱 BASE_MIN_DAYS) · 돌파 = 종가가 그 고가를 넘음 · 그 첫 돌파만(거래량 없으면 그 구간은 건너뜀)
//   베이스 중에 200일선 아래로 내려가면 그 구간 끝(사지 않음)
// 같은 사건을 파는 규칙 넷으로: 200일선 아래(제안) · 50일선 아래 · 60일 −10%(지금까지 시험) · 200일선 아래 또는 −10%
// 나눠 봄(산 날 기준): RS 80+ · 70-79 · 70 아래 / 주도 산업 안·밖 / 1층 공격·대기·방어 / 추격(피벗 +5% 넘음) / 거래량 없는 첫 돌파
// 자리 10개 포트폴리오(비용 왕복 0.5% · 현금 이자) 대 QQQ 그냥 보유 · QQQ 1층 판정
// node backtest/tests/26-12-05_ma200_cycle.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, portfolio } = require('../lib/sim.js');
const { sum, mean, med, P, cagrMdd } = require('../lib/stats.js');
const B = require('../lib/data.js');

const W = world('new'), S = state(W), A = W.A, LASTDAY = W.Q[W.Q.length - 1].t;
const M = B.market(), irx = new Map(M.series['^IRX'].map((r) => [r[0], r[3]]));
let lastR = 0; const rate = (day) => { const v = irx.get(day); if (v != null) lastR = v; return lastR; };

const AR = {}; for (const t of W.TK) { const d = W.D[t], cl = d.map((r) => r.c); AR[t] = { m200: A.smaArr(cl, 200), m50: A.smaArr(cl, 50), v50: A.smaArr(d.map((r) => r.v), 50) }; }

// 파는 날: 조건이 처음 맞는 날 그 종가. 끝까지 안 맞으면 마지막 날(데이터 끝이면 open)
function exitBy(t, i, cond) {
  const d = W.D[t], en = d[i].c; let low = 0;
  for (let j = i + 1; j < d.length; j++) { low = Math.min(low, d[j].c / en - 1); if (cond(j, en)) return { ret: d[j].c / en - 1, j, days: j - i, open: false, low }; }
  const j = d.length - 1; return { ret: d[j].c / en - 1, j, days: j - i, open: d[j].t === LASTDAY, low };
}
function exits(t, i) {
  const d = W.D[t], { m200, m50 } = AR[t];
  return {
    x200: exitBy(t, i, (j) => d[j].c < m200[j]),
    x50: exitBy(t, i, (j) => d[j].c < m50[j]),
    x200s: exitBy(t, i, (j, en) => d[j].c < m200[j] || d[j].c < en * 0.9),
    f60: fixed(d, i),
  };
}
function info(t, i, extra) {
  const d = W.D[t], day = d[i].t, qi = W.qIdx[day], g = W.grpOf[t];
  const RS = S.RSd[qi] || {}, LD = S.LEADd[qi];
  return { t, i, day, yr: day.slice(0, 4), rs: RS[t], solo: g === A.SOLO_G, lead: g === A.SOLO_G || (g != null && LD.has(g)), mk: S.MK[qi], ...extra, ...exits(t, i) };
}

// 첫 베이스 돌파 사건 찾기(종목마다 날짜 순서대로)
function firstBase(minBelow) {
  const EV = [];
  for (const t of W.TK) {
    const d = W.D[t], { m200, v50 } = AR[t]; let below = 0, seg = null;
    for (let i = 1; i < d.length; i++) {
      if (m200[i] == null) continue;
      const c = d[i].c, above = c > m200[i];
      if (seg && !above) seg = null;
      else if (seg && !seg.done) {
        if (i - seg.hI >= 15 && c > seg.H) {
          seg.done = true;
          const day = d[i].t;
          if (day >= W.Q[W.qi0].t && W.isMem(t, day) && W.qIdx[day] != null) {
            const vr = v50[i - 1] ? d[i].v / v50[i - 1] : null;
            EV.push(info(t, i, { vr, vol: vr != null && vr >= 1.4, chase: c > seg.H * 1.05, wait: i - seg.i0 }));
          }
        } else if (d[i].h >= seg.H) { seg.H = d[i].h; seg.hI = i; }
      }
      if (!above) below++;
      else { if (!seg && below >= minBelow) seg = { i0: i, H: d[i].h, hI: i, done: false }; below = 0; }
    }
  }
  return EV;
}
const t0 = Date.now();
const FB = firstBase(20), FB1 = firstBase(1);
// 비교: 앱 돌파(2단계 베이스 돌파 · 피벗 +5% 안, 몇 번째 베이스든) 중 거래량 실은 것
const APPBO = [];
S.scan((x) => { if (!x.isBO) return; const { t, d, i } = x; if (d[i].c > x.bo.top * 1.05) return; const vr = AR[t].v50[i - 1] ? d[i].v / AR[t].v50[i - 1] : null; if (vr != null && vr >= 1.4) APPBO.push(info(t, i, { vr })); });

const R80 = (e) => e.rs != null && e.rs >= 80, R70 = (e) => e.rs != null && e.rs >= 70 && e.rs < 80, RLO = (e) => e.rs == null || e.rs < 70;
const V = (a, k) => a.map((e) => (k === 'f60' ? e.f60 : e[k].ret)).filter((x) => x != null);
function show(name, a) {
  const s = sum(V(a, 'x200')), f = sum(V(a, 'f60')), r = V(a, 'x200');
  const big = (x) => (r.length ? Math.round(r.filter((v) => v >= x).length / r.length * 100) : 0);
  console.log(`${name.padEnd(26)} ${String(a.length).padStart(4)}건 | 200일선 이탈: 평균 ${P(s.mean)} 중앙 ${P(s.med)} 이김 ${Math.round(s.win * 100)}% 큰10뺌 ${P(s.trim)} 보유 중앙 ${med(a.map((e) => e.x200.days))}일 +50% ${big(0.5)}% +100% ${big(1)}% | 60일 −10%: 평균 ${P(f.mean)} 중앙 ${P(f.med)} 이김 ${Math.round(f.win * 100)}%`);
}
let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
function ci(a, b, k) { const x = V(a, k), y = V(b, k), o = []; for (let n = 0; n < 2000; n++) { let sa = 0, sb = 0; for (let j = 0; j < x.length; j++) sa += x[Math.floor(rnd() * x.length)]; for (let j = 0; j < y.length; j++) sb += y[Math.floor(rnd() * y.length)]; o.push(sa / x.length - sb / y.length); }
  o.sort((p, q) => p - q); return `${P(mean(x) - mean(y))} (95% 구간 ${P(o[50])}에서 ${P(o[1949])})`; }

const vol = FB1.filter((e) => e.vol);   // 기본: 200일선 아래로 한 번이라도 내려갔다가 다시 넘음(팔고 나서 다시 사는 흐름과 같음)
console.log(`실제 나스닥100 구성 · 산 날 ${W.Q[W.qi0].t}부터 ${LASTDAY}까지 · 결과 = 산 날 종가 → 판 날 종가(데이터 끝까지 안 팔린 것은 마지막 종가)`);
console.log('\n== 사는 때 정의별 ==');
show('기본: 다시 넘은 뒤 첫 베이스 · 거래량', vol);
show('같은데 거래량 없음', FB1.filter((e) => e.vol === false));
show('엄격: 20일 넘게 아래 있다 넘음 · 거래량', FB.filter((e) => e.vol));
show('앱 돌파(몇 번째든) · 거래량', APPBO);
console.log('\n== 파는 때 넷(기본 사건 그대로) ==');
for (const [k, nm] of [['x200', '200일선 아래'], ['x50', '50일선 아래'], ['x200s', '200일선 아래 또는 −10%']]) {
  const s = sum(V(vol, k)), r = V(vol, k);
  console.log(`${nm.padEnd(22)} 평균 ${P(s.mean)} 중앙 ${P(s.med)} 이김 ${Math.round(s.win * 100)}% 큰10뺌 ${P(s.trim)} 보유 중앙 ${med(vol.map((e) => e[k].days))}일 · +50% ${Math.round(r.filter((v) => v >= 0.5).length / r.length * 100)}% · 판 날까지 가장 깊이 빠진 것 중앙 ${P(med(vol.map((e) => e[k].low)))}`);
}
{ const f = sum(V(vol, 'f60')); console.log(`${'60일 −10%'.padEnd(22)} 평균 ${P(f.mean)} 중앙 ${P(f.med)} 이김 ${Math.round(f.win * 100)}%`); }
console.log(`(아직 안 팔린 것 ${vol.filter((e) => e.x200.open).length}건)`);

const ys = [...new Set(APPBO.map((e) => e.yr))].sort();
function report(title, E) {
  console.log(`\n== 논의 중인 조건별: ${title} (단독 종목은 주도 산업 칸에서 뺌) ==`);
  show('RS 80+', E.filter(R80)); show('RS 70-79', E.filter(R70)); show('RS 70 아래', E.filter(RLO));
  const ns = E.filter((e) => !e.solo);
  show('주도 산업 안', ns.filter((e) => e.lead)); show('주도 산업 밖', ns.filter((e) => !e.lead));
  show('RS 80+ · 주도 산업 안', ns.filter((e) => R80(e) && e.lead)); show('RS 80+ · 주도 산업 밖', ns.filter((e) => R80(e) && !e.lead));
  for (const k of ['x200', 'f60']) {
    const nm = k === 'x200' ? '200일선 이탈' : '60일 −10%';
    console.log(`  [${nm}] 주도 산업 안 − 밖(모든 RS) ${ci(ns.filter((e) => e.lead), ns.filter((e) => !e.lead), k)} · (RS 80+) ${ci(ns.filter((e) => R80(e) && e.lead), ns.filter((e) => R80(e) && !e.lead), k)} · RS 80+ − 70 아래 ${ci(E.filter(R80), E.filter(RLO), k)}`);
  }
  show('1층 공격', E.filter((e) => e.mk === 'go')); show('1층 대기', E.filter((e) => e.mk === 'wait')); show('1층 방어', E.filter((e) => e.mk === 'stop'));
  if (E[0] && E[0].chase != null) { show('매수 범위(피벗 +5% 안)', E.filter((e) => !e.chase)); show('추격(피벗 +5% 넘음)', E.filter((e) => e.chase)); }
  show('2007-2018', E.filter((e) => e.day < '2019')); show('2019-2026', E.filter((e) => e.day >= '2019'));
  const yd = (fa, fb, k) => { let up = 0, n = 0; for (const y of ys) { const a = V(E.filter((e) => e.yr === y && fa(e)), k), b = V(E.filter((e) => e.yr === y && fb(e)), k); if (a.length < 3 || b.length < 3) continue; n++; if (mean(a) > mean(b)) up++; } return `${up}/${n}`; };
  for (const k of ['x200', 'f60'])
    console.log(`  맞은 해[${k === 'x200' ? '200일선 이탈' : '60일 −10%'}](둘 다 3건 넘는 해): RS 80+ > 70 아래 ${yd(R80, RLO, k)} · 주도 산업 안 > 밖 ${yd((e) => !e.solo && e.lead, (e) => !e.solo && !e.lead, k)} · RS 80+ 안에서 주도 산업 안 > 밖 ${yd((e) => R80(e) && !e.solo && e.lead, (e) => R80(e) && !e.solo && !e.lead, k)} · 공격 > 방어 ${yd((e) => e.mk === 'go', (e) => e.mk === 'stop', k)}`);
}
report('기본 사건', vol);
report('앱 돌파 · 거래량(표본 큼)', APPBO);

console.log('\n== 해마다(산 해) 기본 사건 200일선 이탈 평균(건수) ==');
console.log([...new Set(vol.map((e) => e.yr))].sort().map((y) => { const a = V(vol.filter((e) => e.yr === y), 'x200'); return `${y.slice(2)} ${P(mean(a), 0)}(${a.length})`; }).join(' · '));

// 포트폴리오: 자리 10개, 같은 날이면 RS 높은 순, 현금 이자
console.log('\n== 자리 10개 포트폴리오(비용 왕복 0.5% · 빈 자리 현금 이자) · 연 수익 · 최대 낙폭 · 투자 비율 ==');
const pf = (nm, a, k = 'x200') => { const r = portfolio(W, a.map((e) => ({ t: e.t, day: e.day, rs: e.rs || 0, j: k === 'f60' ? Math.min(W.D[e.t].length - 1, e.i + 60) : e[k].j })), { cashRate: rate });
  console.log(`${nm.padEnd(36)} 연 ${P(r.cagr)} · 낙폭 ${P(r.mdd)} · 수익÷낙폭 ${(r.cagr / -r.mdd).toFixed(2)} · 투자 ${Math.round(r.inv * 100)}% · 산 것 ${r.nT}건`); };
for (const [title, E] of [['기본 사건', vol], ['앱 돌파 · 거래량', APPBO]]) {
  console.log(`-- ${title}`);
  pf('200일선 이탈', E);
  pf('200일선 이탈 · 1층 방어 때 안 삼', E.filter((e) => e.mk !== 'stop'));
  pf('200일선 이탈 · RS 80+', E.filter(R80));
  pf('200일선 이탈 · 주도 산업', E.filter((e) => e.lead));
  pf('200일선 이탈 · RS 80+ · 주도 산업', E.filter((e) => R80(e) && e.lead));
  pf('200일선 이탈 · RS 80+ · 주도 산업 · 방어 아님', E.filter((e) => R80(e) && e.lead && e.mk !== 'stop'));
  pf('50일선 이탈', E, 'x50');
  pf('200일선 이탈 또는 −10%', E, 'x200s');
}
// 비교: QQQ(배당 포함) 그냥 보유 · 1층 판정대로(대기 절반, 현금 이자)
{ const Q = B.toD(M.series.QQQ), adj = new Map(M.adj.QQQ.map((r) => [r[0], r[1]])), cl = Q.map((r) => r.c), ma = A.smaArr(cl, 200);
  const i0 = Q.findIndex((r) => r.t >= W.Q[W.qi0].t); let h = 1, l1 = 1; const eh = [1], el = [1];
  for (let i = i0; i + 1 < Q.length; i++) {
    let hi = -Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) hi = Math.max(hi, cl[k]);
    const w = !(cl[i] > ma[i]) || ma[i] / ma[i - 20] - 1 <= -A.RG_FLAT ? 0 : cl[i] <= hi * (1 - A.CORR_52W) ? 0.5 : 1;
    const r = adj.get(Q[i + 1].t) / adj.get(Q[i].t) - 1; h *= 1 + r; l1 *= 1 + w * r + (1 - w) * rate(Q[i].t) / 100 / 252; eh.push(h); el.push(l1);
  }
  const a = cagrMdd(eh), b = cagrMdd(el);
  console.log(`${'QQQ 그냥 보유(배당 포함)'.padEnd(34)} 연 ${P(a.cagr)} · 낙폭 ${P(a.mdd)} · 수익÷낙폭 ${(a.cagr / -a.mdd).toFixed(2)}`);
  console.log(`${'QQQ 1층 판정대로'.padEnd(34)} 연 ${P(b.cagr)} · 낙폭 ${P(b.mdd)} · 수익÷낙폭 ${(b.cagr / -b.mdd).toFixed(2)}`); }
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
