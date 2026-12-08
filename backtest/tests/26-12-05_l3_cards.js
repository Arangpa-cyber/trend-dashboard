// 3층 "고를 것"을 경향 카드로: 조건마다 크기 · 맞은 해 비율 · 틀린 해 · 앞뒤 시기(2007-2018 / 2019-2026)
// 규칙(거르는 문)으로 둘지, 참고 표시(경향)로 둘지 논의용(26-12-05 사용자: "지킬 것은 규칙, 고를 것은 경향")
// 사건: 2단계 베이스 돌파(앱과 같음) · 50일선 눌림 첫날 · 같은 상태 아무 날, 결과 = 60일 −10% 손절 매매(예전 시험과 같은 틀)
// 카드(A 대 B, 나머지 조건은 지금 3층 그대로 = RS 80+ · 공격·대기 · 매수 범위, 그 카드가 보는 조건만 풂):
//   RS 80+ 대 70-79 · 주도 산업 안 대 밖 · 시장 공격 대 방어 · 매수 범위 대 추격 · 돌파일 거래량 1.4배 이상 대 아래 ·
//   앞선 상승 30% 이상 대 아래 · 매물대 베이스 대 아님 · RS 4주 상승 대 하락 · 돌파 대 같은 상태 아무 날 · 50일선 눌림 첫날 대 아무 날
// node backtest/tests/26-12-05_l3_cards.js
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { fixed, vsQ } = require('../lib/sim.js');
const { sum, mean, P } = require('../lib/stats.js');

function collect(W) {
  const S = state(W), A = W.A, BO = [], ANY = [], P50 = [], M50 = {}, p50 = {};
  for (const t of W.TK) M50[t] = A.smaArr(W.D[t].map((r) => r.c), 50);
  S.scan((x) => {
    const { t, d, i, cls, rs, qi } = x, c = d[i].c;
    const base = { t, day: x.day, yr: x.yr, rs, lead: x.lead, mk: x.mk, f: fixed(d, i), g: vsQ(W, d, i, 60) };
    if (x.isBO) {
      p50[t] = false;
      const top = x.bo.top, dd = d.slice(Math.max(0, i + 1 - W.NS), i + 1), rs20 = (S.RSd[qi - 20] || {})[t];
      const e = { ...base, inR: c <= top * 1.05, vr: A.breakVol(dd, top, 50), runup: cls.runup, rsUp: rs != null && rs20 != null ? rs > rs20 : null, vpb: null };
      if (rs != null && rs >= 80 && x.mkOk && e.inR) { const nf = S.info(t, i); e.vpb = !!A.vpBaseOf({ cls: nf.cls, lp: nf.lp, d: dd }); }
      BO.push(e); return;
    }
    if (!x.inBuy) return;
    ANY.push(base);
    const m50 = M50[t][i], d50 = m50 ? c / m50 - 1 : null;
    const app = !(cls.pos === 'break' && !cls.chase) && !(cls.pos === 'form' && cls.near);
    if (p50[t] === false && d50 != null && d50 >= 0 && d50 <= 0.05 && app) { p50[t] = true; P50.push(base); }
  });
  return { BO, ANY, P50 };
}

const t0 = Date.now();
const X = collect(world('new'));
const R80 = (e) => e.rs != null && e.rs >= 80, R70 = (e) => e.rs != null && e.rs >= 70 && e.rs < 80, OK = (e) => e.mk === 'go' || e.mk === 'wait';
const buy = X.BO.filter((e) => e.inR && R80(e) && OK(e));          // 지금 3층에서 주도 산업 조건만 뺀 돌파
const CARDS = [
  ['RS 80+ 대 RS 70-79', X.BO.filter((e) => e.inR && OK(e) && R80(e)), X.BO.filter((e) => e.inR && OK(e) && R70(e))],
  ['RS 80+ 대 RS 70 아래', X.BO.filter((e) => e.inR && OK(e) && R80(e)), X.BO.filter((e) => e.inR && OK(e) && (e.rs == null || e.rs < 70))],
  ['주도 산업 안 대 밖', buy.filter((e) => e.lead), buy.filter((e) => !e.lead)],
  ['시장 공격 대 방어', X.BO.filter((e) => e.inR && R80(e) && e.mk === 'go'), X.BO.filter((e) => e.inR && R80(e) && e.mk === 'stop')],
  ['매수 범위 대 추격(+5% 넘음)', buy, X.BO.filter((e) => !e.inR && R80(e) && OK(e))],
  ['돌파일 거래량 1.4배+ 대 아래', buy.filter((e) => e.vr >= 1.4), buy.filter((e) => e.vr < 1.4)],
  ['앞선 상승 30%+ 대 아래', buy.filter((e) => e.runup != null && e.runup >= 0.3), buy.filter((e) => e.runup != null && e.runup < 0.3)],
  ['매물대 베이스 대 아님', buy.filter((e) => e.vpb), buy.filter((e) => e.vpb === false)],
  ['RS 4주 상승 대 하락', buy.filter((e) => e.rsUp === true), buy.filter((e) => e.rsUp === false)],
  ['돌파 대 같은 상태 아무 날', buy.filter((e) => e.lead), X.ANY],
  ['50일선 눌림 첫날 대 아무 날', X.P50, X.ANY],
];

const yrs = [...new Set(X.BO.map((e) => e.yr))].sort();
const vals = (a, k = 'f') => a.map((e) => e[k]).filter((v) => v != null);
console.log('경향 카드 · 실제 나스닥100 구성 2007-02부터 · 60일 −10% 매매 · A − B (평균 / 중앙 / 이긴 비율)');
for (const [name, a, b] of CARDS) {
  const sa = sum(vals(a)), sb = sum(vals(b));
  let up = 0, n = 0; const miss = [];
  for (const y of yrs) { const ya = vals(a.filter((e) => e.yr === y)), yb = vals(b.filter((e) => e.yr === y)); if (ya.length < 5 || yb.length < 5) continue; n++; const df = mean(ya) - mean(yb); if (df > 0) up++; else miss.push(`${y.slice(2)}(${P(df, 0)})`); }
  const half = (f, t) => { const fa = vals(a.filter((e) => e.day >= f && e.day <= t)), fb = vals(b.filter((e) => e.day >= f && e.day <= t)); return fa.length && fb.length ? P(mean(fa) - mean(fb)) : '-'; };
  console.log(`\n■ ${name}`);
  console.log(`  A n=${sa.n} 평균 ${P(sa.mean)} 중앙 ${P(sa.med)} 이김 ${Math.round(sa.win * 100)}% | B n=${sb.n} 평균 ${P(sb.mean)} 중앙 ${P(sb.med)} 이김 ${Math.round(sb.win * 100)}%`);
  console.log(`  차이 평균 ${P(sa.mean - sb.mean)} · 중앙 ${P(sa.med - sb.med)} · 이김 ${Math.round((sa.win - sb.win) * 100)}%p · QQQ 대비 60일 ${P(mean(vals(a, 'g')) - mean(vals(b, 'g')))}`);
  console.log(`  맞은 해 ${up}/${n}(둘 다 5건 넘는 해) · 틀린 해 ${miss.join(' ') || '없음'} · 2007-2018 ${half('2007', '2018-12-31')} · 2019-2026 ${half('2019', '2026-12-31')}`);
}
console.log(`\n(${Math.round((Date.now() - t0) / 1000)}초)`);
