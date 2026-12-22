// Monta o certificado e a evidência para impressão (Imprimir > Salvar como PDF).
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FUSO = { timeZone: 'America/Sao_Paulo' };
const dia = (v) => (v ? new Date(v).toLocaleDateString('pt-BR', FUSO) : '');
const hora = (v) => (v ? new Date(v).toLocaleTimeString('pt-BR', { ...FUSO, hour: '2-digit', minute: '2-digit' }) : '');
const diaHora = (v) => (v ? `${dia(v)} às ${hora(v)}` : '');
const num = (v) => (v == null ? '' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
const carga = (min) => (min % 60 ? `${min} minutos` : `${min / 60} hora${min > 60 ? 's' : ''}`);
// Tempo entre a presença e a prova, só para o painel. A evidência traz os horários
// reais e a confirmação da carga feita pelo instrutor.
const minutosFeitos = (p) => Math.floor((p.tempo_seg || 0) / 60);
const cumpriuCarga = (p) => minutosFeitos(p) >= p.minutos;
const tempoFeito = (p) => { const m = minutosFeitos(p); return m < 1 ? 'menos de 1 minuto' : `${m} minuto${m === 1 ? '' : 's'}`; };
const codigoCert = (c) => String(c).replace(/(.{4})(?=.)/g, '$1-');
const imagem = (v) => (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v || '') ? v : '');
const modalidade = (m) => (m === 'EAD' ? 'a distância (EAD)' : 'presencial');
// O padrão presencial só vira presencial quando o instrutor confirma local e hora no painel.
const modalidadeCurta = (p) => (p.modalidade === 'PRESENCIAL' ? 'Presencial' : p.ead ? 'EAD' : 'Presencial, a confirmar pelo instrutor');
const SITUACAO = { EM_CURSO: 'Em andamento', APROVADO: 'Aprovado', REPROVADO: 'Reprovado', ANULADO: 'Anulado' };
const enderecoValidar = () => `${location.origin}${location.pathname}#validar`;

// Quem assina: instrutor, responsável pelo SMS (junto, se for a mesma pessoa) e colaborador.
function assinaturas(c) {
  const equipe = c.instrutor === c.responsavel
    ? [[c.instrutor, c.instrutor_qualificacao, 'Instrutor e responsável pelo SMS']]
    : [[c.instrutor, c.instrutor_qualificacao, 'Instrutor'], [c.responsavel, c.responsavel_qualificacao, 'Responsável pelo SMS']];
  return [...equipe, [c.nome, c.funcao, 'Colaborador']];
}

function folhaCertificado(c) {
  const mesmoDia = dia(c.presenca_em) === dia(c.prova_fim);
  const quando = mesmoDia ? `em ${dia(c.prova_fim)}` : `de ${dia(c.presenca_em)} a ${dia(c.prova_fim)}`;
  return `<section class="folha certificado">
    <div class="alto"><img src="${window.LOGO || 'logo.png'}" alt="Pensalab"><p>Código de validação<br><b>${esc(codigoCert(c.certificado))}</b></p></div>
    <h1>Certificado de treinamento</h1>
    <p>Certificamos que</p>
    <p class="pessoa">${esc(c.nome)}</p>
    <p>${esc(c.funcao)}, ${esc(c.empresa)}${c.contrato ? `, contrato ${esc(c.contrato)}` : ''}, participou do treinamento no padrão
      <b>${esc(c.codigo)}, ${esc(c.titulo)}</b>, versão ${esc(c.versao)}, na modalidade ${modalidade(c.modalidade)}, ${quando}${c.local ? `, em ${esc(c.local)}` : ''},
      e foi aprovado na prova com nota ${num(c.nota)}% (mínimo de ${c.nota_minima}%).</p>
    <p>Carga horária: <b>${carga(c.minutos)}</b></p>
    <p class="programa"><b>Conteúdo:</b> ${esc(c.conteudo_programatico)}</p>
    <div class="assinar">
      ${assinaturas(c).map(([nome, qualificacao, papel]) => `<div>${esc(nome)}<br>${esc(qualificacao)}<br>${papel}</div>`).join('')}
    </div>
    <p class="rodape">Emitido em ${diaHora(c.emitido_em)} a partir do registro de presença e da prova. Confira a validade em ${esc(enderecoValidar())}</p>
  </section>`;
}

const cabecalho = (titulo) => `<header><img src="${window.LOGO || 'logo.png'}" alt="Pensalab"><p><b>${titulo}</b><br>SMS Pensalab<br>Gerado em ${diaHora(new Date())}</p></header>`;

