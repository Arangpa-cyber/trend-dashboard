// "주도 산업 조건은 돌파에서 거의 차이가 없다"(26-12-05 l3_recheck · l3_cards)를 자세히 풀어 보기
//   ① RS 구간 × 주도 산업 안·밖: 주도 산업 효과가 RS 80+에서만 사라지나(RS가 이미 산업 효과를 담나)
//   ② 차이의 95% 구간(부트스트랩 2000번): "차이 없음"이 "없다"인가 "잴 수 없을 만큼 작다"인가
//   ③ 길게 들고 가면(앱 손절선, 최대 250일): 큰 승자(+50% · +100%)가 주도 산업에서 더 자주 나오나
//   ④ 산업을 정한 방법: 지금 종목(화면 UNIVERSE) 대 옛 종목(groups_old.json 초안)
//   ⑤ 예전 결과(지금 100종목 데이터 +12.2% 대 +1.9%)는 어디서 왔나: 그때 나스닥100 종목이었나
// 돌파 = 앱과 같은 2단계 베이스 돌파 · 매수 범위(피벗 +5% 안) · 시장 공격·대기 · 결과 = 60일 −10% 매매(①②④⑤), 앱 손절선(③)
// node backtest/tests/26-12-05_lead_bo_detail.js
const { world, groupsOld } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, appExit } = require('../lib/sim.js');
const { sum, mean, med, P } = require('../lib/stats.js');
const B = require('../lib/data.js');

function collect(W, long) {
  const S = state(W), EV = [], old = groupsOld().groups;
  S.scan((x) => {
    if (!x.isBO || !x.mkOk) return;
    const { t, d, i } = x; if (d[i].c > x.bo.top * 1.05) return;
    const e = { t, day: x.day, yr: x.yr, rs: x.rs, lead: x.lead, solo: x.grp === W.A.SOLO_G, grp: x.grp, src: W.name === 'new' && old[t] && !W.A.UNIVERSE.some(([, it]) => it.some(([u]) => u === t)) ? 'old' : 'now', f: fixed(d, i) };
    if (W.name === 'old') e.mem = B.isMember(t, x.day);
    if (long && e.rs != null && e.rs >= 80) { const r = appExit(W, S, t, i); e.L = r.open ? null : r.ret; e.Ld = r.days; }
    EV.push(e);
  });
  return EV;
}
const t0 = Date.now();
const OLD = collect(world('old'), false), NEW = collect(world('new'), true);
const R80 = (e) => e.rs != null && e.rs >= 80, R70 = (e) => e.rs != null && e.rs >= 70 && e.rs < 80, RLO = (e) => e.rs != null && e.rs < 70;
const v = (a, k = 'f') => a.map((e) => e[k]).filter((x) => x != null);
const cell = (a, k = 'f') => { const s = sum(v(a, k)); return `${String(s.n).padStart(4)}건 평균 ${P(s.mean)} 중앙 ${P(s.med)} 이김 ${Math.round(s.win * 100)}%`; };
const notSolo = (a) => a.filter((e) => !e.solo);   // 단독 종목(AAPL · MSTR 등)은 산업 조건이 면제라 뺌
// 부트스트랩: 평균 차이의 95% 구간
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
function ci(a, b, n = 2000) { const A = v(a), Bv = v(b), out = []; for (let k = 0; k < n; k++) { let sa = 0, sb = 0; for (let j = 0; j < A.length; j++) sa += A[Math.floor(rnd() * A.length)]; for (let j = 0; j < Bv.length; j++) sb += Bv[Math.floor(rnd() * Bv.length)]; out.push(sa / A.length - sb / Bv.length); }
  out.sort((x, y) => x - y); return `${P(mean(A) - mean(Bv))} (95% 구간 ${P(out[Math.floor(n * 0.025)])}에서 ${P(out[Math.floor(n * 0.975)])})`; }

