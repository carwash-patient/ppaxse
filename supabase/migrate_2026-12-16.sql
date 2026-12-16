-- 2026-12-16 (Claude, 대표 요청): 한마디 금지어 필터 — 애플 심사 1.2(이용자 글이 있으면 부적절한 글을 거르는 방법 필요)
-- 욕설·성적인 말, 링크, 휴대폰 번호가 든 한마디·닉네임은 저장하지 않음. 이미 있는 한마디는 건드리지 않음.
-- 같은 목록이 js/ppx.js 의 PPX.badText 에도 있음 (화면에서 미리 알려 주는 용도). 고칠 때 두 곳을 같이 고칠 것.
-- 걸러내기 전에 띄어쓰기·숫자·기호를 지움(씨 1 발 → 씨발). 그래서 두 낱말에 걸친 오탐을 피하도록 고름:
--   빼 둔 말: 걸레(세차 걸레), 보지(가보지), 꺼져(불이 꺼져), 야동(~야 동네), 미친(미친 가성비), 개새(2개 새로), 카톡(예약 안내)
--   시발점·도시발전, 보존 나중 은 예외 처리. 2026-12-16 기준 운영 한마디 114개 중 걸리는 것 0개 확인.

create or replace function public.ppx_bad_text(t text)
returns boolean
language sql
immutable
set search_path to 'pg_catalog'
as $$
  select coalesce(
    lower(regexp_replace(coalesce(t, ''), '[^가-힣ㄱ-ㅎㅏ-ㅣA-Za-z]', '', 'g'))
      ~ '(시발(?!점|전)|씨발|씨빨|씨팔|시팔|썅|병신|븅신|빙신|좆|좃|(?<!보)존나|지랄|개새끼|개새기|개색기|개색히|개세끼|개쉐|미친놈|미친년|미친새끼|씹새|씹년|씹할|씹창|니애미|느금|엠창|섹스|창녀|닥쳐|염병|엿먹|ㅅㅂ|ㅆㅂ|ㅄ|ㅂㅅ|ㅈㄹ|ㅈ같|fuck|shit|bitch)'
    or coalesce(t, '') ~* '(https?://|www\.|01[016789][ .-]?[0-9]{3,4}[ .-]?[0-9]{4})',
  false);
$$;

create or replace function public.place_comments_word_check()
returns trigger
language plpgsql
security definer   -- 이용자 권한으로는 ppx_bad_text 를 못 부름 (기본 권한 회수됨) → 기존 place_comments_before_insert 처럼 소유자 권한으로
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
begin
  -- 운영자 화면·서버 작업(service_role)은 그대로 둠. 이용자(anon·authenticated)가 쓰는 글만 검사
  if coalesce(auth.jwt() ->> 'role', '') not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;
  if public.ppx_bad_text(new.body) or public.ppx_bad_text(new.nickname) then
    raise exception '욕설·링크·휴대폰 번호가 들어 있어서 남길 수 없어요. 고쳐서 다시 남겨 주세요.';
  end if;
  return new;
end;
$$;

revoke all on function public.place_comments_word_check() from public, anon, authenticated;
revoke all on function public.ppx_bad_text(text) from public, anon, authenticated;
drop trigger if exists place_comments_word_check on public.place_comments;
create trigger place_comments_word_check before insert or update of body, nickname on public.place_comments
for each row execute function public.place_comments_word_check();

-- 확인:
--   select public.ppx_bad_text('씨 1 발'), public.ppx_bad_text('세차 걸레 좋아요');   -- true, false
--   select tgname from pg_trigger where tgname = 'place_comments_word_check';
-- 되돌리기:
--   drop trigger if exists place_comments_word_check on public.place_comments;
