// 세차번개 알림 보내기 (2026-12-22 Claude). DB가 새 알림이 생길 때 부름(x-push-secret 확인). 브라우저에서 부르는 곳이 아님
// web = 크롬 등 브라우저(Web Push). android = 안드로이드 앱(구글 FCM, 2026-12-24). ios = 아이폰 앱(애플 APNs, 2026-12-24)
import { createClient } from "npm:@supabase/supabase-js@2";
const webpush = async () => (await import("npm:web-push@3.6.7")).default;   // 브라우저 알림이 있을 때만 불러옴 (잠들었다 깨어날 때 빨라지게, 2026-12-25)

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// ── 구글 FCM ── 열쇠(FCM_SA: 서비스 계정 JSON)는 대표가 Supabase 화면에서 직접 넣음. 코드·저장소에 적지 않음
const b64u = (x: Uint8Array | string) => btoa(typeof x === "string" ? x : String.fromCharCode(...x)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let tok = { v: "", until: 0 }, tokJob: Promise<string> | null = null;
function fcmToken(sa: any): Promise<string> {   // 여러 알림이 한꺼번에 와도 한 번만 받음
  if (tok.v && Date.now() < tok.until) return Promise.resolve(tok.v);
  return tokJob ??= newToken(sa).finally(() => { tokJob = null; });
}
async function newToken(sa: any) {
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
// 결과: ok 보냄 / dead 주소가 죽음 / retry 잠시 뒤 다시 / bad 다시 해도 안 됨
async function fcmSend(sa: any, addr: string, j: any): Promise<"ok" | "dead" | "retry" | "bad"> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST", headers: { Authorization: "Bearer " + await fcmToken(sa), "Content-Type": "application/json" },
    body: JSON.stringify({ message: { fid: addr, data: { type: j.type, meet: String(j.meet_id), title: j.title, body: j.body }, android: { priority: "HIGH", ttl: j.type === "remind" ? "3600s" : "21600s" } } }) });
  if (res.ok) { await res.body?.cancel(); return "ok"; }
  const t = await res.text(); console.error("fcm", res.status, (t.match(/"errorCode":\s*"(\w+)"/) ?? [])[1] ?? "");
  if (res.status === 404 && t.includes("UNREGISTERED")) return "dead";
  if (res.status === 401) tok = { v: "", until: 0 };
  return res.status === 401 || res.status === 429 || res.status >= 500 ? "retry" : "bad";
}

