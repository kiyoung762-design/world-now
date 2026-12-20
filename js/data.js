/* 세상은 지금 — 실시간 공개 데이터 소스 & 고정 참조 구역
 *
 * 실시간(센서·관측) 데이터
 *   1) USGS Earthquake GeoJSON Feed — 지진 (CORS 허용, API 키 없음)
 *   2) NASA EONET v3 — 자연재해(산불·화산·태풍·홍수 등) (CORS 허용, API 키 없음)
 *   3) 언어별 세계 속보 RSS
 *      - KO: Google 뉴스 세계면(hl=ko) → rss2json CORS 경유 (실패 시 BBC 코리아 → DW 영문)
 *      - JA: Google ニュース 世界(hl=ja) → rss2json CORS 경유 (실패 시 DW 영문)
 *      - EN: Deutsche Welle World RSS 직접 호출 (CORS *)
 *      (Google 뉴스 RSS는 원래 CORS 헤더가 없어 브라우저 직접 호출이 막힘 → rss2json.com이 대신 받아 JSON으로 전달)
 *
 * 고정 참조 구역 (실시간 센서 데이터 아님 — 공식 최신 뉴스 링크로 연결)
 *   주요 진행 중 분쟁 지역을 지도에 안내하기 위한 "고정 참조" 레이어.
 *   기준일 2026-12-21 · 최신 목록: 위키백과 "List of ongoing armed conflicts" 요약
 *   공식 최신 뉴스 링크: ReliefWeb(UN OCHA) 국가별 페이지
 */
