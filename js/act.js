// 이용 행동 기록 (2026-12-14, 대표 요청: 이용자가 무엇을 눌렀는지 모두 알기)
//  · 모든 화면의 버튼·링크·탭·필터 누름, 화면 안 목록 전환(#주소), 검색 결과 수(0건 포함), 전화, 바깥 사이트 이동을 셈
//  · 남기는 것: 기기 임의 번호(ppxVisitor, 방문 세기와 같음) · 화면 이름 · 행동 · 대상 이름 · 횟수
//    입력한 글자·검색어·버튼 글씨는 보내지 않음. 대상 이름은 data-track → id → data-값 → 링크 주소 → 모양 이름 순으로 만듦
//  · ppaxse.com 에서만, 로봇·자동 프로그램 제외. 시험: 주소 끝 ?act=test (화면 이름 앞에 test_, 2026-12-15부터 이 기기에서 6시간 유지 · ?act=off 로 끔)
//  · 다른 코드에서 쓰기: PPXAct.log('search', 'map:0') 처럼
(function () {
  if (window.PPXAct && !window.PPXAct.pending) return;   // pending: theme.js·ppx.js·feedback.js 가 먼저 만든 임시 줄(act.js 가 오기 전 기록)
  var Q0 = window.__ppxActQ || []; window.__ppxActQ = null;
  window.PPXTestOn = window.PPXTestOn || function () {   // 시험 표시 (2026-12-15): 주소의 act 값이 정확히 test → 이 기기에서 6시간 유지(화면을 넘어가도), off → 바로 끔
    if (window.__ppxTest !== undefined) return window.__ppxTest;
    var on = false, a = []; try { a = new URLSearchParams(location.search).getAll('act'); } catch (e) {}
    try {
      if (a.indexOf('off') >= 0) localStorage.removeItem('ppxActTest');
      else if (a.indexOf('test') >= 0) localStorage.setItem('ppxActTest', String(Date.now()));
      var t = +(localStorage.getItem('ppxActTest') || 0);
      if (t && Date.now() - t < 216e5) on = true; else if (t) localStorage.removeItem('ppxActTest');
    } catch (e) { on = a.indexOf('test') >= 0 && a.indexOf('off') < 0; }   // 저장소가 막힌 기기는 그 화면에서만
    return (window.__ppxTest = on);
  };
  var noop = { log: function () {} };
  window.PPXAct = noop;
  try {
    var test = window.PPXTestOn();   // 2026-12-15: 주소 끝 ?act=test 를 한 번 열면 6시간 유지, ?act=off 로 끔
    var ua = navigator.userAgent || '';
    if ((location.hostname !== 'ppaxse.com' && !test) || navigator.webdriver
        || /bot|crawl|spider|slurp|yeti|daumoa|bingpreview|headless|lighthouse/i.test(ua)) return;
    var path = location.pathname;
    if (/^\/admin(\.html)?$/.test(path)) return;   // 운영자 화면은 세지 않음

    var C = window.PPX_CONFIG || {};
    var URL_ = C.url || 'https://zylyncnevdxpimyqrifp.supabase.co';
    var KEY = C.key || 'sb_publishable_i5ZeUzflI5otoD9GqwQpew_2x3y_RPA';

    // 화면 이름: 홈 home, 지도 map, 가이드 글 guide:글주소, 지역 페이지 wash, 업체 제안 partner:이름 …
    function pageName() {
      var p = path.replace(/index\.html$/, '').replace(/\.html$/, '');
      var m;
      if (p === '/' || p === '') return 'home';
      if ((m = /^\/guide\/([a-z0-9-]+)\/?$/.exec(p))) return 'guide:' + m[1].slice(0, 50);
      if (/^\/guide\/?$/.test(p)) return 'guide';
      if (/^\/wash\//.test(p)) return 'wash';
      if (/^\/r\/?$/.test(p)) return 'review';
      if ((m = /^\/partner\/([a-z0-9-]+)/.exec(p))) return 'partner:' + m[1];
      if ((m = /^\/owner\/([a-z0-9-]*)/.exec(p))) return 'owner' + (m[1] ? ':' + m[1] : '');
      m = /^\/([a-z0-9-]+)\/?$/.exec(p);
      return m ? m[1] : 'other';
    }
    var PG = (test ? 'test_' : '') + pageName();
    if (!/^[a-z0-9_:-]{1,60}$/.test(PG)) PG = (test ? 'test_' : '') + 'other';

    function vid() {
      try {
        var v = localStorage.getItem('ppxVisitor');
        if (!v || !/^[0-9a-f-]{36}$/.test(v)) {
          v = crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) {
            return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); });
          localStorage.setItem('ppxVisitor', v);
        }
        return v;
      } catch (e) { return null; }
    }

    // 모아 두었다가 한꺼번에 보냄 (화면을 떠날 때, 또는 15초마다)
    var buf = {}, n = 0;
    function clean(s) {
      return String(s || '').toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9가-힣_:./#=+ -]/g, '').trim().slice(0, 60) || 'other';
    }
    function log(ev, target) {
      var k = ev + '\u0001' + clean(target);
      buf[k] = (buf[k] || 0) + 1; n++;
      try { localStorage.setItem('ppxActLast', String(Date.now())); } catch (e) {}
      if (n >= 40) flush();
    }
    function flush() {
      var keys = Object.keys(buf);
      if (!keys.length) return;
      var v = vid(); if (!v) { buf = {}; n = 0; return; }
      var items = keys.slice(0, 60).map(function (k) { var a = k.split('\u0001'); return [a[0], a[1], Math.min(buf[k], 50)]; });
      buf = {}; n = 0;
      try {
        fetch(URL_ + '/rest/v1/rpc/ppx_act_add', {
          method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
          body: JSON.stringify({ v: v, pg: PG, items: items })
        }).catch(function () {});
      } catch (e) {}
    }
    window.PPXAct = { log: log, flush: flush };

    var LAST0 = 0; try { LAST0 = +(localStorage.getItem('ppxActLast') || 0); } catch (e) {}   // 기록하기 전에 읽어 둠(방문 나누기용)
    // 기기 종류: 앱(Play) / 휴대폰 / PC — 화면을 열 때 1번
    var app = false;
    try { app = sessionStorage.getItem('ppxTwa') === '1' || sessionStorage.getItem('ppxApp') === '1' || /^android-app:\/\//.test(document.referrer || ''); } catch (e) {}
    log('env', app ? 'app' : (Math.min(screen.width || 9999, window.innerWidth || 9999) < 600 ? 'mobile' : 'pc'));

    // 방문 나누기 + 매 방문 유입 (2026-12-14 시험): 30분 동안 아무 기록이 없다가 다시 열면 새 방문으로 보고, 그 방문이 어디서 왔는지 1번 남김
    // 우선순위: utm_source(광고·캠페인 링크) > ?ref= (기존 꼬리표) > 앞 화면 사이트 > 바로 들어옴. 첫 유입(ppx_visitor_ref)은 따로 그대로 둠
    try {
      var nowT = Date.now(), lastT = LAST0;
      if (nowT - lastT > 30 * 60 * 1000) {
        var q = new URLSearchParams(location.search), us = q.get('utm_source'), rf = q.get('ref'), src;
        if (us) src = 'utm=' + [us, q.get('utm_medium') || '-', q.get('utm_campaign') || '-', q.get('utm_content') || '-'].join('/');
        else if (rf) src = 'ref=' + rf;
        else if (/^android-app:\/\//.test(document.referrer || '')) src = 'app';
        else {
          var h = ''; try { h = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
          if (!h || h === location.hostname) src = 'direct';
          else {
            var M = [['instagram', 'instagram'], ['facebook', 'facebook'], ['fb.', 'facebook'], ['threads', 'threads'], ['google', 'google'], ['naver', 'naver'],
                     ['daum', 'daum'], ['kakao', 'kakao'], ['youtube', 'youtube'], ['bing', 'bing'], ['t.co', 'x']];
            src = 'host=' + h.replace(/^www\./, '').slice(0, 40);
            for (var i = 0; i < M.length; i++) if (h.indexOf(M[i][0]) >= 0) { src = 'host=' + M[i][1]; break; }
          }
        }
        log('env', 'visit:' + src);
      }
    } catch (e) {}

    // act.js 가 오기 전에 화면이 부른 기록(임시 줄)을 이제 보냄 — 기기 종류·방문 유입 다음 (2026-12-15)
    for (var qi = 0; qi < Q0.length; qi++) log(Q0[qi][0], Q0[qi][1]);

    // 누른 것의 이름 만들기 (글씨는 쓰지 않음)
    var DATA_KEYS = ['f', 'sido', 'region', 'empty', 'tab', 'k', 'c', 'id', 'pid', 'p', 'a', 'type', 'kind', 'go', 'v', 'cta', 'sp'];
    function nameOf(el) {
      var tr = el.closest('[data-track]');
      if (tr) return tr.getAttribute('data-track');
      var tag = el.tagName.toLowerCase(), cls = '', parts = [];
      if (el.id) parts.push(tag + '#' + el.id);
      else {
        cls = (typeof el.className === 'string' ? el.className : '').split(/\s+/).filter(function (c) { return c && !/^(on|active|open|show|sel|selected|hide|hidden)$/.test(c); })[0] || '';
        parts.push(tag + (cls ? '.' + cls : ''));
      }
      for (var i = 0; i < DATA_KEYS.length; i++) {
        var dv = el.getAttribute('data-' + DATA_KEYS[i]);
        if (dv != null && dv !== '') { parts.push(DATA_KEYS[i] + '=' + dv); break; }
      }
      if (parts.length === 1) {   // onclick="openDetail(34)" 처럼 번호만 있는 경우 그 번호
        var oc = /\(\s*['"]?([a-z0-9_-]{1,30})['"]?\s*\)/i.exec(el.getAttribute('onclick') || '');
        if (oc) parts.push('id=' + oc[1]);
      }
      if (tag === 'a') {
        var h = el.getAttribute('href') || '';
        if (/^#/.test(h)) parts.push(h.slice(0, 30));
        else if (!/^(https?:|tel:|mailto:|sms:|javascript:)/i.test(h) && h) {
          try { parts.push(new URL(h, location.href).pathname.replace(/index\.html$/, '').slice(0, 40)); } catch (e) {}
        }
      }
      if ((tag === 'input') && (el.type === 'checkbox' || el.type === 'radio')) parts.push(el.checked ? 'on' : 'off');
      // 어느 구역에서 눌렀는지 (가까운 구역의 id)
      var sec = el.parentElement && el.parentElement.closest('[id]');
      if (sec && sec.id && !el.id) parts.unshift(sec.id);
      return parts.join(' ');
    }

    var CLICKABLE = 'a,button,[role=button],[role=tab],[onclick],input[type=checkbox],input[type=radio],input[type=submit],select,summary,label,[data-track],.chip,[data-f],[data-sido],[data-region],[data-p],[data-a],[data-c]';
    document.addEventListener('click', function (e) {
      try {
        var el = e.target && e.target.closest && e.target.closest(CLICKABLE);
        if (!el) return;
        var href = el.tagName === 'A' ? (el.getAttribute('href') || '') : '';
        if (/^tel:/i.test(href)) { log('tel', (el.closest('[data-track]') ? el.closest('[data-track]').getAttribute('data-track') : nameOf(el).replace(/\s?tel:.*/, ''))); return; }
        if (/^(mailto|sms):/i.test(href)) { log('click', 'contact:' + href.split(':')[0]); return; }
        if (/^https?:/i.test(href)) {
          try {
            var u = new URL(href, location.href);
            if (u.hostname !== location.hostname) { log('out', u.hostname.replace(/^www\./, '') + ' ' + clean(nameOf(el)).slice(0, 30)); return; }
          } catch (x) {}
        }
        if (el.closest('#filterBar,.filters,[data-f]')) { log('filter', nameOf(el)); return; }
        log('click', nameOf(el));
      } catch (x) {}
    }, true);

    // 바뀌는 입력칸(선택 상자)
    document.addEventListener('change', function (e) {
      try { var el = e.target; if (el && el.tagName === 'SELECT') log('filter', nameOf(el) + ' =' + clean(el.value).slice(0, 20)); } catch (x) {}
    }, true);

    // 화면 안 목록 전환(#trials, #t=아이디 …)
    function hashView() {
      var h = location.hash.replace(/^#/, '');
      if (!h) return;
      if (/token|code=|error|type=/i.test(h)) return;          // 로그인 주소의 열쇠값은 절대 보내지 않음
      log('view', /^[a-z0-9_=:.-]{1,50}$/i.test(h) ? '#' + h : '#other');
    }
    window.addEventListener('hashchange', hashView);
    hashView();

    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    setInterval(flush, 15000);
  } catch (e) { window.PPXAct = noop; }
})();
