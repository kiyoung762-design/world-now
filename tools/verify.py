#!/usr/bin/env python3
"""세상은 지금 — 로컬/라이브 Playwright 390×844 검증 + 대표 스크린샷 3장.

사용법:
  LD_LIBRARY_PATH=$PWD/.sysroot/root/usr/lib/x86_64-linux-gnu python3 world-now/tools/verify.py
  LD_LIBRARY_PATH=$PWD/.sysroot/root/usr/lib/x86_64-linux-gnu python3 world-now/tools/verify.py https://kiyoung762-design.github.io/world-now/
환경변수 SKIP_HUB=1 이면 허브(35번째 등록) 확인을 건너뛴다.
"""
import sys, os, re, json, time, threading, functools, urllib.request, io
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
WS = os.path.abspath(os.path.join(ROOT, '..'))
SHOTS = os.path.join(WS, 'downloads')
EXTRA = os.path.join(WS, 'tmp', 'worldnow_verify')
os.makedirs(SHOTS, exist_ok=True)
os.makedirs(EXTRA, exist_ok=True)

LIVE_URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else None
SKIP_HUB = os.environ.get('SKIP_HUB') == '1'
HUB_URL = 'https://kiyoung762-design.github.io/'

HANGUL_JS = r"""
() => {
  const re = /[\uAC00-\uD7A3\u3131-\u318E\u1100-\u11FF]/;
  const bad = [];
  const push = (where, txt) => { if (txt && re.test(txt)) bad.push(where + ': ' + String(txt).slice(0, 100)); };
  push('title', document.title);
  document.querySelectorAll('meta[name], meta[property]').forEach(m => push('meta ' + (m.getAttribute('name') || m.getAttribute('property')), m.getAttribute('content')));
  push('innerText', document.body.innerText);
  document.querySelectorAll('*').forEach(el => {
    ['aria-label', 'title', 'placeholder', 'alt'].forEach(a => {
      if (el.hasAttribute && el.hasAttribute(a)) push(el.tagName.toLowerCase() + '[' + a + ']', el.getAttribute(a));
    });
  });
  return bad;
}
"""

