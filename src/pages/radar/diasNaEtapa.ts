import type { StatusOS } from '../../types';

const DIA_MS = 24 * 60 * 60 * 1000;

export type NivelAtraso = 'ok' | 'atencao' | 'atrasado';

/** Conta períodos completos de 24h (não dias de calendário). Dias inteiros desde `dataISO` (o backend só envia `data_abertura`). Nunca negativo. */
export function diasDesde(dataISO: string, agora: Date = new Date()): number {
  const inicio = new Date(dataISO).getTime();
  if (Number.isNaN(inicio)) return 0;
  return Math.max(0, Math.floor((agora.getTime() - inicio) / DIA_MS));
}

/** Dias na etapa atual: conta de `etapa_alterada_em`; OS sem esse dado (resposta antiga) cai na abertura. */
export function diasNaEtapa(os: { etapa_alterada_em?: string | null; data_abertura: string }, agora: Date = new Date()): number {
  return diasDesde(os.etapa_alterada_em || os.data_abertura, agora);
}

/** Orçamento e Aguardando peça: mais de 3 dias pede atenção, mais de 7 é atraso. */
export function nivelAtraso(status: StatusOS, dias: number): NivelAtraso {
  if (status !== 'ORCAMENTO' && status !== 'AGUARDANDO_PECA') return 'ok';
  if (dias > 7) return 'atrasado';
  if (dias > 3) return 'atencao';
  return 'ok';
}

/** "aberta hoje" / "aberta há 1 dia" / "aberta há N dias". */
export function textoDias(dias: number): string {
  return dias === 0 ? 'aberta hoje' : `aberta há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** "parada hoje" / "parada há 1 dia" / "parada há N dias" (contado desde que a OS entrou na etapa). */
export function textoParada(dias: number): string {
  return dias === 0 ? 'parada hoje' : `parada há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** "parada há 2 dias em Execução": o tempo na etapa atual (o rótulo da etapa vem de quem chama). */
export function textoNaEtapa(dias: number, rotuloEtapa: string): string {
  // "Em execução" já traz o "em": "parada há 1 dia em execução", não "em Em execução"
  const destino = /^em /i.test(rotuloEtapa) ? rotuloEtapa.charAt(0).toLowerCase() + rotuloEtapa.slice(1) : `em ${rotuloEtapa}`;
  return `${textoParada(dias)} ${destino}`;
}
