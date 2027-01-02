"""
추세 대시보드 서버 데이터 만들기 (GitHub Actions에서 매일 미국장 마감 뒤 실행)

- 종목 목록과 받을 일봉 개수는 index.html 안의 UNIVERSE, MARKET, DAYS_* 를 그대로 읽습니다.
  (종목을 바꿀 때는 index.html 한 곳만 고치면 됩니다.)
- 시세: Twelve Data 무료 키 (분당 8회 제한에 맞춰 8초 간격, 약 15분)
- 시작 시각: 예약은 00:30 UTC. 미국 동부 20:15(시간외 거래 마감 15분 뒤)보다 일찍 시작했으면 그때까지 기다립니다.
  (겨울에는 00:30 UTC가 동부 19:30이라 시간외 거래가 아직 진행 중)
- 시장 지표는 index.html의 MARKET(2026-11-19부터 QQQ 하나, 1층 판정이 QQQ만 씀).
- 거래량: 시장 지표(QQQ)는 종목을 다 받은 뒤 맨 마지막에 받습니다(약 15분 더 쌓인 거래량).
  예전에는 처음과 끝에 두 번 받아 비교하고 안 맞으면 15분 간격으로 최대 4번 다시 받았지만(반영이 최대 45분 늦어짐),
  2026-12-06 1층 판정이 종가만 쓰게 되고 팔로스루 데이를 지워 거래량은 차트 막대에만 쓰이므로 다시 받기를 뺌(사용자 요청).
  이상값(20일 평균의 25% 미만 등)은 아래 교차 확인의 이상값 검사가 '잠정'(partial)으로 적고, 화면은 그날 거래량 막대를 회색으로.
- 거래량 교차 확인: 시장 지표는 Nasdaq 일별 시세로 최근 5거래일 거래량을 한 번 더 맞춰 봅니다.
  두 출처가 평소엔 맞는데(5일 중앙값 비율 0.85-1.15) 어느 날만 15% 넘게 다르면 그날은 Nasdaq 값으로 바로잡고 fixed에 적습니다.
  그다음 최근 5거래일 모두 이상값 검사: 20일 평균의 25% 미만이거나, 4배 넘는데 그날 등락이 2% 안쪽이면 '잠정'.
  (2026-11-10 QQQ 거래량이 실제의 10배인 4.5억 주로 들어와 분산일로 잘못 세어진 일 이후 추가)
- QQQ 비중(근사): Nasdaq의 나스닥100 구성종목 시가총액으로 비중을 계산해 ndxw에 적습니다.
  (실제 QQQ는 분기마다 큰 종목 비중을 깎는 규칙이 있어 조금 다름. 막히면 전날 값을 그대로 씀)
- QQQ 보유 종목: Alpha Vantage ETF_PROFILE(QQQ)로 매일 비중을 받아 ndxw에 쓰고, 대시보드 종목 목록과 다르면 알림(notices)에 적음.
- 나스닥100 변경 발표: 매주 그 주 첫 거래일 자료를 받는 날, Nasdaq, Inc. 보도자료 RSS(GlobeNewswire, 막히면 Nasdaq IR)에서
  "Nasdaq-100" 편입·교체·정기 변경 발표를 찾아 알림에 적음. 그날 둘 다 실패하면 그 주 안에 다음 실행에서 다시.
- 실적 일정: Alpha Vantage 실적 달력(ALPHAVANTAGE_KEY, 하루 1회 요청으로 앞으로 3개월). 키가 없거나 실패하면 Nasdaq 실적 캘린더.
  지난 발표일은 전에 받은 일정이 지나갈 때마다 쌓아 둠. (2026-11-11부터 GitHub에서 Nasdaq이 403으로 막혀 추가)
- (예전) 실적 일정: Nasdaq 실적 캘린더 (공식 API가 아니라서 막히면 실적 표시만 빠지고 나머지는 정상)
  지난 400일 발표일은 처음 한 번만 다 받고(약 4분), 그 뒤로는 새 날짜만 이어 받습니다.
- 매출 성장·PSR: Alpha Vantage 분기 매출(INCOME_STATEMENT)과 발행주식 수(BALANCE_SHEET)를 종목당 2회로 받아 fund에 쌓음.
  하루 11종목까지(처음 100종목 채우기 약 9일), 그 뒤로는 새 실적이 발표된 종목만. 달러가 아닌 매출은 Twelve Data 환율(fx).
- 큰손(6층): whales/index.json 각 큰손 최신 13F 상위 종목 중 나스닥100 밖 종목도 시세·실적·재무를 함께 받음(EXTRA)
- 새로 떠오르는 유망주(5층, 2026-12-20): themes.json 탭별 종목 중 나스닥100 밖 종목도 시세·실적·재무를 함께 받음(EXTRA)
- 다른 투자자(6층 김진 탭, 2026-12-09): follow/*.json 목록 중 위에서 안 받는 것만 키 없이 받아 data.json의 follow에 둠(시세만, 실적·재무 없음).
  한국 6자리 종목·ETF는 Naver 일봉(Yahoo 한국 종가가 날마다 어긋난 일 있음, 막히면 Yahoo) · 지수·선물·환율·코인·미국 종목은 Yahoo
  (미국 종목은 막히거나 QQQ 기준일보다 뒤처지면 Twelve Data) · 10년 − 2년 금리차는 미 재무부. 실패하면 전날 값 유지.
  끝나지 않은 봉: 아시아 시장은 그 시장 오늘 봉이 마감 30분 뒤 전이면 버림(한국은 NXT 20:00 마감 뒤 20:20), 그 밖(선물·환율·코인 포함)은 QQQ 기준일까지만.
  날짜는 뒤로 가지 않음: 새로 받은 일봉 뒤에 저장돼 있던 더 늦은 날 봉을 이어 붙임(Yahoo가 아시아 장중에 전날 봉을 빼고 준 일, 2026-12-10).
- 한국·아시아 실행(2026-12-10, 환경변수 RUN_MARKET=asia): 평일 한국 20:30(바깥 타이머). 김진 탭의 한국·아시아 기호와
  아침에 QQQ 기준일까지 못 받은 기호만 다시 받아 follow와 generatedAsia만 바꿈. Twelve Data·Alpha Vantage는 안 씀(키 없어도 됨).
  한국 종목은 그날 KRX + NXT 통합 일봉(Naver 차트의 그날 봉은 KRX만이고 밤사이 통합 값으로 바뀜 → 최근 10일은 Naver 일별 시세로 덮어씀).
- 결과: 저장소 맨 위의 data.json
"""
import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
OUT = os.path.join(ROOT, "data.json")

universe_block = HTML[HTML.index("const UNIVERSE"):HTML.index("const MARKET")]
STOCKS = re.findall(r'\["([A-Z][A-Z0-9.]*)",\s*"', universe_block)
NAMES = dict(re.findall(r'\["([A-Z][A-Z0-9.]*)",\s*"([^"]+)"\]', universe_block))   # 티커 → 회사 이름(보유 종목 이름 맞추기용)
MARKET = json.loads(re.search(r"const MARKET = (\[.*?\]);", HTML).group(1))
DAYS_MARKET = int(re.search(r"const DAYS_MARKET = (\d+)", HTML).group(1))
DAYS_STOCK = int(re.search(r"const DAYS_STOCK = (\d+)", HTML).group(1))


def whale_tickers():
    """5층 큰손: whales/index.json 의 각 큰손 최신 파일 상위 종목 중 UNIVERSE 밖 종목(시세·재무를 함께 받음)"""
    try:
        idx = json.load(open(os.path.join(ROOT, "whales", "index.json"), encoding="utf-8"))
        out = []
        for inv in idx.get("investors", []):
            if inv.get("latest"):
                f = json.load(open(os.path.join(ROOT, "whales", inv["latest"]), encoding="utf-8"))
                out += [x["t"] for x in f.get("top", []) if x["t"] not in STOCKS and x["t"] not in out]
        return out
    except Exception as e:
        print(f"큰손 종목 읽기 실패 - {e}", flush=True)
        return []


def theme_tickers():
    """5층 새로 떠오르는 유망주: themes.json 의 탭별 종목 중 UNIVERSE 밖 종목(시세·실적·재무를 함께 받음)"""
    try:
        j = json.load(open(os.path.join(ROOT, "themes.json"), encoding="utf-8"))
        out = []
        for tab in j.get("tabs", []):
            for it in tab.get("items", []):
                t = str(it.get("t") or "").strip()
                if t and t not in STOCKS and t not in out:
                    out.append(t)
        return out
    except Exception as e:
        print(f"유망주 종목 읽기 실패 - {e}", flush=True)
        return []


EXTRA = whale_tickers()
for _t in theme_tickers():
    if _t not in EXTRA:
        EXTRA.append(_t)
ALL = STOCKS + EXTRA          # 시세·실적·재무를 받을 개별 종목(QQQ 비중·구성 비교는 STOCKS만)

SKIP_FUND_FOLLOW = {"QQQ", "SHY", "IEF", "HYG", "T10Y2Y"}


def kimjin_us_tickers():
    """6층 김진 탭(follow/kimjin.json)의 미국 개별주(시세는 follow.series, 재무는 Finviz 보조 수집)"""
    try:
        j = json.load(open(os.path.join(ROOT, "follow", "kimjin.json"), encoding="utf-8"))
        out = []
        for it in j.get("items", []):
            t = str(it.get("t") or "").strip()
            if t and t not in ALL and t not in SKIP_FUND_FOLLOW and re.fullmatch(r"[A-Z][A-Z0-9]*", t) and t not in out:
                out.append(t)
        return out
    except Exception as e:
        print(f"김진 미국 종목 읽기 실패 - {e}", flush=True)
        return []


FUND_ALL = ALL + kimjin_us_tickers()   # 재무(fund)를 유지·수집할 종목(ALL + 김진 탭 미국 개별주)

