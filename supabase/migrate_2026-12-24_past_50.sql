-- 지난 번개: 취소된 것은 약속 12시간 뒤 없앰, 끝난 것은 사람마다 최근 50개까지 남김 + 끝난 뒤 다른 사람의 평소 닉네임·차를 안 보임 (2026-12-24 Claude, 대표 결정). meets.sql 과 같은 내용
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
