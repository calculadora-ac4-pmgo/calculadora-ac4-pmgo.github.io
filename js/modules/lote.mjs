/* ==========================================================================
   Calculadora AC4 — lançamento em lote (v79)
   Regra pura de "Lançar em outros dias": a partir de uma escala base, gera as
   escalas dos dias marcados (mesma hora e duração, ou horário trocado por dia),
   confere vigência da Portaria, conflito com escalas existentes e conflito
   entre os dias do próprio lote. Sem DOM.
   ========================================================================== */
import { tabelaParaData } from './calculo.mjs?v=139';
import { DURACAO_MAX_HORAS, parseDateTimeLocal, toInputLocal } from './formato.mjs?v=139';
import { detectarConflitos, prepararDetectorConflitos, gerarIdEscala } from './persistencia.mjs?v=139';

export const LIMITE_LOTE = 31;

const MOTIVO_OCUPADO = 'Já existe escala neste horário.';
const MOTIVO_FORA = 'Data fora da vigência da Portaria.';
const MOTIVO_BASE = 'Escala de origem.';

/**
 * Origem do calendário aberto por "Nova escala" (v139): não é uma escala gravada, só o
 * horário sugerido. Hoje, com a hora e a duração da última escala lançada; sem nenhuma,
 * 18h e 14h. `nova` diz que este dia também pode ser marcado.
 */
export function baseNovaEscala(escalas, hoje) {
  const ultima = escalas[escalas.length - 1];
  const ini = parseDateTimeLocal(ultima?.inicio);
  const min = ini ? duracaoMinutos(ultima) : 0;
  const valida = min > 0 && min <= DURACAO_MAX_HORAS * 60;
  const horario = { hora: valida ? toInputLocal(ini).slice(11, 16) : '18:00', duracaoMin: valida ? min : 840 };
  return { id: null, nova: true, ...escalaDoDia(null, hoje, horario), descricao: 'Escala AC4', origem: 'AC4', qtdPm: 1 };
}

/** Duração da escala base em minutos (fim − início). */
export function duracaoMinutos(base) {
  const ini = parseDateTimeLocal(base.inicio);
  const fim = parseDateTimeLocal(base.fim);
  return Math.round((fim - ini) / 60000);
}

/**
 * Intervalo da escala de um dia do lote. `data` é o dia do início (YYYY-MM-DD).
 * @param {Object} base Escala base.
 * @param {string} data Dia do início.
 * @param {{hora:string, duracaoMin:number}} [horario] Horário trocado só deste dia.
 * @returns {{inicio:string, fim:string}}
 */
export function escalaDoDia(base, data, horario) {
  const hora = horario?.hora || base.inicio.slice(11, 16);
  const duracao = horario?.duracaoMin ?? duracaoMinutos(base);
  const [a, m, d] = data.split('-').map(Number);
  const [h, min] = hora.split(':').map(Number);
  const ini = new Date(a, m - 1, d, h, min);
  const fim = new Date(ini.getTime() + duracao * 60000);
  return { inicio: toInputLocal(ini), fim: toInputLocal(fim) };
}

/**
 * Situação de um dia no calendário.
 * @returns {{estado:'livre'|'ocupado'|'fora-vigencia'|'base', motivo:string, conflitos:Object[]}}
 */
export function situacaoDoDia(escalas, base, data, horario, detectar = null) {
  const cand = escalaDoDia(base, data, horario);
  if (!tabelaParaData(cand.inicio)) return { estado: 'fora-vigencia', motivo: MOTIVO_FORA, conflitos: [] };
  if (!base.nova && cand.inicio === base.inicio && cand.fim === base.fim) return { estado: 'base', motivo: MOTIVO_BASE, conflitos: [] };
  /* Sem ignorar a base: o caso idêntico já foi tratado acima; um horário trocado
     pode sobrepor a própria escala de origem (revisão final, I1). */
  const { duplicadas, sobrepostas } = detectar ? detectar(cand) : detectarConflitos(escalas, cand);
  const conflitos = [...duplicadas, ...sobrepostas];
  if (conflitos.length) return { estado: 'ocupado', motivo: MOTIVO_OCUPADO, conflitos };
  return { estado: 'livre', motivo: '', conflitos: [] };
}

/**
 * Dias ocupados por escalas já lançadas (v136), só para o destaque no calendário.
 * `inicios`: horas das escalas que começam no dia; `ate`: hora em que termina uma
 * escala vinda de dia anterior ('24:00' se ela toma o dia inteiro). Término à
 * meia-noite não ocupa o dia seguinte.
 * @returns {Map<string, {inicios:string[], ate:string}>}
 */
export function ocupacaoPorDia(escalas) {
  const dias = new Map();
  const doDia = (data) => {
    if (!dias.has(data)) dias.set(data, { inicios: [], ate: '' });
    return dias.get(data);
  };
  escalas.forEach(({ inicio, fim }) => {
    const ini = parseDateTimeLocal(inicio);
    const termino = parseDateTimeLocal(fim);
    if (!ini || !termino || termino <= ini) return;
    doDia(toInputLocal(ini).slice(0, 10)).inicios.push(toInputLocal(ini).slice(11, 16));
    for (let d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 1); d < termino;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const seguinte = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      const ate = termino >= seguinte ? '24:00' : toInputLocal(termino).slice(11, 16);
      const dia = doDia(toInputLocal(d).slice(0, 10));
      if (ate > dia.ate) dia.ate = ate;
    }
  });
  dias.forEach((d) => d.inicios.sort());
  return dias;
}

/**
 * Valida o lote inteiro antes de lançar.
 * @param {Object[]} escalas Escalas já salvas.
 * @param {Object} base Escala base.
 * @param {{data:string, horario?:Object}[]} dias Dias marcados.
 * @returns {{ok:boolean, problemas:{data:string, motivo:string}[]}}
 */