function folhaPresenca(t, ps) {
  const a = ps[0] || {};
  return `<section class="folha">${cabecalho('Lista de presença')}
    <h1>${esc(t.codigo)}, ${esc(a.titulo)}</h1>
    <table><tbody>
      <tr><td><b>Versão do padrão</b></td><td>${esc(t.versao)}</td><td><b>Modalidade</b></td><td>Presencial</td></tr>
      <tr><td><b>Início do treinamento</b></td><td>${diaHora(t.aberta_em)}</td><td><b>Carga prevista</b></td><td>${a.minutos ? carga(a.minutos) : ''}, mais a prova</td></tr>
      <tr><td><b>Local</b></td><td>${esc(t.local)}</td><td><b>Instrutor</b></td><td>${esc(t.instrutor)}<br>${esc(t.instrutor_qualificacao)}</td></tr>
      <tr><td><b>Conteúdo</b></td><td colspan="3">${esc(a.conteudo_programatico)}</td></tr>
    </tbody></table>
    <h2>Participantes</h2>
    <table><thead><tr><th>Nº</th><th>Nome</th><th>Função e empresa</th><th>Presença</th><th>Assinatura</th><th>Nota</th><th>Resultado</th></tr></thead><tbody>
      ${ps.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.nome)}</td><td>${esc(p.funcao)}<br>${esc(p.empresa)}</td><td>${dia(p.presenca_em)}<br>${hora(p.presenca_em)}</td>
        <td><img class="rubrica" src="${imagem(p.assinatura)}" alt="Assinatura"></td><td>${p.nota == null ? '' : `${num(p.nota)}%`}</td>
        <td>${SITUACAO[p.situacao]}${p.situacao === 'ANULADO' ? `: ${esc(p.anulado_motivo)}` : ''}</td></tr>`).join('')}
    </tbody></table>
    <p class="rodape">Presença e assinatura registradas pelo próprio participante, no aparelho usado no treinamento, com data e hora do servidor.</p>
    <div class="assinar"><div>${esc(t.instrutor)}<br>Instrutor</div></div>
  </section>`;
}

function cargaConfirmada(p) {
  if (!p.carga_confirmada_em) return 'Ainda não confirmada pelo instrutor';
  const conversa = p.conversa_min ? ` Inclui conversa ${p.conversa_forma === 'VIDEO' ? 'por vídeo' : 'presencial'} de ${p.conversa_min} minutos, em ${diaHora(p.conversa_inicio)}.` : '';
  return `${carga(p.minutos)}, confirmada por ${esc(p.carga_confirmada_por)} em ${diaHora(p.carga_confirmada_em)}.${p.local ? ` Treinamento presencial em ${esc(p.local)}.` : ''}${conversa}`;
}

function folhaProva(p) {
  const letra = (i) => 'abcdefgh'[i];
  const provas = p.respostas ? p.respostas.map((q) => `<div class="questao"><p><b>${q.ordem}. ${esc(q.enunciado)}</b></p><ul>
      ${q.alternativas.map((a, i) => `<li class="${i === q.marcada ? 'marcada' : ''}">(${i === q.marcada ? 'X' : '&nbsp;&nbsp;'}) ${letra(i)}) ${esc(a)}</li>`).join('')}</ul>
      <p>${q.marcada === q.correta ? 'Certa.' : `Errada. Resposta correta: ${letra(q.correta)}.`} Item do padrão: ${esc(q.item)}</p></div>`).join('')
    : '<p>A prova ainda não foi feita.</p>';
  return `<section class="folha">${cabecalho('Evidência da prova')}
    <h1>${esc(p.codigo)}, ${esc(p.titulo)}</h1>
    <table><tbody>
      <tr><td><b>Participante</b></td><td>${esc(p.nome)}</td><td><b>Função</b></td><td>${esc(p.funcao)}</td></tr>
      <tr><td><b>Empresa</b></td><td>${esc(p.empresa)}</td><td><b>Contrato</b></td><td>${esc(p.contrato || 'Não informado')}</td></tr>
      <tr><td><b>Versão do padrão</b></td><td>${esc(p.versao)}</td><td><b>Modalidade</b></td><td>${modalidadeCurta(p)}</td></tr>
      <tr><td><b>Presença</b></td><td>${diaHora(p.presenca_em)}</td><td><b>Prova</b></td><td>${p.prova_fim ? `${diaHora(p.prova_inicio)} até ${hora(p.prova_fim)}` : ''}</td></tr>
      <tr><td><b>Resultado</b></td><td>${SITUACAO[p.situacao]}${p.nota == null ? '' : `, ${p.acertos} de ${p.total} (${num(p.nota)}%). Mínimo: ${p.nota_minima}%`}${p.situacao === 'ANULADO' ? `. Motivo: ${esc(p.anulado_motivo)}` : ''}</td>
        <td><b>Assinatura</b></td><td><img class="rubrica" src="${imagem(p.assinatura)}" alt="Assinatura"></td></tr>
      <tr><td><b>Carga horária</b></td><td colspan="3">${cargaConfirmada(p)}</td></tr>
      ${p.certificado ? `<tr><td><b>Certificado</b></td><td colspan="3">${esc(codigoCert(p.certificado.certificado))}</td></tr>` : ''}
    </tbody></table>
    <h2>Respostas</h2>${provas}
    <p class="rodape">Respostas gravadas no envio da prova e corrigidas pelo sistema. Registro ${esc(p.id)}</p>
  </section>`;
}

// A lista de presença só entra quando a evidência é da turma inteira.
const folhasEvidencia = (e, comLista) => (comLista ? folhaPresenca(e.turma, e.participantes) : '') + e.participantes.map(folhaProva).join('');

function imprimir(html, titulo, paisagem) {
  const area = document.getElementById('impresso');
  area.innerHTML = `<style>@page { size: A4 ${paisagem ? 'landscape' : 'portrait'}; margin: ${paisagem ? '10mm' : '14mm'}; }</style>${html}`;
  const antes = document.title;
  document.title = titulo; // vira o nome sugerido do PDF
  const imagens = [...area.querySelectorAll('img')].map((i) => i.decode().catch(() => {}));
  Promise.all(imagens).then(() => { window.print(); document.title = antes; });
}
