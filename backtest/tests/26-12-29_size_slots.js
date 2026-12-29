// 26-12-29: 얼마나 · 몇 종목이나 살까 (사용자 질문 "무엇을 · 언제 · 얼마나 · 몇 종목 · 언제 팔까" 가운데 3 · 4번)
// 사는 것 · 파는 것은 화면 그대로(단순 박스 돌파 · 2단계 · RS 80+ · 주도 산업 · 1층, 12-06 파는 규칙, 비용 0.5%) 두고 크기와 자리 수만 바꿈. S&P 500은 산업 분류가 없어 산업 조건 뺌
// 계좌 하나는 어느 신호를 먼저 만나느냐에 크게 흔들림 → 신호를 무작위로 20% 빼기를 100번 되풀이해 가운데 값과 나쁜 쪽 10%를 봄
// 검증 질문:
//   1) 자리 수 3 · 4 · 5 · 6 · 8 · 10 · 15 · 20 (한 종목 = 계좌 ÷ 자리 수)
//   2) 한 번에 감당하는 손실로 크기 정하기 0.5 · 1 · 1.5 · 2%(손절 폭 + 종가 여유 1.5%p로 나눔, 한 종목 20% 이내, 최대 5 · 10종목)
//   3) 피라미딩: 10%로 시작해 들고 있는 종목이 새 박스를 돌파하면 10% 더하기 대 처음부터 20% 대 10%로 끝까지
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_size_slots.js [되풀이=100]
const { SEGS } = require('../lib/periods.js'), { med } = require('../lib/stats.js'), Bd = require('../lib/data.js');
const U = require('./26-12-29_base52_unify.js'), REP = +process.argv[2] || 100;
const irx = new Map(Bd.market().series['^IRX'].map((r) => [r[0], r[3]]));
let sd = 1; const rnd = () => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; };
// o: n 최대 종목 수 · f 한 번 살 크기(계좌의 몫) · risk 있으면 크기 = risk ÷ (손절 폭 + 1.5%p), cap 이내 · cap 한 종목 한도 · add 들고 있는 종목의 새 신호에 더함
// swap: 다 찼으면 그날 RS가 가장 낮은 보유를 팔고(새 신호 RS가 더 높을 때만) 갈아탐, swap = 날마다 RS 표
function run(W, by, skip, o) {
  let cash = 1, pos = [], eq = [], lr = 0, used = 0, days = 0, k = 0;
  for (let qi = W.qi0; qi <= W.qi1; qi++) {
    const day = W.Q[qi].t; if (irx.has(day)) lr = irx.get(day); cash *= 1 + lr / 100 / 252; let mv = 0; const keep = [];
    for (const p of pos) { const i = W.idx[p.t][day]; if (i != null && i >= p.exitI) { cash += p.amt * (W.D[p.t][p.exitI].c / p.en - 0.005); continue; } if (i != null) p.px = W.D[p.t][i].c; mv += p.amt * (p.px / p.en); keep.push(p); }
    pos = keep; const e0 = cash + mv;
    for (const e of by.get(day) || []) { if (skip && skip.has(e)) continue;
      const own = pos.filter((p) => p.t === e.t), now = own.reduce((s, p) => s + p.amt * (p.px / p.en), 0);
      if (o.swap && !own.length && pos.length >= o.n) { const rs = (p) => { const x = o.swap[qi][p.t]; return x == null ? 0 : x; }, w = pos.reduce((a, b) => (rs(b) < rs(a) ? b : a)); if (rs(w) < e.rs) { const v = w.amt * (w.px / w.en); cash += v - w.amt * 0.005; mv -= v; pos = pos.filter((p) => p !== w); } }
      if (own.length ? !(o.add && own.length < 2) : new Set(pos.map((p) => p.t)).size >= o.n) continue;
      let f = o.risk ? Math.min(o.cap, o.risk / (e.risk + 0.015)) : o.f; if (e.mk === 'wait' && !e.first) f *= 0.5;
      const amt = Math.min(cash, e0 * f, own.length ? Math.max(0, e0 * o.cap - now) : Infinity); if (amt < e0 * 0.02) continue;
      cash -= amt; pos.push({ t: e.t, en: e.en, exitI: e.exitI, amt, px: e.en }); mv += amt; k++; }
    eq.push([day, cash + mv]); used += mv / (cash + mv); days++;
  }
  return { eq, used: used / days, k };
}
const cut = (eq, a, b) => { const z = eq.filter((r) => r[0] >= a && r[0] <= b); let pk = 0, dd = 0; for (const r of z) { pk = Math.max(pk, r[1]); dd = Math.min(dd, r[1] / pk - 1); } return [Math.pow(z[z.length - 1][1] / z[0][1], 252 / z.length) - 1, dd]; };
const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%', q = (a, f) => [...a].sort((x, y) => x - y)[Math.floor(f * (a.length - 1))];
const OPT = [['== 1. 자리 수(한 종목 = 계좌 ÷ 자리 수)'], ...[3, 4, 5, 6, 8, 10, 15, 20].map((n) => [`${n}종목 · ${(100 / n).toFixed(0)}%씩`, { n, f: 1 / n }]),
  ['== 2. 한 번에 감당하는 손실로 크기 정하기(한 종목 20% 이내)'], ...[5, 10].flatMap((n) => [0.005, 0.01, 0.015, 0.02].map((risk) => [`손실 ${100 * risk}% · 최대 ${n}종목`, { n, risk, cap: 0.2 }])),
  ['== 3. 피라미딩(최대 5종목, 한 종목 20% 이내)'], ['처음부터 20%', { n: 5, f: 0.2 }], ['10% + 새 박스 돌파 때 10%', { n: 5, f: 0.1, add: true, cap: 0.2 }], ['10%로 끝까지', { n: 5, f: 0.1 }], ['최대 10종목 10% + 10%', { n: 10, f: 0.1, add: true, cap: 0.2 }], ['최대 10종목 10%', { n: 10, f: 0.1 }]];
