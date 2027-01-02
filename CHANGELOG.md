# Changelog

## v140 — Cores da PMGO

- Pedido do gestor: o app passa a usar as cores da PMGO, com o azul na frente. Antes o ícone e a imagem da escala eram verdes, e o app por dentro era marinho e dourado.
- Cores do logotipo no Manual de Identidade Visual da PMGO (PM/5, 2021): azul no topo, no cartão principal e nos valores; amarelo no botão principal e no dia marcado; verde no escudo do ícone, na faixa do topo e na escala conferida. Dia já lançado continua em vermelho.
- Dois ajustes para a tela: verde mais escuro em texto (o oficial dá 4,1:1 com branco) e amarelo tirado da receita de impressão do manual, menos limão que o RGB.
- "Adicionar" fica amarelo, como "Nova escala" e "Lançar". No tema escuro, os valores ficam amarelos e o botão "Hoje" escolhido volta a aparecer.
- Ícone novo, com o "AC4" inteiro dentro do escudo. Em aparelho com o app já instalado, a troca do ícone depende do sistema.
- Só cores: sem logotipo nem brasão novo da PMGO. Sem alteração de cálculo nem dos dados.

## v139 — Nova escala abre direto no calendário

- Pedido do gestor: no celular, "Nova escala" abre o calendário de marcar os dias, sem o formulário no caminho. Os dias já lançados aparecem em vermelho e os livres ficam prontos para tocar.
- O horário sugerido é a hora e a duração da última escala lançada; sem nenhuma, 18h e 14h. Cada dia pode ser ajustado no editor, e nada é gravado antes de "Lançar".
- O formulário continua no botão "Formulário", no topo do calendário: quantidade de PMs, unidade, origem, término e lançar por texto. Ele leva o dia em edição. Se houver rascunho, o botão vira "Rascunho" e o abre como estava.
- Uma edição aberta e fechada sem mudança não aparece mais no lugar da "Nova escala".
- Computador sem mudança. Sem alteração de cálculo nem dos dados.

## v138 — Desmarcar tocando na data

- Pedido do gestor: desmarcar o dia na própria data, só com o toque, sem ir ao botão "Desmarcar". Sem pergunta e sem texto novo no calendário.
- Tocar no dia em edição (o destacado) o desmarca; tocar de novo marca outra vez. Tocar em outro dia marcado abre início e duração dele, e mais um toque desmarca.
- Proteção contra o toque sem querer, que na v119 apagava o dia: o segundo toque de um toque duplo é ignorado, e o dia desmarcado volta com o mesmo início e a mesma duração se for marcado de novo.
- O botão "Desmarcar" continua no editor. Sem alteração de cálculo nem dos dados.

## v137 — Um valor só no calendário

- Pedido do gestor: dois valores no rodapé do calendário confundiam. Fica só um, ao lado do "Lançar": horas e valor do total do mês exibido, somando as escalas já lançadas com os dias marcados. Saíram a soma só dos marcados e o valor do dia em edição.
- Depois de lançar, a tela de conclusão repete o mesmo total do mês, para conferência.
- **Sem alteração de cálculo:** o caso real do gestor (118 h, R$ 4.841,00) entrou nos testes, igual antes e depois de lançar.

## v136 — Período já lançado em vermelho

- Pedido do gestor: ao lançar outra escala, ver em vermelho que o período já tem escala lançada, sem impedir a alteração.
- No formulário, data, hora e duração ficam vermelhas quando o período escolhido cai em cima de uma escala salva, com o texto de qual é ela. Cada botão de duração (12h, 14h, 24h) também avisa. Adicionar continua possível, com a confirmação que já existia. Ao editar, a própria escala não conta.
- No calendário, os dias com escala lançada aparecem em vermelho com a hora de início dela; quando uma escala do dia anterior só termina naquele dia, aparece até que hora vai (ex.: →08h). No editor do dia, os horários e durações que bateriam com uma escala lançada ficam vermelhos.
- A mensagem do editor agora diz o horário real da escala existente; antes citava o horário da escala de origem.
- O bloqueio de sobreposição no calendário não mudou. Sem alteração de cálculo nem dos dados.

## v135 — Horas e valor somados no calendário

- Pedido do gestor: ver, na própria tela do calendário, quantas horas e quanto em dinheiro as escalas estão somando a cada dia marcado.
- Ao lado do "Lançar", o rodapé fixo mostra as horas e o valor dos dias marcados (exatamente o que será gravado). Acima dele, uma linha mostra o total do mês exibido, com as escalas já lançadas mais as marcadas, já na abertura da janela. No editor, aparece o valor do dia selecionado.
- Os totais mudam ao marcar, desmarcar, trocar início ou duração e navegar entre meses. Horas e valor seguem o painel do mês: tempo total da escala e valor multiplicado pela Qtd. PM.
- **Sem alteração de cálculo:** usa a mesma função do lançamento. Testes novos na regra pura e com toque real, de 320 px a 430 px.

## v134 — Calendário abre direto ao lançar no celular

- Relato do gestor (iPhone, v133): com escalas já salvas no mês, o calendário não abria ao lançar. Da v81 à v130 ele abria sozinho na 1ª escala do mês, e nas demais o aviso "Escala adicionada." trazia "Lançar em outros dias". O cartão de resultado (v131) tomou o lugar do aviso e tirou esse atalho.
- Agora, no celular, o calendário abre logo depois de cada escala adicionada, sem cartão no caminho, inclusive com outras escalas no mesmo período. O aviso com o atalho voltou. No computador segue como na v130.
- O cartão com o valor (WhatsApp e imagem) passou para o menu **Mais** de cada escala, em "Enviar valor da escala", sem o botão "Lançar outra", que podia gravar por cima de uma escala em edição.
- Teste novo com toque real, de 320 px a 430 px. Sem alteração de cálculo.

## v133 — Telas da v131, sem travar na abertura

- Volta ao código da v131 (preço nos botões de duração, cartão de resultado), a pedido do gestor. A v132 entrou na `main`, mas a publicação foi cancelada.
- Correção do travamento "O aplicativo não terminou de carregar": os endereços dos módulos não levavam a versão, e um módulo antigo guardado pelo navegador ou pelo GitHub Pages podia chegar junto com o `app.js` novo. Agora todo módulo é pedido com `?v=N`, atualizado pelo `tools/bump-version.mjs`. A mistura foi reproduzida no Chrome com a mesma tela vista no iPhone; não houve registro do erro no próprio aparelho.
- No computador, cancelar ou salvar a edição de uma escala deixava o término antigo escondido no formulário, e a próxima escala podia sair com horas a mais. Agora o término é limpo ao sair da edição; o rascunho com término próprio continua voltando inteiro e visível.
- Testes novos: "Módulos com a versão no endereço" (unit) e abertura com módulos antigos no cache intermediário (PWA real).
- Sem alteração de cálculo nem do formato dos dados.

## v132 — Volta às telas da v130 (não publicada)

- Retorno do código à v130, mesclado no PR 154 e desfeito na v133 antes de chegar ao site.

## v131 — UX mobile: preço nos chips, cartão de resultado e primeira tela

- Chips de duração mostram o preço antes do toque ("14h · R$ 595"), recalculado ao mudar o início pela mesma função de cálculo do lançamento; a duração da última escala vem pré-marcada. O select do computador mostra o mesmo preço.
- Ao adicionar, cartão de resultado com o valor em destaque, dia/horário/duração e faixas, com enviar no WhatsApp, salvar imagem (PNG gerado no aparelho), lançar outra ou fechar. A agenda de outros dias (1ª escala do mês) e o convite de instalação só aparecem depois de fechar o cartão.
- Lançamento reordenado: Início → Duração → Resultado → Adicionar, sem rolar no caso típico. Término manual, quantidade de PM, unidade e origem ficam em "Mais detalhes"; "Ditar ou escrever" e os atalhos de modelo ficam discretos depois do formulário.
- Sem nenhuma escala, a primeira tela vira convite: promessa, exemplo tocável do próximo sábado às 18h por 14h já preenchido e botão grande, sem painel de valores zerados, planejamento ou filtros.
- Com o Término recolhido: escala nova não herda o término da anterior, "Personalizada" e o texto/voz abrem o campo, e o exemplo pergunta antes de trocar uma escala começada. O cartão descreve as faixas pela regra (sexta a domingo; segunda a quinta).
- **Sem alteração de cálculo:** nenhuma mudança em lógica, tabelas, faixas ou arredondamento; os preços exibidos reusam exatamente a função existente.

## v130 — Refatoração do formulário e da lista

- `ui/formulario.mjs` (1.004 linhas) dividido por responsabilidade: `ui/painel-lancamento.mjs` (painel do celular), `ui/rascunho.mjs` (escala nova e edição interrompidas) e `ui/lista-escalas.mjs` (lista e ações de cada escala). O desenho da lista também saiu do `app.js`.
- "Desfazer" de lançar em outros dias e de repetir a semana passa a usar uma única função, com teste próprio; atualização do término, dos atalhos de duração e do valor reunida em um só ponto.
- Sem mudança de tela, texto, cálculo, horas, limites, tarifas ou dados salvos: fotografia de equivalência e referência de textos intactas.

## v129 — Recuperar edição e dias marcados (AC4-013)

- Edição interrompida: se o app fechar antes de salvar, a escala reabre em edição com as mudanças digitadas. Se a escala tiver sido alterada ou excluída, o rascunho é descartado.
- Calendário de lançar em outros dias: dias, horários, dia em edição e mês voltam ao reabrir o app. Fechar a janela ou lançar apaga o rascunho.
- No celular, com o formulário aberto, os avisos rápidos aparecem no topo e não cobrem Adicionar ou Salvar.
- Rascunhos ficam só no aparelho, em chaves separadas do histórico e do backup, e nada é gravado sem Salvar ou Lançar. Sem alteração de cálculo, horas ou tarifas.

## v128 — Auditoria final: contraste e leitor de tela (AC4-030)

- Verde de texto por tema (`--valor-texto`): os valores da tabela, da barra do celular e da conta tinham contraste 3,76:1 no tema claro; passam a 4,5:1 ou mais nos dois temas. Etiqueta "Vermelha" do tema claro também corrigida (3,95:1).
- Resumo do mês, situações do planejamento e valor da escala passam a ser lidos com o texto que aparece na tela, inclusive os números (WCAG 2.5.3).
- Teste permanente de contraste do texto colorido; nomes cobertos pela fotografia de equivalência. Sem alteração de cálculo, horas, tarifas ou dados salvos.

## v127 — Consulta, restauração e relatórios

- Consulta combinada por duração exata e valor total da escala, resumo acessível e limpeza dos filtros sem excluir registros.
- Restauração com prévia das quantidades, validação de IDs e tentativa de reversão em falha de armazenamento.
- PDF local com cabeçalho mensal repetido, paginação de históricos longos e indicação de seleção no rodapé.
- Regras de horas, limites, tarifas e cálculo preservadas.

## v126 — Busca de escalas por data e texto (AC4-020)

- Busca pela data de início com ou sem ano, combinada com unidade e origem em qualquer ordem.
- Mantém os filtros existentes. Sem alterações em cálculos, horas, tarifas ou dados salvos.

