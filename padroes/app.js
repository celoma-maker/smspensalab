const CHAVE = 'padroes_chave';
const $ = (s, onde = document) => onde.querySelector(s);
const tela = $('#tela');
let dados = null;     // resposta de tp_inicio
let relogio = null;   // temporizadores da tela aberta
let pulso = null;

const negrito = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const token = () => guarda.ler(CHAVE);

function avisar(texto, ruim) {
  const a = $('#aviso');
  a.textContent = texto;
  a.className = `visivel${ruim ? ' ruim' : ''}`;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { a.className = ''; }, 5000);
}

// Liga um formulário ou botão a uma ação, travando o botão e mostrando o erro no lugar.
async function executar(botao, acao, erroEm) {
  if (erroEm) erroEm.textContent = '';
  botao.disabled = true;
  try { await acao(); } catch (e) {
    if (erroEm) erroEm.textContent = e.message; else avisar(e.message, true);
  } finally { botao.disabled = false; }
}
function aoEnviar(form, acao) {
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    executar($('[type=submit]', form), () => acao(Object.fromEntries(new FormData(form))), $('.erro', form));
  });
}

async function carregar() {
  if (!token()) { dados = null; return; }
  try { dados = await API.rpc('tp_inicio', { p_token: token() }); } catch (e) {
    if (e.codigo !== 'P0002') throw e;
    guarda.gravar(CHAVE, null);
    dados = null;
    avisar(e.message, true);
  }
}

// ------------------------------------------------------------ cadastro e lista

function telaCadastro() {
  tela.innerHTML = `<section class="capa"><div class="largura">
    <div>
      <h1>Treinamentos dos padrões Petrobras</h1>
      <p>Faça aqui os treinamentos exigidos antes do embarque. A carga prevista é de 1 hora por padrão, mais a prova.</p>
      <ol><li>Faça seu cadastro.</li><li>Registre a presença e assine.</li><li>Estude os módulos.</li><li>Responda a prova.</li><li>Baixe o certificado.</li></ol>
      <img src="${window.ARARA || 'arara.png'}" alt="">
    </div>
    <form class="ficha" id="cadastro">
      <h2>Seu cadastro</h2>
      <label>Nome completo<small>Como deve aparecer no certificado</small><input name="nome" autocomplete="name" required maxlength="120"></label>
      <label>Função<input name="funcao" autocomplete="organization-title" required maxlength="80"></label>
      <label>Empresa<input name="empresa" value="Pensalab" required maxlength="80"></label>
      <label>Contrato<input name="contrato" value="4600690718" required maxlength="80"></label>
      <label>Código de acesso<small>Informado pelo SMS da Pensalab</small><input name="acesso" autocapitalize="characters" autocomplete="off" required></label>
      <label class="marcar"><input type="checkbox" required><span>Sou a pessoa identificada acima. Sei que meu cadastro, minha assinatura e minhas respostas serão guardados pela Pensalab e enviados à Petrobras como evidência do treinamento.</span></label>
      <p class="erro" role="alert"></p>
      <button type="submit">Fazer cadastro</button>
    </form></div></section>`;
  aoEnviar($('#cadastro'), async (f) => {
    const r = await API.rpc('tp_cadastrar', { p_codigo_acesso: f.acesso, p_nome: f.nome, p_funcao: f.funcao, p_empresa: f.empresa, p_contrato: f.contrato });
    guarda.gravar(CHAVE, r.token);
    await rota();
  });
}

const ultima = (codigo) => dados.participacoes.find((p) => p.codigo === codigo && p.situacao !== 'ANULADO');
function selo(p) {
  if (!p) return '<span class="selo">Não iniciado</span>';
  const classe = { APROVADO: 'ok', REPROVADO: 'falha', EM_CURSO: 'andando' }[p.situacao] || '';
  return `<span class="selo ${classe}">${SITUACAO[p.situacao]}${p.nota == null ? '' : `, ${num(p.nota)}%`}</span>`;
}

