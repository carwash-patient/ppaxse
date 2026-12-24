-- 세차번개(커뮤니티) — 2026-12-13 Claude, 대표 결정:
--   바로 참여 / 종료 12시간 뒤 대화·사진 자동 삭제 / 회원만 / 모든 회원이 열 수 있음 / 페이지는 숨겨 둠
--   정원: 2명 이상, 방장이 정함(위 한도 없음 — 장난 방지로 99까지만) / 오늘부터 14일 뒤까지 / 한 사람이 동시에 2개까지
--   방장이 나가면 가장 먼저 들어온 사람이 이어받음, 취소하면 바로 읽기 전용
-- 개인 번호(user id)는 다른 참여자에게 보내지 않음: 메시지에는 '방 안 번호(mno)'만 실림
-- 시험 DB에서 먼저 실행하고 확인 → 운영 DB는 대표 승인 후

-- ── 표 ───────────────────────────────────────────────
create table if not exists public.meets (
  id bigint generated always as identity primary key,
  place_id bigint not null references public.places(id),
  host uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 40),
  body text not null default '' check (char_length(body) <= 300),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  cap int not null check (cap between 2 and 99),
  status text not null default 'open' check (status in ('open','canceled')),
  notice text not null default '' check (char_length(notice) <= 200),
  created_at timestamptz not null default now(),
  purge_at timestamptz not null,   -- 끝난 뒤 12시간 (만들 때 넣음)
  purged_at timestamptz,
  check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);
create index if not exists meets_time_idx on public.meets (ends_at);
create index if not exists meets_place_idx on public.meets (place_id);

create table if not exists public.meet_members (
  meet_id bigint not null references public.meets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  mno int not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  kicked boolean not null default false,
  depart_at timestamptz,
  arrive_at timestamptz,
  primary key (meet_id, user_id),
  unique (meet_id, mno)
);
create index if not exists meet_members_user_idx on public.meet_members (user_id);

create table if not exists public.meet_messages (
  id bigint generated always as identity primary key,
  meet_id bigint not null references public.meets(id) on delete cascade,
  mno int,                       -- null = 안내 메시지(들어옴·나감·도착 등)
  kind text not null default 'text' check (kind in ('text','sys')),
  body text not null default '' check (char_length(body) <= 500),
  photo text,                    -- meet-photos 저장소 안 경로
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists meet_messages_meet_idx on public.meet_messages (meet_id, id);

create table if not exists public.meet_reports (
  id bigint generated always as identity primary key,
  meet_id bigint references public.meets(id) on delete set null,
  message_id bigint,
  target uuid references auth.users(id) on delete set null,
  reporter uuid references auth.users(id) on delete set null,
  reason text not null default '' check (char_length(reason) <= 300),
  snapshot jsonb not null default '{}'::jsonb,   -- 신고 당시 메시지·닉네임·사진 경로 사본 (원본이 지워져도 30일 남김)
  status text not null default 'pending' check (status in ('pending','resolved')),
  created_at timestamptz not null default now(),
  keep_until timestamptz not null default now() + interval '30 days'
);

alter table public.meets enable row level security;
alter table public.meet_members enable row level security;
alter table public.meet_messages enable row level security;
alter table public.meet_reports enable row level security;

-- ── 도우미 ────────────────────────────────────────────
-- 정회원인가(가입 없이 쓰는 익명 이름표 제외, 정지 회원 제외)
create or replace function public.meet_is_member() returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from public.profiles p where p.id = auth.uid() and not coalesce(p.blocked, false));
$$;

-- 지금 이 방의 참여자인가(나가거나 내보내진 사람 제외)
create or replace function public.meet_in(m bigint) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.meet_members mm
                 where mm.meet_id = m and mm.user_id = auth.uid() and mm.left_at is null and not mm.kicked);
$$;

create or replace function public.meet_need_member() returns void
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception '세차번개는 회원만 이용할 수 있어요. 로그인해 주세요.';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and blocked) then
    raise exception '지금은 이용할 수 없어요. 문제가 있다면 운영자에게 알려주세요.';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception '회원 정보를 찾지 못했어요. 다시 로그인해 주세요.';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and ugc_agreed_at is not null) and not public.is_admin() then
    raise exception 'UGC_NEEDED';
  end if;
end $$;

create or replace function public.meet_sys(m bigint, t text) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into public.meet_messages (meet_id, mno, kind, body) values (m, null, 'sys', left(t, 500));
$$;

create or replace function public.meet_nick(u uuid) returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(nullif(btrim(p.nickname), ''), '회원') from public.profiles p where p.id = u;
$$;

-- ── 보기 정책 (쓰기는 모두 아래 함수로만) ─────────────────
-- meets·meet_members는 정책 없음 = 직접 조회 불가 (방장·참여자 user id 보호). 아래 목록·상세 함수만 씀
drop policy if exists "meets: 회원 조회" on public.meets;

drop policy if exists "meet_messages: 참여자 조회" on public.meet_messages;
create policy "meet_messages: 참여자 조회" on public.meet_messages for select
  using ((public.meet_in(meet_id) and not hidden) or public.is_admin());

drop policy if exists "meet_reports: 운영자" on public.meet_reports;
create policy "meet_reports: 운영자" on public.meet_reports for select using (public.is_admin());

-- ── 목록 / 상세 ─────────────────────────────────────────
create or replace function public.meet_list(p_place bigint default null) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.meet_is_member() and not public.is_admin() then raise exception '세차번개는 회원만 볼 수 있어요. 로그인해 주세요.'; end if;
  return coalesce((select json_agg(x order by x.starts_at) from (
    select m.id, m.title, m.body, m.starts_at, m.ends_at, m.cap, m.status,
           m.place_id, pl.name place_name, pl.addr place_addr, pl.region place_region, pl.lat, pl.lng, pl.types place_types,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           public.meet_in(m.id) joined,
           (m.host = auth.uid()) mine,
           (select json_agg(json_build_object('car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color) order by mm.mno)
              from public.meet_members mm join public.profiles p on p.id = mm.user_id
              where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) cars
    from public.meets m join public.places pl on pl.id = m.place_id
    where m.ends_at > now() and m.status = 'open'
      and (p_place is null or m.place_id = p_place)
    order by m.starts_at limit 200) x), '[]'::json);
end $$;

create or replace function public.meet_my() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.meet_is_member() then return '[]'::json; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, pl.name place_name, (m.host = auth.uid()) mine
    from public.meets m join public.places pl on pl.id = m.place_id
    join public.meet_members mm on mm.meet_id = m.id and mm.user_id = auth.uid() and mm.left_at is null and not mm.kicked
    where m.purge_at > now() limit 50) x), '[]'::json);
end $$;

create or replace function public.meet_detail(m bigint) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; me_in boolean; my_mno int;
begin
  if not public.meet_is_member() and not public.is_admin() then raise exception '세차번개는 회원만 볼 수 있어요. 로그인해 주세요.'; end if;
  select * into r from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요. 지난 번개는 12시간 뒤 사라져요.'; end if;
  me_in := public.meet_in(m);
  select mno into my_mno from public.meet_members where meet_id = m and user_id = auth.uid() and left_at is null and not kicked;
  return json_build_object(
    'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
    'status', r.status, 'notice', r.notice, 'purge_at', r.purge_at,
    'ended', r.ends_at <= now(), 'readonly', (r.status <> 'open' or r.ends_at <= now()),
    'joined', me_in, 'my_mno', my_mno, 'mine', r.host = auth.uid(),
    'kicked', exists (select 1 from public.meet_members where meet_id = m and user_id = auth.uid() and kicked),
    'place', (select json_build_object('id', pl.id, 'name', pl.name, 'addr', pl.addr, 'region', pl.region, 'lat', pl.lat, 'lng', pl.lng, 'types', pl.types)
              from public.places pl where pl.id = r.place_id),
    'members', coalesce((select json_agg(json_build_object(
        'mno', mm.mno, 'nick', public.meet_nick(mm.user_id), 'car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color,
        'model', p.car_model, 'host', mm.user_id = r.host, 'me', mm.user_id = auth.uid(),
        'depart', mm.depart_at, 'arrive', mm.arrive_at,
        'hidden', public.ppx_hidden_for_me(mm.user_id, null::bigint)) order by mm.mno)
      from public.meet_members mm join public.profiles p on p.id = mm.user_id
      where mm.meet_id = m and mm.left_at is null and not mm.kicked), '[]'::json),
    'past', case when me_in then coalesce((select json_agg(json_build_object('mno', mm.mno, 'nick', public.meet_nick(mm.user_id)))
      from public.meet_members mm where mm.meet_id = m and (mm.left_at is not null or mm.kicked)), '[]'::json) else '[]'::json end
  );
end $$;

