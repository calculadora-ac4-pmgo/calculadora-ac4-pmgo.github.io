# AC4 — Plano Master Mobile First / Field First

Auditoria: 17/12/2026. Base v104: `afeeceb010415dedd6049ff7bb49798b4e61ad19`. Repositório exclusivo: calculadora-ac4-pmgo/calculadora-ac4-pmgo.github.io. Produção: https://calculadora-ac4-pmgo.github.io/.

## Diretrizes
- Público prioritário: policial no celular, uso com uma mão, contraste elevado, teclado e interrupções; somente em condições seguras.
- Preservar PWA offline, arquitetura estática sem dependências de produção, custo zero, privacidade, design system e regras oficiais. IR e contracheque fora do escopo.
- Seguir [CLAUDE.md](../CLAUDE.md), [DESIGN.md](DESIGN.md) e [ARQUITETURA.md](ARQUITETURA.md). Reconciliar com backlog existente antes de implementar.
- Medir, reproduzir, corrigir. Não flexibilizar testes nem alterar regras financeiras sem validação.

## Baseline Cloudflare Web Analytics

Período exibido 17/11–17/12/2026, bots excluídos. Visitas estimadas: 1.500; 1.260 mobile (84%), 240 desktop (16%). Android 650, iOS 590. Painéis indicam amostragem de 10% em determinados relatórios e totais semelhantes em 24h/30d: validar intervalo antes de projeções. Não são usuários únicos.

| Indicador | Baseline | Meta interna (não garantia) |
|---|---:|---:|
| LCP P75 | 1.236 ms | ≤ 1.200 ms |
| LCP P99 | 15.238 ms | investigar cauda |
| LCP bom | 93% (1.140/1.220) | ≥ 98% |
| INP P75 | 136 ms | ≤ 100 ms |
| INP bom | 89% (340/380) | ≥ 98% |
| CLS bom | 100% (640/640) | preservar |
| Lote | 320 ms | ≤ 200 ms |
| Ação do menu | 304 ms | ≤ 200 ms |
| Nova escala | 280 ms | ≤ 200 ms |
| Planejamento | 224 ms | ≤ 200 ms |
| Carregamento Android | 1.247 ms | ≤ 1.000 ms |

Cada elemento lento teve contagem reportada de 10 ocorrências. LCP: render delay 858 ms (77% das subpartes P75); INP: presentation delay 107 ms (75%). Hipóteses, não causa comprovada. Dois frames em laboratório são proxy, não INP RUM.

## Backlog consolidado

| ID | Entrega | Aceitação / estado inicial |
|---|---|---|
| AC4-001 | Lote | Reproduzir e medir; preservar gravação única, conflitos e desfazer |
| AC4-002 | Menu de ações | Identificar ação lenta, preservar foco |
| AC4-003 | Nova escala | Preservar v102; CPU, teclado e seletor de hora |
| AC4-004 | Planejamento | Medir expansão; preservar CLS |
| AC4-005 | Render global | Profiling, cache e paginação já existentes; equivalência |
| AC4-006 | LCP de cauda | Cold/warm cache, rede lenta e pouca memória |
| AC4-007 | PWA | Upgrade interrompido, offline e versões consistentes |
| AC4-008 | Retirada do IR | PR #120, CI e deploy 50067105871 confirmados; cliente pendente |
| AC4-009 | Android | Chrome, aparelho modesto e teclado |
| AC4-010 | iPhone | Safari/PWA real, exportações e safe areas |
| AC4-011 | Samsung Internet | Compatibilidade e desempenho |
| AC4-012 | Lançamento rápido | Modelos, repetição, duração e texto existentes |
| AC4-013 | Rascunhos | Recuperar interrupção; não criar escala sem confirmação |
| AC4-014 | Ergonomia | Uma mão, toque 44–48 px e navegação validada |
| AC4-015 | Legibilidade | Contraste, WCAG AA, VoiceOver/TalkBack, sol e noite |
| AC4-016 | Agenda | Calendário permanente, datas reais e fuso de Goiás |
| AC4-017 | Motor de cálculo | Normas, vigência, arredondamento, limites e origens |
| AC4-018 | Histórico | Não recalcular valores conferidos silenciosamente |
| AC4-019 | Pagamentos | Valor recebido vs previsto, parcial e competência |
| AC4-020 | Filtros | Texto, data, valor, horas, origem, situação e total |
| AC4-021 | Backup | Integridade, migrações, recuperação e duplicidades |
| AC4-022 | Modos | Policial prioritário; administrativo secundário |
| AC4-023 | Relatórios | Aprimorar exportações sem caráter oficial indevido |
| AC4-024 | Orçamento | Simulação pelo motor vigente após aprovação de arquitetura |
| AC4-025 | Cloudflare API | Confirmar capacidade, leitura e limites gratuitos |
| AC4-026 | Relatórios RUM | Amostra, filtros, intervalo e versão |
| AC4-027 | Regressões | Testes de interação, integridade e gates existentes |
| AC4-028 | Antes/depois | Mesmas condições, mediana e dispersão |
| AC4-029 | Aparelhos reais | Android/iPhone físicos; emulação não substitui |
| AC4-030 | Auditoria final | Segurança, cálculo, offline, acessibilidade, produção e custo |

