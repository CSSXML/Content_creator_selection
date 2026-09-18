-- Counter all2.sql | 2026-09-11 | Manual Supabase SQL Editor execution only.
-- Existing Counter database: preserves rows, adds runtime/c1 columns and relationships.
-- Empty Supabase project: installs the b1 baseline, runtime, then c1 additions.
-- Requires Supabase auth/storage schemas. Does NOT create/reset an Auth/admin account.
-- Back up existing data first. Partial/incompatible schemas fail and roll back.
-- Existing pic/photo buckets must be private. Existing bucket content is never removed.
-- This file is not packaged into a web migration button or executed by build/deploy.
-- Re-running preserves settings and existing decisions. Old missing snapshots remain NULL.
begin;
select pg_advisory_xact_lock(hashtext('counter_all2_manual'));
do $counter_install$
begin
 if to_regclass('auth.users') is null or to_regclass('storage.buckets') is null then
  raise exception 'This script requires Supabase Auth and Storage schemas';
 end if;
 if to_regclass('public.profiles') is null then
  execute $counter_baseline$
-- ============================================================================
-- Counter — all.sql（依 b1.md 規劃版本）
-- ============================================================================
-- 本檔為規劃產物，對應 b1.md 第 3、4、5、6、8 節。
-- 部署前必須：
--   1. 於獨立的 Supabase 專案或已備份的環境先行套用並測試。
--   2. 確認現有 all.sql（舊版）已備份，不得直接覆蓋既有正式環境資料。
--   3. 這是一次性建置腳本；若正式環境已有資料，須改寫成保留資料的 migration，
--      不可直接對已有正式資料庫執行本檔。
--   4. 所有金鑰、Bucket 真實內容不在本檔管理；Storage bucket（pic、photo）
--      須另外於 Supabase 專案設定建立，並設為私有讀取。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. 擴充套件
-- ----------------------------------------------------------------------------
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 0.1 共用輔助函式
-- ----------------------------------------------------------------------------

-- 通用 updated_at 自動更新
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- tag 陣列驗證：最多 max_count 個、每個不超過 max_len 字、不得為空白、去除重複
create or replace function public.validate_tag_array(tags text[], max_count integer, max_len integer)
returns boolean
language plpgsql
immutable
as $$
declare
  t text;
  seen text[] := '{}';
begin
  if tags is null or array_length(tags, 1) is null then
    return true;
  end if;
  if array_length(tags, 1) > max_count then
    return false;
  end if;
  foreach t in array tags loop
    if t is null or length(trim(t)) = 0 or t <> trim(t) then
      return false;
    end if;
    if length(t) > max_len then
      return false;
    end if;
    if t = any(seen) then
      return false;
    end if;
    seen := array_append(seen, t);
  end loop;
  return true;
end;
$$;

-- ============================================================================
-- 1. 會員與管理員帳號（對應 b1.md 第 3 節）
-- ============================================================================

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  is_active boolean not null default true,
  nickname text,
  professional_tags text[] not null default '{}',
  current_avatar_id uuid, -- FK 於 member_avatars 建表後補上
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_tags_valid check (public.validate_tag_array(professional_tags, 20, 30)),
  constraint profiles_id_uniq unique (id, role) -- 供其他表 (owner_id, role) 需要時參照；同時利於快速判斷角色
);

comment on table public.profiles is '會員／管理員基本資料，1:1 對應 auth.users。角色與啟用狀態僅限管理員可變更。';

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 權限函式必須在 profiles 建表後建立，SQL 函式會於建立時驗證資料表。
-- 判斷目前登入者是否為「啟用中的管理員」。
-- 用 SECURITY DEFINER 繞過 profiles 自身的 RLS，避免政策互相遞迴查詢。
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

-- 判斷目前登入者本人是否為啟用中的會員（含 admin）。業務表 RLS 共用。
create or replace function public.is_active_self(p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_owner_id = auth.uid() and exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active = true
  );
$$;

-- 角色與啟用狀態不可由本人自行變更，僅啟用中的管理員可變更他人此二欄位
create or replace function public.enforce_profile_role_immutable()
returns trigger
language plpgsql
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and not public.is_active_admin() then
    raise exception 'only an active admin may change role or is_active';
  end if;
  return new;
end;
$$;

create trigger trg_profiles_role_immutable
  before update on public.profiles
  for each row execute function public.enforce_profile_role_immutable();

-- ----------------------------------------------------------------------------
-- 1.1 大頭照（pic bucket）
-- ----------------------------------------------------------------------------

create table public.member_avatars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  bucket text not null default 'pic' check (bucket = 'pic'),
  storage_path text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 2000000),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  constraint member_avatars_owner_path_uniq unique (owner_id, storage_path)
);

comment on table public.member_avatars is '會員大頭照物件 metadata，物件本體存於 Storage pic bucket，路徑規劃 {owner_id}/{avatar_id}。';

create index idx_member_avatars_owner on public.member_avatars(owner_id);

alter table public.profiles
  add constraint profiles_current_avatar_fk
  foreign key (current_avatar_id) references public.member_avatars(id) on delete set null;

-- ----------------------------------------------------------------------------
-- 1.2 創作者情境與偏好設定
-- ----------------------------------------------------------------------------

create table public.creator_context (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  platform text,
  account_handle text,
  content_type text,
  audience_region text,
  audience_language text,
  account_stage text check (account_stage in ('cold_start', 'growth', 'mature')),
  goals text,
  time_budget text,
  production_cost numeric,
  updated_at timestamptz not null default now()
);

comment on table public.creator_context is '創作者帳號情境資料，account_stage 供評分模型「帳號階段效益」維度顯示權重調整建議使用。';

create trigger trg_creator_context_updated_at
  before update on public.creator_context
  for each row execute function public.set_updated_at();

create table public.creator_preferences (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_category_tags text[] not null default '{}',
  blacklist_category_tags text[] not null default '{}',
  risk_check_items jsonb not null default '[]',
  -- risk_check_items 範例：[{"key":"unlimited_revision","label":"修改次數無上限","enabled":true,"deduction":20}, ...]
  updated_at timestamptz not null default now(),
  constraint creator_preferences_preferred_valid check (public.validate_tag_array(preferred_category_tags, 30, 30)),
  constraint creator_preferences_blacklist_valid check (public.validate_tag_array(blacklist_category_tags, 30, 30))
);

comment on table public.creator_preferences is '會員自訂的品類偏好、雷區清單與風險檢查項目，供評分模型「品牌契合度」「合作條件風險」維度使用。';

create trigger trg_creator_preferences_updated_at
  before update on public.creator_preferences
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 1.3 個人基準價表（規則式比對，非 AI 報價）
-- ----------------------------------------------------------------------------

create table public.base_price_rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  content_format text not null, -- 例：圖文／短影音／含腳本拍攝／含二次授權
  currency text not null,
  min_acceptable numeric not null check (min_acceptable >= 0),
  target_price numeric not null check (target_price >= 0),
  ideal_price numeric not null check (ideal_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint base_price_rules_owner_format_currency_uniq unique (owner_id, content_format, currency),
  constraint base_price_rules_order_chk check (min_acceptable <= target_price and target_price <= ideal_price)
);

comment on table public.base_price_rules is '會員自訂基準價，純規則式比對用，不代表市場行情；供「報價合理性」維度計算。';

create trigger trg_base_price_rules_updated_at
  before update on public.base_price_rules
  for each row execute function public.set_updated_at();

create index idx_base_price_rules_owner on public.base_price_rules(owner_id);

-- ============================================================================
-- 2. 廠商、備註分類（對應 b1.md 第 5 節）
-- ============================================================================

create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  tags text[] not null default '{}', -- 含品類標籤，供契合度／雷區比對
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sponsors_tags_valid check (public.validate_tag_array(tags, 20, 30)),
  constraint sponsors_id_owner_uniq unique (id, owner_id) -- 供子表複合外鍵鎖定同一 owner
);

comment on table public.sponsors is '廠商主檔；tags 供評分模型比對品牌契合度與雷區使用。';

create trigger trg_sponsors_updated_at
  before update on public.sponsors
  for each row execute function public.set_updated_at();

create index idx_sponsors_owner on public.sponsors(owner_id);

create table public.note_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint note_categories_owner_name_uniq unique (owner_id, name),
  constraint note_categories_id_owner_uniq unique (id, owner_id)
);

create index idx_note_categories_owner on public.note_categories(owner_id);

create table public.sponsor_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  sponsor_id uuid not null,
  category_id uuid, -- 未選分類則為 NULL，前端顯示「未分類」
  content text not null,
  created_at timestamptz not null default now(),
  constraint sponsor_notes_sponsor_owner_fk
    foreign key (sponsor_id, owner_id) references public.sponsors(id, owner_id) on delete cascade,
  constraint sponsor_notes_category_owner_fk
    foreign key (category_id, owner_id) references public.note_categories(id, owner_id) on delete restrict
);

comment on table public.sponsor_notes is '廠商層級備註；分類刪除前必須先移除或變更引用（ON DELETE RESTRICT）。';

create index idx_sponsor_notes_owner on public.sponsor_notes(owner_id);
create index idx_sponsor_notes_sponsor on public.sponsor_notes(sponsor_id);

-- ============================================================================
-- 3. 邀約與合作案件（對應 b1.md 第 4、5 節）
-- ============================================================================

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  sponsor_id uuid not null,
  product_name text,
  product_type text,
  category_tags text[] not null default '{}', -- 供品牌契合度比對
  offer_raw_text text,
  platform text,
  content_format text,
  quantity integer check (quantity is null or quantity >= 0),
  delivery_date date,
  publish_date date,
  license_media text[] not null default '{}',
  license_region text,
  license_duration text,
  ad_usage boolean,
  account_boost_permission boolean,
  revision_limit integer check (revision_limit is null or revision_limit >= 0),
  competitor_restriction text,
  cancellation_terms text,
  other_requirements text,
  proposed_amount numeric check (proposed_amount is null or proposed_amount >= 0),
  proposed_currency text,
  final_amount numeric check (final_amount is null or final_amount >= 0),
  final_currency text,
  payment_terms text,
  status text not null default 'negotiating' check (status in ('negotiating', 'collaborated', 'declined')),
  collab_date date,
  decline_reason text,
  stage_value_score integer check (stage_value_score is null or stage_value_score between 0 and 10),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deals_sponsor_owner_fk
    foreign key (sponsor_id, owner_id) references public.sponsors(id, owner_id) on delete restrict,
  constraint deals_id_owner_uniq unique (id, owner_id),
  constraint deals_category_tags_valid check (public.validate_tag_array(category_tags, 20, 30))
);

comment on table public.deals is '品牌邀約／合作案件（case）。stage_value_score 為人工 0–10 評分，供「帳號階段效益」維度使用。';

create trigger trg_deals_updated_at
  before update on public.deals
  for each row execute function public.set_updated_at();

create index idx_deals_owner on public.deals(owner_id);
create index idx_deals_sponsor on public.deals(sponsor_id);
create index idx_deals_status on public.deals(status);

-- 已合作狀態必須填寫合作日期
create or replace function public.enforce_collab_date()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'collaborated' and new.collab_date is null then
    raise exception 'collab_date is required when status is collaborated';
  end if;
  return new;
end;
$$;

create trigger trg_deals_enforce_collab_date
  before insert or update on public.deals
  for each row execute function public.enforce_collab_date();

-- ----------------------------------------------------------------------------
-- 3.1 狀態歷程（系統自動記錄，會員不可直接寫入）
-- ----------------------------------------------------------------------------

create table public.deal_status_history (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null,
  owner_id uuid not null,
  previous_status text,
  new_status text not null,
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now(),
  constraint deal_status_history_deal_owner_fk
    foreign key (deal_id, owner_id) references public.deals(id, owner_id) on delete cascade
);

create index idx_deal_status_history_deal on public.deal_status_history(deal_id);

-- 以 SECURITY DEFINER 觸發器寫入，避免一般會員被要求擁有此表 INSERT 權限
create or replace function public.log_deal_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.deal_status_history(deal_id, owner_id, previous_status, new_status, changed_by)
    values (new.id, new.owner_id, old.status, new.status, auth.uid());
  elsif tg_op = 'INSERT' then
    insert into public.deal_status_history(deal_id, owner_id, previous_status, new_status, changed_by)
    values (new.id, new.owner_id, null, new.status, auth.uid());
  end if;
  return new;
