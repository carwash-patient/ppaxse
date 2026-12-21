-- 2026-12-21 (Claude) 운영자 통계: 가입 방법별 회원 수 (admin_signup_stats)
--  · 회원 = 익명(가입 안 한 기기)이 아닌 계정
--  · 가입 방법 = 처음 가입한 방법(auth.users.raw_app_meta_data.provider): email / kakao / apple
--  · 연결 = 처음 방법 말고 다른 방법도 붙은 계정(예: 이메일 회원이 카카오로 로그인해 자동 연결)
--  · 마무리 안 함 = 카카오·애플로 들어왔지만 가입 마무리(약관 동의) 전 → agreed_at 없음
--  · 읽기만 함, 운영자만 부를 수 있음
create or replace function public.admin_signup_stats(days int default 30)
returns json language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  t date := (now() at time zone 'Asia/Seoul')::date;
  n int := greatest(1, least(coalesce(days, 30), 365));
begin
  if not public.is_admin() then raise exception '운영자만 할 수 있어요'; end if;
  return (
    with m as (
      select u.id,
             coalesce(u.raw_app_meta_data->>'provider', 'email') as method,
             coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) as provs,
             (u.created_at at time zone 'Asia/Seoul')::date as day,
             (p.agreed_at is not null) as finished
      from auth.users u
      left join public.profiles p on p.id = u.id
      where coalesce(u.is_anonymous, false) = false
    )
    select json_build_object(
      'days', n,
      'total', (select count(*) from m),
      'by_method', coalesce((
        select json_agg(x order by x.total desc) from (
          select method,
                 count(*) as total,
                 count(*) filter (where day > t - 7) as last7,
                 count(*) filter (where day > t - n) as lastn,
                 count(*) filter (where not finished) as unfinished
          from m group by method
        ) x), '[]'::json),
      'linked', coalesce((
        select json_agg(y order by y.members desc) from (
          select (select string_agg(e, '+' order by e) from jsonb_array_elements_text(provs) e) as combo,
                 count(*) as members
          from m where jsonb_array_length(provs) > 1
          group by 1
        ) y), '[]'::json)
    )
  );
end $$;
revoke all on function public.admin_signup_stats(int) from public, anon;
grant execute on function public.admin_signup_stats(int) to authenticated;
