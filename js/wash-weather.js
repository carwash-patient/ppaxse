// 세차하기 좋은 날 — 10일 달력 상자 (홈, 지역 페이지)
// 필요: js/ww-regions.js → js/ww-core.js → 이 파일
// - <section id="washWeather"> 안에 그림. data-region="부산 해운대구" 가 있으면 그 지역으로 고정(고르는 칸 숨김)
// - 판정 기준은 ww-core.js 맨 위 설명 참고
(function () {
  const box = document.getElementById('washWeather');
  if (!box) return;
  // 지역 페이지인데 날씨 도구를 못 불렀거나, 좌표 목록에 없는 새 지역이면 상자를 숨김
  if (!window.WW || !WW.regions.length || (box.dataset.region && !WW.find(box.dataset.region))) { if (box.dataset.region) box.hidden = true; return; }

  const R = WW.regions, WD = WW.WD;
  // 범례도 선 아이콘으로 (지역 페이지에 이모지로 적혀 있어도 여기서 바꿈, 2026-12-13)
  if (WW.ICO) box.querySelectorAll('.ww-title').forEach(e => { if (/^☀/.test(e.textContent)) e.innerHTML = '<span class="wt-ic">' + WW.ICO['맑음'] + '</span> ' + e.innerHTML.replace(/^☀️?\s*/, ''); });
  if (WW.legend) box.querySelectorAll('.ww-legend').forEach(e => { const t = e.querySelector('.ww-lo') ? e.lastElementChild.outerHTML : ''; e.innerHTML = WW.legend() + t; });
  const $ = id => box.querySelector('#' + id);
  const sido = $('wwSido'), sgg = $('wwSgg'), gps = $('wwGps'), grid = $('wwGrid'), sum = $('wwSum'), dust = $('wwDust'), where = $('wwWhere');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fixed = box.dataset.region ? WW.find(box.dataset.region) : null;

  // ── 지역 고르기 ──
  const top = n => n.split(' ')[0];
  if (fixed) {
    const loc = box.querySelector('.ww-loc'); if (loc) loc.hidden = true;
  } else {
    const sidos = [...new Set(R.map(r => top(r[0])))];
    sido.innerHTML = sidos.map(s => `<option>${esc(s)}</option>`).join('');
    sido.addEventListener('change', () => { fillSgg(sido.value); setRegion(sgg.value, false); });
    sgg.addEventListener('change', () => setRegion(sgg.value, false));
    gps.addEventListener('click', () => {
      if (!navigator.geolocation) return alert('이 브라우저는 위치 찾기를 지원하지 않아요. 지역을 직접 골라 주세요');
      gps.disabled = true; gps.textContent = '찾는 중…';
      navigator.geolocation.getCurrentPosition(p => {
        gps.disabled = false; gps.textContent = '📍 내 위치';
        setRegion(WW.nearest(p.coords.latitude, p.coords.longitude)[0], true);
      }, () => {
        gps.disabled = false; gps.textContent = '📍 내 위치';
        alert('위치를 알 수 없어요. 지역을 직접 골라 주세요');
      }, { timeout: 10000, maximumAge: 600000 });
    });
  }
  function fillSgg(s, pick) {
    const list = R.filter(r => top(r[0]) === s);
    sgg.innerHTML = list.map(r => `<option value="${esc(r[0])}">${esc(r[0].split(' ').slice(1).join(' ') || r[0])}</option>`).join('');
    sgg.hidden = list.length === 1;
    if (pick) sgg.value = pick;
  }
  function setRegion(name, viaGps) {
    const r = WW.find(name) || WW.find('서울 중구');
    sido.value = top(r[0]); fillSgg(top(r[0]), r[0]);
    WW.saveRegion(r[0], viaGps);
    where.textContent = viaGps ? '📍 내 위치 기준' : '';
    show(r);
  }

  function draw(d) {
    const days = d.time.slice(0, 10);   // 10일 (기상청 중기예보도 10일까지라 나중에 바꿔도 같은 모양)
    const lead = new Date(days[0] + 'T00:00:00+09:00').getDay();   // 달력처럼 일요일부터
    let h = WD.map((w, i) => `<div class="ww-wd${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${w}</div>`).join('');
    for (let i = 0; i < lead; i++) h += '<div class="ww-day empty"></div>';
    let firstGood = -1;
    const js = days.map((t, i) => WW.judge(d, i));
    days.forEach((t, i) => {
      const dt = new Date(t + 'T00:00:00+09:00'), j = js[i];
      if (j.k === 'good' && firstGood < 0) firstGood = i;
      const label = i === 0 ? '오늘' : dt.getDate() === 1 ? (dt.getMonth() + 1) + '/1' : dt.getDate();
      h += `<div class="ww-day ${j.k}${i === 0 ? ' today' : ''}">
        <div class="ww-date">${label}</div><div class="ww-ic">${j.svg || j.icon}</div>
        <div class="ww-t">${j.t}</div><div class="ww-p">${j.s}</div>
        <div class="ww-tp"><i class="ww-lo">${Math.round(d.temperature_2m_min[i])}</i><span class="sl">/</span><i class="ww-hi">${Math.round(d.temperature_2m_max[i])}</i></div></div>`;
    });
    grid.innerHTML = h;
    const t0 = js[0];
    if (t0.k === 'good') sum.innerHTML = '<b class="g">오늘 세차하기 딱 좋아요!</b> 앞으로 4일 동안 비 소식이 없어요';
    else if (firstGood > 0) sum.innerHTML = `다음 추천일: <b class="g">${WW.md(days[firstGood])}</b>`
      + (t0.gap ? `<br>오늘 세차하면 ${t0.gap}일 뒤 비 소식이 있어요` : t0.k === 'rain' ? '<br>오늘은 비 소식이 있어요' : '');
    else sum.innerHTML = '열흘 안에 4일 내내 비 없는 날이 아직 없어요. <b>보통</b>인 날을 노려 보세요';
  }

  // 미세먼지: 에어코리아 공식 예보 등급 그대로 (공공누리 변경금지 — 숫자·등급을 바꾸지 않음)
  const GC = { '좋음': 'ww-g1', '보통': 'ww-g2', '나쁨': 'ww-g3', '매우나쁨': 'ww-g4' };
  const gc = g => GC[String(g || '').replace(/\s/g, '')] || '';
  function drawDust(a) {
    const out = [];
    [0, 1].forEach(day => {
      const x = a && a.days && a.days[day];
      if (!x || (!x.pm10 && !x.pm25)) return;
      out.push(`<div class="ww-dd"><span class="ww-dl">${day ? '내일' : '오늘'}</span>`
        + (x.pm10 ? `<small>미세</small> <b class="${gc(x.pm10)}">${esc(x.pm10)}</b> ` : '')
        + (x.pm25 ? `<small>초미세</small> <b class="${gc(x.pm25)}">${esc(x.pm25)}</b>` : '') + '</div>');
    });
    dust.innerHTML = out.length ? '<div class="ww-dh">' + (WW.ICO ? '<span class="wd-ic">' + WW.ICO.먼지 + '</span>' : '😷') + ' 미세먼지 예보 <small>(' + esc(a.region) + ' · 에어코리아)</small></div>' + out.join('') : '';
  }

  async function show(r) {
    grid.innerHTML = '<div class="ww-msg">날씨를 불러오는 중…</div>'; sum.textContent = ''; dust.innerHTML = '';
    const c = await WW.load(r, true);
    if (!c) {
      if (fixed) { box.hidden = true; return; }   // 지역 페이지에서는 빈 상자를 남기지 않음
      grid.innerHTML = '<div class="ww-msg">지금은 날씨를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요</div>'; return;
    }
    draw(c.d); drawDust(c.a);
  }

  if (fixed) show(fixed);
  else { const s = WW.savedRegion(); setRegion(s ? s[0] : '서울 중구', WW.viaGps()); }
})();
