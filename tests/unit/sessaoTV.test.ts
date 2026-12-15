import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';
import { CHAVE_TOKEN_TV, useSessaoTV } from '../../src/pages/tv/useSessaoTV';
import type { PayloadTV } from '../../src/types';

const DADOS = { oficina: { nome: 'Oficina' }, agora: '', vagas: { ocupadas: 1, total: 4 }, patio: { ORCAMENTO: [], AGUARDANDO_PECA: [], EXECUCAO: [], FINALIZADO: [] }, hoje: [], semana: [], novos: [] } as PayloadTV;
const pendente = (codigo: string) => ({ estado: 'PENDENTE' as const, codigo, expira_em: '' });
const conectada = { estado: 'CONECTADA' as const, dados: DADOS };

describe('useSessaoTV', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => vi.useRealTimers());

  it('sem token pede um código, guarda o token e mostra o painel quando alguém pareia', async () => {
    const parear = vi.fn().mockResolvedValue({ codigo: '4821', token: 'tok-1', expira_em: '' });
    const ler = vi.fn().mockResolvedValueOnce(pendente('4821')).mockResolvedValue(conectada);
    const { result } = renderHook(() => useSessaoTV({ parear, ler }));
    await waitFor(() => expect(result.current.codigo).toBe('4821'));
    expect(localStorage.getItem(CHAVE_TOKEN_TV)).toBe('tok-1');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(result.current.dados).toEqual(DADOS);
    expect(ler).toHaveBeenLastCalledWith('tok-1');
  });

  it('mantém os dados quando a leitura falha e marca reconectando', async () => {
    localStorage.setItem(CHAVE_TOKEN_TV, 'tok');
    const ler = vi.fn().mockResolvedValueOnce(conectada).mockRejectedValueOnce(new ApiError('sem rede', 0)).mockResolvedValue(conectada);
    const { result } = renderHook(() => useSessaoTV({ parear: vi.fn(), ler }));
    await waitFor(() => expect(result.current.dados).toEqual(DADOS));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(result.current.dados).toEqual(DADOS);
    expect(result.current.reconectando).toBe(true);
  });

  it('TV desconectada (404) apaga o token e volta a pedir código', async () => {
    localStorage.setItem(CHAVE_TOKEN_TV, 'velho');
    const parear = vi.fn().mockResolvedValue({ codigo: '1111', token: 'novo', expira_em: '' });
    const ler = vi.fn().mockRejectedValueOnce(new ApiError('desconectada', 404)).mockResolvedValue(pendente('1111'));
    const { result } = renderHook(() => useSessaoTV({ parear, ler }));
    await waitFor(() => expect(result.current.codigo).toBe('1111'));
    expect(localStorage.getItem(CHAVE_TOKEN_TV)).toBe('novo');
  });
});
