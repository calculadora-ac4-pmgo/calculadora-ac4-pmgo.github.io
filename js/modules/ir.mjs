/* ==========================================================================
   Calculadora AC4 — motor do Imposto de Renda da Pessoa Física (v103)
   IRRF mensal do contracheque, IR exclusivo do 13º e ajuste anual (IRPF),
   com memória de cálculo linha a linha. Funções puras, sem DOM e sem rede:
   as regras vêm de ir-normas.mjs, transcritas da Lei nº 9.250/1995 com a
   redação da Lei nº 15.270/2025. Valores sempre em centavos (inteiros).

   Simulação para conferência: não substitui o programa oficial da Receita
   Federal nem orientação de contador.
   ========================================================================== */
import { tabelaMensalParaData, tabelaAnualParaAno } from './ir-normas.mjs';

const inteiro = (v) => Math.max(0, Math.round(Number(v) || 0));

/**
 * Imposto pela tabela progressiva (centavos).
 * @param {number} base Base de cálculo em centavos.
 * @param {Array<{ate:number|null, aliquota:number, deducao:number}>} faixas
 * @returns {{imposto:number, faixa:Object}}
 */
export function impostoPelaTabela(base, faixas) {
  const b = Math.max(0, Math.round(base));
  const faixa = faixas.find((f) => f.ate === null || b <= f.ate);
  const imposto = Math.max(0, Math.round(b * faixa.aliquota) - faixa.deducao);
  return { imposto, faixa };
}

/**
 * Redução da Lei nº 15.270/2025 (mensal ou anual), limitada ao imposto.
 * @param {number} rendimentos Rendimentos tributáveis (centavos) que definem a faixa.
 * @param {number} imposto Imposto pela tabela (centavos).
 * @param {Object|null} regra Campo `reducao` da tabela.
 * @returns {number} Redução em centavos.
 */
export function reducaoLei15270(rendimentos, imposto, regra) {
  if (!regra || imposto <= 0) return 0;
  if (rendimentos <= regra.isencaoAte) return Math.min(imposto, regra.maximoIsencao);
  if (rendimentos <= regra.faixaAte) {
    const r = regra.constante - Math.round(regra.fator * rendimentos);
    return Math.min(imposto, Math.max(0, r));
  }
  return 0;
}

const aliquotaTexto = (a) => `${String(+(a * 100).toFixed(2)).replace('.', ',')}%`;

/**
 * IR na fonte de um pagamento mensal (ou do 13º, que segue a mesma conta,
 * em separado). Escolhe o mais favorável entre deduções legais e o desconto
 * simplificado mensal.
 * @param {Object} p
 * @param {string} p.mes Mês do pagamento (`YYYY-MM`).
 * @param {number} p.rendimentosTributaveis Centavos.
 * @param {number} [p.previdenciaOficial] Contribuição previdenciária oficial (militar: pensão e inatividade).
 * @param {number} [p.previdenciaComplementar] Previdência complementar (Funpresp/PGBL na folha).
 * @param {number} [p.pensaoAlimenticia] Pensão alimentícia judicial.
 * @param {number} [p.dependentes] Quantidade de dependentes.
 * @param {boolean} [p.maior65] Proventos de reserva/reforma/aposentadoria de quem tem 65 anos ou mais.
 * @param {boolean} [p.isento] Isenção por moléstia grave (proventos de reserva/reforma).
 * @returns {Object|null} `null` se não houver tabela para o mês.
 */
