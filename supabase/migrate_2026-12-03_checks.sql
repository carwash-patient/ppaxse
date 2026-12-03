-- 2026-12-03: '아직 확인한 사람이 없어요'가 사라지는 경우를 늘림 (운영자 결정, 2026-12-03)
-- 지금까지: '정보가 맞아요' 버튼을 눌러야만 확인 횟수(check_count)·최근 확인(checked_at)이 올라감
-- 바꾼 뒤: 아래 셋 중 하나만 있어도 올라감
--   1) '정보가 맞아요' 버튼 (지금과 같음)
--   2) 한마디를 남김 (숨김 처리된 한마디는 빼고)
--   3) 운영자가 정보 제보·추가 요청을 '반영'함 (place_reports.status → applied,
--      지도·후기 페이지·사장님 페이지 제보 모두) / 이용자가 보낸 새 세차장을 '승인'함
-- 그리고 지금까지 쌓인 한마디·반영한 제보·승인한 새 세차장으로 한 번 맞춤 (최근 확인 날짜 = 그중 가장 늦은 날짜)
--
-- 여러 번 실행해도 안전합니다 (5번 '한 번 맞춤'은 원래 표에서 다시 세므로 두 번 실행해도 두 번 더해지지 않음).
-- 기존 함수(places_before_update, place_reports_before_update, place_checks_after_insert 등)는 건드리지 않고
-- 새 함수·트리거 3개만 추가합니다. 되돌리기: rollback_2026-12-03_checks.sql
--
-- ★ 실행 전에 아래 [미리보기]만 먼저 실행해 보면 바뀌는 세차장 목록이 나옵니다 (읽기만 함).
-- [미리보기]
--   with ev as (
--     select place_id, created_at as at from public.place_comments where not hidden
--     union all select place_id, reviewed_at from public.place_reports where status = 'applied' and reviewed_at is not null
--     union all select id, reviewed_at from public.places where status = 'approved' and source in ('user','owner') and reviewed_at is not null
--   )
--   select p.id, p.name, p.region, p.check_count as 지금_횟수, p.checked_at as 지금_최근확인,
--          p.check_count + count(*) filter (where e.at is not null) as 바뀐_횟수_최대, max(e.at) as 바뀐_최근확인
--   from public.places p join ev e on e.place_id = p.id
--   where p.status = 'approved'
--   group by p.id order by max(e.at) desc;

begin;

-- 1) 한마디를 남기면 확인 1번 (일반 사용자는 places를 못 고치므로 security definer)
--    같은 사람이 2시간 안에 '정보가 맞아요'도 남겼으면(지도에서 '다녀왔어요'+한마디) 횟수는 한 번만 셈
create or replace function public.place_comments_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.hidden then
    update public.places
       set checked_at  = greatest(coalesce(checked_at, new.created_at), new.created_at),
           check_count = check_count + case when exists (
             select 1 from public.place_checks k
              where k.place_id = new.place_id and k.user_id = new.user_id
                and k.created_at > new.created_at - interval '2 hours') then 0 else 1 end
     where id = new.place_id;
  end if;
  return null;
end $$;
revoke all on function public.place_comments_check() from public, anon, authenticated;
drop trigger if exists place_comments_check on public.place_comments;
create trigger place_comments_check after insert on public.place_comments
  for each row execute function public.place_comments_check();

-- 2) 운영자가 제보·추가 요청을 '반영'하면 확인 1번 ('무시'는 해당 없음)
create or replace function public.place_reports_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'applied' and old.status is distinct from 'applied' then
    update public.places set checked_at = coalesce(new.reviewed_at, now()), check_count = check_count + 1 where id = new.place_id;
  end if;
  return null;
end $$;
revoke all on function public.place_reports_check() from public, anon, authenticated;
drop trigger if exists place_reports_check on public.place_reports;
create trigger place_reports_check after update of status on public.place_reports
  for each row execute function public.place_reports_check();

-- 3) 이용자·사장님이 보낸 새 세차장을 운영자가 '승인'하면 확인 1번
--    (places 표 자기 자신이라 '수정 직전' 단계에서 값만 바꿈. 운영자가 직접 넣은 곳·공공데이터는 해당 없음)
create or replace function public.places_approve_check()
returns trigger language plpgsql as $$
begin
  if new.status = 'approved' and old.status = 'pending' and new.source in ('user','owner') then
    new.checked_at  := now();
    new.check_count := coalesce(new.check_count, 0) + 1;
  end if;
  return new;
end $$;
revoke all on function public.places_approve_check() from public, anon, authenticated;
drop trigger if exists places_approve_check on public.places;
create trigger places_approve_check before update of status on public.places
  for each row execute function public.places_approve_check();

-- 4) 한 번 맞춤: 확인 횟수 = '정보가 맞아요' + 한마디 + 반영한 제보 + 승인한 새 세차장
--    최근 확인 = 그중 가장 늦은 시각. 지금 값보다 작아지지는 않게 함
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
   set check_count = greatest(p.check_count, a.n),
       checked_at  = greatest(coalesce(p.checked_at, a.last_at), a.last_at)
  from agg a
 where p.id = a.place_id
   and (p.check_count < a.n or p.checked_at is null or p.checked_at < a.last_at);

commit;

-- 확인용 (읽기만 함):
--   select count(*) filter (where check_count > 0) as 확인있음, count(*) as 전체 from public.places where status = 'approved';
--   select tgname from pg_trigger where tgname in ('place_comments_check','place_reports_check','places_approve_check');
