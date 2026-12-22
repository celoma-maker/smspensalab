-- Qualificação do instrutor e do responsável pelo SMS, para o certificado. Fica no banco, fora do repositório público.
alter table treino.gestores add column qualificacao text;
alter table treino.gestores add column responsavel_sms boolean not null default false;

create function public.tp_instrutor() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare u uuid := treino.gestor();
begin
  return (select jsonb_build_object('nome', nome, 'qualificacao', qualificacao) from treino.gestores where user_id = u);
end $$;
revoke all on function public.tp_instrutor() from public, anon, authenticated;
grant execute on function public.tp_instrutor() to authenticated;

-- No EAD não há turma: o instrutor do certificado é quem confirmou a carga.
create or replace function treino.certificado_json(p treino.participacoes) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('certificado', c.codigo, 'emitido_em', c.emitido_em,
    'nome', p.nome, 'funcao', p.funcao, 'empresa', p.empresa, 'contrato', p.contrato,
    'codigo', p.codigo, 'versao', p.versao, 'titulo', d.titulo, 'conteudo_programatico', d.conteudo_programatico,
    'modalidade', p.modalidade, 'minutos', p.minutos, 'presenca_em', p.presenca_em, 'prova_fim', p.prova_fim,
    'nota', p.nota, 'nota_minima', p.nota_minima, 'local', t.local,
    'instrutor', coalesce(t.instrutor, p.carga_confirmada_por),
    'instrutor_qualificacao', coalesce(t.instrutor_qualificacao,
      (select g.qualificacao from treino.gestores g where g.nome = p.carga_confirmada_por limit 1)),
    'responsavel', r.nome, 'responsavel_qualificacao', r.qualificacao)
  from treino.certificados c
  join treino.padroes d on d.codigo = p.codigo
  left join treino.turmas t on t.id = p.turma_id
  left join lateral (select g.nome, g.qualificacao from treino.gestores g where g.responsavel_sms order by g.nome limit 1) r on true
  where c.participacao_id = p.id
$$;
