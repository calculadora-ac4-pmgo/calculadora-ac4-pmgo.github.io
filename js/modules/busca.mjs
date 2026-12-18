/* Consulta local da lista. A data é a de início, como no filtro de mês.
   Compara o texto civil gravado, sem converter o fuso do aparelho. */
const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

export function prepararBusca(consulta) {
  const termos = normalizar(consulta).trim().replace(/r\$\s+(?=\d)/g, 'r$').split(/\s+/).map((termo) => {
    const duracao = /^(\d{1,3})h([0-5]\d)?$/.exec(termo);
    if (duracao) return { minutos: Number(duracao[1]) * 60 + Number(duracao[2] || 0) };
    const moeda = /^r\$(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(termo);
    if (moeda) return { centavos: Number(moeda[1].replace(/\./g, '')) * 100 + Number((moeda[2] || '').padEnd(2, '0')) };
    const data = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(termo);
    if (!data) return { termo };
    const [, dia, mes, ano] = data;
    return { dia: dia.padStart(2, '0'), mes: mes.padStart(2, '0'), ano };
  });
  return (inicio, texto, obterResultado, quantidade = 1) => {
    const alvo = normalizar(texto);
    return termos.every(({ termo, dia, mes, ano, minutos, centavos }) => {
      if (minutos !== undefined) return obterResultado().mins === minutos;
      if (centavos !== undefined) return obterResultado().valorCentavos * quantidade === centavos;
      if (termo !== undefined) return alvo.includes(termo);
      return inicio.slice(8, 10) === dia && inicio.slice(5, 7) === mes &&
        (!ano || inicio.slice(0, 4) === ano);
    });
  };
}