end;
$$;

create trigger trg_deals_status_history
  after insert or update on public.deals
  for each row execute function public.log_deal_status_change();

-- ----------------------------------------------------------------------------
-- 3.2 邀約原文版本
-- ----------------------------------------------------------------------------

create table public.offer_versions (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null,
  owner_id uuid not null,
  version_number integer not null,
  raw_input text,
  confirmed_conditions jsonb not null default '{}',
  source_snippets jsonb not null default '{}',
  created_at timestamptz not null default now(),
  constraint offer_versions_deal_owner_fk
    foreign key (deal_id, owner_id) references public.deals(id, owner_id) on delete cascade,
  constraint offer_versions_deal_version_uniq unique (deal_id, version_number)
);

create index idx_offer_versions_deal on public.offer_versions(deal_id);

-- ----------------------------------------------------------------------------
-- 3.3 決策草稿與最終結果
-- ----------------------------------------------------------------------------

create table public.deal_decisions (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null,
  owner_id uuid not null,
  direction text check (direction in ('accept', 'negotiate', 'decline')),
  reasoning text,
  reply_draft text,
  created_at timestamptz not null default now(),
  constraint deal_decisions_deal_owner_fk
    foreign key (deal_id, owner_id) references public.deals(id, owner_id) on delete cascade
);

create index idx_deal_decisions_deal on public.deal_decisions(deal_id);

create table public.deal_outcomes (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null unique,
  owner_id uuid not null,
  final_conditions jsonb not null default '{}',
  actual_hours numeric check (actual_hours is null or actual_hours >= 0),
  publish_result text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deal_outcomes_deal_owner_fk
    foreign key (deal_id, owner_id) references public.deals(id, owner_id) on delete cascade
);

create trigger trg_deal_outcomes_updated_at
  before update on public.deal_outcomes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3.4 廠商／產品圖片（photo bucket）
-- ----------------------------------------------------------------------------

create table public.deal_photos (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null,
  owner_id uuid not null,
  bucket text not null default 'photo' check (bucket = 'photo'),
  storage_path text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 2000000),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  slot integer not null check (slot between 1 and 4),
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  constraint deal_photos_deal_owner_fk
    foreign key (deal_id, owner_id) references public.deals(id, owner_id) on delete cascade,
  constraint deal_photos_deal_slot_uniq unique (deal_id, slot) -- 天然限制每 case 最多 4 張
);

comment on table public.deal_photos is '每個 case 最多 4 張，slot 1–4 唯一，避免併發上傳超過上限。';

create index idx_deal_photos_deal on public.deal_photos(deal_id);

-- ============================================================================
-- 4. 五維加權評分模型（對應 b1.md 第 6 節）
-- ============================================================================

-- 系統預設權重：單例表，僅一列，僅管理員可更新
create table public.system_score_weights (
  id integer primary key default 1 check (id = 1),
  value_weight numeric not null default 30 check (value_weight >= 0),
  fit_weight numeric not null default 20 check (fit_weight >= 0),
  stage_weight numeric not null default 20 check (stage_weight >= 0),
  risk_weight numeric not null default 15 check (risk_weight >= 0),
  history_weight numeric not null default 15 check (history_weight >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id),
  constraint system_score_weights_sum_positive
    check (value_weight + fit_weight + stage_weight + risk_weight + history_weight > 0)
);

insert into public.system_score_weights (id) values (1);

create trigger trg_system_score_weights_updated_at
  before update on public.system_score_weights
  for each row execute function public.set_updated_at();

-- 個人權重：會員可覆寫系統預設，優先順序見 get_effective_score_weights()
create table public.personal_score_weights (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  value_weight numeric not null check (value_weight >= 0),
  fit_weight numeric not null check (fit_weight >= 0),
  stage_weight numeric not null check (stage_weight >= 0),
  risk_weight numeric not null check (risk_weight >= 0),
  history_weight numeric not null check (history_weight >= 0),
  updated_at timestamptz not null default now(),
  constraint personal_score_weights_sum_positive
    check (value_weight + fit_weight + stage_weight + risk_weight + history_weight > 0)
);

comment on table public.personal_score_weights is '會員自訂五維權重（百分比，非必為 100，後端／函式會正規化計算）。刪除此列即為還原系統預設。';

create trigger trg_personal_score_weights_updated_at
  before update on public.personal_score_weights
  for each row execute function public.set_updated_at();

-- 取得目前生效權重：個人優先，否則系統預設；回傳已正規化為總和 100 的比例
create or replace function public.get_effective_score_weights(p_owner_id uuid)
returns table (
  value_weight numeric,
  fit_weight numeric,
  stage_weight numeric,
  risk_weight numeric,
  history_weight numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with raw as (
    select
      coalesce(psw.value_weight, ssw.value_weight) as value_weight,
      coalesce(psw.fit_weight, ssw.fit_weight) as fit_weight,
      coalesce(psw.stage_weight, ssw.stage_weight) as stage_weight,
      coalesce(psw.risk_weight, ssw.risk_weight) as risk_weight,
      coalesce(psw.history_weight, ssw.history_weight) as history_weight
    from public.system_score_weights ssw
    left join public.personal_score_weights psw on psw.owner_id = p_owner_id
    where ssw.id = 1
  ),
  total as (
    select (value_weight + fit_weight + stage_weight + risk_weight + history_weight) as t from raw
  )
  select
    raw.value_weight / total.t * 100,
    raw.fit_weight / total.t * 100,
    raw.stage_weight / total.t * 100,
    raw.risk_weight / total.t * 100,
    raw.history_weight / total.t * 100
  from raw, total;
$$;

comment on function public.get_effective_score_weights is '回傳正規化為合計 100 的五維權重；個人設定優先於系統預設。實際五維分數計算由後端 Workers 依 b1.md 6.2 規則完成，本函式僅解析生效權重。';

-- ----------------------------------------------------------------------------
-- 4.1 分數快照（由後端 Workers 依規則計算後寫入，非即時 SQL 觸發器運算）
-- ----------------------------------------------------------------------------

create table public.deal_scores (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null unique,
  owner_id uuid not null,
  value_score numeric check (value_score is null or value_score between 0 and 100),
  fit_score numeric check (fit_score is null or fit_score between 0 and 100),
  stage_score numeric check (stage_score is null or stage_score between 0 and 100),
  risk_score numeric check (risk_score is null or risk_score between 0 and 100),
  history_score numeric check (history_score is null or history_score between 0 and 100),
  total_score numeric check (total_score is null or total_score between 0 and 100),
  is_excluded boolean not null default false,
  exclusion_reason text,
  calculation_snapshot jsonb not null default '{}',
  -- calculation_snapshot 保存本次計算使用的權重與各維度依據，供前端顯示拆解與稽核
  calculated_at timestamptz not null default now(),
  constraint deal_scores_deal_owner_fk
    foreign key (deal_id, owner_id) references public.deals(id, owner_id) on delete cascade
);

comment on table public.deal_scores is '單筆 case 的五維拆解分數與總分快照；即時重算覆寫，不保留歷史版本。命中雷區時 is_excluded=true，不進入排序。';

create index idx_deal_scores_owner on public.deal_scores(owner_id);

create table public.sponsor_scores (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null unique,
  owner_id uuid not null,
  avg_total_score numeric check (avg_total_score is null or avg_total_score between 0 and 100),
  collaborated_count integer not null default 0 check (collaborated_count >= 0),
  calculated_at timestamptz not null default now(),
  constraint sponsor_scores_sponsor_owner_fk
    foreign key (sponsor_id, owner_id) references public.sponsors(id, owner_id) on delete cascade
);

comment on table public.sponsor_scores is '單一廠商已合作案件的平均總分快照，供「歷史表現預測」維度查詢比對使用。';

create index idx_sponsor_scores_owner on public.sponsor_scores(owner_id);

-- ============================================================================
-- 5. 登入驗證與郵件（對應 b1.md 第 3.2–3.4 節）——純後端管理，前端不得直接存取
-- ============================================================================

create table public.login_challenges (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null,       -- HMAC 摘要，不存明碼數字
  binding_hash text not null,    -- 綁定資訊摘要（如 session／IP 組合）
  expires_at timestamptz not null,
  consumed boolean not null default false,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.login_challenges is '畫面隨機數字登入挑戰，一次使用、5 分鐘有效；僅後端 service role 存取。';

create index idx_login_challenges_expires on public.login_challenges(expires_at);

create table public.email_jobs (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  job_type text not null check (job_type in ('welcome', 'password_reset')),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  brevo_message_id text,
  next_retry_at timestamptz,
  error_message text,
  related_member_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.email_jobs is 'Brevo 寄信佇列狀態；welcome 與 password_reset 分流，僅後端 service role 存取。';

create trigger trg_email_jobs_updated_at
  before update on public.email_jobs
  for each row execute function public.set_updated_at();

create index idx_email_jobs_status on public.email_jobs(status);

-- ============================================================================
-- 6. Row Level Security
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.member_avatars enable row level security;
alter table public.creator_context enable row level security;
alter table public.creator_preferences enable row level security;
alter table public.base_price_rules enable row level security;
alter table public.sponsors enable row level security;
alter table public.note_categories enable row level security;
alter table public.sponsor_notes enable row level security;
alter table public.deals enable row level security;
alter table public.deal_status_history enable row level security;
alter table public.offer_versions enable row level security;
alter table public.deal_decisions enable row level security;
alter table public.deal_outcomes enable row level security;
alter table public.deal_photos enable row level security;
alter table public.system_score_weights enable row level security;
alter table public.personal_score_weights enable row level security;
alter table public.deal_scores enable row level security;
alter table public.sponsor_scores enable row level security;
alter table public.login_challenges enable row level security;
alter table public.email_jobs enable row level security;

-- login_challenges、email_jobs：不建立任何 authenticated/anon 政策 → 一般使用者一律被拒絕，
-- 僅後端以 service role（天然略過 RLS）存取。

-- ----------------------------------------------------------------------------
-- 6.1 profiles：本人可讀寫自己資料；管理員可讀取所有人基本資料，
--     但不得讀取其他業務表（邀約、評分、偏好等）——那些表的政策完全不含 admin 例外。
-- ----------------------------------------------------------------------------

create policy profiles_select_self_or_admin
  on public.profiles for select
  using (id = auth.uid() or public.is_active_admin());

create policy profiles_update_self_or_admin
  on public.profiles for update
  using (id = auth.uid() or public.is_active_admin())
  with check (id = auth.uid() or public.is_active_admin());
  -- role／is_active 欄位變更另由 trg_profiles_role_immutable 觸發器把關

-- insert／delete 一律由後端以 service role 處理（建立會員、停用流程），不開放 authenticated 角色直接寫入

-- ----------------------------------------------------------------------------
-- 6.2 member_avatars：僅本人存取
-- ----------------------------------------------------------------------------

create policy member_avatars_owner_all
  on public.member_avatars for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6.3 creator_context／creator_preferences／base_price_rules：僅本人存取
-- ----------------------------------------------------------------------------

create policy creator_context_owner_all
  on public.creator_context for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy creator_preferences_owner_all
  on public.creator_preferences for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy base_price_rules_owner_all
  on public.base_price_rules for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6.4 廠商相關表：僅本人存取，管理員無例外
-- ----------------------------------------------------------------------------

create policy sponsors_owner_all
  on public.sponsors for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy note_categories_owner_all
  on public.note_categories for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy sponsor_notes_owner_all
  on public.sponsor_notes for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6.5 邀約／案件相關表：僅本人存取
-- ----------------------------------------------------------------------------

create policy deals_owner_all
  on public.deals for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy deal_status_history_owner_select
  on public.deal_status_history for select
  using (owner_id = auth.uid());
  -- 僅允許 SELECT；寫入一律透過 trg_deals_status_history（SECURITY DEFINER）自動產生

create policy offer_versions_owner_all
  on public.offer_versions for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy deal_decisions_owner_all
  on public.deal_decisions for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy deal_outcomes_owner_all
  on public.deal_outcomes for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy deal_photos_owner_all
  on public.deal_photos for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6.6 評分權重與分數
-- ----------------------------------------------------------------------------

-- 系統預設權重：所有已登入且啟用的會員可讀，僅管理員可寫
create policy system_score_weights_select_all
  on public.system_score_weights for select
  using (exists (select 1 from public.profiles where id = auth.uid() and is_active = true));

create policy system_score_weights_update_admin
  on public.system_score_weights for update
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy personal_score_weights_owner_all
  on public.personal_score_weights for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy deal_scores_owner_select
  on public.deal_scores for select
  using (owner_id = auth.uid());
  -- 寫入由後端 Workers 以 service role 依 b1.md 6.2 規則計算後寫入，不開放 authenticated 直接寫入

create policy sponsor_scores_owner_select
  on public.sponsor_scores for select
  using (owner_id = auth.uid());

-- ============================================================================
-- 7. 報表視圖（security_invoker，避免視圖繞過底層 RLS）
-- ============================================================================

create view public.deal_report_view
with (security_invoker = true)
as
select
  d.id as deal_id,
  d.owner_id,
  d.sponsor_id,
  s.name as sponsor_name,
  d.product_name,
  d.platform,
  d.content_format,
  d.status,
  d.final_amount,
  d.final_currency,
  d.collab_date,
  ds.value_score,
  ds.fit_score,
  ds.stage_score,
  ds.risk_score,
  ds.history_score,
  ds.total_score,
  ds.is_excluded,
  ds.calculated_at
from public.deals d
join public.sponsors s on s.id = d.sponsor_id
left join public.deal_scores ds on ds.deal_id = d.id;

comment on view public.deal_report_view is '報表用視圖，套用 security_invoker，實際權限仍由底層表 RLS 決定，不會讓會員看到非本人資料。';

-- 帳號別名：只有可信任後端可查詢或管理，不提供公開 Email 查詢。
create table if not exists public.login_accounts (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,32}$')
);
alter table public.login_accounts enable row level security;
revoke all on public.login_accounts from anon, authenticated;
grant select, insert, update, delete on public.login_accounts to service_role;

create or replace function public.resolve_login_email(p_identifier text)
returns text
language sql stable security definer
set search_path = ''
as $$
  select u.email::text
  from auth.users u
  join public.profiles p on p.id = u.id
  left join public.login_accounts a on a.owner_id = u.id
  where p.is_active and (
    lower(u.email) = lower(btrim(p_identifier))
    or a.username = lower(btrim(p_identifier))
  )
  limit 1;
$$;
revoke all on function public.resolve_login_email(text) from public, anon, authenticated;
grant execute on function public.resolve_login_email(text) to service_role;

-- ============================================================================
-- 備註：Storage bucket 設定（不在本 SQL 範圍，須於 Supabase 專案另行設定）
-- ============================================================================
-- 1. 建立私有 bucket：pic、photo（Public 設為 false）。
-- 2. Storage 存取政策比照本檔 RLS 精神：物件路徑第一層資料夾須等於 auth.uid()，
--    讀取一律經後端簽發短效 signed URL，不開放前端直接列出或公開讀取整個 bucket。
-- 3. 本檔僅管理 metadata 表（member_avatars、deal_photos），不建立、不修改實際 bucket。

$counter_baseline$;
 end if;
end $counter_install$;

-- Existing runtime additions (repeatable; no business data reset).
-- Apply manually AFTER the existing all.sql. Transactional and repeatable.
-- Preserves business rows. Never run from npm build, Pages or GitHub automation.

alter table public.deals add column if not exists risk_flags text[] not null default '{}';
alter table public.base_price_rules add column if not exists score_bands jsonb;
create table if not exists public.system_score_rules (
  id integer primary key check (id = 1),
  value_bands jsonb not null,
  risk_check_items jsonb not null default '[]'
);
insert into public.system_score_rules values (1,
 '[{"ratio":0,"score":0},{"ratio":0.5,"score":30},{"ratio":0.8,"score":60},{"ratio":1,"score":80},{"ratio":1.2,"score":100}]',
 '[{"key":"unlimited_revision","label":"修改次數無上限","enabled":true,"deduction":20},{"key":"perpetual_license","label":"永久授權","enabled":true,"deduction":25},{"key":"late_payment","label":"付款條件不明","enabled":true,"deduction":15}]') on conflict do nothing;
alter table public.system_score_rules enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='system_score_rules' and policyname='rules_read') then
    create policy rules_read on public.system_score_rules for select to authenticated using (public.is_active_self(auth.uid()));
  end if;
end $$;
grant select on public.system_score_rules to authenticated;
grant all on public.system_score_rules to service_role;

create table if not exists public.login_accounts (
 owner_id uuid primary key references public.profiles(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,32}$')
);
alter table public.login_accounts enable row level security;
revoke all on public.login_accounts from public, anon, authenticated;
grant all on public.login_accounts to service_role;
create or replace function public.resolve_login_email(p_identifier text) returns text
language sql stable security definer set search_path='' as $$
 select u.email::text from auth.users u join public.profiles p on p.id=u.id
 left join public.login_accounts a on a.owner_id=u.id
 where p.is_active and (lower(u.email)=lower(btrim(p_identifier)) or a.username=lower(btrim(p_identifier))) limit 1;
$$;
revoke all on function public.resolve_login_email(text) from public, anon, authenticated;
grant execute on function public.resolve_login_email(text) to service_role;

-- Restrictive policies add active-owner checks to the existing permissive policies.
do $$ declare t text; begin
 foreach t in array array['member_avatars','creator_context','creator_preferences','base_price_rules','sponsors','note_categories','sponsor_notes','deals','deal_status_history','offer_versions','deal_decisions','deal_outcomes','deal_photos','personal_score_weights','deal_scores','sponsor_scores'] loop
   execute format('revoke all on public.%I from anon',t);
   execute format('grant select, insert, update, delete on public.%I to authenticated, service_role',t);
   if not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname='active_owner_guard') then
     execute format('create policy active_owner_guard on public.%I as restrictive for all to authenticated using (public.is_active_self(owner_id)) with check (public.is_active_self(owner_id))', t);
   end if;
 end loop;
