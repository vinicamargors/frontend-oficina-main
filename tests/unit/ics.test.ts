import { describe, expect, it } from 'vitest';
import { gerarIcs } from '../../src/pages/agendar/ics';

describe('gerarIcs', () => {
  it('converte 10:00 de Brasília para UTC', () => {
    const ics = gerarIcs({ titulo: 'Oficina A', inicio: '2026-12-16T10:00:00-03:00', fim: '2026-12-16T11:00:00-03:00' });
    expect(ics).toContain('DTSTART:20261216T130000Z');
    expect(ics).toContain('DTEND:20261216T140000Z');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
  });

  it('escapa vírgula, ponto e vírgula e quebra de linha', () => {
    const ics = gerarIcs({ titulo: 'Troca; de óleo, filtro', inicio: '2026-12-16T10:00:00-03:00', fim: '2026-12-16T11:00:00-03:00', descricao: 'linha 1\nlinha 2' });
    expect(ics).toContain('SUMMARY:Troca\; de óleo\\, filtro');
    expect(ics).toContain('DESCRIPTION:linha 1\\nlinha 2');
  });
});
