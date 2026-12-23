/* ==========================================================================
   Calculadora AC4 — formulário de lançamento e ações da lista (v75)
   Formulário (validar, salvar, editar, cancelar), data e hora, chips de
   duração, stepper de Qtd. PM, resumo do lançamento, sheet do celular
   (abrir/fechar, foco preso, fundo inerte) e ações da lista (duplicar,
   remover com desfazer, limpar tudo, mudar situação). Estado só via `estado`.
   ========================================================================== */
import {
  fmtMoeda, fmtHoras, fmtDataHora, fmtDiaSemana,
  combinarDataHoraLocal, parseDateTimeLocal, formatarDataHoraInput, toInputLocal,
  calcularTerminoPorDuracao, validarIntervaloEscala,
} from '../formato.mjs';
import { TABELA_OFICIAL, regraNormativaParaData, tabelaParaData } from '../calculo.mjs';
import { STATUS_ESCALA, gerarIdEscala, detectarConflitos, aplicarNorma } from '../persistencia.mjs';
import { STATUS_INFO, statusEscala, rotuloQuantidadePm } from '../templates.mjs';
import { primeiraDoMes } from '../lote.mjs';
import { efeitoNoLimite, perguntaLimite } from '../limite-horas.mjs';

/**
 * Cria o formulário de lançamento e as ações da lista.
 * @param {Object} ctx Dependências de app.js: $, on, estado, toast, dialogConfirmar, haptic,
 *   salvar, render, calcularEscala, clonarEscalas, aposProximoPaint, esperarProximoPaint,
 *   pedirArmazenamentoPersistente, mostrarInstalacaoAposConversao, agendarEscalaItem, abrirLote, explicarValor, PASSO_LISTA.
 * @returns {Object} Funções públicas da área, incluindo ligarEventos().
 */
/**
 * Hora de início da última escala lançada (a última da lista salva), ou 07:00.
 * @param {Array<Object>} escalas
 * @returns {string} "HH:MM"
 */
export function horaUltimaEscala(escalas) {
  const ultima = escalas[escalas.length - 1];
  const hora = ultima && String(ultima.inicio || '').slice(11, 16);
  return /^\d{2}:\d{2}$/.test(hora || '') ? hora : '07:00';
}

/**
 * Início sugerido para uma escala nova: data de hoje e hora da última escala.
 * @param {Array<Object>} escalas
 * @param {Date} [agora]
 * @returns {string} "AAAA-MM-DDTHH:MM"
 */
export function inicioPadrao(escalas, agora = new Date()) {
  return `${toInputLocal(agora).slice(0, 10)}T${horaUltimaEscala(escalas)}`;
}

/** Dia de referência local, inclusive virada de mês/ano. */
export function diaRapido(deslocamento, agora = new Date()) {
  const data = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + deslocamento);
  return toInputLocal(data).slice(0, 10);
}

/** Muda o dia escolhido, mantendo a hora e a duração válida.
 * Sem término válido ou duração explícita, não inventa um horário final. */
export function intervaloDiaRapido(inicio, fim, duracao, dia, horaPadrao = '07:00') {
  const atual = parseDateTimeLocal(inicio);
  const hora = atual ? toInputLocal(atual).slice(11, 16) : horaPadrao;
  const novoInicio = combinarDataHoraLocal(dia, hora);
  if (!novoInicio) return null;
  const novo = toInputLocal(novoInicio);
  const anterior = validarIntervaloEscala(inicio, fim);
  const horas = [12, 14, 24].includes(Number(duracao)) ? Number(duracao)
    : anterior.ok ? (anterior.fim - anterior.inicio) / 3600000 : 0;
  return { inicio: novo, fim: horas > 0 ? calcularTerminoPorDuracao(novo, horas) : '' };
}

/* Rascunho de nova escala: campos permitidos, nunca parte do histórico ou backup. */
const CAMPOS_RASCUNHO = ['escalaInicio', 'escalaFim', 'escalaDuracao', 'escalaInicioData', 'escalaInicioHora',
  'escalaFimData', 'escalaFimHora', 'escalaQtdPm', 'escalaDescricao', 'escalaOrigem', 'escalaTexto'];
const CHAVE_RASCUNHO = 'pmgoRascunhoNovaEscala';

export function lerRascunhoNovaEscala(bruto) {
  try {
    const r = JSON.parse(bruto);
    if (r?.versao !== 1 || typeof r.id !== 'string' || !r.id || r.id.length > 120 ||
        !r.campos || !CAMPOS_RASCUNHO.every((id) => typeof r.campos[id] === 'string' && r.campos[id].length <= 80)) return null;
    return { id: r.id, campos: Object.fromEntries(CAMPOS_RASCUNHO.map((id) => [id, r.campos[id]])), detalhes: r.detalhes === true };
  } catch { return null; }
}

/* Edição interrompida (v129): só vale se a escala gravada continuar igual. */
const CHAVE_EDICAO = 'pmgoRascunhoEdicao';
const assinaturaEscala = (e) => JSON.stringify([e.inicio, e.fim, e.descricao, e.origem, e.qtdPm]);

export function lerRascunhoEdicao(bruto, escalas) {
  const r = lerRascunhoNovaEscala(bruto);
  const escala = r && escalas.find((e) => e.id === r.id);
  return escala && JSON.parse(bruto).original === assinaturaEscala(escala) ? r : null;
}

