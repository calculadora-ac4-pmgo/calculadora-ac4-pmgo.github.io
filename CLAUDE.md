# Calculadora AC4 — contexto para agentes de IA

Aplicação web estática/PWA que estima horas diurnas/noturnas e o valor do Serviço
Extraordinário AC4 (Portaria SSP nº 621/2026, Goiás). Público: policiais militares, uso
majoritário em **celular**. Produção: <https://calculadora-ac4-pmgo.github.io/> (GitHub Pages).

## Escopo do produto (leia antes de qualquer tarefa)

**Finalidade:** planejamento, cálculo, acompanhamento e conferência do Serviço Extraordinário AC4 da PMGO — escalas, horas diurnas e noturnas, valores pela Portaria, limite mensal, planejamento e exportações.

**Fora do escopo:** imposto de renda, leitura de contracheque, folha de pagamento e qualquer módulo de finanças pessoais. Isso pertence ao **Quantum Finance** (`welitonsp/quantum-finance`). Em 12/2026 um módulo de IR entrou aqui por engano (v103) e saiu na v104: [relatório](docs/INCIDENTE-IR-V103.md). O teste "Escopo do app (AC4)" bloqueia a volta.

**Antes de qualquer alteração**, confirme que está no repositório certo:

```bash
git rev-parse --show-toplevel
git remote -v          # deve ser calculadora-ac4-pmgo/calculadora-ac4-pmgo.github.io
git branch --show-current
git status
```

Se o pedido tratar de IR, contracheque, renda, patrimônio ou planejamento financeiro pessoal, **pare e confirme com o dono** se o destino não é o Quantum Finance.

## Comece por aqui

1. **Backlog e estratégia:** [`docs/ESTUDO_ESTRATEGICO_v67.md`](docs/ESTUDO_ESTRATEGICO_v67.md). A seção
   *Backlog executável* lista as próximas tarefas em ordem; marque `[x]` com versão e PR ao concluir.
2. **Regras invioláveis e onboarding:** fim de [`docs/DIARIO_DE_BORDO.md`](docs/DIARIO_DE_BORDO.md).
3. **Base normativa (antes de mexer em cálculo):** [`docs/portaria-ssp-621-2026.md`](docs/portaria-ssp-621-2026.md).
4. **Design system:** [`docs/DESIGN.md`](docs/DESIGN.md). **Histórico por versão:** [`CHANGELOG.md`](CHANGELOG.md).
5. **Arquitetura e índice dos documentos:** [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) (diagrama, "onde mexer para…") e [`docs/README.md`](docs/README.md). Documentos superados ficam em `docs/historico/`; o teste "Links dos documentos" bloqueia link relativo quebrado nos `.md`.

## Arquitetura em uma tela

