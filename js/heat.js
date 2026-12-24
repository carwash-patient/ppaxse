/* 화면 개선용 히트맵 기록 (2026-12-14 Claude, 대표 요청) — theme.js 가 ppaxse.com 의 대상 화면에서만 불러옴
   모으는 것 (센 숫자만, 기기 구분 번호·이름·입력 내용·화면 글자는 저장하지 않음)
   - 누른 곳: 화면 너비를 20칸, 세로를 문서 맨 위에서 60px 칸으로 나눈 칸 번호 + 누른 것의 종류(버튼·링크 이름표 = id 또는 첫 class)
             눌러도 아무 일이 없는 곳이면 'dead'(헛누름)
   - 내려본 정도: 그 화면에서 가장 많이 내려간 위치(10% 단위)
   - 휴대폰/PC 구분(너비 600px 기준), 화면 이름(home·map·events·guide)
   보내는 때: 화면을 떠날 때 한 번에 (한 화면에서 누른 곳은 최대 40개) */
(function () {
  if (window.__ppxHeat) return; window.__ppxHeat = 1;
  var C = window.PPX_CONFIG || {};
  var url = C.url || 'https://yahfvshmndejamjijato.supabase.co';
  var key = C.key || 'sb_publishable_D6EPWJ9kHKr1hR4J_CLxag_BwdRVoa_';   // config.js 와 같은 공개 키
  var path = location.pathname;
  var page = /^\/(index\.html)?$/.test(path) ? 'home' : /^\/map(\.html)?$/.test(path) ? 'map'
    : /^\/events(\.html)?$/.test(path) ? 'events' : /^\/guide\/[^/]+\/$/.test(path) ? 'guide' : null;
  if (!page || !key) return;
  if (location.hostname !== 'ppaxse.com' || (window.PPXTestOn && window.PPXTestOn())) page = 'test_' + page;   // 2026-12-15: 시험 표시 기기도 test_   // 미리보기 시험 기록은 따로 (보고서에서 뺌)
  var dev = Math.min(window.innerWidth, screen.width || 9999) < 600 ? 'm' : 'p';
  var clicks = [], maxDepth = 0, sent = false;

  function label(el) {
    var a = el.closest ? el.closest('a,button,[role=button],input,select,textarea,label,summary,[onclick]') : null;
    if (!a) return 'dead';
    var tag = a.tagName.toLowerCase();
    var name = a.id || (a.getAttribute('class') || '').split(/\s+/)[0] || '';
    name = name.replace(/[^\w-]/g, '').slice(0, 24);
    return (tag + (name ? '.' + name : '')).slice(0, 30);
  }
  document.addEventListener('pointerup', function (e) {
    if (clicks.length >= 40 || !e.isPrimary) return;
    var w = document.documentElement.clientWidth || window.innerWidth;
    var x = Math.max(0, Math.min(19, Math.floor(e.clientX / w * 20)));
    var y = Math.max(0, Math.min(399, Math.floor((e.clientY + window.scrollY) / 60)));
    clicks.push([x, y, label(e.target)]);
  }, { passive: true, capture: true });
  function depth() {
    var h = Math.max(document.documentElement.scrollHeight, 1), v = window.scrollY + window.innerHeight;
    var d = Math.min(10, Math.floor(v / h * 10));
    if (d > maxDepth) maxDepth = d;
  }
  window.addEventListener('scroll', depth, { passive: true });
  setTimeout(depth, 1500);
  function flush() {
    if (sent) return; sent = true;
    try {
      fetch(url + '/rest/v1/rpc/ppx_heat_add', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
        body: JSON.stringify({ pg: page, dv: dev, dp: maxDepth, cl: clicks })
      }).catch(function () {});
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
})();
