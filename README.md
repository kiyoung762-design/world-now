# 🌍 세상은 지금 (World Now / 世界のいま) — 글로벌 실시간 지도

**지진·산불·화산·태풍·홍수·분쟁 — 지금 세상에서 벌어지는 일을 세계 지도 한 장에서 보여주는 무료 라이브 지도 앱.**

- 앱: **https://kiyoung762-design.github.io/world-now/**
- 허브: [기영 허브](https://kiyoung762-design.github.io/) **35번째 앱** (생활 섹션)
- 언어: `KO` / `EN` / `JA` (`?lang=ko|en|ja`, 헤더 전환 버튼)
- **100% 무료 · 가입 0 · 광고 0 · 서버비 0 · API 키 0** · PWA

---

## 실시간 데이터 (2026-12-21 실제 연동 확인)

| 레이어 | 출처 | 엔드포인트 | 상태 |
|---|---|---|---|
| 🟠 **지진** (오늘) | USGS Earthquake Feed | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson` | ✅ CORS `*` · 실제 M2.5+ 45건 |
| 🟠 **지진** (7일) | USGS Earthquake Feed | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson` | ✅ CORS `*` · 실제 M4.5+ 109건 |
| 🔥🌀 **자연재해** | NASA EONET v3 | `https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60` | ✅ CORS `*` · open 60건 (산불·화산·태풍·해빙 등) |
| 🌐 **국제 속보 (KO)** | Google 뉴스 세계면 (`hl=ko&gl=KR`) | `news.google.com/rss/headlines/section/topic/WORLD?hl=ko&gl=KR&ceid=KR:ko` → `api.rss2json.com` CORS 경유 | ✅ 실제 한글 헤드라인 10건 · 언론사 배지 |
| 🌐 **국제 속보 (JA)** | Google ニュース 世界 (`hl=ja&gl=JP`) | `news.google.com/rss/headlines/section/topic/WORLD?hl=ja&gl=JP&ceid=JP:ja` → `api.rss2json.com` CORS 경유 | ✅ 실제 일본어 헤드라인 10건 · 언론사 배지 |
| 🌐 **국제 속보 (EN)** | Deutsche Welle World RSS | `https://rss.dw.com/rdf/rss-en-world` | ✅ CORS `*` · 헤드라인 12건 (영문 원문) |
| 🔴 **분쟁·위기 (고정 참조)** | ReliefWeb(UN OCHA) 국가 페이지 링크 + 위키백과 개요 | 17개 구역 · 기준일 `2026-12-21` | ⚠️ **고정 참조 구역** — 실시간 센서 데이터 아님 |

### 연동하지 않은(또는 대체한) 소스와 이유

- **CartoDB Dark Matter 타일** — `basemaps.cartocdn.com/dark_all`이 2026-12-21 현재 **`API KEY REQUIRED`** 플레이스홀더 PNG를 반환해 사용 불가 → **Esri World Dark Gray Canvas(Base+Reference)** 타일로 대체 (키 없음 · CORS `*` · 다크 지도).
- **ReliefWeb API** — v1(`api.reliefweb.int/v1/disasters`)은 **HTTP 410 Decommissioned**, v2는 `appname` 승인이 필요해 `worldnow` 등 임의 값은 **HTTP 403** → API 대신 **ReliefWeb 국가별 공식 뉴스 페이지 링크**를 고정 참조 구역에 연결.
- **GDELT GEO/DOC API** — GEO 경로 **HTTP 404**, DOC API **HTTP 429**(요청 제한 응답 지속) → 제외.
- **UCDP GED API** — **HTTP 401** (액세스 토큰 필요) → 제외.
- **Yonhap·BBC 코리아 등 국내외 RSS 직접 호출** — CORS 헤더 없음 → 브라우저에서 직접 호출 불가. 대신 **Google 뉴스 세계면(KO/JA)을 `api.rss2json.com` CORS 경유**로 받아 언어별 실제 헤드라인을 표시.
- **api.allorigins.win / codetabs / corsproxy.io** — 2026-12-21 테스트 기준 각각 HTTP 522/521, 401(API 키 요구)로 불가 → `api.rss2json.com`(HTTP 200 · CORS 응답 · Google 뉴스 실제 파싱 확인)만 사용.
- **속보 소스 폴백** — KO/JA 속보 체인이 모두 실패하면 DW 영문 World RSS로 폴백하고, 목록 상단에 **`일시적 영문 원문 표시`** 배지로 숨김 없이 안내.

> ⚠️ **분쟁·위기 레이어 안내**: 지도 위 빨간 다이아몬드(`!`)는 실시간 센서 데이터가 아니라 **주요 진행 중 분쟁 지역을 안내하는 고정 참조 구역**입니다. 카드에 `고정 참조` 배지·기준일·안내문이 표시되고, `ReliefWeb 최신 소식`·`위키백과 개요`·`진행 중인 분쟁 최신 목록` 링크로 연결됩니다.

---

## 기능

- **다크 뉴스룸 세계 지도** — Leaflet 1.9.4(로컬 벤더링) + Esri Dark Gray Canvas, 이동/줌/한국 위치 복귀(🇰🇷) 버튼.
- **카테고리별 펄싱 마커** — 크기는 지진 규모에 비례.
  - 🟠 지진 M5.0+ (크림슨 강펄스) / M2.5–4.9 (앰버)
  - 🔥 산불·화산 (오렌지-레드) · 🌀 태풍·홍수 (시안-블루) — NASA EONET
  - 🔴 분쟁·위기 (레드 점선 펄스 · 다이아몬드 · `!`) — **고정 참조**
- **상단 요약 숫자 칩** — `지진 N건 · 자연재해 N건 · 위기·분쟁 N건(참조)`, 탭하면 해당 필터로 전환.
- **카테고리 필터** — 전체 / 지진 / 산불·화산 / 태풍·홍수 / 분쟁·위기 (각 개수 표시).
- **기간 전환** — `오늘`(USGS 2.5_day) / `7일`(USGS 4.5_week). 자연재해는 NASA EONET `status=open` 진행 중 이벤트 기준.
- **실시간 피드 시트** — 하단 드래그/토글 시트. 최신순 목록, 탭하면 상세 카드. `🌐 세계 속보` 탭은 **KO는 실제 한국어 헤드라인(Google 뉴스 세계면 · 언론사 배지)**, **JA는 일본어 헤드라인(Google ニュース 世界)**, **EN은 DW World 헤드라인(영문 원문)**.
- **지명·재해 유형 현지화 (`js/geo.js`)** — KO/JA에서 USGS 지진 위치를 `이란 쿠흐 세피드 남남동 117km` · `알래스카주 데날리 국립공원 남남동 26km` · `반다해` · `중대서양 해령 남부` · `일본 홋카이도 동쪽`처럼 방향·거리 규칙 + 국가/해역/주/도시 사전(200+ 지명)으로 변환. NASA EONET 유형도 `산불 · Marsh 2 (애리조나주)` · `카랑탕 화산 (인도네시아)` · `계획 소각 · … (텍사스주)`처럼 표기(상세 카드 하단에 원문 병기). EN은 원문 그대로.
- **상세 카드** — 규모/깊이/유형, 위치·좌표, 상대 시각(`23분 전`) + KST + 경도 기준 현지 시각 + UTC, 출처 배지(`USGS`/`NASA EONET`/`ReliefWeb · 참조`), **`공식 원문 보기`** 링크(원문 새 창), **지진 크기 한눈에 비교 가이드**(M2.5~M7.0+ 5단계 · `+1 = ×31.6` 에너지 · 현재 지진 강조 · 기준 대비 에너지 배수).
- **자동 새로고침 5분** + `↻` 수동 새로고침 + 부분 실패 배너/다시 시도.
- **KO/EN/JA** — `?lang=`, 헤더 버튼, 브라우저 언어 자동 감지. EN/JA에서 한글 잔존 0자.
- **PWA** — `manifest.json`, `sw.js`(앱 껍데기만 캐시, 데이터·타일은 항상 네트워크), 아이콘 8종(오리지널 지구본+펄스 마크).

## 폴더 구조

```
world-now/
├── index.html          앱 셸
├── css/app.css         다크 택티컬 UI·펄싱 마커·시트·상세 카드
├── js/i18n.js          KO/EN/JA 문자열
├── js/data.js          API 주소 · 언어별 속보 소스 체인 · 고정 참조 구역 17곳
├── js/geo.js           지명·재해 유형 현지화 사전 (방향/국가/해역/주/도시 · EONET 유형)
├── js/app.js           수집·파싱·지도·렌더·i18n·시트·상세 카드
├── vendor/             leaflet.js / leaflet.css (1.9.4)
├── icons/              PWA 아이콘 8종 (tools/make_icons.py로 생성)
├── manifest.json · sw.js
└── tools/              make_icons.py · verify.py (Playwright 검증)
```

## 로컬 실행

```bash
cd world-now && python3 -m http.server 8000
# http://127.0.0.1:8000/?lang=ko
```

## 검증

```bash
LD_LIBRARY_PATH=$PWD/.sysroot/root/usr/lib/x86_64-linux-gnu python3 world-now/tools/verify.py
LD_LIBRARY_PATH=$PWD/.sysroot/root/usr/lib/x86_64-linux-gnu python3 world-now/tools/verify.py https://kiyoung762-design.github.io/world-now/
```

### 결과 (2026-12-21, 라이브)

- **로컬 74/74 · 라이브 75/75 통과** (Playwright 390×844 · 콘솔 오류 0 · pageerror 0 · HTTP≥400 0 · 실패 요청 0)
- 라이브 실시간 집계: **지진 46건**(오늘 2.5+) · 7일 전환 시 **109건**(4.5+) · **자연재해 60건**(산불 57 · 화산 등 · 태풍/폭풍·해빙 3) · **위기·분쟁 고정 참조 17곳** · **KO 속보 10건**(Google 뉴스 세계면 · MBC·연합뉴스·한국일보 등 언론사 배지) · **JA 속보 10건**(Google ニュース 世界) · **EN 속보 12건**(DW) · 마커 123개
- **지명 현지화**: KO 지진 목록 전체 한글(`반다해`, `알래스카주 데날리 국립공원 남남동 26km`, `이란 쿠흐 세피드 남남동 117km`, `중대서양 해령 남부` …) · JA 목록 전체 일문(`バンダ海`, `アラスカ州・デナリ国立公園の南南東 26km` …) · EONET `산불 · Marsh 2 (애리조나주)` · `카랑탕 화산 (인도네시아)` · `계획 소각 · … (텍사스주)` · 상세 카드 하단 `원문` 병기 · EN은 원문 유지
- **속보 폴백 테스트**: rss2json 차단 시 DW 영문 12건 + `일시적 영문 원문 표시` 배지 정상 표시
- 마커 탭 → 상세 카드 열림(USGS · NASA EONET · 고정 참조 각각), 지진 크기 비교 가이드 5단계 + 현재 규모 강조, 공식 원문 링크.
- 필터 5종(전체/지진/산불·화산/태풍·홍수/분쟁·위기) · 오늘↔7일 · 하단 시트 토글·드래그·스크롤 · 세계 속보 탭 · 한국 복귀 버튼 · 수동 새로고침.
- EN/JA 페이지·상세 카드 한글 잔존 **0자**, 헤더 KO↔EN↔JA 실시간 전환, PWA(manifest·SW `worldnow-shell-v3`·아이콘 8종).
- 허브: `./world-now/` 카드(NEW) · 앱 35개+ · 아이콘 200.
- 대표 스크린샷(390×844 @2x = 780×1688): `downloads/worldnow-ko-news.png` · `downloads/worldnow-ko-list.png` · `downloads/worldnow-map.png` · `downloads/worldnow-detail.png` · `downloads/worldnow-list.png`
