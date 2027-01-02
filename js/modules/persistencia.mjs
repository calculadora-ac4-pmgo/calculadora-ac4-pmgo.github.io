/* Persistência defensiva da Calculadora AC4.
   Mantém compatibilidade com o array legado, mas valida e normaliza cada item
   antes que dados do navegador alcancem a regra de negócio ou a interface. */
import { formatarDataHoraInput, validarIntervaloEscala } from './formato.mjs?v=138';
import { tabelaEscalaValida, tabelaParaData } from './calculo.mjs?v=138';

export const STORAGE_SCHEMA_VERSION = '2';
export const STATUS_ESCALA = Object.freeze(['planejada', 'realizada', 'conferida', 'recebida']);

export function gerarIdEscala() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `ac4-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function normalizarTabela(tabela) {
  if (!tabelaEscalaValida(tabela)) return undefined;
  return {
    ...(tabela.id ? { id: String(tabela.id).slice(0, 80) } : {}),
    portaria: String(tabela.portaria || '').slice(0, 160),
    ...(tabela.vigenciaInicio ? { vigenciaInicio: String(tabela.vigenciaInicio).slice(0, 10) } : {}),
    valores: Object.fromEntries(
      ['AD', 'AN', 'VD', 'VN'].map((chave) => [chave, Math.round(tabela.valores[chave])])
    ),
  };
}

export function normalizarEscala(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const intervalo = validarIntervaloEscala(item.inicio, item.fim);
  if (!intervalo.ok) return null;

  const qtd = Number.parseInt(item.qtdPm, 10);
  const tabela = normalizarTabela(item.tabela);
  const status = STATUS_ESCALA.includes(item.status) ? item.status : 'planejada';
  return {
    id: item.id == null || item.id === '' ? gerarIdEscala() : String(item.id).slice(0, 120),
    inicio: formatarDataHoraInput(intervalo.inicio),
    fim: formatarDataHoraInput(intervalo.fim),
    descricao: String(item.descricao || 'Escala AC4').trim().slice(0, 80) || 'Escala AC4',
    origem: String(item.origem || 'AC4').slice(0, 40) || 'AC4',
    qtdPm: Number.isFinite(qtd) ? Math.min(999, Math.max(1, qtd)) : 1,
    status,
    ...(tabela ? { tabela } : {}),
  };
}

const CHAVES_TARIFA = ['AD', 'AN', 'VD', 'VN'];

/**
 * Grava na escala a tabela oficial da norma vigente na data de início.
 * Sem norma para a data (antes da vigência): devolve a mesma escala.
 * @param {Object} escala Escala já normalizada.
 * @returns {{escala:Object, alterada:boolean, valorMudou:boolean}}
 *   `valorMudou` só quando havia tabela válida com algum valor diferente.
 */
export function aplicarNorma(escala) {
  const oficial = tabelaParaData(escala && escala.inicio);
  if (!oficial) return { escala, alterada: false, valorMudou: false };
  const atual = escala.tabela;
  const tinhaTabela = tabelaEscalaValida(atual);
  const valorMudou = tinhaTabela && CHAVES_TARIFA.some((k) => atual.valores[k] !== oficial.valores[k]);
  const alterada = !tinhaTabela || valorMudou || atual.id !== oficial.id;
  return { escala: alterada ? { ...escala, tabela: oficial } : escala, alterada, valorMudou };
}

export function desserializarEscalas(raw) {
  let fonte;
  try { fonte = JSON.parse(raw || '[]'); } catch { fonte = []; }
  if (!Array.isArray(fonte)) fonte = [];
  let recalculadas = 0;
  const escalas = fonte.map(normalizarEscala).filter(Boolean).map((item) => {
    const r = aplicarNorma(item);
    if (r.valorMudou) recalculadas++;
    return r.escala;
  });
  return { escalas, rejeitadas: fonte.length - escalas.length, recalculadas };
}

/* Uma fotografia dos intervalos por operação síncrona. O calendário e o lote
   consultam vários candidatos; validar as mesmas datas a cada consulta era
   trabalho repetido. Não guardar o detector entre eventos ou após await. */
export function prepararDetectorConflitos(lista) {
  const intervalos = [];
  lista.forEach((item) => {
    const atual = validarIntervaloEscala(item.inicio, item.fim);
    if (atual.ok) intervalos.push({ item, inicio: +atual.inicio, fim: +atual.fim });
  });
  return (candidata, ignorarId = null) => {
    const alvo = validarIntervaloEscala(candidata.inicio, candidata.fim);
    const duplicadas = [], sobrepostas = [];
    if (!alvo.ok) return { duplicadas, sobrepostas };
    const inicio = +alvo.inicio, fim = +alvo.fim;
    intervalos.forEach((atual) => {
      if (ignorarId !== null && String(atual.item.id) === String(ignorarId)) return;
      classificarConflito(atual.item, atual.inicio, atual.fim, inicio, fim, duplicadas, sobrepostas);
    });
    return { duplicadas, sobrepostas };
  };
}

function classificarConflito(item, inicio, fim, alvoInicio, alvoFim, duplicadas, sobrepostas) {
  if (inicio === alvoInicio && fim === alvoFim) duplicadas.push(item);
  else if (inicio < alvoFim && fim > alvoInicio) sobrepostas.push(item);
}

export function detectarConflitos(lista, candidata, ignorarId = null) {
  const alvo = validarIntervaloEscala(candidata.inicio, candidata.fim);
  if (!alvo.ok) return { duplicadas: [], sobrepostas: [] };
  const duplicadas = [], sobrepostas = [];
  lista.forEach((item) => {
    if (ignorarId !== null && String(item.id) === String(ignorarId)) return;
    const atual = validarIntervaloEscala(item.inicio, item.fim);
    if (!atual.ok) return;
    classificarConflito(item, +atual.inicio, +atual.fim, +alvo.inicio, +alvo.fim, duplicadas, sobrepostas);
  });
  return { duplicadas, sobrepostas };
}
