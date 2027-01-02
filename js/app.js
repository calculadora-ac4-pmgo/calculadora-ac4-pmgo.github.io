/* ==========================================================================
   Calculadora AC4 — v140
   Módulo principal: estado, ligação dos módulos de interface (js/modules/ui/),
   render() e init(). Regras de negócio, formatação e agenda vivem em js/modules/.
   ========================================================================== */
import { prepararBusca } from './modules/busca.mjs?v=140';
import { fmtMoeda, fmtHoras, parseDateTimeLocal, toInputMonth, fmtMesRef, calcularTerminoPorDuracao } from './modules/formato.mjs?v=140';
import {
  TABELA_OFICIAL, labelOrigem,
  calcularEscala as calcularEscalaBase, tabelaEscalaValida,
} from './modules/calculo.mjs?v=140';
import {
  montarICS as montarICSBase,
  gerarLinkGoogleAgenda as gerarLinkGoogleAgendaBase,
  gerarLinkOutlookAgenda as gerarLinkOutlookAgendaBase,
} from './modules/agenda.mjs?v=140';
import { desserializarEscalas } from './modules/persistencia.mjs?v=140';
import { statusEscala } from './modules/templates.mjs?v=140';
import { criarPWA } from './modules/pwa.mjs?v=140';
import { criarAvisos } from './modules/ui/avisos.mjs?v=140';
import { criarObservabilidade } from './modules/ui/observabilidade.mjs?v=140';
import { criarAparencia } from './modules/ui/aparencia.mjs?v=140';
import { criarDados } from './modules/ui/dados.mjs?v=140';
import { criarExportacoes } from './modules/ui/exportacoes.mjs?v=140';
import { criarCompartilhar } from './modules/ui/compartilhar.mjs?v=140';
import { criarPlanejamento } from './modules/ui/planejamento.mjs?v=140';
import { criarDinheiro, PARTES_DINHEIRO } from './modules/ui/dinheiro.mjs?v=140';
import { criarProximaEscala } from './modules/ui/proxima-escala.mjs?v=140';
import { criarExplicarValor } from './modules/ui/explicar-valor.mjs?v=140';
import { criarRepetirSemana } from './modules/ui/repetir-semana.mjs?v=140';
import { criarTextoEscala } from './modules/ui/texto-escala.mjs?v=140';
import { criarPainelLancamento } from './modules/ui/painel-lancamento.mjs?v=140';
import { criarRascunho } from './modules/ui/rascunho.mjs?v=140';
import { criarFormulario, inicioPadrao, proximoSabado18 } from './modules/ui/formulario.mjs?v=140';
import { criarListaEscalas } from './modules/ui/lista-escalas.mjs?v=140';
import { criarModelos } from './modules/ui/modelos.mjs?v=140';
import { criarCalendario } from './modules/ui/calendario.mjs?v=140';
import { criarAgendaDias } from './modules/ui/agenda-dias.mjs?v=140';

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const on = (id, evt, fn) => { const el = $(id); if (el) el.addEventListener(evt, fn); };

  /* Versão da aplicação (sincronizada pelo tools/bump-version.mjs). Serve para
     carimbar o log de erros e detectar clientes presos em cache antigo:
     se __ac4Version no console divergir do rodapé/CHANGELOG, o SW não atualizou. */
  const APP_VERSION = '140';

  const STORAGE = {
    escalas:   'pmgoEscalas',
    theme:     'pmgoTheme',
    pwaBanner: 'pmgoPwaBanner',
    pwaVisitas: 'pmgoPwaVisitas',
    modelos:   'pmgoModelos',
    metas:     'pmgoMetasMensais',
    erros:     'pmgoErros',
    versao:    'pmgoVersion',
    novidades: 'pmgoNovidadesVistas',
    schema:    'pmgoSchemaVersion',
    ultimoBackup:   'pmgoUltimoBackup',
    lembreteBackup: 'pmgoLembreteBackup',
    jaPassouDispensadas: 'pmgoJaPassouDispensadas',
    repetirSemanaDispensada: 'pmgoRepetirSemanaDispensada',
  };

  /* ------------------------------------------------------------ estado */
  let escalas = [];
  let editandoId = null;
  let ultimaExcluida = null;
  let filtroMes = '';
  let filtroOrigem = '';
  let filtroBusca = '';
  let filtroStatus = '';
  /* Lista em partes (auditoria v67, P2-1): com centenas de escalas, montar
     todos os cards e linhas criava ~21 mil nós e ~1,5 s por render. Mostra as
     mais recentes; os totais continuam somando todas. */
  const PASSO_LISTA = 30;
  let limiteLista = PASSO_LISTA;
  let assinaturaFiltros = '';
  let modelos = [];
  let metasMensais = {};
  let versaoAnterior = null;
  let submetendo = false;
  let sheetAberto = false;
  const clonarEscalas = () => JSON.parse(JSON.stringify(escalas));
  const lerLocal = (chave) => { try { return localStorage.getItem(chave); } catch { return null; } };
  const aposProximoPaint = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
  const esperarProximoPaint = () => new Promise((resolve) => aposProximoPaint(resolve));
  /* Ganchos de teste (window.__ac4Testes*, simulações) só existem em ambiente
     local; em produção ficam só os de suporte (__ac4Erros, __ac4Version). */
  const ambienteDeTeste = ['localhost', '127.0.0.1'].includes(location.hostname);

  /* Acesso ao estado para os módulos de interface (js/modules/ui/) e para as
     suítes de teste: módulos leem e gravam só por aqui (v74). */
  const estado = {
    get escalas() { return escalas; }, set escalas(v) { escalas = v; },
    get editandoId() { return editandoId; }, set editandoId(v) { editandoId = v; },
    get ultimaExcluida() { return ultimaExcluida; }, set ultimaExcluida(v) { ultimaExcluida = v; },
    get filtroMes() { return filtroMes; }, set filtroMes(v) { filtroMes = v; },
    get filtroOrigem() { return filtroOrigem; }, set filtroOrigem(v) { filtroOrigem = v; },
    get filtroBusca() { return filtroBusca; }, set filtroBusca(v) { filtroBusca = v; },
    get filtroStatus() { return filtroStatus; }, set filtroStatus(v) { filtroStatus = v; },
    get limiteLista() { return limiteLista; }, set limiteLista(v) { limiteLista = v; },
    get modelos() { return modelos; }, set modelos(v) { modelos = v; },
    get metasMensais() { return metasMensais; }, set metasMensais(v) { metasMensais = v; },
    get versaoAnterior() { return versaoAnterior; }, set versaoAnterior(v) { versaoAnterior = v; },
    get submetendo() { return submetendo; }, set submetendo(v) { submetendo = v; },
    get sheetAberto() { return sheetAberto; }, set sheetAberto(v) { sheetAberto = v; },
  };

  /* Módulos de interface — criados nesta ordem; quem vem depois recebe o que
     os anteriores devolvem. Um módulo de UI nunca importa outro. */
  const { toast, dialogConfirmar, haptic } = criarAvisos({ $ });
  const { registrarErro, initObservabilidade } = criarObservabilidade({ STORAGE, APP_VERSION, estado, toast });
  const { aplicarTema, initTema, initNovidades, ligarFaixaPortaria } = criarAparencia({
    $, on, STORAGE, lerLocal, APP_VERSION, estado, aposProximoPaint,
  });
  const {
    salvar, carregar, salvarModelos, salvarMetas, exportarBackup, restaurarBackup,
    pedirArmazenamentoPersistente, textoStatusBackup, lembrarBackup, ehIOS, rodandoInstalado,
  } = criarDados({
    estado, STORAGE, APP_VERSION, lerLocal, toast, dialogConfirmar, registrarErro,
    render: () => render(), renderModelos: () => renderModelos(), cancelarEdicao: () => cancelarEdicao(),
    clonarEscalas,
  });
  const { exportarCSV, imprimirRelatorio, agendarEscalas, agendarEscalaItem } = criarExportacoes({
    $, estado, toast, haptic, escalasOrdenadas, aposProximoPaint, ehIOS,
    /* consts definidas mais abaixo: chamadas só no momento do uso */
    calcularEscala: (e) => calcularEscala(e), montarICS: (lista) => montarICS(lista),
    gerarLinkGoogleAgenda: (e) => gerarLinkGoogleAgenda(e),
    gerarLinkOutlookAgenda: (e, corporativo) => gerarLinkOutlookAgenda(e, corporativo),
    isMobileViewport: () => isMobileViewport(),
  });
  const { abrirShareSheet, copiarResumo, compartilharWhatsApp, compartilharNativo, initFeedback } = criarCompartilhar({
    $, on, toast, haptic, escalasOrdenadas, textoStatusBackup, aposProximoPaint, APP_VERSION, ambienteDeTeste,
    calcularEscala: (e) => calcularEscala(e),
  });
  const planejamento = criarPlanejamento({
    $, on, estado, toast, salvarMetas, render: () => render(), calcularEscala: (e) => calcularEscala(e),
  });
  const { agruparPorMes, atualizarSelectMes, renderPlanejamento } = planejamento;
  const dinheiro = criarDinheiro({
    $, on, estado, toast, salvar, lerLocal, STORAGE, render: () => render(),
  });
  const proxima = criarProximaEscala({
    $, on, estado, calcularEscala: (e) => calcularEscala(e), render: () => render(),
  });
  const explicarValor = criarExplicarValor({ $, on, estado, calcularEscala: (e) => calcularEscala(e) });
  /* Formulário de lançamento: painel do celular e rascunhos são áreas próprias (v130). */
  const painel = criarPainelLancamento({
    $, on, estado, aposProximoPaint, persistirRascunho: () => rascunho.persistirRascunho(),
  });
  const { isMobileViewport, abrirPainelLancamentoMobile } = painel;
  const rascunho = criarRascunho({
    $, estado, toast, setTituloSheet: painel.setTituloSheet,
    aplicarCampos: (r) => formulario.aplicarCamposRascunho(r), abrirEdicao: (id) => formulario.editarEscala(id),
  });
  const formulario = criarFormulario({
    $, on, estado, toast, dialogConfirmar, haptic, salvar, clonarEscalas, aposProximoPaint, esperarProximoPaint,
    pedirArmazenamentoPersistente, painel, rascunho,
    /* definidos mais abaixo: chamadas só no momento do uso */
    render: () => render(), calcularEscala: (e) => calcularEscala(e),
    mostrarInstalacaoAposConversao: () => pwa.mostrarInstalacaoAposConversao(),
    abrirLote: (id) => agendaDias.abrir(id), abrirCalendarioNovo: () => agendaDias.abrirNova(),
  });
  const {
    setDetalhesAvancados, cancelarEdicao, atualizarResumoLancamento, sincronizarTodosControlesDataHora,
  } = formulario;
  const listaEscalas = criarListaEscalas({
    $, on, estado, toast, dialogConfirmar, haptic, salvar, clonarEscalas, agendarEscalaItem, isMobileViewport,
    editarEscala: formulario.editarEscala, cancelarEdicao, explicarValor: explicarValor.abrir, PASSO_LISTA,
    enviarValor: formulario.mostrarCartaoResultado,
    render: () => render(), abrirLote: (id) => agendaDias.abrir(id),
  });
  const textoEscala = criarTextoEscala({ $, on, haptic, preencherHorarios: formulario.preencherHorarios });
  const modelosFavoritos = criarModelos({
    $, on, estado, toast, dialogConfirmar, salvarModelos, aposProximoPaint, isMobileViewport,
    abrirPainelLancamentoMobile, setDetalhesAvancados, sincronizarTodosControlesDataHora, atualizarResumoLancamento,
    atualizarResumoFim: formulario.atualizarResumoFim, atualizarChipsDuracao: formulario.atualizarChipsDuracao,
    lerQtdPm: formulario.lerQtdPm,
  });
  const { renderModelos } = modelosFavoritos;
  let renderCalendario;
  const agendaDias = criarAgendaDias({
    $, on, estado, toast, dialogConfirmar, salvar, haptic, clonarEscalas, aposProximoPaint, agendarEscalas,
    desfazerLancamento: listaEscalas.desfazerLancamento,
    calcularEscala: (e) => calcularEscala(e), render: () => render(),
    temRascunho: rascunho.temRascunho, abrirFormulario: formulario.abrirNovaNoPainel,
    aposLancarNova: () => { pedirArmazenamentoPersistente(); pwa.mostrarInstalacaoAposConversao(); },
  });
  const repetirSemana = criarRepetirSemana({
    $, on, estado, toast, dialogConfirmar, salvar, haptic, clonarEscalas, lerLocal, STORAGE,
    desfazerLancamento: listaEscalas.desfazerLancamento,
    calcularEscala: (e) => calcularEscala(e), render: () => render(),
  });

  /* -------------------------------------------- tabela de valores */
  /* Pontes para os módulos — injetam a tabela vigente lida do DOM,
     mantendo as assinaturas originais nos pontos de uso. */
  /* Cache do cálculo (auditoria v67, P2-1): o laço minuto a minuto é caro e
     cada render() pede o mesmo cálculo várias vezes (lista, painel do mês,
     histórico). O resultado depende só de início, fim e da tabela aplicada —
     tudo na chave. Resultados congelados: nenhum chamador os altera. */
  const cacheCalculo = new Map();
  const LIMITE_CACHE_CALCULO = 5000;
  const calcularEscala = (e) => {
    const vigente = TABELA_OFICIAL;
    const t = tabelaEscalaValida(e.tabela) ? e.tabela : vigente;
    const v = t.valores;
    const chave = `${e.inicio}|${e.fim}|${v.AD}|${v.AN}|${v.VD}|${v.VN}|${t.portaria || ''}`;
    let r = cacheCalculo.get(chave);
    if (!r) {
      if (cacheCalculo.size >= LIMITE_CACHE_CALCULO) cacheCalculo.clear();
      r = Object.freeze(calcularEscalaBase(e, vigente));
      cacheCalculo.set(chave, r);
    }
    return r;
  };
  const montarICS = (lista) => montarICSBase(lista, TABELA_OFICIAL);
  const gerarLinkGoogleAgenda = (e) => gerarLinkGoogleAgendaBase(e, TABELA_OFICIAL);
  const gerarLinkOutlookAgenda = (e, corporativo) => gerarLinkOutlookAgendaBase(e, TABELA_OFICIAL, corporativo);

  function escalasOrdenadas(grupos = null) {
    /* Filtra antes de ordenar: apenas candidatos relevantes são ordenados.
       A ordem de empate continua estável, inclusive nas exportações. */
    let lista = filtroMes && grupos ? (grupos.get(filtroMes) || []) : escalas;
    if (filtroOrigem) lista = lista.filter((e) => (e.origem || 'AC4') === filtroOrigem);
    if (filtroStatus) {
      /* "A receber" (painel Meu dinheiro) junta realizadas e conferidas. */
      const parte = PARTES_DINHEIRO.find((p) => p.chave === filtroStatus);
      const situacoes = parte ? parte.situacoes : [filtroStatus];
      lista = lista.filter((e) => situacoes.includes(statusEscala(e)));
    }
    if (filtroBusca) {
      const corresponde = prepararBusca(filtroBusca);
      lista = lista.filter((e) => corresponde(e.inicio, `${e.descricao || ''} ${labelOrigem(e.origem || 'AC4')}`, () => calcularEscala(e), e.qtdPm || 1));
    }
    return lista
      .map((e) => [parseDateTimeLocal(e.inicio) || new Date(e.inicio), e])
      .filter(([data]) => !filtroMes || grupos || toInputMonth(data) === filtroMes)
      .sort((a, b) => a[0] - b[0])
      .map(([, e]) => e);
  }

  /* ----------------------------------------------------------- render */
  function render() {
    /* Snapshot síncrono: compartilha o índice mensal com filtros e painel.
       Nunca é guardado entre renders (edições/importações podem mudar objetos). */
    const grupos = agruparPorMes();
    atualizarSelectMes(grupos);
    const lista = escalasOrdenadas(grupos);
    const resultados = [];
    let totMins = 0, totDiurno = 0, totNoturno = 0, totValor = 0;
    for (const e of lista) {
      const r = calcularEscala(e);
      resultados.push({ e, r });
      totMins += r.mins;
      totDiurno += r.minDiurno;
      totNoturno += r.minNoturno;
      totValor += r.valorCentavos * (e.qtdPm || 1);
    }

    $('totHoras').textContent    = fmtHoras(totMins);
    $('totDiurnas').textContent  = fmtHoras(totDiurno);
    $('totNoturnas').textContent = fmtHoras(totNoturno);
    $('totValor').textContent    = fmtMoeda(totValor);
    $('mobileTotal').textContent = fmtMoeda(totValor);
    $('pctDiurnas').textContent  = totMins ? `${((totDiurno  / totMins) * 100).toFixed(1).replace('.', ',')}% do total` : '0% do total';
    $('pctNoturnas').textContent = totMins ? `${((totNoturno / totMins) * 100).toFixed(1).replace('.', ',')}% do total` : '0% do total';

    const filtrosAtivos = !!(filtroMes || filtroOrigem || filtroBusca || filtroStatus);
    const assinatura = [filtroMes, filtroOrigem, filtroStatus, filtroBusca].join('|');
    if (assinatura !== assinaturaFiltros) { assinaturaFiltros = assinatura; limiteLista = PASSO_LISTA; }
    const sufixo = filtroMes ? ` em ${fmtMesRef(filtroMes)}` : ' no período';
    $('totQtd').textContent = `${lista.length} escala${lista.length === 1 ? '' : 's'}${sufixo}`;
    /* Resumo compacto do card de Valor (mobile): "96h · 8 escalas" */
    if ($('metricResumoMobile')) {
      $('metricResumoMobile').textContent = `${fmtHoras(totMins)} · ${lista.length} escala${lista.length === 1 ? '' : 's'}`;
    }
    $('btnClearAll').classList.toggle('hidden', filtrosAtivos || escalas.length === 0);
    $('painelFiltros')?.classList.toggle('hidden', !filtrosAtivos);
    if ($('resultadoFiltros')) $('resultadoFiltros').textContent = filtrosAtivos
      ? `${lista.length} de ${escalas.length} · ${fmtHoras(totMins)} · ${fmtMoeda(totValor)}` : '';
    $('btnRepeatLast')?.classList.toggle('hidden', escalas.length === 0);
    renderPlanejamento(grupos);
    renderCalendario?.();
    dinheiro.renderDinheiro(resultados);
    dinheiro.renderJaPassou();
    proxima.renderProximaEscala();
    repetirSemana.renderRepetirSemana();
    formulario.atualizarPeriodoLancado();

    /* v131: sem nenhuma escala, a tela vira convite (sem painel de zeros). */
    const semEscalas = escalas.length === 0;
    document.body.classList.toggle('sem-escalas', semEscalas);
    $('conviteVazio')?.classList.toggle('hidden', !semEscalas);
    if (semEscalas && $('conviteExemploValor')) {
      const inicioExemplo = proximoSabado18();
      const rExemplo = calcularEscala({ inicio: inicioExemplo, fim: calcularTerminoPorDuracao(inicioExemplo, 14) });
      $('conviteExemploValor').textContent = fmtMoeda(rExemplo.valorCentavos);
    }

    listaEscalas.renderLista(resultados, { filtrosAtivos, totMins, totValor });
  }

  /* -------------------------------------------- PWA (js/modules/pwa.mjs) */
  const pwa = criarPWA({
    $, on, toast, dialogConfirmar, haptic, APP_VERSION, STORAGE, lerLocal,
    ambienteDeTeste, ehIOS, rodandoInstalado, totalEscalas: () => escalas.length,
    operacaoEmAndamento: () => sheetAberto || editandoId !== null || submetendo || !!document.querySelector('dialog[open]'),
    rascunhoAtual: rascunho.rascunhoAtual,
    rascunhoAlterado: rascunho.rascunhoAlterado,
    persistirRascunho: rascunho.persistirRascunho,
  });

  /* -------------------------------------------------------------- init */
  function init() {
    initObservabilidade();
    renderCalendario = criarCalendario({ $, estado });
    initTema();
    carregar();
    pwa.initPWA();
    pwa.initAtualizacoesPWA();
    initNovidades();
    renderModelos();
    setDetalhesAvancados(false);

    $('escalaInicio').value = inicioPadrao(estado.escalas);
    sincronizarTodosControlesDataHora();
    rascunho.marcarRascunhoLimpo();
    rascunho.restaurarRascunho();

    formulario.ligarEventos();
    painel.ligarEventos();
    listaEscalas.ligarEventos();
    ligarFaixaPortaria();
    modelosFavoritos.ligarEventos();
    agendaDias.ligarEventos();
    planejamento.ligarEventos();
    dinheiro.ligarEventos();
    proxima.ligarEventos();
    explicarValor.ligarEventos();
    repetirSemana.ligarEventos();
    textoEscala.ligarEventos();

    on('btnTheme', 'click', () =>
      aplicarTema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
    on('btnPrint',     'click', imprimirRelatorio);
    on('btnExportCsv', 'click', exportarCSV);
    on('btnShare',     'click', abrirShareSheet);

    on('mobileShare', 'click', abrirShareSheet);

    on('shareWA',     'click', () => { $('dialogShare')?.close(); compartilharWhatsApp(); });
    on('shareNative', 'click', () => { $('dialogShare')?.close(); compartilharNativo(); });
    on('shareCopy',   'click', () => { $('dialogShare')?.close(); copiarResumo(); });
    on('shareIcsOpt', 'click', () => { $('dialogShare')?.close(); agendarEscalas(escalasOrdenadas()); });
    on('agendaCancelar', 'click', () => $('dialogAgenda')?.close());
    on('footerPrivacidade', 'click', (ev) => { ev.preventDefault(); $('dialogPrivacidade')?.showModal(); });
    on('privacidadeFechar', 'click', () => $('dialogPrivacidade')?.close());
    initFeedback();
    on('shareCsvOpt', 'click', () => { $('dialogShare')?.close(); exportarCSV(); });
    on('sharePdfOpt', 'click', () => { $('dialogShare')?.close(); imprimirRelatorio(); });
    on('shareBackupOpt', 'click', () => { $('dialogShare')?.close(); exportarBackup(); });
    on('shareRestoreOpt', 'click', () => { $('dialogShare')?.close(); $('restoreInput')?.click(); });
    on('restoreInput', 'change', async (ev) => {
      await restaurarBackup(ev.target.files?.[0]);
      ev.target.value = '';
    });
    on('shareClose',  'click', () => $('dialogShare')?.close());

    render();

    window.addEventListener('storage', (ev) => {
      if (ev.key !== STORAGE.escalas) return;
      escalas = desserializarEscalas(ev.newValue).escalas;
      if (estado.editandoId !== null) cancelarEdicao();
      agendaDias.fechar(); /* a escala de origem pode ter sumido (v80) */
      render();
      toast('Dados atualizados por outra aba.');
    });

    /* v129: retoma a edição ou o calendário interrompido, depois de outra janela aberta. */
    const retomarInterrompido = () => {
      const aberta = document.querySelector('dialog[open]');
      if (aberta) { aberta.addEventListener('close', () => aposProximoPaint(retomarInterrompido), { once: true }); return; }
      rascunho.recuperarEdicao();
      agendaDias.recuperar();
    };
    aposProximoPaint(retomarInterrompido);

    /* Depois do primeiro uso da tela, para não competir com novidades/instalação. */
    setTimeout(() => lembrarBackup(), 4000);
    if (ambienteDeTeste) {
      window.__ac4LembrarBackup = lembrarBackup;
      window.__ac4StatusBackup = textoStatusBackup;
    }
  }

  /* Derruba a barreira de primeiro paint (CWV F-02): o <html> nasce com
     .app-pending (conteúdo em visibility:hidden, mas ocupando espaço) e só
     revela após o init() montar o estado real — sem repaint intermediário. */
  function revelarAplicacao() {
    document.documentElement.classList.remove('app-pending');
    document.documentElement.classList.add('app-ready');
  }

  /* v102: começa assim que o módulo roda. Módulo sem async só executa depois
     de o HTML inteiro ser lido, então o DOM já está pronto aqui. Esperar o
     DOMContentLoaded fazia a tela esperar também scripts de terceiros (o
     beacon do Cloudflare), que nada têm a ver com o app (LCP no Cloudflare:
     92% do tempo era "atraso na renderização do elemento"). */
  const iniciarAplicacao = () => {
    try {
      init();
    } finally {
      /* Mesmo se init() falhar, a tela nunca fica permanentemente invisível. */
      revelarAplicacao();
    }
    const ano = new Date().getFullYear();
    document.querySelectorAll('.footer-year').forEach((el) => { el.textContent = ano; });
    const printYear = $('printYear');
    if (printYear) printYear.textContent = ano;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarAplicacao, { once: true });
  else iniciarAplicacao();
  /* Suítes de regressão: módulo carregado sob demanda só em localhost —
     não vai para o aparelho do usuário. tests/*.mjs aguardam esta promessa. */
  if (ambienteDeTeste) {
    window.__ac4TestesProntos = import('./modules/testes.mjs?v=140').then(({ instalarTestes }) => instalarTestes({
      calcularEscala, escalasOrdenadas, montarICS,
      gerarLinkOutlookAgenda, salvar, render, $, STORAGE,
      estado,
    }));
  }
})();