## v125 — Calendário de escalas (AC4-016)

- Consulta mensal independente dos filtros, com horários e indicação de plantões que seguem no dia seguinte. Sem gravação ao consultar.
- Hoje no calendário mensal e em lote, ICS, Google Agenda e Outlook com referência de Goiás. Sem alteração no motor financeiro.

## v124 — Contraste e acessibilidade do lançamento (AC4-015)

- Contraste reforçado em rótulos, campos, resumo do término e valor nos dois temas. Mantida a cor de Adicionar.
- Data e hora identificadas por início e término, com estado de erro também nos controles móveis. Foco visível por teclado.
- Testes de contraste e atributos acessíveis nas duas larguras móveis. Sem mudança de valores ou dados.

## v123 — Adicionar em destaque e acesso com uma mão (AC4-014)

- Botão de confirmação azul, com texto maior, contraste para os dois temas e valor flexível.
- Nova escala no celular pode ser recolhida pela seta do rodapé sem lançar nem descartar o rascunho. A edição mantém seus próprios controles.
- Testes com toque em 360×640 e 393×852 para tamanho, separação, valor, foco e retomada. Sem alteração de cálculo ou calendário.

## v122 — Rascunho local de nova escala (AC4-013)

- Rascunho único, separado do histórico, recuperado ao reabrir o app; preserva início, término, duração, quantidade, unidade, origem e texto. Descarte explícito e recuperação sem criar escala automaticamente.
- Proteção de armazenamento e identificação do rascunho para não reapresentar lançamento já salvo; sem serviços externos, sem mudança do calendário ou cálculo.
- Escopo inicial: nova escala; edição de registros e seleção de lote não recebem persistência de rascunho nesta versão.

## v121 — Atualização sem mistura de versões (calendário no iPhone)

- **Relato de campo (17/12, iPhone, após a v120):** ao tocar no dia 19 o horário não mudava. A captura mostrava o HTML/CSS da v120 (botão Desmarcar vermelho, dock) com o texto e o comportamento do `agenda-dias.mjs` da **v118** ("o horário de cada dia pode ser trocado logo abaixo", título do editor vazio, contador parado em "0 dias marcados"). O JavaScript antigo procurava elementos que não existem mais (`loteDiaTexto`), parava com erro a cada toque e nada era atualizado.
- **Causa raiz:** os módulos (`js/modules/*.mjs`) não levam versão na URL. Na instalação, o service worker baixava cada arquivo pelo endereço normal com `cache: 'reload'`; no iPhone/CDN do GitHub Pages um módulo de versão anterior entrou na cópia da versão nova. O teste simulado não cobria cache HTTP/CDN velho. Provável que a mesma mistura tenha mantido o relato depois da v118.
- **Correção:** o `sw.js` baixa cada arquivo por um endereço único da versão (`?sw=121`), que nenhum cache intermediário tem, e guarda no endereço normal; só grava depois que todos chegaram (tudo ou nada, como antes). Novo caso no teste "Atualização sem mistura de versões": com o endereço normal devolvendo cópia velha, a versão instalada continua inteira (falha com o `sw.js` da v120, passa com o da v121).
- Ao tocar em "Atualizar agora" (ou reabrir o app), a cópia misturada da v120 é apagada e a v121 entra inteira. Sem mudança de regra, cálculo ou dados.

## v120 — Acabamento do calendário de lote

- Texto da base curto e inteiro em qualquer tela ("Base: Sex 08/01 · 18:00 → 08:00 · 14h"); a v119 cortava com reticências em telas baixas.
- Rodapé orienta o primeiro passo ("Toque nos dias da escala") em vez de "0 dias marcados"; o dia da escala de origem mostra a hora e tem contorno dourado tracejado; "Desmarcar" virou botão evidente (estilo de remoção); barra de rolagem fina na área do calendário.
- Sem mudança de regra, cálculo ou gravação. Ensaios de toque real nas 7 resoluções mantidos.

## v119 — Calendário: editor do dia fixo embaixo (causa raiz do relato 08–10/01/2027)

