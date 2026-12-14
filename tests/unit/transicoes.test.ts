import { describe, expect, it } from 'vitest';
import { podeIr, TRANSICOES, ETAPAS_OS } from '../../src/pages/ordens/etapas';
import { destinosDe, ehEtapaDoQuadro, ETAPAS_QUADRO } from '../../src/pages/radar/mover';
import { ABERTAS } from '../../src/pages/radar/antigas';
import { STATUS_OS } from '../../src/components/ui/status';

// Mesmas tabelas de backend-oficina-main/tests/test_transicoes_os.py: se uma mudar, a outra tem de mudar.
const PERMITIDAS: [string, string][] = [
  ['ORCAMENTO', 'EXECUCAO'], ['ORCAMENTO', 'AGUARDANDO_PECA'], ['ORCAMENTO', 'ORCAMENTO_RECUSADO'],
  ['AGUARDANDO_PECA', 'EXECUCAO'],
  ['EXECUCAO', 'AGUARDANDO_PECA'], ['EXECUCAO', 'FINALIZADO'],
  ['FINALIZADO', 'PAGO'],
  ['ORCAMENTO_RECUSADO', 'ORCAMENTO'],
];
const PROIBIDAS: [string, string][] = [
  ['ORCAMENTO', 'FINALIZADO'], ['ORCAMENTO', 'PAGO'],
  ['AGUARDANDO_PECA', 'FINALIZADO'], ['AGUARDANDO_PECA', 'ORCAMENTO'], ['AGUARDANDO_PECA', 'ORCAMENTO_RECUSADO'],
  ['EXECUCAO', 'ORCAMENTO'], ['EXECUCAO', 'ORCAMENTO_RECUSADO'], ['EXECUCAO', 'PAGO'],
  ['FINALIZADO', 'EXECUCAO'], ['FINALIZADO', 'ORCAMENTO'], ['FINALIZADO', 'AGUARDANDO_PECA'], ['FINALIZADO', 'ORCAMENTO_RECUSADO'],
  ['PAGO', 'FINALIZADO'], ['PAGO', 'EXECUCAO'], ['PAGO', 'ORCAMENTO'],
  ['ORCAMENTO_RECUSADO', 'EXECUCAO'], ['ORCAMENTO_RECUSADO', 'AGUARDANDO_PECA'], ['ORCAMENTO_RECUSADO', 'FINALIZADO'], ['ORCAMENTO_RECUSADO', 'PAGO'],
];

describe('matriz de transições (espelho do backend)', () => {
  it.each(PERMITIDAS)('%s → %s é permitida', (de, para) => {
    expect(podeIr(de as never, para as never)).toBe(true);
  });
  it.each(PROIBIDAS)('%s → %s é proibida', (de, para) => {
    expect(podeIr(de as never, para as never)).toBe(false);
  });
  it('mesmo status não é uma mudança', () => {
    expect(podeIr('EXECUCAO', 'EXECUCAO')).toBe(false);
  });
  it('todo status conhecido tem linha na matriz e rótulo', () => {
    expect(Object.keys(TRANSICOES).sort()).toEqual(Object.keys(STATUS_OS).sort());
  });
});

describe('orçamento recusado fora do pátio', () => {
  it('não é etapa do passo a passo nem coluna do quadro nem "aberta" do Radar', () => {
    expect(ETAPAS_OS).not.toContain('ORCAMENTO_RECUSADO');
    expect(ETAPAS_QUADRO).not.toContain('ORCAMENTO_RECUSADO');
    expect(ABERTAS).not.toContain('ORCAMENTO_RECUSADO');
    expect(ehEtapaDoQuadro('ORCAMENTO_RECUSADO')).toBe(false);
  });
  it('o quadro só oferece destinos que a matriz permite', () => {
    expect(destinosDe('ORCAMENTO')).toEqual(['AGUARDANDO_PECA', 'EXECUCAO']);
    expect(destinosDe('AGUARDANDO_PECA')).toEqual(['EXECUCAO']);
    expect(destinosDe('EXECUCAO')).toEqual(['AGUARDANDO_PECA', 'FINALIZADO']);
    expect(destinosDe('FINALIZADO')).toEqual([]);
    expect(destinosDe('ORCAMENTO_RECUSADO')).toEqual([]);
  });
});
