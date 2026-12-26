// 이벤트 공통: 하단 메뉴 '이벤트'의 빨간 점 + 당첨자에게 한 번 뜨는 축하 창
// ppx.js 다음에 불러옴. 화면마다 따로 고칠 것 없이 이 파일만 넣으면 됨.
(function () {
  const BASE = new URL('..', document.currentScript.src).href;   // 사이트 맨 위 주소 (r/ 아래 화면에서도 같은 곳을 가리키게)
  const P = window.PPX;
  if(!P || !P.ready || !P.db) return;
  const LS = k => { try { return localStorage.getItem(k); } catch(_) { return null; } };
  const SS = (k, v) => { try { localStorage.setItem(k, v); } catch(_) {} };
  // 응모 주체 표시 (2026-12-15): 이 브라우저 로그인 계정(비회원 익명 포함)의 고유값을 줄인 짧은 표시. js/prize.js와 같은 방식
  const sid = () => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i); if(!/^sb-.+-auth-token$/.test(k)) continue;
        const v = JSON.parse(localStorage.getItem(k) || 'null'), u = v && (v.user || (v.currentSession && v.currentSession.user));
        if(u && u.id) { let h = 2166136261; for (let j = 0; j < u.id.length; j++) { h ^= u.id.charCodeAt(j); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
      }
    } catch(_) {}
    return null;
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // 한국 날짜
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const md = d => { const [, m, dd] = String(d).split('-'); return `${+m}/${+dd}`; };
  const wk = d => '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()];
  const isEventsPage = /\/events(\.html)?$/.test(location.pathname);
  const isAdmin = /\/admin(\.html)?$/.test(location.pathname);
  window.PPXEV = { today, addDays, md, wk, esc };

  // ── 빨간 점: 새 이벤트 글이나 새 추첨 발표가 내가 마지막으로 본 뒤에 생겼으면 ──
  async function dot() {
    const el = document.querySelector('.nav-item[data-ev]');
    if(!el) return;
    if(isEventsPage) { SS('ppxEvSeen', new Date().toISOString()); return; }
    let latest = '';
    try {
      const { data } = await P.db.from('events').select('created_at').eq('hidden', false).order('created_at', { ascending: false }).limit(1);
      if(data && data[0]) latest = data[0].created_at;
    } catch(_) {}
    try {
      const { data } = await P.db.rpc('ppx_event_rounds');
      if(data && data[0]) { const t = data[0].draw_date + 'T08:00:00.000Z'; if(t > latest) latest = t; }   // 발표 17시(한국)
    } catch(_) {}
    const seen = LS('ppxEvSeen');
    if(latest && (!seen || latest > seen)) el.classList.add('has-dot');
  }

  // ── 당첨 축하 창: 발표 뒤 연락 기한(발표+7일) 안에, 응모 주체(계정)·회차별로 한 번 (2026-12-15: 기기별 → 계정별) ──
  //  같은 브라우저에서 A가 본 뒤 B로 바꿔도 B가 당첨이면 B에게 뜸. 계정을 알 수 없으면 저장하지 않아 다음에도 뜸
  async function winPopup() {
    if(isAdmin) return;
    const who = sid();   // 응모 상태를 받기 전의 응모 주체
    let st; try { st = await P.eventStatus(); } catch(_) { return; }
    if(sid() !== who) return;   // 받는 사이 계정이 바뀌었으면 이번엔 띄우지 않음 (다음 화면에서 지금 계정 기준으로)
    const wkey = w => 'ppxWinSeen_' + w + '_' + who;
    const t = today();
    // 발표일·연락 기한은 서버가 줌 (없으면 예전 계산). won은 발표 시각(17시) 전에는 서버가 비워서 줌
    const dd = x => x.draw_date || addDays(x.week, 9), cu = x => x.claim_until || addDays(x.week, 16);
    const m = (st && st.mine || []).find(x => x.won && t >= dd(x) && t <= cu(x) && !(who && LS(wkey(x.week)) === '1'));
    if(!m) return;
    const until = cu(m);
    const subj = encodeURIComponent(`[빡세 당첨] 응모번호 ${m.code}`);
    const body = encodeURIComponent(`응모번호: ${m.code}\n한마디를 남긴 세차장 이름: ${m.place || ''}\n`);
    // 회원 추첨은 실물 경품(택배)인 주가 있음 → 상품 이름을 보여 주고 배송정보 화면으로 보냄 (2026-12-26). 경품을 확인 못 하면 받는 방법 화면으로
    let pz = null, known = m.won !== 'member';
    if(!known) try {
      const r = await Promise.race([fetch(BASE + 'data/weekly_prize.json?v=' + Date.now()), new Promise((_, no) => setTimeout(no, 4000))]);
      const w = ((await r.json()).weeks || {})[m.week]; known = true;
      if(w && w.pool === 'member' && w.item) pz = w;
    } catch(_) {}
    if(sid() !== who) return;
    const gift = known && !pz, at17 = m.week >= '2026-12-05' ? ' 17시' : '';
    const css = document.createElement('style');
    css.textContent = `.pw-ov{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:22px}
.pw-box{width:100%;max-width:360px;background:#FFFFFF;background-image:linear-gradient(135deg,rgba(229,154,79,.22),rgba(181,201,95,.104));border:1px solid rgba(229,154,79,.6);border-radius:24px;padding:24px 20px 18px;text-align:center;color:#262B33;font-family:inherit}
.pw-code{font-size:28px;font-weight:900;letter-spacing:2px;color:#A85A16;margin:6px 0;user-select:all}
.pw-b{display:flex;gap:8px;margin-top:14px}.pw-b a,.pw-b button{flex:1;min-height:48px;border:none;border-radius:14px;font:inherit;font-weight:900;font-size:14px;cursor:pointer;text-decoration:none;display:flex;align-items:center;justify-content:center}
.pw-copy{background:rgba(38,43,51,.07);color:#262B33}.pw-mail{background:linear-gradient(135deg,#E59A4F,#E59A4F);color:#F2F1EC}
.pw-x{margin-top:12px;background:none;border:none;color:#6B7078;font:inherit;font-size:13px;min-height:40px;cursor:pointer}`;
    document.head.appendChild(css);
    const ov = document.createElement('div');
    ov.className = 'pw-ov';
    ov.innerHTML = `<div class="pw-box" role="dialog" aria-label="당첨 안내">
      <div style="font-size:46px;line-height:1">🎉</div>
      <div style="font-size:21px;font-weight:900;margin-top:8px">${gift ? '기프티콘에 당첨됐어요!' : pz ? '세차용품에 당첨됐어요!' : '당첨됐어요!'}</div>${pz ? `
      <div style="font-size:16px;font-weight:900;color:#262B33;margin-top:6px;word-break:keep-all">${esc((pz.brand ? pz.brand + ' ' : '') + pz.item)}</div>` : ''}
      <div style="font-size:13px;color:#3D434C;margin-top:4px">${md(m.week)}~${md(addDays(m.week, 6))} 회차 · ${m.won === 'member' ? '회원 추첨' : '누구나 추첨'}</div>
      <div style="font-size:12px;color:#6B7078;margin-top:14px">내 전체 응모번호 (나만 볼 수 있어요)</div>
      <div class="pw-code">${esc(m.code)}</div>
      <div style="font-size:13px;line-height:1.7;color:#3D434C;word-break:keep-all"><b>${md(until)}(${wk(until)})${at17}까지</b> ${gift ? '이 번호와 한마디를 남긴 세차장 이름을<br><b>ppaxse@gmail.com</b>으로 보내 주세요' : pz ? '배송정보를 보내 주세요<br>확인되면 택배로 보내드려요' : '연락해 주셔야 받을 수 있어요'}</div>
      <div class="pw-b"><button class="pw-copy" type="button">📋 번호 복사</button>${gift
        ? `<a class="pw-mail" href="mailto:ppaxse@gmail.com?subject=${subj}&body=${body}">✉️ 메일 보내기</a>`
        : `<a class="pw-mail" href="${BASE}events.html#round=${m.week}">${pz ? '📦 배송정보 보내기' : '받는 방법 보기'}</a>`}</div>
      <button class="pw-x" type="button">닫기 · [내 정보]에서 다시 볼 수 있어요</button></div>`;
    const done = () => { if(who && sid() === who) SS(wkey(m.week), '1'); };
    const close = () => { done(); ov.remove(); };
    ov.querySelector('.pw-x').onclick = close;
    ov.addEventListener('click', e => { if(e.target === ov) close(); });
    ov.querySelector('.pw-copy').onclick = async e => {
      try { await navigator.clipboard.writeText(m.code); e.target.textContent = '✅ 복사했어요'; } catch(_) { e.target.textContent = m.code; }
    };
    ov.querySelector('.pw-mail').addEventListener('click', gift ? done : close);   // 이벤트 화면 안에서는 주소만 바뀌므로 창을 닫아 줌
    document.body.appendChild(ov);
  }

  const run = () => { dot(); setTimeout(winPopup, 1200); };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
