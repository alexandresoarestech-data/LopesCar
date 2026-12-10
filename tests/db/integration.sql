-- =============================================================================
-- Testes de integração do banco: RLS, isolamento entre usuários, IDOR, regras de
-- hodômetro, registro atômico de manutenção/abastecimento e deduplicação.
-- Executado por tests/db/run-db-tests.mjs (falha no primeiro erro).
-- =============================================================================
\set ON_ERROR_STOP 1

create schema if not exists test;
grant usage on schema test to authenticated, anon;

create or replace function test.expect_error(p_sql text, p_pattern text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm !~* p_pattern then
      raise exception 'expected error matching "%", got "%"', p_pattern, sqlerrm;
    end if;
    return;
  end;
  raise exception 'expected error matching "%", but statement succeeded: %', p_pattern, p_sql;
end $$;

create or replace function test.assert_eq(p_actual anyelement, p_expected anyelement, p_label text) returns void
language plpgsql as $$
begin
  if p_actual is distinct from p_expected then
    raise exception 'ASSERT FAILED [%]: expected %, got %', p_label, p_expected, p_actual;
  end if;
end $$;
grant execute on all functions in schema test to authenticated, anon;

-- Usuários (A e B)
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com', '{"display_name":"Usuária A"}'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com', '{}');

select test.assert_eq((select count(*) from public.profiles)::int, 2, 'perfis provisionados');
select test.assert_eq((select count(*) from public.notification_preferences)::int, 2, 'preferências provisionadas');

-- ---------------------------------------------------------------------------
-- Usuário A
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', false);

insert into public.vehicles (id, nickname, brand, model, version, model_year, manufacture_year, engine, fuel_type, transmission, current_km, optional_equipment)
values ('11111111-1111-1111-1111-111111111111', 'Meu T-Cross', 'Volkswagen', 'T-Cross', 'Highline', 2025, 2025, '1.5 250 TSI', 'flex', 'automatic', 12000, '{sunroof}');

select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 12000, 'km inicial');
select test.assert_eq((select count(*) from public.odometer_logs)::int, 1, 'log inicial criado');

-- current_km não pode ser alterado diretamente (só via histórico)
update public.vehicles set current_km = 99999, nickname = 'T-Cross' where id = '11111111-1111-1111-1111-111111111111';
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 12000, 'guarda do current_km');
select test.assert_eq((select nickname from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 'T-Cross', 'update comum permitido');

-- Hodômetro: avanço normal
select pg_sleep(0.4);
insert into public.odometer_logs (vehicle_id, km) values ('11111111-1111-1111-1111-111111111111', 12500);
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 12500, 'km atualizado');

-- Redução indevida
select test.expect_error($$insert into public.odometer_logs (vehicle_id, km) values ('11111111-1111-1111-1111-111111111111', 12400)$$, 'ODOMETER_DECREASE');
-- Negativo
select test.expect_error($$insert into public.odometer_logs (vehicle_id, km) values ('11111111-1111-1111-1111-111111111111', -1)$$, 'check constraint|ODOMETER_DECREASE');
-- Data futura
select test.expect_error($$insert into public.odometer_logs (vehicle_id, km, recorded_at) values ('11111111-1111-1111-1111-111111111111', 13000, now() + interval '2 days')$$, 'ODOMETER_FUTURE_DATE');
-- Retroativo coerente (entre 12000 e 12500)
insert into public.odometer_logs (vehicle_id, km, recorded_at) values ('11111111-1111-1111-1111-111111111111', 12200, (select recorded_at from public.odometer_logs where km = 12500) - interval '200 milliseconds');
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 12500, 'retroativo não altera km atual');
-- Retroativo incoerente: antes do registro de 12500, mas com km maior
select test.expect_error($$insert into public.odometer_logs (vehicle_id, km, recorded_at) values ('11111111-1111-1111-1111-111111111111', 12600, (select recorded_at from public.odometer_logs where km = 12500) - interval '100 milliseconds')$$, 'ODOMETER_RETROACTIVE_CONFLICT');
-- Registros não são editáveis nem excluíveis
select test.expect_error($$update public.odometer_logs set km = 1 where km = 12500$$, 'ODOMETER_IMMUTABLE');
delete from public.odometer_logs where km = 12500; -- sem política de DELETE: nada acontece
select test.assert_eq((select count(*) from public.odometer_logs where km = 12500)::int, 1, 'log não excluído');

