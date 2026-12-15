import { instanteBR } from './datas';
import { diaBR, horaBR } from './grade';

/** `AAAA-MM-DD` + `HH:MM` (relógio de Brasília) -> ISO com fuso, o que o backend recebe. */
export const isoBR = (dia: string, hora: string): string => `${dia}T${hora.slice(0, 5)}:00-03:00`;

/** Soma minutos a um ISO e devolve o instante em UTC (o backend aceita qualquer fuso). */
export const maisMinutos = (iso: string, min: number): string => new Date(instanteBR(iso) + min * 60_000).toISOString();

/** Dia seguinte (`AAAA-MM-DD`) de um dia de calendário, sem depender do fuso do navegador. */
export const diaSeguinte = (dia: string): string => diaBR(new Date(Date.parse(`${dia}T12:00:00-03:00`) + 86_400_000).toISOString());

export { diaBR, horaBR };
