import { describe, expect, it } from 'vitest';
import { diasDesde, diasNaEtapa, nivelAtraso, textoNaEtapa } from '../../src/pages/radar/diasNaEtapa';

describe('diasDesde', () => {
  it('conta dias inteiros completos desde a abertura', () => {
    expect(diasDesde('2026-11-07T10:00:00Z', new Date('2026-11-10T09:00:00Z'))).toBe(2);
  });
  it('conta períodos completos de 24h, não dias de calendário', () => {
    const agora = new Date('2026-11-10T12:00:00Z');
    expect(diasDesde('2026-11-09T12:00:00Z', agora)).toBe(1);
    expect(diasDesde('2026-11-09T12:00:01Z', agora)).toBe(0);
    expect(diasDesde('2026-11-07T12:00:00Z', agora)).toBe(3);
    expect(diasDesde('2026-11-06T12:00:00Z', agora)).toBe(4);
  });
  it('nunca fica negativo nem quebra com data inválida', () => {
    expect(diasDesde('2026-11-12T10:00:00Z', new Date('2026-11-10T09:00:00Z'))).toBe(0);
    expect(diasDesde('lixo', new Date('2026-11-10T09:00:00Z'))).toBe(0);
  });
});

describe('nivelAtraso', () => {
  it('Aguardando peça: mais de 3 dias é atenção, mais de 7 é atrasado', () => {
    expect(nivelAtraso('AGUARDANDO_PECA', 3)).toBe('ok');
    expect(nivelAtraso('AGUARDANDO_PECA', 4)).toBe('atencao');
    expect(nivelAtraso('AGUARDANDO_PECA', 7)).toBe('atencao');
    expect(nivelAtraso('AGUARDANDO_PECA', 8)).toBe('atrasado');
  });
  it('Orçamento segue a mesma regra', () => {
    expect(nivelAtraso('ORCAMENTO', 4)).toBe('atencao');
    expect(nivelAtraso('ORCAMENTO', 9)).toBe('atrasado');
  });
  it('outras etapas são sempre ok', () => {
    expect(nivelAtraso('EXECUCAO', 30)).toBe('ok');
    expect(nivelAtraso('FINALIZADO', 30)).toBe('ok');
    expect(nivelAtraso('PAGO', 30)).toBe('ok');
  });
});

describe('tempo na etapa', () => {
  const agora = new Date('2026-11-20T12:00:00Z');
  it('conta da mudança de etapa, não da abertura', () => {
    // aberta há 10 dias, mudou de etapa há 1 dia
    expect(diasNaEtapa({ data_abertura: '2026-11-10T12:00:00Z', etapa_alterada_em: '2026-11-19T12:00:00Z' }, agora)).toBe(1);
  });
  it('sem etapa_alterada_em (resposta antiga) cai na abertura', () => {
    expect(diasNaEtapa({ data_abertura: '2026-11-10T12:00:00Z' }, agora)).toBe(10);
    expect(diasNaEtapa({ data_abertura: '2026-11-10T12:00:00Z', etapa_alterada_em: null }, agora)).toBe(10);
  });
  it('a pílula usa o tempo na etapa: aberta há 10 dias mas parada há 1 não é atrasada', () => {
    const os = { data_abertura: '2026-11-10T12:00:00Z', etapa_alterada_em: '2026-11-19T12:00:00Z' };
    expect(nivelAtraso('AGUARDANDO_PECA', diasNaEtapa(os, agora))).toBe('ok');
    expect(nivelAtraso('AGUARDANDO_PECA', diasDesde(os.data_abertura, agora))).toBe('atrasado');
  });
  it('o texto diz há quanto tempo e em qual etapa', () => {
    expect(textoNaEtapa(0, 'Orçamento')).toBe('parada hoje em Orçamento');
    expect(textoNaEtapa(1, 'Em execução')).toBe('parada há 1 dia em execução');
    expect(textoNaEtapa(3, 'Finalizado')).toBe('parada há 3 dias em Finalizado');
  });
});