- **Causa raiz (medida com toque real por coordenadas, CDP `Input.dispatchTouchEvent`, sem `element.click()`):** o editor do dia ficava *abaixo* do calendário, dentro da mesma área rolável, e o rodapé fixo ("Lançar"/"Editar dia", `position: sticky`) ficava *por cima* dele. Logo após tocar no sábado, sem rolar: em 320×568 e 375×667 nenhum atalho de início/duração estava na tela; em 360×640 e 375×667 o campo Início aparecia só como faixa coberta pelo rodapé (0% tocável — o toque ia para o rodapé); em 390×844 os atalhos de duração estavam 33% cobertos. Somado a isso, **tocar de novo no dia selecionado o desmarcava** (um toque duplo apagava o dia e escondia o editor) e o atalho "Editar dia" focava o seletor nativo de hora. Os testes da v118 usavam `click()` e `scrollIntoView`, por isso passavam.
- **Nova arquitetura:** a janela vira coluna — topo, calendário (única área que rola) e um *dock* fixo embaixo com o editor do dia + contador + Lançar. O dock é irmão da área rolável, não fica por cima de nada. Editor: "Editando Sáb 09/01", atalhos de início 07h/08h/18h/19h/**Outro**, duração 12h/14h/24h/**Outra** (término personalizado), término calculado, botão **Desmarcar**. Escolhas ficam destacadas (claro: azul-marinho; escuro: dourado) e o valor fora dos atalhos aparece no próprio botão (ex.: "07h59", "62h"). Tocar de novo no dia não desmarca. Dia em edição com contorno e halo; foco do teclado volta ao mesmo dia após cada renderização. `touch-action: manipulation` nos dias e atalhos. Dias ≥ 44 px também em 320/360/375 px.
- Regra, conflitos (adjacente permitido, 1 minuto de sobreposição bloqueado), vigência, limite de horas, cálculo e gravação **inalterados**; nada é gravado antes de Lançar.
- **Testes:** novo ensaio de toque real em 320×568, 360×640, 375×667, 390×844, 393×852, 412×915 e 430×932 (CPU 4×) e 390×844 escuro: confere antes de cada toque que o alvo está na tela, livre e ≥ 44 px; toque duplo; rolagem com o dedo; Sáb 09/01 08h+24h, Dom 10/01 08h+12h consecutiva, configuração preservada e três escalas gravadas. Roteiros do lote e da regressão 08–10/01 atualizados. Safari/iPhone e Samsung físicos não testados (sem aparelho).

## v118 — Correção prioritária: horários diferentes no calendário

- Relato de campo: escala de 08/01/2027 18h até 09/01 08h (14h), seguida de 09/01 08h até 10/01 08h (24h); dificuldade de alterar início no calendário. Regra existente aceita intervalos adjacentes (fim igual ao início); causa física/nativa não reproduzida. Editor abaixo da grade era pouco descobrível em tela curta.
- Atalho persistente Editar dia, início rápido 07h/08h/18h/19h sem depender do seletor nativo, entrada manual mantida, duração selecionada anunciada, resumo com datas completas e retorno com foco ao dia marcado. Grade segue permitindo seleção múltipla. Sem alteração financeira ou de conflito.
- Testes de regressão com datas exatas, CPU 4× em 360×640 e 393×852, hit-test dos controles, sobreposição de um minuto bloqueada, nenhuma gravação antes de confirmar e duas escalas persistidas corretamente. CI/deploy pendentes; confirmar em aparelho do usuário.

## v117 — Lançamento rápido em campo (AC4-012)

- Atalhos Hoje/Amanhã no formulário mobile, alvos de 44px ou maiores, mantêm hora de início e duração válida. Se não houver término válido ou duração escolhida, não inventam horário final. Resumo de início/término/quantidade junto à ação Adicionar. Chips 12/14/24h atualizam o término antes de permitir o próximo toque, sem gravar automaticamente.
- Texto local aceita início e duração explícita de 1 a 24 horas inteiras (ex.: amanhã às 7h por 12h); rejeita sinais negativos, ambiguidades e duração inválida. Sem rede/microfone próprio, mantém confirmação explícita.
- Repetir última escala em O(n), sem ordenar/clonar lista, usa dia seguinte local; modelos preservam estado anterior se falhar gravação/exclusão. Detalhes não padrão não ficam ocultos ao abrir. Recuperação integral de rascunho é AC4-013.
- Testes puros de datas e texto e dois cenários mobile com CPU 4×, hit testing dos controles, consistência imediata, nenhuma gravação antes da confirmação e uma escala gravada. Sem alteração de cálculo ou custo; ergonomia física e metas de tempo de uso ainda precisam ser medidas.

## v116 — Compatibilidade com APIs parciais (AC4-011)

- Resumo com alternativa de cópia manual local quando clipboard/share ausente ou rejeitado; texto temporário eliminado ao fechar. Cancelamento de share não abre nada e falha não encaminha automaticamente dados para WhatsApp. A ação explícita WhatsApp permanece.
- Instalação: prompt de uso único consumido antes de await, proteção contra cliques concorrentes, fallback manual em falha, evento appinstalled encerra oferta. Sem depender de identificação do navegador.
- Novo cenário Samsung UA em Chromium headless 360×640, CPU 4×, APIs simuladas, persistência de escala, igualdade do resumo, ausência de abertura externa e overflow. Samsung Internet físico e desempenho de campo ainda pendentes. Sem novos serviços ou dependências.

## v115 — Identidade do 19º CRPM e compatibilidade iOS (AC4-010)

- Brasão fornecido pelo gestor, WebP de 3.434 bytes, dimensões reservadas, texto alternativo e cache offline. Créditos existentes e aviso de caráter auxiliar e não oficial preservados.
- PDF iPhone/iPad: fallback de download se share não existir ou falhar síncrona/assincronamente, cancelamento não baixa. Agenda usa fluxo Apple também em iPad modo desktop, libera URL temporária se popup bloqueado.
- Áreas seguras laterais no mobile, limite de altura/rolagem do compartilhamento e fallback vh nas novidades. Testes Chrome com UA iOS e APIs simuladas; Safari físico pendente.

## v114 — Lançamento adaptado ao teclado mobile (AC4-009)

- Ajusta o bottom sheet ao viewport visual reduzido, com recuo acima do teclado, limite de altura e rolagem interna do campo focado. Não aplica o ajuste durante pinch-zoom; remove listeners e estilos ao fechar.
- Fallback 88vh para WebViews sem dvh, contenção da rolagem do painel e inputmode numérico na quantidade de PMs. Sem alteração de cálculo, armazenamento ou estratégia offline.
- Testes em Chrome headless 360×640 e 393×852, CPU 4×, viewport visual simulado de 300px. Homologação em Android físico permanece pendente.
- Por solicitação do gestor, identifica no rodapé a equipe do 19º CRPM como desenvolvedora e explicita o caráter auxiliar, não oficial e sem efeito financeiro oficial. Preserva créditos de autoria e links existentes.

## v113 — Atualização PWA mais segura (AC4-007)

- Distingue worker em espera de worker ativo: aviso adiado volta quando outra aba ativa a versão; não troca uma oferta mais recente por controlador anterior.
- Impede recarga durante edição, sheet, envio ou diálogo; confirma descarte de campos não salvos e revalida a fotografia do formulário após ativação. Adiar cancela o pedido local de recarga, não a ativação já solicitada. Timeouts associados ao pedido, sem reload automático.
- Consulta atualizações no foco/visibilidade/conexão e a cada cinco minutos em aba visível, com contenção de consultas; não muda a estratégia de cache. Gate Chrome real com duas releases sintéticas, múltiplas abas, rascunho, instalação incompleta, abertura e lançamento offline. Homologação em aparelhos físicos permanece pendente.

## v112 — Carregamento inicial mais eficiente (AC4-006)

- Reduz alocações de Date na classificação minuto a minuto: reutiliza dois objetos locais e mantém a operação de calendário para a madrugada. Sem mudança de faixas, arredondamento, tarifas ou valores.
- Na inicialização, evita regravar escalas e schema quando os dados normalizados são idênticos. Mantém migrações, recuperação de dados inválidos, gravação de alterações e avisos de recálculo.
- Testes de equivalência contra referência v111 (3.840 casos em quatro fusos), benchmark pareado de 300 escalas, migrações e cenário de carga fria com 300 escalas, CPU 4× e rede 1,6 Mbps/150 ms. Métricas de laboratório não equivalem a RUM. Nenhuma alteração na estratégia offline.

## v111 — Renderização global mais eficiente (AC4-005)

- Compartilha um índice mensal efêmero entre seletor, lista filtrada e planejamento; não mantém cache de objetos mutáveis entre renders.
- Aplica filtros antes de ordenar candidatos e reúne cálculo dos resultados e quatro totais em uma única passagem. Preserva ordem estável, filtros combinados, exportações, centavos e paginação.
- Preserva opções do seletor de mês quando os meses não mudam. Lista continua sendo reconstruída para garantir reversão visual em falhas de gravação. Cenário 13 verifica 305 escalas, CPU 4×, paginação, filtros e integridade. Medições diagnósticas; ganho em campo pendente.

## v110 — Aviso de novidades e atualização entre abas (AC4-007 antecipado)

- Novidades não confirmadas continuam pendentes mesmo quando `pmgoVersion` já é a versão atual; primeira visita registra a linha de base sem abrir o aviso. Confirmação monotônica por versão de conteúdo, sem regressão entre abas.
- PWA detecta controller mais novo em outra aba e oferece atualização explícita, inclusive se o worker já foi ativado. Banner identifica a versão quando conhecida. Sem recarga automática, sem limpar dados.
- Bump sincroniza `data-conteudo`, badge, rodapé e lockfile; gate de release verifica igualdade das versões. Smoke cobre primeira visita, aviso pendente e reconhecimento mais recente. Homologação real de PWA entre abas pendente.

## v109 — Planejamento mensal com menos recálculos (AC4-004)

- Agrupa escalas por mês em uma passagem por render; reaproveita os resumos atual/anterior no gráfico histórico e limita a consulta de horas ao mês selecionado. Mantém mesma ordem, textos e regras, sem cache entre renders.
- Soma indicadores em uma passagem por lista e evita repetir a avaliação de mês exclusivamente de seção.
- Cenário 12: 305 escalas/CPU 4×, seleção de meses, comparação de totais e horas com motor central, contagem por situação, filtro, expansão e recolhimento. Aviso atualizado (`data-conteudo=109`). A abertura já era um toggle CSS/ARIA; não se atribui ganho de INP em campo sem evidência.

## v108 — Nova escala: preparo único e foco estável (AC4-003)

- Prepara campos e resumo uma vez antes de mostrar o formulário mobile, sem callback tardio de preenchimento. Mantém o fundo inerte pós-paint (v102), evita abertura repetida e parse duplicado de data/hora.
- Protege o foco de callbacks de aberturas anteriores e não desloca o foco de campo já selecionado ou de outro diálogo.
- Cenário 11 com 305 escalas/CPU 4× verifica campos no primeiro frame, foco, abrir/fechar rápido e ausência de gravação. Aviso atualizado (`data-conteudo=108`); métricas de campo e comparação pareada pendentes.

## v107 — Ações das escalas mais eficientes (AC4-002)

- Duplicar, excluir e desfazer exclusão usam substituição imutável do array e mantêm a referência anterior para rollback síncrono, sem serialização profunda redundante. Gravação e renderização permanecem síncronas; avisos de sucesso só depois de salvar.
- O menu fecha antes de executar a ação; quando o foco estava no menu, retorna ao summary antes de abrir o diálogo. Mantém os quatro comandos existentes e os alvos de toque.
- Diagnóstico individual das quatro ações em 305 escalas, CPU 4×, verificando integridade, foco, recuperação e falha de gravação. Aviso de novidades atualizado (`data-conteudo=107`). INP real e ganho comparável ainda pendentes.

## v106 — Aviso das melhorias no lançamento em lote

- Atualiza a tela de Novidades para explicar a otimização entregue na v105, com três itens e `data-conteudo` igual à versão publicada. Exibe automaticamente uma vez ao atualizar a partir de uma versão anterior, sem interromper instalações novas.
- Mantém a confirmação local e a reabertura pelo rodapé; não altera cálculos, escalas, modelos, metas ou configurações.
- Smoke test cobre atualização a partir da versão imediatamente anterior com aviso já visto, versão sem novo conteúdo e reabertura pelo rodapé.

## v105 — Menos trabalho repetido no calendário e lançamento em lote (AC4-001)

- Fotografia dos intervalos por operação síncrona: valida as datas do histórico uma vez e reutiliza na grade, na conferência dos dias ocupados e na validação final do lote. Preserva as regras de vigência, conflito, geração, aviso de limite, gravação e desfazer.
- Teste de equivalência do detector com 500 registros sintéticos e diagnóstico de interface com 305 escalas e CPU 4×. Os limites anteriores do CI permanecem.
- Sem alteração de tarifa, layout, storage, dependências ou aviso de novidades. Ganho em aparelhos reais ainda deve ser medido.

## v104 — Imposto de Renda sai da calculadora (volta ao escopo AC4)

Correção de escopo (17/12/2026). O módulo de Imposto de Renda da v103 foi feito neste repositório, mas pertence ao Quantum Finance, que já tem o motor tributário, a leitura do contracheque e a aba Imposto de Renda dentro de Remuneração. Relatório completo: [docs/INCIDENTE-IR-V103.md](docs/INCIDENTE-IR-V103.md).
- **Retirados:** botão "Imposto de Renda", a janela com as abas Contracheque e Declaração anual, os módulos `ir.mjs`, `ir-normas.mjs`, `contracheque.mjs` e `ui/imposto-renda.mjs`, os estilos, o teste unit e o PDF de exemplo. `sw.js` e o pré-carregamento voltam à lista da v102.
- **Nada do policial é apagado:** a chave `pmgoIR` (números guardados com "Guardar este mês para a declaração") continua no aparelho e passa a sair no backup, no campo `impostoRendaV103`. Escalas, modelos e metas não mudam.
- **Sem aviso de novidades:** `data-conteudo` continua "97".
- **Guarda de escopo:** teste unit novo "Escopo do app (AC4)" falha se voltar a existir módulo ou botão de imposto de renda, contracheque ou finanças pessoais. A finalidade do app e os limites estão no início do `CLAUDE.md`.
- O código da v103 continua recuperável no histórico (commit `a1a0c18`).

## v103 — Imposto de Renda: contracheque e declaração anual

Pedido do gestor em 13/12/2026: o app passa a conferir e simular o Imposto de Renda. A Receita Federal não tem API pública de cálculo (as do Serpro são pagas, exigem contrato e servidor, e mandariam dados pessoais para fora do aparelho), então as regras foram transcritas da lei, no mesmo padrão da Portaria. Com aviso de novidades (`data-conteudo` "103").
- **Botão "Imposto de Renda"** no topo, que abre uma janela com duas abas.
- **Contracheque:** o policial escolhe o PDF do RHNet. O app lê o arquivo no próprio aparelho, sem biblioteca e sem rede (`DecompressionStream` nativo), monta as rubricas e recalcula o IRRF do mês e o IR do 13º pela lei. Mostra "Confere" ou a diferença, com a conta linha a linha. O rendimento tributável sai da própria "Base IRRF" do contracheque (base + previdência + dependentes), e as verbas fora do IR (AC4, auxílios, indenizações) aparecem à parte.
- **Declaração anual (ano-calendário 2026, declaração de 2027):** soma os meses guardados, estima os que faltam pelo último contracheque, e compara a declaração completa com a simplificada (20%, limite de R$ 17.640,00). Mostra restituição ou imposto a pagar. Despesas médicas já vêm com o plano de saúde (IPASGO) do contracheque.
- **Reserva remunerada:** opções de parcela isenta aos 65 anos (R$ 1.903,98 por mês; R$ 24.751,74 no ano) e de isenção por moléstia grave.
- **Normas versionadas** em `js/modules/ir-normas.mjs` (tabela mensal desde 05/2025, redução da Lei nº 15.270/2025 desde 01/2026 inclusive no 13º, tabela anual 2026 com a redução anual). Motor puro em `js/modules/ir.mjs`, leitura do PDF em `js/modules/contracheque.mjs`, interface em `js/modules/ui/imposto-renda.mjs`.
- **LGPD:** nome, CPF, PIS/PASEP, identidade e vínculo não são lidos para o resultado. Só números ficam guardados (chave `pmgoIR`), e só quando o policial toca em "Guardar este mês".
- Teste unit novo "Imposto de Renda (Lei nº 15.270/2025)": exemplos oficiais da Receita Federal (R$ 5.900, R$ 6.000, isenção até R$ 5.000), 13º, 65 anos, moléstia grave, ajuste anual e um contracheque real de 12/2026 anonimizado (`tests/fixtures/contracheque-rhnet-exemplo.pdf`), cujo IRRF de R$ 1.596,21 e o do 13º batem ao centavo.

## v102 — App abre mais rápido e o "Nova escala" responde na hora

Correções a partir do relatório do Cloudflare Web Analytics (16/10 a 15/11/2026). Sem aviso de novidades (`data-conteudo` continua "97").
- **Abertura (LCP):** no Cloudflare, 92% do tempo do LCP no P75 (1.542 de 1.684 ms) era "atraso na renderização do elemento": o conteúdo já tinha chegado, mas a tela esperava o JavaScript. Três ajustes:
  - `<link rel="modulepreload">` de todos os módulos no `index.html`, com `fetchpriority="low"` para não atrasar o CSS e a fonte. Antes o navegador descobria um nível de `import` por vez (até 3 idas e voltas na rede).
  - O `app.js` começa assim que o módulo roda, sem esperar o `DOMContentLoaded`, que esperava também o beacon do Cloudflare.
  - O beacon do Cloudflare passa a `async`.
  - Medição de laboratório (4G lento, CPU 4×, 1ª visita, mediana de 5): LCP de 2.116 para 1.840 ms (−13%). FCP sem mudança (924 → 988 ms, dentro do ruído).
- **Abrir "Nova escala" e "Editar" no celular (INP):** marcar o fundo como inerte recalculava o estilo da página inteira (~1.400 elementos) no mesmo frame do toque. Agora o painel aparece primeiro e o fundo fica inerte no frame seguinte (o foco de volta ao fechar segue a mesma ordem). Laboratório com CPU 20× (celular fraco) e 120 escalas: de 512–776 ms para 176–296 ms.
- **O que não muda com código:** o `#escalaInicioHora` (3,7 s no P75 do Cloudflare, 10 ocorrências) não se reproduz no laboratório (32 ms com CPU 4×, ~200 ms com 20×). A hipótese mais provável é o seletor de hora nativo do Android entrando na conta. Fica em observação no próximo relatório.
- Teste unit novo "Módulos pré-carregados (LCP)": todo módulo do app tem `modulepreload` de prioridade baixa (e nenhum a mais), o beacon é `async` e o `app.js` não volta a esperar só o `DOMContentLoaded`.

## v101 — Lista de escalas mais cedo no celular

Último ponto da auditoria de celular, com desenho aprovado em 10/11/2026 (opção B). Sem aviso de novidades (`data-conteudo` continua "97").
- **Nova ordem no celular:** valor estimado, próxima escala, avisos, **resumo do Planejamento**, **lista de escalas**, Planejamento completo, Portaria, aviso legal. Em 360×640, com todos os avisos visíveis, a lista sobe de 2,3 para 1,7 tela de rolagem (de 1,7 para 1,3 em 390×844).
- **Resumo do Planejamento em uma linha** acima da lista: "Novembro · 84h de 192h · Meta 60%". Tocar leva ao Planejamento completo. Fica em vermelho quando o mês passa de 192 h; em mês só com escalas de mais de um PM mostra a meta ou a quantidade de escalas.
- **Computador não muda:** o resumo não aparece e a ordem é a mesma. A ordem do HTML também não muda (leitores de tela seguem como antes); no celular a troca é feita só no CSS.
- **Correção da v100:** de 375 a 430 px a situação "Planejada"/"Realizada" ainda cortava com a letra de 16 px. Agora o botão "Mais" fica só com o ícone em todo celular (360 a 430 px), com nome acessível mantido.
- Testes: unit "Resumo do Planejamento em uma linha (v101)"; smoke com 4 passos novos (resumo, ordem, toque no resumo, computador igual) e medição da situação com a seta do campo; `mobile-check` aceita o "Mais" de 48×48.

## v100 — Auditoria de celular

Correções da auditoria feita em 360×640, 390×844, 320×568 e paisagem (10/11/2026). Sem aviso de novidades (`data-conteudo` continua "97").
- **Meu dinheiro:** em tela de até 400 px, Recebido / A receber / Previsto mostram o número sem o "R$" repetido, para caber inteiro (antes cortava em "R$ 1.22…" a 360 px). O "R$" continua no texto para leitor de tela e no total.
- **Nova escala:** a ajuda do "Escreva ou dite" sai da tela no celular (continua para leitor de tela); em 360×640, Início e Término aparecem juntos sem rolar.
- **Aviso de instalação:** no celular vira uma faixa compacta acima da barra de baixo e não cobre mais o cabeçalho. Texto corrigido para "Instale a Calculadora AC4". O toast sobe quando o aviso está visível.
- **iPhone sem zoom ao tocar em campo:** busca, filtros, situação da escala, "Escreva ou dite" e Feedback passam a 16 px no celular.
- **Situação da escala inteira no cartão:** em tela de 360 a 374 px o botão "Mais" fica só com o ícone (nome acessível mantido) e "Recebida"/"Planejada" não cortam mais.
- **Toque:** filtros com 44 px de altura; links do rodapé com 44 px.
- **Contraste:** "Limpar tudo" no tema claro passa de 3,9:1 para mais de 4,5:1. Os demais alertas de contraste da auditoria eram falso positivo da medição (fundo translúcido) e foram conferidos: estão acima de 4,5:1.
- **Fica para depois:** ordem da tela inicial (a lista começa depois de 2,3 telas em 360 px), Nova escala com o celular deitado e ícone adaptável em PNG.
- Testes: smoke com 4 passos novos em 360×640 (valores inteiros, situação e campos de 16 px, Término visível, aviso fora do cabeçalho e rodapé de 44 px).

## v99 — Limite de 192 h só para escala individual

Decisão do gestor em 10/11/2026: o limite de 192 h por mês vale para o policial. Escala com mais de um PM é planejamento da seção e serve para chegar ao valor final, sem controle de horas. Sem aviso de novidades (`data-conteudo` continua "97").
- **Escala com mais de um PM** não soma na linha "Horas no mês" e não dispara a pergunta do limite (Nova escala, "Lançar em outros dias" e "Repetir a semana").
- **Mês só com escalas de mais de um PM:** a linha "Horas no mês" some do Planejamento. Com escalas dos dois tipos, a linha conta só as individuais.
- Editar uma escala de vários PMs para 1 PM faz ela passar a contar (e avisa, se o mês passar do limite).
- `limite-horas.mjs`: `escalaIndividual()` e `mesSoDeSecao()`; `horasDoMes()` e `efeitoNoLimite()` ignoram escala com mais de um PM.
- Testes: unit "Limite de horas no mês (192 h)" ampliado (7 casos novos); smoke com 2 passos novos.

## v98 — Aviso do limite também no lote e no repetir a semana

Fecha a lacuna deixada na v97. Sem aviso de novidades (`data-conteudo` continua "97").
- **"Lançar em outros dias" e "Repetir a semana"** agora fazem a mesma pergunta do formulário quando as escalas fazem o mês passar de 192 h: "Com estas escalas, Dezembro de 2026 fica com 204h. O limite é de 192h por mês. Deseja continuar?". Cancelar não grava e mantém a janela aberta, com os dias marcados; Continuar grava.
- Se as escalas caem em dois meses e os dois passam do limite, a pergunta cita os dois.
- **Texto único:** a pergunta saiu do `formulario.mjs` e passou para `perguntaLimite()` em `js/modules/limite-horas.mjs`, junto com `mesesAcimaDoLimite()`; os três caminhos usam a mesma função.
- Testes: unit "Limite de horas no mês (192 h)" ampliado (lote que cabe, lote que passa, dois meses, textos); smoke com 4 passos novos (lote e repetir: pergunta, Cancelar, Continuar).

## v97 — Alerta de limite de horas no mês

Último dos recursos "inteligentes sem IA" (v94–v97). **Aviso de novidades da série** (`data-conteudo="97"`): ver a conta do valor, escrever ou ditar a escala e o aviso do limite; a introdução cita o "Repetir a semana".
- **Planejamento:** nova linha "Horas no mês: 180h de 192h", com "Restam 12h", "No limite" ou, em destaque, "6h acima do limite".
- **Aviso ao lançar:** se a escala nova (ou a edição que aumenta as horas) faz o mês passar de 192 h, o app pergunta "Com esta escala, Novembro de 2026 fica com 198h. O limite é de 192h por mês. Deseja continuar?". Cancelar não grava; Continuar grava. Chegar exatamente a 192 h não avisa.
- **Como conta:** horas pagas (cada faixa arredondada, como na planilha do gestor), no mês em que a escala começa, uma vez por escala (o limite é por policial, não multiplica pela quantidade de PMs).
- **Limite:** 192 h por mês, da planilha do gestor (`LIMITE_HORAS_MES` em `js/modules/limite-horas.mjs`). Não está na Portaria transcrita em `docs/`; se a regra mudar, é só essa constante.
- **Fora desta versão:** "Lançar em outros dias" e "Repetir a semana" não perguntam antes de gravar; o excesso aparece na linha do Planejamento. O aviso de escalas sem intervalo ficou de fora (sem regra oficial conhecida).
- Novo módulo `js/modules/limite-horas.mjs` (regra pura, no `SHELL`).
- Testes: unit "Limite de horas no mês (192 h)" (mês pelo início, 1 vez por escala, ":01", 192 não avisa, 193 avisa, edição para menos ou igual não avisa); smoke (linha do Planejamento, pergunta, Cancelar, Continuar e destaque). Revisão visual em 390 px e 1280 px, claro e escuro.

## v96 — Lançar por texto ou voz

Terceiro dos recursos "inteligentes sem IA" (v94–v97). Sem aviso de novidades (`data-conteudo` continua "93").
- **Campo "Escreva ou dite"** acima de Início e Término: "sexta 18 às 8" + **Preencher** (ou Enter) preenche os dois campos para conferir. Nada é adicionado sozinho: quem lança confere e toca em Adicionar.
- **O que o app entende:** o dia (hoje, amanhã, depois de amanhã, dia da semana, "dia 13", 13/11) e duas horas (18, 18h, 18:01, 18h30, "18 e 1", "7 e meia", meio-dia, meia-noite). Dia da semana vale para a próxima ocorrência, contando hoje. Término menor ou igual ao início passa para o dia seguinte.
- **Se não entender, avisa e não mexe nos campos** (falta o dia, falta uma das horas, data que não existe, hora fora do relógio).
- **Voz sem IA:** o ditado é o microfone do teclado do celular; o app não usa microfone nem envia nada.
- Novos módulos `js/modules/texto-escala.mjs` (regra pura) e `js/modules/ui/texto-escala.mjs`, ambos no `SHELL`. `formulario.mjs` ganhou `preencherHorarios(inicio, fim)`.
- Testes: unit "Lançar por texto ou voz (interpretação)" (15 frases certas, 8 recusadas); smoke (preenche e não adiciona, frase incompleta mantém os campos, Enter não envia, Adicionar grava e limpa). Revisão visual em 390 px e 1280 px, claro e escuro.

## v95 — Repetir a semana

Segundo dos recursos "inteligentes sem IA" (v94–v97). Sem aviso de novidades (`data-conteudo` continua "93").
- **Cartão "Repetir a semana":** com a semana atual vazia e a passada com escalas, o app oferece "Repetir nesta semana as 4 escalas da semana passada?"; com a semana atual lançada e a próxima vazia, oferece repetir esta na próxima. A semana vai de segunda a domingo, pelo início da escala.
- **Conferência antes de lançar:** "Ver e lançar" abre a lista com dia, horário e valor de cada escala, 7 dias depois (mesmo dia da semana e horário, unidade e PMs da origem). Dá para desmarcar. Destino que sobrepõe escala existente ou fora da vigência fica de fora; dia que já passou vem desmarcado. As novas entram como planejadas, com **Desfazer**.
- **Agora não** vale para a semana de destino (`pmgoRepetirSemanaDispensada`).
- Novos módulos `js/modules/repetir-semana.mjs` (regra pura) e `js/modules/ui/repetir-semana.mjs`, ambos no `SHELL`.
- **Correção no computador:** desde a v89, com os cartões do topo ocultos, a lista subia acima do formulário e do planejamento. Lista e aviso legal agora têm linha fixa no grid (teste de ordem no smoke).
- Testes: unit "Repetir a semana" (semana seg–dom, passada→atual, atual→próxima, +7 dias, dia que passou, destino ocupado, ids novos); smoke (cartão, conferência, desmarcar, lançar, Desfazer, Agora não após recarregar, ordem no computador). Revisão visual em 390 px e 1280 px, claro e escuro.

## v94 — Explicar o valor

Primeiro dos quatro recursos "inteligentes sem IA" aprovados pelo gestor em 09/11/2026 (v94–v97). Sem aviso de novidades agora (`data-conteudo` continua "93"); o aviso sai ao fim da série.
- **Ver conta:** tocar no valor de uma escala (cartão no celular, célula da tabela no computador) abre "Como o valor foi calculado": cada faixa com tempo (diurna/noturna, escala azul/vermelha), horas × tarifa e subtotal, e o valor estimado.
- **Arredondamento à vista:** quando a faixa não fecha hora cheia, a linha mostra, por exemplo, "13h59 conta como 14h". Com mais de um PM, aparece "Por PM × 2 PMs".
- `calculo.mjs`: nova função pura `detalharValor(r, qtdPm)`. Novo módulo `js/modules/ui/explicar-valor.mjs` (no `SHELL`). O valor do cartão virou botão (`.ec-valor-btn`, com a dica "Ver conta").
- Testes: unit "Explicar o valor (conta por faixa)" (domingo 08:01→23:01, 2 PMs, 20 min, subtotais somam o valor); smoke (conta no celular e no computador, cabe em 390 px). Revisão visual em 390 px e 1280 px, claro e escuro.

## v93 — Cada faixa arredondada para a hora mais próxima (igual à planilha)

Decisão do gestor (08/11/2026), depois de conferir o relatório de novembro com a planilha oficial. Novidade para o usuário (`data-conteudo` = "93").
- **Regra de valor:** cada faixa (AD/AN/VD/VN) passa a ser **arredondada para a hora mais próxima** (30 min sobe), como a fórmula `ROUND` da planilha. Antes (v71–v92) só as horas inteiras eram pagas e 13h59 pagava 13h.
- **Motivo:** o sistema oficial exige lançar com ":01" a escala que começa logo depois de uma escala ordinária. Ex.: dom 08/11 08:01→23:01 dava R$ 565,00 na calculadora e R$ 605,00 na planilha; agora dá R$ 605,00. O relatório de novembro do gestor (11 escalas) fecha com a planilha (R$ 6.696,00) mais a escala de 12/11, que não está na planilha.
- Escalas em hora redonda não mudam de valor. Escalas já salvas são recalculadas na hora (o valor não fica gravado).
- `calcularEscala`: `horasPagas[k] = Math.floor((min + 30) / 60)`. Documentado em `docs/portaria-ssp-621-2026.md`, `CLAUDE.md`, `DIARIO_DE_BORDO.md`, `ARQUITETURA.md` e `README.md`.
- Testes: Anexo I com 12h40→13h e 12h20→12h por dia; 6 escalas da planilha de novembro/2026 (incluindo 08:01, 18:01); invariantes com arredondamento; casos de fração atualizados (07:00→19:30 = 13h; 21:30→06:00 = 2h AD + 7h AN).

## v92 — Início e Término à vista; horário de cada dia direto na agenda

Pedido do gestor (08/11/2026). Novidade para o usuário (`data-conteudo` = "92").
- **Nova escala:** **Início** e **Término** ficam sempre visíveis, um abaixo do outro, cada um com Data e Hora (no celular; no computador, os dois campos lado a lado). O Término saiu de "Mais detalhes", que agora guarda só unidade e origem.
- Os atalhos **12h, 14h e 24h** continuam e preenchem o Término; término digitado vale. Saíram os botões de hora 07:00/19:00/Última (v90) e o bloco "Término calculado automaticamente" do quadro de valor (o término já está na tela). A hora sugerida continua sendo a da última escala lançada.
- **Lançar em outros dias:** tocar num dia já abre Início (hora) e Término (Data e Hora) daquele dia, com os atalhos 12h/14h/24h, sem o passo "Alterar". Dia ocupado no horário da base explica e pede outro horário ali mesmo. "Concluir" do painel virou "Pronto".
- Testes: mobile-check (Término visível desde o começo, campos do dia abertos ao tocar, término por Data e Hora no lote); smoke (Término logo abaixo do Início, atalho 12h preenche, término digitado vale). Revisão visual em 390 px e 1280 px, claro e escuro.

## v91 — Próxima escala e Planejamento sem número repetido

Ajustes de interface, sem aviso de novidades (`data-conteudo` continua "89").
- **Próxima escala:** cartão abaixo do painel Meu dinheiro com a escala em andamento ("Em andamento · Termina às 19:00") ou a próxima a começar ("Amanhã · 07:00 às 19:00"), com unidade e valor. Olha todas as escalas, sem depender dos filtros; o dia aparece como Hoje, Amanhã ou data abreviada ("sex., 13/11"). Tocar leva até a escala na lista e a destaca; se ela estiver fora da lista (filtro ou limite), os filtros são limpos. Sem escala futura, o cartão não aparece. Novo módulo `js/modules/ui/proxima-escala.mjs` (no `SHELL`).
- **Planejamento:** o valor do mês virou uma linha discreta ("R$ 4.226,00 · 104h · 8 escalas"), porque o número grande já está no topo. A meta (com barra) e a divisão dia/noite saíram de "Ver detalhes do mês" e ficam sempre visíveis; histórico e contadores por situação continuam nos detalhes.
- Desktop: "Próxima escala" e "Já passou?" têm linhas próprias no grid (ocultos, as linhas somem).
- Testes: unit "Próxima escala" (escolha da escala, em andamento, Hoje/Amanhã, virada do mês, textos); smoke (texto do cartão, toque limpa o filtro e destaca, sem escala futura some, Planejamento discreto com meta visível). Revisão visual em 390 px e 1280 px, claro e escuro.

## v90 — Hora rápida, lista vazia e faixa da Portaria recolhida

Ajustes pequenos, sem aviso de novidades (`data-conteudo` continua "89").
- **Hora de início rápida (celular):** na janela Nova escala, botões **07:00**, **19:00** e **Última HH:MM** (só quando a última hora usada é outra), no estilo dos botões de duração.
- **Hora sugerida:** uma escala nova começa com a data de hoje e a **hora da última escala lançada** (07:00 se ainda não houver), em vez da hora do relógio. Vale no celular e no computador (`inicioPadrao`/`horaUltimaEscala` em `ui/formulario.mjs`).
- **Lista vazia:** no celular, "Toque em Nova escala para lançar a primeira." com o botão **Nova escala**; no computador, "Use o formulário Lançar escala para começar." (o texto antigo citava um "formulário acima" que não existe no celular).
- **Faixa da Portaria:** no celular fica recolhida em uma linha ("Valores da Portaria SSP nº 621/2026") e abre com um toque; no computador continua aberta.
- Testes: unit "Hora de início rápida"; smoke (lista vazia no celular e no computador, faixa recolhida/aberta, hora vinda da última escala, botão 19:00). Revisão visual em 390 px e 1280 px, claro e escuro.

## v89 — Meu dinheiro e "Já passou?"

Novidade para o usuário (`data-conteudo` = "89"; o aviso também lembra o Total por mês da v88).
- **Meu dinheiro:** o cartão de valor do topo divide o total em **Recebido** (escalas recebidas), **A receber** (realizadas e conferidas) e **Previsto** (planejadas), com barra e quantidade de escalas. Segue os mesmos filtros da lista; tocar numa parte filtra a lista por ela e tocar de novo limpa. O filtro de situação ganhou a opção "A receber (realizadas e conferidas)", também citada no aviso de filtro do PDF.
- **Já passou?:** cartão abaixo do painel quando há escala encerrada ainda como planejada (todas as escalas, não só o mês). **Marcar como realizadas** muda todas de uma vez, com **Desfazer** no aviso; **Agora não** guarda as escalas dispensadas (`pmgoJaPassouDispensadas`) e o cartão só volta com escala passada nova. Substitui o aviso que ficava escondido em "Ver detalhes do mês".
- Desktop: o cartão de valor ficou mais largo (2 de 5 partes da linha) para caber o painel; o cartão "Já passou?" ocupa uma linha própria (oculto, a linha some).
- Novo módulo `js/modules/ui/dinheiro.mjs` (funções puras `resumirDinheiro` e `escalasPassadasPlanejadas` + fábrica `criarDinheiro`), no `SHELL` do `sw.js`.
- Testes: unit "Meu dinheiro e Já passou" (partes somam o total, A receber = realizadas × PMs + conferidas, cada situação em uma parte só, passadas); smoke (soma igual ao total, filtro por toque, marcar e desfazer, "Agora não" depois de recarregar e volta com escala nova). Revisão visual em 390 px e 1280 px, claro e escuro.

## v88 — Total por mês no relatório PDF

Melhoria no relatório, sem aviso de novidades (`data-conteudo` continua "86").
- Quando o relatório reúne escalas de **2 meses ou mais**, aparece o quadro **Total por mês** logo abaixo do Resumo: mês, escalas, horas, H. diurnas, H. noturnas e valor estimado, em ordem cronológica. Serve para conferir mês a mês. Com um mês só, o relatório fica igual ao anterior.
- A escala conta no mês em que **começa** (uma escala de 31/07 a 01/08 entra em julho).
- Mesmo quadro no PDF do computador (impressão) e no PDF gerado no iPhone (`dadosRelatorio().meses`, colunas em `COLUNAS_MESES`). A tabela principal, o CSV e o texto compartilhado não mudaram.
- Testes: suíte "Total por mês no relatório" (um mês sem quadro, ordem, escala que vira o mês, soma dos meses = total geral, larguras iguais no PDF e no CSS).

## v87 — Atualização que não deixa o app sem abrir

Correção, sem aviso de novidades (`data-conteudo` continua "86").
- **Relato do gestor:** depois da v86, o app instalado no iPhone não abria pelo ícone; voltou depois de fechar e reabrir com boa conexão.
- **Causa reproduzida:** o `sw.js` era *network-first* arquivo por arquivo. Se a rede falhasse no meio de uma atualização, o app juntava arquivos novos da rede com antigos do cache; com módulos de versões diferentes (ex.: `exportacoes.mjs` novo pedindo `dadosRelatorio` a um `relatorio.mjs` antigo) o JavaScript nem inicia e a tela fica parada.
- **Atualização sem mistura:** os arquivos do app agora vêm da **cópia completa da versão instalada** (cache primeiro; abrir o app sempre recebe o `index.html` dessa versão). A versão nova é baixada inteira na instalação do service worker (tudo ou nada) e só passa a valer pelo banner "Atualizar agora" ou ao reabrir o app, como já era o fluxo da v69. Arquivo fora da cópia vai à rede e é guardado; offline, devolve erro, nunca outro arquivo no lugar.
- **Aviso de carregamento** (`js/inicio-seguro.js`, script clássico independente dos módulos): se o app não terminar de abrir em 10 s, ou se um script falhar ao carregar, aparece "O aplicativo não terminou de carregar. Seus dados continuam salvos neste aparelho." com **Recarregar**, que apaga as cópias guardadas (se houver internet) e recarrega a versão publicada. Nunca recarrega sozinho; os dados não são tocados.
- Testes: suíte "Atualização sem mistura de versões", que executa o `sw.js` de verdade com cache e rede simulados (versão A instalada, B publicada, rede falhando, offline, instalação parcial recusada); conferido que o `sw.js` da v86 é reprovado. Smoke: arquivo do app falhando ao baixar mostra o aviso; Recarregar abre o app com as escalas intactas; carregamento normal nunca mostra o aviso.
- **Transição:** quem ainda está com o service worker da v86 recebe a v87 pelo método antigo uma última vez; se a rede falhar nessa troca, o aviso da v87 só aparece quando o `index.html` novo carregar. A partir da v87 a mistura não acontece mais.

## v86 — PDF também no iPhone

Relato do gestor (captura de tela): no iPhone, com o app aberto pelo ícone da tela inicial, o botão **PDF** não fazia nada; o CSV funcionava.
- **Causa:** o PDF dependia de `window.print()`. No app instalado na tela inicial do iPhone, a impressão não abre e o navegador não avisa erro. O CSV funciona porque é um arquivo baixado.
- **Correção:** no iPhone e no iPad, o app **gera o arquivo PDF** (`js/modules/pdf.mjs`, sem bibliotecas: Helvetica padrão do PDF, codificação WinAnsi para os acentos, A4 retrato) e abre a **tela de compartilhar** (`navigator.share` com arquivo): Salvar em Arquivos, WhatsApp ou Imprimir. Sem compartilhamento de arquivo, baixa o PDF como o CSV. Computador e Android continuam com a impressão do navegador.
- **Mesmo conteúdo da impressão:** `dadosRelatorio()` em `relatorio.mjs` passa a ser a base comum do relatório impresso e do PDF do iPhone (cabeçalho, filtros, resumo, 13 colunas, total, aviso legal, "Página X de Y"). As larguras das colunas ficam em `COLUNAS_RELATORIO`, e um teste exige que sejam as mesmas do CSS de impressão. A fotografia de equivalência não muda.
- O iPad moderno se apresenta como Mac com tela de toque e também usa o arquivo.
- Testes: suíte "PDF do iPhone" (estrutura do arquivo, xref, páginas, acentos, escapes, larguras, nenhuma palavra cortada) e smoke com iPhone simulado (arquivo entregue à tela de compartilhar, sem `window.print`; reserva baixando o arquivo).
- Não verificado em aparelho real: precisa do teste do gestor no iPhone.

## v85 — PDF não falha em silêncio

Correção, sem aviso de novidades (`data-conteudo` continua "84").
- **Causa reproduzida:** logo após um deploy, o navegador pode juntar o JavaScript novo com um `index.html` antigo. A v84 passou a procurar `#prFiltros`, que só existe no HTML novo; sem ele, `imprimirRelatorio()` dava erro interno e o toque em **PDF** não fazia nada, sem aviso.
- **Reforço:** `#prFiltros` é opcional (sem ele o PDF sai igual, só sem a linha de filtros) e qualquer falha ao montar o relatório agora mostra "Não foi possível gerar o PDF. Atualize o aplicativo e tente de novo." em vez de silêncio.
- Testes no smoke: impressão ainda abre sem `#prFiltros` e a falha ao montar o relatório mostra o aviso sem abrir a impressão.

## v84 — PDF do relatório corrigido

Auditoria do PDF (pedido do usuário): o relatório gerado desde a v62 estava quebrado.
- **Defeito principal:** a tabela do relatório ganhou a coluna *Situação* na v62, mas o CSS de impressão continuou calibrado para 11 colunas. "Valor Estimado" ficava com largura zero (o valor de cada escala não aparecia) e o texto empilhava uma letra por linha, de modo que cada escala ocupava meia página: 5 escalas = 2 páginas, 30 escalas = **9 páginas**. Também quebrava palavras no meio ("Dura/ção", "Situaçã/o").
- **Larguras recalibradas** pelo conteúdo de cada coluna (13 colunas, A4 retrato). Agora 5 escalas cabem em 1 página e 30 em 2, sem palavra cortada. Só a *Unidade* (texto livre) quebra palavra muito longa.
- **Coluna "PMs"** com a quantidade de cada escala (antes só havia um "R$/PM" miúdo).
- **Fundos cinza** (cabeçalho e total) agora saem mesmo com "Gráficos de segundo plano" desligado, que é o padrão do Chrome (`print-color-adjust: exact`).
- **"TOTAL GERAL" uma vez só**, no fim da tabela (antes repetia no pé de toda página, parecendo total da página).
- **Aviso de lista filtrada:** com filtro de mês, origem, situação ou busca ativo, o PDF diz quais filtros valeram e que os totais consideram só essas escalas (`descreverFiltros` em `relatorio.mjs`).
- **Numeração** "Página X de Y" e "Simulação sem efeito financeiro oficial" em todas as páginas (margens da página; Chrome e Edge; os demais navegadores ignoram sem erro). Letras menores aumentadas (R$/PM 7 pt, rodapé 8 pt) e margem inferior de 14 mm.
- **Nome do arquivo:** o título da página vira `Relatorio-AC4-AAAA-MM-DD` durante a impressão e volta ao original depois.
- **Testes novos no smoke** (PDF real em A4, 30 escalas): nenhuma coluna colapsa, "Valor Estimado" ≥ 60 px, nenhuma linha vira "torre", nenhum texto estoura a coluna, a tabela cabe no papel e o PDF tem até 3 páginas. O smoke antigo só conferia que o PDF tinha mais de 10 KB. Suíte unitária cobre `descreverFiltros` e as 13 colunas.
- Não verificado: Safari do iPhone e o diálogo de impressão do Android (testado no motor do Chrome, A4). A fotografia de equivalência muda de propósito (coluna PMs e linha de filtro).

## v83 — Gravação que falha não perde o que foi digitado

Correção, sem aviso de novidades (`data-conteudo` continua "82").
- **Editar uma escala:** se a gravação falhasse (aparelho sem espaço, modo privado), o formulário saía da edição antes da tentativa de salvar, e o que foi digitado se perdia. Agora `cancelarEdicao()` só roda depois de gravar; numa falha, a edição continua aberta com os campos preenchidos para tentar de novo.
- **Escala nova:** unidade, Qtd. PM e origem também só são limpas depois de gravar.
- Testes em `tests/mobile-check.mjs`: edição mantida com o texto digitado após a falha, escala salva inalterada, nova tentativa gravando, e campos da escala nova preservados.

## v82 — Escalas na agenda do celular

Pedido do usuário: conferir e melhorar o agendamento nos celulares (Google e iPhone).
- **Lembrete 2 h antes** em cada evento do arquivo `.ics` (`VALARM`, `TRIGGER:-PT2H`; constante `LEMBRETE_ICS` em `js/modules/agenda.mjs`). O validador de `.ics` passa a exigir o lembrete. Os links do Google Agenda e do Outlook não aceitam lembrete: neles vale o alerta padrão da agenda da pessoa.
- **iPhone:** a opção de arquivo vira **"Calendário do iPhone"** e **abre** o `.ics` (blob `text/calendar`) em vez de baixar para Arquivos. No iPhone, baixar ou compartilhar o arquivo mostra o evento sem a opção de adicionar; abrir pelo Safari é o caminho que oferece "Adicionar". Se o navegador bloquear a abertura, cai no download. Android e computador continuam com o download.
- **Agenda de lote:** ao lançar, a janela mostra **"N escalas lançadas."** com **Adicionar à agenda** (abre a janela de agenda só com essas escalas), **Desfazer** e **Concluir**. O aviso com Desfazer continua.
- Testes: suíte "Lembrete na agenda (.ics)"; roteiro do iPhone confere o rótulo, a abertura do arquivo e o lembrete; roteiro do lote cobre a tela de resultado. A fotografia de equivalência muda de propósito: o texto da agenda ganha o lembrete.
- Aviso de novidades reaberto (`data-conteudo="82"`).

## v81 — Agenda direta: abre sozinha e troca o horário no próprio dia

Ajuste pedido pelo usuário depois de usar a v79 ("ficou confuso"): o policial tem várias escalas no mês com horários de início diferentes.
- **Abre sozinha** quando a escala salva é a **primeira do mês** (regra `primeiraDoMes` em `js/modules/lote.mjs`). Nas outras, continua o atalho no aviso e no menu. Editar não abre; falha ao gravar não abre.
- **Sem etapa de revisão:** cada dia marcado mostra a hora de início ("18h", "06h30"). Abaixo do calendário, o painel do dia tocado mostra "Qua 18/11 · 18:00 → 08:00" com **Alterar** (início, 12/14/24 h, término) ali mesmo. Tocar de novo no dia selecionado desmarca; tocar em outro dia marcado só seleciona.
- **Dia ocupado no horário da base** não fica mais travado: mostra "Já existe escala às 18:00 neste dia." e "Escolher outro horário"; um horário livre marca o dia. Dia de origem e fora da vigência continuam bloqueados.
- Dia com problema (sobreposição) fica com borda vermelha e bloqueia "Lançar N escalas", que agora fica sempre no rodapé fixo da janela.
- Testes: roteiro do lote reescrito para o fluxo novo; `primeiraDoMes` na suíte "Lançamento em lote"; smoke e roteiro mobile fecham a agenda que abre sozinha na 1ª escala.
- Aviso de novidades reaberto (`data-conteudo="81"`) com o jeito novo.

## v80 — Janelas centralizadas e ajustes do lote

Correções, sem novidade no aviso (`data-conteudo` continua "79").
- **Janelas centralizadas:** as janelas (`.confirm-dialog`: privacidade, feedback, confirmação, modelo, meta mensal, agenda e lote) ficavam coladas no canto superior esquerdo, no computador e no celular. O `* { margin: 0 }` anulava o centro padrão do `<dialog>`; `.confirm-dialog` ganha `margin: auto`. No celular, a de novidades continua como folha inferior. Teste novo em `tests/mobile-check.mjs` (390 e 1280 px).
- **Desfazer do lote** cancela a edição em andamento de uma das escalas removidas (antes, salvar depois mostrava "Escala atualizada." sem gravar nada). O teste da v79 que dizia cobrir "Desfazer depois de editar" agora edita de fato.
- **Troca de horário de um dia:** apagar o campo Início não deixa mais o campo vazio com a lista mostrando outro horário.
- **Outra aba:** se as escalas mudarem em outra aba com a janela do lote aberta, a janela fecha (a escala de origem pode ter sumido).
- **"Escala adicionada." / "Escala atualizada."** só aparecem depois de gravar; se a gravação falhar, só aparece o aviso de erro.

## v79 — Lançar em outros dias

Novidade pedida pelo usuário: lançar várias escalas iguais com poucos toques no celular.
- **Entrada:** item "Lançar em outros dias" no menu de cada escala (celular e computador) e atalho no aviso "Escala adicionada.".
- **Calendário** (`<dialog id="dialogLote">`): um mês por vez, seg–dom, até 3 meses antes e depois do mês da escala de origem. Toque marca/desmarca. Dias com escala sobreposta, fora da vigência da Portaria ou da própria escala de origem ficam bloqueados, e o motivo aparece na janela. Limite de 31 dias por lote.
- **Revisão:** lista "Dom 15/11 · 18:00 → 08:00"; tocar num dia troca a hora de início e a duração (12/14/24 h ou término) só daquele dia. Dias do lote que se sobrepõem entre si bloqueiam o lançamento.
- **Lançar:** uma única gravação; se falhar, nada é salvo. Antes de gravar, confere de novo: dia que ficou ocupado sai do lote e pede novo toque. Aviso "N escalas lançadas." com **Desfazer** (remove só as escalas do lote).
- **Código:** regra pura em `js/modules/lote.mjs` (suíte "Lançamento em lote") e interface em `js/modules/ui/agenda-dias.mjs`; ambos no cache offline. `tests/mobile-check.mjs`: roteiro completo em 390 px (calendário, revisão, toque duplo, falha de gravação, Desfazer, revalidação, atalho).
- Aviso de novidades reaberto (`data-conteudo="79"`).

## v78 — Desmarcar a duração rápida

Correção pedida pelo usuário: no celular, depois de tocar num chip de duração rápida (12h, 14h, 24h) não havia como desmarcá-lo.
- **Tocar de novo no chip ativo desmarca:** a duração volta a "Personalizada", o término já calculado é mantido e o campo Término aparece para o ajuste manual (o mesmo caminho de quando se edita o término à mão). Tocar de novo marca outra vez.
- **`tests/mobile-check.mjs`:** três verificações novas (desmarca, mantém o término e abre o campo, marca de novo).
- Sem aviso de novidades (`data-conteudo` continua "77"). Equivalência e textos preservados idênticos.

## v77 — Letras maiores (piso de fonte, R6)

Mudança visível: nenhum texto de tela fica menor que **12 px** (rótulos) e os textos de leitura (dicas, avisos, mensagens, informações dos cards) têm no mínimo **14 px**. O layout é o mesmo.
- **86 regras de tela estavam abaixo de 14 px, 36 delas abaixo de 12 px.** 63 subiram para o mínimo da sua classe (rótulo 12 px, leitura 14 px); as outras 23 já estavam no mínimo ou acima e não foram tocadas. `@media print` (PDF) ficou fora.
- **Duas variáveis em `css/src/00-base.css`:** `--fs-rotulo` (0,75 rem) e `--fs-leitura` (0,875 rem), a fonte única dos mínimos.
- **`tools/piso-fonte.mjs`** confere os fontes de `css/src/` e acusa qualquer tamanho abaixo do mínimo ou que não consiga avaliar. Os seletores de leitura ficam em `tests/fixtures/fontes-leitura.json`. **Testes novos no `npm run test:unit`:** "Piso de fonte (R6)" e "casos de borda do verificador" (seletor composto, em grupo, com pseudo-classe, e item obsoleto na lista de leitura). Pseudo-elementos (`::before`) não herdam a classe do elemento.
- **Inventário** de todas as regras, com a classe de cada uma e as decisões: `docs/inventario-fontes-v77.md`.
- **Histórico de 6 meses até 414 px:** com 12 px, valores como "8,8 mil" (320 px) e "12,5 mil"/"125,3 mil" (360–400 px) passavam a ser cortados. O espaço entre as barras cai de 6 para 2 px e as letras ficam 3 % mais juntas, só em telas de até 414 px. Regra: nunca pior que a v76.
- **`tests/mobile-check.mjs`:** verificação de herança (nenhum texto visível abaixo de 12 px, medido no navegador, com sheet aberto, lista, painel do mês realmente expandido e Compartilhar) e `roteiroHistorico` (valores do histórico cabem na coluna em 320, 360, 375 e 393 px).
- **`tests/capturas-fontes.mjs`** (apoio, fora do `npm test`): capturas em 320, 390 e 1280 px, claro e escuro, para comparar versões. Antes × depois sem texto cortado nem rolagem horizontal; as páginas ficam ~4–5 % mais altas.
- Aviso de novidades reaberto uma vez (`data-conteudo="77"`): letras maiores, só horas inteiras, lista mais rápida.
- Equivalência (26 capturas) e textos preservados continuam idênticos: só CSS e o aviso de novidades mudaram.

## v76 — CSS organizado em css/src/

Sem mudança para o usuário: o `css/styles.css` publicado é idêntico ao da v75, exceto pelo comentário de cabeçalho.
- **11 arquivos-fonte em `css/src/`**, um por área: base, PWA, topo e botões, layout, formulário, tarifas e planejamento, métricas e lista, barra e avisos, diálogos, responsivo, rodapé e impressão. Cada um é uma fatia contínua do CSS anterior, na mesma ordem, porque a cascata depende da ordem.
- **`tools/montar-css.mjs`** junta os fontes no único `styles.css` (o celular continua baixando um arquivo só). `--verificar` confere se está em dia.
- **`tools/bump-version.mjs`** grava a versão em `css/src/00-base.css` e monta o CSS.
- **Teste novo "CSS montado a partir de css/src"**: bloqueia `styles.css` editado direto ou desatualizado.
- `css/src/` fica fora do site publicado.
- Prova: `diff` com a v75 mostra só a linha "Arquivo gerado por tools/montar-css.mjs", e todas as suítes passam sem regravar referências.

## v75 — Interface dividida em módulos (conclusão)

Refatoração sem mudança para o usuário. O `js/app.js` passou de 1.234 para **408 linhas**; eram 2.489 na v71 e 1.820 antes desta refatoração. Agora ele cuida só do estado, da ligação dos módulos, do `render()` e de um `init()` de 64 linhas.
- **Novos módulos em `js/modules/ui/`:**
  - `planejamento`: seletor de mês, painel do mês, histórico, meta mensal e filtros da lista;
  - `formulario`: lançamento, edição, data e hora, chips, stepper, sheet do celular com foco preso, e as ações da lista (duplicar, remover com desfazer, limpar, situação);
  - `modelos`: modelos favoritos e "Repetir última".
- **`ligarEventos()`:** cada módulo da v75 registra os próprios eventos; o `init()` só chama `ligarEventos()` e liga as áreas entre si.
- **Novo teste "Textos preservados em refatoração":** compara os 443 textos de `app.js` + `ui/` com a referência da v74 (`tests/fixtures/literais.json`). Teria pegado o incidente da v74 ("As estado.escalas…"), e foi provado com esse mesmo caso. A versão (`APP_VERSION`) fica fora da comparação, para não quebrar a cada bump.
- **Mais testes:** módulos de `ui/` sem atribuição direta a variáveis de estado (só via `estado.`); listener de teclado do documento registrado uma única vez.
- **Equivalência:** as 26 capturas (lista, totais, planejamento, CSV, PDF, texto compartilhado, agenda, `.ics`) continuam idênticas às da v73.
- **Pendências da revisão da v74 resolvidas:** comentário corrompido em `dados.mjs`, cabeçalho do `app.js` e testes que não restauravam globais.

## v74 — Interface dividida em módulos (1ª entrega)

Refatoração sem mudança para o usuário: `js/app.js` passou de 1.820 para 1.234 linhas.
- **Nova pasta `js/modules/ui/`**, com um módulo por área da interface, cada um criado por uma fábrica `criarX(ctx)` (padrão do `pwa.mjs`):
  - `avisos` (toast em fila única, confirmação, vibração);
  - `observabilidade` (log local de erros e ganchos de suporte);
  - `aparencia` (tema e aviso de novidades);
  - `dados` (salvar/carregar, backup, restaurar, lembrete de backup);
  - `exportacoes` (CSV, PDF, agenda e .ics);
  - `compartilhar` (WhatsApp, cópia, compartilhar nativo, feedback).
- **Objeto `estado`** no `app.js`: os módulos leem e gravam escalas, filtros, modelos e metas só por ele. Um módulo de interface nunca importa outro; o `app.js` faz a ligação.
- **Teste de equivalência permanente** (`tests/equivalencia.mjs`, também no CI): abre o app com 20 escalas fixas em 390 px e 1280 px e compara 26 capturas com a referência da v73. Captura lista, totais, planejamento, CSV, PDF, texto compartilhado, links do Google/Outlook e o arquivo .ics. Todas idênticas.
- **Novos testes:** cada módulo de `ui/` exporta a fábrica e as funções esperadas, sem tocar o DOM ao ser criado; a fila de toasts é única; restaurar backup grava no estado; textos exatos do backup e do lembrete; módulos de `ui/` no cache offline e na varredura de ganchos de teste.
- A v75 conclui a divisão (formulário e planejamento).

## v73 — Tabela da Portaria como dado versionado (R5)

Sem mudança visível na tela; o cálculo é o mesmo.
- **Fonte única:** valores da hora, número da norma, DOE (nº 24.801, 17/06/2026, p. 58-59, protocolo 630514) e vigência ficam só em `js/modules/portarias.mjs`. `calculo.mjs` deriva `TABELA_OFICIAL` dele. Portaria nova = nova entrada no fim da lista, sem editar a anterior.
- **Escalas salvas seguem a Portaria:** ao abrir o app e ao restaurar backup, escalas a partir de 01/07/2026 recebem a tabela oficial. Se algum valor mudar (escala gravada por versão antiga ou backup adulterado), aparece um aviso único. Escalas anteriores à vigência ficam como estão (decisão do gestor, 03/11/2026).
- **Edição de data** reaplica a tabela da norma da nova data (antes mantinha a tabela antiga).
- **Campos ocultos removidos:** `valAD`/`valAN`/`valVD`/`valVN` e a chave `pmgoConfig` do `localStorage` (apagada na abertura).
- **PDF e texto compartilhado** citam a norma a partir dos dados: "Base normativa: Portaria SSP nº 621/2026 (DOE nº 24.801, 17/06/2026)".
- **Equivalência:** os 52 casos do Anexo I e as 10 escalas reais da planilha passam sem alteração.
- **Novos testes:** integridade das normas (vigências, valores, congelamento), `aplicarNorma` (inclusive aviso que não se repete), fonte única (nenhum literal da Portaria fora de `portarias.mjs`; faixa do `index.html` confere com os dados), citação no PDF e no texto compartilhado.

## v72 — `app.js` dividido em módulos (auditoria v67, P3-2)

Refatoração sem mudança de comportamento: `js/app.js` passou de 2.489 para ~1.860 linhas.
- `js/modules/templates.mjs`: cards, botões de ação e seletor de situação. Agora os **ids das escalas são escapados** no HTML: um backup adulterado não consegue mais injetar marcação (a CSP já bloqueava scripts).
- `js/modules/relatorio.mjs`: relatório do PDF, planilha CSV e texto de compartilhamento, como funções puras testadas em Node.
- `js/modules/pwa.mjs`: atualização segura e instalação da PWA, com estado encapsulado.
- `js/modules/testes.mjs`: suítes de regressão **carregadas sob demanda só em localhost** (`window.__ac4TestesProntos`); não vão mais para o aparelho do usuário.
- **Equivalência conferida:** lista, totais, CSV e relatório do PDF idênticos byte a byte aos da v71, com 20 escalas variadas em 390 px e 1280 px.
- Texto compartilhado usa `labelOrigem()` para a origem, como a tela e o PDF (resto do P3-6). Ex.: "Prefeituras" em vez de "PREFEITURAS".
- **Novos testes:** todo módulo precisa estar no cache offline do SW; ganchos de teste só em localhost, varrendo também os módulos; templates e exportações, incluindo id hostil e CSV injection.

## v71 — Horas inteiras e lista rápida com histórico longo

- **Regra de valor (decisão do gestor, 23/09/2026):** só as horas inteiras de cada faixa (AD/AN/VD/VN) são pagas; a fração de hora não é paga. Os valores ficam sempre em reais inteiros. Ex.: sex 08:00→18:20 paga 10h VD = R$ 400,00 (antes R$ 413,33). Escalas em hora cheia não mudam: 32.256 combinações conferidas (1–192h, todo início de hora da semana). `calcularEscala` passa a retornar `horasPagas`. Registrado em `docs/portaria-ssp-621-2026.md`. Novos casos de teste, incluindo o exemplo do gestor (qui 18:00→sex 05:00 = R$ 351,00).
- **Desempenho com histórico longo (auditoria v67, P2-1):** com 300 escalas, adicionar escala levava 2,1–3,7 s (até 8 s sob carga). Agora custa 1,4–1,9× o de 5 escalas:
  - a lista mostra as 30 escalas mais recentes, com o botão "Mostrar escalas anteriores". Os totais somam todas. Antes eram ~21 mil nós por render;
  - formatadores de data (`Intl.DateTimeFormat`) reaproveitados em vez de criados a cada chamada (~1 s com 300 escalas), com saída idêntica em 80.000 comparações;
  - cache do resultado do cálculo por início, fim e tabela;
  - ordenação sem converter datas no comparador.
- **Conformidade com a Portaria:** nova suíte com 52 casos: 42 gerados do Anexo I (cada dia × diurno, noturno, madrugada do dia anterior, viradas das 5h e das 22h, fração não paga) + 10 escalas reais da planilha do gestor, todas iguais coluna a coluna. Documento da Portaria atualizado: leitura das fronteiras com horas inteiras e o que a Portaria não trata (fração, feriados, teto de 192h).
- Web Vitals: cenário 7 com 300 escalas mede a lista em partes, os totais e os CTAs em relação ao cenário de 5 escalas (robusto ao ruído do runner).

## v70 — Dados mais protegidos e novidades sem repetição

Itens P2-3 (R1) de `docs/relatorio_auditoria_producao_v67.md` e aviso de novidades repetido:

- **Armazenamento persistente:** depois do primeiro lançamento da sessão, o app chama `navigator.storage.persist()` para o navegador não apagar as escalas. A recusa é tolerada. A chamada não acontece ao abrir a página porque o Firefox pode perguntar ao usuário.
- **Situação do backup no Compartilhar:** "Último backup: dd/mm/aaaa (há N dias)" ou aviso de que ainda não houve backup. No iPhone fora do app instalado, explica que o Safari pode apagar dados de sites sem uso por 7 dias.
- **Novidades por conteúdo:** o `#dialogNovidades` ganhou `data-conteudo` (versão do texto). O aviso só reabre sozinho quando esse número passa do último conteúdo visto, e versões técnicas não repetem o mesmo aviso. **Ao mudar o texto das novidades, atualize `data-conteudo`.**
- Novidades da v70: armazenamento protegido, data do último backup e atualização sob controle do usuário (v69).
- Smoke +4 passos: status do backup (sem backup, com data, no Compartilhar) e novidades já vistas que não reaparecem.

## v69 — Fim da recarga forçada a cada versão

Item P2-2 de `docs/relatorio_auditoria_producao_v67.md`:

- Removido `js/force-update.js` (hotfix da v65). A cada versão nova ele desregistrava todos os Service Workers, apagava os caches e recarregava a página sem perguntar, anulando a atualização com confirmação da v64.
- A atualização volta a acontecer só pelo banner "Nova versão disponível". Os caches antigos continuam sendo apagados no `activate` do `sw.js`.
- A chave `pmgoForceUpdate` que sobrou é removida do `localStorage` na inicialização.
- `tools/bump-version.mjs` não mexe mais no arquivo removido. O teste "Atualização PWA" impede que a limpeza forçada volte.

## v68 — Higiene da auditoria v67

Primeiros itens do plano de ação de `docs/relatorio_auditoria_producao_v67.md`:

- Ganchos de teste (`__ac4Testes*`, `__ac4ValidarICS`, `__ac4MailtoFeedback`) só existem em `localhost`; em produção ficam apenas os de suporte (`__ac4Erros`, `__ac4Version`). Evita que `__ac4TestesLancamento`, que regrava as escalas, rode no aparelho do usuário (P3-1).
- Origem do remunerado com o mesmo rótulo na tela e no PDF, via `labelOrigem()` (ex.: "Prefeituras", "Faz./Sec. Econ.") (P3-6).
- Deploy deixa de publicar `artifacts/` (capturas dos testes) e `.editorconfig` (P3-4).

## v67 — Design premium (restaurado)

O redesign planejado para a v65 foi descartado por engano no PR #58 (a pasta
`ac4-v65-files/` foi apagada em vez de movida para a raiz) e nunca chegou à
produção. Esta versão o aplica sobre a v66:

- Novo sistema visual documentado em `docs/DESIGN.md`: tokens de cor, sombras em camadas, raios e curvas de movimento únicos para todo o app.
- Topbar compacta em Inter; no celular, CSV, PDF e Compartilhar ganham rótulo e a barra rola com a página.
- Cartão "hero" azul institucional com detalhe dourado para o valor estimado.
- Desktop em painel de duas colunas: lançamento à esquerda, planejamento do mês e tabela de valores à direita.
- Cards de escala mais baixos e legíveis: valor à direita, unidade visível, faixa com a cor da situação e situação + ações numa linha.
- Superfícies sólidas no lugar do efeito de vidro (`backdrop-filter`) nas áreas grandes: mais contraste e menos custo de GPU.
- Bottom sheet com alça centralizada e botão fechar com alvo de 44px; ícones de Novidades centralizados; contraste da tabela de valores no modo escuro.
- Histórico de 6 meses e lembrete de backup da v66 mantidos sobre o visual novo.

## v66 — Histórico, backup e PDF mais ágil

- Histórico dos últimos 6 meses no painel mensal, com média e destaque do mês selecionado — HTML/CSS puro, sem biblioteca e com altura reservada (sem CLS).
- Lembrete de backup para quem tem escalas e nunca salvou cópia (ou salvou há mais de 30 dias), no máximo uma vez por semana, com ação “Fazer backup”.
- Botão PDF abre o diálogo de impressão após o próximo paint: o tempo gasto no diálogo deixa de contar como INP (11,3 s no Cloudflare RUM).
- `tools/bump-version.mjs` passa a atualizar também `js/force-update.js`.

## v65 — Correção de deploy e atualização

Publicada sem o redesign anunciado (ver v67).

- `js/force-update.js`: limpeza única por versão — desregistra Service Workers antigos, apaga caches `ac4-*` anteriores e recarrega uma vez.
- Testes deixam de fixar o número da versão, que bloqueava o deploy a cada bump.
- Rótulos de versão do rodapé e de Novidades sincronizados.
- CI: actions atualizadas para Node 24 e runner fixado em `ubuntu-26.04`.

## v64 — Atualização segura da PWA

- Aviso mobile-first quando uma nova versão já está pronta para ser aplicada.
- Botão “Atualizar agora” com ativação controlada e recarregamento único do aplicativo.
- Opção de adiar a atualização sem interromper uma escala em preenchimento.
- Verificação de novas versões na abertura, ao recuperar a conexão e ao retornar ao aplicativo.
- Service Worker passa a aguardar a confirmação do usuário em vez de assumir o controle durante o uso.
- Escalas, metas, modelos e configurações locais permanecem preservados durante a atualização.

## v63 — Novidades da versão

- Apresentação profissional das novidades após uma atualização, exibida uma única vez por versão.
- Bottom sheet mobile-first com resumo objetivo das novas funcionalidades e alvos de toque acessíveis.
- Atalho “Novidades” no rodapé para consultar novamente o conteúdo quando quiser.
- Preferência de visualização armazenada somente no aparelho, sem rastreamento adicional.
- Instalações novas continuam entrando diretamente no fluxo principal, sem interrupção desnecessária.

## v62 — Planejamento AC4 mobile-first

- Painel mensal compacto com valor estimado, horas, quantidade de escalas e comparação com o mês anterior.
- Metas opcionais de valor e horas, armazenadas somente no aparelho e separadas por mês.
- Ciclo de acompanhamento por escala: Planejada, Realizada, Conferida e Recebida.
- Aviso local para escalas passadas que ainda permanecem como planejadas.
- Filtro por situação e atalhos de filtro diretamente no painel mensal.
- Distribuição visual de horas diurnas e noturnas sem bibliotecas externas.
- PDF, CSV e compartilhamento incluem a situação e respeitam os filtros ativos; o backup também preserva as metas.
- Migração defensiva do armazenamento para o schema v2, preservando escalas antigas.

## v61 — Lançamento em segundos

- Formulário progressivo: o fluxo principal mostra só os campos essenciais e mantém término personalizado, unidade e origem em “Mais detalhes”.
- Atalho “Repetir última” preenche a próxima escala sem salvar automaticamente.
- Modelos favoritos locais para reaplicar duração, quantidade, unidade e origem.
- Busca por unidade e filtros por mês e origem na lista de escalas.
- Cards mobile mais compactos, com edição visível e ações secundárias agrupadas.
- Promoção de instalação inteligente após engajamento, sem interromper a primeira visita.

## v60 — Performance orientada por dados reais

- Otimização do INP nos fluxos de adicionar escala, duração rápida e abertura mobile.
- Pré-processamento do compartilhamento para reduzir a latência do botão do WhatsApp.
- Fila de avisos com geometria estável para eliminar deslocamentos do `toastRegion`.
- CTA de lançamento com espaço reservado para evitar deslocamento do rótulo e do valor.
- Beacon oficial da Cloudflare atualizado para o formato `type="module"` recomendado.

## v59 — Métricas de Uso com Privacidade

- Restauração do Cloudflare Web Analytics para análise agregada de utilização.
- Política de segurança ajustada exclusivamente para os endpoints oficiais da Cloudflare.
- Aviso de privacidade atualizado: sem cookies e sem envio dos dados lançados na calculadora.

## v58 — Hardening e Governança

- Pipeline reproduzível com dependências travadas e Actions fixadas por SHA.
- Permissões de publicação restritas exclusivamente ao job de deploy.
- Políticas de segurança, contribuição, propriedade de código e Dependabot.
- Remoção de JavaScript analítico de terceiros para reforço de privacidade.
- Persistência validada e versionada, com migração dos registros legados.
- Identificadores UUID quando suportados pelo navegador.
- Backup e restauração JSON com validação e limite de tamanho.
- Registro normativo imutável por início de vigência e bloqueio de datas sem norma conhecida.
- Acessibilidade modal e gerenciamento de foco no lançamento mobile.
- Atualização mais confiável do cache do PWA.
- Aviso de escalas duplicadas ou sobrepostas.
- CSP sem `unsafe-inline` na aplicação principal e política de referrer restritiva.
