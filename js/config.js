// Supabase 연결 정보
// - url : Supabase 대시보드 → Project Settings → API Keys 의 Project URL
// - key : 같은 화면의 Publishable key (sb_publishable_...). 웹페이지에 공개해도 되는 키입니다.
// ⚠️ Secret key(sb_secret_...)나 데이터베이스 비밀번호는 절대 여기에 넣지 마세요.
window.PPX_CONFIG = {
  url: 'https://yahfvshmndejamjijato.supabase.co',
  key: 'sb_publishable_D6EPWJ9kHKr1hR4J_CLxag_BwdRVoa_',
  // 사람 확인(CAPTCHA): Cloudflare Turnstile 의 사이트 키(Site Key). 공개해도 되는 키입니다.
  // ⚠️ 비밀 키(Secret Key)는 여기가 아니라 Supabase 대시보드에만 넣으세요.
  // 비워 두면 사람 확인 없이 동작합니다.
  captcha: '0x4AAAAAAGD9oo3iincKfvtA'
};
// 서버를 인도에서 서울로 옮김 (2026-12-25): 예전 서버 이름으로 저장된 로그인을 새 서버 이름으로 옮겨 다시 로그인하지 않게 함
(function () {
  try {
    var o = 'sb-zylyncnevdxpimyqrifp-auth-token', n = 'sb-yahfvshmndejamjijato-auth-token', v = localStorage.getItem(o);
    if (!v) return;
    var j = JSON.parse(v);
    if (!localStorage.getItem(n) && j && j.refresh_token) { j.expires_at = 1; j.expires_in = 0; localStorage.setItem(n, JSON.stringify(j)); }   // 이용권을 새 서버에서 바로 새로 받게 함
    localStorage.removeItem(o);
  } catch (e) {}
})();
