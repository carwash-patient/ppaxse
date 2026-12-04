-- 2026-12-04: 운영자가 '세차장 고치기'로 정보를 고쳐도 '확인'으로 셈 (운영자 결정, 2026-12-04)
-- 12/3 규칙(정보가 맞아요·한마디·제보 반영·새 세차장 승인)에 하나 더함:
--   운영자(로그인한 admin)가 지도에 보이는 세차장의 내용(이름·주소·종류·시설·시간·요금·info 등)을 고치면
--   최근 확인 = 고친 시각, 확인 횟수 +1
--   · 운영자 메모(memo)·상태(숨김/승인)만 바꾼 것은 해당 없음. SQL 편집기로 한꺼번에 고친 것도 해당 없음(로그인한 운영자가 아님)
--   · 10분 안에 이미 확인이 올라간 곳은 날짜만 바꾸고 횟수는 그대로
--     (제보를 '반영'할 때 내용 고치기 + 제보 처리가 함께 일어나 두 번 세지 않게. place_reports_check 도 같은 방식으로 고침)
-- 그리고 지금까지 운영자가 한 곳씩 고친 곳을 한 번 맞춤 (아래 4번, 확인이 아직 0인 곳만)
--   · 따로 남은 수정 기록이 없어서 '마지막 수정 시각(updated_at)'으로 찾음.
--     다른 세차장과 5초 안에 같이 바뀐 곳은 프로그램이 한꺼번에 고친 것이라 뺌
-- 여러 번 실행해도 안전합니다. 되돌리기: rollback_2026-12-04_admin_edit.sql
--
-- [미리보기] (읽기만 함) — 4번에서 바뀔 세차장:
--   with c as (select id, name, region, updated_at from public.places p
--               where status = 'approved' and check_count = 0 and updated_at > created_at + interval '1 minute')
--   select c.id, c.name, c.region, (c.updated_at at time zone 'Asia/Seoul') as 고친시각 from c
--    where not exists (select 1 from public.places q where q.id <> c.id
--                        and q.updated_at between c.updated_at - interval '5 seconds' and c.updated_at + interval '5 seconds')
--    order by c.updated_at desc;

begin;

-- 1) 운영자가 세차장 내용을 고치면 확인 1번
create or replace function public.places_admin_edit_check()
returns trigger language plpgsql security definer set search_path = public as $$
declare skip constant text[] := array['updated_at','checked_at','check_count','comment_count','status','reviewed_at',
                                      'reviewed_by','reject_reason','memo','submitted_by','owner_id','source','source_ref'];
begin
  if old.status = 'approved' and new.status = 'approved'
     and (to_jsonb(new) - skip) is distinct from (to_jsonb(old) - skip)
     and public.is_admin() then
    if old.checked_at is null or old.checked_at < now() - interval '10 minutes' then
      new.check_count := coalesce(old.check_count, 0) + 1;
    end if;
    new.checked_at := now();
  end if;
  return new;
end $$;
revoke all on function public.places_admin_edit_check() from public, anon, authenticated;
drop trigger if exists places_admin_edit_check on public.places;
create trigger places_admin_edit_check before update on public.places
  for each row execute function public.places_admin_edit_check();

-- 2) 제보 '반영': 방금(10분 안) 운영자가 내용을 고쳐 이미 확인이 올라갔으면 날짜만 (두 번 세지 않게)
create or replace function public.place_reports_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'applied' and old.status is distinct from 'applied' then
    update public.places
       set check_count = check_count + case when checked_at >= now() - interval '10 minutes' then 0 else 1 end,
           checked_at  = coalesce(new.reviewed_at, now())
     where id = new.place_id;
  end if;
  return null;
end $$;

-- 3) (12/3 트리거 place_comments_check·places_approve_check 는 그대로)

-- 4) 한 번 맞춤: 지금까지 운영자가 한 곳씩 고친 곳 (확인 0인 곳만, 최근 확인 = 마지막으로 고친 시각)
--    places 표를 고치면 1번 트리거가 '지금 시각'으로 덮어쓰지 않도록, 이 문장은 SQL 편집기(운영자 로그인 아님)에서 실행되어 해당 없음
with c as (
  select p.id, p.updated_at from public.places p
   where p.status = 'approved' and p.check_count = 0 and p.updated_at > p.created_at + interval '1 minute'
     and not exists (select 1 from public.places q where q.id <> p.id
                       and q.updated_at between p.updated_at - interval '5 seconds' and p.updated_at + interval '5 seconds')
)
update public.places p
   set check_count = 1, checked_at = c.updated_at
  from c
 where p.id = c.id and p.check_count = 0;

commit;

-- 확인용 (읽기만 함):
--   select count(*) filter (where check_count > 0) as 확인있음, count(*) as 전체 from public.places where status = 'approved';
