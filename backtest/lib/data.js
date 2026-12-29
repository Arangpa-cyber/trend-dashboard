// 백테스트 데이터 읽기 (scripts/bt_fetch.py 가 만든 backtest/data/)
// const B = require('../lib/data.js');
// B.market().series['^NDX'] · B.stocks().series.AAPL · B.membersOn('2015-06-30') · B.toD(rows)
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const DIR = path.join(__dirname, '..', 'data');
const cache = {};

function readJson(f) {
  const p = path.join(DIR, f);
  if (!fs.existsSync(p)) throw new Error(`${p} 없음: python3 scripts/${/^(sp500|ff_)/.test(f) ? 'bt_fetch_long' : 'bt_fetch'}.py 로 먼저 받기`);
  const raw = fs.readFileSync(p);
  return JSON.parse(f.endsWith('.gz') ? zlib.gunzipSync(raw) : raw);
}
const once = (f) => cache[f] || (cache[f] = readJson(f));

const market = () => once('market.json.gz');     // series: ^NDX ^IXIC QQQ ^NDXE QQQE ^IRX, adj: QQQ·QQQE 배당 포함 종가
const stocks = () => once('stocks.json.gz');     // series: 종목 → [[날짜, 고가, 저가, 종가, 거래량]]
const sp500 = () => once('sp500.json.gz');       // S&P 500: intervals 종목 → [[시작, 끝)] · series 종목 → [[날짜, 고가, 저가, 종가, 거래량]] (scripts/bt_fetch_long.py)
const members = () => once('members.json');      // periods: 종목 → [[시작, 끝)], dual: 둘째 주식 → 첫째 주식

// 그날 나스닥100 종목(같은 회사 둘째 주식 뺌). 날짜는 'yyyy-mm-dd', members().from 전이면 그때 구성을 모름
function membersOn(day) {
  const M = members();
  return Object.keys(M.periods).filter((t) => !M.dual[t] && M.periods[t].some(([s, e]) => (s === null || s <= day) && (e === null || day < e)));
}
const isMember = (t, day) => { const ps = members().periods[t]; return !!ps && ps.some(([s, e]) => (s === null || s <= day) && (e === null || day < e)); };

// 앱 함수가 쓰는 모양 {t, h, l, c, v}
const toD = (rows) => rows.map((r) => ({ t: r[0], h: r[1], l: r[2], c: r[3], v: r[4] }));

module.exports = { DIR, market, stocks, sp500, members, membersOn, isMember, toD };
