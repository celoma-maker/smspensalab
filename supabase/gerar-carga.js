// Transforma os arquivos de conteúdo dos treinamentos em SQL para o banco.
//
//   node supabase/gerar-carga.js <pasta-do-conteudo> > carga.sql
//
// A pasta do conteúdo e o SQL gerado têm resumos de padrões internos da Petrobras
// e o gabarito das provas. Este repositório é público: NÃO os coloque aqui.
const fs = require('fs'), path = require('path');

const pasta = process.argv[2];
if (!pasta) { console.error('Uso: node supabase/gerar-carga.js <pasta-do-conteudo>'); process.exit(1); }

const ler = (f) => JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8'));
const txt = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const json = (v) => `${txt(JSON.stringify(v))}::jsonb`;
const sql = ['begin;'];

// Catálogo: padrões que ainda não têm material aparecem como "em preparação".
for (const [i, p] of ler('_catalogo.json').entries()) {
  sql.push(`insert into treino.padroes (codigo, titulo, ead, ordem) values (${txt(p.codigo)}, ${txt(p.titulo)}, ${!!p.ead}, ${100 + i}) on conflict (codigo) do nothing;`);
}

for (const p of ler('_equipe.json')) {
  sql.push(`insert into treino.equipe (nome, funcao) values (${txt(p.nome)}, ${txt(p.funcao)}) on conflict (nome) do nothing;`);
}

for (const arq of fs.readdirSync(pasta).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort()) {
  const p = ler(arq);
  const falha = (m) => { console.error(`${arq}: ${m}`); process.exit(1); };
  if (!p.codigo || !p.titulo || !p.versao) falha('faltam codigo, titulo ou versao');
  if (!Array.isArray(p.modulos) || !p.modulos.length) falha('sem módulos');
  if (!Array.isArray(p.questoes) || p.questoes.length < 10) falha('a prova precisa de 10 questões ou mais');
  p.questoes.forEach((q, i) => { if (!q.alternativas?.[q.correta]) falha(`questão ${i + 1} sem alternativa correta`); });

  sql.push(`insert into treino.padroes (codigo, titulo, versao, ead, nota_minima, minutos, publicado, aviso, conteudo_programatico, conteudo, ordem)
values (${txt(p.codigo)}, ${txt(p.titulo)}, ${txt(p.versao)}, ${!!p.ead}, ${+p.nota_minima}, ${+p.minutos}, ${!!p.publicado}, ${txt(p.aviso)}, ${txt(p.conteudo_programatico)}, ${json(p.modulos)}, ${+p.ordem || 50})
on conflict (codigo) do update set titulo = excluded.titulo, versao = excluded.versao, ead = excluded.ead,
  nota_minima = excluded.nota_minima, minutos = excluded.minutos, publicado = excluded.publicado, aviso = excluded.aviso,
  conteudo_programatico = excluded.conteudo_programatico, conteudo = excluded.conteudo, ordem = excluded.ordem;`);
  sql.push(`delete from treino.questoes where codigo = ${txt(p.codigo)} and versao = ${txt(p.versao)};`);
  p.questoes.forEach((q, i) => sql.push(`insert into treino.questoes (codigo, versao, ordem, enunciado, alternativas, correta, item) values (${txt(p.codigo)}, ${txt(p.versao)}, ${i + 1}, ${txt(q.enunciado)}, ${json(q.alternativas)}, ${+q.correta}, ${txt(q.item)});`));
}
sql.push('commit;');
console.log(sql.join('\n'));