export function validarLote(escalas, base, dias, detectar = prepararDetectorConflitos(escalas)) {
  const problemas = [];
  if (!dias.length) problemas.push({ data: '', motivo: 'Nenhum dia marcado.' });
  if (dias.length > LIMITE_LOTE) problemas.push({ data: '', motivo: `Limite de ${LIMITE_LOTE} dias por lote.` });
  const vistos = new Set();
  const intervalos = [];
  dias.forEach(({ data, horario }) => {
    if (vistos.has(data)) { problemas.push({ data, motivo: 'Dia repetido.' }); return; }
    vistos.add(data);
    const s = situacaoDoDia(escalas, base, data, horario, detectar);
    if (s.estado !== 'livre') { problemas.push({ data, motivo: s.motivo }); return; }
    const c = escalaDoDia(base, data, horario);
    intervalos.push({ data, ini: parseDateTimeLocal(c.inicio), fim: parseDateTimeLocal(c.fim) });
  });
  for (let i = 0; i < intervalos.length; i++) {
    for (let j = i + 1; j < intervalos.length; j++) {
      const a = intervalos[i], b = intervalos[j];
      if (a.ini < b.fim && a.fim > b.ini) {
        problemas.push({ data: a.data, motivo: 'Sobrepõe outro dia deste lote.' });
        problemas.push({ data: b.data, motivo: 'Sobrepõe outro dia deste lote.' });
      }
    }
  }
  return { ok: problemas.length === 0, problemas };
}

function lerBaseNova({ inicio, fim }) {
  const ini = parseDateTimeLocal(inicio);
  const min = ini && parseDateTimeLocal(fim) ? duracaoMinutos({ inicio, fim }) : 0;
  return min > 0 && min <= DURACAO_MAX_HORAS * 60
    ? { ...baseNovaEscala([{ inicio, fim }], toInputLocal(ini).slice(0, 10)), inicio, fim } : null;
}

/**
 * Lê os dias marcados de um calendário interrompido (v129). Só vale se a escala
 * de origem ainda existir com o mesmo horário, ou se não havia escala de origem
 * ("Nova escala", v139); conflito é conferido na tela.
 * @returns {{base:Object, dias:[string, Object|null][], selecionado:string|null, mes:number}|null}
 */
export function lerRascunhoLote(bruto, escalas) {
  try {
    const r = JSON.parse(bruto);
    const base = r?.versao === 1 && (r.base?.nova === true ? lerBaseNova(r.base) : escalas.find((e) => e.id === r.base?.id));
    if (!base || base.inicio !== r.base.inicio || base.fim !== r.base.fim) return null;
    const dataOk = (d) => typeof d === 'string' && !!parseDateTimeLocal(`${d}T00:00`);
    const horarioOk = (h) => h === null || (!!h && typeof h.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h.hora) &&
      Number.isInteger(h.duracaoMin) && h.duracaoMin > 0 && h.duracaoMin <= DURACAO_MAX_HORAS * 60);
    if (!Array.isArray(r.dias) || !r.dias.length || r.dias.length > LIMITE_LOTE || !Number.isInteger(r.mes) ||
        !r.dias.every((d) => Array.isArray(d) && dataOk(d[0]) && horarioOk(d[1])) ||
        new Set(r.dias.map(([d]) => d)).size !== r.dias.length) return null;
    return {
      base, mes: r.mes, selecionado: dataOk(r.selecionado) ? r.selecionado : null,
      dias: r.dias.map(([d, h]) => [d, h && { hora: h.hora, duracaoMin: h.duracaoMin }]),
    };
  } catch { return null; }
}

/**
 * Gera as escalas do lote (não valida conflitos: chame validarLote antes).
 * @throws {Error} 'fora-vigencia' se algum dia não tiver norma da Portaria.
 */
export function gerarEscalasLote(base, dias) {
  return dias.map(({ data, horario }) => {
    const { inicio, fim } = escalaDoDia(base, data, horario);
    const tabela = tabelaParaData(inicio);
    if (!tabela) throw new Error('fora-vigencia');
    return {
      id: gerarIdEscala(), inicio, fim,
      descricao: base.descricao, origem: base.origem, qtdPm: base.qtdPm,
      status: 'planejada', tabela,
    };
  });
}

/** Dias marcados como escalas de prévia (sem id): só para somar horas e valor (v135). */
export function escalasPrevia(base, dias) {
  return dias.map(({ data, horario }) => {
    const { inicio, fim } = escalaDoDia(base, data, horario);
    return { inicio, fim, qtdPm: base.qtdPm, tabela: tabelaParaData(inicio) };
  });
}

/**
 * Soma quantidade, tempo e valor com a mesma função de cálculo do app (v135).
 * Como no painel do mês: o valor multiplica pela Qtd. PM; as horas não.
 * @returns {{qtd:number, mins:number, valorCentavos:number}}
 */
export function somarEscalas(escalas, calcularEscala) {
  return escalas.reduce((t, e) => {
    const r = calcularEscala(e);
    return { qtd: t.qtd + 1, mins: t.mins + r.mins, valorCentavos: t.valorCentavos + r.valorCentavos * (e.qtdPm || 1) };
  }, { qtd: 0, mins: 0, valorCentavos: 0 });
}

/**
 * Verdadeiro se `escala` é a única do mês do seu início (v81: a agenda abre sozinha).
 * O mês é o do início; uma escala que só termina no mês não conta.
 */
export function primeiraDoMes(escalas, escala) {
  const mes = escala.inicio.slice(0, 7);
  return !escalas.some((e) => String(e.id) !== String(escala.id) && String(e.inicio).slice(0, 7) === mes);
}
