-- 세차번개 사진 파일 자동 삭제 (2026-12-24 Claude) — meets.sql, meets_push.sql 다음에 실행. 시험 DB(ppaxse-test)에서 먼저
-- 그전에는 운영자가 관리자 화면을 열 때만 지워졌음. SQL로는 파일을 못 지우므로 Edge Function 'photo-purge' 를 부름
-- 지우는 조건은 그대로: 약속 12시간이 지난 번개의 사진. 신고에 담긴 사진은 신고 보관 기간(30일)이 끝난 뒤

create or replace function public.meet_expired_photos() returns table(name text)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select o.name from storage.objects o
   where o.bucket_id = 'meet-photos'
     and o.created_at < now() - interval '1 hour'
     and not exists (select 1 from public.meets m where m.id::text = (storage.foldername(o.name))[1] and m.purge_at > now())
     and not exists (select 1 from public.meet_reports rp where rp.keep_until > now()
                     and (rp.snapshot ->> 'photo' = o.name or rp.snapshot -> 'recent' @> jsonb_build_array(jsonb_build_object('photo', o.name))))
   order by o.created_at limit 300 $$;

-- 관리자 화면(예비)도 같은 목록을 씀
create or replace function public.admin_meet_expired_photos() returns table(name text)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return query select x.name from public.meet_expired_photos() x;
end $$;

create or replace function public.meet_photo_kick() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.id is null or not exists (select 1 from public.meet_expired_photos()) then return; end if;
  perform net.http_post(url := regexp_replace(c.fn_url, '/push-send$', '/photo-purge'), body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.hook_secret), timeout_milliseconds := 30000);
end $$;

revoke all on function public.meet_expired_photos(), public.meet_photo_kick() from public, anon, authenticated;
grant execute on function public.meet_expired_photos() to service_role;

-- 매시 12분 (대화를 지우는 ppx-meet-purge 가 7분에 돈 다음)
do $$ begin
  perform cron.unschedule('ppx-meet-photo-purge') where exists (select 1 from cron.job where jobname = 'ppx-meet-photo-purge');
  perform cron.schedule('ppx-meet-photo-purge', '12 * * * *', 'select public.meet_photo_kick()');
end $$;
