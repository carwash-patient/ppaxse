-- 마케팅 주간 집계 함수 (2026-12-14 Claude, 대표 승인 "매주 자동으로 만들게 집계 함수도 넣어줘")
-- ppx_report_mkt(tok, p_from, p_to): 기간의 '센 숫자'만 JSON으로 돌려줌. 기기·회원 원본 번호, 검색어, 주소, 연락처는 돌려주지 않음.
-- 열쇠(tok)는 ppx_report_daily 와 같은 보고용 열쇠(ppx_report_ok). 날짜는 모두 한국 날짜.
create or replace function public.ppx_report_mkt(tok text, p_from date, p_to date)
returns json
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare res json; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.ppx_report_ok(tok) then raise exception 'not allowed'; end if;
  if p_from is null or p_to is null or p_from > p_to or p_from < date '2026-10-01' or p_to > today or p_to - p_from > 400 then
    raise exception 'bad range';
  end if;
with
allv as (select * from public.ppx_visits where day <= p_to),
fv as (select visitor, min(day) fday from allv group by visitor),
fpage as (select distinct on (visitor) visitor, page from allv where page not in ('twa','entry') order by visitor, first_at),
heavy as (select day, visitor from allv group by day, visitor having max(hits) >= 200),
dv as (
  select v.day, v.visitor,
    count(*) np, sum(v.hits) h,
    bool_or(v.page not in ('twa','entry')) is_real,
    count(*) filter (where v.page not in ('twa','entry','seo')) np2,
    coalesce(sum(v.hits) filter (where v.page not in ('twa','entry','seo')), 0) h2,
    bool_and(v.page = 'map') maponly,
    bool_or(v.page = 'twa') app,
    min(v.first_at) fa
  from allv v group by v.day, v.visitor),
dvx as (select dv.*, (h.visitor is not null) is_heavy from dv left join heavy h using (day, visitor)),
-- 핵심 기능: 지도에서 세차장 상세 열기 또는 가이드 글 본문 보기 (12/14 이후는 용품 상세 click 도 포함)
core as (select * from (
  select day, visitor from public.ppx_map_clicks where kind = 'detail'
  union select day, visitor from public.ppx_page_views where path like '/guide/%' and path <> '/guide/'
  union select day, visitor from public.ppx_act where page = 'goods' and ev = 'click' and target like '%goods-detail%') c0 where day <= p_to),