## Primeira entrega

Cenário diagnóstico no teste Web Vitals existente: medir planejamento, menu, calendário e lote; verificar persistência sem duplicidade e desfazer. Gates anteriores intactos. Nenhuma alteração de produção ou bump de versão nessa entrega.

## Protocolo

1. Verificar repositório, HEAD, PRs e conflitos. Branch isolada.
2. Executar npm ci e npm run verify; registrar CI e traces com históricos sintéticos (5/120/300/500/1000 escalas), CPU/rede limitadas e cold/warm cache conforme cenário.
3. Corrigir causas comprovadas em PRs pequenos. Preservar equivalência. Bump de versão quando alterar app conforme CLAUDE.md.
4. Merge conforme autorização e checks; confirmar SHA publicado; validar cliente atualizado, offline e RUM comparável. Não concluir apenas por merge.
5. Não publicar dados individuais, horários operacionais ou tokens. Risco residual de fixture v103 no histórico Git: tratar com gestor e suporte, sem reescrever histórico unilateralmente.

Matriz: ID | PR | commit | cenário | baseline | resultado | CI | deploy | produção | estado. Itens sem evidência permanecem pendentes. Meta 10/10 é avaliação de critérios, não promessa.

## AC4-001 — intervenção v105

Hipótese comprovada por leitura de código: o calendário e a validação do lote repetiam a conversão e validação de datas para cada candidato. O detector preparado reutiliza os intervalos somente durante uma operação síncrona. Mantém a ordem de conflitos e o classificador compartilhado. Testes de equivalência com histórico sintético e cenário de 305 escalas/CPU 4×. CI e ganho real ainda pendentes; não atribuir causalidade aos dados do Cloudflare. Baseline PR #121 homologada no CI e Pages (run 50072873322, commit 2d9ca18); publicação não mudou o app v104.

## v106 — comunicação de atualização

PR #122 (v105, merge 962a554) aprovado em CI e Pages, run 50077209834. No cenário 305 escalas/CPU 4×, lançamento em lote 146 ms; não equivale a INP real. Validação independente no cliente e RUM pendentes. A pedido do gestor, melhorias perceptíveis, incluindo desempenho e confiabilidade, devem atualizar a tela de Novidades com três itens e identificador de conteúdo da release. v106 corrige o aviso antigo (97) e comunica a otimização v105; sem mudança nas regras de cálculo.

## AC4-002 — v107

O seletor RUM genérico inclui agenda, duplicação, lote e exclusão: não é possível atribuir os 304 ms a um comando específico. Intervenção mínima: evitar clone profundo nas operações que substituem o array sem mutar registros e fechar menu antes de abrir diálogos/renderizar. Cenário 10 discrimina as quatro ações com histórico longo e CPU 4×, incluindo rollback e foco. Sem alteração das regras de negócio; CI e comparação em campo pendentes. v106 publicada no run 50081770200, merge 3b13a46; aviso validado no CI, verificação física pendente.

## AC4-003 — v108

AC4-002: v107 publicada no run 50098401472, merge 4e7e5a6. Cenário 10 do PR125: agenda 86,5 ms, lote 97,6 ms, duplicar 127 ms, excluir 124,7 ms; foco, integridade e rollback aprovados. RUM ainda pendente. AC4-003: baseline Cloudflare 280 ms no span mobile-add-label. CI da v107 mostrou 27,2 ms (5 escalas) e 18,6 ms (300), sem CPU 4× para esse CTA. Detectado preparo adiado que pode reescrever campos e recálculos redundantes; v108 prepara antes do primeiro frame e protege foco tardio, mantendo inert pós-paint. Cenário 11 mede CTA com 305 escalas/CPU 4× e verifica comportamento. Não atribuir ganho de INP nem afirmar melhoria pareada sem evidência. CI e produção pendentes.

