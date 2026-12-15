import { describe, expect, it } from 'vitest';
import { empacotarFaixas, faixaDeHoras, tituloDaVisao } from '../../src/pages/agenda/grade';
import type { AgendaConfig } from '../../src/types';

const dia = (inicio: string | null, fim: string | null) => ({ ativo: !!inicio, inicio, fim, almoco_inicio: null, almoco_fim: null });
const config = { grade_semanal: { '1': dia('08:00', '18:00'), '2': dia('09:00', '17:00'), '6': dia('08:00', '12:00') } } as unknown as AgendaConfig;

describe('grade da agenda', () => {
  it('títulos das visões', () => {
    expect(tituloDaVisao('dia', '2026-12-16', ['2026-12-16'])).toBe('Quarta, 16 de dezembro');
    expect(tituloDaVisao('semana', '2026-12-16', ['2026-12-14', '2026-12-18'])).toBe('14–18 de dezembro');
    expect(tituloDaVisao('semana', '2026-12-30', ['2026-12-28', '2027-01-01'])).toBe('28 de dez – 1 de jan');
    expect(tituloDaVisao('mes', '2026-12-16', [])).toBe('Dezembro de 2026');
  });

  it('horas: do expediente mais cedo ao mais tarde, padrão 8–18, e um evento fora do expediente estica a grade', () => {
    expect(faixaDeHoras(['2026-12-14', '2026-12-15'], config, [])).toEqual({ iniMin: 480, fimMin: 1080 });
    expect(faixaDeHoras(['2026-12-20'], config, [])).toEqual({ iniMin: 480, fimMin: 1080 }); // domingo fechado: padrão
    const noite = { tipo: 'CHEGADA' as const, status: 'CONFIRMADO' as const, inicio: '2026-12-14T07:15:00-03:00', fim: '2026-12-14T19:10:00-03:00' };
    expect(faixaDeHoras(['2026-12-14'], config, [noite])).toEqual({ iniMin: 420, fimMin: 1170 });
    // bloqueio (até o dia inteiro) e evento encerrado são recortados: nunca alargam a grade
    const bloqueio = { tipo: 'BLOQUEIO' as const, status: 'CONFIRMADO' as const, inicio: '2026-12-14T00:00:00-03:00', fim: '2026-12-15T00:00:00-03:00' };
    const cancelado = { tipo: 'CHEGADA' as const, status: 'CANCELADO' as const, inicio: '2026-12-14T07:00:00-03:00', fim: '2026-12-14T08:30:00-03:00' };
    expect(faixaDeHoras(['2026-12-14'], config, [bloqueio, cancelado])).toEqual({ iniMin: 480, fimMin: 1080 });
    const ativo = { ...cancelado, status: 'CONFIRMADO' as const };
    expect(faixaDeHoras(['2026-12-14'], config, [bloqueio, ativo])).toEqual({ iniMin: 420, fimMin: 1080 });
    // a continuação de um evento de vários dias não estica a grade
    const longo = { tipo: 'RESERVA' as const, status: 'CHEGOU' as const, inicio: '2026-12-14T08:00:00-03:00', fim: '2026-12-16T18:00:00-03:00' };
    expect(faixaDeHoras(['2026-12-15'], config, [longo])).toEqual({ iniMin: 540, fimMin: 1020 });
  });

  it('faixas lado a lado: sobrepostos dividem a coluna, o que vem depois volta a ocupá-la inteira', () => {
    const r = empacotarFaixas([
      { id: 'a', topo: 540, fim: 600 },
      { id: 'b', topo: 540, fim: 600 },
      { id: 'c', topo: 570, fim: 630 },
      { id: 'd', topo: 700, fim: 760 },
    ]);
    const por = Object.fromEntries(r.map((x) => [x.id, [x.faixa, x.faixas]]));
    expect(por).toEqual({ a: [0, 3], b: [1, 3], c: [2, 3], d: [0, 1] });
  });
});
