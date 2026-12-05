"""백테스트용 데이터 받기 (내 컴퓨터에서 실행, API 키 없음)

  python3 scripts/bt_fetch.py           하루 안에 받은 것은 다시 쓰고 나머지만 받음
  python3 scripts/bt_fetch.py --fresh   전부 새로 받기(분기마다 이것으로: 분할이 있으면 옛 가격이 모두 바뀜)

만드는 것 (backtest/data/ 는 공개 저장소에 올리지 않음, 데이터 회사 약관·크기 때문):
  backtest/data/market.json.gz  시장 지표 전 기간. series 형식은 data.json 과 같음 [날짜, 고가, 저가, 종가, 거래량]
                                adj = 배당까지 반영한 종가 [날짜, 값]. ^IRX 는 13주 국채 금리(연 %)
  backtest/data/stocks.json.gz  종목 일봉 START 부터: 지금 나스닥100 + 큰손 종목 + 2007년 뒤 나스닥100에 있었던 종목
  backtest/data/members.json    날짜별 나스닥100 구성(위키백과 편입·편출 표를 지금 목록에서 거꾸로 되돌림)
  backtest/MANIFEST.json        저장소에 올림: 스냅샷 이름 · 출처 · 기간 · 종목 수 · 해시 · 검사 결과
  iCloud Drive/추세 대시보드 백테스트 데이터/<스냅샷>/  위 파일 사본

티커를 손으로 맞춘 것은 backtest/ticker_map.json (이름이 바뀐 회사 · 다른 회사가 다시 쓰는 티커 · 같은 회사 두 주식).
Yahoo 일봉은 Twelve Data(화면 데이터)와 같은 값(분할만 반영, 배당 미반영)이라 앱 함수에 그대로 넣을 수 있음.
"""
import argparse
import datetime as dt
import gzip
import hashlib
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_data as bd  # noqa: E402  UNIVERSE·큰손 종목 목록 재사용

ROOT = bd.ROOT
BT = os.path.join(ROOT, "backtest")
DATA = os.path.join(BT, "data")
CACHE = os.path.join(DATA, "cache")
MAP_FILE = os.path.join(BT, "ticker_map.json")
MANIFEST = os.path.join(BT, "MANIFEST.json")
ICLOUD = os.path.expanduser("~/Library/Mobile Documents/com~apple~CloudDocs/추세 대시보드 백테스트 데이터")

MARKET_SYMS = ["^NDX", "^IXIC", "QQQ", "^NDXE", "QQQE", "^IRX"]
START = "2004-01-01"          # 종목 일봉 시작: 위키백과 구성 기록(2007-02)부터 시험하려면 앞쪽 준비(앱 470일)가 필요
WIKI_TITLE = "Historical_components_of_the_Nasdaq-100"
UA_WEB = "Mozilla/5.0"
UA_WIKI = "trend-dashboard-backtest/1.0 (personal research script)"
NY = ZoneInfo("America/New_York")
KST = ZoneInfo("Asia/Seoul")
GAP = 0.4                     # Yahoo 요청 사이 쉬는 초
DIST_CUT = 0.95               # 하루 분배가 종가의 5% 넘으면 그 전 가격을 조정(big_distributions)


