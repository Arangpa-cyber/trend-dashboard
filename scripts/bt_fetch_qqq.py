"""백테스트용 QQQ 일봉 받기: 시가까지 (26-12-30, 다음 날 시가에 사고파는 시험용, 내 컴퓨터에서 실행, API 키 없음)

  python3 scripts/bt_fetch_qqq.py

만드는 것: backtest/data/qqq.json.gz (공개 저장소에 올리지 않음)
  rows = [날짜, 시가, 고가, 저가, 종가, 거래량, 배당 포함 종가], 1999-03-10(상장일)부터 / irx = [날짜, 13주 국채 금리(연 %)]
bt_fetch.py 의 일봉에는 시가가 없어서 따로 받음.
"""
import datetime as dt
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bt_fetch as bf  # noqa: E402


def fetch(sym, start):
    p1 = int(dt.datetime.fromisoformat(start).replace(tzinfo=dt.timezone.utc).timestamp())
    p2 = int(dt.datetime.now().timestamp()) + 86400
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
           f"?period1={p1}&period2={p2}&interval=1d&includeAdjustedClose=true&events=div%2Csplit")
    r = json.loads(bf.get(url, bf.UA_WEB))["chart"]["result"][0]
    q, aj = r["indicators"]["quote"][0], r["indicators"]["adjclose"][0]["adjclose"]
    now, out, bad = dt.datetime.now(bf.NY), {}, 0
    for i, t in enumerate(r["timestamp"]):
        x = [q[k][i] for k in ("open", "high", "low", "close")]
        d = dt.datetime.fromtimestamp(t, bf.NY).date().isoformat()
        if None in x or aj[i] is None or (d == now.date().isoformat() and now.hour < 20):
            bad += 1
            continue
        out[d] = [d, *map(bf.px, x), int(q["volume"][i] or 0), bf.px(aj[i])]
    return [out[d] for d in sorted(out)], bad


def main():
    rows, bad = fetch("QQQ", "1999-03-01")
    irx, _ = fetch("^IRX", "1999-01-01")
    odd = [r[0] for r in rows if not (r[3] - 0.011 <= min(r[1], r[4]) and max(r[1], r[4]) <= r[2] + 0.011)]
    bf.write_gz(os.path.join(bf.DATA, "qqq.json.gz"),
                {"fetched": dt.datetime.now(bf.KST).isoformat(timespec="minutes"), "rows": rows, "irx": [[r[0], r[4]] for r in irx]})
    print(f"QQQ {len(rows)}일 {rows[0][0]} - {rows[-1][0]} · 버린 줄 {bad} · 시가나 종가가 고가와 저가 밖인 날 {len(odd)} {odd[:8]}")
    print(f"^IRX {len(irx)}일 {irx[0][0]} - {irx[-1][0]}")


if __name__ == "__main__":
    main()
