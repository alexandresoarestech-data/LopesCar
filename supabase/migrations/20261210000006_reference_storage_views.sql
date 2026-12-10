-- =============================================================================
-- Garage Control — 0006 Dados de referência, Storage e views agregadas
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Categorias financeiras padrão (globais)
-- -----------------------------------------------------------------------------
insert into public.expense_categories (user_id, code, name, color, is_improvement, sort_order) values
  (null, 'fuel', 'Combustível', '#E50914', false, 10),
  (null, 'maintenance_preventive', 'Manutenção preventiva', '#22C55E', false, 20),
  (null, 'maintenance_corrective', 'Manutenção corretiva', '#F59E0B', false, 30),
  (null, 'parts', 'Peças', '#A1A1AA', false, 40),
  (null, 'labor', 'Mão de obra', '#71717A', false, 50),
  (null, 'aesthetics', 'Estética', '#EC4899', true, 60),
  (null, 'car_audio', 'Som automotivo', '#8B5CF6', true, 70),
  (null, 'insurance', 'Seguro', '#3B82F6', false, 80),
  (null, 'ipva', 'IPVA', '#0EA5E9', false, 90),
  (null, 'licensing', 'Licenciamento', '#06B6D4', false, 100),
  (null, 'parking', 'Estacionamento', '#14B8A6', false, 110),
  (null, 'toll', 'Pedágio', '#84CC16', false, 120),
  (null, 'fines', 'Multas', '#B91C1C', false, 130),
  (null, 'washing', 'Lavagem', '#38BDF8', false, 140),
  (null, 'financing', 'Financiamento', '#6366F1', false, 150),
  (null, 'improvements', 'Melhorias e acessórios', '#F97316', true, 160),
  (null, 'other', 'Outros', '#52525B', false, 999)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Modelos de manutenção (globais)
