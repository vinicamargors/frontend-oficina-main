import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertOctagon, ArrowLeft, RefreshCw, Settings } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Button, PageHeader, Panel, Skeleton } from '../components/ui';
import { dataLocalISO } from '../lib/data';
import type { AgendaConfig, CalendarioResposta, ChegouAgendaResposta, EventoAgenda, FeriadoAgenda, TipoAtendimento, VisaoAgenda } from '../types';
import { AcoesEvento } from './agenda/AcoesEvento';
import { ModalAgendar } from './agenda/ModalAgendar';
import { ModalBloquear } from './agenda/ModalBloquear';
import { ModalChegou } from './agenda/ModalChegou';
import { BarraAgenda } from './agenda/BarraAgenda';
import { hojeBR, intervaloDaVisao } from './agenda/datas';
import { dataDeISO, semChegadaDuplicada, tituloDaVisao } from './agenda/grade';
import { VisaoDia } from './agenda/VisaoDia';
import { VisaoMes } from './agenda/VisaoMes';
import { VisaoSemana } from './agenda/VisaoSemana';
import { SecaoAgenda } from './oficina/SecaoAgenda';

/** Agenda: barra, visões Dia/Semana/Mês, a busca do período e as ações (agendar, bloquear, chegou, remarcar, reservas). */
export function Agenda({ empresaId, oficinaNome, diaInicial, onNavigateTab }: { empresaId: string; oficinaNome?: string; diaInicial?: string; onNavigateTab?: (tab: string, status?: undefined, osId?: string) => void }) {
  const { user } = useAuth();
  const podeConfigurar = user?.cargo === 'DONO' || user?.cargo === 'master';
  const [calendario, setCalendario] = useState<CalendarioResposta | null>(null);
  const [config, setConfig] = useState<AgendaConfig | null>(null);
  const [tipos, setTipos] = useState<TipoAtendimento[]>([]);
  const [aberto, setAberto] = useState<EventoAgenda | null>(null);
  const [agendando, setAgendando] = useState<{ evento: EventoAgenda | null; inicial: { dia: string; hora: string; fim?: string } | null } | null>(null);
  const [bloqueando, setBloqueando] = useState(false);
  const [chegando, setChegando] = useState<EventoAgenda | null>(null);
  const [visao, setVisao] = useState<VisaoAgenda>(diaInicial ? 'dia' : 'semana');
  const [referencia, setReferencia] = useState(() => diaInicial ?? dataLocalISO(hojeBR()));
  // +Sáb/+Dom: null = o que a configuração da oficina manda; depois do clique, a escolha de quem está olhando (só na tela).
  const [sabEscolhido, setSabEscolhido] = useState<boolean | null>(null);
  const [domEscolhido, setDomEscolhido] = useState<boolean | null>(null);
  const configCarregada = useRef(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroFeriado, setErroFeriado] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [configurando, setConfigurando] = useState(false);
  // Cada carga (inicial, Atualizar, Tentar novamente) pega um número; trocar de oficina invalida todas as em voo.
  const geracao = useRef(0);
  const configRef = useRef<AgendaConfig | null>(null);

  // `atualizar`: pedido explícito (Atualizar, Tentar novamente) também tenta de novo a configuração que falhou.
  const carregar = useCallback(async (atualizar = false) => {
    const minha = ++geracao.current;
    const valida = () => geracao.current === minha;
    setCarregando(true);
    setErro(null);
    try {
      // Sem a configuração (ou com erro nela) a semana segue o padrão da oficina nova: com sábado, sem domingo.
      if (!configCarregada.current || (atualizar && !configRef.current)) {
        const resp = await api.agendaConfig(empresaId).catch(() => null);
        if (!valida()) return;
        const cfg = resp?.config ?? null;
        configRef.current = cfg;
        configCarregada.current = true;
        setConfig(cfg);
        setTipos(resp?.tipos ?? []);
      }
      const cfg = configRef.current;
      const { inicio, fim } = intervaloDaVisao(visao, dataDeISO(referencia), sabEscolhido ?? cfg?.exibir_sabado ?? true, domEscolhido ?? cfg?.exibir_domingo ?? false);
      const dados = await api.agendaCalendario(empresaId, inicio, fim);
      if (valida()) setCalendario(dados);
    } catch (e) {
      console.error('Agenda: falha ao carregar', e);
      if (valida()) setErro(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
    } finally {
      if (valida()) setCarregando(false);
    }
  }, [empresaId, visao, referencia, sabEscolhido, domEscolhido]);

  // Trocar de oficina descarta a configuração e o calendário da anterior.
  useEffect(() => {
    configCarregada.current = false;
    configRef.current = null;
    setConfig(null);
    setTipos([]);
    setCalendario(null);
    setAberto(null);
    setAgendando(null);
    setBloqueando(false);
    setChegando(null);
  }, [empresaId]);

  useEffect(() => {
    void carregar();
    return () => {
      geracao.current++;
    };
  }, [carregar]);

  const cabecalho = (
    <PageHeader
      titulo="Agenda"
      acoes={
        <div className="flex items-center gap-1">
          {podeConfigurar && (
            <Button variante="fantasma" aria-label="Configurar agenda" title="Configurar agenda" onClick={() => setConfigurando(true)}>
              <Settings size={16} aria-hidden="true" />
              <span className="hidden md:inline">Configurar</span>
            </Button>
          )}
          <Button variante="fantasma" aria-label="Atualizar" title="Atualizar" onClick={() => void carregar(true)}>
            <RefreshCw size={16} className={carregando ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
            <span className="hidden md:inline">Atualizar</span>
          </Button>
        </div>
      }
    />
  );

  if (configurando) {
    return (
      <div>
        {cabecalho}
        <Button
          variante="fantasma"
          icone={ArrowLeft}
          className="mb-4"
          onClick={() => {
            configCarregada.current = false; // a configuração mudou: a agenda lê de novo
            setConfigurando(false);
            void carregar(true);
          }}
        >
          Voltar à agenda
        </Button>
        <SecaoAgenda empresaId={empresaId} nomeOficina={oficinaNome} />
      </div>
    );
  }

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
          <Button onClick={() => void carregar(true)} icone={RefreshCw}>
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

  const sab = sabEscolhido ?? config?.exibir_sabado ?? true;
  const dom = domEscolhido ?? config?.exibir_domingo ?? false;
  const hoje = dataLocalISO(hojeBR());
  const { dias } = intervaloDaVisao(visao, dataDeISO(referencia), sab, dom);
  const navegar = (passo: -1 | 1) => {
    const d = dataDeISO(referencia);
    const novo = visao === 'mes' ? new Date(d.getFullYear(), d.getMonth() + passo, 1, 12) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + passo * (visao === 'semana' ? 7 : 1), 12);
    setReferencia(dataLocalISO(novo));
  };
  const eventosVisiveis = semChegadaDuplicada(calendario.eventos);
  const feriados: Record<string, FeriadoAgenda> = Object.fromEntries((calendario.feriados ?? []).map((f) => [f.data, f]));
  const mudarFeriado = async (dia: string, trabalhar: boolean) => {
    try {
      if (trabalhar) await api.trabalharNoFeriado(empresaId, dia);
      else await api.fecharFeriado(empresaId, dia);
      setErroFeriado(null);
      await carregar();
    } catch (e) {
      setErroFeriado(e instanceof Error ? e.message : 'Não foi possível mudar o feriado.');
    }
  };
  const novoNoHorario = (dia: string, hora: string, fim?: string) => setAgendando({ evento: null, inicial: { dia, hora, fim } });
  const abrirDia = (dia: string) => {
    setReferencia(dia);
    setVisao('dia');
  };

  return (
    <div>
      {cabecalho}
      <BarraAgenda
        visao={visao}
        titulo={tituloDaVisao(visao, referencia, dias)}
        aoMudarVisao={setVisao}
        aoNavegar={navegar}
        aoIrParaHoje={() => setReferencia(hoje)}
        exibirSab={sab}
        exibirDom={dom}
        aoAlternarSab={() => setSabEscolhido(!sab)}
        aoAlternarDom={() => setDomEscolhido(!dom)}
        onAgendar={() => setAgendando({ evento: null, inicial: { dia: visao === 'dia' ? referencia : hoje, hora: '08:00' } })}
        onBloquear={() => setBloqueando(true)}
      />
      {calendario.sem_cidade && (
        <p role="note" data-testid="aviso-sem-cidade" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-muted px-4 py-3 text-sm text-ink-muted">
          <span>Informe a cidade da oficina para a agenda marcar também os feriados municipais.</span>
          {podeConfigurar && onNavigateTab && (
            <Button variante="fantasma" tamanho="sm" onClick={() => onNavigateTab('oficina')}>
              Abrir Dados da oficina
            </Button>
          )}
        </p>
      )}
      {erroFeriado && (
        <p role="alert" className="mb-4 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
          {erroFeriado}
        </p>
      )}
      <div role="tabpanel" id="painel-agenda" aria-labelledby={`aba-${visao}`} aria-busy={carregando} className={carregando ? 'opacity-70 transition-opacity motion-reduce:transition-none' : ''}>
        {visao === 'semana' && <VisaoSemana dias={dias} eventos={eventosVisiveis} config={config} hoje={hoje} feriados={feriados} onAbrir={setAberto} onVazio={novoNoHorario} />}
        {visao === 'dia' && <VisaoDia dia={referencia} eventos={eventosVisiveis} semAgendamento={calendario.sem_agendamento} config={config} hoje={hoje} feriado={feriados[referencia]} podeAbrirFeriado={podeConfigurar} aoMudarFeriado={mudarFeriado} onAbrir={setAberto} onVazio={novoNoHorario} />}
        {visao === 'mes' && <VisaoMes dias={dias} referencia={referencia} eventos={eventosVisiveis} config={config} hoje={hoje} feriados={feriados} aoAbrirDia={abrirDia} />}
      </div>
      <AcoesEvento
        evento={aberto}
        empresaId={empresaId}
        oficinaNome={oficinaNome}
        hoje={hoje}
        aoFechar={() => setAberto(null)}
        aoMudou={() => {
          setAberto(null);
          void carregar();
        }}
        aoRemarcar={(e) => {
          setAberto(null);
          setAgendando({ evento: e, inicial: null });
        }}
        aoChegou={(e) => {
          setAberto(null);
          setChegando(e);
        }}
        aoAbrirOS={(osId) => onNavigateTab?.('os', undefined, osId)}
      />
      <ModalAgendar
        aberto={!!agendando}
        empresaId={empresaId}
        tipos={tipos}
        evento={agendando?.evento}
        inicial={agendando?.inicial}
        aoFechar={() => setAgendando(null)}
        aoSalvar={() => {
          setAgendando(null);
          void carregar();
        }}
      />
      <ModalBloquear
        aberto={bloqueando}
        empresaId={empresaId}
        diaInicial={visao === 'dia' ? referencia : hoje}
        aoFechar={() => setBloqueando(false)}
        aoSalvar={() => {
          setBloqueando(false);
          void carregar();
        }}
      />
      <ModalChegou
        aberto={!!chegando}
        empresaId={empresaId}
        evento={chegando}
        aoFechar={() => setChegando(null)}
        aoAbrirOS={(r: ChegouAgendaResposta) => {
          setChegando(null);
          void carregar();
          onNavigateTab?.('os', undefined, r.os_id);
        }}
      />
    </div>
  );
}
