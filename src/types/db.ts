/**
 * Tipos das linhas do banco (espelham supabase/migrations). Mantenha em sincronia
 * ao alterar o schema. Valores monetários em centavos; km em inteiros.
 */
export type FuelType = "gasoline" | "ethanol" | "flex" | "diesel" | "cng" | "hybrid" | "electric" | "other";
export type Transmission = "manual" | "automatic" | "cvt" | "automated_manual" | "dct" | "other";
export type Criticality = "low" | "medium" | "high" | "critical";
export type ServiceType = "replace" | "inspect" | "adjust" | "clean" | "lubricate" | "test" | "other";
export type RuleType = "interval" | "inspection";
export type UsageCondition = "normal" | "severe";
export type VerificationStatus = "verified" | "unverified" | "conflicting" | "not_found";
export type OilCompatibilityDb = "documented_compatible" | "possible_incompatibility" | "insufficient_information";
export type WishlistStatus =
  | "desired" | "researching" | "quoting" | "awaiting_purchase" | "purchased" | "awaiting_installation" | "installed" | "cancelled";
export type Priority = "low" | "medium" | "high" | "urgent";
export type CompatibilityStatus = "unverified" | "confirmed" | "partial" | "incompatible";
export type AvailabilityStatus = "not_checked" | "awaiting_quote" | "confirmed" | "unavailable";
export type GeocodePrecision = "exact" | "approximate" | "manual" | "none";
export type DocumentCategory =
  | "owner_manual" | "invoice" | "maintenance_receipt" | "vehicle_document" | "insurance_policy"
  | "part_warranty" | "payment_receipt" | "service_photo" | "other";
export type TripStatus = "planned" | "in_progress" | "completed" | "cancelled";
export type OdometerSource =
  | "initial" | "manual" | "maintenance" | "fuel" | "trip" | "ocr_confirmed" | "correction" | "odometer_replacement";

export interface VehicleRow {
  id: string;
  user_id: string;
  nickname: string;
  brand: string;
  model: string;
  version: string | null;
  body_type: string | null;
  manufacture_year: number | null;
  model_year: number | null;
  engine: string | null;
  engine_code: string | null;
  fuel_type: FuelType | null;
  transmission: Transmission | null;
  color: string | null;
  plate: string | null;
  fipe_code: string | null;
  catalog_provider: string | null;
  catalog_reference: string | null;
  optional_equipment: string[];
  current_km: number;
  last_odometer_at: string | null;
  odometer_segment: number;
  odometer_offset_km: number;
  acquisition_km: number | null;
  acquisition_date: string | null;
  acquisition_value_cents: number | null;
  tank_capacity_l: number | null;
  main_photo_path: string | null;
  usage_condition: UsageCondition;
  notes: string | null;
  is_demo: boolean;
  archived_at: string | null;
  created_at: string;
}

export interface OdometerLogRow {
  id: string;
  vehicle_id: string;
  km: number;
  effective_km: number;
  segment: number;
  recorded_at: string;
  source: OdometerSource;
  status: "valid" | "superseded";
  corrects_log_id: string | null;
  photo_path: string | null;
  notes: string | null;
  created_at: string;
}

export interface MaintenancePlanRow {
  id: string;
  vehicle_id: string;
  template_id: string | null;
  name: string;
  category: string;
  service_type: ServiceType;
  criticality: Criticality;
  rule_type: RuleType;
  is_oil_change: boolean;
  interval_km: number | null;
  interval_months: number | null;
  usage_condition: UsageCondition;
  source_id: string | null;
  interval_source_note: string | null;
  estimated_cost_cents: number | null;
  baseline_service_date: string | null;
  baseline_service_km: number | null;
  history_known: boolean;
  last_service_date: string | null;
  last_service_km: number | null;
  last_record_id: string | null;
  applicable: boolean;
  notes: string | null;
  archived_at: string | null;
}

