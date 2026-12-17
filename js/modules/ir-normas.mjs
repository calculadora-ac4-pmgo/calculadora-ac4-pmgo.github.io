/* ==========================================================================
   Calculadora AC4 — normas do Imposto de Renda da Pessoa Física (v103)
   Fonte única das tabelas do IR, no mesmo padrão de portarias.mjs.

   Manutenção:
   - NUNCA editar uma entrada já publicada: cálculos daquele período dependem
     dela. Tabela nova vai no FIM da lista, e a anterior recebe `vigenciaFim`.
   - Valores em centavos. Alíquotas em fração (0,275 = 27,5%).
   - Cada entrada cita a lei que a fundamenta (campo `fundamento`).

   Bases legais:
   - Lei nº 9.250/1995, arts. 3º-A, 4º, 8º, 10, 11 e 11-A (tabelas, deduções,
     desconto simplificado e reduções).
   - Lei nº 15.270/2025 (DOU 27/11/2025): redução mensal desde jan/2026
     (inclusive 13º, art. 3º-A § 3º) e redução anual desde o exercício 2027
     (ano-calendário 2026); desconto simplificado anual de R$ 17.640,00.
   - Lei nº 15.191/2025 (MP 1.294/2025): tabela mensal desde maio/2025.
   ========================================================================== */

const congelar = (n) => Object.freeze({
  ...n,
  faixas: Object.freeze(n.faixas.map((f) => Object.freeze({ ...f }))),
  ...(n.reducao ? { reducao: Object.freeze({ ...n.reducao }) } : {}),
});

/* Tabela progressiva mensal vigente desde 05/2025 (inalterada pela Lei 15.270). */
const FAIXAS_MENSAIS_2025 = [
  { ate: 242880, aliquota: 0, deducao: 0 },
  { ate: 282665, aliquota: 0.075, deducao: 18216 },
  { ate: 375105, aliquota: 0.15, deducao: 39416 },
  { ate: 466468, aliquota: 0.225, deducao: 67549 },
  { ate: null, aliquota: 0.275, deducao: 90873 },
];

/** Tabelas mensais (IRRF do contracheque, inclusive o 13º). */
export const TABELAS_MENSAIS = Object.freeze([
  congelar({
    id: 'irpf-mensal-2025-05',
    fundamento: 'Lei nº 9.250/1995, art. 1º (redação da Lei nº 15.191/2025)',
    vigenciaInicio: '2025-05-01',
    vigenciaFim: '2025-12-31',
    faixas: FAIXAS_MENSAIS_2025,
    dependente: 18959,
    descontoSimplificado: 60720,
    parcelaIsenta65: 190398,
    reducao: null,
  }),
  congelar({
    id: 'irpf-mensal-2026-01',
    fundamento: 'Lei nº 9.250/1995, art. 3º-A (incluído pela Lei nº 15.270/2025)',
    vigenciaInicio: '2026-01-01',
    faixas: FAIXAS_MENSAIS_2025,
    dependente: 18959,
    descontoSimplificado: 60720,
    parcelaIsenta65: 190398,
    /* Até R$ 5.000: redução que zera o imposto (máx. R$ 312,89).
       De R$ 5.000,01 a R$ 7.350: R$ 978,62 − 0,133145 × rendimentos tributáveis.
       A base da redução é o rendimento tributável BRUTO do mês. */
    reducao: { isencaoAte: 500000, maximoIsencao: 31289, faixaAte: 735000, constante: 97862, fator: 0.133145 },
  }),
]);

/** Tabelas anuais (declaração de ajuste), por ano-calendário. */
export const TABELAS_ANUAIS = Object.freeze([
  congelar({
    id: 'irpf-anual-2026',
    anoCalendario: 2026,
    exercicio: 2027,
    fundamento: 'Lei nº 9.250/1995, arts. 8º, 10, 11 e 11-A (Lei nº 15.270/2025)',
    /* Tabela anual = mensal × 12 (todos os meses de 2026 na mesma tabela). */
    faixas: [
      { ate: 2914560, aliquota: 0, deducao: 0 },
      { ate: 3391980, aliquota: 0.075, deducao: 218592 },
      { ate: 4501260, aliquota: 0.15, deducao: 472992 },
      { ate: 5597616, aliquota: 0.225, deducao: 810588 },
      { ate: null, aliquota: 0.275, deducao: 1090476 },
    ],
    dependente: 227508,
    limiteInstrucao: 356150,
    descontoSimplificadoPercentual: 0.2,
    descontoSimplificadoLimite: 1764000,
    /* Parcela isenta de aposentadoria/reserva aos 65 anos: 12 meses + 13º. */
    parcelaIsenta65: 2475174,
    limitePrevidenciaComplementar: 0.12,
    reducao: { isencaoAte: 6000000, maximoIsencao: 269415, faixaAte: 8820000, constante: 842973, fator: 0.095575 },
  }),
]);

const dataISO = (valor) => {
  const d = String(valor || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
};

/**
 * Tabela mensal vigente na data (mês de pagamento).
 * @param {string} valor Data ISO (`YYYY-MM-DD`) ou mês (`YYYY-MM`).
 * @returns {Object|null}
 */
export function tabelaMensalParaData(valor) {
  const bruto = String(valor || '');
  const d = dataISO(/^\d{4}-\d{2}$/.test(bruto) ? `${bruto}-01` : bruto);
  if (!d) return null;
  return [...TABELAS_MENSAIS].reverse().find((t) =>
    d >= t.vigenciaInicio && (!t.vigenciaFim || d <= t.vigenciaFim)) || null;
}

/**
 * Tabela anual do ano-calendário.
 * @param {number} ano Ano-calendário (ex.: 2026 → declaração de 2027).
 * @returns {Object|null}
 */
export function tabelaAnualParaAno(ano) {
  return TABELAS_ANUAIS.find((t) => t.anoCalendario === Number(ano)) || null;
}
