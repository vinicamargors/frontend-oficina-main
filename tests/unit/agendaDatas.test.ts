import { describe, expect, it } from 'vitest';
import { intervaloDaVisao, ocupacaoMaxDoDia, segmentosDoEvento } from '../../src/pages/agenda/datas';

// Datas sem fuso (horário local): os testes não dependem do fuso da máquina.
const qua = new Date(2026, 11, 16, 23, 30);

describe('intervaloDaVisao', () => {
  it('semana sem sáb/dom = segunda a sexta', () => {
    const r = intervaloDaVisao('semana', qua, false, false);
    expect(r.dias).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
    expect([r.inicio, r.fim]).toEqual(['2026-12-14', '2026-12-18']);
  });
  it('com sábado vai até 19/12; com domingo, até 20/12', () => {
    expect(intervaloDaVisao('semana', qua, true, false).dias.at(-1)).toBe('2026-12-19');
    expect(intervaloDaVisao('semana', qua, true, true).dias).toHaveLength(7);
    expect(intervaloDaVisao('semana', qua, true, true).fim).toBe('2026-12-20');
  });
  it('domingo pertence à semana que termina nele', () => {
    expect(intervaloDaVisao('semana', new Date(2026, 11, 20), false, false).inicio).toBe('2026-12-14');
  });
  it('dia = só a data', () => {
    expect(intervaloDaVisao('dia', qua, false, false)).toEqual({ inicio: '2026-12-16', fim: '2026-12-16', dias: ['2026-12-16'] });
  });
  it('mês de dezembro começa no domingo anterior e fecha em semanas completas', () => {
    const r = intervaloDaVisao('mes', qua, false, false);
    expect(r.inicio).toBe('2026-11-29');
    expect(r.fim).toBe('2027-01-02');
    expect(r.dias).toHaveLength(35);
    expect(r.dias.length % 7).toBe(0);
  });
});

describe('segmentosDoEvento', () => {
  const reserva = { inicio: '2026-12-14T08:00:00', fim: '2026-12-16T18:00:00' };
  it('reserva de seg 08:00 a qua 18:00 vira barra contínua na terça', () => {
    expect(segmentosDoEvento(reserva, '2026-12-15')).toEqual({ topoMin: 0, alturaMin: 1440, continuaAntes: true, continuaDepois: true });
  });
  it('primeiro e último dia da reserva', () => {
    expect(segmentosDoEvento(reserva, '2026-12-14')).toEqual({ topoMin: 480, alturaMin: 960, continuaAntes: false, continuaDepois: true });
    expect(segmentosDoEvento(reserva, '2026-12-16')).toEqual({ topoMin: 0, alturaMin: 1080, continuaAntes: true, continuaDepois: false });
  });
  it('fora do período = null (inclusive fim exatamente à meia-noite)', () => {
    expect(segmentosDoEvento(reserva, '2026-12-13')).toBeNull();
    expect(segmentosDoEvento(reserva, '2026-12-17')).toBeNull();
    expect(segmentosDoEvento({ inicio: '2026-12-14T22:00:00', fim: '2026-12-15T00:00:00' }, '2026-12-15')).toBeNull();
  });
  it('aceita ISO com fuso', () => {
    const s = segmentosDoEvento({ inicio: '2026-12-14T11:00:00Z', fim: '2026-12-14T12:00:00Z' }, '2026-12-14');
    expect(s?.alturaMin).toBe(60);
  });
});

describe('ocupacaoMaxDoDia', () => {
  const ev = (tipo: string, status: string, inicio: string, fim: string) => ({ tipo, status, inicio, fim });
  const dia = '2026-12-15';
  it('conta o máximo de CHEGADA/RESERVA simultâneas', () => {
    const eventos = [
      ev('CHEGADA', 'CONFIRMADO', '2026-12-15T09:00:00', '2026-12-15T10:00:00'),
      ev('CHEGADA', 'CHEGOU', '2026-12-15T09:30:00', '2026-12-15T10:30:00'),
      ev('RESERVA', 'CONFIRMADO', '2026-12-14T08:00:00', '2026-12-16T18:00:00'),
      ev('CHEGADA', 'CONFIRMADO', '2026-12-15T14:00:00', '2026-12-15T15:00:00'),
    ];
    expect(ocupacaoMaxDoDia(eventos, dia)).toBe(3);
  });
  it('quem termina às 10:00 não se soma a quem começa às 10:00', () => {
    expect(
      ocupacaoMaxDoDia(
        [ev('CHEGADA', 'CONFIRMADO', '2026-12-15T09:00:00', '2026-12-15T10:00:00'), ev('CHEGADA', 'CONFIRMADO', '2026-12-15T10:00:00', '2026-12-15T11:00:00')],
        dia
      )
    ).toBe(1);
  });
  it('ignora BLOQUEIO/ABERTURA, cancelados, não compareceu e outros dias', () => {
    const eventos = [
      ev('BLOQUEIO', 'CONFIRMADO', '2026-12-15T08:00:00', '2026-12-15T18:00:00'),
      ev('ABERTURA', 'CONFIRMADO', '2026-12-15T08:00:00', '2026-12-15T18:00:00'),
      ev('CHEGADA', 'CANCELADO', '2026-12-15T09:00:00', '2026-12-15T10:00:00'),
      ev('CHEGADA', 'NAO_COMPARECEU', '2026-12-15T09:00:00', '2026-12-15T10:00:00'),
      ev('RESERVA', 'REVOGADO', '2026-12-15T09:00:00', '2026-12-15T10:00:00'),
      ev('CHEGADA', 'CONFIRMADO', '2026-12-16T09:00:00', '2026-12-16T10:00:00'),
    ];
    expect(ocupacaoMaxDoDia(eventos, dia)).toBe(0);
  });
});
