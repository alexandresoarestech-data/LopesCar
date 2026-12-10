-- =============================================================================
-- Garage Control — 0004 Financeiro, abastecimentos e operações atômicas
-- =============================================================================

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(name) between 2 and 60),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_improvement boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, code)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  description text not null check (char_length(description) between 2 and 200),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents < 100000000000),
  expense_date date not null,
  payment_method text check (char_length(payment_method) <= 40),
  source public.expense_source not null default 'manual',
  -- id do registro de origem (manutenção, abastecimento, item da lista de desejos...)
  source_id uuid,
  recurrence public.recurrence not null default 'none',
  recurrence_parent_id uuid references public.expenses (id) on delete set null,
  occurrence_month date,
  document_id uuid,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  -- evita duplicidade: uma despesa por registro de origem
  constraint expenses_unique_source unique (source, source_id),
  constraint expenses_unique_occurrence unique (recurrence_parent_id, occurrence_month),
  constraint expenses_source_needs_id check (source in ('manual') or source_id is not null or source = 'recurring')
);
create index idx_expenses_vehicle_date on public.expenses (vehicle_id, expense_date desc);
create index idx_expenses_user_date on public.expenses (user_id, expense_date desc);
create trigger trg_expenses_updated before update on public.expenses
  for each row execute function public.set_updated_at();
create trigger trg_expenses_audit after insert or update or delete on public.expenses
  for each row execute function public.audit_row_change();

create table public.monthly_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid,
  month date not null check (extract(day from month) = 1),
  amount_cents bigint not null check (amount_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  unique nulls not distinct (user_id, vehicle_id, month)
);
create trigger trg_monthly_budgets_updated before update on public.monthly_budgets
  for each row execute function public.set_updated_at();

create table public.fuel_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  fueled_at timestamptz not null,
  km integer not null check (km >= 0),
  effective_km integer not null check (effective_km >= 0),
  station_name text check (char_length(station_name) <= 120),
  favorite_store_id uuid,
  fuel_type public.fuel_type not null,
  liters numeric(7, 3) not null check (liters > 0 and liters < 1000),
  -- preço por litro em milésimos de real (R$ 6,299 = 6299)
  price_per_liter_mils integer not null check (price_per_liter_mils > 0 and price_per_liter_mils < 100000),
  total_cents bigint not null check (total_cents > 0),
  full_tank boolean not null default true,
  payment_method text check (char_length(payment_method) <= 40),
  receipt_document_id uuid,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade
);
create index idx_fuel_logs_vehicle on public.fuel_logs (vehicle_id, effective_km);
create trigger trg_fuel_logs_updated before update on public.fuel_logs
  for each row execute function public.set_updated_at();
create trigger trg_fuel_logs_audit after insert or update or delete on public.fuel_logs
  for each row execute function public.audit_row_change();

-- -----------------------------------------------------------------------------
-- Sincronização despesa <-> origem (sem duplicidade e sem órfãos)
-- -----------------------------------------------------------------------------
create or replace function public.sync_source_expense()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source public.expense_source := tg_argv[0]::public.expense_source;
  v_amount bigint;
begin
  if tg_op = 'DELETE' then
    delete from public.expenses where source = v_source and source_id = old.id;
    return old;
  end if;

  -- maintenance_records e fuel_logs expõem total_cents
  v_amount := new.total_cents;

  if v_amount <= 0 then
    delete from public.expenses where source = v_source and source_id = new.id;
  else
    update public.expenses set amount_cents = v_amount
     where source = v_source and source_id = new.id and amount_cents <> v_amount;
  end if;
  return new;
end;
$$;

create trigger trg_maintenance_records_expense_sync after update of parts_cents, labor_cents, discount_cents or delete
  on public.maintenance_records for each row execute function public.sync_source_expense('maintenance');
create trigger trg_fuel_logs_expense_sync after update of total_cents or delete
  on public.fuel_logs for each row execute function public.sync_source_expense('fuel');

