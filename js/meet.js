// 커뮤니티 · 세차번개 (2026-12-13 Claude)
// 주소: community.html            → 세차번개 목록
//       community.html#new[&p=id] → 번개 열기 (지도에서 오면 세차장이 정해져 있음)
//       community.html#m=<번호>    → 번개 방 (참여자만 대화)
// 서버 규칙(회원만·정원/제한 없음·1개월·2개·약속 시간 12시간 뒤 삭제·신고·차단)은 DB 함수가 지킴 → supabase/meets.sql
(function () {
  const P = window.PPX;
  const $c = document.getElementById('content');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC = {
    pin: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    users: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5"/><path d="M16 4.8a3.2 3.2 0 0 1 0 6.4M18 14.6c1.7.7 2.8 2.6 3 5.4"/></svg>',
    zap: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    plus: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    cam: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    send: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 20 4l-4 16-4-7z"/><path d="m12 13 8-9"/></svg>',
    chev: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    mega: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10v4h3l7 4V6L6 10z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>',
    search: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
    target: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>',
    map: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/></svg>',
    bell: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>',
    bellOff: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/><path d="M4 3.5 20.5 21"/></svg>',
    lock: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };
  const avatar = (car, color, size) => (P && P.carAvatar ? P.carAvatar(car, color, size) : '');

  // ── 시간 표시 (한국 시간) ──
  const KST = 9 * 3600e3;
  const kd = t => new Date(new Date(t).getTime() + KST);
  const ymd = t => kd(t).toISOString().slice(0, 10);
  const hm = t => kd(t).toISOString().slice(11, 16);
  const WK = '일월화수목금토';
  function whenText(s) {
    const today = ymd(Date.now()), d = ymd(s), tmr = ymd(Date.now() + 864e5);
    const day = d === today ? '오늘' : d === tmr ? '내일' : `${+d.slice(5, 7)}/${+d.slice(8)}(${WK[kd(s).getUTCDay()]})`;
    return `${day} ${hm(s)}`;
  }
  const dayLabel = t => { const d = kd(t); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WK[d.getUTCDay()]}요일`; };

  function toast(msg, ms) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), ms || 2600);
  }
  const errText = e => {
    const m = (e && (e.message || String(e))) || '';
    if (/UGC_NEEDED/.test(m)) return '커뮤니티 운영정책에 먼저 동의해 주세요.';
    return P.koError(e);
  };
  function sheet(head, items) {
    return new Promise(res => {
      const bg = document.createElement('div'); bg.className = 'sheet-bg';
      bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${head ? `<div class="hd">${esc(head)}</div>` : ''}${items.map((it, i) => `<button type="button" data-i="${i}" class="${it.danger ? 'danger' : ''}">${esc(it.label)}</button>`).join('')}<button type="button" data-i="-1">닫기</button></div>`;
      const done = v => { bg.remove(); res(v); };
      bg.onclick = e => { if (e.target === bg) done(null); const b = e.target.closest('button[data-i]'); if (b) done(+b.dataset.i < 0 ? null : items[+b.dataset.i].v); };
      document.body.appendChild(bg);
    });
  }

  // 커뮤니티 운영정책 동의 (한마디와 같은 동의: 서버에도 기록)
  async function ensureUgc() {
    if (me && me.ugc) return true;
    const ok = await P.ask('세차번개를 이용하려면 커뮤니티 운영정책에 동의해 주세요.\n\n욕설·혐오·성희롱·광고·사기는 금지되고, 신고가 들어오면 운영자가 확인해서 글을 지우거나 이용을 막을 수 있어요.\n\n약속 시간으로부터 12시간 뒤 대화방의 대화 내용과 공유된 사진은 자동으로 지워져요. 신고된 대화만 확인을 위해 30일 보관해요.', { ok: '동의하고 계속' });
    if (!ok) return false;
    const { error } = await P.db.rpc('ppx_agree_ugc');
    if (error) { toast(errText(error)); return false; }
    P.agreeUgc(); if (me) me.ugc = true;
    return true;
  }
  // limit: 답이 없을 때 기다리는 시간(밀리초). 다시 눌러도 괜찮은 일(참여·닉네임)에만 씀
  async function call(fn, args, limit) {
    const rpc = () => { const q = P.db.rpc(fn, args || {}); return !limit ? q : Promise.race([q, new Promise((_, no) => setTimeout(() => no(new Error('연결이 느려요. 잠시 뒤 다시 눌러 주세요.')), limit))]); };
    let r = await rpc();
    if (r.error && /UGC_NEEDED/.test(r.error.message || '')) {
      if (!(await ensureUgc())) throw new Error('동의가 필요해요.');
      r = await rpc();
    }
    if (r.error) throw r.error;
    return r.data;
  }

  // ── 위 줄 ──
  const $back = document.getElementById('back'), $logo = document.getElementById('logo'), $tt = document.getElementById('tbTitle'), $more = document.getElementById('moreBtn'), $me = document.getElementById('meBtn'), $bell = document.getElementById('bellBtn');
  function topbar(mode, title) {
    const sub = mode !== 'list';
    $back.hidden = !sub; $logo.style.display = sub ? 'none' : ''; $tt.hidden = !sub; $tt.textContent = title || '';
    $more.hidden = mode !== 'room'; $bell.hidden = true; $me.style.display = mode === 'room' ? 'none' : '';
    document.body.classList.toggle('room', mode === 'room' || mode === 'new');
  }
  $back.onclick = () => { if (history.length > 1 && sessionStorage.getItem('ppxMeetNav')) history.back(); else location.hash = ''; };

  let me = null;
  let room = null;   // { id, d(상세), msgs, ch(실시간), urls }

  async function loadMe() {
    try {
      me = await P.me();
      if (me) {
        const { data } = await P.db.from('profiles').select('ugc_agreed_at').eq('id', me.id).maybeSingle();
        me.ugc = !!(data && data.ugc_agreed_at);
      }
    } catch (e) { me = null; }
  }

  // 로그인·가입하고 돌아오면 보던 번개로: 주소의 #부분은 로그인 화면이 넘겨주지 못해서 이 기기에 30분만 적어 둠
  const BACK = 'ppxMeetBack';
  function keepBack() { try { localStorage.setItem(BACK, JSON.stringify({ h: location.hash, t: Date.now() })); } catch (e) {} }
  function takeBack() {
    let b = null;
    try { b = JSON.parse(localStorage.getItem(BACK)); localStorage.removeItem(BACK); } catch (e) {}
    return b && !location.hash && Date.now() - b.t < 30 * 60e3 && /^#(m=\d+|new(&p=\d+)?)$/.test(b.h) ? b.h : '';
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-auth]')) keepBack(); });
  // 방금 가입한 사람이 보던 번개를 잃고 목록으로 온 경우(인증 메일을 다른 앱에서 연 경우 등) 한 번만 안내
  let fromAuth = false;
  function justJoined() { const v = fromAuth; fromAuth = false; return v; }
  const authBtns = join => `<a class="btn ghost" data-auth href="login.html?next=community.html">로그인</a><a class="btn teal" data-auth href="join.html?next=community.html">${join}</a>`;
  function loginCard() {
    return `<div class="empty">${IC.lock}<b>번개는 회원만 열 수 있어요</b>가입하면 번개 열기로 이어져요.</div>
      <div class="auth2">${authBtns('회원가입')}</div>`;
  }

  // ── 라우터 ──
  function route() {
    leaveRoom();
    const h = location.hash.replace(/^#/, '');
    const q = new URLSearchParams(h.replace(/^(new|m=)/, s => s === 'new' ? 'new=1' : s));
    if (h.startsWith('m=')) return showRoom(Number(q.get('m')));
    if (h.startsWith('new')) return showNew(Number(q.get('p')) || null);
    return showList();
  }
  let booted = false;   // 회원 정보를 읽기 전에 주소가 바뀌면 기다렸다가 한 번만 그림 (비회원처럼 그려지거나 두 번 그려지는 것 막기)
  window.addEventListener('hashchange', () => { if (!booted) return; sessionStorage.setItem('ppxMeetNav', '1'); route(); });

  // ── 목록 ──
  let listData = null, listQ = '', listDay = '', listReg = '', pastAll = false;
  async function showList() {
    topbar('list'); window.scrollTo(0, 0); const auth = fromAuth;
    const head = `<h1 class="pg">세차번개</h1><p class="sub">같이 세차할 사람을 모으고, 세차장에서 만나요.</p>`;
    $c.innerHTML = head + '<div class="empty">불러오는 중…</div>';
    let list = [], mine = [];
    try { [list, mine] = await Promise.all([call('meet_list'), me ? call('meet_my') : []]); }
    catch (e) { $c.innerHTML = head + `<div class="empty">${esc(errText(e))}</div>`; return; }
    const openIds = new Set(list.map(x => x.id));
    listData = { list, past: (mine || []).filter(x => !openIds.has(x.id)) };
    $c.innerHTML = head + `
      ${justJoined() ? '<div class="notice">가입을 마쳤어요. 참여하려던 번개를 다시 열어 주세요.</div>' : ''}
      ${list.length ? `<div class="cal" id="cal"></div>
      <div class="fbar"><select id="lReg" aria-label="지역 고르기"></select>
      <div class="srch">${IC.search}<input id="lQ" type="search" placeholder="${me ? '제목·장소·닉네임' : '제목·장소'}" value="${esc(listQ)}" autocomplete="off" enterkeyhint="search" aria-label="세차번개 찾기"></div></div>` : ''}
      <button type="button" class="area-row" id="aRow" hidden></button>
      <div id="lBox"></div>
      ${list.length ? `<button class="fab" type="button" id="fab">${IC.plus}번개 열기</button>` : ''}`;
    drawArea(); tour((mine || []).length);
    if (window.PPX_APPLINK && PPX_APPLINK.pop && !auth && location.hash.length < 2) PPX_APPLINK.pop();
    if (!list.length) { listQ = listDay = listReg = ''; drawList(); return; }   // 번개가 하나도 없으면 날짜·지역·검색 칸 없이 안내만
    document.getElementById('fab').onclick = () => { location.hash = 'new'; };
    const qi = document.getElementById('lQ');
    qi.oninput = () => { listQ = qi.value; drawList(); };
    const rs = document.getElementById('lReg');
    rs.onchange = () => { listReg = rs.value; drawList(); };
    drawReg(); drawCal(); drawList();
  }
  // 세차번개 첫 설명: 이 기기에서 '알겠어요'를 누를 때까지 보임. 번개에 참여해 본 회원에게는 안 보임 (2026-12-25)
  function tour(used) {
    const K = 'ppxTour:community'; try { if (used || localStorage.getItem(K) === '1') return; } catch (e) { return; }
    const sub = $c.querySelector('.sub'); if (!sub) return;
    const car = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M5 28 L10 16 Q11 14 14 14 L42 14 Q45 14 47 17 L53 25 L59 26 Q62 27 62 31 L62 38 L4 38 L4 30 Q4 28 5 28 Z" fill="${c}"/><path d="M13 24l3-6h11v6zM31 18h10l5 6H31z" fill="var(--tw)"/><circle cx="17" cy="38" r="6" fill="var(--tt)"/><circle cx="49" cy="38" r="6" fill="var(--tt)"/></g>`;
    const c = document.createElement('section'); c.className = 'tour'; c.setAttribute('aria-label', '세차번개 설명');
    c.innerHTML = `<b class="tt">세차번개가 뭐예요?</b><p>같이 세차할 사람을 찾는 곳이에요. 구경은 누구나, 참여는 회원만 할 수 있어요.</p><ol>
      <li><svg viewBox="0 0 96 72" aria-hidden="true"><rect x="12" y="11" width="72" height="22" rx="6" fill="var(--tb)" stroke="var(--ta)" stroke-width="2.5"/><rect x="12" y="40" width="72" height="22" rx="6" fill="var(--tb)" opacity=".7"/>${car(17, 13.5, .3, 'var(--ta)')}${car(17, 42.5, .3, 'var(--ts)')}<path d="M42 19h32M42 26h20M42 48h28M42 55h17" stroke="var(--ts)" stroke-width="3" stroke-linecap="round" opacity=".55"/></svg><strong>번개 고르기</strong>장소·시간 확인</li>
      <li><svg viewBox="0 0 96 72" aria-hidden="true">${car(9, 19, .56, 'var(--ta)')}${car(50, 19, .56, 'var(--to)')}<path d="M12 49h72" stroke="var(--ts)" stroke-width="2.5" stroke-linecap="round" opacity=".5"/></svg><strong>참여하기</strong>누르면 바로 돼요</li>
      <li><svg viewBox="0 0 96 72" aria-hidden="true"><path d="M18 12h36a7 7 0 0 1 7 7v9a7 7 0 0 1-7 7H25l-9 7v-8a7 7 0 0 1-5-6v-9a7 7 0 0 1 7-7z" fill="var(--tb)"/><path d="M42 38h36a7 7 0 0 1 7 7v7a7 7 0 0 1-5 6v8l-9-7H42a7 7 0 0 1-7-7v-7a7 7 0 0 1 7-7z" fill="var(--ta)"/><path d="M21 21h29M21 27h18" stroke="var(--ts)" stroke-width="3" stroke-linecap="round" opacity=".55"/><path d="M45 48h30" stroke="var(--tb)" stroke-width="3" stroke-linecap="round"/></svg><strong>대화하기</strong>만날 준비를 해요</li></ol><button class="ok" type="button" data-track="meet-tour-ok">알겠어요</button>`;
    sub.hidden = true; sub.after(c);
    c.querySelector('.ok').onclick = () => { try { localStorage.setItem(K, '1'); } catch (e) {} c.remove(); sub.hidden = false; };
  }
  // 약속 장소의 지역 (예: '인천 남동구', '경기 부천시')
  const SIDO = { 서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종',
    경기도: '경기', 강원도: '강원', 강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북', 경상북도: '경북', 경상남도: '경남', 제주특별자치도: '제주',
    전남광주통합특별시: '전남광주', 광주광역시: '전남광주', 전라남도: '전남광주', 광주: '전남광주', 전남: '전남광주' };
  function regionOf(pl) {
    const t = String((pl && (pl.region || pl.addr)) || '').trim().split(/\s+/);
    if (!t[0]) return '';
    const sd = SIDO[t[0]] || t[0];
    if (sd === '세종') return '세종';
    return t[1] && /(시|군|구)$/.test(t[1]) ? `${sd} ${t[1]}` : sd;
  }
  function drawReg() {
    const rs = document.getElementById('lReg'); if (!rs) return;
    const cnt = {};
    listData.list.forEach(x => { const r = regionOf(x.place); if (r) cnt[r] = (cnt[r] || 0) + 1; });
    const regs = Object.keys(cnt).sort((a, b) => a.localeCompare(b, 'ko'));
    if (listReg && !cnt[listReg]) listReg = '';
    rs.innerHTML = `<option value="">전체 지역</option>` + regs.map(r => `<option value="${esc(r)}"${r === listReg ? ' selected' : ''}>${esc(r)} (${cnt[r]})</option>`).join('');
  }
  // 오늘부터 1개월 뒤까지 날짜 (한국 날짜 'YYYY-MM-DD')
  function monthDays() {
    const t0 = ymd(Date.now()), y = +t0.slice(0, 4), mo = +t0.slice(5, 7), d = +t0.slice(8);
    const dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();   // 다음 달 일수 (31일 → 30일까지인 달은 말일로)
    const lim = new Date(Date.UTC(y, mo, Math.min(d, dim))).toISOString().slice(0, 10);
    const out = [];
    for (let i = 0; i < 40; i++) { const v = ymd(Date.now() + i * 864e5); if (v > lim) break; out.push(v); }
    return out;
  }
  const dayShort = v => { const t = Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8)); return WK[new Date(t).getUTCDay()]; };
  function drawCal() {
    const cal = document.getElementById('cal'); if (!cal) return;
    const cnt = {}; listData.list.forEach(x => { const d = ymd(x.starts_at); cnt[d] = (cnt[d] || 0) + 1; });
    const today = ymd(Date.now());
    let prevMo = '';
    cal.innerHTML = `<button type="button" class="dy all${listDay ? '' : ' on'}" data-d=""><span class="w">&nbsp;</span><b>전체</b><i></i></button>` +
      monthDays().map(v => {
        const w = dayShort(v), mo = v.slice(5, 7), first = mo !== prevMo; prevMo = mo;
        return `<button type="button" class="dy${listDay === v ? ' on' : ''}${w === '일' ? ' sun' : w === '토' ? ' sat' : ''}" data-d="${v}" aria-label="${+mo}월 ${+v.slice(8)}일${cnt[v] ? `, 번개 ${cnt[v]}개` : ''}">
          <span class="w">${v === today ? '오늘' : first && v !== today ? `${+mo}월` : w}</span><b>${+v.slice(8)}</b><i>${cnt[v] ? `<em>${cnt[v]}개</em>` : ''}</i></button>`;
      }).join('');
    cal.querySelectorAll('.dy').forEach(b => b.onclick = () => { listDay = listDay === b.dataset.d ? '' : b.dataset.d; drawCal(); drawList(); });
    const on = cal.querySelector('.dy.on'); if (on && listDay) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  function drawList() {
    const box = document.getElementById('lBox'); if (!box) return;
    const q = listQ.trim().toLowerCase();
    const hit = x => !q || [x.title, x.host_nick, x.place && x.place.name, x.place && x.place.addr].some(s => String(s || '').toLowerCase().includes(q));
    const list = listData.list.filter(x => hit(x) && (!listDay || ymd(x.starts_at) === listDay) && (!listReg || regionOf(x.place) === listReg));
    const isFull = x => !!x.cap && x.n >= x.cap && !x.joined && !x.mine;   // 내가 들어간 번개는 자리가 차도 위에 둠
    list.sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));   // 모집 중: 가까운 날짜가 위
    const isMy = x => x.joined || x.mine, my = list.filter(isMy);
    const live = list.filter(x => !isMy(x) && started(x)), open = list.filter(x => !isMy(x) && !started(x) && !isFull(x)), full = list.filter(x => isFull(x) && !started(x));
    if (!listData.list.length) {
      box.innerHTML = `<div class="empty first">${IC.zap}<b>지금 모집 중인 번개가 없어요</b>
        <ol class="steps"><li><i>1</i>시간·장소 정하기</li><li><i>2</i>함께할 사람 모으기</li><li><i>3</i>세차장에서 만나기</li></ol>
        <a class="btn teal" href="#new">${me ? '첫 번개 열기' : '가입하고 첫 번개 열기'}</a><a class="btn ghost" href="map.html">세차장 지도 보기</a></div>` + pastHtml(q);
      bindPast(); return;
    }
    let html = my.length ? `<div class="sec">내가 참여 중인 번개 <span class="mut">${my.length}개</span></div><div class="rows">` + my.map(x => row(x)).join('') + '</div>' : '';
    if (!my.length || open.length || full.length || live.length) html += `<div class="sec">${listReg ? esc(listReg) + ' ' : ''}${listDay ? `${+listDay.slice(5, 7)}월 ${+listDay.slice(8)}일 번개` : '모집 중인 번개'}${open.length ? ` <span class="mut">${open.length}개</span>` : ''}</div>`;
    if (!list.length) {
      html += `<div class="empty">${IC.zap}<b>${q ? '찾는 번개가 없어요' : `선택한 ${[listDay && '날짜', listReg && '지역'].filter(Boolean).join('·')}에 모집 중인 번개가 없어요`}</b><button type="button" class="btn ghost" id="lAll">전체 번개 보기</button></div>`;
    } else {
      if (open.length) html += '<div class="rows">' + open.map(x => row(x)).join('') + '</div>';
      else if (full.length || live.length) html += '<div class="empty">지금 모집 중인 번개가 없어요.</div>';
      if (full.length) html += `<div class="sec">자리가 다 찬 번개 <span class="mut">${full.length}개</span></div><div class="rows">` + full.map(x => row(x)).join('') + '</div>';
      if (live.length) html += `<div class="sec">진행 중인 번개 <span class="mut">${live.length}개</span></div><div class="rows">` + live.map(x => row(x)).join('') + '</div>';
    }
    box.innerHTML = html + pastHtml(q);
    const la = document.getElementById('lAll'); if (la) la.onclick = () => { listQ = listDay = listReg = ''; document.getElementById('lQ').value = ''; drawReg(); drawCal(); drawList(); };
    bindPast();
  }
  // 내 번개(지난·취소): 맨 아래 한 줄로 접어 두고, 누르면 최근 것부터
  function pastHtml(q) {
    let html = '';
    if (!listDay && !q && !listReg && listData.past.length) {
      const off = x => x.status === 'canceled' ? 1 : 0;   // 끝난 번개가 먼저, 취소된 번개는 그 아래 (취소된 앞날 번개가 맨 위에 오던 것 고침)
      const past = listData.past.slice().sort((a, b) => off(a) - off(b) || new Date(b.starts_at) - new Date(a.starts_at));
      html += `<button type="button" class="more-past" id="pMore" aria-expanded="${pastAll}"><span>지난 번개 ${past.length}개 ${pastAll ? '접기' : '보기'}</span>${IC.chev}</button>`;
      if (pastAll) html += '<div class="rows">' + past.map(x => row(x, x.status === 'canceled' ? '취소됨' : '끝남')).join('') + '</div>';
    }
    return html;
  }
  function bindPast() {
    const pm = document.getElementById('pMore'); if (pm) pm.onclick = () => { pastAll = !pastAll; drawList(); };
  }
  // 약속 시간이 지나면 '진행 중', 2시간이 지나면 새로 참여할 수 없음 (서버 meet_join 도 같은 규칙, 2026-12-24)
  const started = x => new Date(x.starts_at) <= Date.now(), late = x => new Date(x.starts_at) <= Date.now() - 2 * 3600e3;
  const seatText = x => x.cap ? `${x.n}/${x.cap}명 · ${x.cap - x.n}자리 남음` : `${x.n}명 · 제한 없음`;
  const LOCK = `<i class="lk" role="img" aria-label="비밀방">${IC.lock}</i>`;   // 비밀방 표시: 제목 앞 작은 자물쇠
  function row(x, off) {
    const full = x.cap && x.n >= x.cap, live = !off && started(x), out = live && late(x) && !x.joined && !x.mine, soon = !off && !live && new Date(x.starts_at) - Date.now() < 3 * 3600e3;
    const tag = off ? `<span class="tag off">${off}</span>` : x.mine ? '<span class="tag host">내 번개</span>' : x.joined ? '<span class="tag me">참여 중</span>' : '', on = live ? '<span class="tag on">진행 중</span>' : '';
    const pn = (x.place && x.place.name) || x.place_name || '', rg = regionOf(x.place);
    return `<a class="row${(full || out) && !x.joined && !x.mine ? ' isfull' : ''}" href="#m=${x.id}">
      <div class="r1"><span class="tt">${on}${tag}${x.locked ? LOCK : ''}${esc(x.title)}</span>${x.host_nick ? `<span class="hn">${esc(x.host_nick)}</span>` : ''}</div>
      <div class="r2"><span class="wh"><span class="${soon ? 'soon' : ''}">${esc(whenText(x.starts_at))}</span>${pn ? ` · ${esc(pn)}` : ''}</span></div>${off ? '' : `
      <div class="r3"><span>${esc(rg)}</span><span class="${full || out ? 'full' : 'st'}">${out ? `${x.n}명 · 참여 마감` : full ? `${x.n}/${x.cap}명 · 자리 없음` : seatText(x)}</span></div>`}</a>`;
  }

  // ── 동네 번개 알림 (2026-12-24) ── 직접 고른 동네에 번개가 열리면 알림. 위치는 쓰지 않음. 보내는 규칙은 supabase/meets_area.sql
  let areas = null;
  async function drawArea() {
    if (me && !areas) { try { areas = await call('meet_area_get'); } catch (e) { return; } }
    const b = document.getElementById('aRow'); if (!b) return;
    const has = !!(me && areas.length), off = has && !(PU && PU.on());
    b.innerHTML = `${off ? IC.bellOff : IC.bell}<span><b>동네 번개 알림</b><small>${!has ? '고른 동네에 번개가 열리면 알려 드려요' : esc(areas[0]) + (areas.length > 1 ? ` 외 ${areas.length - 1}곳` : '') + (off ? ' · 이 기기는 알림이 꺼져 있어요' : '')}</small></span><em>${has ? '바꾸기' : '동네 고르기'}</em>`;
    b.hidden = false; b.onclick = areaSheet;
  }
  function loadRegions() {
    if (window.WW_REGIONS) return Promise.resolve();
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/ww-regions.js?v=20261120a'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('동네 목록을 불러오지 못했어요. 잠시 후 다시 눌러 주세요.')); }; document.head.appendChild(s); });
  }
  async function areaSheet() {
    if (!me) {
      if (await P.ask('고른 동네에 번개가 열리면 휴대폰으로 알려 드려요.\n회원만 쓸 수 있고, 가입은 무료예요.', { title: '동네 번개 알림', ok: '가입하기', cancel: '닫기' })) { keepBack(); location.href = 'join.html?next=community.html'; }
      return;
    }
    try { await loadRegions(); } catch (e) { return toast(errText(e)); }
    if (document.getElementById('aSd')) return;
    const all = window.WW_REGIONS.map(x => x[0]), sds = [...new Set(all.map(x => x.split(' ')[0]))].sort((a, b) => a.localeCompare(b, 'ko'));
    let pick = areas.slice(), home = '';
    if (!pick.length) { try { home = await P.getHome() || ''; } catch (e) {} if (all.includes(home)) pick = [home]; }   // 지도에서 정한 기본 지역이 있으면 미리 골라 둠
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet ar" role="dialog" aria-modal="true" aria-label="동네 번개 알림"><h2>동네 번개 알림</h2>
      <p>고른 동네에 번개가 열리면 알려 드려요. 하루에 5개까지만 보내고, 밤 12시부터 아침 6시까지는 모아 두었다가 아침에 보내요.</p>
      <div class="chips" id="aPick"></div>
      <div class="row2"><select class="inp" id="aSd" aria-label="시·도"><option value="">시·도</option>${sds.map(s => `<option>${esc(s)}</option>`).join('')}</select><select class="inp" id="aGu" aria-label="시·군·구" disabled><option value="">시·군·구</option></select></div>
      <div class="err" id="aErr" role="alert"></div>
      <div class="row2"><button type="button" class="btn ghost" id="aC">닫기</button><button type="button" class="btn teal" id="aO"></button></div></div>`;
    document.body.appendChild(bg);
    const q = s => bg.querySelector(s), sd = q('#aSd'), gu = q('#aGu'), err = q('#aErr'), ok = q('#aO');
    const same = () => pick.length === areas.length && pick.every(x => areas.includes(x));
    const draw = () => {
      q('#aPick').innerHTML = pick.length ? pick.map((x, i) => `<button type="button" data-i="${i}" aria-label="${esc(x)} 빼기">${esc(x)}${x.includes(' ') || x === '세종' ? '' : ' 전체'}<i aria-hidden="true">✕</i></button>`).join('') : '<span>아래에서 동네를 골라 주세요. 5곳까지 고를 수 있어요.</span>';
      q('#aPick').querySelectorAll('button').forEach(b => b.onclick = () => { pick.splice(+b.dataset.i, 1); err.textContent = ''; draw(); });
      const need = pick.length && PU && PU.supported && !PU.on();
      ok.textContent = need ? '저장하고 알림 켜기' : !pick.length && areas.length ? '동네 알림 끄기' : '저장'; ok.disabled = !need && same();
    };
    const add = v => { err.textContent = ''; if (pick.includes(v)) err.textContent = '이미 고른 동네예요.'; else if (pick.length >= 5) err.textContent = '5곳까지 고를 수 있어요. 하나를 빼고 골라 주세요.'; else pick.push(v); draw(); };
    sd.onchange = () => {
      const s = sd.value, list = all.filter(x => x.startsWith(s + ' ')).map(x => x.slice(s.length + 1)).sort((a, b) => a.localeCompare(b, 'ko'));
      gu.disabled = !s || !list.length;
      gu.innerHTML = '<option value="">시·군·구</option>' + (s && list.length ? `<option value="*">${esc(s)} 전체</option>` : '') + list.map(x => `<option>${esc(x)}</option>`).join('');
      if (s && !list.length) { add(s); sd.value = ''; }   // 세종
    };
    gu.onchange = () => { if (gu.value) add(gu.value === '*' ? sd.value : sd.value + ' ' + gu.value); gu.value = ''; };
    draw();
    const close = backable(() => bg.remove());
    q('#aC').onclick = close; bg.onclick = e => { if (e.target === bg) close(); };
    ok.onclick = async () => {
      ok.disabled = true; err.textContent = '';
      try { areas = await call('meet_area_set', { p_regions: pick }, 12000); } catch (e) { err.textContent = errText(e); ok.disabled = false; return; }
      close();
      if (!areas.length) toast('동네 번개 알림을 껐어요.');
      else if (!PU || !PU.supported) await P.ask('고른 동네는 저장했어요. 그런데 지금 화면에서는 알림을 받을 수 없어요.\n휴대폰의 빡세 앱에서 같은 계정으로 들어가면 알림을 켤 수 있어요.', { title: '알림은 앱에서 켜 주세요', cancel: false });
      else if (PU.on()) toast('저장했어요. 번개가 열리면 알려 드릴게요.');
      else await pushOn(drawArea);
      drawArea();
    };
  }

  // ── 지도 팝업: 약속 장소 정하기 / 보기 ──
  const KIND = { self: '셀프세차', hand: '손세차', notouch: '노터치', auto: '자동세차', detail: '디테일링샵' };
  const kindText = p => [...new Set([p.type, ...(p.types || [])])].map(k => KIND[k]).filter(Boolean).join('·');
  let naverP = null;
  function loadNaver() {
    if (window.naver && naver.maps && naver.maps.Service) return Promise.resolve();
    if (naverP) return naverP;
    naverP = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=ts4h2dbzz2&submodules=geocoder';
      s.onload = () => (window.naver && naver.maps ? ok() : no(new Error('지도를 불러오지 못했어요.')));
      s.onerror = () => { naverP = null; no(new Error('지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); };
      document.head.appendChild(s);
    });
    return naverP;
  }
  const geocode = q => new Promise(res => {
    try { naver.maps.Service.geocode({ query: q }, (st, r) => { const a = st === naver.maps.Service.Status.OK && r.v2 && r.v2.addresses && r.v2.addresses[0]; res(a ? { lat: +a.y, lng: +a.x, addr: a.roadAddress || a.jibunAddress } : null); }); }
    catch (e) { res(null); }
  });
  const revgeo = (lat, lng) => new Promise(res => {
    try {
      naver.maps.Service.reverseGeocode({ coords: new naver.maps.LatLng(lat, lng), orders: 'roadaddr,addr' }, (st, r) => {
        if (st !== naver.maps.Service.Status.OK) return res('');
        const v = r.v2 && r.v2.address; res((v && (v.roadAddress || v.jibunAddress)) || '');
      });
    } catch (e) { res(''); }
  });
  // mode 'pick': 고른 장소를 돌려줌 { place } 또는 { spot }  /  mode 'view': 정해진 장소('여기!')만 보여 줌
  function mapSheet(opt) {
    return new Promise(async resolve => {
      const view = opt.mode === 'view';
      const bg = document.createElement('div'); bg.className = 'mp-bg';
      bg.innerHTML = `<div class="mp" role="dialog" aria-modal="true" aria-label="${view ? '약속 장소 지도' : '약속 장소 정하기'}">
        <div class="mp-hd"><b>${view ? '약속 장소' : '약속 장소 정하기'}</b><button type="button" class="mp-x" aria-label="닫기">✕</button></div>
        ${view ? '' : `<form class="mp-q" autocomplete="off"><input type="search" placeholder="세차장 이름·주소로 찾기" enterkeyhint="search" aria-label="장소 찾기"><button type="submit">찾기</button></form><div class="mp-res" hidden></div>`}
        <div class="mp-map"><div id="mpMap"></div><button type="button" class="mp-me" aria-label="내 위치로">${IC.target}</button>
          ${view ? '' : '<div class="mp-tip">세차장 핀을 누르거나, 빡세에 없는 곳은 지도를 눌러 핀을 꽂아요</div>'}</div>
        <div class="mp-card" hidden></div></div>`;
      document.body.appendChild(bg); document.body.style.overflow = 'hidden';
      const close = v => { bg.remove(); document.body.style.overflow = ''; resolve(v || null); };
      bg.querySelector('.mp-x').onclick = () => close(null);
      bg.onclick = e => { if (e.target === bg) close(null); };
      const card = bg.querySelector('.mp-card'), tip = bg.querySelector('.mp-tip');
      try { await loadNaver(); } catch (e) { bg.querySelector('#mpMap').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      const N = window.naver && naver.maps;
      const cur = opt.current;
      if (!N) {   // 지도 인증 실패 등: 지도 없이 장소 정보만
        bg.querySelector('#mpMap').innerHTML = '<div class="empty">지도를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</div>';
        if (view) { card.hidden = false; card.innerHTML = `<div class="nm">${esc(cur.name)}</div><div class="ad">${esc(cur.addr || '')}</div>${navLinks(cur)}`; }
        return;
      }
      const map = new N.Map('mpMap', { center: new N.LatLng(cur && cur.lat ? cur.lat : 37.5666, cur && cur.lng ? cur.lng : 126.9784), zoom: cur && cur.lat ? 16 : 12,
        scaleControl: false, mapDataControl: false, logoControlOptions: { position: N.Position.BOTTOM_LEFT } });
      const here = (pos, label) => new N.Marker({ position: pos, map, zIndex: 300,
        icon: { content: `<div class="mk-here"><span>${esc(label || '여기!')}</span></div>`, anchor: new N.Point(28, 44) } });
      let meMk = null;
      const meBtn = bg.querySelector('.mp-me');
      meBtn.onclick = async () => {
        if (!navigator.geolocation) return toast('이 기기에서는 내 위치를 쓸 수 없어요.');
        if (meBtn.classList.contains('finding')) return;   // 찾는 중에 또 눌러도 한 번만
        const picked = !card.hidden;
        meBtn.classList.add('finding'); toast('내 위치를 찾고 있어요…');
        try {
          const p = await ppxFindPos([6000, 12000]);
          if (!bg.isConnected) return;   // 그 사이 창을 닫음
          const ll = new N.LatLng(p.coords.latitude, p.coords.longitude);
          if (meMk) meMk.setPosition(ll); else meMk = new N.Marker({ position: ll, map, zIndex: 200, icon: { content: '<div class="mk-me"></div>', anchor: new N.Point(9, 9) } });
          if (picked || card.hidden) { map.setCenter(ll); map.setZoom(15); }   // 찾는 사이 장소를 골랐으면 그 자리 그대로
        } catch (e) { if (bg.isConnected) toast(ppxPosErr(e) + '.', 4000); }
        meBtn.classList.remove('finding');
      };
      if (view) {
        card.hidden = false;
        card.innerHTML = `<div class="nm">${esc(cur.name)}</div><div class="ad">${esc(cur.addr || '')}</div>${navLinks(cur)}`;
        try { here(new N.LatLng(cur.lat, cur.lng)); } catch (e) {}
        return;
      }
      // 처음 위치: 고른 곳 → 내가 정한 동네 → 서울
      if (!(cur && cur.lat)) {
        try { const reg = await P.getHome(); if (reg) { const g = await geocode(reg); if (g) { map.setCenter(new N.LatLng(g.lat, g.lng)); map.setZoom(14); } } } catch (e) {}
      }
      // 세차장 핀: 보이는 곳 안의 세차장만 DB에서 받음
      const mks = new Map(); let pin = null, tm = 0;
      const choosePlace = p => {
        if (pin) { pin.setMap(null); pin = null; }
        mks.forEach((m, id) => m.setIcon(dot(id === p.id ? p.name : '')));
        if (tip) tip.hidden = true;
        card.hidden = false;
        card.innerHTML = `<div class="nm">${esc(p.name)}${kindText(p) ? ` <span class="kd">${esc(kindText(p))}</span>` : ''}</div><div class="ad">${esc(p.addr || p.region || '')}</div><button type="button" class="btn teal" id="mpOk">여기로 정하기</button>`;
        card.querySelector('#mpOk').onclick = () => close({ place: { id: p.id, type: p.type, types: p.types, name: p.name, addr: p.addr, region: p.region, lat: p.lat, lng: p.lng } });
      };
      const dot = label => ({ content: `<div class="mk-wash${label ? ' on' : ''}">${label ? `<span>${esc(label)}</span>` : ''}</div>`, anchor: label ? new N.Point(10, 10) : new N.Point(8, 8) });
      const loadPins = () => {
        clearTimeout(tm);
        tm = setTimeout(async () => {
          if (map.getZoom() < 13) return;
          const b = map.getBounds(), c = map.getCenter();
          const km = Math.min(8, Math.max(1, (b.getNE().lat() - b.getSW().lat()) * 111 / 2 + 0.3));
          let rows = [];
          try { rows = await P.nearPlaces(c.lat(), c.lng(), km); } catch (e) { return; }
          rows.forEach(p => {
            if (mks.has(p.id) || p.lat == null) return;
            const m = new N.Marker({ position: new N.LatLng(p.lat, p.lng), map, icon: dot(''), zIndex: 100 });
            N.Event.addListener(m, 'click', () => choosePlace(p));
            mks.set(p.id, m);
          });
        }, 250);
      };
      N.Event.addListener(map, 'idle', loadPins); loadPins();
      // 빡세에 없는 곳: 지도를 눌러 핀
      const chooseSpot = async (lat, lng, addr) => {
        mks.forEach(m => m.setIcon(dot('')));
        if (pin) pin.setPosition(new N.LatLng(lat, lng)); else pin = here(new N.LatLng(lat, lng));
        if (tip) tip.hidden = true;
        card.hidden = false;
        card.innerHTML = `<div class="ad">빡세 지도에 없는 곳 · 지도를 다시 누르면 옮겨요</div><div class="nm" id="mpAd">${esc(addr || '주소 찾는 중…')}</div>
          <input class="inp" id="mpNm" maxlength="40" placeholder="장소 이름 (예: OO마트 주차장, OO셀프세차)">
          <button type="button" class="btn teal" id="mpOk">여기로 정하기</button><div class="err" id="mpErr"></div>`;
        const a = addr || await revgeo(lat, lng);
        const ad = card.querySelector('#mpAd'); if (ad) ad.textContent = a || '주소를 찾지 못했어요 (이름은 꼭 적어 주세요)';
        card.querySelector('#mpOk').onclick = () => {
          const nm = card.querySelector('#mpNm').value.trim();
          if (nm.length < 2) { card.querySelector('#mpErr').textContent = '장소 이름을 2글자 이상 적어 주세요.'; return; }
          close({ spot: { name: nm, addr: a || '', lat, lng } });
        };
      };
      N.Event.addListener(map, 'click', e => chooseSpot(e.coord.lat(), e.coord.lng()));
      if (cur && cur.lat) { if (cur.id) choosePlace(cur); else chooseSpot(cur.lat, cur.lng, cur.addr); }
      // 찾기: 빡세 세차장 먼저, 없으면 주소로 이동
      const form = bg.querySelector('.mp-q'), res = bg.querySelector('.mp-res'), qi = form.querySelector('input');
      if (opt.query) qi.value = opt.query;
      const search = async () => {
        const v = qi.value.trim(); if (v.length < 2) return;
        res.hidden = false; res.innerHTML = '<div class="h">찾는 중…</div>';
        let list = []; try { list = await P.searchPlaces(v, 8); } catch (e) {}
        const g = await geocode(v);
        res.innerHTML = (list.length ? list.map(p => `<button type="button" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.addr || p.region || '')}</span></button>`).join('') : '')
          + (g ? `<button type="button" data-g="1"><b>주소로 이동: ${esc(g.addr || v)}</b><span>빡세에 없는 곳이면 여기서 핀을 꽂아요</span></button>` : '')
          || '<div class="h">찾는 곳이 없어요. 지도를 움직여 직접 눌러 주세요.</div>';
        res.querySelectorAll('button[data-id]').forEach(b => b.onclick = () => {
          const p = list.find(x => x.id === +b.dataset.id); res.hidden = true;
          choosePlace(p);
          try { if (p.lat != null) { map.setCenter(new N.LatLng(p.lat, p.lng)); map.setZoom(16); } } catch (e) {}
        });
        const gb = res.querySelector('button[data-g]');
        if (gb) gb.onclick = () => { res.hidden = true; chooseSpot(g.lat, g.lng, g.addr); try { map.setCenter(new N.LatLng(g.lat, g.lng)); map.setZoom(17); } catch (e) {} };
      };
      form.onsubmit = e => { e.preventDefault(); qi.blur(); search(); };
      if (opt.query) search();
    });
  }

  // 정원 고르기 (열기·바꾸기 화면에서 같이 씀). min = 지금 있는 사람 수
  const capHtml = c => `<div class="cnt"><button type="button" id="capM" aria-label="한 명 줄이기">−</button><input class="inp" id="fCap" type="number" inputmode="numeric" min="2" max="99" value="${c || ''}"${c ? '' : ' disabled'}><button type="button" id="capP" aria-label="한 명 늘리기">+</button>
        <label class="nolim"><input type="checkbox" id="fNoCap"${c ? '' : ' checked'}> 제한 없음</label></div>`;
  function capBind(root, min, hint, change) {
    const q = i => root.querySelector('#' + i), cap = q('fCap'), no = q('fNoCap'), set = v => { cap.value = v; if (change) change(); };
    const sync = () => { cap.disabled = q('capM').disabled = q('capP').disabled = no.checked; q('capH').textContent = no.checked ? '시간 되는 사람 누구나 들어올 수 있어요.' : hint; };
    q('capM').onclick = () => set(Math.max(min, (+cap.value || min) - 1));
    q('capP').onclick = () => set(Math.min(99, (+cap.value || 1) + 1));
    cap.oninput = () => { if (change) change(); };
    no.onchange = () => { sync(); set(no.checked ? '' : Math.max(4, min)); };
    sync();
    return () => no.checked ? null : parseInt(cap.value, 10) || 0;
  }
  const capBad = (c, min) => c === null ? '' : c < min ? (min > 2 ? `지금 ${min}명이 있어서 ${min}명보다 적게는 줄일 수 없어요.` : '정원을 2명 이상으로 정하거나 \'제한 없음\'을 골라 주세요.') : c > 99 ? '정원은 99명까지 정할 수 있어요. 더 많으면 \'제한 없음\'을 골라 주세요.' : '';
  // 비밀방 비밀번호: 숫자 4자리
  const pinBad = v => !/^\d{4}$/.test(v) ? '비밀번호를 숫자 4자리로 적어 주세요.' : /^(\d)\1{3}$/.test(v) || v === '1234' || v === '4321' ? '1234나 0000처럼 쉬운 번호는 쓸 수 없어요.' : '';
  const PIN_IN = 'class="inp pin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000"';
  const digits = el => { el.addEventListener('input', () => { el.value = el.value.replace(/\D/g, '').slice(0, 4); }); };

  // ── 번개 열기 ──
  async function showNew(placeId) {
    topbar('new', '세차번개 열기'); window.scrollTo(0, 0);
    if (!me) { $c.innerHTML = loginCard(); return; }
    let where = null;   // { id, name, addr, region, lat, lng } (세차장) 또는 { name, addr, lat, lng } (핀)
    if (placeId) {
      const { data } = await P.db.from('places').select('id,name,addr,region,lat,lng').eq('id', placeId).eq('status', 'approved').maybeSingle();
      where = data || null;
    }
    const today = ymd(Date.now());
    const days = monthDays().map((v, i) => ({ v, l: i === 0 ? '오늘' : i === 1 ? '내일' : `${+v.slice(5, 7)}/${+v.slice(8)}(${dayShort(v)})` }));
    const times = []; for (let h = 0; h < 24; h++) for (const m of ['00', '30']) times.push(`${String(h).padStart(2, '0')}:${m}`);
    const nowHm = hm(Date.now()), defStart = times.find(t => t > nowHm) || '23:30';
    const opt = (arr, sel) => arr.map(t => `<option value="${t.v || t}"${(t.v || t) === sel ? ' selected' : ''}>${t.l || t}</option>`).join('');
    $c.innerHTML = `
      <div class="fld"><label class="l">약속 장소</label><div id="placeBox"></div></div>
      <div class="fld"><label class="l" for="fTitle">제목</label><input class="inp" id="fTitle" maxlength="40" placeholder="예) 퇴근하고 셀프세차 같이 해요"><div class="h">2~40글자</div></div>
      <div class="fld"><label class="l">약속 날짜·시간</label><div class="row2"><select class="inp" id="fDay" aria-label="날짜">${opt(days, today)}</select><select class="inp" id="fStart" aria-label="약속 시간">${opt(times, defStart)}</select></div><div class="h">오늘부터 1개월 뒤까지 열 수 있어요.</div></div>
      <div class="fld"><label class="l" for="fCap">정원 (나 포함)</label>${capHtml(4)}<div class="h" id="capH"></div></div>
      <div class="fld lockf"><button type="button" class="sw-row" role="switch" aria-checked="false" id="fLock"><span><b>비밀방으로 열기</b><small>비밀번호를 아는 사람만 들어올 수 있어요</small></span><i class="sw"></i></button>
        <div id="fPinBox" hidden><label class="l" for="fPin">비밀번호 (숫자 4자리)</label><input ${PIN_IN} id="fPin"><div class="h">목록에는 제목·시간·동네·인원만 보여요. 장소 이름과 소개는 들어온 사람만 볼 수 있어요.</div></div></div>
      <div class="fld"><label class="l" for="fBody">소개 <span class="mut">(선택)</span></label><textarea class="inp" id="fBody" maxlength="300" placeholder="예) 철분제거 같이 해요. 초보 환영, 개인 용품 챙겨 오세요."></textarea></div>
      <div class="fld"><label class="l" for="fNick">이 번개에서 쓸 닉네임</label><input class="inp" id="fNick" maxlength="20" autocomplete="off" value="${esc(myNick())}"></div>
      <button class="btn teal" type="button" id="fGo">번개 열기</button><div class="err" id="fErr"></div>`;
    const startSel = document.getElementById('fStart');
    const getCap = capBind($c, 2, '2명부터, 방장이 정해요.');
    const lk = document.getElementById('fLock'), pin = document.getElementById('fPin'); let lock = false; digits(pin);
    lk.onclick = () => { lock = !lock; lk.setAttribute('aria-checked', String(lock)); document.getElementById('fPinBox').hidden = !lock; if (lock) pin.focus(); };
    const box = document.getElementById('placeBox');
    const openMap = async q => { const r = await mapSheet({ mode: 'pick', current: where, query: q }); if (r) { where = r.place || r.spot; drawPlace(); } };
    const drawPlace = () => {
      if (where) {
        box.innerHTML = `<div class="pick">${IC.pin}<div><div class="nm">${esc(where.name)}${where.id ? '' : ' <span class="tag off">빡세에 없는 곳</span>'}</div><div class="ad">${esc(where.addr || where.region || '')}</div></div><button type="button" id="pChange">바꾸기</button></div>`;
        document.getElementById('pChange').onclick = () => { where = null; drawPlace(); };
      } else {
        box.innerHTML = `<div class="pq"><input class="inp" id="pQ" placeholder="세차장 이름이나 동네로 찾기" autocomplete="off"><button type="button" class="mapbtn" id="pMap">${IC.map}지도</button></div><div id="pRes"></div>`;
        document.getElementById('pMap').onclick = () => openMap(document.getElementById('pQ').value.trim());
        const qi = document.getElementById('pQ'), res = document.getElementById('pRes'); let tm = 0;
        qi.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
          const v = qi.value.trim(); if (v.length < 2) { res.innerHTML = ''; return; }
          try {
            const list = await P.searchPlaces(v, 12);
            res.innerHTML = (list.length ? `<div class="res">${list.map(p => `<button type="button" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.addr || p.region || '')}</span></button>`).join('')}</div>` : '')
              + `<button type="button" class="miss" id="pMiss">${list.length ? '찾는 곳이 없나요?' : '빡세 지도에 없는 곳이에요.'} <b>지도에서 핀을 꽂아 정하기</b></button>`;
            res.querySelectorAll('.res button').forEach(b => b.onclick = () => { where = list.find(x => x.id === +b.dataset.id); drawPlace(); });
            document.getElementById('pMiss').onclick = () => openMap(v);
          } catch (e) { res.innerHTML = `<div class="err">${esc(errText(e))}</div>`; }
        }, 250); };
      }
    };
    drawPlace();
    document.getElementById('fGo').onclick = async () => {
      const err = document.getElementById('fErr'), go = document.getElementById('fGo'); err.textContent = '';
      const title = document.getElementById('fTitle').value.trim(), body = document.getElementById('fBody').value.trim();
      const day = document.getElementById('fDay').value, c = getCap();
      if (!where) return (err.textContent = '약속 장소를 정해 주세요.');
      if (title.length < 2) return (err.textContent = '제목을 2글자 이상 적어 주세요.');
      if (capBad(c, 2)) return (err.textContent = capBad(c, 2));
      if (lock && pinBad(pin.value)) return (err.textContent = pinBad(pin.value));
      const nick = document.getElementById('fNick').value.replace(/\s+/g, ' ').trim(), nb = nickBad(nick);
      if (nb) return (err.textContent = nb);
      const s = new Date(`${day}T${startSel.value}:00+09:00`);
      if (s.getTime() < Date.now() - 5 * 60e3) return (err.textContent = '약속 시간이 이미 지났어요. 시간을 다시 골라 주세요.');
      if (!(await P.ask('번개를 열기 전에 확인해 주세요.\n\n• 번개는 하루에 3개까지만 열 수 있어요.\n' + (lock ? '• 제목·시간·동네는 회원이 아닌 사람도 볼 수 있어요. 장소와 소개, 대화는 안 보여요.\n• 비밀방은 나중에 공개방으로 바꿀 수 없어요.' : '• 제목·소개·장소·시간은 회원이 아닌 사람도 볼 수 있어요. 닉네임과 대화는 안 보여요.') + '\n• 정보를 잘못 입력하고 열어도, 날짜·시간·장소·정원은 대화방에서 바꿀 수 있어요.\n• 대화 내용과 사진은 약속 시간으로부터 12시간 뒤 모두 사라져요. (예: 토요일 오전 10시에 모이면 → 토요일 밤 10시에 사라져요)\n• 모르는 사람에게는 연락처·계좌번호를 알려 주지 마세요. 돈을 먼저 보내 달라는 말은 사기일 수 있어요.\n• 욕설·광고·사기는 신고되면 이용이 막힐 수 있어요.', { ok: '확인' }))) return;
      go.disabled = true;
      try {
        const id = await call(lock ? 'meet_create_locked' : 'meet_create', {
          p_place: where.id || null, p_spot_name: where.id ? null : where.name, p_spot_addr: where.id ? null : where.addr,
          p_lat: where.id ? null : where.lat, p_lng: where.id ? null : where.lng,
          p_title: title, p_body: body, p_start: s.toISOString(), p_cap: c, p_nick: nick, ...(lock ? { p_pin: pin.value } : {}) });
        history.replaceState(null, '', '#m=' + id); await route();
        if (lock && room && room.id === id) invite();
      } catch (x) { err.textContent = errText(x); go.disabled = false; }
    };
  }

  // ── 알림 (js/push.js) ── 방에 들어올 때 꺼져 있으면 종을 짚어 알려 줌(2026-12-25). 안 켜도 그대로 쓸 수 있음. 나중에는 ⋯ 에서 켜고 끔
  const PU = window.PPXPush;
  const PUSH_HOW = !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? '주소창 왼쪽의 자물쇠(또는 설정) 모양을 누르고 알림을 허용으로 바꿔 주세요.\n\n바꾼 뒤에는 이 화면을 새로 고쳐 주세요. 그래도 안 되면 Windows 설정 → 시스템 → 알림에서 쓰는 브라우저가 켜져 있는지 봐 주세요.'
    : '휴대폰 설정 → 애플리케이션 → 빡세 → 알림을 켜 주세요.\n인터넷 앱으로 보고 있다면 빡세 대신 그 앱(삼성 인터넷, 크롬)을 골라 주세요.\n\n바꾼 뒤에는 앱을 완전히 닫았다가 다시 열어 주세요.';
  // 알림 켜기 결과를 이용자에게 알림. true = 켜짐
  async function pushed(r, id) {
    if (r === 'on') { toast('알림을 켰어요. 글이 연달아 오면 한 번만 울리고 조용히 쌓여요.', 3600); return true; }
    if (r === 'fail') { toast('알림을 켜지 못했어요. 잠시 후 다시 눌러 주세요.'); return false; }
    if (PU.native()) {
      if (r === 'no') { if (await P.ask('휴대폰 설정에서 빡세 알림이 꺼져 있어요.\n설정을 열어 알림을 켜고 돌아와 주세요.', { title: '알림이 꺼져 있어요', ok: '설정 열기', cancel: '나중에' })) { const v = await PU.settings(id); if (v !== 'no') return pushed(v, id); } }
      else toast('알림을 켜지 않았어요. 종을 누르면 다시 켤 수 있어요.');
      return false;
    }
    // 삼성 인터넷(31 확인)으로 열린 앱은 휴대폰 알림이 켜져 있어도 허용 창이 안 뜨고 답도 안 옴 → 앱 버전 5부터는 앱이 직접 받음
    if (r === 'wait' && /SamsungBrowser/i.test(navigator.userAgent)) await P.ask('삼성 인터넷으로 열린 화면에서는 아직 알림을 켤 수 없어요. 대화는 그대로 할 수 있어요.\n\n빡세 앱 새 버전에서는 바로 켤 수 있게 준비하고 있어요. 나오면 앱을 업데이트해 주세요.', { title: '알림은 조금만 기다려 주세요', cancel: false });
    else if (r === 'wait') await P.ask('휴대폰에서 답이 없어요. 허용 창이 보이면 \'허용\'을 눌러 주세요.\n\n창이 안 보이면 아래처럼 해 주세요.\n' + PUSH_HOW, { title: '알림을 아직 못 켰어요', cancel: false });
    else if (PU.blocked()) await P.ask(PUSH_HOW, { title: '알림이 막혀 있어요', cancel: false });
    else toast('알림을 켜지 않았어요. 종을 누르면 다시 켤 수 있어요.');
    return false;
  }
  if (PU) PU.onBack = async r => { const id = room && room.id; await pushed(r, id); drawBell(); drawArea(); };   // 앱을 다녀오며 화면이 새로 열린 경우
  // 앱을 다시 깔아 알림이 끊긴 휴대폰: 꺼짐으로 보여 주고 다시 켤지 물음 (나중에 = 끔)
  if (PU) PU.onLost = async () => {
    drawBell(); drawArea(); tipOff();
    if (asking) return;
    asking = true;
    try {
      if (await P.ask('이 휴대폰의 알림 연결이 끊겨서 새 소식이 와도 알림이 울리지 않아요.\n앱을 다시 설치하면 생길 수 있어요.', { title: '알림이 끊겼어요', ok: '다시 켜기', cancel: '나중에' })) await pushOn();
      else await PU.disable();
    } catch (e) {} finally { asking = false; }
    drawBell(); drawArea();
  };
  async function pushOn(late) {
    if (await PU.inApp() && await P.ask('빡세 앱에서 이미 알림을 받고 있어요.\n여기서도 켜면 같은 알림이 두 번 울려요.', { title: '알림은 앱으로 가고 있어요', ok: '앱에서만 받기', cancel: '여기서도 켜기' }) !== false) return false;   // 고르지 않고 닫아도 켜지 않음
    if (PU.blocked()) { await P.ask(PUSH_HOW, { title: '알림이 막혀 있어요', cancel: false }); return false; }
    try {
      const id = room && room.id;
      return await pushed(await PU.enable(() => { toast('알림을 켰어요.'); if (late) late(); else drawBell(); }, id), id);
    }
    catch (e) { toast('알림을 켜지 못했어요. 잠시 후 다시 눌러 주세요.'); return false; }
  }
  let asking = false;
  // 방에 들어왔는데 이 기기의 알림이 꺼져 있으면 종을 짚어 알려 줌 (2026-12-25 대표 요청, 전에 있던 '알림을 받을까요?' 창 대신)
  // 방마다 처음 한 번은 화면을 어둡게 하고 종만 밝게, 그다음부터는 종 아래에 3초만. 이 방 알림만 일부러 끈 사람에게는 안 보임
  const tipOff = () => { const o = document.getElementById('bTip'); if (o) o.remove(); };
  // 인터넷 화면과 앱 양쪽에 켜져 있어 두 번 울리는 사람: 한 번만 물어봄
  async function twice() {
    if (asking || localStorage.getItem('ppxPushTwice') || document.querySelector('.sheet-bg,.modal-bg.on')) return;
    asking = true;
    try {
      localStorage.setItem('ppxPushTwice', '1');
      if (await P.ask('빡세 앱과 이 인터넷 화면에 모두 켜져 있어서 같은 알림이 두 번 울려요.', { title: '알림이 두 번 오고 있어요', ok: '앱에서만 받기', cancel: '그대로 두기' })) { await PU.disable(); toast('이제 앱에서만 알림이 와요.'); }
    } catch (e) {} finally { asking = false; }
    drawBell();
  }
  async function bellTip() {
    const id = room && room.id;
    if (!id || !room.d.joined || room.d.readonly || !PU || !PU.supported || PU.lost() || asking) return;
    if (await PU.inApp()) return PU.on() ? twice() : undefined;   // 앱에서 받고 있으면 '꺼져 있어요'라고 하지 않음
    if (!room || room.id !== id || PU.on() || asking) return;
    if (await PU.auto(id)) { drawBell(); return; }   // 앱을 처음 열 때 이미 허용한 사람: 묻지 않고 바로 켬
    if (!room || room.id !== id || PU.on() || asking || $bell.hidden || document.querySelector('.sheet-bg,.modal-bg.on')) return;
    tipOff();
    let seen = []; try { seen = JSON.parse(localStorage.getItem('ppxBellTip')) || []; } catch (e) {}
    const first = !seen.includes(id), r = $bell.getBoundingClientRect(), o = document.createElement('div');
    if (first) try { localStorage.setItem('ppxBellTip', JSON.stringify([...seen, id].slice(-50))); } catch (e) {}
    o.id = 'bTip'; o.className = first ? 'btip dim' : 'btip';
    o.innerHTML = `${first ? `<button type="button" class="ring" aria-label="알림 켜기" style="left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px">${IC.bellOff}</button>` : ''}
      <div class="say" role="status" style="top:${r.bottom + 10}px;right:${Math.max(10, innerWidth - r.right - 6)}px"><b>알림이 꺼져 있어요</b>${first ? '<span>종을 누르면 새 글이 올 때 알려 드려요.</span><button type="button" class="later">나중에</button>' : ''}</div>`;
    document.body.appendChild(o);
    if (!first) { setTimeout(() => o.remove(), 3000); return; }
    o.onclick = e => { o.remove(); if (e.target.closest('.ring')) $bell.onclick(); };
    o.onkeydown = e => { if (e.key === 'Escape') o.remove(); };
    o.querySelector('.ring').focus({ preventScroll: true });
  }

  // 대화방 맨 위 종: 이 방 새 글 알림을 한 번에 켜고 끔 (카카오톡 채팅방 알림 끄기처럼). 취소·약속 변경·2시간 전은 그대로 옴
  async function drawBell() {
    const id = room && room.id;
    if (!room || !room.d.joined || room.d.readonly || !PU || !PU.supported) { $bell.hidden = true; return; }
    const muted = PU.on() ? await call('meet_muted', { m: id }).catch(() => false) : true;
    if (!room || room.id !== id) return;
    $bell.innerHTML = muted ? IC.bellOff : IC.bell;
    $bell.classList.toggle('off', muted);
    $bell.setAttribute('aria-pressed', String(!muted));
    $bell.hidden = false;
    $bell.onclick = async () => {
      $bell.disabled = true;
      try {
        if (!PU.on()) { const un = () => call('meet_mute', { m: id, p_on: false }); if (await pushOn(() => un().catch(() => {}).then(drawBell))) await un(); }
        else { await call('meet_mute', { m: id, p_on: !muted }); toast(muted ? '이 방의 새 글 알림을 켰어요.' : '이 방의 새 글 알림을 껐어요. 취소·약속 변경·2시간 전 알림은 와요.'); }
      } catch (e) { toast(errText(e)); }
      $bell.disabled = false; drawBell();
    };
  }

  // ── 방 ──
  function leaveRoom() {
    if (headIO) { headIO.disconnect(); headIO = null; }
    document.body.classList.remove('nfold'); tipOff();
    const dw = document.getElementById('dw'); if (dw) dw.remove();
    document.documentElement.classList.remove('dw-open');
    if (room && room.ch) { try { P.db.removeChannel(room.ch); } catch (e) {} }
    if (room && room.poll) clearInterval(room.poll);
    if (room && PU) PU.seeing(null);
    room = null;
    const bar = document.getElementById('bar'); if (bar) bar.remove();
  }
  async function showRoom(id) {
    topbar('room', '세차번개'); window.scrollTo(0, 0);
    $c.innerHTML = '<div class="empty">불러오는 중…</div>';
    let d;
    const pre = me ? firstQ(id) : null;   // 방 정보를 기다리는 동안 대화도 같이 부름
    try { d = await call('meet_detail', { m: id }); }
    catch (e) { $c.innerHTML = `<div class="empty">${esc(errText(e))}</div><a class="btn ghost" style="margin-top:12px" href="#">목록으로</a>`; return; }
    room = { id, d, msgs: [], pend: [], urls: {}, seen: new Set(), last: 0, more: false, edit: null };
    $tt.textContent = d.title; $more.hidden = !!d.guest;
    if (d.joined) await loadFirst(pre);
    drawRoom(true);
    if (d.joined) { subscribe(); checkEdits().then(() => { if (room && room.id === id) bellTip(); }); if (PU && PU.supported) { PU.clear(id); PU.seeing(id); } }
  }
  async function refreshDetail() {
    if (!room) return;
    try { room.d = await call('meet_detail', { m: room.id }); } catch (e) { return; }
    if (!room.d.joined && room.ch) { P.db.removeChannel(room.ch); room.ch = null; }
    drawRoom(false);
  }
  // 대화 불러오기 (2026-12-24): 처음에는 최근 200개만, 위로 올리면 200개씩 더. 글이 몇천 개여도 최근 대화가 바로 보임
  const PAGE = 200;
  const msgQ = id => P.db.from('meet_messages').select('id,mno,kind,body,photo,created_at').eq('meet_id', id || room.id);
  const firstQ = id => Promise.all([msgQ(id).order('id', { ascending: false }).limit(PAGE), msgQ(id).eq('kind', 'edit').order('id', { ascending: false }).limit(1)]);
  async function loadFirst(pre) {
    const r = room;
    const [a, b] = await (pre || firstQ(r.id));
    if (room !== r) return;
    if (a.error) { toast(errText(a.error)); return; }
    addMsgs(a.data); r.more = a.data.length === PAGE;
    r.last = r.msgs.length ? r.msgs[r.msgs.length - 1].id : 0;
    r.edit = (b.data || [])[0] || null;   // 약속 변경은 오래전 글이어도 알려야 해서 따로 받음
    await signPhotos();
  }
  // 이전 대화 200개: 보던 글이 그 자리에 있게 함
  async function loadOlder() {
    const r = room; if (!r || !r.more || r.busy || !r.msgs.length) return;
    r.busy = true;
    const { data, error } = await msgQ().lt('id', r.msgs[0].id).order('id', { ascending: false }).limit(PAGE);
    if (room !== r) return;
    if (error) { r.busy = false; toast(errText(error)); return; }
    addMsgs(data); r.more = data.length === PAGE;
    await signPhotos();
    if (room !== r) return;
    const h = document.body.scrollHeight, y = window.scrollY;
    drawChat(false, true); window.scrollTo(0, y + document.body.scrollHeight - h);
    r.busy = false;
  }
  window.addEventListener('scroll', () => { if (!room || !room.more || room.busy) return; const o = document.getElementById('cOld'); if (o && o.getBoundingClientRect().bottom > -300) loadOlder(); }, { passive: true });
  // 새 글 이어 받기: last = 빠짐없이 받은 데까지. 실시간으로 먼저 온 글은 last 를 건드리지 않아 중간 글이 빠지지 않음
  async function loadNew() {
    const r = room;
    for (let i = 0; i < 20; i++) {
      const { data, error } = await msgQ().gt('id', Math.max(0, r.last - 50)).order('id', { ascending: true }).limit(500);   // 50: 거의 동시에 저장돼 늦게 보인 글까지 다시 확인
      if (room !== r) return;
      if (error) { toast(errText(error)); return; }
      const fromId = r.last; addMsgs(data.filter(m => !r.more || !r.msgs.length || m.id > r.msgs[0].id));
      if (data.length) r.last = Math.max(r.last, data[data.length - 1].id);
      if (data.length < 500 || r.last === fromId) break;
    }
    await signPhotos();
  }
  function addMsgs(list) {
    let n = 0;
    (list || []).forEach(m => { if (room.seen.has(m.id)) return; room.seen.add(m.id); room.msgs.push(m); n++; unpend(room, m); if (m.kind === 'edit' && (!room.edit || m.id > room.edit.id)) room.edit = m; });
    if (n) room.msgs.sort((a, b) => a.id - b.id);
    return n;
  }
  const addMsg = m => !!room && addMsgs([m]) > 0;
  // ── 보내자마자 보이기 (2026-12-25) ── 서버 답(0.5초쯤)을 기다리지 않고 내 글을 먼저 그림. room.pend = 아직 서버에 저장됐는지 모르는 내 글
  // 서버에 저장된 글이 돌아오면 그 자리에서 바뀜. 답을 못 받았어도 실제로는 저장됐을 수 있어, 다시 보내기 전에 새 글을 먼저 확인함(두 번 올라가지 않게)
  function unpend(r, m) {
    if (m.mno !== r.d.my_mno || m.kind !== 'text') return;
    const i = r.pend.findIndex(p => m.id > p.after && (p.photo ? p.photo === m.photo : !m.photo && p.body === m.body));
    if (i < 0) return;
    const p = r.pend.splice(i, 1)[0]; if (p.url && m.photo) r.urls[m.photo] = r.urls[m.photo] || p.url;
  }
  const lastId = r => r.msgs.length ? r.msgs[r.msgs.length - 1].id : 0;
  function post(body, photo) {   // photo: {url 미리보기, up() 올리고 이름 돌려줌}
    const p = { body, url: photo && photo.url, up: photo && photo.up, at: new Date().toISOString(), after: lastId(room), st: 'go' };
    room.pend.push(p); drawChat(true); deliver(room, p);
  }
  async function deliver(r, p) {
    const sh = () => { if (room === r) drawChat(false); };
    p.st = 'go'; sh();
    try {
      if (p.up && !p.photo) { const name = await p.up(); r.urls[name] = p.url; p.photo = name; }
      // 글은 차례대로, 서버 규칙(1초에 하나)에 맞춰 보냄
      const job = r.line = (r.line || Promise.resolve()).then(async () => {
        const wait = 1000 - (Date.now() - (r.sentAt || 0)); if (wait > 0) await new Promise(ok => setTimeout(ok, wait));
        if (!r.pend.includes(p)) return 0;
        try { return await call('meet_send', { m: r.id, p_body: p.body, p_photo: p.photo || null }, 15000); } finally { r.sentAt = Date.now(); }
      }).then(v => ({ v }), e => ({ e }));
      const { v, e } = await job; if (e) throw e;
      if (v && room === r && !r.seen.has(v)) addMsgs([{ id: v, mno: r.d.my_mno, kind: 'text', body: p.body, photo: p.photo || null, created_at: p.at }]);
      const i = r.pend.indexOf(p); if (i >= 0) r.pend.splice(i, 1);
      sh();
    } catch (e) {
      if (room !== r) return toast('보내지 못한 글이 있어요. 방에 들어가 확인해 주세요.');
      if (!r.pend.includes(p)) return;
      const t = document.getElementById('tMsg');
      if (e && e.code === 'P0001' && !p.up && t && !t.value) {   // 욕설·끝난 번개처럼 서버가 받지 않은 글: 고칠 수 있게 입력칸으로 돌려줌
        r.pend.splice(r.pend.indexOf(p), 1); t.value = p.body; t.oninput(); toast(errText(e)); return sh();
      }
      p.st = 'no'; sh();
      if (p.up || (e && e.code)) toast(p.up && /row-level|security|Unauthorized|403/i.test((e && e.message) || '') ? '사진을 올릴 수 없어요. 하루 100장, 한 장 15MB까지 보낼 수 있어요.' : errText(e));
    }
  }
  async function resend(p) { const r = room; p.st = 'go'; drawChat(false); await loadNew(); if (room !== r) return; if (r.pend.includes(p)) deliver(r, p); else drawChat(false); }
  async function signPhotos(list) {
    const r = room, need = (list || r.msgs).filter(m => m.photo && !r.urls[m.photo]).map(m => m.photo);
    if (!need.length) return;
    const { data } = await P.db.storage.from('meet-photos').createSignedUrls(need, 3600);
    (data || []).forEach(x => { if (x.signedUrl) r.urls[x.path] = x.signedUrl; });
  }
  function subscribe() {
    room.ch = P.db.channel('meet-' + room.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'meet_messages', filter: 'meet_id=eq.' + room.id }, async p => {
        const m = p.new; if (!room || !addMsg(m)) return;
        if (m.photo) await signPhotos();
        if (m.kind !== 'text') { await refreshDetail(); checkEdits(); } else drawChat(true);
      })
      // 실시간 연결이 준비되기 전에 온 글은 놓치므로, 준비됐다는 답(처음·다시 이어질 때)이 오면 바로 한 번 확인 (2026-12-25, 전에는 최대 30초 늦었음)
      .on('system', {}, p => { if (p && p.status === 'ok') catchUp(); })
      .subscribe(st => { if (st === 'SUBSCRIBED') catchUp(); });
    // 실시간 연결이 끊겼을 때를 대비해 15초마다, 화면으로 돌아올 때 한 번 더 확인
    room.poll = setInterval(catchUp, 15000);
  }
  async function catchUp() {
    if (!room || !room.d.joined) return;
    const r = room, had = new Set(r.seen);
    await loadNew();
    if (room !== r) return;
    const fresh = r.msgs.filter(m => !had.has(m.id));
    if (fresh.length) {
      if (fresh.some(m => m.kind !== 'text')) { await refreshDetail(); checkEdits(); } else drawChat(true);
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { catchUp(); if (room && PU && PU.supported) PU.clear(room.id); } });
  // 알림을 누르면 그 방으로
  // 새 글 알림이 오기 직전 sw.js가 "이 방을 보고 있나요?" 하고 물어봄 (휴대폰은 화면에 떠 있으면, PC는 그 창을 쓰고 있을 때)
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.ppxSeeing && e.ports[0]) e.ports[0].postMessage(!document.hidden && location.hash === e.data.ppxSeeing && (document.hasFocus() || matchMedia('(pointer: coarse)').matches));
  });
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { const h = e.data && e.data.ppxOpen; if (/^#m=\d+$/.test(h || '') && location.hash !== h) location.hash = h; });

  const memByNo = () => { const o = {}; (room.d.members || []).forEach(x => o[x.mno] = x); (room.d.past || []).forEach(x => { if (!o[x.mno]) o[x.mno] = { ...x, gone: true }; }); return o; };
  function navLinks(pl) {
    const n = encodeURIComponent(pl.addr || pl.name), nm = encodeURIComponent(pl.name);
    return `<div class="nav-row">
      <a href="https://m.map.naver.com/route.nhn?menu=route&ename=${n}&ex=${pl.lng}&ey=${pl.lat}&pathType=0&showMap=true" target="_blank" rel="noopener">네이버지도</a>
      <a href="https://map.kakao.com/link/to/${nm},${pl.lat},${pl.lng}" target="_blank" rel="noopener">카카오맵</a>
      <a href="tmap://route?goalname=${nm}&goalx=${pl.lng}&goaly=${pl.lat}">티맵</a></div>`;
  }
  const cntOf = d => d.guest || (d.locked && !(d.members || []).length) ? d.n : (d.members || []).length;   // 비회원·비밀방 밖에서는 인원 수만 옴
  function drawRoom(scroll) {
    const d = room.d, pl = d.place || {};
    const n = cntOf(d);
    const state = d.status === 'canceled' ? '<span class="tag off">취소됨</span>' : d.ended ? '<span class="tag off">끝남</span>' : started(d) ? '<span class="tag on">진행 중</span>' : '';
    const myM = (d.members || []).find(x => x.me);
    const seats = d.cap ? `${n}/${d.cap}명` : `${n}명`;
    const folded = d.joined && localStorage.getItem('ppxMeetFold:' + room.id) !== '0';   // 대화방은 접힌 한 줄이 기본, 펼쳐 둔 사람만 펼침
    const AL = window.PPX_APPLINK;
    let html = `${AL && !(d.joined && d.readonly) ? AL.html() : ''}<div class="nbar" id="nBar" hidden><div class="nb"><div class="l1"><button type="button" id="nOpen" aria-label="모임 정보 펼치기">${IC.pin}<span class="tx"><span class="w1">${d.locked ? LOCK : ''}<b>${esc(whenText(d.starts_at))}</b> · ${seats}</span><span class="pn">${esc(pl.name || '약속 장소')}</span></span>${IC.chev}</button>${pl.lat ? '<button type="button" id="nNav">길찾기</button>' : ''}</div>
        ${d.notice ? `<div class="l2">${IC.mega}<span><b>공지</b> ${esc(d.notice)}</span></div>` : ''}</div></div>
      <div class="room-head" id="rHead"${folded ? ' hidden' : ''}>
      ${d.joined ? `<button type="button" class="fold" id="nFold" aria-label="모임 정보 접기">접기 ${IC.chev}</button>` : ''}
      ${infoHtml(d, state, 'rMap', !d.joined)}${d.mine && !d.readonly ? '<button type="button" class="btn ghost edit-btn" id="bEdit">날짜·시간·장소·정원 바꾸기</button>' : ''}</div>`;
    if (d.joined && !d.readonly && myM && ymd(Date.now()) === ymd(d.starts_at)) {
      html += `<div class="go-row"><button class="btn ghost" type="button" id="bDepart"${myM.depart ? ' disabled' : ''}>${myM.depart ? '출발했어요 ✓' : '출발했어요'}</button></div>`;
    }
    if (d.joined) html += `<div class="chat" id="chat"></div>`;
    else html += `<div class="notice fm"${d.guest && !d.readonly && !d.locked ? '' : ' style="text-align:center"'}>${d.kicked ? '방장이 내보낸 번개라 다시 들어갈 수 없어요.' : d.readonly ? '끝났거나 취소된 번개예요.' : late(d) ? '약속 시간이 2시간 지나서 새로 참여할 수 없어요.' : d.locked ? `<b class="lk-t">${IC.lock}비밀방이에요</b>초대받은 비밀번호를 넣으면 들어갈 수 있어요.<br>장소와 소개는 들어간 뒤에 보여요.${d.guest ? '<br>회원만 들어갈 수 있고, 가입은 무료예요.' : ''}` : d.guest ? '<ul class="pt"><li>가입은 무료이고, 가입하면 이 번개로 돌아와요.</li><li>방장 승인 없이 바로 참여해요.</li><li>로그인하지 않은 사람에게는 닉네임이 안 보여요.</li><li>알림을 켜면 약속 2시간 전에 알려 드려요.</li></ul>' : '참여하면 대화방에서 미리 이야기할 수 있어요.<br>알림을 켜면 약속 2시간 전에 알려 드려요.'}</div>`;
    if (!d.joined && (d.members || []).length) html = html.replace('<div class="notice fm"', () => `<div class="who-card"><div class="dw-t">함께하는 사람 <span class="mut">${n}명</span></div><div class="who-row">${d.members.map(x => `<div>${avatar(x.car, x.color, 40)}<span>${esc(x.nick)}</span>${x.host ? '<em>방장</em>' : ''}</div>`).join('')}</div></div><div class="notice fm"`);
    if (!d.joined && !d.kicked) html += '<button type="button" class="rep-link" id="bRep">이 번개 신고하기</button>';
    $c.innerHTML = html; if (AL) { AL.bind($c, room.id); if (AL.noapp) { AL.noapp = false; toast('이 휴대폰에서 빡세 앱을 찾지 못했어요. 여기서도 그대로 쓸 수 있어요.', 3600); } }
    const br = document.getElementById('bRep'); if (br) br.onclick = () => reportMeet();
    const bd = document.getElementById('bDepart');
    if (bd) bd.onclick = () => act('meet_status', { m: room.id, what: 'depart' }, bd);
    headCard(pl);
    const be = document.getElementById('bEdit'); if (be) be.onclick = () => editSheet();
    drawBar(); drawBell();
    if (d.joined) drawChat(scroll);
  }
  function infoHtml(d, state, mapId = 'rMap', pre = false) {   // pre: 참여 전 (길찾기 버튼 대신 지도 위에 글자)
    const pl = d.place || {}, n = cntOf(d);
    return `<div class="t">${state || ''}${d.locked ? LOCK : ''}${esc(d.title)}</div>
      <div class="meta"><span>${IC.pin}${esc(pl.name || regionOf(pl) || '')}${pl.id || !pl.name ? '' : ' <em class="mut">(빡세 지도에 없는 곳)</em>'}</span><span>${IC.clock}${esc(whenText(d.starts_at))}</span><span>${IC.users}${d.cap ? `${n}/${d.cap}명` : `${n}명 · 제한 없음`}</span></div>
      ${d.body ? `<div class="bd">${esc(d.body)}</div>` : ''}
      ${pl.lat ? `<div class="rmap" id="${mapId}" role="button" tabindex="0" aria-label="지도·길찾기 보기"></div>${pre ? `<button type="button" class="rmap-go" data-map="${mapId}">${IC.map}지도·길찾기 보기</button>` : navLinks(pl)}` : ''}
      ${d.notice ? `<div class="pin-notice">${IC.mega}<div><b>공지</b> ${esc(d.notice)}</div></div>` : ''}`;
  }
  function miniMap(box, pl) {
    if (!box) return;
    const open = () => mapSheet({ mode: 'view', current: pl });
    const go = document.querySelector(`.rmap-go[data-map="${box.id}"]`); if (go) go.onclick = open;
    box.onclick = open; box.onkeydown = e => { if (e.key === 'Enter') open(); };
    loadNaver().then(() => {
      if (!document.body.contains(box)) return;
      const N = naver.maps, ll = new N.LatLng(pl.lat, pl.lng);
      const map = new N.Map(box, { center: ll, zoom: 16, draggable: false, pinchZoom: false, scrollWheel: false, keyboardShortcuts: false, disableDoubleTapZoom: true, disableDoubleClickZoom: true,
        scaleControl: false, mapDataControl: false, logoControlOptions: { position: N.Position.BOTTOM_LEFT } });
      new N.Marker({ position: ll, map, icon: { content: '<div class="mk-here"><span>여기!</span></div>', anchor: new N.Point(28, 44) } });
      N.Event.addListener(map, 'click', open);
    }).catch(() => { box.innerHTML = '<div class="rmap-x">지도를 불러오지 못했어요</div>'; });
  }
  // 모임 정보 카드: 지도 바로 보이기, 접기/펼치기(사람마다 따로 저장), 화면 밖으로 밀려나면 짧은 줄로
  let headIO = null;
  function headCard(pl) {
    const head = document.getElementById('rHead'), bar = document.getElementById('nBar');
    miniMap(document.getElementById('rMap'), pl);
    if (headIO) { headIO.disconnect(); headIO = null; }
    if (!room.d.joined) { document.body.classList.remove('nfold'); return; }
    const key = 'ppxMeetFold:' + room.id, nn = document.getElementById('nNav');
    if (nn) nn.onclick = () => mapSheet({ mode: 'view', current: pl });
    let off = false;   // 카드가 화면 밖인지
    const sync = () => { bar.hidden = !(head.hidden || off); document.body.classList.toggle('nfold', head.hidden); document.body.classList.toggle('nfold2', head.hidden && !!room.d.notice); };
    document.getElementById('nFold').onclick = () => { localStorage.removeItem(key); head.hidden = true; off = false; sync(); };
    document.getElementById('nOpen').onclick = () => { localStorage.setItem(key, '0'); head.hidden = false; off = false; sync(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    if ('IntersectionObserver' in window) {
      headIO = new IntersectionObserver(es => { off = !es[0].isIntersecting && es[0].boundingClientRect.top < 80; sync(); }, { rootMargin: '-64px 0px 0px 0px' });
      headIO.observe(head);
    }
    sync();
  }
  // 참여자에게: 방장이 날짜·시간·장소를 바꾸면 알림 창 (못 본 사람은 다음에 방에 들어올 때)
  async function checkEdits() {
    if (!room || !room.d.joined) return;
    const last = room.edit; if (!last) return;
    const key = 'ppxMeetEdit:' + room.id, seen = +localStorage.getItem(key) || 0;
    if (last.id <= seen) return;
    localStorage.setItem(key, String(last.id));
    if (room.d.mine) return;   // 바꾼 사람(방장)
    await P.ask(String(last.body).replace('\n', '\n\n'), { cancel: false, ok: '확인' });
  }
  // 방장: 날짜·시간·장소 바꾸기
  function editSheet() {
    const d = room.d; let cur = Object.assign({}, d.place || {});
    const st = new Date(d.starts_at), curDay = ymd(st), curHm = hm(st);
    const days = monthDays(); if (!days.includes(curDay)) days.unshift(curDay);
    const times = []; for (let h = 0; h < 24; h++) for (const m of ['00', '30']) times.push(`${String(h).padStart(2, '0')}:${m}`);
    if (!times.includes(curHm)) { times.push(curHm); times.sort(); }
    const dl = v => v === ymd(Date.now()) ? '오늘' : `${+v.slice(5, 7)}/${+v.slice(8)}(${dayShort(v)})`;
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet es" role="dialog" aria-modal="true"><div class="hd">날짜·시간·장소·정원 바꾸기 — 약속이 바뀌면 참여자에게 알려 줘요. 정원은 대화방에 한 줄만 남아요.</div>
      <div class="fld"><label class="l">약속 장소</label><div class="pick" id="ePl"></div></div>
      <div class="fld"><label class="l">약속 날짜·시간</label><div class="row2"><select class="inp" id="eDay" aria-label="날짜">${days.map(v => `<option value="${v}"${v === curDay ? ' selected' : ''}>${dl(v)}</option>`).join('')}</select>
        <select class="inp" id="eHm" aria-label="시간">${times.map(t => `<option${t === curHm ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <div class="fld"><label class="l" for="fCap">정원 (나 포함)</label>${capHtml(d.cap)}<div class="h" id="capH"></div></div>
      <div class="err" id="eErr"></div>
      <div class="row2" style="margin-top:6px"><button type="button" class="btn ghost" id="eC">닫기</button><button type="button" class="btn teal" id="eO">바꾸기</button></div></div>`;
    document.body.appendChild(bg);
    // 바뀐 것이 있을 때만 [바꾸기]를 누를 수 있음
    let busy = false; const first = d.place || {};
    const min = Math.max(2, cntOf(d));
    const moved = () => !(bg.querySelector('#eDay').value === curDay && bg.querySelector('#eHm').value === curHm && (cur.id || 0) === (first.id || 0) && (!!cur.id || (cur.name === first.name && cur.lat === first.lat && cur.lng === first.lng)));
    const getCap = capBind(bg, min, min > 2 ? `지금 ${min}명이 있어요. ${min}명으로 맞추면 더 들어올 수 없어요.` : '2명부터 정할 수 있어요.', () => sync());
    const sync = () => { bg.querySelector('#eO').disabled = busy || (!moved() && getCap() === (d.cap || null)); };
    bg.querySelector('#eDay').onchange = bg.querySelector('#eHm').onchange = sync;
    const drawPl = () => {
      bg.querySelector('#ePl').innerHTML = `${IC.pin}<div><div class="nm">${esc(cur.name || '')}${cur.id ? '' : ' <span class="tag off">빡세에 없는 곳</span>'}</div><div class="ad">${esc(cur.addr || cur.region || '')}</div></div><button type="button" id="ePc">지도에서 바꾸기</button>`;
      bg.querySelector('#ePc').onclick = async () => { const r = await mapSheet({ mode: 'pick', current: cur }); if (r) { cur = r.place || r.spot; drawPl(); sync(); } };
    };
    drawPl();
    const done = () => bg.remove();
    bg.querySelector('#eC').onclick = done;
    bg.onclick = e => { if (e.target === bg) done(); };
    bg.querySelector('#eO').onclick = async () => {
      const err = bg.querySelector('#eErr'), ok = bg.querySelector('#eO'); err.textContent = '';
      const s = new Date(`${bg.querySelector('#eDay').value}T${bg.querySelector('#eHm').value}:00+09:00`);
      const mv = moved(), c = getCap();
      if (c !== (d.cap || null) && capBad(c, min)) return (err.textContent = capBad(c, min));
      if (mv && s.getTime() < Date.now() - 5 * 60e3) return (err.textContent = '약속 시간이 이미 지났어요. 시간을 다시 골라 주세요.');
      ok.disabled = true; busy = true;
      try {
        const r = await call('meet_edit', { m: d.id, p_place: cur.id || null, p_spot_name: cur.id ? null : cur.name, p_spot_addr: cur.id ? null : (cur.addr || null),
          p_lat: cur.id ? null : cur.lat, p_lng: cur.id ? null : cur.lng, p_start: s.toISOString(), p_cap: c, p_when: mv });
        done();
        if (r && r.changed === false) return toast('바뀐 내용이 없어요.');
        toast(mv ? '바꿨어요. 참여자에게 알려 줘요.' : '정원을 바꿨어요.');
        await catchUp(); await refreshDetail();
      } catch (x) { err.textContent = errText(x); busy = false; sync(); }
    };
    sync();
  }
  // ── 비밀방 (2026-12-25) ── 비밀번호 확인·틀린 횟수 제한은 서버(meet_enter)가 함
  function enterSheet(id) {
    return new Promise(res => {
      const bg = document.createElement('div'); bg.className = 'sheet-bg';
      bg.innerHTML = `<div class="sheet es" role="dialog" aria-modal="true" aria-label="비밀방 들어가기"><h2>비밀방 들어가기</h2>
        <div class="fld"><label class="l" for="ePin">비밀번호 (숫자 4자리)</label><input ${PIN_IN} id="ePin"></div>
        <div class="fld"><label class="l" for="eNick">이 번개에서 쓸 닉네임</label><input class="inp" id="eNick" maxlength="20" autocomplete="off" value="${esc(myNick())}"></div>
        <div class="h">대화와 사진은 약속 시간 12시간 뒤 지워져요. 모르는 사람에게는 연락처나 계좌번호를 알려 주지 마세요.</div>
        <div class="err" id="eErr" role="alert"></div>
        <div class="row2" style="margin-top:10px"><button type="button" class="btn ghost" id="eC">닫기</button><button type="button" class="btn teal" id="eO">들어가기</button></div></div>`;
      document.body.appendChild(bg);
      const q = x => bg.querySelector(x), pin = q('#ePin'), nk = q('#eNick'), err = q('#eErr'), ok = q('#eO');
      digits(pin);
      const done = v => { bg.remove(); res(v); };
      q('#eC').onclick = () => done(false); bg.onclick = e => { if (e.target === bg) done(false); };
      bg.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') { e.preventDefault(); ok.click(); } else if (e.key === 'Escape') done(false); };
      ok.onclick = async () => {
        const nick = nk.value.replace(/\s+/g, ' ').trim(); err.textContent = '';
        if (pin.value.length !== 4) { err.textContent = '비밀번호 숫자 4자리를 넣어 주세요.'; return pin.focus(); }
        if (nickBad(nick)) { err.textContent = nickBad(nick); return nk.focus(); }
        ok.disabled = true;
        try {
          const r = await call('meet_enter', { m: id, p_nick: nick, p_pin: pin.value }, 12000);
          if (r && r.ok) return done(true);
          err.textContent = (r && r.why) || '들어가지 못했어요. 잠시 후 다시 해 주세요.'; pin.value = ''; pin.focus();
        } catch (e) { err.textContent = errText(e); }
        ok.disabled = false;
      };
      setTimeout(() => pin.focus(), 50);
    });
  }
  // 초대 글: 들어온 사람은 누구나 복사해서 보낼 수 있음
  async function invite() {
    const d = room.d, url = location.origin + location.pathname + '#m=' + d.id;
    const t = `[빡세 세차번개] ${d.title}\n${dayLabel(d.starts_at)} ${hm(d.starts_at)}\n비밀번호: ${d.pin}\n${url}`;
    if (!(await P.ask('아래 글을 복사해서 함께할 사람에게 보내 주세요. 링크를 누르고 비밀번호를 넣으면 들어올 수 있어요.', { title: '비밀방에 초대하기', text: t, ok: '복사하기', cancel: '닫기' }))) return;
    try { await navigator.clipboard.writeText(t); toast('초대 글을 복사했어요. 카카오톡 등에 붙여 넣어 주세요.', 3600); }
    catch (e) { await P.ask('아래 글을 길게 눌러 복사해 주세요.', { cancel: false, text: t }); }
  }
  async function pinSheet() {
    const d = room.d, id = d.id, was = d.locked;
    const r = await P.ask(was ? '바꾸면 새 비밀번호로만 들어올 수 있어요. 지금 있는 사람은 그대로 있어요.' : '비밀번호를 아는 사람만 새로 들어올 수 있어요. 지금 있는 사람은 그대로 있어요.\n\n목록에는 자물쇠와 함께 제목·시간·동네·인원만 보여요.\n공개방으로 되돌릴 수는 없어요.', { title: was ? '비밀번호 바꾸기' : '비밀방으로 바꾸기', ok: was ? '변경' : '비밀방으로 바꾸기', teal: true,
      edit: { label: '비밀번호 (숫자 4자리)', value: '', max: 4, num: true,
        submit: async v => { const b = pinBad(v); if (b) return b; try { await call('meet_set_pin', { m: id, p_pin: v }, 12000); return ''; } catch (e) { return errText(e); } } } });
    if (r === false || !room || room.id !== id) return;
    await refreshDetail(); await catchUp();
    if (room && room.id === id) invite();
  }
  // ── 번개별 닉네임 (2026-12-23) ── 이 번개에서만 쓰고 내 정보의 닉네임은 그대로. 같은 이름·욕설 검사는 서버(meet_nick_check)도 함
  const myNick = () => (me && String(me.nickname || '').trim().slice(0, 20)) || '';
  const nickBad = v => !v ? '이 번개에서 쓸 닉네임을 적어 주세요.' : P.badText(v) ? '닉네임에 욕설·링크·휴대폰 번호는 쓸 수 없어요.' : '';
  async function changeNick(after) {
    const mine = (room.d.members || []).find(x => x.me), id = room.id; if (!mine) return;
    const r = await P.ask('바꾸면 대화방에 안내가 남아요. 번개마다 5번까지 바꿀 수 있어요.', { title: '내 닉네임 바꾸기', ok: '변경', teal: true,
      edit: { label: '이 번개에서 쓸 닉네임', value: mine.nick, max: 20, hint: '내 정보의 닉네임은 그대로예요.',
        submit: async v => { const b = nickBad(v); if (b) return b; try { await call('meet_set_nick', { m: id, p_nick: v }, 12000); return ''; } catch (e) { return errText(e); } } } });
    if (r === false || !room || room.id !== id) return;
    if (after) after();
    await refreshDetail(); await catchUp();
    if (r !== mine.nick) toast('닉네임을 바꿨어요.');
  }
  async function act(fn, args, btn) {
    if (btn) btn.disabled = true;
    try { await call(fn, args); await refreshDetail(); await catchUp(); }
    catch (e) { toast(errText(e)); if (btn) btn.disabled = false; }
  }
  function drawChat(scroll, stay) {   // stay: 보던 자리를 부르는 쪽에서 맞춤 (이전 대화 더 받을 때)
    const box = document.getElementById('chat'); if (!box) return;
    const mm = memByNo(), myNo = room.d.my_mno;
    const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 160;
    let html = room.more ? '<button type="button" class="old" id="cOld">이전 대화 보기</button>' : room.d.cut ? '<div class="sys">들어온 뒤의 대화부터 보여요</div>' : '', lastDay = '';
    room.msgs.forEach(m => {
      const dl = ymd(m.created_at);
      if (dl !== lastDay) { html += `<div class="day">${dayLabel(m.created_at)}</div>`; lastDay = dl; }
      if (m.kind === 'sys') { html += `<div class="sys">${esc(m.body)}</div>`; return; }
      if (m.kind === 'edit') { html += `<div class="sys edit">${esc(m.body)}</div>`; return; }
      const who = mm[m.mno] || { nick: '나간 사람', gone: true }, mine = m.mno === myNo;
      if (who.hidden && !mine) { html += `<div class="msg"><div class="hidden-msg">차단한 사람의 메시지예요.</div></div>`; return; }
      const ph = m.photo ? (room.urls[m.photo] ? `<img src="${esc(room.urls[m.photo])}" alt="보낸 사진">` : '<div class="hidden-msg">사진</div>') : '';
      const bub = `<div class="bub${m.photo && !m.body ? ' ph' : ''}" data-id="${m.id}">${ph}${m.body ? (ph ? '<div style="padding:6px 8px 4px">' + esc(m.body) + '</div>' : esc(m.body)) : ''}</div>`;
      html += `<div class="msg${mine ? ' my' : ''}">${mine ? '' : `<div>${avatar(who.car, who.color, 30)}</div>`}<div>${mine ? '' : `<div class="who">${esc(who.nick)}</div>`}${bub}</div><div class="tm">${hm(m.created_at)}</div></div>`;
    });
    room.pend.forEach((p, i) => {
      const ph = p.url ? `<img src="${esc(p.url)}" alt="보내는 사진">` : '';
      html += `<div class="msg my pend"><div><div class="bub${ph ? ' ph' : ''}">${ph}${esc(p.body)}</div></div><div class="tm">${p.st === 'no' ? `<span class="re"><button type="button" data-re="${i}">다시 보내기</button><button type="button" data-rm="${i}">지우기</button></span>` : `<span class="wt" role="img" aria-label="보내는 중"></span>`}</div></div>`;
    });
    box.innerHTML = html && (room.msgs.length || room.pend.length) ? html : `<div class="sys">${room.d.readonly ? '남은 대화가 없어요. 모임 정보는 위 칸을 눌러 볼 수 있어요.' : '첫 인사를 남겨 보세요.'}</div>`;
    const co = document.getElementById('cOld'); if (co) co.onclick = loadOlder;
    box.querySelectorAll('[data-re]').forEach(b => { const p = room.pend[+b.dataset.re]; b.onclick = () => resend(p); });
    box.querySelectorAll('[data-rm]').forEach(b => { const p = room.pend[+b.dataset.rm]; b.onclick = () => { const i = room.pend.indexOf(p); if (i >= 0) room.pend.splice(i, 1); drawChat(false); }; });
    box.querySelectorAll('.bub[data-id]').forEach(b => b.onclick = () => {
      const m = room.msgs.find(x => x.id === +b.dataset.id);
      if (m && m.photo && room.urls[m.photo]) viewPhoto(room.urls[m.photo], m.mno !== room.d.my_mno ? m.id : null); else msgMenu(+b.dataset.id);
    });
    if (scroll || (nearBottom && !stay)) {
      requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
      // 사진이 늦게 뜨면 길이가 늘어나므로, 다 뜬 뒤 한 번 더 맨 아래로
      box.querySelectorAll('.bub img').forEach(i => { if (!i.complete) i.onload = () => window.scrollTo(0, document.body.scrollHeight); });
    }
  }
  function drawBar() {
    const d = room.d;
    const mode = !d.joined ? (d.kicked || d.readonly ? 'none' : 'join' + (late(d) ? '-late' : !!d.cap && cntOf(d) >= d.cap ? '-full' : '')) : d.readonly ? 'ro' : 'compose';
    let bar = document.getElementById('bar');
    if (bar && bar.dataset.mode === mode && mode === 'compose') return;   // 쓰던 글·커서 그대로
    if (bar) bar.remove();
    bar = document.createElement('div'); bar.id = 'bar'; bar.dataset.mode = mode;
    if (!d.joined) {
      if (d.kicked || d.readonly) return;
      const over = late(d), full = over || (!!d.cap && cntOf(d) >= d.cap);
      bar.className = 'join-bar';
      bar.innerHTML = `<div class="in"><button class="btn teal" type="button" id="bJoin"${full ? ' disabled' : ''}>${over ? '참여가 마감됐어요' : full ? '자리가 다 찼어요' : d.locked ? '비밀번호 넣고 참여하기' : '참여하기'}</button></div>`;
      if (d.guest && !me && !full) bar.innerHTML = `<div class="in auth2">${authBtns('가입하고 참여하기')}</div>`;
      document.body.appendChild(bar);
      const bj = document.getElementById('bJoin');
      if (bj && !full) bj.onclick = async () => {
        const rid = d.id;
        if (d.locked) { if (!(await enterSheet(rid))) return; }
        else if ((await P.ask(`${whenText(d.starts_at)} · ${(d.place && d.place.name) || '약속 장소'}\n\n참여하면 바로 대화방이 열려요. 대화와 사진은 약속 시간 12시간 뒤 지워져요.\n모르는 사람에게는 연락처나 계좌번호를 알려 주지 마세요.`, { title: '이 번개에 참여할까요?', ok: '참여하고 대화방 열기', cancel: '돌아가기', stack: true, teal: true,
          edit: { label: '이 번개에서 쓸 닉네임', value: myNick(), max: 20,
            submit: async v => { const b = nickBad(v); if (b) return b; try { await call('meet_join', { m: rid, p_nick: v }, 12000); return ''; } catch (e) { return errText(e); } } } })) === false) return;
        bj.disabled = true;
        try { const id = rid; leaveRoom(); await showRoom(id); }
        catch (e) { toast(errText(e)); bj.disabled = false; }
      };
      return;
    }
    bar.className = 'composer';
    if (d.readonly) {
      const left = Math.max(0, Math.round((new Date(d.purge_at) - Date.now()) / 3600e3));
      bar.innerHTML = `<div class="in"><div class="ro">${d.status === 'canceled' ? '취소된 번개예요' : '끝난 번개예요'} · 대화와 사진은 ${new Date(d.purge_at) <= Date.now() ? '지워졌어요' : `${left ? `약 ${left}시간 뒤` : '곧'} 사라져요`}</div></div>`;
      document.body.appendChild(bar); return;
    }
    bar.innerHTML = `<div class="in"><button type="button" class="ph" id="bPh" aria-label="사진 보내기">${IC.cam}</button><input type="file" id="fPh" accept="image/*" hidden>
      <textarea id="tMsg" rows="1" maxlength="500" placeholder="메시지 보내기" aria-label="메시지"></textarea>
      <button type="button" class="send" id="bSend" aria-label="보내기">${IC.send}</button></div>`;
    document.body.appendChild(bar);
    const t = document.getElementById('tMsg'), bs = document.getElementById('bSend');
    const fit = () => { t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; };
    t.oninput = fit;
    t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); } };
    const send = async () => {
      const v = t.value.trim(); if (!v) return;
      if (/(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4})|(\d{2,6}-\d{2,6}-\d{2,8})/.test(v)) {
        const ok = await P.ask('전화번호나 계좌번호처럼 보이는 내용이 있어요.\n모르는 사람에게 연락처·계좌를 알려 주면 위험할 수 있어요. 그래도 보낼까요?', { ok: '보내기' });
        if (!ok) return;
      }
      t.value = ''; fit(); t.focus(); post(v);
    };
    bs.onmousedown = e => e.preventDefault();   // 보내기 버튼을 눌러도 입력창에서 커서가 빠지지 않게
    bs.onclick = send;
    const fp = document.getElementById('fPh');
    document.getElementById('bPh').onclick = () => fp.click();
    fp.onchange = async () => {
      const f = fp.files && fp.files[0]; fp.value = ''; if (!f) return;
      const rid = room.id, up = async () => {
        const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
        const raw = EXT[f.type] && f.size <= 15 * 1024 * 1024;   // 원본 그대로
        const blob = raw ? f : await shrink(f);                     // 아이폰 HEIC·아주 큰 사진만 JPEG로
        const type = raw ? f.type : 'image/jpeg';
        const name = `${rid}/${me.id}/${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}.${EXT[type]}`;
        const u = await P.db.storage.from('meet-photos').upload(name, blob, { contentType: type, upsert: false });
        if (u.error) throw u.error;
        return name;
      };
      post('', { url: URL.createObjectURL(f), up });
    };
  }
  // 원본으로 못 올리는 사진(HEIC 등·15MB 넘는 사진)만: 긴 쪽 4096px JPEG로 바꿈
  function shrink(file) {
    return new Promise((ok, no) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, 4096 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
        cv.toBlob(b => b ? ok(b) : no(new Error('사진을 읽지 못했어요.')), 'image/jpeg', 0.92);
      };
      img.onerror = () => { URL.revokeObjectURL(u); no(new Error('사진을 읽지 못했어요.')); };
      img.src = u;
    });
  }

  async function memberMenu(mno) {
    const x = (room.d.members || []).find(m => m.mno === mno); if (!x) return;
    if (x.me) return toast('나예요.');
    if (!room.d.joined) return toast('참여한 사람만 신고·차단할 수 있어요.');
    const items = [];
    if (room.d.mine && !room.d.readonly) items.push({ label: '내보내기', v: 'kick', danger: true });
    items.push({ label: x.hidden ? '차단 풀기는 내 정보 → 숨긴 작성자에서' : '차단 (이 사람 글 안 보기)', v: x.hidden ? null : 'hide' });
    items.push({ label: '신고하기', v: 'report', danger: true });
    const v = await sheet(`${x.nick}${x.model ? ' · ' + x.model : ''}`, items);
    if (v === 'kick') {
      if (!(await P.ask(`${x.nick}님을 내보낼까요?\n내보낸 사람은 이 번개에 다시 들어올 수 없어요.`, { ok: '내보내기', danger: true }))) return;
      act('meet_kick', { m: room.id, p_mno: mno });
    } else if (v === 'hide') {
      if (!(await P.ask(`${x.nick}님의 글을 나에게 안 보이게 할까요?\n한마디에서도 같이 숨겨지고, 내 정보에서 되돌릴 수 있어요.`, { ok: '차단' }))) return;
      try { await call('meet_hide', { m: room.id, p_mno: mno }); try { localStorage.setItem('ppxHid', '1'); } catch (e) {} toast('차단했어요.'); refreshDetail(); } catch (e) { toast(errText(e)); }
    } else if (v === 'report') report(mno, null, x.nick);
  }
  async function msgMenu(id) {
    const m = room.msgs.find(x => x.id === id) || (room.photos || []).find(x => x.id === id); if (!m || m.mno === room.d.my_mno) return;
    const who = memByNo()[m.mno] || { nick: '나간 사람' };
    const v = await sheet(`${who.nick}님의 메시지`, [{ label: '이 메시지 신고하기', v: 'report', danger: true }, ...(who.gone ? [] : [{ label: '이 사람 차단', v: 'hide' }])]);
    if (v === 'report') report(m.mno, id, who.nick);
    else if (v === 'hide') memberMenu(m.mno);
  }
  // 참여하지 않은 사람: 모집 글(제목·소개) 신고 → 서버가 방장에게 접수
  async function reportMeet() {
    if (!me) { await P.ask('로그인하면 이 번개를 신고할 수 있어요.\n로그인하지 않고 알려 주시려면 ppaxse@gmail.com으로 보내 주세요.', { title: '이 번개 신고하기', cancel: false }); return; }
    const r = await sheet('이 번개를 신고하는 이유', [
      { label: '욕설·비하', v: '모집 글: 욕설·비하' }, { label: '성적인 내용·불쾌한 글', v: '모집 글: 성적인 내용·불쾌한 글' },
      { label: '광고·영업·사기 의심', v: '모집 글: 광고·영업·사기 의심' }, { label: '세차와 상관없는 모임', v: '모집 글: 세차와 상관없는 모임' }, { label: '기타', v: '모집 글: 기타' }]);
    if (!r) return;
    try { await call('meet_report', { m: room.id, p_mno: null, p_msg: null, p_reason: r }); toast('신고했어요. 운영자가 확인할게요.'); }
    catch (e) { toast(errText(e)); }
  }
  async function report(mno, msgId, nick) {
    const r = await sheet(`${nick}님을 신고하는 이유`, [
      { label: '욕설·비하·괴롭힘', v: '욕설·비하·괴롭힘' }, { label: '성희롱·불쾌한 사진', v: '성희롱·불쾌한 사진' },
      { label: '광고·영업·사기 의심', v: '광고·영업·사기 의심' }, { label: '노쇼·약속 위반', v: '노쇼·약속 위반' }, { label: '기타', v: '기타' }]);
    if (!r) return;
    try { await call('meet_report', { m: room.id, p_mno: mno, p_msg: msgId, p_reason: r }); toast('신고했어요. 운영자가 확인할게요.'); }
    catch (e) { toast(errText(e)); }
  }

  const DOTS = '<svg class="ic dots" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="신고·차단 메뉴"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
  // ⋯ : 오른쪽에서 밀려 나오는 옆 창 (모임 정보·사진·참여자·메뉴)
  $more.onclick = () => { if (room) drawer(); };
  function drawer() {
    const d = room.d, pl = d.place || {};
    const old = document.getElementById('dw'); if (old) old.remove();
    const mem = (d.members || []).map(x => `<button type="button" class="dm" data-mno="${x.mno}">${avatar(x.car, x.color, 38)}<span class="nk">${x.me ? '<em class="me">나</em>' : ''}${esc(x.nick)}${x.host ? ' <em class="host">방장</em>' : ''}</span>${x.depart ? '<span class="go">출발</span>' : ''}${x.me || !d.joined ? '' : DOTS}</button>`).join('');
    const acts = [];
    if (d.joined && d.mine && !d.readonly) acts.push(['edit', '날짜·시간·장소·정원 바꾸기']);
    if (d.joined && d.mine && !d.readonly) acts.push(['notice', d.notice ? '공지 바꾸기' : '공지 올리기']);
    if (d.joined && !d.readonly) acts.push(['nick', '내 닉네임 바꾸기']);
    if (d.joined && d.mine && !d.readonly) acts.push(['pin', d.locked ? '비밀번호 바꾸기' : '비밀방으로 바꾸기']);
    if (d.locked && d.joined) { if (!d.readonly) acts.unshift(['invite', '초대하기']); } else acts.push(['link', '번개 링크 복사']);
    const dark = () => document.documentElement.dataset.theme === 'dark', themeText = () => dark() ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기';
    if (window.PPXTheme) acts.push(['theme', themeText()]);
    if (d.joined && d.mine && !d.readonly) acts.push(['cancel', '번개 취소하기', 1]);
    if (d.joined) acts.push(['leave', '번개에서 나가기', 1]);
    const bg = document.createElement('div'); bg.className = 'dw-bg'; bg.id = 'dw';
    bg.innerHTML = `<aside class="dw" role="dialog" aria-modal="true" aria-label="대화방 정보">
      <div class="dw-hd"><button type="button" class="dw-x" aria-label="닫기">${IC.chev}</button><b>대화방 정보</b></div>
      <div class="dw-bd">
        <div class="dw-card">${infoHtml(d, '', 'dwMap')}</div>
        <div class="dw-card"><div class="dw-t">사진 <span class="mut" id="dwPn"></span></div><div id="dwPh"><div class="dw-none">불러오는 중…</div></div></div>
        <div class="dw-card"><div class="dw-t">참여자 <span class="mut">${(d.members || []).length}</span></div>
          ${mem}</div>
        ${d.joined && !d.readonly ? '<div class="dw-card" id="dwPush"></div>' : ''}
        <div class="dw-card dw-acts">${acts.map(a => `<button type="button" data-v="${a[0]}"${a[2] ? ' class="danger"' : ''}>${a[1]}</button>`).join('')}</div>
      </div></aside>`;
    document.body.appendChild(bg);
    document.documentElement.classList.add('dw-open');
    requestAnimationFrame(() => bg.classList.add('on'));
    const shut = () => { bg.classList.remove('on'); document.documentElement.classList.remove('dw-open'); setTimeout(() => bg.remove(), 220); };
    const close = backable(shut);
    bg.onclick = e => { if (e.target === bg) close(); };
    bg.querySelector('.dw-x').onclick = close;
    miniMap(bg.querySelector('#dwMap'), pl);
    pushCard(bg.querySelector('#dwPush'), d.id);
    drawerPhotos(bg);
    bg.querySelectorAll('.dm').forEach(b => b.onclick = () => memberMenu(+b.dataset.mno));
    bg.querySelectorAll('.dw-acts button').forEach(b => b.onclick = async () => {
      const v = b.dataset.v;
      if (v === 'link') {
        const url = location.origin + location.pathname + '#m=' + d.id;
        try { await navigator.clipboard.writeText(url); toast('번개 링크를 복사했어요.'); } catch (e) { await P.ask('아래 링크를 길게 눌러 복사해 주세요.', { cancel: false, text: url }); }
      } else if (v === 'theme') {
        window.__ppxPicked = 1; PPXTheme.set(dark() ? 'light' : 'dark'); b.textContent = themeText();
      } else if (v === 'nick') {
        changeNick(close);
      } else if (v === 'invite') {
        close(); setTimeout(invite, 250);
      } else if (v === 'pin') {
        close(); setTimeout(pinSheet, 250);
      } else if (v === 'edit') {
        close(); setTimeout(editSheet, 250);
      } else if (v === 'notice') {
        const t = await noticeInput(d.notice);
        if (t !== null) { close(); act('meet_set_notice', { m: d.id, t }); }
      } else if (v === 'cancel') {
        if (await P.ask('대화방에 취소 안내가 남고, 더는 글을 쓸 수 없어요.\n알림을 켠 참여자에게는 알림을 보내요.\n취소하면 되돌릴 수 없어요.', { title: '번개를 취소할까요?', ok: '번개 취소하기', cancel: '이어가기', danger: true })) { close(); act('meet_cancel', { m: d.id }); }
      } else if (v === 'leave') {
        if (await P.ask(d.mine && (d.members || []).length < 2 ? '번개에서 나갈까요?\n지금은 혼자라서, 나가면 이 번개가 닫혀요.' : d.mine ? '번개에서 나갈까요?\n가장 먼저 들어온 사람이 방장을 이어받아요.' : '번개에서 나갈까요?\n자리가 남아 있으면 다시 들어올 수 있어요. 다시 들어오면 그 뒤의 대화부터 보여요.', { ok: '나가기', danger: true })) {
          try { await call('meet_leave', { m: d.id }); close(); setTimeout(() => { location.hash = ''; }, 120); } catch (e) { toast(errText(e)); }
        }
      }
    });
  }
  // 옆 창의 '사진' 칸: 화면에 아직 안 불러온 예전 대화의 사진까지 (최근 300장)
  async function drawerPhotos(bg) {
    const r = room, box = bg.querySelector('#dwPh');
    if (!r.d.joined) { box.innerHTML = '<div class="dw-none">참여하면 볼 수 있어요.</div>'; return; }
    const { data, error } = await msgQ().not('photo', 'is', null).order('id', { ascending: false }).limit(300);
    if (room !== r) return;
    if (error) { box.innerHTML = '<div class="dw-none">사진을 불러오지 못했어요.</div>'; return; }
    r.photos = data; await signPhotos(data);
    const ph = data.filter(m => r.urls[m.photo]);
    bg.querySelector('#dwPn').textContent = ph.length || '';
    box.innerHTML = ph.length ? `<div class="dw-ph">${ph.map(m => `<button type="button" data-u="${esc(r.urls[m.photo])}" data-id="${m.mno !== r.d.my_mno ? m.id : ''}"><img loading="lazy" src="${esc(r.urls[m.photo])}" alt="공유된 사진"></button>`).join('')}</div>` : '<div class="dw-none">아직 공유된 사진이 없어요.</div>';
    box.querySelectorAll('button').forEach(b => b.onclick = () => viewPhoto(b.dataset.u, +b.dataset.id || null));
  }
  // 옆 창의 '알림' 칸
  async function pushCard(box, id) {
    if (!box) return;
    const line = (label, sub, on, act) => `<button type="button" class="sw-row" role="switch" aria-checked="${on}" data-a="${act}"><span><b>${label}</b><small>${sub}</small></span><i class="sw"></i></button>`;
    const draw = async () => {
      if (!PU || !PU.supported) { box.innerHTML = '<div class="dw-t">알림</div><div class="dw-none">이 화면에서는 휴대폰 알림을 받을 수 없어요.</div>'; return; }
      const on = PU.on();
      const muted = on ? await call('meet_muted', { m: id }).catch(() => false) : false;
      box.innerHTML = '<div class="dw-t">알림</div>' + line('알림 받기', '취소·약속 변경·모이기 2시간 전', on, 'dev') + (on ? line('새 글 알림', '이 방에서만 켜고 꺼요. 연달아 온 글은 10초에 한 번만 울리고 조용히 쌓여요', !muted, 'mute') : '');
      box.querySelectorAll('.sw-row').forEach(b => b.onclick = async () => {
        b.disabled = true;
        try {
          if (b.dataset.a === 'dev') { if (on) { await PU.disable(); toast('이 기기의 알림을 껐어요.'); } else await pushOn(); }
          else await call('meet_mute', { m: id, p_on: !muted });
        } catch (e) { toast(errText(e)); }
        draw(); drawBell();
      });
    };
    draw();
  }
  // 휴대폰 뒤로가기 버튼을 누르면 방에서 나가지 않고 열린 창만 닫히게: 창을 열 때 기록을 하나 넣어 둠
  const backStack = []; let skipPop = 0;
  window.addEventListener('popstate', () => { if (skipPop) { skipPop--; return; } const f = backStack.pop(); if (f) f(); });
  function backable(shut) {
    let done = false;
    const onBack = () => { if (!done) { done = true; shut(); } };
    history.pushState({ meetLayer: 1 }, '', location.href);
    backStack.push(onBack);
    return () => {   // 닫기 버튼·바깥 누름: 넣어 둔 기록을 되돌리며 닫음
      if (done) return;
      const i = backStack.indexOf(onBack); if (i >= 0) backStack.splice(i, 1);
      done = true; shut(); skipPop++; history.back();
    };
  }
  function viewPhoto(u, msgId) {
    const bg = document.createElement('div'); bg.className = 'pv';
    bg.innerHTML = `<img src="${esc(u)}" alt="공유된 사진"><button type="button" class="x" aria-label="닫기">✕</button>${msgId ? '<button type="button" class="rp">신고·차단</button>' : ''}`;
    const close = backable(() => bg.remove());
    bg.onclick = e => { close(); if (e.target.classList.contains('rp')) msgMenu(msgId); };
    document.body.appendChild(bg);
  }
  function noticeInput(cur) {
    return new Promise(res => {
      const bg = document.createElement('div'); bg.className = 'sheet-bg';
      bg.innerHTML = `<div class="sheet"><div class="hd">공지는 대화방 위에 고정돼요. 비우면 공지가 내려가요. (200글자)</div><textarea class="inp" id="nT" maxlength="200" style="min-height:90px">${esc(cur || '')}</textarea><div class="row2" style="margin-top:10px"><button type="button" class="btn ghost" id="nC" >닫기</button><button type="button" class="btn teal" id="nO">올리기</button></div></div>`;
      document.body.appendChild(bg);
      const done = v => { bg.remove(); res(v); };
      bg.querySelector('#nC').onclick = () => done(null);
      bg.querySelector('#nO').onclick = () => done(bg.querySelector('#nT').value.trim());
      bg.onclick = e => { if (e.target === bg) done(null); };
      setTimeout(() => bg.querySelector('#nT').focus(), 50);
    });
  }

  // ── 시작 ──
  (async () => {
    if (!P || !P.ready) { $c.innerHTML = '<div class="empty">연결하지 못했어요. 잠시 후 다시 열어 주세요.</div>'; return; }
    await loadMe(); booted = true;
    const back = me ? takeBack() : '';
    if (me && !back && !location.hash && me.agreed_at && Date.now() - new Date(me.agreed_at) < 864e5 && /\/(login|join|finish)\.html/.test(document.referrer) && !localStorage.getItem('ppxMeetHi')) fromAuth = true;
    if (me) try { localStorage.setItem('ppxMeetHi', '1'); } catch (e) {}
    if (back) location.hash = back; else route();   // 해시를 바꾸면 route가 불림. 뒤로 가면 목록
    if (me && PU) PU.sync();
  })();
})();
