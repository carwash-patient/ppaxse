-- 2026-12-14 (Claude) 매일 방문자 분석 + 화면 개선용 히트맵 — 대표 승인 뒤 운영 DB에 적용
--  1) ppx_report_daily(tok, p_day): 대표 PC의 자동 분석 프로그램만 쓰는 '센 숫자' 묶음. 열쇠(tok)의 지문(sha256)이 맞을 때만 돌려줌
--     개인 구분 번호·이메일·글 내용은 돌려주지 않음 (세차장 이름만)
--  2) ppx_heat: 누른 곳(칸 번호)·누른 것 종류·내려본 정도를 하루·화면별로 '센 숫자'만 저장. 기기 구분 번호 없음
--  3) ppx_heat_week(tok, p_day): 주간 히트맵 보고용 (같은 열쇠)

create table if not exists public.ppx_report_keys (
  name text primary key,
  hash text not null,                 -- 열쇠의 sha256 지문 (열쇠 자체는 저장하지 않음)
  created_at timestamptz not null default now()
);
alter table public.ppx_report_keys enable row level security;
revoke all on public.ppx_report_keys from anon, authenticated;

create or replace function public.ppx_report_ok(tok text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, extensions, pg_temp as $$
  select tok is not null and char_length(tok) between 32 and 200
     and exists (select 1 from public.ppx_report_keys k where k.hash = encode(extensions.digest(tok, 'sha256'), 'hex'));
$$;
revoke all on function public.ppx_report_ok(text) from public, anon, authenticated;

create or replace function public.ppx_report_daily(tok text, p_day date) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare res json;
begin
  if not public.ppx_report_ok(tok) then raise exception 'not allowed'; end if;
  if p_day is null or p_day > (now() at time zone 'Asia/Seoul')::date or p_day < date '2026-10-01' then raise exception 'bad day'; end if;
with dd as (select p_day as d),
days as (select (select d from dd) - g as day from generate_series(0, 27) g),
vis as (select v.day, v.page, v.visitor, v.hits from public.ppx_visits v, dd where v.day between dd.d - 27 and dd.d),
daily as (
  select x.day,
    (select count(distinct visitor) from vis where vis.day = x.day and page not in ('twa','entry')) as visitors,
    (select coalesce(json_object_agg(page, json_build_object('v', n, 'h', h)), '{}'::json)
       from (select page, count(*) n, sum(hits) h from vis where vis.day = x.day group by page) p) as pages,
    -- 하루에 화면 하나만 본 사람 (둘러보지 않고 나간 사람의 근사치)
    (select count(*) from (select visitor from vis where vis.day = x.day and page not in ('twa','entry','seo') group by visitor having count(*) = 1 and sum(hits) = 1) s) as one_view,
    -- 다시 온 사람: 그 전 7일 안에 왔던 사람
    (select count(distinct a.visitor) from vis a where a.day = x.day and a.page not in ('twa','entry')
       and exists (select 1 from vis b where b.visitor = a.visitor and b.day between x.day - 7 and x.day - 1)) as returning,
    (select count(distinct r.visitor) from public.ppx_visitor_ref r where (r.first_at at time zone 'Asia/Seoul')::date = x.day) as new_ref,
    (select coalesce(json_object_agg(ref, n), '{}'::json) from (select ref, count(*) n from public.ppx_visitor_ref r
       where (r.first_at at time zone 'Asia/Seoul')::date = x.day group by ref) q) as refs,
    (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(distinct visitor) n from public.ppx_map_clicks m where m.day = x.day group by kind) q) as map,
    (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(distinct visitor) n from public.ppx_guide_search s where s.day = x.day group by kind) q) as gsearch,
    (select coalesce(json_object_agg(btn, n), '{}'::json) from (select btn, count(distinct visitor) n from public.ppx_page_clicks c where c.day = x.day group by btn) q) as gclick,
    (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(distinct visitor) n from public.ppx_out_clicks o where o.day = x.day group by kind) q) as outc,
    (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(distinct visitor) n from public.ppx_trial_stats t where t.day = x.day group by kind) q) as trial,
    (select count(*) from public.place_comments c where (c.created_at at time zone 'Asia/Seoul')::date = x.day and not c.hidden) as comments,
    (select count(*) from public.event_tickets t where t.day = x.day) as tickets,
    (select count(*) from public.profiles p where (p.created_at at time zone 'Asia/Seoul')::date = x.day) as joins
  from days x
),
seo as (
  select path,
    count(distinct visitor) filter (where day = (select d from dd)) as v_d,
    count(distinct visitor) filter (where day between (select d from dd) - 7 and (select d from dd) - 1) as v_prev7,
    count(distinct visitor) filter (where day between (select d from dd) - 6 and (select d from dd)) as v_7
  from public.ppx_page_views where day between (select d from dd) - 13 and (select d from dd) group by path
),
seo_src as (select src, count(distinct visitor) n from public.ppx_page_views where day = (select d from dd) group by src),
topmap as (select p.name, p.region, count(distinct m.visitor) n from public.ppx_map_clicks m join public.places p on p.id = m.place_id
  where m.day between (select d from dd) - 6 and (select d from dd) and m.kind = 'detail' group by p.name, p.region order by n desc limit 5)
