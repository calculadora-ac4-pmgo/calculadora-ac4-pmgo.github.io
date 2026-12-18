/* Consulta local da lista. A data é a de início, como no filtro de mês.
   Compara o texto civil gravado, sem converter o fuso do aparelho. */
const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

export function prepararBusca(consulta) {
  const termos = normalizar(consulta).trim().split(/\s+/).map((termo) => {
    const data = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(termo);
    if (!data) return { termo };
    const [, dia, mes, ano] = data;
    return { dia: dia.padStart(2, '0'), mes: mes.padStart(2, '0'), ano };
  });
  return (inicio, texto) => {
    const alvo = normalizar(texto);
    return termos.every(({ termo, dia, mes, ano }) => {
      if (termo !== undefined) return alvo.includes(termo);
      return inicio.slice(8, 10) === dia && inicio.slice(5, 7) === mes &&
        (!ano || inicio.slice(0, 4) === ano);
    });
  };
}
