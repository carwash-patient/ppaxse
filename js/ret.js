/* 다시 찾는 세차장: 저장한 곳(♡)·최근 본 곳 (2026-12-14 Claude, 빡시 재방문 1차 요청)
   - 이 브라우저(localStorage 'ppxRet1')에만 저장. 계정 동기화 없음. 같은 기기라도 다른 브라우저·앱과는 공유 안 됨
   - 저장하는 것: 세차장 번호와 시각뿐. 이름·지역은 그때그때 최신 세차장 자료에서 꺼내 보여 줌
   - 최근 본 곳: 지도에서 직접 고른 상세만, 같은 곳은 맨 앞으로, 최대 10곳, 마지막으로 본 지 30일 지나면 빠짐
   - 저장한 곳: 직접 해제할 때까지 (최근 기록 지우기와 따로)
   - 저장이 막힌 브라우저(사생활 보호 모드·용량 초과)면 이번 화면에서만 기억하고 persistent=false 로 알려 줌
   - 이 목록(세차장 번호)은 분석 기록(PPXAct)으로 보내지 않음
   2차(12/15, 빡시 검토): 저장·해제를 따로 나눈 함수(add/remove, 몇 번 불러도 결과 같음), 저장 실패는 ok:false,
     200곳이 차면 지우지 않고 더 저장 못 하게(reason 'limit'), 30일 지난 기록은 읽을 때 저장소에서도 지움,
     다른 탭·뒤로가기로 돌아온 화면도 onChange 로 다시 그림  */
