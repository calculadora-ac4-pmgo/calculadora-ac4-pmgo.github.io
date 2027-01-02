/* ==========================================================================
   Calculadora AC4 — lista de escalas lançadas (v130; antes em app.js e formulario.mjs)
   Desenha a lista (tabela no computador, cards no celular) e trata as ações de
   cada escala: duplicar, remover com desfazer, limpar tudo, mudar situação e
   abrir edição, agenda, lote e explicação do valor. Estado só via `estado`.
   ========================================================================== */
import {
  fmtMoeda, fmtHoras, fmtData, fmtDiaSemana, fmtHora, parseDateTimeLocal, toInputLocal, escapeHTML,
} from '../formato.mjs?v=137';
import { labelOrigem } from '../calculo.mjs?v=137';
import { STATUS_ESCALA, gerarIdEscala } from '../persistencia.mjs?v=137';
import { STATUS_INFO, statusEscala, botoesAcaoHTML, seletorStatusHTML, cardEscalaHTML } from '../templates.mjs?v=137';

/**
 * Cria a lista de escalas.
 * @param {Object} ctx Dependências de app.js: $, on, estado, toast, dialogConfirmar, haptic, salvar,
 *   render, clonarEscalas, isMobileViewport, editarEscala, cancelarEdicao, agendarEscalaItem,
 *   abrirLote, explicarValor, enviarValor, PASSO_LISTA.
 * @returns {Object} Funções públicas da área, incluindo ligarEventos().
 */