-- ── 만들기 / 참여 / 나가기 / 취소 ──────────────────────────
create or replace function public.meet_create(p_place bigint, p_title text, p_body text, p_start timestamptz, p_end timestamptz, p_cap int) returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); nid bigint; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.meet_need_member();
  perform pg_advisory_xact_lock(hashtextextended('meet:' || v::text, 0));
  if not exists (select 1 from public.places where id = p_place and status = 'approved') then raise exception '세차장을 찾지 못했어요.'; end if;
  p_title := btrim(coalesce(p_title, '')); p_body := btrim(coalesce(p_body, ''));
  if char_length(p_title) < 2 then raise exception '제목을 2글자 이상 적어 주세요.'; end if;
  if char_length(p_title) > 40 then raise exception '제목은 40글자까지예요.'; end if;
  if char_length(p_body) > 300 then raise exception '소개는 300글자까지예요.'; end if;
  if p_cap is null or p_cap < 2 then raise exception '정원은 2명 이상으로 정해 주세요.'; end if;
  if p_cap > 99 then raise exception '정원은 99명까지 정할 수 있어요.'; end if;
  if p_start is null or p_start < now() - interval '5 minutes' then raise exception '시작 시간이 이미 지났어요.'; end if;
  if (p_start at time zone 'Asia/Seoul')::date > today + 14 then raise exception '세차번개는 오늘부터 14일 뒤까지 열 수 있어요.'; end if;
  if p_end is null or p_end <= p_start then raise exception '끝나는 시간은 시작 시간보다 뒤여야 해요.'; end if;
  if p_end > p_start + interval '12 hours' then raise exception '세차번개는 12시간 안으로 잡아 주세요.'; end if;
  if (select count(*) from public.meets where host = v and status = 'open' and ends_at > now()) >= 2 then
    raise exception '세차번개는 한 사람이 동시에 2개까지 열 수 있어요.';
  end if;
  if (select count(*) from public.meets where host = v and created_at > now() - interval '1 day') >= 5 then
    raise exception '오늘은 세차번개를 더 열 수 없어요. 내일 다시 열어 주세요.';
  end if;
  insert into public.meets (place_id, host, title, body, starts_at, ends_at, cap, purge_at)
    values (p_place, v, p_title, p_body, p_start, p_end, p_cap, p_end + interval '12 hours') returning id into nid;
  insert into public.meet_members (meet_id, user_id, mno) values (nid, v, 1);
  perform public.meet_sys(nid, public.meet_nick(v) || '님이 세차번개를 열었어요.');
  return nid;
end $$;

create or replace function public.meet_join(m bigint) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; mm public.meet_members; n int; nm int;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.status <> 'open' then raise exception '취소된 세차번개예요.'; end if;
  if r.ends_at <= now() then raise exception '이미 끝난 세차번개예요.'; end if;
  select * into mm from public.meet_members where meet_id = m and user_id = v;
  if found and mm.kicked then raise exception '방장이 내보낸 세차번개에는 다시 들어갈 수 없어요.'; end if;
  if found and mm.left_at is null then return json_build_object('ok', true, 'already', true); end if;
  select count(*) into n from public.meet_members where meet_id = m and left_at is null and not kicked;
  if n >= r.cap then raise exception '자리가 다 찼어요.'; end if;
  if mm.user_id is not null then
    update public.meet_members set left_at = null, joined_at = now(), depart_at = null, arrive_at = null where meet_id = m and user_id = v;
  else
    select coalesce(max(mno), 0) + 1 into nm from public.meet_members where meet_id = m;
    insert into public.meet_members (meet_id, user_id, mno) values (m, v, nm);
  end if;
  perform public.meet_sys(m, public.meet_nick(v) || '님이 들어왔어요.');
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_leave(m bigint) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; nh uuid;
begin
  select * into r from public.meets where id = m for update;
  if not found or not public.meet_in(m) then raise exception '참여 중인 세차번개가 아니에요.'; end if;
  update public.meet_members set left_at = now() where meet_id = m and user_id = v;
  perform public.meet_sys(m, public.meet_nick(v) || '님이 나갔어요.');
  if r.host = v then
    select user_id into nh from public.meet_members where meet_id = m and left_at is null and not kicked order by joined_at, mno limit 1;
    if nh is null then
      update public.meets set status = 'canceled' where id = m;
      perform public.meet_sys(m, '참여자가 없어 세차번개가 닫혔어요.');
    else
      update public.meets set host = nh where id = m;
      perform public.meet_sys(m, public.meet_nick(nh) || '님이 새 방장이 됐어요.');
    end if;
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_cancel(m bigint) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets;
begin
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.host <> auth.uid() and not public.is_admin() then raise exception '방장만 취소할 수 있어요.'; end if;
  if r.status <> 'open' then return json_build_object('ok', true); end if;
  update public.meets set status = 'canceled' where id = m;
  perform public.meet_sys(m, case when r.host = auth.uid() then '방장이 세차번개를 취소했어요. 이제 글을 쓸 수 없어요.' else '운영자가 세차번개를 닫았어요.' end);
  return json_build_object('ok', true);
end $$;

-- ── 대화 ────────────────────────────────────────────────
create or replace function public.meet_send(m bigint, p_body text, p_photo text default null) returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; my int; nid bigint;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  select mno into my from public.meet_members where meet_id = m and user_id = v and left_at is null and not kicked;
  if my is null then raise exception '참여한 사람만 글을 쓸 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 세차번개라 글을 쓸 수 없어요.'; end if;
  p_body := btrim(coalesce(p_body, ''));
  if p_photo is not null and (p_photo !~ ('^' || m::text || '/' || v::text || '/[A-Za-z0-9_-]{6,40}\.(jpg|jpeg|png|webp)$')) then
    raise exception '사진을 다시 올려 주세요.';
  end if;
  if p_body = '' and p_photo is null then raise exception '보낼 내용을 적어 주세요.'; end if;
  if char_length(p_body) > 500 then raise exception '한 번에 500글자까지 보낼 수 있어요.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('meetmsg:' || v::text, 0));
  if exists (select 1 from public.meet_messages where meet_id = m and mno = my and created_at > now() - interval '1 second') then
    raise exception '조금 천천히 보내 주세요.';
  end if;
  if (select count(*) from public.meet_messages where meet_id = m and mno = my and created_at > now() - interval '1 day') >= 1000 then
    raise exception '오늘은 이 방에 더 보낼 수 없어요.';
  end if;
  insert into public.meet_messages (meet_id, mno, body, photo) values (m, my, p_body, p_photo) returning id into nid;
  return nid;
end $$;

create or replace function public.meet_status(m bigint, what text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets;
begin
  select * into r from public.meets where id = m;
  if not found or not public.meet_in(m) then raise exception '참여한 사람만 누를 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 세차번개예요.'; end if;
  if what = 'depart' then
    update public.meet_members set depart_at = coalesce(depart_at, now()) where meet_id = m and user_id = v;
    perform public.meet_sys(m, public.meet_nick(v) || '님이 출발했어요.');
  elsif what = 'arrive' then
    update public.meet_members set arrive_at = coalesce(arrive_at, now()), depart_at = coalesce(depart_at, now()) where meet_id = m and user_id = v;
    perform public.meet_sys(m, public.meet_nick(v) || '님이 도착했어요.');
  else raise exception '알 수 없는 상태예요.'; end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_set_notice(m bigint, t text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets;
begin
  select * into r from public.meets where id = m;
  if not found or (r.host <> auth.uid() and not public.is_admin()) then raise exception '방장만 공지를 바꿀 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 세차번개예요.'; end if;
  t := btrim(coalesce(t, ''));
  if char_length(t) > 200 then raise exception '공지는 200글자까지예요.'; end if;
  update public.meets set notice = t where id = m;
  perform public.meet_sys(m, case when t = '' then '방장이 공지를 내렸어요.' else '방장이 공지를 바꿨어요.' end);
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_kick(m bigint, p_mno int) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; t uuid;
begin
  select * into r from public.meets where id = m;
  if not found or (r.host <> auth.uid() and not public.is_admin()) then raise exception '방장만 내보낼 수 있어요.'; end if;
  select user_id into t from public.meet_members where meet_id = m and mno = p_mno and left_at is null and not kicked;
  if t is null then raise exception '이미 나간 사람이에요.'; end if;
  if t = r.host then raise exception '방장은 내보낼 수 없어요.'; end if;
  update public.meet_members set kicked = true where meet_id = m and user_id = t;
  perform public.meet_sys(m, public.meet_nick(t) || '님을 방장이 내보냈어요.');
  return json_build_object('ok', true);
end $$;

-- 차단: 이 사람 글을 나에게 안 보이게 (한마디 '숨기기'와 같은 목록을 씀 → 마이페이지에서 되돌릴 수 있음)
create or replace function public.meet_hide(m bigint, p_mno int) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); t uuid;
begin
  if not public.meet_in(m) then raise exception '참여한 사람만 차단할 수 있어요.'; end if;
  select user_id into t from public.meet_members where meet_id = m and mno = p_mno;
  if t is null then raise exception '사람을 찾지 못했어요.'; end if;
  if t = v then raise exception '나는 차단할 수 없어요.'; end if;
  if (select count(*) from public.user_hides where owner = v) >= 300 then raise exception '더 차단할 수 없어요. 차단 목록을 조금 정리해 주세요.'; end if;
  insert into public.user_hides (owner, author, label) values (v, t, left(public.meet_nick(t), 20)) on conflict do nothing;
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_report(m bigint, p_mno int, p_msg bigint, p_reason text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); t uuid; msg public.meet_messages;
begin
  if not public.meet_in(m) then raise exception '참여한 사람만 신고할 수 있어요.'; end if;
  if (select count(*) from public.meet_reports where reporter = v and created_at > now() - interval '1 day') >= 20 then
    raise exception '오늘은 더 신고할 수 없어요. 급한 일은 ppaxse@gmail.com으로 알려주세요.';
  end if;
  if p_msg is not null then
    select * into msg from public.meet_messages where id = p_msg and meet_id = m;
    if not found then raise exception '메시지를 찾지 못했어요.'; end if;
    p_mno := msg.mno;
  end if;
  select user_id into t from public.meet_members where meet_id = m and mno = p_mno;
  if t is null then raise exception '신고할 사람을 찾지 못했어요.'; end if;
  if t = v then raise exception '나는 신고할 수 없어요.'; end if;
  if exists (select 1 from public.meet_reports where reporter = v and meet_id = m and target = t and coalesce(message_id, 0) = coalesce(p_msg, 0)) then
    raise exception '이미 신고하셨어요. 확인 후 조치할게요.';
  end if;
  insert into public.meet_reports (meet_id, message_id, target, reporter, reason, snapshot)
  values (m, p_msg, t, v, left(btrim(coalesce(p_reason, '')), 300), json_build_object(
    'nick', public.meet_nick(t), 'mno', p_mno, 'body', msg.body, 'photo', msg.photo, 'at', msg.created_at,
    'meet_title', (select title from public.meets where id = m),
    'recent', (select json_agg(x order by x.id) from (select id, body, photo, created_at from public.meet_messages
               where meet_id = m and mno = p_mno order by id desc limit 10) x))::jsonb);
  return json_build_object('ok', true);
end $$;

-- ── 운영자 ──────────────────────────────────────────────
create or replace function public.admin_meets() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, m.cap, m.purge_at, m.purged_at, pl.name place_name,
           public.meet_nick(m.host) host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           (select count(*) from public.meet_messages g where g.meet_id = m.id and g.kind = 'text') msgs,
           (select count(*) from public.meet_reports rp where rp.meet_id = m.id and rp.status = 'pending') reports
    from public.meets m join public.places pl on pl.id = m.place_id
    order by m.starts_at desc limit 100) x), '[]'::json);
