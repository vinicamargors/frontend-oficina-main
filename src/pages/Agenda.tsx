import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertOctagon, CalendarDays, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { Button, PageHeader, Panel, Skeleton } from '../components/ui';
import type { CalendarioResposta } from '../types';
import { hojeBR, intervaloDaVisao } from './agenda/datas';

/** Casca da Agenda: busca a semana atual. As visões, os diálogos e as ações entram nas próximas tarefas. */
export function Agenda({ empresaId }: { empresaId: string }) {
  const [calendario, setCalendario] = useState<CalendarioResposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  // Cada carga (inicial, Atualizar, Tentar novamente) pega um número; trocar de oficina invalida todas as em voo.
  const geracao = useRef(0);

  const carregar = useCallback(async () => {
    const minha = ++geracao.current;
    const valida = () => geracao.current === minha;
    setCarregando(true);
    setErro(null);
    try {
      // Sem a configuração (ou com erro nela) a semana segue o padrão da oficina nova: com sábado, sem domingo.
      const cfg = await api.agendaConfig(empresaId).then((r) => r.config).catch(() => null);
      const { inicio, fim } = intervaloDaVisao('semana', hojeBR(), cfg?.exibir_sabado ?? true, cfg?.exibir_domingo ?? false);
      const dados = await api.agendaCalendario(empresaId, inicio, fim);
      if (valida()) setCalendario(dados);
    } catch (e) {
      console.error('Agenda: falha ao carregar', e);
      if (valida()) setErro(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
    } finally {
      if (valida()) setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    setCalendario(null);
    void carregar();
    return () => {
      geracao.current++;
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