KEY = os.environ.get("TWELVE_DATA_KEY", "").strip()
RUN_MARKET = os.environ.get("RUN_MARKET", "us").strip().lower() or "us"   # us = 아침 미국 실행(전부) · asia = 저녁 한국·아시아 실행
GAP = 8.0  # 초. 무료 키 분당 8회
NY = ZoneInfo("America/New_York")
SETTLE_NY = dt.time(20, 15)   # 시간외 거래(20:00) 마감 15분 뒤부터 받기


def wait_for_settle():
    """예약 실행이 동부 20:15보다 일찍 시작했으면(최대 90분 이르면) 그때까지 기다림. 낮에 수동 실행하면 기다리지 않음."""
    now = dt.datetime.now(NY)
    target = now.replace(hour=SETTLE_NY.hour, minute=SETTLE_NY.minute, second=0, microsecond=0)
    early = (target - now).total_seconds()
    if 0 < early <= 90 * 60:
        print(f"동부 {now:%H:%M} — 시간외 거래 마감 뒤 {SETTLE_NY:%H:%M}까지 {early / 60:.0f}분 기다림", flush=True)
        time.sleep(early)


def settle_target(now):
    """이번 실행이 받을 장 마감 기준 시각: 동부 20:15. 그보다 90분 넘게 이르면(wait_for_settle이 안 기다리는 때) 전날 20:15."""
    target = now.replace(hour=SETTLE_NY.hour, minute=SETTLE_NY.minute, second=0, microsecond=0)
    if (target - now).total_seconds() > 90 * 60:
        target -= dt.timedelta(days=1)
    return target


def is_auto():
    """자동 실행인가: GitHub 예약(schedule) 또는 바깥 타이머가 부른 실행(workflow_dispatch + 입력 auto=true).
    사용자가 Actions에서 직접 누른 실행은 자동이 아님(늘 받음)."""
    ev = os.environ.get("GITHUB_EVENT_NAME")
    return ev == "schedule" or (ev == "workflow_dispatch" and os.environ.get("AUTO_RUN", "").strip().lower() == "true")


def already_done(now=None, cur=None):
    """자동 실행인데 다른 실행이 이미 같은 장 마감 뒤 자료를 받았으면 True(그냥 끝냄).
    (2026-12-02 예약이 3시간 넘게 안 와서 수동 실행 → 뒤늦게 온 예약이 Alpha Vantage 하루 25회를 또 쓰지 않게.
    2026-12-03부터 바깥 타이머가 주 실행, GitHub 예약은 예비라 둘 다 오는 날이 많음)
    예약은 만들어진 때의 커밋을 받으므로 최신 main의 data.json을 다시 받아 봄. 직접 누른 실행은 늘 받음."""
    if not is_auto():
        return False
    cur = cur if cur is not None else latest_main_data()
    try:
        gen = dt.datetime.fromisoformat(cur["generated"])
    except Exception:
        return False
    now = now or dt.datetime.now(NY)
    target = settle_target(now)
    if gen >= target:
        print(f"이미 받음: data.json {gen.astimezone(NY):%m-%d %H:%M} 동부 ≥ 기준 {target:%m-%d %H:%M} — 자동 실행 건너뜀", flush=True)
        return True
    return False


def latest_main_data():
    """최신 main의 data.json(예약은 만들어진 때의 커밋을 받으므로 다시 받아 봄). 실패하면 {}"""
    try:
        subprocess.run(["git", "-C", ROOT, "fetch", "-q", "--depth=1", "origin", "main"], check=True, timeout=120)
        return json.loads(subprocess.run(["git", "-C", ROOT, "show", "FETCH_HEAD:data.json"],
                                         check=True, capture_output=True, timeout=60).stdout)
    except Exception as e:
        print(f"최신 data.json 확인 실패({e}) — 그대로 받음", flush=True)
        return {}


SEOUL = ZoneInfo("Asia/Seoul")
ASIA_DONE_KST = dt.time(20, 20)    # 한국·아시아 실행의 기준 시각: 한국 NXT 20:00 마감 뒤 Naver 통합 종가가 정해지는 때(12-10 20:20)


def already_done_asia(now=None, cur=None):
    """한국·아시아 자동 실행인데 가장 최근 한국 20:20 뒤에 이미 받았으면 True(바깥 타이머 20:30 · GitHub 예약 20:45 둘 다 오는 날)."""
    if not is_auto():
        return False
    cur = cur if cur is not None else latest_main_data()
    try:
        gen = dt.datetime.fromisoformat(cur["generatedAsia"])
    except Exception:
        return False
    now = now or dt.datetime.now(SEOUL)
    target = now.replace(hour=ASIA_DONE_KST.hour, minute=ASIA_DONE_KST.minute, second=0, microsecond=0)
    if target > now:
        target -= dt.timedelta(days=1)
    if gen >= target:
        print(f"이미 받음: 한국·아시아 {gen.astimezone(SEOUL):%m-%d %H:%M} ≥ 기준 {target:%m-%d %H:%M} 한국 — 자동 실행 건너뜀", flush=True)
        return True
    return False


def get_json(url, headers=None, timeout=30):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def drop_unfinished(rows, now=None):
    """마지막 일봉이 '미국 오늘'인데 동부 20:00(시간외 거래 마감) 전이면 아직 끝나지 않은 봉이라 버림.
    (2026-11-13 02:31 한국시간 = 미국 장중 수동 실행에서 QQQ 11-12 봉이 거래량 38만 주·종가는 전날 값으로 저장된 일 이후)"""
    now = now or dt.datetime.now(NY)
    if rows and rows[-1][0] == now.date().isoformat() and now.time() < dt.time(20, 0):
        return rows[:-1]
    return rows


def fetch_series(symbol, size):
    q = urllib.parse.urlencode({"symbol": symbol, "interval": "1day", "outputsize": size, "apikey": KEY})
    for attempt in range(3):
        try:
            j = get_json("https://api.twelvedata.com/time_series?" + q)
        except Exception as e:  # 네트워크 오류
            j = {"status": "error", "message": str(e)}
        if j.get("status") == "ok":
            return drop_unfinished([[v["datetime"][:10], round(float(v["high"]), 4), round(float(v["low"]), 4),
                                     round(float(v["close"]), 4), int(float(v.get("volume") or 0))]
                                    for v in reversed(j["values"])])
        if j.get("code") == 429:  # 한도 초과: 1분 쉬고 다시
            print(f"  {symbol}: 한도 대기", flush=True)
            time.sleep(61)
            continue
        if j.get("code") == 401:
            sys.exit("API 키가 올바르지 않습니다. 저장소 Settings > Secrets 의 TWELVE_DATA_KEY 를 확인하세요.")
        print(f"  {symbol}: 실패 - {j.get('message')}", flush=True)
        time.sleep(GAP)
    return None


NQ_HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "Accept": "application/json"}
XCHECK_DAYS = 5                       # 최근 몇 거래일을 교차 확인할지
XCHECK_TOL, XCHECK_BASE = 0.15, (0.85, 1.15)
BIG_VOL, BIG_QUIET, TINY_VOL = 4.0, 0.02, 0.25


def fetch_nasdaq_volumes(symbol):
    """Nasdaq 일별 시세에서 최근 거래량 {날짜: 거래량}. 막히면 빈 dict"""
    frm = (dt.date.today() - dt.timedelta(days=20)).isoformat()
    to = dt.date.today().isoformat()
    try:
        j = get_json(f"https://api.nasdaq.com/api/quote/{symbol}/historical?assetclass=etf&fromdate={frm}&todate={to}&limit=20", NQ_HEADERS, timeout=20)
        rows = (((j.get("data") or {}).get("tradesTable") or {}).get("rows")) or []
        out = {}
        for row in rows:
            m, d, y = row["date"].split("/")
            v = str(row.get("volume", "")).replace(",", "")
            if v.isdigit():
                out[f"{y}-{m}-{d}"] = int(v)
        return out
    except Exception as e:
        print(f"  Nasdaq {symbol} 시세: 실패 - {e}", flush=True)
        return {}


