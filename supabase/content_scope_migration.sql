-- ================================================================
-- 콘텐츠 관리 — 전자책 / 동영상 강의 구분(scope) 추가
-- 사용법: Supabase Dashboard → SQL Editor → 전체 복사 후 Run
--
-- content_ledger, content_transactions에 scope 컬럼을 추가합니다.
-- 기존에 쌓여있던 행은 전부 scope='ebook'(전자책)으로 분류됩니다
-- (요청하신 "기존 현금흐름표/거래기록을 전자책으로" 그대로 반영).
-- 새로 만드는 "동영상 강의" 쪽은 scope='lecture'로 빈 상태에서 시작합니다.
-- ================================================================

alter table public.content_ledger
  add column if not exists scope text not null default 'ebook';

alter table public.content_ledger
  drop constraint if exists content_ledger_year_month_key;

alter table public.content_ledger
  add constraint content_ledger_scope_year_month_key unique (scope, year, month);

alter table public.content_transactions
  add column if not exists scope text not null default 'ebook';

create index if not exists content_transactions_scope_idx
  on public.content_transactions (scope);
