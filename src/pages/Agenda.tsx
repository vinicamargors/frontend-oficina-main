import { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, CalendarDays, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { Button, PageHeader, Panel, Skeleton } from '../components/ui';
import type { CalendarioResposta } from '../types';
import { intervaloDaVisao } from './agenda/datas';

/** Casca da Agenda: busca a semana atual. As visões, os diálogos e as ações entram nas próximas tarefas. */
export function Agenda({ empresaId }: { empresaId: string }) {
  const [calendario, setCalendario] = useState<CalendarioResposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(
    async (ativo: () => boolean = () => true) => {
      setCarregando(true);
      setErro(null);
      try {
        const { inicio, fim } = intervaloDaVisao('semana', new Date(), true, false);
        const dados = await api.agendaCalendario(empresaId, inicio, fim);
        if (ativo()) setCalendario(dados);
      } catch (e) {
        console.error('Agenda: falha ao carregar', e);
        if (ativo()) setErro(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
      } finally {
        if (ativo()) setCarregando(false);
      }
    },
    [empresaId]
  );

  useEffect(() => {
    let vivo = true;
    setCalendario(null);
    void carregar(() => vivo);
    return () => {
      vivo = false;
    };
  }, [carregar]);

  const cabecalho = (
    <PageHeader
      titulo="Agenda"
      acoes={
        <Button variante="fantasma" aria-label="Atualizar" title="Atualizar" onClick={() => void carregar()}>
          <RefreshCw size={16} className={carregando ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
          <span className="hidden md:inline">Atualizar</span>
        </Button>
      }
    />
  );

  if (erro) {
    return (
      <div>
        {cabecalho}
        <Panel espaco="lg" className="space-y-5">
          <div className="flex items-start gap-4">
            <AlertOctagon className="mt-1 h-6 w-6 shrink-0 text-danger" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-ink text-balance">Não foi possível carregar a agenda</h2>
              <p className="mt-1 text-sm text-ink-muted text-pretty">{erro}</p>
            </div>
          </div>
          <Button onClick={() => void carregar()} icone={RefreshCw}>
            Tentar novamente
          </Button>
        </Panel>
      </div>
    );
  }

  if (!calendario) {
    return (
      <div aria-busy="true" aria-label="Carregando a agenda">
        {cabecalho}
        <Panel className="h-56">
          <Skeleton linhas={3} />
        </Panel>
      </div>
    );
  }

  const vazio = !calendario.eventos.length && !calendario.sem_agendamento.length && !calendario.folgas.length;
  return (
    <div>
      {cabecalho}
      <Panel espaco="lg" className="flex items-center gap-4">
        <CalendarDays className="h-6 w-6 shrink-0 text-ink-muted" aria-hidden="true" />
        <p className="text-sm text-ink-muted text-pretty">
          {vazio
            ? 'Nada agendado nesta semana.'
            : `${calendario.eventos.length} ${calendario.eventos.length === 1 ? 'evento' : 'eventos'} nesta semana.`}
        </p>
      </Panel>
    </div>
  );
}