def crosscheck_volumes(series, partial):
    """시장 지표 최근 5거래일 거래량을 Nasdaq과 맞춰 보고(틀린 날은 바로잡음), 이상값은 잠정으로. → fixed"""
    fixed = {}
    for s in MARKET:
        rows = series.get(s)
        if not rows or len(rows) < 30:
            continue
        nq = fetch_nasdaq_volumes(s)
        time.sleep(0.6)
        tail = range(len(rows) - XCHECK_DAYS, len(rows))
        pairs = [(i, rows[i][4], nq[rows[i][0]]) for i in tail if rows[i][0] in nq and nq[rows[i][0]] > 0]
        confirmed = set()                     # 두 출처가 맞은 날(이상값 검사에서 '너무 큼'은 봐줌: 지수 재편일 등 실제 대량 거래)
        if pairs:
            ratios = sorted(td / q for _, td, q in pairs)
            med = ratios[len(ratios) // 2]
            if XCHECK_BASE[0] <= med <= XCHECK_BASE[1]:
                for i, td, q in pairs:
                    if abs(td / q - 1) <= XCHECK_TOL:
                        confirmed.add(i)
                    else:
                        rows[i][4] = q
                        confirmed.add(i)
                        fixed.setdefault(s, {})[rows[i][0]] = [td, q]
                        if rows[i][0] in partial.get(s, []):   # Nasdaq 확정값으로 바꿨으니 잠정 해제
                            partial[s] = [d for d in partial[s] if d != rows[i][0]]
                            if not partial[s]:
                                partial.pop(s)
                        print(f"  {s} {rows[i][0]} 거래량 바로잡음: Twelve Data {td:,} → Nasdaq {q:,}", flush=True)
            else:
                print(f"  {s} Nasdaq 거래량 기준이 달라 교차 확인 생략 (5일 중앙값 비율 {med:.2f})", flush=True)
        else:
            print(f"  {s} Nasdaq 거래량 없음 — 이상값 검사만", flush=True)
        # 이상값 검사: 최근 5거래일
        for i in tail:
            avg = sum(r[4] for r in rows[i - 20:i]) / 20
            v, chg = rows[i][4], abs(rows[i][3] / rows[i - 1][3] - 1)
            if avg > 0 and (v < avg * TINY_VOL or (i not in confirmed and v > avg * BIG_VOL and chg < BIG_QUIET)):
                if rows[i][0] not in partial.get(s, []):
                    partial[s] = partial.get(s, []) + [rows[i][0]]
                print(f"  {s} {rows[i][0]} 거래량 이상값 → 잠정: {v:,} (20일 평균 {avg:,.0f}, 등락 {chg * 100:.1f}%)", flush=True)
    return fixed


def _find_rows(j):
    """Nasdaq 응답 안에서 symbol·marketCap이 있는 행 목록을 찾음 (응답 모양이 조금 바뀌어도 견디게)"""
    if isinstance(j, list):
        if j and isinstance(j[0], dict) and "symbol" in j[0] and "marketCap" in j[0]:
            return j
        for x in j:
            r = _find_rows(x)
            if r:
                return r
    elif isinstance(j, dict):
        for x in j.values():
            r = _find_rows(x)
            if r:
                return r
    return None


def fetch_ndx_weights():
    """나스닥100 구성종목 시가총액 비중(%) {symbol: 비중}. 실패하면 None"""
    try:
        j = get_json("https://api.nasdaq.com/api/quote/list-type/nasdaq100", NQ_HEADERS, timeout=20)
        rows = _find_rows(j) or []
        caps = {}
        for row in rows:
            c = re.sub(r"[^0-9.]", "", str(row.get("marketCap", "")))
            if c:
                caps[str(row["symbol"]).upper().replace(".", "-")] = float(c)
        total = sum(caps.values())
        if len(caps) < 90 or total <= 0:
            print(f"  나스닥100 비중: 종목 수가 이상함({len(caps)}) — 전날 값 유지", flush=True)
            return None
        print(f"  나스닥100 비중: {len(caps)}종목", flush=True)
        return {s: round(c / total * 100, 4) for s, c in caps.items()}
    except Exception as e:
        print(f"  나스닥100 비중: 실패 - {e}", flush=True)
        return None


AV_KEY = os.environ.get("ALPHAVANTAGE_KEY", "").strip()
_AV_LAST = [0.0]


def av_get(params, as_text=False):
    """Alpha Vantage 요청: 무료 키는 1초에 1번까지라 요청 사이를 3초 띄움(2026-11-12 연속 요청이 막힌 일 이후)"""
    time.sleep(max(0.0, 3.0 - (time.time() - _AV_LAST[0])))
    url = "https://www.alphavantage.co/query?" + urllib.parse.urlencode(dict(params, apikey=AV_KEY))
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "trend-dashboard"}), timeout=40) as r:
            text = r.read().decode("utf-8", "replace")
    finally:
        _AV_LAST[0] = time.time()
    return text if as_text else json.loads(text)


# UNIVERSE에 마지막으로 반영한 나스닥100 변경. UNIVERSE를 고칠 때 함께 바꿈(보유 종목 비교에서 늦은 목록 가리기)
NDX_CHANGE = {"date": "2026-12-21", "in": {"ANT", "GM", "HLT", "KMB", "MDLN"}, "out": {"ALNY", "CRWV", "DXCM", "MCHP", "ODFL"}}


def fetch_qqq_holdings_av():
    """Alpha Vantage ETF_PROFILE: QQQ 보유 종목 비중(%) {symbol: 비중}. 실패하면 None"""
    if not AV_KEY:
        return None
    try:
        j = av_get({"function": "ETF_PROFILE", "symbol": "QQQ"})
        rows = j.get("holdings") or []
        w, unnamed = {}, []
        for h in rows:
            sym = str(h.get("symbol", "")).upper().replace(".", "-")
            try:
                v = float(h.get("weight"))
            except (TypeError, ValueError):
                continue
            if re.fullmatch(r"[A-Z][A-Z0-9-]{0,6}", sym) and v > 0:
                w[sym] = round(v * 100, 4)
            elif v > 0:
                unnamed.append((str(h.get("description", "")).upper(), round(v * 100, 4)))
        # 티커가 "n/a"로 오는 보유 종목(해외 상장 등, 예: FERROVIAL SE)은 회사 이름 첫 단어로 우리 목록과 맞춤. 현금·선물은 버림
        for desc, v in unnamed:
            for t, nm in NAMES.items():
                key = re.sub(r"[^A-Z0-9 ]", "", nm.upper()).split()
                if t not in w and key and len(key[0]) >= 4 and re.search(r"\b" + re.escape(key[0]) + r"\b", desc):
                    w[t] = v
                    print(f"  QQQ 보유 종목: 티커 없는 '{desc}' → {t}", flush=True)
                    break
        if len(w) < 90:
            print(f"  QQQ 보유 종목: 개수가 이상함({len(w)}) - {str(j)[:120]!r}", flush=True)
            return None
        print(f"  QQQ 보유 종목: {len(w)}개 (합 {sum(w.values()):.1f}%)", flush=True)
        return w
    except Exception as e:
        print(f"  QQQ 보유 종목: 실패 - {e}", flush=True)
        return None


# Nasdaq, Inc. 보도자료 RSS(최근 20건). 나스닥100 편입·교체 발표도 여기로 나옴. GlobeNewswire를 먼저, 막히면 Nasdaq IR
# (Nasdaq IR은 2026-11-12 GitHub에서 403. Alpha Vantage 뉴스는 무료 키로 안 됨(유료 전용))
NDX_NEWS_RSS = [("GlobeNewswire", "https://www.globenewswire.com/rssfeed/organization/-G-rdUWjLv63d_yc-SXRbw=="),
                ("Nasdaq IR", "https://ir.nasdaq.com/rss/news-releases.xml")]


def fetch_ndx_announcements():
    """Nasdaq 보도자료 RSS에서 나스닥100 편입·교체·정기 변경 발표만 골라 [{id, date, title, url}]. 모두 실패하면 None"""
    for src, feed in NDX_NEWS_RSS:
        out = _ndx_rss(src, feed)
        if out is not None:
            return out
    return None


def _ndx_rss(src, feed):
    try:
        req = urllib.request.Request(feed, headers={"User-Agent": "trend-dashboard (RSS reader)", "Accept": "application/rss+xml, application/xml"})
        with urllib.request.urlopen(req, timeout=30) as r:
            xml = r.read().decode("utf-8", "replace")
        import xml.etree.ElementTree as ET
        from email.utils import parsedate_to_datetime
        out = []
        for it in ET.fromstring(xml).iter("item"):
            title = (it.findtext("title") or "").strip()
            if not NDX_NEWS_RE[0].search(title) or not NDX_NEWS_RE[1].search(title):
                continue
            link = (it.findtext("link") or "").strip()
            try:
                d = parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
            except Exception:
                d = ""
            out.append({"id": "press-" + re.sub(r"\W+", "", title.lower())[:80], "date": d, "kind": "press", "title": title, "url": link, "source": "Nasdaq 보도자료"})
        print(f"  나스닥100 발표({src}): 보도자료에서 {len(out)}건", flush=True)
        return out
    except Exception as e:
        print(f"  나스닥100 발표({src}): 실패 - {e}", flush=True)
        return None


def fetch_ndx_news_av(days=8):
    """Alpha Vantage 뉴스(NDAQ·QQQ 관련, 최근 days일)에서 나스닥100 편입·교체·정기 변경 기사만. 실패하면 None
    (Nasdaq IR RSS가 GitHub에서 막힐 때를 대비한 두 번째 출처. 주 1회 2번 요청)"""
    if not AV_KEY:
        return None
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)).strftime("%Y%m%dT0000")
    out, ok = [], False
    for tk in ("NDAQ", "QQQ"):
        try:
            j = av_get({"function": "NEWS_SENTIMENT", "tickers": tk, "time_from": since, "limit": 200, "sort": "LATEST"})
            feed = j.get("feed")
            if feed is None:
                print(f"  나스닥100 기사({tk}): 응답이 이상함 - {str(j)[:120]!r}", flush=True)
                continue
            ok = True
            for it in feed:
                title = (it.get("title") or "").strip()
                if not NDX_NEWS_RE[0].search(title) or not NDX_NEWS_RE[1].search(title):
                    continue
                tp = it.get("time_published") or ""
                d = f"{tp[:4]}-{tp[4:6]}-{tp[6:8]}" if len(tp) >= 8 else ""
                out.append({"id": "press-" + re.sub(r"\W+", "", title.lower())[:80], "date": d, "kind": "press", "title": title,
                            "url": it.get("url", ""), "source": it.get("source", "")})
        except Exception as e:
            print(f"  나스닥100 기사({tk}): 실패 - {e}", flush=True)
    if not ok:
        return None
    print(f"  나스닥100 기사: Alpha Vantage에서 {len(out)}건", flush=True)
    return out


NDX_NEWS_RE = (re.compile(r"nasdaq-?\s?100", re.I), re.compile(r"join|replac|change|reconstitut|rebalanc|added|removed|to be added|to be removed", re.I))


def first_trading_day_of_week(rows):
    """마지막 거래일이 그 주의 첫 거래일인가(바로 전 거래일이 다른 주)"""
    if len(rows) < 2:
        return False
    a, b = dt.date.fromisoformat(rows[-2][0]), dt.date.fromisoformat(rows[-1][0])
    return a.isocalendar()[:2] != b.isocalendar()[:2]


