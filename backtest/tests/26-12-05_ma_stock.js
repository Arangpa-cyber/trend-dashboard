// 50·200일선 다시 논의(project-ma-revisit): 종목에서 200일선(단계)과 50일선은 무엇을 더해 주나
// 200일선:
//   ① RS 80+ 베이스 돌파(단계 상관없이, 매수 범위 · 공격·대기)를 추세 조건별로: 조건 없음 · 앱 2단계 · 200일선 위 · 200일선 위·상승 ·
//      와인스타인 30주(150일선 위 · 150일선 상승) · 미너비니 트렌드 템플릿(RS 빼고 7개) / 아님 쪽(200일선 아래 등)
//   ② 시스템(3층 매수 후보 = 돌파 + 50일선 눌림 · 주도 산업 · RS 80+ · 공격·대기, 앱 손절선, 자리 10개)에서 2단계 조건만 바꿔 봄
// 50일선:
//   ③ 같은 상태(2단계 · RS 80+ · 주도 산업 · 공격·대기)의 날, 50일선 위 대 아래: 60일 −10% 손절 매매의 이긴 비율(덜 털리나) · 해마다
//   ④ 50일선 눌림 첫날 대 같은 상태 아무 날(때를 알려 주나) · 손절 거리와 R(앱 손절선) 돌파 대 눌림
//   ⑤ 매수 후보 돌파의 50일선 거리(10% 넘게 뜸 대 10% 안)
// 판단: old(지금 100종목 5년) · new5(같은 5년 실제 구성) · newA(2007-2018) · newB(2019-2026) · 해마다
// node backtest/tests/26-12-05_ma_stock.js   (몇 분 걸림, --nopf 면 ② 포트폴리오 뺌)
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, vsQ, appExit, portfolio } = require('../lib/sim.js');
const { line, sum, mean, med, P } = require('../lib/stats.js');
const NOPF = process.argv.includes('--nopf');

// 추세 조건(그날 i): m = {m50, m150, m200} 배열, d = 일봉
function trend(d, i, m) {
  const c = d[i].c, a50 = m.m50[i], a150 = m.m150[i], a200 = m.m200[i];
  if (!a200 || !a150 || !m.m200[i - 20] || !m.m150[i - 20]) return null;
  let hi = -Infinity, lo = Infinity; for (let k = Math.max(0, i - 251); k <= i; k++) { hi = Math.max(hi, d[k].c); lo = Math.min(lo, d[k].c); }
  const up200 = a200 / m.m200[i - 20] - 1 > -0.01, rise200 = a200 > m.m200[i - 20], rise150 = a150 > m.m150[i - 20];
  return {
    a200: c > a200, a200up: c > a200 && up200,
    w30: c > a150 && rise150,
    tt: c > a150 && c > a200 && a150 > a200 && rise200 && a50 > a150 && a50 > a200 && c > a50 && c >= lo * 1.3 && c >= hi * 0.75,
  };
}

const FILT = {
  none: ['조건 없음', () => true],
  app: ['앱 2단계', (e) => e.r === 2],
  a200: ['200일선 위', (e) => e.tr.a200],
  a200up: ['200일선 위 · 하락 아님', (e) => e.tr.a200up],
  w30: ['150일선 위 · 상승(와인스타인)', (e) => e.tr.w30],
  tt: ['트렌드 템플릿(미너비니)', (e) => e.tr.tt],
};
const NOT = { app: ['2단계 아님', (e) => e.r !== 2], a200: ['200일선 아래', (e) => !e.tr.a200], tt: ['트렌드 템플릿 아님', (e) => !e.tr.tt] };

