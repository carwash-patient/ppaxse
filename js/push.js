// 휴대폰 알림 켜기·끄기 (2026-12-22 Claude) — 지금은 세차번개에서만 씀. 안드로이드 앱·크롬용(Web Push)
// 안드로이드 앱 버전 5부터는 앱이 직접 받음(구글 FCM, 2026-12-24): 화면이 앱을 부르고 → 앱이 허용을 받아 → 기기 번호를 주소 # 뒤로 돌려줌
// 아이폰 앱 1.2부터도 앱이 직접 받음(애플 APNs): 앱 연결(ppxPush)로 물어보고 기기 번호를 받아 kind 'ios' 로 저장
(function () {
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const P = window.PPX, KEY = 'ppxPush';   // '1' 켬 / '0' 이 기기에서 끔 / 'lost' 켰는데 앱을 다시 깔아 끊김 / 없음 = 아직 안 물어봄
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const put = v => { try { localStorage.setItem(KEY, v); } catch (e) {} };
  // ── 앱이 직접 받는 알림 ──
  const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const jput = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const DEV = 'ppxPushDev', ASK = 'ppxPushAsk';   // DEV: 이 휴대폰 {d 기기 번호, f 구글 주소} / ASK: 앱을 부를 때 만든 확인값 {n, t}
  let waiter = null, onBack = null, early = null;
  // 앱에서 돌아온 주소 읽기: #m=방&app=버전 (앱이 열림), #r=on|no|fail&n=확인값&m=방&d=…&f=…&app=버전 (알림 켜기 답)
  function takeBack() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.has('app') && !h.has('r')) return;
    if (/^\d{1,6}$/.test(h.get('app') || '')) try { sessionStorage.setItem('ppxAppV', h.get('app')); } catch (e) {}
    const m = h.get('m'); history.replaceState(history.state, '', location.pathname + location.search + (/^\d{1,18}$/.test(m || '') ? '#m=' + m : ''));
    if (!h.has('r')) return;
    const a = jget(ASK);
    if (!a || !a.n || a.n !== h.get('n') || Date.now() - a.t > 6e5) return;   // 이 화면이 방금 부른 답만 받음
    jput(ASK, null);
    const done = (async () => {
      if (h.get('r') !== 'on') { put('0'); return h.get('r') === 'no' ? 'no' : 'fail'; }
      const v = { d: h.get('d') || '', f: h.get('f') || '' };
      const { error } = await P.db.rpc('push_save', { p_kind: 'android', p_token: v.d, p_p256dh: v.f, p_auth: 'new' });
      if (error) return 'fail';
      const old = jget(DEV); if (old && old.d !== v.d) P.db.rpc('push_off', { p_token: old.d }).then(() => {}, () => {});   // 앱을 다시 깔아 번호가 바뀐 경우 옛 번호 정리
      jput(DEV, v); put('1'); seen();
      dropWeb().catch(() => {});   // 브라우저 알림도 켜져 있었으면 끔 (두 번 울리지 않게)
      return 'on';
    })().catch(() => 'fail');
    if (waiter) waiter(done); else if (onBack) done.then(onBack); else early = done;
  }
  takeBack(); addEventListener('hashchange', e => {   // meet.js 보다 먼저 듣고 주소를 정리함
    const raw = location.hash; takeBack();
    if (location.hash !== raw && new URL(e.oldURL).hash === location.hash) e.stopImmediatePropagation();   // 보던 방으로 돌아온 것 → 다시 그리지 않음 (쓰던 글이 지워지지 않게)
  });
  const appV = () => { try { return +sessionStorage.getItem('ppxAppV') || 0; } catch (e) { return 0; } };
  // ── 아이폰 앱 ── (연결이 없는 1.1 이하에서는 지금처럼 종이 안 보임)
  const ios = (() => { try { return /PpaxseApp-iOS/.test(navigator.userAgent) && window.webkit.messageHandlers.ppxPush || null; } catch (e) { return null; } })();
  const jobs = {}; let seq = 0;
  window.__ppxPushDone = o => { const f = o && jobs[o.id]; if (f) f(o); };
  const askIos = (act, room, ms) => new Promise(ok => {
    const id = ++seq, t = setTimeout(() => done({ r: 'wait' }), ms), done = o => { clearTimeout(t); delete jobs[id]; ok(o); };
    jobs[id] = done; ios.postMessage({ act, id, room: room ? String(room) : '' });
  });
  async function iosOn(act, room, ms) {   // 'on' 이면 서버에 저장까지 끝난 것
    const o = await askIos(act, room, ms);
    if (o.r !== 'on') return o.r;
    const old = jget(DEV), { error } = await P.db.rpc('push_save', { p_kind: 'ios', p_token: o.t });
    if (error) return 'fail';
    if (old && old.d !== o.t) P.db.rpc('push_off', { p_token: old.d }).then(() => {}, () => {});   // 애플이 번호를 바꾼 경우 옛 번호 정리
    jput(DEV, { d: o.t }); put('1'); seen();
    return 'on';
  }
  const native = () => !!ios || appV() >= 5;
  function callApp(room, act) {
    const n = b64u(crypto.getRandomValues(new Uint8Array(24))); jput(ASK, { n, t: Date.now() });
    const c = window.PPX_CONFIG.app || {}, a = document.createElement('a');
    // 앱 이름(package)을 못 박아, 다른 앱이 끼어들어 답하지 못하게 함
    a.href = 'intent://push?n=' + n + (room ? '&m=' + room : '') + (act ? '&act=' + act : '') + '#Intent;scheme=' + (c.scheme || 'ppaxse') + ';package=' + (c.id || 'com.ppaxse.app') + ';end';
    a.click();
    return new Promise(ok => {
      let gone = false, t;
      const end = v => { clearTimeout(t); waiter = null; removeEventListener('blur', out); removeEventListener('focus', back); document.removeEventListener('visibilitychange', vis); ok(v); };
      const out = () => { gone = true; clearTimeout(t); }, back = () => { clearTimeout(t); t = setTimeout(() => end('wait'), 2500); };
      const vis = () => document.hidden ? out() : back();
      waiter = end; addEventListener('blur', out); addEventListener('focus', back); document.addEventListener('visibilitychange', vis);
      t = setTimeout(() => { if (!gone) end('wait'); }, 4000);
    });
  }
  // 지금 보고 있는 방을 서버에 알려 그 방 새 글은 울리지 않게 함 (앱이 받는 알림은 화면을 볼 수 없어서)
  let look = null, tick = 0;
  const tell = m => { if (ios) return ios.postMessage({ act: 'seeing', id: 0, room: m ? String(m) : '' }); const v = jget(DEV); if (v && get() === '1' && native()) P.db.rpc('push_seeing', { p_token: v.d, m }).then(() => {}, () => {}); };
  function seen() { clearInterval(tick); if (look && !document.hidden) { tell(look); if (!ios) tick = setInterval(() => tell(look), 25000); } }
  document.addEventListener('visibilitychange', () => { if (!look) return; if (document.hidden) { clearInterval(tick); tell(null); } else seen(); });

  // 안드로이드 앱: 앱을 다시 깔면 알림 주소가 죽는데 이 화면은 예전에 켠 것만 기억함 → 서버에 물어보고, 끊겼으면 다시 켜 달라고 안내 (2026-12-25)
  let onLost = null, checked = 0, checking = false;
  const alive = async d => { const { data, error } = await P.db.rpc('push_alive', { p_token: d }); return error ? null : data; };
  // 앱을 새로 열 때 한 번은 서버가 구글에 직접 물어봄 (다시 깐 것을 첫 알림을 놓치기 전에 알 수 있게). 그 뒤에는 서버 기록만 봄
  async function deep(d) {
    try { if (sessionStorage.getItem('ppxPushChk')) return alive(d); } catch (e) {}
    const r = await limit(P.db.functions.invoke('push-check', { body: { token: d } }).then(x => x.error ? null : x.data && x.data.alive, () => null), 10000, null);
    if (typeof r !== 'boolean') return alive(d);
    try { sessionStorage.setItem('ppxPushChk', '1'); } catch (e) {}
    return r;
  }
  async function check() {
    const v = jget(DEV), was = get(); if (checking || ios || !native() || !v || (was !== '1' && was !== 'lost')) return;
    checking = true; checked = Date.now();
    try {
      let ok = await deep(v.d);
      if (ok === false) { await new Promise(r => setTimeout(r, 3000)); ok = await alive(v.d); }   // 앱이 방금 켜지며 새 주소를 알리는 중일 수 있음
      const cur = jget(DEV);
      if (ok === null || get() !== was || !cur || cur.d !== v.d) return;   // 확인 못 함, 또는 그 사이 끄거나 다시 켬
      if (ok) { if (was === 'lost') { put('1'); seen(); } } else { put('lost'); if (onLost) onLost(); }
    } catch (e) {} finally { checking = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && get() === '1' && Date.now() - checked > 60000) check(); });

  const web = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const supported = web || native();
  const bytes = b64 => { const s = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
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
    const v = jget(DEV); if (v) await P.db.rpc('push_off', { p_token: v.d });
    await dropWeb();
  }
  async function dropWeb() {
    if (!web) return;
    const reg = await navigator.serviceWorker.getRegistration('/'); const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { try { await P.db.rpc('push_off', { p_token: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); }
  }
  const webOn = () => web && Notification.permission === 'granted' && get() === '1';
  // 안드로이드 휴대폰의 인터넷 화면에서만: 이 회원이 빡세 앱에서 이미 알림을 받고 있는지 (둘 다 켜면 두 번 울림). 확인 못 하면 아니라고 봄
  let appQ = null;
  const inApp = () => native() || (window.PPX_APPLINK || {}).kind !== 'android' ? Promise.resolve(false)
    : appQ = appQ || limit(P.db.rpc('push_in_app').then(x => x.error ? null : x.data === true, () => null), 3000, null).then(v => { if (v === null) appQ = null; return v === true; });
  window.PPXPush = {
    native, inApp,
    set onBack(f) { onBack = f; if (early) { early.then(f); early = null; } },   // 앱을 다녀오며 화면이 새로 열린 경우의 답
    set onLost(f) { onLost = f; },
    settings: room => ios ? iosOn('settings', room, 6e5) : callApp(room, 'settings'),
    seeing(m) { if (look === m) return; look = m; if (m) seen(); else { clearInterval(tick); tell(null); } },
    supported,
    on: () => webOn() || (native() && get() === '1' && !!jget(DEV)),
    blocked: () => !native() && web && Notification.permission === 'denied',
    lost: () => get() === 'lost',
    // 앱을 처음 열 때 휴대폰 허용을 이미 한 사람은 방에 들어오면 바로 켬 (허용 창을 띄우지 않고 물어보기만 함). 이 기기에서 켜거나 끈 적이 있으면 건드리지 않음
    // 안드로이드 앱 버전 6, 아이폰 앱은 'token' 답을 줄 수 있는 1.2부터
    async auto(room) {
      if (get() !== null) return false;
      try {
        const r = ios ? await iosOn('token', null, 8000) : appV() >= 6 ? await callApp(room, 'check') : 'skip';
        return r === 'on';
      } catch (e) { return false; }
    },
    // 버튼을 누른 자리에서 바로 불러야 휴대폰 허용 창이 뜸. 결과: 'on' 켬 / 'no' 허용 안 함 / 'wait' 휴대폰이 답을 안 줌 / 'fail' 등록 실패
    // 허용 창이 안 뜨거나 못 보고 지나치면 답이 끝내 안 올 수 있어 8초만 기다림. 그 뒤에라도 허용하면 켜고 late() 를 부름
    async enable(late, room) {
      if (ios) { const r = await iosOn('enable', room, 9e4); if (r !== 'on') put('0'); return r; }
      if (native()) return callApp(room);
      // 이미 허용된 기기는 다시 묻지 않음 (삼성 인터넷은 묻는 것 자체가 멈춤)
      const asked = Notification.permission === 'granted' ? Promise.resolve('granted') : Promise.resolve(Notification.requestPermission());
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
    async sync() {
      if (get() === 'lost') return check();
      if (!this.on()) return;
      if (ios) { if (await iosOn('token', null, 2e4).catch(() => 'fail') === 'no') { put('0'); await drop().catch(() => {}); } return; }   // 설정에서 꺼 둔 경우 끔으로 맞춤
      const v = native() && jget(DEV);
      try { if (v) { await P.db.rpc('push_save', { p_kind: 'android', p_token: v.d, p_p256dh: v.f }); seen(); check(); } else await subscribe(); } catch (e) {}
    },
    async clear(id) { if (ios) return ios.postMessage({ act: 'clear', id: 0, room: String(id) }); try { const reg = await navigator.serviceWorker.getRegistration('/'); (await reg.getNotifications()).forEach(n => { if (n.data && n.data.hash === '#m=' + id) n.close(); }); } catch (e) {} },
    drop
  };
})();
