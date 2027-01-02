/* Validação mobile — abre a aplicação em Chrome headless com viewport de
   celular (393×852 e 320×568) e mede na prática: touch targets ≥ 44px,
   barra fixa, topbar compacta, footer sem sobreposição e ausência de
   overflow horizontal. Zero dependências npm (mesma base do smoke.mjs). */
import { createServer } from 'node:http';
import { readFile, rm, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp',
};

const iniciarServidor = () => new Promise((resolve) => {
  const srv = createServer(async (req, res) => {
    try {
      let caminho = new URL(req.url, 'http://localhost').pathname;
      if (caminho === '/') caminho = '/index.html';
      const corpo = await readFile(join(raiz, caminho.replace(/^\/+/, '')));
      res.writeHead(200, { 'Content-Type': MIME[extname(caminho)] || 'application/octet-stream' });
      res.end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  srv.listen(0, '127.0.0.1', () => resolve(srv));
});

function acharChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidatos = process.platform === 'win32'
    ? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']
    : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium-browser', '/usr/bin/chromium'];
  const achado = candidatos.find((c) => existsSync(c));
  if (!achado) throw new Error('Chrome não encontrado. Defina CHROME_PATH.');
  return achado;
}

const lancarChrome = (chrome, perfil) => new Promise((resolve, reject) => {
  const proc = spawn(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--disable-extensions', `--user-data-dir=${perfil}`, '--remote-debugging-port=0', 'about:blank',
  ]);
  let stderr = '';
  const timer = setTimeout(() => reject(new Error(`Chrome não expôs o DevTools em 60s.\n${stderr}`)), 60000);
  proc.stderr.on('data', (d) => {
    stderr += d;
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve({ proc, wsUrl: m[1] }); }
  });
  proc.on('error', (e) => { clearTimeout(timer); reject(e); });
});

const conectarCDP = (wsUrl) => new Promise((resolve, reject) => {
  const ws = new WebSocket(wsUrl);
  let proximoId = 1;
  const pendentes = new Map();
  const esperasEvento = [];
  ws.addEventListener('open', () => resolve({
    enviar(method, params = {}, sessionId) {
      const id = proximoId++;
      return new Promise((res, rej) => {
        pendentes.set(id, { res, rej });
        ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
      });
    },
    aguardarEvento(method, timeoutMs = 15000) {
      return new Promise((res, rej) => {
        const timer = setTimeout(() => rej(new Error(`Timeout aguardando ${method}`)), timeoutMs);
        esperasEvento.push({ method, res: (p) => { clearTimeout(timer); res(p); } });
      });
    },
    fechar: () => ws.close(),
  }));
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pendentes.has(msg.id)) {
      const { res, rej } = pendentes.get(msg.id);
      pendentes.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message)); else res(msg.result);
      return;
    }
    if (msg.method) {
      for (let i = esperasEvento.length - 1; i >= 0; i--) {
        if (esperasEvento[i].method === msg.method) esperasEvento.splice(i, 1)[0].res(msg.params);
      }
    }
  });
  ws.addEventListener('error', () => reject(new Error('Falha no WebSocket do DevTools.')));
});

/* Medições feitas dentro da página em viewport mobile (393×852). */
/* v77/v79: medida de herança de fonte, compartilhada pelos roteiros. */
const FN_MENORES_QUE_12 = `const menoresQue12 = () => {
    const achados = new Set();
    const andador = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (andador.nextNode()) {
      const no = andador.currentNode;
      if (!no.nodeValue.trim()) continue;
      const el = no.parentElement;
      if (!el || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName)) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || cs.display === 'none') continue;
      const px = parseFloat(cs.fontSize);
      if (px > 0 && px < 11.99) achados.add(el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '') + ' ' + px + 'px');
    }
    return [...achados];
  };`;

const ROTEIRO_MOBILE = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  const visivel = (sel) => { const r = rect(sel); return !!r && r.width > 0 && r.height > 0; };

  for (let i = 0; i < 50 && !document.getElementById('formEscala'); i++) await espera(100);
  localStorage.removeItem('pmgoEscalas');

  // lança uma escala para materializar a tabela/ações
  const ini = document.getElementById('escalaInicio');
  ini.value = '2026-07-06T07:00';
  ini.dispatchEvent(new Event('change', { bubbles: true }));
  const dur = document.getElementById('escalaDuracao');
  dur.value = '14';
  dur.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById('btnSubmit').click();
  await espera(400);
  for (let i = 0; i < 60 && !document.getElementById('dialogLote')?.open; i++) await espera(50);
  ok('1ª escala do mês abre a agenda de lote, sem cartão no caminho (v134)', document.getElementById('dialogLote')?.open && !document.getElementById('dialogResultado').open);
  document.getElementById('loteFechar')?.click();
  await espera(100);

  /* v77 (R6): herança. O verificador de CSS olha regras, não elementos: um texto
     sem font-size próprio pode herdar de um pai pequeno. Mede no navegador o
     tamanho calculado de todo texto visível; o piso é 12 px. */
  ${FN_MENORES_QUE_12}

  // 1. barra fixa mobile visível e com ações ≥ 44px
  ok('Barra fixa mobile visível', visivel('.mobile-bar'));
  const share = rect('#mobileShare');
  ok('Botão compartilhar da barra ≥ 44px', share && share.width >= 44 && share.height >= 44, share && Math.round(share.width) + '×' + Math.round(share.height));
  const add = rect('#mobileAdd');
  ok('Botão "Nova escala" ≥ 44px de altura', add && add.height >= 44, add && Math.round(add.height) + 'px');

  // 2. botão de agenda removido da topbar (agendamento vive nos lançamentos e no compartilhar)
  ok('Topbar sem botão "Adicionar à agenda"', !document.querySelector('.agenda-action') && !document.getElementById('btnExportIcs'));
  ok('Dialog de escolha de agenda presente no DOM', !!document.getElementById('dialogAgenda'));

  // 3. touch targets da topbar ≥ 44px
  const csv = rect('#btnExportCsv');
  ok('Botões da topbar ≥ 44px', csv && csv.height >= 44, csv && Math.round(csv.width) + '×' + Math.round(csv.height));
  const tema = rect('#btnTheme');
  ok('Botão de tema ≥ 44px', tema && tema.width >= 44 && tema.height >= 44, tema && Math.round(tema.width) + '×' + Math.round(tema.height));

  // 3b. novidades em bottom sheet, sem prejudicar a navegação mobile
  document.getElementById('footerNovidades').click();
  await espera(50);
  /* Espera a animação de entrada terminar: medir no meio do slideUp (com
     overshoot) dava 393px/base 849 em máquina carregada — falso negativo. */
  await Promise.all(document.getElementById('dialogNovidades').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})));
  const novidades = rect('#dialogNovidades');
  const acaoNovidades = rect('#novidadesContinuar');
  ok('Novidades usa bottom sheet ajustado ao celular',
     novidades && Math.abs(novidades.width - window.innerWidth) <= 1 && Math.abs(novidades.bottom - window.innerHeight) <= 1,
     novidades && Math.round(novidades.width) + '×' + Math.round(novidades.height) + ' · base ' + Math.round(novidades.bottom) + '/' + window.innerHeight);
  ok('Ação principal das novidades possui alvo ≥ 44px', acaoNovidades && acaoNovidades.height >= 44);
  document.getElementById('novidadesContinuar').click();

  // 3c. atualização PWA pronta para telas pequenas
  window.__ac4SimularAtualizacao();
  const updateBanner = rect('#updateBanner');
  const updateNow = rect('#updateNow');
  const updateLater = rect('#updateLater');
  ok('Aviso de atualização cabe no celular sem overflow',
     updateBanner && updateBanner.width <= window.innerWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1,
     updateBanner && Math.round(updateBanner.width) + 'px');
  ok('Ações da atualização possuem alvos ≥ 44px',
     updateNow && updateLater && updateNow.height >= 44 && updateLater.width >= 44 && updateLater.height >= 44);
  document.getElementById('updateLater').click();

  // 4. card da escala: leitura confortável e ações tocáveis
  const cardEscala = rect('#listaEscalas .escala-card');
  ok('Card da escala visível e confortável', cardEscala && cardEscala.height >= 124, cardEscala && Math.round(cardEscala.height) + 'px');

  // 5. filtros responsivos disponíveis
  ok('Filtros de busca, mês, origem e situação disponíveis',
     !!document.getElementById('filtroBusca') && !!document.getElementById('filtroMes') &&
     !!document.getElementById('filtroOrigem') && !!document.getElementById('filtroStatus'));

  // 5b. planejamento mensal e ciclo de situação (v62)
  const filtroMes = document.getElementById('filtroMes');
  filtroMes.value = '2026-07';
  filtroMes.dispatchEvent(new Event('change', { bubbles: true }));
  ok('Painel mensal resume valor, horas e quantidade',
     document.getElementById('planningValue').textContent.includes('420,00') &&
     document.getElementById('planningHours').textContent.includes('14h') &&
     document.getElementById('planningHours').textContent.includes('1 escala'));
  ok('Detalhes do planejamento começam recolhidos no celular',
     !document.querySelector('.planning-panel').classList.contains('is-expanded') &&
     document.getElementById('planningToggle').getBoundingClientRect().height >= 44);
  document.getElementById('planningToggle').click();
  const statusCards = [...document.querySelectorAll('.planning-status')];
  ok('Resumo de situações usa quatro alvos de toque grandes',
     statusCards.length === 4 && statusCards.every((b) => b.getBoundingClientRect().height >= 44));
  const statusSelect = document.querySelector('.escala-card .status-select');
  statusSelect.value = 'realizada';
  statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
  await espera(50);
  ok('Alterar situação persiste no aparelho',
     JSON.parse(localStorage.getItem('pmgoEscalas') || '[]')[0].status === 'realizada');
  ok('Painel atualiza contagem por situação',
     document.querySelector('[data-status-filter="realizada"] strong')?.textContent === '1');

  document.getElementById('btnPlanningGoal').click();
  document.getElementById('planningGoalValue').value = '1000';
  document.getElementById('planningGoalHours').value = '40';
  document.getElementById('planningGoalForm').requestSubmit();
  await espera(50);
  const metas = JSON.parse(localStorage.getItem('pmgoMetasMensais') || '{}');
  ok('Meta mensal fica somente no aparelho', metas['2026-07']?.valorCentavos === 100000 && metas['2026-07']?.horas === 40);
  ok('Progresso da meta fica visível', !document.getElementById('planningProgress').classList.contains('hidden'));

  // 6. tabela em modo cartão (thead oculto)
  const thead = document.querySelector('.escala-table thead');
  ok('Tabela em modo cartão no mobile', thead && getComputedStyle(thead).display === 'none');

  // 7. sem overflow horizontal
  ok('Sem rolagem horizontal', document.documentElement.scrollWidth <= window.innerWidth + 1,
     document.documentElement.scrollWidth + ' vs ' + window.innerWidth);

  const brasao = document.querySelector('.site-footer-institution img');
  ok('Rodapé identifica 19º CRPM e caráter não oficial', !!brasao && brasao.alt.includes('19º CRPM') &&
    document.querySelector('.site-footer-institution').textContent.includes('não oficial') &&
    document.querySelector('.legal-alert').textContent.includes('não substitui'));
  if (brasao) { brasao.loading = 'eager'; await brasao.decode().catch(() => {}); }
  ok('Brasão local decodifica e tem dimensões reservadas', !!brasao && brasao.naturalWidth === 80 &&
    brasao.naturalHeight === 89 && brasao.width === 56 && brasao.height === 62);
  // 8. footer com folga para a barra fixa
  const footPad = parseFloat(getComputedStyle(document.querySelector('.site-footer')).paddingBottom);
  const barra = rect('.mobile-bar');
  ok('Footer com folga para a barra fixa', barra && footPad >= barra.height, Math.round(footPad) + 'px de padding vs barra ' + (barra && Math.round(barra.height)) + 'px');

  // 8b. métricas premium: só o card de Valor + resumo em texto
  const cardsVis = [...document.querySelectorAll('.metric-card')].filter((c) => getComputedStyle(c).display !== 'none').length;
  ok('Só o card de Valor visível no mobile', cardsVis === 1, cardsVis + ' card(s)');
  const mResumo = document.getElementById('metricResumoMobile');
  ok('Resumo das métricas visível (Xh · N escalas)', !!mResumo && getComputedStyle(mResumo).display !== 'none' && /escala/.test(mResumo.textContent), mResumo && mResumo.textContent);

  // 8c. lista premium: card legível no lugar da tabela
  ok('Tabela oculta no mobile', getComputedStyle(document.querySelector('.table-wrap')).display === 'none');
  ok('Cards de escala visíveis no mobile', getComputedStyle(document.querySelector('.escala-cards')).display !== 'none');
  const weekday = document.querySelector('.escala-card .ec-time');
  const money = document.querySelector('.escala-card .ec-money');
  ok('Card mostra dia, horário, duração e valor em texto grande',
     !!weekday && /07:00/.test(weekday.textContent) &&
     !!money && money.textContent.includes('R$ 420,00') &&
     parseFloat(getComputedStyle(weekday).fontSize) >= 14,
     (weekday && weekday.textContent) + ' / ' + (money && money.textContent));
  const acoesCard = [...document.querySelectorAll('.escala-card .ec-action-btn')];
  ok('Card mantém Editar visível e agrupa ações secundárias',
     acoesCard.map((b) => b.textContent.trim()).join(' | ') === 'Editar | Mais',
     acoesCard.map((b) => b.textContent.trim()).join(' | '));
  const acoesGrandes = acoesCard.every((b) => {
    const r = b.getBoundingClientRect();
    /* v101: "Mais" fica só com o ícone no celular (48×48) para a situação caber inteira. */
    return r.height >= 44 && r.width >= 44;
  });
  ok('Ações do card têm alvo de toque grande', acoesGrandes,
     acoesCard.map((b) => {
       const r = b.getBoundingClientRect();
       return Math.round(r.width) + '×' + Math.round(r.height);
     }).join(' | '));
  document.querySelector('.escala-card .ec-more > summary').click();
  const menuAcoes = [...document.querySelectorAll('.escala-card .ec-more-menu button')];
  ok('Menu contém agenda, duplicação, lançar em outros dias, enviar valor e exclusão',
     menuAcoes.length === 5 && menuAcoes.every((b) => b.getBoundingClientRect().height >= 44),
     menuAcoes.map((b) => b.textContent.trim()).join(' | '));
  document.querySelector('.escala-card .ec-more').removeAttribute('open');

  // 8d. busca, repetição e modelos locais da v61
  const busca = document.getElementById('filtroBusca');
  const inicioBusca = JSON.parse(localStorage.getItem('pmgoEscalas'))[0].inicio;
  busca.value = inicioBusca.slice(0, 10).split('-').reverse().join('/');
  busca.dispatchEvent(new Event('input', { bubbles: true }));
  ok('Busca encontra a data de início', document.querySelectorAll('.escala-card').length === 1);
  busca.value = '31/02';
  busca.dispatchEvent(new Event('input', { bubbles: true }));
  ok('Busca por dia inexistente esvazia a lista', document.querySelectorAll('.escala-card').length === 0);
  busca.value = 'unidade inexistente';
  busca.dispatchEvent(new Event('input', { bubbles: true }));
  ok('Busca filtra a lista em tempo real', document.querySelectorAll('.escala-card').length === 0);
  const limparConsulta = document.getElementById('limparFiltros');
  ok('Lista filtrada separa consulta e exclusão', limparConsulta.getBoundingClientRect().height >= 44 &&
    document.getElementById('btnClearAll').getBoundingClientRect().height === 0 &&
    document.getElementById('resultadoFiltros').textContent.startsWith('0 de 1'));
  const antesDeLimpar = localStorage.getItem('pmgoEscalas');
  limparConsulta.click();
  ok('Limpar filtros preserva lançamentos', !busca.value && localStorage.getItem('pmgoEscalas') === antesDeLimpar);
  busca.value = '';
  busca.dispatchEvent(new Event('input', { bubbles: true }));
  ok('Limpar busca restaura a lista', document.querySelectorAll('.escala-card').length === 1);

  document.getElementById('btnSaveTemplate').click();
  document.getElementById('templateName').value = 'Plantão 14h';
  document.getElementById('templateForm').requestSubmit();
  await espera(40);
  const modelos = JSON.parse(localStorage.getItem('pmgoModelos') || '[]');
  ok('Modelo favorito é salvo somente no aparelho', modelos.length === 1 && modelos[0].nome === 'Plantão 14h');
  ok('Modelo salvo aparece no seletor', document.getElementById('templateSelect').options.length === 2);

  document.getElementById('btnRepeatLast').click();
  await espera(350);
  ok('Repetir última preenche o dia seguinte sem salvar automaticamente',
     document.getElementById('escalaInicio').value === '2026-07-07T07:00' &&
     JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').length === 1,
     document.getElementById('escalaInicio').value);
  document.getElementById('mobileLaunchClose').click();
  await espera(300);

  // 9. bottom sheet de lançamento: abre por "Nova escala", fecha pelo X
  const painel = document.querySelector('.launch-panel');
  const btnAdd = document.getElementById('mobileAdd');
  ok('Sheet fechado por padrão', !!painel && !painel.classList.contains('is-open') && getComputedStyle(painel).visibility === 'hidden');
  btnAdd.click();
  ok('v139: Nova escala abre o calendário, não o formulário', document.getElementById('dialogLote').open && !painel.classList.contains('is-open'));
  document.getElementById('loteFormulario').click();
  await espera(350);
  ok('Formulário abre o bottom sheet', painel.classList.contains('is-open') && getComputedStyle(painel).visibility === 'visible');
  ok('Backdrop visível ao abrir', document.getElementById('mobileLaunchBackdrop').classList.contains('is-open'));
  ok('Fundo travado (body lock)', document.body.classList.contains('mobile-sheet-open'));
  ok('aria-expanded=true ao abrir', btnAdd.getAttribute('aria-expanded') === 'true');
  ok('Sheet expõe semântica modal', painel.getAttribute('role') === 'dialog' && painel.getAttribute('aria-modal') === 'true');
  ok('Foco entra no sheet', painel.contains(document.activeElement) || document.activeElement === painel, document.activeElement?.id || document.activeElement?.tagName);
  ok('Conteúdo de fundo fica inerte', document.querySelector('.metrics')?.inert === true);
  const painelRect = painel.getBoundingClientRect();
  ok('Painel ancorado ao rodapé da tela', Math.abs(painelRect.bottom - window.innerHeight) <= 12, Math.round(painelRect.bottom) + ' vs ' + window.innerHeight);

  // 9b. data e hora mobile: controles separados, grandes e contidos no viewport
  const dtInicio = document.getElementById('escalaInicioData');
  const hrInicio = document.getElementById('escalaInicioHora');
  const dtFim = document.getElementById('escalaFimData');
  const hrFim = document.getElementById('escalaFimHora');
  const inputNativoInicio = document.getElementById('escalaInicio');
  ok('Mobile usa data/hora separadas para início',
     !!dtInicio && !!hrInicio && getComputedStyle(dtInicio).display !== 'none' && getComputedStyle(hrInicio).display !== 'none');
  ok('Datetime-local nativo fica oculto no sheet mobile',
     inputNativoInicio && inputNativoInicio.getBoundingClientRect().width <= 1,
     inputNativoInicio && Math.round(inputNativoInicio.getBoundingClientRect().width) + 'px');
  const inicioContido = [dtInicio, hrInicio].every((el) => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.right <= window.innerWidth + 1 && r.height >= 54;
  });
  ok('v131: Início visível e Término recolhido em Mais detalhes',
     inicioContido && document.getElementById('fieldFim').classList.contains('hidden') && dtFim.offsetHeight === 0);
  document.getElementById('toggleAdvanced').click();
  await espera(50);
  ok('Mais detalhes mostra o Término', !document.getElementById('fieldFim').classList.contains('hidden') &&
     getComputedStyle(dtFim).display !== 'none' && getComputedStyle(hrFim).display !== 'none');
  const contidos = [dtInicio, hrInicio, dtFim, hrFim].every((el) => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.right <= window.innerWidth + 1 && r.height >= 54;
  });
  ok('Mais detalhes revela campos sem ultrapassar a tela', contidos,
     [dtInicio, hrInicio, dtFim, hrFim].map((el) => {
       const r = el.getBoundingClientRect();
       return Math.round(r.left) + '-' + Math.round(r.right) + ' / ' + Math.round(r.height);
     }).join(' | '));

  // 10. duração 14h calcula término e o espelho legível aparece (não depende do repaint do datetime-local)
  const iniS = document.getElementById('escalaInicio');
  iniS.value = '2026-07-10T18:00';
  iniS.dispatchEvent(new Event('change', { bubbles: true }));
  const durS = document.getElementById('escalaDuracao');
  durS.value = '14';
  durS.dispatchEvent(new Event('change', { bubbles: true }));
  await espera(30);
  ok('Duração 14h preenche o término (valor)', document.getElementById('escalaFim').value === '2026-07-11T08:00', document.getElementById('escalaFim').value);
  const resumo = document.getElementById('fimResumo');
  ok('Espelho legível do término visível', !!resumo && resumo.textContent.includes('11/07') && getComputedStyle(resumo).display !== 'none', resumo && resumo.textContent);
  const lResumo = document.getElementById('launchResumo');
  ok('Resultado premium do lançamento mostra valor, duração e horas',
     !!lResumo && !lResumo.classList.contains('is-empty') &&
     document.getElementById('launchResultValue').textContent.includes('595,00') &&
     document.getElementById('launchResultDuration').textContent === '14 horas' &&
     document.getElementById('launchResultHours').textContent === '7h diurnas · 7h noturnas',
     lResumo && lResumo.textContent);
  ok('Campos separados refletem início e término calculado',
     dtInicio.value === '2026-07-10' && hrInicio.value === '18:00' && dtFim.value === '2026-07-11' && hrFim.value === '08:00',
     [dtInicio.value, hrInicio.value, dtFim.value, hrFim.value].join(' / '));

  hrInicio.value = '19:30';
  hrInicio.dispatchEvent(new Event('change', { bubbles: true }));
  await espera(30);
  ok('Alterar horário inicial no campo grande recalcula término',
     document.getElementById('escalaInicio').value === '2026-07-10T19:30' &&
     document.getElementById('escalaFim').value === '2026-07-11T09:30',
     document.getElementById('escalaInicio').value + ' → ' + document.getElementById('escalaFim').value);
  hrInicio.value = '18:00';
  hrInicio.dispatchEvent(new Event('change', { bubbles: true }));
  await espera(30);

  // 11. chips de duração rápida (mobile): clicar 24h ativa o chip e recalcula término
  const chip24 = [...document.querySelectorAll('#durChips .dur-chip')].find((c) => c.dataset.horas === '24');
  ok('Chips de duração visíveis no mobile', getComputedStyle(document.getElementById('durChips')).display !== 'none');
  ok('Select de duração oculto no mobile', getComputedStyle(document.querySelector('#fieldDuracao > .control')).display === 'none');
  chip24.click();
  await espera(80);
  ok('Chip 24h fica ativo ao tocar', chip24.classList.contains('is-active') && document.getElementById('escalaDuracao').value === '24');
  ok('Chip 24h recalcula término', document.getElementById('escalaFim').value === '2026-07-11T18:00', document.getElementById('escalaFim').value);
  ok('Chips mostram preço (v131)', chip24.textContent.includes('R$'), chip24.textContent);
  // 11b. tocar de novo no chip ativo desmarca: volta a "Personalizada", mantém o
  // término calculado e mostra o campo Término para o ajuste manual (v78).
  // v131: recolhe os detalhes antes, para provar que desmarcar o chip reabre o Término.
  document.getElementById('toggleAdvanced').click();
  ok('Término recolhe de novo em Mais detalhes', document.getElementById('fieldFim').classList.contains('hidden'));
  chip24.click();
  await espera(80);
  ok('Tocar de novo no chip ativo desmarca',
     !chip24.classList.contains('is-active') && chip24.getAttribute('aria-pressed') === 'false' &&
     document.getElementById('escalaDuracao').value === '',
     [chip24.className, chip24.getAttribute('aria-pressed'), JSON.stringify(document.getElementById('escalaDuracao').value)].join(' / '));
  ok('Desmarcar chip mantém o término e abre o campo Término',
     document.getElementById('escalaFim').value === '2026-07-11T18:00' &&
     !document.getElementById('fieldFim').classList.contains('hidden'),
     document.getElementById('escalaFim').value + ' / fieldFim ' + document.getElementById('fieldFim').className);
  chip24.click();
  await espera(80);
  ok('Chip pode ser marcado de novo após desmarcar',
     chip24.classList.contains('is-active') && document.getElementById('escalaDuracao').value === '24' &&
     document.getElementById('escalaFim').value === '2026-07-11T18:00');
  const submitResult = document.getElementById('btnSubmitResult');
  ok('CTA mantém área estável para o resultado',
     !!submitResult && !submitResult.classList.contains('hidden') && submitResult.getAttribute('aria-hidden') === 'false');
  const toastRegion = document.getElementById('toastRegion');
  const toastStyle = getComputedStyle(toastRegion);
  ok('Região de avisos isolada contra CLS',
     toastRegion.getBoundingClientRect().height > 0 && toastStyle.contain.includes('layout'));

  // 12. stepper de Qtd. PM
  const qtd = document.getElementById('escalaQtdPm');
  qtd.value = '1';
  document.getElementById('qtdPlus').click();
  document.getElementById('qtdPlus').click();
  ok('Stepper + aumenta Qtd. PM', qtd.value === '3', qtd.value);
  document.getElementById('qtdMinus').click();
  ok('Stepper - diminui Qtd. PM', qtd.value === '2', qtd.value);
  qtd.value = '1'; document.getElementById('qtdMinus').click();
  ok('Stepper não passa de 1 (mínimo)', qtd.value === '1', qtd.value);

  // 13. título do sheet e ícones dos campos
  ok('Título do sheet indica rascunho após preencher', document.getElementById('mobileLaunchTitle').textContent.trim() === 'Rascunho AC4');
  ok('Ícones dos campos visíveis no mobile', getComputedStyle(document.querySelector('#fieldInicio .field-ico')).display !== 'none');

  const pequenosSheet = menoresQue12();
  ok('Nenhum texto visível abaixo de 12 px com o sheet aberto (inclui herança)', pequenosSheet.length === 0, pequenosSheet.join(' | '));

  document.getElementById('mobileLaunchClose').click();
  await espera(350);
  ok('Botão fechar recolhe o sheet', !painel.classList.contains('is-open'));
  ok('Fundo destravado ao fechar', !document.body.classList.contains('mobile-sheet-open'));
  ok('aria-expanded=false ao fechar', btnAdd.getAttribute('aria-expanded') === 'false');
  ok('Semântica modal removida ao fechar', !painel.hasAttribute('role') && !painel.hasAttribute('aria-modal'));
  ok('Conteúdo de fundo volta a ficar ativo', document.querySelector('.metrics')?.inert === false);

  // 14. instalar app sempre disponível via Compartilhar → Instalar
  ok('Compartilhar tem uma única opção de agenda', !document.getElementById('shareGoogleOpt') && !!document.getElementById('shareIcsOpt') && document.getElementById('shareIcsOpt').textContent.includes('Agenda'));
  const inst = document.getElementById('shareInstallOpt');
  ok('Opção "Instalar" disponível no Compartilhar', !!inst && !inst.classList.contains('hidden'));

  // v77 (R6): lista com o painel do mês expandido e o diálogo Compartilhar aberto
  const pequenosLista = menoresQue12();
  ok('Nenhum texto visível abaixo de 12 px na lista (inclui herança)', pequenosLista.length === 0, pequenosLista.join(' | '));
  /* O painel já pode estar expandido (aberto mais acima no roteiro): só clica se estiver recolhido. */
  if (document.getElementById('planningToggle')?.getAttribute('aria-expanded') !== 'true') {
    document.getElementById('planningToggle')?.click();
    await espera(250);
  }
  ok('Painel do mês realmente expandido antes da medição', document.querySelector('.planning-panel')?.classList.contains('is-expanded'));
  const pequenosPainel = menoresQue12();
  ok('Nenhum texto visível abaixo de 12 px com o painel do mês expandido', pequenosPainel.length === 0, pequenosPainel.join(' | '));
  document.getElementById('mobileShare').click();
  await espera(350);
  const pequenosShare = menoresQue12();
  ok('Nenhum texto visível abaixo de 12 px no diálogo Compartilhar', pequenosShare.length === 0, pequenosShare.join(' | '));
  document.getElementById('dialogShare').close();

  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* Regresão do caso relatado: sexta 08/01 18h–sábado 08h; sábado 24h.
   Hit test real da interface em viewport curto, sem depender do seletor nativo. */