function telaLista() {
  const c = dados.colaborador;
  const prontos = dados.padroes.filter((p) => p.publicado);
  const outros = dados.padroes.filter((p) => !p.publicado);
  const feitos = prontos.filter((p) => dados.participacoes.some((x) => x.codigo === p.codigo && x.situacao === 'APROVADO')).length;
  tela.innerHTML = `<div class="largura secao">
    <h1>Seus treinamentos</h1>
    <p>${esc(c.nome)}, ${esc(c.funcao)}, ${esc(c.empresa)}. Contrato ${esc(c.contrato)}. <button class="leve pequeno" id="trocar">Não é você?</button></p>
    <p><b>${feitos} de ${prontos.length}</b> treinamentos disponíveis concluídos.</p>
    <ul class="lista">${prontos.map((p) => `<li><div><h3>${esc(p.titulo)}</h3>
      <p class="suave">${esc(p.codigo)}, versão ${esc(p.versao)}. ${p.ead ? 'Aceito a distância' : 'Turma presencial'}. ${carga(p.minutos)}, mais prova de ${p.questoes} questões.</p></div>
      <div class="acoes">${selo(ultima(p.codigo))}<a class="botao" href="#t-${esc(p.codigo)}">Abrir</a></div></li>`).join('')}</ul>
    ${outros.length ? `<h2>Em preparação</h2><ul class="lista breve">${outros.map((p) => `<li><span>${esc(p.titulo)}</span><span class="suave">${esc(p.codigo)}</span></li>`).join('')}</ul>` : ''}
  </div>`;
  $('#trocar').onclick = () => confirmar('Trocar de pessoa neste aparelho?',
    'Os registros já feitos continuam guardados, mas este aparelho deixa de mostrar os certificados. Baixe os certificados antes de sair.',
    'Trocar de pessoa', () => { guarda.gravar(CHAVE, null); dados = null; telaCadastro(); });
}

function confirmar(titulo, texto, rotulo, acao) {
  const d = $('#dialogo');
  d.innerHTML = `<h2>${esc(titulo)}</h2><p>${esc(texto)}</p><p class="erro" role="alert"></p><div class="acoes"><button id="sim">${esc(rotulo)}</button><button class="leve" id="nao">Voltar</button></div>`;
  $('#nao', d).onclick = () => d.close();
  $('#sim', d).onclick = (ev) => executar(ev.target, async () => { await acao(); d.close(); }, $('.erro', d));
  d.showModal();
}

// ------------------------------------------------------------ treinamento

