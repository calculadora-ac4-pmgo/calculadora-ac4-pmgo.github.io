# Calendário de lote — causa raiz e refatoração (v119)

Relato de campo (17/12/2026, após a v118/PR #137): ao lançar a 1ª escala do mês
(sex 08/01/2027 18h → sáb 08h, 14h) o calendário abre sozinho; o policial toca no
sábado 09/01, mas não consegue mudar o início para 08h nem a duração para 24h
(escala seguinte: 09/01 08h → 10/01 08h, consecutiva, sem sobreposição).

## Como foi investigado

- Versão em produção auditada: `sw.js` publicado em `ac4-v118` (deploy 8e42813, 17/12 20:29Z).
- Reprodução em Chrome headless com emulação de toque, CPU 4× e **toque real por
  coordenadas** (`Input.dispatchTouchEvent`), sem `element.click()` e sem `scrollIntoView`.
  Depois de tocar no sábado, mediu-se para cada controle do editor a fração da área que
  recebe o toque (`elementFromPoint` em 15 pontos).
- Observação: `Input.synthesizeTapGesture` não gera `click` no Chrome headless; a
  sequência `touchStart`/`touchEnd` gera (é a usada nos testes).

## Evidência (v118, logo após tocar no sábado, sem rolar)

| Tela | Campo Início | Atalhos 07/08/18/19h | Duração 12/14/24h | Término |
|---|---|---|---|---|
| 320×568 | fora da tela | fora | fora | fora |
| 360×640 | 0% tocável (coberto pelo rodapé) | fora | fora | fora |
| 375×667 | 0% (coberto pelo rodapé) | fora | fora | fora |
| 390×844 | 100% | 100% | **67%** (rodapé por cima) | fora |
| 393×852 | 100% | 100% | 100% | fora |
| 412×915 | 100% | 100% | 100% | 33% |

Toque duplo no sábado (v118): o 2º toque **desmarcava** o dia (`marcados: []`, Lançar
desativado) e escondia o editor.

## Causa raiz

1. **Arquitetura do layout:** o editor do dia ficava *abaixo* do calendário, na mesma
   área que rola, e o rodapé `position: sticky` (contador, "Editar dia", "Lançar")
   ficava *por cima* do começo do editor. Em telas de 568–667 px de altura os controles
   estavam fora da tela ou cobertos; o toque na faixa visível ia para o rodapé. Ao rolar
   até o editor, o calendário (e o dia em edição) saía da tela.
2. **Toque no dia selecionado desmarcava:** tocar de novo (ou toque duplo por falta de
   retorno imediato) apagava o dia e a configuração.
3. **Foco automático no seletor nativo:** o atalho "Editar dia" focava `input type=time`,
   que no iPhone pode abrir o seletor e cobrir metade da tela (não verificado em aparelho).
4. **Por que os testes passavam:** usavam `click()` e `scrollIntoView`, que ignoram
   cobertura e rolagem. A regra de conflito (fim = início é permitido) estava correta.

## Arquitetura refatorada (v119)

- Janela em coluna: topo · **área que rola (só o calendário)** · **dock fixo** com o editor
  do dia + contador + Lançar. O dock é irmão da área rolável; nada fica por cima dele.
- Editor compacto: "Editando Sáb 09/01", início 07h/08h/18h/19h/**Outro**, duração
  12h/14h/24h/**Outra** (término personalizado), término calculado na hora, **Desmarcar**.
- Estado por dia (`Map` data → {hora, duração}); renderização sempre a partir do estado,
  então a escolha persiste; o valor fora dos atalhos aparece no próprio botão (ex.: 07h59).
- Tocar de novo no dia não desmarca; `touch-action: manipulation`; dias ≥ 44 px também
  em 320/360/375 px; foco do teclado preservado no dia após cada renderização.
- Sem mudança de regra, cálculo, conflito, vigência, limite de horas ou gravação.

## Homologação e limites

- `tests/mobile-check.mjs` → "Toque real 08–10/01/2027" em 320×568, 360×640, 375×667,
  390×844, 393×852, 412×915, 430×932 (CPU 4×) e 390×844 escuro; regra pura no
  `tests/run-tests.mjs` ("Lançamento em lote").
- Não testado em aparelho físico (iPhone/Safari, Android, Samsung Internet): o ambiente
  de engenharia não tem aparelho. Seletores nativos de hora e teclado real não foram
  exercitados; os atalhos dispensam o seletor no cenário relatado.

## Adendo v121 — versões misturadas no iPhone

Depois da v120, a captura do gestor (iPhone) mostrava a tela da v120 com o
`agenda-dias.mjs` da v118: o código antigo procurava elementos removidos, dava erro a cada
toque e o horário não mudava. Causa: módulos sem versão na URL + instalação do service
worker pelo endereço normal (`cache: 'reload'` não impediu a cópia antiga do iPhone/CDN).
Correção na v121: cada arquivo é baixado por `?sw=<versão>` e guardado no endereço normal,
tudo ou nada; teste simulado com cache HTTP/CDN velho. Isso também explica por que o
relato persistiu após a v118.
