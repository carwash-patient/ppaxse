-- 2026-12-02 체험단 클릭 세기 상한 (Claude, 빡시 보안점검 1번 반영)
-- 문제: ppx_trial_click 이 새 기기 번호·공고 id 조합이면 하루 몇 줄이든 새로 쌓을 수 있었음
-- 고침: 이미 있는 줄은 그대로 hits 만 늘림(200까지). 새 줄은
--       (1) 하루 전체 3,000줄 미만, (2) 같은 기기 하루 60줄 미만일 때만 만듦
--       (기존 방문 통계 ppx_track_page 의 하루 2,000줄 상한과 같은 방식)
-- 되돌리기: migrate_2026-12-02_trials.sql 의 ppx_trial_click 정의를 다시 실행

create or replace function public.ppx_trial_click(v uuid, t text, k text)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v is null or t is null or k is null then return; end if;
  if t !~ '^[a-z0-9_][a-z0-9_-]{1,60}$' then return; end if;
  if k not in ('view', 'apply', 'post') then return; end if;

  if exists (select 1 from public.ppx_trial_stats where day = d and trial_id = t and kind = k and visitor = v) then
    update public.ppx_trial_stats
       set hits = least(hits + 1, 200), last_at = now()
     where day = d and trial_id = t and kind = k and visitor = v;
    return;
  end if;

  if (select count(*) from public.ppx_trial_stats where day = d) >= 3000 then return; end if;
  if (select count(*) from public.ppx_trial_stats where day = d and visitor = v) >= 60 then return; end if;

  insert into public.ppx_trial_stats (day, trial_id, kind, visitor) values (d, t, k, v)
  on conflict (day, trial_id, kind, visitor) do update
    set hits = least(public.ppx_trial_stats.hits + 1, 200), last_at = now();
end $$;
revoke all on function public.ppx_trial_click(uuid, text, text) from public;
grant execute on function public.ppx_trial_click(uuid, text, text) to anon, authenticated;
