-- 2026-12-08 (Claude) 이용 흐름 기록 A안 — 대표 승인
--  · 방문 화면 종류 추가: goods(세차용품) · events(이벤트·체험단) · community · twa(Play 앱으로 연 방문) · entry(경품 응모한 기기)
--    twa·entry 는 '본 화면'이 아니라 표시 줄이라 본 횟수에는 넣지 않음
--  · 지도: 세차장 상세 열기(detail) · 네이버 길찾기 누름(route) → ppx_map_clicks
--  · 가이드 검색: 검색함(search) · 결과 0건(zero) · 결과에서 글 엶(open) → ppx_guide_search (검색어 원문은 받지 않음)
--  · 하루 기록 상한 올림 (출시 홍보로 몰리는 날 대비)
--  · 운영자 화면 '이용 흐름' 표: admin_flow_stats

-- 1) 방문 기록: 화면 종류 추가 + 상한 2,000 → 20,000
create or replace function public.ppx_track(v uuid, p text, r text default null)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null then return; end if;
  if p is null or p not in ('home','map','review','login','join','mypage','app','goods','events','community','twa','entry') then p := 'other'; end if;
  if not exists (select 1 from public.ppx_visits where day = d and visitor = v and page = p)
     and (select count(*) from public.ppx_visits where day = d) >= 20000 then
    return;
  end if;
  insert into public.ppx_visits (day, visitor, page) values (d, v, p)
  on conflict (day, visitor, page) do update
    set hits = least(public.ppx_visits.hits + 1, 200), last_at = now();
  if r is not null and lower(r) ~ '^[a-z0-9_-]{1,30}$'
     and (select count(*) from public.ppx_visitor_ref where first_at > now() - interval '1 day') < 5000 then
    insert into public.ppx_visitor_ref (visitor, ref) values (v, lower(r)) on conflict (visitor) do nothing;
  end if;
end $$;

create or replace function public.ppx_track_page(v uuid, pth text, s text default null, t text default null)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or pth is null or pth !~ '^/(guide|wash)/' or char_length(pth) > 200 then return; end if;
  if s is null or s not in ('google','naver','daum','bing','ppaxse','direct','other') then s := 'other'; end if;
  if exists (select 1 from public.ppx_page_views where day = d and path = pth and visitor = v)
     or (select count(*) from public.ppx_page_views where day = d) < 20000 then
    insert into public.ppx_page_views (day, path, visitor, src) values (d, pth, v, s)
    on conflict (day, path, visitor) do update
      set hits = least(public.ppx_page_views.hits + 1, 200), last_at = now();
  end if;
  if exists (select 1 from public.ppx_visits where day = d and visitor = v and page = 'seo')
     or (select count(*) from public.ppx_visits where day = d) < 20000 then
    insert into public.ppx_visits (day, visitor, page) values (d, v, 'seo')
    on conflict (day, visitor, page) do update
      set hits = least(public.ppx_visits.hits + 1, 200), last_at = now();
  end if;
  if s in ('google','naver','daum','bing')
     and (select count(*) from public.ppx_visitor_ref where first_at > now() - interval '1 day') < 5000 then
    insert into public.ppx_visitor_ref (visitor, ref) values (v, s) on conflict (visitor) do nothing;
  end if;
end $$;

create or replace function public.ppx_track_click(v uuid, pth text, b text)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or pth is null or pth !~ '^/(guide|wash)/' or char_length(pth) > 200 then return; end if;
  if b is null or b not in ('cta_map','cta_review','card_map','card_review') then return; end if;
  if not exists (select 1 from public.ppx_page_clicks where day = d and path = pth and visitor = v and btn = b)
     and (select count(*) from public.ppx_page_clicks where day = d) >= 5000 then
    return;
  end if;
  insert into public.ppx_page_clicks (day, path, visitor, btn) values (d, pth, v, b)
  on conflict (day, path, visitor, btn) do update
    set hits = least(public.ppx_page_clicks.hits + 1, 200), last_at = now();
end $$;

create or replace function public.ppx_track_out(v uuid, pl text, pr text, k text)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or pl is null or pr is null or k is null then return; end if;
  if pl !~ '^[a-z0-9-]{1,30}$' or pr !~ '^[a-z0-9-]{1,30}$' or k not in ('see','go') then return; end if;
  if not exists (select 1 from public.ppx_out_clicks o where o.day = d and o.place = pl and o.product = pr and o.kind = k and o.visitor = v)
     and (select count(*) from public.ppx_out_clicks o where o.day = d) >= 20000 then
    return;
  end if;
  insert into public.ppx_out_clicks as o (day, place, product, kind, visitor) values (d, pl, pr, k, v)
  on conflict (day, place, product, kind, visitor) do update
    set hits = least(o.hits + 1, 200), last_at = now();