def fetch_earnings_av(symbols):
    """Alpha Vantage 실적 달력(앞으로 3개월, CSV 한 번) → {symbol: [{date, time}]}. 실패하면 None"""
    if not AV_KEY:
        return None
    try:
        text = av_get({"function": "EARNINGS_CALENDAR", "horizon": "3month"}, as_text=True)
        import csv, io
        rows = list(csv.DictReader(io.StringIO(text)))
        # 정상이면 미국 전체 3개월치 수천 건. 수십 건도 안 되면 한도 안내문 등으로 보고 실패 처리(전날 일정 유지)
        if len(rows) < 100 or "reportDate" not in rows[0]:
            print(f"  Alpha Vantage 실적: 응답이 이상함 - {text[:120]!r}", flush=True)
            return None
        want, found = set(symbols), {}
        for row in rows:
            s = row.get("symbol", "").upper()
            if s in want and row.get("reportDate"):
                found.setdefault(s, []).append({"date": row["reportDate"], "time": row.get("timeOfTheDay", "")})
        for v in found.values():
            v.sort(key=lambda x: x["date"])
        print(f"  Alpha Vantage 실적: 전체 {len(rows)}건 중 우리 종목 {len(found)}개", flush=True)
        return found
    except Exception as e:
        print(f"  Alpha Vantage 실적: 실패 - {e}", flush=True)
        return None


def earnings_nasdaq(prev, today):
    """(예전 방식) Nasdaq 실적 캘린더: 지난 발표일은 전에 받은 것을 이어 쓰고, 그 뒤 날짜와 앞으로 60일만 새로 받음"""
    hist_from = today - dt.timedelta(days=HIST_DAYS)
    hist = {s: [x for x in v if x >= hist_from.isoformat()] for s, v in (prev.get("earnHist") or {}).items()}
    upto = prev.get("earnHistUpTo")
    start = hist_from
    if upto and hist:
        start = max(hist_from, dt.date.fromisoformat(upto) - dt.timedelta(days=5))   # 며칠 겹쳐서 다시 확인
        hist = {s: [x for x in v if x < start.isoformat()] for s, v in hist.items()}
    print(f"실적 일정 받기: {start} - {today + dt.timedelta(days=AHEAD_DAYS)}", flush=True)
    found = fetch_earnings(ALL, start, today + dt.timedelta(days=AHEAD_DAYS))
    earnings = {}
    for s, rows in found.items():
        for r in rows:
            if r["date"] < today.isoformat():
                hist.setdefault(s, []).append(r["date"])
            elif s not in earnings:
                earnings[s] = r   # 다가오는 가장 가까운 발표일
    hist = {s: sorted(set(v)) for s, v in hist.items() if v}
    upto_new = (today - dt.timedelta(days=1)).isoformat()
    if not found and prev.get("earnHist"):   # Nasdaq이 막힌 날: 전에 받은 실적을 그대로 둠
        hist, upto_new = prev["earnHist"], prev.get("earnHistUpTo")
        earnings = prev.get("earnings", {})
    print(f"  다가오는 실적 {len(earnings)}종목, 지난 실적 {sum(len(v) for v in hist.values())}건", flush=True)
    return hist, earnings, upto_new


def fetch_earnings(symbols, start, end):
    """start-end 날짜(포함) 사이 실적 발표일 (Nasdaq 실적 캘린더) → {symbol: [{date, time}]}"""
    want, found = set(symbols), {}
    headers = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "Accept": "application/json"}
    d = start
    while d <= end:
        if d.weekday() < 5:
            try:
                j = get_json(f"https://api.nasdaq.com/api/calendar/earnings?date={d.isoformat()}", headers, timeout=20)
                for row in ((j.get("data") or {}).get("rows") or []):
                    s = row.get("symbol")
                    if s in want:
                        found.setdefault(s, []).append({"date": d.isoformat(), "time": row.get("time", "")})
            except Exception as e:
                print(f"  실적 {d}: 실패 - {e}", flush=True)
            time.sleep(0.6)
        d += dt.timedelta(days=1)
    return found


# ── 매출 성장·PSR용 재무: Alpha Vantage INCOME_STATEMENT(분기 매출) + BALANCE_SHEET(발행주식 수), 종목당 2회 ──
# 무료 키는 하루 25회. 보유 종목·실적 일정(2회)을 빼고 하루 FUND_BUDGET회만 씀 → 처음 100종목 채우기 약 9일.
# 그 뒤로는 새 실적이 발표된 종목만 다시 받음(실적 시즌에 몰리면 하루 이틀 밀림).
FUND_BUDGET = 22
FUND_KEEP_Q = 9          # 분기 매출 몇 개를 남길지(YoY 4분기 + 직전 분기 TTM에 충분)
FUND_RETRY_DAYS = 2      # 새 실적이 아직 Alpha Vantage에 안 올라왔으면 며칠 뒤 다시
FUND_REFRESH_DAYS = 120  # 실적과 상관없이 다시 받는 간격
FINVIZ_BUDGET = 25       # 실행당 Finviz 보조 재무 수집 상한(차단 방지)
FINVIZ_GAP = 1.0         # 초. Finviz 요청 간격
FINVIZ_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "application/json, */*;q=0.8",
    "Referer": "https://finviz.com/",
}


def _num(v):
    try:
        x = float(v)
        return x if x > 0 else None
    except (TypeError, ValueError):
        return None


def _av_limited(j):
    """한도 안내문이면 True (Alpha Vantage는 한도에 걸려도 200으로 {"Information": ...}을 돌려줌)"""
    return isinstance(j, dict) and not any(k in j for k in ("quarterlyReports", "Symbol")) and any(k in j for k in ("Information", "Note"))


def _av_premium(j):
    return isinstance(j, dict) and "premium" in str(j.get("Information", "")).lower()


def _av_try(params):
    """한도 안내가 오면 20초 쉬고 한 번 더(1초 1회 제한에 걸린 경우 대비). 유료 전용 안내면 다시 안 함"""
    j = av_get(params)
    if _av_limited(j) and not _av_premium(j):
        time.sleep(20)
        j = av_get(params)
    return j


_NO_BS = [False]   # 대차대조표가 유료 전용이면 이번 실행에서는 더 묻지 않음


def fetch_fund_av(sym, close):
    """종목 하나의 분기 매출(INCOME_STATEMENT)과 발행주식 수(BALANCE_SHEET). 한도면 "limit", 실패면 None.
    OVERVIEW(시가총액)는 2026-11 무료 키에서 유료 전용이라 대차대조표의 보통주 발행주식 수를 씀.
    sh = 최근 분기 말 주식 수, sh1 = 그 전 분기 말 주식 수 → 화면에서 시총 = 주식 수 × 그날 종가"""
    try:
        inc = _av_try({"function": "INCOME_STATEMENT", "symbol": sym})
        if _av_limited(inc):
            print(f"  재무 {sym} 매출: Alpha Vantage 안내 - {str(inc)[:200]!r}", flush=True)
            return "limit"
        rows, cur = [], None
        for r in inc.get("quarterlyReports") or []:
            v = _num(r.get("totalRevenue"))
            if r.get("fiscalDateEnding") and v:
                rows.append([r["fiscalDateEnding"], v])
                c = str(r.get("reportedCurrency") or "").upper()
                cur = cur or (c if re.fullmatch(r"[A-Z]{3}", c) and c != "NON" else None)   # "None"으로 오면 달러로 봄
        rows.sort(reverse=True)
        if not rows:                                     # 분기 매출이 없으면 주식 수는 안 받음(1회 아낌)
            print(f"  재무 {sym}: 분기 매출 없음 - {str(inc)[:100]!r}", flush=True)
            return None
        out = {"cur": (cur or "USD").upper(), "q": rows[:FUND_KEEP_Q], "sh": None, "sh1": None}
        if _NO_BS[0]:
            return out
        bs = _av_try({"function": "BALANCE_SHEET", "symbol": sym})
        if _av_limited(bs):                              # 매출은 받았으니 남기고, 주식 수는 다음에
            print(f"  재무 {sym} 주식 수: Alpha Vantage 안내 - {str(bs)[:200]!r}", flush=True)
            if _av_premium(bs):
                _NO_BS[0] = True
                return out
            return dict(out, limit=True)
        sh = sorted(((r.get("fiscalDateEnding"), _num(r.get("commonStockSharesOutstanding"))) for r in bs.get("quarterlyReports") or []), reverse=True)
        sh = [z for z in sh if z[0] and z[1]]
        if sh:
            out["sh"] = round(sh[0][1])
            q1 = rows[1][0] if len(rows) > 1 else None
            out["sh1"] = next((round(v) for d, v in sh if d == q1), None)
            out["shq"] = [[d, round(v)] for d, v in sh[:5]]   # 분기별 PSR(확대 차트 최근 4분기)용 분기 말 주식 수
        return out
    except Exception as e:
        print(f"  재무 {sym}: 실패 - {e}", flush=True)
        return None


def _fv_date(s):
    s = str(s or "").strip()
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", s)
    if m:
        return f"{int(m.group(3)):04d}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    return s if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s) else None


def _fv_num(s, allow_zero=False):
    s = str(s or "").strip().replace(",", "")
    if not s or s in ("-", "N/A", "None"):
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    return (v if v >= 0 else None) if allow_zero else (v if v > 0 else None)


