import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

const A_CADA_MS = 60_000;

/**
 * Quantos agendamentos do link público esta pessoa ainda não viu. Consulta a cada 60 s enquanto logada; com a
 * Agenda aberta (`vendo`) marca tudo como visto e zera.
 */
export function useNovosAgenda(empresaId: string, vendo: boolean): number {
  const [total, setTotal] = useState(0);

  const consultar = useCallback(async () => {
    if (!empresaId) return;
    try {
      const r = await api.novosAgenda(empresaId);
      if (vendo && r.total > 0) {
        await api.novosAgendaVistos(empresaId);
        setTotal(0);
      } else setTotal(r.total);
    } catch {
      /* aviso é conforto: erro de rede não incomoda ninguém */
    }
  }, [empresaId, vendo]);

  useEffect(() => {
    setTotal(0);
    void consultar();
    const id = window.setInterval(() => void consultar(), A_CADA_MS);
    return () => window.clearInterval(id);
  }, [consultar]);

  return total;
}

/** Bolinha com o número no item de menu da Agenda; some quando não há novidade. */
export function ContadorNovos({ total, className = '' }: { total: number; className?: string }) {
  if (total <= 0) return null;
  return (
    <span
      role="status"
      aria-label={`${total} ${total === 1 ? 'novo agendamento' : 'novos agendamentos'} pelo link`}
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-semibold tabular-nums text-on-brand ${className}`}
    >
      {total > 99 ? '99+' : total}
    </span>
  );
}