VISIBLE_MARKERS_JS = r"""
(sel) => {
  const sheet = document.getElementById('sheet').getBoundingClientRect();
  const wrap = document.getElementById('mapWrap').getBoundingClientRect();
  const out = [];
  document.querySelectorAll('.wn-marker').forEach(el => {
    const mk = el.querySelector('.mk');
    if (!mk || !mk.matches(sel)) return;
    const r = mk.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 175 || x > 330) return;
    if (y < Math.max(wrap.top + 150, 330) || y > sheet.top - 30) return;
    out.push({ x, y, cls: mk.className, title: el.getAttribute('title') || '' });
  });
  return out;
}
"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = functools.partial(Quiet, directory=ROOT)
    srv = ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, 'http://127.0.0.1:%d/' % srv.server_address[1]


def with_lang(base, lang):
    return base + ('&' if '?' in base else '?') + 'lang=' + lang


def http_get(url, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 world-now-verify'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()


def run(base):
    out = {
        'base': base, 'live': bool(LIVE_URL), 'time': time.strftime('%Y-%m-%d %H:%M:%S %z'),
        'checks': [], 'console_errors': [], 'pageerrors': [], 'bad_responses': [], 'requestfailed': [],
        'debug': {}, 'screens': {}, 'notes': []
    }

    def check(name, cond, detail=''):
        out['checks'].append({'name': name, 'ok': bool(cond), 'detail': str(detail)[:400]})
        print(('PASS ' if cond else 'FAIL ') + name + ((' — ' + str(detail)[:180]) if detail else ''))

    def attach(page, tag):
        page.on('console', lambda m: out['console_errors'].append(tag + ': ' + m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: out['pageerrors'].append(tag + ': ' + str(e)))
        page.on('response', lambda r: out['bad_responses'].append(tag + ': ' + str(r.status) + ' ' + r.url) if r.status >= 400 else None)
        page.on('requestfailed', lambda r: out['requestfailed'].append(tag + ': ' + r.url + ' ' + str(r.failure)))

    def wait_loaded(page, timeout=50000):
        page.wait_for_function("() => window.WorldNow && window.WorldNow.debug().loaded && !window.WorldNow.debug().loading", timeout=timeout)
        page.wait_for_timeout(600)

    def dbg(page):
        return page.evaluate("() => window.WorldNow.debug()")

    def scan_hangul(page):
        return page.evaluate(HANGUL_JS)

    def wait_detail_closed(page):
        try:
            page.wait_for_function("() => document.getElementById('detail').hidden === true", timeout=4000)
        except Exception:
            pass
        page.wait_for_timeout(150)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ko-KR', timezone_id='Asia/Seoul')

        # ══════════ 1) 한국어 · 라이브 검증 ══════════
        page = ctx.new_page()
        attach(page, 'KO')
        resp = page.goto(with_lang(base, 'ko'), wait_until='domcontentloaded')
        check('HTTP 200 (KO)', resp is not None and resp.status == 200, resp.status if resp else 'no response')
        wait_loaded(page)
        d = dbg(page)
        out['debug']['ko'] = d
        check('real-time sources loaded (USGS day/week · NASA EONET · DW RSS)',
              d['load'].get('usgsDay') == 'ok' and d['load'].get('usgsWeek') == 'ok' and d['load'].get('eonet') == 'ok' and d['load'].get('dw') == 'ok',
              d['load'])
        c = d['counts']
        check('USGS live earthquakes > 0', c['quake'] > 0, c['quake'])
        check('NASA EONET live natural events > 0', c['nature'] > 0, c['nature'])
        check('conflict reference zones = 17', c['crisis'] == 17, c['crisis'])
        check('DW world headlines > 0', d['news'] > 0, d['news'])
        check('map markers == all visible items', d['markers'] == c['all'], '%s / %s' % (d['markers'], c['all']))
        title = page.title()
        check('KO title / brand', '세상은 지금' in title and page.locator('#appName').inner_text() == '세상은 지금', title)

        # 요약 숫자 칩 & 필터 칩 개수
        sum_txt = page.evaluate("""() => ({
          q: document.getElementById('cntQuake').textContent,
          n: document.getElementById('cntNature').textContent,
          c: document.getElementById('cntCrisis').textContent,
          chips: Array.from(document.querySelectorAll('[data-cnt]')).map(x => [x.getAttribute('data-cnt'), x.textContent])
        })""")
        want = {'quake': c['quake'], 'nature': c['nature'], 'crisis': c['crisis']}
        check('summary number chips match live counts',
              sum_txt['q'] == str(want['quake']) and sum_txt['n'] == str(want['nature']) and sum_txt['c'] == str(want['crisis']), sum_txt)
        chipmap = dict(sum_txt['chips'])
        check('filter chip counts match', chipmap.get('quake') == str(c['quake']) and chipmap.get('fire') == str(c['fire']) and
              chipmap.get('storm') == str(c['storm']) and chipmap.get('crisis') == str(c['crisis']) and chipmap.get('all') == str(c['all']), chipmap)

        # 마커 분포 · 타일
        mcounts = page.evaluate("""() => {
          const o = { strong: 0, light: 0, fire: 0, storm: 0, crisis: 0 };
          document.querySelectorAll('.wn-marker .mk').forEach(m => {
            if (m.classList.contains('mk-quake-strong')) o.strong++;
            else if (m.classList.contains('mk-quake-light')) o.light++;
            else if (m.classList.contains('mk-fire')) o.fire++;
            else if (m.classList.contains('mk-storm')) o.storm++;
            else if (m.classList.contains('mk-crisis')) o.crisis++;
          });
          return o;
        }""")
        out['debug']['marker_classes'] = mcounts
        check('pulsing markers by category (strong/light/fire/storm/crisis)', mcounts['strong'] > 0 and mcounts['light'] > 0 and
              mcounts['fire'] > 0 and mcounts['storm'] > 0 and mcounts['crisis'] == 17, mcounts)
        try:
            page.wait_for_function("() => document.querySelectorAll('.leaflet-tile-loaded').length >= 4", timeout=15000)
        except Exception:
            pass
        tiles = page.evaluate("() => document.querySelectorAll('.leaflet-tile-loaded').length")
        check('dark map tiles loaded', tiles >= 4, 'tiles=' + str(tiles))
        attr = page.evaluate("() => (document.querySelector('.leaflet-control-attribution') || {}).textContent || ''")
        check('attribution contains Esri', 'Esri' in attr, attr[:120])

        # 대표 스크린샷 1 — 메인 지도 (시트 접힘)
        page.wait_for_timeout(1400)
        shot_map = os.path.join(SHOTS, 'worldnow-map.png')
        page.screenshot(path=shot_map)
        out['screens']['map'] = shot_map
        check('screenshot worldnow-map.png', os.path.getsize(shot_map) > 20000, os.path.getsize(shot_map))

        # ── 마커 탭 → 상세 카드 ──
        cands = page.evaluate(VISIBLE_MARKERS_JS, '.mk-quake-strong') or page.evaluate(VISIBLE_MARKERS_JS, '.mk-quake-light')
        method = 'mouse'
        if cands:
            target = cands[0]
            page.mouse.click(target['x'], target['y'])
        else:
            method = 'dom'
            page.evaluate("""() => {
              const el = document.querySelector('.wn-marker .mk-quake-strong') || document.querySelector('.wn-marker .mk-quake-light');
              (el.closest('.wn-marker') || el).click();
            }""")
        try:
            page.wait_for_function("() => document.getElementById('detail').classList.contains('open') && !!window.WorldNow.state.selectedUid", timeout=4000)
        except Exception:
            pass
        dnow = dbg(page)
        check('tap map marker opens detail card (' + method + ')', dnow['detailOpen'] is True, cands[0] if cands else 'no visible marker, dom click')
        det = page.evaluate("""() => {
          const d = document.getElementById('detail');
          const q = s => d.querySelector(s);
          return {
            title: (q('h2') || {}).textContent || '',
            pills: Array.from(d.querySelectorAll('.pill')).map(x => x.textContent),
            primary: (q('.d-actions a.primary') || {}).href || '',
            magGuide: !!q('.mag-guide'),
            mgRows: d.querySelectorAll('.mg-row').length,
            mgActive: (q('.mg-row.active .mg-this') || {}).textContent || '',
            rows: d.querySelectorAll('.d-row').length,
            text: d.innerText.slice(0, 400)
          };
        }""")
        check('earthquake detail: USGS badge + official link + mag guide', 'USGS' in ' '.join(det['pills']) and
              det['primary'].startswith('https://earthquake.usgs.gov/') and det['magGuide'] and det['mgRows'] == 5 and det['mgActive'] != '', det)
        page.wait_for_timeout(900)  # fly animation
        page.locator('.mag-guide').scroll_into_view_if_needed() if page.locator('.mag-guide').count() else None
        page.wait_for_timeout(250)
        shot_detail = os.path.join(SHOTS, 'worldnow-detail.png')
        page.screenshot(path=shot_detail)
        out['screens']['detail'] = shot_detail
        check('screenshot worldnow-detail.png', os.path.getsize(shot_detail) > 20000, os.path.getsize(shot_detail))
        page.locator('#detail .d-close').click()
        wait_detail_closed(page)
        check('detail card closes', page.evaluate("() => document.getElementById('detail').hidden === true"))

        # ── 필터 전환 ──
        filter_ok = True
        filter_detail = {}
        for f, key in [('quake', 'quake'), ('fire', 'fire'), ('storm', 'storm'), ('crisis', 'crisis'), ('all', 'all')]:
            page.locator('.chip[data-filter="%s"]' % f).click()
            page.wait_for_timeout(350)
            st = page.evaluate("""() => ({
              items: document.querySelectorAll('#feedList .feed-item').length,
              cats: Array.from(new Set(Array.from(document.querySelectorAll('#feedList .feed-item')).map(x => x.getAttribute('data-cat')))),
              markers: window.WorldNow.debug().markers,
              activeChip: (document.querySelector('.chip.active') || {}).getAttribute && document.querySelector('.chip.active').getAttribute('data-filter'),
              filter: window.WorldNow.debug().filter
            })""")
            filter_detail[f] = st
            ok = st['filter'] == f and st['activeChip'] == f and st['items'] == c[key] and st['markers'] == c[key]
            if f == 'quake':
                ok = ok and st['cats'] == ['quake']
            elif f == 'fire':
                ok = ok and st['cats'] == ['fire']
            elif f == 'storm':
                ok = ok and st['cats'] == ['storm']
            elif f == 'crisis':
                ok = ok and st['cats'] == ['crisis']
            if not ok:
                filter_ok = False
        out['debug']['filters'] = filter_detail
        check('category filters switch map + list counts (quake/fire/storm/crisis/all)', filter_ok, {k: v['items'] for k, v in filter_detail.items()})

        # ── EONET 상세 (산불 필터 → 목록 탭) ──
        page.locator('.chip[data-filter="fire"]').click()
        page.wait_for_timeout(300)
        page.locator('#feedList .feed-item').first.click()
        page.wait_for_function("() => document.getElementById('detail').classList.contains('open')", timeout=3000)
        page.wait_for_timeout(350)
        det2 = page.evaluate("""() => {
          const d = document.getElementById('detail'); const q = s => d.querySelector(s);
          return { pills: Array.from(d.querySelectorAll('.pill')).map(x => x.textContent),
                   primary: (q('.d-actions a.primary') || {}).href || '',
                   links: Array.from(d.querySelectorAll('.d-actions a')).map(a => a.href),
                   hasRef: !!q('.ref-box'), title: (q('h2') || {}).textContent || '' };
        }""")
        check('NASA EONET detail: NASA badge + official source link', 'NASA EONET' in ' '.join(det2['pills']) and
              det2['primary'].startswith('http') and not det2['hasRef'], det2)
        page.locator('#detail .d-close').click()
        wait_detail_closed(page)

        # ── 고정 참조 구역 상세 ──
        page.locator('.chip[data-filter="crisis"]').click()
        page.wait_for_timeout(300)
        page.locator('#feedList .feed-item').first.click()
        page.wait_for_function("() => document.getElementById('detail').classList.contains('open')", timeout=3000)
        page.wait_for_timeout(350)
        det3 = page.evaluate("""() => {
          const d = document.getElementById('detail'); const q = s => d.querySelector(s);
          return { pills: Array.from(d.querySelectorAll('.pill')).map(x => x.textContent),
                   text: d.innerText,
                   links: Array.from(d.querySelectorAll('.d-actions a')).map(a => a.href),
                   hasRef: !!q('.ref-box') };
        }""")
        links3 = det3['links']
        check('fixed reference detail: 고정 참조 box + ReliefWeb + Wikipedia links',
              det3['hasRef'] and '고정 참조' in det3['text'] and '실시간 센서 데이터가 아닙니다' in det3['text'] and
              any(u.startswith('https://reliefweb.int/country/') for u in links3) and any('wikipedia.org' in u for u in links3), det3['pills'])
        page.locator('#detail .d-close').click()
        wait_detail_closed(page)
        page.locator('.chip[data-filter="all"]').click()
        page.wait_for_timeout(300)

        # ── 기간 전환 오늘 ↔ 7일 ──
        page.locator('.chip[data-filter="quake"]').click()
        page.wait_for_timeout(250)
        day_d = dbg(page)
        page.locator('#periodSeg button[data-period="week"]').click()
        page.wait_for_timeout(450)
        week_d = dbg(page)
        week_items = page.evaluate("() => document.querySelectorAll('#feedList .feed-item').length")
        check('period toggle 오늘→7일 changes USGS feed (2.5_day → 4.5_week)',
              week_d['period'] == 'week' and week_d['counts']['quake'] != day_d['counts']['quake'] and week_items == week_d['counts']['quake']
              and week_d['markers'] == week_d['counts']['quake'], '%s → %s (list %s)' % (day_d['counts']['quake'], week_d['counts']['quake'], week_items))
        page.locator('#periodSeg button[data-period="day"]').click()
        page.wait_for_timeout(350)
        day_d2 = dbg(page)
        check('period toggle back to 오늘', day_d2['period'] == 'day' and day_d2['counts']['quake'] == day_d['counts']['quake'], day_d2['counts']['quake'])
        page.locator('.chip[data-filter="all"]').click()
        page.wait_for_timeout(300)

        # ── 하단 시트: 토글 · 드래그 · 스크롤 ──
        page.wait_for_timeout(400)
        before = page.evaluate("() => ({ open: document.getElementById('sheet').classList.contains('open'), top: document.getElementById('sheet').getBoundingClientRect().top })")
        page.locator('#sheetToggle').click()
        page.wait_for_timeout(500)
        after = page.evaluate("""() => { const s = document.getElementById('sheet'); const b = document.getElementById('feedList');
          return { open: s.classList.contains('open'), top: s.getBoundingClientRect().top,
                   scrollable: b.scrollHeight > b.clientHeight + 20, items: b.querySelectorAll('.feed-item').length }; }""")
        check('feed sheet expands + scrollable list', (not before['open']) and after['open'] and after['top'] < before['top'] - 150 and after['scrollable'] and after['items'] == c['all'], after)

        # 대표 스크린샷 3 — 펼친 실시간 피드 목록
        page.evaluate("() => { document.getElementById('feedList').scrollTop = 0; }")
        page.wait_for_timeout(500)
        shot_list = os.path.join(SHOTS, 'worldnow-list.png')
        page.screenshot(path=shot_list)
        out['screens']['list'] = shot_list
        check('screenshot worldnow-list.png', os.path.getsize(shot_list) > 20000, os.path.getsize(shot_list))

        # 세계 속보 탭
        page.locator('.sheet-tab[data-tab="news"]').click()
        page.wait_for_timeout(350)
        news = page.evaluate("""() => ({
          visible: !document.getElementById('newsList').hidden,
          items: document.querySelectorAll('#newsList .news-item').length,
          links: Array.from(document.querySelectorAll('#newsList .news-item')).map(a => a.href),
          count: document.getElementById('newsCount').textContent
        })""")
        check('world news tab: DW headlines list with original links', news['visible'] and news['items'] == d['news'] and news['items'] > 0 and
              all('dw.com' in u for u in news['links']) and news['count'] == str(d['news']), '%s items' % news['items'])
        page.locator('.sheet-tab[data-tab="feed"]').click()
        page.wait_for_timeout(250)

        # 시트 접기 (핸들 클릭) → 핸들 드래그로 열기
        page.locator('#sheetHandle').click()
        page.wait_for_timeout(450)
        closed = page.evaluate("() => document.getElementById('sheet').classList.contains('open')")
        hb = page.locator('#sheetHandle').bounding_box()
        cx, cy = hb['x'] + hb['width'] / 2, hb['y'] + hb['height'] / 2
        page.mouse.move(cx, cy)
        page.mouse.down()
        page.mouse.move(cx, cy - 240, steps=8)
        page.mouse.up()
        page.wait_for_timeout(450)
        opened_drag = page.evaluate("() => document.getElementById('sheet').classList.contains('open')")
        check('sheet handle click collapses · drag opens', closed is False and opened_drag is True, 'closed=%s dragOpen=%s' % (closed, opened_drag))
        page.locator('#sheetToggle').click()
        page.wait_for_timeout(400)

        # ── 한국 위치 복귀 버튼 ──
        page.locator('#koreaBtn').click()
        page.wait_for_timeout(1400)
        kd = dbg(page)
        check('Korea reset button flies to Korea', kd['center'] is not None and abs(kd['center'][0] - 36.5) < 1.2 and abs(kd['center'][1] - 127.8) < 1.2 and kd['zoom'] >= 5.5, kd['center'])
        # 지도 다시 세계 뷰로 (스크린샷 이후 상태 정리)
        page.locator('#koreaBtn').click()
        page.wait_for_timeout(200)

        # ── 새로고침 버튼 ──
        t_before = dbg(page)['lastUpdated']
        page.wait_for_timeout(1100)
        page.locator('#refreshBtn').click()
        page.wait_for_function("() => !window.WorldNow.debug().loading && window.WorldNow.debug().loaded", timeout=40000)
        page.wait_for_timeout(300)
        d_after = dbg(page)
        check('manual refresh re-fetches live data', d_after['lastUpdated'] is not None and d_after['lastUpdated'] >= t_before and
              all(v == 'ok' for v in d_after['load'].values()), d_after['load'])

        # 앱 내 금지 문구 0건 (문자열 자체도 저장소에 남기지 않도록 조합해 검사)
        bad_words = page.evaluate("""() => {
          const h = document.documentElement.outerHTML.toLowerCase();
          const w1 = ['pick', 'le'].join('');
          const w2 = String.fromCharCode(0xD53C, 0xD06C);
          return { pickle: h.includes(w1), ko: document.body.innerText.includes(w2) || document.title.includes(w2) };
        }""")
        check('zero forbidden wording (assistant brand name)', (not bad_words['pickle']) and (not bad_words['ko']), bad_words)
        ko_hangul_ok = True

        page.close()

        # ══════════ 2) EN 페이지 ══════════
        pen = ctx.new_page()
        attach(pen, 'EN')
        r_en = pen.goto(with_lang(base, 'en'), wait_until='domcontentloaded')
        wait_loaded(pen)
        check('HTTP 200 (EN)', r_en is not None and r_en.status == 200, r_en.status if r_en else '')
        h_en = scan_hangul(pen)
        check('EN page: 0 Hangul in DOM/meta/aria', len(h_en) == 0, h_en[:5])
        check('EN brand / html lang', pen.locator('#appName').inner_text() == 'World Now' and pen.evaluate("() => document.documentElement.lang") == 'en' and 'World Now' in pen.title(), pen.title())
        en_labels = pen.evaluate("() => Array.from(document.querySelectorAll('.chip')).map(x => x.innerText.trim())")
        check('EN filter labels translated', any('Earthquakes' in x for x in en_labels) and any('Conflict' in x for x in en_labels), en_labels)
        # EN 상세 카드 한글 0
        pen.locator('#feedList .feed-item').first.click()
        pen.wait_for_function("() => document.getElementById('detail').classList.contains('open')", timeout=3000)
        pen.wait_for_timeout(400)
        h_en_detail = pen.evaluate(HANGUL_JS)
        check('EN detail card: 0 Hangul', len(h_en_detail) == 0, h_en_detail[:5])
        pen.locator('#detail .d-close').click()
        wait_detail_closed(pen)
        # 위기 상세 EN
        pen.locator('.chip[data-filter="crisis"]').click()
        pen.wait_for_timeout(250)
        pen.locator('#feedList .feed-item').first.click()
        pen.wait_for_function("() => document.getElementById('detail').classList.contains('open')", timeout=3000)
        pen.wait_for_timeout(350)
        h_en_ref = pen.evaluate(HANGUL_JS)
        ref_en = pen.evaluate("() => document.getElementById('detail').innerText")
        check('EN reference card: 0 Hangul + FIXED REFERENCE notice', len(h_en_ref) == 0 and 'FIXED REFERENCE' in ref_en and 'not live sensor data' in ref_en, h_en_ref[:3])
        pen.locator('#detail .d-close').click()
        wait_detail_closed(pen)
        en_debug = dbg(pen)
        check('EN live counts match (real data)', en_debug['counts']['quake'] > 0 and en_debug['counts']['nature'] > 0 and en_debug['load'].get('usgsDay') == 'ok', en_debug['counts'])
        pen.close()

        # ══════════ 3) JA 페이지 ══════════
        pja = ctx.new_page()
        attach(pja, 'JA')
        r_ja = pja.goto(with_lang(base, 'ja'), wait_until='domcontentloaded')
        wait_loaded(pja)
        check('HTTP 200 (JA)', r_ja is not None and r_ja.status == 200, r_ja.status if r_ja else '')
        h_ja = scan_hangul(pja)
        check('JA page: 0 Hangul in DOM/meta/aria', len(h_ja) == 0, h_ja[:5])
        check('JA brand / html lang', pja.locator('#appName').inner_text() == '世界のいま' and pja.evaluate("() => document.documentElement.lang") == 'ja' and '世界のいま' in pja.title(), pja.title())
        ja_labels = pja.evaluate("() => Array.from(document.querySelectorAll('.chip')).map(x => x.innerText.trim())")
        check('JA filter labels translated', any('地震' in x for x in ja_labels) and any('紛争' in x for x in ja_labels), ja_labels)
        pja.locator('#feedList .feed-item').first.click()
        pja.wait_for_function("() => document.getElementById('detail').classList.contains('open')", timeout=3000)
        pja.wait_for_timeout(400)
        h_ja_detail = pja.evaluate(HANGUL_JS)
        check('JA detail card: 0 Hangul', len(h_ja_detail) == 0, h_ja_detail[:5])
        pja.locator('#detail .d-close').click()
        wait_detail_closed(pja)
        pja.close()

        # ══════════ 4) 헤더 언어 버튼 실시간 전환 (KO→EN→JA→KO) ══════════
        pl = ctx.new_page()
        attach(pl, 'LANG')
        pl.goto(with_lang(base, 'ko'), wait_until='domcontentloaded')
        wait_loaded(pl)
        pl.locator('.lang-switch button[data-lang="en"]').click()
        pl.wait_for_timeout(350)
        ok_en = pl.locator('#appName').inner_text() == 'World Now' and pl.evaluate("() => document.documentElement.lang") == 'en' and len(scan_hangul(pl)) == 0
        pl.locator('.lang-switch button[data-lang="ja"]').click()
        pl.wait_for_timeout(350)
        ok_ja = pl.locator('#appName').inner_text() == '世界のいま' and pl.evaluate("() => document.documentElement.lang") == 'ja' and len(scan_hangul(pl)) == 0
        pl.locator('.lang-switch button[data-lang="ko"]').click()
        pl.wait_for_timeout(350)
        ok_ko = pl.locator('#appName').inner_text() == '세상은 지금' and pl.evaluate("() => document.documentElement.lang") == 'ko'
        check('header language buttons switch KO↔EN↔JA live (0 Hangul in EN/JA)', ok_en and ok_ja and ok_ko and 'lang=ko' in pl.url, 'en=%s ja=%s ko=%s url=%s' % (ok_en, ok_ja, ok_ko, pl.url))
        # 서비스 워커 등록
        sw = pl.evaluate("async () => { if (!('serviceWorker' in navigator)) return -1; const r = await navigator.serviceWorker.getRegistrations(); return r.length; }")
        check('service worker registered (PWA)', sw is not None and sw >= 1, sw)
        pl.close()

        browser.close()

    # ══════════ 5) 정적 자원 · PWA · 허브 ══════════
    try:
        st, mf = http_get(base + 'manifest.json')
        mj = json.loads(mf.decode('utf-8'))
        check('manifest.json 200 + valid PWA', st == 200 and mj.get('display') == 'standalone' and len(mj.get('icons', [])) >= 4, mj.get('name'))
    except Exception as e:
        check('manifest.json 200 + valid PWA', False, str(e))
    icon_ok = True
    icon_detail = {}
    for ic in ['icons/icon-16.png', 'icons/favicon-32.png', 'icons/favicon.png', 'icons/apple-touch-icon.png',
               'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-192-maskable.png', 'icons/icon-512-maskable.png']:
        try:
            st, data = http_get(base + ic)
            icon_detail[ic] = st
            if st != 200 or len(data) < 200:
                icon_ok = False
        except Exception as e:
            icon_ok = False
            icon_detail[ic] = str(e)
    check('8 PWA icons 200', icon_ok, icon_detail)
    try:
        st, swb = http_get(base + 'sw.js')
        check('sw.js 200', st == 200 and b'worldnow-shell' in swb, st)
    except Exception as e:
        check('sw.js 200', False, str(e))

    # 스크린샷 크기
    for nm, path in list(out['screens'].items()):
        try:
            im = Image.open(path)
            out['screens'][nm + '_size'] = im.size
            check('screenshot %s 390x844@2x' % nm, im.size == (780, 1688), im.size)
        except Exception as e:
            check('screenshot %s readable' % nm, False, str(e))

    # 허브 (라이브에서만)
    if LIVE_URL and not SKIP_HUB:
        try:
            st, hb = http_get(HUB_URL)
            html = hb.decode('utf-8', 'ignore')
            has_card = './world-now/' in html and 'world-now/icons/icon-192.png' in html
            has_35 = '앱 35개' in html
            st2, _ = http_get(HUB_URL + 'world-now/icons/icon-192.png')
            check('hub: 35th app card + icon + count', has_card and has_35 and st2 == 200, 'card=%s count35=%s icon=%s' % (has_card, has_35, st2))
        except Exception as e:
            check('hub: 35th app card + icon + count', False, str(e))

    # 콘솔 · 오류
    check('console errors = 0', len(out['console_errors']) == 0, out['console_errors'][:5])
    check('page errors = 0', len(out['pageerrors']) == 0, out['pageerrors'][:5])
    check('bad HTTP responses (>=400) = 0', len(out['bad_responses']) == 0, out['bad_responses'][:5])
    # 지도 이동/줌 중 Leaflet이 진행 중이던 타일 요청을 취소(ERR_ABORTED)하는 것은 정상 동작이라 제외
    tile_aborts = [x for x in out['requestfailed'] if 'arcgisonline.com' in x and ('ERR_ABORTED' in x or 'NS_BINDING_ABORTED' in x)]
    other_failed = [x for x in out['requestfailed'] if x not in tile_aborts]
    out['notes'].append('tile requests aborted during fly/zoom animations: %d' % len(tile_aborts))
    check('failed requests = 0 (tile aborts on zoom excluded)', len(other_failed) == 0, other_failed[:5])

    passed = sum(1 for x in out['checks'] if x['ok'])
    total = len(out['checks'])
    out['summary'] = {'passed': passed, 'total': total}
    with open(os.path.join(EXTRA, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print('\n==== %d / %d checks passed ====' % (passed, total))
    if out['debug'].get('ko'):
        print('KO debug:', json.dumps(out['debug']['ko'], ensure_ascii=False))
    return passed == total


def main():
    if LIVE_URL:
        ok = run(LIVE_URL)
    else:
        srv, base = serve()
        try:
            ok = run(base)
        finally:
            srv.shutdown()
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
