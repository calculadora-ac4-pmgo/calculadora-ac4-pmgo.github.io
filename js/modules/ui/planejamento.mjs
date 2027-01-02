/* ==========================================================================
   Calculadora AC4 — planejamento do mês e filtros (v75)
   Seletor de mês, painel do mês (valor, horas, comparação, situações, meta),
   histórico dos últimos 6 meses, meta mensal e os filtros da lista
   (mês, origem, situação e busca). Estado só via `estado`.
   ========================================================================== */
import { toInputMonth, fmtMesRef, fmtMoeda, fmtHoras } from '../formato.mjs?v=139';
import { STATUS_ESCALA } from '../persistencia.mjs?v=139';
import { STATUS_INFO, statusEscala } from '../templates.mjs?v=139';
import { mesDaEscala, horasDoMes, mesSoDeSecao, situacaoLimite } from '../limite-horas.mjs?v=139';

/**
 * Textos da linha "Horas no mês" do Planejamento (v97).
 * @param {{horas:number, limite:number, restante:number, excedeu:boolean, excesso:number}} s
 * @returns {{valor:string, nota:string}}
 */
export function textosLimiteHoras(s) {
  const nota = s.excedeu ? `${s.excesso}h acima do limite` : s.restante === 0 ? 'No limite' : `Restam ${s.restante}h`;
  return { valor: `${s.horas}h de ${s.limite}h`, nota };
}

/**
 * Resumo do Planejamento em uma linha (v101), mostrado no celular acima da lista.
 * Ex.: ["Novembro", "84h de 192h", "Meta 60%"]. Sem escalas no mês, lista vazia.
 * @param {{mes:string, qtd:number, horas:(string|null), meta:(number|null)}} d
 * @returns {string[]}
 */
export function partesResumoPlanejamento(d) {
  if (!d.qtd) return [];
  const partes = [fmtMesRef(d.mes).split(' ')[0]];
  if (d.horas) partes.push(d.horas);
  if (d.meta !== null) partes.push(`Meta ${d.meta}%`);
  if (partes.length === 1) partes.push(`${d.qtd} escala${d.qtd === 1 ? '' : 's'}`);
  return partes;
}

/**
 * Cria o planejamento do mês.
 * @param {Object} ctx Dependências de app.js: $, on, estado, toast, salvarMetas, calcularEscala e render.
 * @returns {{atualizarSelectMes:Function, renderPlanejamento:Function, renderHistorico:Function,
 *   mesPainelAtual:Function, abrirMetaMensal:Function, salvarMetaMensal:Function,
 *   removerMetaMensal:Function, ligarEventos:Function}}
 */
