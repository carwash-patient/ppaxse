-- 지도 목록 미리 만들어 두기 + 통계 보고 함수 시간 제한 늘리기 (2026-12-24 Claude). 시험 DB에서 먼저.
-- 왜: ① map_places 는 열 때마다 1만 4천여 곳을 새로 묶어서 가끔 2.5초 (비회원 제한 3초) ② 주간 보고 함수가 약 3초까지 늘어 제한에 걸림
-- 계산 방법·숫자는 하나도 바꾸지 않음. 되돌리기: schema.sql 의 2026-11-18b 부분을 다시 실행 + cron 'ppx-map-cache' 끄기

-- ── ① 지도 목록 ── 1분마다 바뀐 것이 있을 때만 새로 만들어 한 줄로 저장. 이용자는 만들어 둔 것을 받기만 함
create table if not exists public.map_cache (
  id int primary key default 1 check (id = 1),
  v text not null, body json not null,
  checked_at timestamptz not null default now()      -- 마지막으로 확인한 시간. 10분 넘게 멈추면 예전처럼 바로 만듦
);
alter table public.map_cache enable row level security;
revoke all on public.map_cache from public, anon, authenticated;

create or replace function public.map_places_v() returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select count(*) filter (where status = 'approved')::text || '-' || coalesce(extract(epoch from max(updated_at)), 0)::text from public.places $$;

create or replace function public.map_places_build() returns json
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select json_build_object(
    'v', public.map_places_v(),
    'rows', coalesce(json_agg(json_build_array(
      id, name, coalesce(addr, ''), coalesce(region, ''), type, types,
      round(lat::numeric, 6), round(lng::numeric, 6),
      (case when foam then 1 else 0 end) + (case when under then 2 else 0 end) +
      (case when indoor then 4 else 0 end) + (case when h24 then 8 else 0 end),
      comment_count, check_count, checked_at
    ) order by id), '[]'::json))
  from public.places
  where status = 'approved' and lat is not null and lng is not null $$;

create or replace function public.map_cache_refresh() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare b json;
begin
  update public.map_cache set checked_at = now() where id = 1 and v = public.map_places_v();
  if found then return; end if;
  b := public.map_places_build();
  insert into public.map_cache (id, v, body, checked_at) values (1, b ->> 'v', b, now())
  on conflict (id) do update set v = excluded.v, body = excluded.body, checked_at = excluded.checked_at;
end $$;

create or replace function public.map_places() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp set statement_timeout = '15s' as $$
declare b json;
begin
  select body into b from public.map_cache where id = 1 and checked_at > now() - interval '10 minutes';
  return coalesce(b, public.map_places_build());
end $$;
create or replace function public.map_places_version() returns text
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare x text;
begin
  select v into x from public.map_cache where id = 1 and checked_at > now() - interval '10 minutes';
  return coalesce(x, public.map_places_v());
end $$;
revoke all on function public.map_places_v(), public.map_places_build(), public.map_cache_refresh(), public.map_places(), public.map_places_version() from public, anon, authenticated;
grant execute on function public.map_places(), public.map_places_version() to anon, authenticated;

select public.map_cache_refresh();
select cron.schedule('ppx-map-cache', '* * * * *', 'select public.map_cache_refresh()');
-- 예약 작업 실행 기록이 끝없이 쌓이지 않게 14일만 남김
select cron.schedule('ppx-cron-log-cleanup', '35 19 * * *', $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);

-- ── ② 보고 함수 ── 운영자 보고 전용(토큰 확인이 맨 먼저라 아무나 오래 돌릴 수 없음). 이 함수들만 60초까지
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in ('ppx_report_daily', 'ppx_report_mkt', 'ppx_report_mkt2', 'ppx_report_mkt3') loop
    execute format('alter function %s set statement_timeout = ''60s''', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
