-- 세차번개: 약속 2시간 뒤 새 참여 마감 + 한 방에 하루 쓸 수 있는 글 300 → 1,000개 (2026-12-24 Claude, 대표 '다 고쳐'). meets.sql 과 같은 내용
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