end $$;

create or replace function public.admin_meet_reports(p_status text) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return coalesce((select json_agg(x order by x.created_at) from (
    select rp.id, rp.meet_id, rp.message_id, rp.target, rp.reason, rp.snapshot, rp.status, rp.created_at, rp.keep_until,
           public.meet_nick(rp.reporter) reporter_nick,
           coalesce((select blocked from public.profiles where id = rp.target), false) target_blocked
    from public.meet_reports rp
    where rp.status = p_status and (p_status = 'pending' or rp.created_at > now() - interval '30 days')
    order by rp.created_at limit 100) x), '[]'::json);
end $$;

create or replace function public.admin_meet_resolve(rid bigint) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요.'; end if;
  update public.meet_reports set status = 'resolved' where id = rid;
end $$;

-- 사진 정리용: 기간이 지난 사진 경로 (운영자 화면이 열릴 때 저장소에서 지움 — SQL로는 파일을 못 지우게 막혀 있음)
create or replace function public.admin_meet_expired_photos() returns table(name text)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return query
    select o.name from storage.objects o
    where o.bucket_id = 'meet-photos'
      and o.created_at < now() - interval '1 hour'
      and not exists (select 1 from public.meets m where m.id::text = (storage.foldername(o.name))[1] and m.purge_at > now())
      and not exists (select 1 from public.meet_reports rp where rp.keep_until > now()
                      and (rp.snapshot ->> 'photo' = o.name or rp.snapshot -> 'recent' @> jsonb_build_array(jsonb_build_object('photo', o.name))))
    order by o.created_at limit 300;
end $$;

-- ── 자동 삭제 (매시 7분): 종료 12시간 지난 방의 대화를 지움 / 30일 지난 신고 사본 지움 ──
create or replace function public.meet_purge() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from public.meet_messages g using public.meets m where g.meet_id = m.id and m.purge_at <= now();
  update public.meets set purged_at = now(), notice = '' where purge_at <= now() and purged_at is null;
  delete from public.meet_reports where keep_until <= now();
  -- 방 기록(제목·시간·참여자)은 운영자 확인용으로 90일 뒤 지움
  delete from public.meets where purge_at <= now() - interval '90 days';
end $$;

do $$ begin
  perform cron.unschedule('ppx-meet-purge') where exists (select 1 from cron.job where jobname = 'ppx-meet-purge');
  perform cron.schedule('ppx-meet-purge', '7 * * * *', 'select public.meet_purge()');
end $$;

-- ── 사진 저장소 (비공개) ─────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meet-photos', 'meet-photos', false, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

create or replace function public.meet_photo_ok(path text) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare m bigint; r public.meets;
begin
  begin m := (storage.foldername(path))[1]::bigint; exception when others then return false; end;
  if (storage.foldername(path))[2] is distinct from auth.uid()::text then return false; end if;
  if not public.meet_is_member() or not public.meet_in(m) then return false; end if;
  select * into r from public.meets where id = m;
  if r.status <> 'open' or r.ends_at <= now() then return false; end if;
  return (select count(*) from storage.objects o where o.bucket_id = 'meet-photos' and o.owner = auth.uid() and o.created_at > now() - interval '1 day') < 30;
end $$;

create or replace function public.meet_photo_view(path text) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare m bigint;
begin
  begin m := (storage.foldername(path))[1]::bigint; exception when others then return false; end;
  return public.meet_in(m) and exists (select 1 from public.meets where id = m and purge_at > now());
end $$;

drop policy if exists "meet-photos: 올리기" on storage.objects;
create policy "meet-photos: 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'meet-photos' and public.meet_photo_ok(name));
drop policy if exists "meet-photos: 보기" on storage.objects;
create policy "meet-photos: 보기" on storage.objects for select to authenticated
  using (bucket_id = 'meet-photos' and (public.meet_photo_view(name) or public.is_admin()));
drop policy if exists "meet-photos: 지우기" on storage.objects;
create policy "meet-photos: 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'meet-photos' and public.is_admin());

-- ── 실시간 (새 메시지만 참여자에게) ─────────────────────────
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'meet_messages') then
    alter publication supabase_realtime add table public.meet_messages;
  end if;
end $$;

