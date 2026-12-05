// 돌파 날 200일선 이격도: 200일선에 가까운 돌파와 먼 돌파 중 어느 쪽이 승산이 좋은가(26-12-06, 사용자 질문. 눌림 매수는 안 하기로 한 뒤)
// 사는 것: 26-12-06 계좌 시험과 같은 박스 돌파(RS 80+ · 주도 산업 · 1층 공격·대기 + 방어 때 첫 박스), 눌림 매수 없음
// 파는 것: 12-06 규칙(첫 박스 = 200일선 · 처음 손절 · +2R 본전, 둘째부터 = 처음 손절 · 산 뒤 최고 종가 −20% · 200일선)
// 이격도 = 돌파 날 종가 ÷ 200일선 − 1. 종목마다 원래 흔들림이 달라서(변동성 큰 종목은 늘 멀리 뜸) 이격도 ÷ 1년 변동성으로도 나눠 봄
// 보는 것: 이격도 구간 · 다섯 묶음(건수 같게)별 건당(파는 규칙대로 · 60일 고정(−10% 손절) · QQQ 대비 · 큰 승자 · R) · 시기별 ·
//          박스 순번(첫 박스 · 둘째 이후) 안에서 · 해마다 가까운 반 대 먼 반 · 계좌(자리 5 · 현금 · 0.25% · 세금 1억)에서 먼 것/가까운 것을 거르면
// 판단: new(2007-2026, 앞 2007-2018 · 뒤 2019-2026) · old(지금 100종목 2021-12부터)는 방향만
// node backtest/tests/26-12-06_breakout_ma200_gap.js   (1분 안팎)
const { world } = require('../lib/world.js');
const { fixed, vsQ } = require('../lib/sim.js');
const { P, mean, med } = require('../lib/stats.js');
const { run, sim } = require('./26-12-06_slots5_swap_tax.js');

function build(W) {
  const R = run(W), { S } = R, A = W.A, M = {};
  for (const e of R.EV) {
    const d = W.D[e.t];
    if (!M[e.t]) M[e.t] = A.smaArr(d.map((r) => r.c), 200);
    const en = d[e.i].c;
    let s0 = en * 0.9; const hs0 = S.info(e.t, e.i).hs; if (hs0 && hs0.stop < en) s0 = Math.max(hs0.stop, en * 0.9);
    const lr = []; for (let k = Math.max(1, e.i - 251); k <= e.i; k++) lr.push(Math.log(d[k].c / d[k - 1].c));
    const mu = mean(lr), vol = Math.sqrt(lr.reduce((s, x) => s + (x - mu) ** 2, 0) / (lr.length - 1)) * Math.sqrt(252);
    Object.assign(e, { gap: en / M[e.t][e.i] - 1, vol, ret: d[e.j].c / en - 1, hold: e.j - e.i, risk: 1 - s0 / en, f60: fixed(d, e.i), g60: vsQ(W, d, e.i, 60), yr: e.day.slice(0, 4) });
    e.R = e.ret / e.risk; e.z = e.gap / vol;
  }
  return R;
}

const pc = (v) => (v == null || Number.isNaN(v) ? '-' : P(v));
const pct = (a, f) => (a.length ? Math.round((100 * a.filter(f).length) / a.length) + '%' : '-');
const ok = (a) => a.filter((v) => v != null && Number.isFinite(v));
const HEAD = ''.padEnd(22) + '  건 ──── 파는 규칙대로 끝까지 ────────────── │ ─ 60일(−10% 손절) ─ │\n' +
  ''.padEnd(22) + '      평균 큰5건뺌    중앙 이김 +50%↑ R중앙  보유 │    평균    중앙 QQQ대비 │ 이격 중앙 · 변동성 · 첫 박스';
