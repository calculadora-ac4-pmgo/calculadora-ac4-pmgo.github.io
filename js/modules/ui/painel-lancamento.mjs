/* ==========================================================================
   Calculadora AC4 — painel de lançamento no celular (v130; antes em formulario.mjs)
   Folha que sobe da base da tela: abrir e fechar, fundo inerte, foco preso e
   ajuste ao teclado. O conteúdo (campos, validação, gravação) é do formulário.
   Estado só via `estado`.
   ========================================================================== */

/**
 * Cria o painel de lançamento do celular.
 * @param {Object} ctx Dependências de app.js: $, on, estado, aposProximoPaint e
 *   persistirRascunho (chamada antes de fechar).
 * @returns {Object} Funções públicas da área, incluindo ligarEventos().
 */
export function criarPainelLancamento(ctx) {
  const { $, on, estado, aposProximoPaint, persistirRascunho } = ctx;

  let fundoInerte = [];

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

  const setTituloSheet = (txt) => { const el = $('mobileLaunchTitle'); if (el) el.textContent = txt; };

  /** Tab e Shift+Tab circulam só pelos controles do painel aberto. */
  function prenderFoco(e) {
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
  }

  function ligarEventos() {
    on('mobileLaunchClose', 'click', () => fecharPainelLancamentoMobile());
    on('mobileLaunchMinimize', 'click', () => {
      if (estado.editandoId === null && !estado.submetendo) fecharPainelLancamentoMobile();
    });
    on('mobileLaunchBackdrop', 'click', () => fecharPainelLancamentoMobile());
    /* Sair da faixa mobile com o sheet aberto: destrava a rolagem do fundo */
    window.matchMedia('(max-width: 760px)').addEventListener('change', (e) => {
      if (!e.matches && estado.sheetAberto) setMobileSheetOpen(false);
    });
  }

  return {
    isMobileViewport, setTituloSheet, abrirPainelLancamentoMobile, fecharPainelLancamentoMobile,
    prenderFoco, ligarEventos,
  };
}
