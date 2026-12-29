// QQQ 시험의 신호 셋과 그것을 섞는 뼈대 (26-12-30). 모두 i일 종가까지만 보고 정한 몫 w[i](0에서 1)
const X = require('./qqq.js');
// 추세: 종가가 k일 평균선 위면 1, 아래면 0. band = 선을 이만큼 넘어야 바뀜(0.02 = 2%)
function trend(S, k = 200, band = 0) { const m = X.sma(S.c, k); let s = 0; return S.c.map((x, i) => { if (m[i] == null) return 0; if (s ? x < m[i] * (1 - band) : x > m[i] * (1 + band)) s = 1 - s; return s; }); }
// 흔들림: 지난 k일 흔들림이 크면 덜 삼. 몫 = 목표 ÷ 흔들림, 1을 넘지 않음(빚 없음)
function volw(S, target = 0.16, k = 20) { const v = X.vol(S.c, k); return v.map((x) => (x == null ? 0 : Math.min(1, target / Math.max(x, 1e-6)))); }
// 되돌림: 약하게 끝난 날 사서 회복하면 팖
const ibsOf = (S) => S.c.map((x, i) => (S.h && S.h[i] > S.l[i] ? (x - S.l[i]) / (S.h[i] - S.l[i]) : 0.5));
const ENTRY = {
  ibs: (S) => { const b = ibsOf(S); return (i) => b[i] < 0.2; }, rsi: (S) => { const r = X.rsi(S.c, 2); return (i) => r[i] != null && r[i] < 10; },
  dn3: (S) => (i) => i > 3 && S.c[i] < S.c[i - 1] && S.c[i - 1] < S.c[i - 2] && S.c[i - 2] < S.c[i - 3], lo5: (S) => { const m = X.rmin(S.c, 5); return (i) => i >= 5 && S.c[i] === m[i]; } };
const EXIT = { ma5: (S) => { const m = X.sma(S.c, 5); return (i) => S.c[i] > m[i]; }, ibs8: (S) => { const b = ibsOf(S); return (i) => b[i] > 0.8; }, d5: () => (i, k) => k >= 5, d1: () => (i, k) => k >= 1 };
function dip(S, en = 'ibs', ex = 'ma5') { const E = ENTRY[en](S), Z = EXIT[ex](S); let s = 0, k = 0; return S.c.map((_, i) => { if (s) { k++; if (E(i)) { k = 0; } else if (Z(i, k)) s = 0; } else if (E(i)) { s = 1; k = 0; } return s; }); }
// 화면 1층 판정(26-12-08): 방어 = 200일선이 20일에 1% 넘게 내림 → 0 · 대기 = 1년 최고 종가 −12%에 켜고 −6% 안에 들면 끔 → 0.5 · 그 밖 1
function layer1(S) { const m = X.sma(S.c, 200), H = X.rmax(S.c, 252); let L = 0; return S.c.map((x, i) => { if (x <= H[i] * 0.88) L = 1; else if (x > H[i] * 0.94) L = 0; return i >= 219 && m[i] / m[i - 20] - 1 < -0.01 ? 0 : L ? 0.5 : 1; }); }
const zip = (f, ...a) => a[0].map((_, i) => f(...a.map((z) => z[i])));
// 고점에서 빠지면 나감: 1년 최고 종가 −x에 켜고 −off 안에 들면 끔, 켜진 동안 몫 w0
function drop(S, x = 0.12, off = x / 2, w0 = 0) { const H = X.rmax(S.c, 252); let L = 0; return S.c.map((y, i) => { if (y <= H[i] * (1 - x)) L = 1; else if (y > H[i] * (1 - off)) L = 0; return L ? w0 : 1; }); }
// 평균선 기울기: k일 평균선이 20일에 g보다 더 내리면 0
function slope(S, k = 200, g = -0.01) { const m = X.sma(S.c, k); return S.c.map((_, i) => (i >= k + 19 ? (m[i] / m[i - 20] - 1 < g ? 0 : 1) : 0)); }
// 반등한 날에만 줄이기: 몫을 줄여야 할 때 종가가 5일 평균 위로 올라올 때까지 기다림(늘리는 것은 바로). both면 늘리는 것도 5일 평균 아래로 내려온 날에만
function onBounce(S, w, both = false) { const m = X.sma(S.c, 5); let z = w[0]; return w.map((x, i) => { if (x < z) { if (S.c[i] > m[i]) z = x; } else if (x > z) { if (!both || S.c[i] < m[i]) z = x; } return z; }); }
const avg = (F) => F[0].map((_, i) => { let s = 0; for (const w of F) s += w[i]; return s / F.length; });
// 숫자 하나를 고르지 않으려고 미리 정한 숫자를 모두 씀. 추세 재는 법 셋(평균선 8 · 고점에서 빠짐 10 · 기울기 8), 흔들림 9, 되돌림 4(종가만 있는 자료는 3)
const grid = (S) => ({
  T: [100, 150, 200, 250].flatMap((k) => [0, 0.02].map((g) => trend(S, k, g))), D: [0.08, 0.1, 0.12, 0.15, 0.2].flatMap((x) => [0, 0.5].map((w) => drop(S, x, x / 2, w))), L: [100, 150, 200, 250].flatMap((k) => [0, -0.01].map((g) => slope(S, k, g))),
  V: [0.12, 0.16, 0.2].flatMap((t) => [20, 40, 60].map((k) => volw(S, t, k))), R: (S.h ? ['ibs', 'rsi', 'dn3', 'lo5'] : ['rsi', 'dn3', 'lo5']).map((e) => dip(S, e, 'ma5')) });
