// 2026-12-08 빡세 주유소 기름값 (한국석유공사 오피넷)
// 이용자가 주유소 상세창을 열 때만 부름. 3시간 안에 받은 값은 다시 씀. 오피넷 하루 한도(300) 보호용 상한 270
// 열쇠는 Edge Function 비밀값 OPINET_KEY (화면·저장소에 두지 않음)
import { createClient } from 'npm:@supabase/supabase-js@2';
import proj4 from 'npm:proj4@2.12.1';

const KATEC = '+proj=tmerc +lat_0=38 +lon_0=128 +k=0.9999 +x_0=400000 +y_0=600000 +ellps=bessel +units=m +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43 +no_defs';
const CAP = 270, FRESH = 3 * 3600e3, NONE_RETRY = 30 * 86400e3, MATCH_M = 200;
const GAS = /주유소|충전소/;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { id } = await req.json().catch(() => ({}));
    const pid = Number(id);
    if (!Number.isInteger(pid) || pid <= 0) return json({ ok: false, reason: 'bad' }, 400);
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: p } = await db.from('places').select('id,name,lat,lng,status').eq('id', pid).maybeSingle();
    if (!p || p.status !== 'approved' || !GAS.test(p.name || '') || !p.lat || !p.lng) return json({ ok: false, reason: 'notgas' });

    const { data: c } = await db.from('fuel_cache').select('*').eq('place_id', pid).maybeSingle();
    const now = Date.now();
    const out = (row: any, stale = false) => json({ ok: true, stale, name: row.os_name, prices: row.prices || [], car_wash: row.car_wash, fetched_at: row.fetched_at });
    if (c && c.uni_id === 'none' && c.matched_at && now - Date.parse(c.matched_at) < NONE_RETRY) return json({ ok: false, reason: 'nomatch' });
    if (c && c.prices && c.fetched_at && now - Date.parse(c.fetched_at) < FRESH) return out(c);

    const key = Deno.env.get('OPINET_KEY');
    if (!key) return c && c.prices ? out(c, true) : json({ ok: false, reason: 'nokey' });

    let uni = c && c.uni_id && c.uni_id !== 'none' ? c.uni_id : null;
    const need = uni ? 1 : 2;
    const { data: n } = await db.rpc('fuel_bump', { k: need });
    if (typeof n !== 'number' || n > CAP) return c && c.prices ? out(c, true) : json({ ok: false, reason: 'limit' });

    const api = async (path: string, q: Record<string, string>) => {
      const u = 'http://www.opinet.co.kr/api/' + path + '?' + new URLSearchParams({ code: key, out: 'json', ...q });
      const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
      return (await r.json())?.RESULT?.OIL || [];
    };

    if (!uni) {
      const [x, y] = proj4('WGS84', KATEC, [Number(p.lng), Number(p.lat)]);
      const prod = /충전소/.test(p.name) ? 'K015' : 'B027';
      const near = await api('aroundAll.do', { x: x.toFixed(1), y: y.toFixed(1), radius: String(MATCH_M), sort: '2', prodcd: prod });
      const best = near.filter((o: any) => Number(o.DISTANCE) <= MATCH_M).sort((a: any, b: any) => Number(a.DISTANCE) - Number(b.DISTANCE))[0];
      if (!best) {
        await db.from('fuel_cache').upsert({ place_id: pid, uni_id: 'none', matched_at: new Date().toISOString() });
        return json({ ok: false, reason: 'nomatch' });
      }
      uni = String(best.UNI_ID);
    }

    const d = (await api('detailById.do', { id: uni! }))[0];
    if (!d) return c && c.prices ? out(c, true) : json({ ok: false, reason: 'empty' });
    const prices = (d.OIL_PRICE || []).map((o: any) => ({ c: o.PRODCD, p: Number(o.PRICE), d: o.TRADE_DT, t: o.TRADE_TM }));
    const row = { place_id: pid, uni_id: uni, os_name: d.OS_NM, prices, car_wash: d.CAR_WASH_YN, matched_at: (c && c.matched_at && c.uni_id === uni) ? c.matched_at : new Date().toISOString(), fetched_at: new Date().toISOString() };
    await db.from('fuel_cache').upsert(row);
    return out(row);
  } catch (e) {
    return json({ ok: false, reason: 'error' }, 200);
  }
});
