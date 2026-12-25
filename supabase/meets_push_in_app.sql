-- 빡세 앱에서 이미 알림을 받고 있는지 (2026-12-25 Claude): 휴대폰 인터넷 화면에서 종을 누를 때 두 번 울리지 않게 알려 주려고 씀
create or replace function public.push_in_app() returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.push_subs where user_id = auth.uid() and kind = 'android' and addr is not null) $$;
revoke all on function public.push_in_app() from public, anon, authenticated;
grant execute on function public.push_in_app() to authenticated;
