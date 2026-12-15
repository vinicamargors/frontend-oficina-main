import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';
import { usePollingTV } from '../../src/pages/tv/usePollingTV';
import type { PayloadTV } from '../../src/types';

const PAYLOAD = { oficina: { nome: 'Oficina' }, agora: '', vagas: { ocupadas: 1, total: 4 }, patio: { ORCAMENTO: [], AGUARDANDO_PECA: [], EXECUCAO: [], FINALIZADO: [] }, hoje: [], semana: [], novos: [] } as PayloadTV;

describe('usePollingTV', () => {
  afterEach(() => vi.useRealTimers());

  it('mantém os dados quando a 2ª leitura falha e marca reconectando', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const ler = vi.fn().mockResolvedValueOnce(PAYLOAD).mockRejectedValueOnce(new ApiError('sem rede', 0)).mockResolvedValue(PAYLOAD);
    const { result } = renderHook(() => usePollingTV('tok', 1000, ler));
    await waitFor(() => expect(result.current.dados).toEqual(PAYLOAD));
    expect(result.current.reconectando).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(ler).toHaveBeenCalledTimes(2);
    expect(result.current.dados).toEqual(PAYLOAD);
    expect(result.current.reconectando).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.reconectando).toBe(false);
  });

  it('404 marca o link como expirado', async () => {
    const ler = vi.fn().mockRejectedValue(new ApiError('não encontrado', 404));
    const { result } = renderHook(() => usePollingTV('tok', 60_000, ler));
    await waitFor(() => expect(result.current.expirado).toBe(true));
    expect(result.current.dados).toBeNull();
  });
});
