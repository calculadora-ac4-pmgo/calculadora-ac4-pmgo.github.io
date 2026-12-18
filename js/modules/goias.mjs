/* Horários civis de Goiás, independentes do fuso configurado no aparelho. */
const formato = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function civil(instante) {
  const partes = Object.fromEntries(formato.formatToParts(instante).map(p => [p.type, p.value]));
  return partes.year + '-' + partes.month + '-' + partes.day + 'T' + partes.hour + ':' + partes.minute + ':' + partes.second;
}

export const hojeGoias = (agora = new Date()) => civil(agora).slice(0, 10);

export function instanteGoias(valor) {
  if (valor instanceof Date) return new Date(valor.getTime());
  if (typeof valor !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(valor)) return new Date(NaN);
  const alvo = valor.length === 16 ? valor + ':00' : valor;
  const base = Date.parse(alvo + 'Z');
  if (!Number.isFinite(base)) return new Date(NaN);
  let data = new Date(base);
  for (let i = 0; i < 3; i++) {
    const local = civil(data);
    if (local === alvo) return data;
    data = new Date(data.getTime() + base - Date.parse(local + 'Z'));
  }
  return new Date(NaN);
}

export function diasDoMes(mes) {
  const data = new Date(mes + '-01T00:00:00Z');
  const dias = [];
  while (data.toISOString().slice(0, 7) === mes) {
    dias.push(data.toISOString().slice(0, 10));
    data.setUTCDate(data.getUTCDate() + 1);
  }
  return dias;
}

export function escalasPorDia(escalas, dias) {
  const mapa = new Map(dias.map(d => [d, []]));
  for (const e of escalas) {
    if (e.fim <= dias[0] + 'T00:00' || e.inicio.slice(0, 10) > dias[dias.length - 1]) continue;
    for (const d of dias) {
      if (e.inicio.slice(0, 10) <= d && e.fim.slice(0, 16) > d + 'T00:00') mapa.get(d).push(e);
    }
  }
  return mapa;
}