// 후보(바깥 자료를 보기 전에 정함). 주의: 간단안 · 마지막안의 숫자(200일 · −1% · −12%와 −6%)는 화면 1층에서 가져온 것이라 백지가 아님 → 진짜 백지는 lib/machine.js
//   평균안 = 추세 26개의 평균 × 흔들림 9개의 평균, 반등한 날에만 줄이기   되돌림안 = 추세 평균과 되돌림 평균 중 큰 것 × 흔들림 평균
//   간단안 = 세 질문(200일선 위? 200일선이 20일에 1% 넘게 내리지 않나? 1년 고점 −12% 래치가 꺼져 있나?)에서 '예'의 비율 × min(1, 20% ÷ 지난 40일 흔들림), 반등한 날에만 줄이기
//   마지막안(바깥 자료에서 되돌림이 거꾸로 나온 것을 보고 되돌림 · 반등 기다림을 뺌) = 간단안에서 기다림을 빼고 한 주의 마지막 거래일에만 봄 · 1층×흔들림 = 화면 1층 몫에 같은 흔들림 몫을 곱하고 한 주에 한 번
const weekly = (S, w, k = 0) => { const d = S.day.map((x) => Math.floor((Date.parse(x) / 864e5 + 3 - k) / 7)); let z = w[0]; return w.map((x, i) => { if (i + 1 < w.length && d[i + 1] !== d[i]) z = x; return z; }); };   // k = 0이면 금요일(휴일이면 그 앞 거래일), 1에서 4면 한 주를 자르는 요일을 옮김
function cand(S) { const G = grid(S), Tr = avg([avg(G.T), avg(G.D), avg(G.L)]), V = avg(G.V), R = avg(G.R), Y = avg([trend(S, 200, 0), slope(S, 200, -0.01), drop(S, 0.12, 0.06, 0)]), V2 = volw(S, 0.2, 40), mul = (x, y) => zip((p, q) => p * q, x, y);
  return { 평균안: onBounce(S, mul(Tr, V)), 되돌림안: mul(zip(Math.max, Tr, R), V), 간단안: onBounce(S, mul(Y, V2)), 마지막안: weekly(S, mul(Y, V2)), '1층×흔들림': weekly(S, mul(layer1(S), V2)), parts: { Tr, V, R, Y, V2 }, G }; }
module.exports = { trend, volw, dip, layer1, zip, ibsOf, ENTRY, EXIT, drop, slope, onBounce, weekly, avg, grid, cand };
