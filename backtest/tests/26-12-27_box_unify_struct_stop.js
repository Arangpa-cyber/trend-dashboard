// 26-12-27: ① 3층 박스를 4층 단순 박스(200일선 위 전고점, 15거래일 이상)로 통일 + ② 구조적 손절선 버그 3개 수정 및 등급별 성과 검증
// 검증 질문:
//   1) 기존 3층 박스(26주 고점 · 깊이 35% 제한) 대 4층 단순 박스 통일안(깊이 제한 없음 대 깊이 35% 제한 · 처음부터 200일선 위인 old 구간 포함)의
//      2007-2026 실제 나스닥100 구성(new, 앞 2007-2018 · 뒤 2019-2026) 및 지금 100종목(old) 추세 추종 홀드(12-06 매도 규칙) 성적 비교
//   2) 구조적 손절선 계산 개편(돌파일 양봉 오염 제거 · 돌파 뒤 베이스 증발 버그 수정 · 피벗 아래 10일 수축 <=8% + 돌파 확정 핸들 스윙 인식) 시
//      -10% 강제 상한 비율이 기존 79-88%에서 몇 %로 내려오는지, 그리고 등급별(최적 <=8% · 양호 8-10% · 좁음 <1.5ATR · 상한 >10%)
//      건당 수익률 · R배수 · 손절률이 어떻게 갈리는지
//   3) 5자리 · 10자리 실제 계좌(빈자리 현금 이자, 왕복 비용 0.5%, 대기 절반 · 첫 박스 평소 크기):
//      구조 손절 >10% 돌파를 제외하지 않고 함께 담되 '좁은 구조 손절 우선 정렬' · '1R 위험 비례 비중(최대 20%)'을 적용했을 때의 연복리 · 최대 낙폭
// 실행: node backtest/tests/26-12-27_box_unify_struct_stop.js
const path = require('path');
const { world } = require('../lib/world.js');
const { state } = require('../lib/state.js');
const { mean, med, sum, P, cagrMdd } = require('../lib/stats.js');
const Bd = require('../lib/data.js');

const MK0 = Bd.market();
const irx = new Map(MK0.series['^IRX'].map((r) => [r[0], r[3]])), IRXD = [...irx.keys()].sort();
const RATE = new Map();
{
  let lr = 0, k = 0;
  for (const r of Bd.toD(MK0.series.QQQ)) {
    while (k < IRXD.length && IRXD[k] <= r.t) lr = irx.get(IRXD[k++]);
    RATE.set(r.t, lr);
  }
}

function calcAtr14(d) {
  const atr = new Array(d.length).fill(null);
  let s = 0;
  for (let i = 1; i < d.length; i++) {
    const tr = Math.max(d[i].h - d[i].l, Math.abs(d[i].h - d[i - 1].c), Math.abs(d[i].l - d[i - 1].c));
    s += tr;
    if (i >= 15) {
      const i0 = i - 14;
      s -= Math.max(d[i0].h - d[i0].l, Math.abs(d[i0].h - d[i0 - 1].c), Math.abs(d[i0].l - d[i0 - 1].c));
    }
    if (i >= 14) atr[i] = s / 14;
  }
  return atr;
}

// 새 통합 구조적 손절선 계산 (endI: 돌파 시에는 돌파 직전일 breakIdx - 1, 형성 중에는 오늘)
function structStopNew(A, d, fromIdx, endI, pivTop, isBreakout) {
  // 1순위: 최근 10일 오른쪽 조용한 수축 (고저폭 <= 8%, 최고가가 피벗의 94% 이상)
  if (endI - fromIdx >= 9 && endI >= 9) {
    let hi = -Infinity, lo = Infinity, li = endI - 9;
    for (let k = endI - 9; k <= endI; k++) {
      if (d[k].h > hi) hi = d[k].h;
      if (d[k].l < lo) { lo = d[k].l; li = k; }
    }
    const tight = (hi - lo) / hi;
    if (tight <= 0.08 && (!pivTop || hi >= pivTop * 0.94)) {
      return { stop: lo * 0.99, low: lo, t: d[li].t, kind: 'tight10', tight };
    }
  }
  // 2순위: 베이스 안 마지막 스윙 눌림 저점 (돌파 확정 시에는 피벗 돌파로 반등이 입증된 마지막 open 눌림도 포함)
  const sub = d.slice(0, endI + 1);
  const allSw = A.swingsOf(sub, fromIdx);
  const validSw = isBreakout ? allSw.filter((z) => !z.open || z.loI < endI) : allSw.filter((z) => !z.open);
  if (validSw.length) {
    const sw = validSw[validSw.length - 1];
    return { stop: sw.lo * 0.99, low: sw.lo, t: d[sw.loI].t, kind: 'swing', depth: sw.depth };
  }
  // 3순위: 베이스 전체 최저점
  let lo = Infinity, li = fromIdx;
  for (let k = fromIdx; k <= endI; k++) if (d[k].l < lo) { lo = d[k].l; li = k; }
  return { stop: lo * 0.99, low: lo, t: d[li].t, kind: 'bottom' };
}

