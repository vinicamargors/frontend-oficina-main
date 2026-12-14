import { describe, expect, it } from 'vitest';
import { chaveAcessoValida, payloadNotaCompra, problemaNota, NOTA_VAZIA, FISCAL_VAZIO } from '../../src/components/DadosFiscaisPeca';
import { lerCsvLote } from '../../src/components/ModalEstoqueLote';

const CHAVE = '35241211222333000181550010000000011000000006';

describe('nota de compra digitada', () => {
  it('valida o DV da chave de acesso', () => {
    expect(chaveAcessoValida(CHAVE)).toBe(true);
    expect(chaveAcessoValida('3524 1211 2223 3300 0181 5500 1000 0000 0110 0000 0006')).toBe(true);
    expect(chaveAcessoValida(CHAVE.slice(0, 43) + '7')).toBe(false);
    expect(chaveAcessoValida('1'.repeat(44))).toBe(false);
  });

  it('aponta o primeiro campo faltando', () => {
    expect(problemaNota({ ...NOTA_VAZIA, chave: CHAVE })).toMatch(/número/);
    expect(problemaNota({ chave: CHAVE, numero: '1', serie: '1', cnpj: '11.222.333/0001-81', fornecedor: 'F', data: '2026-12-10' })).toBeNull();
  });

  it('monta o payload do endpoint de importação com total pelo custo', () => {
    const p = payloadNotaCompra(
      { chave: CHAVE, numero: '1', serie: '', cnpj: '11.222.333/0001-81', fornecedor: 'F', data: '2026-12-10' },
      [{ nome: ' Pastilha ', categoria: 'PECAS', codigo: '', quantidade: 2, custo: 10.5, venda: 20, minimo: 5, fiscal: { ...FISCAL_VAZIO, ncm: '8708.30.90' } }]
    );
    expect(p.fornecedor_cnpj).toBe('11222333000181');
    expect(p.serie).toBe('1');
    expect(p.valor_total).toBe(21);
    expect(p.itens[0]).toMatchObject({ nome: 'Pastilha', ncm: '87083090', codigo: null, quantidade: 2 });
  });
});

describe('CSV do lote', () => {
  it('lê ; e tab, ignora cabeçalho e linhas sem nome', () => {
    const l = lerCsvLote('nome;codigo;quantidade\nFiltro;F1;3;10;20;84212300\n\t\nVela\tV1\t4');
    expect(l.map((x) => x.nome)).toEqual(['Filtro', 'Vela']);
    expect(l[0].fiscal.ncm).toBe('84212300');
    expect(l[0].abrirFiscal).toBe(true);
    expect(l[1].quantidade).toBe('4');
  });

  it('mantém vírgula decimal com ; e com tab, e nome entre aspas com vírgula', () => {
    expect(lerCsvLote('Filtro;F1;3;10,50;20,00;84212300')[0]).toMatchObject({ custo: '10,50', venda: '20,00', fiscal: { ncm: '84212300' } });
    expect(lerCsvLote('Filtro\tF1\t3\t10,50\t20')[0]).toMatchObject({ custo: '10,50', venda: '20' });
    expect(lerCsvLote('"Filtro de óleo, Fram",F1,2')[0]).toMatchObject({ nome: 'Filtro de óleo, Fram', quantidade: '2' });
  });
});