export function criarListaEscalas(ctx) {
  const { $, on, estado, toast, dialogConfirmar, haptic, salvar, render, clonarEscalas, isMobileViewport,
    editarEscala, cancelarEdicao, agendarEscalaItem, abrirLote, explicarValor, enviarValor, PASSO_LISTA } = ctx;

  /**
   * Desenha as escalas já filtradas; mostra as mais recentes, até `estado.limiteLista`.
   * @param {Array<{e:Object, r:Object}>} lista Escala e resultado de calcularEscala(e).
   * @param {{filtrosAtivos:boolean, totMins:number, totValor:number}} resumo Totais de todas elas.
   */
  function renderLista(lista, { filtrosAtivos, totMins, totValor }) {
    const visiveis = lista.slice(-estado.limiteLista);
    const ocultas = lista.length - visiveis.length;
    const container = $('listaEscalas');
    if (!lista.length) {
      /* No celular o formulário abre pelo botão Nova escala; no computador ele já está ao lado (v90). */
      const celular = isMobileViewport();
      const msg = filtrosAtivos
        ? 'Nenhuma escala corresponde aos filtros. Ajuste a busca ou o período.'
        : (celular ? 'Toque em Nova escala para lançar a primeira.' : 'Use o formulário Lançar escala para começar.');
      const botaoNova = !filtrosAtivos && celular
        ? '<button type="button" class="btn btn-primary empty-state-acao" data-acao-vazia="nova-escala">Nova escala</button>'
        : '';
      container.innerHTML = `
        <div class="empty-state">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>
          </svg>
          <h3>${filtrosAtivos ? 'Nenhum resultado' : 'Nenhuma escala lançada'}</h3>
          <p>${escapeHTML(msg)}</p>
          ${botaoNova}
        </div>`;
      return;
    }

    let html = `
      <div class="table-wrap">
        <table class="escala-table">
          <thead><tr>
            <th>Dia</th><th>Data</th><th>Início</th><th>Término</th>
            <th>Tipo</th><th>Situação</th><th>Horas</th><th>Valor</th><th>Ações</th>
          </tr></thead>
          <tbody>`;

    visiveis.forEach(({ e, r }) => {
      const qtd = e.qtdPm || 1;
      const valorTotal = r.valorCentavos * qtd;
      const tipoChips = [];
      if (r.minVermelha > 0) tipoChips.push('<span class="chip chip-red">Vermelha</span>');
      if (r.minVermelha < r.mins) tipoChips.push('<span class="chip chip-blue">Azul</span>');
      tipoChips.push(r.minNoturno > 0
        ? `<span class="chip chip-night">${fmtHoras(r.minNoturno)} noturno</span>`
        : '<span class="chip chip-day">Diurno</span>');
      if (qtd > 1) tipoChips.push(`<span class="chip chip-neutral">${qtd} PMs</span>`);
      tipoChips.push(`<span class="chip chip-origem">${escapeHTML(labelOrigem(e.origem))}</span>`);

      const fimStr = fmtData(e.inicio) === fmtData(e.fim) ? fmtHora(e.fim) : `${fmtData(e.fim)} ${fmtHora(e.fim)}`;
      const unidadeTexto = e.descricao && e.descricao !== 'Escala AC4' ? e.descricao : '-';
      const unidadeNota = `<span class="table-note">Unidade: ${escapeHTML(unidadeTexto)}</span>`;

      html += `
        <tr>
          <td data-label="Dia">${fmtDiaSemana(e.inicio)}</td>
          <td data-label="Data">${fmtData(e.inicio)}${unidadeNota}</td>
          <td data-label="Início">${fmtHora(e.inicio)}</td>
          <td data-label="Término">${fimStr}</td>
          <td data-label="Tipo"><div class="chips">${tipoChips.join('')}</div></td>
          <td data-label="Situação">${seletorStatusHTML(e, 'table-status')}</td>
          <td data-label="Horas">${fmtHoras(r.mins)}</td>
          <td data-label="Valor" class="value-cell"><button type="button" class="valor-btn" data-acao="explicar" data-id="${escapeHTML(String(e.id))}" title="Ver como o valor foi calculado">${fmtMoeda(valorTotal)}</button>${qtd > 1 ? `<span class="table-note">${fmtMoeda(r.valorCentavos)}/PM</span>` : ''}</td>
          <td data-label="Ações">${botoesAcaoHTML(e.id)}</td>
        </tr>`;
    });
    html += '</tbody>';
    if (lista.length > 1) {
      html += `
        <tfoot>
          <tr class="table-total-row">
            <td colspan="6">Total geral (${lista.length} escalas)</td>
            <td>${fmtHoras(totMins)}</td>
            <td class="value-cell">${fmtMoeda(totValor)}</td>
            <td></td>
          </tr>
        </tfoot>`;
    }
    html += '</table></div>';

    /* Cards enxutos (mobile) — vêm antes da tabela no DOM; CSS mostra um ou
       outro conforme a largura. Mesma fonte de dados, sem tocar no desktop. */
    const cardsMobile = `<div class="escala-cards" role="list" aria-label="Escalas lançadas">${visiveis.map(({ e, r }) => cardEscalaHTML(e, r)).join('')}</div>`;
    const anteriores = ocultas
      ? `<div class="lista-anteriores">
          <button class="btn btn-outline btn-sm" data-acao="anteriores" type="button">Mostrar ${Math.min(ocultas, PASSO_LISTA)} escalas anteriores</button>
          <span>${ocultas} escala${ocultas === 1 ? '' : 's'} mais antiga${ocultas === 1 ? '' : 's'} fora da lista · os totais incluem todas</span>
        </div>`
      : '';
    container.innerHTML = anteriores + cardsMobile + html;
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

  /**
   * "Desfazer" de um lançamento de várias escalas (outros dias, repetir a semana).
   * @param {Set<string>} ids Escalas lançadas; as que já saíram da lista são ignoradas.
   */
  function desfazerLancamento(ids) {
    const restantes = estado.escalas.filter((e) => !ids.has(e.id));
    if (restantes.length === estado.escalas.length) return;
    const antes = clonarEscalas();
    estado.escalas = restantes;
    if (!salvar()) { estado.escalas = antes; render(); return; }
    /* Escala removida não pode continuar em edição (v80, M1). */
    if (estado.editandoId !== null && ids.has(estado.editandoId)) cancelarEdicao();
    render();
  }

  function ligarEventos() {
    on('btnClearAll', 'click', limparTudo);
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
      else if (btn.dataset.acao === 'enviar')    enviarValor(id);
    });
    on('listaEscalas', 'change', (ev) => {
      const select = ev.target.closest('[data-status-id]');
      if (select) atualizarStatusEscala(select.dataset.statusId, select.value);
    });
  }

  return {
    renderLista, duplicarEscala, removerEscala, limparTudo, atualizarStatusEscala, desfazerLancamento, ligarEventos,
  };
}
