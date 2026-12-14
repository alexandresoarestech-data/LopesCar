-- Corrige a exclusão de conta: ao apagar auth.users, o cascade remove os dados
-- do usuário e o gatilho de auditoria tentava registrar essas exclusões com um
-- user_id que já não existe (violando audit_logs_user_id_fkey). Os logs do
-- próprio usuário também são removidos pelo cascade, então não há o que auditar.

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
    if not exists (select 1 from auth.users u where u.id = v_user) then
      return old;
    end if;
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