module.exports = { run, cut, irx };
if (require.main === module) for (const [nm, which, lead] of [['new', 'ndx', true], ['sp', 'sp', false]]) {
  const B = U.build(nm, { lead }), E = B.oldBox(15), by = new Map(); for (const e of [...E].sort((a, b) => b.rs - a.rs)) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); }
  sd = 1; const skips = Array.from({ length: REP }, () => new Set(E.filter(() => rnd() < 0.2)));
  console.log(`\n######## ${nm === 'sp' ? 'S&P 500(산업 조건 뺌)' : '나스닥100'} 신호 ${E.length}건 · 손절 폭 중앙 ${(100 * med(E.map((e) => e.risk))).toFixed(1)}% | 연 수익/낙폭은 ${REP}번의 가운데 값`);
  for (const [lb, o] of OPT) { if (!o) { console.log(lb); continue; } const R = skips.map((s) => run(B.W, by, s, o)), all = R.map((r) => cut(r.eq, '0', '9999')), seg = SEGS[which].map((s) => { const z = R.map((r) => cut(r.eq, s[1], s[2])); return `${s[0]} ${p1(med(z.map((x) => x[0])))}/${p1(med(z.map((x) => x[1])))}`; }), full = cut(run(B.W, by, null, o).eq, '0', '9999');
    console.log(`${lb}: ${p1(med(all.map((x) => x[0])))}/${p1(med(all.map((x) => x[1])))} 비율 ${med(all.map((x) => x[0] / -x[1])).toFixed(2)} · 나쁜 쪽 10% ${p1(q(all.map((x) => x[0]), 0.1))}/${p1(q(all.map((x) => x[1]), 0.1))} · 투자 비율 ${(100 * med(R.map((r) => r.used))).toFixed(0)}% · 매수 ${med(R.map((r) => r.k))}건 | ${seg.join(' · ')} | 신호 모두 ${p1(full[0])}/${p1(full[1])}`); } }
