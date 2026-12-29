// 26-12-29: 제로베이스 베이스 정의 — 공통 자료판(다른 base_zero 시험이 씀)
// 미리 정한 숫자 없이 '쉼'을 정의: 오늘 종가가 넘어선 앞 꼭대기 p = 오늘 종가보다 높은 마지막 날 뒤의 최고 종가 날.
//   오른 날은 모두 꼭대기 하나를 넘음. L = 오늘 − p(쉰 날 수, 1이면 어제도 꼭대기 = 쉬지 않고 오르는 중), 깊이 D = p 뒤 최저 종가 ÷ p 종가 − 1
// 자료판 = 실제 나스닥100 구성 종목 · 날마다 한 줄(2007-02부터, 그 전 일봉 252개 이상). 모든 값은 그날 종가까지로만 계산
// 결과(그날 종가에 사서): ex60·ex126·ex252 = 같은 날 구성 종목 평균보다 더 오른 몫 · big = 1년 안에 최고 종가 2배 · tr = 추세 추종(처음 −10%, 산 뒤 최고 종가 −20%) 수익 · trx = 같은 날 구성 종목 평균 tr보다 더 번 몫
const B = require('../lib/data.js');
const S = B.stocks().series, FROM = B.members().from, DUAL = B.members().dual;
const QD = B.toD(B.market().series.QQQ), days = QD.map((r) => r.t).filter((d) => d >= FROM);
const LASTDAY = QD[QD.length - 1].t;
const D = {}, SER = {};
function build({ stop0 = 0.10, trail = 0.20 } = {}) {
  const rows = [];
  for (const t of Object.keys(S)) {
    if (DUAL[t] || !B.members().periods[t]) continue;
    const d = B.toD(S[t]), N = d.length, c = d.map((r) => r.c), v = d.map((r) => r.v); D[t] = d; SER[t] = c;
    const lr = c.map((x, i) => (i ? Math.log(x / c[i - 1]) : 0)), cs = [0], cs2 = [0], cv = [0];
    for (let i = 0; i < N; i++) { cs.push(cs[i] + lr[i]); cs2.push(cs2[i] + lr[i] ** 2); cv.push(cv[i] + v[i]); }
    const sdv = (a, b) => { const n = b - a + 1, m = (cs[b + 1] - cs[a]) / n; return Math.sqrt(Math.max(0, (cs2[b + 1] - cs2[a]) / n - m * m)); };
    const vavg = (a, b) => (cv[b + 1] - cv[a]) / (b - a + 1);
    for (let i = 252; i < N; i++) {
      if (d[i].t < FROM || !B.isMember(t, d[i].t)) continue;
      const x = c[i], o = { t, i, day: d[i].t, yr: +d[i].t.slice(0, 4), c: x };
      // 오늘까지의 상태
      o.sd = sdv(i - 251, i); o.r252 = x / c[i - 252] - 1; o.r126 = x / c[i - 126] - 1; o.r63 = x / c[i - 63] - 1; o.r21 = x / c[i - 21] - 1; o.m12 = c[i - 21] / c[i - 252] - 1;
      let hi = 0, hiI = 0, lo = Infinity; for (let k = i - 252; k < i; k++) { if (c[k] > hi) { hi = c[k]; hiI = k; } if (c[k] < lo) lo = c[k]; }
      o.oh = hi / x - 1; o.hiAgo = i - hiI; o.up = x / lo - 1;            // oh: 1년 최고 종가까지 남은 거리(음수면 새 고점) · hiAgo: 1년 최고 종가가 며칠 전 · up: 1년 최저에서 얼마나 올랐나
      if (x > c[i - 1]) {
        let s = i - 1, p = i - 1, mn = c[i - 1]; while (s >= 0 && c[s] < x) { if (c[s] >= c[p]) p = s; s--; }     // s: 오늘보다 높은(같은) 마지막 날
        let loI = p; for (let k = p; k < i; k++) if (c[k] < c[loI]) loI = k; mn = c[loI];
        const L = i - p; o.L = L; o.p = p; o.piv = c[p]; o.D = 1 - mn / c[p]; o.K = p - s; o.all = s < 0;           // K: 그 꼭대기가 며칠 만의 최고 종가였나
        o.gap = x / c[p] - 1; o.day1 = x / c[i - 1] - 1; o.loPos = (loI - p) / L;                                  // loPos: 최저점 위치(0 앞쪽 · 1 뒤쪽)
        const a = Math.max(0, p - 126), a2 = Math.max(0, p - 252); let m1 = Infinity, m2 = Infinity; for (let k = a2; k <= p; k++) { if (k >= a && c[k] < m1) m1 = c[k]; if (c[k] < m2) m2 = c[k]; }
        o.A126 = c[p] / m1 - 1; o.A252 = c[p] / m2 - 1;                                                            // 쉬기 전에 오른 폭
        const sdp = sdv(Math.max(1, p - 125), p); o.Dn = -Math.log(1 - o.D) / (sdp * Math.sqrt(L));                // 깊이를 그 종목의 평소 흔들림으로 나눈 값(1쯤이면 우연한 흔들림 크기)
        if (L >= 5) { let n = 0; for (let k = p + 1; k < i; k++) if (c[k] >= (c[p] + mn) / 2) n++; o.uph = n / (L - 1);   // 쉬는 날 중 위쪽 절반에 있던 비율
          o.vr = sdv(p + 1, i - 1) / sdp; o.t10 = sdv(Math.max(1, i - 10), i - 1) / sdp; let h = 0, l = Infinity; for (let k = Math.max(p, i - 10); k < i; k++) { h = Math.max(h, d[k].h); l = Math.min(l, d[k].l); } o.rng10 = h / l - 1;
          o.volR = vavg(p + 1, i - 1) / vavg(Math.max(0, p - 49), p); }
        o.volB = v[i] / vavg(i - 50, i - 1);
      } else o.L = 0;
      // 큰 꼭대기 기준: 최근 126일(오늘 뺌) 최고 종가 날 q. age = q 뒤 거래일 · adv = q까지 126일 최저 종가에서 오른 폭 · bd = 쉬는 동안 깊이 · dep = 지금 아래로 · nh = 오늘 q를 넘음
      let q = i - 126; for (let k = i - 126; k < i; k++) if (c[k] >= c[q]) q = k;
      let qm = c[q]; for (let k = q; k < i; k++) if (c[k] < qm) qm = c[k];
      o.q = q; o.age = i - q; o.nh = x > c[q]; o.dep = 1 - x / c[q]; o.bd = 1 - qm / c[q]; o.advW = {};
      for (const w of [63, 126, 189, 252]) { let m = Infinity; for (let k = Math.max(0, q - w); k <= q; k++) if (c[k] < m) m = c[k]; o.advW[w] = c[q] / m - 1; }
      o.adv = o.advW[126];
      // 결과
      for (const h of [20, 60, 126, 252]) o['f' + h] = i + h < N ? c[i + h] / x - 1 : null;
      let mx = x, out = null; for (let j = i + 1; j < N; j++) { mx = Math.max(mx, c[j]); if (c[j] < Math.max(x * (1 - stop0), mx * (1 - trail))) { out = j; break; } }
      o.trD = (out == null ? N - 1 : out) - i; o.tr = c[i + o.trD] / x - 1; o.trOpen = out == null;
      // 빠르기: s20 = 60일 안에 −10%보다 +20%에 먼저 닿음 · s50 = 126일 안에 −15%보다 +50%에 먼저 닿음 · dn = 60일 안에 −10%에 닿음
      const race = (h, u, w) => { if (i + h >= N) return null; for (let k = i + 1; k <= i + h; k++) { if (c[k] <= x * (1 - w)) return 0; if (c[k] >= x * (1 + u)) return 1; } return 0; };
      o.s20 = race(60, 0.2, 0.1); o.s50 = race(126, 0.5, 0.15); if (i + 60 < N) { o.dn = 0; for (let k = i + 1; k <= i + 60; k++) if (c[k] <= x * 0.9) { o.dn = 1; break; } } else o.dn = null;
      if (i + 252 < N) { let m = 0; for (let k = i + 1; k <= i + 252; k++) m = Math.max(m, c[k]); o.big = m / x >= 2 ? 1 : 0; o.mx = m / x - 1; } else o.big = null;
      rows.push(o);
    }
  }
  // 같은 날 구성 종목 평균 빼기 · 같은 날 순위(1년 상승)
  const by = new Map(); for (const o of rows) { if (!by.has(o.day)) by.set(o.day, []); by.get(o.day).push(o); }
  for (const a of by.values()) {
    for (const [f, g] of [['f20', 'ex20'], ['f60', 'ex60'], ['f126', 'ex126'], ['f252', 'ex252'], ['tr', 'trx'], ['big', 'bigx']]) { let s = 0, n = 0; for (const o of a) if (o[f] != null) { s += o[f]; n++; } for (const o of a) o[g] = o[f] != null && n > 20 ? o[f] - s / n : null; }
    for (const [f, g] of [['r252', 'k252'], ['r126', 'k126'], ['m12', 'k12'], ['sd', 'ksd']]) { const z = [...a].sort((x, y) => x[f] - y[f]); z.forEach((o, k) => (o[g] = z.length > 1 ? k / (z.length - 1) : 0.5)); }
  }
  // 짝 비교: 같은 날 흔들림 순위 · 6개월 상승 순위가 둘 다 0.15 안인 다른 종목 평균보다 더 번 몫
  for (const a of by.values()) for (const o of a) { let s = 0, n = 0, s2 = 0, n2 = 0; for (const z of a) if (z !== o && Math.abs(z.ksd - o.ksd) <= 0.15 && Math.abs(z.k126 - o.k126) <= 0.15) { if (z.f126 != null) { s += z.f126; n++; } if (z.f20 != null) { s2 += z.f20; n2++; } }
    o.m126 = o.f126 != null && n >= 3 ? o.f126 - s / n : null; o.m20 = o.f20 != null && n2 >= 3 ? o.f20 - s2 / n2 : null; }
  return { rows, by };
}
module.exports = { build, D, SER, QD, LASTDAY };
