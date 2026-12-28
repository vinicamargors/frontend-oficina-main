import type { Oficina } from './api';

export interface Pendencia { oficina: Oficina; tipo: 'atrasada' | 'cancelando' | 'teste' | 'limite' | 'parada'; texto: string; grave: boolean }

const DIA = 86_400_000;
const FUSO = 'America/Sao_Paulo';
/** Dia do calendário em Brasília, em número de dias (subtrair dá a diferença). */
const diaBr = (d: Date) => Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(d)) / DIA;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O que pede ação hoje, do mais grave para o menos. Só oficinas reais e ativas. */
export function pendencias(oficinas: Oficina[], agora = new Date()): Pendencia[] {
  const hoje = diaBr(agora);
  const lista: Pendencia[] = [];
  for (const o of oficinas) {
    if (o.empresa_teste || !o.ativo) continue;
    const add = (tipo: Pendencia['tipo'], texto: string, grave = false) => lista.push({ oficina: o, tipo, texto, grave });
    const faltam = o.fim ? Date.parse(o.fim) / DIA - hoje : null;

    if (o.status_efetivo === 'CANCELADA') continue;
    if (o.status_efetivo === 'ATRASADA') add('atrasada', o.status === 'TESTE' ? 'Teste grátis venceu e ainda não assinou' : 'Pagamento atrasado', true);
    else if (o.status === 'TESTE' && faltam !== null && faltam <= 5)
      add('teste', faltam <= 0 ? 'Teste grátis termina hoje' : `Teste grátis termina em ${plural(faltam, 'dia', 'dias')}`);
    if (o.cancelamento_agendado) add('cancelando', 'Pediu cancelamento no fim do período', true);

    for (const [uso, max, nome] of [[o.os_mes, o.max_os_mes, 'OS'], [o.notas_mes, o.max_notas_mes, 'notas fiscais'], [o.funcionarios, o.max_funcionarios, 'usuários']] as const)
      if (max && uso / max >= 0.9) add('limite', `Usou ${uso} de ${max} ${nome}`);

    if (!o.ultima_os) {
      if (hoje - diaBr(new Date(o.criada_em)) >= 7) add('parada', 'Ainda não abriu nenhuma OS');
    } else {
      const sem = hoje - diaBr(new Date(o.ultima_os));
      if (sem >= 7) add('parada', `Sem OS nova há ${sem} dias`);
    }
  }
  const ordem = ['atrasada', 'cancelando', 'teste', 'limite', 'parada'];
  return lista.sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo));
}