def fetch_fund_finviz(sym):
    """Finviz 분기 손익계산서(IQ)에서 분기 매출과 주식 수 수집(Alpha Vantage 실패·한도 보조).
    차단·네트워크 오류는 'err', 매출 없음은 None."""
    url = "https://finviz.com/api/statement.ashx?" + urllib.parse.urlencode({"t": sym, "so": "F", "s": "IQ"})
    try:
        req = urllib.request.Request(url, headers=FINVIZ_HEADERS)
        with urllib.request.urlopen(req, timeout=20) as r:
            j = json.loads(r.read().decode("utf-8", errors="ignore"))
    except Exception as e:
        print(f"  재무(Finviz) {sym}: 접속 실패 - {e}", flush=True)
        return "err"
    cur = str(j.get("currency") or "USD").upper()
    if not re.fullmatch(r"[A-Z]{3}", cur):
        cur = "USD"
    d = j.get("data") or {}
    dates = d.get("Period End Date") or []
    revs = d.get("Total Revenue") or []
    shs = d.get("Shares Outstanding") or []
    rows, sh_rows, seen = [], [], set()
    for i, raw_d in enumerate(dates):
        iso = _fv_date(raw_d)
        if not iso or iso in seen:
            continue
        rv = _fv_num(revs[i] if i < len(revs) else None, allow_zero=True)
        sv = _fv_num(shs[i] if i < len(shs) else None, allow_zero=False)
        if rv is not None:
            seen.add(iso)
            rows.append([iso, round(rv * 1_000_000.0, 2)])
        if sv is not None:
            sh_rows.append([iso, round(sv * 1_000_000.0)])
    rows.sort(key=lambda x: x[0], reverse=True)
    sh_rows.sort(key=lambda x: x[0], reverse=True)
    if not rows or not any(v > 0 for _, v in rows):
        print(f"  재무(Finviz) {sym}: 분기 매출 없음", flush=True)
        return None
    rows = rows[:FUND_KEEP_Q]
    sh_map = dict(sh_rows)
    sh = sh_map.get(rows[0][0]) or (sh_rows[0][1] if sh_rows else None)
    sh1 = sh_map.get(rows[1][0]) if len(rows) > 1 else None
    out = {"cur": cur, "q": rows, "sh": sh, "sh1": sh1, "src": "finviz"}
    if sh_rows:
        out["shq"] = sh_rows[:5]
    return out


def fund_need(s, f, hist, today_s):
    """다시 받을 필요와 우선순위(작을수록 먼저). 필요 없으면 None"""
    if f and f.get("tried") and (dt.date.fromisoformat(today_s) - dt.date.fromisoformat(f["tried"])).days < FUND_RETRY_DAYS:
        return None
    if not f or not f.get("q"):
        return (1, "")                                   # 처음
    q0 = f["q"][0][0]
    reps = sorted(d for d in hist.get(s, []) if q0 < d < today_s)
    if len(reps) >= 2:                                   # 가진 최근 분기의 발표 뒤에 또 발표가 있었음 = 새 분기
        return (0, reps[-1])
    if not f.get("sh"):                                  # 매출만 있고 주식 수를 못 받음
        return (1, "")
    if (dt.date.fromisoformat(today_s) - dt.date.fromisoformat(f.get("at", "2000-01-01"))).days >= FUND_REFRESH_DAYS:
        return (2, f.get("at", ""))
    return None


