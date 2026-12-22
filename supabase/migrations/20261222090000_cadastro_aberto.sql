-- O cadastro passa a ser aberto: quem tem o link se cadastra sem código de acesso.
-- Como a página é pública, um limite por hora impede que um programa encha o banco.
create function public.tp_cadastrar(
  p_nome text, p_funcao text, p_empresa text, p_contrato text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_nome text;
  v_contrato text := '';
begin
  if (select count(*) from treino.colaboradores where criado_em > now() - interval '1 hour') >= 100 then
    raise exception 'Muitos cadastros na última hora. Tente mais tarde ou fale com o SMS da Pensalab.';
  end if;
  v_nome := treino.texto(p_nome, 'nome completo', 120);
  if position(' ' in v_nome) = 0 then raise exception 'Informe o nome completo.'; end if;
  if btrim(coalesce(p_contrato, '')) <> '' then v_contrato := treino.texto(p_contrato, 'contrato', 80); end if;
  insert into treino.colaboradores (token_hash, nome, funcao, empresa, contrato)
  values (treino.hash(v_token), v_nome, treino.texto(p_funcao, 'função', 80),
          treino.texto(p_empresa, 'empresa', 80), v_contrato);
  return jsonb_build_object('token', v_token);
end $$;
revoke all on function public.tp_cadastrar(text, text, text, text) from public, anon, authenticated;
grant execute on function public.tp_cadastrar(text, text, text, text) to anon, authenticated;

-- Página antiga ainda guardada no navegador: aceita o código e o ignora.
create or replace function public.tp_cadastrar(
  p_codigo_acesso text, p_nome text, p_funcao text, p_empresa text, p_contrato text
) returns jsonb
language sql security definer set search_path = ''
as $$ select public.tp_cadastrar(p_nome, p_funcao, p_empresa, p_contrato) $$;

revoke all on function public.tp_definir_codigo_acesso(text) from authenticated;
