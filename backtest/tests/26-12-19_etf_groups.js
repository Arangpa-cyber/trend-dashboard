// 섹터·산업 ETF 보유 종목으로 QQQ 산업 묶기 시험 (26-12-19, 논의 지시문 확인)
// 출처: SEC EDGAR Form N-PORT-P 공개 공시 (2026-07-31에서 2026-10-31 기준, 광의 섹터 33개 + 세부 산업 48개 = 81개 ETF)
//   ETF_SNAP[sym] = [kind(0=광의,1=산업), 순자산십억달러, 기준일, 전체주식수, {티커: 보유비중%}]
// 비교:
//   1) ETF 풀별 QQQ 100종목 포함률·누락·다중 편입 허브 종목
//   2) 산업 안 최근 가중 상관 (3년 일봉 756거래일, 반감기 63거래일, 큰 날 포함, 시장=QQQ 및 100종목 동일비중 EW100)
//   3) 2층 주도 산업 − 나머지 다음 60일 수익 (26-12-05_l2_recheck.js 방식, world('old') · world('new'))
//      주의: 옛 종목 89개(groups_old.json)는 현재 산업이 ETF 묶음에서 가장 많이 들어간 복수종목 묶음으로 사상(2026 ETF 스냅샷 적용, 미래 정보 포함)
// 실행: node backtest/tests/26-12-19_etf_groups.js

const fs = require('fs'), path = require('path');
const { world, groupsOld } = require('../lib/world.js');
const { P, med, mean } = require('../lib/stats.js');
const B = require('../lib/data.js');