const PER = [
  ['old  지금 100종목 21-12부터 26-11', OLD],
  ['new5 실제 구성 같은 5년', NEW.filter((e) => e.day >= '2021-12-21' && e.day <= '2026-11-13')],
  ['newA 실제 구성 2007-2018', NEW.filter((e) => e.day < '2019-01-01')],
  ['newB 실제 구성 2019-2026', NEW.filter((e) => e.day >= '2019-01-01')],
  ['new  실제 구성 전체', NEW],
];
console.log('2단계 베이스 돌파 · 매수 범위 · 시장 공격·대기 · 단독 종목 뺌 · 60일 −10% 매매');
for (const [name, E0] of PER) {
  const E = notSolo(E0);
  console.log(`\n== ${name} ==`);
  console.log('① RS 구간 × 주도 산업');
  for (const [nm, f] of [['RS 80+', R80], ['RS 70-79', R70], ['RS 70 아래', RLO], ['모든 RS', () => true]])
    console.log(`  ${nm.padEnd(9)} 안 ${cell(E.filter((e) => f(e) && e.lead))} | 밖 ${cell(E.filter((e) => f(e) && !e.lead))}`);
  console.log(`② RS 80+ 안 − 밖 평균 ${ci(E.filter((e) => R80(e) && e.lead), E.filter((e) => R80(e) && !e.lead))}`);
  console.log(`   모든 RS 안 − 밖 평균 ${ci(E.filter((e) => e.lead), E.filter((e) => !e.lead))}`);
}

console.log('\n== ③ 길게(앱 손절선, 최대 250일) · RS 80+ · 실제 구성 전체 ==');
const L = notSolo(NEW).filter(R80);
for (const [nm, a] of [['주도 산업 안', L.filter((e) => e.lead)], ['주도 산업 밖', L.filter((e) => !e.lead)]]) {
  const r = v(a, 'L');
  console.log(`  ${nm} ${cell(a, 'L')} · +50% 넘음 ${Math.round(r.filter((x) => x >= 0.5).length / r.length * 1000) / 10}% · +100% 넘음 ${Math.round(r.filter((x) => x >= 1).length / r.length * 1000) / 10}% · 들고 있은 날 중앙 ${med(a.map((e) => e.Ld))}`);
}
console.log(`  안 − 밖 평균 ${ci(L.filter((e) => e.lead).map((e) => ({ f: e.L })), L.filter((e) => !e.lead).map((e) => ({ f: e.L })))}`);
// 승자에서 거꾸로 보기(오닐식 "큰 승자 연구"): 큰 승자 중 주도 산업 몫 대 모든 돌파 중 주도 산업 몫
{ const done = L.filter((e) => e.L != null), sh = (a) => Math.round(a.filter((e) => e.lead).length / a.length * 100) + '%(' + a.length + '건)';
  console.log(`  주도 산업 몫: 모든 돌파 ${sh(done)} · +50% 넘은 승자 ${sh(done.filter((e) => e.L >= 0.5))} · +100% 넘은 승자 ${sh(done.filter((e) => e.L >= 1))} · 손절로 진 거래 ${sh(done.filter((e) => e.L < 0))}`); }

console.log('\n== ④ 산업을 정한 방법별 · RS 80+ · 실제 구성 전체 ==');
for (const [nm, s] of [['지금 종목(화면 산업)', 'now'], ['옛 종목(초안 산업)', 'old']]) {
  const a = notSolo(NEW).filter((e) => R80(e) && e.src === s);
  console.log(`  ${nm.padEnd(14)} 안 ${cell(a.filter((e) => e.lead))} | 밖 ${cell(a.filter((e) => !e.lead))}`);
}

console.log('\n== ⑤ 예전 데이터(지금 100종목 5년) · RS 80+ · 돌파하던 날 그 종목이 실제 나스닥100에 있었나 ==');
const O = notSolo(OLD).filter(R80);
for (const [nm, m] of [['있었음', true], ['아직 없었음(나중에 편입)', false]]) {
  const a = O.filter((e) => e.mem === m);
  console.log(`  ${nm.padEnd(16)} 안 ${cell(a.filter((e) => e.lead))} | 밖 ${cell(a.filter((e) => !e.lead))}`);
}
const top = O.filter((e) => !e.mem && e.lead && e.f != null).sort((a, b) => b.f - a.f).slice(0, 8);
console.log('  나중에 편입된 종목의 주도 산업 돌파 중 큰 것: ' + top.map((e) => `${e.t} ${e.day.slice(2)} ${P(e.f, 0)}`).join(' · '));
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
