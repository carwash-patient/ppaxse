// 세차번개 알림 보내기 (2026-12-22 Claude). DB가 새 알림이 생길 때 부름(x-push-secret 확인). 브라우저에서 부르는 곳이 아님
// web = 안드로이드 앱·크롬(Web Push). ios = 아이폰 앱(APNs)은 다음 단계에서 이 파일에 붙임
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

Deno.serve(async (req) => {
  const { data: c, error } = await db.from("push_config").select("hook_secret,vapid_public,vapid_private").eq("id", 1).single();
  if (error || !c) return new Response("no config", { status: 503 });
  if (!same(req.headers.get("x-push-secret") ?? "", c.hook_secret)) return new Response("no", { status: 401 });
  if (!c.vapid_private) {   // 처음 한 번: 서명 열쇠를 만들어 DB에만 저장
    const k = webpush.generateVAPIDKeys();
    await db.from("push_config").update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).eq("id", 1).is("vapid_private", null);
    const again = await db.from("push_config").select("vapid_public,vapid_private").eq("id", 1).single();
    c.vapid_public = again.data!.vapid_public; c.vapid_private = again.data!.vapid_private;
  }
  const { data: jobs, error: e2 } = await db.rpc("push_claim");
  if (e2) return new Response("claim failed", { status: 500 });
  if (!jobs?.length) return Response.json({ sent: 0 });
  const { data: subs } = await db.from("push_subs").select("id,user_id,kind,token,p256dh,auth").in("user_id", [...new Set(jobs.map((j: any) => j.user_id))]);
  let sent = 0, dead = 0, failed = 0;
  await Promise.all(jobs.map(async (j: any) => {
    let retry = false, ok = false;
    await Promise.all((subs ?? []).filter((s: any) => s.user_id === j.user_id && s.kind === "web").map(async (s: any) => {
      try {
        const r = webpush.generateRequestDetails({ endpoint: s.token, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ type: j.type, meet: j.meet_id, title: j.title, body: j.body }),
          { vapidDetails: { subject: "https://ppaxse.com", publicKey: c.vapid_public!, privateKey: c.vapid_private! }, TTL: j.type === "remind" ? 3600 : 21600, urgency: "high", contentEncoding: "aes128gcm" });
        const res = await fetch(r.endpoint, { method: r.method, headers: r.headers as any, body: r.body as any, redirect: "error" });
        await res.body?.cancel();
        if (res.ok) { sent++; ok = true; }
        else if (res.status === 404 || res.status === 410) { dead++; await db.from("push_subs").delete().eq("id", s.id); }
        else { failed++; if (res.status === 429 || res.status >= 500) retry = true; console.error("push", res.status); }
      } catch (e) { failed++; retry = true; console.error("push error", (e as Error).message); }
    }));
    // 한 기기라도 갔으면 다시 보내지 않음(같은 알림이 두 번 울리지 않게). 보낸 내용은 바로 지움
    if (ok || !retry) await db.from("push_outbox").delete().eq("id", j.id);
  }));
  return Response.json({ sent, dead, failed });
});
