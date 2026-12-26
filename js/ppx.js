// 빡세 공통: Supabase 연결, 로그인, 세차장 데이터
// 사용하는 페이지에서 순서대로 불러옴:
//   1) supabase-js (cdn.jsdelivr.net/npm/@supabase/supabase-js@2)
//   2) js/config.js
//   3) js/ppx.js
(function () {
  const cfg = window.PPX_CONFIG || {};
  // 안드로이드 앱(버전 5부터)이 첫 주소에 붙이는 ?app=버전 → 이 창 동안 기억하고 주소에서는 지움. js/push.js 가 앱이 직접 받는 알림을 쓸지 정함
  try {
    const u = new URL(location.href), v = u.searchParams.get('app');
    if (/^\d{1,6}$/.test(v || '')) { sessionStorage.setItem('ppxAppV', v); u.searchParams.delete('app'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
  } catch (e) {}
  const ready = !!(cfg.url && cfg.key && window.supabase && window.supabase.createClient);
  const db = ready ? window.supabase.createClient(cfg.url, cfg.key) : null;

  const PLACE_COLS = 'id,name,addr,region,type,types,lat,lng,tel,hours,price,price_note,h24,foam,under,indoor,myitem,reserve,info,checked_at,check_count,comment_count';

  // 다른 페이지(마이페이지·커뮤니티)가 아직 쓰는 예전 형식의 로그인 정보도 맞춰 둠
  function syncLocalUser(profile, email) {
    try {
      if (!profile) { localStorage.removeItem('ppaxseUser'); return; }
      const prev = JSON.parse(localStorage.getItem('ppaxseUser') || 'null') || {};
      const same = prev.email === email;
      localStorage.setItem('ppaxseUser', JSON.stringify({
        email,
        userNick: profile.nickname || '',
        skill: profile.skill || '',
        cars: profile.cars || [],
        role: profile.role || 'user',
        points: same ? (prev.points || 0) : 0,
        posts: same ? (prev.posts || []) : [],
        lightning: same ? (prev.lightning || []) : []
      }));
    } catch (e) { /* 저장소를 못 쓰는 환경이면 무시 */ }
  }

  function koError(err) {
    const m = (err && (err.message || err.error_description || String(err))) || '';
    if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않아요';
    if (/Email not confirmed/i.test(m)) return '메일함에서 인증 링크를 먼저 눌러주세요';
    if (/already registered|already been registered/i.test(m)) return '이미 가입된 이메일이에요. 로그인해 주세요';
    if (/Password should be at least/i.test(m)) return '비밀번호가 너무 짧아요';
    // 2026-12-08: 유출된 적 있는 흔한 비밀번호 거절(Supabase 보안 기능) — 영어 그대로 뜨던 것
    if (/known to be weak|easy to guess|pwned|weak_password/i.test(m) || (err && err.code === 'weak_password')) return '너무 흔하거나 유출된 적 있는 비밀번호예요. 다른 비밀번호로 바꿔 주세요';
    if (/rate limit|too many/i.test(m)) return '잠시 후 다시 시도해 주세요';
    if (/Failed to fetch|NetworkError/i.test(m)) return '인터넷 연결을 확인해 주세요';
    if (/Anonymous sign-ins are disabled/i.test(m)) return '지금은 가입 없이 보낼 수 없어요. 로그인해 주세요';
    if (/place_comment_reports_comment_reporter_key/i.test(m)) return '이미 신고하신 한마디예요. 확인 후 조치할게요';
    if (/captcha/i.test(m)) return '사람 확인이 끝나지 않았어요. 다시 시도해 주세요';
    if (/place_checks_once_idx|duplicate key/i.test(m)) return '오늘 이미 확인해 주셨어요. 고마워요!';
    if (/row-level security/i.test(m)) return '보낼 수 없는 내용이에요. 새로고침 후 다시 시도해 주세요';
    return m || '문제가 생겼어요. 잠시 후 다시 시도해 주세요';
  }

  // 예전 방식이 휴대폰에 그대로 저장해 둔 아이디·비밀번호 목록은 지움 (보안)
  try { localStorage.removeItem('ppaxseUsers'); } catch (e) {}

  let profileCache = null;

  // ── 유입 경로 꼬리표 (?ref=cafe 등). 기기에 처음 들어온 경로만 기억 ──
  function myRef() {
    try {
      // ?ref= 가 먼저, 없으면 광고 링크의 utm_source 를 'u-이름'으로 (2026-12-14 시험). 기기에 처음 붙은 표시만 남음
      const sp = new URLSearchParams(location.search);
      const us = (sp.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 28);
      const q = ((sp.get('ref') || '') || (us ? 'u-' + us : '')).toLowerCase();
      if (/^[a-z0-9_-]{1,30}$/.test(q) && !localStorage.getItem('ppxRef')) localStorage.setItem('ppxRef', q);
      return localStorage.getItem('ppxRef') || null;
    } catch (e) { return null; }
  }
  myRef();

  // ── 차종 아이콘 (사진 대신 차종 그림 + 색) ──
  const CAR_PATHS = {
    sedan:  'M6 30 L12 21 Q14 18 18 18 L38 18 Q42 18 45 21 L52 27 L58 28 Q62 29 62 33 L62 38 L4 38 L4 33 Q4 30 6 30 Z',
    coupe:  'M5 31 L15 20 Q17 18 21 18 L34 18 Q39 18 43 22 L50 28 L58 29 Q62 30 62 34 L62 38 L4 38 L4 34 Q4 31 5 31 Z',
    sports: 'M4 33 L16 24 Q19 22 24 22 L36 22 Q41 22 45 25 L52 29 L60 30 Q62 31 62 34 L62 38 L4 38 Z',
    suv:    'M5 28 L10 16 Q11 14 14 14 L42 14 Q45 14 47 17 L53 25 L59 26 Q62 27 62 31 L62 38 L4 38 L4 30 Q4 28 5 28 Z',
    van:    'M4 14 Q4 12 7 12 L44 12 Q48 12 51 16 L58 25 Q62 27 62 31 L62 38 L4 38 Z',
    truck:  'M4 24 L32 24 L32 13 Q32 12 34 12 L46 12 Q49 12 51 15 L56 23 L60 24 Q62 25 62 29 L62 38 L4 38 Z',
    ev:     'M6 30 L12 21 Q14 18 18 18 L38 18 Q42 18 45 21 L52 27 L58 28 Q62 29 62 33 L62 38 L4 38 L4 33 Q4 30 6 30 Z',
    other:  'M6 30 L12 21 Q14 18 18 18 L38 18 Q42 18 45 21 L52 27 L58 28 Q62 29 62 33 L62 38 L4 38 L4 33 Q4 30 6 30 Z'
  };
  function carAvatar(type, color, size) {
    const t = CAR_PATHS[type] ? type : 'sedan';
    const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#22d3ee';
    const s = size || 44;
    // 검정·진회색처럼 어두운 차는 밝은 배경에 그려서 잘 보이게
    const n = parseInt(c.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    const bg = lum < 0.35 ? '#dbe7f3' : '#0b1d33', hub = lum < 0.35 ? '#94a3b8' : '#cfe8ff';
    const bolt = t === 'ev' ? '<path d="M35 22 L29 31 L33 31 L31 37 L38 28 L34 28 Z" fill="#04111e"/>' : '';
    const boltFill = lum < 0.35 ? '#fbbf24' : '#04111e';
    return `<svg width="${s}" height="${s}" viewBox="0 0 66 66" role="img" aria-label="내 차 아이콘" style="display:block;border-radius:50%;background:${bg}">
      <g transform="translate(0 8)"><path d="${CAR_PATHS[t]}" fill="${c}"/>${bolt.replace('#04111e', boltFill)}
      <circle cx="17" cy="38" r="6" fill="#04111e"/><circle cx="17" cy="38" r="2.5" fill="${hub}"/>
      <circle cx="49" cy="38" r="6" fill="#04111e"/><circle cx="49" cy="38" r="2.5" fill="${hub}"/></g></svg>`;
  }

  // 12/10: 위 줄 '내 정보' 버튼에 쓸 내 차 그림을 이 기기에 저장 (가이드 화면처럼 회원 정보를 못 불러오는 곳에서도 보이게). theme.js가 그림
  function saveAvatar(p) {
    try {
      // 운영자 표시: 홈 광고창을 '오늘 그만 보기'와 상관없이 띄우는 데만 씀 (권한은 서버에서 따로 검사)
      if (p && p.role === 'admin') localStorage.setItem('ppxIsAdmin', '1'); else localStorage.removeItem('ppxIsAdmin');
      if (!p) localStorage.removeItem('ppxAvatarSvg');
      else localStorage.setItem('ppxAvatarSvg', carAvatar(p.avatar_car || (p.cars || [])[0] || 'sedan', p.avatar_color, 24));
      window.dispatchEvent(new Event('ppx-avatar'));
    } catch (e) {}
  }

  // ── 사람 확인(CAPTCHA, Cloudflare Turnstile) ──
  // config.js 에 captcha(사이트 키)를 넣었을 때만 동작. 비어 있으면 아무것도 안 함.
  // 대부분은 화면에 아무것도 안 뜨고, 의심스러울 때만 체크 상자가 뜸.
  let tsLoading = null;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    if (!tsLoading) tsLoading = new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async = true; sc.onload = () => ok(); sc.onerror = () => { tsLoading = null; no(new Error('captcha load failed')); };
      document.head.appendChild(sc);
    });
    return tsLoading;
  }
  async function captchaToken() {
    if (!cfg.captcha) return undefined;
    await loadTurnstile();
    return new Promise((ok, no) => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999';
      document.body.appendChild(box);
      let wid = null;
      const done = (fn, v) => { try { window.turnstile.remove(wid); } catch (e) {} box.remove(); fn(v); };
      wid = window.turnstile.render(box, {
        sitekey: cfg.captcha, appearance: 'interaction-only', language: 'ko',
        callback: t => done(ok, t),
        'error-callback': () => done(no, new Error('captcha failed')),
        'timeout-callback': () => done(no, new Error('captcha timeout'))
      });
    });
  }

  // 제한에 걸린 요청은 운영자가 볼 수 있게 따로 기록 (기록 실패는 무시)
  const LIMIT_RE = /오늘은 더 보낼 수 없어요|초에 한 번씩|같은 내용은|하루 신고는|확인을 기다리는|방금 이 세차장|이 기기에서는 지금 보낼 수 없어요/;
  async function guarded(kind, fn) {
    try { return await fn(); }
    catch (e) {
      const m = (e && (e.message || String(e))) || '';
      if (db && LIMIT_RE.test(m)) { try { await db.rpc('ppx_log_block', { k: kind, m: m.slice(0, 200) }); } catch (x) {} }
      throw e;
    }
  }

  // ── 가입 없이 쓰기 ──
  // 제보·추가 요청·확인을 할 때만 기기에 보이지 않는 이름표(익명 로그인)를 만듦.
  // 가입하거나 로그인하면 그동안 이 기기로 보낸 것을 계정으로 옮김 (1회용 번호 사용)
  const CLAIM_KEY = 'ppxClaim';
  const isAnonUser = u => !!(u && (u.is_anonymous || (u.app_metadata && u.app_metadata.provider === 'anonymous')));
  async function prepareClaim() {
    try {
      const { data: { session } } = await db.auth.getSession();
      if (!session || !isAnonUser(session.user)) return;
      const { data } = await db.rpc('start_claim');
      if (data) localStorage.setItem(CLAIM_KEY, data);
    } catch (e) { /* 옮기기는 덤: 실패해도 가입·로그인은 계속 */ }
  }
  async function finishClaim() {
    let t = null;
    try { t = localStorage.getItem(CLAIM_KEY); } catch (e) {}
    if (!t) return 0;
    try {
      const { data, error } = await db.rpc('finish_claim', { t });
      if (!error) localStorage.removeItem(CLAIM_KEY);
      return data || 0;
    } catch (e) { return 0; }
  }

  // ── 세차장 정보 항목 (지도·제보·후기·운영자 화면이 함께 씀) ──
  // l: 이름, s: 후기 칩 이름, col: places 표의 칸 / 없으면 places.info 안에 저장
  const FIELDS = [
    { k: 'foam',     l: '폼건',          s: '💨 폼건',         col: true },
    { k: 'fbrush',   l: '폼브러시',      s: '🧽 폼브러시' },
    { k: 'wax',      l: '왁스 코팅',     s: '✨ 왁스 코팅' },
    { k: 'steam',    l: '스팀 세차',     s: '🌫️ 스팀세차' },
    { k: 'under',    l: '하부 세차',     s: '⬇️ 하부세차',     col: true },
    { k: 'finisher', l: '마무리 직원',   s: '🙋 마무리 직원' },
    { k: 'gasdisc',  l: '주유 시 할인',  s: '⛽ 주유 시 할인' },
    { k: 'inclean',  l: '실내 청소',     s: '🧼 실내 청소' },
    { k: 'seatout',  l: '시트 탈거',     s: '💺 시트 탈거' },
    { k: 'indoor',   l: '실내 베이',     s: '🏠 실내 베이',    col: true },
    { k: 'hotwater', l: '온수',          s: '♨️ 온수' },
    { k: 'airgun',   l: '에어건',        s: '🌬️ 에어건' },
    { k: 'vacuum',   l: '진공청소기',    s: '🧹 진공청소기' },
    { k: 'mat',      l: '매트 세척기',   s: '🧺 매트 세척기' },
    { k: 'dry',      l: '드라잉 공간',   s: '🧻 드라잉 공간' },
    { k: 'myitem',   l: '개인 용품 사용', s: '🪣 개인 용품 OK', col: true },
    { k: 'reserve',  l: '예약 필요',     s: '📅 예약제',       col: true },
    { k: 'toilet',   l: '화장실',        s: '🚻 화장실' },
    { k: 'h24',      l: '24시간 운영',   s: '🕐 24시간',       col: true },
    { k: 'lounge',   l: '대기 공간',     s: '🛋️ 대기 공간' },
    { k: 'brush',    l: '브러시',        s: '🪥 브러시' }   // 예전 항목: 운영자 화면에만
  ];
  // 세차장 종류별로 받는 항목 (이 순서대로 보여줌)
  const TYPE_FIELDS = {
    self:    ['foam','fbrush','wax','under','indoor','hotwater','airgun','vacuum','mat','dry','myitem','toilet','h24','lounge'],
    notouch: ['under','airgun','vacuum','mat','dry','toilet','h24','lounge'],   // 개인 용품은 셀프세차에서만
    auto:    ['under','finisher','gasdisc','airgun','vacuum','mat','dry','toilet','h24'],
    hand:    ['steam','under','inclean','reserve','toilet','lounge'],   // 24시간 운영은 손세차에서 묻지 않음
    detail:  ['steam','under','seatout','reserve','toilet','lounge']
  };
  const TYPE_ORDER = ['self','hand','notouch','auto','detail'];
  // 고른 종류들의 항목을 합침 (겹치면 한 번만). 종류를 모르면 전부
  function fieldsFor(types) {
    let t = TYPE_ORDER.filter(x => (types || []).includes(x));
    if (!t.length) t = TYPE_ORDER;
    const keys = [...new Set(t.flatMap(x => TYPE_FIELDS[x]))];
    return keys.map(k => FIELDS.find(f => f.k === k));
  }
  const PAY = { card: '카드', cash: '현금', coin: '동전 교환기', pay: '간편결제' };
  const SVC = { coat: '코팅', ppf: 'PPF', polish: '광택', interior: '실내 클리닝', tint: '썬팅' };
  const VISIT = { today: '오늘 다녀옴', week: '이번 주', month: '이번 달', older: '더 오래전', none: '직접 안 가봄' };
  // 세차장 종류 → 추가 입력칸 묶음 (self: 칸 수·요금, auto: 높이 제한, hand: 서비스)
  function groupsFor(types) {
    const t = types || [];
    const g = new Set(['all']);
    if (t.includes('self')) g.add('self');
    if (t.includes('notouch') || t.includes('auto')) g.add('auto');
    if (t.includes('hand') || t.includes('detail')) g.add('hand');
    if (g.size === 1) { g.add('self'); g.add('auto'); g.add('hand'); }   // 종류를 모르면 전부
    return g;
  }
  // 항목 값 읽기 (칸 또는 info)
  const fieldVal = (p, f) => f.col ? (p[f.k] ?? null) : ((p.info || {})[f.k] ?? null);

  // ── 화면 안 확인 창 (브라우저 confirm/prompt/alert 대신: 카카오톡·인스타 안 브라우저나 앱 화면에서도 뜸) ──
  // await PPX.ask('이 한마디를 신고할까요?', { ok: '신고하기' }) → true/false
  // opts: ok, cancel(false면 버튼 없음), danger(빨간 버튼), type(이 글자를 입력해야 확인 버튼이 켜짐), text(복사용 글 상자)
  // edit: { label, value, max, hint, submit(글자) } → 글자를 고쳐 적는 칸. submit 이 오류 문구를 돌려주면 창을 닫지 않고 보여 줌. 결과는 적은 글자(취소는 false)
  const ASK_DARK = { 'rgba(242,241,236,.72)': 'rgba(6,10,9,.74)', '#FFFFFF': '#1D2825', 'rgba(150,170,60,.35)': 'rgba(255,255,255,.14)', '#262B33': '#E4E8E6', '#C82828': '#FF9A8F',
    'rgba(38,43,51,.225)': 'rgba(0,0,0,.5)', 'rgba(38,43,51,.16)': 'rgba(255,255,255,.22)', 'rgba(38,43,51,.72)': 'rgba(217,220,227,.78)', 'rgba(38,43,51,.8)': 'rgba(217,220,227,.88)',
    '#F2F5F3': '#293834', '#5B6B66': '#B8C8C4', '#EAF2EE': '#293834', '#15332B': '#E4E8E6', '#11675D': '#84CCB9', '#2E7D4F': '#8FD6A8', 'rgba(38,43,51,.6)': 'rgba(217,220,227,.7)', 'rgba(38,43,51,.203)': 'rgba(0,0,0,.5)' };
  const isDark = () => document.documentElement.dataset.theme === 'dark', dk = c => isDark() ? c.replace(/#[0-9A-F]{6}|rgba\([^)]*\)/g, x => ASK_DARK[x] || x) : c;
  function ask(msg, opts) {
    const o = Object.assign({ ok: '확인', cancel: '취소', danger: false, type: '', text: '', title: '', stack: false, teal: false, edit: null }, opts || {});
    // 어두운 화면이면 창도 어둡게 (2026-12-24)
    const dark = isDark();
    return new Promise(resolve => {
      const prev = document.activeElement;
      const wrap = document.createElement('div');
      wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
      wrap.style.cssText = dk('position:fixed;inset:0;z-index:10000;background:rgba(242,241,236,.72);display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit');
      const box = document.createElement('div');
      box.style.cssText = dk('width:100%;max-width:360px;background:#FFFFFF;border:1px solid rgba(150,170,60,.35);border-radius:18px;padding:22px 20px 18px;color:#262B33;box-shadow:0 20px 50px rgba(38,43,51,.225)');
      const p = document.createElement('div');
      p.style.cssText = 'font-size:15px;line-height:1.6;white-space:pre-line;word-break:keep-all';
      if (o.title) { const h = document.createElement('div'); h.style.cssText = 'font-size:18px;font-weight:900;line-height:1.4;margin-bottom:8px;word-break:keep-all'; h.textContent = o.title; box.appendChild(h); wrap.setAttribute('aria-label', o.title); }
      p.textContent = msg; box.appendChild(p);
      const field = el => { el.style.cssText = dk('width:100%;margin-top:14px;padding:11px 12px;border-radius:12px;border:1px solid rgba(38,43,51,.16);background:#FFFFFF;color:#262B33;font-family:inherit;font-size:15px;box-sizing:border-box'); box.appendChild(el); return el; };
      let input = null;
      if (o.type) { input = field(document.createElement('input')); input.placeholder = o.type; input.autocomplete = 'off'; }
      if (o.text) { const ta = field(document.createElement('textarea')); ta.readOnly = true; ta.rows = 6; ta.value = o.text; ta.style.fontSize = '13px'; setTimeout(() => ta.select(), 0); }
      let ed = null, edErr = null;
      if (o.edit) {
        const lb = document.createElement('label'); lb.style.cssText = 'display:block;margin-top:16px;font-size:13.5px;font-weight:800'; lb.textContent = o.edit.label; box.appendChild(lb);
        ed = field(document.createElement('input')); ed.id = 'askEdit'; ed.style.marginTop = '6px'; ed.style.fontSize = '16px'; ed.maxLength = o.edit.max || 20; ed.value = o.edit.value || ''; ed.placeholder = o.edit.label; ed.autocomplete = 'off'; lb.htmlFor = 'askEdit'; if (o.edit.num) { ed.inputMode = 'numeric'; ed.placeholder = '0000'; }
        if (o.edit.hint) { const h = document.createElement('div'); h.id = 'askHint'; h.style.cssText = dk('font-size:12.5px;line-height:1.5;margin-top:6px;color:rgba(38,43,51,.72);word-break:keep-all'); h.textContent = o.edit.hint; box.appendChild(h); }
        edErr = document.createElement('div'); edErr.id = 'askErr'; edErr.setAttribute('role', 'alert'); edErr.style.cssText = dk('font-size:13px;font-weight:700;line-height:1.5;color:#C82828;word-break:keep-all'); box.appendChild(edErr);
        ed.setAttribute('aria-describedby', 'askHint askErr'); ed.oninput = () => { edErr.textContent = ''; };
        wrap.style.overflowY = 'auto';
      }
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;margin-top:18px' + (o.stack ? ';flex-direction:column-reverse' : '');
      const btn = (label, main) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
        b.style.cssText = (o.stack ? 'flex:none;width:100%' : 'flex:1') + ';min-height:46px;border-radius:12px;font-family:inherit;font-size:15px;font-weight:800;cursor:pointer;' +
          (main ? `border:none;color:#F2F1EC;background:${o.danger ? '#C82828' : dark ? '#18766B' : o.teal ? '#0F4A44' : '#262B33'}` : dk('border:1px solid rgba(38,43,51,.16);background:transparent;color:rgba(38,43,51,.8)'));
        row.appendChild(b); return b;
      };
      const no = o.cancel === false ? null : btn(o.cancel, false), yes = btn(o.ok, true);
      box.appendChild(row); wrap.appendChild(box); document.body.appendChild(wrap);
      let busy = false;   // 서버에 보내는 동안은 닫지 않음
      const done = v => { if (busy) return; document.removeEventListener('keydown', onKey, true); wrap.remove(); try { prev && prev.focus && prev.focus(); } catch (e) {} resolve(v); };
      const check = () => { if (input) { const okNow = input.value.trim() === o.type; yes.disabled = !okNow; yes.style.opacity = okNow ? '1' : '.4'; } };
      const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); done(o.cancel === false ? true : null); } else if (e.key === 'Enter' && !yes.disabled && e.target.tagName !== 'TEXTAREA' && !(o.edit && (e.isComposing || e.target === no))) { e.preventDefault(); yes.click(); } };
      document.addEventListener('keydown', onKey, true);
      if (input) { input.oninput = check; check(); setTimeout(() => input.focus(), 0); } else setTimeout(() => yes.focus(), 0);
      if (no) no.onclick = () => done(false);
      yes.onclick = async () => {
        if (!ed) return done(true);
        const v = ed.value.replace(/\s+/g, ' ').trim();
        busy = yes.disabled = true; edErr.textContent = '';
        const bad = o.edit.submit ? await o.edit.submit(v) : '';
        busy = yes.disabled = false;
        if (bad) { edErr.textContent = bad; edErr.style.marginTop = '8px'; ed.focus(); return; }
        done(v);
      };
      wrap.onclick = e => { if (e.target === wrap && no) done(null); };   // 고르지 않고 닫으면 null (취소 단추는 false)
    });
  }

  const PPX = {
    ask,
    ready,
    db,
    koError,
    captchaToken,
    FIELDS, TYPE_FIELDS, fieldsFor, PAY, SVC, VISIT, groupsFor, fieldVal,

    // 로그인 상태 + 회원 정보(닉네임·역할 등). 로그인 안 했으면 null
    async me() {
      if (!ready) return null;
      const { data: { session } } = await db.auth.getSession();
      if (!session || isAnonUser(session.user)) { profileCache = null; saveAvatar(null); return null; }   // 가입 없이 쓰는 중이면 '로그인 안 함'
      if (profileCache && profileCache.id === session.user.id) return profileCache;
      await finishClaim();
      const { data, error } = await db.from('profiles')
        .select('id,nickname,skill,cars,role,home,avatar_car,avatar_color,car_model,car_models,marketing_email_at,marketing_email_off_at,agreed_at').eq('id', session.user.id).maybeSingle();
      if (error) throw error;
      profileCache = data ? { ...data, email: session.user.email, provider: (session.user.app_metadata || {}).provider || 'email' } : null;
      // 2026-12-21 간편 로그인(카카오 등): 약관·만 14세 동의 전이면 '가입 마무리' 화면으로 먼저 보냄
      if (profileCache && PPX.needsFinish(profileCache) && !/finish\.html$/.test(location.pathname)) {
        const here = location.pathname.split('/').pop() || 'map.html';
        // 로그인·가입 화면으로 돌아온 경우에는 그 화면이 들고 있던 next(원래 보던 곳)를 이어서 넘김 (2026-12-23, 지도로 가던 것 고침)
        const nx = /^(login|join)\.html$/.test(here) ? new URLSearchParams(location.search).get('next') || '' : here;
        location.replace('finish.html?next=' + encodeURIComponent(/^(r\/(\?[\w=&%-]*)?|[\w-]+\.html(\?[\w=&%-]*)?)$/.test(nx) ? nx : 'map.html'));
        return null;
      }
      syncLocalUser(profileCache, session.user.email);
      saveAvatar(profileCache);
      return profileCache;
    },

    // 가입 없이 제보할 때: 이미 로그인(또는 익명)이면 그대로, 아니면 익명 이름표를 만듦. 사용자 id 반환
    async ensureUser() {
      const { data: { session } } = await db.auth.getSession();
      if (session) return session.user.id;
      const captchaTk = await captchaToken();
      const ref = myRef();
      const { data, error } = await db.auth.signInAnonymously({ options: { captchaToken: captchaTk, data: ref ? { ref } : {} } });
      if (error) throw error;
      return data.user.id;
    },

    // 지금 기기의 사용자 id (가입 없이 쓰는 중이어도). 아무것도 없으면 null
    async myId() {
      if (!ready) return null;
      const { data: { session } } = await db.auth.getSession();
      return session ? session.user.id : null;
    },

    async isAnon() {
      if (!ready) return false;
      const { data: { session } } = await db.auth.getSession();
      return !!session && isAnonUser(session.user);
    },

    async signIn(email, password) {
      await prepareClaim();
      const captchaTk = await captchaToken();
      const { error } = await db.auth.signInWithPassword({ email, password, options: captchaTk ? { captchaToken: captchaTk } : undefined });
      if (error) throw error;
      profileCache = null;
      return PPX.me();
    },

    // 반환값: 바로 로그인되면 회원 정보, 메일 인증이 필요하면 { needsConfirm: true }
    async signUp({ email, password, nickname, skill, cars, avatar_car, avatar_color, car_model, signup_source, signup_note, age14, marketing_email }) {
      // 인증 메일 링크를 누르면 로그인 화면 → 원래 보던 곳(?next=)으로
      const nx = new URLSearchParams(location.search).get('next');
      const back = location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html' +   // 주소 뒤 ?next=r/ 의 '/'에 속지 않게 경로만 씀
        (nx && /^(r\/(\?[\w=&%-]*)?|[\w-]+\.html(\?[\w=&%-]*)?)$/.test(nx) ? '?next=' + encodeURIComponent(nx) : '');
      await prepareClaim();
      const captchaTk = await captchaToken();
      const { data, error } = await db.auth.signUp({
        email, password,
        options: { data: { nickname, skill, cars, avatar_car, avatar_color, car_model, signup_source, signup_note, age14: !!age14, marketing_email: !!marketing_email, ref: myRef() }, emailRedirectTo: back, captchaToken: captchaTk }
      });
      if (error) throw error;
      // 이미 가입된 이메일이면 Supabase가 빈 identities 로 응답함
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('already registered');
      }
      if (!data.session) return { needsConfirm: true };
      profileCache = null;
      return PPX.me();
    },

    // ── 간편 로그인 (2026-12-21, 카카오) ──
    // 이메일 가입이 아닌데 약관 동의 기록이 없으면 가입 마무리가 필요함
    needsFinish(p) { return !!p && p.provider !== 'email' && p.provider !== 'anonymous' && !p.agreed_at; },
    // 아이폰 앱 안에서는 Apple 로그인 연결이 있는 새 앱(1.1~)에서만 간편 로그인 버튼을 보임 (애플 심사 4.8)
    // 예전 앱(1.0)은 연결이 없어서 카카오 버튼도 숨김
    socialOk() { return !/PpaxseApp-iOS/.test(navigator.userAgent || '') || PPX.appleOk(); },
    // Apple로 계속하기: 아이폰 앱(1.1~) 안에서만 (2026-12-21)
    appleOk() {
      try { return /PpaxseApp-iOS/.test(navigator.userAgent || '') && !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.ppxApple); }
      catch (e) { return false; }
    },
    // 아이폰 기본 애플 로그인 창 → 받은 증표(token)로 Supabase 로그인. 끝나면 호출한 쪽이 다음 화면으로 이동
    // (처음 온 분은 PPX.me()가 가입 마무리 화면으로 보냄)
    async signInApple() {
      if (!ready) throw new Error('로그인 기능을 준비 중이에요');
      if (!PPX.appleOk()) throw new Error('아이폰 앱에서만 쓸 수 있어요');
      const raw = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
      const hashed = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))].map(b => b.toString(16).padStart(2, '0')).join('');
      const r = await new Promise(resolve => {
        const t = setTimeout(() => { window.__ppxAppleDone = null; resolve({ error: 'timeout' }); }, 300000);
        window.__ppxAppleDone = res => { clearTimeout(t); window.__ppxAppleDone = null; resolve(res || { error: 'failed' }); };
        window.webkit.messageHandlers.ppxApple.postMessage({ nonce: hashed });
      });
      if (r.error === 'canceled') throw new Error('애플 로그인을 취소했어요');
      if (r.error || !r.token) throw new Error('애플 로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요');
      await prepareClaim();
      const { error } = await db.auth.signInWithIdToken({ provider: 'apple', token: r.token, nonce: raw });
      if (error) throw error;
      // 애플은 이름을 처음 한 번만 줌 → 가입 마무리 화면 닉네임 칸에 미리 채우는 데만 씀
      try { if (r.name) sessionStorage.setItem('ppxSocialName', String(r.name).slice(0, 20)); } catch (e) {}
      profileCache = null;
      return true;
    },
    // 카카오 화면으로 갔다가 login.html 로 돌아옴 → 처음이면 가입 마무리, 아니면 원래 보던 곳(next)
    async signInKakao(next) {
      if (!ready) throw new Error('로그인 기능을 준비 중이에요');
      await prepareClaim();
      const nx = next && /^(r\/(\?[\w=&%-]*)?|[\w-]+\.html(\?[\w=&%-]*)?)$/.test(next) ? '?next=' + encodeURIComponent(next) : '';
      const back = location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html' + nx;
      const { error } = await db.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: back } });
      if (error) throw error;
    },
    // 가입 마무리 저장: 닉네임·만 14세·약관(필수), 혜택 메일·알게 된 경로(선택)
    async finishSignup({ nickname, age14, marketing, src, note }) {
      const { error } = await db.rpc('ppx_finish_signup', { nick: nickname, age14: !!age14, marketing: !!marketing, src: src || null, note: note || null, ref: myRef() });
      if (error) throw error;
      profileCache = null;
      return PPX.me();
    },

    async signOut() {
      // 로그아웃한 기기로 앞 사람 알림이 가지 않게 알림 주소를 먼저 지움 (2026-12-22 세차번개 알림)
      try {
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration('/'), sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
        if (sub) { await db.rpc('push_off', { p_token: sub.endpoint }); await sub.unsubscribe(); }
      } catch (e) {}
      try { const v = JSON.parse(localStorage.getItem('ppxPushDev')); if (v) await db.rpc('push_off', { p_token: v.d }); } catch (e) {}   // 안드로이드 앱이 직접 받는 알림 (js/push.js)
      if (ready) await db.auth.signOut();
      profileCache = null;
      syncLocalUser(null);
    },

    carAvatar,
    myRef,
    // 내 차 아이콘·모델 바꾸기
    // garage: [{ t: 차종, m: 모델명 }] — 내 차 목록 (2026-12-11, 바꿀 때마다 쌓이던 것 대신 직접 편집)
    // nickname·skill (2026-12-11 이용자 의견): 내 정보에서 닉네임·세차 실력도 바꿈. 안 넘기면 그대로
    async updateAvatar({ avatar_car, avatar_color, car_model, garage, nickname, skill }) {
      const me = await PPX.me();
      if (!me) throw new Error('로그인이 필요해요');
      const row = { avatar_car: avatar_car || null, avatar_color: avatar_color || null, car_model: (car_model || '').trim().slice(0, 40) || null };
      if (typeof nickname === 'string') {
        const n = nickname.trim().replace(/\s+/g, ' ').slice(0, 20);
        if (!n) throw new Error('닉네임을 입력해 주세요');
        row.nickname = n;
      }
      if (['beginner', 'mid', 'bucket', 'pro', 'maniac'].includes(skill)) row.skill = skill;
      if (Array.isArray(garage)) {
        const g = garage.filter(x => x && x.t).slice(0, 8);
        row.cars = g.map(x => x.t);
        row.car_models = g.map(x => (x.m || '').trim().slice(0, 40));
      }
      const { error } = await db.from('profiles')
        .update(row)
        .eq('id', me.id);
      if (error) throw error;
      profileCache = null;
    },
    // 혜택·이벤트 소식 이메일 수신 동의 켜기/끄기. 반환: { on, at, off_at }
    async setMarketing(on) {
      const { data, error } = await db.rpc('ppx_set_marketing', { on_off: !!on });
      if (error) throw error;
      profileCache = null;
      return data;
    },
    // 회원 탈퇴: 계정·프로필 즉시 삭제
    async deleteAccount() {
      const { error } = await db.rpc('delete_my_account');
      if (error) throw error;
      try { await db.auth.signOut(); } catch (e) {}
      profileCache = null;
      syncLocalUser(null);
      try { ['ppxNick', 'ppaxseUser', 'ppxAvatarSvg', 'ppxIsAdmin'].forEach(k => localStorage.removeItem(k)); } catch (e) {}
    },
    // 운영자: 채널별 새 방문자 → 응모 → 가입
    async adminChannelStats(days) {
      const { data, error } = await db.rpc('admin_channel_stats', { days: days || 30 });
      if (error) throw error;
      return data;
    },

    // 승인된 세차장 전부. 개수를 먼저 알아낸 뒤 1,000개씩 동시에 4묶음씩 받아 빠르게 불러옴
    async approvedPlaces() {
      const step = 1000;
      const head = await db.from('places').select('id', { count: 'exact', head: true }).eq('status', 'approved');
      if (head.error) throw head.error;
      const total = head.count || 0, pages = Math.ceil(total / step), out = new Array(pages);
      for (let i = 0; i < pages; i += 4) {
        await Promise.all(Array.from({ length: Math.min(4, pages - i) }, async (_, k) => {
          const from = (i + k) * step;
          const { data, error } = await db.from('places').select(PLACE_COLS)
            .eq('status', 'approved').order('id').range(from, from + step - 1);
          if (error) throw error;
          out[i + k] = data;
        }));
      }
      // 받는 사이에 새로 승인된 곳이 있어 마지막 묶음이 꽉 찼으면 남은 것도 받음
      for (let from = pages * step; ; from += step) {
        if (pages && out[pages - 1].length < step) break;
        const { data, error } = await db.from('places').select(PLACE_COLS)
          .eq('status', 'approved').order('id').range(from, from + step - 1);
        if (error) throw error;
        out.push(data);
        if (data.length < step) break;
      }
      const seen = new Set();
      return out.flat().filter(p => !seen.has(p.id) && seen.add(p.id));
    },

    // ── 기본 지역 (지도를 열 때 위치를 못 받으면 여기로) ──
    // 이 기기에 저장 + 로그인했으면 계정에도 저장해서 다른 기기에서도 쓰임
    async getHome() {
      let me = null;
      try { me = await PPX.me(); } catch (e) {}
      if (me && me.home && me.home.region) return me.home.region;
      try { const h = JSON.parse(localStorage.getItem('ppxHome') || 'null'); return h && h.region || null; } catch (e) { return null; }
    },
    async setHome(region) {
      try {
        if (region) localStorage.setItem('ppxHome', JSON.stringify({ region }));
        else localStorage.removeItem('ppxHome');
      } catch (e) {}
      let me = null;
      try { me = await PPX.me(); } catch (e) {}
      if (!me) return;
      const home = region ? { region } : null;
      const { error } = await db.from('profiles').update({ home }).eq('id', me.id);
      if (!error && profileCache) profileCache.home = home;
    },

    // 세차장 추가 요청 → '대기' 상태로 저장 (서버에서 강제)
    async requestPlace(p) { return guarded('place', async () => {
      await PPX.ensureUser();
      const { data, error } = await db.from('places').insert({
        name: p.name, addr: p.addr || '', region: p.region || '', type: p.type,
        types: p.types && p.types.length ? p.types : [p.type],
        lat: p.lat, lng: p.lng, tel: p.tel || null, memo: p.memo || null
      }).select('id,name,status').single();
      if (error) throw error;
      return data;
    }); },

    async myRequests() {
      const uid = await PPX.myId();
      if (!uid) return [];
      // 제보자 칸(submitted_by)은 공개 조회에서 숨겨서, 내 요청은 서버 함수로 받음 (supabase/migrate_2026-11-20.sql)
      const { data, error } = await db.rpc('my_place_requests');
      if (error) throw error;
      return (data || []).slice(0, 30);
    },

    // ── 운영자 전용 (서버 권한 규칙으로도 막혀 있음) ──
    // 제보 메모·제보자는 공개 조회에서 숨겨서, 운영자는 서버 함수로 받음 (함수 안에서 운영자인지 검사)
    async adminList(status) {
      const { data, error } = await db.rpc('admin_places', { p_status: status === 'pending' ? 'pending' : 'done' });
      if (error) throw error;
      return data || [];
    },

    async adminReview(id, status, fields) {
      const patch = { ...(fields || {}), status };
      const { data, error } = await db.from('places').update(patch).eq('id', id).select('id,status').single();
      if (error) throw error;
      return data;
    },

    // 등록된 세차장 정보 고치기 (종류·시설·숨김 등)
    async adminUpdate(id, fields) {
      const { data, error } = await db.from('places').update(fields).eq('id', id)
        .select(PLACE_COLS + ',status').single();
      if (error) throw error;
      return data;
    },

    // 지도에 있거나 숨긴 세차장을 이름·주소·지역으로 검색
    async adminSearch(q) {
      const term = String(q || '').replace(/[,()%*\\]/g, ' ').trim();
      if (!term) return [];
      const { data, error } = await db.from('places').select(PLACE_COLS + ',status')
        .in('status', ['approved', 'closed', 'unlocated'])
        .or(`name.ilike.%${term}%,addr.ilike.%${term}%,region.ilike.%${term}%`)
        .order('name').limit(30);
      if (error) throw error;
      return data;
    },

    // ── 정보 제보 ("정보가 달라요") ──
    // suggest 예: { type:'notouch', foam:true, under:null, closed:true }  (바꾸자는 항목만)
    // extra: { visit: 'today'|'week'|'month'|'older'|'none', photo: 가격표 사진(Blob) }
    async reportPlace(placeId, suggest, memo, extra) { return guarded('report', async () => {
      const uid = await PPX.ensureUser();
      const ex = extra || {};
      let photo = null;
      if (ex.photo) {
        // 사진을 올리기 전에 보낼 수 있는 제보인지 먼저 확인 (못 보낼 제보의 사진이 남지 않게)
        const pre = await db.rpc('ppx_precheck', { what: 'report', pid: placeId });
        if (pre.error) throw pre.error;
        photo = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const up = await db.storage.from('report-photos').upload(photo, ex.photo, { contentType: 'image/jpeg', upsert: false });
        if (up.error) throw up.error;
      }
      const { data, error } = await db.from('place_reports')
        .insert({ place_id: placeId, suggest: suggest || {}, memo: memo || null, visit: ex.visit || null, photo, via: ex.via || 'map' })
        .select('id,status').single();
      if (error) throw error;
      return data;
    }); },

    // ── 후기 페이지 (r/) ──
    // 이름·주소·지역 검색. 띄어쓰기로 나눈 낱말이 모두 들어간 곳 (예: "구월 셀프")
    async searchPlaces(text, limit) {
      const words = String(text || '').replace(/[,()%*\\.]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4);
      if (!words.length) return [];
      let q = db.from('places').select(PLACE_COLS).eq('status', 'approved');
      words.forEach(w => { q = q.or(`name.ilike.%${w}%,addr.ilike.%${w}%,region.ilike.%${w}%`); });
      const { data, error } = await q.order('name').limit(limit || 30);
      if (error) throw error;
      return data;
    },

    // 내 주변: 위치 둘레 네모 안에서 찾기 (가까운 순 정렬은 화면에서)
    async nearPlaces(lat, lng, km) {
      const d = (km || 3) / 111, dl = d / Math.cos(lat * Math.PI / 180);
      const { data, error } = await db.from('places').select(PLACE_COLS).eq('status', 'approved')
        .gte('lat', lat - d).lte('lat', lat + d).gte('lng', lng - dl).lte('lng', lng + dl).limit(300);
      if (error) throw error;
      return data;
    },

    // 지도용 가벼운 목록 (supabase/migrate_2026-11-18b.sql) — 필요한 칸만 배열 모양으로 한 번에
    //  한 줄: [id, name, addr, region, type, types, lat, lng, 시설비트(foam1·under2·indoor4·h24 8), comment_count, check_count, checked_at]
    //  전화·운영시간·가격·시설 상세는 placeById로 그 한 곳만 받음
    async mapPlaces() {
      const { data, error } = await db.rpc('map_places');
      if (error) throw error;
      return data;   // { v, rows }
    },
    async mapPlacesVersion() {
      const { data, error } = await db.rpc('map_places_version');
      if (error) throw error;
      return data;
    },
    mapRow(r) {
      const f = r[8] || 0;
      return { id: r[0], name: r[1], addr: r[2], region: r[3], type: r[4], types: r[5], lat: +r[6], lng: +r[7],
        foam: f & 1 ? true : null, under: f & 2 ? true : null, indoor: f & 4 ? true : null, h24: f & 8 ? true : null,
        comment_count: r[9] || 0, check_count: r[10] || 0, checked_at: r[11] || null, _lite: true };
    },

    // 다시 찾는 세차장(js/ret.js) 이름·지역 표시용: 승인된 곳만, 없어진 번호는 빠진 채로 돌아옴 (2026-12-14)
    async placesByIds(ids) {
      ids = [...new Set((ids || []).filter(n => Number.isInteger(n) && n > 0))].slice(0, 250);
      const out = [];
      for (let i = 0; i < ids.length; i += 100) {   // 주소 길이 때문에 100개씩
        const { data, error } = await db.from('places').select('id,name,region,addr').in('id', ids.slice(i, i + 100)).eq('status', 'approved');
        if (error) throw error;
        out.push(...(data || []));
      }
      return out;
    },
    async placeById(id) {
      const { data, error } = await db.from('places').select(PLACE_COLS).eq('id', id).eq('status', 'approved').maybeSingle();
      if (error) throw error;
      return data;
    },

    // 한마디
    async comments(placeId, limit) {
      const { data, error } = await db.from('place_comments').select('id,nickname,body,created_at')
        .eq('place_id', placeId).eq('hidden', false).order('created_at', { ascending: false }).limit(limit || 20);
      if (error) throw error;
      return data;
    },
    // 한마디 금지어 필터 (2026-12-16, 애플 심사 1.2) — DB 의 ppx_bad_text(supabase/migrate_2026-12-16.sql)와 같은 목록. 고칠 때 두 곳을 같이
    // 띄어쓰기·숫자·기호를 지우고 봄(씨 1 발 → 씨발). 걸레·가보지·불이 꺼져·미친 가성비·2개 새로 같은 말은 안 걸리게 고름
    BAD_TEXT_MSG: '욕설·링크·휴대폰 번호가 들어 있어서 남길 수 없어요. 고쳐서 다시 남겨 주세요.',
    badText(t) {
      t = String(t || '');
      // '보존나(중)'는 미리 지움 — DB 쪽 (?<!보)와 같은 뜻. 뒤를 보는 정규식은 iOS 16.4 전 사파리에서 파일 전체가 멈춰서 안 씀
      const n = t.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣA-Za-z]/g, '').toLowerCase().replace(/보존나/g, '');
      return /(시발(?!점|전)|씨발|씨빨|씨팔|시팔|썅|병신|븅신|빙신|좆|좃|존나|지랄|개새끼|개새기|개색기|개색히|개세끼|개쉐|미친놈|미친년|미친새끼|씹새|씹년|씹할|씹창|니애미|느금|엠창|섹스|창녀|닥쳐|염병|엿먹|ㅅㅂ|ㅆㅂ|ㅄ|ㅂㅅ|ㅈㄹ|ㅈ같|fuck|shit|bitch)/.test(n)
        || /(https?:\/\/|www\.|01[016789][ .-]?[0-9]{3,4}[ .-]?[0-9]{4})/i.test(t);
    },
    async addComment(placeId, body, nickname) { return guarded('comment', async () => {
      if (!PPX.ugcAgreed()) throw new Error('한마디를 남기려면 커뮤니티 운영정책에 동의해 주세요.');
      if (PPX.badText(body) || PPX.badText(nickname)) throw new Error(PPX.BAD_TEXT_MSG);
      await PPX.ensureUser();
      // 이 기기에서 동의한 기록을 지금 로그인(익명 포함)에 남김. 서버는 동의 기록이 없으면 한마디를 받지 않음 (migrate_2026-11-24b)
      { const { error: e2 } = await db.rpc('ppx_agree_ugc'); if (e2) throw e2; }
      const { data, error } = await db.from('place_comments')
        .insert({ place_id: placeId, body: String(body).trim().slice(0, 200), nickname: nickname ? String(nickname).trim().slice(0, 20) : null })
        .select('id,nickname,body,created_at').single();
      if (error) throw error;
      return data;
    }); },

    // ── 한마디 기프티콘 주간 추첨 ──
    // 한마디를 저장한 직후 응모 (조건 검사는 DB가 함). 돌려주는 값: { code, week, already }
    async enterEvent(commentId) {
      const { data, error } = await db.rpc('ppx_enter_event', { cid: commentId });
      if (error) throw error;
      // 응모한 기기 표시 (2026-12-08): 같은 기기 번호로 '응모만 / 지도·가이드도 이용'을 나눠 봄
      if (data && data.code && !data.already) PPX.track('entry');
      return data;
    },
    // 이번 주 참여 수(실제 숫자), 지난 회차 당첨 번호, 내 응모번호 (누구나)
    async eventStatus() {
      const { data, error } = await db.rpc('ppx_event_status');
      if (error) throw error;
      // 당첨됐으면 한마디를 남긴 세차장 이름(place)을 붙여 줌: 당첨 메일에 자동으로 적힘 (2026-12-26 당첨자 의견). 못 가져오면 예전처럼 빈칸
      const won = (data && data.mine || []).filter(m => m.won);
      if (won.length) try {
        const q = db.from('event_entries').select('code,comment:place_comments(place:places!place_comments_place_id_fkey(name))').in('code', won.map(m => m.code));
        const r = await Promise.race([q, new Promise(ok => setTimeout(ok, 3000))]);
        for (const e of r && r.data || []) { const m = won.find(x => x.code === e.code); if (m && e.comment && e.comment.place) m.place = String(e.comment.place.name || '').trim(); }
      } catch (_) {}
      return data;
    },
    async adminEventWeek(week) {
      const { data, error } = await db.rpc('admin_event_week', { w: week });
      if (error) throw error;
      return data || [];
    },
    async adminEventDraw(week, redraw) {
      const { data, error } = await db.rpc('admin_event_draw', { w: week, redraw: !!redraw });
      if (error) throw error;
      return data || [];
    },

    // 모인 정보 수 (누구나)
    async stats() {
      const { data, error } = await db.rpc('ppx_stats');
      if (error) throw error;
      return data;
    },

    // 운영자: 이벤트(기프티콘 추첨) 응모자 — 기간 안에 후기를 남긴 가입 회원
    async adminEventEntries(from, to) {
      const { data, error } = await db.rpc('admin_event_entries', { p_from: from, p_to: to });
      if (error) throw error;
      return data;
    },

    // 한마디 신고 (한 익명 로그인 세션/계정당 한마디 1회, 하루 10회 제한은 DB에서 검사)
    async reportComment(commentId, reason) { return guarded('comment_report', async () => {
      await PPX.ensureUser();
      const { error } = await db.from('place_comment_reports').insert({ comment_id: commentId, reason });
      if (error) throw error;
    }); },

    // ── 커뮤니티 운영정책 동의 (처음 한마디 전에 한 번, 이 기기에 기억) ──
    ugcAgreed() { try { return localStorage.getItem('ppxUgcOk') === '1'; } catch (e) { return false; } },
    agreeUgc() { try { localStorage.setItem('ppxUgcOk', '1'); } catch (e) {} },
    // 동의 체크칸 (이미 동의했으면 빈 문자열). policyHref: 운영정책 주소
    ugcConsentHtml(id, policyHref) {
      if (PPX.ugcAgreed()) return '';
      return `<label for="${id}" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:13px;line-height:1.5;cursor:pointer">`
        + `<input type="checkbox" id="${id}" onchange="if(this.checked)PPX.agreeUgc()" style="width:18px;height:18px;margin-top:2px;flex:none">`
        + `<span><a href="${policyHref}" target="_blank" style="color:inherit;text-decoration:underline">커뮤니티 운영정책</a>에 동의하고 한마디를 남겨요 (처음 한 번)</span></label>`;
    },
    // 한마디를 보내기 전에 호출: 동의했으면 true (체크칸을 눌렀으면 기억함)
    ugcConsentOk(id) {
      if (PPX.ugcAgreed()) return true;
      const el = document.getElementById(id);
      if (el && el.checked) { PPX.agreeUgc(); return true; }
      return false;
    },

    // ── 이용자 숨기기: 이 작성자의 한마디를 나에게만 안 보이게 (작성자 번호는 서버만 앎) ──
    async hideAuthor(commentId) { return guarded('hide', async () => {
      await PPX.ensureUser();
      const { data, error } = await db.rpc('hide_author', { cid: commentId });
      if (error) throw error;
      try { localStorage.setItem('ppxHid', '1'); } catch (e) {}
      return data;
    }); },
    // 이 기기에서 숨긴 적이 있으면 목록 아래에 '숨긴 작성자 보기'를 보여 줌 (다 숨겨도 되돌릴 수 있게)
    hasHides() { try { return localStorage.getItem('ppxHid') === '1'; } catch (e) { return false; } },
    async myHides() {
      const { data: s } = await db.auth.getSession();
      if (!s || !s.session) return [];
      const { data, error } = await db.rpc('my_hides');
      if (error) throw error;
      return data || [];
    },
    async unhideAuthor(id) {
      const { data, error } = await db.rpc('unhide_author', { hid: id });
      if (error) throw error;
      return data;
    },
    // 숨긴 작성자 목록을 box 안에 그림. 해제하면 onChange() 호출
    async renderHides(box, onChange) {
      const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      box.innerHTML = '<div style="font-size:13px;opacity:.7;padding:8px 0">불러오는 중…</div>';
      let list = [];
      try { list = await PPX.myHides(); } catch (e) { box.innerHTML = `<div style="font-size:13px;padding:8px 0">${esc(PPX.koError(e))}</div>`; return; }
      if (!list.length) { box.innerHTML = '<div style="font-size:13px;opacity:.7;padding:8px 0">숨긴 작성자가 없어요.</div>'; return; }
      box.innerHTML = '<div style="font-size:13px;font-weight:700;margin:6px 0">내가 숨긴 작성자</div>' + list.map(h =>
        `<div data-hid="${h.id}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid rgba(127,127,127,.2);font-size:13px">`
        + `<span>${esc(h.label)}${h.scope === 'comment' ? ' (한마디 1개)' : ''}</span>`
        + `<button type="button" class="hd-undo" style="min-height:36px;padding:0 12px;border-radius:8px;border:1px solid rgba(127,127,127,.4);background:none;color:inherit;font-size:12px;cursor:pointer">다시 보기</button></div>`).join('');
      box.querySelectorAll('.hd-undo').forEach(b => b.onclick = async () => {
        const row = b.closest('[data-hid]'); b.disabled = true;
        try { await PPX.unhideAuthor(Number(row.dataset.hid)); row.remove(); if (onChange) onChange(); }
        catch (e) { b.disabled = false; alert(PPX.koError(e)); }
      });
    },

    // 운영자: 접수된 한마디 신고
    async adminCommentReports(status) {
      let q = db.from('place_comment_reports')
        .select('id,comment_id,reason,status,created_at,comment:place_comments!place_comment_reports_comment_id_fkey(id,place_id,body,nickname,hidden,created_at,place:places!place_comments_place_id_fkey(name,region,lat,lng))');
      q = status === 'pending' ? q.eq('status', 'pending').order('created_at', { ascending: true })
        : q.eq('status', 'resolved').order('created_at', { ascending: false }).limit(60);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
    async adminResolveCommentReport(id) {
      const { error } = await db.from('place_comment_reports').update({ status: 'resolved' }).eq('id', id);
      if (error) throw error;
    },
    // 운영자: 한 한마디에 쌓인 신고를 한꺼번에 처리
    async adminResolveCommentReports(commentId) {
      const { error } = await db.from('place_comment_reports').update({ status: 'resolved' })
        .eq('comment_id', commentId).eq('status', 'pending');
      if (error) throw error;
    },
    // 운영자: 최근 7일 이상 요청 (사람별로 묶음, 많은 순)
    // 운영자: 방문자 통계 (최근 days일)
    async adminVisitStats(days) {
      const { data, error } = await db.rpc('admin_visit_stats', { days: days || 14 });
      if (error) throw error;
      return data;
    },
    // 이 기기를 방문자 수에서 빼기 (운영자 기기)
    noTrack() {},   // 2026-12-08부터 쓰지 않음 (운영자 기기도 셈)

    async adminAbuseSummary() {
      const { data, error } = await db.rpc('admin_abuse_summary');
      if (error) throw error;
      return data || [];
    },

    // 운영자: 한마디 관리
    async adminComments() {
      const { data, error } = await db.from('place_comments')
        .select('id,place_id,nickname,body,hidden,created_at,place:places!place_comments_place_id_fkey(name,region)')
        .order('created_at', { ascending: false }).limit(60);
      if (error) throw error;
      return data;
    },
    async adminHideComment(id, hide) {
      const { error } = await db.from('place_comments').update({ hidden: !!hide }).eq('id', id);
      if (error) throw error;
    },
    async adminBlockCommenter(id) {
      const { error } = await db.rpc('admin_block_commenter', { cid: id });
      if (error) throw error;
    },

    // 내가 보낸 제보 (가입 없이 보낸 것 포함)
    async myReports() {
      const uid = await PPX.myId();
      if (!uid) return [];
      const { data, error } = await db.from('place_reports')
        .select('id,suggest,memo,status,created_at,place:places!place_reports_place_id_fkey(name)')
        .eq('reporter', uid).order('created_at', { ascending: false }).limit(30);
      if (error) throw error;
      return data;
    },

    // 내 제보가 반영됐거나 내 추가 요청이 지도에 등록됐으면 '고마워요'를 한 번 보여 줌
    // (이 기기에서 마지막으로 알려 준 시각 이후 것만. 무시·반려는 알리지 않음)
    // 2026-12-18 대표: 내가 보낸 의견(피드백)을 운영자가 '확인함'·'처리함'으로 바꾼 것도 같이 알림.
    //   운영자 한 줄이 있으면 다 읽을 수 있게 × 를 누를 때까지 남김 (없으면 지금처럼 9초 뒤 사라짐)
    async thanks() {
      try {
        const uid = await PPX.myId();
        if (!uid) return;
        const KEY = 'ppxThanks:' + uid;
        let since = null;
        try { since = localStorage.getItem(KEY); } catch (e) {}
        if (!since) since = new Date(Date.now() - 14 * 864e5).toISOString();   // 처음엔 최근 2주
        const [rep, req, fbk] = await Promise.all([
          db.from('place_reports').select('reviewed_at,place:places!place_reports_place_id_fkey(name)')
            .eq('reporter', uid).eq('status', 'applied').gt('reviewed_at', since).order('reviewed_at', { ascending: false }).limit(20),
          db.rpc('my_place_requests').then(r => r.error ? r : { data: (r.data || [])
            .filter(x => x.status === 'approved' && x.reviewed_at && new Date(x.reviewed_at) > new Date(since))
            .sort((x, y) => new Date(y.reviewed_at) - new Date(x.reviewed_at)).slice(0, 20) }),
          db.rpc('my_feedback_updates', { since }).then(r => r, () => ({ data: [] }))
        ]);
        const a = (rep.data || []).filter(r => r.place), b = req.data || [], c = (fbk && fbk.data) || [];
        if (!a.length && !b.length && !c.length) return;
        // 2026-12-18 고침: DB 시각은 백만분의 1초까지라 그대로 저장하면(천분의 1초까지만 남음) 같은 알림이 '그 뒤'로 보여 계속 뜸 → 1ms 더해 저장
        const last = new Date(Math.max(...[...a.map(r => r.reviewed_at), ...b.map(r => r.reviewed_at), ...c.map(r => r.status_at)].map(t => new Date(t).getTime())) + 1).toISOString();
        try { localStorage.setItem(KEY, last); } catch (e) {}
        const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const more = n => n > 1 ? ` 외 ${n - 1}곳` : '';
        const lines = [];
        const ga = s => { const c = s.charCodeAt(s.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 === 0 ? '가' : '이'; };
        if (b.length) lines.push(`📍 추가 요청하신 <b>${esc(b[0].name)}</b>${more(b.length)}${b.length > 1 ? '이' : ga(String(b[0].name || ''))} 지도에 등록됐어요.`);
        if (a.length) lines.push(`🙌 제보해 주신 <b>${esc(a[0].place.name)}</b>${more(new Set(a.map(r => r.place.name)).size)} 정보가 반영됐어요.`);
        // 의견: 글마다 가장 최근 상태 하나만, 최대 2개
        const seenId = new Set(), fb = c.filter(x => !seenId.has(x.id) && seenId.add(x.id)).slice(0, 2);
        fb.forEach(x => {
          lines.push((x.status === 'done' ? '💬 보내 주신 의견을 <b>반영했어요</b>.' : '💬 보내 주신 의견을 <b>확인했어요</b>. 반영 여부를 신중히 검토할게요!') +
            `<span style="display:block;margin:6px 0 2px;padding:6px 10px;border-radius:10px;background:#F2F5F3;color:#5B6B66;font-size:13px">“${esc(x.excerpt)}${String(x.excerpt || '').length >= 40 ? '…' : ''}”</span>` +
            (x.reply ? `<span style="display:block;margin:6px 0 2px;padding:8px 10px;border-left:3px solid #11675D;background:#EAF2EE;border-radius:4px 10px 10px 4px;color:#15332B;font-size:13.5px"><b style="font-size:12px;color:#11675D">빡세 운영자</b><br>${esc(x.reply)}</span>` : ''));
        });
        const sticky = fb.some(x => x.reply);
        const el = document.createElement('div');
        el.setAttribute('role', 'status');
        el.style.cssText = dk('position:fixed;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9999;' +
          'width:min(440px,calc(100% - 32px));box-sizing:border-box;padding:14px 40px 14px 16px;border-radius:16px;' +
          'background:#FFFFFF;border:1.5px solid #B5C95F;color:#262B33;font:14px/1.5 inherit;font-family:inherit;' +
          'box-shadow:0 10px 30px rgba(38,43,51,.203);cursor:pointer;transition:opacity .3s');
        el.innerHTML = dk(lines.join('<br>') + '<b style="display:block;margin-top:4px;color:#2E7D4F">알려 주셔서 고마워요!</b>' +
          '<span aria-hidden="true" style="position:absolute;right:14px;top:10px;font-size:20px;color:rgba(38,43,51,.6)">×</span>');
        const close = () => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); };
        el.onclick = close;
        document.body.appendChild(el);
        if (!sticky) setTimeout(close, 9000);
      } catch (e) {}
    },

    // '정보가 맞아요' (한 세차장에 하루 한 번)
    async checkPlace(placeId) { return guarded('check', async () => {
      await PPX.ensureUser();
      const { error } = await db.from('place_checks').insert({ place_id: placeId });
      if (error) throw error;
      return true;
    }); },

    // 방문자가 고른 대표 종류(1개) + 같이 있는 종류 → 1인 1표 (30일 안에 다시 고르면 고친 것으로)
    async voteType(placeId, main, extras) {
      await PPX.ensureUser();
      const { error } = await db.rpc('ppx_vote_type', { pid: placeId, m: main, ex: extras || [] });
      if (error) throw error;
      return true;
    },
    // 운영자: 세차장별 대표 종류 표 수 { "336": { auto: 3, self: 1 } }
    async adminTypeVotes() {
      const { data, error } = await db.rpc('admin_type_votes');
      if (error) throw error;
      return data || {};
    },

    // 운영자: 가격표 사진 보기 (10분짜리 임시 주소)
    async adminPhotoUrl(path) {
      const { data, error } = await db.storage.from('report-photos').createSignedUrl(path, 600);
      if (error) throw error;
      return data.signedUrl;
    },

    // 운영자: 장난 제보를 반복하는 사람(기기) 막기/풀기
    async adminBlock(uid, on) {
      const { error } = await db.rpc('admin_block', { uid, on_off: !!on });
      if (error) throw error;
    },

    async adminReports(status) {
      let q = db.from('place_reports')
        .select('id,place_id,suggest,memo,visit,photo,via,reporter,status,created_at,reviewed_at,owner_checked_at,' +
                'place:places!place_reports_place_id_fkey(' + PLACE_COLS + ',status),' +
                'reporter_p:profiles!place_reports_reporter_fkey(nickname,blocked)');
      q = status === 'pending'
        ? q.eq('status', 'pending').order('created_at', { ascending: true })
        : q.in('status', ['applied', 'dismissed']).order('reviewed_at', { ascending: false }).limit(50);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },

    async adminResolveReport(id, status) {
      const { data, error } = await db.from('place_reports').update({ status }).eq('id', id)
        .select('id,status').single();
      if (error) throw error;
      return data;
    }
  };

  window.PPX = PPX;

  // ── 운영자 휴지통 (2026-12-10 Claude) ──
  // 이벤트 글은 DB에서 옮기고, 체험단·할인은 파일(data/*.json) 자료라 DB에 '숨김 id'만 남김.
  // 7일 뒤 DB가 매일 새벽 완전 삭제(content_trash_purge). 복구는 운영자 화면 '🗑️ 휴지통' 탭.
  PPX.trashItem = async (kind, keys, title, data) => {
    const { data: id, error } = await db.rpc('admin_trash_item', { p_kind: kind, p_keys: keys.map(String), p_title: title || '', p_data: data || null });
    if (error) throw error;
    hiddenP = null; return id;
  };
  PPX.trashList = async () => { const { data, error } = await db.rpc('admin_trash_list'); if (error) throw error; return data || []; };
  PPX.trashRestore = async (id) => { const { data, error } = await db.rpc('admin_trash_restore', { p_id: id }); if (error) throw error; hiddenP = null; return data; };
  // 지운 체험단·할인 id 모음 (한 화면에서 한 번만 물어봄, 3초 안에 답이 없으면 빈 목록)
  let hiddenP = null;
  PPX.hiddenIds = () => hiddenP || (hiddenP = Promise.race([
    db.rpc('ppx_hidden_items').then(({ data }) => { const s = new Set(); (data || []).forEach(r => (r.ids || []).forEach(id => s.add(r.k + ':' + id))); return s; }, () => new Set()),
    new Promise(r => setTimeout(() => r(new Set()), 3000)),
  ]));
  // 체험단·할인 파일을 읽는 모든 화면(홈 건수·검색, 이벤트 화면)에서 지운 항목을 자동으로 뺌
  if (window.fetch && db) {
    const rawFetch = window.fetch.bind(window);
    window.fetch = async function (u, o) {
      const m = /(?:^|\/)data\/(trials|deals)\.json(?:\?|$)/.exec(String(u && u.url || u));
      if (!m) return rawFetch(u, o);
      const [res, hid] = await Promise.all([rawFetch(u, o), PPX.hiddenIds()]);
      if (!res.ok || !hid.size) return res;
      const k = m[1] === 'trials' ? 'trial' : 'deal', keep = x => !(x && hid.has(k + ':' + x.id));
      try {
        const j = await res.clone().json();
        const out = Array.isArray(j) ? j.filter(keep) : (j && Array.isArray(j.items) ? Object.assign({}, j, { items: j.items.filter(keep) }) : j);
        return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
      } catch (e) { return res; }
    };
  }

  // 앱 테스터 피드백 버튼은 js/feedback.js (모든 화면에서 따로 불러옴)

  // ── 방문자 수 세기 ──
  // 기기마다 임의 번호 하나(개인을 알 수 있는 정보 아님)로 '오늘 이 화면을 봤다'만 남김.
  // 운영자 기기, 자동 프로그램은 세지 않음. 실패해도 화면에는 영향 없음.
  // 2026-12-08 대표 결정: 운영자 기기도 똑같이 셈(하루 1기기 1번이라 차이 없음) → 예전에 붙은 '세지 않음' 표시를 지움
  try { localStorage.removeItem('ppxNoTrack'); } catch (e) {}
  // 세지 않는 경우: 자동 프로그램·검색 로봇, ppaxse.com 이 아닌 곳(미리보기·시험 서버)
  // 2026-12-15: 시험 표시(PPXTestOn, 6시간)가 켜진 기기는 방문·첫 유입·지도 기록을 남기지 않음 → 시험이 이용자 숫자에 섞이지 않게
  window.PPXTestOn = window.PPXTestOn || function () {   // 시험 표시 (2026-12-15): 주소의 act 값이 정확히 test → 이 기기에서 6시간 유지(화면을 넘어가도), off → 바로 끔
    if (window.__ppxTest !== undefined) return window.__ppxTest;
    var on = false, a = []; try { a = new URLSearchParams(location.search).getAll('act'); } catch (e) {}
    try {
      if (a.indexOf('off') >= 0) localStorage.removeItem('ppxActTest');
      else if (a.indexOf('test') >= 0) localStorage.setItem('ppxActTest', String(Date.now()));
      var t = +(localStorage.getItem('ppxActTest') || 0);
      if (t && Date.now() - t < 216e5) on = true; else if (t) localStorage.removeItem('ppxActTest');
    } catch (e) { on = a.indexOf('test') >= 0 && a.indexOf('off') < 0; }   // 저장소가 막힌 기기는 그 화면에서만
    return (window.__ppxTest = on);
  };
  const trackOff = !ready || window.PPXTestOn() || navigator.webdriver || location.hostname !== 'ppaxse.com'
    || /bot|crawl|spider|slurp|yeti|daumoa|bingpreview|headless|lighthouse/i.test(navigator.userAgent || '');
  function visitorId() {
    try {
      let v = localStorage.getItem('ppxVisitor');
      if (!v || !/^[0-9a-f-]{36}$/.test(v)) {
        v = (crypto.randomUUID ? crypto.randomUUID()
          : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
              (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
        localStorage.setItem('ppxVisitor', v);
      }
      return v;
    } catch (e) { return null; }   // 저장소를 못 쓰는 환경이면 세지 않음
  }
  // 방문 기록 한 줄 (화면 이름 p). 실패해도 화면에는 영향 없음
  PPX.track = function (p) {
    if (trackOff) return;
    const v = visitorId();
    if (v) db.rpc('ppx_track', { v, p, r: myRef() }).then(() => {}, () => {});
  };
  // 지도: 세차장 상세 열기(detail)·길찾기(route). 상세는 같은 화면에서 같은 세차장 한 번만
  const mapSent = new Set();
  PPX.trackMap = function (pid, k) {
    if (trackOff || !pid) return;
    if (k === 'detail') { if (mapSent.has(pid)) return; mapSent.add(pid); }
    const v = visitorId();
    if (v) db.rpc('ppx_track_map', { v, pid: +pid, k }).then(() => {}, () => {});
  };

  // ── 방문자 수 세기 ──
  try {
    const path = location.pathname;
    // 화면 이름: map.html → map, 폴더 주소(r/, owner/)는 폴더 이름, 맨 앞(/)은 index
    const dir = path.replace(/index\.html$/, '');
    const name = dir.endsWith('/') ? (dir.split('/').slice(-2)[0] || 'index') : ((dir.match(/([\w-]+)(\.html)?$/) || [, 'other'])[1]);   // /map 처럼 .html 없이 와도 같은 이름
    const PAGE = { index: 'home', map: 'map', r: 'review', login: 'login', join: 'join', mypage: 'mypage',
                   goods: 'goods', events: 'events', community: 'community' };   // 2026-12-08 세차용품·이벤트·커뮤니티 따로
    // Play 앱(TWA)으로 열면 첫 화면의 출처가 android-app:// → 그 창(세션) 동안 기억해 하루 1번 'twa' 표시
    let twa = false;
    try {
      if (/^android-app:\/\//.test(document.referrer || '')) sessionStorage.setItem('ppxTwa', '1');
      twa = sessionStorage.getItem('ppxTwa') === '1' || sessionStorage.getItem('ppxApp') === '1';   // ppxApp: feedback.js 가 같은 방법으로 남기는 표시
    } catch (e) {}
    if (name !== 'admin' && !window.PPX_NO_TRACK) {   // PPX_NO_TRACK: feedback.js 가 가이드·지역 페이지에서 불러올 때 (그 페이지는 따로 셈)
      setTimeout(() => { PPX.track(PAGE[name] || 'other'); if (twa) PPX.track('twa'); }, 1200);
    }
  } catch (e) { /* 저장소를 못 쓰는 환경이면 세지 않음 */ }
})();

/* 이용 행동 기록 (2026-12-14): js/act.js 를 한 번만 불러옴. theme.js·ppx.js·feedback.js 중 먼저 실행된 곳에서. 세는 조건은 act.js 안에
   2026-12-15 보완: ① 시험 표시를 기기에 유지(PPXTestOn, 방문·지도·첫 유입·체험단·협찬사·히트맵 기록도 이 값을 봄)
   ② act.js 가 오기 전에 부른 PPXAct.log 는 줄에 모았다가 act.js 가 오면 보냄(화면을 열자마자 남기는 기록이 버려지던 문제, 예: 응모 1단계) */
window.PPXTestOn = window.PPXTestOn || function () {   // 시험 표시 (2026-12-15): 주소의 act 값이 정확히 test → 이 기기에서 6시간 유지(화면을 넘어가도), off → 바로 끔
  if (window.__ppxTest !== undefined) return window.__ppxTest;
  var on = false, a = []; try { a = new URLSearchParams(location.search).getAll('act'); } catch (e) {}
  try {
    if (a.indexOf('off') >= 0) localStorage.removeItem('ppxActTest');
    else if (a.indexOf('test') >= 0) localStorage.setItem('ppxActTest', String(Date.now()));
    var t = +(localStorage.getItem('ppxActTest') || 0);
    if (t && Date.now() - t < 216e5) on = true; else if (t) localStorage.removeItem('ppxActTest');
  } catch (e) { on = a.indexOf('test') >= 0 && a.indexOf('off') < 0; }   // 저장소가 막힌 기기는 그 화면에서만
  return (window.__ppxTest = on);
};
(function () { try {
  // 예전 act.js(캐시)가 이미 불렸으면 임시 줄을 만들지 않음 — 예전 act.js 는 PPXAct 가 있으면 멈추므로 (캐시 섞임 대비, 2026-12-15)
  if (!window.PPXAct && !document.querySelector('script[src*="js/act.js"]:not([src*="v=20261215t"])')) { window.__ppxActQ = []; window.PPXAct = { pending: 1, log: function (ev, t) { var q = window.__ppxActQ; if (q && q.length < 50) q.push([ev, t]); } }; }
  if (window.__ppxActLoad || document.querySelector('script[src*="js/act.js"]')) return; window.__ppxActLoad = 1;
  var s = document.createElement('script'); s.async = true; s.src = '/js/act.js?v=20261225s'; (document.head || document.documentElement).appendChild(s); } catch (e) {} })();
