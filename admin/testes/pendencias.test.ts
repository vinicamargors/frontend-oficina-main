import { expect, it } from 'vitest';
import type { Oficina } from '../src/api';
import { pendencias } from '../src/pendencias';

const AGORA = new Date('2026-12-28T01:30:00Z'); // ainda dia 27 em Brasília
const base = {
  empresa_id: '1', nome: 'O', ativo: true, empresa_teste: false, criada_em: '2026-01-01T12:00:00Z', status: 'ATIVA', status_efetivo: 'ATIVA', fim: null,
  cancelamento_agendado: false, os_mes: 5, max_os_mes: null, notas_mes: 0, max_notas_mes: 0, funcionarios: 1, max_funcionarios: 5, ultima_os: '2026-12-27T12:00:00Z',
} as Oficina;
const textos = (o: Partial<Oficina>) => pendencias([{ ...base, ...o }], AGORA).map((p) => p.texto);

it('oficina saudável, de teste ou desativada não aparece', () => {
  expect(textos({})).toEqual([]);
  expect(textos({ status_efetivo: 'ATRASADA', empresa_teste: true })).toEqual([]);
  expect(textos({ status_efetivo: 'ATRASADA', ativo: false })).toEqual([]);
});
it('fim do teste conta pelo calendário de Brasília', () => {
  expect(textos({ status: 'TESTE', status_efetivo: 'TESTE', fim: '2026-12-27' })).toEqual(['Teste grátis termina hoje']);
  expect(textos({ status: 'TESTE', status_efetivo: 'TESTE', fim: '2026-12-28' })).toEqual(['Teste grátis termina em 1 dia']);
  expect(textos({ status: 'TESTE', status_efetivo: 'TESTE', fim: '2027-01-02' })).toEqual([]);
});
it('parada a partir de 7 dias; oficina recém-criada tem prazo', () => {
  expect(textos({ ultima_os: '2026-12-21T12:00:00Z' })).toEqual([]);
  expect(textos({ ultima_os: '2026-12-20T12:00:00Z' })).toEqual(['Sem OS nova há 7 dias']);
  expect(textos({ ultima_os: null })).toEqual(['Ainda não abriu nenhuma OS']);
  expect(textos({ ultima_os: null, criada_em: '2026-12-25T12:00:00Z' })).toEqual([]);
});
it('limite avisa em 90%; o mais grave vem primeiro', () => {
  expect(textos({ os_mes: 9, max_os_mes: 10, status_efetivo: 'ATRASADA' })).toEqual(['Pagamento atrasado', 'Usou 9 de 10 OS']);
  expect(textos({ notas_mes: 0, max_notas_mes: 0 })).toEqual([]);
});
