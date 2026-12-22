// Painel do SMS: quem fez, quem falta, confirmação da hora e evidências.
let painel = null;
let aba = 'situacao';

const semAcento = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

async function telaPainel() {
  if (!API.sessao) return telaEntrada();
  painel = await API.rpcGestor('tp_painel');
  painel.instrutor = await API.rpcGestor('tp_instrutor');
  const pend = painel.participacoes.filter(semCarga).length;
  const abas = { situacao: 'Quem fez e quem falta', carga: `Confirmar 1 hora${pend ? ` (${pend})` : ''}`, registros: 'Evidências', ajustes: 'Equipe e acesso' };
  tela.innerHTML = `<div class="largura secao"><h1>Painel do SMS</h1>
    <div class="abas" role="tablist">${Object.entries(abas).map(([k, v]) => `<button role="tab" data-aba="${k}" aria-selected="${k === aba}">${v}</button>`).join('')}</div>
    ${painel.codigo_acesso_definido ? '' : '<p class="nota">Defina o código de acesso em "Equipe e acesso" para liberar os cadastros.</p>'}<div id="aba"></div></div>`;
  tela.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => { aba = b.dataset.aba; rota(); }; });
  ({ situacao: abaSituacao, carga: abaCarga, registros: abaRegistros, ajustes: abaAjustes })[aba]($('#aba'));
}

function telaEntrada() {
  tela.innerHTML = `<div class="largura secao"><form id="entrar" style="max-width:420px"><h1>Painel do SMS</h1><p>Use o mesmo e-mail e senha do painel dos outros treinamentos.</p>
    <label>E-mail<input type="email" name="email" autocomplete="username" required></label><label>Senha<input type="password" name="senha" autocomplete="current-password" required></label>
    <p class="erro" role="alert"></p><button type="submit">Entrar</button></form></div>`;
  aoEnviar($('#entrar'), async (f) => {
    await API.entrar(f.email, f.senha);
    try { await telaPainel(); } catch (e) { API.sessao = null; throw e; }
  });
}