def get(url, ua, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": ua})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if k == tries - 1:
                raise
            time.sleep(20 if e.code == 429 else 3)
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(3)


def px(x):
    return float(f"{x:.7g}")


def yahoo(sym, start=None):
    """Yahoo 일봉 → (rows, adj, meta). rows = [[날짜, 고가, 저가, 종가, 거래량]], 끝나지 않은 오늘 봉은 버림"""
    p1 = 0 if not start else int(dt.datetime.fromisoformat(start).replace(tzinfo=dt.timezone.utc).timestamp())
    p2 = int(time.time()) + 86400
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
           f"?period1={p1}&period2={p2}&interval=1d&includeAdjustedClose=true&events=div%2Csplit")
    raw = get(url, UA_WEB)
    if raw is None:
        return None
    res = (json.loads(raw).get("chart") or {}).get("result")
    if not res:
        return None
    r = res[0]
    meta = r.get("meta", {})
    tz = ZoneInfo(meta.get("exchangeTimezoneName") or "America/New_York")
    ts = r.get("timestamp") or []
    q = (r.get("indicators", {}).get("quote") or [{}])[0]
    aj = ((r.get("indicators", {}).get("adjclose") or [{}])[0]).get("adjclose") or [None] * len(ts)
    rows, adj, seen = [], [], set()
    for i, t in enumerate(ts):
        h, l, c, v = q["high"][i], q["low"][i], q["close"][i], q["volume"][i]
        if h is None or l is None or c is None:
            continue
        d = dt.datetime.fromtimestamp(t, tz).date().isoformat()
        if d in seen:
            continue
        seen.add(d)
        rows.append([d, px(h), px(l), px(c), int(v or 0)])
        adj.append([d, px(aj[i]) if aj[i] is not None else None])
    now = dt.datetime.now(NY)
    if rows and rows[-1][0] == now.date().isoformat() and now.hour < 20:   # 화면 서버의 drop_unfinished 와 같은 규칙
        rows.pop(), adj.pop()
    info = {k: meta.get(k) for k in ("longName", "shortName", "exchangeName", "instrumentType")}
    return rows, adj, info


def big_distributions(rows, adj, skip=()):
    """Yahoo 종가는 분할만 반영해서 특별 배당·분사·자본 환급 날에 가짜 하락이 생김(예: KDP 2018-07-10 −82%).
    배당 조정 종가 비율이 하루에 DIST_CUT 넘게 바뀐 날(분배가 그 전 종가의 5% 넘음)만 그 전 고가·저가·종가에 그 비율을 곱함.
    5% 아래 보통 배당은 화면 데이터처럼 그대로 둠"""
    ev, prev = [], None
    for i, (r, a) in enumerate(zip(rows, adj)):
        if a[1] is None or not r[3]:
            continue
        q = a[1] / r[3]
        if prev is not None and prev / q < DIST_CUT and r[0] not in skip:
            ev.append([i, r[0], round(prev / q, 4)])
        prev = q
    if not ev:
        return rows, []
    out = [list(r) for r in rows]
    for i, d, f in ev:
        for j in range(i):
            out[j][1], out[j][2], out[j][3] = px(out[j][1] * f), px(out[j][2] * f), px(out[j][3] * f)
    return out, [[d, f] for i, d, f in ev]


def cached_yahoo(sym, start, fresh):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, re.sub(r"[^A-Za-z0-9_.-]", "_", sym) + ".json")
    if not fresh and os.path.exists(f) and time.time() - os.path.getmtime(f) < 86400:
        got = json.load(open(f, encoding="utf-8"))
        if got.get("start") == start:
            return got["data"], True
    data = yahoo(sym, start)
    json.dump({"start": start, "data": data}, open(f, "w", encoding="utf-8"))
    return data, False


# ── 나스닥100 구성 ──────────────────────────────────────────────
def wiki_rows():
    raw = get(f"https://en.wikipedia.org/w/index.php?title={WIKI_TITLE}&action=raw", UA_WIKI).decode("utf-8")
    meta = json.loads(get("https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=ids%7Ctimestamp"
                          f"&format=json&titles={WIKI_TITLE}", UA_WIKI))
    rev = next(iter(meta["query"]["pages"].values()))["revisions"][0]
    tbl = raw.split('id="changes"', 1)[1].split("\n|}", 1)[0]

    def strip(s):
        s = re.sub(r"<ref[^>]*/>", "", s)
        return re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S).strip()

    def link(s):
        return re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s).strip()

    rows, bad = [], []
    for ch in tbl.split("\n|-")[1:]:
        lines = [x for x in strip(ch).split("\n") if x.startswith("|") and not x.startswith(("|-", "|}"))]
        cells = []
        for x in lines:
            cells += [c.strip() for c in x[1:].split("||")]
        if not cells or cells == [""]:
            continue
        try:
            d = dt.datetime.strptime(cells[0], "%B %d, %Y").date().isoformat()
        except ValueError:
            bad.append(cells[:5])
            continue
        cells += [""] * (6 - len(cells))
        rows.append({"date": d, "add": cells[1], "add_name": link(cells[2]),
                     "rem": cells[3], "rem_name": link(cells[4]), "why": link(cells[5])})
    return rows, bad, {"revid": rev["revid"], "time": rev["timestamp"]}


