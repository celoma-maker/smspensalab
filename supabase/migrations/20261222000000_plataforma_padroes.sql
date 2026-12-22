-- Plataforma de treinamentos dos padrões Petrobras.
--
-- Tudo fica no schema "treino", que a API do Supabase não publica. O site só
-- acessa os dados pelas funções public.tp_*, que conferem quem está chamando:
--   * colaborador: chave aleatória gerada no cadastro (guardamos só o hash);
--   * gestor: usuário do Supabase Auth que também esteja em treino.gestores;
--   * público: apenas tp_validar, que confere um certificado pelo código.
-- Nada aqui altera a tabela training_records, usada pelos outros treinamentos.

create schema if not exists treino;
revoke all on schema treino from public, anon, authenticated;

-- ---------------------------------------------------------------- tabelas

create table treino.config (
  unico boolean primary key default true check (unico),
  codigo_acesso_hash text
);
insert into treino.config default values;

create table treino.gestores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nome text not null
);

create table treino.padroes (
  codigo text primary key,
  titulo text not null,
  versao text,
  ead boolean not null default false,          -- LPA/Anexo de SMS aceita EAD?
  nota_minima int not null default 70 check (nota_minima between 1 and 100),
  minutos int not null default 60 check (minutos >= 0), -- carga de referência
  publicado boolean not null default false,
  aviso text,
  conteudo_programatico text,
  conteudo jsonb not null default '[]',
  ordem int not null default 100
);

create table treino.questoes (
  codigo text not null references treino.padroes (codigo),
  versao text not null,
  ordem int not null,
  enunciado text not null,
  alternativas jsonb not null,
  correta int not null,                        -- 0 = a, 1 = b ...
  item text,
  primary key (codigo, versao, ordem),
  check (jsonb_typeof(alternativas) = 'array'),
  check (correta >= 0 and correta < jsonb_array_length(alternativas))
);

create table treino.colaboradores (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  nome text not null,
  funcao text not null,
  empresa text not null,
  contrato text not null,
  criado_em timestamptz not null default now()
);

-- Quem precisa treinar, para o painel mostrar quem falta.
create table treino.equipe (
  nome text primary key,
  funcao text
);

create table treino.turmas (
  id uuid primary key default gen_random_uuid(),
  senha text not null unique,                  -- código que o instrutor mostra na sala
  codigo text not null references treino.padroes (codigo),
  versao text not null,
  local text not null,
  instrutor text not null,
  instrutor_qualificacao text not null,
  aberta_por uuid not null,
  aberta_em timestamptz not null default now(),
  encerrada_em timestamptz
);

create table treino.participacoes (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references treino.colaboradores (id),
  nome text not null,
  funcao text not null,
  empresa text not null,
  contrato text not null,
  codigo text not null references treino.padroes (codigo),
  versao text not null,
  modalidade text not null check (modalidade in ('PRESENCIAL', 'EAD')),
  turma_id uuid references treino.turmas (id),
  minutos int not null,
  nota_minima int not null,
  assinatura text not null,
  presenca_em timestamptz not null default now(),
  segundos_estudo int not null default 0,
  tempo_seg int,                               -- fixado quando a prova começa
  ultimo_pulso timestamptz not null default now(),
  prova_inicio timestamptz,
  prova_fim timestamptz,
  respostas jsonb,                             -- cópia da prova como foi feita
  acertos int,
  total int,
  nota numeric(5, 2),
  situacao text not null default 'EM_CURSO'
    check (situacao in ('EM_CURSO', 'APROVADO', 'REPROVADO', 'ANULADO')),
  anulado_em timestamptz,
  anulado_por uuid,
  anulado_motivo text,
  check ((modalidade = 'PRESENCIAL') = (turma_id is not null))
);
create unique index participacao_em_curso
  on treino.participacoes (colaborador_id, codigo) where situacao = 'EM_CURSO';
create index participacoes_turma on treino.participacoes (turma_id);

create table treino.certificados (
  codigo text primary key,
  participacao_id uuid not null unique references treino.participacoes (id),
  emitido_em timestamptz not null default now()
);

alter table treino.config enable row level security;
alter table treino.gestores enable row level security;
alter table treino.padroes enable row level security;
alter table treino.questoes enable row level security;
alter table treino.colaboradores enable row level security;
alter table treino.equipe enable row level security;
alter table treino.turmas enable row level security;
alter table treino.participacoes enable row level security;
alter table treino.certificados enable row level security;
revoke all on all tables in schema treino from public, anon, authenticated;

-- ---------------------------------------------------------------- apoio

