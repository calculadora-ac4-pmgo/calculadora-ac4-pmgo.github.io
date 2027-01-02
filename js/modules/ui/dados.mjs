/* ==========================================================================
   Calculadora AC4 — dados no aparelho (v74)
   Salvar/carregar escalas, modelos e metas no localStorage; backup em JSON
   (exportar/restaurar), lembrete de backup e pedido de armazenamento
   persistente. Escalas, modelos e metas são lidos e gravados só via `estado`.
   ========================================================================== */
import { STORAGE_SCHEMA_VERSION, desserializarEscalas } from '../persistencia.mjs?v=135';
import { baixarArquivo } from '../relatorio.mjs?v=135';
import { fmtData } from '../formato.mjs?v=135';
import { normaAtual } from '../portarias.mjs?v=135';

/**
 * Cria a camada de dados da interface.
 * @param {Object} ctx Dependências de app.js: estado (escalas, modelos, metasMensais,
 *   sheetAberto), STORAGE, APP_VERSION, lerLocal, toast, dialogConfirmar, registrarErro,
 *   render, renderModelos, cancelarEdicao.
 * @returns {Object} salvar, carregar, salvarModelos, salvarMetas, normalizarModelos,
 *   normalizarMetas, exportarBackup, restaurarBackup, pedirArmazenamentoPersistente,
 *   textoStatusBackup, lembrarBackup, ehIOS e rodandoInstalado.
 */