const ROTEIRO_LOTE_CONSECUTIVO = `(async () => {
  const passos=[];
  const ok=(nome,cond,detalhe='')=>passos.push({nome,ok:!!cond,detalhe:String(detalhe)});
  const $=id=>document.getElementById(id);
  const espera=ms=>new Promise(r=>setTimeout(r,ms));
  const aguardar=async fn=>{for(let i=0;i<60&&!fn();i++)await espera(50);return !!fn();};
  const dia=data=>document.querySelector('#loteGrade [data-data="'+data+'"]');
  const tocar=el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&el.contains(hit);};
  for(let i=0;i<60&&!document.documentElement.classList.contains('app-ready');i++)await espera(50);
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  const anterior=JSON.parse(localStorage.getItem('pmgoEscalas')||'[]').length;
  $('escalaInicio').value='2027-01-08T18:00';
  $('escalaInicio').dispatchEvent(new Event('change',{bubbles:true}));
  $('escalaDuracao').value='14';
  $('escalaDuracao').dispatchEvent(new Event('change',{bubbles:true}));
  $('btnSubmit').click();
  const dlg=$('dialogLote');
  ok('Caso 08/01: calendário abre automaticamente',await aguardar(()=>dlg.open)&&dia('2027-01-08')?.classList.contains('is-base'));
  await espera(300);
  const gravado=localStorage.getItem('pmgoEscalas');
  dia('2027-01-09')?.click();
  await espera(100);
  const inicio=document.querySelector('#loteDiaPainel [data-inicio="08:00"]');
  const dur=document.querySelector('#loteDiaPainel .lote-dur[data-horas="24"]');
  ok('Caso 09/01: editor do dia visível sem rolar, com o dia indicado',$('loteDiaTitulo').textContent==='Editando Sáb 09/01'&&dia('2027-01-09')?.classList.contains('is-selecionado')&&tocar(inicio)&&tocar(dur),inicio.getBoundingClientRect().top+'/'+dur.getBoundingClientRect().bottom+'/'+innerHeight);
  inicio.click();
  ok('Caso 09/01: início alterado para 08h',$('loteHora').value==='08:00'&&inicio.getAttribute('aria-pressed')==='true');
  ok('Caso 09/01: 24h continua tocável depois da renderização',tocar(dur));
  dur.click();
  ok('Caso 09/01: término 10/01 às 08h, 24 horas, sem conflito',$('loteFimData').value==='2027-01-10'&&$('loteFimHora').value==='08:00'&&dur.getAttribute('aria-pressed')==='true'&&inicio.getAttribute('aria-pressed')==='true'&&!$('loteLancar').disabled&&$('loteDiaConferencia').textContent==='Sáb 09/01 08:00 → Dom 10/01 08:00 · 24h',$('loteDiaConferencia').textContent);
  $('loteHora').value='07:59';$('loteHora').dispatchEvent(new Event('change',{bubbles:true}));
  ok('Caso 09/01: sobreposição de 1 minuto continua bloqueada',$('loteLancar').disabled&&dia('2027-01-09')?.classList.contains('is-problema')&&$('loteDiaProblema').textContent!=='');
  ok('Caso 09/01: horário fora dos atalhos aparece em "Outro"',$('loteOutroInicio').textContent==='07h59'&&$('loteOutroInicio').getAttribute('aria-pressed')==='true'&&!$('loteCampoHora').classList.contains('hidden'));
  inicio.click();
  ok('Caso 09/01: início 08h libera e conserva 24h',!$('loteLancar').disabled&&$('loteFimData').value==='2027-01-10'&&$('loteFimHora').value==='08:00'&&dur.getAttribute('aria-pressed')==='true');
  dia('2027-01-10')?.click();await espera(50);
  inicio.click();document.querySelector('#loteDiaPainel .lote-dur[data-horas="12"]').click();
  ok('Caso 10/01: 08h–20h, consecutiva ao sábado, sem conflito',!$('loteLancar').disabled&&$('loteDiaConferencia').textContent==='Dom 10/01 08:00 → Dom 10/01 20:00 · 12h'&&!dia('2027-01-10')?.classList.contains('is-problema'));
  dia('2027-01-09')?.click();await espera(50);
  ok('Caso 09/01: configuração própria preservada ao voltar',$('loteDiaConferencia').textContent==='Sáb 09/01 08:00 → Dom 10/01 08:00 · 24h'&&dur.getAttribute('aria-pressed')==='true');
  dia('2027-01-10')?.click();await espera(50);
  $('loteDesmarcar').click();await espera(50);
  ok('Caso 10/01: desmarcar antes de confirmar',dia('2027-01-10')?.getAttribute('aria-pressed')==='false'&&$('loteContador').textContent==='1 dia marcado');
  ok('Caso 09/01: nenhum registro adicional sem confirmação',localStorage.getItem('pmgoEscalas')===gravado);
  $('loteLancar').click();await aguardar(()=>$('loteResultadoTexto').textContent.includes('1 escala lançada'));
  const lista=JSON.parse(localStorage.getItem('pmgoEscalas')||'[]');
  ok('Caso 08–10/01: exatamente duas escalas, intervalos corretos',lista.length===anterior+2&&lista.some(e=>e.inicio==='2027-01-08T18:00'&&e.fim==='2027-01-09T08:00')&&lista.some(e=>e.inicio==='2027-01-09T08:00'&&e.fim==='2027-01-10T08:00'));
  $('loteConcluir').click();
  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* AC4-012: fluxo de campo em tela curta, CPU limitada. Sem dados reais.
   Mede geometria, coerência imediata dos campos e confirmação explícita. */
const ROTEIRO_CAMPO = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const $ = id => document.getElementById(id);
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2,'0');
  const iso = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const agora = new Date();
  const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()+1);
  const depois = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()+2);
  const antes = localStorage.getItem('pmgoEscalas');
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('mobileAdd').click(); $('loteFormulario').click();
  await espera(350);
  const alvos = [$('diaRapidoHoje'), $('diaRapidoAmanha')];
  const tocavel = el => { const r=el.getBoundingClientRect(); const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&el.contains(hit); };
  ok('Campo: Hoje/Amanhã acessíveis sem rolar', alvos.every(tocavel));
  ok('Campo: hoje sugerido e anunciado', $('diaRapidoHoje').getAttribute('aria-pressed')==='true' && $('escalaInicioData').value===iso(agora));
  $('diaRapidoAmanha').click();
  const hora = $('escalaInicioHora');
  hora.value='18:00'; hora.dispatchEvent(new Event('change',{bubbles:true}));
  const chip=document.querySelector('#durChips [data-horas="14"]');
  chip.scrollIntoView({block:'center'});
  await espera(80);
  ok('Campo: duração 14h tem área de toque segura', tocavel(chip));
  chip.click();
  const resumo=$('confirmacaoRapida');
  ok('Campo: 14h noturnas coerentes imediatamente', $('escalaInicio').value===iso(amanha)+'T18:00'&&$('escalaFim').value===iso(depois)+'T08:00'&&chip.getAttribute('aria-pressed')==='true'&&!resumo.hidden&&resumo.textContent.includes('18:00')&&resumo.textContent.includes('08:00'));
  $('diaRapidoHoje').click();
  ok('Campo: mudar dia mantém duração e hora', $('escalaInicio').value===iso(agora)+'T18:00'&&$('escalaFim').value===iso(amanha)+'T08:00');
  $('escalaTexto').value='amanhã 7h por 12h'; $('btnTextoEscala').click();
  ok('Campo: texto por duração apenas preenche', $('escalaInicio').value===iso(amanha)+'T07:00'&&$('escalaFim').value===iso(amanha)+'T19:00'&&localStorage.getItem('pmgoEscalas')===antes);
  const ini=$('escalaInicio').value, fim=$('escalaFim').value;
  $('escalaTexto').value='amanhã 7h por 25h'; $('btnTextoEscala').click();
  ok('Campo: texto inválido preserva os horários', $('escalaTextoMsg').classList.contains('is-erro')&&$('escalaInicio').value===ini&&$('escalaFim').value===fim);
  $('escalaTexto').value='amanhã 7h por 12h'; $('btnTextoEscala').click();
  $('launchPanel').scrollTop=$('launchPanel').scrollHeight;
  await espera(100);
  ok('Campo: conferência junto do botão Adicionar', !resumo.hidden&&resumo.getBoundingClientRect().bottom<=$('btnSubmit').getBoundingClientRect().top+1&&tocavel($('btnSubmit')));
  ok('Campo: nenhuma gravação antes do toque final', localStorage.getItem('pmgoEscalas')===antes);
  $('btnSubmit').click();
  for(let i=0;i<60&&localStorage.getItem('pmgoEscalas')===antes;i++) await espera(50);
  const lista=JSON.parse(localStorage.getItem('pmgoEscalas')||'[]');
  ok('Campo: confirmação gera exatamente uma escala', lista.length===JSON.parse(antes||'[]').length+1&&lista.at(-1).inicio===ini&&lista.at(-1).fim===fim);
  await espera(350); document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  ok('Campo: sem overflow horizontal', document.documentElement.scrollWidth<=innerWidth+1);
  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* AC4-011: UA Samsung Internet em Chromium headless, APIs com falhas
   controladas. Não é teste em motor Samsung ou aparelho físico. */
const ROTEIRO_SAMSUNG = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const $ = id => document.getElementById(id);
  for (let i = 0; i < 50 && !window.__ac4Version; i++) await espera(100);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('escalaInicio').value = '2027-07-08T07:00';
  $('escalaInicio').dispatchEvent(new Event('change', { bubbles: true }));
  $('escalaDuracao').value = '14';
  $('escalaDuracao').dispatchEvent(new Event('change', { bubbles: true }));
  const antes = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').length;
  $('btnSubmit').click();
  for (let i = 0; i < 60 && JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').length <= antes; i++) await espera(50);
  await espera(300);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const salvo = localStorage.getItem('pmgoEscalas');
  ok('Samsung UA: lançamento persistido', /SamsungBrowser/.test(navigator.userAgent) && JSON.parse(salvo || '[]').length === antes + 1);
  const clipboardOriginal = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const shareOriginal = Object.getOwnPropertyDescriptor(navigator, 'share');
  const abrirOriginal = window.open;
  let externos = 0;
  window.open = () => { externos++; return null; };
  const definir = (nome, valor) => Object.defineProperty(navigator, nome, { configurable: true, value: valor });
  const aguardar = async fn => { for(let i=0;i<50&&!fn();i++) await espera(50); return !!fn(); };
  const abrir = () => { $('btnShare').click(); };
  const fecharCopia = async () => { $('copiaResumoFechar').click(); await aguardar(() => $('copiaResumoTexto').value === ''); };
  try {
    definir('clipboard', undefined);
    definir('share', undefined);
    abrir();
    ok('Samsung: opção nativa oculta sem API', $('shareNative').classList.contains('hidden'));
    $('shareCopy').click();
    ok('Samsung: clipboard ausente oferece cópia manual', await aguardar(() => $('dialogCopiaResumo').open) && $('copiaResumoTexto').value.length > 0);
    const resumo = $('copiaResumoTexto').value;
    await fecharCopia();
    ok('Samsung: fechar elimina texto temporário', !$('dialogCopiaResumo').open && !$('copiaResumoTexto').value);
    definir('clipboard', { writeText: async () => { throw new Error('bloqueado'); } });
    abrir(); $('shareCopy').click();
    ok('Samsung: clipboard rejeitado preserva resumo', await aguardar(() => $('dialogCopiaResumo').open) && $('copiaResumoTexto').value === resumo);
    await fecharCopia();
    definir('share', async () => { throw new Error('indisponível'); });
    abrir(); $('shareNative').click();
    ok('Samsung: falha de share recupera localmente', await aguardar(() => $('dialogCopiaResumo').open) && $('copiaResumoTexto').value === resumo && externos === 0);
    await fecharCopia();
    definir('share', async () => { throw new DOMException('cancelado', 'AbortError'); });
    abrir(); $('shareNative').click(); await espera(100);
    ok('Samsung: cancelar share não abre fallback ou site externo', !$('dialogCopiaResumo').open && externos === 0);
    let copiado = '';
    definir('clipboard', { writeText: async t => { copiado = t; } });
    abrir(); $('shareCopy').click(); await aguardar(() => copiado.length > 0);
    ok('Samsung: API disponível copia resumo idêntico', copiado === resumo && !$('dialogCopiaResumo').open);
    let chamadas = 0;
    const evento = new Event('beforeinstallprompt', { cancelable: true });
    evento.prompt = () => { chamadas++; return Promise.reject(new Error('prompt indisponível')); };
    window.dispatchEvent(evento);
    $('shareInstallOpt').click(); $('shareInstallOpt').click();
    ok('Samsung: prompt rejeitado oferece instrução manual e não duplica', await aguardar(() => $('dialogConfirm').open) && chamadas === 1 && $('dialogMsg').textContent.includes('menu do navegador'));
    $('dialogOk').click(); await espera(150);
    window.dispatchEvent(new Event('appinstalled'));
    ok('Samsung: appinstalled oculta oferta de instalação', $('shareInstallOpt').classList.contains('hidden') && $('pwaBanner').classList.contains('hidden'));
    ok('Samsung: dados intactos e sem overflow', localStorage.getItem('pmgoEscalas') === salvo && document.documentElement.scrollWidth <= innerWidth + 1 && externos === 0);
  } finally {
    window.open = abrirOriginal;
    if (clipboardOriginal) Object.defineProperty(navigator, 'clipboard', clipboardOriginal); else delete navigator.clipboard;
    if (shareOriginal) Object.defineProperty(navigator, 'share', shareOriginal); else delete navigator.share;
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    localStorage.removeItem('pmgoEscalas');
  }
  return JSON.stringify(passos);
})()`;

 /* iPhone: após uma visita engajada, o banner inteligente deve aparecer e a
   opção Instalar continua acessível a qualquer momento no compartilhamento. */
