// Pop-up de boas-vindas: uma plataforma que acende conforme a pessoa toca nos pontos.
// Só apresentação. Nada daqui é gravado no banco nem conta como treinamento.
const CHAVE_BV = 'padroes_boasvindas';
const PONTOS = [
  { id: 'heli', x: 158, y: 136, t: 'Heliponto', f: 'Embarque só com os treinamentos em dia. É assim que todos voltam para casa bem.' },
  { id: 'casa', x: 166, y: 212, t: 'Planejamento', f: 'Nenhum trabalho começa sem planejamento e autorização. Na dúvida, pare e pergunte.' },
  { id: 'torre', x: 290, y: 118, t: 'Trabalho em altura', f: 'Antes de subir, confira o cinto e amarre as ferramentas.' },
  { id: 'eletrica', x: 282, y: 291, t: 'Eletricidade', f: 'Teste antes de tocar, mesmo que alguém diga que já desligou.' },
  { id: 'carga', x: 415, y: 158, t: 'Movimentação de cargas', f: 'Nunca fique sob carga suspensa. Nem por um segundo.' },
];

function cenaPlataforma() {
  // c(dia, noite): a cor vai da noite para o dia à medida que os pontos acendem.
  const c = (dia, noite) => `fill="${noite}" data-cor="${noite},${dia}"`;
  const l = (dia, noite) => `stroke="${noite}" data-traco="${noite},${dia}"`;
  const caixa = (x, y, w, h, dia, noite, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${c(dia, noite)} ${extra}/>`;
  const luz = (x, y, r = 26) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#bv-brilho)"/><circle cx="${x}" cy="${y}" r="2.6" fill="#fff6d8"/>`;
  const pessoa = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-3.6 0v-9h7.2v9h-2.7v-5h-1.8v5z" fill="#f26a12"/><circle cy="-11.6" r="2.7" fill="#c98d63"/><path d="M-3.8-12a3.8 3.8 0 0 1 7.6 0z" fill="#fff"/></g>`;
  const estrelas = [[40, 50], [92, 96], [130, 34], [210, 60], [246, 24], [352, 44], [396, 82], [452, 30], [508, 74], [536, 130], [26, 160], [66, 232], [350, 116], [500, 168], [226, 118]];

  // torre de perfuração treliçada
  const meia = (y) => 9 + (y - 62) * 0.155;
  let trelica = '';
  for (let y = 62; y < 248; y += 23.25) {
    const a = meia(y), b = meia(y + 23.25), n = y + 23.25;
    trelica += `M${290 - a} ${y}L${290 + b} ${n}M${290 + a} ${y}L${290 - b} ${n}M${290 - b} ${n}H${290 + b}`;
  }
  const janelas = [0, 1, 2].flatMap((i) => [0, 1, 2, 3, 4].map((j) => `<rect x="${125 + j * 18}" y="${181 + i * 22}" width="10" height="9" rx="1"/>`)).join('');
  const onda = (y, a) => `M-80 ${y}${Array.from({ length: 9 }, () => `q20 ${-a} 40 0t40 0`).join('')}V570H-80z`;

  return `<svg viewBox="18 0 560 560" preserveAspectRatio="xMidYMid slice" role="group" aria-label="Plataforma de petróleo no mar, com cinco pontos para tocar">
  <defs>
    <linearGradient id="bv-ceu" x2="0" y2="1"><stop offset="0" stop-color="#071b3a" data-parada="#071b3a,#3f8fdc"/><stop offset=".72" stop-color="#28507f" data-parada="#28507f,#ffd3a0"/></linearGradient>
    <linearGradient id="bv-mar" x2="0" y2="1"><stop offset="0" stop-color="#163d66" data-parada="#163d66,#2c8fb8"/><stop offset="1" stop-color="#06203f" data-parada="#06203f,#0b4a78"/></linearGradient>
    <radialGradient id="bv-brilho"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset=".3" stop-color="#ffc65a" stop-opacity=".45"/><stop offset="1" stop-color="#ffb03a" stop-opacity="0"/></radialGradient>
    <linearGradient id="bv-chama" x2="0" y2="1"><stop offset="0" stop-color="#ffd75e"/><stop offset="1" stop-color="#ff6a13"/></linearGradient>
  </defs>
  <rect width="600" height="560" fill="url(#bv-ceu)"/>
  <g class="bv-longe">
    <g class="bv-estrelas" fill="#fff">${estrelas.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * 0.45}"/>`).join('')}</g>
    <g class="bv-sol"><circle cx="70" cy="392" r="92" fill="url(#bv-brilho)"/><circle cx="70" cy="392" r="34" fill="#fff0c4"/></g>
    <g ${c('#ffffff', '#33588a')} class="bv-nuvens"><path d="M-10 120q8-22 32-18q14-24 42-12q26-8 32 16q22 0 24 14z"/><path d="M420 250q10-16 30-12q16-18 38-6q24-2 28 18z" opacity=".75"/></g>
    <path d="M20 404l6-16h74l12-6 4 22zM34 388v-14h16v14zM62 388v-9h22v9z" ${c('#5b7f9f', '#0f2c4e')}/>
  </g>
  <path d="${onda(406, 4)}" fill="url(#bv-mar)" class="bv-onda lenta"/>

  <g class="bv-perto">
    <g fill="none" stroke-width="13" ${l('#f5b52e', '#9a7429')}><path d="M168 325L150 480M236 325v155M334 325v155M402 325L420 480"/></g>
    <g fill="none" stroke-width="5" ${l('#d8951a', '#7b5a1e')}><path d="M160 356L236 420M236 356L156 420M236 356L334 420M334 356L236 420M334 420L406 356M334 356L413 420M158 356H410M154 420H416"/></g>

    <path d="M446 318L540 236M446 296L536 230M462 304v-16M482 287v-14M502 270v-13M521 253v-11" fill="none" stroke-width="4" ${l('#7c8fa6', '#46607f')}/>
    <g class="bv-chama"><circle cx="541" cy="212" r="44" fill="url(#bv-brilho)"/><path d="M541 232c-15-8-13-22-4-32c1 7 5 8 6 1c9 9 14 23-2 31z" fill="url(#bv-chama)"/></g>

    ${caixa(118, 264, 324, 54, '#33495f', '#13263f')}
    ${caixa(126, 272, 62, 46, '#d6492f', '#7a3029')}${caixa(174, 272, 14, 46, '#ad3520', '#5c231f')}
    ${caixa(196, 280, 44, 38, '#e9eef3', '#6d84a0')}${caixa(228, 280, 12, 38, '#bccad8', '#4d647f')}
    ${caixa(250, 270, 64, 48, '#2f7fae', '#1f4f77')}${caixa(302, 270, 12, 48, '#22638a', '#163b5b')}
    <g ${c('#e9eef3', '#6d84a0')}><rect x="326" y="276" width="20" height="42" rx="10"/><rect x="352" y="276" width="20" height="42" rx="10"/><rect x="378" y="276" width="20" height="42" rx="10"/></g>
    <path d="M336 276v-6h76v48M362 276v-6M388 276v-6" fill="none" stroke-width="4" ${l('#f5b52e', '#9a7429')}/>
    <path d="M118 264v54M442 264v54M190 264v54M246 264v54M320 264v54" stroke-width="5" ${l('#8093a8', '#3b526e')}/>
    ${caixa(104, 316, 352, 13, '#f5b52e', '#9a7429')}${caixa(104, 325, 352, 4, '#c98715', '#6b4d18')}
    ${caixa(98, 248, 364, 16, '#f5b52e', '#9a7429')}${caixa(98, 259, 364, 5, '#c98715', '#6b4d18')}
    <path d="M222 236H462M222 242H462M222 236v12M250 236v12M330 236v12M358 236v12M410 236v12M436 236v12M461 236v12" fill="none" stroke-width="1.6" ${l('#ffffff', '#8ba0b8')}/>

    ${caixa(114, 172, 104, 76, '#f4f7fa', '#7389a5')}${caixa(202, 172, 16, 76, '#c6d2de', '#516883')}
    <g ${c('#3b6f97', '#122a47')}>${janelas}</g>
    <path d="M120 172l-14-14M210 172l16-14M166 172v-14" stroke-width="4" ${l('#8093a8', '#3b526e')}/>
    ${caixa(90, 151, 152, 8, '#2d8a57', '#1d4d43')}<path d="M86 151h160" stroke-width="2.5" stroke="#fff"/>

    <path d="${trelica}" fill="none" stroke-width="2" ${l('#e8562a', '#a2513a')}/>
    <path d="M281 62L${290 - meia(248)} 248M299 62L${290 + meia(248)} 248" fill="none" stroke-width="4.5" ${l('#e8562a', '#a2513a')}/>
    ${caixa(277, 52, 26, 11, '#c2421b', '#7d3a28')}<path d="M290 52V30" stroke-width="2.5" ${l('#e8562a', '#a2513a')}/>
    ${caixa(266, 226, 48, 22, '#33495f', '#13263f')}

    ${caixa(368, 196, 22, 52, '#f4f7fa', '#7389a5')}${caixa(382, 196, 8, 52, '#c6d2de', '#516883')}
    <path d="M362 170h34v26h-34z" ${c('#ff7a1a', '#a5562a')}/><path d="M380 175h12v12h-12z" ${c('#bfe3f5', '#1c3a5c')}/>
    <path d="M392 190L478 90M384 172L478 90M400 178l-6-10M416 160l-8-9M433 140l-7-7M450 121l-6-6" fill="none" stroke-width="4" ${l('#ff7a1a', '#a5562a')}/>
    <g class="bv-gancho"><path d="M478 90V168" stroke-width="2" ${l('#1d2f44', '#a8b8ca')}/><path d="M478 166l-19 17h38z" fill="none" stroke-width="2" ${l('#1d2f44', '#a8b8ca')}/>
      ${caixa(458, 183, 40, 27, '#1565d8', '#1c4b8c')}<path d="M466 187v19M474 187v19M482 187v19M490 187v19" stroke-width="2.4" ${l('#0d4fb3', '#143766')}/></g>
    ${pessoa(236, 248)}${pessoa(344, 248)}${pessoa(426, 248)}${pessoa(210, 316)}

    <g class="bv-luz" data-luz="casa"><g fill="#ffe08a">${janelas}</g>${luz(222, 180)}${luz(114, 180)}</g>
    <g class="bv-luz" data-luz="heli">${[92, 142, 192, 240].map((x) => luz(x, 149, 17)).join('')}</g>
    <g class="bv-luz" data-luz="torre">${luz(290, 32, 34)}${[85, 132, 178, 224].map((y) => luz(290 - meia(y), y, 17) + luz(290 + meia(y), y, 17)).join('')}</g>
    <g class="bv-luz" data-luz="eletrica">${[126, 190, 246, 320, 374, 436].map((x) => luz(x, 268, 25)).join('')}${[150, 220, 290, 360, 424].map((x) => luz(x, 332, 22)).join('')}</g>
    <g class="bv-luz" data-luz="carga">${luz(478, 90, 28)}${luz(394, 170)}</g>
    <g class="bv-heli"><path d="M130 134q0-15 21-15h13q10 0 14 9l34-4 6-10h5l-3 18-42 8q-5 5-14 5h-17q-17 0-17-11z" fill="#ff7a1a"/><path d="M134 132q2-9 15-9v10z" fill="#d6efff"/><path d="M138 149h38M146 145v4M168 145v4" stroke="#0b2545" stroke-width="2.4"/><path d="M158 119v-6" stroke="#0b2545" stroke-width="3"/><ellipse class="bv-rotor" cx="158" cy="112" rx="42" ry="2.4" fill="#0b2545"/></g>
  </g>

  <g transform="translate(24 -17)"><g class="bv-barco"><path d="M-6 446h92l-12 22H8z" fill="#d6492f"/><path d="M52 446v-24h22v24z" fill="#f4f7fa"/><path d="M56 427h14v7H56z" fill="#1c3a5c"/><path d="M6 446v-9h30v9z" fill="#f5b52e"/></g></g>
  <path d="${onda(446, 7)}" fill="url(#bv-mar)" class="bv-onda"/>
  <path d="${onda(496, 9)}" class="bv-onda lenta" ${c('#0d5d8c', '#0a294c')}/>
  ${PONTOS.map((p) => `<g class="bv-ponto" data-ponto="${p.id}" role="button" tabindex="0" aria-pressed="false" aria-label="${p.t}" transform="translate(${p.x} ${p.y})"><circle r="38" fill="transparent"/><circle class="bv-pulso" r="16"/><circle class="bv-miolo" r="13"/><path class="bv-mais" d="M-5.5 0h11M0-5.5v11"/><path class="bv-certo" d="M-5.5 .5l4 4 7-8"/></g>`).join('')}
  </svg>`;
}

function abrirBoasVindas(nome) {
  const d = $('#boasvindas');
  if (d.open) return;
  const primeiro = (nome || '').trim().split(/\s+/)[0];
  d.innerHTML = `<div class="bv-cena">${cenaPlataforma()}</div>
    <div class="bv-texto">
      <img src="logo.png" alt="Pensalab">
      <h2 id="bv-titulo">Boas-vindas a bordo${primeiro ? `, ${esc(primeiro)}` : ''}</h2>
      <p>Aqui você faz os treinamentos dos padrões Petrobras. Desejamos um ótimo treinamento.</p>
      <div class="bv-fala" aria-live="polite"><b>Acenda a plataforma</b><span>Toque nos cinco pontos laranja.</span></div>
      <div class="bv-conta" aria-hidden="true">${PONTOS.map(() => '<i></i>').join('')}</div>
      <button type="button" class="bv-ir" autofocus>${primeiro ? 'Ver meus treinamentos' : 'Começar'}</button>
    </div>
    <button type="button" class="bv-fechar" aria-label="Fechar"><svg viewBox="0 0 20 20" width="20" height="20"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>`;

  const misturar = (par, p) => {
    const [a, b] = par.split(',').map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * p)).join(' ')})`;
  };
  const pintar = (p) => {
    d.querySelectorAll('[data-cor]').forEach((e) => { e.style.fill = misturar(e.dataset.cor, p); });
    d.querySelectorAll('[data-traco]').forEach((e) => { e.style.stroke = misturar(e.dataset.traco, p); });
    d.querySelectorAll('[data-parada]').forEach((e) => { e.style.stopColor = misturar(e.dataset.parada, p); });
    d.style.setProperty('--dia', p);
  };
  pintar(0);

  const acesos = new Set();
  const tocar = (g) => {
    const p = PONTOS.find((x) => x.id === g.dataset.ponto);
    acesos.add(p.id);
    g.setAttribute('aria-pressed', 'true');
    d.classList.add(`toque-${p.id}`);
    $(`[data-luz="${p.id}"]`, d).classList.add('acesa');
    d.querySelectorAll('.bv-conta i').forEach((e, i) => e.classList.toggle('acesa', i < acesos.size));
    pintar(acesos.size / PONTOS.length);
    const fim = acesos.size === PONTOS.length;
    $('.bv-fala', d).innerHTML = `<b>${p.t}</b><span>${p.f}${fim ? ' <strong>Plataforma acesa. Bom treinamento!</strong>' : ''}</span>`;
  };
  d.querySelectorAll('.bv-ponto').forEach((g) => {
    g.onclick = () => tocar(g);
    g.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tocar(g); } };
  });

  // A cena acompanha o mouse; no toque ela fica parada.
  d.onpointermove = (ev) => {
    if (ev.pointerType !== 'mouse') return;
    d.style.setProperty('--mx', (ev.clientX / innerWidth - 0.5).toFixed(3));
  };
  $('.bv-ir', d).onclick = $('.bv-fechar', d).onclick = () => d.close();
  d.onclose = () => {
    try { sessionStorage.setItem(CHAVE_BV, '1'); } catch { /* navegação privada */ }
    d.innerHTML = '';
    d.className = '';
    if (location.hash === '#boas-vindas') history.replaceState(null, '', '#inicio');
  };
  d.showModal();
}

// Abre sozinho uma vez por visita; o endereço #boas-vindas abre sempre.
function talvezBoasVindas(h) {
  let visto = false;
  try { visto = !!sessionStorage.getItem(CHAVE_BV); } catch { /* navegação privada */ }
  if (h === 'boas-vindas' || (h === 'inicio' && !visto)) abrirBoasVindas(dados?.colaborador?.nome);
}
