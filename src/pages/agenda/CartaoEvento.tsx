import type { CSSProperties } from 'react';
import { CircleCheck, Clock } from 'lucide-react';
import { formatarPlaca } from '../../components/ui';
import type { EventoAgenda, StatusEventoAgenda } from '../../types';
import { diaBR, encerrado, horaBR, rotuloCurto, eFundo } from './grade';

const ROTULO_STATUS: Record<StatusEventoAgenda, string> = {
  CONFIRMADO: 'confirmado',
  CHEGOU: 'chegou',
  NAO_COMPARECEU: 'não compareceu',
  CANCELADO: 'cancelado',
  REVOGADO: 'revogado',
};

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
  if (e.tipo === 'RESERVA') return `Reserva${e.os_numero != null ? ` · OS #${e.os_numero}` : e.carro ? ` · ${e.carro}` : ''}`;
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
    (e.tipo === 'CHEGADA' || (e.tipo === 'RESERVA' && e.os_numero != null)) && e.carro ? e.carro : null,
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
 * `grade` recorta o texto à altura da faixa; `lista` mostra tudo (celular, listas); `trilho` é a faixa estreita da
 * reserva de vários dias (rótulo na vertical, resumo completo no `aria-label` e no tooltip).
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
  densidade?: 'grade' | 'lista' | 'trilho';
  /** Texto de hora da primeira linha (padrão: início do evento). */
  hora?: string;
  continuaAntes?: boolean;
  continuaDepois?: boolean;
  /** Dividindo a coluna com outros eventos: primeiro nome, texto de 11px, status só no ícone. */
  estreito?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const lista = densidade === 'lista';
  const fundo = eFundo(evento);
  const placa = evento.placa ? formatarPlaca(evento.placa) : null;
  const comum = {
    type: 'button' as const,
    'aria-label': resumo(evento),
    title: resumo(evento),
    onClick: () => onAbrir?.(evento),
    style,
    'data-continua-antes': continuaAntes || undefined,
    'data-continua-depois': continuaDepois || undefined,
  };
  // foco: anel `ink` (alto contraste sobre qualquer tinta do cartão, nos dois temas)
  const foco = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink';
  const cantos = `${continuaAntes ? 'rounded-t-none' : 'rounded-t-md'} ${continuaDepois ? 'rounded-b-none' : 'rounded-b-md'}`;

  if (densidade === 'trilho') {
    return (
      <button
        {...comum}
        className={`flex w-3.5 items-start justify-center overflow-hidden border-l-[3px] py-1 text-[11px] leading-none transition-colors hover:brightness-95 dark:hover:brightness-110 ${foco} ${cantos} ${encerrado(evento) ? classesDoEvento(evento) : 'bg-brand/30 text-ink border-brand'} ${className}`}
      >
        <span className="max-h-full overflow-hidden whitespace-nowrap [writing-mode:vertical-rl]">{nomeDoEvento(evento)}</span>
      </button>
    );
  }

  // Estado também sem cor: ícone de 12px (check = chegou, relógio = confirmado) mesmo no cartão estreito.
  const ativo = evento.tipo === 'CHEGADA' && !encerrado(evento);
  const IconeStatus = !ativo ? null : evento.status === 'CHEGOU' ? CircleCheck : Clock;
  const corIcone = evento.status === 'CHEGOU' ? 'text-success' : 'text-info';
  const nome = fundo ? nomeDoEvento(evento) : evento.tipo === 'RESERVA' ? nomeDoEvento(evento) : (evento.cliente_nome ?? nomeDoEvento(evento));
  const linha1 = fundo ? nome : estreito ? nome.split(' ')[0] : `${hora ?? (continuaAntes ? '…' : horaBR(evento.inicio))} ${nome}`;
  const linha2 = evento.tipo === 'CHEGADA' ? evento.carro : evento.tipo === 'RESERVA' ? (evento.os_numero != null ? [evento.cliente_nome, evento.carro].filter(Boolean).join(' · ') || null : evento.cliente_nome) : null;
  const linha3 = evento.tipo === 'CHEGADA' ? evento.problema : evento.tipo === 'RESERVA' ? `até ${rotuloCurto(diaBR(evento.fim))}, ${horaBR(evento.fim)}` : null;
  const texto = estreito ? 'text-[11px]' : 'text-xs';
  return (
    <button
      {...comum}
      className={`${/\babsolute\b/.test(className) ? '' : 'relative '}flex w-full flex-col items-stretch justify-start overflow-clip [&>*]:shrink-0 border-l-[3px] ${estreito ? 'px-1' : 'px-2'} py-1 text-left ${texto} leading-snug transition-colors hover:brightness-95 dark:hover:brightness-110 ${foco} ${cantos} ${classesDoEvento(evento)} ${className}`}
    >
      {estreito && IconeStatus && <IconeStatus size={12} className={`absolute right-0.5 top-0.5 ${corIcone}`} aria-hidden="true" />}
      {/* texto gruda abaixo do cabeçalho dos dias enquanto o cartão alto rola (overflow-clip não cria rolagem própria) */}
      <span className="sticky top-11 flex flex-col">
      <span className={`flex items-start gap-1 font-medium ${estreito && IconeStatus ? 'pr-3.5' : ''}`}>
        {!estreito && IconeStatus && <IconeStatus size={12} className={`mt-0.5 shrink-0 ${corIcone}`} aria-hidden="true" />}
        <span className="truncate">{linha1}</span>
      </span>
      {fundo ? (
        <span className="block truncate">{hora ?? quandoDoEvento(evento)}</span>
      ) : (
        <>
          {linha2 && (
            <span className={`block ${estreito ? 'line-clamp-2 break-words' : 'truncate'}`}>
              {linha2}
              {placa && !estreito && <span className="ml-1 font-mono">{placa}</span>}
            </span>
          )}
          {placa && (estreito || !linha2) && <span className="block truncate font-mono tracking-tighter">{placa}</span>}
          {linha3 && <span className={`block ${lista ? 'line-clamp-2' : 'truncate'}`}>{linha3}</span>}
        </>
      )}
      </span>
    </button>
  );
}
