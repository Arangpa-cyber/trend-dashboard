// 4단계: 3층 매수 후보 규칙을 새 데이터(그날 실제 나스닥100 구성, 2007-02부터)로 다시 확인
// 질문: 예전(지금 100종목, 2021-12부터) 결론이 긴 기간 · 실제 구성에서도 같은 방향인가
//   ① 주도 산업 · RS 80+ 돌파가 주도 산업 밖 · RS 70-79보다 나은가(11-19: +12.2% 대 밖 +1.9%)
//   ② 50일선 눌림: 주도 산업 안 대 밖(11-19: +11.2% 대 +0.9%)
//   ③ 1층 판정별 돌파(11-18: 대기 55% · 공격 50% · 방어 40% 이김)
//   ④ 추격 금지: 돌파 첫날 피벗 +5% 넘음(11-19: 중앙 −10.4%)
//   ⑤ 매물대 베이스(11-16: 2단계 돌파 56건 +15.6% 대 169건 +4.1%)
//   ⑥ RS 4주 상승 대 하락(11-19: 이김 57% 대 41%)
//   (200일선 아래 돌파는 여기서 못 봄: 2단계 돌파는 모두 200일선 위였음(0건). 200일선은 26-12-05_ma200_stage.js)
// 판단: old(지금 100종목 5년) · new5(같은 5년, 실제 구성) · newA(2007-2018, 찾는 구간) · newB(2019-2026, 확인 구간)에서 방향이 같을 때만 믿음
// 모의 매매 = 그날 종가에 사서 60거래일, 종가 −10% 손절(예전과 같음)
// node backtest/tests/26-12-05_l3_recheck.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, vsQ } = require('../lib/sim.js');
const { line, sum, mean, med, P, byYear } = require('../lib/stats.js');

function collect(W) {
  const S = state(W), A = W.A, EV = [];
  const M50 = {}; for (const t of W.TK) M50[t] = A.smaArr(W.D[t].map((r) => r.c), 50);
  const p50 = {};
  S.scan((x) => {
    const { t, d, i, cls, r, rs, qi } = x, c = d[i].c;
    if (x.isBO) p50[t] = false;
    if (r !== 2) return;
    const base = { t, i, day: x.day, yr: x.yr, rs, lead: x.lead, mk: x.mk, tr: fixed(d, i), f60: vsQ(W, d, i, 60) };
    if (x.isBO) {
      const top = x.bo.top, inR = c <= top * 1.05, rs20 = (S.RSd[qi - 20] || {})[t];
      let vpb = null;
      if (inR && x.mkOk) { const nf = S.info(t, i), dd = d.slice(Math.max(0, i + 1 - W.NS), i + 1); vpb = !!A.vpBaseOf({ cls: nf.cls, lp: nf.lp, d: dd }); }
      EV.push({ ...base, k: 'BO', inR, rsUp: rs != null && rs20 != null ? rs > rs20 : null, vpb });
      return;
    }
    // 돌파 뒤 60거래일 안 · RS 80+ · 공격·대기 · 이탈 아님(주도 산업 조건 없이 모으고 lead로 나눔)
    if (!(rs != null && rs >= 80 && x.mkOk && x.bo && x.sinceBO <= 60 && cls.pos !== 'out')) return;
    EV.push({ ...base, k: 'ANY' });
    const m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null;
    const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);   // 앱이 이미 돌파·임박으로 보이는 날은 빼고
    if (p50[t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[t] = true; EV.push({ ...base, k: 'P50' }); }
  });
  return EV;
}

const t0 = Date.now();
const OLD = collect(world('old')), NEW = collect(world('new'));
const PER = [
  ['old  지금 100종목 21-12부터 26-11', OLD],
  ['new5 실제 구성 같은 5년', NEW.filter((e) => e.day >= '2021-12-21' && e.day <= '2026-11-13')],
  ['newA 실제 구성 2007-2018', NEW.filter((e) => e.day < '2019-01-01')],
  ['newB 실제 구성 2019-2026', NEW.filter((e) => e.day >= '2019-01-01')],
  ['new  실제 구성 전체', NEW],
];
const W_ = 34, tr = (a) => a.map((e) => e.tr), f60 = (a) => a.map((e) => e.f60);
const show = (name, a) => line(name, tr(a), { vs: f60(a), width: W_ });
const diff = (a, b) => { const x = sum(tr(a)), y = sum(tr(b)); return `차이 평균 ${P(x.mean - y.mean)} · 중앙 ${P(x.med - y.med)} · 이김 ${Math.round((x.win - y.win) * 100)}%p`; };
const BOk = (E) => E.filter((e) => e.k === 'BO' && e.mk !== 'stop');
const R80 = (e) => e.rs != null && e.rs >= 80, R70 = (e) => e.rs != null && e.rs >= 70 && e.rs < 80;
const TOTAL = {};

