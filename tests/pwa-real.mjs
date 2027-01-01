/* AC4-007 — Chrome headless com Service Workers e CacheStorage reais.
   Duas releases sintéticas do mesmo código, duas abas, falha parcial de
   instalação e servidor indisponível. Zero dependências novas. */
import { createServer } from 'node:http';
import { readFile, rm, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ------------------------------------------------ servidor estático */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
};

/* Servidor isolado: o mesmo código do checkout, com carimbos de release
   sintéticos consecutivos. Não acessa produção nem dados de usuários. */
const original = (await readFile(join(raiz, 'js/app.js'), 'utf8')).match(/const APP_VERSION = '(\d+)'/)[1];
const vA = original, vB = String(Number(original) + 1), vC = String(Number(original) + 2);
let versaoRede = vA;
let redeCortada = false;
let falharModulo = false;
let pedidosFalhos = 0;
/* v133: cache intermediário (navegador ou GitHub Pages) que devolve, para o mesmo
   endereço, a cópia antiga do módulo. Na versão vB um nome exportado muda, como na v131. */
let cacheIntermediario = null;
function iniciarServidor() {
  return new Promise(resolve => {
    const srv = createServer(async (req, res) => {
      const versao = versaoRede;
      try {
        let caminho = new URL(req.url, 'http://localhost').pathname;
        if (caminho === '/') caminho = '/index.html';
        if (redeCortada || (falharModulo && caminho === '/js/modules/relatorio.mjs')) {
          pedidosFalhos++;
          res.writeHead(503).end('rede indisponível'); return;
        }
        const arquivo = join(raiz, caminho.replace(/^\/+/, ''));
        const ehModulo = caminho.endsWith('.mjs');
        if (ehModulo && cacheIntermediario?.has(req.url)) {
          res.writeHead(200, { 'Content-Type': MIME['.mjs'], 'Cache-Control': 'no-store' });
          res.end(cacheIntermediario.get(req.url)); return;
        }
        let corpo = await readFile(arquivo);
        if (['/index.html', '/sw.js', '/js/app.js', '/css/styles.css'].includes(caminho) || ehModulo) {
          corpo = corpo.toString('utf8')
            .replace(/\?v=\d+/g, '?v=' + versao)
            .replace(/ac4-v\d+/g, 'ac4-v' + versao)
            .replace(/const (APP|SW)_VERSION = '\d+'/g, (_, tipo) => 'const ' + tipo + "_VERSION = '" + versao + "'")
            .replace(/data-conteudo="\d+"/g, 'data-conteudo="' + versao + '"')
            .replace(/v\d+ &middot;/g, 'v' + versao + ' &middot;')
            .replace(/Nova versão <strong>v\d+<\/strong>/g, 'Nova versão <strong>v' + versao + '</strong>')
            .replace(/Calculadora AC4 — v\d+/g, 'Calculadora AC4 — v' + versao);
        }
        if (cacheIntermediario && versao === vB && (ehModulo || caminho === '/js/app.js')) {
          corpo = corpo.toString('utf8').replace(/\bproximoSabado18\b/g, 'proximoSabado18Novo');
        }
        if (ehModulo) cacheIntermediario?.set(req.url, corpo);
        res.writeHead(200, { 'Content-Type': MIME[extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(corpo);
      } catch { res.writeHead(404).end('não encontrado'); }
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

/* ------------------------------------------------ chrome headless */
function acharChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidatos = process.platform === 'win32'
    ? [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium-browser', '/usr/bin/chromium'];
  const achado = candidatos.find((c) => existsSync(c));
  if (!achado) throw new Error('Chrome não encontrado. Defina CHROME_PATH.');
  return achado;
}

function lancarChrome(chrome, perfil) {
  return new Promise((resolve, reject) => {
    const proc = spawn(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
      '--disable-extensions', `--user-data-dir=${perfil}`,
      '--remote-debugging-port=0', 'about:blank',
    ]);
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Chrome não expôs o DevTools em 60s.\n${stderr}`)), 60000);
    proc.stderr.on('data', (d) => {
      stderr += d;
      const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve({ proc, wsUrl: m[1] }); }
    });
    proc.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

/* ------------------------------------------------ cliente CDP mínimo */
function conectarCDP(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let proximoId = 1;
    const pendentes = new Map();
    const esperasEvento = [];
    const cargasConcluidas = new Set();
    const ouvintes = [];
    ws.addEventListener('open', () => resolve({
      enviar(method, params = {}, sessionId) {
        const id = proximoId++;
        return new Promise((res, rej) => {
          pendentes.set(id, { res, rej, method, origem: new Error().stack });
          ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
        });
      },
      aguardarEvento(method, timeoutMs = 15000, filtro = () => true) {
        return new Promise((res, rej) => {
          const espera = { method, filtro, res: (p) => { clearTimeout(timer); res(p); } };
          const timer = setTimeout(() => {
            const i = esperasEvento.indexOf(espera);
            if (i >= 0) esperasEvento.splice(i, 1);
            rej(new Error(`Timeout aguardando ${method}`));
          }, timeoutMs);
          esperasEvento.push(espera);
        });
      },
      aguardarCarga(sessionId, loaderId, timeoutMs = 20000) {
        if (!loaderId) throw new Error('Navegação sem loaderId');
        const chave = `${sessionId}:${loaderId}`;
        if (cargasConcluidas.has(chave)) return Promise.resolve();
        return this.aguardarEvento('Page.lifecycleEvent', timeoutMs,
          (p, sessao) => sessao === sessionId && p.name === 'load' && p.loaderId === loaderId);
      },
      /* Ouvinte contínuo (não se consome no primeiro evento). Devolve a função que o remove. */
      aoEvento(method, handler) {
        const ouvinte = { method, handler };
        ouvintes.push(ouvinte);
        return () => { const i = ouvintes.indexOf(ouvinte); if (i >= 0) ouvintes.splice(i, 1); };
      },
      fechar: () => ws.close(),
    }));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendentes.has(msg.id)) {
        const { res, rej, method, origem } = pendentes.get(msg.id);
        pendentes.delete(msg.id);
        if (msg.error) rej(new Error(`${method}: ${msg.error.message}\nOrigem do comando:\n${origem}`));
        else res(msg.result);
        return;
      }
      if (msg.method) {
        if (msg.method === 'Page.lifecycleEvent' && msg.params.name === 'load') {
          cargasConcluidas.add(`${msg.sessionId}:${msg.params.loaderId}`);
          if (cargasConcluidas.size > 64) cargasConcluidas.delete(cargasConcluidas.values().next().value);
        }
        for (const o of [...ouvintes]) if (o.method === msg.method) o.handler(msg.params, msg.sessionId);
        for (let i = esperasEvento.length - 1; i >= 0; i--) {
          if (esperasEvento[i].method === msg.method && esperasEvento[i].filtro(msg.params, msg.sessionId)) {
            esperasEvento.splice(i, 1)[0].res(msg.params);
          }
        }
      }
    });
    ws.addEventListener('error', (e) => reject(new Error(`WebSocket: ${e.message || 'falha'}`)));
  });
}


const servidor = await iniciarServidor();
const url = 'http://127.0.0.1:' + servidor.address().port + '/?ac4-test-sw=1';
const perfil = await mkdtemp(join(tmpdir(), 'ac4-pwa-real-'));
const espera = ms => new Promise(resolve => setTimeout(resolve, ms));
let chrome;
let cdp;
const exigir = (ok, mensagem) => {
  if (!ok) throw new Error(mensagem);
  console.log('OK: ' + mensagem);
};
try {
  chrome = await lancarChrome(acharChrome(), perfil);
  cdp = await conectarCDP(chrome.wsUrl);
  const criarAba = async () => {
    const { targetId } = await cdp.enviar('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.enviar('Target.attachToTarget', { targetId, flatten: true });
    await cdp.enviar('Page.enable', {}, sessionId);
    await cdp.enviar('Runtime.enable', {}, sessionId);
    await cdp.enviar('Page.setLifecycleEventsEnabled', { enabled: true }, sessionId);
    await cdp.enviar('Network.enable', {}, sessionId);
    await cdp.enviar('Network.setBlockedURLs', { urls: ['*static.cloudflareinsights.com*'] }, sessionId);
    const avaliar = async expression => {
      const r = await cdp.enviar('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
      return r.result.value;
    };
    const navegar = async (destino = url) => {
      const nav = await cdp.enviar('Page.navigate', { url: destino }, sessionId);
      if (nav.errorText) throw new Error('Navegação: ' + nav.errorText);
      await cdp.aguardarCarga(sessionId, nav.loaderId);
    };
    const aguardar = async (expr, descricao, limite = 25000) => {
      const fim = Date.now() + limite;
      let ultimo;
      while (Date.now() < fim) {
        try { if (await avaliar(expr)) return; } catch (e) { ultimo = e.message; }
        await espera(150);
      }
      throw new Error('Timeout: ' + descricao + (ultimo ? ' (' + ultimo + ')' : ''));
    };
    return { avaliar, navegar, aguardar, sessionId, targetId };
  };
  const versaoController = `(async () => {
    const w = navigator.serviceWorker.controller;
    if (!w) return '';
    return new Promise(resolve => {
      const canal = new MessageChannel();
      const terminar = v => { clearTimeout(t); canal.port1.close(); resolve(v); };
      const t = setTimeout(() => terminar(''), 1000);
      canal.port1.onmessage = e => terminar(e.data.version);
      w.postMessage({ type: 'GET_VERSION' }, [canal.port2]);
    });
  })()`;
  const versaoAtiva = v => `(async () => (await ${versaoController}) === ${JSON.stringify(v)})()`;
  const pronto = v => `window.__ac4Version === ${JSON.stringify(v)} && document.documentElement.classList.contains('app-ready')`;
  const banner = v => `!document.getElementById('updateBanner').classList.contains('hidden') && document.getElementById('updateVersion').textContent.includes('v' + ${JSON.stringify(v)})`;
  const fecharDialogos = `document.querySelectorAll('dialog[open]').forEach(d => d.close()); true`;
  const clicar = id => `document.getElementById(${JSON.stringify(id)}).click(); true`;
  /* v133: app.js novo com módulo antigo guardado no caminho (travou a v131 no iPhone). */
  cacheIntermediario = new Map();
  const C = await criarAba();
  const semWorker = url.replace('?ac4-test-sw=1', '');
  await C.navegar(semWorker);
  await C.aguardar(pronto(vA), 'versão A sem worker');
  versaoRede = vB;
  await C.navegar(semWorker);
  await C.aguardar(pronto(vB), 'versão B com módulos antigos no cache intermediário');
  exigir(cacheIntermediario.size > 30, 'app novo abre mesmo com módulos antigos guardados no caminho');
  await C.avaliar('localStorage.clear(); true');
  await cdp.enviar('Target.closeTarget', { targetId: C.targetId });
  cacheIntermediario = null;
  versaoRede = vA;
  const A = await criarAba();
  await A.navegar();
  await A.aguardar(pronto(vA), 'app A');
  await A.aguardar(versaoAtiva(vA), 'worker A ativo');
  const semente = [{ id: 'pwa-sintetica', inicio: '2027-07-06T08:00', fim: '2027-07-06T20:00', descricao: 'Teste PWA', origem: 'AC4', qtdPm: 1, status: 'planejada' }];
  await A.avaliar(`localStorage.setItem('pmgoEscalas', ${JSON.stringify(JSON.stringify(semente))}); localStorage.setItem('pmgoNovidadesVistas', ${JSON.stringify(vA)}); true`);
  await A.navegar();
  await A.aguardar(pronto(vA), 'histórico A');
  await A.avaliar(fecharDialogos);
  const salvo = await A.avaliar(`localStorage.getItem('pmgoEscalas')`);
  const total = await A.avaliar(`document.getElementById('totValor').textContent`);
  const B = await criarAba();
  await B.navegar();
  await B.aguardar(pronto(vA), 'aba B versão A');
  await B.avaliar(fecharDialogos);
  exigir(await B.avaliar(`localStorage.getItem('pmgoEscalas') === ${JSON.stringify(salvo)}`), 'duas abas usam dados sintéticos íntegros');
  versaoRede = vB;
  await A.avaliar(`(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); return true; })()`);
  await A.aguardar(banner(vB), 'banner B na primeira aba');
  await B.avaliar(`document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); true`);
  await B.aguardar(banner(vB), 'banner B na segunda aba');
  exigir(await A.avaliar(pronto(vA)) && await B.avaliar(pronto(vA)), 'nova release espera sem recarregar abas');
  await cdp.enviar('Target.activateTarget', { targetId: A.targetId });
  await A.avaliar(clicar('updateLater'));
  exigir(await A.avaliar(`document.getElementById('updateBanner').classList.contains('hidden')`), 'adiamento oculta o banner');
  await cdp.enviar('Target.activateTarget', { targetId: B.targetId });
  await B.avaliar(`document.getElementById('escalaDescricao').value = 'rascunho sintético'; document.getElementById('updateNow').click(); true`);
  await B.aguardar(`document.getElementById('dialogConfirm').open`, 'confirmação de rascunho');
  await B.avaliar(clicar('dialogCancel'));
  exigir(await B.avaliar(`document.getElementById('escalaDescricao').value === 'rascunho sintético' && window.__ac4Version === ${JSON.stringify(vA)}`), 'cancelar preserva rascunho e versão');
  await B.avaliar(`document.getElementById('escalaDescricao').value = ''; setTimeout(() => document.getElementById('updateNow').click(), 100); true`);
  await B.aguardar(pronto(vB), 'aba B atualizada explicitamente');
  await B.aguardar(versaoAtiva(vB), 'worker B ativo');
  await A.aguardar(banner(vB), 'banner adiado reaparece após ativação em outra aba');
  exigir(await A.avaliar(pronto(vA)), 'aba que adiou continua executando a release anterior');
  await cdp.enviar('Target.activateTarget', { targetId: A.targetId });
  await A.avaliar(`document.getElementById('escalaDescricao').value = 'segundo rascunho'; document.getElementById('updateNow').click(); true`);
  await A.aguardar(`document.getElementById('dialogConfirm').open`, 'rascunho protegido com worker já ativo');
  await A.avaliar(clicar('dialogCancel'));
  exigir(await A.avaliar(`document.getElementById('escalaDescricao').value === 'segundo rascunho'`), 'aba antiga mantém formulário após cancelar');
  await A.avaliar(`document.getElementById('escalaDescricao').value = ''; setTimeout(() => document.getElementById('updateNow').click(), 100); true`);
  await A.aguardar(pronto(vB), 'aba A atualizada sem depender de controllerchange');
  const novidades = v => `document.getElementById('dialogNovidades').dataset.conteudo === ${JSON.stringify(v)} && document.getElementById('dialogNovidades').querySelector('.whats-new-badge').textContent.includes('v' + ${JSON.stringify(v)})`;
  exigir(await A.avaliar(novidades(vB)) && await B.avaliar(novidades(vB)), 'conteúdo e badge da release atual em ambas as abas');
  await A.avaliar(fecharDialogos);
  await B.avaliar(fecharDialogos);
  exigir(await A.avaliar(`localStorage.getItem('pmgoEscalas') === ${JSON.stringify(salvo)} && document.getElementById('totValor').textContent === ${JSON.stringify(total)}`), 'atualização preserva histórico e centavos');
  versaoRede = vC;
  falharModulo = true;
  const pedidosAntes = pedidosFalhos;
  await A.avaliar(`(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    window.__instalacaoFalhou = false;
    const observar = w => {
      if (!w) return;
      const verificar = () => { if (w.state === 'redundant') window.__instalacaoFalhou = true; };
      w.addEventListener('statechange', verificar); verificar();
    };
    r.addEventListener('updatefound', () => observar(r.installing));
    try { await r.update(); observar(r.installing); } catch { window.__instalacaoFalhou = true; }
    return true;
  })()`);
  await A.aguardar(`window.__instalacaoFalhou === true`, 'instalação C recusada');
  exigir(pedidosFalhos > pedidosAntes, 'falha real de download durante instalação');
  exigir(await A.avaliar(versaoAtiva(vB)) && await A.avaliar(pronto(vB)), 'versão B permanece operacional após instalação incompleta');
  redeCortada = true;
  await cdp.enviar('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, A.sessionId);
  await A.navegar();
  await A.aguardar(pronto(vB), 'abertura offline versão B');
  exigir(await A.avaliar(versaoAtiva(vB)), 'worker real serve release anterior offline');
  exigir(await A.avaliar(`localStorage.getItem('pmgoEscalas') === ${JSON.stringify(salvo)} && document.getElementById('totValor').textContent === ${JSON.stringify(total)}`), 'offline preserva histórico e totais');
  await A.avaliar(fecharDialogos);
  await A.avaliar(`document.getElementById('escalaInicio').value = '2027-07-07T08:00'; document.getElementById('escalaDuracao').value = '12'; document.getElementById('escalaDuracao').dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('btnSubmit').click(); true`);
  await A.aguardar(`JSON.parse(localStorage.getItem('pmgoEscalas')).length === 2`, 'lançamento offline');
  exigir(await A.avaliar(`JSON.parse(localStorage.getItem('pmgoEscalas')).some(e => e.id === 'pwa-sintetica')`), 'lançamento offline mantém registro anterior');
  await A.navegar();
  await A.aguardar(pronto(vB), 'reabertura offline');
  exigir(await A.avaliar(`JSON.parse(localStorage.getItem('pmgoEscalas')).length === 2`), 'reabertura offline preserva novo lançamento');
  console.log('PWA REAL OK — atualização explícita, duas abas, rascunho, falha parcial e offline.');
} finally {
  cdp?.fechar();
  chrome?.proc.kill();
  servidor.close();
  await rm(perfil, { recursive: true, force: true }).catch(() => {});
}