function collect(W, withPf) {
  const S = state(W), A = W.A, MA = {};
  for (const t of W.TK) { const cl = W.D[t].map((r) => r.c); MA[t] = { m50: A.smaArr(cl, 50), m150: A.smaArr(cl, 150), m200: A.smaArr(cl, 200) }; }
  const BO = [], DAY = [], ANY = [], P50 = [], BOapp = [];
  const bo = {}, p50 = {}, entries = {}; for (const k of Object.keys(FILT)) entries[k] = [];
  const p50f = {}; for (const k of Object.keys(FILT)) p50f[k] = {};
  S.scan((x) => {
    const { t, d, i, cls, r, rs, qi } = x, c = d[i].c, p = x.prev, m = MA[t];
    // 단계 상관없는 베이스 돌파: 어제 베이스(15일 넘은 박스) 고점을 오늘 종가가 넘음
    let isBO = false;
    if (p && p.i === i - 1 && p.cls.box) { const top = p.cls.box.top; if (d[i - 1].c <= top && c > top) { isBO = true; bo[t] = { i, top }; for (const k in p50f) p50f[k][t] = false; } }
    if (x.isBO) p50[t] = false;   // 앱(2단계) 돌파 기준 눌림(③ · ④는 앱 그대로)
    const lead = x.lead, R80 = rs != null && rs >= 80;
    const m50 = m.m50[i], d50 = m50 ? c / m50 - 1 : null;
    const base = { t, i, day: x.day, yr: x.yr, rs, r, lead, mk: x.mk };
    // ① 돌파 사건
    if (isBO && R80 && x.mkOk && c <= bo[t].top * 1.05) {
      const tr = trend(d, i, m); if (tr) BO.push({ ...base, tr, d50, f: fixed(d, i), g: vsQ(W, d, i, 60) });
    }
    // ② 시스템 진입: 돌파(매수 범위) 또는 돌파 뒤 60일 안 50일선 눌림 첫날, 주도 산업 · RS 80+ · 공격·대기 · 이탈 아님 + 추세 조건
    if (withPf && R80 && lead && x.mkOk && bo[t] && i - bo[t].i <= 60 && cls.pos !== 'out') {
      const tr = trend(d, i, m);
      if (tr) for (const [k, [, fn]] of Object.entries(FILT)) {
        const e = { ...base, tr }; if (!fn(e)) continue;
        if (isBO) { if (c <= bo[t].top * 1.05) entries[k].push({ ...base, k: 'BO' }); continue; }
        const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
        if (p50f[k][t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50f[k][t] = true; entries[k].push({ ...base, k: 'P50' }); }
      }
    }
    // ③ 같은 상태의 날(앱 2단계 · RS 80+ · 주도 산업 · 공격·대기), 50일선 위·아래
    if (r === 2 && R80 && lead && x.mkOk && d50 != null) DAY.push({ ...base, up: d50 > 0, f: fixed(d, i) });
    // ④ 3층 매수 후보 상태(inBuy): 아무 날 · 50일선 눌림 첫날 · 돌파
    if (x.inBuy) {
      if (x.isBO) { if (c <= x.bo.top * 1.05) BOapp.push({ ...base, d50, f: fixed(d, i), g: vsQ(W, d, i, 60) }); return; }
      ANY.push({ ...base, f: fixed(d, i), g: vsQ(W, d, i, 60) });
      const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
      if (p50[t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[t] = true; P50.push({ ...base, f: fixed(d, i), g: vsQ(W, d, i, 60) }); }
    }
  });
  // ④ 손절 거리 · R: 앱 처음 손절선(구조 손절선 또는 −10% 중 가까운 것), 앱 손절선으로 팔았을 때 수익 ÷ 손절 거리
  const risk = (e) => { const d = W.D[e.t], en = d[e.i].c, hs = S.info(e.t, e.i).hs; const s0 = hs && hs.stop < en ? Math.max(hs.stop, en * 0.9) : en * 0.9; return (en - s0) / en; };
  for (const e of [...BOapp, ...P50]) { e.risk = risk(e); const x = appExit(W, S, e.t, e.i); e.R = x.open ? null : x.ret / e.risk; e.ret = x.open ? null : x.ret; }
  // ② 포트폴리오: 같은 진입 묶음 × 앱 손절선(따라 올림, 최대 250일)
  const PF = {};
  if (withPf) for (const [k, E] of Object.entries(entries)) { const tr = E.map((e) => ({ t: e.t, day: e.day, rs: e.rs, j: appExit(W, S, e.t, e.i).j })); PF[k] = { n: E.length, nB: E.filter((e) => e.k === 'BO').length, pf: portfolio(W, tr, { cashRate: null }) }; }
  return { BO, DAY, ANY, P50, BOapp, PF, W };
}

const t0 = Date.now();
const OLD = collect(world('old'), false);
const NEW = collect(world('new'), !NOPF);
const cut = (X, f, t) => { const o = {}; for (const k of ['BO', 'DAY', 'ANY', 'P50', 'BOapp']) o[k] = X[k].filter((e) => (!f || e.day >= f) && (!t || e.day <= t)); return o; };
const PER = [
  ['old  지금 100종목 21-12부터 26-11', OLD],
  ['new5 실제 구성 같은 5년', cut(NEW, '2021-12-21', '2026-11-13')],
  ['newA 실제 구성 2007-2018', cut(NEW, null, '2018-12-31')],
  ['newB 실제 구성 2019-2026', cut(NEW, '2019-01-01', null)],
  ['new  실제 구성 전체', NEW],
];
const show = (name, a) => line(name, a.map((e) => e.f), { vs: a.map((e) => e.g), width: 36 });
const years = [...new Set(NEW.BO.map((e) => e.yr))].sort();
// 해마다 A − B(평균 매매 수익), 둘 다 n건 넘는 해만
function yearly(name, E, fa, fb, val = (e) => e.f, nmin = 5) {
  let up = 0, n = 0; const out = [];
  for (const y of years) { const a = E.filter((e) => e.yr === y && fa(e)).map(val).filter((v) => v != null), b = E.filter((e) => e.yr === y && fb(e)).map(val).filter((v) => v != null);
    if (a.length < nmin || b.length < nmin) { out.push(`${y.slice(2)} -`); continue; } const df = mean(a) - mean(b); n++; if (df > 0) up++; out.push(`${y.slice(2)} ${P(df)}`); }
  console.log(`  해마다 ${name}: ${out.join(' · ')} → 나은 해 ${up}/${n}`);
}

for (const [name, X] of PER) {
  console.log(`\n========== ${name} ==========`);
  console.log('-- ① RS 80+ 베이스 돌파(단계 상관없이) · 매수 범위 · 공격·대기, 60일 −10% 매매');
  for (const [k, [nm, fn]] of Object.entries(FILT)) show(nm, X.BO.filter(fn));
  for (const [, [nm, fn]] of Object.entries(NOT)) show(nm, X.BO.filter(fn));
  console.log('   주도 산업 안만:');
  for (const k of ['none', 'app', 'tt']) show('  ' + FILT[k][0], X.BO.filter((e) => e.lead && FILT[k][1](e)));
  show('  200일선 아래', X.BO.filter((e) => e.lead && !e.tr.a200));
  console.log('-- ③ 같은 상태의 날(2단계 · RS 80+ · 주도 산업 · 공격·대기), 산 날 50일선 위 대 아래');
  show('50일선 위', X.DAY.filter((e) => e.up)); show('50일선 아래', X.DAY.filter((e) => !e.up));
  console.log('-- ④ 3층 매수 후보 상태: 50일선 눌림 첫날 대 아무 날 대 돌파');
  show('50일선 눌림 첫날', X.P50); show('같은 상태 아무 날', X.ANY); show('돌파(매수 범위)', X.BOapp);
  for (const [nm, a] of [['돌파', X.BOapp], ['50일선 눌림', X.P50]]) {
    const rk = a.map((e) => e.risk), R = a.map((e) => e.R).filter((v) => v != null), rt = a.map((e) => e.ret).filter((v) => v != null);
    console.log(`   ${nm.padEnd(8)} 손절 거리 중앙 ${P(med(rk))} · 10%보다 가까움 ${Math.round(rk.filter((v) => v < 0.095).length / rk.length * 100)}% | 앱 손절선 매매 평균 ${P(mean(rt))} · R 평균 ${mean(R).toFixed(2)} · 중앙 ${med(R).toFixed(2)} (${R.length})`);
  }
  console.log('-- ⑤ 매수 후보 돌파의 50일선 거리');
  show('50일선에서 10% 넘게 뜸', X.BOapp.filter((e) => e.d50 > 0.1)); show('10% 안', X.BOapp.filter((e) => e.d50 != null && e.d50 <= 0.1));
}

console.log('\n========== 해마다(실제 구성 전체, 평균 매매 수익 차이) ==========');
const B0 = NEW.BO;
yearly('2단계 − 아님(돌파)', B0, (e) => e.r === 2, (e) => e.r !== 2);
yearly('200일선 위 − 아래(돌파)', B0, (e) => e.tr.a200, (e) => !e.tr.a200);
yearly('트렌드 템플릿 − 아님(돌파)', B0, (e) => e.tr.tt, (e) => !e.tr.tt);
yearly('2단계 − 조건 없음(돌파)', B0, (e) => e.r === 2, () => true);
yearly('50일선 위 − 아래(같은 상태의 날)', NEW.DAY, (e) => e.up, (e) => !e.up, (e) => e.f, 20);
yearly('50일선 위 − 아래 이긴 비율', NEW.DAY, (e) => e.up, (e) => !e.up, (e) => (e.f == null ? null : e.f > 0 ? 1 : 0), 20);
const ALL = [...NEW.P50.map((e) => ({ ...e, p: 1 })), ...NEW.ANY.map((e) => ({ ...e, p: 0 }))];
yearly('50일선 눌림 − 아무 날', ALL, (e) => e.p === 1, (e) => e.p === 0);

if (!NOPF) {
  console.log('\n========== ② 시스템(실제 구성 2007-2026): 3층 매수 후보의 2단계 조건만 바꿈 · 앱 손절선 · 자리 10개 · 비용 0.5% · 현금 이자 없음 ==========');
  for (const [k, [nm]] of Object.entries(FILT)) {
    const { n, nB, pf } = NEW.PF[k];
    console.log(`${nm.padEnd(26)} 진입 ${String(n).padStart(5)}(돌파 ${nB}) · 연 ${P(pf.cagr)} · 최대 낙폭 ${P(pf.mdd)} · 수익÷낙폭 ${(pf.cagr / -pf.mdd).toFixed(2)} · 투자 비율 ${Math.round(pf.inv * 100)}%`);
  }
  console.log('2007-2018 / 2019-2026 나눠서:');
  for (const [k, [nm]] of Object.entries(FILT)) {
    const eq = NEW.PF[k].pf.eq, cm = (a, b) => { const s = eq.filter(([d]) => d >= a && d <= b).map((x) => x[1]); let pk = s[0], mdd = 0; for (const v of s) { pk = Math.max(pk, v); mdd = Math.min(mdd, v / pk - 1); } return `${P(Math.pow(s[s.length - 1] / s[0], 252 / (s.length - 1)) - 1)}·${P(mdd)}`; };
    console.log(`${nm.padEnd(26)} ${cm('2007-01-01', '2018-12-31')} / ${cm('2019-01-01', '2026-12-31')}`);
  }
}
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