-- Correção auditada: 12500 era 12550
select public.correct_odometer_log((select id from public.odometer_logs where km = 12500), 12550, 'Digitação errada');
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 12550, 'km corrigido');
select test.assert_eq((select status::text from public.odometer_logs where km = 12500), 'superseded', 'original preservado');
select test.assert_eq((select count(*) from public.audit_logs where entity = 'odometer_logs')::int >= 3, true, 'auditoria registrada');
select test.expect_error($$select public.correct_odometer_log((select id from public.odometer_logs where km = 12550), 12560, '')$$, 'CORRECTION_REASON_REQUIRED');

-- ---------------------------------------------------------------------------
-- Plano de manutenção + registro atômico
-- ---------------------------------------------------------------------------
insert into public.maintenance_plans (id, vehicle_id, name, category, is_oil_change, interval_km, interval_months, baseline_service_date, baseline_service_km)
values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Óleo do motor', 'Motor', true, 10000, 12, current_date - 200, 5000);
select test.assert_eq((select last_service_km from public.maintenance_plans where id = '22222222-2222-2222-2222-222222222222'), 5000, 'histórico-base derivado');
select test.assert_eq((select history_known from public.maintenance_plans where id = '22222222-2222-2222-2222-222222222222'), true, 'histórico conhecido');

insert into public.maintenance_plans (id, vehicle_id, name, category, rule_type, service_type)
values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Pastilhas de freio', 'Freios', 'inspection', 'inspect');
select test.assert_eq((select history_known from public.maintenance_plans where id = '33333333-3333-3333-3333-333333333333'), false, 'sem histórico');

select public.register_maintenance(jsonb_build_object(
  'vehicle_id', '11111111-1111-1111-1111-111111111111',
  'kind', 'preventive',
  'service_date', current_date::text,
  'km', 13000,
  'workshop_name', 'Oficina Teste',
  'parts_cents', 30000, 'labor_cents', 10000, 'discount_cents', 5000,
  'items', jsonb_build_array(
    jsonb_build_object('description', 'Troca de óleo', 'service_type', 'replace', 'plan_id', '22222222-2222-2222-2222-222222222222'),
    jsonb_build_object('description', 'Inspeção de freios', 'service_type', 'inspect', 'plan_id', '33333333-3333-3333-3333-333333333333')
  ),
  'parts', jsonb_build_array(jsonb_build_object('name', 'Óleo', 'quantity', 4, 'unit_cents', 6000)),
  'oil_change', jsonb_build_object('sae_viscosity', '5w-40', 'quantity_l', 4, 'filter_changed', true)
));

select test.assert_eq((select count(*) from public.maintenance_records)::int, 1, 'atendimento criado');
select test.assert_eq((select total_cents from public.maintenance_records limit 1), 35000::bigint, 'total = peças + mão de obra - desconto');
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 13000, 'hodômetro atualizado pelo atendimento');
select test.assert_eq((select last_service_km from public.maintenance_plans where id = '22222222-2222-2222-2222-222222222222'), 13000, 'ciclo de óleo atualizado');
select test.assert_eq((select last_service_date from public.maintenance_plans where id = '33333333-3333-3333-3333-333333333333'), current_date, 'ciclo de inspeção atualizado');
select test.assert_eq((select count(*) from public.expenses where source = 'maintenance')::int, 1, 'uma despesa gerada');
select test.assert_eq((select amount_cents from public.expenses where source = 'maintenance'), 35000::bigint, 'valor da despesa');
select test.assert_eq((select sae_viscosity from public.oil_changes limit 1), '5W-40', 'viscosidade normalizada');