const ETF_SNAP = {"AIQ":[1,10.174,"2026-08-31",88,{"ADBE":0.9214,"AMD":2.3791,"GOOGL":2.913,"AMZN":3.0324,"AAPL":2.6866,"APP":0.7556,"AVGO":2.5739,"CDNS":0.7396,"CSCO":2.6725,"CRWV":0.2987,"DDOG":0.6165,"GEHC":0.3113,"INTC":2.4355,"MRVL":1.4675,"META":2.5749,"MU":2.6394,"MSFT":3.6252,"NFLX":3.2086,"NVDA":2.8846,"NXPI":0.4459,"PLTR":4.1203,"QCOM":1.4225,"STX":1.4712,"SHOP":1.4226,"SPCX":3.3144,"SNPS":0.6618,"TSLA":3.1395,"TRI":0.3683,"WDAY":0.4183}],"ARKF":[1,0.701,"2026-07-31",40,{"PLTR":4.2291,"CRWD":2.3227,"NVDA":2.5489,"MELI":3.4825,"META":3.5019,"DASH":1.5809,"ABNB":1.7794,"AMD":3.5111,"SHOP":9.2402,"AMZN":4.3484}],"ARKX":[1,0.759,"2026-07-31",35,{"PLTR":2.9364,"TER":3.9576,"SPCX":7.6711,"SNPS":0.9655,"HONA":0.5431,"NVDA":3.3905,"DASH":1.7821,"TSLA":3.0379,"AMD":4.9277,"RKLB":4.7384,"GOOGL":4.6517,"AMZN":4.8951}],"BOTZ":[1,3.439,"2026-08-31",60,{"GOOGL":2.2573,"ISRG":6.0737,"NVDA":9.641,"TSLA":1.8163}],"BUG":[1,1.732,"2026-08-31",30,{"CRWD":7.6705,"FTNT":7.5034,"PANW":7.8847}],"CHAT":[1,1.776,"2026-07-31",47,{"AMD":3.3947,"GOOGL":5.9153,"AMZN":2.8101,"ARM":2.3527,"ASML":2.7085,"ALAB":2.561,"AVGO":4.3104,"CRWV":2.5801,"CRWD":1.5066,"INTC":1.0391,"LITE":1.3686,"MRVL":1.5061,"META":1.9618,"MU":3.2226,"MSFT":2.7784,"MPWR":0.9951,"NBIS":2.9178,"NVDA":6.4268}],"CIBR":[1,17.322,"2026-09-30",45,{"AVGO":7.3603,"PANW":8.0701,"CRWD":8.8957,"MSFT":1.9619,"DDOG":2.2418,"CSCO":7.5608,"GOOGL":1.9674,"FTNT":8.1172}],"CLOU":[1,0.382,"2026-08-31",38,{"GOOGL":1.2619,"AMZN":1.4025,"DDOG":5.1226,"MSFT":1.7752,"SHOP":3.4765,"WDAY":4.6085}],"DTCR":[1,2.143,"2026-08-31",25,{"AMD":1.7938,"AVGO":1.8928,"INTC":1.7519,"MRVL":2.0681,"MCHP":1.7162,"MU":2.1361,"NVDA":2.0937}],"ESPO":[1,0.247,"2026-09-30",25,{"TTWO":6.4147}],"FDN":[1,5.234,"2026-09-30",41,{"CRWV":1.1392,"CPRT":0.7854,"GOOGL":10.3828,"NFLX":5.7539,"WDAY":1.3047,"DASH":2.3538,"META":11.0828,"ABNB":2.2989,"DDOG":3.1373,"AMZN":9.8616,"CSCO":8.555,"BKNG":4.1762,"PYPL":1.5275}],"FINX":[1,0.175,"2026-08-31",74,{"INTU":4.3504,"PYPL":6.2787}],"FTEC":[0,19.851,"2026-07-31",281,{"ADBE":0.4641,"AMD":3.1832,"ADI":0.7763,"AAPL":16.2126,"AMAT":1.6926,"APP":0.4135,"ALAB":0.2399,"ADSK":0.2488,"AVGO":4.1963,"CDNS":0.4248,"CSCO":1.9153,"CRWV":0.0017,"CRWD":0.8319,"DDOG":0.4066,"FTNT":0.4816,"INTC":1.6536,"INTU":0.3781,"KLAC":1.0253,"LRCX":1.5427,"LITE":0.2501,"MRVL":0.7063,"MSFT":10.9328,"MSTR":0.0558,"MCHP":0.2067,"MU":3.8211,"MPWR":0.3225,"NVDA":17.0945,"PLTR":1.1314,"PANW":1.1671,"QCOM":0.6803,"ROP":0.2128,"SNDK":0.7571,"SNPS":0.3297,"TER":0.293,"TXN":1.0689,"WDC":0.8298,"WDAY":0.1821,"STX":0.8221,"NXPI":0.277}],"HACK":[1,3.326,"2026-09-30",23,{"AVGO":6.6508,"CSCO":5.745,"CRWD":6.2663,"FTNT":5.1555,"PANW":5.882}],"HERO":[1,0.064,"2026-08-31",40,{"TTWO":5.4487}],"IBB":[1,11.197,"2026-09-30",243,{"ALNY":2.3105,"AMGN":7.7777,"GILD":8.084,"MRNA":4.9388,"REGN":5.2757,"VRTX":7.6173}],"IBUY":[1,0.12,"2026-09-30",82,{"PYPL":2.7766,"PDD":0.5558,"WMT":0.4827,"SHOP":1.0261,"BKNG":2.367,"MELI":0.6852,"ABNB":2.8088,"AMZN":2.2158,"AAPL":0.6997,"CPRT":1.9982,"DASH":2.6725}],"ICLN":[1,2.306,"2026-07-31",123,{}],"IDU":[0,1.46,"2026-07-31",45,{"CEG":5.2025,"XEL":3.0143,"AEP":4.2999,"EXC":2.8989}],"IGV":[1,13.912,"2026-09-30",106,{"ADBE":3.3029,"APP":2.7252,"ADSK":1.5272,"CDNS":3.149,"CRWD":8.8657,"DDOG":3.1761,"FTNT":3.8154,"INTU":2.6118,"MSFT":8.5015,"MSTR":1.9329,"PLTR":8.9914,"PANW":9.6621,"ROP":1.1967,"SNPS":2.8841,"TTWO":1.263,"WDAY":1.3257}],"IHF":[1,1.355,"2026-09-30",61,{}],"IHI":[1,3.446,"2026-09-30",49,{"IDXX":4.5757,"ISRG":14.9234,"DXCM":4.5534,"GEHC":4.1289}],"IPAY":[1,0.146,"2026-09-30",40,{"PYPL":5.7338}],"ITA":[1,12.136,"2026-09-30",50,{"HONA":3.8156,"AXON":2.666,"RKLB":2.9804}],"IYC":[0,1.193,"2026-07-31",157,{"ABNB":1.0382,"SBUX":1.9897,"BKNG":2.4744,"CPRT":0.4256,"ROST":1.3143,"TSLA":6.4996,"AMZN":15.9995,"TTWO":0.7371,"MAR":1.3476,"WMT":4.1927,"COST":4.1654,"ORLY":1.2287,"NFLX":3.6873}],"IYE":[0,1.756,"2026-07-31",40,{"BKR":2.6337,"FANG":1.7046}],"IYF":[0,4.431,"2026-07-31",142,{}],"IYH":[0,3.563,"2026-07-31",100,{"GEHC":0.5089,"REGN":1.2698,"ISRG":2.0511,"ALNY":0.4512,"IDXX":0.7271,"GILD":2.6643,"VRTX":1.9978,"AMGN":3.4244,"DXCM":0.5273,"MRNA":0.3286}],"IYJ":[0,1.943,"2026-07-31",211,{"HON":0.9224,"CTAS":0.8345,"PAYX":0.45,"ADP":1.2775,"RKLB":0.4174,"PYPL":0.6128,"ODFL":0.4737,"PCAR":0.8197,"HONA":0.7846,"CSX":1.1194,"AXON":0.4869}],"IYK":[0,1.415,"2026-07-31",53,{"MNST":2.9334,"PEP":7.399,"MDLZ":3.2064,"KDP":1.8318}],"IYM":[0,1.16,"2026-07-31",39,{"LIN":20.3523,"FAST":4.4787}],"IYT":[1,2.234,"2026-07-31",43,{"CSX":9.3822,"ODFL":3.9647}],"IYW":[0,23.584,"2026-07-31",149,{"META":3.7913,"LRCX":1.9099,"CRWD":0.9991,"MPWR":0.3521,"NVDA":13.6513,"TXN":1.3077,"CRWV":0.1307,"TER":0.3006,"MSFT":10.6833,"INTU":0.4465,"SNDK":0.9219,"MSTR":0.1589,"WDC":0.9604,"AAPL":13.1525,"PLTR":1.4252,"INTC":2.0629,"APP":0.4955,"MRVL":0.8532,"DASH":0.3838,"FTNT":0.512,"AMAT":2.099,"QCOM":0.8122,"ROP":0.2098,"PANW":1.3955,"ADBE":0.5279,"CDNS":0.489,"ALAB":0.2488,"MCHP":0.2062,"WDAY":0.1715,"GOOGL":11.2281,"ADI":0.9353,"AMD":3.0601,"DDOG":0.4593,"MU":2.9715,"AVGO":4.6236,"ADSK":0.2586,"KLAC":1.2472,"SNPS":0.3778}],"IYZ":[0,1.065,"2026-09-30",22,{"TMUS":3.366,"CMCSA":3.2468,"LITE":3.4819,"SPCX":3.7897,"CSCO":22.6689}],"NLR":[1,3.547,"2026-09-30",25,{"CEG":8.1692}],"OIH":[1,1.815,"2026-09-30",25,{"BKR":11.6599}],"PAVE":[1,13.505,"2026-08-31",100,{"CSX":3.0099,"FAST":3.3625}],"PEJ":[1,0.358,"2026-10-31",30,{"MAR":5.7441,"ABNB":4.441,"SBUX":5.0446}],"PPA":[1,8.263,"2026-07-31",61,{"HONA":4.0946,"RKLB":1.5675,"PLTR":1.2254,"AXON":3.1975}],"PSI":[1,2.257,"2026-10-31",30,{"ADI":6.4232,"AMAT":4.6774,"AMD":6.0614,"INTC":4.3259,"MCHP":3.3029,"MU":5.456,"TER":2.3504,"TXN":6.6575,"LRCX":4.3727,"KLAC":4.9568}],"SKYY":[1,3.327,"2026-09-30",65,{"MSFT":3.5143,"GOOGL":3.5243,"ADBE":1.4242,"INTU":0.4445,"DDOG":0.6693,"APP":1.6175,"CSCO":2.2573,"WDAY":0.5588,"AMZN":3.3338,"CRWD":0.6639,"PANW":0.6023,"CRWV":2.9726,"SHOP":1.7489}],"SMH":[1,74.88,"2026-09-30",25,{"AMD":5.5664,"ADI":4.0499,"AMAT":4.6436,"ARM":1.1265,"ALAB":1.1244,"AVGO":5.1958,"CDNS":1.9157,"INTC":4.8181,"KLAC":4.5372,"LRCX":4.4282,"MRVL":4.4696,"MCHP":0.7799,"MU":4.9137,"MPWR":1.1882,"NVDA":19.3652,"QCOM":3.7194,"SNPS":1.7777,"TER":1.2553,"TXN":4.5585,"ASML":4.47,"NXPI":1.0139}],"SOXX":[1,48.435,"2026-09-30",31,{"AMD":9.28,"ADI":3.9111,"AMAT":3.983,"ARM":0.4965,"ALAB":2.4985,"AVGO":6.7713,"INTC":9.5911,"KLAC":3.9666,"LRCX":3.8902,"MRVL":4.4566,"MCHP":2.0478,"MU":7.9328,"MPWR":3.1527,"NVDA":7.3863,"QCOM":3.8542,"TER":3.0715,"TXN":3.8327,"ASML":1.4592,"NXPI":2.9533}],"SRVR":[1,0.371,"2026-07-31",65,{"CEG":0.5312}],"UFO":[1,0.587,"2026-07-31",64,{"CMCSA":1.0545,"RKLB":3.5846,"SPCX":3.805,"HONA":2.7863}],"URA":[1,5.439,"2026-07-31",57,{}],"VAW":[0,4.549,"2026-08-31",110,{"LIN":14.6202}],"VCR":[0,6.634,"2026-08-31",277,{"AMZN":21.9764,"SBUX":1.8436,"TSLA":15.4335,"MAR":1.2023,"BKNG":2.433,"DASH":1.3875,"ORLY":1.1594,"ABNB":1.2339,"MELI":1.3652,"ROST":1.1485}],"VDC":[0,9.252,"2026-08-31",103,{"COST":11.4025,"WMT":12.8232,"MDLZ":2.6589,"MNST":2.2732,"KDP":1.482,"PEP":4.2922}],"VDE":[0,13.263,"2026-08-31",111,{"FANG":1.3943,"BKR":2.3131}],"VFH":[0,14.773,"2026-08-31",424,{"PYPL":0.3008}],"VGT":[0,170.656,"2026-08-31",318,{"TER":0.253,"SNPS":0.3475,"AAPL":15.8276,"ADI":0.718,"AMD":2.9572,"MSFT":11.3229,"LITE":0.2975,"ADBE":0.5063,"INTU":0.4052,"NXPI":0.2526,"MRVL":0.7452,"ADSK":0.2575,"WDC":0.637,"INTC":1.5449,"MPWR":0.2664,"DDOG":0.3239,"MCHP":0.189,"STX":0.7389,"CDNS":0.4039,"ROP":0.2164,"FTNT":0.4625,"QCOM":0.7374,"TXN":0.9504,"SNDK":0.9162,"CRWV":0.0003,"MSTR":0.1482,"PANW":1.2438,"KLAC":0.9234,"CRWD":0.9325,"MU":4.191,"AMAT":1.4363,"NVDA":17.7732,"LRCX":1.4921,"PLTR":1.619,"WDAY":0.2114,"ALAB":0.1994,"AVGO":4.0511,"CSCO":1.7167}],"VHT":[0,22.044,"2026-08-31",417,{"GEHC":0.4503,"AMGN":3.2095,"REGN":1.15,"ISRG":1.854,"DXCM":0.4853,"VRTX":1.9184,"IDXX":0.6125,"ALNY":0.4422,"MRNA":0.5603,"GILD":2.5158}],"VIS":[0,8.565,"2026-08-31",397,{"CSX":1.3489,"ODFL":0.5386,"PCAR":0.938,"HONA":0.7216,"ADP":1.6545,"FAST":0.813,"CTAS":0.9854,"RKLB":0.4775,"CPRT":0.4221,"AXON":0.6214,"PAYX":0.5897,"HON":0.9745}],"VNQ":[0,73.107,"2026-07-31",141,{}],"VOX":[0,5.935,"2026-08-31",111,{"TMUS":2.7144,"GOOGL":22.582,"META":20.5384,"SPCX":2.0308,"APP":1.6318,"TTWO":1.9141,"CMCSA":3.0515,"NFLX":5.4707}],"VPU":[0,10.077,"2026-08-31",68,{"XEL":3.2337,"CEG":5.7918,"AEP":4.5551,"EXC":3.0611}],"WCLD":[1,0.282,"2026-09-30",65,{"SHOP":1.5334,"WDAY":1.4707,"PLTR":1.6026,"CRWD":2.1264,"DDOG":1.7894,"ADBE":1.347,"PANW":1.7129}],"XAR":[1,5.537,"2026-09-30",50,{"AXON":2.6001,"HONA":3.0828,"RKLB":3.3314}],"XBI":[1,10.358,"2026-09-30",159,{"ALNY":1.3733,"AMGN":1.547,"GILD":1.4695,"MRNA":2.0391,"REGN":1.3482,"VRTX":1.4407}],"XHB":[1,1.43,"2026-09-30",35,{}],"XHE":[1,0.186,"2026-09-30",71,{"DXCM":1.6348,"GEHC":1.5939,"IDXX":1.6108,"ISRG":1.8293}],"XLB":[0,7.777,"2026-09-30",25,{"LIN":12.2546}],"XLC":[0,22.529,"2026-09-30",23,{"GOOGL":20.9941,"APP":4.2455,"CMCSA":3.9461,"META":22.1877,"NFLX":4.081,"TMUS":4.1007,"TTWO":4.3824}],"XLE":[0,39.13,"2026-09-30",21,{"BKR":2.9113,"FANG":2.0072}],"XLF":[0,50.969,"2026-09-30",76,{"PYPL":0.5968}],"XLI":[0,29.827,"2026-09-30",83,{"ADP":1.9295,"AXON":0.6466,"CSX":1.6216,"CTAS":1.2634,"CPRT":0.4324,"FAST":1.0697,"HONA":0.9244,"HON":1.2583,"ODFL":0.6111,"PCAR":1.0879,"PAYX":0.594}],"XLK":[0,127.298,"2026-09-30",74,{"ADBE":0.5406,"AMD":5.0613,"ADI":1.0953,"AAPL":13.6065,"AMAT":2.3015,"ADSK":0.25,"AVGO":4.6776,"CDNS":0.5154,"CSCO":2.4047,"CRWD":1.5282,"DDOG":0.5199,"FTNT":0.6245,"INTC":3.3865,"INTU":0.4275,"KLAC":1.4437,"LRCX":2.3302,"LITE":0.4878,"MRVL":1.3116,"MSFT":10.6625,"MCHP":0.2394,"MU":4.4678,"MPWR":0.3753,"NVDA":15.4729,"PLTR":2.4394,"PANW":1.8355,"QCOM":1.1142,"ROP":0.1959,"SNDK":1.44,"SNPS":0.4721,"TER":0.3553,"TXN":1.45,"WDC":0.9288,"WDAY":0.217,"STX":1.185,"NXPI":0.3395}],"XLP":[0,13.446,"2026-09-30",33,{"COST":9.1968,"KDP":2.7052,"MDLZ":4.2594,"MNST":3.8998,"PEP":4.2629,"WMT":10.5501}],"XLRE":[0,7.653,"2026-09-30",30,{}],"XLU":[0,21.327,"2026-09-30",31,{"AEP":5.2033,"CEG":6.743,"EXC":3.3597,"XEL":3.5467}],"XLV":[0,43.393,"2026-09-30",60,{"AMGN":3.724,"DXCM":0.5321,"GEHC":0.4825,"GILD":3.0202,"IDXX":0.6723,"ISRG":2.3475,"MRNA":1.1684,"REGN":1.2148,"VRTX":2.1654}],"XLY":[0,21.273,"2026-09-30",47,{"ABNB":1.8787,"AMZN":23.4093,"BKNG":3.412,"DASH":1.9251,"MAR":2.1199,"ORLY":1.9259,"ROST":2.0869,"SBUX":2.9857,"TSLA":17.6823}],"XNTK":[1,2.086,"2026-09-30",35,{"ADBE":1.3992,"AMD":6.0346,"GOOGL":2.3129,"AMZN":2.29,"AAPL":2.4872,"AMAT":4.1016,"APP":0.9005,"BKNG":1.5972,"AVGO":2.0281,"CSCO":2.8762,"CRWD":4.3598,"META":2.3401,"INTC":6.61,"INTU":0.8544,"LRCX":4.2545,"MRVL":6.5057,"MSFT":2.2282,"MU":9.1798,"NFLX":1.5195,"NVDA":2.7121,"PLTR":2.1181,"QCOM":2.1454,"SHOP":1.8773,"TSLA":1.607,"TXN":3.2458,"ASML":3.485}],"XOP":[1,3.619,"2026-09-30",51,{"FANG":2.6041}],"XPH":[1,0.524,"2026-09-30",61,{}],"XRT":[1,0.435,"2026-09-30",74,{"AMZN":1.4307,"COST":1.4619,"ORLY":1.438,"ROST":1.5014,"WMT":1.4232}],"XSD":[1,3.123,"2026-09-30",47,{"AMD":2.7122,"ADI":2.5103,"ALAB":2.7361,"AVGO":2.2267,"INTC":2.6143,"MRVL":2.5974,"MCHP":2.4607,"MU":2.3945,"MPWR":2.5855,"NVDA":2.3591,"QCOM":2.4101,"TXN":2.4736,"NXPI":2.4571}],"XSW":[1,0.473,"2026-09-30",131,{"ADBE":0.7183,"ADSK":0.7715,"CDNS":0.8851,"CRWD":0.9721,"DDOG":0.9272,"FTNT":0.8675,"INTU":0.67,"MSFT":0.796,"MSTR":0.88,"PLTR":0.8415,"PANW":0.9046,"ROP":0.6828,"SNPS":0.8436,"TTWO":0.7498,"WDAY":0.7808}],"XTL":[1,0.533,"2026-09-30",39,{"CSCO":2.9905,"CMCSA":2.6906,"LITE":2.9861,"SPCX":3.1087,"TMUS":2.796}],"XTN":[1,0.296,"2026-09-30",44,{"CSX":2.7954,"ODFL":2.7775}]};

