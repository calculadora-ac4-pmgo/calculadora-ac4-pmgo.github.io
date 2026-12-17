/* ==========================================================================
   Calculadora AC4 — módulo da PWA (atualização segura e instalação)
   - Atualização: o SW novo espera; o banner "Nova versão" pede confirmação e
     só então envia SKIP_WAITING. Nunca recarrega sozinho (ver v69).
   - Instalação: prompt nativo (Android/Chrome) ou instrução manual (iOS),
     oferecida só a usuários engajados.
   Estado próprio (worker em espera, prompt adiado) fica encapsulado aqui.
   ========================================================================== */

/**
 * Cria os controladores da PWA.
 * @param {Object} ctx Dependências de app.js: $, on, toast, dialogConfirmar, haptic,
 *   APP_VERSION, STORAGE, lerLocal, ambienteDeTeste, ehIOS, rodandoInstalado e
 *   totalEscalas() (quantidade de escalas salvas).
 * @returns {{initAtualizacoesPWA:Function, initPWA:Function, mostrarInstalacaoAposConversao:Function}}
 */
export function criarPWA(ctx) {
  const { $, on, toast, dialogConfirmar, haptic, APP_VERSION, STORAGE, lerLocal,
    ambienteDeTeste, ehIOS, rodandoInstalado, totalEscalas,
    operacaoEmAndamento = () => false, rascunhoAtual = () => null, rascunhoAlterado = () => false, persistirRascunho = () => false } = ctx;
  let deferredInstallPrompt = null;
  let workerAtualizacao = null;
  let atualizacaoPendente = false;
  let recarregandoPorAtualizacao = false;
  let faseAtualizacao = null;
  let registroAtual = null;
  let confirmandoAtualizacao = false;
  let pedidoAtualizacao = null;
  let mostrarAposConversao = () => {};

  /* -------------------------------------------- atualização segura da PWA */
  function exibirBannerAtualizacao(worker, versao = null, fase = 'espera') {
    if (!worker || recarregandoPorAtualizacao ||
        (worker === workerAtualizacao && atualizacaoPendente && fase === faseAtualizacao)) return;
    workerAtualizacao = worker;
    faseAtualizacao = fase;
    atualizacaoPendente = true;
    const mensagem = $('updateVersion');
    if (mensagem) mensagem.textContent = /^\d+$/.test(versao || '')
      ? `Nova versão v${versao} pronta para usar.`
      : 'Nova versão pronta para usar.';
    $('pwaBanner')?.classList.add('hidden');
    $('updateBanner')?.classList.remove('hidden', 'is-updating');
    const btn = $('updateNow');
    if (btn) { btn.disabled = false; btn.textContent = 'Atualizar agora'; }
  }

  function ocultarBannerAtualizacao() {
    if (pedidoAtualizacao) recuperarBotao();
    $('updateBanner')?.classList.add('hidden');
  }

  function recuperarBotao(mensagem = null) {
    pedidoAtualizacao = null;
    recarregandoPorAtualizacao = false;
    $('updateBanner')?.classList.remove('is-updating');
    const btn = $('updateNow');
    if (btn) { btn.disabled = false; btn.textContent = 'Atualizar agora'; }
    if (mensagem) toast(mensagem, { erro: true });
  }

  async function aplicarAtualizacaoPWA() {
    if (!workerAtualizacao || recarregandoPorAtualizacao || confirmandoAtualizacao) return;
    if (operacaoEmAndamento()) {
      toast('Conclua ou feche o lançamento em andamento antes de atualizar.', { erro: true });
      return;
    }
    if (rascunhoAlterado()) {
      confirmandoAtualizacao = true;
      try {
        const recuperavel = persistirRascunho();
        const ok = await dialogConfirmar(recuperavel
          ? 'O rascunho da nova escala está guardado neste aparelho. Você poderá retomá-lo após atualizar.'
          : 'Há campos de lançamento não salvos. Atualizar agora pode descartar esses campos. Deseja continuar?',
          { textoOk: recuperavel ? 'Atualizar' : 'Descartar e atualizar', perigoso: false });
        if (!ok) return;
      } finally { confirmandoAtualizacao = false; }
      if (operacaoEmAndamento()) return;
    }
    const worker = workerAtualizacao;
    const pedido = { worker, rascunho: rascunhoAtual() };
    pedidoAtualizacao = pedido;
    recarregandoPorAtualizacao = true;
    $('updateBanner')?.classList.add('is-updating');
    const btn = $('updateNow');
    if (btn) { btn.disabled = true; btn.textContent = 'Atualizando…'; }
    if (navigator.serviceWorker?.controller === worker) {
      window.location.reload();
      return;
    }
    try {
      worker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      recuperarBotao('Não foi possível aplicar agora. Tente novamente.');
      verificarControlador();
      return;
    }
    /* Cada timeout pertence a um pedido; não pode cancelar outro clique. */
    setTimeout(() => {
      if (pedidoAtualizacao !== pedido) return;
      recuperarBotao('Não foi possível aplicar agora. Tente novamente.');
      verificarControlador();
    }, 8000);
  }

  function consultarVersaoWorker(worker) {
    return new Promise((resolve) => {
      if (typeof globalThis.MessageChannel !== 'function') { resolve(null); return; }
      const canal = new globalThis.MessageChannel();
      const concluir = (versao) => {
        clearTimeout(limite);
        canal.port1.close();
        resolve(versao);
      };
      const limite = setTimeout(() => concluir(null), 1200);
      canal.port1.onmessage = (event) => concluir(String(event.data?.version || '') || null);
      try { worker.postMessage({ type: 'GET_VERSION' }, [canal.port2]); }
      catch { concluir(null); }
    });
  }

  async function avaliarWorkerAtualizacao(worker) {
    if (!worker) return;
    const versaoWorker = await consultarVersaoWorker(worker);
    if (worker.state === 'redundant' || (registroAtual && registroAtual.waiting !== worker)) return;
    if (versaoWorker === APP_VERSION) {
      /* A página atual já pertence à mesma versão. Ativa apenas o cache novo,
         sem aviso ou reload redundante. */
      try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch { /* worker substituído */ }
      return;
    }
    exibirBannerAtualizacao(worker, versaoWorker);
  }

  /* Detecta uma aba antiga controlada pelo worker novo de outra aba. */
  async function verificarControlador() {
    const worker = navigator.serviceWorker?.controller;
    if (!worker) return;
    const versao = await consultarVersaoWorker(worker);
    if (navigator.serviceWorker.controller !== worker) return;
    if (/^\d+$/.test(versao || '') && Number(versao) > Number(APP_VERSION)) {
      /* Não troca uma oferta de versão em espera por um controlador anterior. */
      if (registroAtual?.waiting && registroAtual.waiting !== worker) return;
      exibirBannerAtualizacao(worker, versao, 'ativa');
    }
  }

  async function initAtualizacoesPWA() {
    on('updateNow', 'click', aplicarAtualizacaoPWA);
    on('updateLater', 'click', ocultarBannerAtualizacao);

    /* Gancho restrito ao ambiente local para validar a interface sem instalar
       um Service Worker real durante os testes HTTP. */
    if (ambienteDeTeste) {
      window.__ac4SimularAtualizacao = () => exibirBannerAtualizacao({
        postMessage: (mensagem) => { window.__ac4UltimaMensagemSW = mensagem; },
      });
    }

    /* Loopback é contexto seguro no Chrome, mas só o ensaio dedicado ativa
       SW em HTTP; os demais testes continuam sem interferência do cache. */
    const ensaioLocal = ambienteDeTeste && location.protocol === 'http:' &&
      new URL(location.href).searchParams.has('ac4-test-sw');
    if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && !ensaioLocal)) return;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const pedido = pedidoAtualizacao;
      if (pedido && navigator.serviceWorker.controller === pedido.worker &&
          !operacaoEmAndamento() && rascunhoAtual() === pedido.rascunho) {
        pedidoAtualizacao = null;
        window.location.reload();
        return;
      }
      if (pedido) recuperarBotao('A atualização está pronta. Salve o lançamento antes de recarregar.');
      verificarControlador();
    });

    try {
      const registro = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      registroAtual = registro;
      const acompanharInstalacao = (worker) => {
        if (!worker) return;
        if (worker.state === 'installed') { avaliarWorkerAtualizacao(worker); return; }
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) avaliarWorkerAtualizacao(worker);
        });
      };

      if (registro.waiting && navigator.serviceWorker.controller) avaliarWorkerAtualizacao(registro.waiting);
      else verificarControlador();
      registro.addEventListener('updatefound', () => acompanharInstalacao(registro.installing));
      acompanharInstalacao(registro.installing);

      let ultimaConsulta = 0;
      let consultando = false;
      const verificar = async (forcar = false) => {
        if (registro.waiting && navigator.serviceWorker.controller) avaliarWorkerAtualizacao(registro.waiting);
        else verificarControlador();
        if (consultando || (!forcar && Date.now() - ultimaConsulta < 60000)) return;
        consultando = true;
        ultimaConsulta = Date.now();
        try { await registro.update(); } catch { /* offline: mantém versão ativa */ }
        finally { consultando = false; }
      };
      verificar(true);
      window.addEventListener('online', () => verificar(true));
      window.addEventListener('focus', () => verificar());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) verificar(); });
      /* Aba que permanece aberta também encontra releases, sem polling oculto. */
      setInterval(() => { if (!document.hidden && navigator.onLine !== false) verificar(); }, 300000);
    } catch {
      /* Offline ou navegador sem suporte completo: o app segue pelo cache. */
    }
  }

  /* -------------------------------------------- PWA install prompt */
  function initPWA() {
    if (rodandoInstalado()) return;

    const dismissed = lerLocal(STORAGE.pwaBanner);
    const isIOS = ehIOS();
    let visitas = Number(lerLocal(STORAGE.pwaVisitas) || 0) + 1;
    if (!Number.isFinite(visitas)) visitas = 1;
    try { localStorage.setItem(STORAGE.pwaVisitas, String(Math.min(visitas, 99))); } catch {}
    let usuarioEngajado = visitas >= 2 || totalEscalas() > 0;

    const mostrarBotaoInstalar = () => $('shareInstallOpt')?.classList.remove('hidden');
    const ocultarBotaoInstalar = () => $('shareInstallOpt')?.classList.add('hidden');

    /* Entrada de instalação sempre disponível via Compartilhar → Instalar,
       em qualquer navegador/sistema que ainda não esteja rodando instalado. */
    mostrarBotaoInstalar();

    const instrucaoManual = () => dialogConfirmar(
      isIOS
        ? 'No Safari: toque em ⬆︎ Compartilhar e depois em “Adicionar à Tela de Início” para instalar o app.'
        : 'Para instalar: abra o menu do navegador (⋮) e toque em “Instalar app” ou “Adicionar à tela inicial”.',
      { textoOk: 'Entendi', perigoso: false }
    );

    let instalando = false;
    let instalado = false;
    const concluirInstalacao = () => {
      if (instalado) return;
      instalado = true;
      deferredInstallPrompt = null;
      ocultarBotaoInstalar();
      $('pwaBanner')?.classList.add('hidden');
      toast('App instalado! Acesse pela tela inicial.');
    };

    async function instalar() {
      if (instalando || instalado || rodandoInstalado()) return;
      instalando = true;
      /* Evento de instalação é de uso único. Consome antes de await e
         mantém o gesto original; rejeição recupera o caminho manual. */
      const prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        if (prompt) {
          try {
            await prompt.prompt();
            const escolha = await prompt.userChoice;
            if (escolha?.outcome === 'accepted') concluirInstalacao();
            else if (escolha?.outcome !== 'dismissed' && !instalado) await instrucaoManual();
            return;
          } catch { if (instalado) return; }
        }
        await instrucaoManual();
      } finally { instalando = false; }
    }

    /* A promoção não interrompe a primeira jornada. Ela aparece na segunda
       visita, para quem já tem escalas ou após o primeiro lançamento. */
    const mostrarBannerSeRelevante = () => {
      if (instalado || dismissed || !usuarioEngajado || atualizacaoPendente) return;
      if (isIOS || deferredInstallPrompt) $('pwaBanner')?.classList.remove('hidden');
    };
    mostrarAposConversao = () => {
      usuarioEngajado = true;
      mostrarBannerSeRelevante();
    };
    mostrarBannerSeRelevante();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      if (instalado || rodandoInstalado()) return;
      deferredInstallPrompt = e;
      mostrarBannerSeRelevante();
      mostrarBotaoInstalar();
    });

    window.addEventListener('appinstalled', concluirInstalacao);
    on('shareInstallOpt', 'click', () => { $('dialogShare')?.close(); haptic(10); instalar(); });
    on('pwaBannerInstall', 'click', instalar);
    on('pwaBannerClose', 'click', () => {
      $('pwaBanner')?.classList.add('hidden');
      try { localStorage.setItem(STORAGE.pwaBanner, '1'); } catch { /* banner apenas não persistirá */ }
    });
  }

  return {
    initAtualizacoesPWA,
    initPWA,
    mostrarInstalacaoAposConversao: () => mostrarAposConversao(),
  };
}