select json_build_object(
  'day', p_day,
  'daily', (select json_agg(daily order by day) from daily),
  'seo', (select coalesce(json_agg(seo order by v_7 desc, v_d desc), '[]'::json) from (select * from seo where v_7 > 0 or v_prev7 > 0 order by v_7 desc limit 40) seo),
  'seo_src', (select coalesce(json_object_agg(src, n), '{}'::json) from seo_src),
  'topmap', (select coalesce(json_agg(topmap), '[]'::json) from topmap)
) into res;
  return res;
end $$;
revoke all on function public.ppx_report_daily(text, date) from public;
grant execute on function public.ppx_report_daily(text, date) to anon, authenticated;

-- 히트맵: 칸별로 센 숫자만
create table if not exists public.ppx_heat (
  day   date not null,
  page  text not null check (page ~ '^(test_)?(home|map|events|guide)$'),
  dev   text not null check (dev in ('m','p')),
  kind  text not null check (kind in ('click','depth','view')),
  x     smallint not null default -1,     -- 가로 칸 0~19 (click), 그 밖엔 -1
  y     smallint not null default -1,     -- 세로 칸 0~399 (60px), depth 는 0~10 (10% 단위)
  target text not null default '',        -- 누른 것 종류(태그.id 또는 첫 class) / 'dead' = 헛누름
  n     int not null default 1,
  primary key (day, page, dev, kind, x, y, target)
);
alter table public.ppx_heat enable row level security;
revoke all on public.ppx_heat from anon, authenticated;

create or replace function public.ppx_heat_add(pg text, dv text, dp int, cl json) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; c json; i int := 0; tg text;
begin
  if pg is null or pg !~ '^(test_)?(home|map|events|guide)$' or dv not in ('m','p') then return; end if;
  -- 하루 상한: 화면 보기 5만 번까지만 받음 (몰리거나 장난으로 보낼 때 대비)
  if (select coalesce(sum(n), 0) from public.ppx_heat where day = d and kind = 'view') >= 50000 then return; end if;
  insert into public.ppx_heat as h (day, page, dev, kind) values (d, pg, dv, 'view')
    on conflict (day, page, dev, kind, x, y, target) do update set n = h.n + 1;
  if dp between 0 and 10 then
    insert into public.ppx_heat as h (day, page, dev, kind, y) values (d, pg, dv, 'depth', dp)
      on conflict (day, page, dev, kind, x, y, target) do update set n = h.n + 1;
  end if;
  if cl is null or json_typeof(cl) <> 'array' then return; end if;
  for c in select * from json_array_elements(cl) loop
    i := i + 1; exit when i > 40;
    begin
      tg := coalesce(c->>2, '');
      if tg !~ '^[a-z0-9]{1,10}(\.[A-Za-z0-9_-]{1,24})?$' then tg := 'other'; end if;
      if (c->>0)::int between 0 and 19 and (c->>1)::int between 0 and 399 then
        insert into public.ppx_heat as h (day, page, dev, kind, x, y, target) values (d, pg, dv, 'click', (c->>0)::int, (c->>1)::int, tg)
          on conflict (day, page, dev, kind, x, y, target) do update set n = h.n + 1;
      end if;
    exception when others then null;
    end;
  end loop;
end $$;
revoke all on function public.ppx_heat_add(text, text, int, json) from public;
grant execute on function public.ppx_heat_add(text, text, int, json) to anon, authenticated;

create or replace function public.ppx_heat_week(tok text, p_day date) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare res json;
begin
  if not public.ppx_report_ok(tok) then raise exception 'not allowed'; end if;
  select coalesce(json_agg(h), '[]'::json) into res from (
    select page, dev, kind, x, y, target, sum(n) n from public.ppx_heat
    where day between p_day - 6 and p_day and page !~ '^test_' group by page, dev, kind, x, y, target) h;
  return res;
end $$;
revoke all on function public.ppx_heat_week(text, date) from public;
grant execute on function public.ppx_heat_week(text, date) to anon, authenticated;
