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
  document.addEventListener('DOMContentLoaded', function () { pick(); addBtn(); });

  /* 위 줄 '내 정보' 왼쪽에 밝게/어둡게 버튼 (12/10 대표: 휴대폰 설정과 상관없이 고르기).
     누르면 이 기기에 기억하고, 그다음부터는 휴대폰 설정보다 이 값이 먼저 */
  var MOON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  var SUN = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
  function paint(b) {
    var dark = d.getAttribute('data-theme') === 'dark';
    b.innerHTML = (dark ? SUN : MOON) + (b.dataset.icon ? '' : '<span>' + (dark ? '밝게' : '어둡게') + '</span>');
    b.setAttribute('aria-label', dark ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기');
  }
  function addBtn() {
    var me = document.querySelector('.topbar .me-btn, .top .me-btn, header.bar .me, .topbar .my-btn');
    if (!me || document.getElementById('ppxThemeBtn')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'ppxThemeBtn';
    b.className = me.className + ' ppx-theme-btn';
    if (me.classList.contains('my-btn')) b.dataset.icon = '1';
    var st = document.createElement('style');
    st.textContent = '.ppx-theme-btn{margin-left:auto!important;margin-right:14px;background:none;border:0;padding:0;cursor:pointer;font-family:inherit}'
      + '.ppx-theme-btn+*{margin-left:0!important}'
      + '.ppx-theme-btn[data-icon]{margin-right:0;background:#EBE9E3;border:1px solid transparent}'
      + 'html[data-theme=dark] .ppx-theme-btn[data-icon]{background:#1E2724}';
    document.head.appendChild(st);
    me.parentNode.insertBefore(b, me);
    paint(b);
    b.addEventListener('click', function () {
      window.__ppxPicked = 1; PPXTheme.set(d.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }
  window.PPXTheme = { set: function (v) { try { v ? localStorage.setItem('ppxTheme', v) : localStorage.removeItem('ppxTheme'); } catch (e) {} pick(); var b = document.getElementById('ppxThemeBtn'); if (b) paint(b); } };
})();