## AC4-004 — v109

AC4-003: v108 publicada no run 50104707618, merge 6f9e6ab; cenário 11 no PR126 35,4 ms e na main 55,9 ms, ambos CPU 4×/305 escalas. RUM pendente. AC4-004: seletor histórico alternarPlanejamento mudou para planningToggle; 224 ms de campo não reproduzidos no laboratório (22,8 ms, CPU 4×, main v108). Toggle existente só altera CSS/ARIA. Intervenção no preparo: índice mensal local ao render, resumos reaproveitados na série histórica, limite consultado apenas no mês. Nenhuma alteração normativa. Cenário 12 mede expansão/recolhimento e mudança de mês, verifica equivalência dos totais, filtro e integridade. CI e produção pendentes; comparação pareada e RUM pendentes.

## Incidente de publicação v109 — 17/12/2026

Run 50110628774, merge b6da05d: CI aprovado; deploy tentativa 1 finalizou artefato 17142566759 às 17:15:57.079Z, consulta imediata encontrou zero. Tentativa 2 finalizou 17142966615 e encontrou dois artefatos homônimos. Ambos existem e não expiraram. Correção permanente no workflow: nome exclusivo por run_id/run_attempt, deploy aponta para esse nome, polling limitado da API confirma exatamente um artefato, ID retornado pelo upload, não expirado e SHA esperado. Permissão actions:read apenas no job deploy; dispatch limitado à main. Mantidos pins, gates e versão v109. Novo run e comprovação do deploy pendentes. Não repetir o run antigo com nomes duplicados.

## Incidente de atualização v109 — AC4-007 antecipado (v110)

Publicação v109 confirmada no run 50113041996, merge d1f21f8, 17:27:28Z. Leitura de duas abas reais do gestor mostrou rodapé/novidades v109 e v108. Não foi possível inspecionar controller/localStorage da sessão; provável aba antiga com SW/cache anterior. Causa de aviso perdido comprovada no código: initObservabilidade registra versão imediatamente, initNovidades exige versão anterior diferente e pode suprimir pendência após recarga. v110 separa versão executada de conteúdo reconhecido, marca linha de base na primeira visita e evita regressão da confirmação entre abas. Detecta controller ativo mais novo e solicita recarga explicitamente, preservando dados e versões reais no rodapé. Bump/gate sincronizam data-conteudo/badge/rodapé. AC4-005 fica para v111, após homologação. Teste real entre abas pendente.

## AC4-005 — Renderização global (v111)

Pré-requisito: v110 publicada no run 50120722146, commit e944f93, 18:04:47Z; 105 smoke e vitals aprovados. Aba real confirmou rodapé v110 e conteúdo v110. Abertura automática na próxima atualização e testes reais multidevice ainda pendentes (AC4-007 parcial). Diagnóstico AC4-005: seletor e planejamento agrupavam todos os meses separadamente, a lista ordenava todo o histórico antes de filtrar e totais percorriam os resultados quatro vezes. Implementação: índice local por render compartilhado, filtros antes da ordenação estável, totais numa única passagem, opções de mês preservadas se iguais. Não aplicar cache de DOM da lista: alteração in-place do status e rollback de persistência exigem atualização da interface. Sem mudar regras, dados, layout ou dependências. Cenário 13: 305 registros sintéticos, CPU 4×, totais independentes, paginação 30/60, mês/origem/situação/busca sem acentos, vazio, limpeza, identidade das opções, integridade do storage. CI/deploy e ganho real pendentes. Próximo: AC4-006 após homologação.

## AC4-006 — Carregamento inicial (v112)

