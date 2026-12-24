// 휴대폰 알림 켜기·끄기 (2026-12-22 Claude) — 지금은 세차번개에서만 씀. 안드로이드 앱·크롬용(Web Push)
// 아이폰 앱은 다음 단계에서 앱이 기기 토큰을 넘겨주면 kind 'ios' 로 같은 push_save 를 부름
(function () {
  const P = window.PPX, KEY = 'ppxPush';   // '1' 켬 / '0' 이 기기에서 끔 / 없음 = 아직 안 물어봄
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const put = v => { try { localStorage.setItem(KEY, v); } catch (e) {} };
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const bytes = b64 => { const s = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const limit = (job, ms, v) => { let t; return Promise.race([job, new Promise(ok => { t = setTimeout(() => ok(v), ms); })]).finally(() => clearTimeout(t)); };
  async function subscribe() {
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    const { data: key, error } = await P.db.rpc('push_key');
    if (error || !key) throw error || new Error('알림을 켜지 못했어요. 잠시 후 다시 해 주세요.');
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options.applicationServerKey && b64u(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }   // 서명 열쇠가 바뀐 경우
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    const j = sub.toJSON();
    const r = await P.db.rpc('push_save', { p_kind: 'web', p_token: sub.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    if (r.error) throw r.error;
  }
  async function drop() {   // 이 기기 주소를 서버와 휴대폰에서 지움
    if (!supported) return;
    const reg = await navigator.serviceWorker.getRegistration('/'); const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { try { await P.db.rpc('push_off', { p_token: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); }
  }
  window.PPXPush = {
    supported,
    asked: () => get() !== null,
    on: () => supported && Notification.permission === 'granted' && get() === '1',
    blocked: () => supported && Notification.permission === 'denied',
    skip: () => put('0'),
    // 버튼을 누른 자리에서 바로 불러야 휴대폰 허용 창이 뜸. 결과: 'on' 켬 / 'no' 허용 안 함 / 'wait' 휴대폰이 답을 안 줌
    // 허용 창이 안 뜨거나 못 보고 지나치면 답이 끝내 안 올 수 있어 8초만 기다림. 그 뒤에라도 허용하면 켜고 late() 를 부름
    async enable(late) {
      const asked = Promise.resolve(Notification.requestPermission());
      const p = await limit(asked, 8000, 'wait');
      if (p === 'wait') {
        put('0');
        asked.then(async v => { if (v === 'granted' && get() !== '1') { await subscribe(); put('1'); if (late) late(); } }).catch(() => {});
        return 'wait';
      }
      if (p !== 'granted') { put('0'); return 'no'; }
      if (await limit(subscribe().then(() => 'on'), 15000, 'slow') === 'slow') throw new Error('알림 등록이 늦어요.');
      put('1'); return 'on';
    },
    async disable() { put('0'); await drop(); },
    // 켜 둔 기기: 화면을 열 때 주소를 다시 맞춤 (주소가 바뀌거나 다른 계정으로 로그인한 경우)
    async sync() { if (this.on()) try { await subscribe(); } catch (e) {} },
    async clear(id) { try { const reg = await navigator.serviceWorker.getRegistration('/'); (await reg.getNotifications()).forEach(n => { if (n.data && n.data.hash === '#m=' + id) n.close(); }); } catch (e) {} },
    drop
  };
})();
