-- =============================================================================
-- Garage Control — 0002 Veículos, catálogo, fontes técnicas e hodômetro
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Veículos
-- -----------------------------------------------------------------------------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 60),
  brand text not null check (char_length(brand) between 1 and 60),
  model text not null check (char_length(model) between 1 and 80),
  version text check (char_length(version) <= 120),
  body_type text check (char_length(body_type) <= 40),
  manufacture_year smallint check (manufacture_year between 1900 and 2100),
  model_year smallint check (model_year between 1900 and 2100),
  engine text check (char_length(engine) <= 60),
  engine_code text check (char_length(engine_code) <= 40),
  fuel_type public.fuel_type,
  transmission public.transmission_type,
  color text check (char_length(color) <= 40),
  plate text check (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  fipe_code text check (fipe_code ~ '^[0-9]{6}-[0-9]$'),
  catalog_provider text,
  catalog_reference text,
  optional_equipment text[] not null default '{}',
  -- current_km é mantido exclusivamente pelo histórico do hodômetro (trigger).
  current_km integer not null default 0 check (current_km >= 0),
  last_odometer_at timestamptz,
  odometer_segment smallint not null default 0 check (odometer_segment >= 0),
  -- km acumulados em hodômetros anteriores (substituição de painel)
  odometer_offset_km integer not null default 0 check (odometer_offset_km >= 0),
  acquisition_km integer check (acquisition_km >= 0),
  acquisition_date date,
  acquisition_value_cents bigint check (acquisition_value_cents >= 0),
  tank_capacity_l numeric(5, 1) check (tank_capacity_l > 0 and tank_capacity_l < 1000),
  main_photo_path text,
  usage_condition public.usage_condition not null default 'normal',
  notes text check (char_length(notes) <= 2000),
  is_demo boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicles_model_year_coherent check (
    manufacture_year is null or model_year is null or model_year between manufacture_year and manufacture_year + 1
  ),
  -- permite FKs compostas (id, user_id) nas tabelas filhas: impede vincular
  -- registros a veículos de outro usuário (proteção contra IDOR no banco).
  constraint vehicles_id_user_unique unique (id, user_id)
);
create index idx_vehicles_user on public.vehicles (user_id) where archived_at is null;
create trigger trg_vehicles_updated before update on public.vehicles
  for each row execute function public.set_updated_at();
create trigger trg_vehicles_audit after insert or update or delete on public.vehicles
  for each row execute function public.audit_row_change();

alter table public.user_settings
  add constraint user_settings_primary_vehicle_fk
  foreign key (primary_vehicle_id, user_id) references public.vehicles (id, user_id) on delete set null (primary_vehicle_id);

-- Proteção: current_km/segmento/offset só mudam via funções internas do hodômetro.
create or replace function public.guard_vehicle_odometer_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('gc.odometer_internal', true), '') <> '1' then
    new.current_km := old.current_km;
    new.last_odometer_at := old.last_odometer_at;
    new.odometer_segment := old.odometer_segment;
    new.odometer_offset_km := old.odometer_offset_km;
  end if;
  new.user_id := old.user_id; -- dono do veículo é imutável
  new.is_demo := old.is_demo;
  return new;
end;
$$;
create trigger trg_vehicles_guard before update on public.vehicles
  for each row execute function public.guard_vehicle_odometer_columns();

-- -----------------------------------------------------------------------------
-- Fotografias
-- -----------------------------------------------------------------------------
create table public.vehicle_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  storage_path text not null unique,
  caption text check (char_length(caption) <= 140),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade
);
create index idx_vehicle_photos_vehicle on public.vehicle_photos (vehicle_id, created_at desc);
create trigger trg_vehicle_photos_updated before update on public.vehicle_photos
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Catálogo veicular (cache compartilhado de provedor terceiro)
-- Escrita apenas pelo servidor (service role). Não é fonte de especificação técnica.
-- -----------------------------------------------------------------------------
create table public.vehicle_catalog (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_brand_id text not null,
  external_model_id text,
  external_year_id text,
  brand text not null,
  model text,
  model_year smallint,
  fuel text,
  fipe_code text,
  fetched_at timestamptz not null default now(),
  unique nulls not distinct (provider, external_brand_id, external_model_id, external_year_id)
);