Pré-requisito: v111 publicada no run 50123476859, commit f32e482, 18:17:59Z; 105 smoke e vitals aprovados. Paginação diagnóstica 220,4 ms em main (meta 200 ms; acompanhamento), rodapé/aviso no navegador real ainda pendentes. RUM anterior: Android 1.247 ms de carga, p99 LCP 15.238 ms; dados não permitem atribuir a cauda a uma única causa. Inspeção: cálculo frio de cada escala alocava Date atual e cópia a cada minuto, além de array literal para dias vermelhos; carregar() regravava histórico e schema mesmo normalizados. Redução de alocações preserva classificação por minuto, data de referência operacional e calendário local; não altera normas, tarifas, arredondamento, cache SW, fonte ou carregamento dos módulos (PDF iOS precisa de gesto síncrono). Skip apenas de gravações redundantes com igualdade de JSON e schema; migração e normalização obrigatórias. Teste oracle v111 em 3.840 casos/4 fusos, benchmark pareado mediana cinco pares (300 escalas de 24h), regressões de storage e cenário 14 (300 registros, CPU 4×, cache HTTP desativado, rede 1,6 Mbps/150 ms, beacon externo bloqueado apenas no laboratório). LCP, app-ready e zero writes normais observados, CLS e render único bloqueantes. Ganho em RUM não comprovado; CI/deploy pendentes. Próximo: completar AC4-007 com homologação de atualização real/dispositivos, antes de declarar P0 concluído.

## AC4-007 — Confiabilidade de atualização PWA (v113)

Pré-requisito: v112 publicada no run 50127272000, commit e22541aa, 18:36:41Z; 3.840 casos exatos, 105 smoke e vitals aprovados, benchmark pareado 58,1→29,3 ms (49,6% menos tempo de cálculo), LCP frio simulado 3.120 ms (meta de campo não comprovada). Navegador observado ainda v111 logo após deploy. AC4-007: banner adiado não voltava quando o mesmo worker mudava de fase; clique seguido de ativação tardia podia recarregar após início de novo rascunho. Implementação distingue espera/ativa, verifica identidade do worker, cancela recarga local ao adiar, revalida operação e fotografia de formulário no controllerchange; confirmação explícita para descarte de campos não salvos. Polling só em aba visível a cada 5 minutos, foco/visibilidade/online e contenção de consultas. Não altera cache offline nem regras financeiras. Novo gate PWA real no Chrome com servidor loopback opt-in, duas releases sintéticas do código atual, duas abas, instalação parcial recusada, offline e lançamento persistido. Não equivale a ensaio em Safari/PWA iOS ou aparelhos físicos nem transição histórica exata 112→113. CI e deploy pendentes; AC4-008 já tratado em v104. Pendências: validar atualização real em produção e matriz de aparelhos antes de declarar confiabilidade 10/10.

## AC4-009 — Android e teclado (v114)

Pré-requisito: v113 publicada em 50130454759, f1b464e, 18:52:36Z; suíte PWA real e 105 smoke aprovados; navegador confirmou rodapé e badge v113, sem confirmação da abertura automática. Diagnóstico: 88dvh não acompanha necessariamente visualViewport reduzido pelo teclado. Implementação: adaptação ao viewport visual com rAF coalescido, listeners apenas durante sheet aberto, preservação do zoom, foco acima do CTA, limpeza de estilos e listeners, fallback 88vh, inputmode numeric. Teste de geometria com Chrome headless, mock de viewport visual, 360×640/393×852 e CPU 4×; não equivale a teclado nativo nem aparelho Android físico. Solicitado pelo gestor: identificação da equipe do 19º CRPM no rodapé e caráter auxiliar não oficial no rodapé/aviso legal, preservando copyright. Sem alteração financeira ou serviços pagos. CI/deploy pendentes.

## AC4-010 — iOS e identidade (v115)

v114 publicada 50133533429, 14062b0, 19:07:56Z; mobile e PWA real aprovados, navegador confirmou identificação v114. Brasão fornecido pelo gestor, WebP 80×89 (3.434 bytes), hash Git 89ace38cecbf3885b42965a212ea85b158a3a8b5 conferido com transformação da imagem original, exibido 56×62, lazy e cache offline. PDF iOS fallback em ausência de share, falha síncrona/rejeição, não baixa ao cancelar; iPad desktop no fluxo ICS Apple, libera URL em popup bloqueado. Safe areas mobile e scroll/altura do share. Sem alteração de cálculo. CI/deploy pendentes; Chrome UA/mocks não certificam Safari físico nem integração nativa.

## AC4-011 — Compatibilidade Samsung Internet (v116)