-- Despesa duplicada para a mesma origem é bloqueada
select test.expect_error($$insert into public.expenses (vehicle_id, category_id, description, amount_cents, expense_date, source, source_id)
  values ('11111111-1111-1111-1111-111111111111', public.category_id_by_code('other'), 'dup', 100, current_date, 'maintenance', (select id from public.maintenance_records limit 1))$$, 'expenses_unique_source');

-- Alterar o valor do atendimento sincroniza a despesa
update public.maintenance_records set labor_cents = 20000;
select test.assert_eq((select amount_cents from public.expenses where source = 'maintenance'), 45000::bigint, 'despesa sincronizada');

-- Atomicidade: plano de outro veículo -> nada é gravado
select test.expect_error($$select public.register_maintenance(jsonb_build_object(
  'vehicle_id', '11111111-1111-1111-1111-111111111111', 'service_date', current_date::text, 'km', 13100,
  'items', jsonb_build_array(jsonb_build_object('description', 'Item inválido', 'plan_id', gen_random_uuid()))))$$, 'PLAN_VEHICLE_MISMATCH');
select test.assert_eq((select count(*) from public.maintenance_records)::int, 1, 'rollback atômico');
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 13000, 'hodômetro intacto após rollback');

-- Excluir o atendimento: despesa removida e ciclo volta ao histórico-base
delete from public.maintenance_records;
select test.assert_eq((select count(*) from public.expenses where source = 'maintenance')::int, 0, 'despesa removida junto');
select test.assert_eq((select last_service_km from public.maintenance_plans where id = '22222222-2222-2222-2222-222222222222'), 5000, 'ciclo re-derivado do histórico-base');
select test.assert_eq((select history_known from public.maintenance_plans where id = '33333333-3333-3333-3333-333333333333'), false, 'inspeção volta a sem histórico');

-- ---------------------------------------------------------------------------
-- Abastecimento
-- ---------------------------------------------------------------------------
select public.register_fuel_log(jsonb_build_object(
  'vehicle_id', '11111111-1111-1111-1111-111111111111', 'fueled_at', now()::text, 'km', 13400,
  'fuel_type', 'gasoline', 'liters', 40.5, 'price_per_liter_mils', 6299, 'total_cents', 25511, 'full_tank', true
));
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 13400, 'km via abastecimento');
select test.assert_eq((select count(*) from public.expenses where source = 'fuel')::int, 1, 'despesa de combustível');

