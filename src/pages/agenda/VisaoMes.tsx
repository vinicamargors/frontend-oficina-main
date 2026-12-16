import { Ban } from 'lucide-react';
import type { AgendaConfig, EventoAgenda, FeriadoAgenda } from '../../types';
import { classesDoEvento, nomeDoEvento } from './CartaoEvento';
import { ocupacaoMaxDoDia } from './datas';
import { dataDeISO, diaEMes, encerrado, eventosDoDia, horaBR } from './grade';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MAX_PILULAS = 3;

/** No celular a pílula vira uma barrinha: cor cheia por situação (as mesmas da grade). */
function corSolida(e: EventoAgenda): string {
  if (e.tipo === 'BLOQUEIO') return 'bg-line-strong';
  if (e.tipo === 'RESERVA' || e.tipo === 'ABERTURA') return 'bg-brand';
  return e.status === 'CHEGOU' ? 'bg-success' : 'bg-info';
}

/** Grade do mês (domingo a sábado): pílulas por evento, "+N", marca de lotado e bloqueado. Clicar no dia abre o Dia. */
export function VisaoMes({
  dias,
  referencia,
  eventos,
  config,
  hoje,
  feriados = {},
  aoAbrirDia,
}: {
  feriados?: Record<string, FeriadoAgenda>;
  dias: string[];
  /** Qualquer dia do mês mostrado (`AAAA-MM-DD`); os outros meses da grade ficam esmaecidos. */
  referencia: string;
  eventos: EventoAgenda[];
  config: AgendaConfig | null;
  hoje: string;
  aoAbrirDia: (dia: string) => void;
}) {
  const mes = referencia.slice(0, 7);
  const fechadoPorFeriado = (d: string) => !!feriados[d] && !feriados[d].aberto && !config?.trabalhar_feriados;
  return (
    <div className="rounded-2xl bg-surface p-2 sm:p-3">
      <div className="grid grid-cols-7 pb-1 text-center text-xs font-medium text-ink-muted" aria-hidden="true">
        {SEMANA.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px sm:gap-1">
        {dias.map((d) => {
          // encerrados (cancelado, não compareceu, revogado) não entram nas pílulas nem no "+N": ficam no Dia
          const itens = eventosDoDia(eventos, d).filter((x) => !encerrado(x.evento));
          const doDia = itens.map((x) => x.evento);
          const vagas = config?.vagas ?? null;
          const lotado = vagas != null && ocupacaoMaxDoDia(eventos, d) >= vagas;
          const bloqueado = doDia.some((e) => e.tipo === 'BLOQUEIO' && !encerrado(e));
          const extras = doDia.length - MAX_PILULAS;
          const rotulo = `${diaEMes(d)}, ${doDia.length} ${doDia.length === 1 ? 'evento' : 'eventos'}${lotado ? ', lotado' : ''}${bloqueado ? ', com bloqueio' : ''}${feriados[d] ? `, feriado: ${feriados[d].nome}${fechadoPorFeriado(d) ? ', fechado' : ''}` : ''}`;
          return (
            <button
              key={d}
              type="button"
              aria-label={rotulo}
              aria-current={d === hoje ? 'date' : undefined}
              onClick={() => aoAbrirDia(d)}
              className={`flex min-h-16 min-w-0 flex-col gap-1 rounded-lg p-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink sm:min-h-28 sm:p-1.5 ${
                !d.startsWith(mes) ? 'bg-transparent text-ink-subtle hover:bg-muted' : fechadoPorFeriado(d) ? 'bg-muted/70 hover:bg-muted' : 'bg-canvas hover:bg-muted'
              }`}
            >
              <span className="flex items-center justify-between gap-1">
                <span
                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums ${
                    d === hoje ? 'bg-brand font-semibold text-on-brand' : d.startsWith(mes) ? 'font-medium text-ink' : 'text-ink-subtle'
                  }`}
                >
                  {dataDeISO(d).getDate()}
                </span>
                <span className="flex items-center gap-1 text-xs">
                  {lotado && <span className="hidden font-medium text-warning sm:inline">Lotado</span>}
                  {lotado && <span className="h-1.5 w-1.5 rounded-full bg-warning sm:hidden" aria-hidden="true" />}
                  {bloqueado && <Ban size={12} className="text-ink-muted" aria-hidden="true" />}
                </span>
              </span>
              <span className="flex min-w-0 flex-col gap-0.5" aria-hidden="true">
                {feriados[d] && (
                  <span title={feriados[d].nome} className="truncate rounded-md bg-brand/15 px-1 py-px text-xs font-medium text-brand-ink">
                    <span className="hidden sm:inline">{feriados[d].nome}{fechadoPorFeriado(d) ? ' · fechado' : ''}</span>
                    <span className="sm:hidden">Feriado</span>
                  </span>
                )}
                {itens.slice(0, MAX_PILULAS).map(({ evento: e, seg }) => (
                  <span key={e.id} className="min-w-0">
                    <span className={`block h-1.5 rounded-full sm:hidden ${corSolida(e)}`} />
                    <span className={`hidden truncate rounded-md border-l-[3px] px-1.5 py-px text-xs sm:block ${classesDoEvento(e)}`}>
                      {e.tipo === 'BLOQUEIO' || e.tipo === 'ABERTURA' ? nomeDoEvento(e) : `${seg.continuaAntes ? '…' : horaBR(e.inicio)} ${nomeDoEvento(e)}`}
                    </span>
                  </span>
                ))}
                {extras > 0 && <span className="text-xs font-medium text-ink-muted">+{extras}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
