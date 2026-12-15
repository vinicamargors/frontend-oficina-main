import { conflitoDaAgenda } from '../../api/client';
import type { ConflitoAgenda } from '../../types';

/** Separa o 409 de avisos (pede confirmação) de qualquer outro erro (mostra a mensagem). */
export function lerErro(e: unknown): { conflito: ConflitoAgenda | null; mensagem: string } {
  const conflito = conflitoDaAgenda(e);
  return { conflito, mensagem: conflito?.mensagem ?? (e instanceof Error ? e.message : 'Não foi possível concluir.') };
}
