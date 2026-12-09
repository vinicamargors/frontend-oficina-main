import { describe, expect, it } from 'vitest';
import { descobrirJanelaLembrete, usuarioBatePonto } from '../../src/components/LembretePontoToast';
import { mediaOficinaPorMecanico } from '../../src/pages/equipe/auxiliares';
import type { RegistroPonto, Usuario } from '../../src/types';

function makePonto(tipo: RegistroPonto['tipo'], hora = '08:00:00'): RegistroPonto {
  return {
    id: tipo,
    empresa_id: 'emp-1',
    usuario_id: 'usr-1',
    data: '2026-12-07',
    hora,
    tipo,
    dentro_raio: true,
  };
}

describe('Ponto por cargo/usuário e toasts nas 4 janelas', () => {
  it('DONO e master não batem ponto por padrão, mas aceitam override individual', () => {
    const dono = { id: '1', nome: 'Dono', email: 'd@x.com', cargo: 'DONO', ativo: true } as Usuario;
    const mec = { id: '2', nome: 'Mec', email: 'm@x.com', cargo: 'MECANICO', ativo: true } as Usuario;
    const donoLigado = { ...dono, bate_ponto: true };
    const mecDesligado = { ...mec, bate_ponto: false };

    expect(usuarioBatePonto(dono)).toBe(false);
    expect(usuarioBatePonto(mec)).toBe(true);
    expect(usuarioBatePonto(donoLigado)).toBe(true);
    expect(usuarioBatePonto(mecDesligado)).toBe(false);
  });

  it('dispara lembretes corretos para Entrada, Almoço Saída, Volta do Almoço e Saída', () => {
    const entrada = descobrirJanelaLembrete([], new Date('2026-12-07T08:15:00'));
    expect(entrada?.tipo).toBe('ENTRADA');

    const almocoSaida = descobrirJanelaLembrete([makePonto('ENTRADA', '08:00:00')], new Date('2026-12-07T12:20:00'));
    expect(almocoSaida?.tipo).toBe('ALMOCO_SAIDA');

    const almocoRetorno = descobrirJanelaLembrete(
      [makePonto('ENTRADA', '08:00:00'), makePonto('ALMOCO_SAIDA', '12:05:00')],
      new Date('2026-12-07T13:10:00')
    );
    expect(almocoRetorno?.tipo).toBe('ALMOCO_RETORNO');

    const saida = descobrirJanelaLembrete(
      [
        makePonto('ENTRADA', '08:00:00'),
        makePonto('ALMOCO_SAIDA', '12:05:00'),
        makePonto('ALMOCO_RETORNO', '13:05:00'),
      ],
      new Date('2026-12-07T17:15:00')
    );
    expect(saida?.tipo).toBe('SAIDA');

    const tudoBatido = descobrirJanelaLembrete(
      [
        makePonto('ENTRADA', '08:00:00'),
        makePonto('ALMOCO_SAIDA', '12:05:00'),
        makePonto('ALMOCO_RETORNO', '13:05:00'),
        makePonto('SAIDA', '17:15:00'),
      ],
      new Date('2026-12-07T17:30:00')
    );
    expect(tudoBatido).toBeNull();
  });
});

describe('Média da oficina por mecânico avaliado', () => {
  it('ignora mecânicos sem avaliação (null) e faz média simples dos avaliados', () => {
    const media = mediaOficinaPorMecanico([
      { ativo: true, estrelas_media: 5.0 },
      { ativo: true, estrelas_media: 3.0 },
      { ativo: true, estrelas_media: null },
      { ativo: false, estrelas_media: 1.0 },
    ]);
    expect(media).toBe(4.0);

    expect(mediaOficinaPorMecanico([{ ativo: true, estrelas_media: null }])).toBeNull();
  });
});