const t0 = Date.now();
const WO = world('old'), WN = world('new');
const A = WO.A, SOLO = A.SOLO_G;

// 현재 20개 산업 (index.html UNIVERSE)
const CUR_GROUPS = {};
const CUR_T2G = {};
A.UNIVERSE.forEach(([g, it]) => {
  CUR_GROUPS[g] = it.map(([t]) => t);
  it.forEach(([t]) => { CUR_T2G[t] = g; });
});
const ALL_T = Object.keys(CUR_T2G).sort();

// ETF 메타 파싱
const ETFS = {};
for (const [sym, arr] of Object.entries(ETF_SNAP)) {
  const holds = arr[4];
  ETFS[sym] = {
    sym,
    kind: arr[0] === 0 ? 'broad' : 'ind',
    aumB: arr[1],
    rep: arr[2],
    nTotal: arr[3],
    nQQQ: Object.keys(holds).length,
    holds,
  };
}
const BROAD_SPDR = ['XLK', 'XLF', 'XLV', 'XLY', 'XLP', 'XLI', 'XLE', 'XLU', 'XLB', 'XLC', 'XLRE'];
const BROAD_ALL = Object.keys(ETFS).filter((k) => ETFS[k].kind === 'broad');
const IND_1B = Object.keys(ETFS).filter((k) => ETFS[k].kind === 'ind' && ETFS[k].aumB >= 1.0);
const IND_ALL = Object.keys(ETFS).filter((k) => ETFS[k].kind === 'ind');
const POOL_63 = Object.keys(ETFS).filter((k) => ETFS[k].aumB >= 1.0);
const POOL_81 = Object.keys(ETFS);