function mostrarTela(b) {
  const itens = (x) => (Array.isArray(x) ? `<ul>${x.map((i) => `<li>${negrito(i)}</li>`).join('')}</ul>` : `<p>${negrito(x)}</p>`);
  let corpo = '';
  if (b.k === 'dark') corpo = `<div class="frase"><p class="f">${negrito(b.f)}</p><p>${negrito(b.x)}</p><p class="q">${negrito(b.q)}</p></div>`;
  else if (b.k === 'tab') {
    corpo = `<div class="rolagem"><table class="empilha"><thead><tr>${b.h.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>
      ${b.r.map((r) => `<tr>${r.map((c, i) => `<td data-l="${esc(b.h[i])}">${negrito(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else {
    corpo = `<div class="cartoes ${b.k === 'passos' ? 'sequencia' : ''}">${b.c.map(([t, x]) => `<div><h4 class="${/^\d+ (hora|minuto|jornada)/.test(t) ? 'numero' : ''}">${negrito(t)}</h4>${itens(x)}</div>`).join('')}</div>`;
  }
  return `<article class="tela-curso"><h3 class="t">${negrito(b.t)}</h3>${b.intro ? `<p>${negrito(b.intro)}</p>` : ''}${corpo}
    ${b.ref ? `<p class="suave" style="margin-top:10px">Referência no padrão: ${esc(b.ref)}</p>` : ''}</article>`;
}

async function telaTreinamento(codigo) {
  const d = dados.padroes.find((p) => p.codigo === codigo && p.publicado);
  if (!d) { location.hash = '#inicio'; return; }
  const p = ultima(codigo);
  const aberta = p?.situacao === 'EM_CURSO' ? p : null;
  const etapa = !p ? 0 : aberta ? (aberta.prova_inicio ? 2 : 1) : p.situacao === 'APROVADO' ? 3 : 0;
  tela.innerHTML = `<div class="cabeca"><div class="largura"><a href="#inicio">Voltar aos treinamentos</a><h1>${esc(d.titulo)}</h1>
      <p>${esc(d.codigo)}, versão ${esc(aberta?.versao || d.versao)}</p></div></div>
    <div class="largura"><ol class="etapas">${['Presença', 'Módulos', 'Prova', 'Certificado'].map((n, i) => `<li class="${i < etapa ? 'feita' : ''} ${i === etapa ? 'atual' : ''}" ${i === etapa ? 'aria-current="step"' : ''}>${n}</li>`).join('')}</ol></div>
    <div class="largura secao">${d.aviso ? `<p class="nota">${esc(d.aviso)}</p>` : ''}<div id="situacao"></div><div id="curso"></div></div>`;

  const s = $('#situacao');
  if (aberta) blocoAndamento(s, d, aberta);
  else if (p?.situacao === 'APROVADO') blocoAprovado(s, p);
  else blocoPresenca(s, d, p);

  const modulos = await API.rpc('tp_conteudo', { p_token: token(), p_codigo: codigo });
  if ($('#curso')) blocoModulos($('#curso'), d, modulos);
}

function blocoPresenca(s, d, anterior) {
  s.innerHTML = `${anterior?.situacao === 'REPROVADO' ? `<p class="nota">Você fez ${num(anterior.nota)}% na última prova e o mínimo é ${d.nota_minima}%. Refaça o treinamento, registrando nova presença.</p>` : ''}
    <form class="caixa" id="presenca"><h2>Registre sua presença</h2><div class="duplo"><div>
      <p>${d.ead ? 'Este treinamento pode ser feito a distância. Se você estiver em uma turma presencial, digite o código dela.'
        : 'Este treinamento é presencial. O instrutor mostra o código da turma na sala.'}</p>
      <label>Código da turma${d.ead ? '<small>Deixe em branco se estiver fazendo a distância</small>' : ''}<input name="turma" autocapitalize="characters" autocomplete="off" maxlength="6" ${d.ead ? '' : 'required'}></label>
      <p>A carga prevista é de ${carga(d.minutos)}, mais a prova.</p></div>
      <div><p style="margin-bottom:4px"><b>Assinatura</b></p><canvas class="quadro" id="quadro" aria-label="Quadro para assinar com o dedo ou o mouse"></canvas>
      <div class="acoes" style="margin-top:8px"><span class="suave">Assine com o dedo ou o mouse.</span><button type="button" class="leve pequeno" id="limpar">Limpar</button></div></div></div>
      <p class="erro" role="alert"></p><button type="submit">Registrar presença</button></form>`;
  const quadro = prepararQuadro($('#quadro'));
  $('#limpar').onclick = quadro.limpar;
  aoEnviar($('#presenca'), async (f) => {
    if (quadro.vazio()) throw new Error('Assine no quadro antes de registrar a presença.');
    await API.rpc('tp_registrar_presenca', { p_token: token(), p_codigo: d.codigo, p_senha_turma: f.turma, p_assinatura: quadro.imagem() });
    avisar('Presença registrada.');
    await rota();
  });
}

function prepararQuadro(c) {
  const g = c.getContext('2d');
  const r = c.getBoundingClientRect();
  let tracos = 0, desenhando = false;
  c.width = Math.round(r.width); c.height = Math.round(r.height);
  Object.assign(g, { lineWidth: 2.6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#0b2545' });
  // Se a tela girar, o quadro muda de tamanho mas o desenho mantém a escala interna.
  const ponto = (e) => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
  c.onpointerdown = (e) => { desenhando = true; try { c.setPointerCapture(e.pointerId); } catch { /* segue sem captura */ } g.beginPath(); g.moveTo(...ponto(e)); };
  c.onpointermove = (e) => { if (!desenhando) return; g.lineTo(...ponto(e)); g.stroke(); tracos++; };
  c.onpointerup = c.onpointercancel = () => { desenhando = false; };
  return {
    limpar: () => { g.clearRect(0, 0, c.width, c.height); tracos = 0; },
    vazio: () => tracos < 8,
    imagem: () => {
      const m = document.createElement('canvas');
      const k = Math.min(1, 480 / c.width);
      m.width = c.width * k; m.height = c.height * k;
      m.getContext('2d').drawImage(c, 0, 0, m.width, m.height);
      return m.toDataURL('image/png');
    },
  };
}

function blocoAndamento(s, d, p) {
  const ead = p.modalidade === 'EAD';
  let seg = p.tempo_seg;
  s.innerHTML = `<div class="caixa"><div class="duplo"><div>
      <h2>Tempo de treinamento</h2><p class="relogio" id="relogio"></p><div class="barra"><i id="andou"></i></div>
      <p class="suave">Carga prevista: ${carga(p.minutos)}. O tempo é só informativo e não trava a prova.</p></div>
      <div><p>Presença registrada em ${diaHora(p.presenca_em)}.${p.turma ? ` Turma em ${esc(p.turma.local)}, com ${esc(p.turma.instrutor)}.` : ''}</p>
      <p>O tempo real fica registrado na evidência.${ead ? ' Ele conta enquanto esta página estiver aberta na tela.' : ''}</p>
      <div class="acoes"><button id="fazer-prova">${p.prova_inicio ? 'Continuar a prova' : 'Começar a prova'}</button><a class="botao leve" href="#inicio">Outros treinamentos</a></div></div></div></div>`;
  const mostra = () => {
    $('#relogio').textContent = `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;
    $('#andou').style.width = `${p.minutos ? Math.min(100, seg / (p.minutos * 60) * 100) : 100}%`;
  };
  mostra();
  if (!p.prova_inicio) {
    const conta = () => !ead || document.visibilityState === 'visible';
    const sincronizar = async (retomando) => {
      try {
        const n = await API.rpc('tp_pulso', { p_token: token(), p_id: p.id, p_retomando: retomando });
        seg = n.tempo_seg;
        if ($('#relogio')) mostra();
      } catch { /* tenta de novo no próximo pulso */ }
    };
    relogio = setInterval(() => { if (conta()) { seg++; mostra(); } }, 1000);
    pulso = setInterval(() => { if (conta()) sincronizar(false); }, 30000);
    sincronizar(true);
    if (ead) aoVoltar = () => sincronizar(document.visibilityState === 'visible');
  }
  $('#fazer-prova').onclick = (ev) => {
    if (p.prova_inicio || seg >= p.minutos * 60) return executar(ev.target, () => telaProva(d, p));
    return confirmar('Começar a prova agora?', `Você tem ${tempoFeito({ tempo_seg: seg })} de treinamento e a carga prevista é de ${carga(p.minutos)}. O tempo real fica na evidência e para de contar quando a prova começa.`,
      'Começar a prova', () => telaProva(d, p));
  };
}
let aoVoltar = null;
document.addEventListener('visibilitychange', () => aoVoltar?.());

function blocoAprovado(s, p) {
  s.innerHTML = `<div class="caixa"><h2>Treinamento concluído</h2><p>Você acertou ${p.acertos} de ${p.total} (${num(p.nota)}%) em ${diaHora(p.prova_fim)}.</p>
    <a class="botao" href="#c-${esc(p.id)}">Ver certificado</a></div>`;
}

function blocoModulos(onde, d, modulos) {
  const chave = `padroes_vistos_${d.codigo}_${d.versao}`;
  let vistos;
  try { vistos = new Set(JSON.parse(guarda.ler(chave) || '[]')); } catch { vistos = new Set(); }
  onde.innerHTML = `<h2>Módulos</h2><div class="curso"><nav class="indice" aria-label="Módulos">${modulos.map((m, i) => `<button data-i="${i}">${esc(m.titulo)}</button>`).join('')}</nav><div id="modulo"></div></div>`;
  const abrir = (i, rolar) => {
    vistos.delete(i); vistos.add(i); // o último da lista é onde a pessoa parou
    guarda.gravar(chave, JSON.stringify([...vistos]));
    onde.querySelectorAll('.indice button').forEach((b, j) => {
      b.classList.toggle('visto', vistos.has(j));
      j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    });
    $('#modulo').innerHTML = `<h2>${i + 1}. ${esc(modulos[i].titulo)}</h2>${modulos[i].telas.map(mostrarTela).join('')}
      <div class="acoes">${i ? '<button class="leve" id="antes">Módulo anterior</button>' : ''}${i < modulos.length - 1 ? '<button id="depois">Próximo módulo</button>' : ''}</div>`;
    if ($('#antes')) $('#antes').onclick = () => abrir(i - 1, true);
    if ($('#depois')) $('#depois').onclick = () => abrir(i + 1, true);
    if (rolar) onde.scrollIntoView({ block: 'start' });
  };
  onde.querySelectorAll('.indice button').forEach((b) => { b.onclick = () => abrir(+b.dataset.i, true); });
  abrir(Math.min([...vistos].pop() || 0, modulos.length - 1));
}

// ------------------------------------------------------------ prova e certificado

async function telaProva(d, p) {
  const questoes = await API.rpc('tp_iniciar_prova', { p_token: token(), p_id: p.id });
  pararRelogios();
  const chave = `padroes_rascunho_${p.id}`;
  let rascunho;
  try { rascunho = JSON.parse(guarda.ler(chave) || '{}'); } catch { rascunho = {}; }
  tela.innerHTML = `<div class="cabeca"><div class="largura"><h1>Prova: ${esc(d.titulo)}</h1><p>${questoes.length} questões, uma alternativa em cada. Mínimo para aprovação: ${p.nota_minima}%.</p></div></div>
    <form class="largura secao" id="prova">${questoes.map((q, n) => `<fieldset id="q${q.ordem}"><legend>${n + 1}. ${esc(q.enunciado)}</legend>
      ${q.alternativas.map((a, i) => `<label class="alternativa"><input type="radio" name="${q.ordem}" value="${i}" ${rascunho[q.ordem] === String(i) ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}</fieldset>`).join('')}
      <p style="margin-top:24px">Depois de enviar, não é possível mudar as respostas.</p><p class="erro" role="alert"></p><button type="submit">Enviar prova</button></form>`;
  window.scrollTo(0, 0);
  const form = $('#prova');
  form.onchange = () => guarda.gravar(chave, JSON.stringify(Object.fromEntries(new FormData(form))));
  aoEnviar(form, async (f) => {
    const falta = questoes.filter((q) => f[q.ordem] == null);
    if (falta.length) {
      $(`#q${falta[0].ordem}`).scrollIntoView({ block: 'center' });
      throw new Error(falta.length === 1 ? `Falta responder a questão ${falta[0].ordem}.` : `Faltam as questões ${falta.map((q) => q.ordem).join(', ')}.`);
    }
    const r = await API.rpc('tp_enviar_prova', { p_token: token(), p_id: p.id, p_respostas: questoes.map((q) => ({ ordem: q.ordem, marcada: +f[q.ordem] })) });
    guarda.gravar(chave, null);
    await carregar();
    telaResultado(d, r);
  });
}

