-- 이용 행동 기록 (2026-12-14 Claude, 대표 요청: "무엇을 클릭했는지 다 알아야")
-- 기기(임의 번호)·날짜(한국시간)·화면·행동·대상별로 센 숫자만. 입력한 글자·검색어·개인정보는 받지 않음
-- 행동(ev): click 누름 / view 화면 안 탭·목록 전환 / search 검색(대상=검색칸:결과수 구간) / zero 결과 0건
--           filter 필터 / tel 전화 / out 바깥 사이트로 이동(대상=도메인) / env 기기 종류(한 화면 1번)
create table if not exists public.ppx_act (
  day date not null,
  visitor uuid not null,
  page text not null,
  ev text not null,
  target text not null,
  hits integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, visitor, page, ev, target)
);
alter table public.ppx_act enable row level security;
revoke all on public.ppx_act from anon, authenticated;
create index if not exists ppx_act_day_ev on public.ppx_act (day, ev);

-- 한 번에 여러 개(최대 60개)를 받음: items = [[ev, target, n], ...]
create or replace function public.ppx_act_add(v uuid, pg text, items jsonb)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  it jsonb; e text; t text; n int; k int := 0;
begin
  if v is null or pg is null or items is null or jsonb_typeof(items) <> 'array' then return; end if;
  if pg !~ '^[a-z0-9_:-]{1,60}$' then return; end if;
  -- 1년 지난 기록은 지움 (개인정보처리방침: 1년 보관). 부를 때 가끔(약 1/500)만 실행
  if random() < 0.002 then delete from public.ppx_act where day < d - 366; end if;
  -- 하루 전체 50만 줄, 한 기기 하루 400줄까지 (넘으면 새 줄은 버리고 있던 줄의 숫자만 올림)
  for it in select * from jsonb_array_elements(items) limit 60 loop
    if jsonb_typeof(it) <> 'array' then continue; end if;
    e := it->>0; t := lower(coalesce(it->>1, ''));
    n := case when coalesce(it->>2, '') ~ '^[0-9]{1,3}$' then least(greatest((it->>2)::int, 1), 50) else 1 end;
    if e is null or e not in ('click','view','search','zero','filter','tel','out','env') then continue; end if;
    if t !~ '^[a-z0-9가-힣_:./#=+ -]{1,60}$' then t := 'other'; end if;
    if not exists (select 1 from public.ppx_act a where a.day = d and a.visitor = v and a.page = pg and a.ev = e and a.target = t) then
      if (select count(*) from public.ppx_act a where a.day = d and a.visitor = v) >= 400 then continue; end if;
      if (select count(*) from public.ppx_act a where a.day = d) >= 500000 then return; end if;
    end if;
    insert into public.ppx_act as a (day, visitor, page, ev, target, hits) values (d, v, pg, e, t, n)
    on conflict (day, visitor, page, ev, target) do update
      set hits = least(a.hits + excluded.hits, 1000), last_at = now();
    k := k + 1;
  end loop;
end $$;
revoke all on function public.ppx_act_add(uuid, text, jsonb) from public;
grant execute on function public.ppx_act_add(uuid, text, jsonb) to anon, authenticated;