end $$;
revoke insert,update,delete on public.member_avatars,public.deal_photos,public.deal_status_history,public.offer_versions,public.deal_scores,public.sponsor_scores from authenticated;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update(nickname,professional_tags) on public.profiles to authenticated;
grant all on public.profiles,public.system_score_weights,public.email_jobs,public.login_challenges to service_role;
grant select on public.system_score_weights to authenticated;
revoke all on public.email_jobs, public.login_challenges from anon, authenticated;
create or replace function public.enforce_profile_role_immutable() returns trigger language plpgsql as $$
begin
 if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
    and current_user not in ('postgres','service_role') then
   raise exception 'Role changes require the trusted administration endpoint';
 end if;
 return new;
end $$;
-- This existing helper must obey RLS, even when called directly by a member.
alter function public.get_effective_score_weights(uuid) security invoker;

create table if not exists public.api_rate_limits (
 key text primary key, window_start timestamptz not null, hits integer not null
);
alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from public, anon, authenticated;
grant all on public.api_rate_limits to service_role;
create or replace function public.take_rate_limit(p_key text,p_limit integer,p_seconds integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer; begin
 insert into public.api_rate_limits(key,window_start,hits) values(p_key,now(),1)
 on conflict(key) do update set
 hits=case when public.api_rate_limits.window_start < now()-make_interval(secs=>p_seconds) then 1 else public.api_rate_limits.hits+1 end,
 window_start=case when public.api_rate_limits.window_start < now()-make_interval(secs=>p_seconds) then now() else public.api_rate_limits.window_start end
 returning hits into n;
 return n <= p_limit;
end $$;
create or replace function public.consume_challenge(p_id uuid,p_binding text,p_hash text) returns boolean
language plpgsql security definer set search_path='' as $$
declare saved text; deadline timestamptz; begin
 update public.login_challenges set consumed=true,consumed_at=now()
 where id=p_id and binding_hash=p_binding and not consumed
 returning code_hash,expires_at into saved,deadline;
 return coalesce(saved=p_hash and deadline>now(),false);
end $$;

-- Atomic reservation: every upload locks its own case before allocating one of four slots.
create or replace function public.reserve_photo(p_owner uuid,p_deal uuid,p_id uuid,p_size integer,p_mime text)
returns public.deal_photos language plpgsql security definer set search_path='' as $$
declare s integer; result public.deal_photos; begin
 perform 1 from public.deals where id=p_deal and owner_id=p_owner for update;
 if not found then raise exception 'Case not found'; end if;
 select v into s from generate_series(1,4) v where not exists(select 1 from public.deal_photos where deal_id=p_deal and slot=v) order by v limit 1;
 if s is null then raise exception 'PHOTO_LIMIT'; end if;
 insert into public.deal_photos(id,deal_id,owner_id,storage_path,byte_size,mime_type,slot)
 values(p_id,p_deal,p_owner,p_owner||'/'||p_deal||'/'||p_id,p_size,p_mime,s) returning * into result;
 return result;
end $$;

create table if not exists public.member_requests (
 id uuid primary key, email text not null unique, username text not null unique,
 nickname text not null, desired_role text not null check(desired_role in ('member','admin')),
 member_id uuid references auth.users(id), created_by uuid references public.profiles(id), created_by_environment text,
 created_at timestamptz not null default now()
);
alter table public.member_requests enable row level security;
alter table public.member_requests alter column created_by drop not null;
alter table public.member_requests add column if not exists created_by_environment text;
revoke all on public.member_requests from public,anon,authenticated;
grant all on public.member_requests to service_role;
create or replace function public.find_auth_user(p_email text) returns uuid
language sql stable security definer set search_path='' as $$ select id from auth.users where lower(email)=lower(p_email) limit 1 $$;
create or replace function public.finish_member(p_request uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r public.member_requests; begin
 select * into strict r from public.member_requests where id=p_request for update;
 if r.member_id is not null and r.member_id<>p_user then raise exception 'Request mismatch'; end if;
 if not exists(select 1 from auth.users where id=p_user and lower(email)=r.email) then raise exception 'Email mismatch'; end if;
 insert into public.profiles(id,nickname,role) values(p_user,r.nickname,r.desired_role) on conflict(id) do nothing;
 insert into public.login_accounts(owner_id,username) values(p_user,r.username) on conflict(owner_id) do nothing;
 if not exists(select 1 from public.login_accounts where owner_id=p_user and username=r.username) then raise exception 'Username mismatch'; end if;
 update public.member_requests set member_id=p_user where id=p_request;
end $$;

-- Preserve an immutable input version whenever the case input changes.
create or replace function public.capture_offer_version() returns trigger
language plpgsql security definer set search_path='' as $$
declare v integer; begin
 if tg_op='INSERT' or (to_jsonb(new)-'updated_at') is distinct from (to_jsonb(old)-'updated_at') then
  select coalesce(max(version_number),0)+1 into v from public.offer_versions where deal_id=new.id;
  insert into public.offer_versions(deal_id,owner_id,version_number,raw_input,confirmed_conditions)
  values(new.id,new.owner_id,v,new.offer_raw_text,to_jsonb(new)-'offer_raw_text');
 end if;
 return new;
end $$;
do $$ begin
 if not exists(select 1 from pg_trigger where tgname='trg_capture_offer_version' and tgrelid='public.deals'::regclass) then
 create trigger trg_capture_offer_version after insert or update on public.deals for each row execute function public.capture_offer_version();
 end if;
end $$;

-- Keep all privileged RPCs server-only (Postgres functions otherwise default to PUBLIC execute).
revoke all on function public.take_rate_limit(text,integer,integer),public.consume_challenge(uuid,text,text),public.reserve_photo(uuid,uuid,uuid,integer,text),public.find_auth_user(text),public.finish_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.take_rate_limit(text,integer,integer),public.consume_challenge(uuid,text,text),public.reserve_photo(uuid,uuid,uuid,integer,text),public.find_auth_user(text),public.finish_member(uuid,uuid) to service_role;

-- Add buckets if missing; do not change or delete any existing bucket/object.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('pic','pic',false,2000000,array['image/jpeg','image/png','image/webp']),
       ('photo','photo',false,2000000,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
do $$ begin
 if exists(select 1 from storage.buckets where id in ('pic','photo') and public) then
  raise exception 'pic/photo must be private. Review existing bucket settings before applying migration.';
 end if;
end $$;
-- Case deletion is explicit and scoped. Photos must be removed first, under the same case lock used by uploads.
create or replace function public.delete_empty_case(p_owner uuid,p_deal uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.deals where id=p_deal and owner_id=p_owner for update;
 if not found then raise exception 'Case not found'; end if;
 if exists(select 1 from public.deal_photos where deal_id=p_deal) then raise exception 'Remove photos first'; end if;
 delete from public.deals where id=p_deal and owner_id=p_owner;
end $$;
revoke delete on public.deals from authenticated;
revoke all on function public.delete_empty_case(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_empty_case(uuid,uuid) to service_role;
-- Image content is available only through the authenticated Workers path and signed URLs.
-- Restrictive policy also protects against old permissive Storage policies.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='counter_server_managed_media') then
  create policy counter_server_managed_media on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id not in ('pic','photo')) with check (bucket_id not in ('pic','photo'));
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profile_self_update_guard') then
  create policy profile_self_update_guard on public.profiles as restrictive for update to authenticated
  using (public.is_active_self(id)) with check (public.is_active_self(id));
 end if;
end $$;

-- Counter c1 additions. Included in all2.sql; manual execution only.
alter table public.creator_context add column if not exists current_audience text;
alter table public.creator_context add column if not exists target_audience text;
alter table public.deals add column if not exists expected_benefit text;
alter table public.deals add column if not exists condition_checks jsonb not null default '{}';
alter table public.deals add column if not exists risk_checks jsonb not null default '{}';
alter table public.deal_decisions add column if not exists offer_version_id uuid;
alter table public.deal_decisions add column if not exists context_snapshot jsonb;
alter table public.deal_decisions add column if not exists rules_snapshot jsonb;
alter table public.deal_decisions add column if not exists request_hash text;
alter table public.deal_outcomes add column if not exists benefit_status text not null default 'unknown';
alter table public.deal_outcomes add column if not exists reflection text;
alter table public.deal_outcomes add column if not exists next_adjustment text;
alter table public.deal_outcomes add column if not exists review_completed boolean not null default false;
alter table public.deal_outcomes add column if not exists performance_metrics jsonb not null default '[]';

create or replace function public.valid_review_checks(value jsonb, allowed text[], allowed_keys text[] default null) returns boolean
language plpgsql immutable set search_path='' as $$
declare k text; v jsonb; begin
 if jsonb_typeof(value)<>'object' or (select count(*) from jsonb_object_keys(value))>40 then return false; end if;
 for k,v in select * from jsonb_each(value) loop
  if k !~ '^[a-z0-9_]{1,60}$' or jsonb_typeof(v)<>'string' or not ((v#>>'{}')=any(allowed)) or (allowed_keys is not null and not(k=any(allowed_keys))) then return false; end if;
 end loop; return true;
end $$;
create or replace function public.valid_review_metrics(value jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare m jsonb; begin
 if jsonb_typeof(value)<>'array' or jsonb_array_length(value)>20 then return false; end if;
 for m in select * from jsonb_array_elements(value) loop
  if jsonb_typeof(m)<>'object' or coalesce(length(btrim(m->>'name')),0) not between 1 and 100 or coalesce(length(btrim(m->>'source')),0) not between 1 and 500
   or coalesce(m->>'scope','') not in ('post','account') or jsonb_typeof(m->'value') is distinct from 'number'
   or (m->>'value')::numeric<0 or (m->>'value')::numeric>1e15 or length(coalesce(m->>'unit',''))>30
   or coalesce(m->>'period_start','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(m->>'period_end','') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  if (m->>'period_start')::date > (m->>'period_end')::date then return false; end if;
 end loop; return true;
exception when others then return false;
end $$;
create unique index if not exists offer_versions_id_owner_review on public.offer_versions(id,owner_id);
create unique index if not exists decisions_id_owner_review on public.deal_decisions(id,owner_id);
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.deals'::regclass and conname='review_condition_checks') then
  alter table public.deals add constraint review_condition_checks check(public.valid_review_checks(condition_checks,array['unknown','confirmed'],array['deliverables','payment','rights']));
  alter table public.deals add constraint review_risk_checks check(public.valid_review_checks(risk_checks,array['unknown','clear','issue']));
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.deal_outcomes'::regclass and conname='review_benefit_status') then
  alter table public.deal_outcomes add constraint review_benefit_status check(benefit_status in ('achieved','partial','not_achieved','unknown'));
  alter table public.deal_outcomes add constraint review_performance_metrics check(public.valid_review_metrics(performance_metrics));
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.deal_decisions'::regclass and conname='review_version_owner') then
  alter table public.deal_decisions add constraint review_version_owner foreign key(offer_version_id,owner_id) references public.offer_versions(id,owner_id) on delete cascade;
 end if;
end $$;

create table if not exists public.decision_references (
 decision_id uuid not null,
 reference_deal_id uuid not null,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 reason text not null check(length(btrim(reason)) between 1 and 1000),
 primary key(decision_id,reference_deal_id),
 foreign key(decision_id,owner_id) references public.deal_decisions(id,owner_id) on delete cascade,
 foreign key(reference_deal_id,owner_id) references public.deals(id,owner_id) on delete cascade
);
create index if not exists decision_references_owner on public.decision_references(owner_id);
create index if not exists decision_references_source on public.decision_references(reference_deal_id);
alter table public.decision_references enable row level security;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='decision_references' and policyname='review_reference_read') then
  create policy review_reference_read on public.decision_references for select to authenticated using(public.is_active_self(owner_id));
 end if;
end $$;
revoke all on public.decision_references from public,anon,authenticated;
grant select on public.decision_references to authenticated;
grant all on public.decision_references to service_role;
-- Member decisions are append-only; deletion for privacy remains available.
revoke insert,update on public.deal_decisions from authenticated;

create or replace function public.save_review_decision(p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 owner uuid:=auth.uid(); current_deal public.deals; saved public.deal_decisions;
 context_data jsonb; weights_data jsonb; rules_data jsonb; base_data jsonb; pref_data jsonb;
 version_id uuid; ref jsonb; decision_id uuid:=(p_input->>'id')::uuid;
 fingerprint text:=encode(sha256(convert_to(p_input::text,'UTF8')),'hex');
begin
 if owner is null or not public.is_active_self(owner) then raise exception 'Active member required'; end if;
 if jsonb_typeof(p_input->'references') is distinct from 'array' or jsonb_array_length(p_input->'references')>20
 or coalesce(p_input->>'direction','') not in ('accept','negotiate','decline')
 or length(coalesce(p_input->>'reasoning',''))>10000 or length(coalesce(p_input->>'reply_draft',''))>10000 then raise exception 'Invalid decision input'; end if;
 -- Serializes decision saving with edits/deletion on the same case.
 select * into current_deal from public.deals where id=(p_input->>'deal_id')::uuid and owner_id=owner for update;
 if not found then raise exception 'Case not found'; end if;
 select * into saved from public.deal_decisions where id=decision_id;
 if found then
  if saved.owner_id<>owner or saved.request_hash is distinct from fingerprint then raise exception 'Decision request conflict'; end if;
  return to_jsonb(saved);
 end if;
 for ref in select * from jsonb_array_elements(p_input->'references') loop
  if coalesce(length(btrim(ref->>'reason')),0) not between 1 and 1000 or (ref->>'deal_id')::uuid=current_deal.id then raise exception 'Invalid reference'; end if;
  perform 1 from public.deals where id=(ref->>'deal_id')::uuid and owner_id=owner and status in ('collaborated','declined') for key share;
  if not found then raise exception 'Reference unavailable'; end if;
 end loop;
 select id into version_id from public.offer_versions where deal_id=current_deal.id and owner_id=owner order by version_number desc limit 1;
 if version_id is null then
  insert into public.offer_versions(deal_id,owner_id,version_number,raw_input,confirmed_conditions)
  values(current_deal.id,owner,1,current_deal.offer_raw_text,to_jsonb(current_deal)-'offer_raw_text') returning id into version_id;
 end if;
 select to_jsonb(c)-'owner_id'-'updated_at' into context_data from public.creator_context c where owner_id=owner;
 select to_jsonb(w)-'owner_id'-'updated_at' into weights_data from public.personal_score_weights w where owner_id=owner;
 if weights_data is null then select to_jsonb(w)-'updated_by'-'updated_at' into weights_data from public.system_score_weights w where id=1; end if;
 select to_jsonb(r) into rules_data from public.system_score_rules r where id=1;
 select to_jsonb(p)-'owner_id'-'updated_at' into pref_data from public.creator_preferences p where owner_id=owner;
 select coalesce(jsonb_agg(to_jsonb(b)-'owner_id'-'updated_at'),'[]') into base_data from public.base_price_rules b where owner_id=owner and content_format=current_deal.content_format and currency=case when current_deal.final_amount is not null then current_deal.final_currency else current_deal.proposed_currency end;
 insert into public.deal_decisions(id,deal_id,owner_id,direction,reasoning,reply_draft,offer_version_id,context_snapshot,rules_snapshot,request_hash)
 values(decision_id,current_deal.id,owner,p_input->>'direction',p_input->>'reasoning',p_input->>'reply_draft',version_id,coalesce(context_data,'{}'),jsonb_build_object('calculation_version','review-v2','weights',weights_data,'base_prices',base_data,'system_rules',rules_data,'preferences',pref_data),fingerprint)
 returning * into saved;
 insert into public.decision_references(decision_id,reference_deal_id,owner_id,reason)
 select saved.id,(r->>'deal_id')::uuid,owner,r->>'reason' from jsonb_array_elements(p_input->'references') r;
 return to_jsonb(saved);
end $$;
revoke all on function public.save_review_decision(jsonb) from public,anon,service_role;
grant execute on function public.save_review_decision(jsonb) to authenticated;
comment on function public.save_review_decision(jsonb) is 'Atomic owner-checked decision and reference save; snapshots generated from persisted data, not client claims.';
-- Keep snapshots protected even if an older maintenance script regrants writes.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='deal_decisions' and policyname='review_decision_insert_guard') then
  create policy review_decision_insert_guard on public.deal_decisions as restrictive for insert to authenticated with check (false);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='deal_decisions' and policyname='review_decision_update_guard') then
  create policy review_decision_update_guard on public.deal_decisions as restrictive for update to authenticated using (false) with check (false);
 end if;
end $$;
-- Local member credentials. Supabase remains the database/storage provider only.
alter table public.member_requests add column if not exists password_hash text;
alter table public.member_requests add column if not exists password_changed_at timestamptz;
comment on column public.member_requests.password_hash is 'bcrypt password hash; service_role only. Never store plaintext passwords.';

-- Preserve existing member IDs and relationships, without requiring Auth users for new members.
do $$ declare c record; begin
 for c in select conname,conrelid::regclass as tbl from pg_constraint where contype='f' and confrelid='auth.users'::regclass and conrelid in ('public.profiles'::regclass,'public.member_requests'::regclass) loop
  execute format('alter table %s drop constraint %I',c.tbl,c.conname);
 end loop;
end $$;
-- One-time import for existing accounts; subsequent runs never overwrite local passwords.
insert into public.member_requests(id,email,username,nickname,desired_role,member_id,created_by,password_hash,password_changed_at)
select gen_random_uuid(),lower(u.email),coalesce(a.username,'member_'||left(replace(p.id::text,'-',''),24)),coalesce(p.nickname,''),p.role,p.id,null,
 case when u.encrypted_password like '$2%' then u.encrypted_password else null end,now()
from public.profiles p join auth.users u on u.id=p.id left join public.login_accounts a on a.owner_id=p.id
where u.email is not null and not exists(select 1 from public.member_requests r where r.member_id=p.id)
on conflict do nothing;
update public.member_requests r set password_hash=u.encrypted_password,password_changed_at=now()
from auth.users u where r.member_id=u.id and r.password_hash is null and u.encrypted_password like '$2%';
create unique index if not exists member_requests_member_unique on public.member_requests(member_id) where member_id is not null;

create table if not exists public.member_sessions(
 id uuid primary key,member_id uuid not null references public.profiles(id) on delete cascade,
 refresh_hash text not null unique,expires_at timestamptz not null,created_at timestamptz not null default now()
);
create table if not exists public.member_password_tokens(
 token_hash text primary key,member_id uuid not null unique references public.profiles(id) on delete cascade,
 expires_at timestamptz not null,created_at timestamptz not null default now()
);
alter table public.member_sessions enable row level security;
alter table public.member_password_tokens enable row level security;
revoke all on public.member_sessions,public.member_password_tokens,public.member_requests from public,anon,authenticated;
grant all on public.member_sessions,public.member_password_tokens,public.member_requests to service_role;

-- pgcrypto may already live in public or extensions; resolve its actual schema.
create extension if not exists pgcrypto;
do $$ declare ns text; begin
 select n.nspname into ns from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
 execute format('create or replace function public.counter_hash_password(p text) returns text language sql set search_path='''' as $fn$ select %I.crypt(p,%I.gen_salt(''bf'',12)) $fn$',ns,ns);
 execute format('create or replace function public.counter_check_password(p text,h text) returns boolean language sql set search_path='''' as $fn$ select %I.crypt(p,h)=h $fn$',ns);
end $$;

create or replace function public.set_member_password(p_member uuid,p_password text) returns void
language plpgsql security definer set search_path='' as $$ begin
 if length(p_password)<12 or octet_length(p_password)>72 then raise exception 'Invalid password length'; end if;
 update public.member_requests set password_hash=public.counter_hash_password(p_password),password_changed_at=now() where member_id=p_member;
 if not found then raise exception 'Member credentials missing; run all2.sql'; end if;
 delete from public.member_sessions where member_id=p_member;
 delete from public.member_password_tokens where member_id=p_member;
end $$;

create or replace function public.verify_member_password(p_identifier text,p_password text) returns uuid
language plpgsql security definer set search_path='' as $$ declare r record; valid boolean; begin
 if octet_length(p_password)>72 then return null; end if;
 select m.member_id,m.password_hash,p.is_active into r from public.member_requests m join public.profiles p on p.id=m.member_id
 where lower(m.username)=lower(p_identifier) or lower(m.email)=lower(p_identifier) limit 1;
 valid=public.counter_check_password(p_password,coalesce(r.password_hash,'$2a$12$abcdefghijklmnopqrstuuO5KZUXeTgqD0T6UuWcnLiIRLuPMYD3m'));
 if r.is_active and r.password_hash is not null and valid then return r.member_id; end if;
 return null;
end $$;

create or replace function public.create_local_member(p_request uuid,p_username text,p_email text,p_nickname text,p_role text,p_password text,p_actor uuid,p_environment text) returns uuid
language plpgsql security definer set search_path='' as $$ declare r public.member_requests; uid uuid; begin
 if p_role not in ('member','admin') or length(p_password)<12 or octet_length(p_password)>72 then raise exception 'Invalid member input'; end if;
 insert into public.member_requests(id,email,username,nickname,desired_role,created_by,created_by_environment)
 values(p_request,p_email,p_username,p_nickname,p_role,p_actor,p_environment) on conflict(id) do nothing;
 select * into strict r from public.member_requests where id=p_request for update;
 if r.email<>p_email or r.username<>p_username or r.nickname<>p_nickname or r.desired_role<>p_role then raise exception 'Request mismatch'; end if;
 if r.member_id is not null then return r.member_id; end if;
 uid=gen_random_uuid();
 insert into public.profiles(id,nickname,role) values(uid,p_nickname,p_role);
 insert into public.login_accounts(owner_id,username) values(uid,p_username);
 update public.member_requests set member_id=uid,password_hash=public.counter_hash_password(p_password),password_changed_at=now() where id=p_request;
 return uid;
end $$;

create or replace function public.consume_member_password_token(p_hash text,p_password text) returns uuid
language plpgsql security definer set search_path='' as $$ declare uid uuid; begin
 select t.member_id into uid from public.member_password_tokens t join public.profiles p on p.id=t.member_id
 where t.token_hash=p_hash and t.expires_at>now() and p.is_active for update of t;
 if uid is null then return null; end if;
 perform public.set_member_password(uid,p_password);
 return uid;
end $$;
revoke all on function public.counter_hash_password(text),public.counter_check_password(text,text),public.set_member_password(uuid,text),public.verify_member_password(text,text),public.create_local_member(uuid,text,text,text,text,text,uuid,text),public.consume_member_password_token(text,text) from public,anon,authenticated;
grant execute on function public.set_member_password(uuid,text),public.verify_member_password(text,text),public.create_local_member(uuid,text,text,text,text,text,uuid,text),public.consume_member_password_token(text,text) to service_role;


-- Require an active local session even for direct PostgREST access with a signed JWT.
create or replace function public.member_session_valid() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.member_sessions s join public.profiles p on p.id=s.member_id
 where s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')
 and s.member_id=auth.uid() and s.expires_at>now() and p.is_active)
$$;
revoke all on function public.member_session_valid() from public,anon;
grant execute on function public.member_session_valid() to authenticated;
do $$ declare tbl text; begin
 foreach tbl in array array['profiles','sponsors','deals','base_price_rules','creator_context','creator_preferences','note_categories','sponsor_notes','offer_versions','deal_decisions','deal_outcomes','decision_references','deal_status_history','member_avatars','deal_photos','personal_score_weights','system_score_weights','system_score_rules'] loop
  if not exists(select 1 from pg_policies where schemaname='public' and tablename=tbl and policyname='counter_local_session_guard') then
   execute format('create policy counter_local_session_guard on public.%I as restrictive for all to authenticated using (public.member_session_valid()) with check (public.member_session_valid())',tbl);
  end if;
 end loop;
end $$;

-- Opaque sessions are verified by Counter; no Supabase JWT signing secret is required.
alter table public.member_sessions add column if not exists access_hash text;
alter table public.member_sessions add column if not exists access_expires_at timestamptz;
create unique index if not exists member_sessions_access_hash on public.member_sessions(access_hash) where access_hash is not null;

-- A service-only entry point supplies the already authenticated member identity to the
-- existing atomic decision function. Members cannot choose this identity or invoke it directly.
create or replace function public.save_member_review_decision(p_owner uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$ declare previous_claims text; result jsonb; begin
 if not exists(select 1 from public.profiles where id=p_owner and is_active) then raise exception 'Active member required';end if;
 previous_claims=current_setting('request.jwt.claims',true);
 perform set_config('request.jwt.claims',json_build_object('sub',p_owner)::text,true);
 result=public.save_review_decision(p_input);
 perform set_config('request.jwt.claims',coalesce(previous_claims,''),true);
 return result;
end $$;
revoke all on function public.save_member_review_decision(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_member_review_decision(uuid,jsonb) to service_role;
notify pgrst,'reload schema';

commit;

-- Member community and creator profile update.
begin;
alter table public.profiles add column if not exists follower_count bigint check(follower_count between 0 and 1000000000000);
alter table public.creator_context add column if not exists fan_demographics jsonb;
alter table public.creator_context alter column production_cost type text using production_cost::text;
comment on column public.creator_context.production_cost is '投入成本：會員自由輸入文字，不能直接當作數字報價比較';
-- Keep legacy professional_tags/account_handle/current_audience for historical compatibility.
create table if not exists public.member_friendships (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined')),
 created_at timestamptz not null default now(),responded_at timestamptz,
 check(requester_id<>recipient_id)
);
create unique index if not exists member_friendships_pair on public.member_friendships(least(requester_id,recipient_id),greatest(requester_id,recipient_id));
create index if not exists member_friendships_recipient on public.member_friendships(recipient_id,created_at desc);
create index if not exists member_friendships_requester on public.member_friendships(requester_id,created_at desc);
create table if not exists public.member_messages (
 id bigint generated always as identity primary key,
 friendship_id uuid not null references public.member_friendships(id) on delete cascade,
 sender_id uuid not null references public.profiles(id) on delete cascade,
 content text not null check(length(trim(content)) between 1 and 2000),
 client_id uuid not null,
 created_at timestamptz not null default now(),
 unique(sender_id,client_id)
);
create index if not exists member_messages_thread on public.member_messages(friendship_id,id desc);
alter table public.member_friendships enable row level security;
alter table public.member_messages enable row level security;
revoke all on public.member_friendships,public.member_messages from public,anon,authenticated;
revoke all on sequence public.member_messages_id_seq from public,anon,authenticated;
grant all on public.member_friendships,public.member_messages to service_role;
grant usage,select on sequence public.member_messages_id_seq to service_role;

-- Only the authenticated Worker can supply p_owner. Never expose this RPC to member JWTs.
create or replace function public.member_community(p_owner uuid,p_action text,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; relation public.member_friendships; target uuid; offset_value integer; query_text text;
begin
 if not exists(select 1 from public.profiles where id=p_owner and is_active) then raise insufficient_privilege; end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value; end if;
 if p_action='search' then
  query_text=trim(coalesce(p_input->>'query',''));
  if query_text is null or length(query_text)>100 then raise invalid_parameter_value; end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.id,p.nickname,a.username,p.follower_count,c.platform,f.id as friendship_id,f.status,f.requester_id
   from public.profiles p join public.login_accounts a on a.owner_id=p.id
   left join public.creator_context c on c.owner_id=p.id
   left join public.member_friendships f on least(f.requester_id,f.recipient_id)=least(p_owner,p.id) and greatest(f.requester_id,f.recipient_id)=greatest(p_owner,p.id)
   where p.is_active and p.role='member' and p.id<>p_owner and (strpos(lower(a.username),lower(query_text))>0 or strpos(lower(coalesce(p.nickname,'')),lower(query_text))>0)
   order by a.username,p.id limit 100 offset offset_value
  ) r; return result;
 elsif p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select f.id as friendship_id,f.status,f.requester_id,f.created_at,p.id,p.nickname,a.username,p.follower_count,c.platform
   from public.member_friendships f
   join public.profiles p on p.id=case when f.requester_id=p_owner then f.recipient_id else f.requester_id end
   join public.login_accounts a on a.owner_id=p.id
   left join public.creator_context c on c.owner_id=p.id
   where p_owner in(f.requester_id,f.recipient_id) and p.is_active and f.status<>'declined'
   order by f.created_at desc,f.id limit 21 offset offset_value
  ) r;return result;
 elsif p_action='request' then
  target=(p_input->>'member_id')::uuid;
  if target=p_owner or not exists(select 1 from public.profiles where id=target and is_active) then raise insufficient_privilege;end if;
  insert into public.member_friendships(requester_id,recipient_id) values(p_owner,target) on conflict do nothing;
  select * into relation from public.member_friendships where least(requester_id,recipient_id)=least(p_owner,target) and greatest(requester_id,recipient_id)=greatest(p_owner,target);
  return jsonb_build_object('friendship_id',relation.id,'status',relation.status);
 elsif p_action in ('respond','messages','send') then
  select * into relation from public.member_friendships where id=(p_input->>'friendship_id')::uuid and p_owner in(requester_id,recipient_id) for update;
  if relation.id is null or not exists(select 1 from public.profiles where id=case when relation.requester_id=p_owner then relation.recipient_id else relation.requester_id end and is_active) then raise insufficient_privilege; end if;
  if p_action='respond' then
   if relation.recipient_id<>p_owner or relation.status<>'pending' then raise insufficient_privilege;end if;
   if p_input->>'accept' is null then raise invalid_parameter_value;end if;
   update public.member_friendships set status=case when (p_input->>'accept')::boolean then 'accepted' else 'declined' end,responded_at=now() where id=relation.id;
   return jsonb_build_object('ok',true);
  end if;
  if relation.status<>'accepted' then raise insufficient_privilege;end if;
  if p_action='send' then
   if length(trim(coalesce(p_input->>'content',''))) not between 1 and 2000 then raise invalid_parameter_value;end if;
   insert into public.member_messages(friendship_id,sender_id,content,client_id) values(relation.id,p_owner,trim(p_input->>'content'),(p_input->>'client_id')::uuid) on conflict(sender_id,client_id) do nothing;
   select to_jsonb(m) into result from public.member_messages m where sender_id=p_owner and client_id=(p_input->>'client_id')::uuid and friendship_id=relation.id;
   if result is null then raise insufficient_privilege;end if;
   return result;
  end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select id::text as id,sender_id,content,created_at from public.member_messages
   where friendship_id=relation.id and (p_input->>'before' is null or id<(p_input->>'before')::bigint)
   order by id desc limit 21
  ) r;return result;
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.member_community(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.member_community(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;

-- Maximum two note categories per member.
begin;
-- Existing classifications are preserved. At/above the limit, editing and deletion
-- remain available, but no new category may be added for that member.
create or replace function public.enforce_note_category_limit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' and new.owner_id=old.owner_id then return new;end if;
 -- Serialize concurrent inserts for the same owner before counting their rows.
 perform 1 from public.profiles where id=new.owner_id for update;
 if (select count(*) from public.note_categories where owner_id=new.owner_id)>=2 then
  raise exception using errcode='23514',message='NOTE_CATEGORY_LIMIT';
 end if;
 return new;
end $$;
revoke all on function public.enforce_note_category_limit() from public,anon,authenticated;
drop trigger if exists counter_note_category_limit on public.note_categories;
create trigger counter_note_category_limit before insert or update of owner_id on public.note_categories
for each row execute function public.enforce_note_category_limit();
notify pgrst,'reload schema';
commit;

-- Administrator-managed language overrides.
begin;
create table if not exists public.site_translations (
 id integer primary key check(id=1),revision integer not null default 0,
 catalog jsonb not null default '{"version":1,"locales":{"zh-TW":{},"en":{}}}',
 updated_at timestamptz not null default now(),updated_by uuid references public.profiles(id) on delete set null,updated_by_environment text
);
insert into public.site_translations(id) values(1) on conflict do nothing;
alter table public.site_translations enable row level security;
revoke all on public.site_translations from public,anon,authenticated;
grant all on public.site_translations to service_role;
create or replace function public.save_site_translations(p_revision integer,p_catalog jsonb,p_actor uuid,p_environment text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare saved jsonb;
begin
 if p_actor is not null and not exists(select 1 from public.profiles where id=p_actor and role='admin' and is_active) then raise insufficient_privilege;end if;
 if p_actor is null and nullif(trim(p_environment),'') is null then raise insufficient_privilege;end if;
 update public.site_translations set catalog=p_catalog,revision=revision+1,updated_at=now(),updated_by=p_actor,updated_by_environment=p_environment where id=1 and revision=p_revision
 returning jsonb_build_object('revision',revision,'catalog',catalog) into saved;
 return saved;
end $$;
revoke all on function public.save_site_translations(integer,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.save_site_translations(integer,jsonb,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;

begin;
alter table public.profiles add column if not exists login_count bigint not null default 0 check(login_count>=0);
create or replace function public.count_member_login() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set login_count=login_count+1 where id=new.member_id;
 return new;
end $$;
revoke all on function public.count_member_login() from public,anon,authenticated;
drop trigger if exists count_member_login on public.member_sessions;
create trigger count_member_login after insert on public.member_sessions for each row execute function public.count_member_login();
create or replace function public.member_activity(p_owner uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare logins bigint;friends bigint;messages bigint;sponsors bigint;username text;
begin
 select p.login_count,a.username into logins,username from public.profiles p left join public.login_accounts a on a.owner_id=p.id where p.id=p_owner and p.is_active;
 if not found then raise insufficient_privilege;end if;
 select count(*) into friends from public.member_friendships where status='accepted' and (requester_id=p_owner or recipient_id=p_owner);
 select count(*) into messages from public.member_messages where sender_id=p_owner;
 select count(*) into sponsors from public.sponsors where owner_id=p_owner;
 return jsonb_build_object('username',username,'login_count',logins,'friend_count',friends,'message_count',messages,'sponsor_count',sponsors,'score',logins+friends*5+messages*2+sponsors*3);
end $$;
revoke all on function public.member_activity(uuid) from public,anon,authenticated;
grant execute on function public.member_activity(uuid) to service_role;
notify pgrst,'reload schema';
commit;

-- Creator community posts and events
begin;
create table if not exists public.creator_posts (
 id uuid primary key, author_id uuid not null references public.profiles(id),
 category text not null check(category in ('pricing','event','experience')),
 title text not null check(length(trim(title)) between 1 and 160),
 content text not null check(length(trim(content)) between 1 and 6000),
 event_date date,location text not null default '' check(length(location)<=200),organizer text not null default '' check(length(organizer)<=200),
 event_url text not null default '' check(length(event_url)<=1000 and (event_url='' or event_url ~ '^https?://')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),deleted boolean not null default false,hidden boolean not null default false
);
create index if not exists creator_posts_feed on public.creator_posts(created_at desc,id) where not deleted and not hidden;
create table if not exists public.creator_comments (
 id uuid primary key,post_id uuid not null references public.creator_posts(id),author_id uuid not null references public.profiles(id),
 content text not null check(length(trim(content)) between 1 and 2000),created_at timestamptz not null default now(),deleted boolean not null default false
);
create index if not exists creator_comments_post on public.creator_comments(post_id,created_at,id);
create table if not exists public.creator_interests(post_id uuid not null references public.creator_posts(id),member_id uuid not null references public.profiles(id),primary key(post_id,member_id));
create table if not exists public.creator_reports(post_id uuid not null references public.creator_posts(id),reporter_id uuid not null references public.profiles(id),reason text not null check(length(trim(reason)) between 1 and 1000),created_at timestamptz not null default now(),resolved boolean not null default false,primary key(post_id,reporter_id));
alter table public.creator_posts enable row level security;
alter table public.creator_comments enable row level security;
alter table public.creator_interests enable row level security;
alter table public.creator_reports enable row level security;
revoke all on public.creator_posts,public.creator_comments,public.creator_interests,public.creator_reports from public,anon,authenticated;
grant all on public.creator_posts,public.creator_comments,public.creator_interests,public.creator_reports to service_role;
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean;
begin
 if p_environment then
  if p_action not in ('reports','moderate') then raise insufficient_privilege;end if;
  is_admin=true;
 else
  select role='admin' into is_admin from public.profiles where id=p_owner and is_active;
  if not found then raise insufficient_privilege;end if;
 end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value;end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id) as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner) as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_posts where id=(p_input->>'id')::uuid and author_id=p_owner) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 elsif p_action='remove-comment' then
  update public.creator_comments set deleted=true where id=(p_input->>'id')::uuid and author_id=p_owner;
  if not found then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 end if;
 item_id=coalesce(p_input->>'post_id',p_input->>'id')::uuid;
 select * into target from public.creator_posts where id=item_id for update;
 if target.id is null then raise insufficient_privilege;end if;
 if p_action='moderate' then
  if not is_admin then raise insufficient_privilege;end if;
  if p_input->>'hide' is null then raise invalid_parameter_value;end if;
  update public.creator_posts set hidden=(p_input->>'hide')::boolean where id=item_id;
  update public.creator_reports set resolved=true where post_id=item_id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='remove' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set deleted=true where id=item_id;return jsonb_build_object('ok',true);
 end if;
 if target.deleted or target.hidden or not exists(select 1 from public.profiles where id=target.author_id and is_active) then raise insufficient_privilege;end if;
 if p_action='edit' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  insert into public.creator_comments(id,post_id,author_id,content) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests values(item_id,p_owner) on conflict do nothing;
  else delete from public.creator_interests where post_id=item_id and member_id=p_owner;end if;
 elsif p_action='report' then
  insert into public.creator_reports(post_id,reporter_id,reason) values(item_id,p_owner,trim(p_input->>'reason')) on conflict(post_id,reporter_id) do update set reason=excluded.reason,resolved=false,created_at=now();
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.creator_forum(uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.creator_forum(uuid,text,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;

-- Creator perspectives and brand event discovery
begin;
-- Participation roles belong to each contribution, not a permanent creator tier.
-- Existing contributions remain unlabelled; no inference from follower counts.
alter table public.creator_posts add column if not exists creator_roles text[] not null default '{}' check(cardinality(creator_roles)<=3 and creator_roles <@ array['UGC','KOC','KOL']::text[] and array_position(creator_roles,null) is null);
alter table public.creator_comments add column if not exists creator_roles text[] not null default '{}' check(cardinality(creator_roles)<=3 and creator_roles <@ array['UGC','KOC','KOL']::text[] and array_position(creator_roles,null) is null);
alter table public.creator_posts add column if not exists brand_name text not null default '' check(length(brand_name)<=160);
alter table public.creator_posts add column if not exists event_name text not null default '' check(length(event_name)<=160);
alter table public.creator_posts add column if not exists event_mode text not null default 'unspecified' check(event_mode in ('unspecified','offline','online','hybrid'));
create index if not exists creator_posts_roles on public.creator_posts using gin(creator_roles);
create index if not exists creator_comments_roles on public.creator_comments using gin(creator_roles);
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean; roles text[];
begin
 if p_environment then
  if p_action not in ('reports','moderate') then raise insufficient_privilege;end if;
  is_admin=true;
 else
  select role='admin' into is_admin from public.profiles where id=p_owner and is_active;
  if not found then raise insufficient_privilege;end if;
 end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value;end if;
 if p_action in ('create','edit','comment') then
  select coalesce(array_agg(value),array[]::text[]) into roles from jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb));
  if cardinality(roles)>3 or not roles <@ array['UGC','KOC','KOL']::text[] or exists(select 1 from unnest(roles) v where v is null) or cardinality(roles)<>(select count(distinct v) from unnest(roles) v) then raise invalid_parameter_value;end if;
 end if;
 if p_input ? 'creator_role' and p_input->>'creator_role' not in ('UGC','KOC','KOL') then raise invalid_parameter_value;end if;
 if p_input ? 'event_mode' and p_input->>'event_mode' not in ('unspecified','offline','online','hybrid') then raise invalid_parameter_value;end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id) as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner) as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
    and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(p.creator_roles))
    and (coalesce(p_input->>'brand','')='' or strpos(lower(p.brand_name),lower(trim(p_input->>'brand')))>0)
    and (coalesce(p_input->>'event_name','')='' or strpos(lower(p.event_name),lower(trim(p_input->>'event_name')))>0)
    and (p_input->>'event_mode' is null or p.event_mode=p_input->>'event_mode')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url,creator_roles,brand_name,event_name,event_mode)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url',''),roles,trim(coalesce(p_input->>'brand_name','')),trim(coalesce(p_input->>'event_name','')),coalesce(p_input->>'event_mode','unspecified')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_posts where id=(p_input->>'id')::uuid and author_id=p_owner) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 elsif p_action='remove-comment' then
  update public.creator_comments set deleted=true where id=(p_input->>'id')::uuid and author_id=p_owner;
  if not found then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 end if;
 item_id=coalesce(p_input->>'post_id',p_input->>'id')::uuid;
 select * into target from public.creator_posts where id=item_id for update;
 if target.id is null then raise insufficient_privilege;end if;
 if p_action='moderate' then
  if not is_admin then raise insufficient_privilege;end if;
  if p_input->>'hide' is null then raise invalid_parameter_value;end if;
  update public.creator_posts set hidden=(p_input->>'hide')::boolean where id=item_id;
  update public.creator_reports set resolved=true where post_id=item_id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='remove' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set deleted=true where id=item_id;return jsonb_build_object('ok',true);
 end if;
 if target.deleted or target.hidden or not exists(select 1 from public.profiles where id=target.author_id and is_active) then raise insufficient_privilege;end if;
 if p_action='edit' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),creator_roles=roles,brand_name=trim(coalesce(p_input->>'brand_name','')),event_name=trim(coalesce(p_input->>'event_name','')),event_mode=coalesce(p_input->>'event_mode','unspecified'),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.creator_roles,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(c.creator_roles)) order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  insert into public.creator_comments(id,post_id,author_id,content,creator_roles) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content'),roles) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests values(item_id,p_owner) on conflict do nothing;
  else delete from public.creator_interests where post_id=item_id and member_id=p_owner;end if;
 elsif p_action='report' then
  insert into public.creator_reports(post_id,reporter_id,reason) values(item_id,p_owner,trim(p_input->>'reason')) on conflict(post_id,reporter_id) do update set reason=excluded.reason,resolved=false,created_at=now();
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.creator_forum(uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.creator_forum(uuid,text,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;

-- Event collaboration and private opportunity review
begin;
-- Event posts are stable public hubs. Private case goals and outcomes never enter forum RPC responses.
alter table public.creator_comments add column if not exists kind text not null default 'discussion' check(kind in ('discussion','idea','partner','result'));
alter table public.creator_comments add column if not exists needs text[] not null default '{}' check(cardinality(needs)<=4 and needs <@ array['company','shoot','create','ideas']::text[] and array_position(needs,null) is null);
alter table public.creator_comments add column if not exists can_offer text not null default '' check(length(can_offer)<=1000);
alter table public.creator_comments add column if not exists availability text not null default '' check(length(availability)<=200);
alter table public.creator_comments add column if not exists work_url text not null default '' check(length(work_url)<=1000 and (work_url='' or work_url ~ '^https?://'));
create index if not exists creator_comments_kind on public.creator_comments(post_id,kind,created_at,id);
alter table public.deals add column if not exists event_post_id uuid references public.creator_posts(id) on delete set null;
alter table public.deals add column if not exists participation_goals text[] not null default '{}' check(cardinality(participation_goals)<=4 and participation_goals <@ array['portfolio','experiment','co_create','relationships']::text[] and array_position(participation_goals,null) is null);
alter table public.deals add column if not exists creative_plan text not null default '' check(length(creative_plan)<=3000);
alter table public.deals add column if not exists planned_hours numeric check(planned_hours between 0 and 100000);
alter table public.deal_outcomes add column if not exists creative_review jsonb not null default '{}' check(jsonb_typeof(creative_review)='object');
create or replace function public.validate_case_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.event_post_id is null then return new;end if;
 if tg_op='UPDATE' then
  if new.event_post_id is not distinct from old.event_post_id then return new;end if;
 end if;
 perform 1 from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active where p.id=new.event_post_id and p.category='event' and not p.deleted and not p.hidden for share of p;
 if not found then raise exception using errcode='23514',message='EVENT_UNAVAILABLE';end if;
 return new;
end $$;
revoke all on function public.validate_case_event() from public,anon,authenticated;
drop trigger if exists validate_case_event on public.deals;
create trigger validate_case_event before insert or update of event_post_id on public.deals for each row execute function public.validate_case_event();
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean; roles text[];
begin
 if p_environment then
  if p_action not in ('reports','moderate') then raise insufficient_privilege;end if;
  is_admin=true;
 else
  select role='admin' into is_admin from public.profiles where id=p_owner and is_active;
  if not found then raise insufficient_privilege;end if;
 end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value;end if;
 if p_action in ('create','edit','comment') then
  select coalesce(array_agg(value),array[]::text[]) into roles from jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb));
  if cardinality(roles)>3 or not roles <@ array['UGC','KOC','KOL']::text[] or exists(select 1 from unnest(roles) v where v is null) or cardinality(roles)<>(select count(distinct v) from unnest(roles) v) then raise invalid_parameter_value;end if;
 end if;
 if p_input ? 'creator_role' and p_input->>'creator_role' not in ('UGC','KOC','KOL') then raise invalid_parameter_value;end if;
 if p_input ? 'event_mode' and p_input->>'event_mode' not in ('unspecified','offline','online','hybrid') then raise invalid_parameter_value;end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id) as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner) as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
    and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(p.creator_roles))
    and (coalesce(p_input->>'brand','')='' or strpos(lower(p.brand_name),lower(trim(p_input->>'brand')))>0)
    and (coalesce(p_input->>'event_name','')='' or strpos(lower(p.event_name),lower(trim(p_input->>'event_name')))>0)
    and (p_input->>'event_mode' is null or p.event_mode=p_input->>'event_mode')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url,creator_roles,brand_name,event_name,event_mode)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url',''),roles,trim(coalesce(p_input->>'brand_name','')),trim(coalesce(p_input->>'event_name','')),coalesce(p_input->>'event_mode','unspecified')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_posts where id=(p_input->>'id')::uuid and author_id=p_owner) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 elsif p_action='remove-comment' then
  update public.creator_comments set deleted=true where id=(p_input->>'id')::uuid and author_id=p_owner;
  if not found then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 end if;
 item_id=coalesce(p_input->>'post_id',p_input->>'id')::uuid;
 select * into target from public.creator_posts where id=item_id for update;
 if target.id is null then raise insufficient_privilege;end if;
 if p_action='moderate' then
  if not is_admin then raise insufficient_privilege;end if;
  if p_input->>'hide' is null then raise invalid_parameter_value;end if;
  update public.creator_posts set hidden=(p_input->>'hide')::boolean where id=item_id;
  update public.creator_reports set resolved=true where post_id=item_id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='remove' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set deleted=true where id=item_id;return jsonb_build_object('ok',true);
 end if;
 if target.deleted or target.hidden or not exists(select 1 from public.profiles where id=target.author_id and is_active) then raise insufficient_privilege;end if;
 if p_action='get' then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  select to_jsonb(p)||jsonb_build_object('nickname',a.nickname) into result from public.creator_posts p join public.profiles a on a.id=p.author_id where p.id=item_id;
  return result;
 end if;
 if p_action='edit' then
  if target.category='event' and p_input->>'category'<>'event' then raise exception using errcode='23514',message='EVENT_HUB_CATEGORY';end if;
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),creator_roles=roles,brand_name=trim(coalesce(p_input->>'brand_name','')),event_name=trim(coalesce(p_input->>'event_name','')),event_mode=coalesce(p_input->>'event_mode','unspecified'),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.creator_roles,c.kind,c.needs,c.can_offer,c.availability,c.work_url,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted and (p_input->>'kind' is null or c.kind=p_input->>'kind') and (p_input->>'need' is null or p_input->>'need'=any(c.needs)) and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(c.creator_roles)) order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  if coalesce(p_input->>'kind','discussion')<>'discussion' and target.category<>'event' then raise invalid_parameter_value;end if;
  insert into public.creator_comments(id,post_id,author_id,content,creator_roles,kind,needs,can_offer,availability,work_url) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content'),roles,coalesce(p_input->>'kind','discussion'),array(select jsonb_array_elements_text(coalesce(p_input->'needs','[]'::jsonb))),coalesce(p_input->>'can_offer',''),coalesce(p_input->>'availability',''),coalesce(p_input->>'work_url','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests values(item_id,p_owner) on conflict do nothing;
  else delete from public.creator_interests where post_id=item_id and member_id=p_owner;end if;
 elsif p_action='report' then
  insert into public.creator_reports(post_id,reporter_id,reason) values(item_id,p_owner,trim(p_input->>'reason')) on conflict(post_id,reporter_id) do update set reason=excluded.reason,resolved=false,created_at=now();
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.creator_forum(uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.creator_forum(uuid,text,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;

-- Round 1 community taxonomy
begin;
-- Round 1 is taxonomy only. Existing category identifiers and all rows stay intact.
alter table public.creator_posts drop constraint if exists creator_posts_category_check;
alter table public.creator_posts add constraint creator_posts_category_check
 check(category in ('pricing','event','create_together','experience'));
comment on column public.creator_posts.category is 'pricing: Deals & Pricing; event: Events & Opportunities; create_together: Create Together; experience: Event Experiences. Contextual creator roles are separate.';
notify pgrst,'reload schema';
commit;

begin;
-- Extend real member intent. Historical interests stay private until reconfirmed.
alter table public.creator_interests add column if not exists status text not null default 'interested' check(status in ('interested','going'));
alter table public.creator_interests add column if not exists public_visible boolean not null default false;
alter table public.creator_interests add column if not exists creator_roles text[] not null default '{}' check(cardinality(creator_roles)<=3 and creator_roles <@ array['UGC','KOC','KOL']::text[] and array_position(creator_roles,null) is null);
alter table public.creator_posts add column if not exists event_post_id uuid references public.creator_posts(id) on delete set null;
alter table public.creator_posts add column if not exists availability text not null default '' check(length(availability)<=200);
alter table public.creator_posts add column if not exists content_type text not null default '' check(length(content_type)<=160);
create index if not exists creator_posts_event_reference on public.creator_posts(event_post_id,category,created_at desc,id) where not deleted and not hidden;
create or replace function public.validate_community_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.event_post_id is null then return new;end if;
 if new.category not in ('create_together','experience') or new.id=new.event_post_id then raise check_violation;end if;
 if tg_op='UPDATE' then
  if new.event_post_id is not distinct from old.event_post_id then return new;end if;
 end if;
 perform 1 from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active where p.id=new.event_post_id and p.category='event' and not p.hidden and not p.deleted for share of p;
 if not found then raise exception using errcode='23514',message='EVENT_UNAVAILABLE';end if;
 return new;
end $$;
revoke all on function public.validate_community_event() from public,anon,authenticated;
drop trigger if exists validate_community_event on public.creator_posts;
create trigger validate_community_event before insert or update of event_post_id,category on public.creator_posts for each row execute function public.validate_community_event();
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean; roles text[];
begin
 if p_environment then
  if p_action not in ('reports','moderate') then raise insufficient_privilege;end if;
  is_admin=true;
 else
  select role='admin' into is_admin from public.profiles where id=p_owner and is_active;
  if not found then raise insufficient_privilege;end if;
 end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value;end if;
 if p_action in ('create','edit','comment','attendance') then
  select coalesce(array_agg(value),array[]::text[]) into roles from jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb));
  if cardinality(roles)>3 or not roles <@ array['UGC','KOC','KOL']::text[] or exists(select 1 from unnest(roles) v where v is null) or cardinality(roles)<>(select count(distinct v) from unnest(roles) v) then raise invalid_parameter_value;end if;
 end if;
 if p_input ? 'creator_role' and p_input->>'creator_role' not in ('UGC','KOC','KOL') then raise invalid_parameter_value;end if;
 if p_input ? 'event_mode' and p_input->>'event_mode' not in ('unspecified','offline','online','hybrid') then raise invalid_parameter_value;end if;
 if p_action in ('create','edit') and p_input->>'event_post_id' is not null then
  if p_input->>'category' not in ('create_together','experience') then raise invalid_parameter_value;end if;
 end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id and i.status='interested') as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner and i.status='interested') as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
    and (p_input->>'event_post_id' is null or p.event_post_id=(p_input->>'event_post_id')::uuid)
    and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(p.creator_roles))
    and (coalesce(p_input->>'brand','')='' or strpos(lower(p.brand_name),lower(trim(p_input->>'brand')))>0)
    and (coalesce(p_input->>'event_name','')='' or strpos(lower(coalesce(nullif(p.event_name,''),p.title)),lower(trim(p_input->>'event_name')))>0)
    and (p_input->>'event_mode' is null or p.event_mode=p_input->>'event_mode')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url,creator_roles,brand_name,event_name,event_mode,event_post_id,availability,content_type)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url',''),roles,trim(coalesce(p_input->>'brand_name','')),trim(coalesce(p_input->>'event_name','')),coalesce(p_input->>'event_mode','unspecified'),(p_input->>'event_post_id')::uuid,coalesce(p_input->>'availability',''),coalesce(p_input->>'content_type','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_posts where id=(p_input->>'id')::uuid and author_id=p_owner) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 elsif p_action='remove-comment' then
  update public.creator_comments set deleted=true where id=(p_input->>'id')::uuid and author_id=p_owner;
  if not found then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 end if;
 item_id=coalesce(p_input->>'post_id',p_input->>'id')::uuid;
 select * into target from public.creator_posts where id=item_id for update;
 if target.id is null then raise insufficient_privilege;end if;
 if p_action='moderate' then
  if not is_admin then raise insufficient_privilege;end if;
  if p_input->>'hide' is null then raise invalid_parameter_value;end if;
  update public.creator_posts set hidden=(p_input->>'hide')::boolean where id=item_id;
  update public.creator_reports set resolved=true where post_id=item_id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='remove' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set deleted=true where id=item_id;return jsonb_build_object('ok',true);
 end if;
 if target.deleted or target.hidden or not exists(select 1 from public.profiles where id=target.author_id and is_active) then raise insufficient_privilege;end if;
 if p_action in ('attendance','attendees') then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  if p_action='attendance' then
   if not (p_input ? 'status') or (p_input->>'status' is not null and p_input->>'status' not in ('interested','going')) then raise invalid_parameter_value;end if;
   if p_input->>'status' is null then
    delete from public.creator_interests where post_id=item_id and member_id=p_owner;
   else
    insert into public.creator_interests(post_id,member_id,status,creator_roles,public_visible)
    values(item_id,p_owner,p_input->>'status',array(select jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb))),true)
    on conflict(post_id,member_id) do update set status=excluded.status,creator_roles=excluded.creator_roles,public_visible=true;
   end if;
   return jsonb_build_object('ok',true);
  end if;
  if p_input->>'status' is null or p_input->>'status' not in ('interested','going') then raise invalid_parameter_value;end if;
  select jsonb_build_object(
   'interested_count',count(*) filter(where i.status='interested'),
   'going_count',count(*) filter(where i.status='going')) into result
   from public.creator_interests i join public.profiles a on a.id=i.member_id and a.is_active where i.post_id=item_id;
  result=result||jsonb_build_object('my_status',(select status from public.creator_interests where post_id=item_id and member_id=p_owner),
   'my_roles',coalesce((select to_jsonb(creator_roles) from public.creator_interests where post_id=item_id and member_id=p_owner),'[]'::jsonb));
  return result||jsonb_build_object('members',coalesce((select jsonb_agg(to_jsonb(r)) from (
   select a.id,a.nickname,i.creator_roles from public.creator_interests i join public.profiles a on a.id=i.member_id and a.is_active
   where i.post_id=item_id and i.status=p_input->>'status' and i.public_visible
   order by a.nickname,a.id limit 21 offset offset_value
  ) r),'[]'::jsonb));
 end if;
 if p_action='get' then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  select to_jsonb(p)||jsonb_build_object('nickname',a.nickname) into result from public.creator_posts p join public.profiles a on a.id=p.author_id where p.id=item_id;
  return result;
 end if;
 if p_action='edit' then
  if target.category='event' and p_input->>'category'<>'event' then raise exception using errcode='23514',message='EVENT_HUB_CATEGORY';end if;
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),creator_roles=roles,brand_name=trim(coalesce(p_input->>'brand_name','')),event_name=trim(coalesce(p_input->>'event_name','')),event_mode=coalesce(p_input->>'event_mode','unspecified'),event_post_id=(p_input->>'event_post_id')::uuid,availability=coalesce(p_input->>'availability',''),content_type=coalesce(p_input->>'content_type',''),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.creator_roles,c.kind,c.needs,c.can_offer,c.availability,c.work_url,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted and (p_input->>'kind' is null or c.kind=p_input->>'kind') and (p_input->>'need' is null or p_input->>'need'=any(c.needs)) and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(c.creator_roles)) order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  if coalesce(p_input->>'kind','discussion')<>'discussion' and target.category<>'event' then raise invalid_parameter_value;end if;
  insert into public.creator_comments(id,post_id,author_id,content,creator_roles,kind,needs,can_offer,availability,work_url) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content'),roles,coalesce(p_input->>'kind','discussion'),array(select jsonb_array_elements_text(coalesce(p_input->'needs','[]'::jsonb))),coalesce(p_input->>'can_offer',''),coalesce(p_input->>'availability',''),coalesce(p_input->>'work_url','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests(post_id,member_id) values(item_id,p_owner) on conflict do nothing;
  else delete from public.creator_interests where post_id=item_id and member_id=p_owner;end if;
 elsif p_action='report' then
  insert into public.creator_reports(post_id,reporter_id,reason) values(item_id,p_owner,trim(p_input->>'reason')) on conflict(post_id,reporter_id) do update set reason=excluded.reason,resolved=false,created_at=now();
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.creator_forum(uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.creator_forum(uuid,text,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;

begin;
-- Public name matching only. No joins to private sponsors/deals, no source-offer relation.
create or replace function public.community_brand_key(value text) returns text
language sql immutable strict set search_path='' as $$ select lower(regexp_replace(btrim(value),'\s+',' ','g')) $$;
revoke all on function public.community_brand_key(text) from public,anon,authenticated;
grant execute on function public.community_brand_key(text) to service_role;
create index if not exists creator_posts_public_brand on public.creator_posts(public.community_brand_key(brand_name)) where category='pricing' and not deleted and not hidden;
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean; roles text[];
begin
 if p_environment then
  if p_action not in ('reports','moderate') then raise insufficient_privilege;end if;
  is_admin=true;
 else
  select role='admin' into is_admin from public.profiles where id=p_owner and is_active;
  if not found then raise insufficient_privilege;end if;
 end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value;end if;
 if p_action in ('create','edit','comment','attendance') then
  select coalesce(array_agg(value),array[]::text[]) into roles from jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb));
  if cardinality(roles)>3 or not roles <@ array['UGC','KOC','KOL']::text[] or exists(select 1 from unnest(roles) v where v is null) or cardinality(roles)<>(select count(distinct v) from unnest(roles) v) then raise invalid_parameter_value;end if;
 end if;
 if p_input ? 'creator_role' and p_input->>'creator_role' not in ('UGC','KOC','KOL') then raise invalid_parameter_value;end if;
 if p_input ? 'event_mode' and p_input->>'event_mode' not in ('unspecified','offline','online','hybrid') then raise invalid_parameter_value;end if;
 if p_action in ('create','edit') and p_input->>'event_post_id' is not null then
  if p_input->>'category' not in ('create_together','experience') then raise invalid_parameter_value;end if;
 end if;
 if p_action='brand-context' then
  if coalesce(length(trim(p_input->>'brand')),0)=0 or length(p_input->>'brand')>160 then raise invalid_parameter_value;end if;
  select jsonb_build_object('count',count(*)) into result
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where p.category='pricing' and not p.deleted and not p.hidden
    and public.community_brand_key(p.brand_name)=public.community_brand_key(p_input->>'brand');
  return result;
 end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id and i.status='interested') as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner and i.status='interested') as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
    and (p_input->>'event_post_id' is null or p.event_post_id=(p_input->>'event_post_id')::uuid)
    and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(p.creator_roles))
    and (case when coalesce((p_input->>'brand_exact')::boolean,false) then
      p.category='pricing' and public.community_brand_key(p.brand_name)=public.community_brand_key(p_input->>'brand')
     else coalesce(p_input->>'brand','')='' or strpos(lower(p.brand_name),lower(trim(p_input->>'brand')))>0 end)
    and (coalesce(p_input->>'event_name','')='' or strpos(lower(coalesce(nullif(p.event_name,''),p.title)),lower(trim(p_input->>'event_name')))>0)
    and (p_input->>'event_mode' is null or p.event_mode=p_input->>'event_mode')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url,creator_roles,brand_name,event_name,event_mode,event_post_id,availability,content_type)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url',''),roles,trim(coalesce(p_input->>'brand_name','')),trim(coalesce(p_input->>'event_name','')),coalesce(p_input->>'event_mode','unspecified'),(p_input->>'event_post_id')::uuid,coalesce(p_input->>'availability',''),coalesce(p_input->>'content_type','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_posts where id=(p_input->>'id')::uuid and author_id=p_owner) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 elsif p_action='remove-comment' then
  update public.creator_comments set deleted=true where id=(p_input->>'id')::uuid and author_id=p_owner;
  if not found then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 end if;
 item_id=coalesce(p_input->>'post_id',p_input->>'id')::uuid;
 select * into target from public.creator_posts where id=item_id for update;
 if target.id is null then raise insufficient_privilege;end if;
 if p_action='moderate' then
  if not is_admin then raise insufficient_privilege;end if;
  if p_input->>'hide' is null then raise invalid_parameter_value;end if;
  update public.creator_posts set hidden=(p_input->>'hide')::boolean where id=item_id;
  update public.creator_reports set resolved=true where post_id=item_id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='remove' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set deleted=true where id=item_id;return jsonb_build_object('ok',true);
 end if;
 if target.deleted or target.hidden or not exists(select 1 from public.profiles where id=target.author_id and is_active) then raise insufficient_privilege;end if;
 if p_action in ('attendance','attendees') then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  if p_action='attendance' then
   if not (p_input ? 'status') or (p_input->>'status' is not null and p_input->>'status' not in ('interested','going')) then raise invalid_parameter_value;end if;
   if p_input->>'status' is null then
    delete from public.creator_interests where post_id=item_id and member_id=p_owner;
   else
    insert into public.creator_interests(post_id,member_id,status,creator_roles,public_visible)
    values(item_id,p_owner,p_input->>'status',array(select jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb))),true)
    on conflict(post_id,member_id) do update set status=excluded.status,creator_roles=excluded.creator_roles,public_visible=true;
   end if;
   return jsonb_build_object('ok',true);
  end if;
  if p_input->>'status' is null or p_input->>'status' not in ('interested','going') then raise invalid_parameter_value;end if;
  select jsonb_build_object(
   'interested_count',count(*) filter(where i.status='interested'),
   'going_count',count(*) filter(where i.status='going')) into result
   from public.creator_interests i join public.profiles a on a.id=i.member_id and a.is_active where i.post_id=item_id;
  result=result||jsonb_build_object('my_status',(select status from public.creator_interests where post_id=item_id and member_id=p_owner),
   'my_roles',coalesce((select to_jsonb(creator_roles) from public.creator_interests where post_id=item_id and member_id=p_owner),'[]'::jsonb));
  return result||jsonb_build_object('members',coalesce((select jsonb_agg(to_jsonb(r)) from (
   select a.id,a.nickname,i.creator_roles from public.creator_interests i join public.profiles a on a.id=i.member_id and a.is_active
   where i.post_id=item_id and i.status=p_input->>'status' and i.public_visible
   order by a.nickname,a.id limit 21 offset offset_value
  ) r),'[]'::jsonb));
 end if;
 if p_action='get' then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  select to_jsonb(p)||jsonb_build_object('nickname',a.nickname) into result from public.creator_posts p join public.profiles a on a.id=p.author_id where p.id=item_id;
  return result;
 end if;
 if p_action='edit' then
  if target.category='event' and p_input->>'category'<>'event' then raise exception using errcode='23514',message='EVENT_HUB_CATEGORY';end if;
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),creator_roles=roles,brand_name=trim(coalesce(p_input->>'brand_name','')),event_name=trim(coalesce(p_input->>'event_name','')),event_mode=coalesce(p_input->>'event_mode','unspecified'),event_post_id=(p_input->>'event_post_id')::uuid,availability=coalesce(p_input->>'availability',''),content_type=coalesce(p_input->>'content_type',''),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.creator_roles,c.kind,c.needs,c.can_offer,c.availability,c.work_url,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted and (p_input->>'kind' is null or c.kind=p_input->>'kind') and (p_input->>'need' is null or p_input->>'need'=any(c.needs)) and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(c.creator_roles)) order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  if coalesce(p_input->>'kind','discussion')<>'discussion' and target.category<>'event' then raise invalid_parameter_value;end if;
  insert into public.creator_comments(id,post_id,author_id,content,creator_roles,kind,needs,can_offer,availability,work_url) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content'),roles,coalesce(p_input->>'kind','discussion'),array(select jsonb_array_elements_text(coalesce(p_input->'needs','[]'::jsonb))),coalesce(p_input->>'can_offer',''),coalesce(p_input->>'availability',''),coalesce(p_input->>'work_url','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests(post_id,member_id) values(item_id,p_owner) on conflict do nothing;
  else delete from public.creator_interests where post_id=item_id and member_id=p_owner;end if;
 elsif p_action='report' then
  insert into public.creator_reports(post_id,reporter_id,reason) values(item_id,p_owner,trim(p_input->>'reason')) on conflict(post_id,reporter_id) do update set reason=excluded.reason,resolved=false,created_at=now();
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.creator_forum(uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.creator_forum(uuid,text,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;
