// 26-12-30: 돌파선을 52주 최고 종가로 바꾸고 200일선 아래에서 만든 베이스까지 세면 지금 화면 규칙보다 나아지나 (확대 차트 시안의 규칙, 사용자 요청 "백테스트 먼저 해줘")
// 지금 화면 = 종가가 200일선을 넘은 날부터(또는 앞 돌파부터) 장중 최고가가 돌파선, 15거래일 넘게 지나 종가가 넘으면 돌파, 200일선 아래로 마감하면 처음부터(oldBox)
// 새 규칙   = lib/line52.js: 최근 52주(252거래일) 최고 종가가 돌파선, 고점이 15거래일 넘게 묵었고 200일선 위에서 종가가 넘으면 돌파(사는 날), +5%를 넘어야 확정,
//             확정 전에 되밀리면 돌파선 · 번호가 그대로, 200일선 아래로 마감하면 번호만 처음부터
// 바로잡음: 처음 올린 시험(커밋 da17f6e)은 5% 확정을 빠뜨려 되밀린 돌파의 조금 높은 종가를 새 돌파선으로 셌음(사용자가 LRCX 248.17 · 249.48을 보고 찾아냄). 그 규칙은 아래 '5% 확정 없이' 줄로 남김
// 돌리기 전에 정한 것
//   그대로 두는 것: 돌파선 +5% 안 · 2단계(돌파 때 200일선 위 · 오르는 중이면 승격, 화면과 같음) · RS 80+ · 주도 산업 · 1층(공격 · 대기 절반 · 방어와 대기의 1번째 예외) · 파는 규칙(12-06) · 최대 5종목 · 비용 0.5%
//   손절선 셋: 화면(구조 저점, 산 가격 −10% 상한) · 산 가격 −10% · 돌파선 −10%(시안의 선. 돌파선 +5%에서 사면 실제로는 −14%)
//   본 비교 = [지금 화면 규칙 · 화면 손절] 대 [새 규칙 · 돌파선 −10%], 그 사이를 하나씩 바꿔 어디서 차이가 나는지 봄
// 검증 질문
//   1) 매매 하나하나: 새 규칙이 산 돌파가 지금 규칙이 산 돌파보다 더 버나 · 두 규칙이 겹치는 돌파와 한쪽에만 있는 돌파
//   2) 계좌: 20%씩 · 손실 1%, 신호 20%를 무작위로 빼기 100번(같은 종목 같은 날은 두 규칙에서 같이 빠짐)
//   3) 두 가지 바꿈(종가 기준 · 52주) 중 무엇이 차이를 만드나(2 × 2) · 손절선은
//   4) 몇 번째 베이스인지가 성적을 가르나(새 번호로)
//   5) 기준을 바꿔도 같은가: 확정 폭 0 · 3 · 5 · 8%, 되밀린 뒤 다시 돌파를 언제 다시 사나(바로 · 15거래일 뒤 · 첫 돌파만), −35% 이탈(26-12-29 인수인계 문서의 규칙), 창 126 · 189 · 252 · 315일,
//      쉬는 날 10 · 15 · 20 · 25일, 3 · 8 · 10종목, 크게 기여한 5종목 빼기. 숫자를 고르려는 것이 아니라 평평한지 보는 것
//   6) S&P 500(산업 조건 뺌)에서도 같은 방향인가
//   7) (5% 확정 없는 규칙으로 한 번 돌려 본 뒤 더함) 1번째 베이스끼리만 견주면: 사용자가 말한 ADP처럼 200일선 아래에서 만든 베이스가 52주 신고가를 넘는 날 대 지금의 1번째
// 앞 시험과의 관계: 26-12-29_base52_unify는 52주 신고가 종가 + −35% 이탈 + +5% 확정 + 재돌파 15일로 다른 규칙이었고 5자리에서 화면보다 못했음 → 완전히 처음 보는 결과가 아님
// 결과(26-12-30): 계좌에서는 못 가림(나스닥100 연 −0.7%p t −0.3, S&P 500 +0.6%p t 0.3). 돌파는 두 배 가까이 늘지만 늘어난 돌파가 더 좋지는 않음, 손절선 방식도 차이 없음. 숫자는 backtest/INDEX.md
// 낙폭을 맞춘 수익 = 계좌와 현금을 섞어(필요하면 현금 이자로 빌려) 최대 낙폭을 −20%로 맞춘 연 수익
// 결과(26-12-30, 5% 확정을 넣고 다시): 계좌에서는 지금 화면과 차이를 가릴 수 없음(나스닥100 연 −1.5%p t −0.6 · S&P 500 −0.4%p t −0.2). 신호는 세 배(1,432건), 늘어난 신호가 더 좋지는 않음. 숫자는 INDEX.md
// 실행: node backtest/tests/26-12-30_line52_account.js [되풀이=100]   · 한쪽만: ... 100 new|sp [신호를 적을 파일]
const { fork } = require('child_process'), REP = +process.argv[2] || 100, nm = process.argv[3];
const { SEGS, compare, verdict } = require('../lib/periods.js'), { scan52 } = require('../lib/line52.js');
if (!nm) {
  const out = {}, go = (n) => new Promise((ok, no) => { const c = fork(__filename, [REP, n], { silent: true, execArgv: ['--max-old-space-size=6000'] }); let s = '', r = null; c.stdout.on('data', (d) => (s += d)); c.stderr.on('data', (d) => (s += d)); c.on('message', (m) => (r = m)); c.on('exit', (k) => (k ? no(new Error(n + '\n' + s)) : ok((out[n] = { s, r })))); });
  Promise.all([go('new'), go('sp')]).then(() => { console.log(out.new.s + '\n' + out.sp.s + '\n== 판정(lib/periods.js)'); for (const k of Object.keys(out.new.r)) console.log(`${k}: ${verdict(out.new.r[k], out.sp.r[k])}`); }).catch((e) => { console.error(e.message); process.exit(1); });
} else main();