const ROTEIRO_IOS = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 50 && !document.getElementById('formEscala'); i++) await espera(100);
  ok('iOS detectado como iPhone', /iphone/i.test(navigator.userAgent));
  const banner = document.getElementById('pwaBanner');
  ok('iOS: banner aparece em visita engajada', !!banner && !banner.classList.contains('hidden'));
  const inst = document.getElementById('shareInstallOpt');
  ok('iOS: opção Instalar disponível', !!inst && !inst.classList.contains('hidden'));

  // v82: no iPhone, a agenda abre o arquivo no Safari (é o caminho que oferece "Adicionar ao Calendário")
  localStorage.removeItem('pmgoEscalas');
  const $ = (id) => document.getElementById(id);
  $('escalaInicio').value = '2026-12-15T07:00';
  $('escalaInicio').dispatchEvent(new Event('change', { bubbles: true }));
  $('escalaDuracao').value = '12';
  $('escalaDuracao').dispatchEvent(new Event('change', { bubbles: true }));
  $('btnSubmit').click();
  for (let i = 0; i < 60 && !$('dialogLote')?.open; i++) await espera(50);
  $('loteFechar')?.click();
  await espera(100);
  const salva = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]')[0];
  document.querySelector('[data-acao="agenda"][data-id="' + salva?.id + '"]')?.click();
  await espera(150);
  const opcaoIcs = document.querySelector('#agendaBody [data-prov="ics"]');
  ok('iOS: opção de arquivo vira "Calendário do iPhone"', opcaoIcs?.textContent.includes('Calendário do iPhone'), opcaoIcs?.textContent.trim());
  let aberto = null, blobAberto = null;
  const abrirOriginal = window.open, criarUrlOriginal = URL.createObjectURL;
  window.open = (url) => { aberto = url; return {}; };
  URL.createObjectURL = (b) => { blobAberto = b; return criarUrlOriginal.call(URL, b); };
  opcaoIcs?.click();
  await espera(100);
  window.open = abrirOriginal;
  URL.createObjectURL = criarUrlOriginal;
  ok('iOS: abre o arquivo de agenda (não baixa para Downloads)', typeof aberto === 'string' && aberto.startsWith('blob:') &&
     blobAberto?.type.startsWith('text/calendar'), aberto + ' ' + blobAberto?.type);
  const conteudo = blobAberto ? await blobAberto.text() : '';
  ok('iOS: arquivo aberto tem o evento e o lembrete', conteudo.includes('BEGIN:VEVENT') && conteudo.includes('TRIGGER:-PT2H'), conteudo.slice(0, 40));
  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* AC4-009: simula teclado que reduz só o viewport visual (sem teclado
   nativo no Chrome headless). Exercita o layout e listeners reais, não um
   navegador Android físico. O mock existe apenas nesta navegação. */
const ROTEIRO_ANDROID_TECLADO = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const $ = id => document.getElementById(id);
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const antes = localStorage.getItem('pmgoEscalas');
  const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const vv = new EventTarget();
  Object.assign(vv, { width: innerWidth, height: innerHeight, offsetTop: 0, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
  const painel = $('launchPanel');
  const campo = $('escalaDescricao');
  const rect = el => el.getBoundingClientRect();
  try {
    $('mobileAdd').click(); $('loteFormulario').click();
    await espera(320);
    $('toggleAdvanced').click();
    campo.value = 'Unidade sintética';
    campo.focus({ preventScroll: true });
    painel.scrollTop = 0;
    vv.height = 300;
    vv.offsetTop = 16;
    vv.dispatchEvent(new Event('resize'));
    vv.dispatchEvent(new Event('scroll'));
    await frames();
    const p = rect(painel), b = rect($('btnSubmit')), f = rect(campo);
    ok('Teclado: painel contido no viewport visual', p.top >= vv.offsetTop - 2 && p.bottom <= vv.offsetTop + vv.height + 2, Math.round(p.top) + ' / ' + Math.round(p.bottom));
    ok('Teclado: botão de salvar visível e tocável', b.top >= vv.offsetTop && b.bottom <= vv.offsetTop + vv.height + 2 && b.height >= 44, Math.round(b.top) + ' / ' + Math.round(b.bottom));
    ok('Teclado: campo focado acima do CTA', f.top >= p.top - 2 && f.bottom <= b.top + 2 && document.activeElement === campo, Math.round(f.top) + ' / ' + Math.round(f.bottom));
    ok('Teclado: sem overflow horizontal', document.documentElement.scrollWidth <= innerWidth + 1);
    vv.height = innerHeight; vv.offsetTop = 0; vv.dispatchEvent(new Event('resize'));
    await frames();
    ok('Teclado fechado: geometria normal restaurada', !painel.classList.contains('viewport-reduzido') && Math.abs(rect(painel).bottom - innerHeight) <= 2);
    vv.height = 300; vv.scale = 2; vv.dispatchEvent(new Event('resize'));
    await frames();
    ok('Pinch-zoom não força ajuste do sheet', !painel.classList.contains('viewport-reduzido'));
    vv.scale = 1; vv.dispatchEvent(new Event('resize'));
    await frames();
    $('mobileLaunchClose').click();
    await espera(320);
    vv.dispatchEvent(new Event('resize'));
    await frames();
    ok('Fechamento limpa ajustes e não altera dados', !painel.classList.contains('viewport-reduzido') && !painel.style.getPropertyValue('--sheet-viewport-height') && !document.body.classList.contains('mobile-sheet-open') && localStorage.getItem('pmgoEscalas') === antes);
    ok('Rascunho não é apagado pelo teclado', campo.value === 'Unidade sintética');
    ok('Quantidade solicita teclado numérico', $('escalaQtdPm').inputMode === 'numeric');
  } finally {
    if (original) Object.defineProperty(window, 'visualViewport', original); else delete window.visualViewport;
  }
  return JSON.stringify(passos);
})()`;

/* Em 320px o interesse é só overflow e a barra não estourar. */
/* v131: Término recolhido não pode esconder dado errado; o exemplo do convite
   não apaga o que já foi começado; o cartão não fala em feriado (a regra é sex–dom). */
const ROTEIRO_V131 = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (id) => document.getElementById(id);
  const mudar = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
  const fechado = () => $('fieldFim').classList.contains('hidden');
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());

  $('conviteExemplo').click(); await espera(350);
  ok('Exemplo abre o lançamento com sábado 18h, 14h', $('launchPanel').classList.contains('is-open') &&
     $('escalaInicio').value.endsWith('T18:00') && $('escalaDuracao').value === '14' && $('launchResultValue').textContent.includes('595,00'));
  $('mobileLaunchClose').click(); await espera(300);
  ok('Só olhar o exemplo não cria rascunho', localStorage.getItem('pmgoRascunhoNovaEscala') === null);

  $('conviteNova').click(); $('loteFormulario').click(); await espera(350);
  $('escalaDescricao').value = 'Sede'; $('escalaDescricao').dispatchEvent(new Event('input', { bubbles: true }));
  $('mobileLaunchClose').click(); await espera(300);
  $('conviteExemplo').click(); await espera(200);
  ok('Exemplo pergunta antes de trocar uma escala começada', $('dialogConfirm').open);
  $('dialogCancel').click(); await espera(200);
  ok('Cancelar mantém o que foi preenchido', $('escalaDescricao').value === 'Sede' && localStorage.getItem('pmgoRascunhoNovaEscala') !== null);
  $('conviteExemplo').click(); await espera(200); $('dialogOk').click(); await espera(400);
  ok('Trocar limpa o rascunho e abre o exemplo', $('escalaDescricao').value === '' && $('escalaDuracao').value === '14' &&
     $('launchPanel').classList.contains('is-open') && localStorage.getItem('pmgoRascunhoNovaEscala') === null);

  mudar('escalaInicio', '2027-03-05T18:00'); mudar('escalaFim', '2027-03-06T02:00');
  ok('Término digitado mantém os detalhes abertos', !fechado());
  $('btnSubmit').click();
  for (let i = 0; i < 60 && !$('dialogLote').open; i++) await espera(50);
  $('loteFechar').click(); await espera(150);
  document.querySelector('#listaEscalas [data-acao="enviar"]').click(); await espera(150);
  ok('Cartão explica a faixa pela regra (sexta a domingo), sem falar em feriado',
     $('resultadoFaixas').textContent.includes('sexta a domingo') && !$('resultadoFaixas').textContent.includes('feriado'), $('resultadoFaixas').textContent);
  $('resultadoFechar').click(); await espera(150); $('mobileAdd').click(); $('loteFormulario').click(); await espera(350);
  ok('Nova escala depois de 8h: término antigo não fica escondido no formulário',
     $('escalaFim').value === '' && $('launchResumo').classList.contains('is-empty'), $('escalaFim').value);
  $('escalaTexto').value = 'sexta 18 às 2'; $('btnTextoEscala').click(); await espera(100);
  ok('Texto/voz mostra o Término preenchido', !fechado() && $('escalaFim').value !== '');
  $('mobileLaunchClose').click(); await espera(300);
  localStorage.removeItem('pmgoEscalas'); localStorage.removeItem('pmgoRascunhoNovaEscala');
  return JSON.stringify(passos);
})()`;