def tickers(cell):
    return [x for x in re.split(r"[,/ ]+", cell) if x]


def build_members(rows, tmap):
    """지금 목록에서 출발해 편입·편출을 거꾸로 되돌림. 기간 = [시작, 끝), 시작 None = 기록 시작(첫 행) 전부터, 끝 None = 지금까지"""
    alias = tmap["alias"]
    cur = list(bd.STOCKS) + tmap.get("current_extra", [])
    S, end = set(cur), {t: None for t in cur}
    periods, names, anomalies = {}, {}, []
    for t in bd.STOCKS:
        names[t] = bd.NAMES.get(t, t)
    for r in sorted(rows, key=lambda r: r["date"], reverse=True):
        for t0 in tickers(r["add"]):
            t = alias.get(t0, t0)
            names.setdefault(t, r["add_name"])
            if t in S:
                periods.setdefault(t, []).append([r["date"], end.pop(t)])
                S.discard(t)
            else:
                anomalies.append(f"{r['date']} 편입 {t0}: 그 뒤 구성에 없음")
        for t0 in tickers(r["rem"]):
            t = alias.get(t0, t0)
            names.setdefault(t, r["rem_name"])
            if t in S:
                anomalies.append(f"{r['date']} 편출 {t0}: 그 뒤 구성에 이미 있음")
            else:
                S.add(t)
                end[t] = r["date"]
    for t in S:
        periods.setdefault(t, []).append([None, end[t]])
    for t in periods:
        periods[t].sort(key=lambda p: p[0] or "")
    return periods, names, anomalies


def members_on(periods, day):
    return [t for t, ps in periods.items() if any((s is None or s <= day) and (e is None or day < e) for s, e in ps)]


# ── 검사 ─────────────────────────────────────────────────────
def words(s):
    stop = {"inc", "corp", "corporation", "company", "co", "ltd", "limited", "plc", "holdings", "holding", "group", "the",
            "class", "a", "b", "c", "sa", "nv", "se", "ag", "adr", "ads", "and", "of", "com", "series", "international", "technologies"}
    return {w for w in re.findall(r"[a-z0-9]+", (s or "").lower()) if w not in stop and len(w) > 1}


def coverage(rows, ps, cal, first_day):
    have = {r[0] for r in rows} if rows else set()
    tot = got = 0
    for s, e in ps:
        for d in cal:
            if d >= max(s or first_day, START) and (e is None or d < e):
                tot += 1
                got += d in have
    return got, tot


