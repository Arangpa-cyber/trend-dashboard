// 나스닥100 연말 정기 변경(26-12-21) 새 종목의 산업 정하기
// 방법 = 도움말 '편입 · 점검 규칙': 3년 일봉 전부, 최근에 무게(반감기 63거래일, 42·126일로도 확인),
//   시장은 QQQ와 100종목 동일 비중(EW100) 두 가지로 뺌, 큰 날은 빼지 않음, 6개월(126일) 안 된 종목은 참고로만.
// 함께 봄: 종목이 빠져 작아진 산업(AI 네트워크·클라우드 = LITE·NBIS)과 단독 종목 중 새 짝이 생긴 것(MAR·TSLA)
// 실행: node backtest/tests/26-12-23_new5_groups.js
const { world } = require('../lib/world.js');
const { mean } = require('../lib/stats.js');
const W = world('new'), A = W.A, SOLO = A.SOLO_G;
const ALL = A.UNIVERSE.flatMap(([, it]) => it.map(([t]) => t)).filter((t) => W.D[t]);
const GRP = {}; A.UNIVERSE.forEach(([g, it]) => it.forEach(([t]) => (GRP[t] = g)));
const days = W.Q.slice(-757).map((r) => r.t), rd = days.slice(1);
const close = {}; for (const t of [...ALL]) close[t] = new Map(W.D[t].map((r) => [r.t, r.c]));
const qm = new Map(W.Q.map((r) => [r.t, r.c]));
const retOf = (m) => { const o = {}; for (let i = 1; i < days.length; i++) { const a = m.get(days[i - 1]), b = m.get(days[i]); if (a > 0 && b > 0) o[days[i]] = b / a - 1; } return o; };
const R = {}; for (const t of ALL) R[t] = retOf(close[t]);
const MK = { QQQ: retOf(qm), EW: {} };
for (const d of rd) MK.EW[d] = mean(ALL.map((t) => R[t][d]).filter((x) => x != null));

function matrix(mk, HL, minN = 60) {
  const w = {}; rd.forEach((d, i) => (w[d] = Math.pow(0.5, (rd.length - 1 - i) / HL)));
  const E = {};
  for (const t of ALL) {
    const ds = rd.filter((d) => R[t][d] != null); if (ds.length < minN) continue;
    let sw = 0, mx = 0, my = 0; for (const d of ds) { sw += w[d]; mx += w[d] * mk[d]; my += w[d] * R[t][d]; } mx /= sw; my /= sw;
    let xx = 0, xy = 0; for (const d of ds) { xx += w[d] * (mk[d] - mx) ** 2; xy += w[d] * (mk[d] - mx) * (R[t][d] - my); }
    const b = xy / xx; E[t] = {}; for (const d of ds) E[t][d] = R[t][d] - b * mk[d];
  }
  return (a, b) => {
    if (!E[a] || !E[b]) return null;
    let sw = 0, ma = 0, mb = 0, n = 0; for (const d in E[a]) if (E[b][d] != null) { n++; sw += w[d]; ma += w[d] * E[a][d]; mb += w[d] * E[b][d]; }
    if (n < minN) return null; ma /= sw; mb /= sw;
    let va = 0, vb = 0, c = 0; for (const d in E[a]) if (E[b][d] != null) { const x = E[a][d] - ma, y = E[b][d] - mb; va += w[d] * x * x; vb += w[d] * y * y; c += w[d] * x * y; }
    return c / Math.sqrt(va * vb);
  };
}
const SET = []; for (const mk of ['EW', 'QQQ']) for (const HL of [63, 42, 126]) SET.push([mk + HL, matrix(MK[mk], HL)]);
const f = (x) => (x == null ? '  -  ' : (x >= 0 ? '+' : '') + x.toFixed(2));
const GS = A.UNIVERSE.filter(([g]) => g !== SOLO).map(([g, it]) => [g, it.map(([t]) => t)]);
const avg = (c, t, ts) => { const v = ts.filter((u) => u !== t).map((u) => c(t, u)).filter((x) => x != null); return v.length ? mean(v) : null; };

console.log(`기간 ${rd[0]} - ${rd[rd.length - 1]} (${rd.length}거래일) · 칸 = 시장(EW 동일 비중 · QQQ) + 반감기`);
for (const t of ['GM', 'HLT', 'KMB', 'MDLN', 'LITE', 'NBIS', 'MAR', 'TSLA', 'GEHC', 'NXPI']) {
  const n = rd.filter((d) => R[t][d] != null).length;
  console.log(`\n## ${t} (지금 ${GRP[t]}, ${n}일)   ${SET.map(([k]) => k.padStart(6)).join(' ')}`);
  const rows = GS.map(([g, ts]) => [g, SET.map(([, c]) => avg(c, t, ts))]).filter(([, v]) => v[0] != null).sort((a, b) => b[1][0] - a[1][0]);
  rows.slice(0, 4).concat(rows.slice(4).filter(([g]) => g === GRP[t])).forEach(([g, v]) => console.log('  산업', v.map((x) => f(x).padStart(6)).join(' '), g));
  const ps = ALL.filter((u) => u !== t).map((u) => [u, SET.map(([, c]) => c(t, u))]).filter(([, v]) => v[0] != null).sort((a, b) => b[1][0] - a[1][0]);
  ps.slice(0, 6).forEach(([u, v]) => console.log('  종목', v.map((x) => f(x).padStart(6)).join(' '), `${u} (${GRP[u]})`));
}
// ANT: 상장 한 달(22일)이라 참고로만. 시장 = QQQ, 무게 없음
const cA = matrix(MK.QQQ, 1e6, 15);
console.log('\n## ANT 참고(표본 ' + rd.filter((d) => R.ANT[d] != null).length + '일, 판단에 쓰지 않음):', GS.map(([g, ts]) => [g, avg(cA, 'ANT', ts)]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g, v]) => g + ' ' + f(v)).join(' · '));

// 산업 안 평균 상관(모든 짝): 지금 임시안과 호텔 산업을 만든 안
const inner = (parts, c) => { const v = []; for (const ts of parts) for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const x = c(ts[i], ts[j]); if (x != null) v.push(x); } return mean(v); };
const P0 = GS.map(([, ts]) => ts), drop = (P, t) => P.map((ts) => ts.filter((u) => u !== t));
const V = { '새 종목 빼고': drop(drop(P0, 'KMB'), 'MDLN'), '+KMB 필수소비재': drop(P0, 'MDLN'), '+KMB +MDLN 의료기기': P0, '+KMB +호텔(HLT·MAR)': [...drop(P0, 'MDLN'), ['HLT', 'MAR']], '+KMB +MDLN +호텔': [...P0, ['HLT', 'MAR']] };
console.log('\n산업 안 상관(EW63 · QQQ63)'); for (const [k, p] of Object.entries(V)) console.log('  ' + k.padEnd(24), f(inner(p, SET[0][1])), f(inner(p, SET[3][1])));