// ── 애플 APNs ── 열쇠(APNS_KEY: .p8 파일 내용, APNS_KEY_ID, APNS_TEAM_ID)는 대표가 Supabase 화면에서 직접 넣음
let atok = { v: "", at: 0 };
async function apnsToken(k: any) {   // 애플 규칙: 20분보다 자주 새로 만들지 않고, 60분을 넘기지 않음
  if (atok.v && Date.now() - atok.at < 45 * 60000) return atok.v;
  const der = Uint8Array.from(atob(k.key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(JSON.stringify({ alg: "ES256", kid: k.kid })) + "." + b64u(JSON.stringify({ iss: k.team, iat: Math.floor(Date.now() / 1000) }));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head)));
  atok = { v: head + "." + b64u(sig), at: Date.now() };
  return atok.v;
}
async function apnsSend(k: any, token: string, j: any, ring: boolean): Promise<"ok" | "dead" | "retry" | "bad"> {
  const res = await fetch("https://api.push.apple.com/3/device/" + token, {
    method: "POST",
    headers: { authorization: "bearer " + await apnsToken(k), "apns-topic": "com.ppaxse.app", "apns-push-type": "alert", "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + (j.type === "remind" ? 3600 : 21600)) },
    body: JSON.stringify({ aps: { alert: { title: j.title, body: j.body }, "thread-id": "meet-" + j.meet_id, ...(ring ? { sound: "default" } : {}) }, type: j.type, meet: String(j.meet_id) }) });
  if (res.ok) { await res.body?.cancel(); return "ok"; }
  const why = ((await res.text()).match(/"reason":\s*"(\w+)"/) ?? [])[1] ?? ""; console.error("apns", res.status, why);
  if (res.status === 410) return "dead";                                   // 앱을 지웠거나 번호가 바뀜
  if (why === "ExpiredProviderToken") { atok = { v: "", at: 0 }; return "retry"; }
  return res.status === 429 || res.status >= 500 ? "retry" : "bad";
}

let conf: any = null;   // 설정은 한 번 읽어 두고 씀. 확인값이 다르면 다시 읽어 봄
const readConf = async () => (await db.from("push_config").select("hook_secret,vapid_public,vapid_private").eq("id", 1).single()).data;

Deno.serve(async (req) => {
  const key = req.headers.get("x-push-secret") ?? "";
  if (!conf || !same(key, conf.hook_secret)) conf = await readConf();
  const c = conf;
  if (!c) return new Response("no config", { status: 503 });
  if (!same(key, c.hook_secret)) return new Response("no", { status: 401 });
  let sa: any = null; try { sa = JSON.parse(Deno.env.get("FCM_SA") ?? "null"); } catch (_) { console.error("FCM_SA 형식이 잘못됨"); }
  if (sa) fcmToken(sa).catch(() => {});   // 보낼 글을 읽는 동안 미리 받아 둠
  if (!c.vapid_private) {   // 처음 한 번: 서명 열쇠를 만들어 DB에만 저장
    const k = (await webpush()).generateVAPIDKeys();
    await db.from("push_config").update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).eq("id", 1).is("vapid_private", null);
    const again = await db.from("push_config").select("vapid_public,vapid_private").eq("id", 1).single();
    c.vapid_public = again.data!.vapid_public; c.vapid_private = again.data!.vapid_private;
  }
  const { data: jobs, error: e2 } = await db.rpc("push_claim");
  if (e2) return new Response("claim failed", { status: 500 });
  if (!jobs?.length) return Response.json({ sent: 0 });
  const { data: subs } = await db.from("push_subs").select("id,user_id,kind,token,p256dh,auth,addr,seeing_meet,seeing_at").in("user_id", [...new Set(jobs.map((j: any) => j.user_id))]);
  const e = (n: string) => (Deno.env.get(n) ?? "").trim(), ak = e("APNS_KEY") && e("APNS_KEY_ID") && e("APNS_TEAM_ID") ? { key: e("APNS_KEY"), kid: e("APNS_KEY_ID"), team: e("APNS_TEAM_ID") } : null;
  let sent = 0, dead = 0, failed = 0;
  await Promise.all(jobs.map(async (j: any) => {
    let retry = false, ok = false;
    await Promise.all((subs ?? []).filter((s: any) => s.user_id === j.user_id && s.kind === "web").map(async (s: any) => {
      try {
        const r = (await webpush()).generateRequestDetails({ endpoint: s.token, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ type: j.type, meet: j.meet_id, title: j.title, body: j.body }),
          { vapidDetails: { subject: "https://ppaxse.com", publicKey: c.vapid_public!, privateKey: c.vapid_private! }, TTL: j.type === "remind" ? 3600 : 21600, urgency: "high", contentEncoding: "aes128gcm" });
        const res = await fetch(r.endpoint, { method: r.method, headers: r.headers as any, body: r.body as any, redirect: "error" });
        await res.body?.cancel();
        if (res.ok) { sent++; ok = true; }
        else if (res.status === 404 || res.status === 410) { dead++; await db.from("push_subs").delete().eq("id", s.id); }
        else { failed++; if (res.status === 429 || res.status >= 500) retry = true; console.error("push", res.status); }
      } catch (e) { failed++; retry = true; console.error("push error", (e as Error).message); }
    }));
    await Promise.all((subs ?? []).filter((s: any) => s.user_id === j.user_id && s.kind === "android" && s.addr).map(async (s: any) => {
      if (j.type === "msg" && s.seeing_meet === j.meet_id && Date.now() - Date.parse(s.seeing_at) < 45000) { ok = true; return; }   // 그 방을 보고 있는 기기
      if (!sa) { failed++; console.error("FCM_SA 없음"); return; }
      try {
        const r = await fcmSend(sa, s.addr, j);
        if (r === "ok") { sent++; ok = true; }
        // 줄은 남기고 주소만 비움 → 앱이 다음에 켜질 때 새 주소를 채움(push_app_move)
        else if (r === "dead") { dead++; await db.from("push_subs").update({ addr: null }).eq("id", s.id).eq("addr", s.addr); }
        else { failed++; if (r === "retry") retry = true; }
      } catch (e) { failed++; retry = true; console.error("fcm error", (e as Error).message); }
    }));
    await Promise.all((subs ?? []).filter((s: any) => s.user_id === j.user_id && s.kind === "ios").map(async (s: any) => {
      if (!ak) { failed++; console.error("APNS 열쇠 없음"); return; }
      try {
        // 10초 안에 이어진 새 글은 소리 없이. 물어보기에 실패하면 소리 냄
        const ring = j.type !== "msg" || (await db.rpc("push_ring", { p_id: s.id, m: j.meet_id })).data !== false;
        const r = await apnsSend(ak, s.token, j, ring);
        if (r === "ok") { sent++; ok = true; }
        else if (r === "dead") { dead++; await db.from("push_subs").delete().eq("id", s.id); }
        else { failed++; if (r === "retry") retry = true; }
      } catch (err) { failed++; retry = true; console.error("apns error", (err as Error).message); }
    }));
    // 한 기기라도 갔으면 다시 보내지 않음(같은 알림이 두 번 울리지 않게). 보낸 내용은 바로 지움
    if (ok || !retry) await db.from("push_outbox").delete().eq("id", j.id);
  }));
  return Response.json({ sent, dead, failed });
});
