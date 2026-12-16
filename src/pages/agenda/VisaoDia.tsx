import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatarPlaca } from '../../components/ui';
import { Button } from '../../components/ui';
import type { AgendaConfig, AgendaOSSemAgendamento, EventoAgenda, FeriadoAgenda } from '../../types';
import { GradeHoras } from './GradeHoras';
import { diaBR, minutosAgoraBR } from './grade';

export function VisaoDia({
  dia,
  eventos,
  semAgendamento,
  config,
  hoje,
  feriado,
  podeAbrirFeriado = false,
  aoMudarFeriado,
  onAbrir,
  onVazio,
}: {
  /** Feriado deste dia, se for. */
  feriado?: FeriadoAgenda;
  /** DONO/master podem escolher trabalhar no feriado; a oficina já configurada para trabalhar em todos não precisa. */
  podeAbrirFeriado?: boolean;
  aoMudarFeriado?: (dia: string, trabalhar: boolean) => Promise<void>;
  dia: string;
  eventos: EventoAgenda[];
  semAgendamento: AgendaOSSemAgendamento[];
  config: AgendaConfig | null;
  hoje: string;
  onAbrir?: (e: EventoAgenda) => void;
  onVazio?: (dia: string, hora: string, fim?: string) => void;
}) {
  // linha do "agora": só no dia de hoje, atualizada a cada minuto
  const [agoraMin, setAgoraMin] = useState(minutosAgoraBR);
  useEffect(() => {
    if (dia !== hoje) return;
    const t = window.setInterval(() => setAgoraMin(minutosAgoraBR()), 60_000);
    return () => window.clearInterval(t);
  }, [dia, hoje]);

  const chegaram = semAgendamento.filter((o) => diaBR(o.data_abertura) === dia);
  const [mudando, setMudando] = useState(false);
  const trabalhar = async (valor: boolean) => {
    setMudando(true);
    try {
      await aoMudarFeriado?.(dia, valor);
    } finally {
      setMudando(false);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {feriado && (
        <div role="status" data-testid="aviso-feriado" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand/15 px-4 py-3 text-sm text-ink lg:col-span-2">
          <p className="flex items-center gap-2 font-medium">
            <CalendarDays size={16} aria-hidden="true" />
            Feriado: {feriado.nome}.{' '}
            <span className="font-normal text-ink-muted">
              {config?.trabalhar_feriados ? 'A oficina está configurada para trabalhar em feriados.' : feriado.aberto ? 'A oficina vai trabalhar neste dia.' : 'A oficina está fechada neste dia.'}
            </span>
          </p>
          {podeAbrirFeriado && !config?.trabalhar_feriados && (
            <Button variante="secundario" tamanho="sm" disabled={mudando} onClick={() => void trabalhar(!feriado.aberto)}>
              {feriado.aberto ? 'Fechar de novo' : 'Trabalhar neste feriado'}
            </Button>
          )}
        </div>
      )}
      <GradeHoras dias={[dia]} eventos={eventos} config={config} hoje={hoje} feriados={feriado ? { [dia]: feriado } : undefined} agoraMin={dia === hoje ? agoraMin : null} onAbrir={onAbrir} onVazio={onVazio} />
      {chegaram.length > 0 && (
        <section aria-labelledby="sem-agendamento" className="h-fit rounded-2xl bg-surface p-5">
          <h3 id="sem-agendamento" className="text-base font-semibold text-ink">
            Chegaram sem agendar
          </h3>
          <p className="mt-1 text-sm text-ink-muted">Ordens abertas neste dia sem agendamento.</p>
          <ul className="mt-3 space-y-2">
            {chegaram.map((o) => (
              <li key={o.id} className="rounded-lg bg-muted px-3 py-2 text-sm">
                <p className="font-medium text-ink">
                  OS #{o.numero}
                  {o.cliente_nome && <span className="font-normal text-ink-muted"> · {o.cliente_nome}</span>}
                </p>
                <p className="text-ink-muted">
                  {o.modelo}
                  {o.placa && <span className="ml-1 font-mono">{formatarPlaca(o.placa)}</span>}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
