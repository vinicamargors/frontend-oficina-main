import { describe, it, expect } from 'vitest';
import {
  crc16Ccitt,
  extrairCepDoEndereco,
  extrairCidadeDoEndereco,
  gerarPayloadPix,
  normalizarChavePix,
} from '../../src/lib/pix';

describe('gerador EMV BR Code (PIX)', () => {
  it('calcula CRC-16/CCITT-FALSE corretamente para vetor padrão', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');
  });

  it('gera payload BR Code válido com CRC conferido, chave, valor, nome e cidade', () => {
    const payload = gerarPayloadPix({
      chavePix: 'pix@autotec.com.br',
      nomeRecebedor: 'Oficina São José Auto',
      cidadeRecebedor: 'São Paulo',
      valor: 450.5,
      txid: 'os-1234-abcd',
    });

    expect(payload.startsWith('000201')).toBe(true);
    expect(payload).toContain('0014br.gov.bcb.pix');
    expect(payload).toContain('0118pix@autotec.com.br');
    expect(payload).toContain('520400005303986');
    expect(payload).toContain('5406450.50');
    expect(payload).toContain('5802BR');
    expect(payload).toContain('5921OFICINA SAO JOSE AUTO');
    expect(payload).toContain('6009SAO PAULO');
    expect(payload).toContain('0510os1234abcd');

    const semCrc = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(crc).toBe(crc16Ccitt(semCrc));
  });

  it('omite campo de valor (54) quando valor for zero ou ausente', () => {
    const payload = gerarPayloadPix({
      chavePix: '12345678000195',
      nomeRecebedor: 'Autotec',
      cidadeRecebedor: 'Porto Alegre',
      valor: 0,
    });
    expect(payload).not.toContain('5404');
    expect(payload.endsWith(crc16Ccitt(payload.slice(0, -4)))).toBe(true);
  });

  it('normaliza telefone, email, CNPJ e EVP sem perder formato', () => {
    expect(normalizarChavePix('(51) 99999-8888')).toBe('+5551999998888');
    expect(normalizarChavePix('12.345.678/0001-95')).toBe('12345678000195');
    expect(normalizarChavePix('  Financeiro@Oficina.COM  ')).toBe('financeiro@oficina.com');
  });

  it('extrai cidade e CEP de formatos variados de endereço', () => {
    expect(
      extrairCidadeDoEndereco('Av. Paulista, 1000 — Bela Vista — São Paulo/SP — CEP 01310-100')
    ).toBe('São Paulo');
    expect(
      extrairCidadeDoEndereco('Rua das Flores, 50, Centro - Belo Horizonte - MG')
    ).toBe('Belo Horizonte');
    expect(
      extrairCepDoEndereco('Rua das Flores, 50 — Centro — Porto Alegre/RS — CEP 90010-150')
    ).toBe('90010-150');
  });
});