days as (select d::date as day from generate_series(p_from, p_to, interval '1 day') d),
daily as (
  select x.day,
    (select count(*) from dvx where dvx.day = x.day) v_all,
    (select count(*) from dvx where dvx.day = x.day and is_real) v,
    (select count(*) from dvx where dvx.day = x.day and is_real and not is_heavy) v_ex,
    (select count(*) from dvx where dvx.day = x.day and is_heavy) heavy,
    (select count(*) from dvx join fv using (visitor) where dvx.day = x.day and is_real and fv.fday = x.day) new_dev,
    (select count(*) from dvx join fv using (visitor) where dvx.day = x.day and is_real and fv.fday < x.day) ret_ever,
    (select count(*) from dvx where dvx.day = x.day and is_real and exists (select 1 from allv b where b.visitor = dvx.visitor and b.day between x.day - 7 and x.day - 1)) ret7,
    (select count(*) from dvx where dvx.day = x.day and np = 1 and h = 1) single_any,
    (select count(*) from dvx where dvx.day = x.day and np2 = 1 and h2 = 1) single_screen,
    (select count(*) from dvx where dvx.day = x.day and np = 1 and h = 1 and maponly) map_single,
    (select count(*) from dvx where dvx.day = x.day and app) app_dev,
    (select coalesce(json_object_agg(hr, n), '{}'::json) from (select extract(hour from fa at time zone 'Asia/Seoul')::int hr, count(*) n from dvx where dvx.day = x.day and is_real group by 1) q) by_hour,
    (select coalesce(json_object_agg(hr, n), '{}'::json) from (select extract(hour from fa at time zone 'Asia/Seoul')::int hr, count(*) n from dvx where dvx.day = x.day and np = 1 and h = 1 and maponly group by 1) q) map_single_by_hour,
    (select coalesce(json_object_agg(page, json_build_object('v', n, 'h', hh)), '{}'::json) from (select page, count(*) n, sum(hits) hh from allv where allv.day = x.day group by page) q) pages,
    (select coalesce(json_object_agg(ref, n), '{}'::json) from (select ref, count(*) n from public.ppx_visitor_ref r where (r.first_at at time zone 'Asia/Seoul')::date = x.day group by ref) q) ref_new,
    (select coalesce(json_object_agg(kind, json_build_object('v', n, 'h', hh)), '{}'::json) from (select kind, count(distinct visitor) n, sum(hits) hh from public.ppx_map_clicks m where m.day = x.day group by kind) q) map,
    (select count(distinct m.visitor) from public.ppx_map_clicks m where m.day = x.day and m.kind = 'detail' and exists (select 1 from allv b where b.visitor = m.visitor and b.day = x.day and b.page = 'map')) detail_with_mapvisit,
    (select count(distinct m.visitor) from public.ppx_map_clicks m where m.day = x.day and m.kind = 'route' and exists (select 1 from public.ppx_map_clicks k where k.visitor = m.visitor and k.day = x.day and k.kind = 'detail')) route_after_detail,
    (select count(distinct m.visitor) from public.ppx_map_clicks m where m.day = x.day and m.kind = 'route' and exists (select 1 from public.ppx_map_clicks k where k.visitor = m.visitor and k.day = x.day and k.kind = 'detail' and k.place_id = m.place_id)) route_same_place,
    (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(distinct visitor) n from public.ppx_trial_stats t where t.day = x.day and t.trial_id not like 'deal-%' group by kind) q) trial,
    (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(distinct visitor) n from public.ppx_trial_stats t where t.day = x.day and t.trial_id like 'deal-%' group by kind) q) deal,
    (select coalesce(json_object_agg(kind, json_build_object('v', n, 'h', hh)), '{}'::json) from (select kind, count(distinct visitor) n, sum(hits) hh from public.ppx_out_clicks o where o.day = x.day group by kind) q) outc,
    (select count(distinct visitor) from public.ppx_page_views p where p.day = x.day and p.path like '/guide/%') guide_dev,
    (select count(distinct visitor) from public.ppx_page_views p where p.day = x.day and p.path like '/wash/%') wash_dev,
    (select coalesce(json_object_agg(src, n), '{}'::json) from (select src, count(distinct visitor) n from public.ppx_page_views p where p.day = x.day group by src) q) seo_src,
    (select coalesce(json_object_agg(k, n), '{}'::json) from (select (case when path like '/wash/%' then 'wash:' else 'guide:' end) || btn k, count(distinct visitor) n from public.ppx_page_clicks c where c.day = x.day group by 1) q) gclick,
    (select count(distinct visitor) from core where core.day = x.day) core_dev,
    (select count(*) from public.event_tickets t where t.day = x.day) tickets,
    (select count(distinct e.user_id) from public.event_entries e where (e.created_at at time zone 'Asia/Seoul')::date = x.day) entrants,
    (select count(*) from auth.users u where (u.created_at at time zone 'Asia/Seoul')::date = x.day and not coalesce(u.is_anonymous, false) and u.email is not null) joins_email,
    (select count(*) from public.place_comments c where (c.created_at at time zone 'Asia/Seoul')::date = x.day and not c.hidden) comments,
    (select coalesce(json_object_agg(ev, n), '{}'::json) from (select ev, count(distinct visitor) n from public.ppx_act a where a.day = x.day and a.page not like 'test%' group by ev) q) act
  from days x),
