import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }), refreshSession: async () => ({}) } },
}));

import { api, ApiError, conflitoDaAgenda } from '../../src/api/client';

const responder = (status: number, corpo: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(corpo), { status })));

afterEach(() => vi.unstubAllGlobals());

describe('ApiError com detail em objeto (409 da agenda)', () => {
  const detail = { avisos: ['LOTADO', 'BLOQUEADO'], mensagem: 'Este horário já tem 1 carro. Agendar mesmo assim?' };

  it('expõe detail.avisos e usa a mensagem como texto do erro', async () => {
    responder(409, { detail });
    const e = await api.criarEventoAgenda('e1', { tipo: 'CHEGADA', inicio: '2026-12-15T08:00:00-03:00' }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(409);
    expect(e.message).toBe(detail.mensagem);
    expect(e.detail).toEqual(detail);
    expect(conflitoDaAgenda(e)).toEqual(detail);
  });

  it('detail em texto continua só em message, sem detail', async () => {
    responder(409, { detail: 'Este cliente já chegou.' });
    const e = await api.chegouAgenda('e1', 'ev1', { telefone: '11999999999', placa: 'ABC1D23' }).catch((x) => x);
    expect(e.message).toBe('Este cliente já chegou.');
    expect(e.detail).toBeUndefined();
    expect(conflitoDaAgenda(e)).toBeNull();
  });
});

describe('conflitoDaAgenda', () => {
  it('só reconhece 409 com lista de avisos', () => {
    expect(conflitoDaAgenda(new ApiError('x', 422, { avisos: ['LOTADO'] }))).toBeNull();
    expect(conflitoDaAgenda(new ApiError('x', 409))).toBeNull();
    expect(conflitoDaAgenda(new Error('x'))).toBeNull();
    expect(conflitoDaAgenda(null)).toBeNull();
  });
});
