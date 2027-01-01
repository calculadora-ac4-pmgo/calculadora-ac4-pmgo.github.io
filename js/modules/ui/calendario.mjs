import { hojeGoias, diasDoMes, escalasPorDia } from '../goias.mjs?v=133';

const nomeMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const nomeDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const dataUTC = chave => new Date(chave + 'T00:00:00Z');
const hora = valor => valor.slice(8, 10) + '/' + valor.slice(5, 7) + ' ' + valor.slice(11, 16);

export function criarCalendario({ $, estado }) {
  let dia = hojeGoias();
  let seguirHoje = true;
  const painel = $('agendaMensal');
  const grade = $('agendaGrade');
  const detalhe = $('agendaDetalhe');
  function renderizar() {
    if (!painel.open) return;
    const hoje = hojeGoias();
    if (seguirHoje) dia = hoje;
    const mes = dia.slice(0, 7);
    const dias = diasDoMes(mes);
    const mapa = escalasPorDia(estado.escalas, dias);
    $('agendaMes').textContent = nomeMes.format(dataUTC(dia));
    $('agendaAnterior').disabled = mes === '1000-01';
    $('agendaProximo').disabled = mes === '9999-12';
    const voltar = grade.contains(document.activeElement);
    grade.replaceChildren();
    for (const chave of dias) {
      const total = mapa.get(chave).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.dia = chave;
      btn.textContent = String(Number(chave.slice(-2)));
      if (chave === dias[0]) btn.style.gridColumnStart = String((dataUTC(chave).getUTCDay() + 6) % 7 + 1);
      if (chave === hoje) btn.setAttribute('aria-current', 'date');
      btn.setAttribute('aria-pressed', String(chave === dia));
      btn.setAttribute('aria-label', nomeDia.format(dataUTC(chave)) + ', ' + total + (total === 1 ? ' escala' : ' escalas'));
      if (total) btn.classList.add('com-escala');
      grade.append(btn);
    }
    if (voltar) grade.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    const lista = mapa.get(dia).sort((a,b) => a.inicio.localeCompare(b.inicio));
    const titulo = document.createElement('strong');
    titulo.textContent = nomeDia.format(dataUTC(dia));
    detalhe.replaceChildren(titulo);
    if (!lista.length) detalhe.append(' · Sem escala');
    for (const e of lista) {
      const linha = document.createElement('p');
      linha.textContent = hora(e.inicio) + ' → ' + hora(e.fim) + ' · ' + (e.descricao || e.origem || 'AC4');
      detalhe.append(linha);
    }
  }
  function mover(delta) {
    const data = dataUTC(dia.slice(0, 7) + '-01');
    data.setUTCMonth(data.getUTCMonth() + delta);
    dia = data.toISOString().slice(0, 10);
    seguirHoje = false;
    renderizar();
  }
  painel.addEventListener('toggle', renderizar);
  $('agendaAnterior').addEventListener('click', () => mover(-1));
  $('agendaProximo').addEventListener('click', () => mover(1));
  $('agendaHoje').addEventListener('click', () => { seguirHoje = true; renderizar(); });
  grade.addEventListener('click', ev => {
    if (!ev.target.dataset.dia) return;
    dia = ev.target.dataset.dia;
    seguirHoje = false;
    renderizar();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderizar(); });
  return renderizar;
}