// 1. 커버리지 및 허브 종목 확인
console.log('=== 1. ETF별 QQQ 100종목 포함률 및 누락 종목 ===');
for (const [label, pool] of [
  ['SPDR 광의 11섹터', BROAD_SPDR],
  ['광의 섹터 33개', BROAD_ALL],
  ['산업 ETF 순자산 10억$+ 30개', IND_1B],
  ['산업 ETF 전체 48개', IND_ALL],
  ['광의+산업 10억$+ 63개', POOL_63],
  ['전체 81개 ETF', POOL_81],
]) {
  const miss = ALL_T.filter((t) => !pool.some((e) => ETFS[e].holds[t] > 0));
  console.log(`  ${label.padEnd(28)}: 포함 ${String(100 - miss.length).padStart(2)}/100 · 누락 ${String(miss.length).padStart(2)}개 (${miss.join(' ')})`);
}

console.log('\n가장 많은 ETF(순자산 10억$+ 63개)에 동시 편입된 종목 상위 10개:');
const hubs = ALL_T.map((t) => {
  const all = POOL_63.filter((e) => ETFS[e].holds[t] > 0);
  const ind = IND_1B.filter((e) => ETFS[e].holds[t] > 0).sort();
  return { t, g: CUR_T2G[t], nAll: all.length, nInd: ind.length, ind };
}).sort((a, b) => b.nAll - a.nAll || b.nInd - a.nInd || a.t.localeCompare(b.t));
for (const h of hubs.slice(0, 10)) {
  console.log(`  ${h.t.padEnd(5)} [${h.g.padEnd(13)}] 전체 ${String(h.nAll).padStart(2)}개 · 산업 ${String(h.nInd).padStart(2)}개 (${h.ind.join(' ')})`);
}