create function treino.hash(p text) returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- Código sem caracteres que se confundem (0/O, 1/I/L).
create function treino.codigo_aleatorio(p_tamanho int) returns text
language plpgsql volatile set search_path = ''
as $$
declare
  letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  saida text := '';
  b int;
begin
  while length(saida) < p_tamanho loop
    -- o primeiro byte do uuid v4 é totalmente aleatório
    b := get_byte(uuid_send(gen_random_uuid()), 0);
    if b < 248 then saida := saida || substr(letras, b % 31 + 1, 1); end if;
  end loop;
  return saida;
end $$;


create function treino.texto(p text, p_campo text, p_max int) returns text
language plpgsql immutable set search_path = ''
as $$
declare v text := btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'));
begin
  if v = '' then raise exception 'Preencha o campo %.', p_campo; end if;
  if length(v) > p_max then raise exception 'O campo % está longo demais.', p_campo; end if;
  return v;
end $$;

create function treino.colaborador(p_token text) returns treino.colaboradores
language plpgsql stable set search_path = ''
as $$
declare c treino.colaboradores;
begin
  select * into c from treino.colaboradores where token_hash = treino.hash(p_token);
  if not found then
    raise exception 'Cadastro não encontrado neste aparelho. Faça o cadastro novamente.' using errcode = 'P0002';
  end if;
  return c;
end $$;

create function treino.gestor() returns uuid
language plpgsql stable set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists (select 1 from treino.gestores g where g.user_id = u) then
    raise exception 'Este usuário não tem acesso ao painel.' using errcode = '42501';
  end if;
  return u;
end $$;

-- Tempo real de treinamento, em segundos. É informativo: não trava a prova, mas
-- vai para a evidência e o painel. No presencial, conta da presença até o
-- começo da prova, descontando o período em que a pessoa ainda estava em outro
-- treinamento, para a mesma hora não valer duas vezes.
create function treino.segundos_treino(p treino.participacoes) returns int
language sql stable set search_path = ''
as $$
  select coalesce(p.tempo_seg, case when p.modalidade = 'EAD' then p.segundos_estudo else
    greatest(0, floor(extract(epoch from now() - greatest(p.presenca_em, (
      select max(o.prova_fim) from treino.participacoes o
       where o.colaborador_id = p.colaborador_id and o.id <> p.id)))))::int end)
$$;

create function treino.participacao_json(p treino.participacoes) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'codigo', p.codigo, 'versao', p.versao, 'modalidade', p.modalidade,
    'presenca_em', p.presenca_em, 'situacao', p.situacao, 'prova_inicio', p.prova_inicio,
    'prova_fim', p.prova_fim, 'acertos', p.acertos, 'total', p.total, 'nota', p.nota,
    'nota_minima', p.nota_minima, 'minutos', p.minutos, 'tempo_seg', treino.segundos_treino(p),
    'turma', (select jsonb_build_object('local', t.local, 'instrutor', t.instrutor)
              from treino.turmas t where t.id = p.turma_id),
    'certificado', (select c.codigo from treino.certificados c
                    where c.participacao_id = p.id and p.situacao = 'APROVADO'))
$$;

create function treino.minha_participacao(p_token text, p_id uuid) returns treino.participacoes
language plpgsql set search_path = ''
as $$
declare c treino.colaboradores := treino.colaborador(p_token); p treino.participacoes;
begin
  select * into p from treino.participacoes where id = p_id and colaborador_id = c.id for update;
  if not found then raise exception 'Treinamento não encontrado.'; end if;
  return p;
end $$;

-- ---------------------------------------------------------------- colaborador

create function public.tp_cadastrar(
  p_codigo_acesso text, p_nome text, p_funcao text, p_empresa text, p_contrato text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_nome text;
begin
  if not exists (select 1 from treino.config
                 where codigo_acesso_hash = treino.hash(upper(btrim(coalesce(p_codigo_acesso, ''))))) then
    raise exception 'Código de acesso inválido. Confira com o SMS da Pensalab.';
  end if;
  v_nome := treino.texto(p_nome, 'nome completo', 120);
  if position(' ' in v_nome) = 0 then raise exception 'Informe o nome completo.'; end if;
  insert into treino.colaboradores (token_hash, nome, funcao, empresa, contrato)
  values (treino.hash(v_token), v_nome, treino.texto(p_funcao, 'função', 80),
          treino.texto(p_empresa, 'empresa', 80), treino.texto(p_contrato, 'contrato', 80));
  return jsonb_build_object('token', v_token);
end $$;

create function public.tp_inicio(p_token text) returns jsonb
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
      ) order by p.publicado desc, p.ordem, p.codigo), '[]') from treino.padroes p),
    'participacoes', (select coalesce(jsonb_agg(treino.participacao_json(x) order by x.presenca_em desc), '[]')
                      from treino.participacoes x where x.colaborador_id = c.id));