export function calcularIRFonte(p) {
  const t = tabelaMensalParaData(p.mes);
  if (!t) return null;
  const rend = inteiro(p.rendimentosTributaveis);
  const memoria = [];
  if (p.isento) {
    memoria.push({ rotulo: 'Rendimentos isentos (moléstia grave — Lei nº 7.713/1988, art. 6º, XIV)', valor: rend, tipo: '=' });
    return { tabela: t, rendimentos: rend, base: 0, impostoTabela: 0, reducao: 0, imposto: 0, opcao: 'isento', memoria };
  }
  const parcela65 = p.maior65 ? Math.min(rend, t.parcelaIsenta65) : 0;
  const tributavel = rend - parcela65;
  const dep = Math.max(0, Math.floor(Number(p.dependentes) || 0));
  const valorDependentes = dep * t.dependente;
  const legais = inteiro(p.previdenciaOficial) + inteiro(p.previdenciaComplementar) + inteiro(p.pensaoAlimenticia) + valorDependentes;
  const simplificado = legais < t.descontoSimplificado;
  const deducao = simplificado ? t.descontoSimplificado : legais;
  const base = Math.max(0, tributavel - deducao);
  const { imposto: impostoTabela, faixa } = impostoPelaTabela(base, t.faixas);
  const reducao = reducaoLei15270(tributavel, impostoTabela, t.reducao);
  const imposto = impostoTabela - reducao;

  memoria.push({ rotulo: 'Rendimentos tributáveis', valor: rend, tipo: '+' });
  if (parcela65) memoria.push({ rotulo: 'Parcela isenta (65 anos ou mais)', valor: parcela65, tipo: '-' });
  if (simplificado) {
    memoria.push({ rotulo: 'Desconto simplificado mensal (mais vantajoso)', valor: deducao, tipo: '-' });
  } else {
    if (inteiro(p.previdenciaOficial)) memoria.push({ rotulo: 'Previdência oficial', valor: inteiro(p.previdenciaOficial), tipo: '-' });
    if (inteiro(p.previdenciaComplementar)) memoria.push({ rotulo: 'Previdência complementar', valor: inteiro(p.previdenciaComplementar), tipo: '-' });
    if (inteiro(p.pensaoAlimenticia)) memoria.push({ rotulo: 'Pensão alimentícia judicial', valor: inteiro(p.pensaoAlimenticia), tipo: '-' });
    if (dep) memoria.push({ rotulo: `Dependentes (${dep} × R$ ${(t.dependente / 100).toFixed(2).replace('.', ',')})`, valor: valorDependentes, tipo: '-' });
  }
  memoria.push({ rotulo: 'Base de cálculo', valor: base, tipo: '=' });
  memoria.push({ rotulo: `Imposto pela tabela (${aliquotaTexto(faixa.aliquota)} − parcela a deduzir)`, valor: impostoTabela, tipo: '=' });
  if (reducao) memoria.push({ rotulo: 'Redução da Lei nº 15.270/2025', valor: reducao, tipo: '-' });
  memoria.push({ rotulo: 'Imposto devido', valor: imposto, tipo: '=' });
  return {
    tabela: t, rendimentos: rend, parcela65, deducao, opcao: simplificado ? 'simplificado' : 'legais',
    base, aliquota: faixa.aliquota, impostoTabela, reducao, imposto, memoria,
  };
}

/** IR exclusivo do 13º: mesma conta, separada dos demais rendimentos (art. 3º-A § 3º). */
export function calcularIR13(p) {
  return calcularIRFonte({
    mes: p.mes,
    rendimentosTributaveis: p.valor13,
    previdenciaOficial: p.previdencia13,
    previdenciaComplementar: p.previdenciaComplementar13,
    pensaoAlimenticia: p.pensao13,
    dependentes: p.dependentes,
    maior65: p.maior65,
    isento: p.isento,
  });
}

/**
 * Declaração de ajuste anual: compara completa × simplificada e aponta
 * restituição ou imposto a pagar. O 13º (tributação exclusiva) fica fora.
 * @param {Object} p
 * @param {number} p.ano Ano-calendário.
 * @param {number} p.rendimentosTributaveis Soma anual, sem o 13º.
 * @param {number} [p.previdenciaOficial]
 * @param {number} [p.previdenciaComplementar] Limitada a 12% dos rendimentos tributáveis.
 * @param {number} [p.dependentes]
 * @param {number} [p.despesasMedicas] Sem limite (inclui plano de saúde como IPASGO).
 * @param {number[]} [p.instrucao] Despesas com instrução por pessoa (cada uma limitada).
 * @param {number} [p.pensaoAlimenticia]
 * @param {number} [p.impostoRetido] IRRF retido no ano, sem o do 13º.
 * @param {boolean} [p.maior65]
 * @param {boolean} [p.isento]
 * @returns {Object|null}
 */
