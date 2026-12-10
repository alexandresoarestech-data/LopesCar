-- =============================================================================
-- Garage Control — 0001 Fundação
-- Extensões, tipos enumerados, funções utilitárias, perfis, configurações,
-- preferências de notificação e auditoria.
--
-- Convenções:
--   * UUID como PK (gen_random_uuid()).
--   * Valores monetários em centavos (bigint) — nunca float.
--   * Quilometragem em inteiros (km).
--   * Timestamps em timestamptz (UTC); apresentação em America/Sao_Paulo.
--   * user_id em toda tabela privada, com default auth.uid() e RLS.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Tipos enumerados
-- -----------------------------------------------------------------------------
create type public.fuel_type as enum ('gasoline', 'ethanol', 'flex', 'diesel', 'cng', 'hybrid', 'electric', 'other');
create type public.transmission_type as enum ('manual', 'automatic', 'cvt', 'automated_manual', 'dct', 'other');
create type public.odometer_source as enum ('initial', 'manual', 'maintenance', 'fuel', 'trip', 'ocr_confirmed', 'correction', 'odometer_replacement');
create type public.odometer_status as enum ('valid', 'superseded');
create type public.usage_condition as enum ('normal', 'severe');
create type public.service_type as enum ('replace', 'inspect', 'adjust', 'clean', 'lubricate', 'test', 'other');
create type public.criticality as enum ('low', 'medium', 'high', 'critical');
create type public.maintenance_rule_type as enum ('interval', 'inspection');
create type public.maintenance_kind as enum ('preventive', 'corrective');
create type public.source_type as enum ('owner_manual', 'manufacturer_doc', 'technical_bulletin', 'lubricant_catalog', 'user_provided', 'other');
create type public.verification_status as enum ('verified', 'unverified', 'conflicting', 'not_found');
create type public.oil_compatibility as enum ('documented_compatible', 'possible_incompatibility', 'insufficient_information');
create type public.expense_source as enum ('manual', 'maintenance', 'fuel', 'wishlist', 'trip', 'recurring');
create type public.recurrence as enum ('none', 'monthly', 'yearly');
create type public.wishlist_status as enum ('desired', 'researching', 'quoting', 'awaiting_purchase', 'purchased', 'awaiting_installation', 'installed', 'cancelled');
create type public.priority_level as enum ('low', 'medium', 'high', 'urgent');
create type public.compatibility_status as enum ('unverified', 'confirmed', 'partial', 'incompatible');
create type public.availability_status as enum ('not_checked', 'awaiting_quote', 'confirmed', 'unavailable');
create type public.geocode_precision as enum ('exact', 'approximate', 'manual', 'none');
create type public.trip_status as enum ('planned', 'in_progress', 'completed', 'cancelled');
create type public.document_category as enum ('owner_manual', 'invoice', 'maintenance_receipt', 'vehicle_document', 'insurance_policy', 'part_warranty', 'payment_receipt', 'service_photo', 'other');
create type public.notification_severity as enum ('info', 'warning', 'critical');

-- -----------------------------------------------------------------------------
-- Funções utilitárias
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfis
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Configurações do usuário
-- (primary_vehicle_id recebe FK após a criação de vehicles — migration 0002)
-- -----------------------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  primary_vehicle_id uuid,
  timezone text not null default 'America/Sao_Paulo',
  currency text not null default 'BRL' check (currency = 'BRL'),
  default_usage_condition public.usage_condition not null default 'normal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_user_settings_updated before update on public.user_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Preferências de notificação
-- Os limites de alerta são parâmetros de notificação, NÃO intervalos técnicos.
-- -----------------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  push_enabled boolean not null default false,
  km_thresholds integer[] not null default '{1000,500,100}',
  day_thresholds integer[] not null default '{30,7}',
  odometer_stale_days integer not null default 30 check (odometer_stale_days between 1 and 365),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint km_thresholds_positive check (0 < all (km_thresholds)),
  constraint day_thresholds_positive check (0 < all (day_thresholds))
);
create trigger trg_notification_preferences_updated before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- Provisiona perfil, configurações e preferências quando um usuário é criado.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)), 80))
  on conflict (id) do nothing;

  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.notification_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Auditoria
-- Gravação exclusiva por trigger (security definer); usuário só lê os próprios.
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entity text not null,
  entity_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index idx_audit_logs_user_entity on public.audit_logs (user_id, entity, entity_id, created_at desc);

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_user := old.user_id; v_id := old.id;
  else
    v_user := new.user_id; v_id := new.id;
  end if;

  insert into public.audit_logs (user_id, entity, entity_id, action, before_data, after_data)
  values (
    v_user,
    tg_table_name,
    v_id,
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

-- -----------------------------------------------------------------------------
-- Rate limiting no banco (funciona em ambiente serverless sem Redis)
-- -----------------------------------------------------------------------------
create table public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (user_id, bucket, window_start)
);

create or replace function public.consume_rate_limit(p_bucket text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_window timestamptz;
  v_count integer;
begin
  if v_user is null then
    return false;
  end if;
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit parameters';
  end if;

  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits (user_id, bucket, window_start, request_count)
  values (v_user, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start)
  do update set request_count = public.rate_limits.request_count + 1
  returning request_count into v_count;

  -- limpeza oportunista de janelas antigas do próprio usuário
  delete from public.rate_limits
   where user_id = v_user and window_start < now() - interval '1 day';

  return v_count <= p_limit;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy user_settings_select_own on public.user_settings for select to authenticated using (user_id = (select auth.uid()));
create policy user_settings_update_own on public.user_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy notif_prefs_select_own on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy notif_prefs_update_own on public.notification_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy audit_logs_select_own on public.audit_logs for select to authenticated using (user_id = (select auth.uid()));
-- rate_limits: sem políticas → acesso apenas via consume_rate_limit (security definer).

revoke all on public.rate_limits from anon, authenticated;
revoke insert, update, delete on public.audit_logs from anon, authenticated;
