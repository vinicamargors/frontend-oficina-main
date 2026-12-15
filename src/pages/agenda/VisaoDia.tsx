import { useEffect, useState } from 'react';
import { formatarPlaca } from '../../components/ui';
import type { AgendaConfig, AgendaOSSemAgendamento, EventoAgenda } from '../../types';
import { GradeHoras } from './GradeHoras';
import { diaBR, minutosAgoraBR } from './grade';

export function VisaoDia({
  dia,
  eventos,
  semAgendamento,
  config,
  hoje,
  onAbrir,
  onVazio,
}: {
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
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <GradeHoras dias={[dia]} eventos={eventos} config={config} hoje={hoje} agoraMin={dia === hoje ? agoraMin : null} onAbrir={onAbrir} onVazio={onVazio} />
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