end $$;

-- 2) 지도: 상세 열기·길찾기
create table if not exists public.ppx_map_clicks (
  day date not null,
  place_id bigint not null,
  kind text not null check (kind in ('detail','route')),
  visitor uuid not null,
  hits int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, place_id, kind, visitor)
);
alter table public.ppx_map_clicks enable row level security;
revoke all on public.ppx_map_clicks from anon, authenticated;

create or replace function public.ppx_track_map(v uuid, pid bigint, k text)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or pid is null or k is null or k not in ('detail','route') then return; end if;
  if not exists (select 1 from public.places where id = pid) then return; end if;
  if not exists (select 1 from public.ppx_map_clicks m where m.day = d and m.place_id = pid and m.kind = k and m.visitor = v)
     and (select count(*) from public.ppx_map_clicks m where m.day = d) >= 20000 then
    return;
  end if;
  insert into public.ppx_map_clicks as m (day, place_id, kind, visitor) values (d, pid, k, v)
  on conflict (day, place_id, kind, visitor) do update
    set hits = least(m.hits + 1, 200), last_at = now();
end $$;

-- 3) 가이드 검색 (검색어 원문 없음)
create table if not exists public.ppx_guide_search (
  day date not null,
  visitor uuid not null,
  kind text not null check (kind in ('search','zero','open')),
  hits int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, visitor, kind)
);
alter table public.ppx_guide_search enable row level security;
revoke all on public.ppx_guide_search from anon, authenticated;

create or replace function public.ppx_track_search(v uuid, k text)
returns void language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or k is null or k not in ('search','zero','open') then return; end if;
  if not exists (select 1 from public.ppx_guide_search s where s.day = d and s.visitor = v and s.kind = k)
     and (select count(*) from public.ppx_guide_search s where s.day = d) >= 20000 then
    return;
  end if;
  insert into public.ppx_guide_search as s (day, visitor, kind) values (d, v, k)
  on conflict (day, visitor, kind) do update
    set hits = least(s.hits + 1, 500), last_at = now();
end $$;

revoke all on function public.ppx_track_map(uuid, bigint, text) from public;
revoke all on function public.ppx_track_search(uuid, text) from public;
grant execute on function public.ppx_track_map(uuid, bigint, text) to anon, authenticated;
grant execute on function public.ppx_track_search(uuid, text) to anon, authenticated;

-- 4) 운영자 방문 통계: twa·entry 는 본 횟수에서 빼고 따로 셈
create or replace function public.admin_visit_stats(days integer default 14)
returns json language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  n int := greatest(1, least(coalesce(days, 14), 90));
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요'; end if;
  return json_build_object(
    'today', today,
    'days', coalesce((
      select json_agg(x order by x.day desc) from (
        select g.day::date as day,
               count(distinct v.visitor) as visitors,
               coalesce(sum(v.hits) filter (where v.page not in ('app','twa','entry')), 0) as views,
               count(distinct v.visitor) filter (where f.first_day = g.day::date) as new_visitors,
               count(distinct v.visitor) filter (where v.page = 'app') as app_visitors,
               count(distinct v.visitor) filter (where v.page = 'twa') as twa_visitors
        from generate_series(today - (n - 1), today, interval '1 day') g(day)
        left join public.ppx_visits v on v.day = g.day::date
        left join (select visitor, min(day) as first_day from public.ppx_visits group by visitor) f
               on f.visitor = v.visitor
        group by g.day
      ) x), '[]'::json),
    'uniq7',  (select count(distinct visitor) from public.ppx_visits where day > today - 7),
    'uniq30', (select count(distinct visitor) from public.ppx_visits where day > today - 30),
    'total',  (select count(distinct visitor) from public.ppx_visits),
    'app7',   (select count(distinct visitor) from public.ppx_visits where page = 'app' and day > today - 7),
    'app_total', (select count(distinct visitor) from public.ppx_visits where page = 'app'),
    'twa7',   (select count(distinct visitor) from public.ppx_visits where page = 'twa' and day > today - 7),
    'twa_total', (select count(distinct visitor) from public.ppx_visits where page = 'twa'),
    'pages_today', coalesce((
      select json_agg(y order by y.visitors desc) from (
        select page, count(*) as visitors, sum(hits) as views
        from public.ppx_visits where day = today group by page
      ) y), '[]'::json)
  );
