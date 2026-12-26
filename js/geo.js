// 내 위치 찾기 (홈·세차번개, 2026-12-26). 한 번에 안 잡히면 스스로 한 번 더, 두 번째는 GPS까지 씀. 지도(map.html)의 findPos 와 같은 방식이니 고칠 때 같이 고침
// 안드로이드 앱은 위치가 잠깐만 끊겨도 그 요청이 답 없이 멈춰서, 새로 요청해야 다시 찾음. 위치는 화면에서만 쓰고 저장하지 않음
// gps: 처음부터 GPS로 (새 세차장 위치처럼 정확해야 할 때, 후기 페이지)
// waits: 시도마다 기다리는 시간(ms). 권한을 거부했으면(code 1) 바로 끝냄
window.ppxFindPos = async function (waits, gps) {
  if (!navigator.geolocation) throw { code: 0 };
  let granted = false;
  try { granted = (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch (e) {}
  return new Promise((resolve, reject) => {
    let done = false;
    const go = i => {
      let over = false, dog = 0;
      const fail = err => {
        if (done || over) return;
        over = true; clearTimeout(dog);
        if ((err && err.code === 1) || i + 1 >= waits.length) { done = true; return reject(err); }
        setTimeout(() => { if (!done) go(i + 1); }, 200);
      };
      // 아이폰 앱은 기다리는 시간을 따로 정해 두어서 여기서도 잼. 허용 창에 답하는 중일 수 있으면 재지 않음
      if (granted) dog = setTimeout(() => fail({ code: 3 }), waits[i] + 500);
      navigator.geolocation.getCurrentPosition(p => { if (done) return; done = true; clearTimeout(dog); resolve(p); }, fail,
        { enableHighAccuracy: !!gps || i > 0, timeout: waits[i], maximumAge: gps ? 60 * 1000 : 5 * 60 * 1000 });
    };
    go(0);
  });
};
window.ppxPosErr = e => e && e.code === 1 ? '위치 권한이 꺼져 있어요. 휴대폰 설정에서 위치를 허용해 주세요'
  : '지금은 위치가 안 잡혀요. 휴대폰 위치(GPS)가 켜져 있는지 확인해 주세요';
