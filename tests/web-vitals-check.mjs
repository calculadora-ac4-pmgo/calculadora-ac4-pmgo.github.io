/* Core Web Vitals — gate automatizado (auditoria F-01/F-02/F-03).
   Abre a aplicação em Chrome headless e mede na prática, via PerformanceObserver:
   CLS de inicialização (armazenamento vazio e preenchido, mobile e desktop),
   renderização única do init() e a latência da interação de compartilhamento,
   incluindo long tasks. Zero dependências npm (mesma base do mobile-check.mjs). */
import { createServer } from 'node:http';
import { readFile, rm, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
/* Coerência financeira do cenário 2: o total renderizado na página deve bater
   com o que a própria lógica de cálculo produz para as escalas semeadas. */
import { calcularEscala, TABELA_OFICIAL } from '../js/modules/calculo.mjs';
import { fmtMoeda, fmtHoras, fmtMesRef } from '../js/modules/formato.mjs';
import { horasDoMes } from '../js/modules/limite-horas.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

const LIMITE_CLS = 0.10;          // orçamento de CLS por cenário
const LIMITE_INTERACAO_MS = 200;  // até o diálogo aberto + dois frames (CI)
const LIMITE_LONGTASK_MS = 200;   // nenhuma long task acima disso na interação
/* Histórico longo (cenário 7): a mesma interação com 300 escalas não pode
   custar mais que FATOR_HISTORICO × o custo com 5 escalas (cenário 4), medido
   na mesma execução — robusto ao ruído da máquina. Referência da v71: sem a
   lista em partes a razão era 10–18× (2,1–3,7 s); com ela, 1,4–1,9×. */
const FATOR_HISTORICO = 3;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2',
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

/* Instalado ANTES de qualquer script da página (addScriptToEvaluateOnNewDocument):
   acumula layout shifts sem input recente (CLS), long tasks e quantas vezes o
   init() repopulou #listaEscalas (gate do F-01 — deve ser exatamente 1).
   Tipos de entrada ausentes são sinalizados, nunca mascarados: a ausência de
   'layout-shift' reprova o CLS; a de 'longtask' é reportada na tabela. */
const OBSERVADOR_VITALS = `(() => {
  window.__ac4Vitals = { cls: 0, longTasks: [], renderMutacoes: 0, semLayoutShift: false, semLongTask: false };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__ac4Vitals.cls += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch { window.__ac4Vitals.semLayoutShift = true; }
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__ac4Vitals.longTasks.push(entry.duration);
    }).observe({ type: 'longtask', buffered: true });
  } catch { window.__ac4Vitals.semLongTask = true; }
  /* Conta reposições de conteúdo em #listaEscalas a partir do fim da leitura do
     HTML (o parser também insere o empty-state estático — esse não conta). O
     readyState "interactive" chega antes de os módulos rodarem; desde a v102 o
     app.js inicia ali mesmo, antes do DOMContentLoaded. */
  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    const alvo = document.getElementById('listaEscalas');
    if (!alvo) return;
    new MutationObserver((records) => {
      window.__ac4Vitals.renderMutacoes += records.length;
    }).observe(alvo, { childList: true });
  });
})();`;

/* Coleta pós-carregamento: espera fontes + frames + janela de assentamento e
   devolve o estado consolidado da página para as asserções do Node. */
const MEDICAO_CARGA = `(async () => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const doisFrames = () => Promise.race([
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))),
    espera(1500).then(() => 'timeout'),
  ]);
  await document.fonts.ready;
  await doisFrames();
  await espera(300); /* janela para layout shifts tardios entrarem no observer */
  const v = window.__ac4Vitals;
  return JSON.stringify({
    cls: v.cls,
    semLayoutShift: v.semLayoutShift,
    semLongTask: v.semLongTask,
    renderMutacoes: v.renderMutacoes,
    appPending: document.documentElement.classList.contains('app-pending'),
    appReady: document.documentElement.classList.contains('app-ready'),
    cards: document.querySelectorAll('#listaEscalas .escala-card').length,
    linhas: document.querySelectorAll('#listaEscalas tbody tr').length,
    emptyState: !!document.querySelector('#listaEscalas .empty-state'),
    totValor: (document.getElementById('totValor')?.textContent || '').replace(/\\u00a0/g, ' '),
    tabelaVisivel: (() => { const t = document.querySelector('.table-wrap'); return !!t && getComputedStyle(t).display !== 'none'; })(),
    launchPanelFixed: (() => { const p = document.querySelector('.launch-panel'); return !!p && getComputedStyle(p).position === 'fixed'; })(),
    semOverflowX: document.documentElement.scrollWidth <= window.innerWidth + 1,
  });
})()`;

/* Escalas de teste no formato exato persistido pela aplicação. Definidas no
   Node para servirem tanto à semeadura quanto ao total esperado (coerência). */
const ESCALAS_SEMENTE = [
  { id: 1, inicio: '2026-07-06T07:00', fim: '2026-07-06T19:00', descricao: 'Escala AC4', origem: 'AC4', qtdPm: 1 },
  { id: 2, inicio: '2026-07-07T18:00', fim: '2026-07-08T08:00', descricao: 'Escala AC4', origem: 'AC4', qtdPm: 2 },
  { id: 3, inicio: '2026-07-10T08:00', fim: '2026-07-11T08:00', descricao: '1ª CIA',     origem: 'AC4', qtdPm: 1 },
  { id: 4, inicio: '2026-07-12T22:00', fim: '2026-07-13T05:00', descricao: 'Escala AC4', origem: 'AC4', qtdPm: 1 },
  { id: 5, inicio: '2026-07-15T08:00', fim: '2026-07-15T18:00', descricao: 'Escala AC4', origem: 'AC4', qtdPm: 3 },
];

/* Total que a página DEVE exibir, calculado pela mesma lógica de produção. */
const TOTAL_ESPERADO = fmtMoeda(
  ESCALAS_SEMENTE.reduce((s, e) => s + calcularEscala(e, TABELA_OFICIAL).valorCentavos * (e.qtdPm || 1), 0)
).replace(new RegExp(String.fromCharCode(160), 'g'), ' ');

const SEMEAR_ESCALAS = `localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(ESCALAS_SEMENTE))}); 'ok'`;

const LIMPAR_ESCALAS = `localStorage.removeItem('pmgoEscalas'); 'ok'`;

/* Histórico longo (auditoria v67, P2-1): 300 escalas de 24h, uma por dia a partir
   de 01/09/2026 — sem sobrepor a escala lançada nos CTAs (20/08/2026). O cálculo
   minuto a minuto sem cache fazia cada render recalcular tudo várias vezes. */
const pad2 = (n) => String(n).padStart(2, '0');
const dataLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T08:00`;
const ESCALAS_HISTORICO = Array.from({ length: 300 }, (_, i) => ({
  id: `hist-${i}`,
  inicio: dataLocal(new Date(2026, 8, 1 + i)),
  fim: dataLocal(new Date(2026, 8, 2 + i)),
  descricao: 'Escala AC4', origem: 'AC4', qtdPm: 1, status: 'planejada',
}));
const TOTAL_HISTORICO = fmtMoeda(ESCALAS_HISTORICO.reduce((s, e) => s + calcularEscala(e, TABELA_OFICIAL).valorCentavos, 0))
  .replace(new RegExp(String.fromCharCode(160), 'g'), ' ');
const SEMEAR_HISTORICO = `localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(ESCALAS_HISTORICO))}); 'ok'`;

/* Interação de compartilhamento: clique → diálogo aberto + dois frames pintados.
   showModal é síncrono; o custo real (montar o sheet, estilo, paint) aparece nos
   frames e nas long tasks observadas logo após o clique. */
const INTERACAO_SHARE = `(async () => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const doisFrames = () => Promise.race([
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))),
    espera(1500).then(() => 'timeout'),
  ]);
  const v = window.__ac4Vitals;
  const longTasksAntes = v.longTasks.length;
  const btn = document.getElementById('mobileShare') || document.getElementById('btnShare');
  const dlg = document.getElementById('dialogShare');
  if (!btn || !dlg) return JSON.stringify({ erro: 'botão ou diálogo de compartilhar ausente' });
  const t0 = performance.now();
  btn.click();
  const frames = await doisFrames();
  const duracaoMs = performance.now() - t0;
  await espera(150); /* deixa entradas de longtask pendentes serem entregues */
  const aberto = dlg.open === true;
  if (dlg.open) dlg.close();
  return JSON.stringify({
    duracaoMs, aberto, frames,
    longTasks: v.longTasks.slice(longTasksAntes),
    semLongTask: v.semLongTask,
  });
})()`;

/* Regressão orientada pelo RUM do Cloudflare: os seletores abaixo apareceram
   entre as interações com INP acima do ideal em tráfego real. */
const INTERACOES_CTA = `(async () => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const doisFrames = () => Promise.race([
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))),
    espera(1500).then(() => 'timeout'),
  ]);
  const medir = async (acao) => {
    const t0 = performance.now();
    acao();
    const frames = await doisFrames();
    return { ms: performance.now() - t0, frames };
  };

  const abrir = await medir(() => document.getElementById('mobileAdd').click());
  document.getElementById('loteFormulario').click(); await doisFrames();
  document.getElementById('escalaInicio').value = '2026-08-20T08:00';
  const chip = [...document.querySelectorAll('#durChips .dur-chip')].find((el) => el.dataset.horas === '14');
  const duracao = await medir(() => chip.click());
  const antes = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').length;
  const intervalo = { inicio: document.getElementById('escalaInicio').value, fim: document.getElementById('escalaFim').value, duracao: document.getElementById('escalaDuracao').value };
  const enviar = await medir(() => document.getElementById('btnSubmit').click());
  await espera(120);
  const depois = JSON.parse(localStorage.getItem('pmgoEscalas') || '[]').length;
  return JSON.stringify({
    abrir, duracao, enviar,
    adicionou: depois === antes + 1 && intervalo.inicio === '2026-08-20T08:00' && intervalo.fim === '2026-08-20T22:00' && intervalo.duracao === '14',
    diagnosticoEnvio: { antes, depois, ...intervalo },
    toastUnico: document.querySelectorAll('#toastRegion > .toast').length <= 1,
  });
})()`;

const fmtMs = (n) => `${n.toFixed(1)} ms`;
const fmtCls = (n) => n.toFixed(4);

const servidor = await iniciarServidor();
const porta = servidor.address().port;
const url = `http://127.0.0.1:${porta}/`;
const perfil = await mkdtemp(join(tmpdir(), 'ac4-cwv-'));
let chrome;
let falhou = false;

