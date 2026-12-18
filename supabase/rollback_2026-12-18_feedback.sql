-- 되돌리기: migrate_2026-12-18_feedback.sql
-- '확인함'(seen)은 '새 피드백'(new)으로 돌림. 운영자 한 줄·상태 시각 칸은 지움
drop function if exists public.my_feedback_updates(timestamptz);
drop function if exists public.admin_feedback_set(bigint, text, text);
update public.app_feedback set status = 'new' where status = 'seen';
alter table public.app_feedback drop constraint if exists app_feedback_status_check;
alter table public.app_feedback add constraint app_feedback_status_check check (status in ('new', 'done'));
alter table public.app_feedback drop constraint if exists app_feedback_reply_check;
drop index if exists public.app_feedback_user_status_idx;
alter table public.app_feedback drop column if exists reply;
alter table public.app_feedback drop column if exists status_at;
