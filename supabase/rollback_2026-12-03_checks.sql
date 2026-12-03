-- 되돌리기: migrate_2026-12-03_checks.sql
-- 새로 넣은 트리거·함수 3개를 빼고, 확인 횟수·최근 확인을 '정보가 맞아요' 기록(place_checks)만으로 다시 셈
-- (= 2026-12-03 이전 규칙과 같은 상태). 여러 번 실행해도 안전합니다.
begin;

drop trigger if exists place_comments_check on public.place_comments;
drop trigger if exists place_reports_check  on public.place_reports;
drop trigger if exists places_approve_check on public.places;
drop function if exists public.place_comments_check();
drop function if exists public.place_reports_check();
drop function if exists public.places_approve_check();

with k as (select place_id, count(*)::int n, max(created_at) last_at from public.place_checks group by place_id)
update public.places p
   set check_count = coalesce(k.n, 0), checked_at = k.last_at
  from public.places p2 left join k on k.place_id = p2.id
 where p.id = p2.id
   and (p.check_count is distinct from coalesce(k.n, 0) or p.checked_at is distinct from k.last_at);

commit;
