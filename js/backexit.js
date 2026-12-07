// ── 앱 나가기: 뒤로가기 빠르게 두 번 → '빡세를 종료할까요?' (2026-12-08, 대표 요청) ──
// 동작 (Play 앱·바탕화면 아이콘으로 열었을 때만. 크롬으로 보는 방문자는 그대로)
//  1) 2초 안에 뒤로가기 2번 → 화면을 가리는 '빡세를 종료할까요?' 창
//  2) 창이 떠 있는 2초 안에 뒤로가기 1번 → 앱 종료
//  3) 2초가 지나거나 [계속 이용하기] → 창이 닫히고 원래 보던 화면 그대로
//  · 홈페이지는 앱을 직접 끌 수 없음(크롬으로 감싼 앱이라). 앱이 꺼지려면 '더 돌아갈 곳이 없는 첫 화면'에서
//    뒤로가기가 눌려야 해서, 창을 띄울 때 뒤에서 첫 화면으로 옮겨 두고 창으로 가림. 안 끄면 다시 원래 화면으로 돌아감
//  · 지도 상세창을 뒤로가기로 닫은 것은 세지 않음 (map.html 의 ppxSheetIdx)
//  · 몇 번째 화면인지는 크롬의 Navigation API 로 셈. 없는 브라우저면 아무것도 안 함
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

    // 첫 화면으로 옮기는 동안 원래 화면이 비치지 않게 바로 가림
    let cover = null;
    function dialog(ret) {
      if (!document.getElementById('ppxBxCss')) {
        const css = document.createElement('style');
        css.id = 'ppxBxCss';
        css.textContent = `#ppxBx{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;
  background:rgba(22,26,32,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font-family:Pretendard,system-ui,sans-serif;animation:ppxBxIn .15s ease}
#ppxBx .bx-card{width:100%;max-width:320px;background:#fff;border-radius:22px;padding:26px 22px 18px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.3)}
#ppxBx .bx-ic{width:56px;height:56px;border-radius:16px;margin:0 auto 12px;display:block}
#ppxBx .bx-t{font-size:20px;font-weight:900;color:#262B33;line-height:1.35}
#ppxBx .bx-s{font-size:15px;color:rgba(38,43,51,.72);margin-top:8px;line-height:1.5}
#ppxBx .bx-s b{color:#262B33}
#ppxBx .bx-bar{height:5px;border-radius:3px;background:rgba(38,43,51,.08);margin:18px 0 14px;overflow:hidden}
#ppxBx .bx-bar i{display:block;height:100%;width:100%;background:#B5C95F;transform-origin:left;animation:ppxBxBar ${WIN}ms linear forwards}
#ppxBx button{width:100%;padding:14px;border:0;border-radius:14px;background:#262B33;color:#fff;font:800 16px/1 inherit;font-family:inherit;cursor:pointer}
@keyframes ppxBxBar{to{transform:scaleX(0)}}@keyframes ppxBxIn{from{opacity:0}}`;
        document.head.appendChild(css);
      }
      if (cover) cover.remove();
      cover = document.createElement('div');
      cover.id = 'ppxBx';
      cover.setAttribute('role', 'alertdialog');
      cover.setAttribute('aria-label', '빡세를 종료할까요?');
      const icon = (document.querySelector('link[rel="apple-touch-icon"],link[rel="icon"][sizes="192x192"]') || {}).href || '/icons/icon-192.png';
      cover.innerHTML = `<div class="bx-card"><img class="bx-ic" src="${icon}" alt="" width="56" height="56">
        <div class="bx-t">빡세를 종료할까요?</div>
        <div class="bx-s">뒤로 버튼을 <b>한 번 더</b> 누르면 종료돼요</div>
        <div class="bx-bar"><i></i></div>
        <button type="button">계속 이용하기</button></div>`;
      document.body.appendChild(cover);
      const done = () => {
        clearTimeout(dialog.t);
        if (!cover) return;
        cover.remove(); cover = null;
        write({ last: idx(), backs: [] });
        if (ret > 0) history.go(ret);         // 원래 보던 화면으로 되돌아감
      };
      cover.querySelector('button').onclick = done;
      clearTimeout(dialog.t);
      dialog.t = setTimeout(done, WIN);
    }

    // 화면에 도착할 때마다(새로 열기·뒤로가기로 돌아오기 모두) 뒤로 몇 칸 왔는지 셈
    function arrive() {
      const s = read(), now = Date.now(), cur = idx();
      if (s.arm && now < s.arm + 1500) {      // 첫 화면으로 옮겨 온 직후 → 창만 (옮기는 시간 여유 1.5초)
        write({ last: cur, backs: [] });
        if (cur === 0) dialog(s.ret || 0);
        return;
      }
      let backs = (s.backs || []).filter(t => now - t < WIN);
      if (typeof s.last === 'number' && cur >= 0 && cur < s.last) {
        for (let i = 0; i < Math.min(s.last - cur, 3); i++) backs.push(now);   // 빠르게 눌러 두 칸을 한 번에 왔으면 2번으로 셈
      } else {
        backs = [];                           // 앞으로 이동(링크 누름)이면 처음부터
      }
      if (backs.length >= 2) {
        if (cur > 0) {
          dialog(0);                          // 지금 화면을 바로 가리고
          clearTimeout(dialog.t);
          write({ arm: now, ret: cur, last: cur, backs: [] });
          history.go(-cur);                   // 뒤에서 첫 화면으로 옮김 → 거기서 같은 창을 다시 띄움
        } else {
          write({ last: cur, backs: [] });
          dialog(0);
        }
        return;
      }
      write({ last: cur, backs });
    }
    window.addEventListener('pageshow', arrive);
    // 같은 화면 안의 이동(세차용품·이벤트 탭, 지도 상세창처럼 주소만 바뀌는 것)
    navigation.addEventListener('currententrychange', e => {
      const fromSheet = e.from && typeof window.ppxSheetIdx === 'number' && e.from.index === window.ppxSheetIdx;
      if (e.navigationType === 'traverse' && !fromSheet) arrive();
      else { const s = read(); write({ arm: s.arm, ret: s.ret, last: idx(), backs: fromSheet ? (s.backs || []) : [] }); }   // 상세창 닫기는 횟수 그대로, 앞으로 이동은 처음부터
    });
  } catch (e) { /* 실패해도 화면에는 영향 없음 */ }
})();
