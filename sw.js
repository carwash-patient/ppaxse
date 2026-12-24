// 빡세 서비스 워커: '앱처럼 설치'가 되게 해주는 최소한의 파일.
// 페이지는 항상 인터넷에서 새로 받아오고(저장 안 함), 인터넷이 끊겼을 때만 안내 화면을 보여줌.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>빡세</title><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;'
  + 'background:#04111e;color:#e2e8f0;font-family:sans-serif;text-align:center;line-height:1.7">'
  + '<div>📡<br><b>인터넷 연결이 끊겼어요</b><br>연결되면 다시 열어 주세요</div></body>';

self.addEventListener('fetch', e => {
  if(e.request.mode !== 'navigate') return;   // 이미지·데이터 요청은 건드리지 않음
  e.respondWith(fetch(e.request).catch(() =>
    new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

// ── 세차번개 알림 (2026-12-22) ──
// 받는 것: { type: msg|cancel|edit|remind, meet: 번개 번호, title, body }
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) { return; }
  e.waitUntil((async () => {
    const hash = '#m=' + d.meet;
    if(d.type === 'msg') {   // 그 대화방을 보고 있는 중이면 새 글이 바로 보이므로 알림은 생략
      // 창 주소(w.url)는 처음 연 주소라서, 목록에서 방으로 들어간 경우 맞지 않음 → 열린 화면에 직접 물어봄
      const ws = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const seen = await Promise.all(ws.filter(w => w.visibilityState === 'visible').map(w => new Promise(ok => {
        const c = new MessageChannel(); c.port1.onmessage = m => ok(m.data === true); setTimeout(() => ok(false), 1000);
        w.postMessage({ ppxSeeing: hash }, [c.port2]);
      })));
      if(seen.includes(true)) return;
    }
    // 같은 방의 새 글은 한 칸에 모으고, 10초 안에 이어진 글은 소리 없이 갱신
    const tag = 'meet-' + d.meet + (d.type === 'msg' ? '' : '-' + d.type);
    const old = (await self.registration.getNotifications({ tag }))[0], od = (old && old.data) || {};
    const n = d.type === 'msg' ? (od.n || 0) + 1 : 1, now = Date.now(), quiet = !!old && now - (od.rung || 0) < 10000;
    await self.registration.showNotification(d.title || '빡세', {
      body: (n > 1 ? '새 글 ' + n + '개\n' : '') + (d.body || ''), tag, renotify: !quiet, silent: quiet,
      icon: '/icons/icon-192.png', badge: '/icons/push-badge.png', lang: 'ko',
      data: { hash, n, rung: quiet ? od.rung : now } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = (e.notification.data || {}).hash || '';
  e.waitUntil((async () => {
    const ws = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = ws.find(x => new URL(x.url).pathname === '/community.html');
    if(w) { w.postMessage({ ppxOpen: hash }); return w.focus(); }
    return self.clients.openWindow('/community.html' + hash);
  })());
});