v115 publicada no run 50138527699, SHA 9cb3efd, 19:33:47Z; 106 smoke, mobile, PWA real e CWV aprovados; navegador confirmou v115 e alt do brasão/identificação. Primeiro CI falhou porque novos toasts de PDF atrasaram aviso de erro independente; sincronização da fila corrigida, nenhum gate reduzido. AC4-011: clipboard/share pode faltar ou rejeitar; cópia manual local em diálogo com textarea readonly, limpa ao fechar; erro de share não encaminha dados externos, cancelamento preservado. Instalação: consumo único do prompt, guarda reentrância, instrução manual se falhar, evento appinstalled encerra oferta. Cenário SamsungBrowser UA em Chromium 360×640 CPU4× com mocks e registro sintético; verifica igualdade do resumo, ausência de popup, histórico e overflow. Não certifica motor Samsung Internet ou hardware real, não comprova redução de tempo em RUM (baseline 1.250ms). Sem dependências novas ou mudança financeira. CI/deploy pendentes. Próximo AC4-012 lançamento rápido.

## AC4-012 — Lançamento rápido em campo (v117)

v116 publicada 50141356450, 3952134, 19:47:06Z; 106 smoke, 11 Samsung UA, mobile, PWA real e vitals aprovados; navegador real confirmou v116 e identificação institucional. Decisão Field First: uma única tela, sem wizard ou salvamento implícito. Hoje/Amanhã junto ao Início; mantém hora e duração válida inclusive virada de mês/ano; não cria término se inválido e sem duração. Mantém calendário, controles completos, 12/14/24h e texto existentes. Compactação de espaçamento sem reduzir áreas de toque; recap de início/término/quantidade acima do CTA; cálculo de duração síncrono evita janela de estado inconsistente. Texto aceita 'amanhã às 7h por 12h' com gramática restrita; ambiguidades/negativos/fora de 1–24h não preenchem. Repetir última preserva semântica do dia seguinte, busca linear; rollback de modelos em erro de storage. Não altera norma ou dados persistidos até Adicionar; sem novos serviços. Testes puros de virada/duração, cenários 360×640 e 393×852 CPU4×, alvos e hit-test, conferência e persistência. Mantém gates anteriores, incluindo início e término visíveis na abertura 360×640. Meta de jornada simples sem digitação, 15s em ensaio humano (não comprovada); usar apenas em condições seguras. AC4-013 recuperará interrupções/rascunho, AC4-014 ergonomia física e AC4-015 legibilidade. CI/deploy pendentes.

## Correção prioritária v118 — calendário de escalas consecutivas

v117 publicada no run 50146176466, 29cb41f, 20:12:03Z; 106 smoke, 22 Field First, mobile/CWV/PWA real aprovados; navegador confirmou v117. Checklist interrompido a pedido do gestor antes de AC4-013. Caso sintético exato relatado: 08/01/2027 18h–09/01 08h (14h), seguido de 09/01 08h–10/01 08h (24h). Detector existente usa desigualdade estrita e não considera fim=início sobreposição; causa específica no aparelho não verificada. Risco de descobribilidade do editor abaixo da grade e seletor de hora nativo. Fix: atalho de edição no rodapé do calendário, scroll/foco, chips 07/08/18/19h, entrada manual mantida, confirmação de duração e datas completas, Pronto retorna ao dia. Multi-seleção preservada; sem alterar cálculo, vigência ou regras de conflito. Regressão pura para horário adjacente e 1min sobreposto; ensaio 360/393 CPU4× com hit test, calendário auto, 08h+24h, persistência e foco. CI/deploy e reprodução no aparelho real pendentes. Só retomar AC4-013 após homologação da correção.

## Correção prioritária v119 — editor do dia fixo no calendário

v118 publicada (8e42813, run 50149715781, 20:29Z) mas o relato persistiu. Causa raiz medida com toque real por coordenadas (CDP touch, CPU 4×, 7 resoluções): editor abaixo da grade e rodapé sticky por cima — em 320–375 px nenhum atalho tocável sem rolar, campo Início 0% tocável em 360/375; 2º toque no dia o desmarcava. Testes v118 usavam click()+scrollIntoView. Refatoração: janela em coluna com dock fixo (editor do dia + Lançar), atalhos 07/08/18/19h+Outro e 12/14/24h+Outra, término calculado, Desmarcar explícito, dia em edição destacado, dias ≥ 44 px em 320 px. Regras e cálculo inalterados (equivalência 26/26). Detalhes: [CALENDARIO-CAUSA-RAIZ-V119.md](CALENDARIO-CAUSA-RAIZ-V119.md). Aparelho físico não testado. AC4-013 só após homologação desta correção.

