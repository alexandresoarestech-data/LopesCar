-- =============================================================================
-- Garage Control — 0003 Manutenção preventiva, histórico e trocas de óleo
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Modelos de manutenção
-- Modelos globais (user_id nulo) NÃO trazem intervalos: intervalos dependem do
-- manual do fabricante. O usuário informa o intervalo e a fonte no plano.
-- -----------------------------------------------------------------------------
create table public.maintenance_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{2,60}$'),
  category text not null check (char_length(category) <= 60),
  component text not null check (char_length(component) <= 120),
  service_type public.service_type not null,
  criticality public.criticality not null default 'medium',
  rule_type public.maintenance_rule_type not null default 'interval',
  -- condição de aplicabilidade (ex.: 'timing_belt', 'sunroof', 'hydraulic_steering'); nulo = universal
  applicability text check (char_length(applicability) <= 60),
  default_interval_km integer check (default_interval_km > 0),
  default_interval_months smallint check (default_interval_months > 0),
  source_id uuid references public.technical_sources (id) on delete set null,
  guidance text check (char_length(guidance) <= 1000),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (user_id, code),
  -- intervalos padrão só são aceitos com fonte documental
  constraint templates_interval_needs_source check (
    (default_interval_km is null and default_interval_months is null) or source_id is not null
  )
);
create trigger trg_maintenance_templates_updated before update on public.maintenance_templates
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Plano de manutenção por veículo
-- -----------------------------------------------------------------------------
create table public.maintenance_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  template_id uuid references public.maintenance_templates (id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (char_length(category) <= 60),
  service_type public.service_type not null default 'replace',
  criticality public.criticality not null default 'medium',
  rule_type public.maintenance_rule_type not null default 'interval',
  is_oil_change boolean not null default false,
  interval_km integer check (interval_km > 0 and interval_km <= 500000),
  interval_months smallint check (interval_months > 0 and interval_months <= 240),
  usage_condition public.usage_condition not null default 'normal',
  source_id uuid references public.technical_sources (id) on delete set null,
  interval_source_note text check (char_length(interval_source_note) <= 300),
  estimated_cost_cents bigint check (estimated_cost_cents >= 0),
  -- histórico informado pelo usuário (serviço feito antes do uso do app)
  baseline_service_date date,
  baseline_service_km integer check (baseline_service_km >= 0), -- km efetivo
  -- campos DERIVADOS por trigger: o mais recente entre atendimentos e histórico-base
  history_known boolean not null default false,
  last_service_date date,
  last_service_km integer check (last_service_km >= 0), -- km efetivo
  last_record_id uuid,
  applicable boolean not null default true,
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  constraint plans_id_user_unique unique (id, user_id)
);
create index idx_maintenance_plans_vehicle on public.maintenance_plans (vehicle_id) where archived_at is null;
create trigger trg_maintenance_plans_updated before update on public.maintenance_plans
  for each row execute function public.set_updated_at();
create trigger trg_maintenance_plans_audit after insert or update or delete on public.maintenance_plans
  for each row execute function public.audit_row_change();

-- -----------------------------------------------------------------------------
-- Atendimentos (ordens de serviço)
-- -----------------------------------------------------------------------------
create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  kind public.maintenance_kind not null default 'preventive',
  service_date date not null,
  km integer not null check (km >= 0),
  effective_km integer not null check (effective_km >= 0),
  workshop_name text check (char_length(workshop_name) <= 120),
  favorite_store_id uuid,
  parts_cents bigint not null default 0 check (parts_cents >= 0),
  labor_cents bigint not null default 0 check (labor_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  total_cents bigint generated always as (parts_cents + labor_cents - discount_cents) stored,
  warranty_until date,
  warranty_km integer check (warranty_km > 0),
  next_service_note text check (char_length(next_service_note) <= 300),
  invoice_document_id uuid,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  constraint records_id_user_unique unique (id, user_id),
  constraint records_discount_le_total check (discount_cents <= parts_cents + labor_cents)
);
create index idx_maintenance_records_vehicle on public.maintenance_records (vehicle_id, service_date desc);
create trigger trg_maintenance_records_updated before update on public.maintenance_records
  for each row execute function public.set_updated_at();
create trigger trg_maintenance_records_audit after insert or update or delete on public.maintenance_records
  for each row execute function public.audit_row_change();