function analyzeWorld(W) {
  const S = state(W), A = W.A;
  const d0 = W.Q[W.qi0].t, d1 = W.Q[W.qi1].t;
  const M200 = {}, ATR = {}, BX = {};
  for (const t of W.TK) {
    const d = W.D[t];
    M200[t] = A.smaArr(d.map((r) => r.c), 200);
    ATR[t] = calcAtr14(d);
    BX[t] = A.boxSeq(d);
  }

  function runTrade(t, i, boxNum, rawStop, oldStop) {
    const d = W.D[t], m200 = M200[t], en = d[i].c;
    const atr = ATR[t][i] || en * 0.025, atrPct = atr / en;
    const rawRisk = (en - rawStop) / en;
    const oldRawRisk = (en - oldStop) / en;
    const s0 = Math.max(rawStop, en * 0.90);
    const risk = (en - s0) / en;
    const R = en - s0;
    const first = boxNum <= 1;
    let mx = en, exitI = d.length - 1, hitStop = false;
    for (let j = i + 1; j < d.length; j++) {
      const c = d[j].c;
      mx = Math.max(mx, c);
      const curStop = first ? (mx >= en + 2 * R ? Math.max(s0, en) : s0) : Math.max(s0, mx * 0.80);
      if (c < curStop) { exitI = j; if (curStop === s0) hitStop = true; break; }
      if (m200[j] != null && c < m200[j]) { exitI = j; break; }
    }
    const ret = d[exitI].c / en - 1 - 0.005;
    const atrMult = rawRisk / atrPct;
    const grade = rawRisk > 0.10 ? 'wide' : atrMult < 1.5 ? 'tight' : rawRisk <= 0.08 ? 'opt' : 'ok';
    return {
      t, i, day: d[i].t, yr: d[i].t.slice(0, 4), exitI, hold: exitI - i,
      en, s0, risk, rawRisk, oldRawRisk, atrPct, atrMult, grade, boxNum, first,
      ret, Rmul: ret / Math.max(0.01, risk), hitStop
    };
  }

  const EV = { old3: [], boxUnifyAll: [], boxUnify35: [] };

  for (const t of W.TK) {
    const d = W.D[t], m200 = M200[t];
    let below = 0, seg = null;
    for (let i = 260; i < d.length; i++) {
      const c = d[i].c, day = d[i].t, qi = W.qIdx[day];
      const inSpan = qi != null && qi >= W.qi0 && qi <= W.qi1 && W.isMem(t, day);

      // 1) 기존 3층 26주 고점 박스 돌파 체크
      if (inSpan) {
        const mk = S.MK[qi], rs = S.RSd[qi][t];
        const rgHist = A.regimeOf(d.slice(Math.max(0, i + 1 - W.NS), i + 1));
        const stg = rgHist ? rgHist.r : null;
        const grp = W.grpOf[t] || null, lead = grp === A.SOLO_G || (grp != null && S.LEADd[qi].has(grp));
        if (stg === 2 && rs != null && rs >= 80 && lead && (mk === 'go' || mk === 'wait')) {
          let pk = Math.max(0, i - 130);
          for (let k = pk + 1; k < i; k++) if (d[k].h >= d[pk].h) pk = k;
          const L = i - pk, top = d[pk].h;
          let bot = Infinity; for (let k = pk; k < i; k++) if (d[k].l < bot) bot = d[k].l;
          const depth = (top - bot) / top;
          if (L >= 15 && depth <= 0.35 && d[i - 1].c <= top && c > top && c <= top * 1.05) {
            const clsOld = A.classify(d.slice(Math.max(0, i + 1 - W.NS), i + 1), rs);
            const oldStop = clsOld.stopLine || c * 0.85;
            const st = structStopNew(A, d, pk, i - 1, top, true);
            const bx = BX[t][i], bNum = bx && bx.n ? bx.n : 2;
            EV.old3.push({ ...runTrade(t, i, bNum, st.stop, oldStop), rs, mk, kind: st.kind });
          }
        }
      }

      // 2) 통일 단순 박스 추적 (데이터 처음부터 200일선 위인 old 구간도 피벗 추적!)
      if (m200[i] == null) continue;
      if (!(c > m200[i])) { seg = null; below++; continue; }
      if (!seg) {
        seg = { H: d[i].h, hI: i, L: d[i].l, n: 0, old: below === 0 };
        below = 0;
        continue;
      }
      if (i - seg.hI >= 15 && c > seg.H) {
        const top = seg.H, pk = seg.hI, depth = (top - seg.L) / top;
        seg.n++;
        const bNum = seg.old ? Math.max(2, seg.n) : seg.n;
        if (inSpan && c <= top * 1.05) {
          const mk = S.MK[qi], rs = S.RSd[qi][t];
          const clsNow = A.classify(d.slice(Math.max(0, i + 1 - W.NS), i + 1), rs);
          const stg = clsNow.rg ? clsNow.rg.r : null;
          const grp = W.grpOf[t] || null, lead = grp === A.SOLO_G || (grp != null && S.LEADd[qi].has(grp));
          // 공격 · 대기 + 방어 중 첫 박스(bNum === 1) 예외 포함
          const mkPass = mk === 'go' || mk === 'wait' || (mk === 'stop' && bNum === 1);
          // 2단계(또는 1·3단계에서 오늘 저항 돌파로 즉시 2단계 승격되는 경우: 종가>200일선 & 기울기>0)
          const stgPass = stg === 2 || (clsNow.rg && clsNow.rg.dist > 0 && clsNow.rg.s > 0);
          if (stgPass && rs != null && rs >= 80 && lead && mkPass) {
            const oldStop = clsNow.stopLine || c * 0.85;
            const st = structStopNew(A, d, pk, i - 1, top, true);
            const tr = { ...runTrade(t, i, bNum, st.stop, oldStop), rs, mk, depth, kind: st.kind };
            EV.boxUnifyAll.push(tr);
            if (depth <= 0.35) EV.boxUnify35.push(tr);
          }
        }
        seg.H = d[i].h; seg.hI = i; seg.L = d[i].l;
      } else if (d[i].h >= seg.H) {
        seg.H = d[i].h; seg.hI = i; seg.L = d[i].l;
      } else {
        seg.L = Math.min(seg.L, d[i].l);
      }
    }
  }

  function port(evs, slots = 5, risk1R = null, rankFn = (e) => e.rs) {
    const byDay = new Map();
    for (const e of evs) { if (!byDay.has(e.day)) byDay.set(e.day, []); byDay.get(e.day).push(e); }
    let cash = 1, pos = [], eqs = [], nT = 0, expS = 0;
    for (let qi = W.qi0; qi <= W.qi1; qi++) {
      const day = W.Q[qi].t;
      cash *= (1 + (RATE.get(day) || 0) / 100 / 252);
      const keep = [];
      for (const p of pos) {
        const i = W.idx[p.t][day];
        if (i != null && i >= p.exitI) cash += p.amt * (W.D[p.t][p.exitI].c / p.en - 0.005);
        else keep.push(p);
      }
      pos = keep;
      let mv = 0;
      for (const p of pos) {
        const i = W.idx[p.t][day];
        const px = i != null ? W.D[p.t][i].c : p.lastPx;
        p.lastPx = px; mv += p.amt * (px / p.en);
      }
      const eq = cash + mv;
      const cands = (byDay.get(day) || []).filter((e) => !pos.some((p) => p.t === e.t));
      if (cands.length && pos.length < slots) {
        cands.sort((a, b) => rankFn(b) - rankFn(a));
        for (const e of cands) {
          if (pos.length >= slots) break;
          const maxSlot = 1 / slots;
          let w = risk1R ? Math.min(maxSlot, risk1R / Math.max(0.02, e.risk)) : maxSlot;
          if (e.mk === 'wait' && !e.first) w *= 0.5;
          const amt = Math.min(cash, eq * w);
          if (amt < eq * 0.02) continue;
          cash -= amt;
          pos.push({ t: e.t, en: e.en, exitI: e.exitI, amt, lastPx: e.en });
          mv += amt; nT++;
        }
      }
      expS += mv / eq;
      eqs.push([day, cash + mv]);
    }
    const cm = cagrMdd(eqs);
    const c1 = W.name === 'new' ? cagrMdd(eqs.filter((x) => x[0] < '2019')) : null;
    const c2 = W.name === 'new' ? cagrMdd(eqs.filter((x) => x[0] >= '2019')) : null;
    return { cm, c1, c2, inv: expS / eqs.length, nT };
  }

  return { W, EV, port };
}