function telaResultado(d, r) {
  const ok = r.situacao === 'APROVADO';
  tela.innerHTML = `<div class="cabeca"><div class="largura"><h1>${ok ? 'Você foi aprovado' : 'Você não atingiu a nota mínima'}</h1><p>${esc(d.codigo)}, ${esc(d.titulo)}</p></div></div>
    <div class="largura secao"><p class="placar">${num(r.nota)}%</p><p>${r.acertos} de ${r.total} questões certas. O mínimo é ${r.nota_minima}%.</p>
    ${r.rever.length ? `<h2>Itens do padrão para rever</h2><ul>${r.rever.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
    ${ok ? '' : '<p>Refaça o treinamento e a prova antes do embarque. Fale com o SMS para participar de nova turma.</p>'}
    <div class="acoes">${ok ? `<a class="botao" href="#c-${esc(r.id)}">Ver certificado</a>` : `<a class="botao" href="#t-${esc(d.codigo)}">Voltar ao treinamento</a>`}<a class="botao leve" href="#inicio">Outros treinamentos</a></div></div>`;
  window.scrollTo(0, 0);
}

async function telaCertificado(id) {
  const c = await API.rpc('tp_certificado', { p_token: token(), p_id: id });
  tela.innerHTML = `<div class="largura secao"><h1>Seu certificado</h1><p>No celular ou no computador, toque em Salvar em PDF e escolha a opção de salvar como PDF na tela de impressão.</p>
    <div class="acoes"><button id="pdf">Salvar em PDF</button><a class="botao leve" href="#inicio">Outros treinamentos</a></div><div class="previa">${folhaCertificado(c)}</div></div>`;
  $('#pdf').onclick = () => imprimir(folhaCertificado(c), `Certificado ${c.codigo} ${c.nome}`, true);
}

function telaValidar() {
  tela.innerHTML = `<div class="largura secao"><h1>Validar certificado</h1><p>Digite o código que aparece no certificado.</p>
    <form id="validar" style="max-width:460px"><label>Código de validação<input name="c" autocapitalize="characters" autocomplete="off" required placeholder="XXXX-XXXX-XXXX"></label><p class="erro" role="alert"></p><button type="submit">Validar</button></form><div id="achado" aria-live="polite" style="margin-top:28px"></div></div>`;
  aoEnviar($('#validar'), async (f) => {
    const r = await API.rpc('tp_validar', { p_certificado: f.c });
    $('#achado').innerHTML = r.valido ? `<div class="caixa"><h2>Certificado válido</h2><p><b>${esc(r.nome)}</b><br>${esc(r.codigo)}, ${esc(r.titulo)}, versão ${esc(r.versao)}<br>Treinamento ${modalidade(r.modalidade)}, concluído em ${dia(r.data)}</p></div>`
      : `<div class="caixa"><h2>${r.nome ? 'Certificado anulado' : 'Certificado não encontrado'}</h2><p>${r.nome ? 'Este certificado foi anulado pelo SMS da Pensalab e não vale mais.' : 'Confira se o código foi digitado corretamente.'}</p></div>`;
  });
}

// ------------------------------------------------------------ navegação

function pararRelogios() { clearInterval(relogio); clearInterval(pulso); aoVoltar = null; }

async function rota() {
  pararRelogios();
  const h = decodeURIComponent(location.hash.slice(1)) || 'inicio';
  const secao = ['validar', 'painel'].includes(h) ? h : 'inicio';
  document.querySelectorAll('[data-nav]').forEach((a) => (a.dataset.nav === secao ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  window.scrollTo(0, 0);
  try {
    if (h === 'validar') return telaValidar();
    if (h === 'painel') return await telaPainel();
    await carregar();
    if (!dados) return telaCadastro();
    if (h.startsWith('t-')) return await telaTreinamento(h.slice(2));
    if (h.startsWith('c-')) return await telaCertificado(h.slice(2));
    return telaLista();
  } catch (e) {
    tela.innerHTML = `<div class="largura secao"><h1>Não foi possível abrir</h1><p>${esc(e.message)}</p><button id="denovo">Tentar de novo</button></div>`;
    $('#denovo').onclick = rota;
  }
}
window.addEventListener('hashchange', rota);
document.addEventListener('DOMContentLoaded', rota);
