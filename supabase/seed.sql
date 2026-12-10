-- =============================================================================
-- SEED EXCLUSIVO DE DEMONSTRAÇÃO (ambiente local: `supabase db reset`)
-- Não execute em produção. Em produção, qualquer usuário pode criar o veículo
-- de demonstração pelo botão "Criar veículo de demonstração" na Garagem.
--
-- Usuário local principal: alexandre2006sll@gmail.com / senha: demo123456
-- Veículo:        Volkswagen T-Cross 1.5 250 TSI Highline 2025, com teto solar
-- =============================================================================

do $$
declare
  v_user uuid := '00000000-0000-4000-8000-00000000d3e0';
begin
  if exists (select 1 from auth.users where id = v_user) then
    return;
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated',
    'alexandre2006sll@gmail.com', extensions.crypt('demo123456', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"display_name":"Alexandre"}', now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_user, v_user::text,
          jsonb_build_object('sub', v_user::text, 'email', 'alexandre2006sll@gmail.com', 'email_verified', true),
          'email', now(), now(), now());

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  perform public.create_demo_vehicle();
end $$;
