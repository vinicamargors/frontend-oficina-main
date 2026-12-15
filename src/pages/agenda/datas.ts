import { dataLocalISO } from '../../lib/data';
import type { VisaoAgenda } from '../../types';

const DIA_MIN = 1440;

const somaDias = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const lista = (de: Date, n: number): string[] => Array.from({ length: n }, (_, i) => dataLocalISO(somaDias(de, i)));

/**
 * Dias que a visão mostra e o período a pedir ao calendário. Semana começa na segunda (domingo fica no fim);
 * o mês é sempre a grade completa domingo a sábado (as opções +Sáb/+Dom valem só para a semana).
 */
export function intervaloDaVisao(
  visao: VisaoAgenda,
  referencia: Date,
  exibirSab: boolean,
  exibirDom: boolean
): { inicio: string; fim: string; dias: string[] } {
  const ref = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate(), 12);
  let dias: string[];
  if (visao === 'dia') {
    dias = [dataLocalISO(ref)];
  } else if (visao === 'semana') {
    const segunda = somaDias(ref, -((ref.getDay() + 6) % 7));
    const semana = lista(segunda, 7); // seg..dom
    dias = semana.filter((_, i) => i < 5 || (i === 5 && exibirSab) || (i === 6 && exibirDom));
  } else {
    const primeiro = new Date(ref.getFullYear(), ref.getMonth(), 1, 12);
    const ultimo = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 12);
    const domingo = somaDias(primeiro, -primeiro.getDay());
    dias = lista(domingo, Math.ceil((primeiro.getDay() + ultimo.getDate()) / 7) * 7);
  }
  return { inicio: dias[0], fim: dias[dias.length - 1], dias };
}

export interface SegmentoEvento {
  /** Minutos desde 00:00 do dia. */
  topoMin: number;
  alturaMin: number;
  continuaAntes: boolean;
  continuaDepois: boolean;
}

const BR = 'America/Sao_Paulo';
const TEM_FUSO = /(Z|[+-]\d{2}:?\d{2})$/;

/** Instante de um ISO do backend. Sem fuso no texto = horário de Brasília (-03:00, sem horário de verão desde 2019). */
export const instanteBR = (iso: string): number => Date.parse(TEM_FUSO.test(iso) ? iso : `${iso}-03:00`);

/** "Hoje" no calendário de Brasília como Date cujos campos locais (ano/mês/dia) são o dia de Brasília; para `intervaloDaVisao`. */
export function hojeBR(agora: Date = new Date()): Date {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: BR }).format(agora).split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

/**
 * Parte do evento que cai em `dia` (`AAAA-MM-DD`, dia de Brasília), ou null se não toca o dia.
 * Evento de vários dias vira barra contínua. Não depende do fuso do navegador.
 */
export function segmentosDoEvento(
  evento: { inicio: string; fim: string },
  dia: string
): SegmentoEvento | null {
  const abre = Date.parse(`${dia}T00:00:00-03:00`);
  const fecha = abre + DIA_MIN * 60000;
  const ini = instanteBR(evento.inicio);
  const fim = instanteBR(evento.fim);
  if (ini >= fecha || fim <= abre) return null;
  const topoMin = Math.max(0, Math.round((ini - abre) / 60000));
  const fimMin = Math.min(DIA_MIN, Math.round((fim - abre) / 60000));
  return { topoMin, alturaMin: fimMin - topoMin, continuaAntes: ini < abre, continuaDepois: fim > fecha };
}

const OCUPA_VAGA = new Set(['CHEGADA', 'RESERVA']);
const STATUS_ATIVO = new Set(['CONFIRMADO', 'CHEGOU']);

/** Máximo de carros simultâneos (CHEGADA/RESERVA confirmadas ou chegadas) no dia: o "3/4" do cabeçalho. */
export function ocupacaoMaxDoDia(
  eventos: { tipo: string; status: string; inicio: string; fim: string }[],
  dia: string
): number {
  const pontos: [number, number][] = [];
  for (const e of eventos) {
    if (!OCUPA_VAGA.has(e.tipo) || !STATUS_ATIVO.has(e.status)) continue;
    const s = segmentosDoEvento(e, dia);
    if (s) pontos.push([s.topoMin, 1], [s.topoMin + s.alturaMin, -1]);
  }
  // no mesmo minuto, quem termina sai antes de quem começa entrar
  pontos.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let atual = 0;
  let max = 0;
  for (const [, delta] of pontos) max = Math.max(max, (atual += delta));
  return max;
}