-- ── 함수 실행 권한: 익명(로그인 전)은 못 부르게 ──────────────────
do $$ declare f text; begin
  foreach f in array array[
    'meet_list(bigint)','meet_my()','meet_detail(bigint)','meet_create(bigint,text,text,timestamptz,timestamptz,int)',
    'meet_join(bigint)','meet_leave(bigint)','meet_cancel(bigint)','meet_send(bigint,text,text)','meet_status(bigint,text)',
    'meet_set_notice(bigint,text)','meet_kick(bigint,int)','meet_hide(bigint,int)','meet_report(bigint,int,bigint,text)',
    'admin_meets()','admin_meet_reports(text)','admin_meet_resolve(bigint)','admin_meet_expired_photos()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['meet_sys(bigint,text)','meet_purge()','meet_need_member()','meet_nick(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- 보기 정책에서 쓰는 도우미는 로그인한 사람이 부를 수 있어야 함 (이 DB는 새 함수에 기본 실행 권한이 없음)
revoke all on function public.meet_is_member(), public.meet_in(bigint), public.meet_photo_ok(text), public.meet_photo_view(text) from public, anon;
grant execute on function public.meet_is_member(), public.meet_in(bigint), public.meet_photo_ok(text), public.meet_photo_view(text) to authenticated;

-- ══ 2026-12-13 2차 수정 (Claude, 대표 결정) ══════════════════════
--   종료 시간 없음: 약속 시간 12시간 뒤 방·대화·사진 삭제 (ends_at = purge_at = 약속 시간 + 12시간, 자동)
--   1개월 뒤까지 열 수 있음 / 정원 '제한 없음'(cap = null) / 약속 장소: 빡세 세차장 또는 지도에 핀 꽂은 장소
alter table public.meets alter column place_id drop not null;
alter table public.meets alter column cap drop not null;
alter table public.meets add column if not exists spot_name text check (spot_name is null or char_length(spot_name) between 2 and 40);
alter table public.meets add column if not exists spot_addr text check (spot_addr is null or char_length(spot_addr) <= 120);
alter table public.meets add column if not exists spot_lat double precision;
alter table public.meets add column if not exists spot_lng double precision;
alter table public.meets drop constraint if exists meets_where_chk;
alter table public.meets add constraint meets_where_chk
  check (place_id is not null or (spot_name is not null and spot_lat is not null and spot_lng is not null));

-- 장소 정보 한 덩어리 (세차장이면 세차장, 아니면 핀 꽂은 곳)
create or replace function public.meet_where(r public.meets) returns json
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case when r.place_id is not null then
    (select json_build_object('id', pl.id, 'name', pl.name, 'addr', pl.addr, 'region', pl.region, 'lat', pl.lat, 'lng', pl.lng, 'types', pl.types)
       from public.places pl where pl.id = r.place_id)
  else json_build_object('id', null, 'name', r.spot_name, 'addr', r.spot_addr, 'region', null, 'lat', r.spot_lat, 'lng', r.spot_lng, 'types', null) end
$$;
revoke all on function public.meet_where(public.meets) from public, anon, authenticated;

create or replace function public.meet_list(p_place bigint default null) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.meet_is_member() and not public.is_admin() then raise exception '세차번개는 회원만 볼 수 있어요. 로그인해 주세요.'; end if;
  return coalesce((select json_agg(x order by x.starts_at) from (
    select m.id, m.title, m.body, m.starts_at, m.ends_at, m.cap, m.status, m.place_id,
           public.meet_where(m) place, public.meet_nick(m.host) host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           public.meet_in(m.id) joined,
           (m.host = auth.uid()) mine,
           (select json_agg(json_build_object('car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color) order by mm.mno)
              from public.meet_members mm join public.profiles p on p.id = mm.user_id
              where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) cars
    from public.meets m
    where m.ends_at > now() and m.status = 'open'
      and (p_place is null or m.place_id = p_place)
    order by m.starts_at limit 300) x), '[]'::json);
end $$;

create or replace function public.meet_my() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.meet_is_member() then return '[]'::json; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, m.cap, public.meet_where(m) ->> 'name' place_name, (m.host = auth.uid()) mine
    from public.meets m
    join public.meet_members mm on mm.meet_id = m.id and mm.user_id = auth.uid() and mm.left_at is null and not mm.kicked
    where m.purge_at > now() limit 50) x), '[]'::json);
end $$;

create or replace function public.meet_detail(m bigint) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; me_in boolean; my_mno int;
begin
  if not public.meet_is_member() and not public.is_admin() then raise exception '세차번개는 회원만 볼 수 있어요. 로그인해 주세요.'; end if;
  select * into r from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요. 지난 번개는 약속 시간 12시간 뒤 사라져요.'; end if;
  me_in := public.meet_in(m);
  select mno into my_mno from public.meet_members where meet_id = m and user_id = auth.uid() and left_at is null and not kicked;
  return json_build_object(
    'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
    'status', r.status, 'notice', r.notice, 'purge_at', r.purge_at,
    'ended', r.ends_at <= now(), 'readonly', (r.status <> 'open' or r.ends_at <= now()),
    'joined', me_in, 'my_mno', my_mno, 'mine', r.host = auth.uid(), 'host_nick', public.meet_nick(r.host),
    'kicked', exists (select 1 from public.meet_members where meet_id = m and user_id = auth.uid() and kicked),
    'place', public.meet_where(r),
    'members', coalesce((select json_agg(json_build_object(
        'mno', mm.mno, 'nick', public.meet_nick(mm.user_id), 'car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color,
        'model', p.car_model, 'host', mm.user_id = r.host, 'me', mm.user_id = auth.uid(),
        'depart', mm.depart_at,
        'hidden', public.ppx_hidden_for_me(mm.user_id, null::bigint)) order by mm.mno)
      from public.meet_members mm join public.profiles p on p.id = mm.user_id
      where mm.meet_id = m and mm.left_at is null and not mm.kicked), '[]'::json),
    'past', case when me_in then coalesce((select json_agg(json_build_object('mno', mm.mno, 'nick', public.meet_nick(mm.user_id)))
      from public.meet_members mm where mm.meet_id = m and (mm.left_at is not null or mm.kicked)), '[]'::json) else '[]'::json end
  );
end $$;

drop function if exists public.meet_create(bigint, text, text, timestamptz, timestamptz, int);
create or replace function public.meet_create(p_place bigint, p_spot_name text, p_spot_addr text, p_lat double precision, p_lng double precision,
                                              p_title text, p_body text, p_start timestamptz, p_cap int) returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); nid bigint; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.meet_need_member();
  perform pg_advisory_xact_lock(hashtextextended('meet:' || v::text, 0));
  if p_place is not null then
    if not exists (select 1 from public.places where id = p_place and status = 'approved') then raise exception '세차장을 찾지 못했어요.'; end if;
    p_spot_name := null; p_spot_addr := null; p_lat := null; p_lng := null;
  else
    p_spot_name := btrim(coalesce(p_spot_name, '')); p_spot_addr := nullif(left(btrim(coalesce(p_spot_addr, '')), 120), '');
    if char_length(p_spot_name) < 2 then raise exception '약속 장소 이름을 2글자 이상 적어 주세요.'; end if;
    if char_length(p_spot_name) > 40 then raise exception '약속 장소 이름은 40글자까지예요.'; end if;
    if p_lat is null or p_lng is null or p_lat not between 33 and 39 or p_lng not between 124 and 132 then
      raise exception '지도에서 약속 장소를 눌러 정해 주세요.';
    end if;
  end if;
  p_title := btrim(coalesce(p_title, '')); p_body := btrim(coalesce(p_body, ''));
  if char_length(p_title) < 2 then raise exception '제목을 2글자 이상 적어 주세요.'; end if;
  if char_length(p_title) > 40 then raise exception '제목은 40글자까지예요.'; end if;
  if char_length(p_body) > 300 then raise exception '소개는 300글자까지예요.'; end if;
  if p_cap is not null and p_cap < 2 then raise exception '정원은 2명 이상으로 정해 주세요.'; end if;
  if p_cap is not null and p_cap > 99 then raise exception '정원은 99명까지 정할 수 있어요. 더 많으면 제한 없음을 골라 주세요.'; end if;
  if p_start is null or p_start < now() - interval '5 minutes' then raise exception '약속 시간이 이미 지났어요.'; end if;
  if (p_start at time zone 'Asia/Seoul')::date > (today + interval '1 month')::date then raise exception '세차번개는 오늘부터 1개월 뒤까지 열 수 있어요.'; end if;
  if (select count(*) from public.meets where host = v and status = 'open' and ends_at > now()) >= 2 then
    raise exception '세차번개는 한 사람이 동시에 2개까지 열 수 있어요.';
  end if;
  if (select count(*) from public.meets where host = v and created_at > now() - interval '1 day') >= 5 then
    raise exception '오늘은 세차번개를 더 열 수 없어요. 내일 다시 열어 주세요.';
  end if;
  insert into public.meets (place_id, spot_name, spot_addr, spot_lat, spot_lng, host, title, body, starts_at, ends_at, cap, purge_at)
    values (p_place, p_spot_name, p_spot_addr, p_lat, p_lng, v, p_title, p_body, p_start,
            p_start + interval '12 hours', p_cap, p_start + interval '12 hours') returning id into nid;
  insert into public.meet_members (meet_id, user_id, mno) values (nid, v, 1);
  perform public.meet_sys(nid, public.meet_nick(v) || '님이 세차번개를 열었어요.');
  return nid;
end $$;
revoke all on function public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int) from public, anon;
grant execute on function public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int) to authenticated;

create or replace function public.meet_join(m bigint) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; mm public.meet_members; n int; nm int;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.status <> 'open' then raise exception '취소된 세차번개예요.'; end if;
  if r.ends_at <= now() then raise exception '이미 끝난 세차번개예요.'; end if;
  select * into mm from public.meet_members where meet_id = m and user_id = v;
  if found and mm.kicked then raise exception '방장이 내보낸 세차번개에는 다시 들어갈 수 없어요.'; end if;
  if found and mm.left_at is null then return json_build_object('ok', true, 'already', true); end if;
  select count(*) into n from public.meet_members where meet_id = m and left_at is null and not kicked;
  if r.cap is not null and n >= r.cap then raise exception '자리가 다 찼어요.'; end if;
  if mm.user_id is not null then
    update public.meet_members set left_at = null, joined_at = now(), depart_at = null, arrive_at = null where meet_id = m and user_id = v;
  else
    select coalesce(max(mno), 0) + 1 into nm from public.meet_members where meet_id = m;
    insert into public.meet_members (meet_id, user_id, mno) values (m, v, nm);
  end if;
  perform public.meet_sys(m, public.meet_nick(v) || '님이 들어왔어요.');
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_status(m bigint, what text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets;
begin
  select * into r from public.meets where id = m;
  if not found or not public.meet_in(m) then raise exception '참여한 사람만 누를 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 세차번개예요.'; end if;
  if what <> 'depart' then raise exception '알 수 없는 상태예요.'; end if;
  if exists (select 1 from public.meet_members where meet_id = m and user_id = v and depart_at is not null) then return json_build_object('ok', true); end if;
  update public.meet_members set depart_at = now() where meet_id = m and user_id = v;
  perform public.meet_sys(m, public.meet_nick(v) || '님이 출발했어요.');
  return json_build_object('ok', true);
end $$;

create or replace function public.admin_meets() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, m.cap, m.purge_at, m.purged_at,
           coalesce(public.meet_where(m) ->> 'name', '') || case when m.place_id is null then ' (빡세에 없는 장소)' else '' end place_name,
           public.meet_nick(m.host) host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           (select count(*) from public.meet_messages g where g.meet_id = m.id and g.kind = 'text') msgs,
           (select count(*) from public.meet_reports rp where rp.meet_id = m.id and rp.status = 'pending') reports
    from public.meets m
    order by m.starts_at desc limit 100) x), '[]'::json);