// 2. 군집화 함수
function buildVecs(pool, mode) {
  const vecs = {};
  for (const t of ALL_T) {
    const v = {};
    for (const e of pool) {
      const w = ETFS[e].holds[t];
      if (!w) continue;
      const aum = Math.max(ETFS[e].aumB, 0.01);
      const nq = Math.max(ETFS[e].nQQQ, 1);
      let val = 1.0;
      if (mode === 'bin') val = 1.0;
      else if (mode === 'aum_bin') val = Math.sqrt(aum);
      else if (mode === 'aum_w') val = Math.sqrt(aum) * w;
      else if (mode === 'idf_logaum') val = Math.sqrt(Math.log1p(aum)) / Math.sqrt(nq);
      else if (mode === 'idf_logaum_w') val = Math.sqrt(Math.log1p(aum)) * Math.sqrt(w) / Math.sqrt(nq);
      v[e] = val;
    }
    const norm = Math.sqrt(Object.values(v).reduce((s, x) => s + x * x, 0));
    const unit = {};
    if (norm > 0) for (const [k, val] of Object.entries(v)) unit[k] = val / norm;
    vecs[t] = { unit, norm };
  }
  return vecs;
}

function cosSim(vecs, a, b) {
  const va = vecs[a].unit, vb = vecs[b].unit;
  if (!vecs[a].norm || !vecs[b].norm) return 0;
  let dot = 0;
  for (const k in va) if (vb[k]) dot += va[k] * vb[k];
  return dot;
}

function hacWard(tickers, vecs, kTarget, prefix = 'E') {
  const cov = tickers.filter((t) => vecs[t].norm > 0);
  const uncov = tickers.filter((t) => vecs[t].norm === 0);
  const clusters = cov.map((t) => [t]);
  function centroid(cl) {
    const c = {};
    for (const t of cl) for (const [k, v] of Object.entries(vecs[t].unit)) c[k] = (c[k] || 0) + v;
    for (const k in c) c[k] /= cl.length;
    return c;
  }
  function sqDist(c1, c2) {
    let s = 0;
    for (const k in c1) { const d = c1[k] - (c2[k] || 0); s += d * d; }
    for (const k in c2) if (!(k in c1)) s += c2[k] * c2[k];
    return s;
  }
  const cents = clusters.map(centroid);
  while (clusters.length > kTarget) {
    let bestD = Infinity, bi = -1, bj = -1;
    for (let i = 0; i < clusters.length; i++) {
      const ni = clusters[i].length;
      for (let j = i + 1; j < clusters.length; j++) {
        const nj = clusters[j].length;
        const d = ((ni * nj) / (ni + nj)) * sqDist(cents[i], cents[j]);
        if (d < bestD) { bestD = d; bi = i; bj = j; }
      }
    }
    clusters[bi] = clusters[bi].concat(clusters[bj]);
    cents[bi] = centroid(clusters[bi]);
    clusters.splice(bj, 1);
    cents.splice(bj, 1);
  }
  const out = {}, solos = [...uncov];
  let idx = 1;
  clusters.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]));
  for (const cl of clusters) {
    if (cl.length === 1) solos.push(cl[0]);
    else out[prefix + String(idx++).padStart(2, '0')] = [...cl].sort();
  }
  if (solos.length) out[SOLO] = solos.sort();
  return out;
}

function louvainAuto(tickers, vecs, resolution = 1.5, prefix = 'M') {
  const cov = tickers.filter((t) => vecs[t].norm > 0);
  const uncov = tickers.filter((t) => vecs[t].norm === 0);
  const adj = {}, deg = {};
  for (const t of cov) { adj[t] = {}; deg[t] = 0; }
  let m2 = 0;
  for (let i = 0; i < cov.length; i++) {
    for (let j = i + 1; j < cov.length; j++) {
      const a = cov[i], b = cov[j], w = cosSim(vecs, a, b);
      if (w > 0) {
        adj[a][b] = adj[b][a] = w;
        deg[a] += w; deg[b] += w; m2 += 2 * w;
      }
    }
  }
  const comm = {};
  cov.forEach((t, i) => { comm[t] = i; });
  let improved = true;
  while (improved) {
    improved = false;
    for (const t of cov) {
      const cur = comm[t], cW = {}, cTot = {};
      for (const u of cov) if (u !== t) cTot[comm[u]] = (cTot[comm[u]] || 0) + deg[u];
      for (const [u, w] of Object.entries(adj[t])) cW[comm[u]] = (cW[comm[u]] || 0) + w;
      const curScore = (cW[cur] || 0) - resolution * deg[t] * (cTot[cur] || 0) / m2;
      let bestC = cur, bestGain = 0;
      const cands = new Set([...Object.keys(cW).map(Number), cur]);
      for (const cand of cands) {
        const sc = (cW[cand] || 0) - resolution * deg[t] * (cTot[cand] || 0) / m2;
        if (sc - curScore > bestGain + 1e-12) { bestGain = sc - curScore; bestC = cand; }
      }
      if (bestC !== cur) { comm[t] = bestC; improved = true; }
    }
  }
  const byC = {};
  for (const t of cov) (byC[comm[t]] = byC[comm[t]] || []).push(t);
  const out = {}, solos = [...uncov];
  let idx = 1;
  for (const cl of Object.values(byC).sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]))) {
    if (cl.length === 1) solos.push(cl[0]);
    else out[prefix + String(idx++).padStart(2, '0')] = [...cl].sort();
  }
  if (solos.length) out[SOLO] = solos.sort();
  return out;
}