export interface MaintenanceRecordRow {
  id: string;
  vehicle_id: string;
  kind: "preventive" | "corrective";
  service_date: string;
  km: number;
  effective_km: number;
  workshop_name: string | null;
  parts_cents: number;
  labor_cents: number;
  discount_cents: number;
  total_cents: number;
  warranty_until: string | null;
  warranty_km: number | null;
  next_service_note: string | null;
  invoice_document_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface OilSpecRow {
  id: string;
  user_id: string | null;
  vehicle_id: string | null;
  sae_viscosity: string | null;
  api_class: string | null;
  acea_class: string | null;
  oem_approval: string | null;
  alternative_specs: string[];
  capacity_with_filter_l: number | null;
  capacity_without_filter_l: number | null;
  interval_km: number | null;
  interval_months: number | null;
  severe_interval_km: number | null;
  severe_interval_months: number | null;
  special_conditions: string | null;
  source_id: string | null;
  source_page: string | null;
  verified_at: string | null;
  status: VerificationStatus;
  notes: string | null;
}

export interface TechnicalSourceRow {
  id: string;
  user_id: string | null;
  source_type: "owner_manual" | "manufacturer_doc" | "technical_bulletin" | "lubricant_catalog" | "user_provided" | "other";
  title: string;
  publisher: string | null;
  url: string | null;
  page: string | null;
  verified_at: string | null;
}

export interface OilChangeRow {
  id: string;
  record_id: string;
  oil_brand: string | null;
  product_name: string | null;
  sae_viscosity: string | null;
  api_class: string | null;
  acea_class: string | null;
  oem_approval: string | null;
  quantity_l: number | null;
  filter_changed: boolean;
  filter_brand: string | null;
  filter_part_number: string | null;
  compatibility: OilCompatibilityDb;
  compatibility_notes: string | null;
  created_at: string;
}

export interface FuelLogRow {
  id: string;
  vehicle_id: string;
  fueled_at: string;
  km: number;
  effective_km: number;
  station_name: string | null;
  fuel_type: FuelType;
  liters: number;
  price_per_liter_mils: number;
  total_cents: number;
  full_tank: boolean;
  payment_method: string | null;
  notes: string | null;
}

export interface ExpenseCategoryRow {
  id: string;
  user_id: string | null;
  code: string;
  name: string;
  color: string | null;
  is_improvement: boolean;
  sort_order: number;
}

export interface ExpenseRow {
  id: string;
  vehicle_id: string;
  category_id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  payment_method: string | null;
  source: "manual" | "maintenance" | "fuel" | "wishlist" | "trip" | "recurring";
  source_id: string | null;
  recurrence: "none" | "monthly" | "yearly";
  notes: string | null;
}

export interface BudgetRow {
  id: string;
  vehicle_id: string | null;
  month: string;
  amount_cents: number;
}

export interface WishlistItemRow {
  id: string;
  vehicle_id: string;
  name: string;
  category: string;
  brand: string | null;
  product_model: string | null;
  part_number: string | null;
  oem_code: string | null;
  quantity: number;
  description: string | null;
  purchase_url: string | null;
  estimated_price_cents: number | null;
  estimated_installation_cents: number | null;
  confirmed_price_cents: number | null;
  paid_price_cents: number | null;
  priority: Priority;
  target_date: string | null;
  store_name: string | null;
  status: WishlistStatus;
  compatibility: CompatibilityStatus;
  compatibility_source: string | null;
  compatible_vehicles: string | null;
  restrictions: string | null;
  availability: AvailabilityStatus;
  board_position: number;
  notes: string | null;
  created_at: string;
}

export interface AddressRow {
  id: string;
  label: string;
  cep: string;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  geocode_precision: GeocodePrecision;
  is_default: boolean;
}

export interface FavoriteStoreRow {
  id: string;
  provider: "google_places" | "manual";
  place_id: string | null;
  name: string;
  category: string | null;
  address_text: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  whatsapp: string | null;
  whatsapp_confirmed: boolean;
  website: string | null;
  notes: string | null;
}

export interface TripRow {
  id: string;
  vehicle_id: string;
  name: string;
  origin_label: string | null;
  destination_label: string;
  destination_latitude: number | null;
  destination_longitude: number | null;
  trip_date: string;
  round_trip: boolean;
  planned_distance_km: number | null;
  actual_distance_km: number | null;
  start_km: number | null;
  end_km: number | null;
  consumption_kml: number | null;
  fuel_price_mils: number | null;
  tolls_cents: number;
  parking_cents: number;
  other_cents: number;
  status: TripStatus;
  notes: string | null;
}

export interface TripChecklistRow {
  id: string;
  trip_id: string;
  item_key: string;
  label: string;
  checked: boolean;
}

export interface DocumentRow {
  id: string;
  vehicle_id: string | null;
  maintenance_record_id: string | null;
  category: DocumentCategory;
  title: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  issued_at: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface WarrantyRow {
  id: string;
  vehicle_id: string;
  maintenance_record_id: string | null;
  document_id: string | null;
  item_name: string;
  provider: string | null;
  start_date: string;
  end_date: string | null;
  end_km: number | null;
  notes: string | null;
}

export interface NotificationRow {
  id: string;
  vehicle_id: string | null;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string | null;
  link: string | null;
  dedupe_key: string;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreferencesRow {
  user_id: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  push_enabled: boolean;
  km_thresholds: number[];
  day_thresholds: number[];
  odometer_stale_days: number;
}
