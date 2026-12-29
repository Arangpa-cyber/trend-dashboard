"""긴 기간 검증 자료 받기 (내 컴퓨터에서 실행, API 키 없음) — 나스닥100 시험의 결론을 다른 종목 · 다른 시대에서 다시 보는 용도

  python3 scripts/bt_fetch_long.py      이미 받은 종목은 건너뜀(약 1,340종목, 10분에서 30분)

만드는 것 (backtest/data/ 는 공개 저장소에 올리지 않음):
  backtest/data/sp500.json.gz        S&P 500에 1996년 뒤 있었던 종목의 1990년부터 일봉 [날짜, 고가, 저가, 종가, 거래량] + 편입 · 편출 기간
                                     구성: github.com/fja05680/sp500 (MIT) · 일봉: Yahoo(분할 반영, 큰 분배는 bt_fetch 와 같은 조정)
                                     상장폐지 · 인수된 종목은 Yahoo에 없어 빠짐(시험이 해마다 빠진 비율을 찍음)
  backtest/data/ff_momentum_daily.csv  프렌치 교수 자료: 앞 1년(최근 1달 뺌) 상승 순위 10묶음의 1926년부터 하루 수익(CRSP, 상장폐지 종목 포함)
"""
import csv
import gzip
import io
import json
import os
import sys
import threading
import time
import urllib.parse
import zipfile
from queue import Empty, Queue

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bt_fetch as bf  # noqa: E402

CACHE = os.path.join(bf.DATA, "cache_sp500")     # 다시 받으려면 이 폴더를 지움
IV_URL = "https://raw.githubusercontent.com/fja05680/sp500/master/" + urllib.parse.quote("S&P 500 Ticker Intervals.csv")
FF_URL = "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/10_Portfolios_Prior_12_2_Daily_CSV.zip"
START, THREADS = "1990-01-01", 6


def worker(q):
    while True:
        try:
            t = q.get_nowait()
        except Empty:
            return
        f = os.path.join(CACHE, t + ".json")
        if os.path.exists(f):
            continue
        try:
            got = bf.yahoo(t.replace(".", "-"), START)
            z = [(r, a) for r, a in zip(got[0], got[1]) if r[3] and a[1] != 0] if got else []       # 값이 0인 날(옛 종목 오류) 뺌
            rows = bf.big_distributions([r for r, _ in z], [a for _, a in z])[0] if z else []
            json.dump(rows, open(f, "w"))
        except Exception as e:                       # 못 받은 종목은 다음 실행에서 다시
            print(f"  {t}: {e!r}"[:120], flush=True)
        time.sleep(bf.GAP)


def main():
    os.makedirs(CACHE, exist_ok=True)
    iv = {}
    for r in csv.DictReader(io.StringIO(bf.get(IV_URL, bf.UA_WEB).decode("utf-8"))):
        iv.setdefault(r["ticker"], []).append([r["start_date"], r["end_date"] or None])
    q = Queue()
    for t in sorted(iv):
        q.put(t)
    th = [threading.Thread(target=worker, args=(q,)) for _ in range(THREADS)]
    [x.start() for x in th]
    [x.join() for x in th]
    series = {}
    for t in iv:
        f = os.path.join(CACHE, t + ".json")
        rows = json.load(open(f)) if os.path.exists(f) else []
        if rows:
            series[t] = rows
    bf.write_gz(os.path.join(bf.DATA, "sp500.json.gz"), {"intervals": iv, "series": series})
    z = zipfile.ZipFile(io.BytesIO(bf.get(FF_URL, bf.UA_WEB)))
    open(os.path.join(bf.DATA, "ff_momentum_daily.csv"), "wb").write(z.read(z.namelist()[0]))
    print(f"S&P 500 기록 {len(iv)}종목 중 일봉 {len(series)}종목 · 프렌치 자료 저장", flush=True)


if __name__ == "__main__":
    main()
