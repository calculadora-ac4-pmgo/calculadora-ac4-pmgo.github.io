/* ==========================================================================
   Calculadora AC4 — leitura do contracheque em PDF (RHNet / Governo de Goiás)
   (v103). Lê o PDF no próprio aparelho, sem biblioteca e sem rede: descomprime
   os conteúdos (DecompressionStream nativo), extrai os textos com a posição de
   cada um e monta as rubricas, os totais e a base do IRRF.

   LGPD: nome, CPF, PIS/PASEP, identidade e vínculo NUNCA são lidos para o
   resultado; só valores, referência e situação funcional. Nada sai do aparelho.
   ========================================================================== */
import { calcularIRFonte, calcularIR13 } from './ir.mjs';
import { tabelaMensalParaData } from './ir-normas.mjs';

/* ---------- 1. PDF → itens de texto { pagina, x, y, texto } ---------- */

const WIN_ANSI_80_9F = {
  0x80: '€', 0x82: '‚', 0x84: '„', 0x85: '…', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—',
};
const decodificarWinAnsi = (bytes) => bytes.map((b) => WIN_ANSI_80_9F[b] || String.fromCharCode(b)).join('');

const latin1 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return s;
};

async function inflar(u8) {
  const fluxo = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

/** Analisador léxico mínimo do fluxo de conteúdo de uma página. */
function tokens(conteudo) {
  const out = [];
  const n = conteudo.length;
  let i = 0;
  const branco = (c) => c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f' || c === '\0';
  const delim = (c) => branco(c) || '()<>[]{}/%'.includes(c);
  while (i < n) {
    const c = conteudo[i];
    if (branco(c)) { i++; continue; }
    if (c === '%') { while (i < n && conteudo[i] !== '\n' && conteudo[i] !== '\r') i++; continue; }
    if (c === '(') {
      const bytes = [];
      let nivel = 1;
      i++;
      while (i < n && nivel > 0) {
        const ch = conteudo[i];
        if (ch === '\\') {
          const prox = conteudo[i + 1];
          const esc = { n: 10, r: 13, t: 9, b: 8, f: 12, '(': 40, ')': 41, '\\': 92 }[prox];
          if (esc !== undefined) { bytes.push(esc); i += 2; continue; }
          if (/[0-7]/.test(prox)) {
            let oct = '';
            i++;
            while (oct.length < 3 && /[0-7]/.test(conteudo[i])) oct += conteudo[i++];
            bytes.push(parseInt(oct, 8) & 0xff);
            continue;
          }
          i += 2;
          continue;
        }
        if (ch === '(') nivel++;
        if (ch === ')' && --nivel === 0) { i++; break; }
        bytes.push(ch.charCodeAt(0) & 0xff);
        i++;
      }
      out.push({ t: 's', v: decodificarWinAnsi(bytes) });
      continue;
    }
    if (c === '<' && conteudo[i + 1] !== '<') {
      const fim = conteudo.indexOf('>', i);
      const hex = conteudo.slice(i + 1, fim).replace(/\s/g, '');
      const bytes = [];
      for (let k = 0; k < hex.length; k += 2) bytes.push(parseInt(hex.slice(k, k + 2).padEnd(2, '0'), 16));
      out.push({ t: 's', v: decodificarWinAnsi(bytes) });
      i = fim + 1;
      continue;
    }
    if (c === '[' || c === ']') { out.push({ t: c }); i++; continue; }
    if (c === '<' || c === '>') { i += 2; continue; }
    let j = i + 1;
    while (j < n && !delim(conteudo[j])) j++;
    const palavra = conteudo.slice(i, j === i ? i + 1 : j);
    i = j === i ? i + 1 : j;
    if (palavra[0] === '/') out.push({ t: 'n', v: palavra });
    else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(palavra)) out.push({ t: '#', v: Number(palavra) });
    else out.push({ t: 'op', v: palavra });
  }
  return out;
}

