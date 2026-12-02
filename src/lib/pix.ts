// Gerador de payload PIX estático no padrão EMV / BR Code do Banco Central.

const utf8ByteLength = (texto: string): number => new TextEncoder().encode(texto).length;

const tlv = (id: string, valor: string): string =>
  `${id}${String(utf8ByteLength(valor)).padStart(2, '0')}${valor}`;

const limparTextoEmv = (texto: string, maxLen: number, fallback: string): string => {
  const ascii = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  return (ascii || fallback).slice(0, maxLen).trim() || fallback;
};

const cpfValido = (digitos: string): boolean => {
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += Number(digitos[i]) * (10 - i);
  let r1 = (soma * 10) % 11;
  if (r1 === 10) r1 = 0;
  if (r1 !== Number(digitos[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += Number(digitos[i]) * (11 - i);
  let r2 = (soma * 10) % 11;
  if (r2 === 10) r2 = 0;
  return r2 === Number(digitos[10]);
};

export const normalizarChavePix = (chaveBruta: string): string => {
  const s = chaveBruta.trim();
  if (!s) return '';
  if (s.includes('@')) return s.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    return s.toLowerCase();
  }
  const digitos = s.replace(/\D/g, '');
  if (!digitos) return s;
  if (s.startsWith('+')) return `+${digitos}`;
  if (digitos.length === 14) return digitos;
  if (digitos.length === 11) {
    // Celular com DDD geralmente traz parenteses/espaco; se nao for CPF valido, trata como +55.
    if (/[()\s]/.test(s) || !cpfValido(digitos)) {
      return `+55${digitos}`;
    }
    return digitos;
  }
  if (digitos.length === 10) return `+55${digitos}`;
  return s;
};

export const extrairCidadeDoEndereco = (endereco?: string | null): string => {
  if (!endereco || !endereco.trim()) return '';
  const semCep = endereco.replace(/,?\s*(?:—|-)?\s*CEP\s*\d{5}-?\d{3}.*$/i, '').trim();
  const comUf = semCep.match(/([^,—\-/]+?)\s*(?:\/|-)\s*[A-Za-z]{2}\s*$/);
  if (comUf?.[1]) return comUf[1].trim();
  const partes = semCep
    .split(/[—,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (partes.length === 0) return '';
  const ultima = partes[partes.length - 1];
  return ultima.replace(/\s*(?:\/|-)\s*[A-Za-z]{2}$/, '').trim();
};

export const extrairCepDoEndereco = (endereco?: string | null): string => {
  if (!endereco) return '';
  const m = endereco.match(/\b(\d{5})-?(\d{3})\b/);
  return m ? `${m[1]}-${m[2]}` : '';
};

export const crc16Ccitt = (payload: string): string => {
  const bytes = new TextEncoder().encode(payload);
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

export interface DadosPayloadPix {
  chavePix: string;
  nomeRecebedor?: string | null;
  cidadeRecebedor?: string | null;
  valor?: number | null;
  txid?: string | null;
}

export const gerarPayloadPix = ({
  chavePix,
  nomeRecebedor,
  cidadeRecebedor,
  valor,
  txid,
}: DadosPayloadPix): string => {
  const chave = normalizarChavePix(chavePix);
  if (!chave) return '';

  const mai = tlv('00', 'br.gov.bcb.pix') + tlv('01', chave);
  const nome = limparTextoEmv(nomeRecebedor || '', 25, 'MECANIFY OFICINA');
  const cidade = limparTextoEmv(cidadeRecebedor || '', 15, 'SAO PAULO');
  const ref = (txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';

  const partes = [
    tlv('00', '01'),
    tlv('26', mai),
    tlv('52', '0000'),
    tlv('53', '986'),
  ];

  if (typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    partes.push(tlv('54', valor.toFixed(2)));
  }

  partes.push(
    tlv('58', 'BR'),
    tlv('59', nome),
    tlv('60', cidade),
    tlv('62', tlv('05', ref)),
  );

  const semCrc = `${partes.join('')}6304`;
  return `${semCrc}${crc16Ccitt(semCrc)}`;
};
