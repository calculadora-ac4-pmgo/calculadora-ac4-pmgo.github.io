/* ==========================================================================
   Calculadora AC4 — formulário de lançamento (v75; só o formulário desde a v130)
   Formulário (validar, salvar, editar, cancelar), data e hora, chips de
   duração, stepper de Qtd. PM e resumo do lançamento. O painel do celular fica
   em painel-lancamento.mjs, os rascunhos em rascunho.mjs e as ações da lista em
   lista-escalas.mjs. Estado só via `estado`.
   ========================================================================== */
import {
  fmtMoeda, fmtHoras, fmtDataHora, fmtData, fmtDiaSemana,
  combinarDataHoraLocal, parseDateTimeLocal, formatarDataHoraInput, toInputLocal,
  calcularTerminoPorDuracao, validarIntervaloEscala,
} from '../formato.mjs?v=140';
import { TABELA_OFICIAL, regraNormativaParaData, tabelaParaData } from '../calculo.mjs?v=140';
import { detectarConflitos, prepararDetectorConflitos, aplicarNorma } from '../persistencia.mjs?v=140';
import { rotuloQuantidadePm } from '../templates.mjs?v=140';
import { primeiraDoMes } from '../lote.mjs?v=140';
import { efeitoNoLimite, perguntaLimite } from '../limite-horas.mjs?v=140';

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

/** Duração rápida da última escala lançada (12/14/24), ou '' se não houver.
 * Só pré-marca o chip: o valor continua vindo de calcularEscala. */
export function duracaoUltimaEscala(escalas) {
  const ultima = escalas[escalas.length - 1];
  if (!ultima) return '';
  const horas = (parseDateTimeLocal(ultima.fim) - parseDateTimeLocal(ultima.inicio)) / 3600000;
  return [12, 14, 24].includes(horas) ? String(horas) : '';
}

/** Próximo sábado às 18:00 (hoje, se for sábado) — exemplo do estado vazio. */
export function proximoSabado18(agora = new Date()) {
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 18, 0);
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return toInputLocal(d);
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

/**
 * Cria o formulário de lançamento.
 * @param {Object} ctx Dependências de app.js: $, on, estado, toast, dialogConfirmar, haptic,
 *   salvar, render, calcularEscala, clonarEscalas, aposProximoPaint, esperarProximoPaint,
 *   pedirArmazenamentoPersistente, mostrarInstalacaoAposConversao, abrirLote, abrirCalendarioNovo, e as áreas
 *   painel (criarPainelLancamento) e rascunho (criarRascunho).
 * @returns {Object} Funções públicas da área, incluindo ligarEventos().
 */