export function criarDados(ctx) {
  const { estado, STORAGE, APP_VERSION, lerLocal, toast, dialogConfirmar, registrarErro,
    render, renderModelos, cancelarEdicao } = ctx;

  /* Valores somente leitura, vindos de portarias.mjs (fonte única, v73).
     Escalas gravam a tabela da norma vigente na data de início. */
  const avisarRecalculadas = (k) => {
    if (k > 0) toast(`${k} escala${k === 1 ? '' : 's'} recalculada${k === 1 ? '' : 's'} pela ${normaAtual().norma}.`);
  };

  /* --------------------------------------------- persistência */
  function salvar() {
    try {
      localStorage.setItem(STORAGE.escalas, JSON.stringify(estado.escalas));
      localStorage.setItem(STORAGE.schema, STORAGE_SCHEMA_VERSION);
      sessionStorage.removeItem(STORAGE.escalas);
      return true;
    } catch {
      toast('Não foi possível salvar neste navegador. Exporte os dados e confira o espaço disponível.', { erro: true });
      return false;
    }
  }

  const normalizarModelos = (fonte) => Array.isArray(fonte)
    ? fonte.filter((m) => m && typeof m.id === 'string' && typeof m.nome === 'string'
      && Number.isFinite(Number(m.duracao)) && Number(m.duracao) > 0 && Number(m.duracao) <= 24)
      .slice(0, 20)
    : [];

  const normalizarMetas = (fonte) => {
    if (!fonte || typeof fonte !== 'object' || Array.isArray(fonte)) return {};
    return Object.fromEntries(Object.entries(fonte).filter(([mes, meta]) => /^\d{4}-\d{2}$/.test(mes)
      && meta && typeof meta === 'object').map(([mes, meta]) => {
      const valorCentavos = Math.max(0, Math.min(9_999_999_900, Math.round(Number(meta.valorCentavos) || 0)));
      const horas = Math.max(0, Math.min(744, Number(meta.horas) || 0));
      return [mes, { valorCentavos, horas }];
    }).filter(([, meta]) => meta.valorCentavos > 0 || meta.horas > 0));
  };

  function carregar() {
    /* pmgoConfig guardava os valores dos antigos campos ocultos (até a v72). */
    try { localStorage.removeItem('pmgoConfig'); } catch { /* sem acesso ao storage */ }
    try {
      const legado = sessionStorage.getItem(STORAGE.escalas);
      if (legado) { const p = JSON.parse(legado); if (Array.isArray(p) && p.length) localStorage.setItem(STORAGE.escalas, legado); sessionStorage.removeItem(STORAGE.escalas); }
      const bruto = localStorage.getItem(STORAGE.escalas);
      const carregadas = desserializarEscalas(bruto);
      estado.escalas = carregadas.escalas;
      /* Normalização e vigência continuam obrigatórias. Evita regravar o
         histórico e o schema no caminho crítico quando já estão idênticos.
         A gravação de lançamentos/edições continua pelo salvar() original. */
      const normalizado = JSON.stringify(estado.escalas);
      const jaAtual = bruto === normalizado && lerLocal(STORAGE.schema) === STORAGE_SCHEMA_VERSION;
      if (jaAtual || salvar()) avisarRecalculadas(carregadas.recalculadas);
      if (carregadas.rejeitadas) {
        registrarErro({ msg: `${carregadas.rejeitadas} registro(s) local(is) inválido(s) ignorado(s)`, src: 'storage', ln: 0, col: 0 });
      }
    } catch { estado.escalas = []; }
    try {
      const salvos = JSON.parse(lerLocal(STORAGE.modelos) || '[]');
      estado.modelos = normalizarModelos(salvos);
    } catch { estado.modelos = []; }
    try { estado.metasMensais = normalizarMetas(JSON.parse(lerLocal(STORAGE.metas) || '{}')); }
    catch { estado.metasMensais = {}; }
  }

  function salvarModelos() {
    try {
      localStorage.setItem(STORAGE.modelos, JSON.stringify(estado.modelos));
      return true;
    } catch {
      toast('Não foi possível salvar o modelo neste navegador.', { erro: true });
      return false;
    }
  }

  function salvarMetas() {
    try {
      localStorage.setItem(STORAGE.metas, JSON.stringify(estado.metasMensais));
      return true;
    } catch {
      toast('Não foi possível salvar a meta neste navegador.', { erro: true });
      return false;
    }
  }

  function exportarBackup() {
    const backup = {
      produto: 'Calculadora AC4',
      appVersion: APP_VERSION,
      schemaVersion: STORAGE_SCHEMA_VERSION,
      exportadoEm: new Date().toISOString(),
      escalas: estado.escalas,
      modelos: estado.modelos,
      metasMensais: estado.metasMensais,
    };
    /* v104: o módulo de IR da v103 saiu do app (ele pertence ao Quantum Finance).
       Os números que alguém tenha guardado nele (chave pmgoIR) não são apagados
       e seguem no backup, para poderem ser levados ao Quantum. */
    try {
      const legadoIR = JSON.parse(localStorage.getItem('pmgoIR') || 'null');
      if (legadoIR && typeof legadoIR === 'object' && Object.keys(legadoIR.meses || {}).length) backup.impostoRendaV103 = legadoIR;
    } catch { /* chave ausente ou ilegível: nada a levar */ }
    baixarArquivo(`${JSON.stringify(backup, null, 2)}\n`, `backup-calculadora-ac4-v${APP_VERSION}.json`, 'application/json;charset=utf-8');
    try { localStorage.setItem(STORAGE.ultimoBackup, String(Date.now())); } catch { /* lembrete pode reaparecer */ }
    toast(`Backup gerado com ${estado.escalas.length} escala${estado.escalas.length === 1 ? '' : 's'}.`);
  }

  /* Pede ao navegador que não apague os dados por falta de espaço ou de uso
     (Safari/iOS apaga após 7 dias sem visita). Chamado só após um lançamento,
     uma vez por sessão — o Firefox pode perguntar ao usuário. Recusa é tolerada. */
  let persistenciaSolicitada = false;
  async function pedirArmazenamentoPersistente() {
    if (persistenciaSolicitada || !navigator.storage?.persist) return;
    persistenciaSolicitada = true;
    try {
      if (!(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch { /* sem suporte: o lembrete de backup continua sendo a proteção */ }
  }

  const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const rodandoInstalado = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  /* Situação do backup exibida no Compartilhar, perto dos botões Backup/Restaurar. */
  function textoStatusBackup(agora = Date.now()) {
    const ultimo = Number(lerLocal(STORAGE.ultimoBackup)) || 0;
    let texto;
    if (!ultimo) texto = 'Você ainda não fez backup. As escalas ficam só neste aparelho.';
    else {
      const dias = Math.max(0, Math.floor((agora - ultimo) / DIA_MS));
      const quando = dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
      texto = `Último backup: ${fmtData(new Date(ultimo))} (${quando}).`;
    }
    if (ehIOS() && !rodandoInstalado()) {
      texto += ' No iPhone, instale o app na Tela de Início: o Safari pode apagar dados de sites sem uso por 7 dias.';
    }
    return texto;
  }

  /* Lembrete de backup: os dados vivem só neste aparelho. Avisa quem tem
     escalas e nunca salvou cópia (ou salvou há mais de 30 dias), no máximo
     uma vez por semana e nunca por cima de um dialog ou do sheet aberto. */
  const DIA_MS = 24 * 60 * 60 * 1000;
  function lembrarBackup(agora = Date.now()) {
    if (estado.escalas.length < 3 || estado.sheetAberto || document.querySelector('dialog[open]')) return false;
    const ultimo = Number(lerLocal(STORAGE.ultimoBackup)) || 0;
    const lembrado = Number(lerLocal(STORAGE.lembreteBackup)) || 0;
    if (agora - lembrado < 7 * DIA_MS) return false;
    if (ultimo && agora - ultimo <= 30 * DIA_MS) return false;
    try { localStorage.setItem(STORAGE.lembreteBackup, String(agora)); } catch { return false; }
    const dias = Math.floor((agora - ultimo) / DIA_MS);
    toast(ultimo
      ? `Último backup há ${dias} dias. Salve uma cópia das suas escalas.`
      : 'Suas escalas ficam só neste aparelho. Salve uma cópia de segurança.',
    { acao: { rotulo: 'Fazer backup', fn: exportarBackup } });
    return true;
  }

  async function restaurarBackup(file) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast('O backup excede o limite de 1 MB.', { erro: true });
      return;
    }
    try {
      const documento = JSON.parse(await file.text());
      const fonte = Array.isArray(documento) ? documento : documento?.escalas;
      if (!Array.isArray(fonte)) throw new Error('formato');
      const pacote = !Array.isArray(documento);
      if (pacote && ((documento.produto != null && documento.produto !== 'Calculadora AC4')
        || (documento.schemaVersion != null && !['1', STORAGE_SCHEMA_VERSION].includes(String(documento.schemaVersion)))
        || ('modelos' in documento && !Array.isArray(documento.modelos))
        || ('metasMensais' in documento && (!documento.metasMensais || typeof documento.metasMensais !== 'object' || Array.isArray(documento.metasMensais))))) {
        throw new Error('formato');
      }
      const resultado = desserializarEscalas(JSON.stringify(fonte));
      if (resultado.rejeitadas || !resultado.escalas.length && estado.escalas.length) {
        toast('Backup vazio ou com escalas inválidas. Os dados atuais foram mantidos.', { erro: true });
        return;
      }
      if (new Set(resultado.escalas.map((e) => e.id)).size !== resultado.escalas.length) {
        toast('Há identificadores de escala repetidos no backup. Nenhum dado foi substituído.', { erro: true });
        return;
      }
      const modelosBackup = !Array.isArray(documento) && Array.isArray(documento?.modelos)
        ? normalizarModelos(documento.modelos)
        : null;
      const metasBackup = !Array.isArray(documento) && documento?.metasMensais
        ? normalizarMetas(documento.metasMensais)
        : null;
      if ((modelosBackup && modelosBackup.length !== documento.modelos.length)
        || (metasBackup && Object.keys(metasBackup).length !== Object.keys(documento.metasMensais).length)) {
        throw new Error('itens-invalidos');
      }
      const gravacoes = [[STORAGE.schema, STORAGE_SCHEMA_VERSION]];
      if (modelosBackup) gravacoes.push([STORAGE.modelos, JSON.stringify(modelosBackup)]);
      if (metasBackup) gravacoes.push([STORAGE.metas, JSON.stringify(metasBackup)]);
      gravacoes.push([STORAGE.escalas, JSON.stringify(resultado.escalas)]);
      const antes = gravacoes.map(([chave]) => localStorage.getItem(chave));
      const detalhe = [
        `Escalas no aparelho: ${estado.escalas.length}. No backup: ${resultado.escalas.length}.`,
        modelosBackup && `Modelos: ${estado.modelos.length} → ${modelosBackup.length}.`,
        metasBackup && `Metas: ${Object.keys(estado.metasMensais).length} → ${Object.keys(metasBackup).length}.`,
        resultado.recalculadas > 0 && `Escalas com alteração de tarifa na leitura: ${resultado.recalculadas}.`,
        'Substituir esses dados pelos do backup?',
      ].filter(Boolean).join(' ');
      if (!await dialogConfirmar(detalhe, { textoOk: 'Restaurar', perigoso: true })) return;
      if (gravacoes.some(([chave], i) => localStorage.getItem(chave) !== antes[i])) {
        toast('Os dados mudaram durante a confirmação. Confira a lista e tente novamente.', { erro: true });
        return;
      }
      // Reverte somente as chaves já gravadas se o navegador recusar uma escrita.
      const alteradas = [];
      try {
        gravacoes.forEach(([chave, valor], i) => {
          if (valor === antes[i]) return;
          localStorage.setItem(chave, valor);
          alteradas.push(i);
        });
        sessionStorage.removeItem(STORAGE.escalas);
      } catch {
        let revertido = true;
        for (const i of alteradas.reverse()) {
          const [chave] = gravacoes[i];
          try {
            if (antes[i] === null) localStorage.removeItem(chave);
            else localStorage.setItem(chave, antes[i]);
          } catch { revertido = false; }
        }
        toast(revertido ? 'Falha ao restaurar. Dados anteriores mantidos. Confira o espaço disponível.'
          : 'Falha na recuperação. Confira os dados do aparelho antes de continuar.', { erro: true });
        return;
      }
      estado.escalas = resultado.escalas;
      if (modelosBackup) estado.modelos = modelosBackup;
      if (metasBackup) estado.metasMensais = metasBackup;
      estado.ultimaExcluida = null;
      cancelarEdicao();
      if (modelosBackup) renderModelos();
      render();
      toast('Backup restaurado com sucesso.');
      avisarRecalculadas(resultado.recalculadas);
    } catch {
      toast('Arquivo de backup inválido ou incompatível.', { erro: true });
    }
  }

  return {
    salvar, carregar, salvarModelos, salvarMetas, normalizarModelos, normalizarMetas,
    exportarBackup, restaurarBackup, pedirArmazenamentoPersistente, textoStatusBackup,
    lembrarBackup, ehIOS, rodandoInstalado,
  };
}