/** Itens de texto de um fluxo de conteúdo. */
function textosDoConteudo(conteudo, pagina) {
  const itens = [];
  let pilha = [];
  let arr = null;
  let x = 0; let y = 0; let lx = 0; let ly = 0; let lead = 0;
  for (const tk of tokens(conteudo)) {
    if (tk.t === '[') { arr = []; continue; }
    if (tk.t === ']') { pilha.push({ t: 'a', v: arr || [] }); arr = null; continue; }
    if (arr) { arr.push(tk); continue; }
    if (tk.t !== 'op') { pilha.push(tk); continue; }
    const num = (k) => Number(pilha[pilha.length - k]?.v) || 0;
    switch (tk.v) {
      case 'BT': x = y = lx = ly = 0; break;
      case 'Tm': lx = x = num(2); ly = y = num(1); break;
      case 'Td': lx += num(2); ly += num(1); x = lx; y = ly; break;
      case 'TD': lead = -num(1); lx += num(2); ly += num(1); x = lx; y = ly; break;
      case 'TL': lead = num(1); break;
      case 'T*': ly -= lead; x = lx; y = ly; break;
      case 'Tj': case "'": case '"': {
        if (tk.v !== 'Tj') { ly -= lead; x = lx; y = ly; }
        const s = pilha[pilha.length - 1];
        if (s?.t === 's') itens.push({ pagina, x, y, texto: s.v });
        break;
      }
      case 'TJ': {
        const a = pilha[pilha.length - 1];
        if (a?.t === 'a') itens.push({ pagina, x, y, texto: a.v.filter((e) => e.t === 's').map((e) => e.v).join('') });
        break;
      }
      default: break;
    }
    pilha = [];
  }
  return itens;
}

/**
 * Extrai os textos de um PDF, com página e posição.
 * @param {ArrayBuffer|Uint8Array} dados Bytes do arquivo.
 * @returns {Promise<Array<{pagina:number, x:number, y:number, texto:string}>>}
 */
export async function extrairTextosPdf(dados) {
  const u8 = dados instanceof Uint8Array ? dados : new Uint8Array(dados);
  const bruto = latin1(u8);
  if (!bruto.startsWith('%PDF-')) throw new Error('O arquivo não é um PDF.');
  if (/\/Encrypt\b/.test(bruto)) throw new Error('PDF protegido por senha não pode ser lido.');
  const itens = [];
  let pagina = 0;
  const re = /<<((?:(?!>>\s*stream)[\s\S])*?)>>\s*stream\r?\n/g;
  let m;
  while ((m = re.exec(bruto))) {
    const dic = m[1];
    const ini = re.lastIndex;
    const lenDireto = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dic);
    let fim = lenDireto ? ini + Number(lenDireto[1]) : bruto.indexOf('endstream', ini);
    if (fim > bruto.length || !/^\s*endstream/.test(bruto.slice(fim, fim + 20))) fim = bruto.indexOf('endstream', ini);
    re.lastIndex = fim;
    if (/\/Subtype\s*\/Image|\/Type\s*\/XRef|\/Type\s*\/ObjStm/.test(dic)) continue;
    let corpo = u8.subarray(ini, fim);
    if (/\/FlateDecode/.test(dic)) {
      try { corpo = await inflar(corpo); } catch { continue; }
    } else if (/\/Filter/.test(dic)) continue;
    const texto = latin1(corpo);
    if (!/(Tj|TJ)\s/.test(texto) || !/\bBT\b/.test(texto)) continue;
    pagina++;
    itens.push(...textosDoConteudo(texto, pagina));
  }
  return itens.map((it) => ({ ...it, texto: it.texto.replace(/\s+/g, ' ').trim() })).filter((it) => it.texto);
}

/* ---------- 2. itens → contracheque ---------- */

