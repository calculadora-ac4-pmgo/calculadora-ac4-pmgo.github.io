# Incidente: módulo de Imposto de Renda no repositório errado (v103)

**Situação:** corrigido na v104. **Repositório correto do recurso:** [Quantum Finance](https://github.com/welitonsp/quantum-finance) (aba "Imposto de Renda" dentro de Remuneração). Registro do lado do Quantum: `docs/audit/INCIDENTE-IR-CALCULADORA-AC4.md` naquele repositório.

## Linha do tempo

| Data | Fato | Evidência |
| --- | --- | --- |
| 13/12/2026 | Pedido de "fazer tudo dentro do IRPF" feito na mesma conversa em que a calculadora conferia o AC4 de um contracheque. O módulo foi implementado na calculadora. | PR [#118](https://github.com/calculadora-ac4-pmgo/calculadora-ac4-pmgo.github.io/pull/118), commit `a1a0c18` |
| 17/12/2026 | PR #118 mesclado (`f770801`) e publicado no GitHub Pages como v103. | site com `sw.js` v103 |
| 17/12/2026 | Auditoria independente apontou o repositório errado. | ordem técnica corretiva do dono |
| 17/12/2026 | v104 retira o módulo e cria a guarda de escopo. | este documento e o CHANGELOG |

Depois do #118 só entraram atualizações de dependência (#115, #116, #119); nenhuma tocou no módulo de IR.

## Causa raiz

1. **O destino não foi confirmado.** O pedido chegou no meio de um trabalho na calculadora, e "dentro" foi lido como "dentro deste app". Não houve a pergunta "calculadora ou Quantum?".
2. **O Quantum não foi consultado antes.** Ele já tinha o Módulo IR (`src/features/ir/IRPage.tsx`) e, logo depois, recebeu o motor completo do ano-calendário 2026 (PRs #1003–#1007). Uma leitura do repositório teria mostrado a duplicação.
3. **Nenhuma regra escrita limitava o escopo da calculadora.** O `CLAUDE.md` descrevia a arquitetura, não a finalidade do produto.

## Impacto

- **Usuários:** de 17/12 (publicação) até a v104, o botão "Imposto de Renda" ficou visível. Os dados só ficavam no aparelho; nada foi enviado a servidor.
- **Dados locais:** quem tocou em "Guardar este mês para a declaração" tem a chave `pmgoIR` (só números: tributável, previdência, IRRF, dependentes, saúde, 13º). **A v104 não apaga essa chave** e passa a incluí-la no backup (`impostoRendaV103`).
- **Repositório público:** o PDF de teste `tests/fixtures/contracheque-rhnet-exemplo.pdf` tinha nome, CPF, PIS, identidade e vínculo trocados (conferido de novo em 17/12, inclusive metadados e objetos internos: nenhum identificador direto). Mas continham **valores reais** de um contracheque (subsídio, empréstimos, unidade e graduação), que juntos podem identificar a pessoa. O arquivo sai da árvore na v104, mas **continua no histórico do Git**, que não é reescrito por regra do projeto. Risco residual aceito pelo dono ou, se ele preferir, tratado tornando o repositório privado ou pedindo remoção ao suporte do GitHub.

## Classificação do código retirado

| Arquivo | Classificação | Motivo |
| --- | --- | --- |
| `js/modules/ir-normas.mjs` | Já existente no Quantum | Tabelas 2025/2026 e redução da Lei 15.270/2025 já estão no registro de regras do Quantum (`docs/tax/RULE-REGISTRY.md`), com vetores oficiais |
| `js/modules/ir.mjs` | Já existente no Quantum, com erros | Mensal, 13º e ajuste anual já existem no Quantum. Erros IR-002, IR-003 e IR-007 abaixo |
| `js/modules/contracheque.mjs` | Já existente no Quantum, com erros | O Quantum lê o RHNet com `pdfjs-dist` desde o #916. Erros IR-001, IR-004 e IR-006 abaixo |
| `js/modules/ui/imposto-renda.mjs` | Incompatível | UI em HTML puro; o Quantum usa React e o próprio design system. Erro IR-005 abaixo |
| PDF de teste | Incorreto para repositório público | Valores reais (ver Impacto) |
| Teste unit "Imposto de Renda" | Aproveitável só como referência | Os exemplos oficiais da Receita já estão nos vetores do Quantum |

**Nada foi transportado ao Quantum.** Os problemas abaixo foram usados como lista de conferência do motor de lá.

## Problemas da auditoria independente (no código retirado)

| ID | Problema confirmado no código da v103 |
| --- | --- |
| IR-001 | O tributável era reconstruído como Base IRRF + previdência + pensão + dependentes. Falha se a fonte usou o desconto simplificado ou outra dedução. |
| IR-002 | A parcela isenta de 65 anos não distinguia rendimento elegível (proventos de reserva/reforma) do restante, e o valor anual incluía o 13º sem conferência da regra da declaração. |
| IR-003 | Despesa de instrução dividida em partes iguais entre as pessoas antes do limite individual. |
| IR-004 | Classificação por palavra-chave: "AUX.", "INDENIZ" e "ABONO FARDAMENTO" viravam isentos sem fundamento legal nem revisão. |
| IR-005 | Um mês guardado sobrescrevia o anterior da mesma competência (complementar e 13º em separado se perdiam). |
| IR-006 | Leitura do PDF sem limite de tamanho, sem limite de descompressão, sem tempo máximo e na thread principal. |
| IR-007 | A isenção por moléstia grave zerava toda a renda, inclusive a de quem está na ativa. |
| IR-008 | A chave `pmgoIR` não entrava no backup. **Corrigido na v104** (o backup a leva). |

## Correção (v104)

- Retirados botão, janela, módulos, estilos, teste e PDF; `sw.js` e `index.html` sem os módulos.
- `pmgoIR` preservada e incluída no backup.
- `CLAUDE.md` com a seção "Escopo do produto" e a checagem de repositório antes de qualquer tarefa.
- Teste "Escopo do app (AC4)" que falha se módulo, botão ou janela de IR/contracheque voltarem.
- Versão nova (v104) para o service worker trocar o cache instalado; aviso de novidades não reabre.

## Como reabrir o código da v103

Ele continua no histórico: `git show a1a0c18 -- js/modules/` mostra os quatro módulos. Não reutilizar sem tratar os itens IR-001 a IR-007.
