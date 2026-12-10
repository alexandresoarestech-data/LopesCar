-- =============================================================================
-- Garage Control — 0007 Geração de plano de manutenção e veículo de demonstração
-- =============================================================================

-- Gera os itens do plano a partir dos modelos aplicáveis ao veículo.
-- Itens condicionais (ex.: correia dentada, ar-condicionado) só entram se o
-- equipamento estiver cadastrado no veículo — nunca são presumidos.
-- Nenhum intervalo é preenchido: o status inicial é "Necessita verificação".
create or replace function public.generate_maintenance_plan(p_vehicle_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_vehicle public.vehicles%rowtype;
  v_count integer;
begin
  select * into v_vehicle from public.vehicles where id = p_vehicle_id;
  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.maintenance_plans (
    user_id, vehicle_id, template_id, name, category, service_type, criticality, rule_type,
    is_oil_change, interval_km, interval_months, source_id, usage_condition, notes
  )
  select
    v_vehicle.user_id, v_vehicle.id, t.id, t.component, t.category, t.service_type, t.criticality, t.rule_type,
    t.code = 'engine_oil', t.default_interval_km, t.default_interval_months, t.source_id, v_vehicle.usage_condition, t.guidance
  from public.maintenance_templates t
  where (t.user_id is null or t.user_id = v_vehicle.user_id)
    and (
      t.applicability is null
      or t.applicability = any (v_vehicle.optional_equipment)
      or (t.applicability = 'manual_transmission' and v_vehicle.transmission = 'manual')
    )
    and not exists (
      select 1 from public.maintenance_plans p where p.vehicle_id = v_vehicle.id and p.template_id = t.id
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Veículo de demonstração
-- Volkswagen T-Cross 1.5 250 TSI Highline 2025, com teto solar.
-- Marcado como is_demo: a interface exibe o selo "Demonstração" e deixa claro
-- que quilometragem e abastecimentos são ilustrativos.
-- NÃO são presumidos: código do motor, especificação/capacidade de óleo,
-- capacidades de fluidos, intervalos de manutenção e cor.
-- -----------------------------------------------------------------------------
create or replace function public.create_demo_vehicle()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if exists (select 1 from public.vehicles where user_id = v_user and is_demo and archived_at is null) then
    raise exception 'DEMO_ALREADY_EXISTS' using errcode = 'P0001';
  end if;

  insert into public.vehicles (
    user_id, nickname, brand, model, version, body_type, manufacture_year, model_year, engine,
    fuel_type, transmission, optional_equipment, current_km, usage_condition, is_demo, notes
  ) values (
    v_user, 'Meu T-Cross', 'Volkswagen', 'T-Cross', 'Highline', 'SUV', 2025, 2025, '1.5 250 TSI',
    'flex', 'automatic', array['sunroof'], 8000, 'normal', true,
    'Veículo de demonstração. Quilometragem e abastecimentos são ilustrativos. '
    || 'ATENÇÃO À MOTORIZAÇÃO: a cilindrada 1.5 foi informada no cadastro, mas o catálogo FIPE de terceiros '
    || 'lista o "T-Cross Hig. 250 TSI" ano-modelo 2025 como 1.4 Flex automático. Confirme no CRLV ou no manual '
    || 'antes de usar qualquer especificação técnica. '
    || 'Código do motor, especificação de óleo e intervalos de manutenção NÃO foram presumidos: '
    || 'confirme no manual do proprietário Volkswagen da sua versão. A foto pode ser substituída.'
  ) returning id into v_id;

  -- histórico ilustrativo de hodômetro (anterior ao registro inicial)
  insert into public.odometer_logs (user_id, vehicle_id, km, recorded_at, source, notes) values
    (v_user, v_id, 5200, now() - interval '90 days', 'manual', 'Demonstração'),
    (v_user, v_id, 6150, now() - interval '60 days', 'manual', 'Demonstração'),
    (v_user, v_id, 7080, now() - interval '30 days', 'manual', 'Demonstração');

  -- abastecimentos ilustrativos (tanque cheio a tanque cheio)
  perform public.register_fuel_log(jsonb_build_object(
    'vehicle_id', v_id, 'fueled_at', (now() - interval '75 days')::text, 'km', 5650,
    'fuel_type', 'gasoline', 'liters', 38.2, 'price_per_liter_mils', 6190, 'total_cents', 23646,
    'full_tank', true, 'station_name', 'Posto (demonstração)', 'notes', 'Demonstração'));
  perform public.register_fuel_log(jsonb_build_object(
    'vehicle_id', v_id, 'fueled_at', (now() - interval '45 days')::text, 'km', 6560,
    'fuel_type', 'gasoline', 'liters', 41.0, 'price_per_liter_mils', 6250, 'total_cents', 25625,
    'full_tank', true, 'station_name', 'Posto (demonstração)', 'notes', 'Demonstração'));
  perform public.register_fuel_log(jsonb_build_object(
    'vehicle_id', v_id, 'fueled_at', (now() - interval '12 days')::text, 'km', 7620,
    'fuel_type', 'gasoline', 'liters', 44.6, 'price_per_liter_mils', 6290, 'total_cents', 28053,
    'full_tank', true, 'station_name', 'Posto (demonstração)', 'notes', 'Demonstração'));

  perform public.generate_maintenance_plan(v_id);

  -- itens ilustrativos na lista de desejos (preços estimados fictícios)
  insert into public.wishlist_items (user_id, vehicle_id, name, category, priority, status, estimated_price_cents, notes) values
    (v_user, v_id, 'Película de proteção solar', 'aesthetics', 'medium', 'researching', 60000, 'Demonstração — valor ilustrativo'),
    (v_user, v_id, 'Tapetes sob medida', 'interior', 'low', 'desired', 35000, 'Demonstração — valor ilustrativo');

  update public.user_settings set primary_vehicle_id = coalesce(primary_vehicle_id, v_id) where user_id = v_user;
  return v_id;
end;
$$;

revoke execute on function public.generate_maintenance_plan(uuid) from public, anon;
revoke execute on function public.create_demo_vehicle() from public, anon;
grant execute on function public.generate_maintenance_plan(uuid) to authenticated;
grant execute on function public.create_demo_vehicle() to authenticated;
