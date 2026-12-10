-- =============================================================================
-- Garage Control — 0005 Lista de desejos, endereços, estabelecimentos, viagens,
-- documentos, garantias e notificações
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Endereços do usuário
-- -----------------------------------------------------------------------------
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 2 and 60),
  cep text not null check (cep ~ '^[0-9]{8}$'),
  street text check (char_length(street) <= 160),
  number text check (char_length(number) <= 20),
  complement text check (char_length(complement) <= 80),
  neighborhood text check (char_length(neighborhood) <= 100),
  city text not null check (char_length(city) <= 100),
  state text not null check (state ~ '^[A-Z]{2}$'),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  geocode_precision public.geocode_precision not null default 'none',
  geocoded_at timestamptz,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint addresses_coords_pair check ((latitude is null) = (longitude is null))
);
create unique index uq_addresses_default on public.addresses (user_id) where is_default;
create trigger trg_addresses_updated before update on public.addresses
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Estabelecimentos favoritos
-- Armazenamos o place_id (permitido pelos termos do Google) e dados curados
-- pelo próprio usuário. Detalhes do Google são reconsultados sob demanda.
-- -----------------------------------------------------------------------------
create table public.favorite_stores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null default 'manual' check (provider in ('google_places', 'manual')),
  place_id text check (char_length(place_id) <= 300),
  name text not null check (char_length(name) between 2 and 160),
  category text check (char_length(category) <= 60),
  address_text text check (char_length(address_text) <= 300),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  coords_fetched_at timestamptz,
  phone text check (char_length(phone) <= 30),
  whatsapp text check (whatsapp ~ '^[0-9]{10,13}$'),
  whatsapp_confirmed boolean not null default false,
  website text check (website ~* '^https?://'),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls distinct (user_id, provider, place_id),
  constraint favorite_stores_id_user_unique unique (id, user_id)
);
create trigger trg_favorite_stores_updated before update on public.favorite_stores
  for each row execute function public.set_updated_at();

alter table public.maintenance_records
  add constraint records_favorite_store_fk foreign key (favorite_store_id, user_id) references public.favorite_stores (id, user_id) on delete set null (favorite_store_id);
alter table public.fuel_logs
  add constraint fuel_favorite_store_fk foreign key (favorite_store_id, user_id) references public.favorite_stores (id, user_id) on delete set null (favorite_store_id);

-- -----------------------------------------------------------------------------
-- Lista de desejos / Meu Projeto
-- -----------------------------------------------------------------------------
create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (category in (
    'engine', 'mechanics', 'suspension', 'brakes', 'wheels_tires', 'car_audio', 'aesthetics',
    'lighting', 'interior', 'comfort', 'safety', 'accessories', 'maintenance'
  )),
  brand text check (char_length(brand) <= 60),
  product_model text check (char_length(product_model) <= 80),
  part_number text check (char_length(part_number) <= 60),
  oem_code text check (char_length(oem_code) <= 60),
  quantity integer not null default 1 check (quantity between 1 and 999),
  photo_path text,
  description text check (char_length(description) <= 2000),
  purchase_url text check (purchase_url ~* '^https?://'),
  estimated_price_cents bigint check (estimated_price_cents >= 0),
  estimated_installation_cents bigint check (estimated_installation_cents >= 0),
  confirmed_price_cents bigint check (confirmed_price_cents >= 0),
  paid_price_cents bigint check (paid_price_cents >= 0),
  priority public.priority_level not null default 'medium',
  target_date date,
  store_name text check (char_length(store_name) <= 120),
  favorite_store_id uuid,
  status public.wishlist_status not null default 'desired',
  compatibility public.compatibility_status not null default 'unverified',
  compatibility_source text check (char_length(compatibility_source) <= 300),
  compatible_vehicles text check (char_length(compatible_vehicles) <= 500),
  restrictions text check (char_length(restrictions) <= 1000),
  availability public.availability_status not null default 'not_checked',
  board_position integer not null default 0,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  foreign key (favorite_store_id, user_id) references public.favorite_stores (id, user_id) on delete set null (favorite_store_id),
  constraint wishlist_id_user_unique unique (id, user_id),
  -- "confirmado" exige fonte da compatibilidade
  constraint wishlist_confirmed_needs_source check (compatibility <> 'confirmed' or compatibility_source is not null)
);
create index idx_wishlist_vehicle on public.wishlist_items (vehicle_id, status);
create trigger trg_wishlist_items_updated before update on public.wishlist_items
  for each row execute function public.set_updated_at();

create table public.wishlist_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  store_name text not null check (char_length(store_name) between 2 and 120),
  favorite_store_id uuid,
  price_cents bigint check (price_cents >= 0),
  availability public.availability_status not null default 'awaiting_quote',
  quoted_at date not null default current_date,
  valid_until date,
  contact text check (char_length(contact) <= 120),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  foreign key (item_id, user_id) references public.wishlist_items (id, user_id) on delete cascade,
  foreign key (favorite_store_id, user_id) references public.favorite_stores (id, user_id) on delete set null (favorite_store_id)
);
create index idx_wishlist_quotes_item on public.wishlist_quotes (item_id);