end $$;

create function public.tp_conteudo(p_token text, p_codigo text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v jsonb;
begin
  perform treino.colaborador(p_token);
  select conteudo into v from treino.padroes where codigo = p_codigo and publicado;
  if v is null then raise exception 'Este treinamento ainda não está disponível.'; end if;
  return v;
end $$;

create function public.tp_registrar_presenca(
  p_token text, p_codigo text, p_senha_turma text, p_assinatura text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c treino.colaboradores := treino.colaborador(p_token);
  d treino.padroes; t treino.turmas; p treino.participacoes;
  v_senha text := upper(btrim(coalesce(p_senha_turma, '')));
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

  if v_senha <> '' then
    select * into t from treino.turmas
     where senha = v_senha and codigo = p_codigo and encerrada_em is null
       and aberta_em > now() - interval '12 hours';
    if not found then raise exception 'Código da turma inválido ou turma encerrada. Confira com o instrutor.'; end if;
  elsif not d.ead then
    raise exception 'Este treinamento é presencial. Digite o código da turma informado pelo instrutor.';
  end if;

  insert into treino.participacoes (colaborador_id, nome, funcao, empresa, contrato, codigo, versao,
                                    modalidade, turma_id, minutos, nota_minima, assinatura)
  values (c.id, c.nome, c.funcao, c.empresa, c.contrato, d.codigo, coalesce(t.versao, d.versao),
          case when t.id is null then 'EAD' else 'PRESENCIAL' end, t.id, d.minutos, d.nota_minima, p_assinatura)
  returning * into p;
  return treino.participacao_json(p);
end $$;

-- O site chama a cada 30 s com a tela do treinamento aberta. Cada chamada soma
-- no máximo 40 s, medidos pelo relógio do servidor.
create function public.tp_pulso(p_token text, p_id uuid, p_retomando boolean default false) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare p treino.participacoes := treino.minha_participacao(p_token, p_id);
begin
  if p.situacao = 'EM_CURSO' and p.prova_inicio is null then
    update treino.participacoes
       set segundos_estudo = segundos_estudo + case when p_retomando then 0
             else least(40, floor(extract(epoch from now() - ultimo_pulso))::int) end,
           ultimo_pulso = now()
     where id = p.id returning * into p;
  end if;
  return treino.participacao_json(p);
end $$;

create function public.tp_iniciar_prova(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare p treino.participacoes := treino.minha_participacao(p_token, p_id);
begin
  if p.situacao <> 'EM_CURSO' then raise exception 'Esta prova já foi encerrada.'; end if;
  if not exists (select 1 from treino.questoes q where q.codigo = p.codigo and q.versao = p.versao) then
    raise exception 'A prova desta versão do padrão não está cadastrada.';
  end if;
  if p.prova_inicio is null then
    update treino.participacoes set prova_inicio = now(), tempo_seg = treino.segundos_treino(p) where id = p.id;
  end if;
  return (select jsonb_agg(jsonb_build_object('ordem', q.ordem, 'enunciado', q.enunciado,
                                              'alternativas', q.alternativas) order by q.ordem)
          from treino.questoes q where q.codigo = p.codigo and q.versao = p.versao);
end $$;

-- p_respostas: [{"ordem": 1, "marcada": 2}, ...]. A correção acontece só aqui.
create function public.tp_enviar_prova(p_token text, p_id uuid, p_respostas jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  p treino.participacoes := treino.minha_participacao(p_token, p_id);
  v_resp jsonb; v_total int; v_marcadas int; v_acertos int; v_nota numeric; v_rever jsonb;
begin
  if p.situacao <> 'EM_CURSO' or p.prova_inicio is null then raise exception 'Esta prova não está aberta.'; end if;
  if jsonb_typeof(p_respostas) is distinct from 'array' then raise exception 'Respostas inválidas.'; end if;

  select jsonb_agg(jsonb_build_object('ordem', q.ordem, 'enunciado', q.enunciado, 'alternativas', q.alternativas,
                   'correta', q.correta, 'item', q.item, 'marcada', r.marcada) order by q.ordem),
         count(*), count(r.marcada), count(*) filter (where r.marcada = q.correta),
         coalesce(jsonb_agg(q.item order by q.ordem) filter (where r.marcada is distinct from q.correta), '[]')
    into v_resp, v_total, v_marcadas, v_acertos, v_rever
    from treino.questoes q
    left join lateral (
      select (x ->> 'marcada')::int as marcada from jsonb_array_elements(p_respostas) x
       where (x ->> 'ordem')::int = q.ordem
         and (x ->> 'marcada')::int between 0 and jsonb_array_length(q.alternativas) - 1
       limit 1) r on true
   where q.codigo = p.codigo and q.versao = p.versao;
  if v_marcadas < v_total then raise exception 'Responda todas as questões antes de enviar.'; end if;

  v_nota := round(100.0 * v_acertos / v_total, 2);
  update treino.participacoes
     set respostas = v_resp, total = v_total, acertos = v_acertos, nota = v_nota, prova_fim = now(),
         situacao = case when v_nota >= nota_minima then 'APROVADO' else 'REPROVADO' end
   where id = p.id returning * into p;
  if p.situacao = 'APROVADO' then
    insert into treino.certificados (codigo, participacao_id) values (treino.codigo_aleatorio(12), p.id);
  end if;
  -- Devolve os itens a rever, sem dizer qual era a alternativa certa.
  return treino.participacao_json(p) || jsonb_build_object('rever', v_rever);
end $$;

create function treino.certificado_json(p treino.participacoes) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('certificado', c.codigo, 'emitido_em', c.emitido_em,
    'nome', p.nome, 'funcao', p.funcao, 'empresa', p.empresa, 'contrato', p.contrato,
    'codigo', p.codigo, 'versao', p.versao, 'titulo', d.titulo, 'conteudo_programatico', d.conteudo_programatico,
    'modalidade', p.modalidade, 'minutos', p.minutos, 'presenca_em', p.presenca_em, 'prova_fim', p.prova_fim,
    'nota', p.nota, 'nota_minima', p.nota_minima, 'local', t.local, 'instrutor', t.instrutor,
    'instrutor_qualificacao', t.instrutor_qualificacao)
  from treino.certificados c
  join treino.padroes d on d.codigo = p.codigo
  left join treino.turmas t on t.id = p.turma_id
  where c.participacao_id = p.id
$$;

create function public.tp_certificado(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare p treino.participacoes := treino.minha_participacao(p_token, p_id);
begin
  if p.situacao <> 'APROVADO' then raise exception 'O certificado só é gerado para quem foi aprovado.'; end if;
  return treino.certificado_json(p);
end $$;

-- Consulta pública: confirma o certificado com o mínimo de dados.
create function public.tp_validar(p_certificado text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select jsonb_build_object('valido', p.situacao = 'APROVADO', 'nome', p.nome, 'codigo', p.codigo,
                              'versao', p.versao, 'titulo', d.titulo, 'modalidade', p.modalidade, 'data', p.prova_fim)
      from treino.certificados c
      join treino.participacoes p on p.id = c.participacao_id
      join treino.padroes d on d.codigo = p.codigo
     where c.codigo = upper(regexp_replace(coalesce(p_certificado, ''), '[^A-Za-z0-9]', '', 'g'))
  ), jsonb_build_object('valido', false))
$$;

-- ---------------------------------------------------------------- painel

create function public.tp_painel() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare u uuid := treino.gestor();
begin
  return jsonb_build_object(
    'gestor', (select nome from treino.gestores where user_id = u),
    'codigo_acesso_definido', (select codigo_acesso_hash is not null from treino.config),
    'padroes', (select coalesce(jsonb_agg(jsonb_build_object('codigo', codigo, 'titulo', titulo, 'versao', versao,
                  'ead', ead, 'publicado', publicado, 'aviso', aviso) order by publicado desc, ordem, codigo), '[]')
                from treino.padroes),
    'equipe', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'funcao', funcao) order by nome), '[]') from treino.equipe),
    'cadastros', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'funcao', funcao, 'empresa', empresa,
                    'contrato', contrato, 'criado_em', criado_em) order by criado_em), '[]') from treino.colaboradores),
    'turmas', (select coalesce(jsonb_agg(to_jsonb(t) - 'aberta_por'
                 || jsonb_build_object('presentes', (select count(*) from treino.participacoes p where p.turma_id = t.id and p.situacao <> 'ANULADO'))
                 order by t.aberta_em desc), '[]') from treino.turmas t),
    'participacoes', (select coalesce(jsonb_agg(treino.participacao_json(p) || jsonb_build_object('nome', p.nome,
                        'funcao', p.funcao, 'turma_id', p.turma_id, 'anulado_motivo', p.anulado_motivo)
                        order by p.presenca_em desc), '[]') from treino.participacoes p));