alter table public.maintenance_plans
  add constraint plans_last_record_fk foreign key (last_record_id) references public.maintenance_records (id) on delete set null;

-- Deriva o último serviço do plano: o mais recente entre os atendimentos
-- vinculados e o histórico-base. Qualquer UPDATE no plano re-deriva, inclusive o
-- SET NULL disparado pela exclusão de um atendimento.
create or replace function public.derive_plan_last_service()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_record record;
begin
  select r.id, r.service_date, r.effective_km into v_record
    from public.maintenance_record_items i
    join public.maintenance_records r on r.id = i.record_id
   where i.plan_id = new.id
   order by r.service_date desc, r.effective_km desc
   limit 1;

  if v_record.id is not null
     and (new.baseline_service_date is null or v_record.service_date >= new.baseline_service_date) then
    new.last_record_id := v_record.id;
    new.last_service_date := v_record.service_date;
    new.last_service_km := v_record.effective_km;
  else
    new.last_record_id := null;
    new.last_service_date := new.baseline_service_date;
    new.last_service_km := new.baseline_service_km;
  end if;
  new.history_known := new.last_service_date is not null or new.last_service_km is not null;
  return new;
end;
$$;
create trigger trg_maintenance_plans_derive before insert or update on public.maintenance_plans
  for each row execute function public.derive_plan_last_service();

create table public.maintenance_record_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  record_id uuid not null,
  plan_id uuid,
  description text not null check (char_length(description) between 2 and 200),
  service_type public.service_type not null default 'replace',
  created_at timestamptz not null default now(),
  foreign key (record_id, user_id) references public.maintenance_records (id, user_id) on delete cascade,
  foreign key (plan_id, user_id) references public.maintenance_plans (id, user_id) on delete set null (plan_id)
);
create index idx_record_items_record on public.maintenance_record_items (record_id);

create table public.maintenance_parts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  record_id uuid not null,
  name text not null check (char_length(name) between 2 and 120),
  brand text check (char_length(brand) <= 60),
  part_number text check (char_length(part_number) <= 60),
  quantity numeric(8, 2) not null default 1 check (quantity > 0),
  unit_cents bigint not null default 0 check (unit_cents >= 0),
  created_at timestamptz not null default now(),
  foreign key (record_id, user_id) references public.maintenance_records (id, user_id) on delete cascade
);
create index idx_parts_record on public.maintenance_parts (record_id);

create table public.oil_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  record_id uuid not null unique,
  oil_brand text check (char_length(oil_brand) <= 60),
  product_name text check (char_length(product_name) <= 120),
  sae_viscosity text check (sae_viscosity ~ '^[0-9]{1,2}W-?[0-9]{2}$'),
  api_class text check (char_length(api_class) <= 20),
  acea_class text check (char_length(acea_class) <= 20),
  oem_approval text check (char_length(oem_approval) <= 60),
  quantity_l numeric(4, 2) check (quantity_l > 0 and quantity_l < 30),
  oil_cost_cents bigint check (oil_cost_cents >= 0),
  filter_changed boolean not null default false,
  filter_brand text check (char_length(filter_brand) <= 60),
  filter_part_number text check (char_length(filter_part_number) <= 60),
  compatibility public.oil_compatibility not null default 'insufficient_information',
  compatibility_notes text check (char_length(compatibility_notes) <= 1000),
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  foreign key (record_id, user_id) references public.maintenance_records (id, user_id) on delete cascade
);
create index idx_oil_changes_vehicle on public.oil_changes (vehicle_id, created_at desc);

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.maintenance_templates enable row level security;
alter table public.maintenance_plans enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.maintenance_record_items enable row level security;
alter table public.maintenance_parts enable row level security;
alter table public.oil_changes enable row level security;

create policy templates_read on public.maintenance_templates for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy templates_insert_own on public.maintenance_templates for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy templates_update_own on public.maintenance_templates for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy templates_delete_own on public.maintenance_templates for delete to authenticated
  using (user_id = (select auth.uid()));

create policy plans_all_own on public.maintenance_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy records_all_own on public.maintenance_records for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy record_items_all_own on public.maintenance_record_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy parts_all_own on public.maintenance_parts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy oil_changes_all_own on public.oil_changes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
