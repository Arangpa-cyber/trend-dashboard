// QQQ 하나만 사고파는 시험의 공통 틀 (26-12-30, 백지에서 전략 찾기)
// const X = require('../lib/qqq.js'); const S = X.load();                  S = { n, day, o, h, l, c, v, rf }  o · h · l · c 는 배당을 반영한 값
// const r = X.account(S, w, { cost: 0.001 });                             w[i] = i일 종가까지 보고 정한 QQQ 몫(0에서 1) → 다음 날 시가에 바꿈
// X.stat(r.eq, S, a, b) → { cagr, mdd, sh, calmar, ulcer }
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const F = path.join(__dirname, '..', 'data', 'qqq.json.gz');
function load() {
  if (!fs.existsSync(F)) throw new Error('backtest/data/qqq.json.gz 없음: python3 scripts/bt_fetch_qqq.py 로 먼저 받기');
  const J = JSON.parse(zlib.gunzipSync(fs.readFileSync(F))), R = J.rows, n = R.length, k = R.map((r) => r[6] / r[4]);
  const ir = J.irx; let p = 0; const rf = R.map((r) => { while (p + 1 < ir.length && ir[p + 1][0] <= r[0]) p++; return ir[p][1] / 100 / 252; });
  return { n, day: R.map((r) => r[0]), o: R.map((r, i) => r[1] * k[i]), h: R.map((r, i) => r[2] * k[i]), l: R.map((r, i) => r[3] * k[i]), c: R.map((r) => r[6]), v: R.map((r) => r[5]), rf };
}
// 상장 첫날(1999-03-10)부터 계좌를 돌리려고, 평균선 계산용으로만 앞에 나스닥100 지수(^NDX) 일봉을 이어 붙임(상장일 종가로 눈금을 맞춤). i0 = QQQ 상장일 자리, 거래는 i0부터
function loadWarm(back = 520) {
  const S = load(), B = require('./data.js').market().series, N = B['^NDX'].filter((r) => r[0] < S.day[0]).slice(-back), x0 = B['^NDX'].find((r) => r[0] === S.day[0]), k = S.c[0] / x0[3], ir = new Map(B['^IRX'].map((r) => [r[0], r[3]])); let y = 4.5;
  const pre = (f) => N.map(f); return { n: N.length + S.n, i0: N.length, day: [...pre((r) => r[0]), ...S.day], o: [...pre((r) => r[3] * k), ...S.o], h: [...pre((r) => r[1] * k), ...S.h], l: [...pre((r) => r[2] * k), ...S.l], c: [...pre((r) => r[3] * k), ...S.c], v: [...pre(() => 0), ...S.v], rf: [...pre((r) => (y = ir.get(r[0]) || y) / 100 / 252), ...S.rf] };
}
// 종가만 있는 자료(지수 · 프렌치 교수 자료)를 같은 모양으로: 시가가 없으니 다음 날 종가에 바꾸는 방식만 쓸 수 있음
const fromClose = (day, c, rf) => ({ n: c.length, day, o: null, h: null, l: null, c, v: null, rf });

const sma = (x, k) => { const o = Array(x.length).fill(null); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= k) s -= x[i - k]; if (i >= k - 1) o[i] = s / k; } return o; };
const rmax = (x, k) => x.map((_, i) => { let m = -Infinity; for (let j = Math.max(0, i - k + 1); j <= i; j++) if (x[j] > m) m = x[j]; return m; });
const rmin = (x, k) => x.map((_, i) => { let m = Infinity; for (let j = Math.max(0, i - k + 1); j <= i; j++) if (x[j] < m) m = x[j]; return m; });
const rets = (c) => c.map((x, i) => (i ? x / c[i - 1] - 1 : 0));
// k일 동안 하루 등락의 표준편차(연으로 환산, 평균은 0으로 봄)
const vol = (c, k) => { const r = rets(c), o = Array(c.length).fill(null); let s = 0; for (let i = 1; i < c.length; i++) { s += r[i] * r[i]; if (i > k) s -= r[i - k] * r[i - k]; if (i >= k) o[i] = Math.sqrt(Math.max(s, 0) / k * 252); } return o; };
const rsi = (c, k) => { const o = Array(c.length).fill(null); let u = 0, d = 0; for (let i = 1; i < c.length; i++) { const x = c[i] - c[i - 1], a = Math.max(x, 0), b = Math.max(-x, 0); if (i <= k) { u += a / k; d += b / k; } else { u += (a - u) / k; d += (b - d) / k; } if (i >= k) o[i] = u + d ? 100 * u / (u + d) : 50; } return o; };