-- -----------------------------------------------------------------------------
-- Viagens
-- -----------------------------------------------------------------------------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  name text not null check (char_length(name) between 2 and 120),
  origin_label text check (char_length(origin_label) <= 200),
  destination_label text not null check (char_length(destination_label) between 2 and 200),
  destination_latitude numeric(9, 6) check (destination_latitude between -90 and 90),
  destination_longitude numeric(9, 6) check (destination_longitude between -180 and 180),
  trip_date date not null,
  round_trip boolean not null default false,
  planned_distance_km numeric(8, 1) check (planned_distance_km > 0),
  actual_distance_km numeric(8, 1) check (actual_distance_km >= 0),
  start_km integer check (start_km >= 0),
  end_km integer check (end_km >= 0),
  consumption_kml numeric(5, 2) check (consumption_kml > 0 and consumption_kml < 100),
  fuel_price_mils integer check (fuel_price_mils > 0),
  tolls_cents bigint not null default 0 check (tolls_cents >= 0),
  parking_cents bigint not null default 0 check (parking_cents >= 0),
  other_cents bigint not null default 0 check (other_cents >= 0),
  status public.trip_status not null default 'planned',
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  constraint trips_id_user_unique unique (id, user_id),
  constraint trips_km_order check (end_km is null or start_km is null or end_km >= start_km),
  constraint trips_coords_pair check ((destination_latitude is null) = (destination_longitude is null))
);
create index idx_trips_vehicle on public.trips (vehicle_id, trip_date desc);
create trigger trg_trips_updated before update on public.trips
  for each row execute function public.set_updated_at();

create table public.trip_checklists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  item_key text not null check (item_key ~ '^[a-z0-9_]{2,40}$'),
  label text not null check (char_length(label) <= 160),
  checked boolean not null default false,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (trip_id, user_id) references public.trips (id, user_id) on delete cascade,
  unique (trip_id, item_key)
);

-- -----------------------------------------------------------------------------
-- Documentos (arquivos em bucket privado; acesso por URL assinada)
-- -----------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid,
  maintenance_record_id uuid,
  category public.document_category not null default 'other',
  title text not null check (char_length(title) between 2 and 160),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  issued_at date,
  expires_at date,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  foreign key (maintenance_record_id, user_id) references public.maintenance_records (id, user_id) on delete set null (maintenance_record_id),
  constraint documents_id_user_unique unique (id, user_id),
  constraint documents_dates check (expires_at is null or issued_at is null or expires_at >= issued_at)
);
create index idx_documents_user on public.documents (user_id, created_at desc);
create index idx_documents_expiry on public.documents (expires_at) where expires_at is not null;
create trigger trg_documents_updated before update on public.documents
  for each row execute function public.set_updated_at();

alter table public.maintenance_records
  add constraint records_invoice_fk foreign key (invoice_document_id, user_id) references public.documents (id, user_id) on delete set null (invoice_document_id);
alter table public.fuel_logs
  add constraint fuel_receipt_fk foreign key (receipt_document_id, user_id) references public.documents (id, user_id) on delete set null (receipt_document_id);
alter table public.expenses
  add constraint expenses_document_fk foreign key (document_id, user_id) references public.documents (id, user_id) on delete set null (document_id);

create table public.warranties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  maintenance_record_id uuid,
  document_id uuid,
  item_name text not null check (char_length(item_name) between 2 and 160),
  provider text check (char_length(provider) <= 120),
  start_date date not null,
  end_date date,
  end_km integer check (end_km > 0),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  foreign key (maintenance_record_id, user_id) references public.maintenance_records (id, user_id) on delete set null (maintenance_record_id),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete set null (document_id),
  constraint warranties_limit check (end_date is not null or end_km is not null),
  constraint warranties_dates check (end_date is null or end_date >= start_date)
);
create index idx_warranties_vehicle on public.warranties (vehicle_id, end_date);
create trigger trg_warranties_updated before update on public.warranties
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Notificações (idempotentes por dedupe_key)
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  vehicle_id uuid,
  type text not null check (type ~ '^[a-z_]{3,40}$'),
  severity public.notification_severity not null default 'info',
  title text not null check (char_length(title) <= 160),
  body text check (char_length(body) <= 1000),
  link text check (link ~ '^/'),
  dedupe_key text not null check (char_length(dedupe_key) <= 200),
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade,
  unique (user_id, dedupe_key)
);
create index idx_notifications_user_unread on public.notifications (user_id, created_at desc) where read_at is null;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.addresses enable row level security;
alter table public.favorite_stores enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.wishlist_quotes enable row level security;
alter table public.trips enable row level security;
alter table public.trip_checklists enable row level security;
alter table public.documents enable row level security;
alter table public.warranties enable row level security;
alter table public.notifications enable row level security;

create policy addresses_all_own on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy favorite_stores_all_own on public.favorite_stores for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy wishlist_items_all_own on public.wishlist_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy wishlist_quotes_all_own on public.wishlist_quotes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy trips_all_own on public.trips for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy trip_checklists_all_own on public.trip_checklists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy documents_all_own on public.documents for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy warranties_all_own on public.warranties for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Notificações: o usuário lê e marca como lida; criação via função idempotente
-- (usuário) ou service role (cron).
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_insert_own on public.notifications for insert to authenticated
  with check (user_id = (select auth.uid()));
