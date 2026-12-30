// 돌파선 규칙(26-12-30, 확대 차트 시안과 26-12-30_line52_account.js가 같이 씀)
//   돌파선  최근 52주 최고 종가. 고점이 15거래일 넘게 묵어야 베이스, 그 전에 종가가 넘으면 고점을 옮기고 처음부터
//   시도    200일선 위에서 종가가 돌파선을 넘은 날(= 돌파한 날, 사는 날)
//   확정    종가가 돌파선 +5%를 넘은 날. 베이스가 끝나고 번호가 하나 올라가며, 확정한 날부터 다음 베이스를 셈
//   되밀림  확정 전에 종가가 돌파선 아래로 돌아오면 돌파선 · 번호 · 시작일이 그대로 이어짐(시도 때의 조금 높은 종가로 옮기지 않음)
//   번호    종가가 200일선 아래로 마감하면 0부터(다음 돌파가 1번째). 돌파선은 그대로 둠
//   1년     돌파선이 252거래일보다 묵으면 직전 252거래일 최고 종가로 낮아지기만 함(시도 중에는 그대로)
// o.roll  화면 규칙(26-12-30 사용자 결정): 고점이 1년 차트(win일)에서 나가면 차트 안의 최고 종가부터 무조건 다시 계산(시도 중이어도). index.html baseScan과 488가지로 대조해 같음
// d [{t,h,l,c}] · ma 200일선 배열 · upto 마지막 날 · 돌려줌: bases(시도가 있었던 베이스), now(마지막 날의 베이스), seq(날마다 번호)
// o.conf 확정 폭(0이면 넘는 날 바로 확정) · o.maxDD 있으면 최초 고점 종가에서 이만큼 빠진 베이스를 버리고 52주 신고가 종가부터 다시(26-12-29_base52_unify의 -35%)
function scan52(d, ma, upto = d.length - 1, o = {}) {
  const win = o.win || 252, minDays = o.minDays || 15, conf = o.conf == null ? 0.05 : o.conf, maxDD = o.maxDD || null;
  const young = !(ma && ma[upto] != null), bases = [], seq = new Array(d.length).fill(null);
  let p = 0, H = d[0].c, H0 = H, n = 0, seen = false, i0 = null, tries = [], now = null, out = false; const roll = [];
  const num = () => (young || seen ? n + 1 : Math.max(2, n + 1)), close = (i, res) => { if (tries.length) bases.push({ p, H, tries, end: i, res }); tries = []; now = null; };
  const hi = (a, b) => { let q = Math.max(0, a); for (let k = q + 1; k <= b; k++) if (d[k].c >= d[q].c) q = k; return q; };
  for (let i = 1; i <= upto; i++) {
    const c = d[i].c, rec = young || ma[i] != null, up = !rec || young || c > ma[i];
    if (rec && !young && ma[i - 1] == null) { n = 0; tries = []; }                                   // 200일선이 생긴 첫날부터 셈
    if (out) { if (c >= d[hi(i - win, i - 1)].c) { out = false; p = i; H = H0 = c; } }
    else if (o.roll && i - p >= win) { const q = hi(i - win + 1, i - 1); if (now) { now.end = i; now.res = "old"; } close(i, "old"); p = q; H = H0 = d[q].c; roll.push(i); }
    else if (!o.roll && !now && i - p > win) { const q = hi(i - win, i - 1); if (d[q].c < H) { close(i, "old"); p = q; H = H0 = d[q].c; } }
    if (!up) { n = 0; seen = true; i0 = null; if (now) { now.end = i; now.res = "ma"; now = null; } }
    else if (i0 == null) i0 = i;
    if (!out && up) {
      if (now) { if (!(c > H)) { now.end = i; now.res = "back"; now = null; } }
      else if (c > H && i - p >= minDays) { now = { i, box: num(), old: !young && !seen, end: null, res: null }; if (rec) tries.push(now); }
      if (now && c > H * (1 + conf)) { now.end = i; now.res = "ok"; close(i, "ok"); n++; p = i; H = H0 = c; }
    }
    if (!out && !now && c >= H && i - p < minDays) { p = i; H = H0 = c; }                            // 15거래일 전에 넘으면 고점을 옮김
    if (maxDD && !out && !now && c < H0 * (1 - maxDD)) { close(i, "out"); out = true; }
    if (rec) seq[i] = { n: n + (now ? 1 : 0), old: !young && !seen, under: !up, i0 };
  }
  return { roll, bases, now: { p, H, tries, inTry: !!now, n, old: !young && !seen, young, above: young || d[upto].c > ma[upto], i0, out }, seq, num: num() };
}
module.exports = { scan52 };