// 실제 계좌: 주식 수와 현금을 들고 감. 정한 몫과 지금 몫의 차이가 band보다 클 때만 사고팖(0으로 가는 것은 늘 함)
//   at: 'open' 다음 날 시가(기본, 종가를 보고 정한 뒤 실제로 할 수 있는 방식) · 'close' 다음 날 종가 · 'same' 그날 종가(마감 직전에 셈해야 함)
//   tax: 해마다 실현 이익의 22%를 그해 마지막 날 냄(손실은 그해 안에서만 뺌, 평균 매입가, 기본 공제 250만 원은 뺌)
function account(S, w, { from = 0, to = S.n, cost = 0.001, band = 0.1, at = S.o ? 'open' : 'close', tax = 0, rfOn = 1 } = {}) {
  let cash = 1, sh = 0, avg = 0, real = 0, turn = 0, nt = 0, exp = 0; const eq = new Float64Array(S.n), wt = new Float64Array(S.n), wo = new Float64Array(S.n);   // wo = 그날 사고판 바로 뒤의 몫(다음 거래 시각까지 듦) · wt = 그날 종가의 몫
  const trade = (px, tgt) => { const v = cash + sh * px, cur = sh * px / v; if (tgt == null || (Math.abs(tgt - cur) <= band && !(tgt === 0 && sh > 0) && !(tgt === 1 && cur < 0.999 && cur < 1 - band))) return;
    const d = tgt * v - sh * px; if (Math.abs(d) < 1e-12) return; if (d > 0) { const buy = Math.min(d, cash / (1 + cost)), q = buy / px; avg = (avg * sh + buy * (1 + cost)) / (sh + q); sh += q; cash -= buy * (1 + cost); } else { const q = Math.min(sh, -d / px); real += q * (px * (1 - cost) - avg); cash += q * px * (1 - cost); sh -= q; if (sh < 1e-12) sh = 0; }
    turn += Math.abs(d) / v; nt++; };
  eq[from] = 1; if (at === 'same') trade(S.c[from], w[from]);
  for (let i = from + 1; i < to; i++) {
    cash *= 1 + rfOn * S.rf[i];
    if (at === 'open') trade(S.o[i], w[i - 1]); else if (at === 'close') trade(S.c[i], w[i - 1]); else trade(S.c[i], w[i]);
    { const px = at === 'open' ? S.o[i] : S.c[i]; wo[i] = sh * px / (cash + sh * px); }
    if (tax && (i === to - 1 || S.day[i + 1].slice(0, 4) !== S.day[i].slice(0, 4))) { if (real > 0) { const t = tax * real; if (cash >= t) cash -= t; else { const q = Math.min(sh, (t - cash) / S.c[i]); sh -= q; cash = Math.max(0, cash + q * S.c[i] - t); } } real = 0; }
    eq[i] = cash + sh * S.c[i]; wt[i] = sh * S.c[i] / eq[i]; exp += wt[i];
  }
  return { eq, wt, wo, from, to, turn: turn / ((to - from) / 252), nt: nt / ((to - from) / 252), exp: exp / (to - from - 1) };
}
function stat(eq, S, a, b) {
  const n = b - a - 1; let pk = eq[a], mdd = 0, s = 0, s2 = 0, ul = 0, under = 0, mu = 0;
  for (let i = a + 1; i < b; i++) { const r = eq[i] / eq[i - 1] - 1 - S.rf[i]; s += r; s2 += r * r; if (eq[i] >= pk) { pk = eq[i]; under = 0; } else mu = Math.max(mu, ++under); const d = eq[i] / pk - 1; mdd = Math.min(mdd, d); ul += d * d; }
  const m = s / n, sd = Math.sqrt(s2 / n - m * m), cagr = Math.pow(eq[b - 1] / eq[a], 252 / n) - 1;
  return { cagr, mdd, sh: sd ? m / sd * Math.sqrt(252) : 0, sd: sd * Math.sqrt(252), calmar: mdd ? cagr / -mdd : 0, ulcer: Math.sqrt(ul / n), under: mu };
}
// 현금을 섞어(또는 못 섞으면 그대로) 최대 낙폭을 lim으로 맞춘 연 수익: 낙폭이 다른 전략을 한 줄로 세우는 자
function atMdd(eq, S, a, b, lim = 0.2) {
  const f = (k) => { let v = 1, pk = 1, d = 0; for (let i = a + 1; i < b; i++) { v *= 1 + k * (eq[i] / eq[i - 1] - 1) + (1 - k) * S.rf[i]; pk = Math.max(pk, v); d = Math.min(d, v / pk - 1); } return [Math.pow(v, 252 / (b - a - 1)) - 1, -d]; };
  if (f(1)[1] <= lim) return { cagr: f(1)[0], k: 1 }; let lo = 0, hi = 1; for (let t = 0; t < 30; t++) { const m = (lo + hi) / 2; if (f(m)[1] > lim) hi = m; else lo = m; } return { cagr: f(lo)[0], k: lo };
}
// 정해진 씨앗 난수(다시 돌려도 같은 값)
const rng = (s = 1) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// 뉴이-웨스트 t: x 평균이 0과 다른가(이웃한 날의 닮음을 L일까지 셈)
function nwT(x, L = 20) { const n = x.length, m = x.reduce((a, b) => a + b, 0) / n, e = x.map((y) => y - m); let v = 0; for (let k = 0; k <= L; k++) { let g = 0; for (let i = k; i < n; i++) g += e[i] * e[i - k]; v += (k ? 2 * (1 - k / (L + 1)) : 1) * g / n; } return m / Math.sqrt(Math.max(v, 1e-18) / n); }
const P = (x, d = 1) => (x == null || isNaN(x) ? '-' : (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(d) + '%');
module.exports = { load, loadWarm, fromClose, sma, rmax, rmin, rets, vol, rsi, account, stat, atMdd, rng, nwT, P };