function printSummary(R) {
  const { W, EV, port } = R;
  console.log(`\n==================== ${W.name} (${W.span()}) ====================`);
  const line = (nm, xs) => {
    if (!xs.length) return console.log(nm.padEnd(28), 'n=0');
    const oldCap = xs.filter((e) => e.oldRawRisk > 0.10).length / xs.length;
    const newCap = xs.filter((e) => e.rawRisk > 0.10).length / xs.length;
    const win = xs.filter((e) => e.ret > 0).length / xs.length;
    const stp = xs.filter((e) => e.hitStop).length / xs.length;
    const big = xs.filter((e) => e.ret >= 0.50).length / xs.length;
    console.log(
      nm.padEnd(28),
      `n=${String(xs.length).padStart(3)} | 평균 ${P(mean(xs.map((e) => e.ret))).padStart(6)} 중앙 ${P(med(xs.map((e) => e.ret))).padStart(6)} 승률 ${Math.round(win * 100)}% 손절 ${Math.round(stp * 100)}% | 평균R +${mean(xs.map((e) => e.Rmul)).toFixed(2)}R +50%승 ${(big * 100).toFixed(1)}% | -10%상한비율: 옛 ${Math.round(oldCap * 100)}% -> 새 ${Math.round(newCap * 100)}%`
    );
  };
  line('1. 옛 3층(26주·35%)', EV.old3);
  line('2. 통일 박스(깊이제한 없음)', EV.boxUnifyAll);
  line('3. 통일 박스(깊이<=35%)', EV.boxUnify35);

  console.log('\n-- 통일 박스(깊이<=35%) 안의 구조적 손절 등급별 건당 성적 --');
  for (const [g, lb] of [['opt', '최적 (<=8% · >=1.5ATR)'], ['ok', '양호 (8-10% · >=1.5ATR)'], ['tight', '좁음 (<1.5ATR · 노이즈)'], ['wide', '상한 (>10% -> -10% 적용)']]) {
    line('  ' + lb, EV.boxUnify35.filter((e) => e.grade === g));
  }
  console.log('\n-- 통일 박스(깊이제한 없음) 안의 구조적 손절 등급별 건당 성적 --');
  for (const [g, lb] of [['opt', '최적 (<=8% · >=1.5ATR)'], ['ok', '양호 (8-10% · >=1.5ATR)'], ['tight', '좁음 (<1.5ATR · 노이즈)'], ['wide', '상한 (>10% -> -10% 적용)']]) {
    line('  ' + lb, EV.boxUnifyAll.filter((e) => e.grade === g));
  }

  const gradeRank = (e) => (e.grade === 'opt' ? 300 : e.grade === 'ok' ? 200 : e.grade === 'tight' ? 100 : 0) + e.rs;
  const pfShow = (nm, p) => {
    const base = `전체 ${P(p.cm.cagr)} / ${P(p.cm.mdd)} (${(p.cm.cagr / -p.cm.mdd).toFixed(2)})`;
    const sub = p.c1 ? ` | 07-18 ${P(p.c1.cagr)}/${P(p.c1.mdd)} | 19-26 ${P(p.c2.cagr)}/${P(p.c2.mdd)}` : '';
    console.log(nm.padEnd(36), `${base}${sub} | 비중 ${Math.round(p.inv * 100)}% · ${p.nT}건`);
  };
  console.log('\n-- 5자리 계좌 시뮬레이션 --');
  pfShow('옛 3층(26주·35%) · RS순 · 20%고정', port(EV.old3, 5, null));
  pfShow('통일 박스(<=35%) · RS순 · 20%고정', port(EV.boxUnify35, 5, null));
  pfShow('통일 박스(<=35%) · 손절등급순 · 20%고정', port(EV.boxUnify35, 5, null, gradeRank));
  pfShow('통일 박스(<=35%) · 손절등급순 · 1R=1.5%', port(EV.boxUnify35, 5, 0.015, gradeRank));
  pfShow('통일 박스(전체)  · RS순 · 20%고정', port(EV.boxUnifyAll, 5, null));
  pfShow('통일 박스(전체)  · 손절등급순 · 20%고정', port(EV.boxUnifyAll, 5, null, gradeRank));
  pfShow('통일 박스(전체)  · 손절등급순 · 1R=1.5%', port(EV.boxUnifyAll, 5, 0.015, gradeRank));
}

printSummary(analyzeWorld(world('new')));
printSummary(analyzeWorld(world('old')));
