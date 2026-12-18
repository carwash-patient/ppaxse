-- 2026-12-18: 앱 피드백 '확인함' 단계 + 운영자 한 줄 + 보낸 사람에게 알림 (대표 결정)
-- migrate_2026-11-26.sql 다음. 여러 번 실행해도 안전합니다. 기존 글·상태는 바꾸지 않습니다.
-- ppaxse-test에서 먼저 시험. 되돌리기: rollback_2026-12-18_feedback.sql
--
-- · 상태 3단계: new(새 피드백) → seen(확인함: 읽었고 반영 여부 검토) → done(처리함)
-- · reply: 운영자가 보낸 사람에게 남기는 한 줄(선택, 100자까지). 비워 두면 정해진 문구만 감
-- · status_at: 상태를 바꾼 시각. 이 시각 이후에 보낸 사람이 지도·내 정보 화면을 열면 알림이 한 번 뜸
--   (이번 변경 전에 이미 '처리함'이 된 10건은 status_at 이 비어 있어 알림이 가지 않음)
-- · 보낸 사람은 자기 글의 상태·한 줄만 함수 my_feedback_updates(since)로 읽음. 표는 여전히 직접 못 읽음

alter table public.app_feedback add column if not exists reply text;
alter table public.app_feedback add column if not exists status_at timestamptz;

alter table public.app_feedback drop constraint if exists app_feedback_status_check;
alter table public.app_feedback add constraint app_feedback_status_check check (status in ('new', 'seen', 'done'));
alter table public.app_feedback drop constraint if exists app_feedback_reply_check;
alter table public.app_feedback add constraint app_feedback_reply_check check (reply is null or char_length(reply) between 1 and 100);

create index if not exists app_feedback_user_status_idx on public.app_feedback (user_id, status_at desc);

-- 운영자: 상태 바꾸기 + 한 줄 (한 줄이 비어 있으면 한 줄 없이 정해진 문구만)
create or replace function public.admin_feedback_set(fid bigint, st text, rep text)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r text := nullif(btrim(coalesce(rep, '')), '');
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요.'; end if;
  if st not in ('new', 'seen', 'done') then raise exception '알 수 없는 상태예요.'; end if;
  if r is not null and char_length(r) > 100 then raise exception '한 줄은 100자까지 쓸 수 있어요.'; end if;
  update public.app_feedback
     set status = st,
         reply = case when st = 'new' then null else r end,
         status_at = case when st = 'new' then null else now() end
   where id = fid;
  if not found then raise exception '피드백을 찾을 수 없어요.'; end if;
end $$;
revoke all on function public.admin_feedback_set(bigint, text, text) from public, anon, authenticated;
grant execute on function public.admin_feedback_set(bigint, text, text) to authenticated;

-- 보낸 사람: since 이후에 '확인함'·'처리함'이 된 내 피드백 (글 앞부분 40자 + 한 줄)
create or replace function public.my_feedback_updates(since timestamptz)
returns table (id bigint, status text, status_at timestamptz, excerpt text, reply text)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select f.id, f.status, f.status_at, left(btrim(f.message), 40), f.reply
    from public.app_feedback f
   where f.user_id = auth.uid() and auth.uid() is not null
     and f.status in ('seen', 'done') and f.status_at is not null
     and f.status_at > coalesce(since, now() - interval '14 days')
   order by f.status_at desc
   limit 10
$$;
revoke all on function public.my_feedback_updates(timestamptz) from public, anon, authenticated;
grant execute on function public.my_feedback_updates(timestamptz) to authenticated;