-- 토~금 주
weeks as (select distinct (day - ((extract(dow from day)::int + 1) % 7)) wk from days),
wv as (select (day - ((extract(dow from day)::int + 1) % 7)) wk, visitor, day from dvx where is_real),
weekly as (
  select w.wk,
    (select count(distinct visitor) from wv where wv.wk = w.wk) uniq,
    (select count(distinct visitor) from wv where wv.wk = w.wk and not exists (select 1 from heavy h where h.visitor = wv.visitor and h.day = wv.day)) uniq_ex,
    (select count(distinct wv.visitor) from wv join fv using (visitor) where wv.wk = w.wk and fv.fday >= w.wk) new_dev,
    (select count(distinct visitor) from wv where wv.wk = w.wk and exists (select 1 from wv p where p.visitor = wv.visitor and p.wk = w.wk - 7)) ret_prev_week,
    (select count(*) from (select visitor from wv where wv.wk = w.wk group by visitor having count(distinct day) >= 2) q) active2,
    (select count(*) from (select visitor from core where core.day between w.wk and least(w.wk + 6, p_to) group by visitor having count(distinct day) >= 2) q) core2,
    (select count(distinct visitor) from core where core.day between w.wk and least(w.wk + 6, p_to)) core_any,
    (select count(distinct visitor) from public.ppx_map_clicks m where m.day between w.wk and least(w.wk + 6, p_to) and kind = 'detail') detail_uniq,
    (select count(distinct visitor) from public.ppx_map_clicks m where m.day between w.wk and least(w.wk + 6, p_to) and kind = 'route') route_uniq,
    (select count(distinct visitor) from wv where wv.wk = w.wk and exists (select 1 from allv b where b.visitor = wv.visitor and b.day = wv.day and b.page = 'map')) map_uniq,
    (select count(distinct visitor) from public.ppx_page_views p where p.day between w.wk and least(w.wk + 6, p_to) and p.path like '/guide/%') guide_uniq,
    (select count(distinct visitor) from public.ppx_page_views p where p.day between w.wk and least(w.wk + 6, p_to) and p.path like '/wash/%') wash_uniq,
    (select count(distinct visitor) from public.ppx_trial_stats t where t.day between w.wk and least(w.wk + 6, p_to) and t.trial_id not like 'deal-%' and kind = 'view') trial_view_uniq,
    (select count(distinct visitor) from public.ppx_trial_stats t where t.day between w.wk and least(w.wk + 6, p_to) and t.trial_id not like 'deal-%' and kind = 'apply') trial_apply_uniq,
    (select count(distinct visitor) from public.ppx_trial_stats t where t.day between w.wk and least(w.wk + 6, p_to) and t.trial_id like 'deal-%' and kind = 'view') deal_view_uniq,
    (select count(distinct visitor) from public.ppx_trial_stats t where t.day between w.wk and least(w.wk + 6, p_to) and t.trial_id like 'deal-%' and kind <> 'view') deal_act_uniq,
    (select count(distinct visitor) from public.ppx_out_clicks o where o.day between w.wk and least(w.wk + 6, p_to) and kind = 'see') withus_see_uniq,
    (select count(distinct visitor) from public.ppx_out_clicks o where o.day between w.wk and least(w.wk + 6, p_to) and kind = 'go') withus_go_uniq
  from weeks w),
-- 첫 방문 무리: 첫 방문일 × 첫 경로 × 첫 화면 → 다음날·1~7·1~14·1~28일 재방문, 핵심 기능 재이용
coh as (
  select fv.visitor, fv.fday, coalesce(r.ref, '(none)') ref, coalesce(fp.page, '(twa/entry)') fpage
  from fv left join public.ppx_visitor_ref r using (visitor) left join fpage fp using (visitor)
  where fv.fday between p_from and p_to),
cohort as (
  select fday, ref, fpage, count(*) n,
    count(*) filter (where exists (select 1 from allv b where b.visitor = coh.visitor and b.day = coh.fday + 1)) d1,
    count(*) filter (where exists (select 1 from allv b where b.visitor = coh.visitor and b.day between coh.fday + 1 and coh.fday + 7)) r7,
    count(*) filter (where exists (select 1 from allv b where b.visitor = coh.visitor and b.day between coh.fday + 1 and coh.fday + 14)) r14,
    count(*) filter (where exists (select 1 from allv b where b.visitor = coh.visitor and b.day between coh.fday + 1 and coh.fday + 28)) r28,
    count(*) filter (where exists (select 1 from core c where c.visitor = coh.visitor and c.day = coh.fday)) core0,
    count(*) filter (where exists (select 1 from core c where c.visitor = coh.visitor and c.day between coh.fday + 1 and coh.fday + 7)) core7,
    count(*) filter (where exists (select 1 from core c where c.visitor = coh.visitor and c.day between coh.fday + 1 and coh.fday + 28)) core28
  from coh group by fday, ref, fpage),