-- Re-deriva o último serviço dos planos afetados (ver derive_plan_last_service).
create or replace function public.touch_maintenance_plan(p_plan_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.maintenance_plans set updated_at = now() where id = p_plan_id;
$$;

create or replace function public.after_record_item_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'UPDATE') and old.plan_id is not null then
    perform public.touch_maintenance_plan(old.plan_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.plan_id is not null then
    perform public.touch_maintenance_plan(new.plan_id);
  end if;
  return null;
end;
$$;
create trigger trg_record_items_after_change after insert or update or delete on public.maintenance_record_items
  for each row execute function public.after_record_item_change();

-- Data/km de um atendimento alterados: re-deriva os planos vinculados.
create or replace function public.after_record_date_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.maintenance_plans p set updated_at = now()
   where p.id in (select i.plan_id from public.maintenance_record_items i where i.record_id = new.id and i.plan_id is not null);
  return null;
end;
$$;
create trigger trg_records_after_date_change after update of service_date, effective_km on public.maintenance_records
  for each row execute function public.after_record_date_change();

-- -----------------------------------------------------------------------------
-- Insere leitura do hodômetro derivada de outro registro, se for nova.
-- -----------------------------------------------------------------------------
create or replace function public.ingest_odometer_reading(
  p_vehicle_id uuid, p_km integer, p_at timestamptz, p_source public.odometer_source, p_note text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_vehicle public.vehicles%rowtype;
begin
  select * into v_vehicle from public.vehicles where id = p_vehicle_id;
  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_km > v_vehicle.current_km then
    insert into public.odometer_logs (user_id, vehicle_id, km, recorded_at, source, notes)
    values (v_vehicle.user_id, p_vehicle_id, p_km, p_at, p_source, left(p_note, 500));
  end if;
  return p_km + v_vehicle.odometer_offset_km;
end;
$$;

create or replace function public.category_id_by_code(p_code text)
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select id from public.expense_categories
   where code = p_code and (user_id is null or user_id = auth.uid())
   order by user_id nulls last
   limit 1
$$;

-- -----------------------------------------------------------------------------
-- Registro atômico de atendimento: atendimento + serviços + peças + troca de
-- óleo + atualização dos ciclos + despesa + leitura do hodômetro.
-- SECURITY INVOKER: RLS e FKs compostas continuam valendo.
-- -----------------------------------------------------------------------------
create or replace function public.register_maintenance(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_vehicle_id uuid := (p ->> 'vehicle_id')::uuid;
  v_date date := (p ->> 'service_date')::date;
  v_km integer := (p ->> 'km')::integer;
  v_effective integer;
  v_record_id uuid;
  v_item jsonb;
  v_part jsonb;
  v_oil jsonb := p -> 'oil_change';
  v_plan_id uuid;
  v_total bigint;
  v_kind public.maintenance_kind := coalesce(p ->> 'kind', 'preventive')::public.maintenance_kind;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_date > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'FUTURE_SERVICE_DATE' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then
    raise exception 'ITEMS_REQUIRED' using errcode = 'P0001';
  end if;

  v_effective := public.ingest_odometer_reading(
    v_vehicle_id, v_km,
    case when v_date = (now() at time zone 'America/Sao_Paulo')::date then now()
         else (v_date::timestamp + time '12:00') at time zone 'America/Sao_Paulo' end,
    'maintenance', 'Leitura registrada em atendimento de manutenção'
  );

  insert into public.maintenance_records (
    user_id, vehicle_id, kind, service_date, km, effective_km, workshop_name, favorite_store_id,
    parts_cents, labor_cents, discount_cents, warranty_until, warranty_km, next_service_note, notes
  ) values (
    v_user, v_vehicle_id, v_kind, v_date, v_km, v_effective, nullif(p ->> 'workshop_name', ''),
    nullif(p ->> 'favorite_store_id', '')::uuid,
    coalesce((p ->> 'parts_cents')::bigint, 0), coalesce((p ->> 'labor_cents')::bigint, 0),
    coalesce((p ->> 'discount_cents')::bigint, 0), nullif(p ->> 'warranty_until', '')::date,
    nullif(p ->> 'warranty_km', '')::integer, nullif(p ->> 'next_service_note', ''), nullif(p ->> 'notes', '')
  ) returning id, total_cents into v_record_id, v_total;

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    v_plan_id := nullif(v_item ->> 'plan_id', '')::uuid;
    if v_plan_id is not null and not exists (
      select 1 from public.maintenance_plans where id = v_plan_id and vehicle_id = v_vehicle_id
    ) then
      raise exception 'PLAN_VEHICLE_MISMATCH' using errcode = 'P0001';
    end if;

    insert into public.maintenance_record_items (user_id, record_id, plan_id, description, service_type)
    values (v_user, v_record_id, v_plan_id, v_item ->> 'description',
            coalesce(v_item ->> 'service_type', 'replace')::public.service_type);
  end loop;

  for v_part in select * from jsonb_array_elements(coalesce(p -> 'parts', '[]'::jsonb)) loop
    insert into public.maintenance_parts (user_id, record_id, name, brand, part_number, quantity, unit_cents)
    values (v_user, v_record_id, v_part ->> 'name', nullif(v_part ->> 'brand', ''),
            nullif(v_part ->> 'part_number', ''), coalesce((v_part ->> 'quantity')::numeric, 1),
            coalesce((v_part ->> 'unit_cents')::bigint, 0));
  end loop;

  if v_oil is not null and jsonb_typeof(v_oil) = 'object' then
    insert into public.oil_changes (
      user_id, vehicle_id, record_id, oil_brand, product_name, sae_viscosity, api_class, acea_class,
      oem_approval, quantity_l, oil_cost_cents, filter_changed, filter_brand, filter_part_number,
      compatibility, compatibility_notes
    ) values (
      v_user, v_vehicle_id, v_record_id, nullif(v_oil ->> 'oil_brand', ''), nullif(v_oil ->> 'product_name', ''),
      nullif(upper(v_oil ->> 'sae_viscosity'), ''), nullif(v_oil ->> 'api_class', ''), nullif(v_oil ->> 'acea_class', ''),
      nullif(v_oil ->> 'oem_approval', ''), nullif(v_oil ->> 'quantity_l', '')::numeric,
      nullif(v_oil ->> 'oil_cost_cents', '')::bigint, coalesce((v_oil ->> 'filter_changed')::boolean, false),
      nullif(v_oil ->> 'filter_brand', ''), nullif(v_oil ->> 'filter_part_number', ''),
      coalesce(v_oil ->> 'compatibility', 'insufficient_information')::public.oil_compatibility,
      nullif(v_oil ->> 'compatibility_notes', '')
    );
  end if;

  if v_total > 0 and coalesce((p ->> 'create_expense')::boolean, true) then
    insert into public.expenses (user_id, vehicle_id, category_id, description, amount_cents, expense_date, source, source_id)
    values (
      v_user, v_vehicle_id,
      public.category_id_by_code(case when v_kind = 'corrective' then 'maintenance_corrective' else 'maintenance_preventive' end),
      left('Manutenção: ' || coalesce(nullif(p ->> 'workshop_name', ''), (p -> 'items' -> 0 ->> 'description')), 200),
      v_total, v_date, 'maintenance', v_record_id
    );
  end if;

  return v_record_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Registro atômico de abastecimento: abastecimento + despesa + hodômetro.
-- -----------------------------------------------------------------------------
create or replace function public.register_fuel_log(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_vehicle_id uuid := (p ->> 'vehicle_id')::uuid;
  v_at timestamptz := (p ->> 'fueled_at')::timestamptz;
  v_km integer := (p ->> 'km')::integer;
  v_effective integer;
  v_id uuid;
  v_total bigint := (p ->> 'total_cents')::bigint;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_at > now() + interval '10 minutes' then
    raise exception 'FUTURE_DATE' using errcode = 'P0001';
  end if;

  v_effective := public.ingest_odometer_reading(v_vehicle_id, v_km, v_at, 'fuel', 'Leitura registrada no abastecimento');

  insert into public.fuel_logs (
    user_id, vehicle_id, fueled_at, km, effective_km, station_name, favorite_store_id, fuel_type, liters,
    price_per_liter_mils, total_cents, full_tank, payment_method, notes
  ) values (
    v_user, v_vehicle_id, v_at, v_km, v_effective, nullif(p ->> 'station_name', ''),
    nullif(p ->> 'favorite_store_id', '')::uuid, (p ->> 'fuel_type')::public.fuel_type,
    (p ->> 'liters')::numeric, (p ->> 'price_per_liter_mils')::integer, v_total,
    coalesce((p ->> 'full_tank')::boolean, true), nullif(p ->> 'payment_method', ''), nullif(p ->> 'notes', '')
  ) returning id into v_id;

  insert into public.expenses (user_id, vehicle_id, category_id, description, amount_cents, expense_date, payment_method, source, source_id)
  values (
    v_user, v_vehicle_id, public.category_id_by_code('fuel'),
    left('Abastecimento' || coalesce(' — ' || nullif(p ->> 'station_name', ''), ''), 200),
    v_total, (v_at at time zone 'America/Sao_Paulo')::date, nullif(p ->> 'payment_method', ''), 'fuel', v_id
  );

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.monthly_budgets enable row level security;
alter table public.fuel_logs enable row level security;

create policy categories_read on public.expense_categories for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy categories_insert_own on public.expense_categories for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy categories_update_own on public.expense_categories for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy categories_delete_own on public.expense_categories for delete to authenticated
  using (user_id = (select auth.uid()));

create policy expenses_all_own on public.expenses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy budgets_all_own on public.monthly_budgets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy fuel_logs_all_own on public.fuel_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