-- Substituição de hodômetro
select public.replace_odometer('11111111-1111-1111-1111-111111111111', 13500, 0, now(), 'Painel trocado');
select test.assert_eq((select current_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 0, 'novo painel');
select test.assert_eq((select odometer_offset_km from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 13500, 'offset acumulado');
insert into public.odometer_logs (vehicle_id, km) values ('11111111-1111-1111-1111-111111111111', 100);
select test.assert_eq((select effective_km from public.odometer_logs where km = 100), 13600, 'km efetivo após substituição');
select test.expect_error($$insert into public.odometer_logs (vehicle_id, km, source) values ('11111111-1111-1111-1111-111111111111', 200, 'odometer_replacement')$$, 'ODOMETER_REPLACEMENT_REQUIRES_FLOW');

-- Especificação "verificada" exige fonte
select test.expect_error($$insert into public.oil_specifications (user_id, vehicle_id, sae_viscosity, status) values (auth.uid(), '11111111-1111-1111-1111-111111111111', '5W-30', 'verified')$$, 'oil_specs_verified_needs_source');
-- Usuário não cria entrada global da base de conhecimento
select test.expect_error($$insert into public.oil_specifications (match_brand, match_model, sae_viscosity) values ('X', 'Y', '5W-30')$$, 'row-level security|violates');

-- Notificação idempotente
insert into public.notifications (user_id, type, title, dedupe_key) values (auth.uid(), 'oil_change_due', 'Troca de óleo', 'oil:plan:1000');
insert into public.notifications (user_id, type, title, dedupe_key) values (auth.uid(), 'oil_change_due', 'Troca de óleo', 'oil:plan:1000') on conflict do nothing;
select test.assert_eq((select count(*) from public.notifications)::int, 1, 'notificação sem duplicidade');

-- Storage: só a própria pasta
insert into storage.objects (bucket_id, name) values ('vehicle-photos', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/v/foto.jpg');
select test.expect_error($$insert into storage.objects (bucket_id, name) values ('vehicle-photos', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/v/foto.jpg')$$, 'row-level security');

-- Rate limit
select test.assert_eq(public.consume_rate_limit('test', 2, 60), true, 'rate 1');
select test.assert_eq(public.consume_rate_limit('test', 2, 60), true, 'rate 2');
select test.assert_eq(public.consume_rate_limit('test', 2, 60), false, 'rate excedido');

-- View agregada respeita RLS
select test.assert_eq((select count(*) from public.v_expenses_monthly)::int, 1, 'view de despesas');

-- ---------------------------------------------------------------------------
-- Usuário B: isolamento e IDOR
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', false);

select test.assert_eq((select count(*) from public.vehicles)::int, 0, 'B não vê veículos de A');
select test.assert_eq((select count(*) from public.odometer_logs)::int, 0, 'B não vê hodômetro de A');
select test.assert_eq((select count(*) from public.expenses)::int, 0, 'B não vê despesas de A');
select test.assert_eq((select count(*) from public.maintenance_plans)::int, 0, 'B não vê planos de A');
select test.assert_eq((select count(*) from public.audit_logs)::int, 0, 'B não vê auditoria de A');
select test.assert_eq((select count(*) from public.notifications)::int, 0, 'B não vê notificações de A');
select test.assert_eq((select count(*) from public.v_expenses_monthly)::int, 0, 'view isolada');
select test.assert_eq((select count(*) from storage.objects)::int, 0, 'B não vê arquivos de A');
select test.assert_eq((select count(*) from public.expense_categories)::int > 10, true, 'categorias globais visíveis');
select test.assert_eq((select count(*) from public.maintenance_templates)::int > 30, true, 'modelos globais visíveis');

-- IDOR: B tenta gravar no veículo de A com o próprio user_id
select test.expect_error($$insert into public.odometer_logs (vehicle_id, km) values ('11111111-1111-1111-1111-111111111111', 99999)$$, 'VEHICLE_NOT_FOUND|foreign key|violates');
select test.expect_error($$insert into public.expenses (vehicle_id, category_id, description, amount_cents, expense_date) values ('11111111-1111-1111-1111-111111111111', public.category_id_by_code('other'), 'Tentativa', 100, current_date)$$, 'foreign key');
select test.expect_error($$insert into public.maintenance_plans (vehicle_id, name, category) values ('11111111-1111-1111-1111-111111111111', 'Tentativa', 'y')$$, 'foreign key');
-- B tenta gravar com user_id de A
select test.expect_error($$insert into public.vehicles (user_id, nickname, brand, model) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tentativa', 'Marca', 'Modelo')$$, 'row-level security');
-- B tenta alterar/excluir dados de A: 0 linhas afetadas
update public.vehicles set nickname = 'hack' where id = '11111111-1111-1111-1111-111111111111';
delete from public.vehicles where id = '11111111-1111-1111-1111-111111111111';
select test.expect_error($$select public.register_fuel_log(jsonb_build_object('vehicle_id', '11111111-1111-1111-1111-111111111111', 'fueled_at', now()::text, 'km', 20000, 'fuel_type', 'gasoline', 'liters', 10, 'price_per_liter_mils', 6000, 'total_cents', 6000))$$, 'VEHICLE_NOT_FOUND');
select test.expect_error($$select public.correct_odometer_log((select id from public.odometer_logs limit 1), 1, 'hack')$$, 'ODOMETER_LOG_NOT_FOUND|null value');

-- ---------------------------------------------------------------------------
-- Veículo de demonstração (T-Cross 1.5 250 TSI Highline 2025 com teto solar)
-- ---------------------------------------------------------------------------
select public.create_demo_vehicle();
select test.assert_eq((select model || ' ' || version || ' ' || engine from public.vehicles where is_demo), 'T-Cross Highline 1.5 250 TSI', 'demo criado');
select test.assert_eq((select current_km from public.vehicles where is_demo), 8000, 'km demo');
select test.assert_eq((select engine_code from public.vehicles where is_demo), null::text, 'código do motor não presumido');
select test.assert_eq((select count(*) from public.fuel_logs)::int, 3, 'abastecimentos demo');
select test.assert_eq((select count(*) from public.expenses where source = 'fuel')::int, 3, 'despesas demo');
select test.assert_eq((select count(*) from public.maintenance_plans p join public.maintenance_templates t on t.id = p.template_id where t.code = 'sunroof')::int, 1, 'teto solar no plano');
select test.assert_eq((select count(*) from public.maintenance_plans p join public.maintenance_templates t on t.id = p.template_id where t.code in ('clutch', 'timing_belt', 'power_steering_fluid'))::int, 0, 'itens não aplicáveis fora do plano');
select test.assert_eq((select count(*) from public.maintenance_plans where interval_km is not null or interval_months is not null)::int, 0, 'nenhum intervalo inventado');
select test.assert_eq((select count(*) from public.maintenance_plans where is_oil_change)::int, 1, 'item de óleo marcado');
select test.assert_eq(public.generate_maintenance_plan((select id from public.vehicles where is_demo)), 0, 'geração idempotente');
select test.expect_error($$select public.create_demo_vehicle()$$, 'DEMO_ALREADY_EXISTS');

-- Remoção de veículo: apagar o demo leva junto todo o histórico dele
create temp table tmp_demo as select id from public.vehicles where is_demo;
delete from public.vehicles where is_demo;
select test.assert_eq((select count(*) from public.vehicles where is_demo)::int, 0, 'veículo demo removido');
select test.assert_eq((select count(*) from public.odometer_logs where vehicle_id in (select id from tmp_demo))::int, 0, 'hodômetro do demo removido');
select test.assert_eq((select count(*) from public.fuel_logs where vehicle_id in (select id from tmp_demo))::int, 0, 'abastecimentos do demo removidos');
select test.assert_eq((select count(*) from public.expenses where vehicle_id in (select id from tmp_demo))::int, 0, 'despesas do demo removidas');
select test.assert_eq((select count(*) from public.maintenance_plans where vehicle_id in (select id from tmp_demo))::int, 0, 'plano do demo removido');
select public.create_demo_vehicle();
select test.assert_eq((select count(*) from public.vehicles where is_demo)::int, 1, 'demo pode ser recriado após remoção');

-- ---------------------------------------------------------------------------
-- Anônimo: sem acesso
-- ---------------------------------------------------------------------------
reset role;
set role anon;
select test.expect_error($$select count(*) from public.vehicles$$, 'permission denied');
select test.expect_error($$select public.register_maintenance('{}'::jsonb)$$, 'permission denied');
reset role;

select test.assert_eq((select nickname from public.vehicles where id = '11111111-1111-1111-1111-111111111111'), 'T-Cross', 'dados de A intactos');

-- Exclusão de conta: apagar auth.users remove tudo sem violar a auditoria
delete from auth.users where id = (select user_id from public.vehicles where is_demo);
select test.assert_eq((select count(*) from public.vehicles where is_demo)::int, 0, 'conta excluída leva os veículos');

\echo 'DB INTEGRATION TESTS: ALL PASSED'
