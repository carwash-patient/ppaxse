-- 2026-12-24 세차 실력 5단계 (이용자 의견, 앱 피드백): 'bucket'(버킷은 필수죠)을 mid와 pro 사이에 추가
-- 기존 회원이 고른 값은 그대로. handle_new_user는 실력 목록에 bucket만 더함(나머지는 운영 DB의 지금 내용과 같음)
-- 되돌리기: rollback_2026-12-24_skill.sql
alter table public.profiles drop constraint if exists profiles_skill_check;
alter table public.profiles add constraint profiles_skill_check check (skill in ('beginner','mid','bucket','pro','maniac'));
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $function$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, nickname, skill, cars, avatar_car, avatar_color, car_model, signup_source, signup_note, signup_ref, agreed_at, marketing_email_at)
  values (
    new.id,
    left(coalesce(nullif(trim(m->>'nickname'), ''), nullif(trim(m->>'name'), ''), nullif(trim(m->>'full_name'), ''),
                  nullif(trim(m->>'user_name'), ''), nullif(trim(m->>'preferred_username'), ''), split_part(new.email, '@', 1)), 20),
    case when m->>'skill' in ('beginner','mid','bucket','pro','maniac') then m->>'skill' end,
    coalesce(array(select x from jsonb_array_elements_text(case when jsonb_typeof(m->'cars') = 'array' then m->'cars' else '[]'::jsonb end) x
                   where x in ('sedan','suv','sports','truck','van','coupe','ev','other') limit 8), '{}'),
    case when m->>'avatar_car' in ('sedan','suv','sports','truck','van','coupe','ev','other') then m->>'avatar_car' end,
    case when lower(m->>'avatar_color') ~ '^#[0-9a-f]{6}$' then lower(m->>'avatar_color') end,
    nullif(left(trim(coalesce(m->>'car_model', '')), 40), ''),
    case when m->>'signup_source' in ('cafe','insta','youtube','search','friend','poster','other') then m->>'signup_source' end,
    case when m->>'signup_source' = 'other' then nullif(left(regexp_replace(trim(coalesce(m->>'signup_note', '')), '[<>]', '', 'g'), 30), '') end,
    case when lower(m->>'ref') ~ '^[a-z0-9_-]{1,30}$' then lower(m->>'ref') end,
    case when (m->>'age14') = 'true' and new.email is not null then now() end,
    case when (m->>'marketing_email') = 'true' and (m->>'age14') = 'true' and new.email is not null then now() end
  )
  on conflict (id) do nothing;
  return new;
end $function$;
