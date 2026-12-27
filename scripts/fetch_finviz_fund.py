#!/usr/bin/env python3
"""Finviz 분기 손익계산서(statement.ashx)에서 대시보드 누락 종목의 매출·발행주식 수를 수집해 fund-finviz.json에 저장한다.

사용법:
  python3 scripts/fetch_finviz_fund.py                 # data.json에서 매출/PSR이 비어 있는 종목 + 김진 탭 미국 개별주 수집
  python3 scripts/fetch_finviz_fund.py --tickers ANET,A # 지정 종목만 갱신(기존 항목 유지)
  python3 scripts/fetch_finviz_fund.py --no-verify      # quote.ashx 교차 검증 생략
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "fund-finviz.json")
FUND_KEEP_Q = 9
GAP = 0.8

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
    "Referer": "https://finviz.com/",
}

SKIP_FOLLOW = {"QQQ", "SHY", "IEF", "HYG", "T10Y2Y"}


def _parse_date(s):
    s = str(s or "").strip()
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", s)
    if m:
        mm, dd, yy = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return f"{yy:04d}-{mm:02d}-{dd:02d}"
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        return s
    return None


def _parse_num(s, allow_zero=False):
    s = str(s or "").strip().replace(",", "")
    if not s or s in ("-", "N/A", "None"):
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    if allow_zero:
        return v if v >= 0 else None
    return v if v > 0 else None


def _parse_compact(s):
    """'296.32B', '1.26B', '416.35M', '58.45%' 같은 Finviz 스냅샷 문자열을 숫자로 변환."""
    s = str(s or "").strip().replace(",", "")
    if not s or s == "-":
        return None
    if s.endswith("%"):
        try:
            return float(s[:-1]) / 100.0
        except ValueError:
            return None
    mult = {"T": 1e12, "B": 1e9, "M": 1e6, "K": 1e3}
    if s[-1] in mult:
        try:
            return float(s[:-1]) * mult[s[-1]]
        except ValueError:
            return None
    try:
        return float(s)
    except ValueError:
        return None


def fetch_quote_snapshot(sym):
    """quote.ashx 스냅샷 표에서 검증용 P/S · Sales Q/Q · Shs Outstand · Price · Market Cap 추출."""
    url = f"https://finviz.com/quote.ashx?t={urllib.parse.quote(sym)}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        html = r.read().decode("utf-8", errors="ignore")
    cells = re.findall(r'<td[^>]*class="snapshot-td2[^"]*"[^>]*>(.*?)</td>', html, re.S)
    clean = [re.sub(r"<[^>]+>", "", c).strip() for c in cells]
    return dict(zip(clean[0::2], clean[1::2]))


def fetch_finviz_statement(sym, fallback_sh=None):
    """Finviz 분기 손익계산서(IQ)에서 분기 매출(q)과 분기별 주식 수(sh·sh1·shq) 수집."""
    url = f"https://finviz.com/api/statement.ashx?t={urllib.parse.quote(sym)}&so=F&s=IQ"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        j = json.loads(r.read().decode("utf-8", errors="ignore"))
    cur = str(j.get("currency") or "USD").upper()
    if not re.fullmatch(r"[A-Z]{3}", cur):
        cur = "USD"
    data = j.get("data") or {}
    dates = data.get("Period End Date") or []
    revs = data.get("Total Revenue") or []
    shs = data.get("Shares Outstanding") or []
    lengths = data.get("Period Length") or []

    rows = []
    sh_rows = []
    seen_d = set()
    for i, raw_d in enumerate(dates):
        d = _parse_date(raw_d)
        if not d or d in seen_d:
            continue
        rv = _parse_num(revs[i] if i < len(revs) else None, allow_zero=True)
        sv = _parse_num(shs[i] if i < len(shs) else None, allow_zero=False)
        if rv is not None:
            seen_d.add(d)
            rows.append([d, round(rv * 1_000_000.0, 2)])
        if sv is not None:
            sh_rows.append([d, round(sv * 1_000_000.0)])

    rows.sort(key=lambda x: x[0], reverse=True)
    sh_rows.sort(key=lambda x: x[0], reverse=True)

    # 매출이 전부 0이거나 비어 있으면 실패로 처리
    if not rows or not any(v > 0 for _, v in rows):
        return None, lengths

    rows = rows[:FUND_KEEP_Q]
    sh_map = dict(sh_rows)
    sh = sh_map.get(rows[0][0]) or (sh_rows[0][1] if sh_rows else None)
    sh1 = sh_map.get(rows[1][0]) if len(rows) > 1 else None
    if sh is None and fallback_sh:
        sh = round(fallback_sh)
    shq = sh_rows[:5] if sh_rows else None

    out = {
        "cur": cur,
        "q": rows,
        "sh": sh,
        "sh1": sh1,
        "at": dt.date.today().isoformat(),
        "src": "finviz",
    }
    if shq:
        out["shq"] = shq
    return out, lengths


def _day_gap(a, b):
    return (dt.date.fromisoformat(a) - dt.date.fromisoformat(b)).days


def _calc_metrics(f, price):
    q = f.get("q") or []
    g0 = None
    if len(q) >= 2:
        for k in range(1, len(q)):
            if abs(_day_gap(q[0][0], q[k][0]) - 365) <= 25:
                if q[k][1] > 0:
                    g0 = q[0][1] / q[k][1] - 1.0
                break
    ttm = None
    if len(q) >= 4 and all(75 <= _day_gap(q[k][0], q[k + 1][0]) <= 105 for k in range(3)):
        s = sum(q[k][1] for k in range(4))
        ttm = s if s > 0 else None
    elif len(q) >= 2 and 165 <= _day_gap(q[0][0], q[1][0]) <= 200:
        s = q[0][1] + q[1][1]
        ttm = s if s > 0 else None
    psr = (f["sh"] * price / ttm) if (f.get("sh") and price and ttm) else None
    return g0, ttm, psr


def collect_target_tickers():
    """data.json에서 매출·PSR이 빠진 대시보드 종목 + 김진 탭 미국 개별주를 자동 추출."""
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    ublock = html[html.index("const UNIVERSE"):html.index("const MARKET")]
    stocks = re.findall(r'\["([A-Z][A-Z0-9.]*)",\s*"', ublock)

    extra = []
    widx = json.load(open(os.path.join(ROOT, "whales", "index.json"), encoding="utf-8"))
    for inv in widx.get("investors", []):
        if inv.get("latest"):
            wf = json.load(open(os.path.join(ROOT, "whales", inv["latest"]), encoding="utf-8"))
            for x in wf.get("top", []):
                if x["t"] not in stocks and x["t"] not in extra:
                    extra.append(x["t"])

    themes = json.load(open(os.path.join(ROOT, "themes.json"), encoding="utf-8"))
    for tab in themes.get("tabs", []):
        for it in tab.get("items", []):
            t = str(it.get("t") or "").strip()
            if t and t not in stocks and t not in extra:
                extra.append(t)

    kj = json.load(open(os.path.join(ROOT, "follow", "kimjin.json"), encoding="utf-8"))
    kj_us = []
    for it in kj.get("items", []):
        t = str(it.get("t") or "").strip()
        if (
            t
            and t not in stocks
            and t not in extra
            and t not in SKIP_FOLLOW
            and re.fullmatch(r"[A-Z][A-Z0-9]*", t)
            and t not in kj_us
        ):
            kj_us.append(t)

    data = json.load(open(os.path.join(ROOT, "data.json"), encoding="utf-8"))
    fund = data.get("fund") or {}
    fx = data.get("fx") or {}

    targets = []
    for t in stocks + extra:
        f = fund.get(t)
        if not f or len(f.get("q") or []) < 2 or not f.get("sh"):
            targets.append(t)
            continue
        q = f["q"]
        # 기존 data.json에 있지만 YoY나 TTM(4분기 또는 반기 2개)이 깨진 경우만 보완(CCEP은 EUR 원본 유지)
        g0, ttm, _ = _calc_metrics(f, 1.0)
        cur = f.get("cur") or "USD"
        fx_ok = (not re.fullmatch(r"[A-Z]{3}", cur) or cur == "USD") or bool(fx.get(cur))
        if g0 is None or ttm is None or not fx_ok:
            targets.append(t)

    for t in kj_us:
        f = fund.get(t)
        if not f or len(f.get("q") or []) < 2 or not f.get("sh"):
            if t not in targets:
                targets.append(t)

    return targets


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tickers", help="쉼표로 구분된 종목만 수집(기존 fund-finviz.json 항목 유지)")
    ap.add_argument("--no-verify", action="store_true", help="quote.ashx 교차 검증 생략")
    args = ap.parse_args()

    existing = {}
    if os.path.exists(OUT):
        try:
            existing = json.load(open(OUT, encoding="utf-8")).get("items") or {}
        except Exception:
            existing = {}

    if args.tickers:
        targets = [x.strip().upper() for x in args.tickers.split(",") if x.strip()]
        items = dict(existing)
    else:
        targets = collect_target_tickers()
        items = {}

    print(f"Finviz 수집 대상: {len(targets)}종목 -> {targets}", flush=True)
    ok_cnt, fail_list, warn_list = 0, [], []

    for idx, sym in enumerate(targets, 1):
        snap = {}
        if not args.no_verify:
            try:
                snap = fetch_quote_snapshot(sym)
            except Exception as e:
                print(f"  [{idx}/{len(targets)}] {sym}: 스냅샷 조회 실패 ({e})", flush=True)
            time.sleep(GAP * 0.5)

        fallback_sh = _parse_compact(snap.get("Shs Outstand"))
        try:
            got, lengths = fetch_finviz_statement(sym, fallback_sh=fallback_sh)
        except urllib.error.HTTPError as e:
            print(f"  [{idx}/{len(targets)}] {sym}: HTTP {e.code} 실패", flush=True)
            fail_list.append((sym, f"HTTP {e.code}"))
            time.sleep(GAP)
            continue
        except Exception as e:
            print(f"  [{idx}/{len(targets)}] {sym}: 실패 ({e})", flush=True)
            fail_list.append((sym, str(e)))
            time.sleep(GAP)
            continue

        if not got:
            print(f"  [{idx}/{len(targets)}] {sym}: 분기 매출 없음", flush=True)
            fail_list.append((sym, "no revenue"))
            time.sleep(GAP)
            continue

        # 스냅샷과 교차 검증
        price = _parse_compact(snap.get("Price"))
        fv_mc = _parse_compact(snap.get("Market Cap"))
        fv_ps = _parse_compact(snap.get("P/S"))
        fv_qq = _parse_compact(snap.get("Sales Q/Q"))
        g0, ttm, calc_ps = _calc_metrics(got, price)

        notes = []
        # Up-C 복수주식(MDLN·MRVI)이나 최근 합병 증자(KMB)로 IQ 주식 수 기준 PSR이 Finviz 공식 P/S와 12% 넘게 다르면
        # 시가총액÷주가로 총 발행주식 수를 보정해 공식 P/S와 일치시킴
        if fv_ps and calc_ps and fv_mc and price and ttm:
            ps_diff = abs(calc_ps - fv_ps) / fv_ps
            if ps_diff > 0.12:
                mc_sh = round(fv_mc / price)
                mc_ps = (mc_sh * price) / ttm
                if abs(mc_ps - fv_ps) / fv_ps < ps_diff * 0.5:
                    notes.append(f"주식수보정(IQ={got['sh']/1e6:.1f}M→총시총기준={mc_sh/1e6:.1f}M, PSR {calc_ps:.2f}→{mc_ps:.2f})")
                    got["sh"] = mc_sh
                    got["shNote"] = "mcap"
                    calc_ps = mc_ps
                else:
                    notes.append(f"PSR차이(계산={calc_ps:.2f} vs Finviz={fv_ps:.2f}, {ps_diff*100:.1f}%)")
        if fv_qq is not None and g0 is not None:
            qq_diff = abs(g0 - fv_qq)
            if qq_diff > 0.03:
                notes.append(f"YoY차이(계산={g0*100:+.1f}% vs Finviz={fv_qq*100:+.1f}%)")

        items[sym] = got
        ok_cnt += 1
        g0_s = f"{g0*100:+.1f}%" if g0 is not None else "-"
        ps_s = f"{calc_ps:.2f}" if calc_ps is not None else "-"
        fv_ps_s = f"{fv_ps:.2f}" if fv_ps is not None else "-"
        warn_s = "  ⚠️ " + " / ".join(notes) if notes else ""
        if notes:
            warn_list.append((sym, notes))
        print(
            f"  [{idx}/{len(targets)}] {sym:5s}: q={len(got['q'])} ({got['q'][0][0]}, {got['cur']}) "
            f"YoY={g0_s:>7s} PSR={ps_s:>6s} (FV:{fv_ps_s:>6s}){warn_s}",
            flush=True,
        )
        time.sleep(GAP)

    payload = {
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "source": "finviz",
        "items": dict(sorted(items.items())),
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\n저장 완료: {OUT} ({ok_cnt}/{len(targets)} 성공, 파일 크기 {os.path.getsize(OUT)/1024:.1f}KB)")
    if fail_list:
        print("실패 목록:", fail_list)
    if warn_list:
        print(f"교차 검증 주의 ({len(warn_list)}건):")
        for sym, ns in warn_list:
            print(f"  {sym}: {', '.join(ns)}")


if __name__ == "__main__":
    main()