def update_fund(prev_fund, hist, series, today_s, follow_series=None):
    fund = {s: v for s, v in (prev_fund or {}).items() if s in FUND_ALL}
    avail = set(series) | set(follow_series or {})
    av_failed = []
    if AV_KEY:
        todo_av = sorted((p, s) for s in ALL if s in series and (p := fund_need(s, fund.get(s), hist, today_s)) is not None)
        todo_av = todo_av[:FUND_BUDGET // 2]
        print(f"재무 받기 (Alpha Vantage): {len(todo_av)}종목 {[s for _, s in todo_av]}", flush=True)
        for (pri, _), s in todo_av:
            got = fetch_fund_av(s, series[s][-1][3])
            if got == "limit":
                print("  Alpha Vantage 하루 한도 — 나머지는 Finviz 보조 수집으로 넘김", flush=True)
                av_failed.append((pri, s))
                break
            old = fund.get(s) or {}
            if got is None:
                av_failed.append((pri, s))
                continue
            if old.get("q") and got["q"] and got["q"][0][0] <= old["q"][0][0] and pri == 0:
                print(f"  재무 {s}: 새 분기가 아직 없음({got['q'][0][0]}) — {FUND_RETRY_DAYS}일 뒤 다시", flush=True)
                # ADR 환산(adr)을 한 종목은 이미 나눈 주식 수를 그대로 둠(새 값으로 바꾸면 sh만 다시 커짐)
                fund[s] = dict(old, sh=(old.get("sh") if old.get("adr") else got["sh"] or old.get("sh")), tried=today_s)
                continue
            fund[s] = {"cur": got["cur"], "q": got["q"] or old.get("q", []), "sh": got["sh"] or old.get("sh"), "sh1": got.get("sh1") or old.get("sh1"), "shq": got.get("shq") or old.get("shq"), "at": today_s}
            q = fund[s]["q"]
            print(f"  재무 {s}: 분기 {len(q)}개, 최근 {q[0][0] if q else '-'} ({got['cur']}), 주식 수 환산 {fund[s]['sh']}", flush=True)
            if got.get("limit"):
                print("  Alpha Vantage 하루 한도 — 나머지는 Finviz 보조 수집으로 넘김", flush=True)
                break

    # 2차 보조 수집(Finviz): Alpha Vantage 실패·한도 종목 + 남은 FUND_ALL(김진 탭 미국 개별주 포함)
    fv_seen = set()
    todo_fv = []
    for pri, s in av_failed:
        if s not in fv_seen:
            todo_fv.append(((pri, ""), s))
            fv_seen.add(s)
    for p, s in sorted((p, s) for s in FUND_ALL if s in avail and s not in fv_seen and (p := fund_need(s, fund.get(s), hist, today_s)) is not None):
        todo_fv.append((p, s))
        fv_seen.add(s)
    todo_fv = todo_fv[:FINVIZ_BUDGET]
    if todo_fv:
        print(f"재무 보조 받기 (Finviz): {len(todo_fv)}종목 {[s for _, s in todo_fv]}", flush=True)
        errs = 0
        for (pri, _), s in todo_fv:
            got = fetch_fund_finviz(s)
            old = fund.get(s) or {}
            if got == "err":
                errs += 1
                if errs >= 3:
                    print("  Finviz 연속 3회 접속 실패 — 보조 수집 중단", flush=True)
                    break
                time.sleep(FINVIZ_GAP)
                continue
            errs = 0
            if got is None:
                fund[s] = dict(old, tried=today_s)
                time.sleep(FINVIZ_GAP)
                continue
            if old.get("q") and got["q"] and got["q"][0][0] <= old["q"][0][0] and pri == 0:
                print(f"  재무(Finviz) {s}: 새 분기가 아직 없음({got['q'][0][0]}) — {FUND_RETRY_DAYS}일 뒤 다시", flush=True)
                fund[s] = dict(old, sh=(old.get("sh") if old.get("adr") else got["sh"] or old.get("sh")), tried=today_s)
                time.sleep(FINVIZ_GAP)
                continue
            fund[s] = {
                "cur": got["cur"],
                "q": got["q"] or old.get("q", []),
                "sh": got["sh"] or old.get("sh"),
                "sh1": got.get("sh1") or old.get("sh1"),
                "shq": got.get("shq") or old.get("shq"),
                "at": today_s,
                "src": "finviz",
            }
            q = fund[s]["q"]
            print(f"  재무(Finviz) {s}: 분기 {len(q)}개, 최근 {q[0][0] if q else '-'} ({got['cur']}), 주식 수 {fund[s]['sh']}", flush=True)
            time.sleep(FINVIZ_GAP)
    return fund


# ADR 1주가 보통주 여러 주인 종목(나스닥100·큰손 종목 중 PDD만, 1 ADS = 보통주 4주).
# Alpha Vantage 주식 수가 보통주 기준이면 시가총액·PSR이 그 배수로 커지므로 ADS 기준으로 나눔.
# 판단: QQQ 비중 1% 미만 종목들의 (시가총액 ÷ 비중) 중앙값과 비교해 배수(4) 이상 크면 보통주 기준으로 봄.
# (2026-11-18 시험: PDD를 ADS 기준 주식 수로 넣으면 2.0배, 보통주 기준이면 8.0배 → 그 사이 4로 가름)
# (모든 종목을 비중과 비교하는 검사는 쓰지 않음: 큰 종목은 QQQ가 비중을 깎고, 여러 주식 종류·ADR은 상장 주식만 세어 맞는 값도 2-3.6배 어긋남, 2026-11-18 확인)
ADR_RATIO = {"PDD": 4}


def adr_fix(fund, ndxw, series):
    ref = []
    for t, f in fund.items():
        w = ndxw.get(t)
        if f.get("sh") and w and w < 1 and t not in ADR_RATIO and series.get(t):
            ref.append(f["sh"] * series[t][-1][3] / w)
    if len(ref) < 10:
        return
    med = sorted(ref)[len(ref) // 2]
    for t, k in ADR_RATIO.items():
        f, w = fund.get(t), ndxw.get(t)
        if not f or not f.get("sh") or f.get("adr") or not w or not series.get(t):
            continue
        x = f["sh"] * series[t][-1][3] / w / med
        print(f"  ADR {t}: 시가총액÷비중이 다른 종목의 {x:.2f}배 (1 ADS = 보통주 {k}주)", flush=True)
        if x >= k:
            f["sh"] = round(f["sh"] / k)
            f["sh1"] = round(f["sh1"] / k) if f.get("sh1") else f.get("sh1")
            f["shq"] = [[d, round(v / k)] for d, v in f.get("shq") or []]
            f["adr"] = k
            print(f"  ADR {t}: 주식 수를 보통주 기준에서 ADS 기준으로 나눔(÷{k})", flush=True)


def fetch_fx(currencies, prev_fx):
    """달러가 아닌 매출 통화의 환율(1단위 = 몇 달러). Twelve Data exchange_rate. 실패하면 전날 값"""
    fx = dict(prev_fx or {})
    for c in sorted(currencies):
        try:
            j = get_json("https://api.twelvedata.com/exchange_rate?" + urllib.parse.urlencode({"symbol": f"{c}/USD", "apikey": KEY}))
            r = _num(j.get("rate"))
            if r:
                fx[c] = r
                print(f"  환율 {c}/USD {r}", flush=True)
            else:
                print(f"  환율 {c}/USD: 실패 - {str(j)[:100]!r}", flush=True)
        except Exception as e:
            print(f"  환율 {c}/USD: 실패 - {e}", flush=True)
        time.sleep(GAP)
    return fx


HIST_DAYS = 400   # 차트에 노란 배경으로 칠할 지난 실적 발표일 범위
AHEAD_DAYS = 60   # 다가오는 실적 일정 범위

# ── 지난 실적 발표일 바로잡기: 먼저 적고, 며칠 뒤 거래량을 보고 고침(버리지 않음) ──
# Alpha Vantage 일정은 추정일일 수 있음. 예정일이 지나면 그날을 바로 지난 발표일에 적고(재무 새 분기 확인이 늦어지지 않게)
# earnPending에 남겨 둠. 예정일 앞뒤 EARN_WIN거래일 뒤까지 시세가 쌓이면, 그 안에서 실적 반응 거래량이
# 50일 평균의 EARN_SPIKE배 이상이고 예정일 반응의 EARN_REL배 이상인 날이 따로 있으면 그날로 옮김. 아니면 예정일 그대로.
# 반응일: 장 전 발표는 그날, 장 마감 뒤 발표는 다음 거래일, 모르면 두 날 중 큰 쪽.
# 같은 종목에 45일 안 발표가 둘이면(한 분기에 두 번은 없음) 거래량 반응이 작은 쪽을 지움.
EARN_WIN, EARN_SPIKE, EARN_REL = 3, 1.3, 1.3   # 지난 발표일 459건 시험: 맞는 날을 옮긴 것 2.8%, 2거래일 어긋난 날 되찾기 71-80%
EARN_PENDING_DAYS = 15     # 이 기간 안에 판단할 시세가 안 쌓이면 예정일 그대로 확정
EARN_DUP_DAYS = 45


def _earn_react(rows, k, when, base):
    """k번째 날에 발표했다면 그 반응 거래량 ÷ 기준 평균"""
    days = [k] if when == "pre-market" else [k + 1] if when == "post-market" else [k, k + 1]
    vs = [rows[j][4] for j in days if 0 <= j < len(rows)]
    return max(vs) / base if vs and base > 0 else 0.0


def settle_earn_date(rows, date, when=""):
    """예정일 date를 그대로 둘지 옮길지 → 확정 날짜. 판단할 시세가 아직 모자라면 None"""
    if not rows:
        return None
    i = next((k for k, r in enumerate(rows) if r[0] >= date), None)
    if i is None or len(rows) <= i + EARN_WIN + 1 or i - EARN_WIN - 50 < 0:
        return None
    s = i - EARN_WIN
    base = sum(r[4] for r in rows[s - 50:s]) / 50
    r0 = _earn_react(rows, i, when, base)
    best, rb = i, r0
    for k in range(i - EARN_WIN, i + EARN_WIN + 1):
        rk = _earn_react(rows, k, when, base)
        if rk > rb:
            best, rb = k, rk
    if best != i and rb >= EARN_SPIKE and rb >= r0 * EARN_REL:
        return rows[best][0]
    return date


def earn_dedupe(hist, series):
    """같은 종목에 EARN_DUP_DAYS일 안 발표가 둘이면 거래량 반응이 작은 쪽을 지움(판단 못 하면 둘 다 둠)"""
    out = {}
    for s, ds in hist.items():
        rows, ds = series.get(s) or [], sorted(set(ds))
        def react(x):
            i = next((k for k, r in enumerate(rows) if r[0] >= x), None)
            if i is None or i < 50 or i + 1 >= len(rows):
                return None
            return _earn_react(rows, i, "", sum(r[4] for r in rows[i - 50:i]) / 50)
        keep = []
        for x in ds:
            if keep and (dt.date.fromisoformat(x) - dt.date.fromisoformat(keep[-1])).days < EARN_DUP_DAYS:
                a, b = react(keep[-1]), react(x)
                if a is not None and b is not None:
                    drop = x if b < a else keep[-1]
                    print(f"  실적 {s}: {keep[-1]}·{x} 45일 안 두 번 → {drop} 지움(거래량 반응 {a:.2f}배·{b:.2f}배)", flush=True)
                    if drop == keep[-1]:
                        keep[-1] = x
                    continue
            keep.append(x)
        out[s] = keep
    return out


def settle_pending(hist, pending, series, today):
    """earnPending(먼저 적어 둔 발표일)을 거래량으로 확인해 hist에서 고침 → (hist, 남은 pending)"""
    hist = {s: list(v) for s, v in hist.items()}
    left = {}
    for s, p in (pending or {}).items():
        d0, when = p.get("d"), p.get("w", "")
        if not d0:
            continue
        got = settle_earn_date(series.get(s), d0, when)
        if got is None:
            if (today - dt.date.fromisoformat(d0)).days < EARN_PENDING_DAYS:
                left[s] = p
            continue
        if got != d0:
            hist[s] = sorted({x for x in hist.get(s, []) if x != d0} | {got})
            print(f"  실적 {s}: 예정일 {d0} → 거래량으로 {got}에 옮김", flush=True)
    return earn_dedupe(hist, series), left


# ═════════ 6층 다른 투자자(김진 등) 목록: 대시보드에 없는 것만 따로 받음 ═════════
FOLLOW_DIR = os.path.join(ROOT, "follow")
MIN_BARS = 2               # 새 상장 종목은 일봉 2개부터(index.html MIN_BARS와 같은 값)
FOLLOW_DAYS = 460          # 1년 표시 252 + 200일선 + 단계(20일 기울기·10일 유지)
KR_CODE = re.compile(r"(\d{6})\.(KS|KQ)")
US_TICKER = re.compile(r"[A-Z][A-Z0-9.]{0,6}")
# 아시아 시장: 그 시장 시각으로 이때 전이면 오늘 봉은 아직 진행 중(마감 + 30분). 아침 미국 실행(한국 09:20-10:31)에서는 버려지고,
# 저녁 한국·아시아 실행(한국 20:30)에서 들어감. 한국은 NXT 애프터마켓이 20:00에 끝나고 Naver 통합 종가가 20:20 무렵 정해짐(2026-12-10)
ASIA_SETTLE = {"Asia/Seoul": dt.time(20, 20), "Asia/Tokyo": dt.time(16, 0), "Asia/Taipei": dt.time(14, 0),
               "Asia/Hong_Kong": dt.time(16, 40), "Asia/Shanghai": dt.time(15, 30)}


def follow_tickers(have_series=None):
    """follow/*.json 의 items[].t 중 위(Twelve Data)에서 안 받는 것.
    have_series가 있으면(저녁 실행 · 아침 실행 중) 그 안에 아직 없는 EXTRA 종목도 Yahoo로 임시 시세를 받음(새 종목이 아침 실행 전에 비지 않게)"""
    out = []
    if os.path.isdir(FOLLOW_DIR):
        for fn in sorted(os.listdir(FOLLOW_DIR)):
            if not fn.endswith(".json"):
                continue
            try:
                for it in json.load(open(os.path.join(FOLLOW_DIR, fn), encoding="utf-8")).get("items", []):
                    t = str(it.get("t") or "").strip()
                    if t and t not in out:
                        out.append(t)
            except Exception as e:
                print(f"  follow/{fn}: 읽기 실패 - {e}", flush=True)
    if have_series is None:
        skip = set(ALL) | set(MARKET)
    else:
        skip = set(have_series) | set(MARKET)
        for t in EXTRA:                  # 이미 받은 follow 기호(예: 유망주로 옮겨 온 종목)가 빠지지 않게 함께 둠
            if t not in out and t not in have_series:
                out.append(t)
    return [t for t in out if t not in skip]


def _num(v):
    """일봉 값을 짧게: 100 미만은 소수 4자리, 그 위는 2자리, 정수면 정수"""
    r = round(float(v), 4 if abs(v) < 100 else 2)
    return int(r) if r == int(r) else r


def _dedupe(rows):
    by = {}
    for r in rows:
        by[r[0]] = r                # 같은 날 두 줄이면 뒤의 것
    return [by[k] for k in sorted(by)]


def follow_naver(code):
    """Naver 증권 일봉(한국 종목·ETF, 키 없음): <item data="YYYYMMDD|시가|고가|저가|종가|거래량" />"""
    url = f"https://fchart.stock.naver.com/sise.nhn?symbol={code}&timeframe=day&count={FOLLOW_DAYS + 5}&requestType=0"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as r:
        text = r.read().decode("euc-kr", "replace")
    rows = []
    for m in re.finditer(r'data="(\d{8})\|([\d.]+)\|([\d.]+)\|([\d.]+)\|([\d.]+)\|(\d+)"', text):
        d, _o, h, l, c, v = m.groups()
        if float(h) <= 0 or float(l) <= 0 or float(c) <= 0:    # 거래 정지일
            continue
        rows.append([f"{d[:4]}-{d[4:6]}-{d[6:]}", _num(float(h)), _num(float(l)), _num(float(c)), int(v)])
    if len(rows) < MIN_BARS:      # 새 상장도 둘째 날부터 저장(화면 MIN_BARS와 같음)
        raise ValueError(f"일봉 {len(rows)}개")
    try:
        rows += naver_recent(code)    # 뒤에 붙인 것이 _dedupe에서 이김
    except Exception as e:
        print(f"  {code} Naver 일별 시세(통합) 실패 - {str(e)[:60]} (차트 일봉만)", flush=True)
    return _dedupe(rows), {"cur": "KRW", "type": "EQUITY", "tz": "Asia/Seoul", "src": "naver"}


def naver_recent(code):
    """Naver 일별 시세 최근 10일(KRX + NXT 통합). 차트 일봉(fchart)의 그날 봉은 KRX 정규장만이고 밤사이 통합 값으로 바뀜
    (2026-12-10 확인: 삼성전자 12-09 종가 19:13 182,100 → 다음 날 182,400, 12-10 거래량 차트 2,502만 주 대 통합 3,389만 주).
    지난날은 이미 통합 값이라, 그날 봉도 통합으로 맞춤. ETF처럼 NXT에 없는 것은 두 값이 같음."""
    j = get_json(f"https://m.stock.naver.com/api/stock/{code}/price?pageSize=10&page=1", timeout=20)
    out = []
    for x in j:
        n = lambda k: float(str(x.get(k) or 0).replace(",", ""))
        h, l, c = n("highPrice"), n("lowPrice"), n("closePrice")
        if h <= 0 or l <= 0 or c <= 0:
            continue
        out.append([str(x["localTradedAt"])[:10], _num(h), _num(l), _num(c), int(x.get("accumulatedTradingVolume") or 0)])
    return out


def follow_yahoo(sym):
    """Yahoo 일봉(키 없음): 지수 ^ · 선물 =F · 환율 =X · 코인 -USD · 미국·한국 종목. 날짜는 그 거래소 시각"""
    err = None
    for host in ("query1", "query2"):
        try:
            j = get_json(f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=2y&interval=1d",
                         headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"}, timeout=25)
            res = j["chart"]["result"][0]
            break
        except Exception as e:
            err = e
    else:
        raise err
    m, q = res["meta"], res["indicators"]["quote"][0]
    tz = m.get("exchangeTimezoneName") or "UTC"
    rows = []
    for i, ts in enumerate(res.get("timestamp") or []):
        h, l, c = q["high"][i], q["low"][i], q["close"][i]
        if h is None or l is None or c is None:
            continue
        rows.append([dt.datetime.fromtimestamp(ts, ZoneInfo(tz)).date().isoformat(), _num(h), _num(l), _num(c), int(q["volume"][i] or 0)])
    if len(rows) < MIN_BARS:      # 새 상장도 둘째 날부터 저장(화면 MIN_BARS와 같음)
        raise ValueError(f"일봉 {len(rows)}개")
    return _dedupe(rows), {"cur": m.get("currency"), "type": m.get("instrumentType"), "tz": tz, "src": "yahoo"}


def follow_treasury_spread():
    """미 재무부 일별 국채 금리(키 없음) → 10년 − 2년(%p). 하루 값 하나라 고가 = 저가 = 종가, 거래량 0"""
    import csv, io
    out, y = {}, dt.date.today().year
    for yr in (y - 2, y - 1, y):
        url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/"
               f"{yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value={yr}&page&_format=csv")
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
            text = r.read().decode("utf-8", "replace")
        for row in csv.DictReader(io.StringIO(text)):
            try:
                mo, da, ye = row["Date"].split("/")
                out[f"{ye}-{mo}-{da}"] = round(float(row["10 Yr"]) - float(row["2 Yr"]), 3)
            except (KeyError, ValueError):
                pass
    if len(out) < 30:
        raise ValueError(f"금리 {len(out)}일")
    return [[k, v, v, v, 0] for k, v in sorted(out.items())], {"cur": "%p", "type": "CALC", "tz": "America/New_York", "src": "treasury"}


def follow_twelve(t):
    """미국 종목 예비: Yahoo가 막혔거나 QQQ 기준일보다 뒤처졌을 때만(무료 키 분당 8회라 앞뒤로 띄움)"""
    time.sleep(GAP)
    return fetch_series(t, FOLLOW_DAYS) or [], {"cur": "USD", "type": "EQUITY", "tz": "America/New_York", "src": "twelvedata"}


def follow_trim(rows, tz, us_asof, now=None):
    """끝나지 않은 봉 버리기: 아시아 시장은 그 시장 오늘 봉이 마감 + 30분 전이면 버림,
    그 밖(미국 종목·지수·선물·환율·코인)은 QQQ 기준일(미국 마지막 완성일)까지만 — 선물·환율·코인은 다음 날짜 봉이 이미 열려 있음"""
    now = now or dt.datetime.now(dt.timezone.utc)
    if tz in ASIA_SETTLE:
        loc = now.astimezone(ZoneInfo(tz))
        if rows and rows[-1][0] == loc.date().isoformat() and loc.time() < ASIA_SETTLE[tz]:
            return rows[:-1]
        return rows
    return [r for r in rows if r[0] <= us_asof]


def follow_merge(new, old):
    """날짜가 뒤로 가지 않게: 새로 받은 일봉 뒤에 저장돼 있던 더 늦은 날 봉을 이어 붙임.
    (2026-12-10 한국 10:30 실행에서 Yahoo가 코스피·닛케이·대만·항셍 지수의 12-09 봉을 빼고 줘서 12-08로 돌아간 일)"""
    if not new or not old:
        return new, 0
    later = [r for r in old if r[0] > new[-1][0]]
    return new + later, len(later)


def fetch_follow(prev_follow, us_asof, only=None, have_series=None):
    """only가 있으면 그 기호만 받고 나머지는 저장된 그대로(한국·아시아 실행)"""
    syms = follow_tickers(have_series)
    if not syms:
        return {}
    old, old_meta = (prev_follow or {}).get("series", {}), (prev_follow or {}).get("meta", {})
    old_failed = (prev_follow or {}).get("failed", [])
    todo = [t for t in syms if only is None or t in only]
    out, meta, failed = {}, {}, []
    print(f"다른 투자자 목록 시세 받기: {len(todo)}개 (Naver · Yahoo · 미 재무부, 키 없음)", flush=True)
    for t in syms:
        if t not in todo:
            if t in old:
                out[t], meta[t] = old[t], old_meta.get(t, {})
            if t in old_failed:
                failed.append(t)
            continue
        if t == "T10Y2Y":
            tries = [("재무부", follow_treasury_spread)]
        elif KR_CODE.fullmatch(t):
            tries = [("Naver", lambda: follow_naver(t[:6])), ("Yahoo", lambda: follow_yahoo(t))]
        else:
            tries = [("Yahoo", lambda: follow_yahoo(t))]
            if KEY and US_TICKER.fullmatch(t):
                tries.append(("Twelve Data", lambda: follow_twelve(t)))
        rows, why, name, mt, kept = None, [], "", {}, 0
        for nm, fn in tries:
            try:
                r, m_ = fn()
                if not r:
                    why.append(f"{nm} 빈 응답")
                    continue
                if len(r) < 5 <= len(old.get(t) or []):           # 새 상장이 아닌데 몇 개만 온 응답: 긴 기록을 덮어쓰지 않음
                    why.append(f"{nm} 일봉 {len(r)}개뿐")
                    continue
                if nm == "Twelve Data" and (old_meta.get(t) or {}).get("type"):
                    m_ = {**m_, "type": old_meta[t]["type"]}      # SHY 같은 ETF를 EQUITY로 바꾸지 않게(화면 RS가 종류로 갈림)
                cand, k_ = follow_merge(follow_trim(r, m_.get("tz"), us_asof), old.get(t))
                if cand and (not rows or cand[-1][0] > rows[-1][0]):
                    rows, mt, kept, name = cand[-FOLLOW_DAYS:], m_, k_, nm
                # 미국 시간대가 QQQ 기준일보다 뒤처지면 다음 출처도 봄: Yahoo가 한국 아침(동부 20시 넘어)에도
                # 미국 종목의 그날 봉을 빼고 줌(2026-12-10 아침 실행에서 개별 종목 21개 모두 12-08, 지수는 12-09)
                if not rows or rows[-1][0] >= us_asof or m_.get("tz") in ASIA_SETTLE:
                    if rows:
                        break
                else:
                    why.append(f"{nm} {rows[-1][0]}까지")
            except Exception as e:
                why.append(f"{nm} {str(e)[:60]}")
        if rows:
            out[t], meta[t] = rows, mt
            note = (f" (저장된 뒤 {kept}일 이어 붙임)" if kept else "") + (f" ({' / '.join(why)})" if why else "")
            print(f"  {t} {name} {len(rows)}일 {rows[-1][0]} {rows[-1][3]}{note}", flush=True)
        else:
            failed.append(t)
            if t in old:
                out[t], meta[t] = old[t], old_meta.get(t, {})    # 실패하면 어제 데이터 유지
            print(f"  {t} 실패 - {' / '.join(why)}{' (어제 값 유지)' if t in old else ''}", flush=True)
        time.sleep(0.4)
    print(f"  다른 투자자 목록: {len(todo) - len([t for t in failed if t in todo])}/{len(todo)} 받음, 실패 {failed or '없음'}", flush=True)
    return {"series": out, "meta": meta, "failed": failed}


def asia_todo(fol, us_asof, have_series=None):
    """한국·아시아 실행에서 받을 기호: 한국 6자리 · 아시아 시간대 기호 + 아침에 QQQ 기준일까지 못 받은 기호(새 기호 포함)"""
    ser, meta = fol.get("series", {}), fol.get("meta", {})
    return [t for t in follow_tickers(have_series)
            if KR_CODE.fullmatch(t) or meta.get(t, {}).get("tz") in ASIA_SETTLE or not ser.get(t) or ser[t][-1][0] < us_asof]


def main_asia():
    """저녁 한국·아시아 실행(2026-12-10): follow와 generatedAsia만 바꾸고 나머지 칸은 그대로 씀."""
    if already_done_asia():
        return
    cur = json.load(open(OUT, encoding="utf-8"))
    fol = cur.get("follow") or {}
    us_asof = cur.get("asOf") or cur["series"]["QQQ"][-1][0]
    have_s = cur.get("series") or {}
    todo = asia_todo(fol, us_asof, have_series=have_s)
    print(f"한국·아시아 실행: {len(todo)}개 (QQQ 기준일 {us_asof})", flush=True)
    try:
        new = fetch_follow(fol, us_asof, only=todo, have_series=have_s)
    except Exception as e:
        sys.exit(f"한국·아시아 목록 받기 실패 - {e} (data.json 그대로)")
    data = {}
    for k, v in cur.items():
        if k == "generatedAsia":
            continue
        data[k] = v
        if k == "generated":
            data["generatedAsia"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    data["follow"] = new or fol
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"완료: 한국·아시아 {len(todo)}개, 실패 {(new or {}).get('failed') or '없음'}, 크기 {os.path.getsize(OUT) / 1e6:.1f}MB")


def main():
    if RUN_MARKET == "asia":
        return main_asia()
    if already_done():
        return
    if not KEY:
        sys.exit("TWELVE_DATA_KEY 환경변수가 없습니다.")
    prev = {}
    if os.path.exists(OUT):
        try:
            prev = json.load(open(OUT, encoding="utf-8"))
        except Exception:
            prev = {}
    old = dict((prev.get("follow") or {}).get("series") or {})   # 유망주로 옮겨 온 종목은 이전 follow 일봉도 실패 대비로
    old.update(prev.get("series", {}))
    wait_for_settle()

    series, failed = {}, []
    symbols = ALL + MARKET      # 시장 지표(QQQ)는 맨 마지막: 거래량이 가장 오래 쌓인 값(다시 받기 없음, 2026-12-06)
    print(f"시세 받기: {len(symbols)}종목 (약 {len(symbols) * GAP / 60:.0f}분)", flush=True)
    for i, s in enumerate(symbols, 1):
        t0 = time.time()
        rows = fetch_series(s, DAYS_MARKET if s in MARKET else DAYS_STOCK)
        if rows:
            series[s] = rows
        else:
            failed.append(s)
            if s in old:
                series[s] = old[s]  # 실패하면 어제 데이터 유지
        print(f"[{i}/{len(symbols)}] {s} {'OK' if rows else '실패'}", flush=True)
        time.sleep(max(0.0, GAP - (time.time() - t0)))

    if "QQQ" not in series:
        sys.exit("QQQ를 받지 못해 data.json을 갱신하지 않습니다.")
    try:
        follow = fetch_follow(prev.get("follow"), series["QQQ"][-1][0], have_series=series)
    except Exception as e:      # 다른 투자자 목록은 덤: 무슨 일이 있어도 본 데이터 저장을 막지 않음
        print(f"다른 투자자 목록: 실패 - {e} (어제 값 유지)", flush=True)
        follow = prev.get("follow") or {}

    partial = {}                                        # 잠정(의심값) 날짜 목록: 아래 교차 확인의 이상값 검사가 채움
    print("거래량 교차 확인 (Nasdaq)", flush=True)
    fixed = crosscheck_volumes(series, partial)
    # QQQ 비중: Alpha Vantage 보유 종목 → (막히면) Nasdaq → 전날 값
    print("QQQ 보유 종목 받기 (Alpha Vantage)", flush=True)
    hold = fetch_qqq_holdings_av()
    ndxw = hold or fetch_ndx_weights()
    ndxw_at = dt.date.today().isoformat() if ndxw else prev.get("ndxwAt")
    ndxw = ndxw or prev.get("ndxw") or {}

    # 알림: 전에 적힌 것 + 새로 생긴 것(같은 id는 한 번만), 최근 30건
    notices = list(prev.get("notices") or [])
    have = {n["id"] for n in notices}
    def add_notice(n):
        if n["id"] not in have:
            notices.append(n); have.add(n["id"])
    today_s = dt.date.today().isoformat()
    if hold:
        # 구성 차이는 '지금 상태'라서 예전 차이 알림은 지우고 지금 것만 남김(맞으면 알림 없음)
        notices = [n for n in notices if n.get("kind") != "holdings"]
        have = {n["id"] for n in notices}
        mine = set(STOCKS)
        held = {s for s in hold if not (s == "GOOG" and "GOOGL" in mine)}
        added, removed = sorted(held - mine), sorted(mine - held)
        # Alpha Vantage 목록은 한 주에 한 번쯤만 바뀜 → 정기 변경 직후 받은 것이 정확히 변경 전 구성이면 거꾸로 된 알림이라 내지 않음(30일까지)
        if (set(added), set(removed)) == (NDX_CHANGE["out"], NDX_CHANGE["in"]) and (dt.date.today() - dt.date.fromisoformat(NDX_CHANGE["date"])).days <= 30:
            print(f"  QQQ 보유 종목: 아직 {NDX_CHANGE['date']} 변경 전 목록 - 구성 차이 알림 안 함", flush=True)
        elif added or removed:
            add_notice({"id": "hold-" + ",".join(added) + "|" + ",".join(removed), "date": today_s, "kind": "holdings",
                        "title": "QQQ 보유 종목이 대시보드 목록과 다름",
                        "detail": ("새로 들어옴: " + ", ".join(added) if added else "") + (" · " if added and removed else "") + ("빠짐: " + ", ".join(removed) if removed else ""),
                        "added": added, "removed": removed})
            print(f"  QQQ 구성 차이: +{added} -{removed}", flush=True)
    news_checked = prev.get("newsCheckedAt")
    q = series.get("QQQ") or []
    # 매주 그 주 첫 거래일 자료를 받는 날 확인. 그날 실패했으면 그 주 안에 다음 실행에서 다시
    wk = lambda d: dt.date.fromisoformat(d).isocalendar()[:2]
    this_week = wk(q[-1][0]) if q else None
    if first_trading_day_of_week(q) or not news_checked or (this_week and wk(news_checked) < this_week):
        print("나스닥100 변경 발표 확인 (주 1회)", flush=True)
        got = [a for a in (fetch_ndx_announcements(),) if a is not None]
        if got:
            for ann in got:
                for n in ann:
                    add_notice(n)
            news_checked = today_s
    notices = sorted(notices, key=lambda n: n.get("date", ""), reverse=True)[:30]

    today = dt.date.today()
    pending = dict(prev.get("earnPending") or {})
    if "earnPending" not in prev:   # 처음 한 번: Alpha Vantage로 바꾼 뒤(2026-11-11부터) 확인 없이 적힌 발표일도 거래량으로 확인
        for s, v in (prev.get("earnHist") or {}).items():
            for x in v:
                if x >= "2026-11-11":
                    pending[s] = {"d": x, "w": ""}
    print("실적 일정 받기 (Alpha Vantage)", flush=True)
    av = fetch_earnings_av(ALL)
    if av is not None:
        # 지난 발표일: 전에 받아 둔 것 + 전에 '다가오는 일정'이었는데 이제 지나간 날
        hist_from = (today - dt.timedelta(days=HIST_DAYS)).isoformat()
        hist = {s: list(v) for s, v in (prev.get("earnHist") or {}).items()}
        for s, e in (prev.get("earnings") or {}).items():
            if e.get("date") and e["date"] < today.isoformat():
                hist.setdefault(s, []).append(e["date"])        # 먼저 적고(재무 새 분기 확인용), 며칠 뒤 거래량으로 확인
                if e["date"] not in (prev.get("earnHist") or {}).get(s, []):
                    pending[s] = {"d": e["date"], "w": e.get("time", "")}
        hist = {s: sorted({x for x in v if x >= hist_from}) for s, v in hist.items()}
        hist = {s: v for s, v in hist.items() if v}
        earnings = {}
        for s, rows in av.items():
            nxt = [x for x in rows if x["date"] >= today.isoformat() and x["date"] <= (today + dt.timedelta(days=AHEAD_DAYS)).isoformat()]
            if nxt:
                earnings[s] = nxt[0]
        upto_new = (today - dt.timedelta(days=1)).isoformat()
        print(f"  다가오는 실적 {len(earnings)}종목, 지난 실적 {sum(len(v) for v in hist.values())}건", flush=True)
    else:
        hist, earnings, upto_new = earnings_nasdaq(prev, today)
    hist, pending = settle_pending(hist, pending, series, today)
    if pending:
        print(f"  거래량 확인 기다리는 발표일 {len(pending)}건: {pending}", flush=True)

    fund = update_fund(prev.get("fund"), hist, series, today.isoformat(), follow.get("series") if isinstance(follow, dict) else None)
    adr_fix(fund, ndxw, series)
    curs = {f.get("cur") for f in fund.values() if re.fullmatch(r"[A-Z]{3}", f.get("cur") or "") and f.get("cur") != "USD"}
    if curs:
        print("환율 받기 (Twelve Data)", flush=True)
    fx = fetch_fx(curs, prev.get("fx")) if curs else {}

    data = {
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "generatedAsia": prev.get("generatedAsia"),    # 저녁 한국·아시아 실행 시각(그대로 이어 씀)
        "asOf": series["QQQ"][-1][0],
        "failed": failed,
        "partial": partial,
        "fixed": fixed,
        "ndxw": ndxw,
        "notices": notices,
        "newsCheckedAt": news_checked,
        "ndxwAt": ndxw_at,
        "earnings": earnings,
        "earnHist": hist,
        "earnHistUpTo": upto_new,
        "earnPending": pending,
        "fund": fund,
        "fx": fx,
        "follow": follow,
        "series": series,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"완료: 기준일 {data['asOf']}, 실패 {failed or '없음'}, 크기 {os.path.getsize(OUT) / 1e6:.1f}MB")


if __name__ == "__main__":
    main()
