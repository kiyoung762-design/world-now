/* 세상은 지금 — 실시간 세계 지도 앱
 * 지진: USGS · 자연재해: NASA EONET · 국제 속보: 언어별 세계 뉴스 RSS (KO/JA Google 뉴스 · EN DW) · 분쟁: 고정 참조 구역(ReliefWeb 링크)
 * 지명·재해 유형 현지화: js/geo.js (window.WORLDNOW_GEO)
 */
(function () {
  'use strict';

  var D = window.WORLDNOW_DATA;
  var I18N = window.WORLDNOW_I18N;
  var G = window.WORLDNOW_GEO || null;

  var S = {
    lang: 'ko',
    period: 'day',          // day | week
    filter: 'all',          // all | quake | fire | storm | crisis
    tab: 'feed',            // feed | news
    sheetOpen: false,
    feeds: { day: null, week: null },
    eonet: [],
    news: [],
    newsFallback: false,
    newsFeedId: null,
    load: { usgsDay: null, usgsWeek: null, eonet: null, news: null }, // null | 'ok' | 'err'
    loading: false,
    hasLoaded: false,
    lastUpdated: null,
    selectedUid: null,
    markers: {}
  };

  var map = null;
  var markersLayer = null;
  var refCache = { lang: null, items: null };
  var el = {};

  /* ───────── 기본 유틸 ───────── */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) {
    return (typeof u === 'string' && /^https?:\/\//i.test(u)) ? u : '';
  }
  function stripHtml(s) {
    return String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ').trim();
  }
  /* 지명·재해 유형 현지화 (EN은 원문 유지) */
  function placeName(item) {
    return (G && S.lang !== 'en') ? G.localizePlace(item.name, S.lang) : item.name;
  }
  function eventTitle(item) {
    return (G && S.lang !== 'en') ? G.localizeEventTitle(item.title, S.lang) : item.title;
  }
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function t(k) {
    var L = I18N[S.lang] || I18N.ko;
    return (L && L[k] != null) ? L[k] : ((I18N.ko && I18N.ko[k]) != null ? I18N.ko[k] : k);
  }

  function fmtTZ(ms, tz) {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false, hourCycle: 'h23'
      }).formatToParts(new Date(ms));
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '-' + o.month + '-' + o.day + ' ' + o.hour + ':' + o.minute;
    } catch (e) { return utcStr(ms); }
  }
  function utcStr(ms) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' '); }
  function approxLocal(ms, lng) {
    var off = Math.round((Number(lng) || 0) / 15);
    off = clamp(off, -12, 14);
    return utcStr(ms + off * 3600000) + ' UTC' + (off >= 0 ? '+' : '−') + Math.abs(off);
  }
  function relTime(ms) {
    var L = I18N[S.lang] || I18N.ko;
    var diff = ms - Date.now();
    var abs = Math.abs(diff);
    if (abs < 45000) return L.justNow;
    try {
      var rtf = new Intl.RelativeTimeFormat(L.locale || 'ko', { numeric: 'always' });
      if (abs < 3600000) return rtf.format(Math.round(diff / 60000), 'minute');
      if (abs < 86400000) return rtf.format(Math.round(diff / 3600000), 'hour');
      if (abs < 2592000000) return rtf.format(Math.round(diff / 86400000), 'day');
      if (abs < 31536000000) return rtf.format(Math.round(diff / 2592000000), 'month');
      return rtf.format(Math.round(diff / 31536000000), 'year');
    } catch (e) {
      return Math.round(abs / 60000) + 'm';
    }
  }
  function fmtMagnitude(item) {
    if (item.magValue == null) return '';
    var v = Number(item.magValue);
    if (!isFinite(v)) return '';
    var n = v >= 100 ? Math.round(v).toLocaleString('en-US') : (Math.round(v * 10) / 10).toString();
    return n + (item.magUnit ? ' ' + item.magUnit : '');
  }

  /* ───────── 언어 ───────── */
  function detectLang() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q && I18N[q]) return q;
    } catch (e) {}
    try {
      var saved = localStorage.getItem('worldnow-lang');
      if (saved && I18N[saved]) return saved;
    } catch (e) {}
    var nav = (navigator.language || 'ko').toLowerCase();
    if (nav.indexOf('ko') === 0) return 'ko';
    if (nav.indexOf('ja') === 0) return 'ja';
    if (nav.indexOf('en') === 0) return 'en';
    return 'ko';
  }
  function setLang(l, fromUser) {
    if (!I18N[l]) return;
    S.lang = l;
    if (fromUser) {
      try { localStorage.setItem('worldnow-lang', l); } catch (e) {}
      try {
        var u = new URL(location.href);
        u.searchParams.set('lang', l);
        history.replaceState(null, '', u.toString());
      } catch (e) {}
    }
    renderAll();
  }

  /* ───────── 데이터 파싱 ───────── */
  function parseUSGS(json) {
    if (!json || !Array.isArray(json.features)) throw new Error('bad usgs payload');
    var out = [];
    json.features.forEach(function (f) {
      if (!f || !f.properties || !f.geometry || !Array.isArray(f.geometry.coordinates)) return;
      var p = f.properties, c = f.geometry.coordinates;
      var lat = Number(c[1]), lng = Number(c[0]);
      if (!isFinite(lat) || !isFinite(lng)) return;
      var mag = p.mag == null ? null : Number(p.mag);
      out.push({
        uid: 'usgs-' + f.id,
        id: f.id,
        source: 'usgs',
        cat: 'quake',
        type: 'quake',
        name: p.place || p.title || 'Earthquake',
        mag: (mag != null && isFinite(mag)) ? mag : null,
        depth: Number(c[2]),
        lat: lat, lng: lng,
        time: Number(p.time) || Date.now(),
        url: safeUrl(p.url),
        magType: p.magType || '',
        tsunami: p.tsunami,
        sig: p.sig,
        alert: p.alert || null,
        ref: false
      });
    });
    return out;
  }

  function parseEONET(json) {
    if (!json || !Array.isArray(json.events)) throw new Error('bad eonet payload');
    var out = [];
    json.events.forEach(function (e) {
      if (!e || !Array.isArray(e.geometry) || !e.geometry.length) return;
      var pts = e.geometry.filter(function (g) {
        return g && g.coordinates && g.coordinates.length >= 2 &&
          isFinite(Number(g.coordinates[0])) && isFinite(Number(g.coordinates[1]));
      });
      if (!pts.length) return;
      var latest = pts[0];
      pts.forEach(function (g) {
        if (Date.parse(g.date) > Date.parse(latest.date)) latest = g;
      });
      var cat = (e.categories && e.categories[0] && e.categories[0].id) || 'other';
      var group = (cat === 'wildfires' || cat === 'volcanoes') ? 'fire' : 'storm';
      var srcUrl = '';
      if (Array.isArray(e.sources)) {
        for (var i = 0; i < e.sources.length; i++) {
          var su = safeUrl(e.sources[i] && e.sources[i].url);
          if (su) { srcUrl = su; break; }
        }
      }
      var eonetUrl = safeUrl(e.link) || ('https://eonet.gsfc.nasa.gov/api/v3/events/' + encodeURIComponent(e.id));
      out.push({
        uid: 'eonet-' + e.id,
        id: e.id,
        source: 'nasa',
        cat: group,
        type: cat,
        title: e.title || 'Natural event',
        lat: Number(latest.coordinates[1]),
        lng: Number(latest.coordinates[0]),
        time: Date.parse(latest.date) || Date.now(),
        magValue: latest.magnitudeValue != null ? latest.magnitudeValue : null,
        magUnit: latest.magnitudeUnit || '',
        url: srcUrl || eonetUrl,
        altUrl: eonetUrl,
        ref: false
      });
    });
    return out;
  }

  /* RSS XML (DW 등) → 공통 뉴스 항목 */
  function parseRSS(text, feed) {
    var doc = new DOMParser().parseFromString(text, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('bad rss');
    var nodes = Array.prototype.slice.call(doc.getElementsByTagName('item'));
    function pick(node, name) {
      var n = null;
      try { n = node.getElementsByTagNameNS('*', name)[0]; } catch (e) {}
      if (!n) n = node.getElementsByTagName(name)[0];
      return n ? String(n.textContent || '').trim() : '';
    }
    var out = [];
    nodes.forEach(function (it) {
      var link = safeUrl(pick(it, 'link'));
      var title = stripHtml(pick(it, 'title'));
      if (!link || !title) return;
      var ts = Date.parse(pick(it, 'date') || pick(it, 'pubDate'));
      out.push({
        uid: 'news-' + link,
        title: title,
        desc: stripHtml(pick(it, 'description')).slice(0, 180),
        link: link,
        source: (feed && feed.source) || 'DW',
        via: (feed && feed.via) || 'DW',
        host: hostOf(link),
        time: isFinite(ts) ? ts : Date.now()
      });
    });
    return out.slice(0, 14);
  }

  /* rss2json JSON(Google 뉴스 KO/JA, BBC 코리아 등) → 공통 뉴스 항목 */
  function parseRss2Json(json, feed) {
    if (!json || json.status !== 'ok' || !Array.isArray(json.items)) throw new Error('bad rss2json');
    var isGoogle = feed && /gnews/.test(feed.id || '');
    var out = [];
    json.items.forEach(function (it) {
      if (!it) return;
      var link = safeUrl(it.link);
      var title = stripHtml(it.title);
      if (!link || !title) return;
      var source = (feed && feed.source) || '';
      if (isGoogle) {
        /* Google 뉴스 제목은 "헤드라인 - 언론사" → 언론사를 배지로 분리 */
        var sep = title.lastIndexOf(' - ');
        if (sep > 4) {
          var press = title.slice(sep + 3).trim();
          if (press) { source = press; title = title.slice(0, sep).trim(); }
        }
      }
      var desc = isGoogle ? '' : stripHtml(it.description).slice(0, 180);
      var ts = Date.parse(String(it.pubDate || '').replace(' ', 'T') + 'Z');
      out.push({
        uid: 'news-' + (it.guid || link),
        title: title,
        desc: desc,
        link: link,
        source: source || (feed && feed.via) || '',
        via: (feed && feed.via) || '',
        host: hostOf(link),
        time: isFinite(ts) ? ts : Date.now()
      });
    });
    return out.slice(0, 14);
  }

  /* 언어별 속보 체인: KO/JA 실제 한국어·일본어 RSS → 실패 시 DW 영문(폴백 배지) */
  function loadNews() {
    var chain = (D.newsFeeds && D.newsFeeds[S.lang]) || [];
    var i = 0;
    function fallbackDW(reason) {
      var dw = D.newsFeeds && D.newsFeeds.en && D.newsFeeds.en[0];
      if (!dw) return Promise.reject(reason || new Error('no news feed'));
      return fetchWithTimeout(dw.url, 'text', 16000).then(function (txt) {
        var arr = parseRSS(txt, dw);
        if (!arr.length) throw new Error('empty dw');
        S.news = arr;
        S.newsFallback = true;
        S.newsFeedId = dw.id;
        S.load.news = 'ok';
      });
    }
    function next(lastErr) {
      if (i >= chain.length) return fallbackDW(lastErr);
      var feed = chain[i++];
      return fetchWithTimeout(feed.url, feed.kind === 'rss' ? 'text' : 'json', 16000).then(function (data) {
        var arr = feed.kind === 'rss' ? parseRSS(data, feed) : parseRss2Json(data, feed);
        if (!arr.length) throw new Error('empty news feed');
        S.news = arr;
        S.newsFallback = false;
        S.newsFeedId = feed.id;
        S.load.news = 'ok';
      }).catch(function (e) {
        console.warn('[world-now] news feed failed:', feed.id, e);
        return next(e);
      });
    }
    return next();
  }

  function refItems() {
    if (refCache.lang === S.lang && refCache.items) return refCache.items;
    var items = D.zones.map(function (z) {
      return {
        uid: 'ref-' + z.id,
        id: z.id,
        source: 'ref',
        cat: 'crisis',
        type: 'crisis',
        ref: true,
        name: z.names[S.lang] || z.names.en,
        note: z.notes[S.lang] || z.notes.en,
        lat: z.lat, lng: z.lng,
        time: null,
        since: z.since,
        relUrl: 'https://reliefweb.int/country/' + z.rel,
        wiki: z.wiki
      };
    });
    refCache = { lang: S.lang, items: items };
    return items;
  }

  /* ───────── 상태 계산 ───────── */
  function counts() {
    var quakes = S.feeds[S.period] || [];
    var fire = 0, storm = 0;
    S.eonet.forEach(function (i) { if (i.cat === 'fire') fire++; else storm++; });
    var crisis = D.zones.length;
    return {
      quake: quakes.length,
      fire: fire,
      storm: storm,
      nature: fire + storm,
      crisis: crisis,
      all: quakes.length + fire + storm + crisis
    };
  }

  function visibleItems() {
    var q = S.feeds[S.period] || [];
    var live = [];
    if (S.filter === 'all' || S.filter === 'quake') live = live.concat(q);
    if (S.filter === 'all' || S.filter === 'fire') {
      live = live.concat(S.eonet.filter(function (i) { return i.cat === 'fire'; }));
    }
    if (S.filter === 'all' || S.filter === 'storm') {
      live = live.concat(S.eonet.filter(function (i) { return i.cat === 'storm'; }));
    }
    live.sort(function (a, b) { return b.time - a.time; });
    if (S.filter === 'all' || S.filter === 'crisis') return live.concat(refItems());
    return live;
  }

  function findItem(uid) {
    var lists = [S.feeds.day || [], S.feeds.week || [], S.eonet, refItems()];
    for (var i = 0; i < lists.length; i++) {
      for (var j = 0; j < lists[i].length; j++) {
        if (lists[i][j].uid === uid) return lists[i][j];
      }
    }
    return null;
  }

  function catLabel(item) {
    if (item.cat === 'quake') return t('dQuake');
    if (item.cat === 'crisis') return t('dCrisis');
    var key = 'ec_' + item.type;
    var v = t(key);
    if (v !== key) return v;
    return item.cat === 'fire' ? t('dFire') : t('dStorm');
  }
  function sourceBadge(item) {
    if (item.source === 'usgs') return 'USGS';
    if (item.source === 'nasa') return 'NASA EONET';
    return 'ReliefWeb · ' + t('refShort');
  }
  function catVar(item) {
    if (item.cat === 'quake') return item.mag >= 5 ? '--quake-strong' : '--quake-light';
    if (item.cat === 'crisis') return '--ref';
    return item.cat === 'fire' ? '--fire' : '--storm';
  }

  /* ─────────.i18n 적용 ───────── */
  function setMeta(attr, key, val) {
    var n = document.querySelector('meta[' + attr + '="' + key + '"]');
    if (n) n.setAttribute('content', val);
  }
  function applyStatic() {
    var L = I18N[S.lang] || I18N.ko;
    document.documentElement.lang = L.locale;
    document.title = L.metaTitle;
    setMeta('name', 'description', L.metaDesc);
    setMeta('property', 'og:title', L.metaTitle);
    setMeta('property', 'og:description', L.tagline);
    setMeta('name', 'apple-mobile-web-app-title', L.brand);
    document.querySelectorAll('[data-i18n]').forEach(function (n) {
      var k = n.getAttribute('data-i18n');
      if (L[k] != null) n.textContent = L[k];
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (n) {
      var k = n.getAttribute('data-i18n-aria');
      if (L[k] != null) n.setAttribute('aria-label', L[k]);
    });
    document.querySelectorAll('.lang-switch button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === S.lang);
    });
    updateSheetUI();
    updateUpdatedText();
  }

  function updateUpdatedText() {
    if (!el.updatedText) return;
    if (!S.lastUpdated) { el.updatedText.textContent = '—'; return; }
    var hhmm = '--:--';
    try {
      var o = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false, hourCycle: 'h23' })
        .formatToParts(new Date(S.lastUpdated)).forEach(function (p) { o[p.type] = p.value; });
      hhmm = o.hour + ':' + o.minute;
    } catch (e) {}
    el.updatedText.textContent = t('updatedLabel') + ' ' + hhmm + ' KST · ' + t('autoRefresh');
  }

  /* ───────── 렌더: 요약 · 칩 ───────── */
  function renderSummary() {
    var c = counts();
    if (!S.hasLoaded) {
      el.cntQuake.textContent = '–';
      el.cntNature.textContent = '–';
      el.cntCrisis.textContent = '–';
    } else {
      el.cntQuake.textContent = c.quake;
      el.cntNature.textContent = c.nature;
      el.cntCrisis.textContent = c.crisis;
    }
    document.querySelectorAll('[data-cnt]').forEach(function (n) {
      n.textContent = S.hasLoaded ? c[n.getAttribute('data-cnt')] : '0';
    });
    document.querySelectorAll('.chip').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-filter') === S.filter);
    });
    document.querySelectorAll('.stat').forEach(function (b) {
      var f = b.getAttribute('data-filter');
      var on = f === S.filter || (f === 'fire' && S.filter === 'storm');
      b.classList.toggle('is-active', on && S.hasLoaded);
    });
  }

  /* ───────── 렌더: 지도 마커 ───────── */
  function markerSpec(item) {
    if (item.cat === 'quake') {
      var mag = item.mag == null ? 4.5 : item.mag;
      var strong = mag >= 5;
      var size = strong ? clamp(15 + (mag - 5) * 4.8, 19, 42) : clamp(10 + (mag - 2.5) * 2.8, 10, 21);
      return { cls: strong ? 'mk-quake-strong' : 'mk-quake-light', size: Math.round(size), glyph: '' };
    }
    if (item.cat === 'fire') return { cls: 'mk-fire', size: 20, glyph: '🔥' };
    if (item.cat === 'storm') return { cls: 'mk-storm', size: 20, glyph: '🌀' };
    return { cls: 'mk-crisis', size: 18, glyph: '<b>!</b>' };
  }

  function renderMarkers() {
    if (!markersLayer) return;
    markersLayer.clearLayers();
    S.markers = {};
    visibleItems().forEach(function (item) {
      if (!isFinite(item.lat) || !isFinite(item.lng)) return;
      var sp = markerSpec(item);
      var html = '<div class="mk ' + sp.cls + '" style="--s:' + sp.size + 'px">' +
        '<span class="mk-ring"></span><span class="mk-ring mk-ring2"></span>' +
        '<span class="mk-core">' + sp.glyph + '</span></div>';
      var icon = L.divIcon({ className: 'wn-marker', html: html, iconSize: [sp.size, sp.size], iconAnchor: [sp.size / 2, sp.size / 2] });
      var title = item.cat === 'quake' ? ('M' + (item.mag != null ? item.mag.toFixed(1) : '–') + ' · ' + placeName(item)) : (item.cat === 'crisis' ? item.name : eventTitle(item));
      var m = L.marker([item.lat, item.lng], {
        icon: icon, keyboard: false, title: title,
        zIndexOffset: item.cat === 'crisis' ? 200 : (item.cat === 'quake' && item.mag >= 5 ? 500 : 0)
      });
      m.on('click', function () { openDetail(item.uid); });
      m.addTo(markersLayer);
      S.markers[item.uid] = m;
    });
    if (S.selectedUid && S.markers[S.selectedUid]) {
      var node = S.markers[S.selectedUid].getElement();
      if (node) node.classList.add('active');
    }
  }

  /* ───────── 렌더: 피드 목록 ───────── */
  function feedNoteHTML() {
    return '<div class="sheet-note">' + esc(t('periodNote')) + '<br>' + esc(t('sheetRefNote')) + '</div>';
  }

  function feedItemHTML(item) {
    var cls, ico, title, sub, side;
    if (item.cat === 'quake') {
      cls = item.mag >= 5 ? 'cat-quake-strong' : 'cat-quake-light';
      ico = '<span class="fi-dot" aria-hidden="true"></span>';
      title = esc(placeName(item));
      var parts = [t('dQuake')];
      if (item.mag != null) parts.push(t('dMag') + ' ' + item.mag.toFixed(1));
      if (isFinite(item.depth)) parts.push(t('dDepth') + ' ' + Math.round(item.depth) + ' ' + t('dDepthUnit'));
      sub = parts.map(esc).join(' · ');
      side = '<span class="fi-mag">M' + (item.mag != null ? item.mag.toFixed(1) : '–') + '</span>' +
        '<time class="fi-time" data-ts="' + item.time + '">' + esc(relTime(item.time)) + '</time>';
    } else if (item.cat === 'fire' || item.cat === 'storm') {
      cls = 'cat-' + item.cat;
      ico = '<span class="fi-emoji" aria-hidden="true">' + (item.cat === 'fire' ? '🔥' : '🌀') + '</span>';
      title = esc(eventTitle(item));
      var bits = [catLabel(item), t('dOngoing')];
      var mg = fmtMagnitude(item);
      if (mg) bits.push(mg);
      sub = bits.map(esc).join(' · ');
      side = '<time class="fi-time" data-ts="' + item.time + '">' + esc(relTime(item.time)) + '</time>';
    } else {
      cls = 'cat-crisis';
      ico = '<span class="fi-bang" aria-hidden="true">!</span>';
      title = esc(item.name);
      sub = '<span class="tag-ref">' + esc(t('dRefBadge')) + '</span> ' + esc(t('sinceFmt').replace('{y}', item.since));
      side = '<span class="fi-time">' + esc(t('refShort')) + '</span>';
    }
    return '<button type="button" class="feed-item ' + cls + '" data-uid="' + esc(item.uid) + '" data-cat="' + item.cat + '">' +
      '<span class="fi-ico" aria-hidden="true">' + ico + '</span>' +
      '<span class="fi-main"><span class="fi-title">' + title + '</span><br><span class="fi-sub">' + sub + '</span></span>' +
      '<span class="fi-side">' + side + '</span>' +
      '</button>';
  }

  function renderFeed() {
    var items = visibleItems();
    el.feedCount.textContent = items.length;
    if (!items.length) {
      el.feedList.innerHTML = '<div class="sheet-empty">' + esc(t('sheetEmpty')) + '</div>' + feedNoteHTML();
      return;
    }
    var html = '';
    items.forEach(function (it) { html += feedItemHTML(it); });
    el.feedList.innerHTML = html + feedNoteHTML();
  }

  function renderNews() {
    el.newsCount.textContent = S.news.length;
    var fb = '';
    if (S.newsFallback) {
      fb = '<div class="news-fallback"><b>' + esc(t('fallbackBadge')) + '</b>' +
        (t('fallbackNote') ? ' · ' + esc(t('fallbackNote')) : '') + '</div>';
    }
    if (!S.news.length) {
      el.newsList.innerHTML = '<div class="sheet-empty">' + esc(t('sheetEmptyNews')) + '</div>' +
        '<div class="sheet-note">' + esc(t('sheetNewsNote')) + '</div>';
      return;
    }
    var html = fb;
    S.news.forEach(function (n) {
      var badge = n.source || 'DW';
      var via = n.via && n.via !== n.source ? n.via : (n.host || '');
      html += '<a class="news-item" href="' + esc(n.link) + '" target="_blank" rel="noopener">' +
        '<div class="ni-title">' + esc(n.title) + '</div>' +
        (n.desc ? '<div class="ni-desc">' + esc(n.desc) + '</div>' : '') +
        '<div class="ni-meta"><span class="badge-src">' + esc(badge) + '</span>' +
        (via ? '<span>' + esc(via) + '</span>' : '') +
        '<time data-ts="' + n.time + '">' + esc(relTime(n.time)) + '</time></div></a>';
    });
    el.newsList.innerHTML = html + '<div class="sheet-note">' + esc(t('sheetNewsNote')) + '</div>';
  }

  function updateRelTimes() {
    document.querySelectorAll('[data-ts]').forEach(function (n) {
      var ts = Number(n.getAttribute('data-ts'));
      if (isFinite(ts)) n.textContent = relTime(ts);
    });
  }

  /* ───────── 상세 카드 ───────── */
  function magGuideHTML(mag) {
    var L = I18N[S.lang] || I18N.ko;
    var idx = mag < 4 ? 0 : mag < 5 ? 1 : mag < 6 ? 2 : mag < 7 ? 3 : 4;
    var bases = [2.5, 4.0, 5.0, 6.0, 7.0];
    var widths = [16, 34, 52, 74, 96];
    var rows = '';
    L.magLevels.forEach(function (lv, i) {
      var active = i === idx;
      rows += '<div class="mg-row' + (active ? ' active' : '') + '">' +
        '<span class="mg-range">' + esc(lv[0]) + (active ? '<em class="mg-this">' + esc(L.dMagThis) + '</em>' : '') + '</span>' +
        '<span class="mg-track"><i style="width:' + widths[i] + '%"></i></span>' +
        '<span class="mg-desc">' + esc(lv[1]) + '</span>' +
        '</div>';
    });
    var ratio = Math.max(1, Math.pow(31.6227766, mag - bases[idx]));
    var xTxt = ratio >= 100 ? Math.round(ratio).toLocaleString('en-US') :
      (ratio >= 10 ? String(Math.round(ratio)) : ratio.toFixed(1));
    var ratioLine = L.dMagRatio.replace('{base}', 'M' + bases[idx].toFixed(1)).replace('{x}', xTxt);
    return '<div class="mag-guide">' +
      '<div class="mg-head"><b>' + esc(L.dMagGuideTitle) + '</b><span>+1 M = ×31.6</span></div>' +
      '<div class="mg-rows">' + rows + '</div>' +
      '<p class="mg-note">' + esc(L.dMagGuideNote) + '</p>' +
      '<p class="mg-ratio">' + esc(ratioLine) + '</p>' +
      '</div>';
  }

  function rowHTML(k, v) {
    return '<div class="d-row"><span class="k">' + esc(k) + '</span><span class="v">' + v + '</span></div>';
  }

  function timeRowsHTML(item, timeLabel) {
    var html = '';
    if (item.time) {
      html += rowHTML(timeLabel,
        '<b><time data-ts="' + item.time + '">' + esc(relTime(item.time)) + '</time></b> · ' +
        esc(fmtTZ(item.time, 'Asia/Seoul')) + ' KST');
      html += rowHTML(t('dLocal'), esc(approxLocal(item.time, item.lng)));
      html += rowHTML(t('dUtc'), esc(utcStr(item.time)) + ' UTC');
    }
    return html;
  }

  function linkHTML(cls, href, label, host) {
    if (!href) return '';
    return '<a class="' + cls + '" href="' + esc(href) + '" target="_blank" rel="noopener">' +
      '<span>' + esc(label) + '</span><span class="arr" aria-hidden="true">↗</span>' +
      (host ? '<span class="host">' + esc(host) + '</span>' : '') + '</a>';
  }

  function detailHTML(item) {
    var L = I18N[S.lang] || I18N.ko;
    var cvar = catVar(item);
    var cat = catLabel(item);
    var src = sourceBadge(item);
    var stats = '', rows = '', extra = '', actions = '', note = '', orig = '';
    var title = item.cat === 'quake' ? placeName(item) : (item.cat === 'crisis' ? item.name : eventTitle(item));
    if (item.cat === 'quake' && S.lang !== 'en' && title !== item.name) {
      orig = '<p class="d-orig"><b>' + esc(L.dOrigLabel) + '</b> ' + esc(item.name) + '</p>';
    } else if ((item.cat === 'fire' || item.cat === 'storm') && S.lang !== 'en' && title !== item.title) {
      orig = '<p class="d-orig"><b>' + esc(L.dOrigLabel) + '</b> ' + esc(item.title) + '</p>';
    }

    if (item.cat === 'quake') {
      var magTxt = item.mag != null ? 'M ' + item.mag.toFixed(1) : 'M –';
      stats += '<div class="d-stat quake-mag"><span class="k">' + esc(L.dMag) + '</span><span class="v">' + esc(magTxt) + '</span></div>';
      stats += '<div class="d-stat"><span class="k">' + esc(L.dDepth) + '</span><span class="v">' +
        esc(isFinite(item.depth) ? Math.round(item.depth) + ' ' + L.dDepthUnit : '–') + '</span></div>';
      rows += rowHTML(L.dLocation, esc(placeName(item)) + '<span class="sub">' +
        esc(Number(item.lat).toFixed(3)) + ', ' + esc(Number(item.lng).toFixed(3)) + '</span>');
      rows += timeRowsHTML(item, L.dTime);
      if (item.mag != null) extra += magGuideHTML(item.mag);
      actions += linkHTML('primary', item.url, L.dOfficial, hostOf(item.url));
      note = L.dQuakeNote + (item.magType ? ' · ' + item.magType : '');
    } else if (item.cat === 'crisis') {
      stats += '<div class="d-stat crisis-stat"><span class="k">' + esc(L.dSource) + '</span><span class="v">' + esc(L.dRefBadge) + '</span></div>';
      stats += '<div class="d-stat"><span class="k">' + esc(L.dRefAsOf) + '</span><span class="v">' + esc(D.refAsOf) + '</span></div>';
      rows += rowHTML(L.dRefSince, esc(L.sinceFmt.replace('{y}', item.since)));
      rows += rowHTML(L.dCoords, esc(Number(item.lat).toFixed(2)) + ', ' + esc(Number(item.lng).toFixed(2)) + '<span class="sub">ReliefWeb · ' + esc(hostOf(item.relUrl)) + '</span>');
      actions += linkHTML('crisis-link', item.relUrl, L.dRelief, hostOf(item.relUrl));
      actions += linkHTML('', item.wiki, L.dWiki, hostOf(item.wiki));
      actions += linkHTML('', D.refListUrl, L.dRefList, hostOf(D.refListUrl));
      extra += '<div class="ref-box"><b>' + esc(L.dRefBadge) + ' · ' + esc(D.refAsOf) + '</b>' + esc(L.dRefNote) +
        (item.note ? '<br><br>' + esc(item.note) : '') + '</div>';
      note = L.dRefNote2;
    } else {
      if (item.magValue != null) {
        stats += '<div class="d-stat"><span class="k">' + esc(L.dMag) + '</span><span class="v">' + esc(fmtMagnitude(item)) + '</span></div>';
      } else {
        stats += '<div class="d-stat"><span class="k">' + esc(L.dSource) + '</span><span class="v">' + esc(L.dOngoing) + '</span></div>';
      }
      stats += '<div class="d-stat"><span class="k">' + esc(L.dEventTime) + '</span><span class="v"><time data-ts="' + item.time + '">' + esc(relTime(item.time)) + '</time></span></div>';
      rows += rowHTML(L.dLocation, esc(eventTitle(item)) + '<span class="sub">' +
        esc(Number(item.lat).toFixed(3)) + ', ' + esc(Number(item.lng).toFixed(3)) + '</span>');
      rows += timeRowsHTML(item, L.dEventTime);
      actions += linkHTML('primary', item.url, L.dOfficial, hostOf(item.url));
      if (item.altUrl && item.altUrl !== item.url) {
        actions += linkHTML('', item.altUrl, L.dEonet, hostOf(item.altUrl));
      }
      note = L.dEonetNote + ' · ' + cat;
    }

    return '<div class="detail-grip"><i></i></div>' +
      '<div class="detail-scroll">' +
        '<div class="d-top">' +
          '<span class="pill pill-cat" style="--c:var(' + cvar + ')">' + esc(cat) + '</span>' +
          '<span class="pill pill-src">' + esc(src) + '</span>' +
          (item.ref ? '<span class="pill pill-ref">' + esc(L.dRefBadge) + '</span>'
                    : '<span class="pill pill-live">' + esc(L.dLiveBadge) + '</span>') +
          '<button type="button" class="d-close" data-close aria-label="' + esc(L.dClose) + '">✕</button>' +
        '</div>' +
        '<h2>' + esc(title) + '</h2>' +
        '<p class="d-subline">' + esc(item.cat === 'quake'
          ? ('USGS · ' + (item.id || ''))
          : (item.cat === 'crisis' ? ('ReliefWeb · ' + t('dRefBadge')) : ('NASA EONET · ' + (item.id || '')))) + '</p>' +
        '<div class="d-stats">' + stats + '</div>' +
        (extra.indexOf('ref-box') === 0 ? extra : '') +
        '<div class="d-info">' + rows + '</div>' +
        (extra.indexOf('ref-box') === 0 ? '' : extra) +
        '<div class="d-actions">' + actions + '</div>' +
        orig +
        '<p class="d-note">' + esc(note) + '</p>' +
      '</div>';
  }

  function highlightMarker(uid) {
    Object.keys(S.markers).forEach(function (k) {
      var m = S.markers[k];
      var node = m && m.getElement ? m.getElement() : null;
      if (node) node.classList.toggle('active', k === uid);
    });
  }

  function openDetail(uid) {
    var item = findItem(uid);
    if (!item) return;
    S.selectedUid = uid;
    el.detail.innerHTML = detailHTML(item);
    el.detail.hidden = false;
    el.backdrop.hidden = false;
    requestAnimationFrame(function () {
      el.detail.classList.add('open');
      el.backdrop.classList.add('open');
    });
    highlightMarker(uid);
    if (map && isFinite(item.lat) && isFinite(item.lng)) {
      var z = Math.max(map.getZoom(), 4);
      var pt = map.project(L.latLng(item.lat, item.lng), z);
      var offsetY = Math.round(map.getSize().y * 0.2);
      var center = map.unproject(pt.add([0, offsetY]), z);
      map.flyTo(center, z, { duration: 0.65 });
    }
  }

  function closeDetail() {
    S.selectedUid = null;
    el.detail.classList.remove('open');
    el.backdrop.classList.remove('open');
    highlightMarker(null);
    setTimeout(function () {
      if (!S.selectedUid) {
        el.detail.hidden = true;
        el.backdrop.hidden = true;
        el.detail.innerHTML = '';
      }
    }, 300);
  }

  /* ───────── 시트 ───────── */
  function setSheetOpen(open) {
    S.sheetOpen = !!open;
    updateSheetUI();
  }
  function updateSheetUI() {
    if (!el.sheet) return;
    var open = !!S.sheetOpen;
    el.sheet.classList.toggle('open', open);
    if (el.sheetChevron) el.sheetChevron.textContent = open ? '▼' : '▲';
    var lbl = open ? t('sheetCollapse') : t('sheetExpand');
    if (el.sheetToggle) el.sheetToggle.setAttribute('aria-label', lbl);
    if (el.sheetHandle) el.sheetHandle.setAttribute('aria-label', lbl);
  }
  function setTab(tab, openSheet) {
    S.tab = tab;
    document.querySelectorAll('.sheet-tab').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    el.feedList.hidden = tab !== 'feed';
    el.newsList.hidden = tab !== 'news';
    if (openSheet && !S.sheetOpen) setSheetOpen(true);
  }

  function sheetPeek() {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sheet-peek'));
    return isFinite(v) ? v : 152;
  }
  function initSheetDrag() {
    var handle = el.sheetHandle;
    var drag = null;
    handle.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      var h = el.sheet.offsetHeight;
      var max = Math.max(0, h - sheetPeek());
      drag = {
        id: ev.pointerId, startY: ev.clientY,
        base: S.sheetOpen ? 0 : max, max: max, moved: false
      };
      try { handle.setPointerCapture(ev.pointerId); } catch (e) {}
      el.sheet.classList.add('dragging');
    });
    handle.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var dy = ev.clientY - drag.startY;
      if (Math.abs(dy) > 4) drag.moved = true;
      var ty = clamp(drag.base + dy, 0, drag.max);
      el.sheet.style.transform = 'translate(-50%, ' + ty + 'px)';
    });
    function finish(ev, cancel) {
      if (!drag || (ev && ev.pointerId !== drag.id && ev.type !== 'pointercancel')) return;
      var d = drag;
      drag = null;
      el.sheet.classList.remove('dragging');
      el.sheet.style.transform = '';
      if (cancel) return;
      if (!d.moved) { setSheetOpen(!S.sheetOpen); return; }
      var dy = ev.clientY - d.startY;
      var ty = clamp(d.base + dy, 0, d.max);
      setSheetOpen(ty < d.max * 0.5);
    }
    handle.addEventListener('pointerup', function (ev) { finish(ev, false); });
    handle.addEventListener('pointercancel', function (ev) { finish(ev, true); });
    handle.addEventListener('click', function (ev) {
      if (ev.detail === 0) setSheetOpen(!S.sheetOpen);
    });
  }

  /* ───────── 렌더 전체 ───────── */
  function renderAll() {
    applyStatic();
    renderSummary();
    renderMarkers();
    renderFeed();
    renderNews();
    if (S.selectedUid && !el.detail.hidden) {
      var it = findItem(S.selectedUid);
      if (it) el.detail.innerHTML = detailHTML(it);
      else closeDetail();
    }
  }

  function setLoadingUI(loading) {
    if (el.mapLoading) el.mapLoading.hidden = !(loading && !S.hasLoaded);
    if (el.refreshBtn) el.refreshBtn.classList.toggle('spin', !!loading);
    if (loading && !S.hasLoaded) {
      var L = I18N[S.lang] || I18N.ko;
      el.updatedText.textContent = L.loading;
    }
  }

  function showErrors() {
    var errs = [];
    if (S.load.usgsDay === 'err') errs.push('USGS(24h)');
    if (S.load.usgsWeek === 'err') errs.push('USGS(7d)');
    if (S.load.eonet === 'err') errs.push('NASA EONET');
    if (S.load.news === 'err') errs.push(S.lang === 'ko' ? '뉴스' : (S.lang === 'ja' ? 'ニュース' : 'News'));
    if (!errs.length) { el.mapMsg.hidden = true; return; }
    var all = errs.length === 4;
    el.mapMsgText.textContent = (all ? t('errorAll') : t('errorPartial')) + (all ? '' : ' — ' + errs.join(', '));
    el.mapMsg.hidden = false;
  }

  /* ───────── 데이터 불러오기 ───────── */
  function fetchWithTimeout(url, kind, ms) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, ms || 16000);
    return fetch(url, { cache: 'no-store', signal: ctl.signal }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return kind === 'text' ? r.text() : r.json();
    }).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }

  function refresh(manual) {
    if (S.loading) return Promise.resolve();
    S.loading = true;
    setLoadingUI(true);
    el.mapMsg.hidden = true;

    var jobs = [
      fetchWithTimeout(D.usgsDay, 'json').then(function (j) {
        var arr = parseUSGS(j);
        if (!arr.length) throw new Error('empty usgs day');
        S.feeds.day = arr; S.load.usgsDay = 'ok';
      }).catch(function (e) { S.load.usgsDay = 'err'; console.warn('[world-now] USGS day failed', e); }),

      fetchWithTimeout(D.usgsWeek, 'json').then(function (j) {
        var arr = parseUSGS(j);
        if (!arr.length) throw new Error('empty usgs week');
        S.feeds.week = arr; S.load.usgsWeek = 'ok';
      }).catch(function (e) { S.load.usgsWeek = 'err'; console.warn('[world-now] USGS week failed', e); }),

      fetchWithTimeout(D.eonet, 'json').then(function (j) {
        S.eonet = parseEONET(j); S.load.eonet = 'ok';
      }).catch(function (e) { S.load.eonet = 'err'; console.warn('[world-now] EONET failed', e); }),

      loadNews().catch(function (e) { S.load.news = 'err'; console.warn('[world-now] news failed', e); })
    ];

    return Promise.all(jobs).then(function () {
      if (!S.feeds.day) S.feeds.day = [];
      if (!S.feeds.week) S.feeds.week = [];
      if (!Array.isArray(S.eonet)) S.eonet = [];
      if (!Array.isArray(S.news)) S.news = [];
      S.loading = false;
      S.hasLoaded = true;
      if (S.load.usgsDay === 'ok' || S.load.usgsWeek === 'ok' || S.load.eonet === 'ok' || S.load.news === 'ok') {
        S.lastUpdated = Date.now();
      }
      setLoadingUI(false);
      renderAll();
      showErrors();
    });
  }

  /* ───────── 지도 ───────── */
  function initMap() {
    map = L.map('map', {
      zoomControl: false,
      attributionControl: true,
      minZoom: 1.5,
      maxZoom: 12,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      worldCopyJump: true
    });
    L.control.zoom({ position: 'topright' }).addTo(map);
    // 다크 타일: Esri World Dark Gray Canvas (키 없음 · CORS 허용 · 2026-12-21 라이브 확인)
    // ※ CartoDB Dark Matter는 현재 'API KEY REQUIRED' 플레이스홀더를 반환해 사용할 수 없음.
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      attribution: 'Tiles &copy; <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> — Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(map);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      opacity: 0.92
    }).addTo(map);
    try { map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>'); } catch (e) {}
    markersLayer = L.layerGroup().addTo(map);
    var w = window.innerWidth || 390;
    if (w < 520) map.setView([22, 50], 1.5);
    else if (w < 900) map.setView([22, 25], 2);
    else map.setView([22, 15], 2.5);
  }

  /* ───────── 이벤트 연결 ───────── */
  function setFilter(f) {
    S.filter = f;
    renderSummary();
    renderMarkers();
    renderFeed();
  }
  function setPeriod(p) {
    if (p !== 'day' && p !== 'week') return;
    S.period = p;
    document.querySelectorAll('#periodSeg button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-period') === p);
    });
    renderSummary();
    renderMarkers();
    renderFeed();
  }

  function bindUI() {
    el.filterChips.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-filter]') : null;
      if (b && b.classList.contains('chip')) setFilter(b.getAttribute('data-filter'));
    });
    document.querySelectorAll('.stat').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-filter');
        if (f === 'fire' && S.filter === 'storm') { setFilter('fire'); return; }
        setFilter(S.filter === f ? 'all' : f);
      });
    });
    document.querySelectorAll('#periodSeg button').forEach(function (b) {
      b.addEventListener('click', function () { setPeriod(b.getAttribute('data-period')); });
    });
    el.refreshBtn.addEventListener('click', function () { refresh(true); });
    el.retryBtn.addEventListener('click', function () { refresh(true); });
    el.koreaBtn.addEventListener('click', function () {
      if (map) map.flyTo([36.5, 127.8], 6, { duration: 0.9 });
    });
    document.querySelectorAll('.lang-switch button').forEach(function (b) {
      b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); });
    });
    document.querySelectorAll('.sheet-tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab'), true); });
    });
    el.sheetToggle.addEventListener('click', function () { setSheetOpen(!S.sheetOpen); });
    el.feedList.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.feed-item') : null;
      if (b) openDetail(b.getAttribute('data-uid'));
    });
    el.backdrop.addEventListener('click', closeDetail);
    el.detail.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('[data-close]')) closeDetail();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && S.selectedUid) closeDetail();
    });
    window.addEventListener('resize', function () { if (map) map.invalidateSize(); });
    initSheetDrag();
  }

  function initRefs() {
    el = {
      cntQuake: document.getElementById('cntQuake'),
      cntNature: document.getElementById('cntNature'),
      cntCrisis: document.getElementById('cntCrisis'),
      updatedText: document.getElementById('updatedText'),
      filterChips: document.getElementById('filterChips'),
      refreshBtn: document.getElementById('refreshBtn'),
      koreaBtn: document.getElementById('koreaBtn'),
      mapLoading: document.getElementById('mapLoading'),
      mapMsg: document.getElementById('mapMsg'),
      mapMsgText: document.getElementById('mapMsgText'),
      retryBtn: document.getElementById('retryBtn'),
      sheet: document.getElementById('sheet'),
      sheetHandle: document.getElementById('sheetHandle'),
      sheetToggle: document.getElementById('sheetToggle'),
      sheetChevron: document.getElementById('sheetChevron'),
      feedList: document.getElementById('feedList'),
      newsList: document.getElementById('newsList'),
      feedCount: document.getElementById('feedCount'),
      newsCount: document.getElementById('newsCount'),
      detail: document.getElementById('detail'),
      backdrop: document.getElementById('detailBackdrop')
    };
  }

  function boot() {
    initRefs();
    S.lang = detectLang();
    initMap();
    bindUI();
    applyStatic();
    renderSummary();
    refresh(false);
    setInterval(function () { if (!S.loading) refresh(false); }, 5 * 60 * 1000);
    setInterval(updateRelTimes, 30 * 1000);
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  window.WorldNow = {
    state: S,
    debug: function () {
      return {
        lang: S.lang, period: S.period, filter: S.filter, tab: S.tab,
        loading: S.loading, loaded: S.hasLoaded, lastUpdated: S.lastUpdated,
        counts: counts(), markers: Object.keys(S.markers).length,
        news: S.news.length, newsFeed: S.newsFeedId, newsFallback: S.newsFallback, load: Object.assign({}, S.load),
        detailOpen: !!S.selectedUid,
        center: map ? [Math.round(map.getCenter().lat * 100) / 100, Math.round(map.getCenter().lng * 100) / 100] : null,
        zoom: map ? map.getZoom() : null
      };
    },
    setLang: setLang,
    setFilter: setFilter,
    setPeriod: setPeriod,
    setTab: setTab,
    refresh: function () { return refresh(true); },
    openDetail: openDetail,
    closeDetail: closeDetail,
    visibleItems: visibleItems
  };

  boot();
})();