-- -----------------------------------------------------------------------------
-- Fontes técnicas (base de conhecimento versionada)
-- user_id nulo = fonte global curada; user_id preenchido = fonte informada pelo usuário.
-- -----------------------------------------------------------------------------
create table public.technical_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  source_type public.source_type not null,
  title text not null check (char_length(title) between 3 and 200),
  publisher text check (char_length(publisher) <= 120),
  url text check (url ~* '^https://'),
  page text check (char_length(page) <= 40),
  document_edition text check (char_length(document_edition) <= 60),
  verified_at date,
  notes text check (char_length(notes) <= 2000),
  kb_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_technical_sources_user on public.technical_sources (user_id);
create trigger trg_technical_sources_updated before update on public.technical_sources
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Especificações técnicas por veículo (chave/valor tipado, com fonte e status)
-- -----------------------------------------------------------------------------
create table public.vehicle_specifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  spec_key text not null check (spec_key ~ '^[a-z0-9_.]{2,60}$'),
  label text not null check (char_length(label) <= 120),
  value text not null check (char_length(value) <= 500),
  unit text check (char_length(unit) <= 20),
  source_id uuid references public.technical_sources (id) on delete set null,
  status public.verification_status not null default 'unverified',
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  unique (vehicle_id, spec_key),
  -- só pode ser "verified" se houver fonte documental
  constraint vehicle_specs_verified_needs_source check (status <> 'verified' or source_id is not null)
);
create trigger trg_vehicle_specifications_updated before update on public.vehicle_specifications
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Especificações de lubrificante
-- user_id/vehicle_id nulos = entrada global da base de conhecimento (casada por
-- marca, modelo, código de motor e faixa de anos). Preenchidos = específico do veículo.
-- -----------------------------------------------------------------------------
create table public.oil_specifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  vehicle_id uuid,
  match_brand text,
  match_model text,
  match_engine_code text,
  match_engine text,
  match_year_from smallint,
  match_year_to smallint,
  sae_viscosity text check (sae_viscosity ~ '^[0-9]{1,2}W-?[0-9]{2}$'),
  api_class text check (char_length(api_class) <= 20),
  acea_class text check (char_length(acea_class) <= 20),
  oem_approval text check (char_length(oem_approval) <= 60),
  alternative_specs text[] not null default '{}',
  capacity_with_filter_l numeric(4, 2) check (capacity_with_filter_l > 0 and capacity_with_filter_l < 30),
  capacity_without_filter_l numeric(4, 2) check (capacity_without_filter_l > 0 and capacity_without_filter_l < 30),
  interval_km integer check (interval_km > 0),
  interval_months smallint check (interval_months > 0),
  severe_interval_km integer check (severe_interval_km > 0),
  severe_interval_months smallint check (severe_interval_months > 0),
  special_conditions text check (char_length(special_conditions) <= 2000),
  source_id uuid references public.technical_sources (id) on delete set null,
  source_page text check (char_length(source_page) <= 40),
  verified_at date,
  status public.verification_status not null default 'unverified',
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  constraint oil_specs_scope check (
    (user_id is null and vehicle_id is null and match_brand is not null and match_model is not null)
    or (user_id is not null and vehicle_id is not null)
  ),
  constraint oil_specs_verified_needs_source check (status <> 'verified' or source_id is not null)
);
create index idx_oil_specs_vehicle on public.oil_specifications (vehicle_id);
create index idx_oil_specs_match on public.oil_specifications (lower(match_brand), lower(match_model)) where vehicle_id is null;
create trigger trg_oil_specifications_updated before update on public.oil_specifications
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Hodômetro
-- -----------------------------------------------------------------------------
create table public.odometer_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  km integer not null check (km >= 0 and km <= 3000000),
  -- km efetivo = km do painel + km acumulados em painéis anteriores
  effective_km integer not null default 0,
  segment smallint not null default 0,
  recorded_at timestamptz not null default now(),
  source public.odometer_source not null default 'manual',
  status public.odometer_status not null default 'valid',
  corrects_log_id uuid references public.odometer_logs (id) on delete set null,
  photo_path text,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade
);
create index idx_odometer_vehicle_time on public.odometer_logs (vehicle_id, segment, recorded_at) where status = 'valid';
create trigger trg_odometer_logs_audit after insert or update or delete on public.odometer_logs
  for each row execute function public.audit_row_change();

