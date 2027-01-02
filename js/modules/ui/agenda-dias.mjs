/* ==========================================================================
   Calculadora AC4 — lançar em outros dias (v79; fluxo direto na v81)
   Janela com calendário: a partir de uma escala salva (a base), o usuário toca
   nos dias. Cada dia marcado mostra a hora de início. v119: o editor do dia
   tocado fica fixo na parte de baixo da janela, junto do "Lançar" (início,
   duração e término calculado), sempre visível sem rolar; só o calendário rola
   acima dele. v138: a própria data marca e desmarca. Tocar no dia em edição o
   desmarca; tocar em outro dia marcado abre a edição dele. O segundo toque de um
   toque duplo é ignorado e o horário escolhido volta ao marcar de novo, para o
   toque sem querer não apagar nada (causa da v119). v139: "Nova escala" no celular
   abre direto aqui, sem escala de origem (base.nova); o botão Formulário leva aos
   campos que o calendário não tem (PMs, unidade, origem, texto). A regra (conflito,
   vigência, geração) fica em ../lote.mjs; aqui só a interface.
   Estado só via `estado`.
   ========================================================================== */
import { hojeGoias } from '../goias.mjs?v=140';
import { LIMITE_LOTE, baseNovaEscala, duracaoMinutos, escalaDoDia, escalasPrevia, gerarEscalasLote, lerRascunhoLote, ocupacaoPorDia, situacaoDoDia, somarEscalas, validarLote } from '../lote.mjs?v=140';
import { fmtHoras, fmtMoeda, parseDateTimeLocal } from '../formato.mjs?v=140';
import { prepararDetectorConflitos } from '../persistencia.mjs?v=140';
import { mesDaEscala, mesesAcimaDoLimite, perguntaLimite } from '../limite-horas.mjs?v=140';

const MESES_NAVEGACAO = 3;
const CHAVE_RASCUNHO_LOTE = 'pmgoRascunhoLote';
const fmtMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const fmtNomeMes = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/* Atalhos do editor do dia (v119). Não restringem: "Outro"/"Outra" aceitam qualquer valor. */
const INICIOS_RAPIDOS = ['07:00', '08:00', '18:00', '19:00'];
const DURACOES_RAPIDAS = [12, 14, 24];
/* v138: toques mais próximos que isto, no mesmo dia ou no mesmo ponto, são um toque duplo. */
const TOQUE_DUPLO_MS = 350;
const TOQUE_DUPLO_PX = 24;

const doisDigitos = (n) => String(n).padStart(2, '0');
const chaveData = (a, m, d) => `${a}-${doisDigitos(m + 1)}-${doisDigitos(d)}`;
const indiceMes = (a, m) => a * 12 + m;
/** "18:00" → "18h"; "06:30" → "06h30". */
const horaCurta = (hhmm) => (hhmm.slice(3) === '00' ? `${hhmm.slice(0, 2)}h` : `${hhmm.slice(0, 2)}h${hhmm.slice(3)}`);
/** 1440 → "24h"; 839 → "13h59". */
const duracaoTexto = (min) => `${Math.floor(min / 60)}h${min % 60 ? doisDigitos(min % 60) : ''}`;

/**
 * Cria a janela "Lançar em outros dias".
 * @param {Object} ctx Dependências de app.js: $, on, estado, toast, salvar, render, haptic,
 *   clonarEscalas, aposProximoPaint, desfazerLancamento, agendarEscalas, temRascunho,
 *   abrirFormulario(intervalo|null) e aposLancarNova.
 * @returns {{abrir:Function, abrirNova:Function, fechar:Function, recuperar:Function, ligarEventos:Function}}
 */
