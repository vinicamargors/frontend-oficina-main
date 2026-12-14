import type { StatusOS } from '../../types';
import { STATUS_OS } from '../../components/ui/status';

/** As 5 etapas da OS, na ordem do fluxo. "Orçamento recusado" fica de fora: não é etapa do serviço, é saída do orçamento. */
export const ETAPAS_OS: StatusOS[] = ['ORCAMENTO', 'AGUARDANDO_PECA', 'EXECUCAO', 'FINALIZADO', 'PAGO'];

/** Para onde cada status pode ir. Espelho de backend-oficina-main/modules/os/transicoes.py (mesmas tabelas nos testes). */
export const TRANSICOES: Record<StatusOS, readonly StatusOS[]> = {
  ORCAMENTO: ['EXECUCAO', 'AGUARDANDO_PECA', 'ORCAMENTO_RECUSADO'],
  AGUARDANDO_PECA: ['EXECUCAO'],
  EXECUCAO: ['AGUARDANDO_PECA', 'FINALIZADO'],
  FINALIZADO: ['PAGO'],
  PAGO: [],
  ORCAMENTO_RECUSADO: ['ORCAMENTO'],
};

export function podeIr(de: StatusOS, para: StatusOS): boolean {
  return TRANSICOES[de]?.includes(para) ?? false;
}

/** Próxima etapa sugerida na lista (ação primária da linha). "Pago" não tem próxima. */
const PROXIMA: Partial<Record<StatusOS, { status: StatusOS; rotulo: string }>> = {
  ORCAMENTO: { status: 'EXECUCAO', rotulo: 'Aprovar → Execução' },
  AGUARDANDO_PECA: { status: 'EXECUCAO', rotulo: 'Peça chegou → Execução' },
  EXECUCAO: { status: 'FINALIZADO', rotulo: 'Concluir serviço' },
  FINALIZADO: { status: 'PAGO', rotulo: 'Receber / dar baixa' },
};

export function proximaEtapa(status: StatusOS): { status: StatusOS; rotulo: string } | null {
  return PROXIMA[status] ?? null;
}

/** Mensagem de sucesso ao trocar de etapa: sempre o rótulo legível, nunca o enum. */
export function mensagemEtapa(status: StatusOS): string {
  if (status === 'PAGO') return 'Ordem marcada como paga';
  if (status === 'ORCAMENTO_RECUSADO') return 'Orçamento recusado';
  return `Etapa atualizada para ${STATUS_OS[status]?.rotulo ?? 'a nova etapa'}`;
}