-- Validação de coerência: dentro do mesmo segmento (mesmo painel), a
-- quilometragem não pode diminuir ao longo do tempo. Registros retroativos são
-- aceitos se estiverem entre o registro anterior e o posterior.
create or replace function public.validate_odometer_log()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_vehicle public.vehicles%rowtype;
  v_prev integer;
  v_next integer;
begin
  select * into v_vehicle from public.vehicles where id = new.vehicle_id;
  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if new.recorded_at > now() + interval '10 minutes' then
    raise exception 'ODOMETER_FUTURE_DATE' using errcode = 'P0001';
  end if;

  if coalesce(current_setting('gc.odometer_internal', true), '') <> '1' then
    new.segment := v_vehicle.odometer_segment;
    if new.source = 'odometer_replacement' then
      raise exception 'ODOMETER_REPLACEMENT_REQUIRES_FLOW' using errcode = 'P0001';
    end if;
  end if;

  -- km efetivo calculado pelo offset do segmento
  if new.segment = v_vehicle.odometer_segment then
    new.effective_km := new.km + v_vehicle.odometer_offset_km;
  else
    raise exception 'ODOMETER_SEGMENT_CLOSED' using errcode = 'P0001';
  end if;

  if new.status = 'valid' then
    select max(km) into v_prev from public.odometer_logs
     where vehicle_id = new.vehicle_id and segment = new.segment and status = 'valid'
       and recorded_at <= new.recorded_at and id <> new.id;
    select min(km) into v_next from public.odometer_logs
     where vehicle_id = new.vehicle_id and segment = new.segment and status = 'valid'
       and recorded_at > new.recorded_at and id <> new.id;

    if v_prev is not null and new.km < v_prev then
      raise exception 'ODOMETER_DECREASE:%', v_prev using errcode = 'P0001';
    end if;
    if v_next is not null and new.km > v_next then
      raise exception 'ODOMETER_RETROACTIVE_CONFLICT:%', v_next using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_odometer_validate before insert on public.odometer_logs
  for each row execute function public.validate_odometer_log();

-- Registros não são editados livremente: só a transição valid -> superseded
-- (fluxo de correção auditado). Demais alterações são bloqueadas.
create or replace function public.guard_odometer_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.km <> old.km or new.recorded_at <> old.recorded_at or new.vehicle_id <> old.vehicle_id
     or new.segment <> old.segment or new.user_id <> old.user_id then
    raise exception 'ODOMETER_IMMUTABLE' using errcode = 'P0001';
  end if;
  if old.status = 'superseded' and new.status = 'valid' then
    raise exception 'ODOMETER_IMMUTABLE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger trg_odometer_guard_update before update on public.odometer_logs
  for each row execute function public.guard_odometer_update();

