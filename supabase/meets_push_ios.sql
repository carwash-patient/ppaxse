-- 아이폰 앱이 직접 받는 알림 (2026-12-24 Claude) — meets_push_app.sql 다음에 실행. 시험 DB(ppaxse-test)에서 먼저.
-- 저장은 이미 있는 push_save('ios', 기기 번호). 여기서는 '20초 안에 이어진 글은 소리 없이' 를 서버가 정하게 함
-- (안드로이드·브라우저는 받는 쪽에서 정하지만, 아이폰은 알림이 앱을 거치지 않고 바로 떠서 보낼 때 정해야 함)
alter table public.push_subs add column if not exists rang_meet bigint;
alter table public.push_subs add column if not exists rang_at timestamptz;

create or replace function public.push_ring(p_id bigint, m bigint) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.push_subs set rang_meet = m, rang_at = now()
   where id = p_id and (rang_meet is distinct from m or rang_at is null or rang_at < now() - interval '20 seconds');
  return found;   -- true = 소리 냄
end $$;
revoke all on function public.push_ring(bigint, bigint) from public, anon, authenticated;
grant execute on function public.push_ring(bigint, bigint) to service_role;