withus as (
  select day, place, product, kind, count(distinct visitor) n, sum(hits) hh from public.ppx_out_clicks where day between p_from and p_to group by day, place, product, kind),
region_rows as (
  select (m.day - ((extract(dow from m.day)::int + 1) % 7)) wk, coalesce(nullif(p.region, ''), '(미상)') region, m.kind,
         count(distinct m.visitor) n, sum(m.hits) hh
  from public.ppx_map_clicks m left join public.places p on p.id = m.place_id
  where m.day between p_from and p_to group by 1, 2, 3),
facility as (
  select (m.day - ((extract(dow from m.day)::int + 1) % 7)) wk, f.k fac, m.kind, count(distinct m.visitor) n
  from public.ppx_map_clicks m join public.places p on p.id = m.place_id
  cross join lateral (values ('h24', p.h24), ('foam', p.foam), ('under', p.under), ('indoor', p.indoor), ('myitem', p.myitem), ('reserve', p.reserve)) f(k, on_)
  where m.day between p_from and p_to and f.on_ group by 1, 2, 3),
ent as (select week, user_id, count(*) n from public.event_entries where (created_at at time zone 'Asia/Seoul')::date <= p_to group by week, user_id),
win as (select distinct w.week, e.user_id, w.pool from public.event_winners w join public.event_entries e on e.id = w.entry_id),
members as (
  select k.week,
    (select count(*) from auth.users u where (u.created_at at time zone 'Asia/Seoul')::date between k.week and least(k.week + 6, p_to) and not coalesce(u.is_anonymous, false) and u.email is not null) joins_email,
    (select count(*) from auth.users u where (u.created_at at time zone 'Asia/Seoul')::date between k.week and least(k.week + 6, p_to) and coalesce(u.is_anonymous, false)) joins_anon,
    (select count(*) from ent where ent.week = k.week) entrants,
    (select coalesce(sum(n), 0) from ent where ent.week = k.week) entries,
    (select count(*) from ent where ent.week = k.week and exists (select 1 from ent p where p.user_id = ent.user_id and p.week < k.week)) repeat_entrants,
    (select count(*) from ent join auth.users u on u.id = ent.user_id where ent.week = k.week and not coalesce(u.is_anonymous, false) and u.email is not null) entrants_email,
    (select count(*) from win where win.week = k.week) winners,
    (select coalesce(json_object_agg(pool, n), '{}'::json) from (select pool, count(*) n from win where win.week = k.week group by pool) q) winners_pool,
    (select count(*) from win where win.week = k.week and exists (select 1 from ent n where n.user_id = win.user_id and n.week = k.week + 7)) win_reenter_next,
    (select count(*) from ent where ent.week = k.week and not exists (select 1 from win where win.week = k.week and win.user_id = ent.user_id) and exists (select 1 from ent n where n.user_id = ent.user_id and n.week = k.week + 7)) lose_reenter_next,
    (k.week + 13 <= p_to) next_week_closed
  from (select distinct week from public.event_entries where week between p_from - 6 and p_to) k),
act as (
  select day, page, ev, target, count(distinct visitor) n, sum(hits) hh from public.ppx_act
  where day between p_from and p_to and page not like 'test%' group by day, page, ev, target)
select json_build_object(
  'made_at', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'),
  'from', p_from, 'to', p_to,
  'daily', (select json_agg(daily order by day) from daily),
  'weekly', (select json_agg(weekly order by wk) from weekly),
  'cohort', (select coalesce(json_agg(cohort order by fday, ref, fpage), '[]'::json) from cohort),
  'withus', (select coalesce(json_agg(withus order by day, place, product, kind), '[]'::json) from withus),
  'region', (select coalesce(json_agg(region_rows order by wk, region, kind), '[]'::json) from region_rows),
  'facility', (select coalesce(json_agg(facility order by wk, fac, kind), '[]'::json) from facility),
  'members', (select coalesce(json_agg(members order by week), '[]'::json) from members),
  'act', (select coalesce(json_agg(act order by day, page, ev, target), '[]'::json) from act)
) into res;
  return res;
end $$;
revoke all on function public.ppx_report_mkt(text, date, date) from public;
grant execute on function public.ppx_report_mkt(text, date, date) to anon, authenticated;