-- IMPORTANTE: nenhum modelo global traz intervalo de km/meses. Intervalos
-- variam por fabricante, motorização e condição de uso; o usuário os informa a
-- partir do manual (com fonte) no plano do veículo. Itens de desgaste usam
-- regra de INSPEÇÃO, nunca intervalos fictícios de troca.
-- applicability: nulo = universal; demais códigos exigem confirmação do usuário
-- ou equipamento cadastrado no veículo.
-- -----------------------------------------------------------------------------
insert into public.maintenance_templates (user_id, code, category, component, service_type, criticality, rule_type, applicability, guidance, sort_order) values
  (null, 'engine_oil', 'Motor', 'Óleo do motor', 'replace', 'critical', 'interval', null, 'Use a especificação e o intervalo do manual do proprietário para a sua motorização. Uso severo costuma reduzir o intervalo.', 10),
  (null, 'oil_filter', 'Motor', 'Filtro de óleo', 'replace', 'high', 'interval', null, 'Normalmente trocado junto com o óleo — confirme no manual.', 11),
  (null, 'air_filter', 'Motor', 'Filtro de ar do motor', 'replace', 'medium', 'interval', null, 'Ambientes com poeira exigem verificação mais frequente.', 20),
  (null, 'fuel_filter', 'Alimentação', 'Filtro de combustível', 'replace', 'medium', 'interval', null, 'Alguns veículos têm filtro integrado à bomba, sem troca periódica. Confirme no manual.', 21),
  (null, 'cabin_filter', 'Conforto', 'Filtro de cabine (ar-condicionado)', 'replace', 'low', 'interval', 'air_conditioning', null, 22),
  (null, 'timing_belt', 'Motor', 'Correia dentada', 'replace', 'critical', 'interval', 'timing_belt', 'Rompimento pode causar dano grave ao motor. Intervalo exclusivamente conforme o fabricante.', 30),
  (null, 'timing_chain', 'Motor', 'Corrente de comando', 'inspect', 'high', 'inspection', 'timing_chain', 'Corrente normalmente não possui troca periódica; inspecione ruídos e sinais indicados pelo fabricante.', 31),
  (null, 'accessory_belt', 'Motor', 'Correia de acessórios', 'inspect', 'high', 'inspection', null, 'Inspecionar trincas, ressecamento e tensão.', 32),
  (null, 'belt_tensioner', 'Motor', 'Tensor da correia', 'inspect', 'high', 'inspection', null, 'Avaliar junto da correia correspondente.', 33),
  (null, 'water_pump', 'Arrefecimento', 'Bomba d''água', 'inspect', 'high', 'inspection', null, 'Em alguns motores é trocada junto com a correia dentada — siga o manual.', 34),
  (null, 'spark_plugs', 'Ignição', 'Velas de ignição', 'replace', 'high', 'interval', null, 'Modelo e intervalo variam por motorização.', 40),
  (null, 'spark_plug_wires', 'Ignição', 'Cabos de vela', 'inspect', 'medium', 'inspection', 'spark_plug_wires', 'Aplicável apenas a motores com cabos (não bobinas individuais).', 41),
  (null, 'coolant', 'Arrefecimento', 'Fluido de arrefecimento', 'replace', 'high', 'interval', null, 'Verifique o nível somente com o motor frio, conforme o procedimento do fabricante.', 50),
  (null, 'brake_fluid', 'Freios', 'Fluido de freio', 'replace', 'critical', 'interval', null, 'Fluido higroscópico: substituição periódica conforme manual.', 60),
  (null, 'brake_pads', 'Freios', 'Pastilhas de freio', 'inspect', 'critical', 'inspection', null, 'Troca por desgaste, conforme espessura mínima do fabricante.', 61),
  (null, 'brake_discs', 'Freios', 'Discos de freio', 'inspect', 'critical', 'inspection', null, 'Troca por espessura mínima gravada no disco ou empenamento.', 62),
  (null, 'brake_shoes', 'Freios', 'Lonas/sapatas de freio', 'inspect', 'critical', 'inspection', 'drum_brakes', 'Aplicável a veículos com freio a tambor.', 63),
  (null, 'transmission_oil', 'Transmissão', 'Óleo/fluido de transmissão', 'inspect', 'high', 'inspection', null, 'Algumas transmissões são "lubrificadas para toda a vida"; outras têm troca periódica. Confirme no manual.', 70),
  (null, 'clutch', 'Transmissão', 'Embreagem', 'inspect', 'high', 'inspection', 'manual_transmission', 'Troca por desgaste (patinação, ponto alto, ruídos).', 71),
  (null, 'power_steering_fluid', 'Direção', 'Fluido de direção hidráulica', 'inspect', 'medium', 'inspection', 'hydraulic_steering', 'Somente para direção hidráulica.', 72),
  (null, 'tires', 'Rodas e pneus', 'Pneus (calibragem e desgaste)', 'inspect', 'critical', 'inspection', null, 'Calibragem conforme etiqueta do veículo; troca pelo indicador de desgaste (TWI) ou idade.', 80),
  (null, 'alignment', 'Rodas e pneus', 'Alinhamento', 'adjust', 'medium', 'inspection', null, 'Verificar se houver desgaste irregular ou desvio de direção.', 81),
  (null, 'balancing', 'Rodas e pneus', 'Balanceamento', 'adjust', 'medium', 'inspection', null, 'Verificar se houver vibração no volante.', 82),
  (null, 'tire_rotation', 'Rodas e pneus', 'Rodízio de pneus', 'adjust', 'low', 'inspection', null, 'Siga o esquema e a periodicidade indicados pelo fabricante, quando houver.', 83),
  (null, 'shock_absorbers', 'Suspensão', 'Amortecedores', 'inspect', 'high', 'inspection', null, 'Troca por desgaste ou vazamento.', 90),
  (null, 'suspension', 'Suspensão', 'Componentes de suspensão', 'inspect', 'high', 'inspection', null, 'Buchas, pivôs, terminais e coxins.', 91),
  (null, 'battery', 'Elétrica', 'Bateria', 'test', 'medium', 'inspection', null, 'Teste de carga; a vida útil depende do uso.', 100),
  (null, 'electrical', 'Elétrica', 'Sistema elétrico e iluminação', 'inspect', 'medium', 'inspection', null, null, 101),
  (null, 'wiper_blades', 'Visibilidade', 'Palhetas do limpador', 'inspect', 'low', 'inspection', null, 'Troca quando houver falhas na limpeza.', 110),
  (null, 'air_conditioning', 'Conforto', 'Ar-condicionado', 'inspect', 'low', 'inspection', 'air_conditioning', 'Higienização e verificação de funcionamento.', 120),
  (null, 'cooling_system', 'Arrefecimento', 'Sistema de arrefecimento (mangueiras e radiador)', 'inspect', 'high', 'inspection', null, null, 121),
  (null, 'exhaust', 'Motor', 'Sistema de escape', 'inspect', 'medium', 'inspection', null, 'Vazamentos, ruídos e fixações.', 130),
  (null, 'car_audio', 'Acessórios', 'Sistema de som automotivo', 'inspect', 'low', 'inspection', 'car_audio', 'Conexões, consumo elétrico e fixação de equipamentos instalados.', 140),
  (null, 'sunroof', 'Carroceria', 'Teto solar (drenos, vedações e trilhos)', 'clean', 'medium', 'inspection', 'sunroof', 'Drenos obstruídos podem causar infiltração. Limpeza e lubrificação conforme orientações do fabricante.', 150)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Storage — buckets privados (nada é público por padrão)