end $$;

-- ── 2026-12-14 (Claude): 사진 원본 그대로 — 한 장 15MB까지
update storage.buckets set file_size_limit = 15728640 where id = 'meet-photos';

-- ════ 2026-12-14 (Claude) v3: 방장이 날짜·시간·장소 바꾸기 / 하루 3개 / 사진 하루 100장 ════
alter table public.meet_messages drop constraint if exists meet_messages_kind_check;
alter table public.meet_messages add constraint meet_messages_kind_check check (kind in ('text','sys','edit'));

-- '12/19(토) 23:30'
create or replace function public.meet_when(t timestamptz) returns text
language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select to_char(t at time zone 'Asia/Seoul', 'FMMM/FMDD') || '(' ||
         (array['일','월','화','수','목','금','토'])[extract(dow from t at time zone 'Asia/Seoul')::int + 1] || ') ' ||
         to_char(t at time zone 'Asia/Seoul', 'HH24:MI')
$$;

create or replace function public.meet_update(m bigint, p_place bigint, p_spot_name text, p_spot_addr text,
                                              p_lat double precision, p_lng double precision, p_start timestamptz) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; today date := (now() at time zone 'Asia/Seoul')::date;
        old_place text; new_place text; parts text[] := '{}'; lines text[] := '{}'; last text; msg text;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.host <> v then raise exception '방장만 바꿀 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 번개는 바꿀 수 없어요.'; end if;
  if p_place is not null then
    if not exists (select 1 from public.places where id = p_place and status = 'approved') then raise exception '세차장을 찾지 못했어요.'; end if;
    p_spot_name := null; p_spot_addr := null; p_lat := null; p_lng := null;
  else
    p_spot_name := btrim(coalesce(p_spot_name, '')); p_spot_addr := nullif(left(btrim(coalesce(p_spot_addr, '')), 120), '');
    if char_length(p_spot_name) < 2 then raise exception '약속 장소 이름을 2글자 이상 적어 주세요.'; end if;
    if char_length(p_spot_name) > 40 then raise exception '약속 장소 이름은 40글자까지예요.'; end if;
    if p_lat is null or p_lng is null or p_lat not between 33 and 39 or p_lng not between 124 and 132 then
      raise exception '지도에서 약속 장소를 눌러 정해 주세요.';
    end if;
  end if;
  if p_start is null or p_start < now() - interval '5 minutes' then raise exception '약속 시간이 이미 지났어요. 시간을 다시 골라 주세요.'; end if;
  if (p_start at time zone 'Asia/Seoul')::date > (today + interval '1 month')::date then raise exception '오늘부터 1개월 뒤까지로 정할 수 있어요.'; end if;

  old_place := coalesce((select name from public.places where id = r.place_id), r.spot_name);
  new_place := coalesce((select name from public.places where id = p_place), p_spot_name);
  if (r.starts_at at time zone 'Asia/Seoul')::date <> (p_start at time zone 'Asia/Seoul')::date then parts := parts || '날짜'::text; end if;
  if to_char(r.starts_at at time zone 'Asia/Seoul', 'HH24:MI') <> to_char(p_start at time zone 'Asia/Seoul', 'HH24:MI') then parts := parts || '시간'::text; end if;
  if r.starts_at <> p_start then lines := lines || ('약속 시간: ' || public.meet_when(r.starts_at) || ' → ' || public.meet_when(p_start)); end if;
  if r.place_id is distinct from p_place or r.spot_lat is distinct from p_lat or r.spot_lng is distinct from p_lng or r.spot_name is distinct from p_spot_name then
    parts := parts || '장소'::text; lines := lines || ('약속 장소: ' || old_place || ' → ' || new_place);
  end if;
  if cardinality(parts) = 0 then return json_build_object('ok', true, 'changed', false); end if;

  update public.meets set place_id = p_place, spot_name = p_spot_name, spot_addr = p_spot_addr, spot_lat = p_lat, spot_lng = p_lng,
         starts_at = p_start, ends_at = p_start + interval '12 hours', purge_at = p_start + interval '12 hours'
   where id = m;
  last := parts[cardinality(parts)];
  msg := '방장 ' || public.meet_nick(v) || '님이 ' || array_to_string(parts, '·') || (case when last = '시간' then '을' else '를' end)
         || ' 변경했어요.' || E'\n' || array_to_string(lines, E'\n');
  insert into public.meet_messages (meet_id, mno, kind, body) values (m, null, 'edit', left(msg, 500));
  return json_build_object('ok', true, 'changed', true);
end $$;
revoke all on function public.meet_update(bigint, bigint, text, text, double precision, double precision, timestamptz) from public, anon;
grant execute on function public.meet_update(bigint, bigint, text, text, double precision, double precision, timestamptz) to authenticated;

-- 하루 3개 (한국 날짜 기준)
create or replace function public.meet_create(p_place bigint, p_spot_name text, p_spot_addr text, p_lat double precision, p_lng double precision,
                                              p_title text, p_body text, p_start timestamptz, p_cap int) returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); nid bigint; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.meet_need_member();
  perform pg_advisory_xact_lock(hashtextextended('meet:' || v::text, 0));
  if p_place is not null then
    if not exists (select 1 from public.places where id = p_place and status = 'approved') then raise exception '세차장을 찾지 못했어요.'; end if;
    p_spot_name := null; p_spot_addr := null; p_lat := null; p_lng := null;
  else
    p_spot_name := btrim(coalesce(p_spot_name, '')); p_spot_addr := nullif(left(btrim(coalesce(p_spot_addr, '')), 120), '');
    if char_length(p_spot_name) < 2 then raise exception '약속 장소 이름을 2글자 이상 적어 주세요.'; end if;
    if char_length(p_spot_name) > 40 then raise exception '약속 장소 이름은 40글자까지예요.'; end if;
    if p_lat is null or p_lng is null or p_lat not between 33 and 39 or p_lng not between 124 and 132 then
      raise exception '지도에서 약속 장소를 눌러 정해 주세요.';
    end if;
  end if;
  p_title := btrim(coalesce(p_title, '')); p_body := btrim(coalesce(p_body, ''));
  if char_length(p_title) < 2 then raise exception '제목을 2글자 이상 적어 주세요.'; end if;
  if char_length(p_title) > 40 then raise exception '제목은 40글자까지예요.'; end if;
  if char_length(p_body) > 300 then raise exception '소개는 300글자까지예요.'; end if;
  if p_cap is not null and p_cap < 2 then raise exception '정원은 2명 이상으로 정해 주세요.'; end if;
  if p_cap is not null and p_cap > 99 then raise exception '정원은 99명까지 정할 수 있어요. 더 많으면 제한 없음을 골라 주세요.'; end if;
  if p_start is null or p_start < now() - interval '5 minutes' then raise exception '약속 시간이 이미 지났어요.'; end if;
  if (p_start at time zone 'Asia/Seoul')::date > (today + interval '1 month')::date then raise exception '세차번개는 오늘부터 1개월 뒤까지 열 수 있어요.'; end if;
  if (select count(*) from public.meets where host = v and status = 'open' and ends_at > now()) >= 2 then
    raise exception '세차번개는 한 사람이 동시에 2개까지 열 수 있어요.';
  end if;
  if (select count(*) from public.meets where host = v and (created_at at time zone 'Asia/Seoul')::date = today) >= 3 then
    raise exception '번개는 하루에 3개까지만 열 수 있어요. 내일 다시 열어 주세요.';
  end if;
  insert into public.meets (place_id, spot_name, spot_addr, spot_lat, spot_lng, host, title, body, starts_at, ends_at, cap, purge_at)
    values (p_place, p_spot_name, p_spot_addr, p_lat, p_lng, v, p_title, p_body, p_start,
            p_start + interval '12 hours', p_cap, p_start + interval '12 hours') returning id into nid;
  insert into public.meet_members (meet_id, user_id, mno) values (nid, v, 1);
  perform public.meet_sys(nid, public.meet_nick(v) || '님이 세차번개를 열었어요.');
  return nid;
end $$;
revoke all on function public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int) from public, anon;
grant execute on function public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int) to authenticated;

-- 사진 하루 100장
create or replace function public.meet_photo_ok(path text) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare m bigint; r public.meets;
begin
  begin m := (storage.foldername(path))[1]::bigint; exception when others then return false; end;
  if (storage.foldername(path))[2] is distinct from auth.uid()::text then return false; end if;
  if not public.meet_is_member() or not public.meet_in(m) then return false; end if;
  select * into r from public.meets where id = m;
  if r.status <> 'open' or r.ends_at <= now() then return false; end if;
  return (select count(*) from storage.objects o where o.bucket_id = 'meet-photos' and o.owner = auth.uid() and o.created_at > now() - interval '1 day') < 100;