- Sem build, sem framework, **sem dependências em produção**. `index.html` + `css/styles.css` (**gerado**, ver abaixo) + `js/app.js` (IIFE: estado, eventos e orquestração da UI) + `js/modules/*.mjs`:
  - dados: `portarias` (fonte única das normas: valores, DOE, vigência);
  - funções puras: `calculo` (regra da Portaria), `formato`, `agenda` (.ics/links), `persistencia`, `templates` (HTML da lista), `relatorio` (PDF/CSV/texto compartilhado; `dadosRelatorio` e `COLUNAS_RELATORIO` são a base comum), `pdf` (arquivo PDF escrito direto, usado no iPhone/iPad, v86), `lote` (lançar em outros dias, v79);
  - `pwa` (fábrica `criarPWA(ctx)`: atualização e instalação);
  - `ui/` (v74–v75): um módulo por área da interface (`avisos`, `observabilidade`, `aparencia`, `dados`, `exportacoes`, `compartilhar`, `planejamento`, `formulario`, `painel-lancamento`, `rascunho`, `lista-escalas`, `modelos`, `agenda-dias`), cada um com uma fábrica `criarX(ctx)` que não toca o DOM ao ser criada. O lançamento tem três partes (v130): `painel-lancamento` (painel do celular), `rascunho` (o que ficou no meio) e `formulario` (campos, validação, gravação); a lista e as ações de cada escala ficam em `lista-escalas`. Módulos com eventos próprios expõem `ligarEventos()`, chamado pelo `init()`; ligações **entre** áreas (ex.: opções do Compartilhar que exportam ou fazem backup) ficam no `init()`. O `app.js` (~400 linhas) só tem estado, ligação, `render()` e `init()`. Estado só via o objeto `estado` do `app.js` (getters/setters). **Módulo de UI não importa outro módulo de UI**; o `app.js` cria todos no topo e repassa as dependências. Consts do `app.js` declaradas mais abaixo vão como função de chamada tardia (`calcularEscala: (e) => calcularEscala(e)`), para evitar zona morta (TDZ);
  - `testes` (suítes de regressão, **import dinâmico só em localhost**; testes aguardam `window.__ac4TestesProntos`).
  - **Todo endereço de módulo leva `?v=N` (v133)**: imports, `SHELL` e `modulepreload`. O `bump-version` atualiza todos; import novo já entra com a versão atual. Sem isso, a v131 travou na abertura (módulo antigo do cache com `app.js` novo). O teste "Módulos com a versão no endereço" confere.
  - Módulo novo? Coloque no `SHELL` do `sw.js` (o teste "Módulos no cache offline" confere) **e** um `<link rel="modulepreload" … fetchpriority="low">` no `index.html` (v102; o teste "Módulos pré-carregados (LCP)" confere).
- **CSS (desde a v76):** edite `css/src/NN-area.css` e rode `node tools/montar-css.mjs`, que junta os fontes em ordem alfabética no único `css/styles.css` publicado. Os fontes são fatias contínuas: a cascata depende da ordem, então regra nova vai no arquivo da área, e regra de celular vai em `90-responsivo.css`. O teste "CSS montado a partir de css/src" bloqueia `styles.css` editado direto ou desatualizado. `css/src/` não vai para o site (deploy.yml).
- Dados **só no aparelho** (`localStorage`, chaves `pmgo*`). Nunca coletar dados pessoais (LGPD).
- `sw.js` (desde a v87): **cache primeiro, da cópia completa da versão instalada**; a versão nova é baixada inteira na instalação e só vale com confirmação do usuário (`SKIP_WAITING` via banner) ou ao reabrir o app. Não voltar ao network-first arquivo por arquivo: com rede falhando, misturava versões e o app não abria (teste "Atualização sem mistura de versões"). Arquivo novo do app entra no `SHELL`.
- **Instalação da versão (v121):** o `sw.js` baixa cada arquivo do `SHELL` por `?sw=<versão>` e guarda no endereço normal. Até a v132 os módulos `.mjs` não tinham versão na URL; baixar pelo endereço normal deixou o iPhone com HTML da v120 e `agenda-dias.mjs` da v118 (horários não mudavam). Não voltar ao `addAll` com endereço normal. Leia o corpo de cada resposta (`blob()`) antes de gravar: ~45 respostas paradas esgotam as conexões do navegador e a instalação trava (teste PWA real).
- `js/inicio-seguro.js` (v87): script clássico que mostra o aviso "O aplicativo não terminou de carregar" com **Recarregar** se o `<html>` continuar `.app-pending` após 10 s. Não depende dos módulos; nunca recarrega sozinho.
- Não há mais limpeza forçada: o `js/force-update.js` (v65–v68) recarregava a página a cada versão sem perguntar e foi removido na v69. Caches antigos são apagados no `activate` do `sw.js`. **Não reintroduzir** (o teste "Atualização PWA" bloqueia).
- **CSP** em `index.html`: `style-src 'self'` bloqueia atributos `style="…"` em HTML injetado. Para estilo dinâmico use CSSOM (`el.style.x = …`) ou classes.