export function criarAgendaDias(ctx) {
  const { $, on, estado, toast, dialogConfirmar, salvar, render, haptic, clonarEscalas, desfazerLancamento, agendarEscalas, calcularEscala,
    temRascunho, abrirFormulario, aposLancarNova } = ctx;

  let base = null;
  let mesBase = 0;            // índice ano*12+mês do mês da base
  let mesAtual = 0;           // índice do mês exibido
  const marcados = new Map(); // data → horário trocado (ou null = horário da base)
  const desmarcados = new Map(); // v138: data → horário que o dia tinha ao ser desmarcado
  let ultimoToque = null;     // v138: { data, t, x, y } do último toque na grade
  let selecionado = null;     // dia mostrado no editor
  let resultado = null;       // v82: { escalas, desfazer } depois de lançar
  let campoHoraAberto = false; // v119: "Outro" início aberto no dia selecionado
  let campoFimAberto = false;  // v119: "Outra" duração (término) aberta

  let brutoRascunho = null;    // v129: dias marcados guardados neste aparelho
  let avisoStorage = false;

  /* v129: guarda os dias a cada mudança (não depende do unload no iPhone).
     Não cria escala; fechar a janela ou lançar apaga. */
  function guardarRascunho() {
    if (!marcados.size) { apagarRascunho(); return; }
    const novo = JSON.stringify({ versao: 1, base: { id: base.id, inicio: base.inicio, fim: base.fim, ...(base.nova ? { nova: true } : {}) },
      dias: [...marcados], selecionado, mes: mesAtual });
    if (novo === brutoRascunho) return;
    try {
      localStorage.setItem(CHAVE_RASCUNHO_LOTE, novo);
      brutoRascunho = novo;
      avisoStorage = false;
    } catch {
      if (!avisoStorage) setAviso('Não foi possível guardar os dias neste aparelho. Lance antes de fechar.');
      avisoStorage = true;
    }
  }

  function apagarRascunho() {
    if (brutoRascunho === null) return;
    try { if (localStorage.getItem(CHAVE_RASCUNHO_LOTE) === brutoRascunho) localStorage.removeItem(CHAVE_RASCUNHO_LOTE); }
    catch { /* dia já lançado reaparece como ocupado e não é lançado de novo */ }
    brutoRascunho = null;
  }

  const textoEscalas = (n) => `${n} ${n === 1 ? 'escala' : 'escalas'}`;
  /* v120: sem dia marcado, o rodapé orienta o primeiro passo em vez de "0 dias marcados". */
  const textoContador = (n) => (n ? `${n} ${n === 1 ? 'dia marcado' : 'dias marcados'}` : 'Toque nos dias da escala');
  const setAviso = (msg = '') => { if ($('loteAviso')) $('loteAviso').textContent = msg; };
  const diasDoLote = () => [...marcados.keys()].sort().map((data) => ({ data, ...(marcados.get(data) ? { horario: marcados.get(data) } : {}) }));
  const rotuloDia = (data) => {
    const [a, m, d] = data.split('-').map(Number);
    return `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()]} ${doisDigitos(d)}/${doisDigitos(m)}`;
  };
  const horarioDe = (data) => marcados.get(data) || undefined;
  const horarioAtual = (data) => marcados.get(data) || { hora: base.inicio.slice(11, 16), duracaoMin: duracaoMinutos(base) };
  const botaoDia = (data) => $('loteGrade')?.querySelector(`.lote-dia[data-data="${data}"]`);

  /* v136: escalas já lançadas em cima de um horário, por extenso ("Sex 08/01 18:00 → Sáb 09/01 08:00"). */
  const textoIntervalo = ({ inicio, fim }) =>
    `${rotuloDia(inicio.slice(0, 10))} ${inicio.slice(11, 16)} → ${rotuloDia(fim.slice(0, 10))} ${fim.slice(11, 16)}`;
  const lancadasEm = (data, horario, detectar) => {
    const { duplicadas, sobrepostas } = detectar(escalaDoDia(base, data, horario));
    return [...duplicadas, ...sobrepostas];
  };

  /** Problemas do lote por data (validarLote) — recalculado a cada mudança. */
  function problemasPorData(detectar) {
    const { ok, problemas } = validarLote(estado.escalas, base, diasDoLote(), detectar);
    return { ok, mapa: new Map(problemas.filter((p) => p.data).map((p) => [p.data, p.motivo])) };
  }

  function renderGrade(mapa, detectar) {
    const grade = $('loteGrade');
    if (!grade || !base) return;
    const ano = Math.floor(mesAtual / 12);
    const mes = mesAtual % 12;
    const primeiro = new Date(ano, mes, 1);
    $('loteMes').textContent = fmtMes.format(primeiro);
    $('lotePrev').disabled = mesAtual <= mesBase - MESES_NAVEGACAO;
    $('loteNext').disabled = mesAtual >= mesBase + MESES_NAVEGACAO;
    const chaveHoje = hojeGoias();
    const ocupacao = ocupacaoPorDia(estado.escalas);
    let temLancada = false;
    const fragmento = document.createDocumentFragment();
    const vazios = (primeiro.getDay() + 6) % 7;
    for (let i = 0; i < vazios; i++) {
      const vazio = document.createElement('span');
      vazio.className = 'lote-vazio';
      fragmento.appendChild(vazio);
    }
    const diasNoMes = new Date(ano, mes + 1, 0).getDate();
    for (let d = 1; d <= diasNoMes; d++) {
      const data = chaveData(ano, mes, d);
      const marcado = marcados.has(data);
      const s = situacaoDoDia(estado.escalas, base, data, undefined, detectar);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lote-dia';
      btn.dataset.data = data;
      const num = document.createElement('span');
      num.className = 'lote-dia-num';
      num.textContent = String(d);
      btn.appendChild(num);
      btn.setAttribute('aria-pressed', marcado ? 'true' : 'false');
      /* v136: vermelho = já tem escala lançada. Mostra a hora dela; se só termina
         neste dia, mostra até quando vai. */
      const ocupado = ocupacao.get(data);
      if (ocupado) {
        temLancada = true;
        btn.classList.add(ocupado.inicios.length ? 'is-lancada' : 'is-continua');
      }
      if (marcado) {
        const hora = document.createElement('span');
        hora.className = 'lote-dia-hora';
        hora.textContent = horaCurta(horarioAtual(data).hora);
        btn.appendChild(hora);
        if (mapa.has(data)) btn.classList.add('is-problema');
      } else if (s.estado === 'base' || s.estado === 'fora-vigencia') {
        btn.setAttribute('aria-disabled', 'true');
        btn.title = s.motivo;
        btn.classList.add(s.estado === 'base' ? 'is-base' : 'is-bloqueado');
        /* v120: o dia da escala de origem mostra a hora dela, como os dias marcados. */
        if (s.estado === 'base') {
          const hora = document.createElement('span');
          hora.className = 'lote-dia-hora';
          hora.textContent = horaCurta(base.inicio.slice(11, 16));
          btn.appendChild(hora);
          btn.setAttribute('aria-label', `${d}, escala de origem às ${base.inicio.slice(11, 16)}`);
        }
      } else if (s.estado === 'ocupado') {
        btn.title = s.motivo;
        btn.classList.add('is-ocupado');
      }
      if (ocupado && !marcado && s.estado !== 'base') {
        const hora = document.createElement('span');
        hora.className = 'lote-dia-hora';
        hora.setAttribute('aria-hidden', 'true');
        const ate = ocupado.ate === '24:00' ? '24h' : ocupado.ate && horaCurta(ocupado.ate);
        hora.textContent = ocupado.inicios.length ? horaCurta(ocupado.inicios[0]) : `→${ate}`;
        btn.appendChild(hora);
      }
      if (ocupado && s.estado !== 'base') {
        const leitura = document.createElement('span');
        leitura.className = 'sr-only';
        leitura.textContent = ocupado.inicios.length
          ? `, já tem escala lançada às ${ocupado.inicios.join(' e ')}`
          : `, escala do dia anterior até ${ocupado.ate}`;
        btn.appendChild(leitura);
      }
      if (data === selecionado) {
        btn.classList.add('is-selecionado');
        btn.setAttribute('aria-current', 'date');
      }
      if (data === chaveHoje) btn.classList.add('is-hoje');
      fragmento.appendChild(btn);
    }
    grade.replaceChildren(fragmento);
    $('loteLegenda')?.classList.toggle('hidden', !temLancada);
  }

  function renderEditor(mapa, detectar) {
    const painel = $('loteDiaPainel');
    if (!painel) return;
    painel.classList.toggle('hidden', !selecionado);
    if (!selecionado) return;
    const marcado = marcados.has(selecionado);
    $('loteDiaTitulo').textContent = `Editando ${rotuloDia(selecionado)}`;
    const desmarcar = $('loteDesmarcar');
    if (desmarcar) {
      desmarcar.textContent = marcado ? 'Desmarcar' : 'Cancelar';
      desmarcar.setAttribute('aria-label', `${marcado ? 'Desmarcar' : 'Cancelar'} ${rotuloDia(selecionado)}`);
    }
    const lancadas = lancadasEm(selecionado, horarioDe(selecionado), detectar);
    $('loteDiaProblema').textContent = lancadas.length
      ? `Já lançada: ${textoIntervalo(lancadas[0])}${lancadas.length > 1 ? ` e mais ${lancadas.length - 1}` : ''}. Escolha outro horário.`
      : (mapa.get(selecionado) || '');
    const { inicio, fim } = escalaDoDia(base, selecionado, horarioDe(selecionado));
    const hora = inicio.slice(11, 16);
    const duracao = horarioAtual(selecionado).duracaoMin;
    const horaRapida = INICIOS_RAPIDOS.includes(hora);
    const duracaoRapida = DURACOES_RAPIDAS.some((h) => h * 60 === duracao);
    /* Os campos sempre refletem o estado do dia: nenhuma renderização apaga a escolha. */
    $('loteHora').value = hora;
    $('loteFimData').value = fim.slice(0, 10);
    $('loteFimHora').value = fim.slice(11, 16);
    $('loteDiaConferencia').textContent =
      `${rotuloDia(inicio.slice(0, 10))} ${hora} → ${rotuloDia(fim.slice(0, 10))} ${fim.slice(11, 16)} · ${duracaoTexto(duracao)}`;
    painel.querySelectorAll('[data-inicio]').forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.inicio === hora)));
    painel.querySelectorAll('.lote-dur[data-horas]').forEach((chip) =>
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.horas) * 60 === duracao)));
    /* v136: atalho que cairia em cima de escala já lançada fica vermelho, mas continua tocável. */
    const sinalizar = (chip, horario) => {
      const ocupado = lancadasEm(selecionado, horario, detectar).length > 0;
      chip.classList.toggle('is-lancada', ocupado);
      if (ocupado) chip.title = 'Já existe escala neste horário.';
      else chip.removeAttribute('title');
    };
    painel.querySelectorAll('[data-inicio]').forEach((chip) => sinalizar(chip, { hora: chip.dataset.inicio, duracaoMin: duracao }));
    painel.querySelectorAll('.lote-dur[data-horas]').forEach((chip) => sinalizar(chip, { hora, duracaoMin: Number(chip.dataset.horas) * 60 }));
    const outro = $('loteOutroInicio');
    const mostrarHora = campoHoraAberto || !horaRapida;
    outro.setAttribute('aria-pressed', String(!horaRapida));
    outro.setAttribute('aria-expanded', String(mostrarHora));
    outro.textContent = horaRapida ? 'Outro' : horaCurta(hora);
    $('loteCampoHora').classList.toggle('hidden', !mostrarHora);
    const outra = $('loteOutraDuracao');
    const mostrarFim = campoFimAberto || !duracaoRapida;
    outra.setAttribute('aria-pressed', String(!duracaoRapida));
    outra.setAttribute('aria-expanded', String(mostrarFim));
    outra.textContent = duracaoRapida ? 'Outra' : duracaoTexto(duracao);
    $('loteCampoFim').classList.toggle('hidden', !mostrarFim);
  }

  /* v137: um valor só no rodapé (pedido do gestor): o total do mês exibido, já com
     as escalas lançadas e os dias marcados. Não muda ao lançar. */
  function totalDoMes(escalas) {
    const ano = Math.floor(mesAtual / 12);
    const mes = mesAtual % 12;
    const chaveMes = `${ano}-${doisDigitos(mes + 1)}`;
    return {
      rotulo: `Total de ${fmtNomeMes.format(new Date(ano, mes, 1))}`,
      ...somarEscalas(escalas.filter((e) => mesDaEscala(e) === chaveMes), calcularEscala),
    };
  }

  function renderTotais() {
    const t = totalDoMes([...estado.escalas, ...escalasPrevia(base, diasDoLote())]);
    if ($('loteMesRotulo')) $('loteMesRotulo').textContent = t.rotulo;
    if ($('loteTotalHoras')) $('loteTotalHoras').textContent = fmtHoras(t.mins);
    if ($('loteTotalValor')) $('loteTotalValor').textContent = fmtMoeda(t.valorCentavos);
  }

  /* Abre o seletor nativo ainda dentro do toque (Android/iPhone); sem suporte, só foca. */
  function abrirSeletor(input) {
    if (!input) return;
    input.focus({ preventScroll: true });
    try { input.showPicker?.(); } catch { /* sem showPicker: o foco basta */ }
  }

  /* v82: depois de lançar, a janela mostra o resultado (agenda / desfazer / concluir). */
  function mostrarEtapaResultado(ativo) {
    ['loteCalendario', 'loteDock', 'loteAviso'].forEach((id) => $(id)?.classList.toggle('hidden', ativo));
    $('loteBase')?.classList.toggle('hidden', ativo || !!base?.nova);
    $('loteFormulario')?.classList.toggle('hidden', ativo || !base?.nova);
    $('loteResultado')?.classList.toggle('hidden', !ativo);
  }

  function renderTudo() {
    if (!base) return;
    const detectar = prepararDetectorConflitos(estado.escalas);
    const { ok, mapa } = problemasPorData(detectar);
    /* A grade é recriada: o foco de teclado volta ao mesmo dia. */
    const ativo = document.activeElement;
    const focoNaGrade = ativo?.classList?.contains('lote-dia') ? ativo.dataset.data : null;
    renderGrade(mapa, detectar);
    if (focoNaGrade) botaoDia(focoNaGrade)?.focus({ preventScroll: true });
    renderEditor(mapa, detectar);
    /* O editor pode crescer ("Outro"/"Outra"): o dia em edição continua à vista. */
    if (selecionado) botaoDia(selecionado)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    if ($('loteContador')) {
      $('loteContador').textContent = textoContador(marcados.size);
      /* O botão Lançar já diz quantas: a contagem fica só para o leitor de tela. */
      $('loteContador').classList.toggle('sr-only', marcados.size > 0);
    }
    renderTotais();
    const lancar = $('loteLancar');
    if (lancar) {
      lancar.textContent = marcados.size ? `Lançar ${textoEscalas(marcados.size)}` : 'Lançar';
      lancar.disabled = !ok;
    }
    guardarRascunho();
  }

  /* v138: marcar e desmarcar abrem e fecham o editor e a grade muda de lugar; por isso o
     segundo toque conta pelo ponto do dedo também, não só pelo dia. Clique sem ponteiro
     (teclado, detail 0) compara só o dia. */
  function ehToqueDuplo(data, ev) {
    const antes = ultimoToque;
    ultimoToque = { data, t: ev.timeStamp, x: ev.clientX, y: ev.clientY };
    if (!antes || ev.timeStamp - antes.t > TOQUE_DUPLO_MS) return false;
    return antes.data === data ||
      (ev.detail > 0 && Math.hypot(ev.clientX - antes.x, ev.clientY - antes.y) <= TOQUE_DUPLO_PX);
  }

  function tocarDia(btn, ev) {
    const data = btn.dataset.data;
    if (ehToqueDuplo(data, ev)) return;
    if (btn.getAttribute('aria-disabled') === 'true') { setAviso(btn.title); return; }
    setAviso();
    if (selecionado !== data) { campoHoraAberto = false; campoFimAberto = false; }
    if (selecionado === data) { desmarcarSelecionado(); return; }
    const horario = desmarcados.get(data) || null;
    if (marcados.has(data)) {
      selecionado = data; // abre a edição; tocar de novo desmarca
    } else if (situacaoDoDia(estado.escalas, base, data, horario || undefined).estado === 'ocupado') {
      selecionado = data; // não marca: o editor oferece outro horário
    } else {
      if (marcados.size >= LIMITE_LOTE) { setAviso(`Limite de ${LIMITE_LOTE} dias por lote.`); return; }
      marcados.set(data, horario);
      selecionado = data;
    }
    haptic(8);
    renderTudo();
  }

  /* Pelo toque na data em edição (v138) ou pelo botão do editor. */
  function desmarcarSelecionado() {
    if (!selecionado) return;
    const dia = selecionado;
    if (marcados.get(dia)) desmarcados.set(dia, marcados.get(dia));
    marcados.delete(dia);
    selecionado = null;
    campoHoraAberto = false;
    campoFimAberto = false;
    setAviso();
    haptic(8);
    renderTudo();
  }

  function mudarMes(delta) {
    const alvo = mesAtual + delta;
    if (alvo < mesBase - MESES_NAVEGACAO || alvo > mesBase + MESES_NAVEGACAO) return;
    mesAtual = alvo;
    renderTudo();
  }

  /* ------------------------------------------------ troca de horário do dia */
  function trocarHorario({ hora, duracaoMin }) {
    if (!selecionado) return;
    if (!marcados.has(selecionado) && marcados.size >= LIMITE_LOTE) { setAviso(`Limite de ${LIMITE_LOTE} dias por lote.`); return; }
    const atual = horarioAtual(selecionado);
    /* Campo Início apagado = sem mudança (v80, M2). Só o dia selecionado muda. */
    marcados.set(selecionado, { hora: hora || atual.hora, duracaoMin: duracaoMin ?? atual.duracaoMin });
    setAviso();
    haptic(8);
    renderTudo();
  }

  function trocarTermino(valor) {
    if (!selecionado) return;
    const hora = horarioAtual(selecionado).hora;
    const inicio = parseDateTimeLocal(`${selecionado}T${hora}`);
    const fim = parseDateTimeLocal(valor);
    const duracaoMin = inicio && fim ? Math.round((fim - inicio) / 60000) : 0;
    if (duracaoMin <= 0) { setAviso('O término precisa ser depois do início.'); renderTudo(); return; }
    trocarHorario({ hora, duracaoMin });
  }

  /* ------------------------------------------------------------ lançamento */
  async function lancar() {
    const dlg = $('dialogLote');
    const btn = $('loteLancar');
    if (!base || !dlg?.open || btn?.disabled) return;
    if (btn) btn.disabled = true;
    const dias = diasDoLote();
    const detectar = prepararDetectorConflitos(estado.escalas);
    const ocupados = dias.filter(({ data, horario }) => situacaoDoDia(estado.escalas, base, data, horario, detectar).estado !== 'livre');
    if (ocupados.length) {
      ocupados.forEach(({ data }) => marcados.delete(data));
      if (ocupados.some(({ data }) => data === selecionado)) selecionado = null;
      setAviso(`${ocupados.length === 1 ? '1 dia saiu' : `${ocupados.length} dias saíram`} do lote porque já tem escala no horário. Confira e toque em Lançar de novo.`);
      renderTudo();
      return;
    }
    if (!validarLote(estado.escalas, base, dias, detectar).ok) { renderTudo(); return; }
    const novas = gerarEscalasLote(base, dias);
    /* v98: mesmo aviso do formulário antes de o mês passar do limite de horas. */
    const acima = mesesAcimaDoLimite(estado.escalas, novas, calcularEscala);
    if (acima.length) {
      const ok = await dialogConfirmar(perguntaLimite(acima, novas.length), { textoOk: 'Continuar', perigoso: false });
      if (!ok || !base || !dlg.open) { renderTudo(); return; }
    }
    const antes = clonarEscalas();
    estado.escalas.push(...novas);
    if (!salvar()) { estado.escalas = antes; render(); renderTudo(); return; }
    const ids = new Set(novas.map((e) => e.id));
    const eraNova = base.nova;
    base = null;
    apagarRascunho();
    marcados.clear();
    selecionado = null;
    campoHoraAberto = false;
    campoFimAberto = false;
    haptic([10, 30, 10]);
    render();
    const desfazer = () => desfazerLancamento(ids);
    const texto = `${textoEscalas(novas.length)} ${novas.length === 1 ? 'lançada' : 'lançadas'}.`;
    resultado = { escalas: novas, desfazer };
    $('loteResultadoTexto').textContent = texto;
    const t = totalDoMes(estado.escalas);
    $('loteResultadoTotal').textContent = `${t.rotulo}: ${fmtHoras(t.mins)} · ${fmtMoeda(t.valorCentavos)}`;
    mostrarEtapaResultado(true);
    toast(texto, { acao: { rotulo: 'Desfazer', fn: desfazer } });
    if (eraNova) aposLancarNova();
  }

  /* v129: reabre o calendário que ficou no meio quando o app foi fechado. */
  function recuperar() {
    let bruto = null;
    try { bruto = localStorage.getItem(CHAVE_RASCUNHO_LOTE); } catch { return false; }
    if (!bruto) return false;
    brutoRascunho = bruto;
    const r = lerRascunhoLote(bruto, estado.escalas);
    if (!r) { apagarRascunho(); return false; }
    abrirCom(r.base, r);
    setAviso('Dias recuperados. Confira e toque em Lançar.');
    return true;
  }

  function abrir(idBase) {
    const escala = estado.escalas.find((e) => String(e.id) === String(idBase));
    if (escala) abrirCom(escala);
  }

  /** v139: "Nova escala" no celular, sem passar pelo formulário. */
  function abrirNova() {
    if (!$('dialogLote')?.open) abrirCom(baseNovaEscala(estado.escalas, hojeGoias()));
  }

  /* Do calendário para o formulário: leva o dia em edição (ou o primeiro marcado). O
     formulário lança uma escala por vez; se outros dias se perderiam, pergunta antes. */
  async function irParaFormulario() {
    if (!base?.nova) return;
    const comRascunho = temRascunho();
    const dia = comRascunho ? null : (selecionado || [...marcados.keys()].sort()[0] || null);
    const perdidos = [...marcados.keys()].filter((data) => data !== dia).length;
    if (perdidos) {
      const ok = await dialogConfirmar(
        `${perdidos === 1 ? '1 dia marcado será desmarcado' : `${perdidos} dias marcados serão desmarcados`}. Abrir o formulário?`,
        { textoOk: 'Abrir' });
      if (!ok || !base?.nova || !$('dialogLote')?.open) return;
    }
    const intervalo = dia ? escalaDoDia(base, dia, horarioDe(dia)) : null;
    fechar();
    abrirFormulario(intervalo);
  }

  function abrirCom(origem, recuperado = null) {
    const dlg = $('dialogLote');
    if (!dlg) return;
    base = origem;
    marcados.clear();
    desmarcados.clear();
    ultimoToque = null;
    selecionado = null;
    resultado = null;
    campoHoraAberto = false;
    campoFimAberto = false;
    mostrarEtapaResultado(false);
    setAviso();
    const ini = parseDateTimeLocal(base.inicio);
    mesBase = indiceMes(ini.getFullYear(), ini.getMonth());
    mesAtual = mesBase;
    if (recuperado) {
      recuperado.dias.forEach(([data, horario]) => marcados.set(data, horario));
      selecionado = recuperado.selecionado;
      mesAtual = Math.min(mesBase + MESES_NAVEGACAO, Math.max(mesBase - MESES_NAVEGACAO, recuperado.mes));
    }
    if ($('loteTitulo')) $('loteTitulo').textContent = base.nova ? 'Nova escala AC4' : 'Lançar em outros dias';
    if ($('loteFormulario')) $('loteFormulario').textContent = temRascunho() ? 'Rascunho' : 'Formulário';
    if ($('loteBase')) {
      /* v120: texto curto que cabe inteiro em 320 px (antes era cortado com reticências). */
      $('loteBase').textContent = `Base: ${rotuloDia(base.inicio.slice(0, 10))} · ${base.inicio.slice(11, 16)} → ${base.fim.slice(11, 16)} · ${duracaoTexto(duracaoMinutos(base))}`;
    }
    renderTudo();
    if ($('loteRolagem')) $('loteRolagem').scrollTop = 0;
    if (!dlg.open) dlg.showModal();
  }

  function fechar() {
    $('dialogLote')?.close();
  }

  function ligarEventos() {
    on('loteFechar', 'click', fechar);
    on('loteFormulario', 'click', irParaFormulario);
    /* `close` chega depois: se a janela já reabriu, o rascunho é da nova. */
    on('dialogLote', 'close', () => { if (!$('dialogLote').open) apagarRascunho(); });
    on('lotePrev', 'click', () => mudarMes(-1));
    on('loteNext', 'click', () => mudarMes(1));
    on('loteGrade', 'click', (ev) => {
      const btn = ev.target.closest('.lote-dia');
      if (btn) tocarDia(btn, ev);
    });
    /* O botão some com o editor: o foco vai para o dia. No toque na data não precisa, e o
       contorno de foco faria o dia parecer ainda marcado. */
    on('loteDesmarcar', 'click', () => {
      const dia = selecionado;
      desmarcarSelecionado();
      if (dia) botaoDia(dia)?.focus({ preventScroll: true });
    });
    document.querySelectorAll('#loteDiaPainel [data-inicio]').forEach((chip) => {
      chip.addEventListener('click', () => { campoHoraAberto = false; trocarHorario({ hora: chip.dataset.inicio }); });
    });
    document.querySelectorAll('#loteDiaPainel .lote-dur[data-horas]').forEach((chip) => {
      chip.addEventListener('click', () => { campoFimAberto = false; trocarHorario({ duracaoMin: Number(chip.dataset.horas) * 60 }); });
    });
    on('loteOutroInicio', 'click', () => {
      if (!selecionado) return;
      campoHoraAberto = true;
      renderTudo();
      abrirSeletor($('loteHora'));
    });
    on('loteOutraDuracao', 'click', () => {
      if (!selecionado) return;
      campoFimAberto = true;
      renderTudo();
      abrirSeletor($('loteFimHora'));
    });
    /* `change`, não `input`: no iPhone a roda do seletor dispara `input` a cada giro. */
    on('loteHora', 'change', () => trocarHorario({ hora: $('loteHora').value }));
    const mudouTermino = () => {
      if ($('loteFimData').value && $('loteFimHora').value) trocarTermino(`${$('loteFimData').value}T${$('loteFimHora').value}`);
    };
    on('loteFimData', 'change', mudouTermino);
    on('loteFimHora', 'change', mudouTermino);
    on('loteLancar', 'click', lancar);
    on('loteAddAgenda', 'click', () => {
      const escalas = resultado?.escalas.filter((n) => estado.escalas.some((e) => e.id === n.id)) || [];
      fechar();
      if (escalas.length) agendarEscalas(escalas);
    });
    on('loteDesfazer', 'click', () => { resultado?.desfazer(); resultado = null; fechar(); });
    on('loteConcluir', 'click', () => { resultado = null; fechar(); });
  }

  return { abrir, abrirNova, fechar, recuperar, ligarEventos };
}