function row(nm, ev) {
  const r = ev.map((e) => e.ret), f = ok(ev.map((e) => e.f60)), g = ok(ev.map((e) => e.g60));
  return nm.padEnd(22) + String(ev.length).padStart(4) + ' ' +
    `${pc(mean(r)).padStart(7)} ${pc(ev.length > 10 ? mean(r.slice().sort((a, b) => b - a).slice(5)) : null).padStart(7)} ${pc(med(r)).padStart(7)} ${pct(r, (v) => v > 0).padStart(4)} ${pct(r, (v) => v > 0.5).padStart(5)} ${(med(ev.map((e) => e.R)) ?? 0).toFixed(2).padStart(5)} ${String(Math.round(med(ev.map((e) => e.hold)) || 0)).padStart(4)}일 │ ` +
    `${pc(mean(f)).padStart(7)} ${pc(med(f)).padStart(7)} ${pc(mean(g)).padStart(7)} │ ${pc(med(ev.map((e) => e.gap))).padStart(6)} · ${pc(med(ev.map((e) => e.vol))).padStart(5)} · ${pct(ev, (e) => e.n === 1)}`;
}
const BANDS = [['이격 20% 안', 0, 0.2], ['20-25%', 0.2, 0.25], ['25-30%', 0.25, 0.3], ['30-40%', 0.3, 0.4], ['40-50%', 0.4, 0.5], ['50% 넘음', 0.5, 99]];
const quint = (ev, key) => { const s = ev.slice().sort((a, b) => a[key] - b[key]), k = s.length / 5; return [0, 1, 2, 3, 4].map((q) => s.slice(Math.round(q * k), Math.round((q + 1) * k))); };
const rng = (g, key, f = (v) => P(v)) => `${f(g[0][key])} - ${f(g[g.length - 1][key])}`;

function tables(R, title) {
  const ev = R.EV;
  for (const [pn, from, to] of [['전체', null, null], ['앞 2007-2018', null, '2018-12-31'], ['뒤 2019-2026', '2019-01-01', null]]) {
    const x = ev.filter((e) => (!from || e.day >= from) && (!to || e.day <= to));
    if (!x.length) continue;
    console.log(`\n== ${title} · ${pn} · 돌파 날 200일선 이격도별 ==`); console.log(HEAD);
    console.log(row('모든 돌파', x));
    for (const [nm, lo, hi] of BANDS) console.log(row(nm, x.filter((e) => e.gap > lo && e.gap <= hi)));
    console.log('-- 다섯 묶음(건수 같게, 이격도 범위)');
    quint(x, 'gap').forEach((g, q) => console.log(row(`${q + 1} ${rng(g, 'gap', (v) => (v * 100).toFixed(0))}%`, g)));
    console.log('-- 다섯 묶음: 이격도 ÷ 1년 변동성(종목마다 흔들림을 맞춘 거리)');
    quint(x, 'z').forEach((g, q) => console.log(row(`${q + 1} ${rng(g, 'z', (v) => v.toFixed(2))}`, g)));
  }
}

function boxSplit(R, title) {
  const ev = R.EV, m = med(ev.map((e) => e.gap));
  console.log(`\n== ${title} · 박스 순번 안에서 가까운 반 대 먼 반 (전체 중앙 이격 ${P(m)}로 나눔) ==`); console.log(HEAD);
  for (const [bn, f] of [['첫 박스', (e) => e.n === 1], ['둘째·셋째', (e) => e.n === 2 || e.n === 3], ['넷째 이후', (e) => e.n >= 4]]) {
    const x = ev.filter(f);
    console.log(row(`${bn} 가까움`, x.filter((e) => e.gap <= m))); console.log(row(`${bn} 멂`, x.filter((e) => e.gap > m)));
  }
  for (const [mn, f] of [['시장 공격', (e) => e.mk === 'go'], ['대기·방어', (e) => e.mk !== 'go']]) {
    const x = ev.filter(f); console.log(row(`${mn} 가까움`, x.filter((e) => e.gap <= m))); console.log(row(`${mn} 멂`, x.filter((e) => e.gap > m)));
  }
  // 해마다: 가까운 반 − 먼 반(파는 규칙대로 평균 · 중앙), 둘 다 3건 이상인 해
  const ys = [...new Set(ev.map((e) => e.yr))].sort(); let bm = 0, bd = 0, n = 0; const cells = [];
  for (const y of ys) { const a = ev.filter((e) => e.yr === y && e.gap <= m).map((e) => e.ret), b = ev.filter((e) => e.yr === y && e.gap > m).map((e) => e.ret);
    if (a.length < 3 || b.length < 3) { cells.push(`${y.slice(2)} ·`); continue; } n++; const dm = mean(a) - mean(b), dd = med(a) - med(b); if (dm > 0) bm++; if (dd > 0) bd++;
    cells.push(`${y.slice(2)} ${dm >= 0 ? '+' : ''}${(dm * 100).toFixed(0)}/${dd >= 0 ? '+' : ''}${(dd * 100).toFixed(0)}`); }
  console.log(`해마다 가까운 반 − 먼 반(평균/중앙 %p): ${cells.join(' · ')}`);
  console.log(`가까운 반이 나은 해: 평균 ${bm}/${n} · 중앙 ${bd}/${n}`);
}