function reportar(titulo, passos) {
  console.log(`\n=== ${titulo} ===`);
  console.table(passos.map(({ nome, ok, detalhe }) => ({ verificação: nome, ok, medida: detalhe })));
  if (passos.some((p) => !p.ok)) falhou = true;
}

try {
  chrome = await lancarChrome(acharChrome(), perfil);
  const cdp = await conectarCDP(chrome.wsUrl);
  const { targetId } = await cdp.enviar('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.enviar('Target.attachToTarget', { targetId, flatten: true });
  await cdp.enviar('Page.enable', {}, sessionId);
  await cdp.enviar('Runtime.enable', {}, sessionId);
  /* Observer instalado uma vez — vale para todas as navegações da sessão. */
  await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVADOR_VITALS }, sessionId);

  const avaliar = async (expression) => {
    const r = await cdp.enviar('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return typeof r.result.value === 'string' && r.result.value.startsWith('{') ? JSON.parse(r.result.value) : r.result.value;
  };

  const navegar = async () => {
    const carregou = cdp.aguardarEvento('Page.loadEventFired');
    await cdp.enviar('Page.navigate', { url }, sessionId);
    await carregou;
  };

  const viewportMobile = async () => {
    await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
    await cdp.enviar('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
  };
  const viewportDesktop = async () => {
    await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await cdp.enviar('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId);
  };

  const checksCarga = (m, extras = []) => [
    { nome: 'Barreira app-pending removida após init', ok: !m.appPending && m.appReady, detalhe: m.appPending ? 'app-pending presente' : 'app-ready' },
    { nome: 'PerformanceObserver de layout-shift disponível', ok: !m.semLayoutShift, detalhe: m.semLayoutShift ? 'tipo layout-shift indisponível' : 'ok' },
    { nome: `CLS de inicialização ≤ ${LIMITE_CLS}`, ok: !m.semLayoutShift && m.cls <= LIMITE_CLS, detalhe: fmtCls(m.cls) },
    { nome: 'init() renderiza #listaEscalas uma única vez (F-01)', ok: m.renderMutacoes === 1, detalhe: `${m.renderMutacoes} mutação(ões)` },
    ...extras,
  ];

  /* Cenário 1 — armazenamento vazio, mobile 390×844 */
  await viewportMobile();
  await navegar();                       /* estabelece a origem para o storage */
  await avaliar(LIMPAR_ESCALAS);
  await navegar();
  const m1 = await avaliar(MEDICAO_CARGA);
  reportar('Cenário 1 — armazenamento vazio (390×844)', checksCarga(m1, [
    { nome: 'Estado vazio presente em #listaEscalas', ok: m1.emptyState && m1.cards === 0, detalhe: '' },
    { nome: 'Sem overflow horizontal', ok: m1.semOverflowX, detalhe: '' },
  ]));

  /* Cenário 2 — armazenamento preenchido (5 escalas), mobile 390×844 */
  await avaliar(SEMEAR_ESCALAS);
  await navegar();
  const m2 = await avaliar(MEDICAO_CARGA);
  reportar('Cenário 2 — armazenamento preenchido (390×844)', checksCarga(m2, [
    { nome: '5 escalas semeadas e renderizadas', ok: m2.cards === 5 && m2.linhas === 5 && !m2.emptyState, detalhe: `${m2.cards} card(s) / ${m2.linhas} linha(s)` },
    { nome: 'Total exibido coerente com a lógica de cálculo', ok: m2.totValor === TOTAL_ESPERADO, detalhe: `${m2.totValor} (esperado ${TOTAL_ESPERADO})` },
  ]));

  /* Cenário 3 — interação de compartilhamento (mesma página carregada) */
  const i3 = await avaliar(INTERACAO_SHARE);
  const longAcima = (i3.longTasks || []).filter((d) => d > LIMITE_LONGTASK_MS);
  const maiorLongTask = (i3.longTasks || []).length ? Math.max(...i3.longTasks) : 0;
  reportar('Cenário 3 — compartilhamento (390×844)', i3.erro
    ? [{ nome: 'Interação de compartilhar', ok: false, detalhe: i3.erro }]
    : [
      { nome: 'Diálogo #dialogShare abre', ok: i3.aberto, detalhe: '' },
      { nome: 'Dois frames pintados após o clique', ok: i3.frames === 'frames', detalhe: i3.frames },
      { nome: `Interação ≤ ${LIMITE_INTERACAO_MS} ms`, ok: i3.aberto && i3.frames === 'frames' && i3.duracaoMs <= LIMITE_INTERACAO_MS, detalhe: fmtMs(i3.duracaoMs) },
      { nome: `Zero long task > ${LIMITE_LONGTASK_MS} ms na interação`, ok: longAcima.length === 0, detalhe: i3.semLongTask ? 'tipo longtask indisponível (não medido)' : `maior: ${fmtMs(maiorLongTask)}` },
    ]);

  /* Cenário 4 — CTAs identificados no Cloudflare RUM */
  const i4 = await avaliar(INTERACOES_CTA);
  const checkInteracao = (nome, medida) => ({
    nome: `${nome} ≤ ${LIMITE_INTERACAO_MS} ms`,
    ok: medida.frames === 'frames' && medida.ms <= LIMITE_INTERACAO_MS,
    detalhe: fmtMs(medida.ms),
  });
  reportar('Cenário 4 — CTAs críticos do Cloudflare RUM (390×844)', [
    checkInteracao('Abrir lançamento mobile', i4.abrir),
    checkInteracao('Selecionar duração rápida', i4.duracao),
    checkInteracao('Adicionar escala', i4.enviar),
    { nome: 'Envio persiste exatamente uma escala', ok: i4.adicionou, detalhe: JSON.stringify(i4.diagnosticoEnvio) },
    { nome: 'Fila mantém no máximo um toast visível', ok: i4.toastUnico, detalhe: '' },
  ]);

  /* Cenário 8 — baseline RUM de 17/12/2026. Dois frames são proxy de
     laboratório, não INP de campo. Gates anteriores permanecem intactos. */
  await avaliar(SEMEAR_ESCALAS);
  await navegar();
  const roteiroRUM = (ano, quantidade) => `(async () => {
    const $ = (id) => document.getElementById(id);
    const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const medir = async (acao) => {
      const t0 = performance.now();
      acao();
      const frames = await Promise.race([
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve('frames')))),
        espera(1500).then(() => 'timeout'),
      ]);
      return { ms: performance.now() - t0, frames };
    };
    const salvas = () => JSON.parse(localStorage.getItem('pmgoEscalas') || '[]');
    const exigir = (condicao, mensagem) => { if (!condicao) throw new Error(mensagem); };
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    const antes = salvas();
    exigir(antes.length === ${quantidade}, 'Baseline: quantidade sintética inesperada');
    const painel = document.querySelector('.planning-panel');
    const toggle = $('planningToggle');
    exigir(painel && toggle, 'Controle do planejamento ausente');
    if (painel.classList.contains('is-expanded')) { toggle.click(); await espera(100); }
    const planejamento = await medir(() => toggle.click());
    const expandiu = painel.classList.contains('is-expanded') && toggle.getAttribute('aria-expanded') === 'true';
    toggle.click();
    await espera(100);
    const acao = document.querySelector('.ec-more-menu [data-acao="lote"][data-id="1"]');
    const menu = acao?.closest('details');
    const resumo = menu?.querySelector('summary');
    exigir(acao && menu && resumo, 'Menu da escala sintética ausente');
    if (menu.open) menu.open = false;
    const abrirMenu = await medir(() => resumo.click());
    const abriuMenu = menu.open;
    const abrirLote = await medir(() => acao.click());
    exigir($('dialogLote')?.open, 'Calendário de lote não abriu');
    for (const data of ['${ano}-07-20', '${ano}-07-21']) {
      const dia = [...document.querySelectorAll('#loteGrade .lote-dia')].find((el) => el.dataset.data === data);
      exigir(dia && dia.getAttribute('aria-disabled') !== 'true', 'Dia livre do lote ausente: ' + data);
      dia.click();
      exigir([...document.querySelectorAll('#loteGrade .lote-dia')].some((el) => el.dataset.data === data && el.getAttribute('aria-pressed') === 'true'), 'Dia não selecionado: ' + data);
    }
    exigir($('loteLancar') && !$('loteLancar').disabled, 'Botão de lançamento indisponível');
    const lancarLote = await medir(() => { $('loteLancar').click(); $('loteLancar').click(); });
    for (let i = 0; i < 40 && salvas().length !== ${quantidade + 2}; i++) await espera(50);
    const depois = salvas();
    const novas = depois.filter((e) => !antes.some((a) => String(a.id) === String(e.id)));
    const resultado = !!$('loteResultado') && !$('loteResultado').classList.contains('hidden');
    const loteOk = depois.length === ${quantidade + 2} && novas.length === 2 &&
      ['${ano}-07-20', '${ano}-07-21'].every((data) => novas.some((e) => e.inicio === data + 'T07:00' && e.fim === data + 'T19:00')) &&
      new Set(depois.map((e) => String(e.id))).size === depois.length;
    $('loteDesfazer')?.click();
    for (let i = 0; i < 40 && salvas().length !== ${quantidade}; i++) await espera(50);
    const desfez = JSON.stringify(salvas()) === JSON.stringify(antes);
    return JSON.stringify({ planejamento, abrirMenu, abrirLote, lancarLote, expandiu, abriuMenu, loteOk, resultado, desfez });
  })()`;
  const i8 = await avaliar(roteiroRUM(2026, 5));
  const diagnostico = (nome, medida) => ({ nome, ok: medida.frames === 'frames' && Number.isFinite(medida.ms), detalhe: fmtMs(medida.ms) + ' (baseline, meta futura ≤ 200 ms)' });
  reportar('Cenário 8 — baseline RUM: menu, lote e planejamento (390×844)', [
    diagnostico('Expandir planejamento', i8.planejamento),
    diagnostico('Abrir menu de ações', i8.abrirMenu),
    diagnostico('Abrir calendário do lote', i8.abrirLote),
    diagnostico('Lançar duas escalas', i8.lancarLote),
    { nome: 'Planejamento expandiu', ok: i8.expandiu, detalhe: '' },
    { nome: 'Menu abriu', ok: i8.abriuMenu, detalhe: '' },
    { nome: 'Lote persistiu duas escalas sem duplicidade', ok: i8.loteOk, detalhe: '' },
    { nome: 'Resultado do lote apresentado', ok: i8.resultado, detalhe: '' },
    { nome: 'Desfazer restaurou o estado anterior', ok: i8.desfez, detalhe: '' },
  ]);

  /* AC4-001: histórico longo e CPU 4×. Medida diagnóstica (não é INP de campo);
     integridade e recuperação continuam bloqueantes. */
  const sementeLongaRUM = [...ESCALAS_HISTORICO, ...ESCALAS_SEMENTE.map((e) => ({
    ...e, inicio: e.inicio.replace('2026-', '2027-'), fim: e.fim.replace('2026-', '2027-'),
  }))];
  await avaliar(`localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(sementeLongaRUM))}); 'ok'`);
  await navegar();
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    const pesado = await avaliar(roteiroRUM(2027, sementeLongaRUM.length));
    reportar('Cenário 9 — AC4-001: 305 escalas, CPU 4× (390×844)', [
      diagnostico('Expandir planejamento', pesado.planejamento),
      diagnostico('Abrir menu de ações', pesado.abrirMenu),
      diagnostico('Abrir calendário do lote', pesado.abrirLote),
      diagnostico('Lançar duas escalas', pesado.lancarLote),
      { nome: 'Planejamento e menu funcionam', ok: pesado.expandiu && pesado.abriuMenu, detalhe: '' },
      { nome: 'Persistência sem duplicidade e resultado', ok: pesado.loteOk && pesado.resultado, detalhe: '' },
      { nome: 'Desfazer restaura todas as escalas', ok: pesado.desfez, detalhe: '' },
    ]);
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* AC4-002: distinguir as quatro ações do seletor RUM genérico. Usa o mesmo
     histórico sintético de 305 escalas e CPU 4×. Nenhuma navegação externa. */
  await avaliar(`localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(sementeLongaRUM))}); 'ok'`);
  await navegar();
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    const acoes = await avaliar(`(async () => {
      const $ = id => document.getElementById(id);
      const espera = ms => new Promise(r => setTimeout(r, ms));
      const salvas = () => JSON.parse(localStorage.getItem('pmgoEscalas') || '[]');
      const exigir = (ok, msg) => { if (!ok) throw new Error(msg); };
      const antes = salvas();
      const acao = (tipo, id) => {
        const btn = [...document.querySelectorAll('.ec-more-menu button')].find(b => b.dataset.acao === tipo && b.dataset.id === String(id));
        exigir(btn, 'Ação não encontrada: ' + tipo);
        const menu = btn.closest('details');
        menu.open = true;
        btn.focus({ preventScroll: true });
        return { btn, menu, resumo: menu.querySelector('summary') };
      };
      const medir = async fn => {
        const inicio = performance.now();
        fn();
        const frames = await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))), espera(1500).then(() => 'timeout')]);
        return { ms: performance.now() - inicio, frames };
      };
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const ag = acao('agenda', 1);
      const agenda = await medir(() => ag.btn.click());
      const agendaOk = $('dialogAgenda').open && !ag.menu.open && $('agendaBody').querySelectorAll('.agenda-prov').length === 4;
      $('dialogAgenda').close();
      await espera(50);
      const focoAgenda = document.activeElement === ag.resumo;
      const lt = acao('lote', 1);
      const lote = await medir(() => lt.btn.click());
      const loteOk = $('dialogLote').open && !lt.menu.open && $('loteGrade').querySelectorAll('.lote-dia').length === 31;
      $('dialogLote').close();
      await espera(50);
      const focoLote = document.activeElement === lt.resumo;
      const dp = acao('duplicar', 1);
      const duplicar = await medir(() => dp.btn.click());
      const depois = salvas();
      const nova = depois.find(e => !antes.some(a => String(a.id) === String(e.id)));
      const duplicarOk = depois.length === antes.length + 1 && nova?.inicio === '2027-07-07T07:00' && nova?.fim === '2027-07-07T19:00';
      exigir(duplicarOk, 'Duplicação não preservou o intervalo');
      // A fila de avisos não pode fazer o teste clicar no Desfazer errado.
      for (let i = 0; i < 60 && $('toastRegion').querySelector('.toast'); i++) await espera(100);
      const rm = acao('remover', nova.id);
      const remover = await medir(() => rm.btn.click());
      const removerOk = JSON.stringify(salvas()) === JSON.stringify(antes);
      let undo;
      for (let i = 0; i < 100 && !undo; i++) {
        undo = [...$('toastRegion').querySelectorAll('.toast-action')].find(b => b.textContent === 'Desfazer' && b.closest('.toast').textContent.includes('Escala removida.'));
        if (!undo) await espera(100);
      }
      exigir(undo, 'Desfazer da exclusão indisponível');
      undo.click();
      const desfazerOk = JSON.stringify(salvas()) === JSON.stringify(depois);
      // Falha de gravação: a mutação deve voltar ao estado anterior.
      const armazenar = Storage.prototype.setItem;
      let falhaSimulada = 0;
      try {
        Storage.prototype.setItem = function(k, valor) {
          if (k === 'pmgoEscalas') { falhaSimulada++; throw new Error('storage sintético indisponível'); }
          return armazenar.call(this, k, valor);
        };
        acao('remover', nova.id).btn.click();
        acao('duplicar', 1).btn.click();
      } finally { Storage.prototype.setItem = armazenar; }
      const rollback = falhaSimulada === 2 && JSON.stringify(salvas()) === JSON.stringify(depois) &&
        !![...document.querySelectorAll('.ec-more-menu button')].find(b => b.dataset.id === String(nova.id));
      return JSON.stringify({ agenda, lote, duplicar, remover, agendaOk, loteOk, focoAgenda, focoLote, duplicarOk, removerOk, desfazerOk, rollback });
    })()`);
    reportar('Cenário 10 — AC4-002: quatro ações do menu (305 escalas, CPU 4×)', [
      diagnostico('Adicionar à agenda', acoes.agenda),
      diagnostico('Lançar em outros dias', acoes.lote),
      diagnostico('Duplicar para amanhã', acoes.duplicar),
      diagnostico('Excluir escala', acoes.remover),
      { nome: 'Agenda e calendário corretos, menu fechado', ok: acoes.agendaOk && acoes.loteOk, detalhe: '' },
      { nome: 'Foco retorna ao menu após fechar os diálogos', ok: acoes.focoAgenda && acoes.focoLote, detalhe: '' },
      { nome: 'Duplicação, exclusão e desfazer íntegros', ok: acoes.duplicarOk && acoes.removerOk && acoes.desfazerOk, detalhe: '' },
      { nome: 'Falha de gravação preserva lista e storage', ok: acoes.rollback, detalhe: '' },
    ]);
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* AC4-003: mede o CTA real (span mobile-add-label), inclusive preparo dos
     controles antes do primeiro frame. Regressão de foco e toque rápido. */
  await avaliar(`localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(sementeLongaRUM))}); 'ok'`);
  await navegar();
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    const nova = await avaliar(`(async () => {
      const $ = id => document.getElementById(id);
      const espera = ms => new Promise(r => setTimeout(r, ms));
      const doisFrames = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))), espera(1500).then(() => 'timeout')]);
      const salvas = () => localStorage.getItem('pmgoEscalas');
      const antes = salvas();
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      await doisFrames();
      const painel = $('launchPanel');
      const abrir = $('mobileAdd').querySelector('.mobile-add-label');
      const fechar = $('mobileLaunchClose');
      const inicio = $('escalaInicio'), fim = $('escalaFim');
      const data = $('escalaInicioData'), hora = $('escalaInicioHora');
      const dur = $('escalaDuracao');
      dur.value = '14';
      const agora = new Date();
      const pad = n => String(n).padStart(2, '0');
      const hoje = agora.getFullYear() + '-' + pad(agora.getMonth() + 1) + '-' + pad(agora.getDate());
      const t0 = performance.now();
      abrir.click();
      const calendario = $('dialogLote').open && !painel.classList.contains('is-open');
      const frames = await doisFrames();
      const abrirMs = performance.now() - t0;
      const formulario = $('loteFormulario');
      formulario.click();
      const preparado = calendario && painel.classList.contains('is-open') &&
        inicio.value === hoje + 'T08:00' && fim.value === hoje + 'T22:00' &&
        data.value === hoje && hora.value === '08:00' &&
        $('escalaFimData').value === hoje && $('escalaFimHora').value === '22:00' &&
        !$('launchResumo').classList.contains('is-empty') && $('btnSubmitResult').textContent.trim().length > 0;
      await doisFrames();
      // O horário alterado logo após abrir não pode ser reescrito depois.
      hora.focus({ preventScroll: true });
      hora.value = '09:15';
      hora.dispatchEvent(new Event('input', { bubbles: true }));
      await espera(350);
      const preservou = inicio.value === hoje + 'T09:15' && fim.value === hoje + 'T23:15' &&
        hora.value === '09:15' && document.activeElement === hora;
      const inerte = document.querySelector('.metrics').inert === true;
      fechar.click();
      await doisFrames();
      await espera(350);
      const fechou = !painel.classList.contains('is-open') && !document.querySelector('.metrics').inert &&
        $('mobileAdd').getAttribute('aria-expanded') === 'false' && document.activeElement === $('mobileAdd');
      // Reabre, fecha e abre de novo sem esperar a animação anterior.
      const novaEscala = () => { abrir.click(); formulario.click(); };
      novaEscala(); fechar.click(); novaEscala(); abrir.click();
      hora.focus({ preventScroll: true });
      hora.value = '10:00';
      hora.dispatchEvent(new Event('change', { bubbles: true }));
      await espera(350);
      const intervalo = new Date(fim.value) - new Date(inicio.value);
      const reabriu = painel.classList.contains('is-open') && inicio.value === hoje + 'T10:00' &&
        intervalo === 14 * 3600000 && document.activeElement === hora && document.querySelector('.metrics').inert;
      fechar.click();
      await doisFrames();
      await espera(350);
      const integridade = salvas() === antes && !painel.classList.contains('is-open') &&
        !document.querySelector('.metrics').inert && document.activeElement === $('mobileAdd');
      return JSON.stringify({ abrir: { ms: abrirMs, frames }, preparado, preservou, inerte, fechou, reabriu, integridade });
    })()`);
    reportar('Cenário 11 — AC4-003: Nova escala (305 escalas, CPU 4×)', [
      diagnostico('Abrir Nova escala e preparar campos', nova.abrir),
      { nome: 'Primeiro frame com início, término e resumo coerentes', ok: nova.preparado, detalhe: '' },
      { nome: 'Horário e foco do usuário preservados', ok: nova.preservou, detalhe: '' },
      { nome: 'Fundo inerte ao abrir e foco restaurado ao fechar', ok: nova.inerte && nova.fechou, detalhe: '' },
      { nome: 'Abrir/fechar rápido sem sobrescrever horário', ok: nova.reabriu, detalhe: '' },
      { nome: 'Nenhuma escala gravada ao abrir e fechar', ok: nova.integridade, detalhe: '' },
    ]);
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* AC4-004: comparar o painel com totais calculados independentemente,
     alternar mês/situação, expandir e recolher; sem alterar o storage. */
  const sementePlan = sementeLongaRUM.map(e => ({ ...e, status: String(e.id) === '1' ? 'recebida' : 'planejada' }));
  const esperadoPlan = ['2027-07', '2027-06'].map(mes => {
    const lista = sementePlan.filter(e => e.inicio.slice(0, 7) === mes);
    const rs = lista.map(e => calcularEscala(e, TABELA_OFICIAL));
    const valor = rs.reduce((s, r, i) => s + r.valorCentavos * lista[i].qtdPm, 0);
    const mins = rs.reduce((s, r) => s + r.mins, 0);
    return { mes, titulo: fmtMesRef(mes), valor: fmtMoeda(valor), horas: fmtHoras(mins) + ' · ' + lista.length + ' escalas',
      limite: horasDoMes(lista, mes, e => calcularEscala(e, TABELA_OFICIAL)) + 'h de 192h',
      recebidas: lista.filter(e => e.status === 'recebida').length, qtd: lista.length };
  });
  await avaliar(`localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(sementePlan))}); 'ok'`);
  await navegar();
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    const plan = await avaliar(`(async () => {
      const $ = id => document.getElementById(id);
      const espera = ms => new Promise(r => setTimeout(r, ms));
      const esperado = ${JSON.stringify(esperadoPlan)};
      const antes = localStorage.getItem('pmgoEscalas');
      const painel = $('planningPanel'), toggle = $('planningToggle');
      const medir = async fn => {
        const t0 = performance.now(); fn();
        const frames = await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))), espera(1500).then(() => 'timeout')]);
        return { ms: performance.now() - t0, frames };
      };
      const filtro = (id, valor) => { const el = $(id); el.value = valor; el.dispatchEvent(new Event('change', { bubbles: true })); };
      const normal = s => String(s).replace(/\\s/g, ' ');
      const confere = e => $('planningMonth').textContent === e.titulo &&
        normal($('planningValue').textContent) === normal(e.valor) &&
        $('planningHours').textContent === e.horas && $('planningLimiteValor').textContent === e.limite &&
        Number($('planningStatusGrid').querySelector('[data-status-filter="recebida"] strong').textContent) === e.recebidas &&
        [...$('planningStatusGrid').querySelectorAll('strong')].reduce((s, n) => s + Number(n.textContent), 0) === e.qtd &&
        $('planningHistoryBars').querySelectorAll('.planning-history-col').length === 6 &&
        $('planningHistoryBars').querySelector('.is-current .sr-only').textContent.startsWith(e.titulo + ':');
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const julho = await medir(() => filtro('filtroMes', esperado[0].mes));
      const julhoOk = confere(esperado[0]);
      if (painel.classList.contains('is-expanded')) toggle.click();
      const expandir = await medir(() => toggle.click());
      const aberto = toggle.getAttribute('aria-expanded') === 'true' && getComputedStyle($('planningDetails')).display !== 'none';
      const junho = await medir(() => filtro('filtroMes', esperado[1].mes));
      const junhoOk = confere(esperado[1]);
      filtro('filtroMes', esperado[0].mes);
      $('planningStatusGrid').querySelector('[data-status-filter="recebida"]').click();
      const statusOk = $('filtroStatus').value === 'recebida' && document.querySelectorAll('#listaEscalas .escala-card').length === 1 && confere(esperado[0]);
      const recolher = await medir(() => toggle.click());
      const fechado = toggle.getAttribute('aria-expanded') === 'false' && getComputedStyle($('planningDetails')).display === 'none';
      return JSON.stringify({ julho, junho, expandir, recolher, julhoOk, junhoOk, statusOk, aberto, fechado, integridade: localStorage.getItem('pmgoEscalas') === antes });
    })()`);
    reportar('Cenário 12 — AC4-004: Planejamento (305 escalas, CPU 4×)', [
      diagnostico('Selecionar julho (painel e lista)', plan.julho),
      diagnostico('Selecionar junho (painel e lista)', plan.junho),
      diagnostico('Expandir detalhes', plan.expandir),
      diagnostico('Recolher detalhes', plan.recolher),
      { nome: 'Totais, limite, contagens e histórico coerentes nos dois meses', ok: plan.julhoOk && plan.junhoOk, detalhe: '' },
      { nome: 'Filtro de situação preserva visão mensal integral', ok: plan.statusOk, detalhe: '' },
      { nome: 'Expansão e recolhimento acessíveis', ok: plan.aberto && plan.fechado, detalhe: '' },
      { nome: 'Nenhuma alteração no histórico salvo', ok: plan.integridade, detalhe: '' },
    ]);
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* AC4-005: filtros combinados e paginação em histórico longo.
     Resultados independentes do render; mede interação sem alegar INP de campo. */
  const sementeGlobal = sementePlan.map(e => String(e.id) === '3'
    ? { ...e, descricao: 'Seção Tática', status: 'conferida' }
    : e);
  const resumoGlobal = lista => ({
    qtd: lista.length,
    valor: fmtMoeda(lista.reduce((s, e) => s + calcularEscala(e, TABELA_OFICIAL).valorCentavos * (e.qtdPm || 1), 0)),
    horas: fmtHoras(lista.reduce((s, e) => s + calcularEscala(e, TABELA_OFICIAL).mins, 0)),
  });
  const esperadoGlobal = {
    todos: resumoGlobal(sementeGlobal),
    julho: resumoGlobal(sementeGlobal.filter(e => e.inicio.startsWith('2027-07'))),
    busca: resumoGlobal(sementeGlobal.filter(e => String(e.id) === '3')),
  };
  await avaliar(`localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(sementeGlobal))}); 'ok'`);
  await navegar();
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    const global = await avaliar(`(async () => {
      const $ = id => document.getElementById(id);
      const esperado = ${JSON.stringify(esperadoGlobal)};
      const antes = localStorage.getItem('pmgoEscalas');
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const normal = s => String(s).replace(/\\s/g, ' ');
      const cards = () => $('listaEscalas').querySelectorAll('.escala-card').length;
      const confere = e => normal($('totValor').textContent) === normal(e.valor) &&
        $('totHoras').textContent === e.horas && $('totQtd').textContent.startsWith(e.qtd + ' escala');
      const medir = async fn => {
        const t0 = performance.now(); fn();
        const frames = await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r('frames')))), new Promise(r => setTimeout(() => r('timeout'), 1500))]);
        return { ms: performance.now() - t0, frames };
      };
      const filtrar = (id, valor, evento = 'change') => { const el = $(id); el.value = valor; el.dispatchEvent(new Event(evento, { bubbles: true })); };
      const opt = $('filtroMes').options[1];
      const todosOk = confere(esperado.todos) && cards() === 30;
      const pagina = await medir(() => $('listaEscalas').querySelector('[data-acao="anteriores"]').click());
      const paginaOk = cards() === 60 && confere(esperado.todos);
      const julho = await medir(() => filtrar('filtroMes', '2027-07'));
      const julhoOk = cards() === 5 && confere(esperado.julho);
      filtrar('filtroOrigem', 'AC4');
      filtrar('filtroStatus', 'a-receber');
      const busca = await medir(() => filtrar('filtroBusca', 'secao tatica', 'input'));
      const buscaOk = cards() === 1 && confere(esperado.busca) &&
        $('listaEscalas').querySelector('[data-status-id="3"]')?.value === 'conferida';
      filtrar('filtroBusca', 'sem resultado 999', 'input');
      const vazioOk = cards() === 0 && $('totHoras').textContent === '0h' && !!$('listaEscalas').querySelector('.empty-state');
      filtrar('filtroBusca', '', 'input'); filtrar('filtroStatus', ''); filtrar('filtroOrigem', '');
      const limpar = await medir(() => filtrar('filtroMes', ''));
      const limparOk = cards() === 30 && confere(esperado.todos);
      return JSON.stringify({ pagina, julho, busca, limpar, todosOk, paginaOk, julhoOk, buscaOk, vazioOk, limparOk,
        mesmasOpcoes: $('filtroMes').options[1] === opt, integridade: antes === localStorage.getItem('pmgoEscalas') });
    })()`);
    reportar('Cenário 13 — AC4-005: render global (305 escalas, CPU 4×)', [
      diagnostico('Mostrar mais 30 escalas', global.pagina),
      diagnostico('Filtrar por mês', global.julho),
      diagnostico('Busca com filtros combinados', global.busca),
      diagnostico('Limpar filtro de mês', global.limpar),
      { nome: 'Totais completos e paginação 30/60 sem alterar totais', ok: global.todosOk && global.paginaOk, detalhe: '' },
      { nome: 'Mês, origem, situação e busca sem acentos combinados', ok: global.julhoOk && global.buscaOk, detalhe: '' },
      { nome: 'Vazio e retorno aos totais completos com paginação reiniciada', ok: global.vazioOk && global.limparOk, detalhe: '' },
      { nome: 'Opções de mês preservadas e histórico salvo intacto', ok: global.mesmasOpcoes && global.integridade, detalhe: '' },
    ]);
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  }

  /* Cenário 5 — desktop 1280×900 (armazenamento segue preenchido) */
  await viewportDesktop();
  await avaliar(SEMEAR_ESCALAS);
  await navegar();
  const m4 = await avaliar(MEDICAO_CARGA);
  reportar('Cenário 5 — desktop (1280×900)', checksCarga(m4, [
    { nome: 'Tabela de escalas visível no desktop', ok: m4.tabelaVisivel && m4.linhas === 5, detalhe: `${m4.linhas} linha(s)` },
    { nome: 'launch-panel não é fixed no desktop', ok: !m4.launchPanelFixed, detalhe: m4.launchPanelFixed ? 'position: fixed' : 'ok' },
    { nome: 'Sem overflow horizontal', ok: m4.semOverflowX, detalhe: '' },
  ]));

  /* Cenário 7 — histórico longo: 300 escalas de 24h, mobile 390×844.
     Mede a carga e os mesmos CTAs do cenário 4 com o armazenamento cheio. */
  await viewportMobile();
  // O cenário 11 deixa intencionalmente um rascunho de 14h ao fechar.
  // O cenário 7 mede um novo lançamento, não a recuperação desse rascunho.
  await avaliar(`${SEMEAR_HISTORICO}; localStorage.removeItem('pmgoRascunhoNovaEscala'); 'ok'`);
  await navegar();
  const m7 = await avaliar(MEDICAO_CARGA);
  const t0Carga = await avaliar(`performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd || 0`);
  /* CTAs no estado padrão (30 escalas visíveis de 300). */
  const i7 = await avaliar(INTERACOES_CTA);
  await new Promise((r) => setTimeout(r, 300));
  /* "Mostrar anteriores" amplia a lista em mais uma parte (30 → 60; a escala
     lançada acima é a mais antiga, então a lista tem 301 no total). */
  const a7 = await avaliar(`(async () => {
    const btn = document.querySelector('#listaEscalas [data-acao="anteriores"]');
    if (!btn) return JSON.stringify({ existe: false });
    const t0 = performance.now();
    btn.click();
    const frames = await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r('frames'))));
    return JSON.stringify({ existe: true, ms: performance.now() - t0, frames,
      linhas: document.querySelectorAll('#listaEscalas tbody tr').length });
  })()`);
  const checkHistorico = (nome, medida, referencia) => {
    const limite = Math.max(LIMITE_INTERACAO_MS, FATOR_HISTORICO * referencia.ms);
    return {
      nome: `${nome} ≤ ${FATOR_HISTORICO}× o de 5 escalas`,
      ok: medida.frames === 'frames' && medida.ms <= limite,
      detalhe: `${fmtMs(medida.ms)} (5 escalas: ${fmtMs(referencia.ms)})`,
    };
  };
  reportar('Cenário 7 — histórico longo: 300 escalas (390×844)', [
    { nome: 'Barreira app-pending removida após init', ok: !m7.appPending && m7.appReady, detalhe: m7.appPending ? 'app-pending presente' : 'app-ready' },
    { nome: 'Lista mostra só as 30 mais recentes', ok: m7.linhas === 30, detalhe: `${m7.linhas} linha(s)` },
    { nome: 'Total soma as 300 escalas', ok: m7.totValor === TOTAL_HISTORICO, detalhe: `${m7.totValor} (esperado ${TOTAL_HISTORICO})` },
    { nome: 'DOMContentLoaded com 300 escalas', ok: true, detalhe: fmtMs(t0Carga) },
    { nome: '"Mostrar anteriores" amplia para 60', ok: a7.existe && a7.linhas === 60, detalhe: `${a7.linhas ?? 0} linha(s)` },
    a7.existe ? checkHistorico('"Mostrar anteriores"', a7, i4.enviar) : { nome: '"Mostrar anteriores"', ok: false, detalhe: 'botão ausente' },
    checkHistorico('Abrir lançamento mobile', i7.abrir, i4.abrir),
    checkHistorico('Selecionar duração rápida', i7.duracao, i4.duracao),
    checkHistorico('Adicionar escala', i7.enviar, i4.enviar),
    { nome: 'Envio persiste exatamente uma escala', ok: i7.adicionou, detalhe: JSON.stringify(i7.diagnosticoEnvio) },
  ]);

  /* AC4-006: primeira carga sem cache HTTP, rede lenta e CPU 4×. Dados já
     normalizados; mede LCP e tempo app-ready separadamente, sem prometer RUM. */
  await avaliar(SEMEAR_HISTORICO);
  await navegar(); // normaliza antes da medição de abertura seguinte
  const armazenamentoCarga = await avaliar(`localStorage.getItem('pmgoEscalas')`);
  const { identifier: idCarga } = await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__cargaAC4 = { lcp: 0, pronto: 0, gravacoes: 0 };
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__cargaAC4.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k, v) {
        if (this === localStorage && ['pmgoEscalas', 'pmgoSchemaVersion'].includes(k)) window.__cargaAC4.gravacoes++;
        return set.call(this, k, v);
      };
      const observar = () => {
        const raiz = document.documentElement;
        if (!raiz) return;
        const marcar = () => { if (!window.__cargaAC4.pronto && raiz.classList.contains('app-ready')) window.__cargaAC4.pronto = performance.now(); };
        new MutationObserver(marcar).observe(raiz, { attributes: true, attributeFilter: ['class'] });
        marcar();
      };
      document.addEventListener('readystatechange', observar, { once: true });
    })()`,
  }, sessionId);
  await cdp.enviar('Network.enable', {}, sessionId);
  await cdp.enviar('Network.setCacheDisabled', { cacheDisabled: true }, sessionId);
  // Beacon externo fora do caminho crítico: simulação determinística local.
  await cdp.enviar('Network.setBlockedURLs', { urls: ['*static.cloudflareinsights.com*'] }, sessionId);
  await cdp.enviar('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 }, sessionId);
  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  try {
    await navegar();
    const carga = await avaliar(MEDICAO_CARGA);
    const tempos = await avaliar(`JSON.stringify(window.__cargaAC4)`);
    const intacto = await avaliar(`localStorage.getItem('pmgoEscalas') === ${JSON.stringify(armazenamentoCarga)}`);
    reportar('Cenário 14 — AC4-006: abertura fria, 300 escalas, rede 1,6 Mbps / 150 ms, CPU 4×', checksCarga(carga, [
      { nome: 'Histórico e total íntegros', ok: carga.cards === 30 && carga.totValor === TOTAL_HISTORICO && intacto === true, detalhe: carga.totValor },
      { nome: 'Sem regravar histórico/schema já normalizados', ok: tempos.gravacoes === 0, detalhe: String(tempos.gravacoes) },
      { nome: 'App-ready observado (diagnóstico)', ok: Number.isFinite(tempos.pronto) && tempos.pronto > 0, detalhe: fmtMs(tempos.pronto) },
      { nome: 'LCP observado (diagnóstico)', ok: Number.isFinite(tempos.lcp) && tempos.lcp > 0, detalhe: fmtMs(tempos.lcp) },
    ]));
  } finally {
    await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
    await cdp.enviar('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId);
    await cdp.enviar('Network.setBlockedURLs', { urls: [] }, sessionId);
    await cdp.enviar('Network.setCacheDisabled', { cacheDisabled: false }, sessionId);
    await cdp.enviar('Page.removeScriptToEvaluateOnNewDocument', { identifier: idCarga }, sessionId);
  }

  /* Cenário 6 — resiliência: erro proposital no init() não pode deixar a tela
     presa em app-pending. A sabotagem remove #escalaInicio antes do init rodar
     (no readyState "interactive", antes de os módulos rodarem), forçando o
     TypeError; o try/finally da inicialização deve revelar a aplicação mesmo assim. */
  await avaliar(LIMPAR_ESCALAS);
  const { identifier: idSabotagem } = await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') document.getElementById('escalaInicio')?.remove(); });`,
  }, sessionId);
  await navegar();
  const m5 = await avaliar(`(async () => {
    await new Promise((r) => setTimeout(r, 200));
    return JSON.stringify({
      sabotado: !document.getElementById('escalaInicio'),
      appPending: document.documentElement.classList.contains('app-pending'),
      appReady: document.documentElement.classList.contains('app-ready'),
    });
  })()`);
  await cdp.enviar('Page.removeScriptToEvaluateOnNewDocument', { identifier: idSabotagem }, sessionId);
  reportar('Cenário 6 — resiliência (erro no init)', [
    { nome: 'Sabotagem aplicada (init falhou de propósito)', ok: m5.sabotado, detalhe: m5.sabotado ? '#escalaInicio removido' : 'sabotagem não surtiu efeito' },
    { nome: 'app-pending não permanece após erro no init', ok: !m5.appPending && m5.appReady, detalhe: m5.appPending ? 'tela presa em app-pending' : 'app-ready' },
  ]);

  await navegar(); /* recarrega sem sabotagem para deixar o storage limpo */
  await avaliar(LIMPAR_ESCALAS);
  console.log(falhou ? '\nCORE WEB VITALS: FALHOU.' : '\nCORE WEB VITALS OK — todos os orçamentos atendidos.');
  process.exitCode = falhou ? 1 : 0;
  cdp.fechar();
} finally {
  chrome?.proc.kill();
  servidor.close();
  await rm(perfil, { recursive: true, force: true }).catch(() => {});
}
