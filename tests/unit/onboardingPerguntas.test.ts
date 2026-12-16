import { describe, expect, it } from 'vitest';
import { PERGUNTAS, faixa, respostasParaPayload, sugereEquipe } from '../../src/pages/onboarding/perguntas';

describe('onboarding: perguntas e payload', () => {
  it('são as 8 perguntas da spec, na ordem', () => {
    expect(PERGUNTAS.map((p) => p.id)).toEqual(['tipo', 'vagas', 'dias', 'horario', 'almoco', 'feriado', 'link', 'pessoas']);
    expect(PERGUNTAS.find((p) => p.id === 'horario')!.outro).toBe('horario');
    expect(PERGUNTAS.find((p) => p.id === 'almoco')!.outro).toBe('faixa');
  });

  it('"Seg–Sáb" e "8h–18h" viram dias SEG_SAB e o horário certo', () => {
    const dias = PERGUNTAS.find((p) => p.id === 'dias')!.opcoes.find((o) => o.rotulo === 'Segunda a sábado')!.valor;
    const horario = PERGUNTAS.find((p) => p.id === 'horario')!.opcoes.find((o) => o.rotulo === '8h às 18h')!.valor;
    expect(respostasParaPayload({ dias, horario })).toEqual({ dias: 'SEG_SAB', horario: { inicio: '08:00', fim: '18:00' } });
  });

  it('pular tudo gera {}', () => {
    expect(respostasParaPayload({})).toEqual({});
  });

  it('sem almoço vai como null; "Às vezes" e "Agora não" não mandam nada', () => {
    expect(respostasParaPayload({ almoco: 'NAO', feriado: 'AS_VEZES', link: 'NAO' })).toEqual({ almoco: null });
    expect(respostasParaPayload({ almoco: faixa('11:30', '12:30'), feriado: 'SIM', link: 'SIM', vagas: '5', tipo: 'ESTETICA' })).toEqual({
      almoco: { inicio: '11:30', fim: '12:30' },
      trabalhar_feriados: true,
      link_publico: true,
      vagas: 5,
      tipo_oficina: 'ESTETICA',
    });
    expect(respostasParaPayload({ feriado: 'NAO' })).toEqual({ trabalhar_feriados: false });
  });

  it('só sugere equipe com 2 ou mais pessoas', () => {
    expect(sugereEquipe({ pessoas: 'SO_EU' })).toBe(false);
    expect(sugereEquipe({})).toBe(false);
    expect(sugereEquipe({ pessoas: 'DE_2_A_5' })).toBe(true);
    expect(sugereEquipe({ pessoas: 'SEIS_OU_MAIS' })).toBe(true);
  });
});
