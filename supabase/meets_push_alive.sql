-- 알림 주소가 살아 있는지 (2026-12-25 Claude) — meets_push_app.sql 다음에 실행. 시험 DB(ppaxse-test)에서 먼저.
-- 왜: 앱을 지웠다 다시 깔면 구글 주소가 죽는데, 화면(브라우저)은 예전에 켠 것만 기억해 '켜짐'으로 보임 → 화면이 물어보고 다시 켜 달라고 안내
-- false = 이 기기는 켜 두었지만 보낼 주소가 없음(push-send 가 죽은 주소를 비움). 내 기기만 물어볼 수 있음
create or replace function public.push_alive(p_token text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.push_subs where token = p_token and kind = 'android' and user_id = auth.uid() and addr is not null) $$;
revoke all on function public.push_alive(text) from public, anon, authenticated;
grant execute on function public.push_alive(text) to authenticated;