end $$;

create function public.tp_abrir_turma(
  p_codigo text, p_versao text, p_local text, p_instrutor text, p_qualificacao text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare u uuid := treino.gestor(); d treino.padroes; t treino.turmas;
begin
  select * into d from treino.padroes where codigo = p_codigo and publicado;
  if not found then raise exception 'Este treinamento ainda não está disponível.'; end if;
  -- O gestor confirma na tela a versão vigente; se o padrão mudou nesse meio tempo, recusa.
  if d.versao is distinct from p_versao then raise exception 'A versão do padrão mudou. Atualize a página.'; end if;
  insert into treino.turmas (senha, codigo, versao, local, instrutor, instrutor_qualificacao, aberta_por)
  values (treino.codigo_aleatorio(6), d.codigo, d.versao, treino.texto(p_local, 'local', 120),
          treino.texto(p_instrutor, 'instrutor', 120), treino.texto(p_qualificacao, 'qualificação', 160), u)
  returning * into t;
  return to_jsonb(t) - 'aberta_por';
end $$;

create function public.tp_encerrar_turma(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform treino.gestor();
  update treino.turmas set encerrada_em = now() where id = p_id and encerrada_em is null;
end $$;

-- Evidência completa (presença, assinatura e prova corrigida) de uma turma ou de uma pessoa.
create function public.tp_evidencia(p_turma uuid, p_participacao uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform treino.gestor();
  if (p_turma is null) = (p_participacao is null) then raise exception 'Escolha uma turma ou uma pessoa.'; end if;
  return jsonb_build_object(
    'turma', (select to_jsonb(t) - 'aberta_por' - 'senha' from treino.turmas t
               where t.id = coalesce(p_turma, (select turma_id from treino.participacoes where id = p_participacao))),
    'participantes', (select coalesce(jsonb_agg(
         (to_jsonb(p) - 'colaborador_id' - 'anulado_por' - 'ultimo_pulso')
         || jsonb_build_object('titulo', d.titulo, 'conteudo_programatico', d.conteudo_programatico,
              'certificado', case when p.situacao = 'APROVADO' then treino.certificado_json(p) end)
         order by p.nome, p.presenca_em), '[]')
       from treino.participacoes p join treino.padroes d on d.codigo = p.codigo
      where p.turma_id = p_turma or p.id = p_participacao));
end $$;

-- Anula sem apagar: o registro fica no histórico e o certificado deixa de valer.
create function public.tp_anular(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = ''
as $$
declare u uuid := treino.gestor();
begin
  update treino.participacoes set situacao = 'ANULADO', anulado_em = now(), anulado_por = u,
         anulado_motivo = treino.texto(p_motivo, 'motivo', 300)
   where id = p_id and situacao <> 'ANULADO';
  if not found then raise exception 'Registro não encontrado ou já anulado.'; end if;
end $$;

create function public.tp_salvar_equipe(p_equipe jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform treino.gestor();
  delete from treino.equipe where true;
  insert into treino.equipe (nome, funcao)
  select distinct on (n) n, nullif(btrim(x ->> 'funcao'), '')
    from (select x, left(btrim(regexp_replace(x ->> 'nome', '\s+', ' ', 'g')), 120) n
            from jsonb_array_elements(p_equipe) x) s where n <> '';
end $$;

create function public.tp_definir_codigo_acesso(p_codigo text) returns void
language plpgsql security definer set search_path = ''
as $$
declare v text := upper(btrim(coalesce(p_codigo, '')));
begin
  perform treino.gestor();
  if length(v) < 8 then raise exception 'Use um código com 8 caracteres ou mais.'; end if;
  update treino.config set codigo_acesso_hash = treino.hash(v) where unico;
end $$;

-- ---------------------------------------------------------------- permissões
-- O Supabase libera por padrão a execução de funções novas em "public".
-- Fechamos tudo e abrimos uma a uma.

revoke all on all functions in schema treino from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'tp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

grant execute on function
  public.tp_cadastrar(text, text, text, text, text),
  public.tp_inicio(text),
  public.tp_conteudo(text, text),
  public.tp_registrar_presenca(text, text, text, text),
  public.tp_pulso(text, uuid, boolean),
  public.tp_iniciar_prova(text, uuid),
  public.tp_enviar_prova(text, uuid, jsonb),
  public.tp_certificado(text, uuid),
  public.tp_validar(text)
to anon, authenticated;

grant execute on function
  public.tp_painel(),
  public.tp_abrir_turma(text, text, text, text, text),
  public.tp_encerrar_turma(uuid),
  public.tp_evidencia(uuid, uuid),
  public.tp_anular(uuid, text),
  public.tp_salvar_equipe(jsonb),
  public.tp_definir_codigo_acesso(text)
to authenticated;
