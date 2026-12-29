// 26-12-29: 통일안 전체를 한 번에 돌리면 (사용자 요청 "전체 규칙을 통일안 하나로 정리해줘")
// 앞 시험은 답을 하나씩만 바꿔 견줌 → 다섯 답을 합친 규칙의 숫자가 없었음
// 처음 적은 통일안은 최대 8종목이었음. 나스닥100에서는 나았지만 S&P 500에서 확인되지 않아(비율 0.15 대 5종목 0.22) 사용자가 정한 5종목으로 되돌림(확인에 실패한 변경을 뺀 것, 새 숫자를 고른 것이 아님)
// 통일안: 1층이 공격일 때만 새로 삼 · 단순 박스 돌파(피벗 +5% 안) · RS 80+ · 주도 산업 · 한 번에 감당하는 손실 1%(손절 폭 + 1.5%p로 나눔, 한 종목 20% 이내) · 최대 5종목 · 12-06 파는 규칙 · 빈 자리 현금
// 지금 화면: 대기 때 절반 · 방어와 대기의 첫 박스는 평소 크기 · 최대 5종목. S&P 500은 산업 분류가 없어 산업 조건 뺌
// 방법: 26-12-29_five_answers.js와 같음(신호 20%를 무작위로 빼기 되풀이, 가운데 값, 비용 0.5%, 세금 전, t = 평균 월 수익 차이)
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_unified_rule.js new|sp [되풀이=100]
const { SEGS } = require('../lib/periods.js'), { med, mean } = require('../lib/stats.js');
const U = require('./26-12-29_base52_unify.js'), { run, cut } = require('./26-12-29_size_slots.js');
const nm = process.argv[2] || 'new', REP = +process.argv[3] || 100, SP = nm === 'sp', which = SP ? 'sp' : 'ndx';
const { W, oldBox } = U.build(nm, { lead: !SP }), ALL = oldBox(15), GO = ALL.filter((e) => e.mk === 'go');
const h = (e, r) => { let x = (r + 1) * 2654435761 >>> 0; for (const ch of e.t + e.day) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
const group = (E) => { const by = new Map(); for (const e of [...E].sort((a, b) => b.rs - a.rs)) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); } return by; };
const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%', mEnd = (eq) => { const o = new Map(); for (const [d, v] of eq) o.set(d.slice(0, 7), v); return [...o.values()]; };
function show(lb, E, o, ref) {
  const R = Array.from({ length: REP }, (_, r) => run(W, group(E.filter((e) => h(e, r) >= 0.2)), null, o)), eqs = R.map((x) => x.eq), all = eqs.map((q) => cut(q, '0', '9999')), M = eqs.map(mEnd);
  const mr = M[0].slice(1).map((_, i) => mean(M.map((m) => Math.log(m[i + 1] / m[i])))), seg = SEGS[which].map((s) => { const z = eqs.map((q) => cut(q, s[1], s[2])); return [med(z.map((x) => x[0])), med(z.map((x) => x[1]))]; });
  let tx = ''; if (ref) { const df = mr.map((x, i) => x - ref[i]), a = mean(df), sd = Math.sqrt(mean(df.map((x) => (x - a) ** 2))); tx = ` | 기준보다 연 ${(1200 * a).toFixed(1)}%p t ${(a / (sd / Math.sqrt(df.length))).toFixed(1)}`; }
  console.log(`${lb}: ${p1(med(all.map((x) => x[0])))}/${p1(med(all.map((x) => x[1])))} 비율 ${med(all.map((x) => x[0] / -x[1])).toFixed(2)} 매수 ${med(R.map((x) => x.k))} 투자 ${(100 * med(R.map((x) => x.used))).toFixed(0)}% | ${seg.map((x) => `${p1(x[0])}/${p1(x[1])}`).join(' · ')}${tx}`); return mr;
}
console.log(`######## ${SP ? 'S&P 500(산업 조건 뺌)' : '나스닥100'} 신호 ${ALL.length}건, 공격 ${GO.length}건 · 되풀이 ${REP} · 구간 ${SEGS[which].map((s) => s[0]).join(' · ')}`);
const R = (risk, n) => ({ n, risk, cap: 0.2 }), ref = show('지금 화면 · 손실 1% · 최대 5종목(기준)', ALL, R(0.01, 5));
show('통일안(공격 때만) · 손실 1% · 최대 5종목', GO, R(0.01, 5), ref);
console.log('-- 감당하는 손실만'); for (const r of [0.005, 0.02]) for (const [lb, E] of [['지금 화면', ALL], ['통일안', GO]]) show(`${lb} · 손실 ${100 * r}% · 최대 5종목`, E, R(r, 5), ref);
console.log('-- 뺀 안: 최대 8종목'); show('지금 화면 · 손실 1% · 최대 8종목', ALL, R(0.01, 8), ref); show('통일안 · 손실 1% · 최대 8종목', GO, R(0.01, 8), ref);