(function () {
  var KEY = 'ppxRet1', HOME = 'ppxRetHome', MAXR = 10, MAXS = 200, TTL = 30 * 86400000;
  var mem = null, persistent = true;
  var now = function () { return (window.PPXRet && PPXRet._now) ? PPXRet._now() : Date.now(); };
  var isId = function (x) { return typeof x === 'number' && x > 0 && x % 1 === 0; };

  function clean(v) {
    var t = now(), s = [], r = [], seenS = {}, seenR = {};
    (v && Array.isArray(v.s) ? v.s : []).forEach(function (e) {
      if (Array.isArray(e) && isId(e[0]) && !seenS[e[0]]) { seenS[e[0]] = 1; s.push([e[0], +e[1] || t]); }
    });
    (v && Array.isArray(v.r) ? v.r : []).forEach(function (e) {
      if (Array.isArray(e) && isId(e[0]) && isFinite(e[1]) && e[1] <= t + 60000 && t - e[1] < TTL && !seenR[e[0]]) { seenR[e[0]] = 1; r.push([e[0], +e[1]]); }
    });
    return { s: s, r: r.slice(0, MAXR) };   // 저장한 곳은 자르지 않음(임의 삭제 금지). 늘어나는 건 add 에서 막음
  }
  // 바꾸기 직전마다 저장소에서 다시 읽음 → 다른 탭에서 바꾼 것을 덮어쓰지 않게
  function load() {
    if (!persistent) return clean(mem);
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { persistent = false; return clean(mem); }
    var v = null; try { v = JSON.parse(raw || 'null'); } catch (e) {}
    var st = clean(v);
    // 30일 지난 기록·잘못된 칸이 빠졌으면 저장소에도 바로 반영 (다음에 열 때 남아 있지 않게)
    if (v && (!Array.isArray(v.r) || !Array.isArray(v.s) || v.r.length !== st.r.length || v.s.length !== st.s.length)) save(st);
    return st;
  }
  function save(st) {
    mem = st;
    if (!persistent) return false;
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, s: st.s, r: st.r })); return true; }
    catch (e) { persistent = false; return false; }
  }
  var has = function (list, id) { return list.some(function (e) { return e[0] === id; }); };

  var api = {
    read: function () { var st = load(); return { saved: st.s.map(function (e) { return e[0]; }), recent: st.r.map(function (e) { return e[0]; }), persistent: persistent }; },
    isSaved: function (id) { return has(load().s, +id); },
    // 지도에서 직접 고른 상세가 정상으로 보였을 때만 부름. 돌려주는 값: 전에 최근 목록에 있던 곳인지(참/거짓)
    seen: function (id) {
      id = +id; if (!isId(id)) return false;
      var st = load(), was = has(st.r, id);
      st.r = [[id, now()]].concat(st.r.filter(function (e) { return e[0] !== id; })).slice(0, MAXR);
      save(st); return was;
    },
    // 저장: 이미 있으면 그대로(changed:false). 200곳이 차 있으면 아무것도 지우지 않고 ok:false, reason 'limit'
    // 돌려주는 값 { ok: 저장소에 실제로 남았는지, on: 지금 저장 상태, changed, reason: 'limit'|'storage'|'' }
    add: function (id) {
      id = +id; if (!isId(id)) return { ok: false, on: false, changed: false, reason: 'bad' };
      var st = load();
      if (has(st.s, id)) return { ok: persistent, on: true, changed: false, reason: persistent ? '' : 'storage' };
      if (st.s.length >= MAXS) return { ok: false, on: false, changed: false, reason: 'limit' };
      var before = st.s;
      st.s = [[id, now()]].concat(st.s);
      if (save(st)) return { ok: true, on: true, changed: true, reason: '' };
      st.s = before; mem = st;   // 저장 실패: 바꾸지 않은 것으로 되돌림 (성공처럼 보이지 않게)
      return { ok: false, on: false, changed: false, reason: 'storage' };
    },
    // 해제: 없으면 그대로(changed:false). 여러 번 불러도 다시 저장되는 일 없음
    remove: function (id) {
      id = +id; if (!isId(id)) return { ok: false, on: false, changed: false, reason: 'bad' };
      var st = load();
      if (!has(st.s, id)) return { ok: persistent, on: false, changed: false, reason: persistent ? '' : 'storage' };
      var before = st.s;
      st.s = st.s.filter(function (e) { return e[0] !== id; });
      if (save(st)) return { ok: true, on: false, changed: true, reason: '' };
      st.s = before; mem = st;   // 해제 실패: 저장된 그대로 둠
      return { ok: false, on: true, changed: false, reason: 'storage' };
    },
    count: function () { return load().s.length; },
    MAXS: MAXS,
    // 최근 기록 지우기: 저장소에 실제로 쓰였을 때만 ok. 실패하면 지우기 전으로 되돌림 (새로고침해도 같은 상태)
    removeRecent: function (id) { return api._setRecent(function (r) { return r.filter(function (e) { return e[0] !== +id; }); }); },
    clearRecent: function () { return api._setRecent(function () { return []; }); },
    _setRecent: function (f) {
      var st = load(), before = st.r, next = f(before);
      if (next.length === before.length) return { ok: persistent, changed: false, reason: persistent ? '' : 'storage' };
      st.r = next;
      if (save(st)) return { ok: true, changed: true, reason: '' };
      st.r = before; mem = st;
      return { ok: false, changed: false, reason: 'storage' };
    },
    // 홈의 '다시 찾는 세차장' 숨기기 (같이 쓰는 기기용)
    homeOff: function () { try { return localStorage.getItem(HOME) === 'off'; } catch (e) { return false; } },
    // 돌려주는 값: 저장소에 실제로 반영됐는지 (실패면 false → 화면은 원래대로)
    setHomeOff: function (off) {
      try { if (off) localStorage.setItem(HOME, 'off'); else localStorage.removeItem(HOME); return api.homeOff() === !!off; }
      catch (e) { return false; }
    },
    // 실제 노출: 요소 중 하나가 화면에 들어오고 + 이 탭이 앞에 보일 때 fn 한 번. 돌려준 함수로 그만 보기
    whenSeen: function (els, fn) {
      els = Array.prototype.slice.call(els || []).filter(Boolean);
      if (!els.length) return function () {};
      var done = false, inView = false, io = null;
      // 지금 화면 안에 실제로 들어와 있는지 (숨김·크기 0은 제외)
      // 위치를 잴 수 없으면(화면 크기 0, 함수 없음, 오류) false → 노출로 세지 않음
      var onScreen = function () {
        try {
          var vh = window.innerHeight || document.documentElement.clientHeight || 0;
          var vw = window.innerWidth || document.documentElement.clientWidth || 0;
          if (!(vh > 0 && vw > 0)) return false;
          return els.some(function (el) {
            if (!el || typeof el.getBoundingClientRect !== 'function' || !el.isConnected) return false;
            var r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
          });
        } catch (e) { return false; }
      };
      var check = function () { if (!done && inView && document.visibilityState === 'visible') { done = true; stop(); fn(); } };
      var onVis = function () { inView = onScreen(); check(); };
      var t = 0, onMove = function () { if (t) return; t = setTimeout(function () { t = 0; onVis(); }, 150); };
      var stop = function () {
        if (io) io.disconnect();
        if (t) { clearTimeout(t); t = 0; }
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('scroll', onMove, true);
        window.removeEventListener('resize', onMove);
      };
      if (!('IntersectionObserver' in window)) {
        // 관찰기가 없는 브라우저: 스크롤·크기 바뀔 때 실제 위치를 직접 재서 확인. 잴 수 없으면 집계 안 함
        window.addEventListener('scroll', onMove, true);
        window.addEventListener('resize', onMove);
        document.addEventListener('visibilitychange', onVis);
        onVis();
        return stop;
      }
      io = new IntersectionObserver(function (es) {
        inView = es.some(function (e) { return e.isIntersecting; }) || onScreen();
        check();
      });
      els.forEach(function (el) { io.observe(el); });
      document.addEventListener('visibilitychange', onVis);
      inView = onScreen(); check();   // 이미 보이는 중이면 바로
      return stop;
    },
    persistent: function () { load(); return persistent; },
    // 다른 탭에서 바뀌면 알려 줌
    // 다른 탭에서 바뀜 / 뒤로가기로 이 화면이 되살아남 / 다른 앱 보다 돌아옴 → 다시 그리기
    onChange: function (fn) {
      window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === HOME || e.key === null) fn(); });
      window.addEventListener('pageshow', function (e) { if (e.persisted) fn(); });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') fn(); });
    },
    // 저장한 곳 먼저, 그다음 최근 본 곳 (겹치면 한 번만)
    merged: function (max) {
      var v = api.read(), out = [], seen = {};
      v.saved.forEach(function (id) { if (!seen[id]) { seen[id] = 1; out.push({ id: id, kind: 'saved' }); } });
      v.recent.forEach(function (id) { if (!seen[id]) { seen[id] = 1; out.push({ id: id, kind: 'recent' }); } });
      return max ? out.slice(0, max) : out;
    },
    // '서울 종로구' → '종로구' (같은 이름 업체 구분용)
    sgg: function (region) { var a = String(region || '').split(' '); return a.length > 1 ? a.slice(1).join(' ') : a[0] || ''; },
    note: function () {
      return persistent ? '저장한 곳과 최근 본 곳은 이 브라우저에서만 볼 수 있어요.'
        : '이 브라우저는 저장이 막혀 있어서 지금 화면에서만 기억해요.';
    }
  };
  window.PPXRet = api;
})();
