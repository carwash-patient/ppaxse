/* 빡세 다크모드 켜기·끄기 (2026-12-10 Claude). <head> 맨 앞에서 불러 깜빡임 없이 정함
   - 기본: 휴대폰(브라우저) 설정을 따라감
   - 이 기기에서 고른 값: localStorage ppxTheme = 'light' | 'dark' (없으면 자동)
   - 미리보기: 주소 끝에 ?theme=dark 또는 ?theme=light  */
(function () {
  var d = document.documentElement, mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function pick() {
    var q = /[?&]theme=(dark|light)/.exec(location.search), s = null;
    try { s = localStorage.getItem('ppxTheme'); } catch (e) {}
    var t = (q && !window.__ppxPicked) ? q[1] : (s === 'dark' || s === 'light') ? s : (mq && mq.matches ? 'dark' : 'light');
    d.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name=theme-color]');
    if (m) { if (!m.dataset.light) m.dataset.light = m.content; m.content = t === 'dark' ? '#101716' : m.dataset.light; }
  }
  pick();
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { pick(); var b = document.getElementById('ppxThemeBtn'); if (b) paint(b); });
  document.addEventListener('DOMContentLoaded', function () {
    pick(); addBtn();
    /* 회원 정보를 불러올 수 있는 화면이면 내 차 그림을 새로 받아 둠 (이벤트 화면처럼 따로 안 부르는 곳도) */
    if (loggedIn()) setTimeout(function () { try { if (window.PPX && PPX.ready && PPX.me) PPX.me().catch(function () {}); } catch (e) {} }, 300);
  });

  /* 위 줄 '내 정보' 왼쪽에 밝게/어둡게 버튼 (12/10 대표: 휴대폰 설정과 상관없이 고르기).
     누르면 이 기기에 기억하고, 그다음부터는 휴대폰 설정보다 이 값이 먼저 */
  var MOON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  var SUN = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
  function paint(b) {
    var dark = d.getAttribute('data-theme') === 'dark';
    b.innerHTML = (dark ? SUN : MOON) + (b.dataset.icon ? '' : '<span>' + (dark ? '밝게' : '어둡게') + '</span>');
    b.setAttribute('aria-label', dark ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기');
  }
  /* 로그인 안 한 사람: '내 정보' 대신 '로그인' (12/10 대표). 로그인 기록은 이 기기 저장소의 Supabase 열쇠 유무로만 봄 */
  function loggedIn() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!/^sb-.+-auth-token$/.test(k)) continue;
        var v = JSON.parse(localStorage.getItem(k) || 'null'), u = v && (v.user || (v.currentSession && v.currentSession.user));
        if (v && v.refresh_token && u && !u.is_anonymous && !(u.app_metadata && u.app_metadata.provider === 'anonymous')) return true;   // 가입 없이 제보한 익명은 '로그인 안 함'
      }
    } catch (e) {}
    return false;
  }
  /* 로그인 안 한 사람: '로그인' (로그인 화면으로). 로그인한 사람: 내 차 그림 + '내 정보' (12/10 대표) */
  function meLabel(me) {
    if (!me.dataset.href) me.dataset.href = me.getAttribute('href') || '';
    if (!me.dataset.icon0) { var ic = me.querySelector('svg'); me.dataset.icon0 = ic ? ic.outerHTML : ''; }
    var inn = loggedIn(), sp = me.querySelector('span'), av = null;
    try { av = inn && localStorage.getItem('ppxAvatarSvg'); } catch (e) {}
    var old = me.querySelector('svg'); if (old) old.remove();
    var box = document.createElement('span');
    box.innerHTML = av ? av : me.dataset.icon0;
    var svg = box.firstElementChild;
    if (svg) {
      if (av) { svg.setAttribute('class', 'ic ppx-av'); svg.setAttribute('width', '24'); svg.setAttribute('height', '24'); }
      me.insertBefore(svg, me.firstChild);
    }
    if (sp) sp.textContent = inn ? '내 정보' : '로그인';
    me.setAttribute('aria-label', inn ? '내 정보' : '로그인');
    if (me.dataset.href) me.setAttribute('href', inn ? me.dataset.href : me.dataset.href.replace('mypage.html', 'login.html'));
  }
  window.addEventListener('ppx-avatar', function () {
    var me = document.querySelector('.topbar .me-btn:not(.ppx-theme-btn), .top .me-btn:not(.ppx-theme-btn), header.bar .me:not(.ppx-theme-btn)');
    if (me) meLabel(me);
  });
  function addBtn() {
    var me = document.querySelector('.topbar .me-btn:not(.ppx-theme-btn), .top .me-btn:not(.ppx-theme-btn), header.bar .me:not(.ppx-theme-btn), .topbar .my-btn');
    if (me) meLabel(me);
    if (!me || document.getElementById('ppxThemeBtn')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'ppxThemeBtn';
    b.className = me.className + ' ppx-theme-btn';
    if (me.classList.contains('my-btn')) b.dataset.icon = '1';
    var st = document.createElement('style');
    st.textContent = '.ppx-theme-btn{margin-left:auto!important;min-width:30px;background:none;border:0;padding:0;cursor:pointer;font-family:inherit}'
      + '.ppx-theme-btn+*{margin-left:0!important}'
      + '.ppx-theme-btn[data-icon]{margin-right:0;background:#EBE9E3;border:1px solid transparent}'
      + 'html[data-theme=dark] .ppx-theme-btn[data-icon]{background:#1E2724}';
    document.head.appendChild(st);
    me.parentNode.insertBefore(b, me);
    /* 두 버튼 사이 간격은 모든 화면 16px (2026-12-23, 숨긴 화면에서는 0) */
    var g = parseFloat(getComputedStyle(me.parentNode).columnGap) || 0;
    /* 2026-12-18: 위 줄 '내 정보' 버튼을 숨긴 화면(css/bars.css)에서는 밝게/어둡게 버튼이 맨 오른쪽이라 간격 없음 */
    b.style.setProperty('margin-right', getComputedStyle(me).display === 'none' ? '0px' : Math.max(0, 16 - g) + 'px', 'important');
    paint(b);
    b.addEventListener('click', function () {
      window.__ppxPicked = 1; PPXTheme.set(d.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }
  window.PPXTheme = { set: function (v) { try { v ? localStorage.setItem('ppxTheme', v) : localStorage.removeItem('ppxTheme'); } catch (e) {} pick(); var b = document.getElementById('ppxThemeBtn'); if (b) paint(b); } };
})();

/* 화면 개선용 히트맵 (2026-12-14): ppaxse.com 의 홈·지도·이벤트·가이드 글에서만 js/heat.js 를 불러옴. 로봇·자동 프로그램은 제외
   미리보기에서 시험할 때: 주소 끝에 ?heat=test (기록은 보내지만 시험 표시로 남음) */
(function () {
  try {
    var test = /[?&]heat=test/.test(location.search);
    if ((location.hostname !== 'ppaxse.com' && !test) || navigator.webdriver
        || /bot|crawl|spider|slurp|yeti|daumoa|bingpreview|headless|lighthouse/i.test(navigator.userAgent || '')) return;
    if (!/^\/(index\.html|map(\.html)?|events(\.html)?|guide\/[^/]+\/)?$/.test(location.pathname)) return;
    window.addEventListener('load', function () {
      var s = document.createElement('script'); s.async = true;
      var me = document.querySelector('script[src*="js/theme.js"]');
      s.src = (me ? me.src.replace(/js\/theme\.js.*$/, '') : '/') + 'js/heat.js?v=20261225s';
      document.head.appendChild(s);
    });
  } catch (e) {}
})();

/* 이용 행동 기록 (2026-12-14): js/act.js 를 한 번만 불러옴. theme.js·ppx.js·feedback.js 중 먼저 실행된 곳에서. 세는 조건은 act.js 안에
   2026-12-15 보완: ① 시험 표시를 기기에 유지(PPXTestOn, 방문·지도·첫 유입·체험단·협찬사·히트맵 기록도 이 값을 봄)
   ② act.js 가 오기 전에 부른 PPXAct.log 는 줄에 모았다가 act.js 가 오면 보냄(화면을 열자마자 남기는 기록이 버려지던 문제, 예: 응모 1단계) */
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
(function () { try {
  // 예전 act.js(캐시)가 이미 불렸으면 임시 줄을 만들지 않음 — 예전 act.js 는 PPXAct 가 있으면 멈추므로 (캐시 섞임 대비, 2026-12-15)
  if (!window.PPXAct && !document.querySelector('script[src*="js/act.js"]:not([src*="v=20261215t"])')) { window.__ppxActQ = []; window.PPXAct = { pending: 1, log: function (ev, t) { var q = window.__ppxActQ; if (q && q.length < 50) q.push([ev, t]); } }; }
  if (window.__ppxActLoad || document.querySelector('script[src*="js/act.js"]')) return; window.__ppxActLoad = 1;
  var s = document.createElement('script'); s.async = true; s.src = '/js/act.js?v=20261225s'; (document.head || document.documentElement).appendChild(s); } catch (e) {} })();

/* 앱 안내 띠 (2026-12-25): 가이드 글에서만 여기서 js/applink.js 를 불러옴. 홈·지도·커뮤니티·용품·체험단혜택은 페이지가 직접 부름 */
(function () { try {
  if (!/^\/guide\/[^/]+\/(index\.html)?$/.test(location.pathname) || !/iPhone|iPod|Android/.test(navigator.userAgent || '') || window.PPX_APPLINK) return;
  var s = document.createElement('script'); s.async = true; s.src = '/js/applink.js?v=20261225c'; document.head.appendChild(s); } catch (e) {} })();
