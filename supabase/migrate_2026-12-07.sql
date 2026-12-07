-- 2026-12-07 협찬사(위더스) 쇼핑몰로 보낸 클릭 세기 (대표 승인 2026-12-07)
--  · 자리(place)·제품(product)마다 '보였다(see)'와 '눌렀다(go)'를 기기(임의 번호)·하루 단위로 1줄, 누른 횟수는 hits
--  · 이름·이메일 등 개인정보 없음. 기존 방문 세기와 같은 기기 임의 번호(ppxVisitor)만 씀
--  · 운영자 화면에서 기간 전체로 중복을 빼고 셈 (admin_out_stats)
--  · 400일 지난 기록은 기존 정리 작업과 같은 기준으로 지움

create table if not exists public.ppx_out_clicks (
  day      date not null,
  place    text not null check (place ~ '^[a-z0-9-]{1,30}$'),
  product  text not null check (product ~ '^[a-z0-9-]{1,30}$'),
  kind     text not null check (kind in ('see','go')),
  visitor  uuid not null,
  hits     int  not null default 1,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  primary key (day, place, product, kind, visitor)
);
create index if not exists ppx_out_clicks_day_idx on public.ppx_out_clicks (day);
alter table public.ppx_out_clicks enable row level security;
revoke all on public.ppx_out_clicks from anon, authenticated;

create or replace function public.ppx_track_out(v uuid, pl text, pr text, k text)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or pl is null or pr is null or k is null then return; end if;
  if pl !~ '^[a-z0-9-]{1,30}$' or pr !~ '^[a-z0-9-]{1,30}$' or k not in ('see','go') then return; end if;
  -- 하루 새 줄 5000개까지 (장난 방지). 이미 있는 줄의 횟수 올리기는 계속 됨
  if not exists (select 1 from public.ppx_out_clicks o where o.day = d and o.place = pl and o.product = pr and o.kind = k and o.visitor = v)
     and (select count(*) from public.ppx_out_clicks o where o.day = d) >= 5000 then
    return;
  end if;
  insert into public.ppx_out_clicks as o (day, place, product, kind, visitor) values (d, pl, pr, k, v)
  on conflict (day, place, product, kind, visitor) do update
    set hits = least(o.hits + 1, 200), last_at = now();
end $$;
revoke all on function public.ppx_track_out(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.ppx_track_out(uuid, text, text, text) to anon, authenticated;

-- 운영자용: 기간(시작~끝, 한국 날짜) 안에서 자리×제품별 본 기기·누른 기기·총 클릭 (기간 전체로 중복 제거)
create or replace function public.admin_out_stats(d_from date default null, d_to date default null)
returns json language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  t date := (now() at time zone 'Asia/Seoul')::date;
  a date := coalesce(d_from, t - 29);
  b date := coalesce(d_to, t);
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요'; end if;
  return json_build_object(
    'from', a, 'to', b,
    'total_go', coalesce((select sum(hits) from public.ppx_out_clicks where day between a and b and kind = 'go'), 0),
    'total_go_visitors', (select count(distinct visitor) from public.ppx_out_clicks where day between a and b and kind = 'go'),
    'total_see_visitors', (select count(distinct visitor) from public.ppx_out_clicks where day between a and b and kind = 'see'),
    'rows', coalesce((
      select json_agg(x order by x.go_hits desc, x.see_visitors desc) from (
        select place, product,
               count(distinct visitor) filter (where kind = 'see') as see_visitors,
               count(distinct visitor) filter (where kind = 'go')  as go_visitors,
               coalesce(sum(hits) filter (where kind = 'go'), 0)   as go_hits,
               -- 본 기록이 있고 누르기도 한 기기 (카드 대비 클릭률 계산용)
               (select count(*) from (
                  select visitor from public.ppx_out_clicks i
                   where i.day between a and b and i.place = o.place and i.product = o.product
                   group by visitor having bool_or(kind = 'see') and bool_or(kind = 'go')) z) as both_visitors
          from public.ppx_out_clicks o
         where day between a and b
         group by place, product) x), '[]'::json),
    'by_product', coalesce((
      select json_agg(y order by y.go_hits desc) from (
        select product, count(distinct visitor) filter (where kind = 'go') as go_visitors,
               coalesce(sum(hits) filter (where kind = 'go'), 0) as go_hits
          from public.ppx_out_clicks where day between a and b group by product) y), '[]'::json)
  );
end $$;
revoke all on function public.admin_out_stats(date, date) from public, anon;
grant execute on function public.admin_out_stats(date, date) to authenticated;

-- 400일 지난 기록 정리 (한국 새벽 4:20)
select cron.schedule('ppx-out-cleanup', '20 19 * * *', $job$
  delete from public.ppx_out_clicks where day < (now() at time zone 'Asia/Seoul')::date - 400;
$job$);