-- Estrutura de caminho obrigatória: {user_id}/...
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vehicle-photos', 'vehicle-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "gc_storage_select_own" on storage.objects for select to authenticated
  using (bucket_id in ('vehicle-photos', 'documents', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "gc_storage_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id in ('vehicle-photos', 'documents', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "gc_storage_update_own" on storage.objects for update to authenticated
  using (bucket_id in ('vehicle-photos', 'documents', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('vehicle-photos', 'documents', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "gc_storage_delete_own" on storage.objects for delete to authenticated
  using (bucket_id in ('vehicle-photos', 'documents', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- Views agregadas — security_invoker garante que o RLS do usuário se aplica.
-- -----------------------------------------------------------------------------
create view public.v_expenses_monthly
with (security_invoker = true) as
select
  e.user_id,
  e.vehicle_id,
  date_trunc('month', e.expense_date)::date as month,
  e.category_id,
  c.code as category_code,
  c.name as category_name,
  c.color as category_color,
  c.is_improvement,
  sum(e.amount_cents)::bigint as total_cents,
  count(*)::integer as entries
from public.expenses e
join public.expense_categories c on c.id = e.category_id
group by e.user_id, e.vehicle_id, date_trunc('month', e.expense_date), e.category_id, c.code, c.name, c.color, c.is_improvement;

create view public.v_odometer_monthly
with (security_invoker = true) as
select
  o.user_id,
  o.vehicle_id,
  date_trunc('month', o.recorded_at at time zone 'America/Sao_Paulo')::date as month,
  min(o.effective_km) as min_km,
  max(o.effective_km) as max_km,
  count(*)::integer as readings
from public.odometer_logs o
where o.status = 'valid'
group by o.user_id, o.vehicle_id, date_trunc('month', o.recorded_at at time zone 'America/Sao_Paulo');

-- Funções expostas via RPC: apenas usuários autenticados.
revoke execute on function public.register_maintenance(jsonb) from public, anon;
revoke execute on function public.register_fuel_log(jsonb) from public, anon;
revoke execute on function public.correct_odometer_log(uuid, integer, text) from public, anon;
revoke execute on function public.replace_odometer(uuid, integer, integer, timestamptz, text) from public, anon;
revoke execute on function public.set_primary_vehicle(uuid) from public, anon;
revoke execute on function public.consume_rate_limit(text, integer, integer) from public, anon;
revoke execute on function public.ingest_odometer_reading(uuid, integer, timestamptz, public.odometer_source, text) from public, anon;
grant execute on function public.register_maintenance(jsonb) to authenticated;
grant execute on function public.register_fuel_log(jsonb) to authenticated;
grant execute on function public.correct_odometer_log(uuid, integer, text) to authenticated;
grant execute on function public.replace_odometer(uuid, integer, integer, timestamptz, text) to authenticated;
grant execute on function public.set_primary_vehicle(uuid) to authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.ingest_odometer_reading(uuid, integer, timestamptz, public.odometer_source, text) to authenticated;

-- Tabelas privadas: o papel anônimo não tem acesso algum.
revoke all on all tables in schema public from anon;