## Fluxo de trabalho obrigatório

1. Branch → commits → `npm run verify` (lint + unit + smoke + equivalência + mobile + mobile-v55 + vitals) → PR → CI verde → `gh pr merge --merge --delete-branch` → acompanhar o deploy da `main` → **conferir o site publicado** (ex.: `curl -s https://calculadora-ac4-pmgo.github.io/sw.js | sed -n 4,5p`). Não declarar concluído só com o workflow verde.
2. Mudou `index.html`, `css/` ou `js/`? **Bump de versão:** `node tools/bump-version.mjs <n>` (atualiza index, sw, app.js, `css/src/00-base.css` e package.json, e monta o `styles.css`). Versão atual: **v140** → próxima **v141**.
3. Todo bump exige **entrada nova no topo do `CHANGELOG.md`** com a mesma versão (o teste "Release" falha se não houver) e, se houver novidade para o usuário, o conteúdo do `#dialogNovidades` em `index.html` (**exatamente 3 itens** na lista; o smoke confere) **e o atributo `data-conteudo` com a versão atual** — sincronizado pelo bump e verificado pelo teste Release. Todo bump do app exige três itens coerentes; CI/documentação sem mudança no app não recebe bump. **Melhorias percebidas pelo policial, inclusive desempenho e confiabilidade, devem receber aviso atualizado** com três itens claros e verdadeiros, mesmo quando não houver recurso novo. Alterações só de CI/documentação não exigem aviso. O aviso não deve reaparecer após confirmação nem interromper instalações novas.
4. **Equivalência da interface** (`tests/equivalencia.mjs`): compara lista, totais, planejamento, CSV, PDF, texto compartilhado e agenda com `tests/fixtures/equivalencia.json`. Mudança visual ou de texto **intencional**: `node tests/equivalencia.mjs --atualizar` e explicar a diferença no PR. Refatoração: a fotografia **não** pode mudar. Ela não cobre os textos de toast; para isso existe o teste **"Textos preservados em refatoração"** (unit), que compara todos os literais de `js/app.js` + `js/modules/ui/*.mjs` com `tests/fixtures/literais.json`. Texto alterado de propósito: `LITERAIS_ATUALIZAR=1 node tests/run-tests.mjs` e explicar no PR.
5. Os testes regeneram PNGs em `artifacts/v55/`. Não commitar isso por acidente: `git checkout -- artifacts/` antes do `git add`.
6. Mensagens de commit e PR em português, no estilo do histórico (`feat(v66): …`, `fix: …`, `ci: …`).

## Armadilhas conhecidas (aprendidas na prática)

