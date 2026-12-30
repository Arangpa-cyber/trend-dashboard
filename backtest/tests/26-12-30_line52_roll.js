// 26-12-30: 화면에 넣은 마지막 규칙(고점이 1년 차트 밖으로 나가면 차트 안의 최고 종가부터 무조건 다시 계산)으로 돌리면 계좌가 달라지나, 파는 베이스 번호는 새 번호와 예전 번호 중 어느 쪽인가
// 앞 시험 26-12-30_line52_account.js와 신호 · 파는 규칙 · 계좌 코드가 같고 돌파선 규칙만 lib/line52.js의 roll로 바꿈(앞 시험은 고점이 1년을 넘기면 낮아질 때만 옮겼음)
// 예전 화면 = 2026-12-27부터 12-30까지의 단순 박스(200일선을 넘은 날부터 장중 최고가)
// 1) 예전 화면 · 앞 시험의 새 규칙 · 마지막 규칙: 매매 하나하나, 계좌 20%씩 · 손실 1%, 공격 때만, 베이스마다 첫 돌파만
// 2) 사는 것은 마지막 규칙 그대로, 파는 번호(첫 베이스 = 200일선까지, 둘째부터 고점 −20%)만 새 번호 대 예전 번호(index.html boxSeq)
// 결과: 예전 화면과 차이를 우연과 못 가름(나스닥100 연 −1.3%p t −0.5, S&P 500 +1.0%p t 0.6), 파는 번호도 못 가름(새 번호 쪽이 연 0.1-0.8%p 나음, t 1 미만). 숫자는 INDEX.md
// 실행: node backtest/tests/26-12-30_line52_roll.js [되풀이=100]   · 한쪽만: ... 100 new|sp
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
    const d = W.D[t], m = M200[t], i = z.i, en = d[i].c, s0 = stop === 'line' ? z.top * 0.9 : stop === 'en' ? en * 0.9 : Math.max(structStop(A, d, z.from, i - 1, z.top, true).stop, en * 0.9), R = en - s0, first = (z.xb != null ? z.xb : z.box) <= 1;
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
  const E = { '예전 화면 · 화면 손절': sig(OLD, 'st', 'old'), '새 규칙 · 돌파선 −10%': sig(NEW, 'line', 'new') }, KO = '예전 화면 · 화면 손절', KN = '새 규칙 · 돌파선 −10%';
  { const a = B.oldBox(15).filter((e) => e.rs >= 80 && (SP || e.lead) && (e.mk === 'go' || e.mk === 'wait' || (e.mk === 'stop' && e.box === 1))).map((e) => e.t + e.day + e.box + e.ret.toFixed(9)).sort().join(), b = E[KO].map((e) => e.t + e.day + e.box + e.ret.toFixed(9)).sort().join(); if (a !== b) throw new Error('지금 규칙이 앞 시험 신호와 다름'); }
  if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify(Object.fromEntries(Object.entries(E).map(([k, v]) => [k, v.map(({ h, i, exitI, ...e }) => e)]))));
  const yrs = (W.qi1 - W.qi0 + 1) / 252, C = {};
  console.log(`######## ${SP ? 'S&P 500(산업 조건 뺌)' : '나스닥100'} ${W.span()} · 되풀이 ${REP} · 구간 ${SEGS[which].map((s) => s[0]).join(' · ')}`);
  console.log(`조건에 맞은 돌파 중 돌파선 +5% 넘게 뛰어 못 산 것: 예전 화면 ${CNT.old.jump}/${CNT.old.all} · 새 규칙 ${CNT.new.jump}/${CNT.new.all}`);

  const row = (lb, X) => { if (!X.length) return console.log(`${lb}: 0건`); const r = X.map((e) => e.ret), f = X.filter((e) => e.f63 != null).map((e) => e.f63), top = [...r].sort((a, b) => b - a);
    console.log(`${lb}: ${X.length}건(한 해 ${(X.length / yrs).toFixed(1)}) 평균 ${p1(mean(r))} 큰 5건 빼면 ${p1(mean(top.slice(5)))} 가운데 ${p1(med(r))} 이김 ${Math.round(100 * r.filter((x) => x > 0).length / r.length)}% 처음 손절 ${Math.round(100 * X.filter((e) => e.hit).length / X.length)}% +50% 넘게 ${Math.round(100 * r.filter((x) => x > 0.5).length / r.length)}% 손절 폭 가운데 ${p1(med(X.map((e) => e.risk)))} | 63일 뒤 같은 날 평균보다 ${p1(mean(f))}`); };
  const alone = (X) => { const end = {}, o = []; for (const e of [...X].sort((a, b) => a.i - b.i)) if (!(e.i < end[e.t])) { o.push(e); end[e.t] = e.exitI; } return o; }; 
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
  const X0=E[KO],X1=E[KN],X2=sig({line:{roll:true}},'line','roll'),k=(e)=>e.t+e.day+e.top.toFixed(4);
  console.log('== 1. 돌파선 규칙');
  console.log('-- 매매'); row('예전 화면',X0); row('앞 시험의 새 규칙',X1); row('마지막 규칙',X2);
  { const a=new Set(X1.map(k)),b=new Set(X2.map(k)); row('예전 계산에만 있던 매수',X1.filter(e=>!b.has(k(e)))); row('다시 계산해서 새로 생긴 매수',X2.filter(e=>!a.has(k(e)))); console.log('같은 매수',X2.filter(e=>a.has(k(e))).length); }
  for (const [n,X] of [['예전 화면',X0],['앞 시험의 새 규칙',X1],['마지막 규칙',X2]]) row('이미 든 종목 신호 뺌 · '+n,alone(X));
  C['매매 수익 마지막 규칙 − 예전 화면']=compare('매매 수익 마지막 규칙 − 예전 화면',X2,X0,{which});
  for (const [sl,o] of [['20%씩',F20],['손실 1%',R1]]) { console.log('-- 계좌 '+sl); const a=say('예전 화면',many(X0,o)),b=say('앞 시험의 새 규칙',many(X1,o),a),c=many(X2,o); say('마지막 규칙(기준 예전 화면)',c,a); say('마지막 규칙(기준 앞 시험의 새 규칙)',c,b); }
  { console.log('-- 계좌 공격 때만 20%씩'); const g=(X)=>X.filter(e=>e.mk==='go'),a=say('예전 화면',many(g(X0),F20)),b=say('앞 시험의 새 규칙',many(g(X1),F20),a),c=many(g(X2),F20); say('마지막 규칙(기준 예전 화면)',c,a); say('마지막 규칙(기준 앞 시험의 새 규칙)',c,b); }
  { console.log('-- 베이스마다 첫 돌파만 20%씩'); const a=many(X0,F20); say('예전 화면',a); say('앞 시험의 새 규칙',many(sig({line:{},first:true},'line'),F20),a); say('마지막 규칙',many(sig({line:{roll:true},first:true},'line'),F20),a); }
  console.log('== 2. 파는 번호');
  // 사는 규칙은 새 돌파선, 파는 번호만 바꿔 봄
  const BSQ={}, oldN=(t,i)=>{const b=BSQ[t]||(BSQ[t]=A.boxSeq(W.D[t])); const z=b[i]; return z? z.n : 2;};
  const sigX=(f)=>{const X=sig({line:{roll:true}},'line'); return X.map(e=>({...e,xb:f(e)})).map(e=>({...e,...trade(e.t,{i:e.i,top:e.top,box:e.box,xb:e.xb,from:e.i-e.len},'line')}));};
  const N0=sigX(e=>e.box), N1=sigX(e=>oldN(e.t,e.i));
  console.log('파는 규칙이 달라지는 매수', N0.filter((e,j)=>(e.xb<=1)!==(N1[j].xb<=1)).length,'/',N0.length);
  const df=N0.map((e,j)=>[e,N1[j]]).filter(([a,b])=>(a.xb<=1)!==(b.xb<=1)); row('  그 매수를 새 번호로 팔면',df.map(z=>z[0])); row('  그 매수를 옛 번호로 팔면',df.map(z=>z[1]));
  for (const [sl,o] of [['20%씩',F20],['손실 1%',R1]]) { console.log('-- 계좌 '+sl); const a=say('예전 화면',many(E[KO],o)),b=say('새 돌파선 · 새 번호로 팔기',many(N0,o),a); say('새 돌파선 · 옛 번호로 팔기(기준 새 번호)',many(N1,o),b); }
  if (process.send) process.send(C);
}
