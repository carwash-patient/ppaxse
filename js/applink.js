// 앱 안내 (2026-12-25): ① 초대 링크를 앱으로 열기 ② 맨 위 얇은 띠(홈·지도·커뮤니티·세차용품·체험단혜택·가이드 글) ③ 커뮤니티 첫 방문 때 한 번 뜨는 창
// - 띠: ✕를 누르면 이 기기에서 일주일 쉼(방 안의 띠와 같이). 가이드 글은 조금 읽은 뒤에 나옴. 안드로이드는 정식 출시(PLAY=true)부터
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
  const apple = kind === 'banner' && !!room && document.readyState === 'loading';
  if (apple) document.write('<meta name="apple-itunes-app" content="app-id=' + APPLE + ', app-argument=https://ppaxse.com/community.html#m=' + room + '">');
  const closed = () => Date.now() - (+get(localStorage, KEY) || 0) < WEEK;
  const shut = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} };
  // ── 맨 위 띠와 커뮤니티 창 ──
  const root = document.documentElement, path = location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '');
  const page = path === '/' ? 'home' : (/^\/(map|community|goods|events)$/.exec(path) || [])[1] || (/^\/guide\/[^/]+\/$/.test(path) ? 'guide' : '');
  const can = !!page && !apple && (iphone ? !!kind : kind === 'android' && PLAY), LABEL = iphone ? '앱 받기' : '앱 열기';   // 아이폰은 앱스토어로 가서 '열기'나 '받기'를 누르게 됨
  const X = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>';
  const go = () => {
    location.href = iphone ? STORE : 'intent://ppaxse.com' + location.pathname + location.search + '#Intent;scheme=https;package=' + PKG + ';S.browser_fallback_url=' + encodeURIComponent('https://play.google.com/store/apps/details?id=' + PKG) + ';end';
  };
  let bar = null, popUp = false;
  const css = () => {
    if (document.getElementById('ppxAppCss')) return;
    const st = document.createElement('style'); st.id = 'ppxAppCss';
    st.textContent = `
.appbar{display:none;position:fixed;top:0;left:0;right:0;z-index:310;box-sizing:border-box;height:56px;align-items:center;gap:10px;padding:0 4px 0 14px;background:#14302C;color:#fff;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;word-break:keep-all}
html.ab .appbar{display:flex}
html.ab body{padding-top:56px}
html.ab .topbar,html.ab header.top{top:56px}
html.ab .filters{top:124px}html.ab #mapArea{top:166px}
.appbar img{flex:none;width:34px;height:34px;border-radius:9px}
.appbar .t{flex:1;min-width:0}.appbar b,.appbar small{display:block;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.appbar b{font-size:14.5px;font-weight:800;letter-spacing:-.02em}.appbar small{font-size:12px;font-weight:500;color:#BFD6CE}
.appbar button{border:0;font-family:inherit;cursor:pointer;flex:none}
.appbar .go{min-height:44px;padding:0;background:none}.appbar .go span{display:block;padding:9px 14px;border-radius:10px;background:#DFF492;color:#162E22;font-size:13.5px;font-weight:800;line-height:18px}
.appbar .x{width:40px;height:44px;padding:0;background:none;color:#BFD6CE;display:grid;place-items:center}
html[data-theme=dark] .appbar{background:#DFF492;color:#162E22}html[data-theme=dark] .appbar small,html[data-theme=dark] .appbar .x{color:#3F5233}html[data-theme=dark] .appbar .go span{background:#14302C;color:#fff}
.appbar button:focus-visible{outline:3px solid #E08A3C;outline-offset:-2px}
@media (max-width:350px){.appbar{gap:8px;padding-left:10px}.appbar b{font-size:13px;letter-spacing:-.04em}.appbar small{font-size:11.5px;letter-spacing:-.04em}.appbar .go span{padding:9px 10px}.appbar .x{width:34px}}
html.ab-home.lock .appbar{display:none}html.ab-home.lock body{padding-top:0}
html.ab-home .appbar{position:relative}html.ab-home body{padding-top:0}
@supports (overflow:clip){
html.ab.ab-page body{overflow-x:clip;padding-top:0}html.ab.ab-page .appbar{position:relative}
html.ab.ab-page .topbar{position:sticky;top:0;margin-bottom:-65px}}
html.apw-on,html.apw-on body{overflow:hidden}
.apw{position:fixed;inset:0;z-index:900;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;word-break:keep-all;color:#fff}.apw *{box-sizing:border-box;margin:0}
.apw .sh:focus{outline:none}
.apw .dim{position:absolute;inset:0;background:rgba(10,20,18,.55)}
.apw .sh{position:absolute;left:0;right:0;bottom:0;max-width:430px;max-height:100%;overflow:auto;margin:auto;border-radius:20px 20px 0 0;background:#19463B;animation:apwUp .3s cubic-bezier(.2,.8,.2,1) both}
@keyframes apwUp{from{transform:translateY(40px);opacity:0}}
@media (prefers-reduced-motion:reduce){.apw .sh{animation:none}}
.apw .art{position:relative;height:262px;overflow:hidden}
.apw .fr{position:absolute;left:50%;top:26px;width:286px;margin-left:-143px;height:330px;border-radius:34px 34px 0 0;border:7px solid #0C2420;border-bottom:0;background:linear-gradient(180deg,#CFE6DA,#EEF4E4);padding:18px 10px;color:#14302C}
.apw .cl{text-align:center;font-size:34px;font-weight:700;letter-spacing:-.02em;line-height:1.1;margin-bottom:14px}
.apw .n{display:flex;gap:9px;background:#fff;border-radius:16px;padding:10px;margin-bottom:8px;box-shadow:0 4px 12px rgba(20,48,44,.14)}
.apw .n img{width:32px;height:32px;border-radius:8px;flex:none}.apw .n b{display:block;font-size:13px;font-weight:800;letter-spacing:-.03em;line-height:1.35;white-space:nowrap}.apw .n span{display:block;font-size:12px;line-height:1.4;color:#495E59}
.apw .ex{position:absolute;right:14px;top:12px;font-size:12px;color:#BFD6CE;font-weight:600}
.apw .tx{padding:20px 20px 18px}.apw h2{font-size:25px;line-height:1.3;font-weight:900;letter-spacing:-.8px}.apw p{margin-top:7px;font-size:15px;line-height:1.5;color:#D5E5DE}
.apw button{display:block;width:100%;border:0;font-family:inherit;cursor:pointer}
.apw .ok{min-height:54px;background:#DFF492;color:#162E22;font-size:16.5px;font-weight:800}
.apw .no{min-height:50px;padding-bottom:env(safe-area-inset-bottom);box-sizing:content-box;background:#2A2F2E;color:#D3DAD8;font-size:14.5px;font-weight:600}
.apw button:focus-visible{outline:3px solid #E08A3C;outline-offset:-3px}`;
    document.head.appendChild(st);
  };
  const fit = () => { if (page === 'map') window.dispatchEvent(new Event('resize')); };   // 지도 크기 다시 맞춤
  const sync = () => root.classList.toggle('ab', !!bar && !popUp && !(page === 'community' && location.hash.length > 1));   // 방·번개 열기 화면에서는 안 보임
  const addBar = () => {
    if (!can || bar || closed() || !document.body) return;
    css(); bar = document.createElement('div'); bar.className = 'appbar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '앱 안내');
    bar.innerHTML = `<img src="/icons/icon-192.png" alt="" width="34" height="34"><div class="t"><b>빡세 앱에서 이어서 보기</b><small>번개 알림을 휴대폰으로 받아요</small></div><button type="button" class="go" data-track="app-bar-open"><span>${LABEL}</span></button><button type="button" class="x" data-track="app-bar-close" aria-label="앱 안내 닫기">${X}</button>`;
    bar.querySelector('.go').onclick = go;
    bar.querySelector('.x').onclick = () => { shut(); const b = bar; bar = null; sync(); b.style.display = 'none'; fit(); setTimeout(() => b.remove(), 0); };
    root.classList.add(page === 'home' ? 'ab-home' : /^(community|goods|events)$/.test(page) ? 'ab-page' : 'ab-fix');
    document.body.prepend(bar); sync(); fit();
  };
  if (can) {
    addEventListener('hashchange', sync);
    if (page === 'guide') { const on = () => { if (scrollY > 700) { removeEventListener('scroll', on); addBar(); } }; addEventListener('scroll', on, { passive: true }); }
    else if (document.body) addBar();
    else { const mo = new MutationObserver(() => { if (document.body) { mo.disconnect(); addBar(); } }); mo.observe(root, { childList: true }); }
  }
  window.PPX_APPLINK = {
    kind, noapp,
    // 커뮤니티 첫 방문 때 한 번: 번개 알림이 오는 모습을 보여 줌
    pop() {
      if (!can || page !== 'community' || popUp || get(localStorage, 'ppxAppPop') === '1') return;
      try { localStorage.setItem('ppxAppPop', '1'); if (localStorage.getItem('ppxAppPop') !== '1') return; } catch (e) { return; }   // 기억을 못 하는 기기에서는 매번 뜨지 않게 아예 안 띄움
      css(); const d = new Date(Date.now() + 9 * 36e5); d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));   // 예시 날짜: 다음 토요일
      const nt = (b, s) => `<div class="n"><img src="/icons/icon-192.png" alt=""><div><b>${b}</b><span>${s}</span></div></div>`;
      const w = document.createElement('div'); w.className = 'apw';
      w.innerHTML = `<div class="dim" data-track="app-pop-close"></div><div class="sh" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="apwT"><div class="art" aria-hidden="true"><div class="fr"><div class="cl">18:00</div>${nt('인천 부평구에 새 번개가 열렸어요', '토요일 저녁, 같이 세차해요<br>' + (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '(토) 19:00')}${nt('곧 세차번개가 있어요 (19:00)', '토요일 저녁, 같이 세차해요')}</div><div class="ex">예시 화면</div></div><div class="tx"><h2 id="apwT">우리 동네에 번개가 열리면<br>휴대폰으로 알려드려요</h2><p>앱에서 동네를 고르고 알림을 켜면 돼요.</p></div><button type="button" class="ok" data-track="app-pop-open">${LABEL}</button><button type="button" class="no" data-track="app-pop-close">웹에서 계속 볼게요</button></div>`;
      const end = () => { popUp = false; root.classList.remove('apw-on'); w.remove(); removeEventListener('keydown', key); removeEventListener('hashchange', end); sync(); };
      const key = e => {
        if (e.key === 'Escape') return end();
        if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === w.querySelector('.ok') ? w.querySelector('.no') : w.querySelector('.ok')).focus(); }
      };
      w.querySelector('.ok').onclick = go; w.querySelector('.no').onclick = end; w.querySelector('.dim').onclick = end;
      popUp = true; sync(); root.classList.add('apw-on'); document.body.appendChild(w);
      addEventListener('keydown', key); addEventListener('hashchange', end); w.querySelector('.sh').focus({ preventScroll: true });
    },
    html() {
      if (!kind || kind === 'banner' || closed()) return '';
      return `<div class="applink"><img src="icons/icon-192.png" alt="" width="34" height="34"><span>앱에서는 알림도 와요</span><button type="button" class="al-go">${kind === 'store' ? '앱 보기' : '앱으로 열기'}</button><button type="button" class="al-x" aria-label="닫기">✕</button></div>`;
    },
    bind(root, id) {
      const box = root.querySelector('.applink'); if (!box) return;
      const url = 'https://ppaxse.com/community.html#m=' + id;
      box.querySelector('.al-x').onclick = () => { shut(); box.remove(); if (bar) { bar.remove(); bar = null; sync(); } };
      box.querySelector('.al-go').onclick = () => {
        // 안드로이드는 앱 이름을 못 박아 다른 앱이 끼어들지 못하게 함. 앱이 없으면 플레이스토어(출시 전에는 이 화면)
        location.href = kind === 'kakao' ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
          : kind === 'android' ? 'intent://ppaxse.com/community.html#m=' + id + '#Intent;scheme=https;package=' + PKG + ';S.browser_fallback_url=' + encodeURIComponent(PLAY ? 'https://play.google.com/store/apps/details?id=' + PKG : location.origin + '/community.html?noapp=1#m=' + id) + ';end'
          : STORE;
      };
    }
  };
})();