for (const [name, E] of PER) {
  console.log(`\n========== ${name} ==========`);
  const bo = BOk(E).filter((e) => e.inR);
  console.log('-- ① 돌파(매수 범위) · 2단계 · 공격·대기');
  const a = bo.filter((e) => e.lead && R80(e)), b = bo.filter((e) => e.lead && R70(e)), c = bo.filter((e) => !e.lead && R80(e)), d = bo.filter((e) => !e.lead && R70(e)), lo = bo.filter((e) => e.rs == null || e.rs < 70);
  show('주도 산업 · RS 80+ (매수 후보)', a); show('주도 산업 · RS 70-79', b); show('주도 산업 밖 · RS 80+', c); show('주도 산업 밖 · RS 70-79', d); show('RS 70 아래', lo);
  console.log('   매수 후보 − 밖 RS 80+:', diff(a, c), '| 매수 후보 − 주도 산업 RS 70-79:', diff(a, b));
  TOTAL[name] = { a, c };
  console.log('-- ② 50일선 눌림 첫날 · RS 80+ · 돌파 뒤 60일 안');
  const pa = E.filter((e) => e.k === 'P50' && e.lead), pc = E.filter((e) => e.k === 'P50' && !e.lead);
  show('주도 산업 안', pa); show('주도 산업 밖', pc); console.log('   안 − 밖:', diff(pa, pc));
  const na = E.filter((e) => e.k === 'ANY' && e.lead), nc = E.filter((e) => e.k === 'ANY' && !e.lead);
  show('(기준) 같은 상태 아무 날 · 안', na); show('(기준) 같은 상태 아무 날 · 밖', nc);
  console.log('-- ③ 1층 판정별 돌파(매수 범위) · 2단계 · RS 70+');
  const all = E.filter((e) => e.k === 'BO' && e.inR && e.rs != null && e.rs >= 70);
  for (const [m, n] of [['go', '공격'], ['wait', '대기'], ['stop', '방어']]) show(n, all.filter((e) => e.mk === m));
  console.log('-- ④ 추격: 주도 산업 · RS 80+ 돌파 첫날');
  const ch = BOk(E).filter((e) => !e.inR && e.lead && R80(e)); show('피벗 +5% 안(매수 범위)', a); show('피벗 +5% 넘음(추격 금지)', ch);
  console.log('-- ⑤ 매물대 베이스 · 돌파(매수 범위) · 2단계 · 공격·대기');
  show('모든 돌파 · 매물대 베이스', bo.filter((e) => e.vpb)); show('모든 돌파 · 아님', bo.filter((e) => e.vpb === false));
  show('매수 후보 · 매물대 베이스', a.filter((e) => e.vpb)); show('매수 후보 · 아님', a.filter((e) => e.vpb === false));
  console.log('-- ⑥ RS 4주 변화 · 매수 후보 돌파');
  show('RS 4주 상승', a.filter((e) => e.rsUp === true)); show('RS 4주 하락·같음', a.filter((e) => e.rsUp === false));
}

console.log('\n== ① 해마다(실제 구성): 매수 후보 대 주도 산업 밖 RS 80+ 돌파 평균(건수) ==');
const { a, c } = TOTAL['new  실제 구성 전체'];
process.stdout.write('매수 후보   '); const ya = byYear(a, (e) => e.tr);
process.stdout.write('밖 RS 80+   '); const yc = byYear(c, (e) => e.tr);
const mc = new Map(yc.map(([y, s]) => [y, s])); let up = 0, n = 0;
for (const [y, s] of ya) { const o = mc.get(y); if (!o || !s.m || !o.m) continue; n++; if (s.mean > o.mean) up++; }
console.log(`둘 다 있는 해 ${n}개 중 매수 후보가 나은 해 ${up}개`);
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
