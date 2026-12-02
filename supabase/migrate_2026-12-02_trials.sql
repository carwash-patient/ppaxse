-- 2026-12-02 체험단소식: 화면 보기·신청 링크 클릭 세기 (Claude 작성, 대표 승인 후 적용)
-- 기기 임의 번호(ppxVisitor, 기존 방문 통계와 같은 것)만 남김. 이름·연락처·IP 등 개인정보 없음.
-- 숫자는 운영자 화면에서만 봄(이용자 화면에 표시 안 함).
-- 되돌리기: rollback_2026-12-02_trials.sql

create table if not exists public.ppx_trial_stats (
  day      date        not null,
  trial_id text        not null,   -- 공고 고유 id (data/trials.json 의 id), 목록 화면은 '_list'
  kind     text        not null,   -- view(보기) / apply(신청하러 가기) / post(원래 게시물 보기)
  visitor  uuid        not null,
  hits     int         not null default 1,
  last_at  timestamptz not null default now(),
  primary key (day, trial_id, kind, visitor)
);
alter table public.ppx_trial_stats enable row level security;   -- 정책 없음 = 아래 함수로만 쓰고 읽음
revoke all on public.ppx_trial_stats from anon, authenticated;

create or replace function public.ppx_trial_click(v uuid, t text, k text)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or t is null or k is null then return; end if;
  if t !~ '^[a-z0-9_][a-z0-9_-]{1,60}$' then return; end if;
  if k not in ('view', 'apply', 'post') then return; end if;
  insert into public.ppx_trial_stats (day, trial_id, kind, visitor) values (d, t, k, v)
  on conflict (day, trial_id, kind, visitor) do update
    set hits = least(public.ppx_trial_stats.hits + 1, 200), last_at = now();
end $$;
revoke all on function public.ppx_trial_click(uuid, text, text) from public;
grant execute on function public.ppx_trial_click(uuid, text, text) to anon, authenticated;

-- 운영자: 공고별·날짜별 숫자 (최근 days일)
create or replace function public.admin_trial_stats(days int default 30)
returns json language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  n int := greatest(1, least(coalesce(days, 30), 180));
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요'; end if;
  return json_build_object(
    'from', today - (n - 1), 'to', today,
    'by_trial', coalesce((select json_agg(x order by x.views desc) from (
        select trial_id,
               count(distinct visitor) filter (where kind = 'view')  as viewers,
               coalesce(sum(hits) filter (where kind = 'view'), 0)    as views,
               count(distinct visitor) filter (where kind = 'apply') as apply_clickers,
               coalesce(sum(hits) filter (where kind = 'apply'), 0)   as apply_clicks,
               count(distinct visitor) filter (where kind = 'post')  as post_clickers
        from public.ppx_trial_stats where day >= today - (n - 1)
        group by trial_id) x), '[]'::json),
    'by_day', coalesce((select json_agg(y order by y.day desc) from (
        select day,
               count(distinct visitor) filter (where trial_id = '_list') as list_visitors,
               count(distinct visitor) filter (where kind = 'view' and trial_id <> '_list') as detail_visitors,
               coalesce(sum(hits) filter (where kind = 'apply'), 0) as apply_clicks
        from public.ppx_trial_stats where day >= today - (n - 1)
        group by day) y), '[]'::json)
  );
end $$;
revoke all on function public.admin_trial_stats(int) from public;
grant execute on function public.admin_trial_stats(int) to authenticated;
