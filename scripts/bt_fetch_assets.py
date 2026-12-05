"""백테스트용 다른 자산 받기 (26-12-06, 빈 자리를 채권·금·원자재로 채우는 시험용, 내 컴퓨터에서 실행, API 키 없음)

  python3 scripts/bt_fetch_assets.py

만드는 것: backtest/data/assets.json.gz (공개 저장소에 올리지 않음)
  series = [날짜, 고가, 저가, 종가, 거래량], adj = 배당·이자까지 반영한 종가 [날짜, 값]
  IEF 미국 국채 7-10년 · TLT 미국 국채 20년 넘음 · SHY 미국 국채 1-3년 · GLD 금 · DBC 원자재 묶음
Yahoo 받기는 scripts/bt_fetch.py 의 yahoo() 를 그대로 씀.
"""
import datetime as dt
import gzip
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bt_fetch as bf  # noqa: E402

SYMS = ["IEF", "TLT", "SHY", "GLD", "DBC"]


def main():
    out = {"fetched": dt.datetime.now(bf.KST).isoformat(timespec="minutes"), "series": {}, "adj": {}, "info": {}}
    for s in SYMS:
        got = bf.yahoo(s)
        time.sleep(bf.GAP)
        if not got:
            print(f"  {s}: 실패", flush=True)
            continue
        rows, adj, info = got
        out["series"][s], out["adj"][s], out["info"][s] = rows, adj, info
        print(f"  {s}: {len(rows)}일 {rows[0][0]} - {rows[-1][0]} ({info.get('longName')})", flush=True)
    p = os.path.join(bf.DATA, "assets.json.gz")
    with gzip.open(p, "wt", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print("저장:", p)


if __name__ == "__main__":
    main()