export function criarPlanejamento(ctx) {
  const { $, on, estado, toast, salvarMetas, calcularEscala, render } = ctx;

  /* -------------------------------------------------------- filtro por mês */
  function atualizarSelectMes(grupos = agruparPorMes()) {
    const sel = $('filtroMes');
    if (!sel) return;
    const meses = [...grupos.keys()].sort();
    const antigo = sel.value;
    /* Não recria as opções a cada tecla da busca ou mudança de situação. */
    const mesmasOpcoes = sel.options.length === meses.length + 1 &&
      sel.options[0].value === '' && meses.every((m, i) => sel.options[i + 1].value === m);
    if (!mesmasOpcoes) {
      sel.innerHTML = '<option value="">Todos os meses</option>';
      meses.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m; opt.textContent = fmtMesRef(m);
        if (m === antigo) opt.selected = true;
        sel.appendChild(opt);
      });
    }
    estado.filtroMes = grupos.has(antigo) ? antigo : '';
    if (sel.value !== estado.filtroMes) sel.value = estado.filtroMes;
  }

  /* Índice local a cada render: uma leitura da data por escala, sem cache
     persistente que possa ficar obsoleto após editar ou importar dados. */
  function agruparPorMes() {
    const grupos = new Map();
    for (const e of estado.escalas) {
      const mes = mesDaEscala(e);
      if (!grupos.has(mes)) grupos.set(mes, []);
      grupos.get(mes).push(e);
    }
    return grupos;
  }
  const mesPainelAtual = (grupos = agruparPorMes()) => {
    if (estado.filtroMes) return estado.filtroMes;
    const atual = toInputMonth(new Date());
    if (grupos.has(atual)) return atual;
    return [...grupos.keys()].sort().at(-1) || atual;
  };
  const mesAnterior = (mes) => {
    const [ano, numero] = mes.split('-').map(Number);
    return toInputMonth(new Date(ano, numero - 2, 1, 12));
  };

  function resumoPlanejamento(lista) {
    const resumo = { qtd: lista.length, mins: 0, diurno: 0, noturno: 0, valor: 0 };
    for (const e of lista) {
      const r = calcularEscala(e);
      resumo.mins += r.mins;
      resumo.diurno += r.minDiurno;
      resumo.noturno += r.minNoturno;
      resumo.valor += r.valorCentavos * (e.qtdPm || 1);
    }
    return resumo;
  }

  function renderPlanejamento(grupos = agruparPorMes()) {
    const mes = mesPainelAtual(grupos);
    const listaMes = grupos.get(mes) || [];
    const mesPrevio = mesAnterior(mes);
    const resumos = new Map();
    const resumir = (m) => {
      if (!resumos.has(m)) resumos.set(m, resumoPlanejamento(grupos.get(m) || []));
      return resumos.get(m);
    };
    const atual = resumir(mes);
    const anterior = resumir(mesPrevio);
    $('planningMonth').textContent = fmtMesRef(mes);
    $('planningValue').textContent = fmtMoeda(atual.valor);
    $('planningHours').textContent = `${fmtHoras(atual.mins)} · ${atual.qtd} escala${atual.qtd === 1 ? '' : 's'}`;

    /* v97: horas pagas do mês (só escalas individuais, v99) diante do limite mensal. */
    const limite = situacaoLimite(horasDoMes(listaMes, mes, calcularEscala));
    const soSecao = mesSoDeSecao(listaMes, mes);
    const textosLimite = textosLimiteHoras(limite);
    $('planningLimiteValor').textContent = textosLimite.valor;
    $('planningLimiteNota').textContent = textosLimite.nota;
    $('planningLimite').classList.toggle('is-acima', limite.excedeu);
    /* v99: mês só com escalas de mais de um PM é planejamento da seção; sem linha de horas. */
    $('planningLimite').classList.toggle('hidden', soSecao);

    const comparacao = $('planningComparison');
    comparacao.className = 'planning-comparison';
    if (!anterior.qtd) {
      comparacao.textContent = 'Sem dados do mês anterior';
    } else {
      const variacao = anterior.valor ? ((atual.valor - anterior.valor) / anterior.valor) * 100 : 0;
      const sinal = variacao > 0 ? '↑' : variacao < 0 ? '↓' : '→';
      comparacao.textContent = `${sinal} ${Math.abs(variacao).toFixed(0)}% em relação a ${fmtMesRef(mesPrevio)}`;
      comparacao.classList.add(variacao > 0 ? 'is-up' : variacao < 0 ? 'is-down' : 'is-flat');
    }

    const totalHoras = atual.diurno + atual.noturno;
    const pctDia = totalHoras ? (atual.diurno / totalHoras) * 100 : 50;
    $('planningDayBar').style.width = `${pctDia}%`;
    $('planningNightBar').style.width = `${100 - pctDia}%`;
    $('planningDayLabel').textContent = `Dia ${fmtHoras(atual.diurno)}`;
    $('planningNightLabel').textContent = `Noite ${fmtHoras(atual.noturno)}`;

    const contagens = Object.fromEntries(STATUS_ESCALA.map((status) => [status, 0]));
    listaMes.forEach((e) => { contagens[statusEscala(e)] += 1; });
    $('planningStatusGrid').innerHTML = STATUS_ESCALA.map((status) => `
      <button class="planning-status planning-status--${status}" type="button" data-status-filter="${status}">
        <strong>${contagens[status]}</strong> <span>${STATUS_INFO[status].curto}</span><span class="sr-only">. Filtrar escalas</span>
      </button>`).join('');

    let metaPercentual = null;
    const meta = estado.metasMensais[mes];
    const progresso = $('planningProgress');
    progresso.classList.toggle('hidden', !meta);
    $('btnPlanningGoal').textContent = meta ? 'Editar meta' : 'Definir meta';
    if (meta) {
      const metasAtivas = [];
      const percentuais = [];
      if (meta.valorCentavos > 0) {
        metasAtivas.push(fmtMoeda(meta.valorCentavos));
        percentuais.push((atual.valor / meta.valorCentavos) * 100);
      }
      if (meta.horas > 0) {
        metasAtivas.push(`${String(meta.horas).replace('.', ',')}h`);
        percentuais.push(((atual.mins / 60) / meta.horas) * 100);
      }
      const percentual = Math.max(0, Math.min(100, Math.min(...percentuais)));
      $('planningProgressLabel').textContent = `Meta: ${metasAtivas.join(' · ')}`;
      $('planningProgressValue').textContent = `${Math.round(percentual)}%`;
      $('planningProgressBar').style.width = `${percentual}%`;
      $('planningProgressTrack').setAttribute('aria-valuenow', String(Math.round(percentual)));
      metaPercentual = Math.round(percentual);
    }

    /* v101: resumo em uma linha acima da lista (só aparece no celular, via CSS). */
    const partes = partesResumoPlanejamento({
      mes, qtd: atual.qtd, meta: metaPercentual,
      horas: soSecao ? null : textosLimite.valor,
    });
    $('planningResumo').classList.toggle('hidden', !partes.length);
    $('planningResumo').classList.toggle('is-acima', limite.excedeu);
    $('planningResumoTexto').replaceChildren(...partes.flatMap((texto, i) => {
      const el = document.createElement(i === 1 ? 'strong' : 'span');
      el.textContent = texto;
      return i ? [' ', el] : [el];
    }));

    renderHistorico(mes, resumir);

  }

  /* Histórico dos últimos 6 meses até o mês do painel. Barras em HTML/CSS,
     sem biblioteca: altura via CSSOM (a CSP bloqueia style inline). */
  /* Sem "R$" por barra (cabe em 390px); a unidade vai no título do gráfico. */
  const reaisCompacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  const mesCurto = (mes) => {
    const [ano, numero] = mes.split('-').map(Number);
    return new Date(ano, numero - 1, 1, 12).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  };

  function renderHistorico(mesFinal, resumir = null) {
    const figura = $('planningHistory');
    if (!figura) return;
    const meses = [mesFinal];
    while (meses.length < 6) meses.unshift(mesAnterior(meses[0]));
    if (!resumir) {
      const grupos = agruparPorMes();
      resumir = (m) => resumoPlanejamento(grupos.get(m) || []);
    }
    const serie = meses.map((m) => ({ mes: m, ...resumir(m) }));
    const comDados = serie.filter((s) => s.qtd);

    /* Tendência exige ao menos dois meses com escalas. */
    figura.classList.toggle('hidden', comDados.length < 2);
    if (comDados.length < 2) return;

    const maximo = Math.max(...serie.map((s) => s.valor), 1);
    const media = comDados.reduce((s, x) => s + x.valor, 0) / comDados.length;
    $('planningHistoryAvg').textContent = `Média ${fmtMoeda(Math.round(media))}`;
    const barras = $('planningHistoryBars');
    barras.innerHTML = serie.map((s) => `
      <li class="planning-history-col${s.mes === mesFinal ? ' is-current' : ''}${s.qtd ? '' : ' is-empty'}">
        <span class="planning-history-value" aria-hidden="true">${s.qtd ? reaisCompacto.format(s.valor / 100) : '—'}</span>
        <span class="planning-history-track" aria-hidden="true"><span class="planning-history-bar"></span></span>
        <span class="planning-history-month" aria-hidden="true">${mesCurto(s.mes)}</span>
        <span class="sr-only">${fmtMesRef(s.mes)}: ${fmtMoeda(s.valor)}, ${s.qtd} escala${s.qtd === 1 ? '' : 's'}</span>
      </li>`).join('');
    barras.querySelectorAll('.planning-history-bar').forEach((el, i) => {
      el.style.height = `${(serie[i].valor / maximo) * 100}%`;
    });
  }

  function abrirMetaMensal() {
    const mes = mesPainelAtual();
    const meta = estado.metasMensais[mes] || {};
    $('planningGoalMonth').textContent = fmtMesRef(mes);
    $('planningGoalValue').value = meta.valorCentavos ? (meta.valorCentavos / 100).toFixed(2) : '';
    $('planningGoalHours').value = meta.horas || '';
    $('planningGoalClear').classList.toggle('hidden', !estado.metasMensais[mes]);
    $('dialogPlanningGoal')?.showModal();
  }

  function salvarMetaMensal() {
    const mes = mesPainelAtual();
    const valorCentavos = Math.max(0, Math.round(Number($('planningGoalValue')?.value || 0) * 100));
    const horas = Math.max(0, Math.min(744, Number($('planningGoalHours')?.value || 0)));
    if (!valorCentavos && !horas) delete estado.metasMensais[mes];
    else estado.metasMensais[mes] = { valorCentavos, horas };
    if (!salvarMetas()) return false;
    $('dialogPlanningGoal')?.close();
    renderPlanejamento();
    toast(valorCentavos || horas ? 'Meta mensal salva neste aparelho.' : 'Meta mensal removida.');
    return true;
  }

  function removerMetaMensal() {
    delete estado.metasMensais[mesPainelAtual()];
    if (!salvarMetas()) return;
    $('dialogPlanningGoal')?.close();
    renderPlanejamento();
    toast('Meta mensal removida.');
  }

  function ligarEventos() {
    on('btnPlanningGoal', 'click', abrirMetaMensal);
    on('planningToggle', 'click', () => {
      const painel = document.querySelector('.planning-panel');
      const aberto = !painel?.classList.contains('is-expanded');
      painel?.classList.toggle('is-expanded', aberto);
      $('planningToggle')?.setAttribute('aria-expanded', aberto ? 'true' : 'false');
      const texto = $('planningToggle')?.querySelector('span');
      if (texto) texto.textContent = aberto ? 'Ocultar detalhes do mês' : 'Ver detalhes do mês';
    });
    on('planningResumo', 'click', () => {
      const painel = $('planningPanel');
      painel?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      painel?.focus({ preventScroll: true });
    });
    on('planningGoalCancel', 'click', () => $('dialogPlanningGoal')?.close());
    on('planningGoalClear', 'click', removerMetaMensal);
    on('planningGoalForm', 'submit', (ev) => { ev.preventDefault(); salvarMetaMensal(); });
    on('planningStatusGrid', 'click', (ev) => {
      const btn = ev.target.closest('[data-status-filter]');
      if (!btn) return;
      estado.filtroStatus = btn.dataset.statusFilter || '';
      if ($('filtroStatus')) $('filtroStatus').value = estado.filtroStatus;
      render();
      document.querySelector('.feed')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    on('limparFiltros', 'click', () => {
      for (const id of ['filtroBusca', 'filtroMes', 'filtroOrigem', 'filtroStatus']) {
        estado[id] = '';
        if ($(id)) $(id).value = '';
      }
      render();
      $('filtroMes')?.focus({ preventScroll: true });
    });
    on('filtroMes', 'change', () => { estado.filtroMes = $('filtroMes')?.value || ''; render(); });
    on('filtroOrigem', 'change', () => { estado.filtroOrigem = $('filtroOrigem')?.value || ''; render(); });
    on('filtroStatus', 'change', () => { estado.filtroStatus = $('filtroStatus')?.value || ''; render(); });
    on('filtroBusca', 'input', () => { estado.filtroBusca = ($('filtroBusca')?.value || '').trim(); render(); });
  }

  return {
    agruparPorMes, atualizarSelectMes, renderPlanejamento, renderHistorico, mesPainelAtual,
    abrirMetaMensal, salvarMetaMensal, removerMetaMensal, ligarEventos,
  };
}
