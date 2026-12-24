-- 세차번개 알림 (2026-12-22 Claude) — meets.sql 다음에 실행. 시험 DB(ppaxse-test)에서 먼저.
-- 알림 3가지(대표 결정): ① 대화방 새 글 ② 번개 취소 ③ 모이기 2시간 전. + 방장이 날짜·시간·장소를 바꿨을 때
-- 흐름: 글·취소 → push_outbox 에 받을 사람별로 한 줄 → pg_net 이 Edge Function 'push-send' 를 부름 → 보내고 그 줄은 바로 지움(대화 내용을 남기지 않음)
-- kind: 'web'(안드로이드 앱·크롬) / 'ios'(아이폰 앱, 나중에 APNs 토큰) — 표와 흐름은 같이 씀
create extension if not exists pg_net;

-- 열쇠: 알림 서명 열쇠(vapid)는 Edge Function 이 처음 켜질 때 스스로 만들어 넣음. 화면·저장소에 적지 않음
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  fn_url text not null,
  hook_secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  vapid_public text, vapid_private text
);
create table if not exists public.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('web','ios')),
  token text not null unique check (char_length(token) between 20 and 1000),   -- web: 알림 주소, ios: 기기 토큰
  p256dh text, auth text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs(user_id);
create table if not exists public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  meet_id bigint not null references public.meets(id) on delete cascade,
  type text not null check (type in ('msg','cancel','edit','remind')),
  title text not null, body text not null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz, tries int not null default 0
);
alter table public.meet_members add column if not exists muted boolean not null default false;      -- 이 방 새 글 알림 끄기
alter table public.meet_members add column if not exists reminded_for timestamptz;                  -- 2시간 전 알림을 보낸 약속 시간

alter table public.push_config enable row level security;
alter table public.push_subs   enable row level security;
alter table public.push_outbox enable row level security;
revoke all on public.push_config, public.push_subs, public.push_outbox from public, anon, authenticated;
grant select, update on public.push_config to service_role;
grant select, delete on public.push_subs to service_role;
grant select, update, delete on public.push_outbox to service_role;

-- ── 이용자가 부르는 함수 ──
create or replace function public.push_key() returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$ select vapid_public from public.push_config where id = 1 $$;

create or replace function public.push_save(p_kind text, p_token text, p_p256dh text default null, p_auth text default null) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid := auth.uid();
begin
  perform public.meet_need_member();
  if p_kind = 'web' then
    -- 알림 회사 주소만 받음 (아무 주소나 받으면 서버가 엉뚱한 곳을 부르게 됨)
    if p_token !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]+$'
       or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}=*$' or p_auth !~ '^[A-Za-z0-9_-]{16,40}=*$' or p_p256dh is null or p_auth is null then
      raise exception '이 기기에서는 알림을 켤 수 없어요.';
    end if;
  elsif p_kind = 'ios' then
    if p_token !~ '^[0-9a-f]{64,200}$' then raise exception '이 기기에서는 알림을 켤 수 없어요.'; end if;
  else raise exception '이 기기에서는 알림을 켤 수 없어요.'; end if;
  insert into public.push_subs (user_id, kind, token, p256dh, auth) values (v, p_kind, p_token, p_p256dh, p_auth)
  on conflict (token) do update set user_id = v, kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = now();
  delete from public.push_subs where user_id = v and id not in (select id from public.push_subs where user_id = v order by seen_at desc limit 10);
end $$;

-- 로그아웃 뒤에도 부를 수 있게 로그인 확인 없음 (주소를 아는 그 기기만 지울 수 있음)
create or replace function public.push_off(p_token text) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$ delete from public.push_subs where token = p_token $$;

create or replace function public.meet_mute(m bigint, p_on boolean) returns json
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.meet_members set muted = coalesce(p_on, false) where meet_id = m and user_id = auth.uid() and left_at is null and not kicked;
  if not found then raise exception '참여 중인 세차번개가 아니에요.'; end if;
  return json_build_object('ok', true, 'muted', coalesce(p_on, false));
end $$;
create or replace function public.meet_muted(m bigint) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select muted from public.meet_members where meet_id = m and user_id = auth.uid()), false) $$;

revoke all on function public.push_key(), public.push_save(text,text,text,text), public.push_off(text), public.meet_mute(bigint,boolean), public.meet_muted(bigint) from public, anon, authenticated;
grant execute on function public.push_key(), public.push_save(text,text,text,text), public.meet_mute(bigint,boolean), public.meet_muted(bigint) to authenticated;
grant execute on function public.push_off(text) to anon, authenticated;

-- ── 알림 만들기 ──
create or replace function public.push_on_msg() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.meets; s uuid; nk text;
begin
  select * into r from public.meets where id = new.meet_id;
  if new.kind = 'text' then
    select user_id into s from public.meet_members where meet_id = new.meet_id and mno = new.mno;
    nk := public.meet_nick(r.id, s);
    insert into public.push_outbox (user_id, meet_id, type, title, body)
    select mm.user_id, r.id, 'msg', r.title, nk || ': ' || case when new.body = '' then '사진을 보냈어요' else left(regexp_replace(new.body, '\s+', ' ', 'g'), 100) end
      from public.meet_members mm
     where mm.meet_id = r.id and mm.left_at is null and not mm.kicked and not mm.muted and mm.user_id is distinct from s
       and not exists (select 1 from public.user_hides h where h.owner = mm.user_id and h.author = s)
       and exists (select 1 from public.push_subs p where p.user_id = mm.user_id);
  elsif new.kind = 'edit' then      -- 약속이 바뀐 것은 새 글 알림을 꺼 둔 사람에게도
    insert into public.push_outbox (user_id, meet_id, type, title, body)
    select mm.user_id, r.id, 'edit', '번개 약속이 바뀌었어요', left(r.title || E'\n' || regexp_replace(new.body, '^[^\n]*\n', ''), 200)
      from public.meet_members mm
     where mm.meet_id = r.id and mm.left_at is null and not mm.kicked and mm.user_id <> r.host
       and exists (select 1 from public.push_subs p where p.user_id = mm.user_id);
  end if;
  return null;