def check_twelve(stocks):
    """화면 데이터(Twelve Data)와 대조: 지금 data.json(약 470일) + 예전 backtest/prices.json.gz(2020-02부터 2026-11-13까지).
    예전 파일 뒤에 분할이 있었으면(예: SNDK 8:1) 겹치는 날의 비율로 예전 값을 맞춘 뒤 비교.
    종가 비율이 0.2% 넘게 다른 날이 3일 넘게 이어지면 분사·자본 환급 같은 일 → ticker_map.json adjust 후보"""
    live = json.load(open(os.path.join(ROOT, "data.json"), encoding="utf-8")).get("series", {})
    f = os.path.join(BT, "prices.json.gz")
    old = json.load(gzip.open(f, "rt"))["series"] if os.path.exists(f) else {}
    days = diff = vdiff = short = 0
    events, rescaled = {}, {}
    for t in sorted(set(live) | set(old)):
        y = {r[0]: r for r in stocks.get(t, [])}
        if not y:
            continue
        lv, od = live.get(t, []), old.get(t, [])
        if lv and od:
            lmap = {r[0]: r[3] for r in lv}
            ks = sorted(lmap[r[0]] / r[3] for r in od if r[0] in lmap and r[3])
            k = ks[len(ks) // 2] if ks else 1.0
            if abs(k - 1) > 0.002:
                rescaled[t] = round(k, 5)
                od = [[r[0], r[1] * k, r[2] * k, r[3] * k, r[4]] for r in od]
        first_live = lv[0][0] if lv else "9999"
        rows = [r for r in od if r[0] < first_live] + lv
        runs, cur = [], None
        for d, h, l, c, v in rows:
            r = y.get(d)
            if not r or not c:
                continue
            days += 1
            q = r[3] / c
            if v and abs(r[4] / v - 1) > 0.05:
                vdiff += 1
            if abs(q - 1) > 0.002:
                diff += 1
                if cur and abs(q / cur[3][-1] - 1) < 0.002:
                    cur[1], cur[2] = d, cur[2] + 1
                    cur[3].append(q)
                else:
                    if cur:
                        runs.append(cur)
                    cur = [d, d, 1, [q]]
            elif cur:
                runs.append(cur)
                cur = None
        if cur:
            runs.append(cur)
        long_runs = [[a, b, n, round(sorted(qs)[len(qs) // 2], 5)] for a, b, n, qs in runs if n > 3]
        short += sum(n for a, b, n, qs in runs if n <= 3)
        if long_runs:
            events[t] = long_runs
    return {"days": days, "close_diff_days": diff, "volume_diff_over_5pct": vdiff, "short_diff_days": short,
            "long_runs": events, "old_snapshot_rescaled": rescaled}


def big_moves(stocks):
    """하루 종가가 +60% 넘게 또는 −40% 넘게 바뀐 날: 대부분 진짜(실적·임상)지만 조정 안 된 분할·분배일 수 있어 목록으로 남김"""
    out = []
    for t, rows in stocks.items():
        for i in range(1, len(rows)):
            q = rows[i][3] / rows[i - 1][3] if rows[i - 1][3] else 1
            if q > 1.6 or q < 0.6:
                out.append(f"{t} {rows[i][0]} {q - 1:+.0%}")
    return out


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def write_gz(path, obj):
    with gzip.open(path, "wt", encoding="utf-8") as f:
        json.dump(obj, f, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fresh", action="store_true", help="하루 안에 받은 것도 다시 받기")
    ap.add_argument("--no-icloud", action="store_true", help="iCloud 사본 만들지 않기")
    a = ap.parse_args()
    now = dt.datetime.now(KST)
    snap = now.strftime("%y-%m-%d")
    tmap = json.load(open(MAP_FILE, encoding="utf-8"))
    os.makedirs(DATA, exist_ok=True)

    # 1) 시장 지표(전 기간)
    print("시장 지표", flush=True)
    mk_series, mk_adj, mk_info = {}, {}, {}
    for s in MARKET_SYMS:
        got, hit = cached_yahoo(s, None, a.fresh)
        if not hit:
            time.sleep(GAP)
        if not got:
            print(f"  {s}: 실패", flush=True)
            continue
        rows, adj, info = got
        mk_series[s], mk_info[s] = rows, info
        if s in ("QQQ", "QQQE"):
            mk_adj[s] = adj
        print(f"  {s}: {len(rows)}일 {rows[0][0]} - {rows[-1][0]}", flush=True)
    cal = [r[0] for r in mk_series["^NDX"]]

    # 2) 나스닥100 구성
    print("나스닥100 구성(위키백과)", flush=True)
    wrows, wbad, rev = wiki_rows()
    periods, names, anomalies = build_members(wrows, tmap)
    first_day = min(r["date"] for r in wrows)
    change_days = sorted({r["date"] for r in wrows})
    counts = [[d, len([t for t in members_on(periods, d) if t not in tmap["dual"]])] for d in change_days]
    print(f"  변경 {len(wrows)}건 ({first_day}부터), 종목 {len(periods)}개, 맞지 않는 곳 {len(anomalies)}, "
          f"회사 수 {min(c for _, c in counts)}-{max(c for _, c in counts)}", flush=True)

    # 3) 종목 일봉
    ids = list(dict.fromkeys(list(bd.STOCKS) + list(bd.EXTRA) + sorted(periods)))
    ids = [t for t in ids if t not in tmap["dual"]]           # 같은 회사의 둘째 주식은 받지 않음(GOOG → GOOGL 등)
    print(f"종목 일봉 {len(ids)}개 ({START}부터)", flush=True)
    stocks, yahoo_of, info_of, missing, dist_events = {}, {}, {}, [], {}
    for i, t in enumerate(ids):
        ysym = tmap["yahoo"].get(t, t)
        if t in tmap["none"] or ysym is None:
            missing.append(t)
            continue
        got, hit = cached_yahoo(ysym.replace(".", "-"), START, a.fresh)
        if not hit:
            time.sleep(GAP)
        if not got or len(got[0]) < 20:
            missing.append(t)
            continue
        manual = tmap.get("adjust", {}).get(t, [])
        rows, ev = big_distributions(got[0], got[1], {d for d, _ in manual})
        if ev:
            dist_events[t] = ev
        for day, k in manual:                                   # 분사·자본 환급(Yahoo가 모르는 것): 그날 전 가격을 배수로 나눔
            rows = [[r[0], px(r[1] / k), px(r[2] / k), px(r[3] / k), r[4]] if r[0] < day else r for r in rows]
        stocks[t], yahoo_of[t], info_of[t] = rows, ysym, got[2]
        if (i + 1) % 25 == 0:
            print(f"  {i + 1}/{len(ids)}", flush=True)

    # 4) 검사: 구성 기간에 일봉이 있는 비율, 이름이 다른 종목(다른 회사가 티커를 다시 쓰는지)
    cov, review = {}, []
    tot_all = got_all = 0
    for t, ps in periods.items():
        if t in tmap["dual"]:
            continue
        g, n = coverage(stocks.get(t), ps, cal, first_day)
        cov[t] = round(g / n, 3) if n else None
        tot_all += n
        got_all += g
        if t in stocks and t not in bd.STOCKS and t not in tmap["checked"]:
            if not (words(names.get(t)) & words((info_of[t] or {}).get("longName") or (info_of[t] or {}).get("shortName"))):
                review.append(f"{t}: 위키 '{names.get(t)}' · Yahoo '{(info_of[t] or {}).get('longName')}'")
    part = sorted([t for t, c in cov.items() if c is not None and c < 0.95 and t in stocks])
    tw = check_twelve(stocks)

    # 5) 저장
    meta = {"snapshot": snap, "generated": now.isoformat(timespec="seconds"), "source": "Yahoo Finance 일봉(분할 반영, 배당 미반영)"}
    write_gz(os.path.join(DATA, "market.json.gz"), {**meta, "series": mk_series, "adj": mk_adj, "info": mk_info})
    write_gz(os.path.join(DATA, "stocks.json.gz"), {**meta, "start": START, "series": stocks, "yahoo": yahoo_of})
    members = {"snapshot": snap, "source": f"https://en.wikipedia.org/wiki/{WIKI_TITLE} (CC BY-SA 4.0)", "revision": rev,
               "from": first_day, "note": "기간 [시작, 끝): 시작 null = from 전부터, 끝 null = 지금까지. dual = 같은 회사 둘째 주식(시험에서 뺌)",
               "periods": periods, "names": names, "dual": tmap["dual"], "coverage": cov, "count": counts, "changes": wrows}
    json.dump(members, open(os.path.join(DATA, "members.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

    files = {}
    for f in ("market.json.gz", "stocks.json.gz", "members.json"):
        p = os.path.join(DATA, f)
        files[f] = {"bytes": os.path.getsize(p), "sha256": sha(p)}
    files["market.json.gz"]["series"] = {s: [len(r), r[0][0], r[-1][0]] for s, r in mk_series.items()}
    srows = sum(len(r) for r in stocks.values())
    files["stocks.json.gz"].update({"symbols": len(stocks), "rows": srows,
                                    "last": max(r[-1][0] for r in stocks.values())})
    gone = sorted(t for t in periods if t not in stocks and t not in tmap["dual"])
    man = {
        **meta,
        "how": "python3 scripts/bt_fetch.py --fresh (backtest/data/ 는 저장소에 없음, 이 명령으로 다시 만듦)",
        "files": files,
        "members": {"wiki_revision": rev, "changes": len(wrows), "from": first_day, "ids": len(periods),
                    "count_min_max": [min(c for _, c in counts), max(c for _, c in counts)],
                    "anomalies": anomalies, "unparsed_rows": len(wbad),
                    "member_days_covered": round(got_all / tot_all, 3) if tot_all else None,
                    "no_data": gone, "partial_under_95pct": part},
        "checks": {"twelve_data_vs_yahoo": tw, "name_review": review,
                   "big_distributions_adjusted": dist_events, "big_moves": big_moves(stocks)},
    }
    json.dump(man, open(MANIFEST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"저장: 시장 {len(mk_series)}개 · 종목 {len(stocks)}개({srows}줄) · 구성 {len(periods)}개, "
          f"구성 기간 일봉 있음 {man['members']['member_days_covered']}, 없음 {len(gone)}개", flush=True)
    if tw:
        print(f"  Twelve Data 대조: {tw['days']}일 중 종가 0.2% 넘게 다름 {tw['close_diff_days']}"
              f"(3일 이하 짧은 것 {tw['short_diff_days']}) · 거래량 5% 넘게 다름 {tw['volume_diff_over_5pct']}", flush=True)
        for t, rs in tw["long_runs"].items():
            print(f"    {t}: " + " · ".join(f"{a}부터 {b}까지 {n}일 Yahoo/화면 {q}" for a, b, n, q in rs)
                  + " → ticker_map.json adjust 후보", flush=True)
        if tw["old_snapshot_rescaled"]:
            print(f"    예전 prices.json.gz 뒤 분할 등: {tw['old_snapshot_rescaled']}", flush=True)
    if dist_events:
        print(f"  5% 넘는 분배로 그 전 가격 조정 {sum(len(v) for v in dist_events.values())}건: "
              + " · ".join(f"{t} {d} ×{f}" for t, ev in dist_events.items() for d, f in ev), flush=True)
    mv = man["checks"]["big_moves"]
    print(f"  하루 +60% 넘게 또는 −40% 넘게 움직인 날 {len(mv)}개(진짜인지 살필 것): " + " · ".join(mv), flush=True)
    if review:
        print("  이름 확인 필요:\n    " + "\n    ".join(review), flush=True)
    if anomalies:
        print("  구성 맞지 않음:\n    " + "\n    ".join(anomalies), flush=True)

    if not a.no_icloud and os.path.isdir(os.path.dirname(ICLOUD)):
        dst = os.path.join(ICLOUD, snap)
        os.makedirs(dst, exist_ok=True)
        for f in ("market.json.gz", "stocks.json.gz", "members.json"):
            shutil.copy2(os.path.join(DATA, f), dst)
        shutil.copy2(MANIFEST, dst)
        print(f"  iCloud 사본: {dst}", flush=True)


if __name__ == "__main__":
    main()