## Correção v121 — atualização sem mistura de versões

Relato com captura após a v120: HTML/CSS v120 + `agenda-dias.mjs` v118 no iPhone (horário não mudava). Módulos sem versão na URL entravam velhos na cópia nova do service worker. Fix: instalação baixa cada arquivo por `?sw=<versão>` e guarda no endereço normal (tudo ou nada); teste simulado com cache HTTP/CDN velho falha na v120 e passa na v121. Ver [CALENDARIO-CAUSA-RAIZ-V119.md](CALENDARIO-CAUSA-RAIZ-V119.md).


## AC4-013 — recuperação de nova escala (v122, em homologação)

v121 incorporada no PR #140, commit `29ca1a7`, deploy Pages `50172053338` concluído com sucesso; gestor confirmou funcionamento do calendário no celular. A recuperação usa chave local separada e allowlist de campos; não insere no histórico, não exporta, não envia dados para fora do aparelho. A escala nova reutiliza o ID do rascunho para evitar restauração de registro já lançado; o descarte explícito não remove escalas gravadas. A comparação da cópia local evita substituir um rascunho de outra aba em condições não concorrentes, mas não é um bloqueio transacional. Mudança de versão preserva rascunho quando armazenado, sem alterar gates da PWA. Um rascunho de nova escala por aparelho/origem; edição de escala existente e calendário em lote continuam fora desta primeira entrega. Sem mudanças normativas. Testes: cinco casos de leitura defensiva, jornada de toque/recarga/descarte/lançamento em 360×640 e 393×852 CPU4×, demais gates intactos. Ambiente local não contém binário Chromium; exigida homologação do CI, revisão visual e validação do cliente antes do merge. AC4-013 parcial até validar as interrupções em aparelho físico e decidir extensão a edição/lote. Próximos: AC4-014 ergonomia e AC4-015 legibilidade.


### AC4-014 — v123 em validação

AC4-013 v122 publicada pelo PR #141, commit a91ee6b, Pages 50239445351. Na v123, Adicionar recebe destaque e a nova escala pode ser recolhida pelo rodapé. Validar foco, alcance, separação e valor em 360×640 e 393×852. Ensaio físico com uma mão e teste com leitor de tela ainda pendentes. Próximo item: AC4-015.


### AC4-015 — v124

AC4-014 publicada no PR #142, commit ea3e654, execução 50242891816. AC4-015 cobre contraste do formulário em temas claro e escuro, nomes acessíveis e erros dos horários. Alvos de 4,5:1 para textos e 3:1 para bordas medidas. Verificação física sob sol e à noite, VoiceOver e TalkBack ainda pendentes. Não representa certificação WCAG do aplicativo.


### AC4-016 — v125

AC4-015 publicada no PR #143, commit 259c984, Pages 50246867279. Calendário de consulta recolhível sobre a lista, com todos os registros, sem afetar filtros, totais ou editor. Intervalo aberto no término. Horários civis convertidos com America/Sao_Paulo para exportação. Ainda validar com calendários nativos e dispositivos físicos. Próximo: AC4-017.

### Decisão do gestor após AC4-017 e avanço parcial de AC4-020

Preservar integralmente cálculos e regras de horas por decisão expressa do gestor. Os apontamentos do PR #145 são documentais. Não implementar mudanças financeiras nem alterar os limites ou o arredondamento. A v126 trata apenas da consulta por data de início e termos combinados na lista. O calendário continua independente dos filtros.

### v127 — fechamento do escopo de interface e confiabilidade

