-- 체험단·할인 단계별 사람 수 (2026-12-26 대표 요청): 목록 → 상세(세차/용품) → 신청·구매처 이동
-- 새로 모으는 기록 없음. 이미 쌓이는 ppx_trial_stats(상세·신청 클릭)와 ppx_act(목록 화면)를 읽기만 함. 운영자만 볼 수 있음
-- 할인 목록 기록이 12/14부터라 그 전 날짜는 넣지 않음. 용품 할인은 행사ID가 g로 시작
-- p_wash / p_goods: 체험단 공고 id (운영자 화면이 data/trials.json 의 방문형 / 그 밖으로 나눠 보냄)
-- 되돌리기: drop function public.admin_benefit_stats(date, date, text[], text[]);
create or replace function public.admin_benefit_stats(d_from date, d_to date, p_wash text[] default '{}', p_goods text[] default '{}')
returns json language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  t date := (now() at time zone 'Asia/Seoul')::date;
  b date := least(coalesce(d_to, t), t);
  a date := greatest(coalesce(d_from, b - 29), date '2026-12-14');
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요'; end if;
  return (
    with e as (
      select visitor, trial_id as item,
             case when trial_id like 'deal-%' then 'deal' else 'trial' end as area,
             case when trial_id = '_list' then 'list' when kind = 'view' then 'open' else 'go' end as step,
             case when trial_id like 'deal-g%' then 'goods' when trial_id like 'deal-%' then 'wash'
                  when trial_id = any(p_goods) then 'goods' when trial_id = any(p_wash) then 'wash' else 'etc' end as cat
        from public.ppx_trial_stats
       where day between a and b and left(visitor::text, 8) <> 'cc427df6'   -- 시험 기기
      union all
      select visitor, '_list', case target when '#deals' then 'deal' else 'trial' end, 'list', null
        from public.ppx_act
       where day between a and b and page = 'events' and ev = 'view' and target in ('#deals', '#trials')
         and left(visitor::text, 8) <> 'cc427df6'
    ), g as (
      select ar.area,
             count(distinct visitor) as seen,
             count(distinct visitor) filter (where step = 'open') as open,
             count(distinct visitor) filter (where step = 'open' and cat = 'wash') as open_wash,
             count(distinct visitor) filter (where step = 'open' and cat = 'goods') as open_goods,
             count(distinct visitor) filter (where step = 'go') as go,
             count(distinct visitor) filter (where step = 'go' and cat = 'wash') as go_wash,
             count(distinct visitor) filter (where step = 'go' and cat = 'goods') as go_goods
        from (values ('trial'), ('deal')) ar(area) left join e on e.area = ar.area
       group by ar.area
    )
    select json_build_object('from', a, 'to', b,
      'people', (select count(distinct visitor) from e),
      'trial', (select row_to_json(g) from g where area = 'trial'),
      'deal', (select row_to_json(g) from g where area = 'deal'),
      'items', coalesce((select json_agg(x) from (
          select item, area, cat, count(distinct visitor) filter (where step = 'open') as open,
                 count(distinct visitor) filter (where step = 'go') as go
            from e where item <> '_list' group by item, area, cat
           order by 4 desc, 5 desc, item limit 60) x), '[]'::json)));
end $function$;
revoke all on function public.admin_benefit_stats(date, date, text[], text[]) from public, anon;
grant execute on function public.admin_benefit_stats(date, date, text[], text[]) to authenticated;