function account(R, title) {
  const PER = [['전체 07-26', null, null], ['07-2018', null, '2018-12-31'], ['2019-26', '2019-01-01', null]];
  const fm = (s) => `${P(s.cagr)}·${P(s.mdd)} (${(s.cagr / -s.mdd).toFixed(2)})`.padEnd(24);
  const so = { fee: 0.0025, tax: true, idle: 'cash', halfWait: 'notFirst' };
  console.log(`\n== ${title} · 계좌(자리 5 · 빈 자리 현금 · 0.25% · 세금 1억 · 대기 절반, 첫 박스 돌파는 평소 · 눌림 매수 없음): 세후 연 수익·최대 낙폭 (수익÷낙폭) · 1년에 산 건수 ==`);
  console.log(''.padEnd(26) + PER.map(([n]) => n.padEnd(24)).join('') + '│ RS 가장 낮은 것 갈아탐: ' + PER.map(([n]) => n).join(' / '));
  const FL = [['모든 돌파', () => true], ['이격 30% 안만', (e) => e.gap <= 0.3], ['이격 40% 안만', (e) => e.gap <= 0.4], ['이격 50% 안만', (e) => e.gap <= 0.5],
    ['이격 20% 넘는 것만', (e) => e.gap > 0.2], ['이격 25% 넘는 것만', (e) => e.gap > 0.25], ['이격 30% 넘는 것만', (e) => e.gap > 0.3]];
  for (const [nm, f] of FL) {
    const RR = { ...R, EV: R.EV.filter(f) };
    const a = PER.map((p) => sim(RR, p, { ...so, swap: 'none' })), b = PER.map((p) => sim(RR, p, { ...so, swap: 'rsLow' }));
    console.log(nm.padEnd(26) + a.map(fm).join('') + '│ ' + b.map((s) => fm(s).trimEnd()).join(' / ') + ` · 삼 ${a[0].buy.toFixed(1)}/${b[0].buy.toFixed(1)}`);
  }
}

const Rn = build(world('new'));
console.log(`new 돌파 ${Rn.EV.length}건 · 이격도 중앙 ${P(med(Rn.EV.map((e) => e.gap)))} · 1년 변동성 중앙 ${P(med(Rn.EV.map((e) => e.vol)))} · 이격도와 변동성 순위 상관 ${(() => { const rk = (k) => { const s = Rn.EV.map((e, i) => [e[k], i]).sort((a, b) => a[0] - b[0]), o = []; s.forEach(([, i], r) => (o[i] = r)); return o; }; const a = rk('gap'), b = rk('vol'), n = a.length, ma = mean(a), mb = mean(b); let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return (c / Math.sqrt(va * vb)).toFixed(2); })()}`);
tables(Rn, 'new');
boxSplit(Rn, 'new');
account(Rn, 'new');
const Ro = build(world('old'));
tables(Ro, `old 지금 100종목`);
boxSplit(Ro, 'old');
