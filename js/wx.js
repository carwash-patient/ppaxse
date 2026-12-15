// 협찬사(위더스) 제품 카드 + 쇼핑몰로 보낸 클릭 세기 (2026-12-07)
//  · 카드: data/sponsor_goods.json 의 제품을 data-sp="자리" 칸에 넣음
//  · 세기: 카드가 화면에 절반 이상 보이면 'see', 버튼을 누르면 'go' → supabase 함수 ppx_track_out
//    기기 구분은 기존 방문 세기와 같은 임의 번호(ppxVisitor). 운영자 기기(ppxNoTrack)·로봇은 세지 않음
//  · 이번 주 회원 경품이면 '이번 주 회원 경품' 표시 (data/weekly_prize.json 기준, 자동)
(function () {
  const base = (document.currentScript && document.currentScript.src || '').replace(/js\/wx\.js.*$/, '');
  const C = window.PPX_CONFIG || {};
  const ua = navigator.userAgent || '';
  let off = !C.url || !C.key || navigator.webdriver || /bot|crawl|spider|slurp|yeti|daumoa|bingpreview|headless|lighthouse/i.test(ua);
  if (location.hostname !== 'ppaxse.com') off = true;   // 미리보기·시험 서버는 세지 않음 (2026-12-08부터 운영자 기기는 셈)

  function vid() {
    try {
      let v = localStorage.getItem('ppxVisitor');
      if (!v || !/^[0-9a-f-]{36}$/.test(v)) {
        v = crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
        localStorage.setItem('ppxVisitor', v);
      }
      return v;
    } catch (e) { return null; }
  }
  const sent = new Set();
  function send(place, product, kind) {
    if (off || (window.PPXTestOn && window.PPXTestOn())) return;   // 2026-12-15: 시험 표시 기기는 세지 않음
    const key = place + '|' + product + '|' + kind;
    if (kind === 'see' && sent.has(key)) return;   // 보였다는 화면을 열 때마다 1번만
    sent.add(key);
    const v = vid();
    if (!v) return;
    fetch(C.url + '/rest/v1/rpc/ppx_track_out', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: C.key, Authorization: 'Bearer ' + C.key },
      body: JSON.stringify({ v, pl: place, pr: product, k: kind })
    }).catch(() => {});
  }

  // 세차용품 화면은 ppx.js 를 안 불러서 방문을 여기서 셈 (2026-12-08, 화면 이름 goods. 하루 1기기 1줄)
  if (!off && !window.PPX && /\/goods(\.html)?$/.test(location.pathname)) setTimeout(() => {
    if (window.PPXTestOn && window.PPXTestOn()) return;   // 2026-12-15: 시험 표시 기기는 세지 않음
    const v = vid(); if (!v) return;
    const rpc = (p) => fetch(C.url + '/rest/v1/rpc/ppx_track', { method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: C.key, Authorization: 'Bearer ' + C.key },
      body: JSON.stringify({ v, p, r: null }) }).catch(() => {});
    rpc('goods');
    try { if (/^android-app:\/\//.test(document.referrer || '')) sessionStorage.setItem('ppxTwa', '1');
      if (sessionStorage.getItem('ppxTwa') === '1' || sessionStorage.getItem('ppxApp') === '1') rpc('twa'); } catch (e) {}
  }, 1200);

  // 화면에 절반 이상 들어온 순간 'see'
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      if (el.offsetParent === null) return;   // 숨겨진 칸
      send(el.dataset.wxPlace, el.dataset.wxProduct, 'see');
      io.unobserve(el);
    });
  }, { threshold: 0.5 }) : null;
  function watch(el) { if (io && el.dataset.wxPlace) io.observe(el); }

  // 버튼 누름 'go' (링크 이동은 막지 않음)
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[data-wx-go]');
    if (!a) return;
    send(a.dataset.wxPlace, a.dataset.wxProduct, 'go');
  });

  let dataP = null, prizeP = null;
  function data() {
    return dataP || (dataP = fetch(base + 'data/sponsor_goods.json?v=20261207b').then(r => r.ok ? r.json() : null).catch(() => null));
  }
  function kst() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date()); }
  // 이번 주(토~금) 회원 경품
  function prize() {
    return prizeP || (prizeP = fetch(base + 'data/weekly_prize.json?v=' + kst()).then(r => r.ok ? r.json() : null).then(j => {
      const weeks = (j && j.weeks) || {}, t = kst();
      const k = Object.keys(weeks).filter(w => w <= t && Date.parse(t) - Date.parse(w) < 7 * 864e5).sort().pop();
      return k ? Object.assign({ week: k }, weeks[k]) : null;
    }).catch(() => null));
  }
  const idx = u => { try { return new URL(u).searchParams.get('idx'); } catch (e) { return null; } };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function card(id, p, place, isPrize, brand) {
    const el = document.createElement('article');
    el.className = 'wx-card';
    el.dataset.wxPlace = place; el.dataset.wxProduct = id;
    el.innerHTML = `<div class="wx-top"><img class="wx-img" src="${esc(base + p.img)}" alt="${esc(p.name)}" loading="lazy" width="84" height="84">
      <div class="wx-body">${isPrize ? '<div class="wx-tags"><span class="wx-tag prize">🎁 이번 주 회원 경품</span></div>' : ''}<p class="wx-sp">빡세 이벤트 경품 협찬 · ${esc(brand)}</p>
      <h3 class="wx-name">${esc(p.name)}</h3><p class="wx-feat">${esc(p.feat)}</p>${p.spec ? `<p class="wx-spec">${esc(p.spec)}</p>` : ''}</div></div>
      ${p.care ? `<p class="wx-care"><b>쓰기 전에</b> ${esc(p.care)}</p>` : ''}
      <a class="wx-go" data-wx-go href="${esc(p.link)}" target="_blank" rel="noopener sponsored" data-wx-place="${esc(place)}" data-wx-product="${esc(id)}">${esc(brand)} 공식몰에서 제품 보기 ↗</a>
      <p class="wx-disc">제품 정보 출처 · ${esc(brand)} 공식몰</p>`;
    return el;
  }

  // 화면의 [data-sp] 칸 채우기. pagePrefix: 자리 이름 앞에 붙는 화면 이름(예: goods)
  async function fill(pagePrefix) {
    const [d, pz] = await Promise.all([data(), prize()]);
    if (!d || !d.products || !d.slots) return;
    const prizeIdx = pz && pz.pool === 'member' ? [pz.url].concat((pz.links || []).map(l => l[1])).map(idx).filter(Boolean) : null;   // 경품이 여럿이면 links (2026-12-11)
    document.querySelectorAll('[data-sp]').forEach(slot => {
      const ids = d.slots[slot.dataset.sp] || [];
      if (!ids.length || slot.dataset.spDone) return;
      slot.dataset.spDone = '1';
      ids.forEach(id => {
        const p = d.products[id];
        if (!p) return;
        const c = card(id, p, pagePrefix + '-' + slot.dataset.sp, !!prizeIdx && prizeIdx.includes(idx(p.link)), d.brand || '위더스');
        slot.append(c);
        watch(c);
      });
      slot.hidden = false;
    });
  }

  // 한마디 응모 완료 창 등에 넣는 '이번 주 회원 경품' 한 줄. place 예: map-thanks
  async function prizeLine(place) {
    const pz = await prize();
    if (!pz || !pz.url || !pz.item) return null;
    const d = await data();
    const id = d && d.products ? Object.keys(d.products).find(k => idx(d.products[k].link) === idx(pz.url)) || 'prize' : 'prize';
    const el = document.createElement('div');
    el.className = 'wx-line';
    el.dataset.wxPlace = place; el.dataset.wxProduct = id;
    el.innerHTML = `<img src="${esc(base + (pz.image || ''))}" alt="" width="44" height="44">
      <div><div class="wx-line-t">🎁 이번 주 회원 경품 · ${esc(pz.brand || '')} 협찬</div><div class="wx-line-n">${esc(pz.brand || '')} ${esc(pz.item)}</div></div>
      <a class="wx-line-go" data-wx-go href="${esc(pz.url)}" target="_blank" rel="noopener sponsored" data-wx-place="${esc(place)}" data-wx-product="${esc(id)}">제품 보기 ↗</a>`;
    setTimeout(() => watch(el), 50);
    return el;
  }

  // 같은 모양을 어느 화면에서나 쓰도록 스타일도 여기서 넣음
  const css = document.createElement('style');
  css.textContent = `.wx-card{margin-top:10px;background:#fff;border:1.5px solid #E59A4F55;border-radius:16px;padding:11px}
.wx-top{display:flex;gap:10px;align-items:flex-start}.wx-img{width:84px;height:84px;flex:none;border-radius:12px;object-fit:cover;background:#f4f4f2}
.wx-body{min-width:0}.wx-tags{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px}
.wx-tag{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:900;border:1px solid #E59A4F;color:#A85A16}
.wx-tag.prize{border-color:#2E7D4F;color:#2E7D4F;background:rgba(16,185,129,.1)}
.wx-sp{font-size:12px;font-weight:900;color:#A85A16;margin:0 0 2px;line-height:1.4;letter-spacing:-.2px}
.wx-name{font-size:15px;font-weight:900;line-height:1.4;margin:0;color:#262B33}
.wx-feat{font-size:12.5px;line-height:1.55;color:rgba(38,43,51,.78);margin:3px 0 0}.wx-spec{font-size:11.5px;color:rgba(38,43,51,.55);margin:2px 0 0}
.wx-care{font-size:12px;line-height:1.5;color:rgba(38,43,51,.7);margin:8px 0 0;padding:6px 8px;background:rgba(38,43,51,.04);border-radius:8px}.wx-care b{color:#262B33;margin-right:4px}
.wx-go{display:block;margin-top:9px;padding:11px 10px;border-radius:12px;background:#262B33;color:#fff !important;text-align:center;font-size:14px;font-weight:900;text-decoration:none}
.wx-disc{font-size:11px;line-height:1.5;color:rgba(38,43,51,.5);margin:6px 0 0;text-align:center}
.wx-line{display:flex;align-items:center;gap:9px;margin-top:12px;padding:9px;border:1.5px solid #E59A4F55;border-radius:14px;background:#FFF8F1;text-align:left}
.wx-line img{width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none}.wx-line>div{flex:1;min-width:0}
.wx-line-t{font-size:11px;font-weight:900;color:#A85A16}.wx-line-n{font-size:13.5px;font-weight:900;color:#262B33;line-height:1.35}
.wx-line-go{flex:none;padding:8px 10px;border-radius:10px;background:#262B33;color:#fff !important;font-size:12.5px;font-weight:900;text-decoration:none}
html[data-theme=dark] .wx-card{background:#1E2724;border-color:#E59A4F66}
html[data-theme=dark] .wx-img{background:#2A332F}
html[data-theme=dark] .wx-sp,html[data-theme=dark] .wx-line-t{color:#F0B47A}
html[data-theme=dark] .wx-name,html[data-theme=dark] .wx-line-n,html[data-theme=dark] .wx-care b{color:#F2F1EC}
html[data-theme=dark] .wx-feat{color:rgba(242,241,236,.84)}
html[data-theme=dark] .wx-spec{color:rgba(242,241,236,.66)}
html[data-theme=dark] .wx-care{color:rgba(242,241,236,.8);background:rgba(242,241,236,.07)}
html[data-theme=dark] .wx-disc{color:rgba(242,241,236,.6)}
html[data-theme=dark] .wx-tag{color:#F0B47A;border-color:#F0B47A}
html[data-theme=dark] .wx-tag.prize{color:#7FDCA4;border-color:#7FDCA4;background:rgba(16,185,129,.14)}
html[data-theme=dark] .wx-go,html[data-theme=dark] .wx-line-go{background:#F2F1EC;color:#1A1F1D !important}
html[data-theme=dark] .wx-line{background:#24201B;border-color:#E59A4F66}`;
  document.head.append(css);

  window.ppxWx = { fill, prizeLine, watch };   // watch: 다른 화면이 만든 링크(data-wx-place·data-wx-product)도 '보였다'를 셈
})();
