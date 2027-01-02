/* ==========================================================================
   Calculadora AC4 — rascunhos do lançamento (v130; antes em formulario.mjs)
   Guarda no aparelho a escala nova (v122) e a edição (v129) que ficaram no
   meio, e devolve os campos ao reabrir o app. Nunca grava, altera ou exporta
   escalas: chaves próprias, fora do histórico e do backup.
   ========================================================================== */
import { gerarIdEscala } from '../persistencia.mjs?v=140';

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

/**
 * Cria a guarda de rascunhos do lançamento.
 * @param {Object} ctx Dependências de app.js: $, estado, toast, setTituloSheet (painel) e,
 *   do formulário, aplicarCampos(rascunho) e abrirEdicao(id).
 * @returns {Object} Funções públicas da área.
 */
export function criarRascunho(ctx) {
  const { $, estado, toast, setTituloSheet, aplicarCampos, abrirEdicao } = ctx;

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
    abrirEdicao(r.id);
    edicao.bruto = bruto;
    aplicarCampos(r);
    toast('Edição recuperada. Confira e toque em Salvar.');
    return true;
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
    aplicarCampos(r);
    sinalizarRascunho(true);
    return true;
  }

  /** ID da escala nova: o do rascunho, para não restaurar uma escala já lançada. */
  const idNovaEscala = () => idRascunho || gerarIdEscala();
  const temRascunho = () => !!idRascunho || rascunhoEmMemoria;

  /* Chamada com os campos já preenchidos pela escala gravada. */
  function iniciarEdicao(escala) {
    edicao = { original: assinaturaEscala(escala), limpos: JSON.stringify(camposRascunho()), bruto: null };
  }

  /** A escala em edição tem campo diferente do que está gravado? */
  const edicaoAlterada = () => !!edicao && JSON.stringify(camposRascunho()) !== edicao.limpos;

  function encerrarEdicao() {
    limparEdicao();
    edicao = null;
    idRascunho = null;
    rascunhoEmMemoria = false;
    // Preservar a referência da nova escala enquanto existir um rascunho.
    // O intervalo da escala editada não é a referência do rascunho.
    if (!restaurarRascunho()) marcarRascunhoLimpo();
  }

  return {
    rascunhoAtual, rascunhoAlterado, marcarRascunhoLimpo, sinalizarRascunho, persistirRascunho, limparRascunho,
    restaurarRascunho, recuperarEdicao, limparEdicao, iniciarEdicao, encerrarEdicao, edicaoAlterada, idNovaEscala, temRascunho,
  };
}