export function calcularAjusteAnual(p) {
  const t = tabelaAnualParaAno(p.ano);
  if (!t) return null;
  const rend = inteiro(p.rendimentosTributaveis);
  const retido = inteiro(p.impostoRetido);
  if (p.isento) {
    return { tabela: t, isento: true, rendimentos: rend, retido, devido: 0, saldo: -retido, resultado: retido ? 'restituir' : 'zero', melhor: 'isento', completa: null, simplificada: null };
  }
  const parcela65 = p.maior65 ? Math.min(rend, t.parcelaIsenta65) : 0;
  const tributavel = rend - parcela65;
  const dep = Math.max(0, Math.floor(Number(p.dependentes) || 0));
  const instrucao = (p.instrucao || []).map((v) => Math.min(inteiro(v), t.limiteInstrucao));
  const prevCompl = Math.min(inteiro(p.previdenciaComplementar), Math.round(tributavel * t.limitePrevidenciaComplementar));
  const deducoes = [
    ['Previdência oficial', inteiro(p.previdenciaOficial)],
    ['Previdência complementar (até 12%)', prevCompl],
    [`Dependentes (${dep})`, dep * t.dependente],
    ['Despesas médicas', inteiro(p.despesasMedicas)],
    ['Instrução (limite por pessoa)', instrucao.reduce((s, v) => s + v, 0)],
    ['Pensão alimentícia judicial', inteiro(p.pensaoAlimenticia)],
  ].filter(([, v]) => v > 0);
  const totalDeducoes = deducoes.reduce((s, [, v]) => s + v, 0);
  const descSimpl = Math.min(Math.round(tributavel * t.descontoSimplificadoPercentual), t.descontoSimplificadoLimite);

  const modelo = (nome, deducao, linhas) => {
    const base = Math.max(0, tributavel - deducao);
    const { imposto: impostoTabela, faixa } = impostoPelaTabela(base, t.faixas);
    const reducao = reducaoLei15270(tributavel, impostoTabela, t.reducao);
    const devido = impostoTabela - reducao;
    const memoria = [
      { rotulo: 'Rendimentos tributáveis (sem o 13º)', valor: rend, tipo: '+' },
      ...(parcela65 ? [{ rotulo: 'Parcela isenta (65 anos ou mais)', valor: parcela65, tipo: '-' }] : []),
      ...linhas.map(([rotulo, valor]) => ({ rotulo, valor, tipo: '-' })),
      { rotulo: 'Base de cálculo', valor: base, tipo: '=' },
      { rotulo: `Imposto pela tabela anual (${aliquotaTexto(faixa.aliquota)})`, valor: impostoTabela, tipo: '=' },
      ...(reducao ? [{ rotulo: 'Redução anual da Lei nº 15.270/2025', valor: reducao, tipo: '-' }] : []),
      { rotulo: 'Imposto devido', valor: devido, tipo: '=' },
      { rotulo: 'Imposto retido na fonte', valor: retido, tipo: '-' },
      { rotulo: devido - retido < 0 ? 'Imposto a restituir' : 'Imposto a pagar', valor: Math.abs(devido - retido), tipo: '=' },
    ];
    return { modelo: nome, deducao, base, aliquota: faixa.aliquota, impostoTabela, reducao, devido, saldo: devido - retido, memoria };
  };

  const completa = modelo('completa', totalDeducoes, deducoes);
  const simplificada = modelo('simplificada', descSimpl, [['Desconto simplificado (20%, limitado)', descSimpl]]);
  const melhor = simplificada.devido < completa.devido ? simplificada : completa;
  return {
    tabela: t, isento: false, rendimentos: rend, retido, completa, simplificada,
    melhor: melhor.modelo, devido: melhor.devido, saldo: melhor.saldo,
    resultado: melhor.saldo < 0 ? 'restituir' : melhor.saldo > 0 ? 'pagar' : 'zero',
  };
}
