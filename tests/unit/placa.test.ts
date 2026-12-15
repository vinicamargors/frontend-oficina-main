import { describe, expect, it } from 'vitest';
import { formatarPlaca, tipoPlaca } from '../../src/components/ui/PlateChip';

describe('placa', () => {
  it('Mercosul: sem hífen, mesmo se veio com hífen ou minúscula', () => {
    expect(tipoPlaca('fuk-2f55')).toBe('mercosul');
    expect(formatarPlaca('FUK-2F55')).toBe('FUK2F55');
  });
  it('antiga (4 números): com hífen na tela', () => {
    expect(tipoPlaca('DOS2455')).toBe('antiga');
    expect(formatarPlaca('dos 2455')).toBe('DOS-2455');
  });
  it('fora do padrão: não inventa máscara', () => {
    expect(tipoPlaca('QSD7A70B')).toBeNull();
    expect(tipoPlaca('ABC12')).toBeNull();
  });
});