/* v133: no computador, sair da edição recolhe o Término; o horário da escala editada não
   pode continuar ali, escondido, e entrar no valor da próxima escala. */
const ROTEIRO_EDICAO_PC = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (id) => document.getElementById(id);
  const mudar = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
  const semEscondido = () => !$('fieldFim').classList.contains('hidden') || $('escalaDuracao').value !== '' || $('escalaFim').value === '';
  const estadoFim = () => [$('escalaInicio').value, $('escalaFim').value, $('escalaDuracao').value, $('btnSubmit').textContent.trim()].join(' | ');
  const fechar = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  fechar();
  mudar('escalaInicio', '2027-01-07T18:00'); mudar('escalaDuracao', '14');
  $('btnSubmit').click(); await espera(500); fechar(); await espera(100);
  const editar = async () => { document.querySelector('#listaEscalas [data-acao="editar"], #listaEscalas [data-action="editar"]').click(); await espera(300); };

  await editar(); $('btnCancelEdit').click(); await espera(150);
  mudar('escalaInicio', '2027-01-07T10:00');
  ok('Computador: cancelar a edição não deixa término escondido', semEscondido() && $('escalaFim').value === '', estadoFim());

  await editar(); mudar('escalaFim', '2027-01-08T06:00'); $('btnSubmit').click(); await espera(500); fechar();
  mudar('escalaInicio', '2027-01-09T10:00');
  ok('Computador: salvar a edição não deixa término escondido', semEscondido() && $('escalaFim').value === '' &&
     JSON.parse(localStorage.getItem('pmgoEscalas'))[0].fim === '2027-01-08T06:00', estadoFim());

  mudar('escalaInicio', '2027-01-15T18:00'); mudar('escalaFim', '2027-01-16T03:00'); await espera(100);
  await editar(); $('btnCancelEdit').click(); await espera(150);
  ok('Computador: rascunho com término próprio volta inteiro e visível', $('escalaFim').value === '2027-01-16T03:00' && semEscondido(), estadoFim());
  localStorage.removeItem('pmgoEscalas'); localStorage.removeItem('pmgoRascunhoNovaEscala');
  return JSON.stringify(passos);
})()`;

const ROTEIRO_320 = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 50 && !document.getElementById('formEscala'); i++) await espera(100);
  localStorage.removeItem('pmgoEscalas');
  const ini = document.getElementById('escalaInicio');
  ini.value = '2026-07-06T07:00';
  ini.dispatchEvent(new Event('change', { bubbles: true }));
  const dur = document.getElementById('escalaDuracao');
  dur.value = '14';
  dur.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById('btnSubmit').click();
  await espera(400);
  await espera(150);
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  ok('320px: sem rolagem horizontal', document.documentElement.scrollWidth <= window.innerWidth + 1,
     document.documentElement.scrollWidth + ' vs ' + window.innerWidth);
  const barra = document.querySelector('.mobile-bar')?.getBoundingClientRect();
  ok('320px: barra fixa cabe na tela', barra && barra.width <= window.innerWidth + 1,
     barra && Math.round(barra.width) + 'px');
  const acoes = [...document.querySelectorAll('.escala-card .ec-action-btn')];
  ok('320px: ações continuam tocáveis',
     acoes.length === 2 && acoes.every((b) => b.getBoundingClientRect().height >= 44),
     acoes.map((b) => Math.round(b.getBoundingClientRect().width) + '×' + Math.round(b.getBoundingClientRect().height)).join(' | '));

  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* v77 (R6): histórico de 6 meses. O valor de cada coluna usa overflow:hidden com
   reticências — se não couber, é cortado sem aviso. A letra passou de 10 px para
   12 px, então confere, por largura de tela, valores de até 9 caracteres: nunca
   pior que a v76 ("8,8 mil" cabia em 320 px; "12,5 mil" a partir de 340 px; "125,3 mil"
   a partir de 365 px). */
const roteiroHistorico = (textos) => `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 50 && !document.getElementById('formEscala'); i++) await espera(100);
  localStorage.removeItem('pmgoEscalas');
  for (const d of ['2026-07-06T07:00', '2026-08-10T07:00', '2026-09-14T07:00']) {
    const ini = document.getElementById('escalaInicio');
    ini.value = d;
    ini.dispatchEvent(new Event('change', { bubbles: true }));
    const dur = document.getElementById('escalaDuracao');
    dur.value = '24';
    dur.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('btnSubmit').click();
    await espera(400);
    await espera(150);
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  }
  if (document.getElementById('planningToggle')?.getAttribute('aria-expanded') !== 'true') {
    document.getElementById('planningToggle')?.click();
    await espera(300);
  }
  const historico = document.getElementById('planningHistory');
  for (let i = 0; i < 20 && historico?.classList.contains('hidden'); i++) await espera(100);
  const valores = () => [...document.querySelectorAll('.planning-history-value')];
  const cabe = (e) => e.scrollWidth <= e.clientWidth + 1;
  ok('histórico de 6 meses visível (2+ meses com escalas)', historico && !historico.classList.contains('hidden') && valores().length === 6,
     document.querySelectorAll('.escala-card').length + ' cards');
  ok('valores reais do histórico cabem na coluna', valores().length === 6 && valores().every(cabe),
     valores().map((e) => e.textContent + ':' + e.scrollWidth + '/' + e.clientWidth).join(' '));
  for (const texto of ${JSON.stringify(textos)}) {
    valores().forEach((e) => { e.textContent = texto; });
    await espera(80);
    ok('valor "' + texto + '" do histórico cabe na coluna', valores().length === 6 && valores().every(cabe),
       valores().map((e) => e.scrollWidth + '/' + e.clientWidth).join(' '));
  }
  ok('histórico sem rolagem horizontal', document.documentElement.scrollWidth <= window.innerWidth + 1);
  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* v79: lançar em outros dias — calendário do lote (abrir, grade, marcar, bloqueio). */