end $$;

-- ── 2026-12-14 (Claude): 내 번개 — 대화가 지워진 뒤에도 지난 번개 기록(90일)을 목록에 보여 줌
create or replace function public.meet_my() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.meet_is_member() then return '[]'::json; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, m.cap, public.meet_where(m) ->> 'name' place_name, (m.host = auth.uid()) mine
    from public.meets m
    join public.meet_members mm on mm.meet_id = m.id and mm.user_id = auth.uid() and mm.left_at is null and not mm.kicked
    where m.purge_at > now() or m.id in (   -- 끝난 번개는 최근 50개. 취소된 번개는 약속 12시간 뒤 안 보임 (2026-12-24 대표 결정)
      select m2.id from public.meets m2 join public.meet_members m3 on m3.meet_id = m2.id and m3.user_id = auth.uid() and m3.left_at is null and not m3.kicked
      where m2.status = 'open' and m2.purge_at <= now() order by m2.starts_at desc, m2.id desc limit 50)) x), '[]'::json);
end $$;

-- ══ 2026-12-23 (Claude, 대표 결정): 비회원도 목록·모집 내용을 볼 수 있음. 열기·참여·대화는 그대로 회원만 ══
--   비회원에게 안 보내는 것: 닉네임(방장 포함)·차·참여자 목록·공지·대화·사진. 인원 수만 보임. 끝난 번개는 안 보임
create or replace function public.meet_list(p_place bigint default null) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare mem boolean := public.meet_is_member() or coalesce(public.is_admin(), false);
begin
  return coalesce((select json_agg(x order by x.starts_at) from (
    select m.id, m.title, m.body, m.starts_at, m.ends_at, m.cap, m.status, m.place_id,
           public.meet_where(m) place, case when mem then public.meet_nick(m.host) end host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           public.meet_in(m.id) joined,
           coalesce(m.host = auth.uid(), false) mine,
           case when mem then (select json_agg(json_build_object('car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color) order by mm.mno)
              from public.meet_members mm join public.profiles p on p.id = mm.user_id
              where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) end cars
    from public.meets m
    where m.ends_at > now() and m.status = 'open'
      and (p_place is null or m.place_id = p_place)
    order by m.starts_at limit 300) x), '[]'::json);
end $$;

create or replace function public.meet_detail(m bigint) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; me_in boolean; my_mno int;
begin
  select * into r from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요. 지난 번개는 약속 시간 12시간 뒤 사라져요.'; end if;
  if not (public.meet_is_member() or coalesce(public.is_admin(), false)) then
    if r.ends_at <= now() then raise exception '이미 끝난 번개예요.'; end if;
    return json_build_object(
      'guest', true, 'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
      'status', r.status, 'ended', false, 'readonly', r.status <> 'open', 'joined', false, 'mine', false, 'kicked', false,
      'place', public.meet_where(r), 'members', '[]'::json, 'past', '[]'::json,
      'n', (select count(*) from public.meet_members mm where mm.meet_id = m and mm.left_at is null and not mm.kicked));
  end if;
  me_in := public.meet_in(m);
  select mno into my_mno from public.meet_members where meet_id = m and user_id = auth.uid() and left_at is null and not kicked;
  return json_build_object(
    'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
    'status', r.status, 'notice', r.notice, 'purge_at', r.purge_at,
    'ended', r.ends_at <= now(), 'readonly', (r.status <> 'open' or r.ends_at <= now()),
    'joined', me_in, 'my_mno', my_mno, 'mine', r.host = auth.uid(), 'host_nick', public.meet_nick(r.host),
    'kicked', exists (select 1 from public.meet_members where meet_id = m and user_id = auth.uid() and kicked),
    'place', public.meet_where(r),
    'members', coalesce((select json_agg(json_build_object(
        'mno', mm.mno, 'nick', public.meet_nick(mm.user_id), 'car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color,
        'model', p.car_model, 'host', mm.user_id = r.host, 'me', mm.user_id = auth.uid(),
        'depart', mm.depart_at,
        'hidden', public.ppx_hidden_for_me(mm.user_id, null::bigint)) order by mm.mno)
      from public.meet_members mm join public.profiles p on p.id = mm.user_id
      where mm.meet_id = m and mm.left_at is null and not mm.kicked), '[]'::json),
    'past', case when me_in then coalesce((select json_agg(json_build_object('mno', mm.mno, 'nick', public.meet_nick(mm.user_id)))
      from public.meet_members mm where mm.meet_id = m and (mm.left_at is not null or mm.kicked)), '[]'::json) else '[]'::json end
  );
end $$;
grant execute on function public.meet_list(bigint), public.meet_detail(bigint) to anon;

-- ══ 2026-12-23 번개별 닉네임 (대표 승인) ══
-- 번개를 열거나 참여할 때 그 번개에서만 쓸 닉네임을 정함. 내 정보의 닉네임은 그대로.
-- 같은 방에서 같은 닉네임은 못 씀(나간 사람 것도), 바꾸면 대화방에 남음, 신고·차단은 계정(user_id) 기준 그대로.
alter table public.meet_members add column if not exists nick text;
alter table public.meet_members add column if not exists nick_n int not null default 0;   -- 이 번개에서 닉네임을 바꾼 횟수

create or replace function public.meet_nick(m bigint, u uuid) returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select mm.nick from public.meet_members mm where mm.meet_id = m and mm.user_id = u), public.meet_nick(u));
$$;

-- 닉네임 다듬고 검사. 안 적으면 내 정보의 닉네임
create or replace function public.meet_nick_check(m bigint, v uuid, p_nick text) returns text
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare t text; k text;
begin
  t := coalesce(p_nick, public.meet_nick(v), '');
  t := regexp_replace(t, '[\u0001-\u001F\u007F-\u009F\u00AD\u115F\u1160\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0]', '', 'g');
  t := btrim(regexp_replace(t, '\s+', ' ', 'g'));
  if t = '' then raise exception '이 번개에서 쓸 닉네임을 적어 주세요.'; end if;
  if char_length(t) > 20 then raise exception '닉네임은 20글자까지예요.'; end if;
  if public.ppx_bad_text(t) then raise exception '닉네임에 욕설·링크·휴대폰 번호는 쓸 수 없어요.'; end if;
  k := lower(regexp_replace(normalize(t, NFKC), '\s', '', 'g'));
  if not coalesce(public.is_admin(), false) and (k ~ '(운영자|운영팀|관리자|ppaxse)' or k in ('방장', '빡세', '빡세팀', '나', '나간사람')) then
    raise exception '운영자나 방장으로 헷갈릴 수 있는 닉네임은 쓸 수 없어요.';
  end if;
  if k <> '회원' and m is not null and exists (select 1 from public.meet_members mm where mm.meet_id = m and mm.user_id <> v
      and lower(regexp_replace(normalize(public.meet_nick(m, mm.user_id), NFKC), '\s', '', 'g')) = k) then
    raise exception '이 번개에 같은 닉네임을 쓰는 사람이 있어요. 다른 닉네임을 적어 주세요.';
  end if;
  return t;
end $$;

drop function if exists public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int);

create or replace function public.meet_create(p_place bigint, p_spot_name text, p_spot_addr text, p_lat double precision, p_lng double precision,
                                              p_title text, p_body text, p_start timestamptz, p_cap int, p_nick text default null) returns bigint
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); nid bigint; nk text; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.meet_need_member();
  perform pg_advisory_xact_lock(hashtextextended('meet:' || v::text, 0));
  if p_place is not null then
    if not exists (select 1 from public.places where id = p_place and status = 'approved') then raise exception '세차장을 찾지 못했어요.'; end if;
    p_spot_name := null; p_spot_addr := null; p_lat := null; p_lng := null;
  else
    p_spot_name := btrim(coalesce(p_spot_name, '')); p_spot_addr := nullif(left(btrim(coalesce(p_spot_addr, '')), 120), '');
    if char_length(p_spot_name) < 2 then raise exception '약속 장소 이름을 2글자 이상 적어 주세요.'; end if;
    if char_length(p_spot_name) > 40 then raise exception '약속 장소 이름은 40글자까지예요.'; end if;
    if p_lat is null or p_lng is null or p_lat not between 33 and 39 or p_lng not between 124 and 132 then
      raise exception '지도에서 약속 장소를 눌러 정해 주세요.';
    end if;
  end if;
  p_title := btrim(coalesce(p_title, '')); p_body := btrim(coalesce(p_body, ''));
  if char_length(p_title) < 2 then raise exception '제목을 2글자 이상 적어 주세요.'; end if;
  if char_length(p_title) > 40 then raise exception '제목은 40글자까지예요.'; end if;
  if char_length(p_body) > 300 then raise exception '소개는 300글자까지예요.'; end if;
  if p_cap is not null and p_cap < 2 then raise exception '정원은 2명 이상으로 정해 주세요.'; end if;
  if p_cap is not null and p_cap > 99 then raise exception '정원은 99명까지 정할 수 있어요. 더 많으면 제한 없음을 골라 주세요.'; end if;
  if p_start is null or p_start < now() - interval '5 minutes' then raise exception '약속 시간이 이미 지났어요.'; end if;
  if (p_start at time zone 'Asia/Seoul')::date > (today + interval '1 month')::date then raise exception '세차번개는 오늘부터 1개월 뒤까지 열 수 있어요.'; end if;
  if (select count(*) from public.meets where host = v and status = 'open' and ends_at > now()) >= 2 then
    raise exception '세차번개는 한 사람이 동시에 2개까지 열 수 있어요.';
  end if;
  if (select count(*) from public.meets where host = v and (created_at at time zone 'Asia/Seoul')::date = today) >= 3 then
    raise exception '번개는 하루에 3개까지만 열 수 있어요. 내일 다시 열어 주세요.';
  end if;
  nk := public.meet_nick_check(null, v, p_nick);
  insert into public.meets (place_id, spot_name, spot_addr, spot_lat, spot_lng, host, title, body, starts_at, ends_at, cap, purge_at)
    values (p_place, p_spot_name, p_spot_addr, p_lat, p_lng, v, p_title, p_body, p_start,
            p_start + interval '12 hours', p_cap, p_start + interval '12 hours') returning id into nid;
  insert into public.meet_members (meet_id, user_id, mno, nick) values (nid, v, 1, nk);
  perform public.meet_sys(nid, nk || '님이 세차번개를 열었어요.');
  return nid;
