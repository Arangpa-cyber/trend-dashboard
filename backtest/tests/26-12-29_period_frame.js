// 26-12-29: 통일한 기간 틀(lib/periods.js) 점검 — 새 시험의 본보기로도 씀
// 틀: 본 시험 = world('new') 나스닥100 2007년부터 전부(2007-2009 · 2010-2019 · 2020-지금) → 확인 = world('sp') 나스닥100에 없던 S&P 500 종목 1996년부터
// 검증 질문:
//   1) 앞 시험(base_zero)의 '6개월 +80% 상승 뒤 돌파'가 이 틀에서 어떤 판정을 받나(앞에서 손으로 낸 숫자 +7.5% · +1.1%와 같아야 함)
//   2) 화면 함수를 그대로 쓰는 신호(3층 단순 박스 돌파 + 12-06 파는 규칙)가 world('sp')에서도 돌아가나: RS 80 이상 돌파 − RS 80 아래 돌파
//   3) 계좌 곡선을 구간마다 나눠 보기(자리 5 · 10개)
// 산업 조건은 S&P 500 자료에 산업 분류가 없어 확인할 수 없음 → 2 · 3번은 산업 조건 없이 견주고, 산업 조건을 넣은 나스닥100은 참고로만
// 실행: node --max-old-space-size=8000 backtest/tests/26-12-29_period_frame.js
const { compare, verdict, acct } = require('../lib/periods.js');
const { world } = require('../lib/world.js');
const Bd = require('../lib/data.js');

console.log('== 1. 6개월 +80% 상승 뒤 쉼 5-40일 돌파 − +40% 못 미친 돌파 (126일, 같은 날 종목 평균 대비)');
function panel(W, min) {   // 그날 구성 종목마다 한 줄: 최근 126일 꼭대기 q · 그 앞 상승 폭 adv · 126일 뒤 수익(사라진 종목은 마지막 종가까지)
  const by = new Map(), END = W.Q[W.Q.length - 1].t;
  for (const t of W.TK) { const d = W.D[t], c = d.map((r) => r.c), L = c.length, gone = d[L - 1].t < END.slice(0, 8) + '01';
    for (let i = 252; i < L; i++) { const day = d[i].t; if (day < W.Q[W.qi0].t || !W.isMem(t, day)) continue; const f = i + 126 < L ? c[i + 126] / c[i] - 1 : gone && i < L - 1 ? c[L - 1] / c[i] - 1 : null; if (f == null) continue;
      let q = i - 126; for (let k = i - 126; k < i; k++) if (c[k] >= c[q]) q = k; let m = Infinity; for (let k = q - 126; k <= q; k++) if (c[k] < m) m = c[k];
      if (!by.has(day)) by.set(day, []); by.get(day).push({ t, day, f, age: i - q, nh: c[i] > c[q], adv: c[q] / m - 1 }); } }
  const out = []; for (const a of by.values()) { if (a.length < min) continue; const mu = a.reduce((s, o) => s + o.f, 0) / a.length; for (const o of a) if (o.nh && o.age >= 5 && o.age <= 40) out.push({ ...o, ret: o.f - mu }); }
  return out; }
{ const go = (nm, which, min) => { const Z = panel(world(nm), min), H = Z.filter((o) => o.adv >= 0.8); compare('+80% 돌파만(평균 대비)', H, null, { which }); return compare('+80% − +40% 아래', H, Z.filter((o) => o.adv < 0.4), { which }); };
  const n = go('new', 'ndx', 21), s = go('sp', 'sp', 51); console.log('→ ' + verdict(n, s)); }

console.log('\n== 2. 3층 단순 박스 돌파(2단계 · 공격 · 대기, 산업 조건 뺌, 12-06 파는 규칙, 비용 0.5%): RS 80 이상 − 아래');
const U = require('./26-12-29_base52_unify.js'), BN = U.build('new', { lead: false, rsMin: 0 }), BS = U.build('sp', { lead: false, rsMin: 0 }), EN = BN.oldBox(15), ES = BS.oldBox(15);
const hi = (E) => E.filter((e) => e.rs >= 80), lo = (E) => E.filter((e) => e.rs < 80);
{ const n = compare('RS 80 이상 − 아래', hi(EN), lo(EN)), s = compare('RS 80 이상 − 아래', hi(ES), lo(ES), { which: 'sp' }); console.log('→ ' + verdict(n, s)); }

console.log('\n== 3. 계좌를 구간마다 (연 수익/최대 낙폭)');
const BI = U.build('new'), EI = BI.oldBox(15);
for (const k of [5, 10]) { acct(`나스닥100 RS 80+ 돌파 ${k}자리`, BN.port(hi(EN), k)); acct(`  참고: 산업 조건까지 ${k}자리`, BI.port(EI, k)); acct(`S&P 500 RS 80+ 돌파 ${k}자리`, BS.port(hi(ES), k), { which: 'sp' }); }
const px = (s, a) => Bd.market().series[s].filter((r) => r[0] >= a).map((r) => [r[0], r[3]]);
acct('참고 QQQ 그냥 보유(배당 없음)', px('QQQ', Bd.members().from)); acct('참고 ^NDX 그냥 보유', px('^NDX', '1996-01-02'), { which: 'sp' });
