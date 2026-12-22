-- Presença só com a assinatura, sem código de turma.
-- A pessoa estuda e faz a prova pelo link. Nos padrões que não são EAD, o registro só passa a
-- PRESENCIAL quando o instrutor confirma, no painel, o local e a hora de treinamento cumprida.
-- Essa confirmação grava uma linha em treino.turmas (local, instrutor e data) para a lista de presença.

create or replace function treino.participacao_json(p treino.participacoes) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'codigo', p.codigo, 'versao', p.versao, 'modalidade', p.modalidade,
    'presenca_em', p.presenca_em, 'situacao', p.situacao, 'prova_inicio', p.prova_inicio,
    'prova_fim', p.prova_fim, 'acertos', p.acertos, 'total', p.total, 'nota', p.nota,
    'nota_minima', p.nota_minima, 'minutos', p.minutos,
    'ead', (select d.ead from treino.padroes d where d.codigo = p.codigo),
    'turma', (select jsonb_build_object('local', t.local, 'instrutor', t.instrutor)
              from treino.turmas t where t.id = p.turma_id),
    'certificado', (select c.codigo from treino.certificados c
                    where c.participacao_id = p.id and p.situacao = 'APROVADO'))
$$;

create or replace function public.tp_registrar_presenca(
  p_token text, p_codigo text, p_assinatura text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c treino.colaboradores := treino.colaborador(p_token);
  d treino.padroes; p treino.participacoes;
begin
  select * into d from treino.padroes where codigo = p_codigo and publicado;
  if not found then raise exception 'Este treinamento ainda não está disponível.'; end if;
  if exists (select 1 from treino.participacoes where colaborador_id = c.id and codigo = p_codigo and situacao = 'EM_CURSO') then
    raise exception 'Sua presença neste treinamento já está registrada.';
  end if;
  if length(coalesce(p_assinatura, '')) not between 200 and 150000
     or p_assinatura !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' then
    raise exception 'Assine no quadro antes de registrar a presença.';
  end if;

  insert into treino.participacoes (colaborador_id, nome, funcao, empresa, contrato, codigo, versao,
                                    modalidade, turma_id, minutos, nota_minima, assinatura)
  values (c.id, c.nome, c.funcao, c.empresa, c.contrato, d.codigo, d.versao,
          'EAD', null, d.minutos, d.nota_minima, p_assinatura)
  returning * into p;
  return treino.participacao_json(p);
end $$;

-- Assinatura antiga, para páginas abertas antes desta mudança: o código da turma é ignorado.
create or replace function public.tp_registrar_presenca(
  p_token text, p_codigo text, p_senha_turma text, p_assinatura text
) returns jsonb
language sql security definer set search_path = ''
as $$ select public.tp_registrar_presenca(p_token, p_codigo, p_assinatura) $$;

create or replace function public.tp_concluir_treinamento(
  p_ids uuid[], p_conversa_inicio timestamptz, p_conversa_min int, p_forma text, p_local text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := treino.gestor(); g treino.gestores; p treino.participacoes; d treino.padroes; t treino.turmas; v_id uuid;
  v_min int := coalesce(p_conversa_min, 0); v_fim timestamptz; v_ini timestamptz; v_seg int;
begin
  select * into g from treino.gestores where user_id = u;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'Marque pelo menos uma pessoa.'; end if;
  if v_min not between 0 and 480 then raise exception 'Confira a duração da conversa.'; end if;
  if v_min > 0 then
    if p_conversa_inicio is null or p_forma is null then raise exception 'Informe quando e como foi a conversa.'; end if;
    v_fim := p_conversa_inicio + make_interval(mins => v_min);
    if v_fim > now() then raise exception 'A conversa ainda não terminou. Confirme depois que ela acontecer.'; end if;
  end if;
  foreach v_id in array p_ids loop
    select * into p from treino.participacoes where id = v_id for update;
    if not found or p.situacao <> 'APROVADO' or p.carga_confirmada_em is not null then
      raise exception 'Só dá para confirmar quem foi aprovado e ainda está pendente. Atualize a página.';
    end if;
    select * into d from treino.padroes where codigo = p.codigo;
    if not d.ead then
      -- Uma sessão presencial por confirmação: mesmo padrão, mesma versão.
      if t.id is null then
        insert into treino.turmas (senha, codigo, versao, local, instrutor, instrutor_qualificacao, aberta_por, aberta_em, encerrada_em)
        values (treino.codigo_aleatorio(12), p.codigo, p.versao, treino.texto(p_local, 'local do treinamento', 120),
                g.nome, treino.texto(g.qualificacao, 'qualificação do instrutor', 160), u,
                (select min(presenca_em) from treino.participacoes where id = any (p_ids)), now())
        returning * into t;
      elsif (t.codigo, t.versao) is distinct from (p.codigo, p.versao) then
        raise exception 'Confirme um padrão e uma versão de cada vez.';
      end if;
    end if;
    v_seg := treino.segundos_treino(p);
    if v_min > 0 then
      if not d.ead and p_forma <> 'PRESENCIAL' then
        raise exception '%: neste padrão a conversa precisa ser presencial.', p.nome;
      end if;
      if p_conversa_inicio < date_trunc('minute', p.presenca_em) then
        raise exception '%: a conversa começou antes da presença registrada.', p.nome;
      end if;
      if exists (select 1 from treino.participacoes o where o.colaborador_id = p.colaborador_id and o.id <> p.id
                   and o.situacao <> 'ANULADO' and o.conversa_inicio < v_fim
                   and o.conversa_inicio + make_interval(mins => o.conversa_min) > p_conversa_inicio) then
        raise exception '%: este horário já foi usado na conversa de outro padrão.', p.nome;
      end if;
      v_ini := p.prova_inicio - make_interval(secs => v_seg);
      v_seg := v_seg + v_min * 60 - greatest(0, floor(extract(epoch from
                 least(p.prova_inicio, v_fim) - greatest(v_ini, p_conversa_inicio))))::int;
    end if;
    if v_seg < p.minutos * 60 then
      raise exception '%: faltam % minutos para completar a carga de % minutos.', p.nome, ceil((p.minutos * 60 - v_seg) / 60.0), p.minutos;
    end if;
    update treino.participacoes
       set carga_confirmada_em = now(), carga_confirmada_por = g.nome,
           modalidade = case when d.ead then p.modalidade else 'PRESENCIAL' end, turma_id = coalesce(t.id, p.turma_id),
           conversa_inicio = case when v_min > 0 then p_conversa_inicio end,
           conversa_min = nullif(v_min, 0), conversa_forma = case when v_min > 0 then p_forma end
     where id = p.id;
    insert into treino.certificados (codigo, participacao_id) values (treino.codigo_aleatorio(12), p.id);
  end loop;
end $$;

-- As funções abaixo saíram de uso. Páginas antigas recebem o aviso para atualizar.
create or replace function public.tp_confirmar_carga(
  p_ids uuid[], p_conversa_inicio timestamptz, p_conversa_min int, p_forma text
) returns void
language plpgsql security definer set search_path = ''
as $$ begin raise exception 'Atualize a página para confirmar o treinamento.'; end $$;
revoke all on function public.tp_abrir_turma(text, text, text, text, text), public.tp_encerrar_turma(uuid) from authenticated;

create or replace function public.tp_evidencia(p_turma uuid, p_participacao uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform treino.gestor();
  if (p_turma is null) = (p_participacao is null) then raise exception 'Escolha uma turma ou uma pessoa.'; end if;
  return jsonb_build_object(
    'turma', (select to_jsonb(t) - 'aberta_por' - 'senha' from treino.turmas t
               where t.id = coalesce(p_turma, (select turma_id from treino.participacoes where id = p_participacao))),
    'participantes', (select coalesce(jsonb_agg(
         (to_jsonb(p) - 'colaborador_id' - 'anulado_por')
         || jsonb_build_object('ead', d.ead, 'local', (select t.local from treino.turmas t where t.id = p.turma_id), 'titulo', d.titulo, 'conteudo_programatico', d.conteudo_programatico,
              'certificado', case when p.situacao = 'APROVADO' then treino.certificado_json(p) end)
         order by p.nome, p.presenca_em), '[]')
       from treino.participacoes p join treino.padroes d on d.codigo = p.codigo
      where p.turma_id = p_turma or p.id = p_participacao));
end $$;

revoke all on function public.tp_registrar_presenca(text, text, text),
  public.tp_concluir_treinamento(uuid[], timestamptz, int, text, text) from public, anon, authenticated;
grant execute on function public.tp_registrar_presenca(text, text, text) to anon, authenticated;
grant execute on function public.tp_concluir_treinamento(uuid[], timestamptz, int, text, text) to authenticated;