-- Recalcula a quilometragem atual do veículo a partir do histórico validado.
create or replace function public.refresh_vehicle_odometer(p_vehicle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_segment smallint;
  v_km integer;
  v_at timestamptz;
begin
  select odometer_segment into v_segment from public.vehicles where id = p_vehicle_id;
  if not found then return; end if;

  select max(km), max(recorded_at) into v_km, v_at
    from public.odometer_logs
   where vehicle_id = p_vehicle_id and segment = v_segment and status = 'valid';

  perform set_config('gc.odometer_internal', '1', true);
  update public.vehicles
     set current_km = coalesce(v_km, 0), last_odometer_at = v_at
   where id = p_vehicle_id;
  perform set_config('gc.odometer_internal', '', true);
end;
$$;
revoke execute on function public.refresh_vehicle_odometer(uuid) from public, anon, authenticated;

create or replace function public.after_odometer_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_vehicle_odometer(coalesce(new.vehicle_id, old.vehicle_id));
  return null;
end;
$$;
create trigger trg_odometer_after after insert or update or delete on public.odometer_logs
  for each row execute function public.after_odometer_change();

-- Cria o registro inicial do hodômetro quando o veículo é cadastrado com km.
create or replace function public.create_initial_odometer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.odometer_logs (user_id, vehicle_id, km, source, recorded_at, notes)
  values (new.user_id, new.id, new.current_km, 'initial', now(), 'Quilometragem informada no cadastro');
  return null;
end;
$$;
create trigger trg_vehicle_initial_odometer after insert on public.vehicles
  for each row execute function public.create_initial_odometer();

-- Correção auditada: o registro original é preservado como "superseded".
create or replace function public.correct_odometer_log(p_log_id uuid, p_new_km integer, p_reason text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old public.odometer_logs%rowtype;
  v_new_id uuid;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'CORRECTION_REASON_REQUIRED' using errcode = 'P0001';
  end if;

  select * into v_old from public.odometer_logs where id = p_log_id and status = 'valid' for update;
  if not found then
    raise exception 'ODOMETER_LOG_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.odometer_logs set status = 'superseded' where id = p_log_id;

  insert into public.odometer_logs (user_id, vehicle_id, km, recorded_at, source, corrects_log_id, notes)
  values (v_old.user_id, v_old.vehicle_id, p_new_km, v_old.recorded_at, 'correction', v_old.id,
          left('Correção: ' || trim(p_reason), 500))
  returning id into v_new_id;

  return v_new_id;
end;
$$;

-- Substituição de hodômetro/painel: encerra o segmento atual e inicia um novo,
-- preservando a quilometragem efetiva acumulada.
create or replace function public.replace_odometer(
  p_vehicle_id uuid, p_old_final_km integer, p_new_initial_km integer, p_replaced_at timestamptz, p_notes text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_vehicle public.vehicles%rowtype;
begin
  select * into v_vehicle from public.vehicles where id = p_vehicle_id for update;
  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_old_final_km < v_vehicle.current_km then
    raise exception 'ODOMETER_DECREASE:%', v_vehicle.current_km using errcode = 'P0001';
  end if;
  if p_new_initial_km < 0 then
    raise exception 'INVALID_KM' using errcode = 'P0001';
  end if;

  -- leitura final do painel antigo
  insert into public.odometer_logs (user_id, vehicle_id, km, recorded_at, source, notes)
  values (v_vehicle.user_id, p_vehicle_id, p_old_final_km, p_replaced_at, 'manual', 'Leitura final antes da substituição do hodômetro');

  perform set_config('gc.odometer_internal', '1', true);
  update public.vehicles
     set odometer_segment = odometer_segment + 1,
         odometer_offset_km = odometer_offset_km + p_old_final_km - p_new_initial_km
   where id = p_vehicle_id;

  insert into public.odometer_logs (user_id, vehicle_id, km, segment, recorded_at, source, notes)
  values (v_vehicle.user_id, p_vehicle_id, p_new_initial_km, v_vehicle.odometer_segment + 1,
          p_replaced_at, 'odometer_replacement', left(coalesce(p_notes, 'Substituição de hodômetro'), 500));
  perform set_config('gc.odometer_internal', '', true);
end;
$$;

-- Garante um único veículo principal por usuário via user_settings.
create or replace function public.set_primary_vehicle(p_vehicle_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.user_settings set primary_vehicle_id = p_vehicle_id where user_id = auth.uid();
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.vehicles enable row level security;
alter table public.vehicle_photos enable row level security;
alter table public.vehicle_catalog enable row level security;
alter table public.technical_sources enable row level security;
alter table public.vehicle_specifications enable row level security;
alter table public.oil_specifications enable row level security;
alter table public.odometer_logs enable row level security;

create policy vehicles_all_own on public.vehicles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy vehicle_photos_all_own on public.vehicle_photos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy vehicle_catalog_read on public.vehicle_catalog for select to authenticated using (true);

create policy technical_sources_read on public.technical_sources for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy technical_sources_insert_own on public.technical_sources for insert to authenticated
  with check (user_id = (select auth.uid()) and source_type = 'user_provided');
create policy technical_sources_update_own on public.technical_sources for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and source_type = 'user_provided');
create policy technical_sources_delete_own on public.technical_sources for delete to authenticated
  using (user_id = (select auth.uid()));

create policy vehicle_specs_all_own on public.vehicle_specifications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy oil_specs_read on public.oil_specifications for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy oil_specs_write_own on public.oil_specifications for insert to authenticated
  with check (user_id = (select auth.uid()) and vehicle_id is not null);
create policy oil_specs_update_own on public.oil_specifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and vehicle_id is not null);
create policy oil_specs_delete_own on public.oil_specifications for delete to authenticated
  using (user_id = (select auth.uid()));

create policy odometer_select_own on public.odometer_logs for select to authenticated using (user_id = (select auth.uid()));
create policy odometer_insert_own on public.odometer_logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy odometer_update_own on public.odometer_logs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- sem DELETE: histórico preservado (exclusão só em cascata com o veículo)

revoke insert, update, delete on public.vehicle_catalog from anon, authenticated;
