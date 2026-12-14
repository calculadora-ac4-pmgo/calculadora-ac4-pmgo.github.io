/* ==========================================================================
   Calculadora AC4 — Imposto de Renda (v103)
   Aba "Contracheque": lê o PDF do RHNet no aparelho e confere o IRRF do mês
   e do 13º com a conta da lei. Aba "Declaração anual": soma os meses
   guardados (só números, nunca nome ou CPF) e compara completa × simplificada.
   ========================================================================== */
import { fmtMoeda, fmtMesRef, escapeHTML } from '../formato.mjs';
import { lerContrachequePdf, resumoIR } from '../contracheque.mjs';
import { calcularAjusteAnual } from '../ir.mjs';
import { tabelaAnualParaAno } from '../ir-normas.mjs';

const CHAVE = 'pmgoIR';
const CAMPOS_MES = ['tributavel', 'previdencia', 'pensao', 'irrf', 'dependentes', 'saude', 'decimo', 'irrf13'];

/** "1.234,56" / "1234.56" / "1234" → centavos (inteiro ≥ 0). */
export function centavosDoCampo(texto) {
  let s = String(texto || '').trim().replace(/[^\d.,]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

const paraCampo = (cent) => (cent ? (cent / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');

/** Guardado: `{ versao: 1, meses: { 'YYYY-MM': { tributavel, previdencia, … } } }` — só números. */
export function lerGuardado(texto) {
  try {
    const d = JSON.parse(texto || '{}');
    const meses = {};
    Object.entries(d?.meses || {}).forEach(([mes, v]) => {
      if (!/^\d{4}-\d{2}$/.test(mes) || !v || typeof v !== 'object') return;
      meses[mes] = Object.fromEntries(CAMPOS_MES.map((k) => [k, Math.max(0, Math.round(Number(v[k]) || 0))]));
    });
    return { versao: 1, meses };
  } catch {
    return { versao: 1, meses: {} };
  }
}

/**
 * Soma os meses guardados de um ano; com `projetar`, repete o último mês lido
 * nos meses que faltam (estimativa até o fim do ano).
 */
export function consolidarAno(meses, ano, projetar) {
  const doAno = Object.keys(meses).filter((m) => m.startsWith(`${ano}-`)).sort();
  const soma = { tributavel: 0, previdencia: 0, pensao: 0, irrf: 0, saude: 0, dependentes: 0 };
  if (!doAno.length) return { ...soma, lidos: 0, projetados: 0 };
  const somar = (v) => ['tributavel', 'previdencia', 'pensao', 'irrf', 'saude'].forEach((k) => { soma[k] += v[k]; });
  doAno.forEach((m) => somar(meses[m]));
  const ultimo = meses[doAno[doAno.length - 1]];
  const projetados = projetar ? 12 - doAno.length : 0;
  for (let i = 0; i < projetados; i++) somar(ultimo);
  soma.dependentes = ultimo.dependentes;
  return { ...soma, lidos: doAno.length, projetados };
}

const linhasMemoria = (memoria) => memoria.map((l) => `<li class="valor-linha${l.tipo === '=' ? ' ir-linha-total' : ''}">
    <span class="valor-faixa">${escapeHTML(l.rotulo)}</span>
    <strong class="valor-subtotal">${l.tipo === '-' ? '− ' : ''}${escapeHTML(fmtMoeda(l.valor))}</strong></li>`).join('');

const selo = (c) => (c.confere
  ? '<span class="ir-selo ir-selo--ok">Confere</span>'
  : `<span class="ir-selo ir-selo--erro">Diferença de ${escapeHTML(fmtMoeda(Math.abs(c.diferenca)))}</span>`);

function blocoConferencia(titulo, calc, conf) {
  return `<div class="ir-card">
      <div class="ir-card-topo"><h4>${escapeHTML(titulo)}</h4>${selo(conf)}</div>
      <p class="ir-comparar"><span>Contracheque <strong>${escapeHTML(fmtMoeda(conf.contracheque))}</strong></span>
        <span>Pela lei <strong>${escapeHTML(fmtMoeda(conf.calculado))}</strong></span></p>
      <details class="ir-detalhe"><summary>Ver a conta</summary><ul class="valor-linhas">${linhasMemoria(calc.memoria)}</ul></details>
    </div>`;
}

/** HTML do resultado da leitura do contracheque. */
export function htmlResultadoMes(r) {
  const cc = r.contracheque;
  const partes = [`<p class="ir-ref">Referência: <strong>${escapeHTML(cc.referencia || '—')}</strong>${cc.campos.situacao ? ` · ${escapeHTML(cc.campos.situacao)}` : ''}</p>`];
  if (r.conferencia.mensal) partes.push(blocoConferencia('IR do mês', r.mensal, r.conferencia.mensal));
  if (r.conferencia.decimo) partes.push(blocoConferencia('IR do 13º salário', r.decimo, r.conferencia.decimo));
  partes.push(`<ul class="valor-linhas ir-resumo">
      <li class="valor-linha"><span class="valor-faixa">Rendimento tributável do mês</span><strong class="valor-subtotal">${escapeHTML(fmtMoeda(r.resumo.tributavel))}</strong></li>
      <li class="valor-linha"><span class="valor-faixa">Fora do IR (AC4, auxílios, indenizações)</span><strong class="valor-subtotal">${escapeHTML(fmtMoeda(r.resumo.indenizatorias))}</strong></li>
      <li class="valor-linha"><span class="valor-faixa">Plano de saúde (dedutível na declaração)</span><strong class="valor-subtotal">${escapeHTML(fmtMoeda(r.resumo.saude))}</strong></li>
    </ul>`);
  if (r.resumo.origemTributavel === 'estimado') partes.push('<p class="ir-alerta">O contracheque não traz a Base IRRF; o rendimento tributável foi estimado pelas rubricas.</p>');
  cc.avisos.forEach((a) => partes.push(`<p class="ir-alerta">${escapeHTML(a)}</p>`));
  partes.push('<button class="btn btn-outline btn-block" id="irGuardarMes" type="button">Guardar este mês para a declaração</button>');
  return partes.join('');
}

/** HTML do resultado do ajuste anual. */
export function htmlResultadoAno(a) {
  if (a.isento) {
    return `<div class="ir-card"><h4>Rendimentos isentos</h4><p class="ir-grande">${escapeHTML(fmtMoeda(a.retido))}</p><p class="ir-ajuda">Todo o imposto retido volta como restituição.</p></div>`;
  }
  const rotulo = a.resultado === 'restituir' ? 'Imposto a restituir' : a.resultado === 'pagar' ? 'Imposto a pagar' : 'Sem imposto a pagar ou restituir';
  const modelo = (m, nome) => `<div class="ir-modelo${a.melhor === m.modelo ? ' is-melhor' : ''}">
      <span>${escapeHTML(nome)}${a.melhor === m.modelo ? ' · melhor opção' : ''}</span>
      <strong>${escapeHTML(fmtMoeda(m.devido))}</strong><small>imposto devido</small></div>`;
  const melhor = a[a.melhor];
  return `<div class="ir-card ir-card--${a.resultado}">
      <h4>${escapeHTML(rotulo)}</h4>
      <p class="ir-grande">${escapeHTML(fmtMoeda(Math.abs(a.saldo)))}</p>
      <div class="ir-modelos">${modelo(a.completa, 'Completa')}${modelo(a.simplificada, 'Simplificada')}</div>
      <details class="ir-detalhe" open><summary>Ver a conta (${escapeHTML(a.melhor)})</summary><ul class="valor-linhas">${linhasMemoria(melhor.memoria)}</ul></details>
      <p class="ir-ajuda">${escapeHTML(a.tabela.fundamento)}. Declaração de ${a.tabela.exercicio}.</p>
    </div>`;
}

/**
 * Cria o diálogo do Imposto de Renda.
 * @param {Object} ctx Dependências de app.js: $, on, toast, lerLocal.
 * @returns {{abrir:Function, ligarEventos:Function}}
 */
export function criarImpostoRenda(ctx) {
  const { $, on, toast, lerLocal } = ctx;
  let ultimo = null;

  const guardado = () => lerGuardado(lerLocal(CHAVE));
  const gravar = (d) => { try { localStorage.setItem(CHAVE, JSON.stringify(d)); return true; } catch { return false; } };
  const opcoes = () => ({ maior65: !!$('irMaior65')?.checked, isento: !!$('irMolestia')?.checked });

  function aba(qual) {
    const mes = qual === 'mes';
    [['irAbaMes', mes], ['irAbaAno', !mes]].forEach(([id, ativo]) => {
      const b = $(id);
      b.classList.toggle('is-active', ativo);
      b.setAttribute('aria-selected', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
    });
    $('irPainelMes').classList.toggle('hidden', !mes);
    $('irPainelAno').classList.toggle('hidden', mes);
    if (!mes) preencherAno();
  }

  async function lerArquivo(arquivo) {
    const alvo = $('irResultadoMes');
    if (!arquivo) return;
    alvo.innerHTML = '<p class="ir-ajuda">Lendo o contracheque…</p>';
    try {
      ultimo = await lerContrachequePdf(await arquivo.arrayBuffer(), opcoes());
      alvo.innerHTML = htmlResultadoMes(ultimo);
    } catch (erro) {
      ultimo = null;
      alvo.innerHTML = `<p class="ir-alerta">${escapeHTML(erro?.message || 'Não foi possível ler este PDF.')}</p>`;
    } finally {
      $('irArquivo').value = '';
    }
  }

  function guardarMes() {
    if (!ultimo?.resumo?.mes) return;
    const d = guardado();
    d.meses[ultimo.resumo.mes] = Object.fromEntries(CAMPOS_MES.map((k) => [k, ultimo.resumo[k] || 0]));
    if (gravar(d)) toast(`${fmtMesRef(ultimo.resumo.mes)} guardado para a declaração.`);
    else toast('Não foi possível guardar neste aparelho.');
  }

  function preencherAno() {
    const ano = Number($('irAno').value) || 2026;
    const c = consolidarAno(guardado().meses, ano, true);
    $('irMesesLidos').textContent = c.lidos
      ? `${c.lidos} ${c.lidos === 1 ? 'mês lido' : 'meses lidos'} de ${ano}${c.projetados ? `; os outros ${c.projetados} foram estimados pelo último contracheque` : ''}. Confira e ajuste os valores.`
      : `Nenhum contracheque de ${ano} guardado. Leia os PDFs na aba Contracheque ou digite os totais do informe de rendimentos.`;
    if (!c.lidos) return;
    $('irRend').value = paraCampo(c.tributavel);
    $('irPrev').value = paraCampo(c.previdencia);
    $('irRetido').value = paraCampo(c.irrf);
    $('irDep').value = String(c.dependentes || '');
    $('irMedicas').value = paraCampo(c.saude);
    $('irPensao').value = paraCampo(c.pensao);
  }

  function calcularAno(ev) {
    ev?.preventDefault();
    const ano = Number($('irAno').value) || 2026;
    if (!tabelaAnualParaAno(ano)) return;
    const pessoas = Math.max(0, Math.floor(Number($('irInstrucaoPessoas').value) || 0));
    const instrucaoTotal = centavosDoCampo($('irInstrucao').value);
    const n = instrucaoTotal ? Math.max(1, pessoas) : 0;
    const instrucao = Array.from({ length: n }, () => Math.round(instrucaoTotal / n));
    const a = calcularAjusteAnual({
      ano,
      rendimentosTributaveis: centavosDoCampo($('irRend').value),
      previdenciaOficial: centavosDoCampo($('irPrev').value),
      impostoRetido: centavosDoCampo($('irRetido').value),
      dependentes: Number($('irDep').value) || 0,
      despesasMedicas: centavosDoCampo($('irMedicas').value),
      instrucao,
      pensaoAlimenticia: centavosDoCampo($('irPensao').value),
      previdenciaComplementar: centavosDoCampo($('irPrevCompl').value),
      ...opcoes(),
    });
    $('irResultadoAno').innerHTML = htmlResultadoAno(a);
  }

  function abrir() {
    const dlg = $('dialogIR');
    if (dlg && !dlg.open) dlg.showModal();
  }

  function ligarEventos() {
    on('irFechar', 'click', () => $('dialogIR')?.close());
    on('dialogIR', 'click', (ev) => { if (ev.target === $('dialogIR')) $('dialogIR').close(); });
    on('irAbaMes', 'click', () => aba('mes'));
    on('irAbaAno', 'click', () => aba('ano'));
    on('irArquivo', 'change', (ev) => lerArquivo(ev.target.files?.[0]));
    on('irResultadoMes', 'click', (ev) => { if (ev.target.closest('#irGuardarMes')) guardarMes(); });
    const refazer = () => {
      if (!ultimo) return;
      ultimo = { contracheque: ultimo.contracheque, ...resumoIR(ultimo.contracheque, opcoes()) };
      $('irResultadoMes').innerHTML = htmlResultadoMes(ultimo);
    };
    on('irMaior65', 'change', refazer);
    on('irMolestia', 'change', refazer);
    on('irFormAno', 'submit', calcularAno);
    on('irAno', 'change', preencherAno);
  }

  return { abrir, ligarEventos };
}
