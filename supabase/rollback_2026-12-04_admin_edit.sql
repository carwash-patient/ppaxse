-- 되돌리기: migrate_2026-12-04_admin_edit.sql  (12/3 규칙 상태로)
-- 운영자 수정 트리거를 빼고, place_reports_check 를 12/3 모양으로 되돌린 뒤
-- 확인 횟수·최근 확인을 12/3 규칙(정보가 맞아요·한마디·제보 반영·새 세차장 승인)만으로 다시 셈. 여러 번 실행해도 안전합니다.
begin;

drop trigger if exists places_admin_edit_check on public.places;
drop function if exists public.places_admin_edit_check();

create or replace function public.place_reports_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'applied' and old.status is distinct from 'applied' then
    update public.places set checked_at = coalesce(new.reviewed_at, now()), check_count = check_count + 1 where id = new.place_id;
  end if;
  return null;
end $$;

with ev as (
  select place_id, created_at as at from public.place_checks
  union all select c.place_id, c.created_at from public.place_comments c
             where not c.hidden
               and not exists (select 1 from public.place_checks k
                                where k.place_id = c.place_id and k.user_id = c.user_id
                                  and k.created_at between c.created_at - interval '2 hours' and c.created_at + interval '2 hours')
  union all select place_id, reviewed_at from public.place_reports where status = 'applied' and reviewed_at is not null
  union all select id, reviewed_at from public.places where status = 'approved' and source in ('user','owner') and reviewed_at is not null
), agg as (
  select place_id, count(*)::int as n, max(at) as last_at from ev where at is not null group by place_id
)
update public.places p
   set check_count = coalesce(a.n, 0), checked_at = a.last_at
  from public.places p2 left join agg a on a.place_id = p2.id
 where p.id = p2.id
   and (p.check_count is distinct from coalesce(a.n, 0) or p.checked_at is distinct from a.last_at);

commit;