end $$;

drop function if exists public.meet_join(bigint);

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

create or replace function public.meet_detail(m bigint) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; me_in boolean; my_mno int; gone boolean;   -- gone: 약속 12시간 뒤(대화·번개 닉네임을 지운 뒤)
begin
  select * into r from public.meets where id = m;
  if not found then raise exception '이 세차번개를 찾지 못했어요. 취소된 번개는 약속 시간 12시간 뒤 사라져요.'; end if;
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
  select mno into my_mno from public.meet_members where meet_id = m and user_id = auth.uid() and left_at is null and not kicked;
  return json_build_object(
    'id', r.id, 'title', r.title, 'body', r.body, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'cap', r.cap,
    'status', r.status, 'notice', r.notice, 'purge_at', r.purge_at,
    'ended', r.ends_at <= now(), 'readonly', (r.status <> 'open' or r.ends_at <= now()),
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
      from public.meet_members mm where mm.meet_id = m and (mm.left_at is not null or mm.kicked)), '[]'::json) else '[]'::json end
  );
end $$;

create or replace function public.meet_list(p_place bigint default null) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare mem boolean := public.meet_is_member() or coalesce(public.is_admin(), false);
begin
  return coalesce((select json_agg(x order by x.starts_at) from (
    select m.id, m.title, m.body, m.starts_at, m.ends_at, m.cap, m.status, m.place_id,
           public.meet_where(m) place, case when mem then public.meet_nick(m.id, m.host) end host_nick,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           public.meet_in(m.id) joined,
           coalesce(m.host = auth.uid(), false) mine,
           case when mem then (select json_agg(json_build_object('car', coalesce(p.avatar_car, (p.cars)[1]), 'color', p.avatar_color) order by mm.mno)
              from public.meet_members mm join public.profiles p on p.id = mm.user_id
              where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) end cars
    from public.meets m
    where m.ends_at > now() and m.status = 'open'
      and (p_place is null or m.place_id = p_place)
    order by m.starts_at limit 300) x), '[]'::json);
end $$;

