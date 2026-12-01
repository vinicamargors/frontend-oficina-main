import { useEffect, useState } from 'react';
import { api } from '../../api/client';

// Formas de pagamento aceitas na baixa da OS e no Financeiro. Espelha GET /api/v1/formas-pagamento/.
export const FORMAS_PAGAMENTO = [
  'PIX',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Dinheiro',
  'Boleto / Faturado',
  'TED / Transferência',
];

let cacheFormas: string[] | null = null;

export function useFormasPagamento(): string[] {
  const [formas, setFormas] = useState<string[]>(() => cacheFormas ?? FORMAS_PAGAMENTO);

  useEffect(() => {
    if (cacheFormas) return;
    let ativo = true;
    api
      .getFormasPagamento()
      .then((lista) => {
        if (!Array.isArray(lista) || lista.length === 0) return;
        cacheFormas = lista;
        if (ativo) setFormas(lista);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  return formas;
}
