import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api/client';
import type { PayloadTV } from '../../types';

/**
 * Lê a TV a cada `intervaloMs`. Em falha mantém a última tela e liga `reconectando` (nunca uma tela de erro);
 * 404 é link revogado ou trocado: `expirado`.
 */
export function usePollingTV(token: string, intervaloMs = 45_000, ler: (t: string) => Promise<PayloadTV> = api.tvPublica) {
  const [dados, setDados] = useState<PayloadTV | null>(null);
  const [reconectando, setReconectando] = useState(false);
  const [expirado, setExpirado] = useState(false);
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null);
  const lerRef = useRef(ler);
  lerRef.current = ler;

  useEffect(() => {
    let vivo = true;
    const buscar = async () => {
      try {
        const d = await lerRef.current(token);
        if (!vivo) return;
        setDados(d);
        setReconectando(false);
        setExpirado(false);
        setAtualizadoEm(new Date());
      } catch (e) {
        if (!vivo) return;
        if (e instanceof ApiError && e.status === 404) setExpirado(true);
        else setReconectando(true);
      }
    };
    void buscar();
    const id = window.setInterval(() => void buscar(), intervaloMs);
    return () => {
      vivo = false;
      window.clearInterval(id);
    };
  }, [token, intervaloMs]);

  return { dados, reconectando, expirado, atualizadoEm };
}