export function criarFormulario(ctx) {
  const { $, on, estado, toast, dialogConfirmar, haptic, salvar, render, calcularEscala, clonarEscalas,
    aposProximoPaint, esperarProximoPaint, pedirArmazenamentoPersistente, mostrarInstalacaoAposConversao,
    abrirLote, abrirCalendarioNovo, painel, rascunho } = ctx;
  const { isMobileViewport, setTituloSheet, abrirPainelLancamentoMobile, fecharPainelLancamentoMobile, prenderFoco } = painel;
  const {
    marcarRascunhoLimpo, sinalizarRascunho, persistirRascunho, limparRascunho, restaurarRascunho,
    limparEdicao, iniciarEdicao, encerrarEdicao, edicaoAlterada, idNovaEscala, temRascunho,
  } = rascunho;

  function aplicarCamposRascunho(r) {
    Object.entries(r.campos).forEach(([id, valor]) => { if ($(id)) $(id).value = valor; });
    // Campos preenchidos também podem pertencer a um painel recolhido pelo usuário.
    setDetalhesAvancados(r.detalhes);
    if (r.campos.escalaTexto?.trim()) {
      $('textoEscala')?.classList.remove('hidden');
      $('toggleTextoEscala')?.setAttribute('aria-expanded', 'true');
    }
    atualizarDiasRapidos();
    atualizarConferencia();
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
    atualizarConferencia();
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
    if (!intervalo.ok && intervalo.campo === 'fim') setDetalhesAvancados(true);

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


  /* Cartão com o valor para enviar ou salvar como imagem. Abre pelo menu Mais da lista.
     Na v131 abria ao adicionar e tirava o calendário do caminho (desfeito na v134). */
  let resultadoAtual = null; // { escala, r }
  function textoResultado() {
    const { escala, r } = resultadoAtual;
    const qtd = escala.qtdPm || 1;
    return `Escala AC4 — ${fmtDiaSemana(escala.inicio)}, ${fmtData(escala.inicio)}, ${fmtDataHora(escala.inicio).slice(-5)} às ${fmtDataHora(escala.fim).slice(-5)} (${fmtHoras(r.mins)})\nValor estimado: ${fmtMoeda(r.valorCentavos * qtd)}${qtd > 1 ? ` (${rotuloQuantidadePm(qtd)})` : ''}\nCalculado na Calculadora AC4 PMGO: https://calculadora-ac4-pmgo.github.io/`;
  }
  function mostrarCartaoResultado(id) {
    const dlg = $('dialogResultado');
    const escala = estado.escalas.find((e) => e.id === id);
    if (!dlg || !escala) return;
    const r = calcularEscala(escala);
    resultadoAtual = { escala, r };
    const qtd = escala.qtdPm || 1;
    $('resultadoValor').textContent = fmtMoeda(r.valorCentavos * qtd);
    $('resultadoDetalhe').textContent =
      `${fmtDiaSemana(escala.inicio)}, ${fmtData(escala.inicio)} · ${fmtDataHora(escala.inicio).slice(-5)} → ${fmtDataHora(escala.fim).slice(-5)} · ${fmtHoras(r.mins)}${qtd > 1 ? ` · ${rotuloQuantidadePm(qtd)}` : ''}`;
    const faixas = [];
    if (r.minVermelha > 0) faixas.push('escala vermelha (sexta a domingo)');
    if (r.minVermelha < r.mins) faixas.push('escala azul (segunda a quinta)');
    $('resultadoFaixas').textContent = `${fmtHoras(r.minDiurno)} diurnas · ${fmtHoras(r.minNoturno)} noturnas · ${faixas.join(' + ')}`;
    if (!dlg.open) dlg.showModal();
  }
  function fecharCartaoResultado() {
    resultadoAtual = null;
    if ($('dialogResultado')?.open) $('dialogResultado').close();
  }
  async function salvarImagemResultado() {
    if (!resultadoAtual) return;
    const { escala, r } = resultadoAtual;
    const qtd = escala.qtdPm || 1;
    try {
      const c = document.createElement('canvas');
      c.width = 1080; c.height = 1350;
      const x = c.getContext('2d');
      x.fillStyle = '#12498f'; x.fillRect(0, 0, 1080, 1350);
      x.fillStyle = '#ffd900'; x.fillRect(0, 0, 1080, 18);
      x.textAlign = 'center';
      x.fillStyle = '#ffffff'; x.font = '700 54px system-ui, sans-serif';
      x.fillText('Calculadora AC4 · PMGO', 540, 190);
      x.font = '600 44px system-ui, sans-serif'; x.fillStyle = '#dbe7f7';
      x.fillText(`${fmtDiaSemana(escala.inicio)}, ${fmtData(escala.inicio)}`, 540, 330);
      x.fillText(`${fmtDataHora(escala.inicio).slice(-5)} às ${fmtDataHora(escala.fim).slice(-5)} · ${fmtHoras(r.mins)}`, 540, 410);
      x.fillStyle = '#ffd900'; x.font = '900 150px system-ui, sans-serif';
      x.fillText(fmtMoeda(r.valorCentavos * qtd), 540, 650, 980);
      x.fillStyle = '#dbe7f7'; x.font = '600 42px system-ui, sans-serif';
      x.fillText(`${fmtHoras(r.minDiurno)} diurnas · ${fmtHoras(r.minNoturno)} noturnas`, 540, 780);
      if (qtd > 1) x.fillText(`${rotuloQuantidadePm(qtd)} · ${fmtMoeda(r.valorCentavos)} por PM`, 540, 850, 980);
      x.font = '500 36px system-ui, sans-serif'; x.fillStyle = '#bcd0ea';
      x.fillText('Valor estimado, sem efeito financeiro oficial', 540, 1080);
      x.fillText('calculadora-ac4-pmgo.github.io', 540, 1160);
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if (!blob) throw new Error('sem imagem');
      const arquivo = new File([blob], 'escala-ac4.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], title: 'Escala AC4' });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'escala-ac4.png'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('Imagem da escala salva.');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') toast('Não foi possível gerar a imagem neste aparelho.', { erro: true });
    }
  }

  /* Prepara os campos de uma escala nova: hoje, hora e duração da última, ou o dia que
     veio do calendário (v139). */
  function prepararNovaEscala(intervalo = null) {
    setTituloSheet('Nova escala AC4');
    setDetalhesAvancados(!!$('escalaDescricao')?.value.trim() || $('escalaOrigem')?.value !== 'AC4');
    $('escalaInicio').value = intervalo?.inicio || inicioPadrao(estado.escalas);
    const dur = duracaoUltimaEscala(intervalo ? [intervalo] : estado.escalas);
    if ((dur || intervalo) && $('escalaDuracao')) $('escalaDuracao').value = dur;
    /* Sem duração rápida, o término da escala anterior não vale para esta: com o
       campo recolhido, ele ficaria escondido e o valor sairia errado. */
    $('escalaFim').value = intervalo?.fim || '';
    sincronizarControlesDataHora('escalaInicio');
    if (!aplicarDuracao()) {
      if (intervalo) setDetalhesAvancados(true); /* término fora dos atalhos: fica à vista */
      sincronizarControlesDataHora('escalaFim');
      atualizarResumoLancamento();
    }
    marcarRascunhoLimpo();
  }

  /* v139: formulário do celular, aberto pelo calendário da "Nova escala".
     Preparar uma única vez enquanto o painel está oculto. Assim o primeiro frame já
     contém os dados corretos e não existe callback tardio que possa sobrescrever um
     horário informado pelo usuário. Tornar o fundo inerte continua pós-paint. */
  function abrirNovaNoPainel(intervalo = null) {
    if (estado.sheetAberto || estado.editandoId !== null) return;
    if (temRascunho() || restaurarRascunho()) {
      persistirRascunho();
      atualizarResumoLancamento();
    } else {
      prepararNovaEscala(intervalo);
    }
    $('launchPanel').scrollTop = 0; /* não reabrir rolado pelo lançamento anterior */
    abrirPainelLancamentoMobile();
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
        const idNovo = idNovaEscala();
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
      /* No mobile, salvar com sucesso fecha o bottom sheet. */
      if (isMobileViewport()) fecharPainelLancamentoMobile();
      if (novoRegistro) {
        pedirArmazenamentoPersistente();
        const salva = estado.escalas[estado.escalas.length - 1];
        /* O calendário abre direto para marcar os outros dias: no celular em toda escala
           (v134, pedido do gestor); no computador na 1ª do mês (v81), e o aviso tem o atalho. */
        if (isMobileViewport() || primeiraDoMes(estado.escalas, salva)) {
          /* Calendário já aberto: reabrir apagaria os dias marcados. */
          aposProximoPaint(() => { if (!$('dialogLote')?.open) abrirLote(salva.id); });
        }
        mostrarInstalacaoAposConversao();
      }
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
    atualizarConferencia();
    limparTextoEscala();
    iniciarEdicao(e);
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
    atualizarChipsDuracao();
    atualizarPeriodoLancado();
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
    atualizarConferencia();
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
  /* v131: chip mostra o preço daquela duração a partir do início escolhido.
     O valor vem da MESMA calcularEscala do lançamento (sem fórmula paralela);
     sem início válido ou fora da vigência, volta a mostrar só as horas. */
  function precoDuracao(horas) {
    const inicio = $('escalaInicio')?.value || '';
    const fim = calcularTerminoPorDuracao(inicio, horas);
    if (!fim || !regraNormativaParaData(inicio)) return null;
    return calcularEscala({ inicio, fim }).valorCentavos;
  }
  const moedaCurta = (cent) => (cent % 100 === 0 ? `R$ ${cent / 100}` : fmtMoeda(cent));

  function atualizarChipsDuracao() {
    const val = $('escalaDuracao')?.value || '';
    document.querySelectorAll('#durChips .dur-chip').forEach((c) => {
      const ativo = c.dataset.horas === val;
      c.classList.toggle('is-active', ativo);
      c.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      const preco = precoDuracao(Number(c.dataset.horas));
      const rotulo = c.querySelector('span') || c;
      rotulo.textContent = `${c.dataset.horas}h`;
      if (preco === null) return;
      /* Preço na linha de baixo: em 360 px, junto das horas, quebrava entre "R$" e o número. */
      const separador = document.createElement('span');
      separador.className = 'sr-only';
      separador.textContent = ' · ';
      const valor = document.createElement('span');
      valor.className = 'dur-preco';
      valor.textContent = moedaCurta(preco);
      rotulo.append(separador, valor);
    });
    /* Desktop: o select mostra o mesmo preço, da mesma fonte. */
    document.querySelectorAll('#escalaDuracao option[value]').forEach((op) => {
      if (!op.value) return;
      const preco = precoDuracao(Number(op.value));
      op.textContent = preco === null ? `${op.value} horas` : `${op.value} horas · ${moedaCurta(preco)}`;
    });
  }

  /* v136: período com escala já lançada fica vermelho antes de tocar em Adicionar.
     Só avisa: a gravação continua possível, com a confirmação de sempre. Sem
     término ainda, vale o minuto do início. */
  function atualizarPeriodoLancado() {
    const aviso = $('periodoLancado');
    if (!aviso) return;
    const detectar = prepararDetectorConflitos(estado.escalas);
    const lancadasEm = (inicio, fim) => {
      const { duplicadas, sobrepostas } = detectar({ inicio, fim }, estado.editandoId);
      return [...duplicadas, ...sobrepostas];
    };
    const inicio = $('escalaInicio')?.value || '';
    const fim = $('escalaFim')?.value || '';
    const lancadas = lancadasEm(inicio, fim || calcularTerminoPorDuracao(inicio, 1 / 60));
    const texto = lancadas.length
      ? `Já tem escala lançada: ${fmtDiaSemana(lancadas[0].inicio)}, ${fmtDataHora(lancadas[0].inicio)} → ${fmtDataHora(lancadas[0].fim)}${lancadas.length > 1 ? ` e mais ${lancadas.length - 1}` : ''}.`
      : '';
    /* Região viva: só escreve quando muda, para o leitor de tela não repetir. */
    if (aviso.textContent !== texto) aviso.textContent = texto;
    $('fieldInicio').classList.toggle('is-lancado', lancadas.length > 0);
    $('fieldFim').classList.toggle('is-lancado', lancadas.length > 0);
    document.querySelectorAll('#durChips .dur-chip').forEach((chip) => {
      const ocupado = lancadasEm(inicio, calcularTerminoPorDuracao(inicio, Number(chip.dataset.horas))).length > 0;
      chip.classList.toggle('is-lancada', ocupado);
      if (ocupado) chip.title = 'Já existe escala neste horário.';
      else chip.removeAttribute('title');
    });
  }

  /* Tudo o que acompanha início, término e duração na tela. */
  function atualizarConferencia() {
    atualizarResumoFim();
    atualizarChipsDuracao();
    atualizarResumoLancamento();
  }

  function aplicarDuracao() {
    const horas = Number($('escalaDuracao')?.value || 0);
    if (!horas) return false;
    const fim = calcularTerminoPorDuracao($('escalaInicio')?.value || '', horas);
    if (!fim) return false;
    $('escalaFim').value = fim;
    sincronizarControlesDataHora('escalaFim');
    $('fieldFim').classList.remove('invalid');
    $('fieldFim').querySelectorAll('.control').forEach(ctrl => ctrl.removeAttribute('aria-invalid'));
    atualizarConferencia();
    return true;
  }

  function marcarDuracaoPersonalizada() {
    if ($('escalaDuracao')) $('escalaDuracao').value = '';
    setDetalhesAvancados(true);
    sincronizarControlesDataHora('escalaFim');
    atualizarConferencia();
  }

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
    atualizarConferencia();
    /* O término veio da frase, não de um botão de duração: mostra para conferir. */
    setDetalhesAvancados(true);
    return true;
  }

  function cancelarEdicao() {
    const eraEdicao = estado.editandoId !== null;
    // Limpar ou restaurar o histórico sem edição ativa não é descartar um rascunho.
    // Preservar tanto os campos atuais quanto a referência limpa original.
    if (!eraEdicao && temRascunho()) return;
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
    /* v133: o Término acabou de ser recolhido. Sem duração rápida, o horário da escala
       editada ficaria escondido e entraria no valor da próxima. */
    if (!aplicarDuracao()) {
      $('escalaFim').value = '';
      sincronizarControlesDataHora('escalaFim');
      atualizarResumoLancamento();
    }
    if (eraEdicao) encerrarEdicao();
    else marcarRascunhoLimpo();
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
        /* Edição com mudança não salva volta para a tela dela; sem mudança, acaba aqui. */
        if (estado.editandoId !== null && edicaoAlterada()) {
          atualizarResumoLancamento();
          abrirPainelLancamentoMobile();
          return;
        }
        if (estado.editandoId !== null) cancelarEdicao();
        /* v139 (pedido do gestor): direto no calendário, sem o formulário no caminho. */
        abrirCalendarioNovo();
        return;
      }
      document.querySelector('.launch-panel')?.scrollIntoView({ behavior: 'smooth' });
      $('escalaInicio').focus();
    });
    on('escalaDuracao', 'input', aplicarDuracao);
    on('escalaDuracao', 'change', () => {
      /* "Personalizada" no computador: abre o Término, que fica em Mais detalhes. */
      if ($('escalaDuracao').value) aplicarDuracao();
      else marcarDuracaoPersonalizada();
    });
    const atualizarInicio = () => {
      if (!aplicarDuracao()) atualizarResumoLancamento();
    };
    on('escalaInicio',  'input', atualizarInicio);
    on('escalaInicio',  'change', atualizarInicio);
    on('escalaInicio',  'input', () => sincronizarControlesDataHora('escalaInicio'));
    on('escalaInicio',  'change', () => sincronizarControlesDataHora('escalaInicio'));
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


    /* v131: cartão do valor e convite do estado vazio. */
    on('resultadoFechar', 'click', fecharCartaoResultado);
    on('resultadoWhats', 'click', () => {
      if (resultadoAtual) window.open(`https://wa.me/?text=${encodeURIComponent(textoResultado())}`, '_blank', 'noopener');
    });
    on('resultadoImagem', 'click', salvarImagemResultado);
    $('dialogResultado')?.addEventListener('cancel', fecharCartaoResultado);
    on('toggleTextoEscala', 'click', () => {
      const aberto = $('textoEscala')?.classList.toggle('hidden') === false;
      $('toggleTextoEscala')?.setAttribute('aria-expanded', String(aberto));
      if (aberto) $('escalaTexto')?.focus();
    });
    const abrirExemplo = async () => {
      /* O exemplo não pode apagar o que a pessoa já tinha começado a preencher. */
      if (temRascunho()) {
        const ok = await dialogConfirmar('Você tem uma escala começada. Trocar pelo exemplo?', { textoOk: 'Trocar' });
        if (!ok || !limparRascunho({ exigirRemocao: true })) return;
        cancelarEdicao();
      }
      $('escalaInicio').value = proximoSabado18();
      if ($('escalaDuracao')) $('escalaDuracao').value = '14';
      sincronizarControlesDataHora('escalaInicio');
      aplicarDuracao();
      marcarRascunhoLimpo(); /* só olhar o exemplo não vira rascunho */
      if (isMobileViewport()) abrirPainelLancamentoMobile();
      else document.querySelector('.launch-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    on('conviteExemplo', 'click', abrirExemplo);
    on('conviteNova', 'click', () => $('mobileAdd')?.click());

    document.addEventListener('keydown', (e) => {
      prenderFoco(e);
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submeterFormulario(); }
      if (e.key === 'Escape') {
        if (estado.editandoId !== null) cancelarEdicao();
        if (estado.sheetAberto) fecharPainelLancamentoMobile();
      }
    });
  }

  return {
    abrirNovaNoPainel, mostrarCartaoResultado, setDetalhesAvancados, validarFormulario, submeterFormulario, editarEscala, cancelarEdicao, atualizarResumoLancamento, atualizarPeriodoLancado,
    sincronizarTodosControlesDataHora, aplicarPartesDataHora, atualizarChipsDuracao, atualizarResumoFim, lerQtdPm,
    preencherHorarios, aplicarCamposRascunho, ligarEventos,
  };
}
