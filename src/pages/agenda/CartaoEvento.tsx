import type { CSSProperties } from 'react';
import { CircleCheck } from 'lucide-react';
import { formatarPlaca } from '../../components/ui';
import type { EventoAgenda, StatusEventoAgenda } from '../../types';
import { diaBR, horaBR, rotuloCurto } from './grade';

const ENCERRADOS: StatusEventoAgenda[] = ['NAO_COMPARECEU', 'CANCELADO', 'REVOGADO'];
const ROTULO_STATUS: Record<StatusEventoAgenda, string> = {
  CONFIRMADO: 'confirmado',
  CHEGOU: 'chegou',
  NAO_COMPARECEU: 'não compareceu',
  CANCELADO: 'cancelado',
  REVOGADO: 'revogado',
};

export const encerrado = (e: Pick<EventoAgenda, 'status'>): boolean => ENCERRADOS.includes(e.status);
/** BLOQUEIO e ABERTURA não ocupam vaga: ficam atrás dos carros, na largura toda. */
export const eFundo = (e: Pick<EventoAgenda, 'tipo'>): boolean => e.tipo === 'BLOQUEIO' || e.tipo === 'ABERTURA';

/** Cores por situação: Confirmado `info`, Chegou `success`, Reserva `brand`, encerrados `ink-subtle` riscado, Bloqueio `muted` tracejado. */
export function classesDoEvento(e: Pick<EventoAgenda, 'tipo' | 'status'>): string {
  if (encerrado(e)) return 'bg-muted text-ink-subtle line-through border-ink-subtle';
  if (e.tipo === 'BLOQUEIO') return 'bg-muted text-ink-muted border-dashed border-line-strong';
  if (e.tipo === 'ABERTURA') return 'bg-brand/10 text-ink border-dashed border-brand-ink';
  if (e.tipo === 'RESERVA') return 'bg-brand/15 text-ink border-brand';
  return e.status === 'CHEGOU' ? 'bg-success/15 text-ink border-success' : 'bg-info/15 text-ink border-info';
}

/** Nome curto do evento para pílulas e rótulos: motivo do bloqueio, cliente ou carro da reserva. */
export function nomeDoEvento(e: EventoAgenda): string {
  if (e.tipo === 'BLOQUEIO') return e.motivo || 'Bloqueio';
  if (e.tipo === 'ABERTURA') return e.motivo || 'Aberto';
  if (e.tipo === 'RESERVA') return `Reserva${e.carro ? ` · ${e.carro}` : ''}`;
  return e.cliente_nome || e.carro || 'Chegada';
}

/** Quando o evento acontece, por extenso para leitor de tela: "das 09:00 às 10:00" ou "de Seg 14, 08:00 a Qua 16, 18:00". */
export function quandoDoEvento(e: Pick<EventoAgenda, 'inicio' | 'fim'>): string {
  const di = diaBR(e.inicio);
  const df = diaBR(e.fim);
  return di === df ? `das ${horaBR(e.inicio)} às ${horaBR(e.fim)}` : `de ${rotuloCurto(di)}, ${horaBR(e.inicio)} a ${rotuloCurto(df)}, ${horaBR(e.fim)}`;
}

function resumo(e: EventoAgenda): string {
  const partes = [
    e.tipo === 'BLOQUEIO' ? `Bloqueio: ${e.motivo ?? 'sem motivo'}` : e.tipo === 'ABERTURA' ? `Abertura extra${e.motivo ? `: ${e.motivo}` : ''}` : nomeDoEvento(e),
    e.tipo === 'CHEGADA' && e.carro ? e.carro : null,
    e.cliente_nome && e.tipo === 'RESERVA' ? e.cliente_nome : null,
    e.placa ? `placa ${formatarPlaca(e.placa)}` : null,
    e.problema,
    quandoDoEvento(e),
    e.status !== 'CONFIRMADO' ? ROTULO_STATUS[e.status] : null,
  ];
  return partes.filter(Boolean).join(', ');
}

/**
 * Cartão de um evento da agenda: um botão (foco por teclado) que só chama `onAbrir`; o diálogo vem na próxima tarefa.
 * `grade` recorta o texto à altura da faixa; `lista` mostra tudo (celular, listas).
 */
export function CartaoEvento({
  evento,
  onAbrir,
  densidade = 'grade',
  hora,
  continuaAntes = false,
  continuaDepois = false,
  estreito = false,
  className = '',
  style,
}: {
  evento: EventoAgenda;
  onAbrir?: (evento: EventoAgenda) => void;
  densidade?: 'grade' | 'lista';
  /** Texto de hora da primeira linha (padrão: início do evento). */
  hora?: string;
  continuaAntes?: boolean;
  continuaDepois?: boolean;
  /** Dividindo a coluna com outros eventos: sem hora, nome em até 2 linhas. */
  estreito?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const lista = densidade === 'lista';
  const fundo = eFundo(evento);
  const chegou = evento.status === 'CHEGOU';
  const placa = evento.placa ? formatarPlaca(evento.placa) : null;
  const linha2 = evento.tipo === 'CHEGADA' ? evento.carro : evento.tipo === 'RESERVA' ? evento.cliente_nome : null;
  const linha3 = evento.tipo === 'CHEGADA' ? evento.problema : evento.tipo === 'RESERVA' ? `até ${rotuloCurto(diaBR(evento.fim))}, ${horaBR(evento.fim)}` : null;
  return (
    <button
      type="button"
      aria-label={resumo(evento)}
      title={resumo(evento)}
      onClick={() => onAbrir?.(evento)}
      style={style}
      className={`flex w-full flex-col items-stretch justify-start overflow-hidden [&>*]:shrink-0 border-l-[3px] ${estreito ? 'px-1' : 'px-2'} py-1 text-left text-xs leading-snug transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand dark:hover:brightness-110 ${
        continuaAntes ? 'rounded-t-none' : 'rounded-t-md'
      } ${continuaDepois ? 'rounded-b-none' : 'rounded-b-md'} ${classesDoEvento(evento)} ${className}`}
    >
      <span className="flex items-start gap-1 font-medium">
        {chegou && !estreito && <CircleCheck size={12} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />}
        <span className={estreito ? 'line-clamp-2 break-words' : 'truncate'}>{fundo ? nomeDoEvento(evento) : `${estreito ? '' : `${hora ?? (continuaAntes ? '…' : horaBR(evento.inicio))} `}${evento.tipo === 'RESERVA' ? nomeDoEvento(evento) : (evento.cliente_nome ?? nomeDoEvento(evento))}`}</span>
      </span>
      {fundo ? (
        <span className="block truncate">{hora ?? quandoDoEvento(evento)}</span>
      ) : (
        <>
          {linha2 && (
            <span className={`block ${estreito ? 'line-clamp-2 break-words' : 'truncate'}`}>
              {linha2}
              {placa && <span className="ml-1 font-mono">{placa}</span>}
            </span>
          )}
          {!linha2 && placa && <span className="block truncate font-mono">{placa}</span>}
          {linha3 && <span className={`block ${lista ? 'line-clamp-2' : 'truncate'}`}>{linha3}</span>}
        </>
      )}
    </button>
  );
}