window.WORLDNOW_DATA = {
  usgsDay: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  usgsWeek: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
  eonet: 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60',
  dwWorld: 'https://rss.dw.com/rdf/rss-en-world',
  /* 언어별 속보 소스 체인 — 앞에서부터 시도, 모두 실패하면 DW 영문으로 폴백(배지로 정직하게 표시) */
  newsFeeds: {
    ko: [
      {
        id: 'gnews-ko', kind: 'rss2json', via: 'Google 뉴스', source: '',
        rss: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=ko&gl=KR&ceid=KR:ko',
        url: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fnews.google.com%2Frss%2Fheadlines%2Fsection%2Ftopic%2FWORLD%3Fhl%3Dko%26gl%3DKR%26ceid%3DKR%3Ako'
      },
      {
        id: 'bbc-ko', kind: 'rss2json', via: 'BBC', source: 'BBC 코리아',
        rss: 'https://feeds.bbci.co.uk/korean/rss.xml',
        url: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Ffeeds.bbci.co.uk%2Fkorean%2Frss.xml'
      }
    ],
    ja: [
      {
        id: 'gnews-ja', kind: 'rss2json', via: 'Google ニュース', source: '',
        rss: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=ja&gl=JP&ceid=JP:ja',
        url: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fnews.google.com%2Frss%2Fheadlines%2Fsection%2Ftopic%2FWORLD%3Fhl%3Dja%26gl%3DJP%26ceid%3DJP%3Aja'
      }
    ],
    en: [
      { id: 'dw-en', kind: 'rss', via: 'DW', source: 'DW', url: 'https://rss.dw.com/rdf/rss-en-world' }
    ]
  },
  refAsOf: '2026-12-21',
  refListUrl: 'https://en.wikipedia.org/wiki/List_of_ongoing_armed_conflicts',
  refSourceName: 'ReliefWeb (UN OCHA)',
  zones: [
    {
      id: 'gaza', lat: 31.42, lng: 34.37, since: '2023', rel: 'pse',
      wiki: 'https://en.wikipedia.org/wiki/Gaza_war',
      names: { ko: '가자·이스라엘 전쟁', en: 'Gaza–Israel war', ja: 'ガザ・イスラエル戦争' },
      notes: {
        ko: '2023년 10월부터 이어진 가자 전쟁. 요르단강 서안의 긴장과 주변국으로의 확전이 계속되고 있습니다.',
        en: 'Gaza war since October 2023, with ongoing West Bank tensions and regional spillover.',
        ja: '2023年10月からのガザ戦争。ヨルダン川西岸の緊張と周辺国への波及が続いています。'
      }
    },
    {
      id: 'lebanon', lat: 33.85, lng: 35.86, since: '2026', rel: 'lbn',
      wiki: 'https://en.wikipedia.org/wiki/2026_Lebanon_war',
      names: { ko: '레바논 전쟁 (2026)', en: 'Lebanon war (2026)', ja: 'レバノン戦争（2026）' },
      notes: {
        ko: '이스라엘과 헤즈볼라의 충돌이 2026년 레바논 전쟁으로 확대되었습니다.',
        en: 'Israel–Hezbollah hostilities escalated into the 2026 Lebanon war.',
        ja: 'イスラエルとヒズボラの衝突が2026年のレバノン戦争に拡大しました。'
      }
    },
    {
      id: 'iran', lat: 35.70, lng: 51.42, since: '2026', rel: 'irn',
      wiki: 'https://en.wikipedia.org/wiki/2026_Iran_war',
      names: { ko: '이란 전쟁 (2026)', en: 'Iran war (2026)', ja: 'イラン戦争（2026）' },
      notes: {
        ko: '2026년 이란 전쟁과 호르무즈 해협 봉쇄 위기로 중동 전역의 긴장이 높아졌습니다.',
        en: 'The 2026 Iran war and Strait of Hormuz blockade crisis have raised tension across the Middle East.',
        ja: '2026年のイラン戦争とホルムズ海峡封鎖危機で中東全域の緊張が高まっています。'
      }
    },
    {
      id: 'yemen', lat: 15.37, lng: 45.50, since: '2014', rel: 'yem',
      wiki: 'https://en.wikipedia.org/wiki/Yemeni_civil_war_(2014%E2%80%93present)',
      names: { ko: '예멘 내전', en: 'Yemeni civil war', ja: 'イエメン内戦' },
      notes: {
        ko: '예멘 내전과 홍해·바브엘만데브 해협 위기, 후티 반군 충돌이 이어지고 있습니다.',
        en: 'Yemeni civil war continues alongside the Red Sea and Bab al-Mandab crisis and Houthi hostilities.',
        ja: 'イエメン内戦と紅海・バブ・エル・マンデブ海峡の危機、フーシ派との衝突が続いています。'
      }
    },
    {
      id: 'ukraine', lat: 48.40, lng: 31.20, since: '2022', rel: 'ukr',
      wiki: 'https://en.wikipedia.org/wiki/Russo-Ukrainian_war',
      names: { ko: '러시아–우크라이나 전쟁', en: 'Russo–Ukrainian war', ja: 'ロシア・ウクライナ戦争' },
      notes: {
        ko: '2022년 전면전 이후 러시아–우크라이나 전쟁이 계속되고 있습니다.',
        en: 'The full-scale Russo–Ukrainian war has continued since 2022.',
        ja: '2022年の全面侵攻以降、ロシア・ウクライナ戦争が続いています。'
      }
    },
    {
      id: 'sudan', lat: 15.50, lng: 32.50, since: '2023', rel: 'sdn',
      wiki: 'https://en.wikipedia.org/wiki/Sudanese_civil_war_(2023%E2%80%93present)',
      names: { ko: '수단 내전', en: 'Sudanese civil war', ja: 'スーダン内戦' },
      notes: {
        ko: '2023년 이후 군부와 RSF의 내전으로 세계 최대 수준의 인도적 위기가 이어지고 있습니다.',
        en: 'Civil war between the army and the RSF since 2023 has caused one of the world’s largest humanitarian crises.',
        ja: '2023年以降の軍とRSFの内戦により、世界最大級の人道的危機が続いています。'
      }
    },
    {
      id: 'drc', lat: -1.68, lng: 29.22, since: '2017', rel: 'cod',
      wiki: 'https://en.wikipedia.org/wiki/Kivu_conflict',
      names: { ko: '콩고 민주공화국 분쟁', en: 'DR Congo conflict', ja: 'コンゴ民主共和国紛争' },
      notes: {
        ko: 'M23 공세와 키부 지역 충돌 등 콩고 동부의 분쟁이 계속되고 있습니다.',
        en: 'Conflict in eastern DR Congo continues, including the M23 campaign and Kivu clashes.',
        ja: 'M23の攻勢やキブ地方の衝突など、コンゴ東部の紛争が続いています。'
      }
    },
    {
      id: 'somalia', lat: 5.15, lng: 46.20, since: '2009', rel: 'som',
      wiki: 'https://en.wikipedia.org/wiki/Somali_Civil_War',
      names: { ko: '소말리아 내전', en: 'Somali civil war', ja: 'ソマリア内戦' },
      notes: {
        ko: '알샤바브 반군과의 내전, 가뭄·기근 위기가 이어지고 있습니다.',
        en: 'Civil war with al-Shabaab insurgents and drought/famine risks continue.',
        ja: 'アルシャバーブ反乱軍との内戦と干ばつ・飢饉の危機が続いています。'
      }
    },
    {
      id: 'sahel', lat: 14.20, lng: 0.00, since: '2012', rel: 'mli',
      wiki: 'https://en.wikipedia.org/wiki/Islamist_insurgency_in_the_Sahel',
      names: { ko: '사헬 분쟁 (말리·부르키나파소·니제르)', en: 'Sahel conflict (Mali, Burkina Faso, Niger)', ja: 'サヘル紛争（マリ・ブルキナファソ・ニジェール）' },
      notes: {
        ko: '말리·부르키나파소·니제르 등 사헬 지역에서 무장 세력과의 분쟁이 이어지고 있습니다.',
        en: 'Armed conflict continues across the Sahel, including Mali, Burkina Faso and Niger.',
        ja: 'マリ・ブルキナファソ・ニジェールなどサヘル地域で武装勢力との紛争が続いています。'
      }
    },
    {
      id: 'nigeria', lat: 10.50, lng: 8.50, since: '2009', rel: 'nga',
      wiki: 'https://en.wikipedia.org/wiki/Boko_Haram_insurgency',
      names: { ko: '나이지리아 분쟁', en: 'Nigerian conflict', ja: 'ナイジェリア紛争' },
      notes: {
        ko: '보코하람·ISWAP 반군과 무장 강도, 농목민 충돌이 겹치고 있습니다.',
        en: 'Boko Haram/ISWAP insurgency, banditry and farmer–herder clashes overlap.',
        ja: 'ボコ・ハラム・ISWAPの反乱、武装強盗、農牧民衝突が重なっています。'
      }
    },
    {
      id: 'ethiopia', lat: 12.60, lng: 37.50, since: '2018', rel: 'eth',
      wiki: 'https://en.wikipedia.org/wiki/Ethiopian_civil_conflict',
      names: { ko: '에티오피아 내전', en: 'Ethiopian civil conflict', ja: 'エチオピア内戦' },
      notes: {
        ko: '암하라·오로모 지역 충돌과 에리트레아와의 긴장이 이어지고 있습니다.',
        en: 'Amhara and Oromo conflicts and tension with Eritrea continue.',
        ja: 'アムハラ・オロモ地域の衝突とエリトリアとの緊張が続いています。'
      }
    },
    {
      id: 'afghanistan', lat: 34.50, lng: 69.20, since: '1978', rel: 'afg',
      wiki: 'https://en.wikipedia.org/wiki/Afghanistan_conflict',
      names: { ko: '아프가니스탄 분쟁', en: 'Afghan conflict', ja: 'アフガニスタン紛争' },
      notes: {
        ko: '탈레반·ISIS 갈등과 파키스탄 접경 충돌이 이어지고 있습니다.',
        en: 'Taliban–ISIS clashes and border conflict with Pakistan continue.',
        ja: 'タリバンとISISの対立、パキスタンとの国境衝突が続いています。'
      }
    },
    {
      id: 'pakistan', lat: 30.20, lng: 67.00, since: '2004', rel: 'pak',
      wiki: 'https://en.wikipedia.org/wiki/Insurgency_in_Balochistan',
      names: { ko: '파키스탄 분쟁', en: 'Pakistan conflict', ja: 'パキスタン紛争' },
      notes: {
        ko: '발루치스탄 반군과 아프가니스탄 접경 충돌이 이어지고 있습니다.',
        en: 'Balochistan insurgency and Afghan border clashes continue.',
        ja: 'バロチスタン反乱軍とアフガニスタン国境での衝突が続いています。'
      }
    },
    {
      id: 'myanmar', lat: 21.90, lng: 96.10, since: '2021', rel: 'mmr',
      wiki: 'https://en.wikipedia.org/wiki/Myanmar_civil_war_(2021%E2%80%93present)',
      names: { ko: '미얀마 내전', en: 'Myanmar civil war', ja: 'ミャンマー内戦' },
      notes: {
        ko: '2021년 쿠데타 이후 전국 각지에서 무장 저항전이 계속되고 있습니다.',
        en: 'Armed resistance has continued across Myanmar since the 2021 coup.',
        ja: '2021年のクーデター以降、ミャンマー各地で武装抵抗が続いています。'
      }
    },
    {
      id: 'haiti', lat: 18.54, lng: -72.34, since: '2024', rel: 'hti',
      wiki: 'https://en.wikipedia.org/wiki/Gang_war_in_Haiti',
      names: { ko: '아이티 갱 전쟁', en: 'Haiti gang war', ja: 'ハイチのギャング戦争' },
      notes: {
        ko: '수도 포르토프랭스에서 갱단 간 통제권 분쟁이 이어지고 있습니다.',
        en: 'Gang warfare over control of Port-au-Prince continues.',
        ja: '首都ポルトープランスでギャング同士の支配権争いが続いています。'
      }
    },
    {
      id: 'colombia', lat: 8.50, lng: -72.90, since: '1964', rel: 'col',
      wiki: 'https://en.wikipedia.org/wiki/Colombian_conflict',
      names: { ko: '콜롬비아 분쟁', en: 'Colombian conflict', ja: 'コロンビア紛争' },
      notes: {
        ko: '카타툼보 등에서 무장단체와의 충돌이 이어지고 있습니다.',
        en: 'Armed clashes continue, including in the Catatumbo region.',
        ja: 'カタトゥンボなどで武装勢力との衝突が続いています。'
      }
    },
    {
      id: 'syria', lat: 34.80, lng: 38.90, since: '2011', rel: 'syr',
      wiki: 'https://en.wikipedia.org/wiki/Syrian_civil_war',
      names: { ko: '시리아 분쟁', en: 'Syrian conflict', ja: 'シリア紛争' },
      notes: {
        ko: '이스라엘의 시리아 공습과 헤즈볼라·구 정권 잔존 세력 충돌이 이어지고 있습니다.',
        en: 'Israeli strikes on Syria and clashes involving Hezbollah and former-regime remnants continue.',
        ja: 'イスラエルのシリア空爆とヒズボラ・旧政権残存勢力の衝突が続いています。'
      }
    }
  ]
};