exception when others then return null;   -- 알림이 잘못돼도 글 보내기는 막지 않음
end $$;
drop trigger if exists push_on_msg on public.meet_messages;
create trigger push_on_msg after insert on public.meet_messages for each row execute function public.push_on_msg();

create or replace function public.push_on_cancel() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into public.push_outbox (user_id, meet_id, type, title, body)
  select mm.user_id, new.id, 'cancel', '번개가 취소됐어요', new.title || E'\n' || public.meet_when(new.starts_at) || ' 모임이 취소됐어요.'
    from public.meet_members mm
   where mm.meet_id = new.id and mm.left_at is null and not mm.kicked and mm.user_id is distinct from auth.uid()
     and exists (select 1 from public.push_subs p where p.user_id = mm.user_id);
  return null;
exception when others then return null;
end $$;
drop trigger if exists push_on_cancel on public.meets;
create trigger push_on_cancel after update of status on public.meets for each row
  when (old.status = 'open' and new.status = 'canceled' and new.starts_at > now()) execute function public.push_on_cancel();

-- 2시간 전 (방장 포함 참여자 모두). 2시간 안쪽에 새로 들어온 사람은 방금 시간을 봤으니 보내지 않음. 시간이 바뀌면 새 시간 기준으로 다시
create or replace function public.push_remind() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  with due as (
    update public.meet_members mm set reminded_for = r.starts_at
      from public.meets r
     where r.id = mm.meet_id and r.status = 'open' and r.starts_at > now() + interval '1 hour' and r.starts_at <= now() + interval '2 hours'
       and mm.left_at is null and not mm.kicked and mm.reminded_for is distinct from r.starts_at
       and mm.joined_at < r.starts_at - interval '2 hours'
    returning mm.user_id, r.id, r.title, r.starts_at, r.place_id, r.spot_name)
  insert into public.push_outbox (user_id, meet_id, type, title, body)
  select d.user_id, d.id, 'remind', '곧 세차번개가 있어요 (' || to_char(d.starts_at at time zone 'Asia/Seoul', 'HH24:MI') || ')',
         d.title || E'\n' || coalesce((select name from public.places where id = d.place_id), d.spot_name, '')
    from due d where exists (select 1 from public.push_subs p where p.user_id = d.user_id);
end $$;

-- ── 보내기: 새 알림이 생기면 바로 Edge Function 을 부름 ──
create or replace function public.push_kick() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.id is null then return; end if;
  perform net.http_post(url := c.fn_url, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.hook_secret), timeout_milliseconds := 10000);
end $$;
create or replace function public.push_on_outbox() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if exists (select 1 from fresh) then perform public.push_kick(); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists push_on_outbox on public.push_outbox;
create trigger push_on_outbox after insert on public.push_outbox referencing new table as fresh for each statement execute function public.push_on_outbox();

-- Edge Function 전용: 보낼 것 집어 가기 (두 번 보내지 않게 잠금)
create or replace function public.push_claim() returns table (id bigint, user_id uuid, meet_id bigint, type text, title text, body text)
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update public.push_outbox o set claimed_at = now(), tries = o.tries + 1
   where o.id in (select x.id from public.push_outbox x where (x.claimed_at is null or x.claimed_at < now() - interval '2 minutes') and x.tries < 3
                  and x.created_at > now() - interval '30 minutes' order by x.id limit 200 for update skip locked)
  returning o.id, o.user_id, o.meet_id, o.type, o.title, o.body $$;

-- 5분마다: 2시간 전 알림 만들기, 못 보낸 것 다시, 30분 지난 것 지우기
create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from public.push_outbox where created_at < now() - interval '30 minutes' or tries >= 3;
  delete from public.push_subs where seen_at < now() - interval '180 days';
  perform public.push_remind();
  if exists (select 1 from public.push_outbox where claimed_at < now() - interval '2 minutes' or (claimed_at is null and created_at < now() - interval '1 minute')) then perform public.push_kick(); end if;
end $$;
revoke all on function public.push_on_msg(), public.push_on_cancel(), public.push_on_outbox(), public.push_remind(), public.push_kick(), public.push_claim(), public.push_tick() from public, anon, authenticated;
grant execute on function public.push_claim() to service_role;

do $$ begin
  perform cron.unschedule('ppx-push-tick') where exists (select 1 from cron.job where jobname = 'ppx-push-tick');
  perform cron.schedule('ppx-push-tick', '*/5 * * * *', 'select public.push_tick()');
end $$;
-- 마지막에 서버마다 따로 (주소가 다름): insert into public.push_config (fn_url) values ('https://<프로젝트>.supabase.co/functions/v1/push-send') on conflict (id) do nothing;
