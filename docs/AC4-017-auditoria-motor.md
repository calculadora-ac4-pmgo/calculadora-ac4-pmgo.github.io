# AC4-017 | Auditoria do motor de cálculo

18/12/2026 · v125 · base `7e34767` · Node 24.24.0 · dados sintéticos

## Parecer

As quatro tarifas conferem com a publicação consultada. A prioridade é corrigir a contagem do limite e tornar o cálculo independente do fuso do aparelho. Esta revisão documental preserva o histórico e o código publicado.

## Fontes e alcance

- [DOE GO nº 24.801, pp. 58–59, Portaria SSP nº 621/2026, arts. 1º e 4º](https://diariooficial.abc.go.gov.br/portal/edicoes/download/7230#page=58). Efeitos em 01/07/2026. Segunda a quinta, R$ 30 por hora diurna e R$ 33 por hora noturna. Sexta a domingo, R$ 40 e R$ 45 respectivamente.
- [Portaria SSP nº 232/2019 consolidada, arts. 2º e 4º a 6º](https://legisla.casacivil.go.gov.br/api/v1/pesquisa/atos_infralegais/9045/pdf#page=6). O teto individual mensal é de 192 horas de trabalho. A conferência oficial ocorre no RAI/Escala.
- A norma descreve o dia de 05h01 a 21h59 e a noite de 22h a 05h do dia seguinte. O motor começa o diurno às 05h00 e atribui a madrugada até 04h59 ao dia anterior. A interpretação do minuto de fronteira e o arredondamento por faixa constam da [referência interna](portaria-ssp-621-2026.md). Os dispositivos consultados não detalham a regra de frações ou a repartição entre competências. Não houve acesso ao RAI nem auditoria de cada convênio.

## Achados por ordem de correção

1. **Alerta mensal omitido.** Em `limite-horas.mjs`, a soma usa horas pagas. De 1 a 16 de janeiro de 2027, 06h00–18h01 por dia, são 11.536 minutos de serviço, 16 acima do teto. O alerta de inclusão da última escala fica inativo. Separar minutos de serviço e horas remuneradas. Testar 11.519, 11.520 e 11.521 minutos, edição e lote. Exibir total previsto separadamente de realizado. Preservar aviso sem bloqueio e o cálculo financeiro. Uma escala de 31/01 às 22h a 01/02 às 06h hoje conta oito horas em janeiro. Confirmar a competência com o gestor antes de ratear.
2. **Fuso do aparelho altera pagamento.** Em `formato.mjs` e `calculo.mjs`, datas locais e diferenças de timestamps incorporam o horário de verão do aparelho. Em 14/03/2027, 00h–08h, São Paulo dá 480 min e R$ 345, Nova York dá 420 min e R$ 300. Usar calendário civil de Goiás em duração, classificação, validação e conflitos. Exigir igualdade em ambos os fusos e testar também o retorno do horário de verão.
3. **Histórico sem cobertura.** O formulário impede novas escalas anteriores a julho de 2026. Já `desserializarEscalas` aceita 30/06/2026, 08h–09h, sem tabela. O motor e a ponte em `app.js` aplicam R$ 30 da tabela posterior. Sinalizar registro sem norma, preservar os dados e impedir estimativa silenciosa com tarifa futura. Manter a leitura de tabelas históricas válidas. Em datas cobertas, `aplicarNorma` substitui tabelas divergentes na leitura. Avaliar registros recebidos antes de qualquer migração.
4. **Arredondamento a validar.** Sexta, 21h30–22h30, tem 30 minutos em cada faixa. A regra do gestor paga duas horas, R$ 85, para 60 minutos de serviço. Confirmar com exemplo anonimizado do RAI antes de propor mudança financeira. Em faixa única, 29, 30 e 31 minutos diurnos de segunda retornam R$ 0, R$ 30 e R$ 30.
5. **Origens.** As 14 opções do formulário têm o mesmo valor por PM nos dois cenários abaixo. O limite considera lançamentos individuais, sem distinguir origem ou identificar pessoas. Dois ou mais PMs ficam fora da soma individual. Confirmar regras específicas por instrumento antes de criar exceções.

## Conferência por PM

| Início e fim em 2027 | Composição | Resultado |
|---|---|---:|
| 08/01 18h → 09/01 08h | 7 × 40 + 7 × 45 | R$ 595 |
| 09/01 08h → 10/01 08h | 17 × 40 + 7 × 45 | R$ 995 |
| 07/01 22h → 08/01 05h | 7 × 33 | R$ 231 |
| 10/01 22h → 11/01 05h | 7 × 45 | R$ 315 |

## Reprodução da v125

Na raiz do checkout, salvar o bloco como `exemplo.mjs` e executar `TZ=America/Sao_Paulo node exemplo.mjs` e `TZ=America/New_York node exemplo.mjs`. As asserções caracterizam a versão auditada, inclusive seus defeitos. Para testes de regressão futuros, substituir as expectativas dos defeitos pelo comportamento corrigido.

```js
import assert from 'node:assert/strict';
import { calcularEscala as calc, tabelaParaData } from './js/modules/calculo.mjs';
import { horasDoMes, situacaoLimite, efeitoNoLimite } from './js/modules/limite-horas.mjs';
import { desserializarEscalas } from './js/modules/persistencia.mjs';
import { validarIntervaloEscala } from './js/modules/formato.mjs';
const e = (inicio, fim) => ({ inicio, fim, qtdPm: 1 });
const sexta = e('2027-01-08T18:00', '2027-01-09T08:00');
const sabado = e('2027-01-09T08:00', '2027-01-10T08:00');
const anterior = e('2026-06-30T08:00', '2026-06-30T09:00');
const origens = ["AC4","AGETOP","DETRAN","PREFEITURAS","GOINFRA","FREAP","CONVENIO_ENEM","CONVENIO_TRE","CONVENIO_UEG","CONVENIO_SEDUC","CONVENIO_SAMU","CONVENIO_AGR","FAZENDARIO_SEC_ECON","GEAI"];
assert.equal(tabelaParaData(anterior.inicio), null);
assert.deepEqual(tabelaParaData('2026-07-01').valores, {AD:3000,AN:3300,VD:4000,VN:4500});
const [legado] = desserializarEscalas(JSON.stringify([anterior])).escalas;
assert.equal(calc(legado).valorCentavos, 3000);
for (const origem of origens) {
  assert.equal(calc({...sexta, origem}).valorCentavos, 59500);
  assert.equal(calc({...sabado, origem}).valorCentavos, 99500);
}
assert.equal(calc(e('2027-01-07T22:00','2027-01-08T05:00')).valorCentavos,23100);
assert.equal(calc(e('2027-01-10T22:00','2027-01-11T05:00')).valorCentavos,31500);
for (const [min,valor] of [[29,0],[30,3000],[31,3000]]) {
  assert.equal(calc(e('2027-01-04T08:00','2027-01-04T08:'+min)).valorCentavos, valor);
}
assert.equal(calc(e('2027-01-08T21:30','2027-01-08T22:30')).valorCentavos,8500);
const mes = lista => horasDoMes(lista,'2027-01',calc);
const jornadas = Array.from({length:16},(_,i)=>{
  const dia='2027-01-'+String(i+1).padStart(2,'0');
  return e(dia+'T06:00',dia+'T18:01');
});
assert.equal(jornadas.reduce((s,j)=>s+calc(j).mins,0),11536);
assert.equal(mes(jornadas),192);
assert.equal(situacaoLimite(mes(jornadas)).excedeu,false);
assert.equal(efeitoNoLimite(jornadas.slice(0,15),jornadas[15],calc).avisar,false);
assert.equal(situacaoLimite(193).excedeu,true);
assert.equal(mes([{...sexta,qtdPm:2}]),0);
assert.equal(mes([e('2027-01-31T22:00','2027-02-01T06:00')]),8);
assert.equal(validarIntervaloEscala('2027-01-01T08:00','2027-01-09T08:01').ok,false);
const testeFuso = calc(e('2027-03-14T00:00','2027-03-14T08:00'));
console.log(process.env.TZ, testeFuso.mins, testeFuso.valorCentavos);
```