function spdrPartition() {
  const raw = {}, solos = [];
  for (const t of ALL_T) {
    const hit = BROAD_SPDR.find((e) => ETFS[e].holds[t] > 0);
    if (hit) (raw[hit] = raw[hit] || []).push(t);
    else solos.push(t);
  }
  const out = {};
  for (const [k, ts] of Object.entries(raw)) {
    if (ts.length === 1) solos.push(ts[0]);
    else out[k] = ts.sort();
  }
  out[SOLO] = solos.sort();
  return out;
}

const v63_aumW = buildVecs(POOL_63, 'aum_w');
const v63_idf = buildVecs(POOL_63, 'idf_logaum');
const v63_idfw = buildVecs(POOL_63, 'idf_logaum_w');
const v81_idfw = buildVecs(POOL_81, 'idf_logaum_w');

const SCHEMES = [
  ['현재 20개 산업', CUR_GROUPS, true],
  ['SPDR 광의 11섹터 (GICS)', spdrPartition(), false],
  ['ETF 63개($1B+) 순자산×비중 Ward(k=20)', hacWard(ALL_T, v63_aumW, 20, 'A'), false],
  ['ETF 63개($1B+) logAUM+IDF Ward(k=20)', hacWard(ALL_T, v63_idf, 20, 'I'), false],
  ['ETF 81개(전체) logAUM+IDF×비중 Ward(k=20)', hacWard(ALL_T, v81_idfw, 20, 'F'), false],
  ['ETF 63개($1B+) Louvain 자동(r=1.5)', louvainAuto(ALL_T, v63_idfw, 1.5, 'L'), false],
];

// 3. 3년 최근 가중 상관 비교 (backtest/data/ + data.json 2026-12-18까지)
const DJ = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data.json'), 'utf8')).series;
const BT_S = B.stocks().series;
const BT_Q = B.market().series.QQQ;
function stitchClose(btRows, djRows) {
  const mp = new Map();
  for (const r of btRows) mp.set(r[0], r[3]);
  if (djRows) for (const r of djRows) mp.set(r[0], r[3]);
  return mp;
}
const qMap = stitchClose(BT_Q, DJ.QQQ);
const qDaysAll = [...qMap.keys()].sort();
const days3y = qDaysAll.slice(-757);
const rdays = days3y.slice(1);
const qr = {};
for (let i = 1; i < days3y.length; i++) qr[days3y[i]] = qMap.get(days3y[i]) / qMap.get(days3y[i - 1]) - 1;
const ret = {};
for (const t of ALL_T) {
  const mp = stitchClose(BT_S[t], DJ[t]);
  ret[t] = {};
  for (let i = 1; i < days3y.length; i++) {
    const d0 = days3y[i - 1], d1 = days3y[i];
    if (mp.has(d0) && mp.has(d1) && mp.get(d0) > 0) ret[t][d1] = mp.get(d1) / mp.get(d0) - 1;
  }
}
const ewr = {};
for (const d of rdays) {
  let s = 0, c = 0;
  for (const t of ALL_T) if (ret[t][d] != null) { s += ret[t][d]; c++; }
  ewr[d] = s / c;
}
const HL = 63.0, LAM = Math.log(2) / HL;
const wDay = {};
for (let i = 0; i < rdays.length; i++) wDay[rdays[i]] = Math.exp(-LAM * (rdays.length - 1 - i));

function buildCorrMat(mkt) {
  const res = {};
  for (const t of ALL_T) {
    const ds = rdays.filter((d) => ret[t][d] != null);
    if (ds.length < 60) continue;
    let sw = 0, wx = 0, wy = 0;
    for (const d of ds) { const w = wDay[d]; sw += w; wx += w * mkt[d]; wy += w * ret[t][d]; }
    const mx = wx / sw, my = wy / sw;
    let sxx = 0, sxy = 0;
    for (const d of ds) { const w = wDay[d]; sxx += w * (mkt[d] - mx) ** 2; sxy += w * (mkt[d] - mx) * (ret[t][d] - my); }
    const b = sxx > 0 ? sxy / sxx : 0;
    res[t] = {};
    for (const d of ds) res[t][d] = ret[t][d] - b * mkt[d];
  }
  const cm = {};
  for (let i = 0; i < ALL_T.length; i++) {
    const a = ALL_T[i]; if (!res[a]) continue;
    for (let j = i + 1; j < ALL_T.length; j++) {
      const b = ALL_T[j]; if (!res[b]) continue;
      const com = [];
      for (const d in res[a]) if (res[b][d] != null) com.push(d);
      if (com.length < 60) continue;
      let sw = 0, wx = 0, wy = 0;
      for (const d of com) { const w = wDay[d]; sw += w; wx += w * res[a][d]; wy += w * res[b][d]; }
      const mx = wx / sw, my = wy / sw;
      let vx = 0, vy = 0, cov = 0;
      for (const d of com) { const w = wDay[d], dx = res[a][d] - mx, dy = res[b][d] - my; vx += w * dx * dx; vy += w * dy * dy; cov += w * dx * dy; }
      if (vx <= 0 || vy <= 0) continue;
      const c = cov / Math.sqrt(vx * vy);
      cm[a + ':' + b] = cm[b + ':' + a] = c;
    }
  }
  return cm;
}
const cmQ = buildCorrMat(qr), cmE = buildCorrMat(ewr);

