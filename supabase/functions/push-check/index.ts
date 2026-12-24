// 이 휴대폰의 알림 주소가 살아 있는지 구글에 물어봄 (2026-12-25 Claude). 앱에서 커뮤니티를 처음 열 때 화면이 부름(회원 로그인 필요)
// 왜: 앱을 다시 깔면 주소가 죽는데, 전에는 알림을 한 번 보내 봐야 알 수 있었음. 여기서는 확인만 하고 휴대폰에는 아무것도 보내지 않음(validate_only)
// 답: { alive: true | false | null }  null = 확인 못 함(그대로 둠). 내 기기만 물어볼 수 있음
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (alive: boolean | null, status = 200) => Response.json({ alive }, { status, headers: CORS });

// 구글 열쇠(FCM_SA)는 대표가 Supabase 화면에서 직접 넣음. push-send 와 같은 방식
const b64u = (x: Uint8Array | string) => btoa(typeof x === "string" ? x : String.fromCharCode(...x)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let tok = { v: "", until: 0 };
async function fcmToken(sa: any) {
  if (tok.v && Date.now() < tok.until) return tok.v;
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head)));
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + b64u(sig) }) });
  if (!res.ok) { await res.body?.cancel(); throw new Error("fcm token " + res.status); }
  const j = await res.json(); tok = { v: j.access_token, until: Date.now() + (j.expires_in - 300) * 1000 };
  return tok.v;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const { data: u } = await db.auth.getUser((req.headers.get("authorization") ?? "").replace(/^Bearer /i, ""));
    if (!u?.user) return out(null, 401);
    const { token } = await req.json();
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return out(null, 400);
    const { data: s, error } = await db.from("push_subs").select("id,addr").eq("token", token).eq("user_id", u.user.id).eq("kind", "android").maybeSingle();
    if (error) return out(null);
    if (!s?.addr) return out(false);
    const sa = JSON.parse(Deno.env.get("FCM_SA") ?? "null"); if (!sa) return out(null);
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST", headers: { Authorization: "Bearer " + await fcmToken(sa), "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ validate_only: true, message: { fid: s.addr, data: { type: "check" }, android: { priority: "HIGH" } } }) });
    if (res.ok) { await res.body?.cancel(); return out(true); }
    const t = await res.text(); console.error("check", res.status, (t.match(/"errorCode":\s*"(\w+)"/) ?? [])[1] ?? "");
    if (res.status === 401) tok = { v: "", until: 0 };
    if (res.status !== 404 || !t.includes("UNREGISTERED")) return out(null);
    await db.from("push_subs").update({ addr: null }).eq("id", s.id).eq("addr", s.addr);   // 그 사이 앱이 새 주소를 알려 왔으면 건드리지 않음
    return out(false);
  } catch (e) { console.error("check error", (e as Error).message); return out(null); }
});
