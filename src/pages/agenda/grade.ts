import type { AgendaConfig, EventoAgenda, StatusEventoAgenda, VisaoAgenda } from '../../types';
import { instanteBR, segmentosDoEvento, type SegmentoEvento } from './datas';

const ENCERRADOS: StatusEventoAgenda[] = ['NAO_COMPARECEU', 'CANCELADO', 'REVOGADO'];
export const encerrado = (e: Pick<EventoAgenda, 'status'>): boolean => ENCERRADOS.includes(e.status);
/** BLOQUEIO e ABERTURA não ocupam vaga: ficam atrás dos carros, na largura toda. */
export const eFundo = (e: Pick<EventoAgenda, 'tipo'>): boolean => e.tipo === 'BLOQUEIO' || e.tipo === 'ABERTURA';
/** Reserva que atravessa o dia (começou antes ou termina depois) ou passa de 6 h: vira um trilho estreito, fora das faixas dos carros. */
export function eTrilho(e: Pick<EventoAgenda, 'tipo' | 'inicio' | 'fim'>, seg: Pick<SegmentoEvento, 'continuaAntes' | 'continuaDepois'>): boolean {
  return e.tipo === 'RESERVA' && (seg.continuaAntes || seg.continuaDepois || instanteBR(e.fim) - instanteBR(e.inicio) > 6 * 3600_000);
}

/** Granularidade da grade (minutos) e altura de cada faixa dela (rem). */
export const SLOT_MIN = 30;
export const SLOT_REM = 2.5;

const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dois = (n: number) => String(n).padStart(2, '0');

/** `AAAA-MM-DD` -> Date ao meio-dia local (sem virar de dia por fuso). */
export const dataDeISO = (iso: string): Date => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)), 12);

export const diaDaSemana = (iso: string): number => dataDeISO(iso).getDay();
export const rotuloCurto = (iso: string): string => `${DIAS_CURTOS[diaDaSemana(iso)]} ${dataDeISO(iso).getDate()}`;
export const rotuloLongo = (iso: string): string => `${DIAS_LONGOS[diaDaSemana(iso)]}, ${dataDeISO(iso).getDate()} de ${MESES[dataDeISO(iso).getMonth()]}`;
export const diaEMes = (iso: string): string => `${dataDeISO(iso).getDate()} de ${MESES[dataDeISO(iso).getMonth()]}`;
export const hhmm = (min: number): string => `${dois(Math.floor(min / 60))}:${dois(min % 60)}`;
const paraMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
const FMT_HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Dia (`AAAA-MM-DD`) e hora (`HH:MM`) de Brasília de um ISO do backend. */
export const diaBR = (iso: string): string => FMT_DIA.format(instanteBR(iso));
export const horaBR = (iso: string): string => FMT_HORA.format(instanteBR(iso));

/** Minutos desde 00:00 de agora em Brasília. */
export function minutosAgoraBR(agora: Date = new Date()): number {
  const [h, m] = FMT_HORA.format(agora).split(':').map(Number);
  return h * 60 + m;
}

