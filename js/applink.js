// 초대 링크를 앱으로 열기 (2026-12-25)
// - 앱 안에서는 아무것도 안 보임. 방을 먼저 보여 주고, 스토어로 저절로 보내지 않음(누를 때만)
// - 아이폰 사파리: 애플이 주는 맨 위 띠(앱이 있으면 '열기', 없으면 '받기')를 씀
// - 아이폰 카카오톡: 카카오톡 밖으로 열기 → 앱이 있으면 앱이, 없으면 사파리가 열림
// - 아이폰의 다른 앱 속 화면: 앱스토어
// - 안드로이드: 앱이 있으면 앱이 열림. 앱이 없으면 정식 출시 전(PLAY=false)에는 보던 화면에 그대로 두고 한 줄로 알려 줌. 출시하면 아래 PLAY 를 true 로 → 플레이스토어
(function () {
  const PLAY = false;
  const APPLE = '6845926331', STORE = 'https://apps.apple.com/kr/app/id' + APPLE, PKG = 'com.ppaxse.app', KEY = 'ppxAppLinkX', WEEK = 7 * 864e5;
  const ua = navigator.userAgent || '', q = new URLSearchParams(location.search);
  const get = (s, k) => { try { return s.getItem(k); } catch (e) { return null; } };
  const inApp = /PpaxseApp-/.test(ua) || (document.referrer || '').startsWith('android-app://' + PKG) || get(sessionStorage, 'ppxTwa') === '1' || +get(sessionStorage, 'ppxAppV') > 0
    || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const iphone = /iPhone|iPod/.test(ua), android = /Android/.test(ua), kakao = /KAKAOTALK/i.test(ua);
  const safari = iphone && /Version\/[\d.]+.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|NAVER|Instagram|FBA[NV]|Line\/|DaumApps|KAKAO|Whale|GSA\//i.test(ua);
  const kind = inApp ? '' : safari ? 'banner' : iphone ? (kakao ? 'kakao' : 'store') : android ? 'android' : '';
  // 앱이 없어서 돌아온 경우(?noapp=1): 하루 동안 띠를 안 보이고 주소를 정리함
  const noapp = q.get('noapp') === '1';
  if (noapp) {
    try { localStorage.setItem(KEY, String(Date.now() - WEEK + 864e5)); } catch (e) {}
    q.delete('noapp'); history.replaceState(history.state, '', location.pathname + (String(q) ? '?' + q : '') + location.hash);
  }
  // 애플 띠는 페이지를 읽는 동안 있어야 해서 여기서 바로 씀. 초대 링크(#m=방번호)로 연 경우만
  const room = (location.hash.match(/^#m=(\d{1,18})$/) || [])[1];
  if (kind === 'banner' && room && document.readyState === 'loading') document.write('<meta name="apple-itunes-app" content="app-id=' + APPLE + ', app-argument=https://ppaxse.com/community.html#m=' + room + '">');
  const closed = () => Date.now() - (+get(localStorage, KEY) || 0) < WEEK;
  window.PPX_APPLINK = {
    kind, noapp,
    html() {
      if (!kind || kind === 'banner' || closed()) return '';
      return `<div class="applink"><img src="icons/icon-192.png" alt="" width="34" height="34"><span>앱에서는 알림도 와요</span><button type="button" class="al-go">${kind === 'store' ? '앱 보기' : '앱으로 열기'}</button><button type="button" class="al-x" aria-label="닫기">✕</button></div>`;
    },
    bind(root, id) {
      const box = root.querySelector('.applink'); if (!box) return;
      const url = 'https://ppaxse.com/community.html#m=' + id;
      box.querySelector('.al-x').onclick = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} box.remove(); };
      box.querySelector('.al-go').onclick = () => {
        // 안드로이드는 앱 이름을 못 박아 다른 앱이 끼어들지 못하게 함. 앱이 없으면 플레이스토어(출시 전에는 이 화면)
        location.href = kind === 'kakao' ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
          : kind === 'android' ? 'intent://ppaxse.com/community.html#m=' + id + '#Intent;scheme=https;package=' + PKG + ';S.browser_fallback_url=' + encodeURIComponent(PLAY ? 'https://play.google.com/store/apps/details?id=' + PKG : location.origin + '/community.html?noapp=1#m=' + id) + ';end'
          : STORE;
      };
    }
  };
})();