const ROTEIRO_LOTE = `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (id) => document.getElementById(id);
  ${FN_MENORES_QUE_12}
  for (let i = 0; i < 50 && !$('formEscala'); i++) await espera(100);
  localStorage.removeItem('pmgoEscalas');
  const lancar = async (inicio, { duracao = '', fim = '' } = {}) => {
    $('escalaInicio').value = inicio;
    $('escalaInicio').dispatchEvent(new Event('change', { bubbles: true }));
    if (duracao) { $('escalaDuracao').value = duracao; $('escalaDuracao').dispatchEvent(new Event('change', { bubbles: true })); }
    if (fim) { $('escalaFim').value = fim; $('escalaFim').dispatchEvent(new Event('change', { bubbles: true })); }
    $('btnSubmit').click();
    await espera(500);
  };
  const dlg = $('dialogLote');
  const diaEm = (data) => $('loteGrade')?.querySelector('.lote-dia[data-data="' + data + '"]');
  const dia = (n) => diaEm('2026-11-' + String(n).padStart(2, '0'));
  const horaDia = (n) => dia(n)?.querySelector('.lote-dia-hora')?.textContent.trim() || '';
  const painel = () => $('loteDiaConferencia')?.textContent.trim() || '';
  const titulo = () => $('loteDiaTitulo')?.textContent.trim() || '';
  const problema = () => $('loteDiaProblema')?.textContent.trim() || '';

  // v81: a 1ª escala do mês abre a agenda sozinha; v134: no celular, as seguintes também
  await lancar('2026-11-10T18:00', { duracao: '14' });
  for (let i = 0; i < 60 && !dlg?.open; i++) await espera(50);
  ok('1ª escala do mês abre a agenda sozinha', !!dlg && dlg.open && dia(10)?.classList.contains('is-base'), dlg && dlg.open);
  $('loteFechar')?.click(); await espera(100);
  await lancar('2026-11-15T07:00', { fim: '2026-11-15T12:00' });
  ok('2ª escala do mês também abre a agenda (v134)', !!dlg && dlg.open && dia(15)?.classList.contains('is-base'));
  $('loteFechar')?.click(); await espera(100);
  const salvas = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]');
  const base = salvas.find((e) => e.inicio === '2026-11-10T18:00');
  const outra = salvas.find((e) => e.inicio === '2026-11-15T07:00');
  ok('duas escalas de partida salvas', base && outra, salvas.length);

  // editar a outra escala antes de abrir a agenda: a edição não pode mudar (Review Focus 5)
  document.querySelector('[data-acao="editar"][data-id="' + outra.id + '"]').click();
  await espera(200);
  const inicioEdicao = $('escalaInicio').value;
  const btnLote = document.querySelector('.ec-more-menu [data-acao="lote"][data-id="' + base.id + '"]');
  ok('menu da escala tem "Lançar em outros dias"', btnLote && btnLote.textContent.trim() === 'Lançar em outros dias', btnLote && btnLote.textContent);
  btnLote?.click();
  await espera(200);
  ok('janela do lote aberta', !!dlg && dlg.open);
  ok('mês da base no título', $('loteMes')?.textContent.trim() === 'novembro de 2026', $('loteMes')?.textContent);
  const filhos = [...($('loteGrade')?.children || [])];
  ok('mês que começa no domingo: dia 1 na 7ª coluna', filhos.length >= 7 && filhos[6] === dia(1) &&
     filhos.slice(0, 6).every((f) => f.classList.contains('lote-vazio')), filhos.slice(0, 7).map((f) => f.className).join(','));
  ok('dia da base bloqueado', dia(10)?.getAttribute('aria-disabled') === 'true', dia(10)?.title);
  ok('dia 14 ocupado no horário da base, mas tocável', dia(14)?.classList.contains('is-ocupado') &&
     dia(14)?.getAttribute('aria-disabled') !== 'true', dia(14)?.className);
  ok('sem lançar nada, "Lançar" desativado', !!$('loteLancar')?.disabled);

  // marcar mostra a hora no dia e o painel do dia tocado
  for (const n of [15, 17, 19]) { dia(n)?.click(); await espera(30); }
  ok('marcar 3 dias', [15, 17, 19].every((n) => dia(n)?.getAttribute('aria-pressed') === 'true') &&
     $('loteContador')?.textContent.trim() === '3 dias marcados', $('loteContador')?.textContent);
  ok('dia marcado mostra a hora de início', horaDia(15) === '18h', horaDia(15));
  ok('editor mostra o último dia tocado', titulo() === 'Editando Qui 19/11' && painel() === 'Qui 19/11 18:00 → Sex 20/11 08:00 · 14h' &&
     problema() === '' && dia(19)?.classList.contains('is-selecionado'), titulo() + ' / ' + painel());
  const pressionado = (sel) => [...document.querySelectorAll('#loteDiaPainel ' + sel)].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim()).join(',');
  ok('editor do dia abre com os atalhos do dia destacados (v119)', !$('loteDiaPainel').classList.contains('hidden') &&
     pressionado('[data-inicio]') === '18h' && pressionado('.lote-dur') === '14h' && $('loteCampoHora').classList.contains('hidden') &&
     $('loteHora')?.value === '18:00' && $('loteFimData')?.value === '2026-11-20' && $('loteFimHora')?.value === '08:00',
     pressionado('[data-inicio]') + ' ' + pressionado('.lote-dur') + ' ' + [$('loteHora')?.value, $('loteFimData')?.value, $('loteFimHora')?.value].join(' '));
  dia(19)?.click(); await espera(30);
  ok('segundo clique imediato no mesmo dia é ignorado', dia(19)?.getAttribute('aria-pressed') === 'true' &&
     $('loteContador')?.textContent.trim() === '3 dias marcados', $('loteContador')?.textContent);
  await espera(400); dia(19)?.click(); await espera(30);
  ok('tocar no dia em edição desmarca e fecha o editor (v138)', dia(19)?.getAttribute('aria-pressed') === 'false' &&
     $('loteContador')?.textContent.trim() === '2 dias marcados' && $('loteDiaPainel').classList.contains('hidden'), $('loteContador')?.textContent);
  await espera(400); dia(19)?.click(); await espera(30);
  $('loteDesmarcar')?.click(); await espera(30);
  ok('"Desmarcar" tira o dia do lote e fecha o editor', dia(19)?.getAttribute('aria-pressed') === 'false' &&
     $('loteContador')?.textContent.trim() === '2 dias marcados' && $('loteDiaPainel').classList.contains('hidden'), $('loteContador')?.textContent);
  dia(17)?.click(); await espera(30);
  ok('tocar num dia marcado não selecionado só seleciona', dia(17)?.getAttribute('aria-pressed') === 'true' &&
     titulo() === 'Editando Ter 17/11' && painel() === 'Ter 17/11 18:00 → Qua 18/11 08:00 · 14h', painel());

  // dia ocupado no horário da base: escolher outro horário
  dia(14)?.click(); await espera(30);
  ok('dia ocupado não marca e explica', dia(14)?.getAttribute('aria-pressed') !== 'true' &&
     /^Já lançada: .+ → .+\. Escolha outro horário\.$/.test(problema()), problema());
  ok('abre a troca de horário ali mesmo', !$('loteDiaPainel').classList.contains('hidden') && titulo() === 'Editando Sáb 14/11' &&
     $('loteDesmarcar')?.textContent.trim() === 'Cancelar' && $('loteHora')?.value === '18:00' && !$('loteCalendario')?.classList.contains('hidden'), $('loteHora')?.value);
  if ($('loteHora')) { $('loteHora').value = '13:00'; $('loteHora').dispatchEvent(new Event('change', { bubbles: true })); }
  await espera(50);
  ok('horário livre marca o dia ocupado', dia(14)?.getAttribute('aria-pressed') === 'true' && horaDia(14) === '13h' &&
     problema() === '' && $('loteContador')?.textContent.trim() === '3 dias marcados', horaDia(14) + ' / ' + problema());

  // troca de horário de um dia marcado
  dia(19)?.click(); await espera(30);
  dia(17)?.click(); await espera(30);
  document.querySelector('#loteDiaPainel .lote-dur[data-horas="24"]')?.click(); await espera(50);
  ok('24 h no dia 17', painel() === 'Ter 17/11 18:00 → Qua 18/11 18:00 · 24h' && problema() === '' && pressionado('.lote-dur') === '24h', painel() + ' / ' + problema());
  ok('trocar o dia 17 não muda o dia 15', horaDia(15) === '18h' && horaDia(17) === '18h');
  if ($('loteHora') && $('loteFimData') && $('loteFimHora')) {
    $('loteHora').value = '06:00'; $('loteHora').dispatchEvent(new Event('change', { bubbles: true }));
    $('loteFimData').value = '2026-11-19'; $('loteFimHora').value = '20:00';
    $('loteFimHora').dispatchEvent(new Event('change', { bubbles: true }));
  }
  await espera(50);
  ok('término personalizado: "Outra" mostra a duração e abre o término', painel() === 'Ter 17/11 06:00 → Qui 19/11 20:00 · 62h' &&
     $('loteOutraDuracao')?.textContent.trim() === '62h' && $('loteOutraDuracao')?.getAttribute('aria-pressed') === 'true' &&
     !$('loteCampoFim').classList.contains('hidden') && $('loteOutroInicio')?.textContent.trim() === '06h' && !$('loteCampoHora').classList.contains('hidden'), painel());
  ok('dia 17 sobrepondo o 19 bloqueia o lançamento', problema() === 'Sobrepõe outro dia deste lote.' &&
     dia(17)?.classList.contains('is-problema') && !!$('loteLancar')?.disabled, problema());
  document.querySelector('#loteDiaPainel .lote-dur[data-horas="14"]')?.click(); await espera(50);
  ok('voltar a 14 h libera', problema() === '' && !dia(17)?.classList.contains('is-problema') && !$('loteLancar')?.disabled, painel());
  const painelAntes = painel();
  if ($('loteHora')) { $('loteHora').value = ''; $('loteHora').dispatchEvent(new Event('change', { bubbles: true })); }
  await espera(50);
  ok('Início apagado volta ao horário do dia', $('loteHora')?.value === '06:00' && painel() === painelAntes,
     JSON.stringify($('loteHora')?.value) + ' / ' + painel());
  ok('botão "Lançar 4 escalas"', $('loteLancar')?.textContent.trim() === 'Lançar 4 escalas', $('loteLancar')?.textContent);
  const alvos = [...($('loteGrade')?.querySelectorAll('.lote-dia') || [])].map((b) => b.getBoundingClientRect());
  ok('dias com alvo de toque ≥ 44 px', alvos.length >= 28 && alvos.every((r) => r.width >= 44 && r.height >= 44),
     alvos.slice(0, 3).map((r) => Math.round(r.width) + 'x' + Math.round(r.height)).join(' '));
  ok('janela sem rolagem horizontal', document.documentElement.scrollWidth <= window.innerWidth + 1 &&
     !!dlg && dlg.scrollWidth <= dlg.clientWidth + 1, dlg && (dlg.scrollWidth + '/' + dlg.clientWidth));
  const pequenos = menoresQue12();
  ok('nenhum texto abaixo de 12 px com a janela aberta', pequenos.length === 0, pequenos.join(' | '));
  for (let i = 0; i < 3; i++) { $('loteNext')?.click(); await espera(30); }
  ok('navega até 3 meses à frente e para', $('loteMes')?.textContent.trim() === 'fevereiro de 2027' && $('loteNext')?.disabled,
     $('loteMes')?.textContent);
  ok('dias marcados mantidos ao navegar', $('loteContador')?.textContent.trim() === '4 dias marcados');
  for (let i = 0; i < 3; i++) { $('lotePrev')?.click(); await espera(30); }

  // falha de gravação: nada é salvo
  const cards = () => document.querySelectorAll('.escala-card').length;
  const setOriginal = Storage.prototype.setItem;
  Storage.prototype.setItem = function () { throw new Error('cheio'); };
  $('loteLancar')?.click(); await espera(80);
  Storage.prototype.setItem = setOriginal;
  ok('falha ao gravar não lança nada', cards() === 2 && dlg.open, cards());

  // toque duplo lança uma vez
  $('loteLancar')?.click(); $('loteLancar')?.click();
  await espera(300);
  ok('toque duplo lança exatamente 4', cards() === 6, cards());
  // v82: a janela mostra o resultado com Adicionar à agenda / Desfazer / Concluir
  ok('janela mostra "4 escalas lançadas."', dlg.open && !$('loteResultado')?.classList.contains('hidden') &&
     $('loteResultadoTexto')?.textContent.trim() === '4 escalas lançadas.' && $('loteCalendario')?.classList.contains('hidden'),
     $('loteResultadoTexto')?.textContent);
  $('loteAddAgenda')?.click();
  await espera(200);
  ok('"Adicionar à agenda" abre a agenda só com as escalas lançadas', !dlg.open && $('dialogAgenda')?.open &&
     $('agendaSub')?.textContent.trim() === '4 escalas selecionadas', $('agendaSub')?.textContent);
  ok('agenda oferece o arquivo com lembrete', document.querySelector('#agendaBody [data-prov="ics"]')?.textContent.includes('lembrete 2 h antes'));
  $('agendaCancelar')?.click();
  await espera(100);
  const salvasDepois = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]');
  const lancadas = salvasDepois.filter((e) => ['2026-11-14T13:00', '2026-11-15T18:00', '2026-11-17T06:00', '2026-11-19T18:00'].includes(e.inicio));
  ok('escalas lançadas com dados da base', lancadas.length === 4 && lancadas.every((e) => e.status === 'planejada' && e.qtdPm === base.qtdPm),
     salvasDepois.map((e) => e.inicio).join(','));
  ok('edição em curso intacta (Review Focus 5)', $('escalaInicio').value === inicioEdicao && !$('btnCancelEdit').classList.contains('hidden'),
     $('escalaInicio').value + ' vs ' + inicioEdicao);
  $('btnCancelEdit').click();
  await espera(100);

  // desfazer depois de editar uma das lançadas (v80, M1)
  let botaoDesfazer = null;
  for (let i = 0; i < 150 && !botaoDesfazer; i++) {
    botaoDesfazer = [...document.querySelectorAll('#toastRegion .toast-action')].find((b) => b.textContent.trim() === 'Desfazer' &&
      b.closest('.toast')?.textContent.includes('4 escalas lançadas.'));
    if (!botaoDesfazer) await espera(100);
  }
  ok('toast "4 escalas lançadas." com Desfazer', !!botaoDesfazer);
  document.querySelector('[data-acao="editar"][data-id="' + lancadas[0]?.id + '"]')?.click();
  await espera(150);
  $('escalaDescricao').value = 'Editada';
  $('btnSubmit').click();
  await espera(300);
  ok('escala lançada editada e salva', JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').some((e) => e.id === lancadas[0]?.id && e.descricao === 'Editada'));
  document.querySelector('[data-acao="editar"][data-id="' + lancadas[1]?.id + '"]')?.click();
  await espera(150);
  ok('outra lançada em edição antes do Desfazer', !$('btnCancelEdit').classList.contains('hidden'));
  botaoDesfazer?.click();
  await espera(200);
  const restantes = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]');
  ok('Desfazer remove só as 4 do lote (inclusive a editada)', cards() === 2 && restantes.length === 2 &&
     restantes.some((e) => e.id === base.id) && restantes.some((e) => e.id === outra.id), restantes.map((e) => e.inicio).join(','));
  ok('Desfazer cancela a edição de uma escala removida', $('btnCancelEdit').classList.contains('hidden'));

  // revalidação: escala nova ocupa o dia 19 com a janela aberta
  document.querySelector('.ec-more-menu [data-acao="lote"][data-id="' + base.id + '"]').click();
  await espera(200);
  for (const n of [15, 19]) { dia(n)?.click(); await espera(30); }
  $('escalaInicio').value = '2026-11-19T20:00'; $('escalaInicio').dispatchEvent(new Event('change', { bubbles: true }));
  $('escalaFim').value = '2026-11-19T22:00'; $('escalaFim').dispatchEvent(new Event('change', { bubbles: true }));
  $('formEscala').requestSubmit(); await espera(400);
  const antesReval = cards();
  $('loteLancar')?.click(); await espera(100);
  ok('revalidação tira o dia que ficou ocupado e pede novo toque', cards() === antesReval && dlg.open &&
     dia(19)?.getAttribute('aria-pressed') !== 'true' && dia(15)?.getAttribute('aria-pressed') === 'true' && $('loteAviso')?.textContent.trim() !== '',
     cards() + ' / ' + $('loteAviso')?.textContent);
  $('loteLancar')?.click(); await espera(200);
  ok('novo toque lança o restante', cards() === antesReval + 1 && $('loteResultadoTexto')?.textContent.trim() === '1 escala lançada.', cards());
  $('loteDesfazer')?.click(); await espera(200);
  ok('"Desfazer" na janela remove o lote e fecha', cards() === antesReval && !dlg.open, cards());
  document.querySelector('.ec-more-menu [data-acao="lote"][data-id="' + base.id + '"]').click();
  await espera(200);
  ok('reabrir depois do resultado volta ao calendário', dlg.open && !$('loteCalendario')?.classList.contains('hidden') &&
     $('loteResultado')?.classList.contains('hidden'));
  dia(15)?.click(); await espera(30);
  $('loteLancar')?.click(); await espera(200);
  $('loteConcluir')?.click(); await espera(100);
  ok('"Concluir" fecha a janela mantendo o lançamento', !dlg.open && cards() === antesReval + 1, cards());

  // atalho no aviso de escala adicionada (fora da 1ª do mês)
  for (let i = 0; i < 300 && document.querySelector('#toastRegion .toast'); i++) await espera(100);
  await lancar('2026-11-24T19:00', { duracao: '12' });
  ok('agenda abre sozinha fora da 1ª do mês, sem cartão no caminho (v134)', dlg.open && !$('dialogResultado').open);
  $('loteFechar')?.click(); await espera(100);
  let atalho = null;
  for (let i = 0; i < 150 && !atalho; i++) {
    atalho = [...document.querySelectorAll('#toastRegion .toast-action')].find((b) => b.textContent.trim() === 'Lançar em outros dias' &&
      b.closest('.toast')?.textContent.includes('Escala adicionada.'));
    if (!atalho) await espera(100);
  }
  ok('aviso "Escala adicionada." tem "Lançar em outros dias"', !!atalho);
  atalho?.click(); await espera(200);
  ok('agenda abre com a escala recém-salva como base', dlg.open && dia(24)?.classList.contains('is-base'), $('loteMes')?.textContent);
  $('loteFechar')?.click();
  await espera(100);
  const recente = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').find((e) => e.inicio === '2026-11-24T19:00');
  document.querySelector('[data-acao="editar"][data-id="' + recente?.id + '"]')?.click();
  await espera(200);
  $('btnSubmit').click();
  await espera(400);
  ok('editar não abre a agenda', !dlg.open);
  let atualizada = null;
  for (let i = 0; i < 150 && !atualizada; i++) {
    atualizada = [...document.querySelectorAll('#toastRegion .toast')].find((t) => t.textContent.includes('Escala atualizada.'));
    if (!atualizada) await espera(100);
  }
  ok('editar não oferece o atalho', !!atualizada && !atualizada.querySelector('.toast-action'), atualizada?.textContent);

  // v80 (M3): escalas trocadas em outra aba com a janela aberta → a janela fecha
  document.querySelector('.ec-more-menu [data-acao="lote"][data-id="' + recente?.id + '"]')?.click();
  await espera(200);
  const abertaAntes = dlg.open;
  window.dispatchEvent(new StorageEvent('storage', { key: 'pmgoEscalas', newValue: '[]' }));
  await espera(100);
  ok('mudança vinda de outra aba fecha a janela do lote', abertaAntes && !dlg.open, abertaAntes + ' → ' + dlg.open);

  // v80 (M4): "Escala adicionada." só depois de gravar; v81: e a agenda não abre
  for (let i = 0; i < 300 && document.querySelector('#toastRegion .toast'); i++) await espera(100);
  const setOrig = Storage.prototype.setItem;
  Storage.prototype.setItem = function () { throw new Error('cheio'); };
  await lancar('2026-11-26T19:00', { duracao: '12' });
  Storage.prototype.setItem = setOrig;
  ok('falha ao gravar não abre a agenda', !dlg.open);
  const vistos = [];
  for (let i = 0; i < 90; i++) {
    const t = document.querySelector('#toastRegion .toast span')?.textContent;
    if (t && !vistos.includes(t)) vistos.push(t);
    await espera(100);
  }
  ok('falha ao gravar não anuncia "Escala adicionada."', vistos.length > 0 && !vistos.includes('Escala adicionada.') &&
     vistos.some(t => t.startsWith('Não foi possível salvar')) &&
     vistos.some(t => t.startsWith('Não foi possível guardar o rascunho')), vistos.join(' | '));

  // v81: 1ª escala de outro mês abre a agenda naquele mês
  await lancar('2026-12-05T07:00', { duracao: '12' });
  for (let i = 0; i < 60 && !dlg.open; i++) await espera(50);
  ok('1ª escala de dezembro abre a agenda em dezembro', dlg.open && $('loteMes')?.textContent.trim() === 'dezembro de 2026' &&
     diaEm('2026-12-05')?.classList.contains('is-base'), $('loteMes')?.textContent);
  $('loteFechar')?.click(); await espera(100);
  await lancar('2026-12-09T07:00', { duracao: '12' });
  ok('2ª escala de dezembro também abre (v134)', dlg.open && diaEm('2026-12-09')?.classList.contains('is-base'));
  $('loteFechar')?.click(); await espera(100);

  // v83: gravação que falha não perde a edição nem os campos digitados
  for (let i = 0; i < 300 && document.querySelector('#toastRegion .toast'); i++) await espera(100);
  const dez = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').find((e) => e.inicio === '2026-12-09T07:00');
  document.querySelector('[data-acao="editar"][data-id="' + dez?.id + '"]')?.click();
  await espera(200);
  $('escalaDescricao').value = 'Unidade nova';
  const setOrig2 = Storage.prototype.setItem;
  Storage.prototype.setItem = function () { throw new Error('cheio'); };
  $('btnSubmit').click();
  await espera(500);
  Storage.prototype.setItem = setOrig2;
  ok('falha ao gravar mantém a edição aberta com o texto digitado', !$('btnCancelEdit').classList.contains('hidden') &&
     $('escalaDescricao').value === 'Unidade nova', $('btnCancelEdit').className + ' / ' + $('escalaDescricao').value);
  ok('falha ao gravar não altera a escala salva', JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').find((e) => e.id === dez?.id)?.descricao !== 'Unidade nova');
  $('btnSubmit').click();
  await espera(500);
  ok('nova tentativa grava a edição', JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').find((e) => e.id === dez?.id)?.descricao === 'Unidade nova' &&
     $('btnCancelEdit').classList.contains('hidden'));
  // escala nova: os campos digitados sobrevivem a uma falha
  $('escalaInicio').value = '2026-12-20T07:00'; $('escalaInicio').dispatchEvent(new Event('change', { bubbles: true }));
  $('escalaDuracao').value = '12'; $('escalaDuracao').dispatchEvent(new Event('change', { bubbles: true }));
  $('escalaDescricao').value = 'Unidade digitada';
  Storage.prototype.setItem = function () { throw new Error('cheio'); };
  $('btnSubmit').click();
  await espera(500);
  Storage.prototype.setItem = setOrig2;
  ok('falha ao gravar escala nova mantém a unidade digitada', $('escalaDescricao').value === 'Unidade digitada', $('escalaDescricao').value);

  localStorage.removeItem('pmgoEscalas');
  return JSON.stringify(passos);
})()`;

/* v80: janelas (.confirm-dialog) centralizadas — `* { margin: 0 }` anulava o centro padrão do <dialog>.
   No celular a de novidades é folha inferior (ancorada no rodapé). */
const roteiroJanelas = (mobile) => `(async () => {
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 50 && !document.getElementById('formEscala'); i++) await espera(100);
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  for (const d of document.querySelectorAll('dialog.confirm-dialog')) {
    d.showModal();
    await espera(320);
    const r = d.getBoundingClientRect();
    const folha = ${mobile} && d.id === 'dialogNovidades';
    if (folha) {
      ok(d.id + ': folha ancorada no rodapé', Math.abs(r.bottom - innerHeight) <= 2 && r.left <= 1, Math.round(r.left) + ',' + Math.round(r.bottom) + '/' + innerHeight);
    } else {
      const h = Math.abs(r.left - (innerWidth - r.right));
      const v = r.height < innerHeight - 4 ? Math.abs(r.top - (innerHeight - r.bottom)) : 0;
      ok(d.id + ': centralizada', h <= 2 && v <= 2, 'h=' + Math.round(h) + ' v=' + Math.round(v) + ' (' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ')');
    }
    d.close();
  }
  return JSON.stringify(passos);
})()`;

const servidor = await iniciarServidor();
const porta = servidor.address().port;
const perfil = await mkdtemp(join(tmpdir(), 'ac4-mob-'));
let chrome;
let falhou = false;

