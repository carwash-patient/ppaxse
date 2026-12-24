-- 알림을 더 빨리 (2026-12-25 Claude, 대표 요청) — meets_push_alive.sql 다음에 실행. 시험 DB(ppaxse-test)에서 먼저.
-- 1) 동네 알림을 모아 두는 시간: 밤 10시~아침 8시 → 밤 12시~아침 6시
-- 2) 아이폰: 한 번 울린 뒤 조용히 쌓는 시간 20초 → 10초 (브라우저는 sw.js, 안드로이드 앱은 앱 안에 있음)
-- 3) 동네 알림을 5분마다가 아니라 1분마다 확인 → 번개를 연 뒤 2~3분 안에 감
-- 4) 열린 번개가 있는 동안 1분마다 발송 함수(push-send)를 깨워 둠 → 한동안 조용하다 온 첫 글의 알림이 1~1.5초 늦던 것을 줄임 (한 달 최대 약 4만 3천 번)
create or replace function public.push_area() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; reg text; pn text; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if extract(hour from now() at time zone 'Asia/Seoul') < 6 then return; end if;   -- 밤 12시~아침 6시
  for r in update public.meets set area_told = true where not area_told and created_at < now() - interval '2 minutes' returning * loop
    continue when r.status <> 'open' or r.starts_at <= now()
      or (r.cap is not null and (select count(*) from public.meet_members m where m.meet_id = r.id and m.left_at is null and not m.kicked) >= r.cap);
    reg := null; pn := null;
    if r.place_id is not null then select public.ppx_area(coalesce(nullif(region, ''), addr)), name into reg, pn from public.places where id = r.place_id;
    else reg := public.ppx_area(r.spot_addr); pn := r.spot_name; end if;
    continue when coalesce(reg, '') = '';
    with who as (   -- 연 사람·이미 들어간 사람·서로 차단한 사람·알림을 안 켠 사람은 빼고
      select distinct a.user_id from public.meet_areas a
       where a.region in (reg, split_part(reg, ' ', 1)) and a.user_id <> r.host
         and exists (select 1 from public.push_subs p where p.user_id = a.user_id)
         and not exists (select 1 from public.meet_members m where m.meet_id = r.id and m.user_id = a.user_id)
         and not exists (select 1 from public.user_hides h where (h.owner = a.user_id and h.author = r.host) or (h.owner = r.host and h.author = a.user_id))),
    ok as (
      insert into public.meet_area_log as l (user_id, day, n) select user_id, today, 1 from who
      on conflict (user_id) do update set n = case when l.day = today then l.n + 1 else 1 end, day = today where l.day <> today or l.n < 5
      returning l.user_id)
    insert into public.push_outbox (user_id, meet_id, type, title, body)
    select user_id, r.id, 'new', reg || '에 새 번개가 열렸어요', left(r.title || E'\n' || public.meet_when(r.starts_at) || coalesce(' · ' || pn, ''), 200) from ok;
  end loop;
end $$;

create or replace function public.push_ring(p_id bigint, m bigint) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.push_subs set rang_meet = m, rang_at = now()
   where id = p_id and (rang_meet is distinct from m or rang_at is null or rang_at < now() - interval '10 seconds');
  return found;   -- true = 소리 냄
end $$;
revoke all on function public.push_area(), public.push_ring(bigint, bigint) from public, anon, authenticated;
grant execute on function public.push_ring(bigint, bigint) to service_role;

select cron.schedule('ppx-push-area', '* * * * *', $c$select public.push_area(); select public.push_kick() where exists (select 1 from public.meets where status = 'open' and ends_at > now())$c$);