export function criarFormulario(ctx) {
  const { $, on, estado, toast, dialogConfirmar, haptic, salvar, render, calcularEscala, clonarEscalas,
    aposProximoPaint, esperarProximoPaint, pedirArmazenamentoPersistente, mostrarInstalacaoAposConversao,
    agendarEscalaItem, abrirLote, explicarValor, PASSO_LISTA } = ctx;

  let fundoInerte = [];
  /* A atualização não deve descartar campos ainda não gravados. A fotografia
     inclui os atalhos de texto e os controles que podem mudar sem evento input. */
  const rascunhoAtual = () => JSON.stringify([...document.querySelectorAll('#launchPanel input, #launchPanel select, #launchPanel textarea')]
    .map(el => [el.id, el.value]));
  let rascunhoLimpo = null;
  const camposRascunho = () => Object.fromEntries(CAMPOS_RASCUNHO.map(id => [id, $(id)?.value || '']));
  let camposLimpos = null;
  let brutoRascunho = null;
  let idRascunho = null;
  let avisoStorage = false;
  let rascunhoEmMemoria = false;
  let edicao = null; // { original, limpos, bruto } da escala em edição
  const marcarRascunhoLimpo = () => {
    rascunhoLimpo = rascunhoAtual();
    camposLimpos = JSON.stringify(camposRascunho());
  };
  const rascunhoAlterado = () => rascunhoLimpo !== null && rascunhoAtual() !== rascunhoLimpo;

  function sinalizarRascunho(ativo) {
    $('btnDescartarRascunho')?.classList.toggle('hidden', !ativo);
    if (estado.editandoId === null) setTituloSheet(ativo ? 'Rascunho AC4' : 'Nova escala AC4');
  }

  /* Escrita pequena e síncrona após a ação: não depende do unload no iOS.
     Não substituir a versão de outra aba; falhas não impedem o lançamento. */
  function persistirRascunho() {
    if (estado.editandoId !== null) return persistirEdicao();
    if (estado.submetendo || camposLimpos === null) return false;
    const campos = camposRascunho();
    if (JSON.stringify(campos) === camposLimpos) {
      if (idRascunho) limparRascunho();
      rascunhoEmMemoria = false;
      return false;
    }
    rascunhoEmMemoria = true;
    try {
      if (localStorage.getItem(CHAVE_RASCUNHO) !== brutoRascunho) throw new Error('Rascunho alterado em outra aba');
      const id = idRascunho || gerarIdEscala();
      const novo = JSON.stringify({ versao: 1, id, campos, detalhes: $('toggleAdvanced')?.getAttribute('aria-expanded') === 'true' });
      if (novo !== brutoRascunho) localStorage.setItem(CHAVE_RASCUNHO, novo);
      brutoRascunho = novo;
      idRascunho = id;
      avisoStorage = false;
      sinalizarRascunho(true);
      return true;
    } catch {
      if (!avisoStorage) toast('Não foi possível guardar o rascunho neste aparelho. Confira antes de fechar.', { erro: true });
      avisoStorage = true;
      return false;
    }
  }

  /* v129: a edição usa chave própria e nunca altera a escala gravada. */
  function persistirEdicao() {
    if (estado.submetendo || !edicao) return false;
    const campos = camposRascunho();
    if (JSON.stringify(campos) === edicao.limpos) { limparEdicao(); return false; }
    try {
      const novo = JSON.stringify({ versao: 1, id: estado.editandoId, original: edicao.original, campos,
        detalhes: $('toggleAdvanced')?.getAttribute('aria-expanded') === 'true' });
      if (novo !== edicao.bruto) localStorage.setItem(CHAVE_EDICAO, novo);
      edicao.bruto = novo;
      avisoStorage = false;
      return true;
    } catch {
      if (!avisoStorage) toast('Não foi possível guardar a edição neste aparelho. Salve antes de fechar.', { erro: true });
      avisoStorage = true;
      return false;
    }
  }

  function limparEdicao() {
    if (!edicao?.bruto) return;
    try { if (localStorage.getItem(CHAVE_EDICAO) === edicao.bruto) localStorage.removeItem(CHAVE_EDICAO); }
    catch { /* a assinatura da escala impede recuperar uma edição já gravada */ }
    edicao.bruto = null;
  }

  /* Reabre a edição que ficou no meio quando o app foi fechado. */
  function recuperarEdicao() {
    let bruto = null;
    try { bruto = localStorage.getItem(CHAVE_EDICAO); } catch { return false; }
    if (!bruto || estado.editandoId !== null) return false;
    const r = lerRascunhoEdicao(bruto, estado.escalas);
    if (!r) {
      try { localStorage.removeItem(CHAVE_EDICAO); } catch { /* ignorado de novo na próxima abertura */ }
      return false;
    }
    editarEscala(r.id);
    edicao.bruto = bruto;
    aplicarCamposRascunho(r);
    toast('Edição recuperada. Confira e toque em Salvar.');
    return true;
  }

  function aplicarCamposRascunho(r) {
    CAMPOS_RASCUNHO.forEach(id => { if ($(id)) $(id).value = r.campos[id]; });
    // Campos preenchidos também podem pertencer a um painel recolhido pelo usuário.
    setDetalhesAvancados(r.detalhes);
    atualizarDiasRapidos();
    atualizarResumoFim();
    atualizarChipsDuracao();
    atualizarResumoLancamento();
  }

  function limparRascunho({ exigirRemocao = false } = {}) {
    try {
      if (localStorage.getItem(CHAVE_RASCUNHO) === brutoRascunho) localStorage.removeItem(CHAVE_RASCUNHO);
    } catch {
      if (exigirRemocao) { toast('Não foi possível descartar o rascunho. Tente novamente.', { erro: true }); return false; }
      /* O ID da escala salva impede restauração caso a remoção falhe. */
    }
    idRascunho = null;
    brutoRascunho = null;
    rascunhoEmMemoria = false;
    sinalizarRascunho(false);
    return true;
  }

  function restaurarRascunho() {
    if (estado.editandoId !== null) return false;
    try { brutoRascunho = localStorage.getItem(CHAVE_RASCUNHO); } catch { return false; }
    const r = lerRascunhoNovaEscala(brutoRascunho);
    if (!r || estado.escalas.some(e => e.id === r.id)) {
      if (brutoRascunho) limparRascunho();
      return false;
    }
    idRascunho = r.id;
    aplicarCamposRascunho(r);
    sinalizarRascunho(true);
    return true;
  }

  async function descartarRascunho() {
    const ok = await dialogConfirmar('Descartar os campos desta nova escala? Nenhum lançamento gravado será removido.', { textoOk: 'Descartar' });
    if (!ok) return;
    if (!limparRascunho({ exigirRemocao: true })) return;
    cancelarEdicao();
    $('escalaInicio').value = inicioPadrao(estado.escalas);
    $('escalaFim').value = '';
    $('escalaDuracao').value = '';
    sincronizarTodosControlesDataHora();
    atualizarResumoFim();
    atualizarChipsDuracao();
    atualizarResumoLancamento();
    marcarRascunhoLimpo();
  }

  function setDetalhesAvancados(aberto) {
    document.querySelectorAll('.advanced-field').forEach((el) => el.classList.toggle('hidden', !aberto));
    const btn = $('toggleAdvanced');
    if (!btn) return;
    btn.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    btn.classList.toggle('is-open', aberto);
    const titulo = btn.querySelector('span');
    if (titulo) titulo.textContent = aberto ? 'Ocultar detalhes' : 'Mais detalhes';
  }

  /* ---------------------------------------- bottom sheet mobile (lançamento) */
  const isMobileViewport = () => window.matchMedia('(max-width: 760px)').matches;

  function setFundoInerte(inerte) {
    /* Já no estado pedido: não regrava (senão o "anterior" guardado vira true). */
    if (inerte === fundoInerte.length > 0) return;
    if (inerte) {
      const alvos = document.querySelectorAll(
        'body > header, body > footer, body > .mobile-bar, #conteudo > :not(#launchPanel):not(#mobileLaunchBackdrop)'
      );
      fundoInerte = [...alvos].map((el) => ({ el, anterior: el.inert }));
      fundoInerte.forEach(({ el }) => { el.inert = true; });
      return;
    }
    fundoInerte.forEach(({ el, anterior }) => { el.inert = anterior; });
    fundoInerte = [];
  }

  /* v102 (INP): marcar o fundo como inerte recalcula o estilo da página inteira
     (~1.400 elementos; ~200 ms num celular fraco). Fazer isso no mesmo frame do
     toque atrasava a abertura do sheet. Agora o sheet aparece primeiro e o fundo
     fica inerte no frame seguinte; vale só o último pedido (abrir/fechar rápido). */
  let pedidoInerte = 0;
  function agendarFundoInerte(inerte) {
    const pedido = ++pedidoInerte;
    aposProximoPaint(() => { if (pedido === pedidoInerte) setFundoInerte(inerte); });
  }

  function configurarSemanticaSheet(aberto) {
    const painel = $('launchPanel');
    if (!painel) return;
    if (aberto) {
      painel.setAttribute('role', 'dialog');
      painel.setAttribute('aria-modal', 'true');
      painel.setAttribute('aria-labelledby', 'mobileLaunchTitle');
      painel.setAttribute('tabindex', '-1');
      agendarFundoInerte(true);
    } else {
      painel.removeAttribute('role');
      painel.removeAttribute('aria-modal');
      painel.setAttribute('aria-labelledby', 'formTitle');
      painel.removeAttribute('tabindex');
      agendarFundoInerte(false);
    }
  }

  /* Android (AC4-009): o teclado pode encolher apenas o viewport visual,
     deixando 100dvh e o rodapé fixo atrás dele. Observa somente o sheet aberto.
     Não reposiciona durante pinch-zoom, nem rola o documento de fundo. */
  let viewportSheet = null;
  let frameViewport = null;
  function ajustarViewportSheet() {
    frameViewport = null;
    const painel = $('launchPanel');
    if (!painel || !estado.sheetAberto || !isMobileViewport()) return;
    const vv = viewportSheet;
    const escala = vv?.scale ?? 1;
    const altura = vv?.height ?? window.innerHeight;
    const topo = Math.max(0, vv?.offsetTop ?? 0);
    const recuo = Math.max(0, window.innerHeight - altura - topo);
    const reduzido = Math.abs(escala - 1) < 0.02 && altura > 0 &&
      window.innerHeight - altura > 100;
    if (!reduzido) {
      painel.classList.remove('viewport-reduzido');
      painel.style.removeProperty('--sheet-viewport-height');
      painel.style.removeProperty('--sheet-viewport-bottom');
      return;
    }
    painel.style.setProperty('--sheet-viewport-height', `${Math.floor(altura)}px`);
    painel.style.setProperty('--sheet-viewport-bottom', `${Math.ceil(recuo)}px`);
    painel.classList.add('viewport-reduzido');
    const foco = document.activeElement;
    if (!foco || !painel.contains(foco) || !foco.matches('input, textarea, select')) return;
    const area = painel.getBoundingClientRect();
    const campo = foco.getBoundingClientRect();
    const rodape = $('btnSubmit')?.parentElement?.getBoundingClientRect();
    const superior = Math.max(topo, area.top) + 8;
    const inferior = Math.min(topo + altura, area.bottom, rodape?.top ?? area.bottom) - 8;
    if (inferior - superior < campo.height) return;
    if (campo.bottom > inferior) painel.scrollTop += campo.bottom - inferior;
    else if (campo.top < superior) painel.scrollTop -= superior - campo.top;
  }
  function agendarViewportSheet() {
    if (frameViewport === null) frameViewport = requestAnimationFrame(ajustarViewportSheet);
  }
  function acompanharViewportSheet(aberto) {
    const painel = $('launchPanel');
    if (aberto) {
      if (viewportSheet) return;
      viewportSheet = window.visualViewport || window;
      viewportSheet.addEventListener('resize', agendarViewportSheet);
      viewportSheet.addEventListener('scroll', agendarViewportSheet);
      painel?.addEventListener('focusin', agendarViewportSheet);
      agendarViewportSheet();
    } else {
      viewportSheet?.removeEventListener('resize', agendarViewportSheet);
      viewportSheet?.removeEventListener('scroll', agendarViewportSheet);
      painel?.removeEventListener('focusin', agendarViewportSheet);
      viewportSheet = null;
      if (frameViewport !== null) cancelAnimationFrame(frameViewport);
      frameViewport = null;
      painel?.classList.remove('viewport-reduzido');
      painel?.style.removeProperty('--sheet-viewport-height');
      painel?.style.removeProperty('--sheet-viewport-bottom');
    }
  }

  function setMobileSheetOpen(aberto) {
    estado.sheetAberto = aberto;
    document.querySelector('.launch-panel')?.classList.toggle('is-open', aberto);
    $('mobileLaunchBackdrop')?.classList.toggle('is-open', aberto);
    document.body.classList.toggle('mobile-sheet-open', aberto);
    $('mobileAdd')?.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    configurarSemanticaSheet(aberto && isMobileViewport());
    acompanharViewportSheet(aberto && isMobileViewport());
  }

  function abrirPainelLancamentoMobile({ foco = false } = {}) {
    setMobileSheetOpen(true);
    /* O foco automático em mobile pode abrir teclado/picker e deslocar o sheet.
       Mantemos a opção para fluxos específicos, mas sem usar por padrão. */
    const pedido = pedidoInerte;
    window.setTimeout(() => {
      if (pedido !== pedidoInerte || !estado.sheetAberto || !isMobileViewport()) return;
      const painel = $('launchPanel');
      /* Não roubar foco de um campo que o usuário já está preenchendo,
         de outro diálogo ou de uma abertura posterior. */
      if (painel?.contains(document.activeElement) || document.querySelector('dialog[open]')) return;
      if (foco) $('escalaInicioData')?.focus({ preventScroll: true });
      else painel?.focus({ preventScroll: true });
    }, 260);
  }

  function fecharPainelLancamentoMobile({ devolverFoco = true } = {}) {
    if (!estado.sheetAberto) return;
    persistirRascunho();
    setMobileSheetOpen(false);
    /* O botão fica ativo de novo junto com o fundo, no frame seguinte (v102). */
    if (devolverFoco) aposProximoPaint(() => { if (!estado.sheetAberto) $('mobileAdd')?.focus(); });
  }

  /* --------------------------------------------------------------- ações */
  function lerQtdPm() {
    const val = parseInt($('escalaQtdPm')?.value || '1', 10);
    /* Mesmo teto do stepper (999) também para valor digitado à mão. */
    return Number.isFinite(val) && val >= 1 ? Math.min(999, val) : 1;
  }

  function marcarErroHorario(fieldId, invalido) {
    $(fieldId).classList.toggle('invalid', invalido);
    for (const ctrl of $(fieldId).querySelectorAll('.control')) {
      ctrl.setAttribute('aria-invalid', invalido ? 'true' : 'false');
    }
  }

  function validarFormulario() {
    const inicio = $('escalaInicio').value;
    const fim    = $('escalaFim').value;
    const intervalo = validarIntervaloEscala(inicio, fim);
    const semNormaConhecida = intervalo.ok && !regraNormativaParaData(inicio);
    const ok = intervalo.ok && !semNormaConhecida;

    $('inicioErro').textContent = semNormaConhecida
      ? `A base normativa atual só é aplicável a partir de ${TABELA_OFICIAL.vigenciaInicio.split('-').reverse().join('/')}.`
      : 'Informe a data e hora de início.';
    marcarErroHorario('fieldInicio', (!intervalo.ok && intervalo.campo === 'inicio') || semNormaConhecida);
    marcarErroHorario('fieldFim', !intervalo.ok && intervalo.campo === 'fim');

    if (!ok) {
      toast(semNormaConhecida ? $('inicioErro').textContent : (intervalo.mensagem || 'Confira os campos obrigatórios da escala.'), { erro: true });
      return null;
    }

    const campoDesc = $('escalaDescricao');
    const descricao = (campoDesc && campoDesc.value.trim()) || 'Escala AC4';
    const origem = $('escalaOrigem')?.value || 'AC4';
    const qtdPm = lerQtdPm();
    return { inicio, fim, descricao, origem, qtdPm };
  }

  async function submeterFormulario() {
    /* Reentrância: duplo toque/Ctrl+Enter repetido não deve processar duas vezes.
       O botão é desabilitado no clique e reabilitado no finally. */
    if (estado.submetendo) return;
    persistirRascunho();
    estado.submetendo = true;
    const btn = $('btnSubmit');
    if (btn) btn.disabled = true;
    try {
      /* Entrega primeiro o feedback visual do toque. A validação, persistência
         e renderização começam após o navegador apresentar esse frame. */
      await esperarProximoPaint();
      const dados = validarFormulario();
      if (!dados) return;

      const duracaoHoras = (parseDateTimeLocal(dados.fim) - parseDateTimeLocal(dados.inicio)) / 3600000;
      if (duracaoHoras > 24) {
        const ok = await dialogConfirmar(
          `A escala tem ${duracaoHoras.toFixed(1)} horas de duração. Confirma?`,
          { textoOk: 'Confirmar', perigoso: false }
        );
        if (!ok) return;
      }

      const conflitos = detectarConflitos(estado.escalas, dados, estado.editandoId);
      if (conflitos.duplicadas.length || conflitos.sobrepostas.length) {
        const mensagem = conflitos.duplicadas.length
          ? 'Já existe uma escala com o mesmo início e término. Deseja adicionar mesmo assim?'
          : `Esta escala se sobrepõe a ${conflitos.sobrepostas.length} lançamento${conflitos.sobrepostas.length === 1 ? '' : 's'}. Deseja continuar?`;
        const ok = await dialogConfirmar(mensagem, { textoOk: 'Continuar', perigoso: false });
        if (!ok) return;
      }

      /* v97: avisa antes de o mês passar do limite de horas; quem lança decide. */
      const limite = efeitoNoLimite(estado.escalas, dados, calcularEscala, estado.editandoId);
      if (limite.avisar) {
        const ok = await dialogConfirmar(perguntaLimite([limite]), { textoOk: 'Continuar', perigoso: false });
        if (!ok) return;
      }

      haptic(10);
      const escalasAntes = clonarEscalas();

      const novoRegistro = estado.editandoId === null;
      let aviso;
      if (!novoRegistro) {
        const idx = estado.escalas.findIndex((e) => e.id === estado.editandoId);
        /* Data editada pode mudar de norma: reaplica a tabela da nova data. */
        if (idx >= 0) estado.escalas[idx] = aplicarNorma({ ...estado.escalas[idx], ...dados }).escala;
        /* v83: sai da edição só depois de gravar (falha de gravação não perde o que foi digitado). */
        aviso = () => { cancelarEdicao(); toast('Escala atualizada.'); };
      } else {
        const idNovo = idRascunho || gerarIdEscala();
        if (estado.escalas.some(e => e.id === idNovo)) {
          toast('Este rascunho já foi lançado. Confira o histórico.', { erro: true });
          limparRascunho();
          return;
        }
        estado.escalas.push({ id: idNovo, ...dados, status: 'planejada', tabela: tabelaParaData(dados.inicio) || TABELA_OFICIAL });
        /* v83: limpa os campos só depois de gravar. v79: atalho para lançar em outros dias. */
        aviso = () => {
          if ($('escalaDescricao')) $('escalaDescricao').value = '';
          if ($('escalaQtdPm'))    $('escalaQtdPm').value = '1';
          if ($('escalaOrigem'))   $('escalaOrigem').value = 'AC4';
          limparTextoEscala();
          toast('Escala adicionada.', { acao: { rotulo: 'Lançar em outros dias', fn: () => abrirLote(idNovo) } });
        };
      }
      if (!salvar()) { estado.escalas = escalasAntes; render(); return; }
      /* O aviso só sai depois de gravar de verdade (v80). */
      aviso();
      if (novoRegistro) { limparRascunho(); marcarRascunhoLimpo(); }
      render();
      /* v81: a 1ª escala do mês abre a agenda para marcar os outros dias. */
      if (novoRegistro && primeiraDoMes(estado.escalas, estado.escalas[estado.escalas.length - 1])) {
        const idLote = estado.escalas[estado.escalas.length - 1].id;
        aposProximoPaint(() => abrirLote(idLote));
      }
      if (novoRegistro) { mostrarInstalacaoAposConversao(); pedirArmazenamentoPersistente(); }
      /* No mobile, salvar com sucesso fecha o bottom sheet. */
      if (isMobileViewport()) fecharPainelLancamentoMobile();
    } finally {
      estado.submetendo = false;
      if (btn) btn.disabled = false;
    }
  }

  function editarEscala(id) {
    const e = estado.escalas.find((x) => x.id === id);
    if (!e) return;
    persistirRascunho();
    limparEdicao();
    estado.editandoId = id;
    sinalizarRascunho(false);
    $('escalaInicio').value = e.inicio;
    $('escalaFim').value   = e.fim;
    if ($('escalaDuracao')) $('escalaDuracao').value = '';
    if ($('escalaQtdPm'))    $('escalaQtdPm').value = e.qtdPm || 1;
    if ($('escalaDescricao')) $('escalaDescricao').value = e.descricao === 'Escala AC4' ? '' : (e.descricao || '');
    if ($('escalaOrigem'))   $('escalaOrigem').value = e.origem || 'AC4';
    setDetalhesAvancados(true);
    sincronizarTodosControlesDataHora();
    $('btnCancelEdit').classList.remove('hidden');
    $('formTitle').lastChild.textContent = ' Editar escala';
    setTituloSheet('Editar escala');
    atualizarResumoFim();
    atualizarChipsDuracao();
    atualizarResumoLancamento();
    limparTextoEscala();
    edicao = { original: assinaturaEscala(e), limpos: JSON.stringify(camposRascunho()), bruto: null };
    if (isMobileViewport()) {
      /* já vem preenchido — não sobrescrever com data/hora atual */
      abrirPainelLancamentoMobile();
    } else {
      document.querySelector('.launch-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('escalaInicio').focus();
    }
  }

  /* Espelho legível do término. O datetime-local não repinta em alguns
     navegadores mobile quando o valor é setado por JS (cálculo da duração);
     este texto garante que o usuário veja o término calculado. */
  function atualizarResumoFim() {
    const el = $('fimResumo');
    if (!el) return;
    const v = $('escalaFim')?.value || '';
    el.textContent = parseDateTimeLocal(v) ? `${fmtDiaSemana(v)}, ${fmtDataHora(v)}` : '';
  }

  function atualizarBotaoSubmitMobile(resultado = null, qtd = 1) {
    const label = $('btnSubmitLabel');
    const valor = $('btnSubmitResult');
    if (!label || !valor) return;
    label.textContent = estado.editandoId === null ? 'Adicionar' : 'Salvar';
    const conferencia = $('confirmacaoRapida');
    if (conferencia) {
      conferencia.hidden = !resultado;
      conferencia.textContent = resultado
        ? `${fmtDataHora($('escalaInicio').value)} → ${fmtDataHora($('escalaFim').value)} · ${rotuloQuantidadePm(qtd)}`
        : '';
    }
    if (!resultado) {
      valor.textContent = '';
      valor.setAttribute('aria-hidden', 'true');
      return;
    }
    valor.textContent = qtd > 1
      ? `TOTAL ${fmtMoeda(resultado.valorCentavos * qtd)}`
      : fmtMoeda(resultado.valorCentavos);
    valor.setAttribute('aria-hidden', 'false');
  }

  /* Apresentação mobile do resultado. Toda a inteligência financeira continua
     centralizada em calcularEscala(); esta função só formata seu retorno. */
  function atualizarResumoLancamento() {
    const el = $('launchResumo');
    if (!el) return;
    const inicio = $('escalaInicio')?.value || '';
    const fim = $('escalaFim')?.value || '';
    const intervalo = validarIntervaloEscala(inicio, fim);
    if (intervalo.ok && regraNormativaParaData(inicio)) {
      for (const campo of ['fieldInicio', 'fieldFim']) {
        if ($(campo).classList.contains('invalid')) marcarErroHorario(campo, false);
      }
    }
    $('btnSaveTemplate')?.classList.toggle('hidden', !intervalo.ok);
    if (!intervalo.ok) {
      el.classList.add('is-empty');
      atualizarBotaoSubmitMobile();
      return;
    }
    const r = calcularEscala({ inicio, fim });
    const qtd = lerQtdPm();
    $('qtdMinus')?.toggleAttribute('disabled', qtd <= 1);
    $('qtdPlus')?.toggleAttribute('disabled', qtd >= 999);
    const total = r.valorCentavos * qtd;
    $('launchResultTitle').textContent = qtd === 1 ? 'VALOR ESTIMADO' : 'CUSTO TOTAL ESTIMADO';
    $('launchResultValue').textContent = fmtMoeda(total);
    $('launchResultHelper').textContent = qtd === 1
      ? 'Valor individual'
      : `${rotuloQuantidadePm(qtd)} · ${fmtMoeda(r.valorCentavos)} por PM`;
    $('launchResultDuration').textContent = r.mins % 60 === 0
      ? `${r.mins / 60} ${r.mins === 60 ? 'hora' : 'horas'}`
      : fmtHoras(r.mins);
    $('launchResultHours').textContent = `${fmtHoras(r.minDiurno)} diurnas · ${fmtHoras(r.minNoturno)} noturnas`;
    el.classList.remove('is-empty');
    atualizarBotaoSubmitMobile(r, qtd);
  }

  function sincronizarControlesDataHora(id) {
    const valor = $(id)?.value || '';
    const dataHora = parseDateTimeLocal(valor);
    const normalizado = dataHora ? formatarDataHoraInput(dataHora) : '';
    const data = $(`${id}Data`);
    const hora = $(`${id}Hora`);
    if (data) data.value = normalizado ? normalizado.slice(0, 10) : '';
    if (hora) hora.value = normalizado ? normalizado.slice(11, 16) : '';
    if (id === 'escalaInicio') atualizarDiasRapidos();
  }

  function atualizarDiasRapidos() {
    const data = $('escalaInicio')?.value.slice(0, 10);
    $('diaRapidoHoje')?.setAttribute('aria-pressed', String(data === diaRapido(0)));
    $('diaRapidoAmanha')?.setAttribute('aria-pressed', String(data === diaRapido(1)));
  }

  function aplicarDiaRapido(deslocamento) {
    const inicio = $('escalaInicio');
    const fim = $('escalaFim');
    const intervalo = intervaloDiaRapido(inicio.value, fim.value, $('escalaDuracao')?.value,
      diaRapido(deslocamento), horaUltimaEscala(estado.escalas));
    if (!intervalo) { toast('Confira a data e a hora de início.', { erro: true }); return; }
    inicio.value = intervalo.inicio;
    fim.value = intervalo.fim;
    sincronizarTodosControlesDataHora();
    atualizarResumoFim();
    atualizarChipsDuracao();
    atualizarResumoLancamento();
    haptic(10);
  }

  function sincronizarTodosControlesDataHora() {
    sincronizarControlesDataHora('escalaInicio');
    sincronizarControlesDataHora('escalaFim');
  }

  function aplicarPartesDataHora(id, tipoEvento = 'input') {
    const data = $(`${id}Data`)?.value || '';
    const hora = $(`${id}Hora`)?.value || '';
    const combinado = combinarDataHoraLocal(data, hora);
    const campo = $(id);
    if (!campo || !combinado) return false;
    campo.value = formatarDataHoraInput(combinado);
    campo.dispatchEvent(new Event(tipoEvento, { bubbles: true }));
    return true;
  }

  /* Chips de duração rápida (mobile): refletem #escalaDuracao — mesma fonte de
     verdade do <select> do desktop, sem lógica de cálculo paralela. */
  function atualizarChipsDuracao() {
    const val = $('escalaDuracao')?.value || '';
    document.querySelectorAll('#durChips .dur-chip').forEach((c) => {
      const ativo = c.dataset.horas === val;
      c.classList.toggle('is-active', ativo);
      c.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
  }

  const setTituloSheet = (txt) => { const el = $('mobileLaunchTitle'); if (el) el.textContent = txt; };

  /* v96: campo "Escreva ou dite" volta vazio quando o lançamento termina. */
  function limparTextoEscala() {
    if ($('escalaTexto')) $('escalaTexto').value = '';
    const msg = $('escalaTextoMsg');
    if (msg) { msg.textContent = ''; msg.classList.remove('is-erro'); }
  }

  /* v96: preenche Início e Término de uma vez (lançar por texto ou voz).
     Não adiciona nada: quem lança confere e toca em Adicionar. */
  function preencherHorarios(inicio, fim) {
    if (!parseDateTimeLocal(inicio) || !parseDateTimeLocal(fim)) return false;
    if ($('escalaDuracao')) $('escalaDuracao').value = '';
    $('escalaInicio').value = inicio;
    $('escalaFim').value = fim;
    ['fieldInicio', 'fieldFim'].forEach((f) => {
      $(f).classList.remove('invalid');
      $(f).querySelectorAll('.control').forEach(ctrl => ctrl.removeAttribute('aria-invalid'));
    });
    sincronizarTodosControlesDataHora();
    atualizarResumoFim();
    atualizarChipsDuracao();
    atualizarResumoLancamento();
    return true;
  }

  function cancelarEdicao() {
    const eraEdicao = estado.editandoId !== null;
    // Limpar ou restaurar o histórico sem edição ativa não é descartar um rascunho.
    // Preservar tanto os campos atuais quanto a referência limpa original.
    if (!eraEdicao && (idRascunho || rascunhoEmMemoria)) return;
    estado.editandoId = null;
    limparTextoEscala();
    setTituloSheet('Nova escala AC4');
    if ($('escalaDescricao')) $('escalaDescricao').value = '';
    if ($('escalaQtdPm'))    $('escalaQtdPm').value = '1';
    if ($('escalaOrigem'))   $('escalaOrigem').value = 'AC4';
    $('btnCancelEdit').classList.add('hidden');
    $('formTitle').lastChild.textContent = ' Lançar escala';
    setDetalhesAvancados(false);
    ['fieldInicio', 'fieldFim'].forEach((f) => {
      $(f).classList.remove('invalid');
      $(f).querySelectorAll('.control').forEach(ctrl => ctrl.removeAttribute('aria-invalid'));
    });
    atualizarResumoLancamento();
    if (eraEdicao) {
      limparEdicao();
      edicao = null;
      idRascunho = null;
      rascunhoEmMemoria = false;
      // Preservar a referência da nova escala enquanto existir um rascunho.
      // O intervalo da escala editada não é a referência do rascunho.
      if (!restaurarRascunho()) marcarRascunhoLimpo();
    } else {
      marcarRascunhoLimpo();
    }
  }

  function duplicarEscala(id) {
    const e = estado.escalas.find((x) => x.id === id);
    if (!e) return;
    const umDia = 24 * 3600000;
    /* Operação síncrona e imutável: a lista anterior já é o rollback.
       Nenhum registro existente muda; evita serializar todo o histórico. */
    const escalasAntes = estado.escalas;
    estado.escalas = [...escalasAntes, {
      ...e,
      id: gerarIdEscala(),
      inicio: toInputLocal(new Date((parseDateTimeLocal(e.inicio) || new Date(e.inicio)).getTime() + umDia)),
      fim:    toInputLocal(new Date((parseDateTimeLocal(e.fim) || new Date(e.fim)).getTime() + umDia)),
    }];
    if (!salvar()) { estado.escalas = escalasAntes; render(); return; }
    haptic([10, 30, 10]);
    render();
    toast('Escala duplicada para o dia seguinte.');
  }

  function removerEscala(id) {
    const e = estado.escalas.find((x) => x.id === id);
    if (!e) return;
    const escalasAntes = estado.escalas;
    estado.ultimaExcluida = e;
    estado.escalas = escalasAntes.filter((x) => x.id !== id);
    if (estado.editandoId === id) cancelarEdicao();
    if (!salvar()) { estado.escalas = escalasAntes; estado.ultimaExcluida = null; render(); return; }
    haptic([10, 20]);
    render();
    toast('Escala removida.', {
      acao: { rotulo: 'Desfazer', fn: () => {
        if (!estado.ultimaExcluida) return;
        const antes = estado.escalas, restaurada = estado.ultimaExcluida;
        estado.escalas = [...antes, restaurada];
        if (!salvar()) { estado.escalas = antes; render(); return; }
        estado.ultimaExcluida = null;
        render();
      } },
    });
  }

  async function limparTudo() {
    if (!estado.escalas.length) return;
    const ok = await dialogConfirmar(`Remover todas as ${estado.escalas.length} escala${estado.escalas.length === 1 ? '' : 's'}? Esta ação não pode ser desfeita.`);
    if (!ok) return;
    const escalasAntes = clonarEscalas();
    estado.escalas = []; cancelarEdicao();
    if (!salvar()) { estado.escalas = escalasAntes; render(); return; }
    render();
    toast('Todas as escalas foram removidas.');
  }

  function atualizarStatusEscala(id, status) {
    if (!STATUS_ESCALA.includes(status)) return;
    const escala = estado.escalas.find((e) => String(e.id) === String(id));
    if (!escala || statusEscala(escala) === status) return;
    const anterior = statusEscala(escala);
    escala.status = status;
    if (!salvar()) { escala.status = anterior; render(); return; }
    render();
    toast(`Escala marcada como ${STATUS_INFO[status].label.toLocaleLowerCase('pt-BR')}.`);
  }

  function ligarEventos() {
    on('btnDescartarRascunho', 'click', descartarRascunho);
    for (const tipo of ['input', 'change', 'click']) {
      on('launchPanel', tipo, () => { if (!isMobileViewport() || estado.sheetAberto) persistirRascunho(); });
    }
    window.addEventListener('pagehide', () => { if (!isMobileViewport() || estado.sheetAberto) persistirRascunho(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && (!isMobileViewport() || estado.sheetAberto)) persistirRascunho();
    });
    on('formEscala', 'submit', (ev) => { ev.preventDefault(); submeterFormulario(); });
    on('btnCancelEdit', 'click', () => {
      cancelarEdicao();
      if (isMobileViewport()) fecharPainelLancamentoMobile();
    });
    on('toggleAdvanced', 'click', () => setDetalhesAvancados($('toggleAdvanced')?.getAttribute('aria-expanded') !== 'true'));
    on('diaRapidoHoje', 'click', () => aplicarDiaRapido(0));
    on('diaRapidoAmanha', 'click', () => aplicarDiaRapido(1));
    on('mobileAdd', 'click', () => {
      if (isMobileViewport()) {
        if (estado.sheetAberto) return;
        /* Preparar uma única vez enquanto o painel está oculto. Assim o
           primeiro frame já contém os dados corretos e não existe callback
           tardio que possa sobrescrever um horário informado pelo usuário.
           A operação cara de tornar o fundo inerte continua pós-paint. */
        if (estado.editandoId === null && (idRascunho || rascunhoEmMemoria || restaurarRascunho())) {
          persistirRascunho();
          atualizarResumoLancamento();
        } else if (estado.editandoId === null) {
          setTituloSheet('Nova escala AC4');
          setDetalhesAvancados(!!$('escalaDescricao')?.value.trim() || $('escalaOrigem')?.value !== 'AC4');
          $('escalaInicio').value = inicioPadrao(estado.escalas);
          sincronizarControlesDataHora('escalaInicio');
          if (!aplicarDuracao()) {
            sincronizarControlesDataHora('escalaFim');
            atualizarResumoLancamento();
          }
          marcarRascunhoLimpo();
        } else {
          atualizarResumoLancamento();
        }
        abrirPainelLancamentoMobile();
        return;
      }
      document.querySelector('.launch-panel')?.scrollIntoView({ behavior: 'smooth' });
      $('escalaInicio').focus();
    });
    on('mobileLaunchClose', 'click', () => fecharPainelLancamentoMobile());
    on('mobileLaunchMinimize', 'click', () => {
      if (estado.editandoId === null && !estado.submetendo) fecharPainelLancamentoMobile();
    });
    on('mobileLaunchBackdrop', 'click', () => fecharPainelLancamentoMobile());
    /* Sair da faixa mobile com o sheet aberto: destrava a rolagem do fundo */
    window.matchMedia('(max-width: 760px)').addEventListener('change', (e) => {
      if (!e.matches && estado.sheetAberto) setMobileSheetOpen(false);
    });

    on('btnClearAll', 'click', limparTudo);

    const aplicarDuracao = () => {
      const horas = Number($('escalaDuracao')?.value || 0);
      if (!horas) return false;
      const fim = calcularTerminoPorDuracao($('escalaInicio')?.value || '', horas);
      if (!fim) return false;
      $('escalaFim').value = fim;
      sincronizarControlesDataHora('escalaFim');
      $('fieldFim').classList.remove('invalid');
      $('fieldFim').querySelectorAll('.control').forEach(ctrl => ctrl.removeAttribute('aria-invalid'));
      atualizarResumoFim();
      atualizarChipsDuracao();
      atualizarResumoLancamento();
      return true;
    };
    on('escalaDuracao', 'input', aplicarDuracao);
    on('escalaDuracao', 'change', aplicarDuracao);
    const atualizarInicio = () => {
      if (!aplicarDuracao()) atualizarResumoLancamento();
    };
    on('escalaInicio',  'input', atualizarInicio);
    on('escalaInicio',  'change', atualizarInicio);
    on('escalaInicio',  'input', () => sincronizarControlesDataHora('escalaInicio'));
    on('escalaInicio',  'change', () => sincronizarControlesDataHora('escalaInicio'));
    const marcarDuracaoPersonalizada = () => {
      if ($('escalaDuracao')) $('escalaDuracao').value = '';
      setDetalhesAvancados(true);
      sincronizarControlesDataHora('escalaFim');
      atualizarResumoFim();
      atualizarChipsDuracao();
      atualizarResumoLancamento();
    };
    on('escalaFim', 'input', marcarDuracaoPersonalizada);
    on('escalaFim', 'change', marcarDuracaoPersonalizada);
    ['escalaInicio', 'escalaFim'].forEach((id) => {
      ['Data', 'Hora'].forEach((sufixo) => {
        on(`${id}${sufixo}`, 'input', () => aplicarPartesDataHora(id, 'input'));
        on(`${id}${sufixo}`, 'change', () => aplicarPartesDataHora(id, 'change'));
      });
    });
    /* Resumo do lançamento também depende de Qtd. PM e Origem */
    on('escalaQtdPm', 'input', atualizarResumoLancamento);
    on('escalaQtdPm', 'change', atualizarResumoLancamento);
    on('escalaOrigem', 'input', atualizarResumoLancamento);
    on('escalaOrigem', 'change', atualizarResumoLancamento);

    /* Chips de duração rápida (mobile) — escrevem no mesmo #escalaDuracao.
       Tocar de novo no chip ativo desmarca: volta a "Personalizada", mantém o
       término já calculado e abre o campo Término para o ajuste manual (v78). */
    document.querySelectorAll('#durChips .dur-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if ($('escalaDuracao')?.value === chip.dataset.horas) {
          marcarDuracaoPersonalizada();
          return;
        }
        if ($('escalaDuracao')) $('escalaDuracao').value = chip.dataset.horas;
        /* Término e valor coerentes antes de um toque imediatamente
           seguinte em Adicionar, mesmo em aparelho lento. */
        if (!aplicarDuracao()) {
          atualizarChipsDuracao();
          atualizarResumoLancamento();
        }
      });
    });

    /* Stepper de Qtd. PM (mobile) — ajusta o mesmo #escalaQtdPm, faixa 1–999. */
    const atualizarEstadoStepper = () => {
      const qtd = lerQtdPm();
      $('qtdMinus')?.toggleAttribute('disabled', qtd <= 1);
      $('qtdPlus')?.toggleAttribute('disabled', qtd >= 999);
    };
    const ajustarQtd = (delta) => {
      const inp = $('escalaQtdPm');
      if (!inp) return;
      const atual = parseInt(inp.value || '1', 10);
      inp.value = Math.min(999, Math.max(1, (Number.isFinite(atual) ? atual : 1) + delta));
      atualizarResumoLancamento();
      atualizarEstadoStepper();
    };
    on('qtdMinus', 'click', () => ajustarQtd(-1));
    on('qtdPlus', 'click', () => ajustarQtd(1));
    on('escalaQtdPm', 'change', () => {
      const inp = $('escalaQtdPm');
      if (inp) inp.value = String(lerQtdPm());
      atualizarResumoLancamento();
      atualizarEstadoStepper();
    });
    atualizarEstadoStepper();

    on('listaEscalas', 'click', (ev) => {
      if (ev.target.closest('[data-acao-vazia="nova-escala"]')) { $('mobileAdd')?.click(); return; }
      const btn = ev.target.closest('[data-acao]');
      if (!btn) return;
      if (btn.dataset.acao === 'anteriores') { estado.limiteLista += PASSO_LISTA; render(); return; }
      const id = btn.dataset.id;
      /* Fechar o menu antes do render/modal. Se acionado por teclado, o
         summary é o ponto de retorno válido do diálogo, não o botão oculto. */
      const menu = btn.closest('details');
      if (menu?.open) {
        if (menu.contains(document.activeElement)) menu.querySelector('summary')?.focus({ preventScroll: true });
        menu.open = false;
      }
      if (btn.dataset.acao === 'remover')        removerEscala(id);
      else if (btn.dataset.acao === 'editar')    editarEscala(id);
      else if (btn.dataset.acao === 'duplicar')  duplicarEscala(id);
      else if (btn.dataset.acao === 'agenda')    agendarEscalaItem(id);
      else if (btn.dataset.acao === 'lote')      abrirLote(id);
      else if (btn.dataset.acao === 'explicar')  explicarValor(id);
    });
    on('listaEscalas', 'change', (ev) => {
      const select = ev.target.closest('[data-status-id]');
      if (select) atualizarStatusEscala(select.dataset.statusId, select.value);
    });

    document.addEventListener('keydown', (e) => {
      if (estado.sheetAberto && e.key === 'Tab') {
        const painel = $('launchPanel');
        const focaveis = [...painel.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'
        )].filter((el) => el.offsetParent !== null);
        if (focaveis.length) {
          const primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
          if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
          else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
          else if (!painel.contains(document.activeElement)) { e.preventDefault(); primeiro.focus(); }
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submeterFormulario(); }
      if (e.key === 'Escape') {
        if (estado.editandoId !== null) cancelarEdicao();
        if (estado.sheetAberto) fecharPainelLancamentoMobile();
      }
    });
  }

  return {
    isMobileViewport, setDetalhesAvancados, abrirPainelLancamentoMobile, fecharPainelLancamentoMobile,
    validarFormulario, submeterFormulario, editarEscala, cancelarEdicao, atualizarResumoLancamento,
    sincronizarTodosControlesDataHora, aplicarPartesDataHora, atualizarChipsDuracao, duplicarEscala,
    removerEscala, limparTudo, atualizarStatusEscala, atualizarResumoFim, lerQtdPm, preencherHorarios, ligarEventos,
    rascunhoAtual, rascunhoAlterado, marcarRascunhoLimpo, restaurarRascunho, persistirRascunho, recuperarEdicao,
  };
}
