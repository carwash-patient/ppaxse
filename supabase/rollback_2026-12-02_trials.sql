-- 되돌리기: migrate_2026-12-02_trials.sql (체험단소식 클릭 세기)
drop function if exists public.admin_trial_stats(int);
drop function if exists public.ppx_trial_click(uuid, text, text);
drop table if exists public.ppx_trial_stats;
