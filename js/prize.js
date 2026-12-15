// 응모 후 다시 찾게 하기 (2026-12-15 시험): 내 응모 상태를 판단하고, 발표일 캘린더 파일을 만듦
// 판단 재료는 서버가 주는 ppx_event_status 하나뿐 (회원·비회원 모두 이 기기·계정의 응모만 'mine'에 옴)
//  - 응모했다 = mine에 그 회차가 있다 (서버 기록). 없으면 '모름'으로 보고 아무 안내도 안 함
//  - 발표됐다 = 서버의 지난 발표 회차(last.week)가 그 회차 이상 (당첨자 기록이 실제로 있고 17시가 지남)
//    → 발표 예정 시각이 지나도 당첨자 기록이 없으면 '발표 준비 중'으로만 봄 (발표 완료로 단정하지 않음)
//  - 당첨 여부: won(서버가 발표 뒤에만 채움). 발표 뒤 won이 비면 미당첨
// 마케팅 기록에는 회차(응모 시작 토요일 날짜)만 붙이고 응모번호·이메일·한마디 내용은 넣지 않음
(function () {
  'use strict';
  var KST = 9 * 3600e3;
  function todayK(now) { return new Date((now || Date.now()) + KST).toISOString().slice(0, 10); }
  function addDays(d, n) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function drawAt(drawDate) { return Date.parse(drawDate + 'T08:00:00Z'); }   // 발표일 17시(한국) = 08시(UTC)
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }
  var WD = '일월화수목금토';
  function md(d) { var p = String(d || '').split('-'); return p.length === 3 ? (+p[1]) + '월 ' + (+p[2]) + '일' : ''; }
  function wd(d) { return WD[new Date(d + 'T00:00:00Z').getUTCDay()]; }
  function LS(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); return true; } catch (e) { return null; } }
  // 이 브라우저의 응모 주체 표시: Supabase 로그인 기록(회원·비회원 익명 모두)의 계정 고유값을 해시해 6~7자로 줄임. 없으면 null
  function sid() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!/^sb-.+-auth-token$/.test(k)) continue;
        var v = JSON.parse(localStorage.getItem(k) || 'null'), u = v && (v.user || (v.currentSession && v.currentSession.user));
        if (u && u.id) { var h = 2166136261; for (var j = 0; j < u.id.length; j++) { h ^= u.id.charCodeAt(j); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
      }
    } catch (e) {}
    return null;
  }
  // 캘린더 파일 한 줄은 75바이트까지 → 넘으면 다음 줄 앞에 공백을 넣어 이어 씀 (한글은 3바이트)
  function fold(l) {
    var out = '', n = 0;
    for (var i = 0; i < l.length; i++) {
      var c = l.charAt(i), cd = l.charCodeAt(i), b = cd < 128 ? 1 : cd < 2048 ? 2 : (cd >= 0xD800 && cd <= 0xDBFF) ? 4 : (cd >= 0xDC00 && cd <= 0xDFFF) ? 0 : 3;
      if (b && n + b > 74) { out += '\r\n '; n = 1; }
      out += c; n += b;
    }
    return out;
  }
  function icsText(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }   // 캘린더 파일 글자 규칙

  var api = {
    md: md, wd: wd, addDays: addDays, todayK: todayK,
    when: function (drawDate) { return md(drawDate) + '(' + wd(drawDate) + ') 오후 5시'; },
    announced: function (st, week) { return !!(st && st.last && st.last.week && st.last.week >= week); },
    // 결과를 확인했는지: 응모 주체(이 브라우저의 로그인 계정 또는 비회원 익명 계정) + 회차별로 따로 저장 (2026-12-15 2차)
    //  - 저장 이름에는 계정 고유값을 줄여 만든 짧은 표시만 씀. 이메일·전화번호·응모번호는 쓰지 않음
    //  - 계정을 알 수 없으면 '안 봄'으로 봄 → 결과 안내를 계속 보여 줌 (당첨자가 놓치지 않게)
    sid: sid,
    seen: function (week) { var s = sid(); return !!s && LS('ppxPrizeSeen_' + week + '_' + s) === '1'; },
    markSeen: function (week) { var s = sid(), k = 'ppxPrizeSeen_' + week + '_' + s; if (!s) return false; LS(k, '1'); return LS(k) === '1'; },   // 저장 뒤 다시 읽어 성공 확인 (3차)
    // 캘린더에 넣는 회차 주소: 발표 전엔 발표 예정, 지연되면 준비 중, 발표 뒤엔 그 회차 결과 (회차 날짜만 들어감)
    //  src: 어디서 연 주소인지만 구분 (ics=캘린더 파일, gcal=구글 캘린더, done=응모 완료 화면 안 링크). 열어 본 것이지 캘린더 등록 성공이 아님 (2026-12-15 4차)
    calUrl: function (week, src) { return 'https://ppaxse.com/events.html#prize=' + week + (src ? '&src=' + src : ''); },
    calNote: function (week, member, src) {
      return '응모한 경품 회차의 발표 안내·결과 화면: ' + api.calUrl(week, src) + '\n' + (member
        ? '가입한 계정으로 로그인하면 어느 기기에서나 결과가 보여요.'
        : '비회원은 응모한 휴대폰의 같은 브라우저에서 열어야 결과가 보여요. 캘린더에서 다른 브라우저로 열리면, 응모했던 브라우저(카카오톡·인스타 안 화면, 크롬, 삼성 인터넷 등)에서 ppaxse.com 이벤트 화면을 열어 주세요.');
    },
    // 홈 배너 상태: none(비응모·모름 → 기존 배너 그대로) / pre(발표 전 D-n) / today(오늘 17시 발표, 아직 전)
    //   / wait(17시가 지났는데 발표 기록 없음) / result(발표됨, 결과 아직 안 봄) / next(결과 봤고 이번 회차 미응모 → 새 회차 안내)
    state: function (st, now) {
      now = +now || Date.now();   // 날짜 객체로 받아도 숫자로
      if (!st || !st.week || !Array.isArray(st.mine)) return { kind: 'none' };
      var t = todayK(now), mine = st.mine;
      var pend = mine.filter(function (m) { return m.week < st.week && m.draw_date && m.claim_until && t <= m.claim_until; })
                     .sort(function (a, b) { return a.week < b.week ? 1 : -1; })[0];   // 지난 회차(발표 대기 또는 발표 후 연락 기한 안)
      var cur = mine.filter(function (m) { return m.week === st.week; })[0];
      if (pend) {
        if (api.announced(st, pend.week)) {
          if (!api.seen(pend.week)) return { kind: 'result', m: pend, week: pend.week, won: !!pend.won };
        } else {
          var at = drawAt(pend.draw_date);
          if (now >= at) return { kind: 'wait', m: pend, week: pend.week };
          if (t === pend.draw_date) return { kind: 'today', m: pend, week: pend.week };
          return { kind: 'pre', m: pend, week: pend.week, d: Math.max(1, dayDiff(t, pend.draw_date)) };
        }
      }
      if (cur && cur.draw_date) {
        if (t === cur.draw_date) return now < drawAt(cur.draw_date) ? { kind: 'today', m: cur, week: cur.week } : { kind: 'wait', m: cur, week: cur.week };
        return { kind: 'pre', m: cur, week: cur.week, d: Math.max(1, dayDiff(t, cur.draw_date)) };
      }
      // 새 회차 안내는 이번 회차 응모 기간 안일 때만 (회차가 끝났는데 새 회차 정보가 아직 없으면 기존 배너 그대로, 3차)
      if (pend && api.seen(pend.week) && st.week_end && t <= st.week_end) return { kind: 'next', week: st.week, prev: pend.week };
      return { kind: 'none' };
    },
    // 발표일 캘린더 파일 (.ics). 이름·연락처 없이 발표 시각과 확인 주소만. 기기의 캘린더 앱이 열지는 기기가 정함
    ics: function (week, drawDate, member) {
      var d = drawDate.replace(/-/g, '');
      var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ppaxse//prize//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'BEGIN:VEVENT', 'UID:prize-' + week + '@ppaxse.com', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        'DTSTART;TZID=Asia/Seoul:' + d + 'T170000', 'DTEND;TZID=Asia/Seoul:' + d + 'T171500',
        'SUMMARY:빡세 경품 당첨 발표', 'DESCRIPTION:' + icsText(api.calNote(week, member, 'ics')),
        'URL:' + api.calUrl(week, 'ics'), 'END:VEVENT',
        'BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE',
        'END:VCALENDAR'];
      return lines.map(fold).join('\r\n') + '\r\n';
    },
    downloadIcs: function (week, drawDate, member) {
      try {
        var blob = new Blob([api.ics(week, drawDate, member)], { type: 'text/calendar;charset=utf-8' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ppaxse-prize-' + drawDate + '.ics';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        return true;
      } catch (e) { return false; }
    },
    // 구글 캘린더 '일정 만들기' 화면 주소 (이용자가 그 화면에서 직접 저장해야 등록됨)
    googleUrl: function (week, drawDate, member) {
      var d = drawDate.replace(/-/g, '');
      return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('빡세 경품 당첨 발표') +
        '&dates=' + d + 'T170000/' + d + 'T171500&ctz=Asia%2FSeoul&details=' + encodeURIComponent(api.calNote(week, member, 'gcal'));
    },
    // (가안 2026-12-15) 카톡 등으로 나에게 보내기: 휴대폰 공유 창. 발표 일시와 회차 주소만, 응모번호·이름 없음
    shareText: function (week, drawDate) {
      var p = String(drawDate).split('-');
      return '[빡세] 경품 당첨 발표\n' + (+p[1]) + '월 ' + (+p[2]) + '일(' + wd(drawDate) + ') 오후 5시\n결과 확인: ' + api.calUrl(week, 'share');
    },
    shareLink: function (week) { return api.calUrl(week, 'share'); },
    // 결과 이름은 이 화면이 실제로 받은 응답만 (카톡 선택·나와의 채팅 저장·도착 여부는 알 수 없음, 빡시 가안 3 검토)
    //  'sheet-done' 공유 기능 완료 응답 / 'sheet-closed' 공유 중단 응답(취소)
    //  'share-copied'·'share-copy-fail' 공유 기능이 없거나 실패해 안내 세 줄을 대신 복사 (직접 복사와 구분)
    share: function (week, drawDate) {
      var text = api.shareText(week, drawDate);
      function fb() { return api.copyText(text).then(function (ok) { return ok ? 'share-copied' : 'share-copy-fail'; }); }
      if (!navigator.share) return fb();
      return navigator.share({ title: '빡세 경품 당첨 발표', text: text })
        .then(function () { return 'sheet-done'; }, function (e) { return e && e.name === 'AbortError' ? 'sheet-closed' : fb(); });
    },
    // '링크만 복사하기': 회차 주소 한 줄만 복사 → 'copied' / 'copy-fail'
    copy: function (week) { return api.copyText(api.shareLink(week)).then(function (ok) { return ok ? 'copied' : 'copy-fail'; }); },
    copyText: function (text) {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, legacy);
      return Promise.resolve(legacy());
      function legacy() {   // 오래된 브라우저·카톡 안 화면 대비
        try { var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:-100px;opacity:0';
          document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); t.remove(); return !!ok; } catch (e) { return false; }
      }
    },
    log: function (ev, t) { try { if (window.PPXAct) PPXAct.log(ev, t); } catch (e) {} }
  };
  window.PPXPrize = api;
})();