/** "1.234,56" → 123456 centavos; `null` se não for valor. */
export const centavosBR = (s) => {
  const m = /^-?[\d.]*\d,\d{2}$/.exec(String(s || '').trim());
  return m ? Math.round(Number(m[0].replace(/\./g, '').replace(',', '.')) * 100) : null;
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** "Dezembro/2026" → "2026-12". */
export function mesDaReferencia(ref) {
  const m = /^([A-Za-zçÇ]+)\s*\/\s*(\d{4})$/.exec(String(ref || '').trim());
  if (!m) return null;
  const i = MESES.findIndex((n) => semAcento(n) === semAcento(m[1]));
  return i < 0 ? null : `${m[2]}-${String(i + 1).padStart(2, '0')}`;
}

/* Rótulos lidos. Dados pessoais (nome, CPF, PIS, identidade, vínculo) ficam de fora de propósito. */
const ROTULOS = {
  referencia: 'Referência', cargo: 'Cargo', regime: 'Regime Jurídico', situacao: 'Sit. Func.',
  rendimentos: 'Rendimentos', descontos: 'Descontos', liquido: 'Líquido',
  baseIrrf: 'Base IRRF', dependentesIrrf: 'Dependentes IRRF', orgao: 'Nome Órgão',
};

/** Classe de cada rubrica para o IR (pelo texto da descrição). */
export function classificarRubrica(descricao, tipo) {
  const d = semAcento(descricao);
  const do13 = /\b13\b|13 ?SAL|DECIMO TERCEIRO|GRATIFICACAO NATALINA/.test(d);
  if (tipo === 'desconto') {
    if (/^IRRF|IMPOSTO DE RENDA/.test(d)) return do13 ? 'irrf13' : 'irrf';
    if (/ADIANTAMENTO/.test(d) && do13) return 'adiantamento13';
    if (/PENSAO E INATIVIDADE|PREVIDENCI|GOIASPREV|RPPS|INSS/.test(d)) return do13 ? 'previdencia13' : 'previdencia';
    if (/PENSAO ALIMENT/.test(d)) return do13 ? 'pensao13' : 'pensao';
    if (/IPASGO|PLANO DE SAUDE|ASSIST.*SAUDE|UNIMED/.test(d)) return 'saude';
    if (/EMPRESTIMO|CONSIGN|CARTAO/.test(d)) return 'consignado';
    return 'outro';
  }
  if (do13 && !/ADIANTAMENTO/.test(d)) return 'decimo';
  if (/ADIANTAMENTO/.test(d) && do13) return 'adiantamento13';
  if (/INDENIZ|AUX\.|AUXILIO|ABONO FARDAMENTO|DIARIA|AJUDA DE CUSTO|SERV\. EXTRAORDINARIO - AC4/.test(d)) return 'indenizatoria';
  return 'remuneracao';
}

/**
 * Monta o contracheque a partir dos itens de texto do PDF do RHNet.
 * @param {Array<{pagina:number, x:number, y:number, texto:string}>} itens
 * @returns {Object} `{ referencia, mes, campos, rubricas, proventos, descontos, avisos }`
 */
export function interpretarContracheque(itens) {
  const avisos = [];
  const ordenados = [...itens].sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x);
  const campos = {};
  Object.entries(ROTULOS).forEach(([chave, rotulo]) => {
    const r = ordenados.find((it) => it.texto === rotulo);
    if (!r) return;
    const v = ordenados.find((it) => it.pagina === r.pagina && Math.abs(it.x - r.x) < 1 && r.y - it.y > 6 && r.y - it.y < 16);
    if (v) campos[chave] = v.texto;
  });

  /* Linhas de rubrica: "NNNNNN DESCRIÇÃO" na coluna da esquerda. */
  const linhas = [];
  ordenados.forEach((it) => {
    if (it.x > 120) return;
    const m = /^(\d{6})\s+(.+)$/.exec(it.texto);
    if (m) { linhas.push({ pagina: it.pagina, y: it.y, yFim: it.y, codigo: m[1], descricao: m[2], qtde: null, valor: null }); return; }
    const ant = linhas[linhas.length - 1];
    if (ant && ant.pagina === it.pagina && ant.yFim - it.y > 0 && ant.yFim - it.y <= 13 && !Object.values(ROTULOS).includes(it.texto)) {
      ant.descricao += ` ${it.texto}`;
      ant.yFim = it.y;
    }
  });
  ordenados.forEach((it) => {
    const valor = it.x >= 600 ? centavosBR(it.texto) : null;
    const qtde = it.x >= 330 && it.x < 600 && /^(\d+(\.\d+)?|\d+ de \d+)$/.test(it.texto) ? it.texto : null;
    if (valor === null && qtde === null) return;
    const alvo = linhas.filter((l) => l.pagina === it.pagina && it.y <= l.y + 0.5 && it.y >= l.yFim - 0.5)
      .sort((a, b) => (a.y - it.y) - (b.y - it.y))[0];
    if (!alvo) return;
    if (valor !== null && alvo.valor === null) alvo.valor = valor;
    if (qtde !== null && alvo.qtde === null) alvo.qtde = qtde;
  });
  const rubricas = linhas.filter((l) => l.valor !== null).map(({ codigo, descricao, qtde, valor }) => ({ codigo, descricao, qtde, valor }));
  if (rubricas.length < linhas.length) avisos.push('Alguma rubrica ficou sem valor e foi ignorada.');

  /* Proventos vêm primeiro: o prefixo cuja soma bate com "Rendimentos". */
  const totalRend = centavosBR(campos.rendimentos);
  const totalDesc = centavosBR(campos.descontos);
  let corte = -1;
  let soma = 0;
  for (let k = 0; k < rubricas.length; k++) {
    soma += rubricas[k].valor;
    if (soma === totalRend) { corte = k + 1; break; }
  }
  if (corte < 0) avisos.push('Não foi possível separar proventos e descontos pelos totais do contracheque.');
  const proventos = (corte < 0 ? [] : rubricas.slice(0, corte)).map((r) => ({ ...r, tipo: 'provento', classe: classificarRubrica(r.descricao, 'provento') }));
  const descontos = (corte < 0 ? [] : rubricas.slice(corte)).map((r) => ({ ...r, tipo: 'desconto', classe: classificarRubrica(r.descricao, 'desconto') }));
  if (corte >= 0 && totalDesc !== null && descontos.reduce((s, r) => s + r.valor, 0) !== totalDesc) {
    avisos.push('A soma dos descontos não bate com o total do contracheque.');
  }
  const mes = mesDaReferencia(campos.referencia);
  if (!mes) avisos.push('Mês de referência não encontrado.');
  return { referencia: campos.referencia || null, mes, campos, proventos, descontos, avisos };
}

