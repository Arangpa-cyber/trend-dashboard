// 4단계: 2층 주도 산업 규칙을 새 데이터(그날 실제 나스닥100 구성, 2007-02부터)로 다시 확인
// 11-18·19·20 결론(지금 100종목 5년): 주도주(RS 80+) 비율 위 3분의 1 − 아래 3분의 1 산업 다음 20일 +2.94% · 60일 +10.27%,
//   주도 산업(5위 진입 · 7위 밖 이탈 · 10일 평균) − 나머지 다음 60일 약 +9%에서 +10%
// 방법: 산업 수익 = 그날 구성 종목들의 다음 h거래일 수익 평균 − 그날 구성 종목 전체 평균(중간에 빠져도 일봉으로 계속 셈)
//   겹치지 않게 h거래일 간격으로 시작일을 잡고, 시작일 20가지(0-19일 밀기)의 중앙값을 씀(예전과 같음)
// node backtest/tests/26-12-05_l2_recheck.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { P, med, mean } = require('../lib/stats.js');

function prep(W) {
  const S = state(W), { D, idx, Q, GS, TK } = W;
  // 날마다(qi) 산업별 {r80, avg, lead} 와 h일 뒤 산업 초과 수익
  function day(qi, h) {
    const t0 = Q[qi].t, t1 = Q[qi + h] && Q[qi + h].t; if (!t1) return null;
    const RS = S.RSd[qi], LD = S.LEADd[qi], fr = {};
    for (const t of TK) {
      if (!W.isMem(t, t0)) continue; const i = idx[t][t0]; if (i == null) continue;
      const j = idx[t][t1]; if (j == null) continue;   // 그날 일봉이 없으면(인수 등) 뺌
      fr[t] = D[t][j].c / D[t][i].c - 1;
    }
    const all = Object.values(fr); if (all.length < 20) return null;
    const base = mean(all), rows = [];
    for (const { g, ts } of GS) {
      const a = ts.filter((t) => RS[t] != null), f = ts.filter((t) => fr[t] != null);
      if (!a.length || !f.length) continue;
      rows.push({ g, r80: a.filter((t) => RS[t] >= 80).length / a.length, avg: mean(a.map((t) => RS[t])), lead: LD.has(g), ex: mean(f.map((t) => fr[t])) - base });
    }
    return rows;
  }
  return { S, day };
}
// 한 시작일의 값: 위 3분의 1 − 아래 3분의 1 · 주도 산업 − 나머지
function measures(rows) {
  if (!rows || rows.length < 6) return null;
  const s = [...rows].sort((x, y) => y.r80 - x.r80 || y.avg - x.avg), k = Math.floor(s.length / 3);
  const L = rows.filter((r) => r.lead), N = rows.filter((r) => !r.lead);
  return { third: mean(s.slice(0, k).map((r) => r.ex)) - mean(s.slice(-k).map((r) => r.ex)), lead: L.length && N.length ? mean(L.map((r) => r.ex)) - mean(N.map((r) => r.ex)) : null };
}
function stat(W, R, h, from, to) {
  let a = W.qi0, b = W.qi1; if (from) a = Math.max(a, W.Q.findIndex((r) => r.t >= from)); if (to) while (b > 0 && W.Q[b].t > to) b--;
  const per = { third: [], lead: [] }, pos = { third: 0, lead: 0 };
  for (let o = 0; o < 20; o++) {
    const v = { third: [], lead: [] };
    for (let qi = a + o; qi + h <= b; qi += h) { const m = measures(R.day(qi, h)); if (!m) continue; v.third.push(m.third); if (m.lead != null) v.lead.push(m.lead); }
    for (const k of ['third', 'lead']) { const x = mean(v[k]); per[k].push(x); if (x > 0) pos[k]++; }
  }
  return { third: med(per.third), lead: med(per.lead), pos };
}

const t0 = Date.now();
const WO = world('old'), WN = world('new'), RO = prep(WO), RN = prep(WN);
const PER = [
  ['old  지금 100종목 21-12부터 26-11', WO, RO, null, null],
  ['new5 실제 구성 같은 5년', WN, RN, '2021-12-21', '2026-11-13'],
  ['newA 실제 구성 2007-2018', WN, RN, null, '2018-12-31'],
  ['newB 실제 구성 2019-2026', WN, RN, '2019-01-01', null],
  ['new  실제 구성 전체', WN, RN, null, null],
];
console.log('기간'.padEnd(34), '위 3분의 1 − 아래 3분의 1: 20일 · 60일 | 주도 산업 − 나머지: 20일 · 60일   (시작일 20가지 중 양수)');
for (const [name, W, R, from, to] of PER) {
  const s20 = stat(W, R, 20, from, to), s60 = stat(W, R, 60, from, to);
  console.log(name.padEnd(34), `${P(s20.third, 2)}(${s20.pos.third}/20) · ${P(s60.third, 2)}(${s60.pos.third}/20) | ${P(s20.lead, 2)}(${s20.pos.lead}/20) · ${P(s60.lead, 2)}(${s60.pos.lead}/20)`);
}
// 해마다(실제 구성): 그해 시작일(날마다, 겹침) 평균, 60일
console.log('\n== 해마다(실제 구성, 다음 60일): 위 3분의 1 − 아래 · 주도 산업 − 나머지 ==');
const by = new Map();
for (let qi = WN.qi0; qi + 60 <= WN.qi1; qi += 5) {
  const m = measures(RN.day(qi, 60)); if (!m) continue; const y = WN.Q[qi].t.slice(0, 4);
  if (!by.has(y)) by.set(y, { third: [], lead: [] }); by.get(y).third.push(m.third); if (m.lead != null) by.get(y).lead.push(m.lead);
}
const ys = [...by].map(([y, v]) => `${y} ${P(mean(v.third))} · ${P(mean(v.lead))}`);
for (let k = 0; k < ys.length; k += 5) console.log(ys.slice(k, k + 5).join(' | '));
const posY = [...by].filter(([, v]) => mean(v.lead) > 0).length;
console.log(`주도 산업이 나머지보다 나은 해 ${posY}/${by.size}`);
// 종목 적은 산업: 그날 RS 있는 종목 수별로 주도 산업이었던 날 비율
console.log('\n== 주도 산업이었던 날 비율 · 그날 RS 있는 종목 수별(실제 구성 전체) ==');
const sz = new Map();
for (let qi = WN.qi0; qi <= WN.qi1; qi++) { const RS = RN.S.RSd[qi], LD = RN.S.LEADd[qi];
  for (const { g, ts } of WN.GS) { const n = ts.filter((t) => RS[t] != null).length; if (!n) continue; const k = n <= 2 ? '1-2' : n <= 4 ? '3-4' : n <= 6 ? '5-6' : '7+'; if (!sz.has(k)) sz.set(k, [0, 0]); sz.get(k)[0]++; if (LD.has(g)) sz.get(k)[1]++; } }
console.log([...sz].sort().map(([k, [n, l]]) => `${k}종목 ${Math.round((l / n) * 100)}%(산업·날 ${n})`).join(' · '));
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
