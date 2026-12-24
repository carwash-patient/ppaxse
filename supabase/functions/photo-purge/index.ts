// 세차번개 사진 자동 삭제 (2026-12-24 Claude). DB 예약(매시 12분)이 부름(x-push-secret 확인). 브라우저에서 부르는 곳이 아님
// 어떤 사진을 지울지는 DB 함수 meet_expired_photos() 가 정함. 여기서는 그 목록만 지움
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

Deno.serve(async (req) => {
  const { data: c, error } = await db.from("push_config").select("hook_secret").eq("id", 1).single();
  if (error || !c) return new Response("no config", { status: 503 });
  if (!same(req.headers.get("x-push-secret") ?? "", c.hook_secret)) return new Response("no", { status: 401 });
  let removed = 0;
  for (let i = 0; i < 5; i++) {   // 한 번에 300장, 많아도 5번까지. 남으면 다음 시간에 이어서
    const { data: old, error: e1 } = await db.rpc("meet_expired_photos");
    if (e1) { console.error("list", e1.message); return new Response("list failed", { status: 500 }); }
    if (!old?.length) break;
    const { data, error: e2 } = await db.storage.from("meet-photos").remove(old.map((x: any) => x.name));
    if (e2) { console.error("remove", e2.message); return new Response("remove failed", { status: 500 }); }
    removed += data?.length ?? 0;
    if (!data?.length) { console.error("지울 사진이 있는데 하나도 안 지워짐", old.length); return new Response("nothing removed", { status: 500 }); }
  }
  return Response.json({ removed });
});
