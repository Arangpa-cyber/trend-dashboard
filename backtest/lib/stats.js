// 결과 정리: 평균 · 중앙 · 이긴 비율 · 큰 10건 뺀 평균 · 해마다 · 앞뒤 절반
// line('이름', 수익 배열, { vs: QQQ 대비 배열 })  → 한 줄로 찍음 (예전 시험 출력과 같은 모양)
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(q * (s.length - 1))] : NaN; };
const win = (a) => (a.length ? a.filter((x) => x > 0).length / a.length : NaN);
const trim = (a, k = 10) => mean([...a].sort((x, y) => y - x).slice(k));   // 가장 큰 k건 빼고 평균(몇 건이 평균을 끌어올렸나)
const P = (x, dp = 1) => (x == null || isNaN(x) ? '   -  ' : (x >= 0 ? '+' : '') + (x * 100).toFixed(dp) + '%');
const ok = (a) => a.filter((x) => x != null && !isNaN(x));

// n = 사건 수(예전 시험과 같게, 아직 결과가 안 난 최근 사건 포함) · m = 결과가 있는 사건 수(평균 등은 이것으로)
function sum(a) { const n = a.length; a = ok(a); return { n, m: a.length, mean: mean(a), med: med(a), win: win(a), trim: trim(a), loss: mean(a.filter((x) => x <= 0)) }; }

function line(name, a, { vs = null, width = 30 } = {}) {
  const s = sum(a);
  let out = name.padEnd(width) + ' n=' + String(s.n).padStart(5) + ' | 평균 ' + P(s.mean) + ' 중앙 ' + P(s.med) + ' 이김 ' + (isNaN(s.win) ? '-' : Math.round(s.win * 100)) + '% 큰10뺌 ' + P(s.trim);
  if (vs) { const v = ok(vs); out += ' | QQQ 대비 평균 ' + P(mean(v)) + ' 중앙 ' + P(med(v)); }
  console.log(out);
  return s;
}

// 해마다: key(e) = 'yyyy' 같은 묶음 이름, val(e) = 수익
function groupBy(ev, key) { const m = new Map(); for (const e of ev) { const k = key(e); if (!m.has(k)) m.set(k, []); m.get(k).push(e); } return new Map([...m].sort()); }
function byYear(ev, val, { from = null, width = 8 } = {}) {
  const out = [];
  for (const [y, es] of groupBy(ev, (e) => e.day.slice(0, 4))) { if (from && y < from) continue; const s = sum(es.map(val)); out.push([y, s]); }
  console.log(out.map(([y, s]) => y + ' ' + P(s.mean) + '(' + s.n + ')').join(' · '));
  return out;
}
// 앞뒤 절반(날짜 기준): 결과가 한쪽 반에만 몰렸는지
function halves(ev, val) { const s = [...ev].sort((a, b) => a.day.localeCompare(b.day)), h = Math.floor(s.length / 2);
  return [sum(s.slice(0, h).map(val)), sum(s.slice(h).map(val)), s.length ? s[h].day : null]; }

// 연 수익률 · 최대 낙폭 (eq = [[날짜, 값]] 또는 값 배열, 거래일 252일 = 1년)
function cagrMdd(eq) { const v = eq.map((x) => (Array.isArray(x) ? x[1] : x)); let pk = v[0], mdd = 0; for (const x of v) { pk = Math.max(pk, x); mdd = Math.min(mdd, x / pk - 1); }
  return { cagr: Math.pow(v[v.length - 1] / v[0], 252 / (v.length - 1)) - 1, mdd }; }

module.exports = { mean, med, pct, win, trim, P, ok, sum, line, groupBy, byYear, halves, cagrMdd };