function main() {
  const { med, mean } = require('../lib/stats.js'), fs = require('fs'), path = require('path'), U = require('./26-12-29_base52_unify.js'), { run, cut, irx } = require('./26-12-29_size_slots.js');
  const SP = nm === 'sp', which = SP ? 'sp' : 'ndx', B = U.build(nm, { lead: false, rsMin: 0, market: false }), { W, S, M200 } = B, Q = W.Q, A = W.A;
  const SRC = fs.readFileSync(path.join(__dirname, '26-12-27_box_unify_struct_stop.js'), 'utf8'), structStop = new Function(SRC.slice(SRC.indexOf('function structStopNew'), SRC.indexOf('function analyzeWorld')) + ';return structStopNew;')();
  const p1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1) + '%', rf = []; { let l = 0; for (let q = W.qi0; q <= W.qi1; q++) { if (irx.has(Q[q].t)) l = irx.get(Q[q].t); rf.push(l / 100 / 252); } }

  // ───── 돌파 찾기: px 'c' 종가 · 'h' 장중 최고가, win 돌파선을 찾는 거래일 수(null = 200일선을 넘은 날 · 앞 돌파부터) ─────
  // line이 있으면 lib/line52.js 규칙: gap 앞 돌파에서 이만큼 지나야 다시 사는 신호 · first 베이스마다 첫 돌파만
  const SC = new Map();
  function breaks(t, { px, win, minDays = 15, line, gap = 0, first = false }) {
    if (line) {
      const d = W.D[t], k = t + JSON.stringify(line); let r = SC.get(k); if (!r) { r = d.length < 262 ? { bases: [], now: { tries: [] } } : scan52(d, M200[t], d.length - 1, line); r.seq = null; SC.set(k, r); } const out = [];
      for (const b of [...r.bases, r.now]) b.tries.forEach((z, j) => { if (z.i < 260 || (first && j) || (gap && j && z.i - b.tries[j - 1].i < gap)) return; out.push({ i: z.i, from: b.p, top: b.H, box: z.box, len: z.i - b.p, re: j > 0 }); });
      return out;
    }
    const d = W.D[t], m = M200[t], out = []; let n = 0, seen = false, s = null, below = 0, dq = [];
    for (let i = 0; i < d.length; i++) {
      let p = null, top = null;
      if (win) { while (dq.length && dq[0] < i - win) dq.shift(); if (dq.length) { p = dq[0]; top = d[p][px]; } }       // 어제까지 win일 최고값, 같은 값이면 뒤의 날
      if (m[i] != null) {
        const c = d[i].c, up = c > m[i];
        if (win) { if (!up) { n = 0; seen = true; } else if (p != null && i - p >= minDays && c > top) { n++; out.push({ i, from: p, top, box: seen ? n : Math.max(2, n), len: i - p }); } }
        else if (i >= 260) {                                                                                            // 26-12-29_base52_unify oldBox와 같은 셈(px만 고름)
          if (!up) { s = null; below++; } else if (!s) { s = { H: d[i][px], hI: i, n: 0, old: below === 0 }; below = 0; }
          else if (i - s.hI >= minDays && c > s.H) { s.n++; out.push({ i, from: s.hI, top: s.H, box: s.old ? Math.max(2, s.n) : s.n, len: i - s.hI }); s.H = d[i][px]; s.hI = i; }
          else if (d[i][px] >= s.H) { s.H = d[i][px]; s.hI = i; }
        }
      }
      if (win) { while (dq.length && d[dq[dq.length - 1]][px] <= d[i][px]) dq.pop(); dq.push(i); }
    }
    return out.filter((z) => z.i >= 260);
  }
  // 파는 규칙(12-06): 처음 손절 · 1번째는 +2R에서 본전 · 2번째부터 산 뒤 최고 종가 −20% · 200일선 아래 마감
  function trade(t, z, stop) {
    const d = W.D[t], m = M200[t], i = z.i, en = d[i].c, s0 = stop === 'line' ? z.top * 0.9 : stop === 'en' ? en * 0.9 : Math.max(structStop(A, d, z.from, i - 1, z.top, true).stop, en * 0.9), R = en - s0, first = z.box <= 1;
    let mx = en, x = d.length - 1, hit = false;
    for (let j = i + 1; j < d.length; j++) { const c = d[j].c; mx = Math.max(mx, c); const cs = first ? (mx >= en + 2 * R ? Math.max(s0, en) : s0) : Math.max(s0, mx * 0.8); if (c < cs) { x = j; hit = cs === s0; break; } if (m[j] != null && c < m[j]) { x = j; break; } }
    return { exitI: x, exit: d[x].t, en, risk: R / en, first, hit, ret: d[x].c / en - 1 - 0.005 };
  }
  const F63 = (() => { const s = new Float64Array(Q.length), n = new Float64Array(Q.length); for (const t of W.TK) { const d = W.D[t]; for (let i = 0; i + 63 < d.length; i++) { const q = W.qIdx[d[i].t]; if (q == null || q < W.qi0 || !W.isMem(t, d[i].t)) continue; s[q] += d[i + 63].c / d[i].c - 1; n[q]++; } } return (t, i, day) => { const d = W.D[t], q = W.qIdx[day]; return i + 63 < d.length && n[q] >= 20 ? d[i + 63].c / d[i].c - 1 - s[q] / n[q] : null; }; })();
  const h = (k, r) => { let x = (r + 1) * 2654435761 >>> 0; for (const ch of k) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  const CNT = {};
  function sig(o, stop, key) {
    const out = [], ct = { all: 0, jump: 0 };
    for (const t of W.TK) for (const z of breaks(t, o)) {
      const g = B.gate(t, z.i, z.box); if (!g || g.rs < 80 || !(SP || g.lead) || !(g.mk === 'go' || g.mk === 'wait' || (g.mk === 'stop' && z.box === 1))) continue;
      ct.all++; const d = W.D[t]; if (d[z.i].c > z.top * 1.05) { ct.jump++; continue; }
      const day = d[z.i].t; out.push({ t, i: z.i, day, ...trade(t, z, stop), ...g, box: z.box, top: z.top, len: z.len, re: !!z.re, f63: F63(t, z.i, day), h: Float64Array.from({ length: REP }, (_, r) => h(t + day, r)) });
    }
    if (key) CNT[key] = ct; return out.sort((a, b) => b.rs - a.rs);
  }
  const OLD = { px: 'h', win: null }, NEW = { line: {} }, NO5 = { px: 'c', win: 252 };
  const E = { '지금 화면 · 화면 손절': sig(OLD, 'st', 'old'), '새 규칙 · 돌파선 −10%': sig(NEW, 'line', 'new') }, KO = '지금 화면 · 화면 손절', KN = '새 규칙 · 돌파선 −10%';
  { const a = B.oldBox(15).filter((e) => e.rs >= 80 && (SP || e.lead) && (e.mk === 'go' || e.mk === 'wait' || (e.mk === 'stop' && e.box === 1))).map((e) => e.t + e.day + e.box + e.ret.toFixed(9)).sort().join(), b = E[KO].map((e) => e.t + e.day + e.box + e.ret.toFixed(9)).sort().join(); if (a !== b) throw new Error('지금 규칙이 앞 시험 신호와 다름'); }
  if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify(Object.fromEntries(Object.entries(E).map(([k, v]) => [k, v.map(({ h, i, exitI, ...e }) => e)]))));
  const yrs = (W.qi1 - W.qi0 + 1) / 252, C = {};
  console.log(`######## ${SP ? 'S&P 500(산업 조건 뺌)' : '나스닥100'} ${W.span()} · 되풀이 ${REP} · 구간 ${SEGS[which].map((s) => s[0]).join(' · ')}`);
  console.log(`조건에 맞은 돌파 중 돌파선 +5% 넘게 뛰어 못 산 것: 지금 화면 ${CNT.old.jump}/${CNT.old.all} · 새 규칙 ${CNT.new.jump}/${CNT.new.all}`);

  // 1) 매매 하나하나
  const row = (lb, X) => { if (!X.length) return console.log(`${lb}: 0건`); const r = X.map((e) => e.ret), f = X.filter((e) => e.f63 != null).map((e) => e.f63), top = [...r].sort((a, b) => b - a);
    console.log(`${lb}: ${X.length}건(한 해 ${(X.length / yrs).toFixed(1)}) 평균 ${p1(mean(r))} 큰 5건 빼면 ${p1(mean(top.slice(5)))} 가운데 ${p1(med(r))} 이김 ${Math.round(100 * r.filter((x) => x > 0).length / r.length)}% 처음 손절 ${Math.round(100 * X.filter((e) => e.hit).length / X.length)}% +50% 넘게 ${Math.round(100 * r.filter((x) => x > 0.5).length / r.length)}% 손절 폭 가운데 ${p1(med(X.map((e) => e.risk)))} | 63일 뒤 같은 날 평균보다 ${p1(mean(f))}`); };
  console.log('== 1. 매매 하나하나'); for (const k in E) row(k, E[k]); row('  새 규칙의 첫 돌파', E[KN].filter((e) => !e.re)); row('  새 규칙의 다시 돌파(되밀린 뒤)', E[KN].filter((e) => e.re));
  const alone = (X) => { const end = {}, o = []; for (const e of [...X].sort((a, b) => a.i - b.i)) if (!(e.i < end[e.t])) { o.push(e); end[e.t] = e.exitI; } return o; }; console.log('-- 같은 종목을 이미 들고 있을 때 난 신호를 뺌'); for (const k in E) row(k, alone(E[k]));
  const key = (e) => e.t + e.day, so = new Set(E[KO].map(key)), NS = sig(NEW, 'st'), sn = new Set(NS.map(key)), near = (e, X) => X.some((x) => x.t === e.t && Math.abs(x.i - e.i) <= 10 && x.i !== e.i);
  console.log('-- 겹침(손절선은 둘 다 화면 방식, 베이스 정의만 다름)'); row('둘 다 산 돌파(같은 날)', E[KO].filter((e) => sn.has(key(e)))); row('지금 화면만 산 돌파', E[KO].filter((e) => !sn.has(key(e)))); row('  그중 새 규칙이 앞뒤 10거래일 안에 산 것', E[KO].filter((e) => !sn.has(key(e)) && near(e, NS))); row('새 규칙만 산 돌파', NS.filter((e) => !so.has(key(e)))); row('  그중 지금 화면이 앞뒤 10거래일 안에 산 것', NS.filter((e) => !so.has(key(e)) && near(e, E[KO])));
  C['매매 수익 새 − 지금'] = compare('매매 수익 새 규칙 − 지금 화면', E[KN], E[KO], { which }); C['63일 뒤 새 − 지금'] = compare('63일 뒤(같은 날 평균 대비) 새 규칙 − 지금 화면', E[KN], E[KO], { which, val: 'f63' });

  // 계좌
  const group = (X) => { const by = new Map(); for (const e of X) { if (!by.has(e.day)) by.set(e.day, []); by.get(e.day).push(e); } return by; };
  const mE = []; for (let q = W.qi0; q <= W.qi1; q++) if (q === W.qi1 || Q[q + 1].t.slice(0, 7) !== Q[q].t.slice(0, 7)) mE.push(q - W.qi0);
  const rets = (eq) => { const o = new Float64Array(eq.length); for (let i = 1; i < o.length; i++) o[i] = eq[i][1] / eq[i - 1][1] - 1; return o; };
  const sc = (r, k) => { let v = 1, pk = 1, dd = 0; for (let i = 1; i < r.length; i++) { v *= 1 + k * r[i] + (1 - k) * rf[i]; if (v > pk) pk = v; else if (v / pk - 1 < dd) dd = v / pk - 1; } return [Math.pow(v, 252 / (r.length - 1)) - 1, dd]; };
  const at = (r, D = 0.2) => { let a = 0, b = 4; for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (sc(r, m)[1] < -D) b = m; else a = m; } return sc(r, a)[0]; };
  const one = (X, o) => { const x = run(W, group(X), null, o), a = cut(x.eq, '0', '9999'); return { c: a[0], d: a[1], e: at(rets(x.eq)), k: x.k, u: x.used, m: mE.slice(1).map((q, j) => Math.log(x.eq[q][1] / x.eq[mE[j]][1])), g: SEGS[which].map((s) => cut(x.eq, s[1], s[2])) }; };
  const many = (X, o) => { const R = Array.from({ length: REP }, (_, r) => one(X.filter((e) => e.h[r] >= 0.2), o)); R.m = R[0].m.map((_, i) => mean(R.map((x) => x.m[i]))); return R; };
  const M = (R, f) => med(R.map(f)), diffT = (R, ref) => { const df = R.m.map((x, i) => x - ref.m[i]), a = mean(df), sd = Math.sqrt(mean(df.map((x) => (x - a) ** 2))); return [12 * a, a / (sd / Math.sqrt(df.length))]; };
  const segD = (R, ref) => SEGS[which].map((_, j) => p1(M(R, (x) => x.g[j][0]) - M(ref, (x) => x.g[j][0])) + 'p').join(' · ');
  const say = (lb, R, ref) => { let t = ''; if (ref && ref !== R) { const [a, b] = diffT(R, ref); t = ` | 기준보다 연 ${p1(a)}p(t ${b.toFixed(1)}) 구간 ${segD(R, ref)} · 나은 되풀이 수익 ${Math.round(100 * R.filter((x, i) => x.c > ref[i].c).length / REP)}% 낙폭 맞춘 수익 ${Math.round(100 * R.filter((x, i) => x.e > ref[i].e).length / REP)}%`; }
    console.log(`  ${lb}: ${p1(M(R, (x) => x.c))}/${p1(M(R, (x) => x.d))} 비율 ${M(R, (x) => x.c / -x.d).toFixed(2)} 낙폭 맞춘 수익 ${p1(M(R, (x) => x.e))} 매수 ${M(R, (x) => x.k)} 투자 ${Math.round(100 * M(R, (x) => x.u))}% | ${SEGS[which].map((_, j) => `${p1(M(R, (x) => x.g[j][0]))}/${p1(M(R, (x) => x.g[j][1]))}`).join(' · ')}${t}`); return R; };
  const F20 = { n: 5, f: 0.2 }, R1 = { n: 5, risk: 0.01, cap: 0.2 };
  console.log('== 2 · 3. 계좌(최대 5종목): 하나씩 바꿈');
  const LIST = [[KO, E[KO]], ['종가 기준만', sig({ px: 'c', win: null }, 'st')], ['52주만(장중 고가)', sig({ px: 'h', win: 252 }, 'st')], ['종가 + 52주(5% 확정 없이)', sig(NO5, 'st')], ['새 규칙(5% 확정까지) · 화면 손절', NS], ['지금 화면 · 산 가격 −10%', sig(OLD, 'en')], ['지금 화면 · 돌파선 −10%', sig(OLD, 'line')], ['새 규칙 · 산 가격 −10%', sig(NEW, 'en')], [KN, E[KN]]];
  for (const [sl, o] of [['20%씩', F20], ['손실 1%', R1]]) { console.log('-- ' + sl); let ref = null; for (const [lb, X] of LIST) { const R = many(X, o); ref = ref || R; say(lb, R, ref); } }
  console.log('-- 공격 때만 새로 사기(통일안) · 20%씩'); { const g = (X) => X.filter((e) => e.mk === 'go'), a = say(KO, many(g(E[KO]), F20)); say(KN, many(g(E[KN]), F20), a); }

  // 4) 몇 번째 베이스
  console.log('== 4. 몇 번째 베이스(파는 규칙이 1번째와 2번째부터 다름)'); for (const k in E) { console.log('-- ' + k); for (const [lb, f] of [['1번째', (e) => e.box === 1], ['2번째', (e) => e.box === 2], ['3번째', (e) => e.box === 3], ['4번째부터', (e) => e.box >= 4]]) row('  ' + lb, E[k].filter(f)); }
  C['63일 뒤 새 규칙 1번째 − 2번째부터'] = compare('63일 뒤 새 규칙 1번째 − 2번째부터', E[KN].filter((e) => e.box === 1), E[KN].filter((e) => e.box > 1), { which, val: 'f63' });

  // 7) 1번째 베이스끼리: 새 규칙의 1번째 중 고점이 200일선 아래로 내려가기 전에 만들어진 것(지금 화면은 못 그리는 돌파선)
  const F1 = E[KN].filter((e) => e.box === 1), G1 = E[KO].filter((e) => e.box === 1), under = (e) => { const d = W.D[e.t], m = M200[e.t]; for (let j = e.i - e.len; j < e.i; j++) if (m[j] != null && !(d[j].c > m[j])) return true; return false; };
  console.log('== 7. 1번째 베이스끼리(돌려 본 뒤 더한 비교)'); row('새 규칙 1번째 · 베이스가 200일선 아래를 지남(ADP 모양)', F1.filter(under)); row('새 규칙 1번째 · 200일선 위에서만 만듦', F1.filter((e) => !under(e))); row('지금 화면 1번째', G1);
  C['1번째끼리 매매 수익 새 − 지금'] = compare('1번째끼리 매매 수익 새 − 지금', F1, G1, { which }); C['1번째끼리 63일 뒤 새 − 지금'] = compare('1번째끼리 63일 뒤 새 − 지금', F1, G1, { which, val: 'f63' });
  C['ADP 모양 63일 뒤(같은 날 평균 대비)'] = compare('ADP 모양 63일 뒤(같은 날 평균 대비)', F1.filter(under), null, { which, val: 'f63' });
  { const X = [...E[KO].filter((e) => e.box > 1), ...F1].sort((a, b) => b.rs - a.rs), a = many(E[KO], F20); say('계좌 20%씩 · 지금 화면', a); say('계좌 20%씩 · 1번째만 새 규칙으로', many(X, F20), a); }

  // 5) 기준을 바꿔도 같은가
  console.log('== 5. 새 규칙 숫자를 바꿔도 같은가(20%씩, 손절은 돌파선 −10%, 기준 = 지금 화면)'); const a0 = many(E[KO], F20);
  for (const k of [0, 0.03, 0.05, 0.08]) say(`확정 폭 ${100 * k}%${k ? '' : '(넘는 날 바로 확정 = 5% 확정 없이)'}`, many(sig({ line: { conf: k } }, 'line'), F20), a0);
  for (const [lb, o] of [['다시 돌파를 5거래일 뒤부터', { gap: 5 }], ['다시 돌파를 15거래일 뒤부터', { gap: 15 }], ['다시 돌파를 30거래일 뒤부터', { gap: 30 }], ['베이스마다 첫 돌파만', { first: true }]]) say(lb, many(sig({ ...NEW, ...o }, 'line'), F20), a0);
  for (const k of [0.35, 0.5]) say(`최초 고점에서 −${100 * k}%면 버림`, many(sig({ line: { maxDD: k } }, 'line'), F20), a0);
  for (const w of [126, 189, 252, 315]) say(`창 ${w}일`, many(sig({ line: { win: w } }, 'line'), F20), a0);
  for (const k of [10, 15, 20, 25]) say(`쉬는 날 ${k}일`, many(sig({ line: { minDays: k } }, 'line'), F20), a0);
  for (const n of [3, 8, 10]) { const o = { n, f: 1 / n }, a = say(`${n}종목 지금 화면`, many(E[KO], o)); say(`${n}종목 새 규칙`, many(E[KN], o), a); }
  const top5 = (X) => { const s = {}; for (const e of X) s[e.t] = (s[e.t] || 0) + e.ret; return Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]); }, T5 = [...new Set([...top5(E[KO]), ...top5(E[KN])])], no = (X) => X.filter((e) => !T5.includes(e.t));
  { const a = say(`${T5.join(' ')} 빼고 지금 화면`, many(no(E[KO]), F20)); say('  같은 종목 빼고 새 규칙', many(no(E[KN]), F20), a); }
  if (process.send) process.send(C);
}