- **Incidente v65:** o PR #58 colocou o redesign numa pasta `ac4-v65-files/` e o commit seguinte a apagou em vez de mover. O CI passou porque testava o código antigo. Hoje o teste "Release" bloqueia pastas `ac4-vNN-files/` na raiz. Arquivos novos vão **direto no lugar final**.
- **Testes com número de versão fixo quebram o deploy** a cada bump. Leia a versão de `APP_VERSION` (`js/app.js`) ou de `window.__ac4Version` no navegador.
- **Valor = cada faixa (AD/AN/VD/VN) arredondada para a hora mais próxima** (30 min sobe), como o `ROUND` da planilha do gestor — decisão de 08/11/2026 (v93). Motivo: o sistema oficial exige lançar com ":01" depois de escala ordinária, e com "só horas inteiras" (v71–v92) 13h59 pagava 13h. Não voltar a truncar nem ao pagamento proporcional por minuto.
- **Limite de 192 h por mês (v97)** é do policial (confirmado pelo gestor em 10/11/2026; não consta na transcrição em `docs/`): fica só em `LIMITE_HORAS_MES` (`js/modules/limite-horas.mjs`). Conta horas pagas, no mês em que a escala começa, **só de escala individual (1 PM)**. Escala com mais de um PM é planejamento da seção: não soma horas nem avisa (v99). O app avisa e pergunta (formulário, lote e repetir a semana, todos via `perguntaLimite()`); nunca bloqueia o lançamento.
- **Portaria nova:** acrescentar entrada no fim de `js/modules/portarias.mjs` (nunca editar uma publicada), pôr `vigenciaFim` na anterior e atualizar a faixa `.tariff-strip` do `index.html` e a transcrição em `docs/`. O teste "Fonte única da Portaria" confere.
- **Datas de teste** precisam estar na vigência da Portaria (≥ 01/07/2026); antes disso o formulário (`validarFormulario`, via `regraNormativaParaData`) recusa a escala.
- **Toasts são enfileirados** (um por vez, ~3,8 s cada). Em testes, não espere um toast específico logo após outras ações; teste a regra pela função e o fluxo real com recarga da página.
- **Ganchos de teste** só em localhost: `window.__ac4SimularAtualizacao`, `window.__ac4LembrarBackup`, `window.__ac4Testes*`.
- **Proteção da `main` vale para admin** (desde 23/09/2026): PR obrigatório, check `test` obrigatório, branch atualizada com a `main` (`strict`), conversas resolvidas, merge commit permitido (sem exigência de histórico linear). Não há bypass: CI vermelho se resolve com correção ou `gh run rerun <id> --failed`. Para uma emergência real, o gestor desliga temporariamente em *Settings → Branches* e religa em seguida.
- **Testes de desempenho oscilam em máquina carregada.** Antes de concluir que houve regressão, compare com a `main` nas mesmas condições (ex.: `git worktree add` da `main` e rodar os dois alternadamente). O CI em runner limpo é o juiz.
- **Smoke no runner:** se falhar com "Chrome não expôs o DevTools", é infraestrutura: `gh run rerun <id> --failed`. Se o job de *deploy* do Pages falhar, usar `gh workflow run deploy.yml`.
- **Abrir sheet/painel no celular (INP, v102):** `inert` no fundo recalcula o estilo da página inteira. Aplique depois do primeiro paint (`agendarFundoInerte` no `painel-lancamento.mjs`), nunca no mesmo frame do toque. O `showModal()` dos `<dialog>` tem o mesmo custo e não dá para evitar: não abra diálogo e mude muita coisa no mesmo toque.
- **`window.print()`** bloqueia a thread até o diálogo fechar: chame via `aposProximoPaint` (senão o tempo no diálogo entra no INP).
- **No app instalado do iPhone, `window.print()` não abre nada** (v86). No iPhone/iPad o PDF é gerado por `js/modules/pdf.mjs` e entregue por `navigator.share` com arquivo, ainda dentro do toque (o iOS exige o gesto). Coluna nova no relatório: mude `COLUNAS_RELATORIO` **e** as larguras do CSS de impressão (o teste "PDF do iPhone" confere que são iguais).
- **Mover código com troca automática de nomes corrompe textos.** Na v74, trocar `escalas` por `estado.escalas` com regex também alterou mensagens ("As estado.escalas ficam…"). Troque só referências de código e compare os literais com a versão anterior.
- **Letra nova abaixo de 12/14 px é bloqueada** pelo teste "Piso de fonte (R6)" (`tools/piso-fonte.mjs`): rótulo ≥ 12 px (`var(--fs-rotulo)`), leitura ≥ 14 px (`var(--fs-leitura)`). Texto de leitura novo entra em `tests/fixtures/fontes-leitura.json`. `@media print` fica fora. Tamanho em `em`/`%`/`calc` o verificador não avalia e acusa. Inventário em `docs/inventario-fontes-v77.md`.
- **Verde e vermelho de texto (v128):** use `var(--valor-texto)` e, sobre `--danger-soft`, `var(--danger-forte)`. `--green-600` em letra não chega a 4,5:1 no tema claro; o teste "Contraste do verde e do vermelho de texto" bloqueia. Botão com texto visível não leva `aria-label` diferente dele (WCAG 2.5.3): complemente com `.sr-only`.
- **Cores da PMGO (v140, gestor, 02/01/2027):** azul na frente, amarelo nos botões, verde de apoio, conforme o manual da PM/5 (`docs/DESIGN.md`). Amarelo puro sobre branco não aparece: linha usa `--amarelo-linha`, foco usa `--primary-text`, texto sobre amarelo usa `--sobre-amarelo`. Não trazer de volta marinho e dourado nem acrescentar logotipo ou brasão da PMGO.
- **Nunca edite `css/styles.css` direto**: ele é sobrescrito pelo `tools/montar-css.mjs`. Edite `css/src/` (v76).
- **Documentos podem estar desatualizados.** Confirme no código antes de afirmar que um recurso existe (ex.: a importação `.ics` foi removida na v48, mas `docs/historico/ESCOPO_MVP.md` ainda a cita, item R7 do backlog).
- **Usabilidade por toque se prova com toque real (v119).** `click()` e `scrollIntoView` ignoram elemento por cima e controle fora da tela (a v118 passou nos testes e falhou no celular). Para UI de toque use `rodarToqueReal` em `tests/mobile-check.mjs`: `Input.dispatchTouchEvent` (touchStart/touchEnd) por coordenadas, conferindo antes que o alvo está na tela, livre (`elementFromPoint`) e ≥ 44 px. `Input.synthesizeTapGesture` não gera `click` no Chrome headless. Na janela do lote, controle novo vai no *dock* (irmão da área que rola), nunca em `position: sticky` por cima do conteúdo.
- **Lançar escala abre a agenda de lote sozinha** (celular: sempre, v134; computador: 1ª do mês, v81). Teste de navegador que salva escala precisa fechar `#dialogLote` (`#loteFechar`) antes de seguir; com a janela aberta o resto da página fica inerte e o lembrete de backup não aparece.
- **O calendário de lote é ponto forte do app (gestor, 01/01/2027):** no celular ele abre direto depois de cada lançamento (v134), sem nenhuma janela no caminho; no computador, na 1ª escala do mês e pelo atalho do aviso. A v131 pôs um cartão no meio e tirou o atalho; o teste de toque real cobre. No rodapé dele há **um valor só** (v137): total do mês, lançadas mais marcadas; dois valores confundiram o gestor. A própria data marca e desmarca (v138), **sem pergunta nem texto novo** (gestor, 02/01/2027): tocar no dia em edição desmarca, tocar em outro dia marcado abre a edição; toque duplo é ignorado. Em teste, espere mais de 350 ms entre dois toques no mesmo dia.
- **"Nova escala" no celular abre o calendário, não o formulário (v139, gestor, 02/01/2027):** `agendaDias.abrirNova()` com base virtual (`baseNovaEscala`, `nova: true`, nunca gravada). O formulário fica no botão `#loteFormulario` (vira "Rascunho" se houver um). Em teste: `mobileAdd` e depois `loteFormulario` para chegar aos campos.
- **Celular (auditoria v100):** campo de formulário no celular precisa de letra ≥ 16 px (senão o iPhone amplia a tela ao focar); o aviso de instalação fica acima da barra de baixo, nunca sobre o cabeçalho; confira telas novas em 360×640, onde valores e rótulos cortam primeiro. No celular a ordem dos blocos da tela inicial é trocada só no CSS (`order` em `90-responsivo.css`, v101): bloco novo na `.layout` precisa de `order` próprio, senão vai para o topo.
- **Revisão visual é obrigatória** em mudanças de UI: capturas em 390 px e 1280 px, temas claro e escuro (o harness de `tests/mobile-v55-check.mjs` serve de base).
