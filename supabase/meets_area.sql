-- 동네 번개 알림 (2026-12-24 Claude) — meets_push_app.sql 다음에 실행. 시험 DB에서 먼저.
-- 회원이 직접 고른 동네(최대 5곳)에 새 번개가 열리면 알림. 위치(GPS)는 쓰지 않음
-- 열린 뒤 2분 지나서 보냄(잘못 열고 바로 취소한 번개 제외), 밤 10시~아침 8시에는 모아 두었다가 아침에, 한 사람 하루 5개까지
create table if not exists public.meet_areas (
  user_id uuid not null references auth.users(id) on delete cascade,
  region text not null check (region ~ '^[가-힣]{2,4}( [가-힣]{1,6}(시|군|구))?$'),     -- '경기 용인시' 또는 시·도 전체 '경기'
  created_at timestamptz not null default now(),
  primary key (user_id, region)
);
create index if not exists meet_areas_region on public.meet_areas(region);
create table if not exists public.meet_area_log (user_id uuid primary key references auth.users(id) on delete cascade, day date not null, n int not null);
alter table public.meet_areas enable row level security;
alter table public.meet_area_log enable row level security;
revoke all on public.meet_areas, public.meet_area_log from public, anon, authenticated;
alter table public.meets add column if not exists area_told boolean not null default true;   -- 이미 열려 있던 번개는 보낸 것으로 침
alter table public.meets alter column area_told set default false;

alter table public.push_outbox drop constraint if exists push_outbox_type_check;
alter table public.push_outbox add constraint push_outbox_type_check check (type in ('msg','cancel','edit','remind','new'));

-- 주소·지역 글자 → '경기 용인시' 모양 (js/meet.js 의 regionOf 와 같음)
create or replace function public.ppx_area(t text) returns text
language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select case when s = '' then '' when s = '세종' then s when w2 ~ '(시|군|구)$' then s || ' ' || w2 else s end
  from (select w2, case
      when w1 ~ '^(전남광주|광주|전라남도|전남)' then '전남광주' when w1 ~ '^서울' then '서울' when w1 ~ '^부산' then '부산' when w1 ~ '^대구' then '대구'
      when w1 ~ '^인천' then '인천' when w1 ~ '^대전' then '대전' when w1 ~ '^울산' then '울산' when w1 ~ '^세종' then '세종' when w1 ~ '^경기' then '경기'
      when w1 ~ '^강원' then '강원' when w1 ~ '^(충청북도|충북)' then '충북' when w1 ~ '^(충청남도|충남)' then '충남' when w1 ~ '^(전라북도|전북)' then '전북'
      when w1 ~ '^(경상북도|경북)' then '경북' when w1 ~ '^(경상남도|경남)' then '경남' when w1 ~ '^제주' then '제주' else '' end s
    from (select split_part(x, ' ', 1) w1, split_part(x, ' ', 2) w2 from (select btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')) x) a) b) c $$;

create or replace function public.meet_area_get() returns json
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(json_agg(region order by created_at, region), '[]'::json) from public.meet_areas where user_id = auth.uid() $$;

create or replace function public.meet_area_set(p_regions text[]) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); a text[] := coalesce(p_regions, '{}');
begin
  perform public.meet_need_member();
  if cardinality(a) > 5 then raise exception '동네는 5곳까지 고를 수 있어요.'; end if;
  if exists (select 1 from unnest(a) x where x is null or x = '' or public.ppx_area(x) <> x) then raise exception '동네를 다시 골라 주세요.'; end if;
  delete from public.meet_areas where user_id = v and region <> all(a);
  insert into public.meet_areas (user_id, region) select v, x from unnest(a) x on conflict do nothing;
  return public.meet_area_get();
end $$;
revoke all on function public.meet_area_get(), public.meet_area_set(text[]) from public, anon, authenticated;
grant execute on function public.meet_area_get(), public.meet_area_set(text[]) to authenticated;

create or replace function public.push_area() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; reg text; pn text; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if extract(hour from now() at time zone 'Asia/Seoul') not between 8 and 21 then return; end if;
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

create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from public.push_outbox where created_at < now() - interval '30 minutes' or tries >= 3;
  delete from public.push_subs where seen_at < now() - interval '180 days';
  perform public.push_remind();
  begin perform public.push_area(); exception when others then raise warning 'push_area: %', sqlerrm; end;   -- 동네 알림이 잘못돼도 2시간 전 알림은 감
  if exists (select 1 from public.push_outbox where claimed_at < now() - interval '2 minutes' or (claimed_at is null and created_at < now() - interval '1 minute')) then perform public.push_kick(); end if;
end $$;
revoke all on function public.push_area(), public.push_tick(), public.ppx_area(text) from public, anon, authenticated;

-- 한 번에 200개씩 집어 가는데, 200개를 꽉 채웠으면 남은 것이 있을 수 있으니 바로 이어서 한 번 더 부름 (전에는 5분 뒤 확인까지 기다림)
create or replace function public.push_claim() returns table (id bigint, user_id uuid, meet_id bigint, type text, title text, body text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  -- materialized: 그냥 in (… limit 200)으로 쓰면 200개 제한이 안 지켜질 수 있음(시험에서 250개를 한 번에 집어 감)
  return query with pick as materialized (select x.id from public.push_outbox x where (x.claimed_at is null or x.claimed_at < now() - interval '2 minutes') and x.tries < 3
                  and x.created_at > now() - interval '30 minutes' order by x.id limit 200 for update skip locked)
  update public.push_outbox o set claimed_at = now(), tries = o.tries + 1 from pick where o.id = pick.id
  returning o.id, o.user_id, o.meet_id, o.type, o.title, o.body;
  get diagnostics n = row_count;
  if n >= 200 then perform public.push_kick(); end if;
end $$;
revoke all on function public.push_claim() from public, anon, authenticated;
grant execute on function public.push_claim() to service_role;

-- 목록: 300개까지만 보이던 것을 1,000개로. 화면에서 안 쓰는 차 그림 자료(cars)는 뺌
create or replace function public.meet_list(p_place bigint default null) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare mem boolean := public.meet_is_member() or coalesce(public.is_admin(), false);
begin
  return coalesce((select json_agg(x order by x.starts_at) from (
    select m.id, m.title, m.body, m.starts_at, m.ends_at, m.cap, m.status, m.place_id,
           public.meet_where(m) place, case when mem then public.meet_nick(m.id, m.host) end host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           public.meet_in(m.id) joined,
           coalesce(m.host = auth.uid(), false) mine
    from public.meets m
    where m.ends_at > now() and m.status = 'open'
      and (p_place is null or m.place_id = p_place)
    order by m.starts_at limit 1000) x), '[]'::json);
end $$;
