import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useMediaQuery } from '../../lib/useMediaQuery';
import type { AgendaConfig, EventoAgenda, FeriadoAgenda } from '../../types';
import { CartaoEvento } from './CartaoEvento';
import { GradeHoras, RotuloDia } from './GradeHoras';
import { eventosDoDia, expedienteDoDia } from './grade';

interface Props {
  dias: string[];
  eventos: EventoAgenda[];
  config: AgendaConfig | null;
  hoje: string;
  feriados?: Record<string, FeriadoAgenda>;
  onAbrir?: (e: EventoAgenda) => void;
  onVazio?: (dia: string, hora: string, fim?: string) => void;
}

/** Celular: cada dia é uma seção que abre e fecha, com os eventos em lista (a grade de colunas não cabe em 390px). */
function ListaDeDias({ dias, eventos, config, hoje, feriados = {}, onAbrir }: Props) {
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const alternar = (d: string) =>
    setFechados((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(d)) novo.add(d);
      return novo;
    });
  return (
    <div className="space-y-3">
      {dias.map((d) => {
        const doDia = eventosDoDia(eventos, d);
        const aberto = !fechados.has(d);
        const fechadoNoDia = expedienteDoDia(d, config)?.aberto === false;
        return (
          <section key={d} data-testid={`dia-${d}`} className="rounded-2xl bg-surface">
            <h3>
              <button
                type="button"
                aria-expanded={aberto}
                aria-controls={aberto ? `lista-${d}` : undefined}
                onClick={() => alternar(d)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
              >
                <RotuloDia dia={d} eventos={eventos} config={config} hoje={hoje} feriado={feriados[d]} />
                <ChevronDown size={16} className={`shrink-0 text-ink-muted transition-transform motion-reduce:transition-none ${aberto ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </h3>
            {aberto && (
              <div id={`lista-${d}`} className="space-y-1.5 px-3 pb-3">
                {doDia.length === 0 && <p className="px-1 text-sm text-ink-subtle">{feriados[d] && !feriados[d].aberto ? `Fechado: ${feriados[d].nome}` : fechadoNoDia ? 'Fechado' : 'Sem eventos'}</p>}
                {doDia.map(({ evento, seg }) => (
                  <CartaoEvento key={evento.id} evento={evento} onAbrir={onAbrir} densidade="lista" continuaAntes={seg.continuaAntes} continuaDepois={seg.continuaDepois} className="py-1.5" />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function VisaoSemana(props: Props) {
  const celular = useMediaQuery('(max-width: 640px)');
  return celular ? <ListaDeDias {...props} /> : <GradeHoras {...props} />;
}