create or replace function public.meet_kick(m bigint, p_mno int) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; t uuid;
begin
  select * into r from public.meets where id = m;
  if not found or (r.host <> auth.uid() and not public.is_admin()) then raise exception '방장만 내보낼 수 있어요.'; end if;
  select user_id into t from public.meet_members where meet_id = m and mno = p_mno and left_at is null and not kicked;
  if t is null then raise exception '이미 나간 사람이에요.'; end if;
  if t = r.host then raise exception '방장은 내보낼 수 없어요.'; end if;
  update public.meet_members set kicked = true where meet_id = m and user_id = t;
  perform public.meet_sys(m, public.meet_nick(m, t) || '님을 방장이 내보냈어요.');
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_hide(m bigint, p_mno int) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); t uuid;
begin
  if not public.meet_in(m) then raise exception '참여한 사람만 차단할 수 있어요.'; end if;
  select user_id into t from public.meet_members where meet_id = m and mno = p_mno;
  if t is null then raise exception '사람을 찾지 못했어요.'; end if;
  if t = v then raise exception '나는 차단할 수 없어요.'; end if;
  if (select count(*) from public.user_hides where owner = v) >= 300 then raise exception '더 차단할 수 없어요. 차단 목록을 조금 정리해 주세요.'; end if;
  insert into public.user_hides (owner, author, label) values (v, t, left(public.meet_nick(m, t), 20)) on conflict do nothing;
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_leave(m bigint) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; nh uuid;
begin
  select * into r from public.meets where id = m for update;
  if not found or not public.meet_in(m) then raise exception '참여 중인 세차번개가 아니에요.'; end if;
  update public.meet_members set left_at = now() where meet_id = m and user_id = v;
  perform public.meet_sys(m, public.meet_nick(m, v) || '님이 나갔어요.');
  if r.host = v then
    select user_id into nh from public.meet_members where meet_id = m and left_at is null and not kicked order by joined_at, mno limit 1;
    if nh is null then
      update public.meets set status = 'canceled' where id = m;
      perform public.meet_sys(m, '참여자가 없어 세차번개가 닫혔어요.');
    else
      update public.meets set host = nh where id = m;
      perform public.meet_sys(m, public.meet_nick(m, nh) || '님이 새 방장이 됐어요.');
    end if;
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_status(m bigint, what text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets;
begin
  select * into r from public.meets where id = m;
  if not found or not public.meet_in(m) then raise exception '참여한 사람만 누를 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 세차번개예요.'; end if;
  if what <> 'depart' then raise exception '알 수 없는 상태예요.'; end if;
  if exists (select 1 from public.meet_members where meet_id = m and user_id = v and depart_at is not null) then return json_build_object('ok', true); end if;
  update public.meet_members set depart_at = now() where meet_id = m and user_id = v;
  perform public.meet_sys(m, public.meet_nick(m, v) || '님이 출발했어요.');
  return json_build_object('ok', true);
end $$;

create or replace function public.meet_update(m bigint, p_place bigint, p_spot_name text, p_spot_addr text,
                                              p_lat double precision, p_lng double precision, p_start timestamptz) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; today date := (now() at time zone 'Asia/Seoul')::date;
        old_place text; new_place text; parts text[] := '{}'; lines text[] := '{}'; last text; msg text;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found then raise exception '이 세차번개를 찾지 못했어요.'; end if;
  if r.host <> v then raise exception '방장만 바꿀 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 번개는 바꿀 수 없어요.'; end if;
  if p_place is not null then
    if not exists (select 1 from public.places where id = p_place and status = 'approved') then raise exception '세차장을 찾지 못했어요.'; end if;
    p_spot_name := null; p_spot_addr := null; p_lat := null; p_lng := null;
  else
    p_spot_name := btrim(coalesce(p_spot_name, '')); p_spot_addr := nullif(left(btrim(coalesce(p_spot_addr, '')), 120), '');
    if char_length(p_spot_name) < 2 then raise exception '약속 장소 이름을 2글자 이상 적어 주세요.'; end if;
    if char_length(p_spot_name) > 40 then raise exception '약속 장소 이름은 40글자까지예요.'; end if;
    if p_lat is null or p_lng is null or p_lat not between 33 and 39 or p_lng not between 124 and 132 then
      raise exception '지도에서 약속 장소를 눌러 정해 주세요.';
    end if;
  end if;
  if p_start is null or p_start < now() - interval '5 minutes' then raise exception '약속 시간이 이미 지났어요. 시간을 다시 골라 주세요.'; end if;
  if (p_start at time zone 'Asia/Seoul')::date > (today + interval '1 month')::date then raise exception '오늘부터 1개월 뒤까지로 정할 수 있어요.'; end if;

  old_place := coalesce((select name from public.places where id = r.place_id), r.spot_name);
  new_place := coalesce((select name from public.places where id = p_place), p_spot_name);
  if (r.starts_at at time zone 'Asia/Seoul')::date <> (p_start at time zone 'Asia/Seoul')::date then parts := parts || '날짜'::text; end if;
  if to_char(r.starts_at at time zone 'Asia/Seoul', 'HH24:MI') <> to_char(p_start at time zone 'Asia/Seoul', 'HH24:MI') then parts := parts || '시간'::text; end if;
  if r.starts_at <> p_start then lines := lines || ('약속 시간: ' || public.meet_when(r.starts_at) || ' → ' || public.meet_when(p_start)); end if;
  if r.place_id is distinct from p_place or r.spot_lat is distinct from p_lat or r.spot_lng is distinct from p_lng or r.spot_name is distinct from p_spot_name then
    parts := parts || '장소'::text; lines := lines || ('약속 장소: ' || old_place || ' → ' || new_place);
  end if;
  if cardinality(parts) = 0 then return json_build_object('ok', true, 'changed', false); end if;

  update public.meets set place_id = p_place, spot_name = p_spot_name, spot_addr = p_spot_addr, spot_lat = p_lat, spot_lng = p_lng,
         starts_at = p_start, ends_at = p_start + interval '12 hours', purge_at = p_start + interval '12 hours'
   where id = m;
  last := parts[cardinality(parts)];
  msg := '방장 ' || public.meet_nick(m, v) || '님이 ' || array_to_string(parts, '·') || (case when last = '시간' then '을' else '를' end)
         || ' 변경했어요.' || E'\n' || array_to_string(lines, E'\n');
  insert into public.meet_messages (meet_id, mno, kind, body) values (m, null, 'edit', left(msg, 500));
  return json_build_object('ok', true, 'changed', true);
end $$;

create or replace function public.meet_report(m bigint, p_mno int, p_msg bigint, p_reason text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); t uuid; msg public.meet_messages;
begin
  if not public.meet_in(m) then   -- 2026-12-24: 참여하지 않은 회원도 모집 글(제목·소개)은 신고할 수 있음 → 방장에게 접수, 대화 내용은 지정 못 함
    if v is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception '로그인하면 신고할 수 있어요.'; end if;
    if p_msg is not null or p_mno is not null then raise exception '참여한 사람만 신고할 수 있어요.'; end if;
    select mm.mno into p_mno from public.meet_members mm join public.meets r on r.id = mm.meet_id and r.host = mm.user_id where mm.meet_id = m;
  end if;
  if (select count(*) from public.meet_reports where reporter = v and created_at > now() - interval '1 day') >= 20 then
    raise exception '오늘은 더 신고할 수 없어요. 급한 일은 ppaxse@gmail.com으로 알려주세요.';
  end if;
  if p_msg is not null then
    select * into msg from public.meet_messages where id = p_msg and meet_id = m;
    if not found then raise exception '메시지를 찾지 못했어요.'; end if;
    p_mno := msg.mno;
  end if;
  select user_id into t from public.meet_members where meet_id = m and mno = p_mno;
  if t is null then raise exception '신고할 사람을 찾지 못했어요.'; end if;
  if t = v then raise exception '나는 신고할 수 없어요.'; end if;
  if exists (select 1 from public.meet_reports where reporter = v and meet_id = m and target = t and coalesce(message_id, 0) = coalesce(p_msg, 0)) then
    raise exception '이미 신고하셨어요. 확인 후 조치할게요.';
  end if;
  insert into public.meet_reports (meet_id, message_id, target, reporter, reason, snapshot)
  values (m, p_msg, t, v, left(btrim(coalesce(p_reason, '')), 300), json_build_object(
    'nick', public.meet_nick(m, t), 'real_nick', public.meet_nick(t), 'mno', p_mno, 'body', msg.body, 'photo', msg.photo, 'at', msg.created_at,
    'meet_title', (select title from public.meets where id = m), 'meet_body', (select body from public.meets where id = m),
    'recent', (select json_agg(x order by x.id) from (select id, body, photo, created_at from public.meet_messages
               where meet_id = m and mno = p_mno order by id desc limit 10) x))::jsonb);
  return json_build_object('ok', true);
end $$;

create or replace function public.admin_meets() returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return coalesce((select json_agg(x order by x.starts_at desc) from (
    select m.id, m.title, m.starts_at, m.ends_at, m.status, m.cap, m.purge_at, m.purged_at,
           coalesce(public.meet_where(m) ->> 'name', '') || case when m.place_id is null then ' (빡세에 없는 장소)' else '' end place_name,
           public.meet_nick(m.id, m.host) host_nick, public.meet_nick(m.host) host_real,
           (select count(*) from public.meet_members mm where mm.meet_id = m.id and mm.left_at is null and not mm.kicked) n,
           (select count(*) from public.meet_messages g where g.meet_id = m.id and g.kind = 'text') msgs,
           (select count(*) from public.meet_reports rp where rp.meet_id = m.id and rp.status = 'pending') reports
    from public.meets m
    order by m.starts_at desc limit 100) x), '[]'::json);
end $$;

create or replace function public.admin_meet_reports(p_status text) returns json
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '운영자만 볼 수 있어요.'; end if;
  return coalesce((select json_agg(x order by x.created_at) from (
    select rp.id, rp.meet_id, rp.message_id, rp.target, rp.reason, rp.snapshot, rp.status, rp.created_at, rp.keep_until,
           coalesce(public.meet_nick(rp.meet_id, rp.reporter), public.meet_nick(rp.reporter)) reporter_nick, public.meet_nick(rp.reporter) reporter_real,
           coalesce((select blocked from public.profiles where id = rp.target), false) target_blocked
    from public.meet_reports rp
    where rp.status = p_status and (p_status = 'pending' or rp.created_at > now() - interval '30 days')
    order by rp.created_at limit 100) x), '[]'::json);
end $$;

create or replace function public.meet_purge() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from public.meet_messages g using public.meets m where g.meet_id = m.id and m.purge_at <= now();
  update public.meet_members mm set nick = null from public.meets m where mm.meet_id = m.id and m.purge_at <= now() and mm.nick is not null;   -- 번개 닉네임도 대화와 함께 지움
  update public.meets set purged_at = now(), notice = '' where purge_at <= now() and purged_at is null;
  delete from public.meet_reports where keep_until <= now();
  -- 방 기록(제목·장소·시간·참여자): 취소된 번개는 대화와 함께 지움. 끝난 번개는 참여한 사람 중 한 명이라도 '최근 50개' 안에 있으면 남김 (2026-12-24 대표 결정)
  -- 신고가 남아 있는 방은 신고 보관(30일)이 끝날 때까지 남김(목록에는 안 보임)
  delete from public.meets d where d.purge_at <= now()
    and not exists (select 1 from public.meet_reports rp where rp.meet_id = d.id)
    and d.id not in (select x.id from (
      select m.id, row_number() over (partition by mm.user_id order by m.starts_at desc, m.id desc) rn
      from public.meet_members mm join public.meets m on m.id = mm.meet_id
      where m.status = 'open' and m.purge_at <= now() and mm.left_at is null and not mm.kicked) x where x.rn <= 50);
end $$;

-- 대화방 안에서 내 닉네임 바꾸기 (번개마다 5번까지)
create or replace function public.meet_set_nick(m bigint, p_nick text) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid(); r public.meets; old text; nk text;
begin
  perform public.meet_need_member();
  select * into r from public.meets where id = m for update;
  if not found or not public.meet_in(m) then raise exception '참여 중인 번개에서만 바꿀 수 있어요.'; end if;
  if r.status <> 'open' or r.ends_at <= now() then raise exception '끝났거나 취소된 번개에서는 바꿀 수 없어요.'; end if;
  old := public.meet_nick(m, v); nk := public.meet_nick_check(m, v, coalesce(p_nick, ''));
  if nk = old then return json_build_object('ok', true, 'changed', false); end if;
  if (select nick_n from public.meet_members where meet_id = m and user_id = v) >= 5 then raise exception '닉네임은 번개마다 5번까지만 바꿀 수 있어요.'; end if;
  update public.meet_members set nick = nk, nick_n = nick_n + 1 where meet_id = m and user_id = v;
  perform public.meet_sys(m, old || '님이 닉네임을 바꿨어요. → ' || nk);
  return json_build_object('ok', true, 'changed', true);
end $$;

revoke all on function public.meet_nick(bigint, uuid), public.meet_nick_check(bigint, uuid, text) from public, anon, authenticated;
revoke all on function public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int, text), public.meet_join(bigint, text), public.meet_set_nick(bigint, text) from public, anon;
grant execute on function public.meet_create(bigint, text, text, double precision, double precision, text, text, timestamptz, int, text), public.meet_join(bigint, text), public.meet_set_nick(bigint, text) to authenticated;

-- 2026-12-24: 번개 제목·소개·장소·공지는 욕설·링크·휴대폰 번호를, 대화는 욕설만 막음 (한마디와 같은 금지어 목록 ppx_bad_text)
create or replace function public.meet_word_check() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if tg_table_name = 'meets' then
    if public.ppx_bad_text(new.title) or public.ppx_bad_text(new.body) or public.ppx_bad_text(new.spot_name) or public.ppx_bad_text(new.notice) then
      raise exception '욕설·링크·휴대폰 번호는 쓸 수 없어요. 고쳐서 다시 해 주세요.';
    end if;
  elsif new.kind = 'text' and public.ppx_bad_text(regexp_replace(new.body, 'https?://\S+|www\.\S+|[0-9]', '', 'gi')) then
    raise exception '욕설은 보낼 수 없어요. 고쳐서 다시 보내 주세요.';
  end if;
  return new;
end $$;
revoke all on function public.meet_word_check() from public, anon, authenticated;
drop trigger if exists meet_word_check on public.meets;
create trigger meet_word_check before insert or update of title, body, spot_name, notice on public.meets for each row execute function public.meet_word_check();
drop trigger if exists meet_word_check on public.meet_messages;
create trigger meet_word_check before insert on public.meet_messages for each row execute function public.meet_word_check();
