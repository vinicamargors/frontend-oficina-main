import { describe, expect, it } from 'vitest';
import { semChegadaDuplicada } from '../../src/pages/agenda/grade';

describe('semChegadaDuplicada', () => {
  it('esconde a chegada que já virou reserva da mesma OS e mantém o resto', () => {
    const ev = [
      { id: 'c', tipo: 'CHEGADA', status: 'CHEGOU', os_id: 'os1' },
      { id: 'r', tipo: 'RESERVA', status: 'CHEGOU', os_id: 'os1' },
      { id: 'c2', tipo: 'CHEGADA', status: 'CHEGOU', os_id: 'os2' }, // sem reserva: continua
      { id: 'c3', tipo: 'CHEGADA', status: 'CHEGOU', os_id: 'os3' },
      { id: 'r3', tipo: 'RESERVA', status: 'CANCELADO', os_id: 'os3' }, // reserva liberada: a chegada volta
    ] as const;
    expect(semChegadaDuplicada([...ev]).map((e) => e.id)).toEqual(['r', 'c2', 'c3', 'r3']);
  });
});