async function rodarViewport(cdp, sessionId, porta, largura, altura, roteiro, titulo) {
  await cdp.enviar('Emulation.setDeviceMetricsOverride', {
    width: largura, height: altura, deviceScaleFactor: 2, mobile: true,
  }, sessionId);
  await cdp.enviar('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
  /* Roteiros independentes não herdam rascunho sintético do anterior. */
  const { identifier } = await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.removeItem('pmgoRascunhoNovaEscala');localStorage.removeItem('pmgoRascunhoEdicao');localStorage.removeItem('pmgoRascunhoLote');" }, sessionId);
  const carregou = cdp.aguardarEvento('Page.loadEventFired');
  await cdp.enviar('Page.navigate', { url: `http://127.0.0.1:${porta}/` }, sessionId);
  await carregou;
  await cdp.enviar('Page.removeScriptToEvaluateOnNewDocument', { identifier }, sessionId);
  const avaliacao = await cdp.enviar('Runtime.evaluate', {
    expression: roteiro, awaitPromise: true, returnByValue: true,
  }, sessionId);
  if (avaliacao.exceptionDetails) throw new Error(JSON.stringify(avaliacao.exceptionDetails));
  const passos = JSON.parse(avaliacao.result.value);
  console.log(`\n=== ${titulo} ===`);
  console.table(passos.map(({ nome, ok, detalhe }) => ({ verificação: nome, ok, medida: detalhe })));
  if (passos.some((p) => !p.ok)) falhou = true;
}

/* v119: regressão 08–10/01/2027 com TOQUE REAL por coordenadas (CDP Input.dispatchTouchEvent),
   sem element.click() nem scrollIntoView: antes de cada toque confere que o alvo está na tela,
   tem ≥ 44 px e é o elemento que recebe o toque naquele ponto (nada por cima). */
async function rodarToqueReal(cdp, sessionId, porta, largura, altura, { escuro = false } = {}) {
  const env = (m, p = {}) => cdp.enviar(m, p, sessionId);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const avaliar = async (expr) => {
    const r = await env('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: String(detalhe) });
  await env('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 2, mobile: true });
  await env('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await env('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: escuro ? 'dark' : 'light' }] });
  const { identifier } = await env('Page.addScriptToEvaluateOnNewDocument', {source:"localStorage.removeItem('pmgoRascunhoNovaEscala');localStorage.removeItem('pmgoRascunhoEdicao');localStorage.removeItem('pmgoRascunhoLote');"});
  const carregou = cdp.aguardarEvento('Page.loadEventFired');
  await env('Page.navigate', { url: `http://127.0.0.1:${porta}/` });
  await carregou;
  await env('Page.removeScriptToEvaluateOnNewDocument', {identifier});
  await avaliar(`(async () => { for (let i = 0; i < 100 && !document.documentElement.classList.contains('app-ready'); i++) await new Promise((r) => setTimeout(r, 50));
    document.querySelectorAll('dialog[open]').forEach((d) => d.close()); localStorage.removeItem('pmgoEscalas'); return 1; })()`);
  const medir = (sel) => avaliar(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
    const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const dentro = r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    const topo = dentro ? document.elementFromPoint(x, y) : null;
    return { x, y, w: r.width, h: r.height, dentro, livre: !!topo && (topo === el || el.contains(topo)), topo: topo ? (topo.id || topo.className || topo.tagName) : '' }; })()`);
  const toque = async (x, y) => {
    await env('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await espera(50);
    await env('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  /* Rolagem com o dedo dentro da janela, se o alvo (um dia) estiver fora da área visível. */
  const arrastar = async (x, y0, y1) => {
    await env('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let k = 1; k <= 12; k++) { await env('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * k / 12 }] }); await espera(16); }
    await env('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await espera(250);
  };
  const tocar = async (sel, nome, { rolarDedo = false } = {}) => {
    let m = await medir(sel);
    for (let i = 0; rolarDedo && m && !(m.dentro && m.livre) && i < 6; i++) {
      const area = await medir('#loteRolagem');
      /* O dedo começa dentro da área que rola: em 320 px ela é baixa com o editor aberto. */
      const passo = Math.min(60, area.h / 2 - 8) * (m.y > area.y ? 1 : -1);
      await arrastar(area.x, area.y + passo, area.y - passo);
      m = await medir(sel);
    }
    const tocavel = !!m && m.dentro && m.livre && m.w >= 44 && m.h >= 44;
    ok(`${nome}: alvo visível, livre e ≥ 44 px`, tocavel, m ? `${Math.round(m.w)}×${Math.round(m.h)} y=${Math.round(m.y)} ${m.livre ? '' : 'coberto por ' + m.topo}` : 'não existe');
    if (m?.dentro) await toque(m.x, m.y);
    await espera(180);
  };
  const ler = () => avaliar(`(() => { const $ = (i) => document.getElementById(i);
    const press = (sel) => [...document.querySelectorAll('#loteDiaPainel ' + sel)].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim()).join(',');
    return { titulo: $('loteDiaTitulo')?.textContent, conf: $('loteDiaConferencia')?.textContent, inicio: press('[data-inicio]'), dur: press('.lote-dur'),
      marcados: [...document.querySelectorAll('#loteGrade .lote-dia[aria-pressed="true"]')].map((b) => b.dataset.data.slice(8) + '=' + (b.querySelector('.lote-dia-hora')?.textContent || '')).join(' '),
      selecionado: document.querySelector('#loteGrade .is-selecionado')?.dataset.data || '', lancar: $('loteLancar')?.disabled ? 'off' : $('loteLancar')?.textContent,
      chipFundo: getComputedStyle(document.querySelector('#loteDiaPainel .lote-dur[aria-pressed="true"]') || document.body).backgroundColor,
      chipFundoLivre: getComputedStyle(document.querySelector('#loteDiaPainel .lote-dur[aria-pressed="false"]') || document.body).backgroundColor,
      soma: ['loteMesRotulo', 'loteTotalHoras', 'loteTotalValor'].map((id) => $(id).textContent.replace(/\\u00a0/g, ' ').trim()).join(' | '),
      valores: $('loteDock').innerText.split('R$').length - 1,
      somaCabe: ['loteTotal', 'loteMesRotulo'].every((id) => { const r = $(id).getBoundingClientRect(); const d = $('loteDock').getBoundingClientRect(); return r.left >= d.left && r.right <= d.right && r.bottom <= innerHeight && $(id).scrollWidth <= $(id).clientWidth + 1; }),
      larguraOk: document.getElementById('dialogLote').scrollWidth <= document.getElementById('dialogLote').clientWidth + 1 }; })()`);

  await tocar('#mobileAdd', 'Nova escala');
  await tocar('#loteFormulario', 'Formulário');
  await espera(350);
  await avaliar(`(() => { const i = document.getElementById('escalaInicio'); i.value = '2027-01-08T18:00'; i.dispatchEvent(new Event('change', { bubbles: true }));
    const d = document.getElementById('escalaDuracao'); d.value = '14'; d.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('btnSubmit').scrollIntoView({ block: 'center', behavior: 'instant' }); return 1; })()`);
  await espera(100);
  await tocar('#btnSubmit', 'Salvar 1ª escala (sex 08/01 18h, 14h)');
  for (let i = 0; i < 60 && !(await avaliar(`!!document.getElementById('dialogLote')?.open`)); i++) await espera(50);
  ok('calendário abre sozinho após a 1ª escala do mês', await avaliar(`document.getElementById('dialogLote').open`));
  await espera(300);
  const gravado = await avaliar(`localStorage.getItem('pmgoEscalas')`);

  /* v135: horas e valor à vista na própria janela, a cada toque. */
  let e = await ler();
  ok('total do mês já na abertura, sem dia marcado', e.valores === 1 && e.somaCabe && e.soma === 'Total de janeiro | 14h | R$ 595,00', e.soma);
  await tocar('#loteGrade [data-data="2027-01-09"]', 'Sáb 09/01', { rolarDedo: true });
  e = await ler();
  ok('Sáb 09/01 marcado e em edição', e.titulo === 'Editando Sáb 09/01' && e.selecionado === '2027-01-09' && e.marcados === '09=18h', JSON.stringify(e));
  await tocar('#loteDiaPainel [data-inicio="08:00"]', 'Início 08h');
  e = await ler();
  ok('08h selecionado e destacado', e.inicio === '08h' && e.conf === 'Sáb 09/01 08:00 → Sáb 09/01 22:00 · 14h' && e.marcados === '09=08h', JSON.stringify(e));
  await tocar('#loteDiaPainel .lote-dur[data-horas="24"]', 'Duração 24h');
  e = await ler();
  ok('24h selecionado; término calculado Dom 10/01 08:00', e.dur === '24h' && e.inicio === '08h' && e.conf === 'Sáb 09/01 08:00 → Dom 10/01 08:00 · 24h', JSON.stringify(e));
  ok('horas e valor acompanham a duração', e.valores === 1 && e.somaCabe && e.soma === 'Total de janeiro | 38h | R$ 1.590,00', e.soma);
  ok('estado escolhido com destaque visual (cor diferente)', e.chipFundo !== e.chipFundoLivre, e.chipFundo + ' vs ' + e.chipFundoLivre);
  /* Toque duplo no dia: não pode apagar a configuração. */
  const sab = await medir('#loteGrade [data-data="2027-01-09"]');
  await toque(sab.x, sab.y); await espera(80); await toque(sab.x, sab.y); await espera(250);
  e = await ler();
  ok('toque duplo no dia em edição só desmarca, sem mexer em outro dia', e.marcados === '' && e.selecionado === '', JSON.stringify(e));
  await espera(400);
  await tocar('#loteGrade [data-data="2027-01-09"]', 'Marcar de novo Sáb 09/01', { rolarDedo: true });
  e = await ler();
  ok('marcar de novo traz o mesmo início e duração', e.marcados === '09=08h' && e.dur === '24h' && e.inicio === '08h', JSON.stringify(e));
  await espera(400);
  const novo = await medir('#loteGrade [data-data="2027-01-12"]');
  if (novo.dentro && novo.livre) {
    await toque(novo.x, novo.y); await espera(80); await toque(novo.x, novo.y); await espera(250);
    e = await ler();
    ok('toque duplo em dia livre marca só ele', e.marcados === '09=08h 12=18h', JSON.stringify(e));
    await espera(400);
    await tocar('#loteGrade [data-data="2027-01-12"]', 'Desmarcar Ter 12/01 na data', { rolarDedo: true });
    e = await ler();
    ok('toque na data desmarca; o outro dia fica intacto', e.marcados === '09=08h' && e.selecionado === '', JSON.stringify(e));
    await espera(400);
  }
  await tocar('#loteGrade [data-data="2027-01-10"]', 'Dom 10/01', { rolarDedo: true });
  await tocar('#loteDiaPainel [data-inicio="08:00"]', 'Dom: início 08h');
  await tocar('#loteDiaPainel .lote-dur[data-horas="12"]', 'Dom: duração 12h');
  e = await ler();
  ok('Dom 10/01 08h–20h consecutiva, sem conflito, Sáb intacto', e.conf === 'Dom 10/01 08:00 → Dom 10/01 20:00 · 12h' && e.marcados === '09=08h 10=08h' && e.lancar === 'Lançar 2 escalas', JSON.stringify(e));
  ok('um valor só: lançada mais os dois dias marcados', e.valores === 1 && e.somaCabe && e.soma === 'Total de janeiro | 50h | R$ 2.070,00', e.soma);
  await tocar('#loteGrade [data-data="2027-01-09"]', 'Voltar ao Sáb 09/01', { rolarDedo: true });
  e = await ler();
  ok('Sáb 09/01 conserva 08h e 24h após outras renderizações', e.inicio === '08h' && e.dur === '24h' && e.conf === 'Sáb 09/01 08:00 → Dom 10/01 08:00 · 24h', JSON.stringify(e));
  ok('tocar em outro dia marcado edita, não desmarca', e.marcados === '09=08h 10=08h' && e.selecionado === '2027-01-09', JSON.stringify(e));
  await tocar('#loteOutroInicio', '"Outro" início');
  ok('"Outro" abre o campo de hora com foco', await avaliar(`!document.getElementById('loteCampoHora').classList.contains('hidden') && document.activeElement === document.getElementById('loteHora')`));
  await avaliar(`(() => { const h = document.getElementById('loteHora'); h.value = '08:00'; h.dispatchEvent(new Event('change', { bubbles: true })); h.blur(); return 1; })()`);
  ok('nada gravado antes de confirmar', (await avaliar(`localStorage.getItem('pmgoEscalas')`)) === gravado);
  ok('janela sem rolagem horizontal', e.larguraOk);
  await tocar('#loteLancar', 'Lançar 2 escalas');
  await espera(400);
  const final = await avaliar(`[document.getElementById('loteResultadoTotal'), document.getElementById('planningValue')].map((x) => x.textContent.replace(/\\u00a0/g, ' ')).join(' | ')`);
  ok('depois de lançar, o total do mês é o mesmo', final === 'Total de janeiro: 50h · R$ 2.070,00 | R$ 2.070,00', final);
  const lista = JSON.parse((await avaliar(`localStorage.getItem('pmgoEscalas')`)) || '[]').map((x) => x.inicio + '→' + x.fim).sort().join(' ');
  ok('3 escalas consecutivas gravadas com os intervalos corretos', lista === '2027-01-08T18:00→2027-01-09T08:00 2027-01-09T08:00→2027-01-10T08:00 2027-01-10T08:00→2027-01-10T20:00', lista);
  /* v134: com escalas já salvas no mesmo período, o calendário abre direto ao lançar (relato do gestor). */
  await avaliar(`(() => { document.getElementById('loteConcluir')?.click(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return 1; })()`);
  await espera(300);
  await tocar('#mobileAdd', 'Nova escala no mesmo período');
  await tocar('#loteFormulario', 'Formulário no mesmo período');
  await espera(350);
  await avaliar(`(() => { const i = document.getElementById('escalaInicio'); i.value = '2027-01-10T08:00'; i.dispatchEvent(new Event('change', { bubbles: true }));
    const d = document.getElementById('escalaDuracao'); d.value = '14'; d.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('btnSubmit').scrollIntoView({ block: 'center', behavior: 'instant' }); return 1; })()`);
  await espera(100);
  /* v136: o período ocupado aparece em vermelho antes de tocar em Adicionar. */
  const aviso = await avaliar(`(() => { const a = document.getElementById('periodoLancado'); const c = document.querySelector('#durChips [data-horas="14"]');
    return JSON.stringify({ texto: a.textContent, visivel: a.getClientRects().length > 0, campo: document.getElementById('fieldInicio').classList.contains('is-lancado'), chip: c.classList.contains('is-lancada'), cabe: document.documentElement.scrollWidth <= innerWidth }); })()`).then(JSON.parse);
  ok('formulário avisa em vermelho o período já lançado', aviso.texto === 'Já tem escala lançada: Domingo, 10/01, 08:00 → 10/01, 20:00.' && aviso.visivel && aviso.campo && aviso.chip && aviso.cabe, JSON.stringify(aviso));
  await tocar('#btnSubmit', 'Salvar escala em período já ocupado');
  for (let i = 0; i < 40 && !(await avaliar(`document.getElementById('dialogConfirm').open`)); i++) await espera(50);
  await tocar('#dialogOk', 'Continuar apesar da sobreposição');
  for (let i = 0; i < 40 && !(await avaliar(`document.getElementById('dialogLote').open`)); i++) await espera(50);
  ok('calendário abre mesmo com outras escalas no período', await avaliar(`document.getElementById('dialogLote').open && !document.getElementById('dialogResultado').open && document.querySelectorAll('#loteGrade .lote-dia').length > 27`));
  await espera(300);
  const verm = await avaliar(`[...document.querySelectorAll('#loteGrade .is-lancada, #loteGrade .is-continua')].map((b) => b.querySelector('.lote-dia-num').textContent + '=' + b.querySelector('.lote-dia-hora').textContent + (b.scrollWidth > b.clientWidth ? '!' : '')).join(' ')`);
  ok('dias já lançados em vermelho, com a hora', verm === '8=18h 9=08h 10=08h', verm);
  await tocar('#loteGrade [data-data="2027-01-09"]', 'Dia já lançado', { rolarDedo: true });
  const ed = await avaliar(`document.getElementById('loteDiaProblema').textContent + '|' + [...document.querySelectorAll('#loteDiaPainel .is-lancada')].map((c) => c.textContent).join(' ')`);
  ok('editor diz qual escala ocupa e avisa nos atalhos', ed === 'Já lançada: Sáb 09/01 08:00 → Dom 10/01 08:00. Escolha outro horário.|07h 08h 18h 19h 12h 14h 24h', ed);
  ok('dia já lançado não é marcado sozinho', (await ler()).marcados === '', (await ler()).marcados);
  await tocar('#loteGrade [data-data="2027-01-20"]', 'Qua 20/01', { rolarDedo: true });
  ok('dia marcado no calendário', (await ler()).marcados.startsWith('20='), (await ler()).marcados);
  /* v139: "Nova escala" direto no calendário, sem escala de origem. Um dia livre do mês
     seguinte ao de hoje vale em qualquer data em que o teste rode. */
  await avaliar(`(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return 1; })()`);
  await espera(300);
  const antesNova = JSON.parse(await avaliar(`localStorage.getItem('pmgoEscalas')`)).length;
  await tocar('#mobileAdd', 'Nova escala (direto)');
  const abertura = await avaliar(`(() => { const $ = (i) => document.getElementById(i); return JSON.stringify({ lote: $('dialogLote').open, sheet: $('launchPanel').classList.contains('is-open'),
    titulo: $('loteTitulo').textContent, base: $('loteBase').getClientRects().length, cabe: document.querySelector('.lote-topo').scrollWidth <= document.querySelector('.lote-topo').clientWidth + 1,
    linha: $('loteTitulo').getBoundingClientRect().height < 40, marcados: document.querySelectorAll('#loteGrade [aria-pressed="true"]').length }); })()`).then(JSON.parse);
  ok('v139: abre o calendário sem formulário, sem dia marcado', abertura.lote && !abertura.sheet && abertura.titulo === 'Nova escala AC4' && abertura.base === 0 && abertura.cabe && abertura.linha && abertura.marcados === 0, JSON.stringify(abertura));
  await tocar('#loteNext', 'Próximo mês');
  const livre = await avaliar(`[...document.querySelectorAll('#loteGrade .lote-dia:not(.is-lancada):not(.is-continua)')][9].dataset.data`);
  await tocar('#loteGrade [data-data="' + livre + '"]', 'Dia livre', { rolarDedo: true });
  e = await ler();
  ok('v139: dia livre sugere hora e duração da última escala', e.inicio === '08h' && e.dur === '14h' && e.lancar === 'Lançar 1 escala', JSON.stringify(e));
  await tocar('#loteFormulario', 'Formulário com dia marcado');
  await espera(300);
  ok('v139: formulário recebe o dia marcado', await avaliar(`document.getElementById('launchPanel').classList.contains('is-open') && !document.getElementById('dialogLote').open && document.getElementById('escalaInicio').value === '${livre}T08:00' && document.getElementById('escalaDuracao').value === '14'`));
  await tocar('#mobileLaunchClose', 'Fechar formulário');
  await espera(300);
  ok('v139: só olhar o formulário não grava nem cria rascunho', await avaliar(`localStorage.getItem('pmgoRascunhoNovaEscala') === null && JSON.parse(localStorage.getItem('pmgoEscalas')).length === ${antesNova}`));
  await tocar('#mobileAdd', 'Nova escala de novo');
  await tocar('#loteNext', 'Próximo mês de novo');
  await tocar('#loteGrade [data-data="' + livre + '"]', 'Marcar dia livre', { rolarDedo: true });
  await tocar('#loteLancar', 'Lançar 1 escala');
  await espera(400);
  const nova = await avaliar(`JSON.stringify(JSON.parse(localStorage.getItem('pmgoEscalas')).slice(${antesNova}))`).then(JSON.parse);
  ok('v139: grava só o dia marcado, escala individual', nova.length === 1 && nova[0].inicio === livre + 'T08:00' && nova[0].fim === livre + 'T22:00' && nova[0].qtdPm === 1 && nova[0].origem === 'AC4' && !('nova' in nova[0]), JSON.stringify(nova));
  await avaliar(`(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); localStorage.removeItem('pmgoEscalas'); localStorage.removeItem('pmgoRascunhoLote'); return 1; })()`);
  await env('Emulation.setEmulatedMedia', { features: [] });
  console.log(`\n=== Toque real 08–10/01/2027 — ${largura}×${altura}${escuro ? ' escuro' : ''} ===`);
  console.table(passos.map(({ nome, ok: certo, detalhe }) => ({ verificação: nome, ok: certo, medida: detalhe })));
  if (passos.some((p) => !p.ok)) falhou = true;
}


/* AC4-013: toque por coordenadas, recarga real e histórico isolado. Os campos
   nativos recebem valores sintéticos: o picker do dispositivo não é emulado. */
async function rodarRascunho(cdp, sessionId, porta, largura, altura) {
  const env = (m, p = {}) => cdp.enviar(m, p, sessionId);
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const avaliar = async expression => {
    const r = await env('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const passos = [];
  const ok = (nome, cond) => passos.push({ nome, ok: !!cond });
  const navegar = async () => {
    const carregou = cdp.aguardarEvento('Page.loadEventFired');
    await env('Page.navigate', { url: `http://127.0.0.1:${porta}/` });
    await carregou;
    await avaliar(`(async () => { for (let i=0;i<100&&!document.documentElement.classList.contains('app-ready');i++) await new Promise(r=>setTimeout(r,50)); document.querySelectorAll('dialog[open]').forEach(d=>d.close()); return true; })()`);
  };
  const toque = async (sel, rolar = false) => {
    const medir = () => avaliar(`(() => {const el=document.querySelector(${JSON.stringify(sel)}); const r=el.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,ok:r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&(document.elementFromPoint(x,y)===el||el.contains(document.elementFromPoint(x,y)))};})()`);
    await espera(250);
    let m = await medir();
    for (let i=0;rolar&&!m.ok&&i<8;i++) {
      const area=await avaliar(`(() => {const r=document.getElementById('launchPanel').getBoundingClientRect();const b=document.getElementById('btnSubmit').getBoundingClientRect();return {x:r.left+r.width/2,top:r.top+20,bottom:Math.min(r.bottom-100,b.top-10)};})()`);
      const meio=(area.top+area.bottom)/2, delta=Math.min(110,(area.bottom-area.top)/3);
      const de=meio+(m.y>meio?delta:-delta), ate=meio-(m.y>meio?delta:-delta);
      await env('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:area.x,y:de}]});
      for(let k=1;k<=10;k++){await env('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:area.x,y:de+(ate-de)*k/10}]});await espera(20);}
      await env('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await espera(300);
      m=await medir();
    }
    ok(sel + ' tocável ≥44px', m.ok);
    if (m.ok) {
      await env('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:m.x,y:m.y}]});
      await espera(50);
      await env('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
      await espera(350);
    }
  };
  const ler = () => avaliar(`(() => {const $=id=>document.getElementById(id);return {inicio:$('escalaInicio').value,fim:$('escalaFim').value,dur:$('escalaDuracao').value,qtd:$('escalaQtdPm').value,origem:$('escalaOrigem').value,texto:$('escalaTexto').value,descricao:$('escalaDescricao').value,historico:localStorage.getItem('pmgoEscalas'),rascunho:localStorage.getItem('pmgoRascunhoNovaEscala'),titulo:$('mobileLaunchTitle').textContent};})()`);
  await env('Emulation.setDeviceMetricsOverride', {width:largura,height:altura,deviceScaleFactor:2,mobile:true});
  await env('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:5});
  const {identifier} = await env('Page.addScriptToEvaluateOnNewDocument', {source:"localStorage.removeItem('pmgoRascunhoNovaEscala');localStorage.removeItem('pmgoRascunhoEdicao');localStorage.removeItem('pmgoRascunhoLote');localStorage.removeItem('pmgoEscalas');"});
  await navegar();
  await env('Page.removeScriptToEvaluateOnNewDocument', {identifier});
  const antes = (await ler()).historico;
  /* v131: sem escalas, o convite ocupa a tela e o calendário fica oculto; com uma
     escala (em outro mês, para o dia 1º continuar vazio) ele volta a funcionar. */
  ok('v131: sem escalas, convite no lugar da lista e do calendário', await avaliar(`document.getElementById('conviteVazio').offsetHeight>0 && document.getElementById('agendaMensal').offsetHeight===0`));
  await avaliar(`localStorage.setItem('pmgoEscalas', JSON.stringify([{id:'cal1',inicio:'2026-07-10T07:00',fim:'2026-07-10T19:00',descricao:'Escala AC4',origem:'AC4',qtdPm:1,status:'recebida'}])); true`);
  await navegar();
  const comUma = (await ler()).historico;
  const mensal = await avaliar(`(() => {
    const $=id=>document.getElementById(id);
    $('agendaMensal').querySelector('summary').click();
    $('agendaHoje').click();
    const hoje=$('agendaMes').textContent;
    $('agendaProximo').click();
    const outro=$('agendaMes').textContent;
    $('agendaAnterior').click();
    const botoes=$('agendaGrade').querySelectorAll('button');
    botoes[0].click();
    const ok=hoje!==outro && $('agendaMes').textContent===hoje && botoes.length>=28 && botoes.length<=31 &&
      $('agendaDetalhe').textContent.includes('Sem escala') && $('agendaGrade').scrollWidth<=$('agendaGrade').clientWidth+1 &&
      $('agendaGrade').querySelector('button').getBoundingClientRect().height>=44;
    $('agendaMensal').open=false;
    return ok;
  })()`);
  ok('Calendário mensal acessível em mês sem lançamentos e sem alterar histórico', mensal && (await ler()).historico===comUma);
  await avaliar(antes === null ? `localStorage.removeItem('pmgoEscalas'); true` : `localStorage.setItem('pmgoEscalas', ${JSON.stringify(antes)}); true`);
  await navegar();
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  await avaliar(`(() => {const $=id=>document.getElementById(id);$('escalaInicio').value='2027-01-08T18:00';$('escalaInicio').dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await toque('#durChips [data-horas="14"]', true);
  await toque('#toggleAdvanced', true);
  await avaliar(`(() => {const $=id=>document.getElementById(id);for(const [id,valor] of [['escalaDescricao','Unidade sintética'],['escalaOrigem','DETRAN'],['escalaQtdPm','2'],['escalaTexto','sexta 18h']]){$(id).value=valor;$(id).dispatchEvent(new Event('input',{bubbles:true}));}return true;})()`);
  // AC4-015: medir as cores renderizadas, incluindo a borda contra o campo.
  const leitura = await avaliar(`(async () => {
    const $ = id => document.getElementById(id);
    const lum = cor => cor.match(/[0-9.]+/g).slice(0,3).reduce((s,n,i) => {
      const x = Number(n)/255;
      return s + [0.2126,0.7152,0.0722][i]*(x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
    },0);
    const contraste = (a,b) => (Math.max(lum(a),lum(b))+0.05)/(Math.min(lum(a),lum(b))+0.05);
    const raiz = document.documentElement, anterior = raiz.getAttribute('data-theme');
    const resultados = [];
    try {
      for (const tema of ['light','dark']) {
        raiz.setAttribute('data-theme',tema);
        await new Promise(r=>setTimeout(r,350));
        const fundo = getComputedStyle($('launchPanel')).getPropertyValue('--surface').trim();
        const amostra = document.createElement('span');
        amostra.style.color = fundo;
        document.body.append(amostra);
        const base = getComputedStyle(amostra).color;
        amostra.remove();
        const campo = getComputedStyle($('escalaInicioHora'));
        const botao = getComputedStyle($('btnSubmit'));
        const rotulo = getComputedStyle(document.querySelector('.mobile-datetime-part span'));
        resultados.push({tema,rotulo:contraste(rotulo.color,base),fim:contraste(getComputedStyle($('fimResumo')).color,base),
          campo:contraste(campo.color,campo.backgroundColor),borda:contraste(campo.borderTopColor,campo.backgroundColor),
          acao:contraste(botao.color,botao.backgroundColor),erro:contraste(getComputedStyle($('fimErro')).color,base)});
      }
    } finally {
      if(anterior===null) raiz.removeAttribute('data-theme'); else raiz.setAttribute('data-theme',anterior);
    }
    return resultados;
  })()`);
  console.table(leitura);
  for (const r of leitura) ok('Contraste de texto e borda no tema ' + r.tema, Math.min(r.rotulo,r.fim,r.campo,r.acao,r.erro)>=4.5 && r.borda>=3);
  ok('Datas e horas têm nomes distintos e mensagens associadas', await avaliar(`['Inicio','Fim'].every(p=>['Data','Hora'].every(s=>{
    const e=document.getElementById('escala'+p+s);
    return e.getAttribute('aria-label')===s+' de '+(p==='Inicio'?'início':'término') && e.getAttribute('aria-errormessage')===(p==='Inicio'?'inicioErro':'fimErro');
  }))`));
  const original = await ler();
  ok('Rascunho guardado; histórico intacto', !!original.rascunho && original.historico === antes && original.fim === '2027-01-09T08:00');
  const ergonomia = await avaliar(`(() => {
    const botao = document.getElementById('btnSubmit'), seta = document.getElementById('mobileLaunchMinimize');
    const b = botao.getBoundingClientRect(), s = seta.getBoundingClientRect();
    const valor = document.getElementById('btnSubmitResult').getBoundingClientRect();
    return {alvos:s.width>=48 && s.height>=48 && b.height>=56 && b.left-s.right>=8 && b.bottom<=innerHeight+1,
      legivel:parseFloat(getComputedStyle(botao).fontSize)>=16 && botao.scrollWidth<=botao.clientWidth+1 && valor.width>0 && valor.right<=b.right+1 && valor.bottom<=b.bottom+1};
  })()`);
  ok('Rodapé: recolher e adicionar separados e ao alcance', ergonomia.alvos);
  ok('Adicionar em destaque com valor visível', ergonomia.legivel);
  await toque('#mobileLaunchMinimize');
  ok('Recolher mantém histórico e devolve foco', (await ler()).historico === antes && await avaliar("document.activeElement === document.getElementById('mobileAdd')"));
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  let atual = await ler();
  ok('Fechar e reabrir mantém todos os campos', JSON.stringify(atual) === JSON.stringify(original));
  await navegar();
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  atual = await ler();
  ok('Recarga mantém início, término, duração, unidade, quantidade, origem e texto', JSON.stringify(atual) === JSON.stringify(original));
  await toque('#btnDescartarRascunho', true);
  await toque('#dialogCancel');
  ok('Cancelar descarte preserva rascunho', (await ler()).rascunho === original.rascunho);
  await toque('#btnDescartarRascunho', true);
  await toque('#dialogOk');
  atual = await ler();
  ok('Descarte explícito limpa rascunho e mantém histórico', atual.rascunho === null && atual.historico === antes && atual.fim === '' && atual.descricao === '' && atual.qtd === '1');
  await avaliar(`(() => {const i=document.getElementById('escalaInicio');i.value='2027-01-08T18:00';i.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await toque('#durChips [data-horas="14"]', true);
  const id = JSON.parse((await ler()).rascunho).id;
  await toque('#btnSubmit', true);
  await espera(400);
  await espera(200);
  atual = await ler();
  ok('Somente confirmar cria uma escala, com ID do rascunho', JSON.parse(atual.historico).length === 1 && JSON.parse(atual.historico)[0].id === id && atual.rascunho === null);
  await navegar();
  ok('Rascunho lançado não reaparece após recarregar', (await ler()).rascunho === null && JSON.parse((await ler()).historico).length === 1);
  // O intervalo manual pode coincidir exatamente com uma escala existente.
  // Cancelar a edição dessa escala não pode redefinir a referência limpa.
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  await avaliar(`(() => {const $=id=>document.getElementById(id);$('escalaInicio').value='2027-01-08T18:00';$('escalaInicio').dispatchEvent(new Event('change',{bubbles:true}));$('escalaFim').value='2027-01-09T08:00';$('escalaFim').dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  const coincidente = await ler();
  ok('Rascunho manual coincidente tem ID independente', !!coincidente.rascunho && JSON.parse(coincidente.rascunho).id !== id && coincidente.dur === '');
  await toque('#mobileLaunchClose', true);
  await avaliar(`(() => {const e=document.querySelector('[data-acao="editar"][data-id="' + JSON.parse(localStorage.getItem('pmgoEscalas'))[0].id + '"]');if(!e)throw Error('Editar escala não encontrado');e.click();return true;})()`);
  await espera(400);
  ok('Recolher nova escala fica oculto durante edição', await avaliar("document.getElementById('mobileLaunchMinimize').getClientRects().length === 0"));
  ok('Edição existente aberta', (await ler()).titulo === 'Editar escala');
  await avaliar(`(() => {document.getElementById('btnCancelEdit').click();return true;})()`);
  await espera(400);
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  atual = await ler();
  ok('Cancelar edição preserva rascunho coincidente e histórico', atual.rascunho === coincidente.rascunho && atual.historico === coincidente.historico && atual.inicio === coincidente.inicio && atual.fim === coincidente.fim);
  await toque('#mobileLaunchClose', true);
  await navegar();
  ok('Rascunho coincidente sobrevive à recarga', (await ler()).rascunho === coincidente.rascunho);
  // Operações do histórico não podem descartar nem modificar a nova escala.
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  await toque('#toggleAdvanced', true);
  await avaliar(`(() => {const $=id=>document.getElementById(id);for(const [id,valor] of [['escalaDescricao','Rascunho independente'],['escalaOrigem','DETRAN'],['escalaQtdPm','2'],['escalaTexto','sexta 18h']]){$(id).value=valor;$(id).dispatchEvent(new Event('input',{bubbles:true}));}return true;})()`);
  if (await avaliar("document.getElementById('toggleAdvanced').getAttribute('aria-expanded') === 'true'")) await toque('#toggleAdvanced', true);
  const pendente = await ler();
  ok('Detalhes recolhidos com dados preenchidos', JSON.parse(pendente.rascunho).detalhes === false && pendente.descricao === 'Rascunho independente');
  await toque('#mobileLaunchClose', true);
  await avaliar(`document.getElementById('btnClearAll').click(); true`);
  await toque('#dialogOk');
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  atual = await ler();
  ok('Limpar histórico preserva todos os campos e ID do rascunho', JSON.parse(atual.historico).length === 0 && JSON.stringify({...atual,historico:pendente.historico}) === JSON.stringify(pendente));
  await toque('#mobileLaunchClose', true);
  await navegar();
  ok('Rascunho sobrevive à recarga após limpar histórico', (await ler()).rascunho === pendente.rascunho);
  // Restaurar um backup sintético pelo mesmo input utilizado no aplicativo.
  await avaliar(`(() => {const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(pendente.historico)}], 'backup.json',{type:'application/json'}));const i=document.getElementById('restoreInput');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await toque('#dialogOk');
  const aposRestaurar = await ler();
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  atual = await ler();
  ok('Backup restaura a escala original sem alterar o rascunho antes da abertura', aposRestaurar.rascunho === pendente.rascunho && JSON.parse(aposRestaurar.historico)[0]?.id === id);
  ok('Detalhes continuam recolhidos após restaurar e reabrir', await avaliar("document.getElementById('toggleAdvanced').getAttribute('aria-expanded') === 'false'"));
  ok('Restaurar backup preserva todos os campos e ID do rascunho', JSON.parse(atual.historico).length === 1 && JSON.stringify({...atual,historico:pendente.historico}) === JSON.stringify(pendente));
  await toque('#mobileLaunchClose', true);
  await navegar();
  ok('Rascunho sobrevive à recarga após restaurar backup', (await ler()).rascunho === pendente.rascunho);
  await toque('#mobileAdd');
  await toque('#loteFormulario');
  await avaliar(`(() => {const f=document.getElementById('escalaFim');f.value='2027-01-08T17:00';f.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('btnSubmit').click();return true;})()`);
  await espera(500);
  ok('Término inválido sinalizado na data e hora', await avaliar(`['Data','Hora'].every(s=>document.getElementById('escalaFim'+s).getAttribute('aria-invalid')==='true') && document.getElementById('fimErro').getClientRects().length>0`));
  await avaliar(`(() => {const f=document.getElementById('escalaFim');f.value='2027-01-09T08:00';f.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  ok('Correção manual remove o estado de erro', await avaliar(`['Data','Hora'].every(s=>document.getElementById('escalaFim'+s).getAttribute('aria-invalid')!=='true') && !document.getElementById('fimErro').getClientRects().length`));
  console.log(`\n=== AC4-013 rascunho — ${largura}×${altura} ===`);
  console.table(passos);
  if (passos.some(p=>!p.ok)) falhou=true;
}

/* v129: o app fecha no meio da edição ou do calendário e reabre no mesmo ponto.
   Toque real por coordenadas; a "queda" é uma navegação sem fechar nada antes. */
async function rodarInterrupcao(cdp, sessionId, porta, largura, altura) {
  const env = (m, p = {}) => cdp.enviar(m, p, sessionId);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const avaliar = async (expression) => {
    const r = await env('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const passos = [];
  const ok = (nome, cond, detalhe = '') => passos.push({ nome, ok: !!cond, detalhe: cond ? '' : String(detalhe).slice(0, 300) });
  const reabrir = async () => {
    const carregou = cdp.aguardarEvento('Page.loadEventFired');
    await env('Page.navigate', { url: `http://127.0.0.1:${porta}/` });
    await carregou;
    await avaliar(`(async () => { for (let i = 0; i < 100 && !document.documentElement.classList.contains('app-ready'); i++) await new Promise(r => setTimeout(r, 50)); return 1; })()`);
    await espera(700);
  };
  const tocar = async (sel) => {
    const m = await avaliar(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return { ok: false };
      const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, topo = document.elementFromPoint(x, y);
      return { x, y, ok: r.width >= 44 && r.height >= 44 && (topo === el || el.contains(topo)) }; })()`);
    ok(`${sel}: visível, livre e ≥ 44 px`, m.ok, JSON.stringify(m));
    if (!m.ok) return;
    await env('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: m.x, y: m.y }] });
    await espera(50);
    await env('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await espera(400);
  };
  const ler = () => avaliar(`(() => { const $ = (i) => document.getElementById(i); return {
    historico: localStorage.getItem('pmgoEscalas'), lote: localStorage.getItem('pmgoRascunhoLote'), edicao: localStorage.getItem('pmgoRascunhoEdicao'),
    nova: localStorage.getItem('pmgoRascunhoNovaEscala'),
    janela: $('dialogLote').open, dias: [...document.querySelectorAll('#loteGrade .lote-dia[aria-pressed="true"]')].map(b => b.dataset.data.slice(8) + '=' + b.querySelector('.lote-dia-hora').textContent).join(' '),
    titulo: $('loteDiaTitulo').textContent, conferencia: $('loteDiaConferencia').textContent, aviso: $('loteAviso').textContent, lancar: $('loteLancar').textContent,
    sheet: $('launchPanel').classList.contains('is-open'), modo: $('mobileLaunchTitle').textContent, unidade: $('escalaDescricao').value, inicio: $('escalaInicio').value, fim: $('escalaFim').value }; })()`);
  await env('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 2, mobile: true });
  await env('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const base = [{ id: 'interrupcao', inicio: '2027-01-08T18:00', fim: '2027-01-09T08:00', descricao: 'Unidade A', origem: 'AC4', qtdPm: 1, status: 'planejada' }];
  const { identifier } = await env('Page.addScriptToEvaluateOnNewDocument', { source:
    `localStorage.clear(); localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(base))}); localStorage.setItem('pmgoUltimoBackup', String(Date.now()));` });
  await reabrir();
  await env('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  const historico = (await ler()).historico;
  const abrirPelaLista = (acao) => avaliar(`document.querySelector('.escala-cards [data-acao="${acao}"]').click(); true`);

  /* Calendário */
  await abrirPelaLista('lote');
  await espera(400);
  await tocar('#loteGrade [data-data="2027-01-13"]');
  await tocar('#loteDiaPainel [data-inicio="07:00"]');
  await tocar('#loteDiaPainel [data-horas="12"]');
  await tocar('#loteGrade [data-data="2027-01-11"]');
  const antes = await ler();
  ok('Dias marcados guardados sem criar escala', antes.lote && antes.dias === '11=18h 13=07h' && antes.historico === historico, JSON.stringify(antes));
  await reabrir();
  let e = await ler();
  ok('Calendário reabre com os mesmos dias, horários e dia em edição', e.janela && e.dias === antes.dias && e.titulo === antes.titulo && e.conferencia === antes.conferencia && e.aviso.startsWith('Dias recuperados') && e.historico === historico, JSON.stringify(e));
  await reabrir();
  e = await ler();
  ok('Segunda queda também recupera', e.janela && e.dias === antes.dias);
  await tocar('#loteLancar');
  e = await ler();
  const gravadas = JSON.parse(e.historico).map((x) => `${x.inicio}>${x.fim}`).sort().join(' ');
  ok('Lançar grava só os dias conferidos e apaga o rascunho', gravadas === '2027-01-08T18:00>2027-01-09T08:00 2027-01-11T18:00>2027-01-12T08:00 2027-01-13T07:00>2027-01-13T19:00' && e.lote === null, JSON.stringify(e));
  await reabrir();
  e = await ler();
  ok('Depois de lançar, o calendário não reabre', !e.janela && e.lote === null, JSON.stringify(e));

  /* Fechar de propósito descarta */
  await abrirPelaLista('lote');
  await espera(400);
  await tocar('#loteGrade [data-data="2027-01-20"]');
  await tocar('#loteFechar');
  ok('Fechar a janela descarta os dias', (await ler()).lote === null);
  await reabrir();
  ok('Janela fechada não reabre', !(await ler()).janela);

  /* Origem alterada em outro lugar */
  const historicoAtual = (await ler()).historico;
  await avaliar(`localStorage.setItem('pmgoRascunhoLote', ${JSON.stringify(antes.lote.replace('2027-01-08T18:00', '2027-01-08T17:00'))}); true`);
  await reabrir();
  e = await ler();
  ok('Rascunho de escala alterada é ignorado e apagado', !e.janela && e.lote === null && e.historico === historicoAtual, JSON.stringify(e));

  /* Edição */
  const editar = `document.querySelector('.escala-cards [data-acao="editar"][data-id="interrupcao"]').click(); true`;
  await avaliar(editar);
  await espera(500);
  ok('Abrir edição sem mudar nada não guarda rascunho', (await ler()).edicao === null);
  await avaliar(`(() => { const c = document.getElementById('escalaDescricao'); c.value = 'Unidade B'; c.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
  ok('Edição guardada sem alterar a escala', (await ler()).edicao && (await ler()).historico === historicoAtual);
  await reabrir();
  e = await ler();
  ok('Edição reabre com o que foi digitado', e.sheet && e.modo === 'Editar escala' && e.unidade === 'Unidade B' && e.inicio === '2027-01-08T18:00' && e.fim === '2027-01-09T08:00' && e.historico === historicoAtual && e.nova === null, JSON.stringify(e));
  ok('Aviso de recuperação não cobre Fechar nem Salvar', await avaliar(`(() => { const t = document.querySelector('.toast')?.getBoundingClientRect(); return !!t && ['btnSubmit', 'mobileLaunchClose'].every((id) => { const b = document.getElementById(id).getBoundingClientRect(); return t.bottom <= b.top || t.top >= b.bottom; }); })()`));
  await tocar('#btnSubmit');
  await espera(500);
  e = await ler();
  const editada = JSON.parse(e.historico).find((x) => x.id === 'interrupcao');
  ok('Salvar atualiza a mesma escala e apaga o rascunho', editada.descricao === 'Unidade B' && JSON.parse(e.historico).length === JSON.parse(historicoAtual).length && e.edicao === null && e.nova === null, JSON.stringify(e));
  await reabrir();
  ok('Depois de salvar, a edição não reabre', !(await ler()).sheet);
  await avaliar(editar);
  await espera(500);
  await avaliar(`(() => { const c = document.getElementById('escalaDescricao'); c.value = 'Unidade C'; c.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btnCancelEdit').click(); return 1; })()`);
  await espera(400);
  e = await ler();
  ok('Cancelar descarta a edição e mantém a escala', e.edicao === null && JSON.parse(e.historico).find((x) => x.id === 'interrupcao').descricao === 'Unidade B', JSON.stringify(e));

  /* Novidades pendente vem primeiro; o calendário reabre ao fechar */
  await avaliar(`localStorage.setItem('pmgoRascunhoLote', JSON.stringify({ versao: 1, base: { id: 'interrupcao', inicio: '2027-01-08T18:00', fim: '2027-01-09T08:00' }, dias: [['2027-01-25', null]], selecionado: '2027-01-25', mes: 2027 * 12 }));
    localStorage.setItem('pmgoVersion', '1'); localStorage.setItem('pmgoNovidadesVistas', '1'); true`);
  await reabrir();
  ok('Aviso de novidades aparece antes do calendário', await avaliar(`document.getElementById('dialogNovidades').open && !document.getElementById('dialogLote').open`));
  await avaliar(`document.getElementById('novidadesFechar').click(); true`);
  await espera(500);
  e = await ler();
  ok('Fechar novidades abre o calendário recuperado', e.janela && e.dias === '25=18h', JSON.stringify(e));

  await avaliar('localStorage.clear(); true');
  console.log(`\n=== Interrupção na edição e no calendário — ${largura}×${altura} ===`);
  console.table(passos);
  if (passos.some((p) => !p.ok)) falhou = true;
}

try {
  chrome = await lancarChrome(acharChrome(), perfil);
  const cdp = await conectarCDP(chrome.wsUrl);
  const { targetId } = await cdp.enviar('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.enviar('Target.attachToTarget', { targetId, flatten: true });
  await cdp.enviar('Page.enable', {}, sessionId);
  await cdp.enviar('Runtime.enable', {}, sessionId);

  await rodarViewport(cdp, sessionId, porta, 360, 640, ROTEIRO_V131, 'v131: convite, exemplo e cartão (360 px)');
  await rodarViewport(cdp, sessionId, porta, 1280, 900, ROTEIRO_EDICAO_PC, 'v133: término depois de editar (1280 px)');
  await rodarViewport(cdp, sessionId, porta, 393, 852, ROTEIRO_MOBILE, 'Celular 393×852 (padrão Android)');
  await rodarViewport(cdp, sessionId, porta, 320, 568, ROTEIRO_320, 'Celular 320×568 (mínimo)');
  await rodarViewport(cdp, sessionId, porta, 320, 568, roteiroHistorico(['8,8 mil']), 'Histórico 320 px');
  await rodarViewport(cdp, sessionId, porta, 360, 640, roteiroHistorico(['8,8 mil', '12,5 mil']), 'Histórico 360 px');
  await rodarViewport(cdp, sessionId, porta, 375, 667, roteiroHistorico(['12,5 mil', '125,3 mil']), 'Histórico 375 px');
  await rodarViewport(cdp, sessionId, porta, 393, 852, roteiroHistorico(['12,5 mil', '125,3 mil']), 'Histórico 393 px');
  await rodarViewport(cdp, sessionId, porta, 390, 844, roteiroJanelas(true), 'Janelas centralizadas (390 px)');
  await rodarViewport(cdp, sessionId, porta, 1280, 900, roteiroJanelas(false), 'Janelas centralizadas (1280 px)');
  await rodarViewport(cdp, sessionId, porta, 390, 844, ROTEIRO_LOTE, 'Lançar em outros dias — calendário (390 px)');

  /* AC4-009: tamanhos representativos Android, CPU limitada durante o ensaio.
     A redução do viewport visual é controlada, não teclado nativo. */
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    await rodarViewport(cdp, sessionId, porta, 360, 640, ROTEIRO_ANDROID_TECLADO, 'AC4-009 Android 360×640 — teclado simulado, CPU 4×');
    await rodarViewport(cdp, sessionId, porta, 393, 852, ROTEIRO_ANDROID_TECLADO, 'AC4-009 Android 393×852 — teclado simulado, CPU 4×');
    await rodarViewport(cdp, sessionId, porta, 360, 640, ROTEIRO_CAMPO, 'AC4-012 Campo 360×640 — CPU 4×');
    await rodarViewport(cdp, sessionId, porta, 393, 852, ROTEIRO_CAMPO, 'AC4-012 Campo 393×852 — CPU 4×');
    await rodarViewport(cdp, sessionId, porta, 360, 640, ROTEIRO_LOTE_CONSECUTIVO, 'Regressão 08–10/01/2027 — 360×640 CPU 4×');
    await rodarViewport(cdp, sessionId, porta, 393, 852, ROTEIRO_LOTE_CONSECUTIVO, 'Regressão 08–10/01/2027 — 393×852 CPU 4×');
    for (const [l, a] of [[320, 568], [360, 640], [375, 667], [390, 844], [393, 852], [412, 915], [430, 932]]) {
      await rodarToqueReal(cdp, sessionId, porta, l, a);
    }
    await rodarToqueReal(cdp, sessionId, porta, 390, 844, { escuro: true });
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* Samsung: UA apenas para roteamento, motor Chromium e falhas simuladas. */
  await cdp.enviar('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A135M) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  }, sessionId);
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    await rodarViewport(cdp, sessionId, porta, 360, 640, ROTEIRO_SAMSUNG, 'AC4-011 Samsung UA — APIs parciais, CPU 4×');
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* iPhone: força o User-Agent de iOS para validar o fluxo de instalação do Safari. */
  await cdp.enviar('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  }, sessionId);
  await rodarViewport(cdp, sessionId, porta, 390, 844, ROTEIRO_IOS, 'iPhone (instalação PWA)');

  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  await rodarRascunho(cdp, sessionId, porta, 360, 640);
  await rodarRascunho(cdp, sessionId, porta, 393, 852);
  await rodarInterrupcao(cdp, sessionId, porta, 360, 640);
  await rodarInterrupcao(cdp, sessionId, porta, 393, 852);

  console.log(falhou ? '\nVALIDAÇÃO MOBILE FALHOU.' : '\nVALIDAÇÃO MOBILE OK — todos os critérios atendidos.');
  process.exitCode = falhou ? 1 : 0;
  cdp.fechar();
} finally {
  chrome?.proc.kill();
  servidor.close();
  await rm(perfil, { recursive: true, force: true }).catch(() => {});
}