/** "Quarta, 16 de dezembro" | "14–18 de dezembro" | "Dezembro de 2026". `dias` é o que a visão mostra; `referencia`, o dia âncora. */
export function tituloDaVisao(visao: VisaoAgenda, referencia: string, dias: string[]): string {
  if (visao === 'dia') return rotuloLongo(referencia);
  if (visao === 'mes') {
    const d = dataDeISO(referencia);
    return `${MESES[d.getMonth()][0].toUpperCase()}${MESES[d.getMonth()].slice(1)} de ${d.getFullYear()}`;
  }
  const a = dataDeISO(dias[0]);
  const b = dataDeISO(dias[dias.length - 1]);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} de ${MESES[b.getMonth()]}`
    : `${a.getDate()} de ${MESES[a.getMonth()].slice(0, 3)} – ${b.getDate()} de ${MESES[b.getMonth()].slice(0, 3)}`;
}

/**
 * Horas da grade: da abertura mais cedo ao fechamento mais tarde dos dias visíveis (padrão 08:00–18:00).
 * Só carro ativo (CHEGADA/RESERVA confirmada ou chegou) e ABERTURA fora do expediente esticam a grade; BLOQUEIO e eventos
 * encerrados são recortados nela e nunca a alargam. Só as pontas reais contam: a continuação de um evento de vários dias não estica nada.
 */
export function faixaDeHoras(dias: string[], config: AgendaConfig | null, eventos: Pick<EventoAgenda, 'inicio' | 'fim' | 'tipo' | 'status'>[]): { iniMin: number; fimMin: number } {
  let ini = Infinity;
  let fim = -Infinity;
  for (const d of dias) {
    const g = config?.grade_semanal[String(diaDaSemana(d))];
    if (g?.ativo && g.inicio && g.fim) {
      ini = Math.min(ini, paraMin(g.inicio));
      fim = Math.max(fim, paraMin(g.fim));
    }
  }
  if (ini === Infinity) [ini, fim] = [480, 1080];
  for (const e of eventos) {
    if (e.tipo === 'BLOQUEIO' || encerrado(e)) continue;
    for (const d of dias) {
      const s = segmentosDoEvento(e, d);
      if (!s) continue;
      if (!s.continuaAntes) ini = Math.min(ini, s.topoMin);
      if (!s.continuaDepois) fim = Math.max(fim, s.topoMin + s.alturaMin);
    }
  }
  return { iniMin: Math.floor(ini / SLOT_MIN) * SLOT_MIN, fimMin: Math.ceil(fim / SLOT_MIN) * SLOT_MIN };
}

/** Faixas fechadas do dia em minutos: expediente (fora dele) e almoço. `null` = sem configuração. */
export function expedienteDoDia(dia: string, config: AgendaConfig | null, feriado?: { aberto: boolean }): { aberto: boolean; inicio: number; fim: number; almoco: [number, number] | null } | null {
  const g = config?.grade_semanal[String(diaDaSemana(dia))];
  if (!g) return null;
  // feriado sem "trabalhar neste feriado" fecha o dia inteiro (igual ao backend)
  const fechaFeriado = !!feriado && !feriado.aberto && !config?.trabalhar_feriados;
  if (fechaFeriado || !g.ativo || !g.inicio || !g.fim) return { aberto: false, inicio: 0, fim: 0, almoco: null };
  return { aberto: true, inicio: paraMin(g.inicio), fim: paraMin(g.fim), almoco: g.almoco_inicio && g.almoco_fim ? [paraMin(g.almoco_inicio), paraMin(g.almoco_fim)] : null };
}

/**
 * Lado a lado dos eventos que se sobrepõem no dia: cada um ganha `faixa` (0..) e o total de faixas do seu grupo
 * (eventos que se tocam em cadeia dividem a largura igualmente).
 */
export function empacotarFaixas<T extends { topo: number; fim: number }>(itens: T[]): (T & { faixa: number; faixas: number })[] {
  const ordenados = [...itens].sort((a, b) => a.topo - b.topo || b.fim - a.fim);
  const saida: (T & { faixa: number; faixas: number })[] = [];
  let grupo: (T & { faixa: number; faixas: number })[] = [];
  let fimFaixas: number[] = [];
  let fimGrupo = -Infinity;
  const fecha = () => {
    for (const g of grupo) g.faixas = fimFaixas.length;
    grupo = [];
    fimFaixas = [];
  };
  for (const item of ordenados) {
    if (item.topo >= fimGrupo) fecha();
    let faixa = fimFaixas.findIndex((f) => f <= item.topo);
    if (faixa < 0) faixa = fimFaixas.length;
    fimFaixas[faixa] = item.fim;
    fimGrupo = Math.max(fimGrupo, item.fim);
    const novo = { ...item, faixa, faixas: 1 };
    grupo.push(novo);
    saida.push(novo);
  }
  fecha();
  return saida;
}

/** Eventos que tocam o dia, com a parte que cai nele, em ordem de horário. */
export function eventosDoDia(eventos: EventoAgenda[], dia: string): { evento: EventoAgenda; seg: SegmentoEvento }[] {
  return eventos
    .flatMap((evento) => {
      const seg = segmentosDoEvento(evento, dia);
      return seg ? [{ evento, seg }] : [];
    })
    .sort((a, b) => a.seg.topoMin - b.seg.topoMin);
}

/**
 * Depois do "chegou" a chegada fica encurtada até a hora em que o carro chegou e uma RESERVA da mesma OS segura a vaga:
 * mostra só a reserva, para o mesmo carro não aparecer duas vezes.
 */
export function semChegadaDuplicada<T extends Pick<EventoAgenda, 'tipo' | 'status' | 'os_id'>>(eventos: T[]): T[] {
  const comReserva = new Set(eventos.filter((e) => e.tipo === 'RESERVA' && !encerrado(e) && e.os_id).map((e) => e.os_id));
  return eventos.filter((e) => !(e.tipo === 'CHEGADA' && e.status === 'CHEGOU' && e.os_id && comReserva.has(e.os_id)));
}
