// 2026-12-10 빡세 세차날씨 중간 서버 (Claude)
// 기상청 API허브(단기예보·중기육상·중기기온) + 에어코리아(미세먼지 예보)를 대신 불러 Open-Meteo 와 같은 모양으로 돌려줌
// 열쇠는 Edge Function 비밀값 KMA_KEY, AIRKOREA_KEY (화면·저장소에 두지 않음)
// 받은 자료는 wx_cache 에 발표시각 기준으로 저장해 같은 발표분은 다시 부르지 않음. 하루 호출 상한: 기상청 15000, 에어코리아 400
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600' } });
const CAP = { kma: 15000, air: 400 };
const KMA = 'https://apihub.kma.go.kr/api/typ02/openApi';

// ── 시간 (한국시각) ──
const kst = () => new Date(Date.now() + 9 * 3600e3);           // UTC 메서드로 읽으면 한국시각
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
const iso = (s: string) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
const addDays = (s: string, n: number) => { const d = new Date(iso(s) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };

// ── 위경도 → 기상청 격자 (기상청 공식 람베르트 변환) ──
function grid(lat: number, lon: number) {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30, SLAT2 = 60, OLON = 126, OLAT = 38, XO = 43, YO = 136, R = Math.PI / 180;
  const re = RE / GRID, s1 = SLAT1 * R, s2 = SLAT2 * R, olon = OLON * R, olat = OLAT * R;
  let sn = Math.tan(Math.PI * 0.25 + s2 * 0.5) / Math.tan(Math.PI * 0.25 + s1 * 0.5);
  sn = Math.log(Math.cos(s1) / Math.cos(s2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + s1 * 0.5); sf = Math.pow(sf, sn) * Math.cos(s1) / sn;
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5); ro = re * sf / Math.pow(ro, sn);
  let ra = Math.tan(Math.PI * 0.25 + lat * R * 0.5); ra = re * sf / Math.pow(ra, sn);
  let th = lon * R - olon; if (th > Math.PI) th -= 2 * Math.PI; if (th < -Math.PI) th += 2 * Math.PI; th *= sn;
  return { nx: Math.floor(ra * Math.sin(th) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(th) + YO + 0.5) };
}

// ── 지역 이름 → 중기 육상예보 구역 / 미세먼지 예보 권역 ──
const YEONGDONG = /강릉|동해|삼척|속초|고성|양양|태백/;
const GG_NORTH = /고양|파주|의정부|양주|동두천|포천|연천|가평|남양주|구리|김포/;
function landReg(name: string) {
  const t = name.split(' ')[0];
  if (/서울|인천|경기/.test(t)) return '11B00000';
  if (t === '강원') return YEONGDONG.test(name) ? '11D20000' : '11D10000';
  if (/대전|세종|충남/.test(t)) return '11C20000';
  if (t === '충북') return '11C10000';
  if (/전남|광주/.test(t)) return '11F20000';
  if (t === '전북') return '11F10000';
  if (/대구|경북/.test(t)) return '11H10000';
  if (/부산|울산|경남/.test(t)) return '11H20000';
  if (t === '제주') return '11G00000';
  return '11B00000';
}
function dustReg(name: string) {
  const t = name.split(' ')[0];
  if (t === '경기') return GG_NORTH.test(name) ? '경기북부' : '경기남부';
  if (t === '강원') return YEONGDONG.test(name) ? '영동' : '영서';
  if (t === '전남광주') return /광산구|남구|동구|북구|서구/.test(name) ? '광주' : '전남';
  return t.replace(/특별.*|광역.*/, '');
}
// 중기 기온예보 도시 (2026-12-10 API로 번호 확인함) — 가장 가까운 곳을 씀
const TA: [string, number, number][] = [
  ['11B10101', 37.57, 126.98], ['11B20201', 37.46, 126.71], ['11B20601', 37.26, 127.03], ['11B20305', 37.76, 126.78],
  ['11B20701', 37.27, 127.44], ['11B20606', 36.99, 127.11], ['11D10301', 37.88, 127.73], ['11D10401', 37.34, 127.92],
  ['11D20501', 37.75, 128.88], ['11C20401', 36.35, 127.38], ['11C20404', 36.48, 127.29], ['11C20104', 36.60, 126.66],
  ['11C10301', 36.64, 127.49], ['11C10101', 36.99, 127.93], ['11F20501', 35.16, 126.85], ['21F20801', 34.81, 126.39],
  ['11F20401', 34.76, 127.66], ['11F20603', 34.95, 127.49], ['11F20503', 35.02, 126.71], ['11F10201', 35.82, 127.15],
  ['21F10501', 35.97, 126.74], ['11F10203', 35.57, 126.86], ['11F10401', 35.42, 127.39], ['11H20201', 35.18, 129.08],
  ['11H20101', 35.54, 129.31], ['11H20301', 35.23, 128.68], ['11H20701', 35.18, 128.11], ['11H20502', 35.69, 127.91],
  ['11H20401', 34.85, 128.43], ['11H10701', 35.87, 128.60], ['11H10501', 36.57, 128.73], ['11H10201', 36.02, 129.34],
  ['11H10202', 35.86, 129.22], ['11H10101', 36.99, 129.40], ['11E00101', 37.48, 130.90], ['11G00201', 33.50, 126.53],
  ['11G00401', 33.25, 126.56],
];
const taReg = (lat: number, lon: number) => TA.reduce((b, c) => ((c[1] - lat) ** 2 + (c[2] - lon) ** 2 < (b[1] - lat) ** 2 + (b[2] - lon) ** 2 ? c : b))[0];

// ── 발표시각 ──
function shortBase() {           // 단기예보: 02·05·…·23시 발표, 10분 뒤부터 받음
  const n = kst(); const m = n.getUTCHours() * 60 + n.getUTCMinutes();
  const hs = [2, 5, 8, 11, 14, 17, 20, 23].filter(h => h * 60 + 10 <= m);
  if (!hs.length) { const y = new Date(n.getTime() - 86400e3); return { date: ymd(y), time: '2300' }; }
  return { date: ymd(n), time: String(hs[hs.length - 1]).padStart(2, '0') + '00' };
}
function midBase() {             // 중기예보: 2026-11-26부터 18시 하루 1번
  const n = kst(); const m = n.getUTCHours() * 60 + n.getUTCMinutes();
  const d = m >= 18 * 60 + 30 ? n : new Date(n.getTime() - 86400e3);
  return ymd(d) + '1800';
}
function dustSlot() {            // 에어코리아 예보: 5·11·17·23시 발표
  const n = kst(); const h = n.getUTCHours();
  const s = [5, 11, 17, 23].filter(x => x * 60 + 30 <= h * 60 + n.getUTCMinutes()).pop();
  return s === undefined ? ymd(new Date(n.getTime() - 86400e3)) + '23' : ymd(n) + String(s).padStart(2, '0');
}

// ── 단기예보 강수량 글자 → mm ──
function mm(v: string) {
  if (!v || /없음/.test(v)) return 0;
  if (/미만/.test(v)) return 0.5;
  const x = v.match(/[\d.]+/g); if (!x) return 0;
  return Number(x[0]);           // "30.0~50.0mm" 는 아래값, "50.0mm 이상" 은 50
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const u = new URL(req.url);
    const name = (u.searchParams.get('name') || '').slice(0, 40);
    const lat = Number(u.searchParams.get('lat')), lon = Number(u.searchParams.get('lon'));
    const dust = u.searchParams.get('dust') === '1';
    if (!(lat > 32.5 && lat < 39 && lon > 124 && lon < 132.5)) return json({ ok: false, reason: 'bad' }, 400);
    const KK = Deno.env.get('KMA_KEY'), AK = Deno.env.get('AIRKOREA_KEY');
    if (!KK) return json({ ok: false, reason: 'nokey' });
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // 저장값 있으면 쓰고, 없으면 불러와 저장. 불러오기 실패 시 같은 종류의 가장 최근 저장값
    async function cached(k: string, prefix: string, src: 'kma' | 'air', fetcher: () => Promise<unknown>) {
      const { data: c } = await db.from('wx_cache').select('body').eq('k', k).maybeSingle();
      if (c) return c.body;
      const { data: n } = await db.rpc('wx_bump', { s: src, k: 1 });
      let body: unknown = null;
      if (typeof n === 'number' && n <= CAP[src]) body = await fetcher().catch(() => null);
      if (body) { await db.from('wx_cache').upsert({ k, body, at: new Date().toISOString() }); return body; }
      const { data: old } = await db.from('wx_cache').select('body').like('k', prefix + '%').order('at', { ascending: false }).limit(1).maybeSingle();
      return old ? old.body : null;
    }
    const kma = async (path: string, q: Record<string, string>) => {
      const r = await fetch(`${KMA}/${path}?` + new URLSearchParams({ pageNo: '1', dataType: 'JSON', authKey: KK, ...q }), { signal: AbortSignal.timeout(9000) });
      const j = await r.json();
      if (j?.response?.header?.resultCode !== '00') throw new Error('kma');
      return j.response.body.items.item;
    };

    const { nx, ny } = grid(lat, lon), sb = shortBase(), mb = midBase(), lr = landReg(name), tr = taReg(lat, lon);
    const [S, L, T] = await Promise.all([
      cached(`s:${nx}:${ny}:${sb.date}${sb.time}`, `s:${nx}:${ny}:`, 'kma', async () => {
        const it = await kma('VilageFcstInfoService_2.0/getVilageFcst', { numOfRows: '2000', base_date: sb.date, base_time: sb.time, nx: String(nx), ny: String(ny) });
        const by: Record<string, any> = {};    // 날짜별로 묶어 하루 값만 저장
        for (const x of it) {
          const d = (by[x.fcstDate] ||= { pop: 0, pcp: 0, tmp: [] as number[], tmn: null, tmx: null, snow: false, rain: false });
          const v = x.fcstValue;
          if (x.category === 'POP') d.pop = Math.max(d.pop, Number(v));
          else if (x.category === 'PCP') d.pcp += mm(v);
          else if (x.category === 'TMP') d.tmp.push(Number(v));
          else if (x.category === 'TMN') d.tmn = Number(v);
          else if (x.category === 'TMX') d.tmx = Number(v);
          else if (x.category === 'PTY') { if (v === '3') d.snow = true; else if (v !== '0') d.rain = true; }
          else if (x.category === 'SNO' && /cm/.test(v) && !/^0(\.0)?cm$/.test(v)) d.snow = true;   // 눈 없으면 '적설없음' 또는 '0'
        }
        // 자정 1시간처럼 몇 시간만 있는 날은 하루로 치지 않음 (오늘은 남은 시간만 있어도 씀)
        const t0 = ymd(kst());
        return Object.keys(by).sort().filter(k => k <= t0 || by[k].tmp.length >= 4).map(k => { const d = by[k]; return { date: k, pop: d.pop, pcp: Math.round(d.pcp * 10) / 10,
          tmin: d.tmn ?? Math.min(...d.tmp), tmax: d.tmx ?? Math.max(...d.tmp), snow: d.snow && !d.rain ? 2 : d.snow ? 1 : 0 }; });
      }),
      cached(`l:${lr}:${mb}`, `l:${lr}:`, 'kma', async () => ({ tm: mb, ...(await kma('MidFcstInfoService/getMidLandFcst', { numOfRows: '10', regId: lr, tmFc: mb }))[0] })),
      cached(`t:${tr}:${mb}`, `t:${tr}:`, 'kma', async () => ({ tm: mb, ...(await kma('MidFcstInfoService/getMidTa', { numOfRows: '10', regId: tr, tmFc: mb }))[0] })),
    ]) as [any[] | null, any, any];
    if (!S || !S.length) return json({ ok: false, reason: 'short' });

    // 단기(오늘~4일 뒤) + 중기(그 뒤~10일 뒤)를 날짜순으로 이음
    const today = ymd(kst());
    const days: { date: string; pop: number; pcp: number; tmin: number; tmax: number; code: number }[] = [];
    for (const d of S) if (d.date >= today) days.push({ date: d.date, pop: d.pop, pcp: d.pcp, tmin: d.tmin, tmax: d.tmax, code: d.snow ? 71 : d.pop >= 50 ? 61 : 0 });
    if (L && T) {
      const base = String(L.tm).slice(0, 8);
      for (let k = 3; k <= 10; k++) {
        const date = addDays(base, k);
        if (date <= (days.length ? days[days.length - 1].date : today)) continue;
        const pop = L['rnSt' + k] ?? Math.max(L['rnSt' + k + 'Am'] ?? -1, L['rnSt' + k + 'Pm'] ?? -1);
        const wf = [L['wf' + k], L['wf' + k + 'Am'], L['wf' + k + 'Pm']].filter(Boolean).join(' ');
        const tmin = T['taMin' + k], tmax = T['taMax' + k];
        if (pop == null || pop < 0 || tmin == null || tmax == null) continue;
        if (date !== addDays(days[days.length - 1].date, 1)) break;   // 빈 날이 생기면 거기서 멈춤
        days.push({ date, pop: Number(pop), pcp: 0, tmin: Number(tmin), tmax: Number(tmax), code: /눈/.test(wf) ? 71 : /비|소나기/.test(wf) ? 61 : 0 });
      }
    }
    const d = {
      time: days.map(x => iso(x.date)), weather_code: days.map(x => x.code),
      precipitation_probability_max: days.map(x => x.pop), precipitation_sum: days.map(x => x.pcp),
      temperature_2m_min: days.map(x => x.tmin), temperature_2m_max: days.map(x => x.tmax),
    };

    // 미세먼지: 에어코리아 공식 예보 등급을 그대로 (바꾸지 않음)
    let a: unknown = null;
    if (dust && AK) {
      const slot = dustSlot(), reg = dustReg(name);
      const all = await cached(`d:${slot}`, 'd:', 'air', async () => {
        const q = new URLSearchParams({ serviceKey: AK, returnType: 'json', numOfRows: '100', pageNo: '1', searchDate: iso(slot.slice(0, 8)) });
        const r = await fetch('https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getMinuDustFrcstDspth?' + q, { signal: AbortSignal.timeout(9000) });
        const items = (await r.json())?.response?.body?.items || [];
        const best: Record<string, any> = {};     // 같은 날·같은 항목은 가장 늦은 발표만
        for (const x of items) { const k = x.informCode + '|' + x.informData; if (!best[k] || x.dataTime > best[k].dataTime) best[k] = x; }
        const out: Record<string, Record<string, Record<string, string>>> = {};
        for (const x of Object.values(best)) {
          if (x.informCode !== 'PM10' && x.informCode !== 'PM25') continue;
          const g: Record<string, string> = {};
          for (const p of String(x.informGrade || '').split(',')) { const [k, v] = p.split(':').map((s: string) => s.trim()); if (k && v) g[k] = v; }
          ((out[x.informData] ||= {})[x.informCode] = g);
        }
        return Object.keys(out).length ? out : null;
      }) as any;
      if (all) a = { region: reg, days: Object.keys(all).sort().filter(k => k >= iso(today)).map(k => ({ date: k, pm10: all[k].PM10?.[reg] || null, pm25: all[k].PM25?.[reg] || null })) };
    }
    return json({ ok: true, src: 'kma', at: new Date().toISOString(), d, a });
  } catch (e) {
    return json({ ok: false, reason: 'error' });
  }
});
