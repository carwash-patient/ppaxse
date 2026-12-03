-- 미리보기 (읽기만 함, 아무것도 바꾸지 않음): migrate_2026-12-03_checks.sql 을 실행하면 '확인'이 생기거나 늘어나는 세차장
-- 지금_횟수 0 → 노란 '아직 확인한 사람이 없어요'가 사라질 곳
with ev as (
  select c.place_id, c.created_at as at, '한마디' as why from public.place_comments c where not c.hidden
  union all select place_id, reviewed_at, '제보 반영' from public.place_reports where status = 'applied' and reviewed_at is not null
  union all select id, reviewed_at, '새 세차장 승인' from public.places where status = 'approved' and source in ('user','owner') and reviewed_at is not null
)
select p.id, p.name as 세차장, p.region as 지역, p.check_count as 지금_횟수,
       string_agg(distinct e.why, ', ') as 이유, (max(e.at) at time zone 'Asia/Seoul')::date as 바뀔_최근확인일
from public.places p join ev e on e.place_id = p.id
where p.status = 'approved'
group by p.id
order by (p.check_count = 0) desc, max(e.at) desc;