console.log(`\n=== 2. 산업 안 최근 가중 상관 (${days3y[0]}부터 ${days3y[days3y.length - 1]}, ${rdays.length}거래일, 반감기 63일) ===`);
console.log('방안'.padEnd(40), '묶음(단독·최대) | QQQ제거 평균·중앙·묶음평균 | EW100제거 평균·중앙·묶음평균');
for (const [name, part] of SCHEMES) {
  const multi = Object.entries(part).filter(([g, ts]) => g !== SOLO && ts.length >= 2);
  const solos = Object.entries(part).filter(([g, ts]) => g === SOLO || ts.length < 2).reduce((s, [, ts]) => s + ts.length, 0);
  const maxSz = Math.max(...multi.map(([, ts]) => ts.length));
  const stats = {};
  for (const [ml, cm] of [['Q', cmQ], ['E', cmE]]) {
    const inp = [], gavgs = [];
    for (const [, ts] of multi) {
      const ps = [];
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
        const c = cm[ts[i] + ':' + ts[j]];
        if (c != null) { ps.push(c); inp.push(c); }
      }
      if (ps.length) gavgs.push(mean(ps));
    }
    stats[ml] = `${mean(inp).toFixed(3)} · ${med(inp).toFixed(3)} · ${mean(gavgs).toFixed(3)}`;
  }
  const szInfo = `${String(multi.length).padStart(2)} (${String(solos).padStart(2)} · ${String(maxSz).padStart(2)})`;
  console.log(name.padEnd(40), szInfo.padEnd(15), '|', stats.Q.padEnd(25), '|', stats.E);
}

console.log('\n=== 3. 전체 종목 짝(4,950쌍) ETF 동시 포함도 vs 시장 제거 주가 상관 (피어슨 r) ===');
function pearson(xs, ys) {
  const mx = mean(xs), my = mean(ys);
  let num = 0, vx = 0, vy = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); vx += (xs[i] - mx) ** 2; vy += (ys[i] - my) ** 2; }
  return num / Math.sqrt(vx * vy);
}
for (const [label, vecs] of [
  ['SPDR 11섹터', buildVecs(BROAD_SPDR, 'bin')],
  ['63개($1B+) 단순 동시포함', buildVecs(POOL_63, 'bin')],
  ['63개($1B+) 순자산×비중', v63_aumW],
  ['63개($1B+) logAUM+IDF', v63_idf],
  ['81개(전체) logAUM+IDF×비중', v81_idfw],
]) {
  const xs = [], yq = [], ye = [];
  for (let i = 0; i < ALL_T.length; i++) for (let j = i + 1; j < ALL_T.length; j++) {
    const k = ALL_T[i] + ':' + ALL_T[j];
    if (cmQ[k] != null && cmE[k] != null) {
      xs.push(cosSim(vecs, ALL_T[i], ALL_T[j]));
      yq.push(cmQ[k]); ye.push(cmE[k]);
    }
  }
  console.log(`  ${label.padEnd(28)}: vs QQQ제거 r=${pearson(xs, yq).toFixed(3)} · vs EW100제거 r=${pearson(xs, ye).toFixed(3)}`);
}

// 4. 주요 ETF 묶음 상세 출력 (63개 순자산×비중 Ward k=20)
console.log('\n=== 4. 상세 묶음 예시: ETF 63개($1B+) 순자산×비중 Ward(k=20) ===');
for (const [g, ts] of Object.entries(SCHEMES[2][1])) {
  const ps = [];
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    const c = cmE[ts[i] + ':' + ts[j]];
    if (c != null) ps.push(c);
  }
  const avg = ps.length ? mean(ps).toFixed(2) : '  - ';
  console.log(`  ${g.padEnd(4)} (${String(ts.length).padStart(2)}개 · EW100 상관 ${avg}): ${ts.join(' ')}`);
}

// 5. 2층 주도 산업 − 나머지 다음 60일 수익 백테스트 (26-12-05_l2_recheck.js 방식)
function computeRSd(W) {
  const { D, Q, TK, idx } = W;
  return Q.map((q) => {
    const sc = {};
    for (const t of TK) {
      if (!W.isMem(t, q.t)) continue;
      const i = idx[t][q.t]; if (i == null) continue;
      sc[t] = A.rsScore(D[t], D[t].length - 1 - i);
    }
    return A.ratings(sc);
  });
}
const RS_O = computeRSd(WO), RS_N = computeRSd(WN);
const GO = groupsOld().groups;

function buildGS(W, part, isCurrent) {
  if (isCurrent) return W.GS;
  const curT2C = {};
  for (const [g, ts] of Object.entries(part)) for (const t of ts) curT2C[t] = g;
  const oldMap = {};
  for (const [g, ts] of Object.entries(CUR_GROUPS)) {
    if (g === SOLO) { oldMap[g] = SOLO; continue; }
    const cnt = {};
    for (const t of ts) {
      const cg = curT2C[t];
      if (cg && cg !== SOLO) cnt[cg] = (cnt[cg] || 0) + 1;
    }
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
    oldMap[g] = top.length ? top[0][0] : SOLO;
  }
  const byG = {};
  for (const t of W.TK) {
    let g = curT2C[t];
    if (g == null && GO[t]) g = oldMap[GO[t].g] || SOLO;
    if (!g || g === SOLO) continue;
    (byG[g] = byG[g] || []).push(t);
  }
  return Object.entries(byG).map(([g, ts]) => ({ g, ts }));
}

