-- Permite retirar um padrão da plataforma sem apagar o conteúdo nem os registros.
-- Fora da lista, ele não aceita presença nova; certificados já emitidos seguem válidos.
alter table treino.padroes add column ativo boolean not null default true;

create or replace function public.tp_inicio(p_token text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare c treino.colaboradores := treino.colaborador(p_token);
begin
  return jsonb_build_object(
    'colaborador', jsonb_build_object('nome', c.nome, 'funcao', c.funcao, 'empresa', c.empresa, 'contrato', c.contrato),
    'padroes', (select coalesce(jsonb_agg(jsonb_build_object(
        'codigo', p.codigo, 'titulo', p.titulo, 'versao', p.versao, 'ead', p.ead, 'publicado', p.publicado,
        'minutos', p.minutos, 'nota_minima', p.nota_minima, 'aviso', p.aviso,
        'questoes', (select count(*) from treino.questoes q where q.codigo = p.codigo and q.versao = p.versao)
      ) order by p.publicado desc, p.ordem, p.codigo), '[]') from treino.padroes p where p.ativo),
    'participacoes', (select coalesce(jsonb_agg(treino.participacao_json(x) order by x.presenca_em desc), '[]')
                      from treino.participacoes x where x.colaborador_id = c.id));
end $$;

-- No painel, o padrão retirado continua aparecendo se alguém já fez o treinamento.
create or replace function public.tp_painel() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare u uuid := treino.gestor();
begin
  return jsonb_build_object(
    'gestor', (select nome from treino.gestores where user_id = u),
    'codigo_acesso_definido', (select codigo_acesso_hash is not null from treino.config),
    'padroes', (select coalesce(jsonb_agg(jsonb_build_object('codigo', codigo, 'titulo', titulo, 'versao', versao,
                  'ead', ead, 'publicado', publicado, 'aviso', aviso) order by publicado desc, ordem, codigo), '[]')
                from treino.padroes d
                where d.ativo or exists (select 1 from treino.participacoes x where x.codigo = d.codigo)),
    'equipe', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'funcao', funcao) order by nome), '[]') from treino.equipe),
    'cadastros', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'funcao', funcao, 'empresa', empresa,
                    'contrato', contrato, 'criado_em', criado_em) order by criado_em), '[]') from treino.colaboradores),
    'turmas', (select coalesce(jsonb_agg(to_jsonb(t) - 'aberta_por'
                 || jsonb_build_object('presentes', (select count(*) from treino.participacoes p where p.turma_id = t.id and p.situacao <> 'ANULADO'))
                 order by t.aberta_em desc), '[]') from treino.turmas t),
    'participacoes', (select coalesce(jsonb_agg(treino.participacao_json(p) || jsonb_build_object('tempo_seg', treino.segundos_treino(p), 'nome', p.nome,
                        'funcao', p.funcao, 'turma_id', p.turma_id, 'anulado_motivo', p.anulado_motivo)
                        order by p.presenca_em desc), '[]') from treino.participacoes p));
end $$;

-- Padrões que não se aplicam ao serviço, conforme a pasta "Padrões Aplicáveis Conforme Matriz".
update treino.padroes set ativo = false, publicado = false
 where codigo in ('PE-3BUZ-00008', 'PE-3BUZ-00246', 'PE-3P80-00120', 'PE-3P83-00120');