end $$;

-- 5) 운영자 '이용 흐름' 표 (기간: 최근 days일, 한국 날짜)
create or replace function public.admin_flow_stats(days integer default 30)
returns json language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare
  t date := (now() at time zone 'Asia/Seoul')::date;
  n int := greatest(1, least(coalesce(days, 30), 400));
  a date := t - (n - 1);
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요'; end if;
  return json_build_object(
    'from', a, 'to', t,
    -- 지도
    'map_detail_visitors', (select count(distinct visitor) from public.ppx_map_clicks where day >= a and kind = 'detail'),
    'map_detail_hits', coalesce((select sum(hits) from public.ppx_map_clicks where day >= a and kind = 'detail'), 0),
    'map_route_visitors', (select count(distinct visitor) from public.ppx_map_clicks where day >= a and kind = 'route'),
    'map_route_hits', coalesce((select sum(hits) from public.ppx_map_clicks where day >= a and kind = 'route'), 0),
    'map_visitors', (select count(distinct visitor) from public.ppx_visits where day >= a and page = 'map'),
    'route_top', coalesce((
      select json_agg(r order by r.route_visitors desc, r.detail_visitors desc) from (
        select m.place_id, p.name,
               count(distinct m.visitor) filter (where m.kind = 'route') as route_visitors,
               count(distinct m.visitor) filter (where m.kind = 'detail') as detail_visitors
          from public.ppx_map_clicks m join public.places p on p.id = m.place_id
         where m.day >= a group by m.place_id, p.name
         order by 3 desc, 4 desc limit 10) r), '[]'::json),
    -- 가이드 검색
    'search_visitors', (select count(distinct visitor) from public.ppx_guide_search where day >= a and kind = 'search'),
    'search_hits', coalesce((select sum(hits) from public.ppx_guide_search where day >= a and kind = 'search'), 0),
    'zero_hits', coalesce((select sum(hits) from public.ppx_guide_search where day >= a and kind = 'zero'), 0),
    'open_visitors', (select count(distinct visitor) from public.ppx_guide_search where day >= a and kind = 'open'),
    'open_hits', coalesce((select sum(hits) from public.ppx_guide_search where day >= a and kind = 'open'), 0),
    -- 응모 기기 vs 핵심 이용 기기 (지도·가이드/지역·세차용품 화면)
    'entry_visitors', (select count(distinct visitor) from public.ppx_visits where day >= a and page = 'entry'),
    'use_visitors', (select count(distinct visitor) from public.ppx_visits where day >= a and page in ('map','seo','goods')),
    'both_visitors', (select count(*) from (
        select visitor from public.ppx_visits where day >= a
         group by visitor having bool_or(page = 'entry') and bool_or(page in ('map','seo','goods'))) z),
    -- 7일 재방문: 첫 방문 뒤 7일이 지난 기기 중 1~7일 안에 다시 온 기기
    'cohort', (select count(*) from (select visitor, min(day) f from public.ppx_visits group by visitor) c
                where c.f >= a and c.f <= t - 7),
    'cohort_back7', (select count(*) from (select visitor, min(day) f from public.ppx_visits group by visitor) c
                where c.f >= a and c.f <= t - 7
                  and exists (select 1 from public.ppx_visits v where v.visitor = c.visitor and v.day between c.f + 1 and c.f + 7))
  );
end $$;
revoke all on function public.admin_flow_stats(integer) from public, anon;
grant execute on function public.admin_flow_stats(integer) to authenticated;

-- 6) 400일 지나면 지움 (다른 기록과 같은 기준)
select cron.schedule('ppx-flow-cleanup', '25 19 * * *', $c$
  delete from public.ppx_map_clicks   where day < (now() at time zone 'Asia/Seoul')::date - 400;
  delete from public.ppx_guide_search where day < (now() at time zone 'Asia/Seoul')::date - 400;
$c$);

-- 7) ppx_visits 화면 이름 허용 목록도 넓힘 (시험에서 발견)
alter table public.ppx_visits drop constraint ppx_visits_page_check;
alter table public.ppx_visits add constraint ppx_visits_page_check check (page = any (array['home','map','review','login','join','mypage','other','app','seo','goods','events','community','twa','entry']));
