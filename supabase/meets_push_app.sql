-- 안드로이드 앱이 직접 받는 알림 (2026-12-24 Claude) — meets_push.sql 다음에 실행. 시험 DB(ppaxse-test)에서 먼저.
-- 왜: 앱이 삼성 인터넷으로 열리면 브라우저 알림(web)을 켤 수 없음 → 앱이 구글 FCM 으로 직접 받음(kind 'android')
-- token = 앱이 만든 기기 번호(무작위, 바뀌지 않음) / addr = 구글이 준 알림 주소(가끔 바뀜 → 앱이 push_app_move 로 알려 줌)
alter table public.push_subs add column if not exists addr text check (char_length(addr) between 8 and 500);
alter table public.push_subs add column if not exists seeing_meet bigint;           -- 지금 이 기기로 보고 있는 방 (새 글 알림 생략용)
alter table public.push_subs add column if not exists seeing_at timestamptz;
alter table public.push_subs drop constraint if exists push_subs_kind_check;
alter table public.push_subs add constraint push_subs_kind_check check (kind in ('web','ios','android'));
grant update (addr) on public.push_subs to service_role;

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
  elsif p_kind = 'android' then   -- p_token = 기기 번호, p_p256dh = 구글 알림 주소, p_auth = 'new' 는 방금 켠 것(주소를 새 값으로)
    if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_:.-]{8,}$' or char_length(p_p256dh) > 500 then
      raise exception '이 기기에서는 알림을 켤 수 없어요.';
    end if;
  else raise exception '이 기기에서는 알림을 켤 수 없어요.'; end if;
  if p_kind = 'android' then
    -- 화면이 기억하는 주소는 옛것일 수 있어, 화면을 열 때(sync)는 앱이 알려 준 주소를 덮어쓰지 않음
    insert into public.push_subs (user_id, kind, token, addr) values (v, 'android', p_token, p_p256dh)
    on conflict (token) do update set user_id = v, kind = 'android', addr = case when p_auth = 'new' then excluded.addr else push_subs.addr end, seen_at = now();
  else
    insert into public.push_subs (user_id, kind, token, p256dh, auth) values (v, p_kind, p_token, p_p256dh, p_auth)
    on conflict (token) do update set user_id = v, kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = now();
  end if;
  delete from public.push_subs where user_id = v and id not in (select id from public.push_subs where user_id = v order by seen_at desc limit 10);
end $$;

-- 앱이 부름(로그인 정보 없음): 이미 켜 둔 기기의 주소만 바꿀 수 있고, 새로 만들지는 못함. 기기 번호를 아는 그 앱만 가능
create or replace function public.push_app_move(p_token text, p_addr text) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' or p_addr is null or p_addr !~ '^[A-Za-z0-9_:.-]{8,}$' or char_length(p_addr) > 500 then return; end if;
  update public.push_subs set addr = p_addr, seen_at = now() where token = p_token and kind = 'android';
end $$;

-- 화면이 부름: 이 기기로 어느 방을 보고 있는지 (null = 안 봄). 45초 지나면 저절로 안 보는 것으로 침
create or replace function public.push_seeing(p_token text, m bigint) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update public.push_subs set seeing_meet = m, seeing_at = now() where token = p_token and kind = 'android' and user_id = auth.uid() $$;
revoke all on function public.push_app_move(text, text), public.push_seeing(text, bigint) from public, anon, authenticated;
grant execute on function public.push_app_move(text, text) to anon, authenticated;
grant execute on function public.push_seeing(text, bigint) to authenticated;