function runL2(W, RSd, GS, leadIn = 5, leadOut = 7) {
  const { D, idx, Q, TK } = W;
  const SC = RSd.map((now) => {
    const row = GS.map(({ ts }) => {
      const a = ts.filter((t) => now[t] != null), n80 = a.filter((t) => now[t] >= 80).length;
      return { r80: a.length ? n80 / a.length : null, avg: a.length ? a.reduce((s, t) => s + now[t], 0) / a.length : null };
    });
    const sc = new Array(GS.length).fill(null);
    row.map((r, j) => [r, j]).filter(([r]) => r.r80 != null).sort((x, y) => y[0].r80 - x[0].r80 || y[0].avg - x[0].avg).forEach(([, j], k) => (sc[j] = -k));
    return sc;
  });
  const LEADd = []; let cur = new Set();
  for (let qi = 0; qi < Q.length; qi++) {
    const sm = GS.map((_, j) => {
      const v = [];
      for (let k = Math.max(0, qi - 9); k <= qi; k++) if (SC[k][j] != null) v.push(SC[k][j]);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    });
    const ord = sm.map((v, j) => [v, j]).filter(([v]) => v != null).sort((a, b) => b[0] - a[0]).map(([, j]) => j);
    const pos = new Map(ord.map((j, r) => [j, r])), next = new Set();
    for (const j of cur) if (pos.has(j) && pos.get(j) < leadOut) next.add(j);
    for (const j of ord.slice(0, leadIn)) next.add(j);
    cur = next; LEADd.push(new Set([...cur].map((j) => GS[j].g)));
  }
  function day(qi, h) {
    const t0 = Q[qi].t, t1 = Q[qi + h] && Q[qi + h].t; if (!t1) return null;
    const RS = RSd[qi], LD = LEADd[qi], fr = {};
    for (const t of TK) {
      if (!W.isMem(t, t0)) continue;
      const i = idx[t][t0]; if (i == null) continue;
      const j = idx[t][t1]; if (j == null) continue;
      fr[t] = D[t][j].c / D[t][i].c - 1;
    }
    const all = Object.values(fr); if (all.length < 20) return null;
    const base = mean(all), rows = [];
    for (const { g, ts } of GS) {
      const a = ts.filter((t) => RS[t] != null), f = ts.filter((t) => fr[t] != null);
      if (!a.length || !f.length) continue;
      rows.push({ g, r80: a.filter((t) => RS[t] >= 80).length / a.length, avg: mean(a.map((t) => RS[t])), lead: LD.has(g), ex: mean(f.map((t) => fr[t])) - base });
    }
    return rows;
  }
  function measures(rows) {
    if (!rows || rows.length < 4) return null;
    const s = [...rows].sort((x, y) => y.r80 - x.r80 || y.avg - x.avg), k = Math.max(1, Math.floor(s.length / 3));
    const L = rows.filter((r) => r.lead), N = rows.filter((r) => !r.lead);
    return { third: mean(s.slice(0, k).map((r) => r.ex)) - mean(s.slice(-k).map((r) => r.ex)), lead: L.length && N.length ? mean(L.map((r) => r.ex)) - mean(N.map((r) => r.ex)) : null };
  }
  function stat(h, from, to) {
    let a = W.qi0, b = W.qi1;
    if (from) a = Math.max(a, Q.findIndex((r) => r.t >= from));
    if (to) while (b > 0 && Q[b].t > to) b--;
    const per = { third: [], lead: [] }, pos = { third: 0, lead: 0 };
    for (let o = 0; o < 20; o++) {
      const v = { third: [], lead: [] };
      for (let qi = a + o; qi + h <= b; qi += h) {
        const m = measures(day(qi, h)); if (!m) continue;
        v.third.push(m.third); if (m.lead != null) v.lead.push(m.lead);
      }
      for (const k of ['third', 'lead']) { const x = mean(v[k]); per[k].push(x); if (x > 0) pos[k]++; }
    }
    return { third: med(per.third), lead: med(per.lead), pos };
  }
  function yearly(h) {
    const by = new Map();
    for (let qi = W.qi0; qi + h <= W.qi1; qi += 5) {
      const m = measures(day(qi, h)); if (!m || m.lead == null) continue;
      const y = Q[qi].t.slice(0, 4);
      if (!by.has(y)) by.set(y, []);
      by.get(y).push(m.lead);
    }
    const ys = [...by].map(([y, vs]) => [y, mean(vs)]);
    const pos = ys.filter(([, v]) => v > 0).length;
    const neg = ys.filter(([, v]) => v <= 0).map(([y, v]) => y + '(' + P(v) + ')');
    return { pos, total: ys.length, neg };
  }
  return { stat, yearly };
}

console.log('\n=== 5. 2층 주도 산업 − 나머지 다음 60일 수익 (시작일 20가지 중앙값) ===');
console.log('방안'.padEnd(42), '묶음 | old(21-26)      | new5(21-26)     | newA(07-18)     | newB(19-26)     | new전체(07-26)  | 맞은해 | 위1/3-아래1/3');
for (const [name, part, isCur] of SCHEMES) {
  const gsO = buildGS(WO, part, isCur);
  const gsN = buildGS(WN, part, isCur);
  const runs = gsO.length < 12 ? [[name + ' (5/7)', 5, 7], [name + ' (2/3비례)', 2, 3]] : [[name, 5, 7]];
  for (const [label, li, lo] of runs) {
    const ro = runL2(WO, RS_O, gsO, li, lo);
    const rn = runL2(WN, RS_N, gsN, li, lo);
    const so = ro.stat(60, null, null);
    const s5 = rn.stat(60, '2021-12-21', '2026-11-13');
    const sA = rn.stat(60, null, '2018-12-31');
    const sB = rn.stat(60, '2019-01-01', null);
    const sN = rn.stat(60, null, null);
    const yr = rn.yearly(60);
    console.log(
      label.padEnd(42),
      String(gsO.length).padStart(2) + '  |',
      (P(so.lead, 2) + '(' + so.pos.lead + '/20)').padEnd(15) + '|',
      (P(s5.lead, 2) + '(' + s5.pos.lead + '/20)').padEnd(15) + '|',
      (P(sA.lead, 2) + '(' + sA.pos.lead + '/20)').padEnd(15) + '|',
      (P(sB.lead, 2) + '(' + sB.pos.lead + '/20)').padEnd(15) + '|',
      (P(sN.lead, 2) + '(' + sN.pos.lead + '/20)').padEnd(15) + '|',
      (yr.pos + '/' + yr.total).padEnd(6) + '|',
      P(sN.third, 2) + '(' + sN.pos.third + '/20)'
    );
    console.log('    틀린 해(new):', yr.neg.length ? yr.neg.join(' · ') : '없음');
  }
}
console.log(`\n(${Math.round((Date.now() - t0) / 1000)}초)`);
