-- A plataforma atende vários contratos: o contrato do cadastro é opcional (vazio = não informado).
create or replace function public.tp_cadastrar(
  p_codigo_acesso text, p_nome text, p_funcao text, p_empresa text, p_contrato text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_nome text;
  v_contrato text := '';
begin
  if not exists (select 1 from treino.config
                 where codigo_acesso_hash = treino.hash(upper(btrim(coalesce(p_codigo_acesso, ''))))) then
    raise exception 'Código de acesso inválido. Confira com o SMS da Pensalab.';
  end if;
  v_nome := treino.texto(p_nome, 'nome completo', 120);
  if position(' ' in v_nome) = 0 then raise exception 'Informe o nome completo.'; end if;
  if btrim(coalesce(p_contrato, '')) <> '' then v_contrato := treino.texto(p_contrato, 'contrato', 80); end if;
  insert into treino.colaboradores (token_hash, nome, funcao, empresa, contrato)
  values (treino.hash(v_token), v_nome, treino.texto(p_funcao, 'função', 80),
          treino.texto(p_empresa, 'empresa', 80), v_contrato);
  return jsonb_build_object('token', v_token);
end $$;
