"""폭락 예고 시험용 밖 자료 받기 (26-12-30, 내 컴퓨터에서 실행, API 키 없음, 몇 초)

  python3 scripts/bt_fetch_crash.py

만드는 것: backtest/data/crash_ext.json.gz (공개 저장소에 올리지 않음)
  vix = 옵션 시장의 불안(1990부터) · tnx = 10년 국채 금리(1962부터) · irx = 13주 국채 금리(1960부터), Yahoo
  baa = 회사채(Baa) 금리 − 10년 국채 금리(1986부터), 세인트루이스 연준(FRED). 모두 [날짜, 종가]
"""
import datetime as dt
import json
import os
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bt_fetch as bf  # noqa: E402


def yahoo(sym):
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
           f"?period1=-1000000000&period2={int(dt.datetime.now().timestamp()) + 86400}&interval=1d")
    r = json.loads(bf.get(url, bf.UA_WEB))["chart"]["result"][0]
    c = r["indicators"]["quote"][0]["close"]
    z = {dt.datetime.fromtimestamp(t, bf.NY).date().isoformat(): round(x, 4) for t, x in zip(r["timestamp"], c) if x is not None}
    return [[d, z[d]] for d in sorted(z)]


def fred(sid):
    # 브라우저 이름으로 부르면 응답이 없어서 기본 이름으로 부름
    with urllib.request.urlopen(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}", timeout=30) as r:
        rows = [x.split(",") for x in r.read().decode().splitlines()[1:]]
    return [[d, float(v)] for d, v in rows if v not in ("", ".")]


def main():
    with ThreadPoolExecutor(4) as ex:
        f = {"vix": ex.submit(yahoo, "^VIX"), "tnx": ex.submit(yahoo, "^TNX"), "irx": ex.submit(yahoo, "^IRX"), "baa": ex.submit(fred, "BAA10Y")}
        out = {k: v.result() for k, v in f.items()}
    bf.write_gz(os.path.join(bf.DATA, "crash_ext.json.gz"), {"fetched": dt.datetime.now(bf.KST).isoformat(timespec="minutes"), **out})
    for k, v in out.items():
        print(f"{k} {len(v)}일 {v[0]} - {v[-1]}")


if __name__ == "__main__":
    main()
