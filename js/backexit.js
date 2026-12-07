// ── 앱 나가기: 뒤로가기 빠르게 두 번 → '한 번 더 누르면 종료' (2026-12-08, 대표 요청) ──
// 동작 (Play 앱·바탕화면 아이콘으로 열었을 때만. 크롬으로 보는 방문자는 그대로)
//  1) 2초 안에 뒤로가기 2번 → 몇 페이지를 돌아다녔든 첫 화면으로 한 번에 이동 + 아래에 알림
//  2) 알림이 떠 있는 2초 안에 뒤로가기 1번 → 첫 화면에서 더 돌아갈 곳이 없어 앱이 꺼짐
//  · 홈페이지는 앱을 직접 끌 수 없음(크롬으로 감싼 앱이라). 그래서 '마지막 한 번'은 휴대폰 뒤로가기가 함
//  · 뒤로 간 횟수는 크롬의 Navigation API(지금 몇 번째 화면인지)로 셈. 없는 브라우저면 아무것도 안 함
//  · 시험: 주소 끝에 ?bx=1 → 이 창(탭)에서는 브라우저에서도 동작
(function () {
  try {
    if (!('navigation' in window) || !navigation.currentEntry) return;
    const ss = window.sessionStorage;
    if (/^android-app:\/\//.test(document.referrer || '')) ss.setItem('ppxTwa', '1');
    if (/[?&]bx=1(&|$)/.test(location.search)) ss.setItem('ppxBxTest', '1');
    const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
    const app = standalone || ss.getItem('ppxTwa') === '1' || ss.getItem('ppxApp') === '1' || ss.getItem('ppxBxTest') === '1';
    if (!app) return;

    const K = 'ppxBx', WIN = 2000;   // 2초
    const read = () => { try { return JSON.parse(ss.getItem(K) || '{}'); } catch (e) { return {}; } };
    const write = o => { try { ss.setItem(K, JSON.stringify(o)); } catch (e) {} };
    const idx = () => navigation.currentEntry ? navigation.currentEntry.index : -1;

    function toast() {
      let el = document.getElementById('ppxBxToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'ppxBxToast';
        el.setAttribute('role', 'status');
        el.style.cssText = 'position:fixed;left:50%;bottom:calc(92px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:99999;'
          + 'max-width:calc(100% - 40px);padding:11px 18px;border-radius:999px;background:rgba(38,43,51,.92);color:#fff;'
          + 'font:700 14px/1.4 Pretendard,system-ui,sans-serif;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.18);transition:opacity .25s';
        el.textContent = '뒤로 버튼을 한 번 더 누르면 빡세가 종료돼요';
        document.body.appendChild(el);
      }
      el.style.opacity = '1';
      clearTimeout(toast.t);
      toast.t = setTimeout(() => { el.style.opacity = '0'; }, WIN);
    }

    // 화면에 도착할 때마다(새로 열기·뒤로가기로 돌아오기 모두) 뒤로 몇 칸 왔는지 셈
    function arrive() {
      const s = read(), now = Date.now(), cur = idx();
      if (s.arm && now < s.arm) {             // 첫 화면으로 한 번에 이동한 직후 → 알림만
        if (cur === 0) toast();
        write({ last: cur, backs: [] });
        return;
      }
      let backs = (s.backs || []).filter(t => now - t < WIN);
      if (typeof s.last === 'number' && cur >= 0 && cur < s.last) {
        for (let i = 0; i < Math.min(s.last - cur, 3); i++) backs.push(now);   // 빠르게 눌러 두 칸을 한 번에 왔으면 2번으로 셈
      } else {
        backs = [];                           // 앞으로 이동(링크 누름)이면 처음부터
      }
      if (backs.length >= 2) {
        if (cur > 0) {                        // 첫 화면으로 한 번에 → 거기서 알림
          write({ arm: now + WIN, last: cur, backs: [] });
          history.go(-cur);
        } else {
          write({ last: cur, backs: [] });
          toast();
        }
        return;
      }
      write({ last: cur, backs });
    }
    window.addEventListener('pageshow', arrive);
    // 같은 화면 안의 이동(세차용품·이벤트 탭처럼 주소 # 만 바뀌는 것)도 셈
    navigation.addEventListener('currententrychange', e => {
      if (e.navigationType === 'traverse') arrive();
      else { const s = read(); write({ arm: s.arm, last: idx(), backs: [] }); }
    });
  } catch (e) { /* 실패해도 화면에는 영향 없음 */ }
})();
