import { useEffect, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../../api/client';
import { Button, formatarPlaca } from '../../components/ui';
import { dataLocalISO } from '../../lib/data';
import type { EventoAgenda } from '../../types';
import { hojeBR, segmentosDoEvento } from '../agenda/datas';
import { diaBR, encerrado, horaBR, rotuloCurto, semChegadaDuplicada } from '../agenda/grade';

const REFRESCO_MS = 60_000;
const primeiroNome = (nome: string | null) => nome?.trim().split(/\s+/)[0] || null;

/** Chegadas e reservas que tocam o dia, na ordem do relógio; bloqueios e cancelados não entram. */
export function eventosDoDia(eventos: EventoAgenda[], dia: string): EventoAgenda[] {
  return semChegadaDuplicada(eventos)
    .filter((e) => (e.tipo === 'CHEGADA' || e.tipo === 'RESERVA') && e.status !== 'CANCELADO' && e.status !== 'REVOGADO')
    .flatMap((e) => {
      const seg = segmentosDoEvento(e, dia);
      return seg ? [{ e, topo: seg.topoMin }] : [];
    })
    .sort((a, b) => a.topo - b.topo)
    .map((x) => x.e);
}

function Item({ e, dia, aoAbrir }: { e: EventoAgenda; dia: string; aoAbrir: () => void }) {
  const reserva = e.tipo === 'RESERVA';
  const comecaAntes = diaBR(e.inicio) < dia;
  const naoVeio = encerrado(e);
  const cor = naoVeio ? 'border-line-strong' : reserva ? 'border-brand' : e.status === 'CHEGOU' ? 'border-success' : 'border-info';
  const quem = reserva ? (e.os_numero != null ? `OS #${e.os_numero}` : e.carro) : primeiroNome(e.cliente_nome) ?? e.carro;
  const corSelo = naoVeio ? 'bg-muted text-ink-muted' : reserva ? 'bg-brand/15 text-brand-ink' : e.status === 'CHEGOU' ? 'bg-success/15 text-success' : 'bg-info/15 text-info';
  const selo = naoVeio ? 'Não veio' : reserva ? `Reserva até ${diaBR(e.fim) === dia ? '' : `${rotuloCurto(diaBR(e.fim))} `}${horaBR(e.fim)}` : e.status === 'CHEGOU' ? 'Chegou' : 'Confirmado';
  const detalhe = [reserva ? primeiroNome(e.cliente_nome) : null, e.carro !== quem ? e.carro : null, e.placa && formatarPlaca(e.placa), reserva ? null : e.problema].filter(Boolean).join(' · ');
  return (
    <li>
      <button
        type="button"
        onClick={aoAbrir}
        className={`w-full rounded-xl border-l-4 bg-muted/60 px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${cor} ${naoVeio ? 'opacity-60' : ''}`}
      >
        <span className="flex items-baseline gap-2">
          <span className="text-lg font-bold tabular-nums text-ink">{comecaAntes ? 'Desde ontem' : horaBR(e.inicio)}</span>
          <span className="min-w-0 flex-1 truncate text-lg font-medium text-ink">{quem ?? '—'}</span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${corSelo}`}>{selo}</span>
        </span>
        {detalhe && <span className="mt-0.5 block truncate text-sm text-ink-muted">{detalhe}</span>}
      </button>
    </li>
  );
}

function Dia({ titulo, dia, eventos, largo, aoAbrir }: { titulo: string; dia: string; eventos: EventoAgenda[]; largo: boolean; aoAbrir: () => void }) {
  return (
    <section aria-label={`Agenda: ${titulo.toLowerCase()}`} data-dia={dia} className="min-w-0 rounded-2xl bg-surface p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-ink">
          {titulo} <span className="font-normal text-ink-muted">· {rotuloCurto(dia)}</span>
        </h3>
        <span className="text-sm font-medium tabular-nums text-ink-muted">
          {eventos.length} {eventos.length === 1 ? 'carro' : 'carros'}
        </span>
      </div>
      {eventos.length === 0 ? (
        <p className="text-sm text-ink-muted">Nada agendado.</p>
      ) : (
        <ul className={`grid max-h-[19rem] grid-cols-[minmax(0,1fr)] gap-2 overflow-y-auto pr-1 ${largo ? 'sm:grid-cols-[repeat(2,minmax(0,1fr))]' : ''}`}>
          {eventos.map((e) => (
            <Item key={e.id} e={e} dia={dia} aoAbrir={aoAbrir} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Prévia da agenda no Radar: hoje (~70%) ao lado de amanhã (~30%). No celular, hoje em cima e amanhã recolhido. */
export function PreviaAgenda({ empresaId, recarregar, aoAbrirDia }: { empresaId: string; recarregar: number; aoAbrirDia: (dia?: string) => void }) {
  const [eventos, setEventos] = useState<EventoAgenda[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [amanhaAberto, setAmanhaAberto] = useState(false);
  const base = hojeBR();
  const hoje = dataLocalISO(base);
  const depois = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, 12);
  const amanha = dataLocalISO(depois);

  useEffect(() => {
    let vivo = true;
    const carregar = () =>
      api
        .agendaCalendario(empresaId, hoje, amanha)
        .then((c) => {
          if (!vivo) return;
          setEventos(c.eventos);
          setFalhou(false);
        })
        .catch(() => vivo && setFalhou(true)); // a prévia é um extra: se falhar, o Radar segue sem ela
    void carregar();
    const t = window.setInterval(carregar, REFRESCO_MS);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
  }, [empresaId, hoje, amanha, recarregar]);

  if (falhou && !eventos) return null;
  if (!eventos)
    // reserva o lugar: o quadro de baixo não pode pular quando a agenda chega (nem no meio de um arrasto)
    return <div aria-hidden="true" data-testid="previa-agenda-carregando" className="mb-8 h-[16.5rem] animate-pulse rounded-2xl bg-surface motion-reduce:animate-none" />;
  return (
    <section aria-label="Agenda de hoje e amanhã" data-testid="previa-agenda" className="mb-8">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
          <CalendarDays size={18} aria-hidden="true" />
          Agenda
        </h2>
        <Button variante="fantasma" tamanho="sm" onClick={() => aoAbrirDia(hoje)}>
          Abrir agenda
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[7fr_3fr]">
        <Dia titulo="Hoje" dia={hoje} eventos={eventosDoDia(eventos, hoje)} largo aoAbrir={() => aoAbrirDia(hoje)} />
        <div className="min-w-0">
          <button
            type="button"
            aria-expanded={amanhaAberto}
            onClick={() => setAmanhaAberto((v) => !v)}
            className="mb-2 flex w-full items-center justify-between rounded-xl bg-surface px-4 py-3 text-left text-base font-semibold text-ink lg:hidden"
          >
            Amanhã · {rotuloCurto(amanha)}
            <ChevronDown size={18} aria-hidden="true" className={amanhaAberto ? 'rotate-180' : ''} />
          </button>
          <div className={amanhaAberto ? '' : 'hidden lg:block'}>
            <Dia titulo="Amanhã" dia={amanha} eventos={eventosDoDia(eventos, amanha)} largo={false} aoAbrir={() => aoAbrirDia(amanha)} />
          </div>
        </div>
      </div>
    </section>
  );
}
