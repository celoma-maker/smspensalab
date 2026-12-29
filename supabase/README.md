# Plataforma de treinamentos dos padrões

- `padroes/`: site publicado em `/smspensalab/padroes/`. Não tem etapa de build.
- `supabase/migrations/`: tabelas (schema `treino`, fechado para a API) e funções `tp_*`, o único caminho até os dados.
- `supabase/gerar-carga.js`: transforma os arquivos de conteúdo em SQL.

**Este repositório é público.** Conteúdo dos padrões, questões, gabarito, nomes da equipe e o SQL gerado ficam fora dele, na pasta do projeto (`plataforma-treinamentos/conteudo`).

## Colocar no ar

1. Aplicar as migrações no projeto Supabase.
2. Gerar a carga com `node supabase/gerar-carga.js <pasta-do-conteudo> > carga.sql` e executar no banco.
3. Autorizar cada gestor, que precisa existir em Authentication: `insert into treino.gestores (user_id, nome, qualificacao, responsavel_sms) select id, 'Nome', 'Cargo e registro', false from auth.users where email = '...';`
4. Publicar o site (merge na `main`).

O cadastro é aberto a quem tem o link. O certificado continua dependendo do instrutor, que confere a pessoa antes de confirmar a carga.

## Acrescentar ou atualizar um padrão

Crie um JSON na pasta do conteúdo, com `codigo`, `titulo`, `versao`, `ead`, `nota_minima`, `minutos`, `publicado`, `aviso`, `conteudo_programatico`, `modulos` e pelo menos 10 `questoes` (`correta` começa em 0). Gere e execute a carga de novo. Para uma nova versão do padrão, mude `versao`: as provas já feitas guardam uma cópia das questões respondidas.

`ead: true` só para os padrões que a LPA aceita a distância. Nos demais, a pessoa assina e faz a prova pelo link, e o treinamento só vira presencial quando o instrutor confirma local e hora no painel.

## Retirar um padrão

`update treino.padroes set ativo = false, publicado = false where codigo = '...';` e mover o JSON para fora da pasta do conteúdo. O padrão sai da lista, mas o conteúdo, os registros e os certificados continuam no banco. Para voltar, use `true` nos dois campos.
