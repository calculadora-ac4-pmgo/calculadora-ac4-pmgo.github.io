# Design system — Calculadora AC4

Referência única de decisões visuais a partir da v65. Todo valor abaixo existe
como variável CSS em `css/src/00-base.css` (`:root` e `[data-theme="dark"]`).
Desde a v76 os estilos ficam em `css/src/` (um arquivo por área), montados em
`css/styles.css` por `node tools/montar-css.mjs`.
Componentes novos devem usar os tokens, nunca valores soltos.

## Princípios

1. **O número primeiro.** O usuário abre o app para saber quanto vai receber.
   O valor estimado tem o maior peso visual da tela (cartão "hero").
2. **Cores da PMGO, sem parecer app oficial.** Azul na frente, amarelo e verde
   de apoio (v140), sem acrescentar o logotipo ou o brasão da PMGO.
3. **Uma mão, um polegar.** Alvos de toque ≥ 44px, ações principais na
   barra inferior e no bottom sheet.
4. **Leve por padrão.** Sem bibliotecas de UI, sem CDN, sem
   `backdrop-filter` em superfícies grandes. Os orçamentos de Core Web Vitals
   em `tests/web-vitals-check.mjs` são parte do design.
5. **Acessível sempre.** Contraste AA, foco visível, `prefers-reduced-motion`
   e `forced-colors` respeitados.

## Cores

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--azul-900` | `#12498f` | — | Marca, topbar, cartão hero, valores em R$ no tema claro |
| `--amarelo-500` | `#ffd900` | — | Botão primário, dia marcado, valores em R$ no tema escuro |
| `--amarelo-linha` | `#9a8200` | `#ffd900` | Linha amarela; no claro o amarelo puro não aparece |
| `--sobre-amarelo` | `#0a0b0c` | — | Texto sobre amarelo |
| `--bg` | `#f4f6fa` | `#081426` | Fundo da página |
| `--surface` | `#ffffff` | `#0d1f38` | Cartões |
| `--surface-2` / `--surface-3` | `#f8fafc` / `#eef2f7` | `#122845` / `#183355` | Campos, chips, hover |
| `--border` / `--border-strong` | `#dde4ee` / `#c3cfdd` | `#22416a` / `#3b5f8f` | Bordas de cartão / de campo |
| `--text` / `--text-muted` / `--text-faint` | `#122033` / `#627286` / `#64707c` | `#e8eef7` / `#a5b4c7` / `#73859d` | Texto |
| `--green-600` / `--green-700` | `#00923f` / `#007a35` | — | Escala conferida, faixa do topo / verde em texto |
| `--valor-texto` | `--azul-900` | `--amarelo-500` | Valores em R$ |
| `--danger` / `--danger-forte` | `#da251d` / `#b91c1c` | `#f87171` | Já lançado, erro, excluir |

**Fonte:** [Manual de Identidade Visual da PMGO](https://goias.gov.br/policiamilitar/wp-content/uploads/sites/67/2021/07/Manual_de_Identidade_Visual_PM5.pdf) (PM/5, 2021). O verde de texto foi escurecido para dar 4,5:1. O amarelo vem da receita de impressão (C0 M15 Y100 K0); o RGB do manual (255/245/0) fica limão na tela. Ícone e imagem da escala (`salvarImagemResultado`) usam as mesmas cores.

**Situação da escala** (faixa lateral do card, borda do seletor e painel do mês):
Planejada `--amarelo-linha` · Realizada `--blue-600` · Conferida `--green-600` · Recebida `#7c3aed`.

## Tipografia

Inter variável, hospedada no próprio site (`assets/fonts`).

| Papel | Tamanho | Peso | Observação |
|---|---|---|---|
| Valor hero | 1.85–2rem | 800 | `letter-spacing: -0.025em`, `tabular-nums` |
| Resultado do lançamento | 2.3rem (desktop) / até 3.15rem (sheet) | 900 | |
| Título de seção | ~1.02rem | 750 | `letter-spacing: -0.01em` |
| Rótulo (eyebrow, chip, mês, unidade) | ≥ 0.75rem (`--fs-rotulo`, 12px) | 750–800 | Maiúsculas, `letter-spacing: 0.07em` |
| Leitura (dica, aviso, mensagem, info de card) | ≥ 0.875rem (`--fs-leitura`, 14px) | 400–700 | Texto em forma de frase |
| Corpo | 15px (14px < 560px) | 400–600 | |

**Piso de fonte (v77, R6):** nada na tela abaixo de 12px; texto de leitura nunca abaixo de 14px. Fora do `@media print`, o teste "Piso de fonte (R6)" bloqueia letra menor. Texto de leitura novo entra em `tests/fixtures/fontes-leitura.json`; use `var(--fs-rotulo)` / `var(--fs-leitura)` no CSS novo. Decisões regra a regra: `docs/inventario-fontes-v77.md`.

Todo número monetário ou de horas usa `font-variant-numeric: tabular-nums`.

## Forma, sombra e movimento

- Raios: `--radius-sm` 10px (campos, botões) · `--radius-md` 12px (cards de escala) · `--radius-lg` 16px (painéis) · `--radius-xl` 22px (bottom sheet).
- Sombras em camadas: `--shadow-sm` (contato), `--shadow-md` (cartões), `--shadow-lg` (diálogos e sheets).
- Movimento: `--ease-out` para entradas e hover, `--ease-spring` para sheets; durações `--dur-fast` (120ms) e `--dur` (200ms). Animar só `transform` e `opacity`.

## Layout

- **Mobile (≤ 760px):** coluna única; topbar rola com a página; barra fixa inferior com total, compartilhar e "Nova escala"; lançamento em bottom sheet.
- **Tablet (761–1099px):** coluna única com tabela.
- **Desktop (≥ 1100px):** grade de duas colunas — lançamento (esquerda) | planejamento + tabela de valores (direita); métricas, lista e aviso legal em largura total. A ordem do DOM não muda.

## Componentes

- **Cartão hero** (`.metric-card.highlight`): fundo `--hero-bg`, texto branco, rótulo amarelo.
- **Card de escala** (`.escala-card`): data (eyebrow azul; amarelo no escuro) → horário → duração · unidade; valor à direita; rodapé com seletor de situação + Editar + Mais.
- **Botão primário** (`.btn-primary`): amarelo liso com texto preto e borda `--amarelo-borda`.
- **Botões da topbar**: fundo branco 6%, borda branca 16%, ícone amarelo.
- **Calendário de lote** (`.lote-dialog`, v79/v81): grade seg–dom de botões `.lote-dia` (≥ 44 px a partir de 390 px, letra de leitura); marcado em amarelo como o botão primário (`aria-pressed`) com a hora de início embaixo (`.lote-dia-hora`, rótulo); selecionado com contorno; ocupado no horário da base com borda tracejada (tocável); com problema, borda `--danger`; dia de origem tracejado e fora da vigência riscado (`aria-disabled`). Painel `.lote-dia-painel` abaixo da grade com o dia tocado e "Alterar"; rodapé fixo com "Lançar N escalas".

## Checklist para mudanças visuais

1. Usar tokens existentes; criar token novo só se o valor se repetir.
2. Conferir claro **e** escuro, em 320px, 390px e 1280px.
3. Rodar `npm run verify` — os testes de toque, overflow e CLS precisam passar.
