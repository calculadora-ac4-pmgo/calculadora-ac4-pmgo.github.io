/* Service Worker — Calculadora AC4
   Estratégia (v87): os arquivos do app vêm da cópia COMPLETA da versão instalada
   (cache primeiro). Uma versão nova é baixada inteira na instalação (addAll é tudo
   ou nada) e só passa a valer quando o usuário toca em "Atualizar agora" ou reabre
   o app. Até a v86 era network-first arquivo por arquivo: se a rede falhasse no meio
   de uma atualização, o app juntava arquivos novos com antigos do cache e podia
   nem abrir (relato do gestor no iPhone, 05/11/2026). */
const CACHE = 'ac4-v134';
const SW_VERSION = '134';
const SHELL = [
  './',
  './index.html',
  './css/styles.css?v=134',
  './js/app.js?v=134',
  './js/theme.js?v=134',
  './js/inicio-seguro.js?v=134',
  // v133: módulos com a versão no endereço, igual aos imports (tools/bump-version.mjs)
  './js/modules/formato.mjs?v=134',
  './js/modules/calculo.mjs?v=134',
  './js/modules/portarias.mjs?v=134',
  './js/modules/agenda.mjs?v=134',
  './js/modules/busca.mjs?v=134',
  './js/modules/goias.mjs?v=134',
  './js/modules/ui/calendario.mjs?v=134',
  './js/modules/persistencia.mjs?v=134',
  './js/modules/lote.mjs?v=134',
  './js/modules/templates.mjs?v=134',
  './js/modules/relatorio.mjs?v=134',
  './js/modules/pdf.mjs?v=134',
  './js/modules/ui/dinheiro.mjs?v=134',
  './js/modules/ui/proxima-escala.mjs?v=134',
  './js/modules/ui/explicar-valor.mjs?v=134',
  './js/modules/ui/repetir-semana.mjs?v=134',
  './js/modules/repetir-semana.mjs?v=134',
  './js/modules/ui/texto-escala.mjs?v=134',
  './js/modules/texto-escala.mjs?v=134',
  './js/modules/limite-horas.mjs?v=134',
  './js/modules/pwa.mjs?v=134',
  './js/modules/ui/avisos.mjs?v=134',
  './js/modules/ui/observabilidade.mjs?v=134',
  './js/modules/ui/aparencia.mjs?v=134',
  './js/modules/ui/dados.mjs?v=134',
  './js/modules/ui/exportacoes.mjs?v=134',
  './js/modules/ui/compartilhar.mjs?v=134',
  './js/modules/ui/planejamento.mjs?v=134',
  './js/modules/ui/painel-lancamento.mjs?v=134',
  './js/modules/ui/rascunho.mjs?v=134',
  './js/modules/ui/lista-escalas.mjs?v=134',
  './js/modules/ui/formulario.mjs?v=134',
  './js/modules/ui/modelos.mjs?v=134',
  './js/modules/ui/agenda-dias.mjs?v=134',
  './manifest.webmanifest',
  './assets/brasao-19-crpm.webp',
  './assets/icon.svg',
  './assets/icon-maskable.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/fonts/inter-latin.woff2',
  './assets/fonts/inter-latin-ext.woff2',
];

/* v121: cada arquivo é baixado por um endereço único desta versão (?sw=N) e guardado
   no endereço normal. Os módulos (js/modules/*.mjs) não levavam versão na URL até a v132; só com
   cache: 'reload' o iPhone e a CDN do GitHub Pages chegaram a entregar o módulo de uma
   versão anterior dentro da cópia nova (tela da v120 com o calendário da v118, 17/12/2026).
   Baixa tudo primeiro e só grava se todos vierem: nunca uma versão pela metade. */
const enderecoDaVersao = (u) => {
  const url = new URL(u, location);
  url.searchParams.set('sw', SW_VERSION);
  return url.href;
};

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const respostas = await Promise.all(SHELL.map(async (u) => {
      const resp = await fetch(new Request(enderecoDaVersao(u), { cache: 'reload' }));
      if (!resp.ok) throw new Error(`instalação: ${u} respondeu ${resp.status}`);
      // Lê o corpo já: resposta parada segura a conexão, e com ~45 arquivos o navegador
      // esgota as conexões por servidor e a instalação trava (visto no teste PWA real).
      const corpo = await resp.blob();
      return [u, new Response(corpo, { status: resp.status, statusText: resp.statusText, headers: resp.headers })];
    }));
    const c = await caches.open(CACHE);
    await Promise.all(respostas.map(([u, resp]) => c.put(new Request(u), resp)));
  })());
});

/* A nova versão aguarda o comando explícito da interface. Isso evita
   recarregar o aplicativo enquanto uma escala ainda está sendo preenchida. */
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'GET_VERSION') event.ports[0]?.postMessage({ version: SW_VERSION });
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // Requisições de terceiros, se introduzidas no futuro, não são interceptadas.
  if (new URL(request.url).origin !== location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Navegação (abrir o app, inclusive com ?query) sempre recebe o index.html desta versão.
    const navegacao = request.mode === 'navigate';
    const guardado = navegacao
      ? (await cache.match('./index.html')) || (await cache.match('./'))
      : await cache.match(request);
    if (guardado) return guardado;
    // Fora da cópia da versão (1ª visita, arquivo novo): busca na rede e guarda.
    try {
      const resp = await fetch(request, { cache: 'no-cache' });
      if (resp.ok) await cache.put(request, resp.clone());
      return resp;
    } catch {
      return Response.error();
    }
  })());
});
