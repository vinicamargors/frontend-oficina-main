import type { OnboardingRespostas, TipoOficina } from '../../types';

export type PerguntaId = 'tipo' | 'vagas' | 'dias' | 'horario' | 'almoco' | 'feriado' | 'link' | 'pessoas';
export interface Opcao {
  rotulo: string;
  valor: string;
}
export interface Pergunta {
  id: PerguntaId;
  titulo: string;
  dica?: string;
  opcoes: Opcao[];
  /** "Outro" abre dois campos de hora: `horario` (expediente) ou `faixa` (almoço). */
  outro?: 'horario' | 'faixa';
}

/** Valor de faixa: `HH:MM-HH:MM`. */
export const faixa = (inicio: string, fim: string) => `${inicio}-${fim}`;

export const PERGUNTAS: Pergunta[] = [
  {
    id: 'tipo',
    titulo: 'Que tipo de oficina é a sua?',
    dica: 'Deixamos os atendimentos e as categorias de estoque do seu ramo prontos. Dá para mudar depois.',
    opcoes: [
      { rotulo: 'Mecânica', valor: 'MECANICA' },
      { rotulo: 'Funilaria e pintura', valor: 'FUNILARIA' },
      { rotulo: 'Estética automotiva', valor: 'ESTETICA' },
      { rotulo: 'Elétrica', valor: 'ELETRICA' },
      { rotulo: 'Várias dessas', valor: 'VARIAS' },
    ],
  },
  {
    id: 'vagas',
    titulo: 'Quantos carros cabem ao mesmo tempo?',
    dica: 'Elevadores e baias. A agenda usa esse número para saber quando está lotada.',
    opcoes: [
      { rotulo: '1', valor: '1' },
      { rotulo: '2', valor: '2' },
      { rotulo: '3', valor: '3' },
      { rotulo: '4', valor: '4' },
      { rotulo: '5 ou mais', valor: '5' },
    ],
  },
  {
    id: 'dias',
    titulo: 'Em quais dias a oficina funciona?',
    opcoes: [
      { rotulo: 'Segunda a sexta', valor: 'SEG_SEX' },
      { rotulo: 'Segunda a sábado', valor: 'SEG_SAB' },
      { rotulo: 'Todos os dias', valor: 'TODOS' },
    ],
  },
  {
    id: 'horario',
    titulo: 'Qual é o horário de funcionamento?',
    opcoes: [
      { rotulo: '7h às 17h', valor: faixa('07:00', '17:00') },
      { rotulo: '8h às 18h', valor: faixa('08:00', '18:00') },
    ],
    outro: 'horario',
  },
  {
    id: 'almoco',
    titulo: 'Fecha para o almoço?',
    dica: 'Nesse intervalo a agenda não marca carros.',
    opcoes: [
      { rotulo: 'Sim, das 12h às 13h', valor: faixa('12:00', '13:00') },
      { rotulo: 'Não fecha', valor: 'NAO' },
    ],
    outro: 'faixa',
  },
  {
    id: 'feriado',
    titulo: 'Vocês trabalham em feriado?',
    dica: 'Feriado fecha o dia na agenda, a não ser que você escolha trabalhar naquele dia.',
    opcoes: [
      { rotulo: 'Não', valor: 'NAO' },
      { rotulo: 'Sim', valor: 'SIM' },
      { rotulo: 'Às vezes', valor: 'AS_VEZES' },
    ],
  },
  {
    id: 'link',
    titulo: 'Seus clientes vão agendar por um link?',
    dica: 'Eles escolhem só entre os horários livres e o agendamento já nasce confirmado.',
    opcoes: [
      { rotulo: 'Sim, quero o link', valor: 'SIM' },
      { rotulo: 'Agora não', valor: 'NAO' },
    ],
  },
  {
    id: 'pessoas',
    titulo: 'Quantas pessoas vão usar o sistema?',
    opcoes: [
      { rotulo: 'Só eu', valor: 'SO_EU' },
      { rotulo: '2 a 5', valor: 'DE_2_A_5' },
      { rotulo: '6 ou mais', valor: 'SEIS_OU_MAIS' },
    ],
  },
];

export type Respostas = Partial<Record<PerguntaId, string>>;

const lerFaixa = (v: string) => {
  const [inicio, fim] = v.split('-');
  return { inicio, fim };
};

/** Pergunta pulada fica de fora: a oficina mantém o padrão. "Sem almoço" é `almoco: null` (diferente de não responder). */
export function respostasParaPayload(r: Respostas): OnboardingRespostas {
  const p: OnboardingRespostas = {};
  if (r.tipo) p.tipo_oficina = r.tipo as TipoOficina;
  if (r.vagas) p.vagas = Number(r.vagas);
  if (r.dias) p.dias = r.dias as OnboardingRespostas['dias'];
  if (r.horario) p.horario = lerFaixa(r.horario);
  if (r.almoco) p.almoco = r.almoco === 'NAO' ? null : lerFaixa(r.almoco);
  if (r.feriado === 'SIM') p.trabalhar_feriados = true;
  else if (r.feriado === 'NAO') p.trabalhar_feriados = false;
  if (r.link === 'SIM') p.link_publico = true;
  return p;
}

/** Mais de uma pessoa: o fim do onboarding sugere convidar a equipe. */
export const sugereEquipe = (r: Respostas) => r.pessoas === 'DE_2_A_5' || r.pessoas === 'SEIS_OU_MAIS';