/* ---------- 3. contracheque → conferência do IR ---------- */

const somaClasse = (lista, classe) => lista.filter((r) => r.classe === classe).reduce((s, r) => s + r.valor, 0);

/**
 * Resumo para o IR de um contracheque já interpretado, com a conferência do
 * IRRF mensal e do IR do 13º recalculados pela lei.
 * @param {Object} cc Resultado de `interpretarContracheque`.
 * @param {{maior65?:boolean, isento?:boolean}} [opcoes]
 */
export function resumoIR(cc, opcoes = {}) {
  const t = tabelaMensalParaData(cc.mes);
  const dependentes = Number(cc.campos.dependentesIrrf) || 0;
  const previdencia = somaClasse(cc.descontos, 'previdencia');
  const pensao = somaClasse(cc.descontos, 'pensao');
  const baseIrrf = centavosBR(cc.campos.baseIrrf);
  /* Rendimento tributável do mês: reconstruído a partir da Base IRRF do próprio
     contracheque (base + deduções legais). Sem a base, soma as rubricas de
     remuneração (estimativa). */
  const tributavel = baseIrrf !== null && t
    ? baseIrrf + previdencia + pensao + dependentes * t.dependente
    : somaClasse(cc.proventos, 'remuneracao');
  const origem = baseIrrf !== null && t ? 'base-irrf' : 'estimado';
  const resumo = {
    mes: cc.mes, dependentes, tributavel, origemTributavel: origem, previdencia, pensao,
    irrf: somaClasse(cc.descontos, 'irrf'),
    decimo: somaClasse(cc.proventos, 'decimo'),
    previdencia13: somaClasse(cc.descontos, 'previdencia13'),
    pensao13: somaClasse(cc.descontos, 'pensao13'),
    irrf13: somaClasse(cc.descontos, 'irrf13'),
    saude: somaClasse(cc.descontos, 'saude'),
    indenizatorias: somaClasse(cc.proventos, 'indenizatoria'),
  };
  const mensal = calcularIRFonte({
    mes: cc.mes, rendimentosTributaveis: tributavel, previdenciaOficial: previdencia,
    pensaoAlimenticia: pensao, dependentes, maior65: opcoes.maior65, isento: opcoes.isento,
  });
  const decimo = resumo.decimo ? calcularIR13({
    mes: cc.mes, valor13: resumo.decimo, previdencia13: resumo.previdencia13, pensao13: resumo.pensao13,
    dependentes, maior65: opcoes.maior65, isento: opcoes.isento,
  }) : null;
  const conferir = (calc, pago) => (calc ? { calculado: calc.imposto, contracheque: pago, diferenca: pago - calc.imposto, confere: Math.abs(pago - calc.imposto) <= 1 } : null);
  return {
    resumo, mensal, decimo,
    conferencia: { mensal: conferir(mensal, resumo.irrf), decimo: decimo ? conferir(decimo, resumo.irrf13) : null },
  };
}

/**
 * Lê o PDF e devolve contracheque + IR. Atalho para a interface.
 * @param {ArrayBuffer|Uint8Array} dados
 * @param {{maior65?:boolean, isento?:boolean}} [opcoes]
 */
export async function lerContrachequePdf(dados, opcoes) {
  const cc = interpretarContracheque(await extrairTextosPdf(dados));
  if (!cc.proventos.length) throw new Error('Não reconheci este PDF como um contracheque do RHNet.');
  return { contracheque: cc, ...resumoIR(cc, opcoes) };
}