- v126 publicada no PR #146, commit 0769808, execução 50286126200. AC4-017 permanece documental por decisão do gestor. AC4-018 limitado à transparência antes de restaurar. Cálculo, competência, taxas, limites e arredondamento preservados. Pagamentos avançados (019) e orçamento (024) adiados.
- AC4-020 e 022. Campo único com termos combináveis por início, unidade, origem, duração exata e valor total da escala com quantitativo. Resumo de resultados, botão de 44 px e exclusão global oculta durante consulta. Mantém o fluxo individual como padrão, sem criar perfis.
- AC4-021. Prévia das quantidades e aviso de diferenças de tabela antes da confirmação. Rejeição de IDs repetidos, pacotes incompatíveis e escalas inválidas. Reversão em falha de gravação é uma tentativa síncrona, sem atomicidade entre abas ou em fechamento forçado. Não substitui o backup externo.
- AC4-023. PDF gerado no aparelho distingue seleção filtrada e lista completa. Repetição do cabeçalho por mês em históricos longos. Teste com 120 meses.
- AC4-027 a 030. Verificar CI, comparação com v126, atualização e produção. Permanecem ensaios físicos de toque, leitores de tela, sol/noite, integração nativa e baixo desempenho. Métricas sintéticas não representam usuários reais. AC4-025/026 dependem de acesso às métricas, sem contratação de serviço.

### AC4-027, 028 e 030 — auditoria final da v127 e correções da v128

- **AC4-027.** v127 publicada no PR #147, commit a8f952e, execução 50289383202: CI (unitários, 106 passos de smoke, equivalência, mobile, vitals e PWA real) e deploy aprovados.
- **AC4-028.** Comparação pareada v126 × v127 em laboratório: 14 pares alternados, 300 escalas, CPU 4×, Chrome headless. Medianas em ms: DOMContentLoaded 779 → 808, filtrar mês 176 → 215, limpar mês 212 → 208, abrir Nova escala 76 → 72. As faixas se sobrepõem em todas; sem regressão demonstrada nem ganho a declarar. Não representa usuários reais.
- **AC4-030.** axe-core (WCAG 2.0 a 2.2, A e AA) em 320, 360, 390 e 1280 px, dois temas, e em nove janelas a 390 e 1280 px. Achados corrigidos na v128: contraste do verde de texto e da etiqueta "Vermelha", nomes acessíveis diferentes do texto visível. Sem erros de JavaScript, violações de CSP ou rolagem horizontal; único endereço externo: o medidor da Cloudflare. `npm audit` sem vulnerabilidades. Custo adicional zero.
- **Aceito sem mudança.** Em 360×640 as durações rápidas começam atrás do botão Adicionar e aparecem ao rolar; início e término têm prioridade na abertura (decisão da v117). No calendário do lote, o dia da escala de origem é anunciado por extenso, diferente do texto curto da célula, e não é acionável.
- **Permanecem abertos.** AC4-029: ensaio em Android e iPhone físicos, VoiceOver/TalkBack, sol e noite. AC4-025/026: dependem de acesso às métricas da Cloudflare. AC4-019 e AC4-024: adiados pelo gestor. AC4-017: documental, PR #145 aberto. AC4-013: rascunho em edição e lote ainda não coberto.

### AC4-013 — edição e calendário em lote (v129)

- v128 publicada no PR #149, commit bed10f1, execução 51200796295. O gestor testou e aprovou no iPhone físico; Android físico pendente.
- Por decisão do gestor (22/12/2026), a recuperação passa a cobrir a edição (`pmgoRascunhoEdicao`) e os dias marcados no lote (`pmgoRascunhoLote`). O rascunho só vale se a escala de origem continuar igual; caso contrário é apagado. Salvar, cancelar, lançar ou fechar a janela apaga. Nada entra no histórico nem no backup.
- Limites conhecidos: um rascunho de cada tipo por aparelho; com duas abas abertas vale o último gravado.
- Testes: leitura defensiva (9 casos) e jornada de toque com reabertura em 360×640 e 393×852. Interrupção em aparelho físico ainda não ensaiada.

### Período já lançado em vermelho (v136)

- Pedido do gestor (02/01/2027): formulário e calendário destacam em vermelho o período que já tem escala. É só aviso visual: o formulário continua permitindo com confirmação, e o calendário continua exigindo outro horário. Nenhuma regra de cálculo alterada.

### Horas e valor no calendário em lote (v135)

- Pedido do gestor (02/01/2027): a tela do calendário mostra, a cada dia marcado, horas e valor dos dias marcados, o valor do dia em edição e o total do mês exibido. Usa a função de cálculo existente; nenhuma regra alterada.

### Um valor só no calendário (v137)

- Por decisão do gestor (02/01/2027), o rodapé do calendário mostra apenas o total do mês exibido (lançadas mais marcadas); a tela de conclusão repete o número. Substitui os três valores da v135.
