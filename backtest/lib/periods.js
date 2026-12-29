// 백테스트 기간 틀(2026-12-29 사용자 결정 "통일해"): 모든 새 시험은 이 구간과 판정을 씀
//   본 시험   world('new') 나스닥100 실제 구성 2007년부터 전부, 장세로 나눈 세 구간의 방향을 봄
//   확인      world('sp')  나스닥100에 없던 S&P 500 종목 1996년부터, 나스닥100에서 정한 규칙 · 숫자를 고치지 않고 한 번만
//   (예전 2007-2018 · 2019-2026 두 구간은 26-12-29 앞 시험 기록에만 남음)
// 왜: 100년 자료에서 8년만 보면 13%, 12년 6%, 20년 0%가 거꾸로 나옴 · 햇수가 아니라 장세로 나눠야 구간마다 성격이 다름 (tests/26-12-29_base_zero_4_period.js)
//
// const { compare, verdict, acct } = require('../lib/periods.js');
// const n = compare('RS 80+ − 아래', A, B, { val: 'ret' });                 A · B = [{ day, t, ret }], B가 null이면 A 평균을 0과 견줌
// const s = compare('RS 80+ − 아래', A2, B2, { val: 'ret', which: 'sp' });
// console.log(verdict(n, s));
const { mean, P, cagrMdd } = require('./stats.js');
const SEGS = {
  ndx: [['2007-2009', '2007-01-01', '2010-01-01'], ['2010-2019', '2010-01-01', '2020-01-01'], ['2020-지금', '2020-01-01', '9999']],          // 금융위기 · 긴 상승 · 급락과 회복 반복
  sp: [['1996-2002', '1996-01-01', '2003-01-01'], ['2003-2009', '2003-01-01', '2010-01-01'], ['2010-2019', '2010-01-01', '2020-01-01'], ['2020-지금', '2020-01-01', '9999']],   // 닷컴 상승 · 붕괴가 더해짐
};
const MIN = 15;                                                              // 한 구간에 이보다 적으면 방향을 말하지 않음
const inSeg = (o, [, a, b]) => o.day >= a && o.day < b;

// 평균 차이와 t: 같은 달에 난 사건을 한 덩어리로 봄(겹치는 날 · 같은 장세를 여러 번 세지 않게)
function diff(A, B, val) {
  const a = A.filter((o) => o[val] != null), b = B ? B.filter((o) => o[val] != null) : null;
  if (!a.length || (b && !b.length)) return { n: a.length, m: b ? b.length : 0, d: NaN, t: NaN };
  const ma = mean(a.map((o) => o[val])), mb = b ? mean(b.map((o) => o[val])) : 0, M = new Map();
  const add = (z, mu, sg) => { for (const o of z) { const k = o.day.slice(0, 7); M.set(k, (M.get(k) || 0) + (sg * (o[val] - mu)) / z.length); } };
  add(a, ma, 1); if (b) add(b, mb, -1);
  let v = 0; for (const x of M.values()) v += x * x;
  return { n: a.length, m: b ? b.length : 0, d: ma - mb, t: (ma - mb) / Math.sqrt(v) };
}
function years(A, B, val) {                                                   // 해마다 A 평균이 B 평균보다 나은 해 / 견줄 수 있는 해
  const g = (Z) => { const m = {}; for (const o of Z) if (o[val] != null) (m[o.day.slice(0, 4)] = m[o.day.slice(0, 4)] || []).push(o[val]); return m; }, a = g(A), b = B ? g(B) : null;
  const ys = Object.keys(a).filter((y) => !b || b[y]); return [ys.filter((y) => mean(a[y]) > (b ? mean(b[y]) : 0)).length, ys.length];
}
function compare(name, A, B, { val = 'ret', which = 'ndx', quiet = false } = {}) {
  const segs = SEGS[which].map((s) => ({ seg: s[0], ...diff(A.filter((o) => inSeg(o, s)), B ? B.filter((o) => inSeg(o, s)) : null, val) }));
  const all = diff(A, B, val), [w, y] = years(A, B, val), sum = {};
  for (const o of A) if (o[val] != null) sum[o.t] = (sum[o.t] || 0) + o[val];
  const top = Object.entries(sum).sort((x, z) => (z[1] - x[1]) * Math.sign(all.d || 1)).slice(0, 5).map((x) => x[0]);          // 결론을 가장 많이 끌어올린 5종목
  const trim = diff(A.filter((o) => !top.includes(o.t)), B, val);
  const ok = segs.filter((s) => s.n >= MIN && (!B || s.m >= MIN)), same = ok.length === segs.length && ok.every((s) => Math.sign(s.d) === Math.sign(all.d));
  const r = { name, which, segs, all, years: [w, y], top, trim, same, thin: segs.length - ok.length };
  if (!quiet) console.log(`${which === 'sp' ? '[확인 S&P 500]' : '[본 시험 나스닥100]'} ${name}: ` + segs.map((s) => `${s.seg} ${P(s.d)}(${s.n}${B ? '·' + s.m : ''}건)`).join(' · ') + ` | 전체 ${P(all.d)}(t ${all.t.toFixed(1)}) 나은 해 ${w}/${y} · 큰 5종목 빼면 ${P(trim.d)} | ${same ? '모든 구간 같은 방향' : r.thin ? `표본 ${MIN}건 미만 구간 ${r.thin}개` : '구간마다 방향 다름'}`);
  return r;
}
// 결론: 본 시험 세 구간이 모두 같은 방향이고, 확인 자료에서도 같은 방향으로 뚜렷해야(t 2 이상) 확인된 것. 0에 가까운 같은 부호는 우연과 못 가름
function verdict(n, s = null) {
  if (!n.same) return n.thin ? '판단 보류: 표본이 적은 구간이 있음' : '믿지 않음: 나스닥100 구간마다 방향이 다름';
  if (!s) return '나스닥100에서만: 세 구간은 같은 방향, S&P 500 확인은 안 함(산업 조건처럼 할 수 없는 경우 포함)';
  const sg = Math.sign(n.all.d);
  if (Math.sign(s.all.d) !== sg) return '나스닥100에서만: S&P 500에서는 반대 방향';
  if (Math.abs(s.all.t) < 2) return '나스닥100에서만: S&P 500에서 확인되지 않음(같은 방향이지만 t 2 미만이라 우연과 못 가름)';
  return Math.abs(n.all.t) >= 3 && Math.sign(n.trim.d) === sg ? '믿을 만함: 세 구간 · S&P 500 모두 같은 방향이고 우연으로 보기 어려움' : '경향: S&P 500에서도 확인되지만 나스닥100 크기가 확실하지 않음(t 3 미만이거나 몇 종목에 기댐)';
}
// 계좌 곡선 [[날짜, 값]]을 구간마다 연 수익 · 최대 낙폭으로
function acct(name, eq, { which = 'ndx', quiet = false } = {}) {
  const r = SEGS[which].map((s) => { const z = eq.filter((x) => x[0] >= s[1] && x[0] < s[2]); return { seg: s[0], ...(z.length > 60 ? cagrMdd(z) : { cagr: NaN, mdd: NaN }) }; }), a = cagrMdd(eq);
  if (!quiet) console.log(`${name}: ` + r.map((x) => `${x.seg} ${P(x.cagr)}/${P(x.mdd)}`).join(' · ') + ` | 전체 ${P(a.cagr)}/${P(a.mdd)}`);
  return { segs: r, all: a };
}
module.exports = { SEGS, MIN, inSeg, diff, compare, verdict, acct };