// Junta a equipe prevista com quem se cadastrou, comparando os nomes sem acento.
function pessoas() {
  const mapa = new Map();
  for (const p of painel.equipe) mapa.set(semAcento(p.nome), { ...p, prevista: true });
  for (const c of painel.cadastros) {
    const k = semAcento(c.nome);
    mapa.set(k, { nome: c.nome, funcao: c.funcao, ...mapa.get(k), cadastrada: true });
  }
  return [...mapa.entries()].map(([k, p]) => ({ ...p, chave: k })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
function melhorRegistro(chave, codigo) {
  const peso = { APROVADO: 3, EM_CURSO: 2, REPROVADO: 1 };
  return painel.participacoes.filter((p) => p.codigo === codigo && semAcento(p.nome) === chave && peso[p.situacao])
    .sort((a, b) => peso[b.situacao] - peso[a.situacao])[0];
}

const semCarga = (r) => r?.situacao === 'APROVADO' && !r.certificado;

function abaSituacao(o) {
  const cols = painel.padroes.filter((p) => p.publicado);
  const linhas = pessoas();
  const faltam = linhas.filter((l) => cols.some((c) => !melhorRegistro(l.chave, c.codigo)?.certificado)).length;
  o.innerHTML = `<h2>${faltam ? `${faltam} de ${linhas.length} pessoas ainda têm treinamento pendente` : 'Todos concluíram os treinamentos disponíveis'}</h2>
    <div class="rolagem"><table class="matriz"><thead><tr><th>Nome</th>${cols.map((c) => `<th>${esc(c.codigo)}<br>${esc(c.titulo)}</th>`).join('')}</tr></thead><tbody>
    ${linhas.map((l) => `<tr><td><b>${esc(l.nome)}</b><br><span class="suave">${esc(l.funcao)}${l.cadastrada ? '' : ', sem cadastro'}${l.prevista ? '' : ', fora da lista da equipe'}</span></td>
      ${cols.map((c) => { const r = melhorRegistro(l.chave, c.codigo); return `<td>${r ? `${selo(r)}<br><span class="suave">${dia(r.prova_fim || r.presenca_em)}${semCarga(r) ? '<br>Falta confirmar 1 hora' : ''}</span>` : '<span class="selo">Falta</span>'}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div><div class="acoes" style="margin-top:20px"><button class="leve" id="csv">Baixar planilha (CSV)</button></div>
    <p class="suave" style="margin-top:12px">Se o nome cadastrado for diferente do nome da lista, a pessoa aparece duas vezes. Corrija a lista em "Equipe e acesso".</p>`;
  $('#csv').onclick = () => {
    const cel = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
    const corpo = [['Nome', 'Função', 'Padrão', 'Título', 'Versão', 'Modalidade', 'Situação', 'Nota', 'Minutos entre presença e prova', 'Presença', 'Fim da prova', 'Certificado'],
      ...linhas.flatMap((l) => cols.map((c) => { const r = melhorRegistro(l.chave, c.codigo); return [l.nome, l.funcao, c.codigo, c.titulo, r?.versao, r && modalidadeCurta(r), r ? SITUACAO[r.situacao] : 'Falta', num(r?.nota), r?.prova_inicio ? minutosFeitos(r) : '', diaHora(r?.presenca_em), diaHora(r?.prova_fim), r?.certificado]; }))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`\ufeff${corpo.map((l) => l.map(cel).join(';')).join('\r\n')}`], { type: 'text/csv' }));
    a.download = 'situacao-treinamentos-padroes.csv';
    a.click();
  };
}

// O instrutor completa a hora com uma conversa e confirma; aí o certificado sai.
function abaCarga(o) {
  const pend = painel.participacoes.filter(semCarga);
  if (!pend.length) { o.innerHTML = '<h2>Nenhuma confirmação pendente</h2><p>Quem for aprovado na prova aparece aqui para você confirmar a carga de 1 hora e liberar o certificado.</p>'; return; }
  const codigos = [...new Set(pend.map((p) => p.codigo))];
  o.innerHTML = `<form id="carga"><h2>Confirmar 1 hora de treinamento</h2><p>Complete a hora com uma conversa sobre o padrão e confirme aqui. O certificado sai na hora para quem você marcar.</p>
    <label style="max-width:520px">Padrão<select name="codigo">${codigos.map((c) => `<option value="${esc(c)}">${esc(c)}, ${esc(painel.padroes.find((p) => p.codigo === c)?.titulo)}</option>`).join('')}</select></label>
    <div id="gente"></div>
    <label id="onde" style="max-width:520px">Local do treinamento<input name="local" maxlength="120"></label>
    <div class="duplo"><label>Início da conversa<input type="datetime-local" name="inicio"></label><label>Duração da conversa, em minutos<small>Deixe 0 se todos já completaram 1 hora antes da prova</small><input type="number" name="minutos" min="0" max="480" value="0" required></label></div>
    <label style="max-width:520px">Como foi a conversa<select name="forma"><option value="PRESENCIAL">Presencial</option><option value="VIDEO">Por vídeo</option></select></label>
    <label class="marcar"><input type="checkbox" id="declaro" required><span>Confirmo que cada pessoa marcada participou e completou 1 hora de treinamento neste padrão<span id="extra"></span>.</span></label>
    <p class="erro" role="alert"></p><button type="submit">Confirmar e liberar certificados</button></form>`;
  const f = $('#carga');
  const listar = () => {
    const ps = pend.filter((p) => p.codigo === f.codigo.value);
    const presencial = ps.some((p) => !p.ead);
    f.forma.options[1].disabled = presencial;
    if (presencial) f.forma.value = 'PRESENCIAL';
    $('#onde').hidden = !presencial;
    f.local.required = presencial;
    $('#extra').textContent = presencial ? `, de forma presencial no local informado, na versão ${ps[0].versao}, vigente na unidade` : '';
    $('#gente').innerHTML = ps.map((p) => `<label class="alternativa"><input type="checkbox" name="pessoa" value="${esc(p.id)}"><span><b>${esc(p.nome)}</b><br>${dia(p.presenca_em)}: ${tempoFeito(p)} entre a presença e a prova${cumpriuCarga(p) ? '' : `. Faltam ${p.minutos - minutosFeitos(p)} minutos`}</span></label>`).join('');
  };
  f.codigo.onchange = listar; listar();
  aoEnviar(f, async (v) => {
    const min = +v.minutos;
    await API.rpcGestor('tp_concluir_treinamento', { p_ids: [...f.querySelectorAll('[name=pessoa]:checked')].map((x) => x.value), p_conversa_inicio: min && v.inicio ? new Date(v.inicio).toISOString() : null, p_conversa_min: min, p_forma: min ? v.forma : null, p_local: v.local || null });
    avisar('Carga confirmada. Os certificados foram liberados.');
    await rota();
  });
}

function abaRegistros(o) {
  o.innerHTML = `${painel.turmas.length ? `<h2>Listas de presença</h2><ul class="lista">${painel.turmas.map((t) => `<li><div><h3>${esc(t.codigo)}</h3><p>${diaHora(t.aberta_em)}, ${esc(t.local)}, com ${esc(t.instrutor)}. ${t.presentes} participante${t.presentes === 1 ? '' : 's'}.</p></div>
    <div class="acoes"><button class="leve pequeno" data-evid="${esc(t.id)}">Lista e provas</button></div></li>`).join('')}</ul>` : ''}<h2>Evidências por pessoa</h2><label style="max-width:420px">Buscar por nome ou padrão<input id="busca" type="search"></label><div class="rolagem"><table class="empilha"><thead><tr><th>Nome</th><th>Padrão</th><th>Presença</th><th>Situação</th><th>Ações</th></tr></thead><tbody id="linhas"></tbody></table></div>`;
  o.querySelectorAll('[data-evid]').forEach((x) => { x.onclick = () => executar(x, () => telaEvidencia({ p_turma: x.dataset.evid, p_participacao: null })); });
  const listar = () => {
    const b = semAcento($('#busca').value);
    const ps = painel.participacoes.filter((p) => semAcento(`${p.nome} ${p.codigo}`).includes(b));
    $('#linhas').innerHTML = ps.map((p) => `<tr><td data-l="Nome">${esc(p.nome)}</td><td data-l="Padrão">${esc(p.codigo)}</td><td data-l="Presença">${diaHora(p.presenca_em)}</td><td data-l="Situação">${selo(p)}${p.anulado_motivo ? `<br>${esc(p.anulado_motivo)}` : ''}</td>
      <td data-l="Ações"><div class="acoes"><button class="leve pequeno" data-ver="${esc(p.id)}">Evidência</button>${p.situacao === 'ANULADO' ? '' : `<button class="perigo pequeno" data-anular="${esc(p.id)}">Anular</button>`}</div></td></tr>`).join('') || '<tr><td colspan="5">Nenhum registro encontrado.</td></tr>';
    o.querySelectorAll('[data-ver]').forEach((x) => { x.onclick = () => executar(x, () => telaEvidencia({ p_turma: null, p_participacao: x.dataset.ver })); });
    o.querySelectorAll('[data-anular]').forEach((x) => { x.onclick = () => anular(x.dataset.anular); });
  };
  $('#busca').oninput = listar;
  listar();
}

function anular(id) {
  const p = painel.participacoes.find((x) => x.id === id);
  const d = $('#dialogo');
  d.innerHTML = `<form id="anular"><h2>Anular o registro de ${esc(p.nome)}?</h2><p>O registro continua no histórico, marcado como anulado, e o certificado deixa de valer. Não é possível desfazer.</p>
    <label>Motivo<input name="motivo" required maxlength="300"></label><p class="erro" role="alert"></p><div class="acoes"><button type="submit" class="perigo">Anular registro</button><button type="button" class="leve" id="nao">Voltar</button></div></form>`;
  $('#nao', d).onclick = () => d.close();
  aoEnviar($('#anular'), async (f) => { await API.rpcGestor('tp_anular', { p_id: id, p_motivo: f.motivo }); d.close(); await rota(); });
  d.showModal();
}

async function telaEvidencia(args) {
  const e = await API.rpcGestor('tp_evidencia', args);
  if (!e.participantes.length) { avisar('Nenhum participante encontrado.'); return; }
  const um = args.p_participacao ? e.participantes[0] : null;
  const nome = um ? `Evidencia ${um.codigo} ${um.nome}` : `Evidencias ${e.turma.codigo} de ${dia(e.turma.aberta_em).replace(/\//g, '-')}`;
  const certs = e.participantes.filter((p) => p.certificado).map((p) => folhaCertificado(p.certificado)).join('');
  tela.innerHTML = `<div class="largura secao"><h1>Evidência do treinamento</h1><p>${um ? 'Presença, assinatura e prova corrigida.' : 'Lista de presença e provas corrigidas de todo o grupo, em um só arquivo.'} O arquivo mostra o gabarito: envie somente à fiscalização.</p>
    <div class="acoes"><button id="pdf">Salvar em PDF</button>${certs ? '<button class="leve" id="certs">Certificados em PDF</button>' : ''}<button class="leve" id="voltar">Voltar ao painel</button></div><div class="previa">${folhasEvidencia(e, !um)}</div></div>`;
  window.scrollTo(0, 0);
  $('#pdf').onclick = () => imprimir(folhasEvidencia(e, !um), nome, false);
  if (certs) $('#certs').onclick = () => imprimir(certs, nome.replace('Evidencia', 'Certificado'), true);
  $('#voltar').onclick = rota;
}

function abaAjustes(o) {
  o.innerHTML = `<div class="duplo"><form id="equipe"><h2>Equipe que precisa treinar</h2><p>Uma pessoa por linha, com nome e função separados por ponto e vírgula.</p>
    <label>Equipe<textarea name="t" rows="14">${esc(painel.equipe.map((p) => `${p.nome}; ${p.funcao || ''}`).join('\n'))}</textarea></label><p class="erro" role="alert"></p><button type="submit">Salvar equipe</button></form>
    <form id="acesso"><h2>Código de acesso</h2><p>Quem recebe o link precisa deste código para se cadastrar. O código atual não aparece aqui; se esquecer, defina outro.</p>
    <label>Novo código<small>8 caracteres ou mais</small><input name="c" minlength="8" autocapitalize="characters" autocomplete="off" required></label><p class="erro" role="alert"></p><button type="submit">Definir código</button></form></div>`;
  aoEnviar($('#equipe'), async (f) => {
    const equipe = f.t.split('\n').map((l) => l.split(';')).filter((l) => l[0].trim()).map(([nome, funcao]) => ({ nome, funcao: funcao || '' }));
    await API.rpcGestor('tp_salvar_equipe', { p_equipe: equipe });
    avisar('Equipe salva.');
    await rota();
  });
  aoEnviar($('#acesso'), async (f) => { await API.rpcGestor('tp_definir_codigo_acesso', { p_codigo: f.c }); avisar('Código definido.'); await rota(); });
}
