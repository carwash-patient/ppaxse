-- 세차번개: 비밀방 · 정원 바꾸기 · 들어오기 전 대화 숨기기 (2026-12-25 대표 요청)
-- 기존 함수를 지우지 않음: 예전 화면(캐시)에서도 공개방은 그대로 쓸 수 있고, 비밀방만 새 함수로 들어옴
-- 순서: meets.sql → meets_area.sql → meets_fast.sql → 이 파일

-- ── 1. 비밀방 ── pin 이 있으면 비밀방. meets 는 직접 조회할 수 없어 비밀번호가 밖으로 안 나감
alter table public.meets add column if not exists pin text;
create table if not exists public.meet_pin_tries (
  user_id uuid not null references auth.users(id) on delete cascade,
  meet_id bigint not null references public.meets(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists meet_pin_tries_idx on public.meet_pin_tries (user_id, at);
alter table public.meet_pin_tries enable row level security;
revoke all on public.meet_pin_tries from anon, authenticated;

-- 비밀방의 장소: 동네까지만
create or replace function public.meet_where_rough(r public.meets) returns json
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select json_build_object('id', null, 'name', null, 'addr', null, 'lat', null, 'lng', null, 'types', null, 'region',
    public.ppx_area(coalesce((select coalesce(nullif(pl.region, ''), pl.addr) from public.places pl where pl.id = r.place_id), r.spot_addr)))
$$;
revoke all on function public.meet_where_rough(public.meets) from public, anon, authenticated;

create or replace function public.meet_pin_check(p text) returns text
language plpgsql immutable set search_path = pg_catalog, public, pg_temp as $$
begin
  if p is null or p !~ '^[0-9]{4}$' then raise exception '비밀번호를 숫자 4자리로 정해 주세요.'; end if;
  if p ~ '^(.)\1{3}$' or p in ('1234', '4321') then raise exception '1234나 0000처럼 쉬운 번호는 쓸 수 없어요.'; end if;
  return p;
end $$;
revoke all on function public.meet_pin_check(text) from public, anon, authenticated;

-- 비밀방 열기: 열기와 잠그기가 한 번에 됨
create or replace function public.meet_create_locked(p_place bigint, p_spot_name text, p_spot_addr text, p_lat double precision, p_lng double precision,
                                              p_title text, p_body text, p_start timestamptz, p_cap int, p_nick text, p_pin text) returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare i bigint; k text := public.meet_pin_check(p_pin);
begin
  i := public.meet_create(p_place, p_spot_name, p_spot_addr, p_lat, p_lng, p_title, p_body, p_start, p_cap, p_nick);
  update public.meets set pin = k where id = i;
  return i;
end $$;

-- 공개방 → 비밀방, 비밀번호 바꾸기 (방장만). 비밀방 → 공개방은 없음
create or replace function public.meet_set_pin(m bigint, p_pin text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; k text := public.meet_pin_check(p_pin);
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found or r.host <> auth.uid() then raise exception '방장만 바꿀 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 번개는 바꿀 수 없어요.'; end if;
  if r.pin = k then return json_build_object('ok', true, 'changed', false); end if;
  update public.meets set pin = k where id = m;
  perform public.meet_sys(m, case when r.pin is null then '비밀방으로 바뀌었어요. 이제 비밀번호를 아는 사람만 들어올 수 있어요.' else '방장이 비밀번호를 바꿨어요.' end);
  return json_build_object('ok', true, 'changed', true);
end $$;

-- 비밀방 들어가기. 틀린 횟수가 남아야 해서 오류 대신 답으로 알려 줌
-- 한 방에서 10분에 5번, 모든 방을 합쳐 하루 20번까지 틀릴 수 있음
create or replace function public.meet_enter(m bigint, p_nick text, p_pin text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); k text; n int;
begin
  perform public.meet_need_member();
  select pin into k from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if k is not null and not public.meet_in(m) then
    perform pg_advisory_xact_lock(hashtextextended('meetpin:' || v::text, 0));
    delete from public.meet_pin_tries where user_id = v and at < now() - interval '1 day';
    if (select count(*) from public.meet_pin_tries where user_id = v) >= 20 then
      return json_build_object('ok', false, 'why', '오늘은 비밀번호를 더 넣을 수 없어요. 내일 다시 해 주세요.');
    end if;
    select count(*) into n from public.meet_pin_tries where user_id = v and meet_id = m and at > now() - interval '10 minutes';
    if n >= 5 then return json_build_object('ok', false, 'why', '비밀번호를 5번 틀렸어요. 10분 뒤에 다시 해 주세요.'); end if;
    if btrim(coalesce(p_pin, '')) <> k then
      insert into public.meet_pin_tries (user_id, meet_id) values (v, m);
      return json_build_object('ok', false, 'why', case when n = 4 then '비밀번호를 5번 틀렸어요. 10분 뒤에 다시 해 주세요.' else '비밀번호가 맞지 않아요. ' || (4 - n) || '번 더 넣을 수 있어요.' end);
    end if;
    perform set_config('ppx.pin_ok', m::text, true);
  end if;
  return public.meet_join(m, p_nick);
end $$;

create or replace function public.meet_join(m bigint, p_nick text default null) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; mm public.meet_members; n int; nm int; nk text; old text;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.status <> 'open' then raise exception '취소된 세차번개예요.'; end if;
  if r.ends_at <= now() then raise exception '이미 끝난 세차번개예요.'; end if;
  select * into mm from public.meet_members where meet_id = m and user_id = v;
  if found and mm.kicked then raise exception '방장이 내보낸 세차번개에는 다시 들어갈 수 없어요.'; end if;
  if found and mm.left_at is null then return json_build_object('ok', true, 'already', true); end if;
  -- 비밀방: 비밀번호를 맞힌 meet_enter 를 거쳐야만 들어옴
  if r.pin is not null and coalesce(current_setting('ppx.pin_ok', true), '') <> m::text then raise exception '비밀방이에요. 화면을 새로 고친 뒤 비밀번호를 넣고 들어와 주세요.'; end if;
  if r.starts_at <= now() - interval '2 hours' then raise exception '약속 시간이 2시간 지나서 새로 참여할 수 없어요.'; end if;
  select count(*) into n from public.meet_members where meet_id = m and left_at is null and not kicked;
  if r.cap is not null and n >= r.cap then raise exception '자리가 다 찼어요.'; end if;
  nk := public.meet_nick_check(m, v, p_nick);
  if mm.user_id is not null then
    old := public.meet_nick(m, v);
    update public.meet_members set nick = nk, left_at = null, joined_at = now(), depart_at = null, arrive_at = null where meet_id = m and user_id = v;
  else
    select coalesce(max(mno), 0) + 1 into nm from public.meet_members where meet_id = m;
    insert into public.meet_members (meet_id, user_id, mno, nick) values (m, v, nm, nk);
  end if;
  perform public.meet_sys(m, nk || '님이 ' || case when old <> nk then '다시 들어왔어요. (전 닉네임: ' || old || ')' else '들어왔어요.' end);
  return json_build_object('ok', true);
end $$;


-- ── 2. 날짜·시간·장소·정원 한 번에 바꾸기 ── p_when = 약속(날짜·시간·장소)도 바뀌었는지. 정원만 바꾸면 안내 한 줄만 남기고 알림은 안 보냄
create or replace function public.meet_edit(m bigint, p_place bigint, p_spot_name text, p_spot_addr text,
                                            p_lat double precision, p_lng double precision, p_start timestamptz, p_cap int, p_when boolean) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; n int; ch boolean := false;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.host <> auth.uid() then raise exception '방장만 바꿀 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 번개는 바꿀 수 없어요.'; end if;
  if r.cap is distinct from p_cap then
    if p_cap is not null and p_cap < 2 then raise exception '정원은 2명 이상으로 정해 주세요.'; end if;
    if p_cap is not null and p_cap > 99 then raise exception '정원은 99명까지 정할 수 있어요. 더 많으면 제한 없음을 골라 주세요.'; end if;
    select count(*) into n from public.meet_members where meet_id = m and left_at is null and not kicked;
    if p_cap is not null and p_cap < n then raise exception '지금 %명이 있어서 %명보다 적게는 줄일 수 없어요.', n, n; end if;
    update public.meets set cap = p_cap where id = m; ch := true;
    perform public.meet_sys(m, '방장이 정원을 ' || case when p_cap is null then '제한 없음으로' else p_cap || '명으로' end || ' 바꿨어요.');
  end if;
  if p_when then ch := (public.meet_update(m, p_place, p_spot_name, p_spot_addr, p_lat, p_lng, p_start) ->> 'changed')::boolean or ch; end if;
  return json_build_object('ok', true, 'changed', ch);
end $$;

-- ── 3. 내가 들어온 뒤의 대화·사진만 ── 나갔다 다시 들어오면 다시 들어온 때부터
create or replace function public.meet_sees(m bigint, t timestamptz) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.meet_members mm
                 where mm.meet_id = m and mm.user_id = auth.uid() and mm.left_at is null and not mm.kicked and mm.joined_at <= t);
$$;
revoke all on function public.meet_sees(bigint, timestamptz) from public, anon;
grant execute on function public.meet_sees(bigint, timestamptz) to authenticated, service_role;
alter policy "meet_messages: 참여자 조회" on public.meet_messages
  using ((public.meet_sees(meet_id, created_at) and not hidden) or public.is_admin());

create or replace function public.meet_photo_view(path text) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare m bigint;
begin
  begin m := (storage.foldername(path))[1]::bigint; exception when others then return false; end;
  return exists (select 1 from public.meets where id = m and purge_at > now()) and public.meet_in(m)
     and ((storage.foldername(path))[2] = auth.uid()::text
          or exists (select 1 from public.meet_messages g where g.meet_id = m and g.photo = path and public.meet_sees(m, g.created_at)));
end $$;

-- ── 4. 비밀방·대화 규칙을 따르게 고친 보기 함수 ──
create or replace function public.meet_detail(m bigint) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare since timestamptz; r public.meets; me_in boolean; my_mno int; gone boolean;   -- gone: 약속 12시간 뒤(대화·번개 닉네임을 지운 뒤)
begin
  select * into r from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요. 취소된 번개는 약속 시간 12시간 뒤 사라져요.'; end if;
  -- 비밀방: 들어오지 않은 사람에게는 제목·시간·동네·인원만
  if r.pin is not null and not public.meet_in(m) and not coalesce(public.is_admin(), false) then
    if r.ends_at <= now() then raise exception '이미 끝난 번개예요.'; end if;
    return json_build_object(
      'guest', not public.meet_is_member(), 'locked', true, 'id', r.id, 'title', r.title, 'body', '', 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
      'status', r.status, 'ended', false, 'readonly', r.status <> 'open', 'joined', false, 'mine', false,
      'kicked', exists (select 1 from public.meet_members where meet_id = m and user_id = auth.uid() and kicked),
      'place', public.meet_where_rough(r), 'members', '[]'::json, 'past', '[]'::json,
      'n', (select count(*) from public.meet_members mm where mm.meet_id = m and mm.left_at is null and not mm.kicked));
  end if;
  if not (public.meet_is_member() or coalesce(public.is_admin(), false)) then
    if r.ends_at <= now() then raise exception '이미 끝난 번개예요.'; end if;
    return json_build_object(
      'guest', true, 'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
      'status', r.status, 'ended', false, 'readonly', r.status <> 'open', 'joined', false, 'mine', false, 'kicked', false,
      'place', public.meet_where(r), 'members', '[]'::json, 'past', '[]'::json,
      'n', (select count(*) from public.meet_members mm where mm.meet_id = m and mm.left_at is null and not mm.kicked));
  end if;
  me_in := public.meet_in(m);
  gone := r.purge_at <= now();
  if gone and not coalesce(public.is_admin(), false) then   -- 끝난 기록은 참여했던 사람만, 취소된 것은 아무도 못 봄
    if r.status <> 'open' then raise exception '이 세차번개를 찾지 못했어요. 취소된 번개는 약속 시간 12시간 뒤 사라져요.'; end if;
    if not me_in then raise exception '이미 끝난 번개예요.'; end if;
  end if;
  select mno, joined_at into my_mno, since from public.meet_members where meet_id = m and user_id = auth.uid() and left_at is null and not kicked;
  return json_build_object(
    'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
    'status', r.status, 'notice', r.notice, 'purge_at', r.purge_at,
    'ended', r.ends_at <= now(), 'readonly', (r.status <> 'open' or r.ends_at <= now()),
    'locked', r.pin is not null, 'pin', case when me_in and not gone then r.pin end,   -- 비밀번호는 들어온 사람에게만(초대용)
    'cut', since is not null and exists (select 1 from public.meet_messages g where g.meet_id = m and g.kind = 'text' and g.created_at < since),   -- 내가 들어오기 전 대화가 있었는지
    'joined', me_in, 'my_mno', my_mno, 'mine', r.host = auth.uid(), 'host_nick', case when gone then '방장' else public.meet_nick(m, r.host) end,
    'kicked', exists (select 1 from public.meet_members where meet_id = m and user_id = auth.uid() and kicked),
    'place', public.meet_where(r),
    'members', coalesce((select json_agg(json_build_object(
        -- 번개 닉네임을 지운 뒤에는 평소 닉네임·차가 드러나지 않게 나만 그대로 보이고, 남은 '방장'·'참여자 2'처럼 보임
        'mno', mm.mno, 'nick', case when not gone or mm.user_id = auth.uid() then public.meet_nick(m, mm.user_id) when mm.user_id = r.host then '방장' else '참여자 ' || mm.mno end,
        'car', case when not gone or mm.user_id = auth.uid() then coalesce(p.avatar_car, (p.cars)[1]) end, 'color', case when not gone or mm.user_id = auth.uid() then p.avatar_color end,
        'model', case when not gone or mm.user_id = auth.uid() then p.car_model end, 'host', mm.user_id = r.host, 'me', mm.user_id = auth.uid(),
        'depart', mm.depart_at,
        'hidden', public.ppx_hidden_for_me(mm.user_id, null::bigint)) order by mm.mno)
      from public.meet_members mm join public.profiles p on p.id = mm.user_id
      where mm.meet_id = m and mm.left_at is null and not mm.kicked), '[]'::json),
    'past', case when me_in and not gone then coalesce((select json_agg(json_build_object('mno', mm.mno, 'nick', public.meet_nick(m, mm.user_id)))
      from public.meet_members mm where mm.meet_id = m and (mm.left_at is not null or mm.kicked) and coalesce(mm.left_at, now()) >= since), '[]'::json) else '[]'::json end
  );
end $$;

create or replace function public.meet_list(p_place bigint default null) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare mem boolean := public.meet_is_member() or coalesce(public.is_admin(), false);
begin
  return coalesce((select json_agg(x order by x.starts_at) from (
    select m.id, m.title, case when see then m.body else '' end body, m.starts_at, m.ends_at, m.cap, m.status, case when see then m.place_id end place_id, m.pin is not null locked,
           case when see then public.meet_where(m) else public.meet_where_rough(m) end place, case when mem and see then public.meet_nick(m.id, m.host) end host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           public.meet_in(m.id) joined,
           coalesce(m.host = auth.uid(), false) mine
    from public.meets m
    cross join lateral (select m.pin is null or public.meet_in(m.id) or coalesce(public.is_admin(), false) as see) s
    where m.ends_at > now() and m.status = 'open'
      and (p_place is null or (m.place_id = p_place and see))
    order by m.starts_at limit 1000) x), '[]'::json);
end $$;

create or replace function public.meet_my() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.meet_is_member() then return '[]'::json; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, m.cap, m.pin is not null locked, public.meet_where(m) ->> 'name' place_name, (m.host = auth.uid()) mine
    from public.meets m
    join public.meet_members mm on mm.meet_id = m.id and mm.user_id = auth.uid() and mm.left_at is null and not mm.kicked
    where m.purge_at > now() or m.id in (   -- 끝난 번개는 최근 50개. 취소된 번개는 약속 12시간 뒤 안 보임 (2026-12-24 대표 결정)
      select m2.id from public.meets m2 join public.meet_members m3 on m3.meet_id = m2.id and m3.user_id = auth.uid() and m3.left_at is null and not m3.kicked
      where m2.status = 'open' and m2.purge_at <= now() order by m2.starts_at desc, m2.id desc limit 50)) x), '[]'::json);
end $$;

create or replace function public.push_area() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; reg text; pn text; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if extract(hour from now() at time zone 'Asia/Seoul') < 6 then return; end if;   -- 밤 12시~아침 6시
  for r in update public.meets set area_told = true where not area_told and created_at < now() - interval '2 minutes' returning * loop
    continue when r.status <> 'open' or r.pin is not null or r.starts_at <= now()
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

do $$ declare f text; begin
  foreach f in array array['meet_create_locked(bigint,text,text,double precision,double precision,text,text,timestamptz,int,text,text)',
      'meet_set_pin(bigint,text)', 'meet_enter(bigint,text,text)', 'meet_edit(bigint,bigint,text,text,double precision,double precision,timestamptz,int,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
end $$;
notify pgrst, 'reload schema';
