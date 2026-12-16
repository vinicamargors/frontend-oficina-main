import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CalendarPlus, CheckCircle2, ChevronLeft, ChevronRight, Loader2, MessageCircle } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { Button, CLASSE_CAMPO, Field, Logo, ThemeToggle, classesBotao } from '../components/ui';
import { linkWhatsApp } from '../lib/format';
import type { AgendarPublicoResposta, OficinaPublica, StatusDiaPublico } from '../types';
import { hojeBR } from './agenda/datas';
import { rotuloLongo } from './agenda/grade';
import { horaBR } from './agenda/tempo';
import { gerarIcs } from './agendar/ics';

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const dois = (n: number) => String(n).padStart(2, '0');
const mesDe = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
const diaISO = (a: number, m: number, d: number) => `${a}-${dois(m)}-${dois(d)}`;

type Passo = 'dia' | 'dados' | 'pronto';

/** Página pública (celular primeiro): o cliente escolhe dia e horário livres, informa os dados e recebe a confirmação na hora. */
export function AgendamentoPublico({ slug }: { slug: string }) {
  const [oficina, setOficina] = useState<OficinaPublica | null>(null);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [tipoId, setTipoId] = useState<string | undefined>();
  const [mes, setMes] = useState(() => mesDe(hojeBR()));
  const [dias, setDias] = useState<Record<string, StatusDiaPublico> | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const [horarios, setHorarios] = useState<string[] | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [passo, setPasso] = useState<Passo>('dia');
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState<AgendarPublicoResposta | null>(null);
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [carro, setCarro] = useState('');
  const [problema, setProblema] = useState('');
  const [placa, setPlaca] = useState('');

  useEffect(() => {
    document.title = 'Agendar atendimento';
    api
      .oficinaPublica(slug)
      .then((o) => {
        setOficina(o);
        setTipoId(o.tipos[0]?.id);
        document.title = `Agendar — ${o.nome}`;
      })
      .catch((e: unknown) => setErroLink(e instanceof ApiError && e.status === 404 ? 'Este link de agendamento não está disponível.' : 'Não foi possível abrir o agendamento. Tente de novo em instantes.'));
  }, [slug]);

  const carregarDias = useCallback(() => {
    if (!oficina) return;
    setDias(null);
    api
      .diasPublico(slug, mes, tipoId)
      .then(setDias)
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : 'Não foi possível carregar o calendário.'));
  }, [oficina, slug, mes, tipoId]);
  useEffect(carregarDias, [carregarDias]);

  const carregarHorarios = useCallback(
    (d: string) => {
      setHorarios(null);
      api
        .horariosPublico(slug, d, tipoId)
        .then(setHorarios)
        .catch((e: unknown) => {
          setHorarios([]);
          setErro(e instanceof Error ? e.message : 'Não foi possível carregar os horários.');
        });
    },
    [slug, tipoId]
  );

  const escolherDia = (d: string) => {
    setDia(d);
    setHora(null);
    setErro(null);
    setAviso(null);
    carregarHorarios(d);
  };

  const hoje = hojeBR();
  const limites = useMemo(() => {
    const max = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + (oficina?.janela_max_dias ?? 0));
    return { min: mesDe(hoje), max: mesDe(max) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oficina]);
  const [ano, mesNum] = mes.split('-').map(Number);
  const primeiroDia = new Date(ano, mesNum - 1, 1).getDay();
  const diasNoMes = new Date(ano, mesNum, 0).getDate();
  const trocarMes = (delta: number) => {
    const d = new Date(ano, mesNum - 1 + delta, 1);
    setMes(mesDe(d));
    setDia(null);
    setHorarios(null);
    setHora(null);
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!dia || !hora) return;
    setErro(null);
    const fone = telefone.replace(/\D/g, '');
    if (nome.trim().length < 2) return setErro('Informe seu nome.');
    if (fone.length < 10) return setErro('Informe seu WhatsApp com DDD.');
    if (carro.trim().length < 2) return setErro('Informe o carro (modelo e ano).');
    if (problema.trim().length < 3) return setErro('Conte rapidamente o que o carro está apresentando.');
    setEnviando(true);
    try {
      const r = await api.agendarPublico(slug, {
        tipo_id: tipoId,
        data: dia,
        hora,
        cliente_nome: nome.trim(),
        telefone: fone,
        carro: carro.trim(),
        problema: problema.trim(),
        ...(placa.trim() ? { placa: placa.trim() } : {}),
      });
      setPronto(r);
      setPasso('pronto');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // alguém levou o horário no meio: volta a escolher, com a lista atualizada
        setAviso(err.message);
        setHora(null);
        setPasso('dia');
        carregarHorarios(dia);
        carregarDias();
      } else setErro(err instanceof Error ? err.message : 'Não foi possível confirmar o agendamento.');
    } finally {
      setEnviando(false);
    }
  };

  const baixarIcs = () => {
    if (!pronto || !oficina) return;
    const ics = gerarIcs({
      titulo: `Atendimento — ${oficina.nome}`,
      inicio: pronto.inicio,
      fim: pronto.fim,
      local: oficina.endereco ?? undefined,
      descricao: `${carro.trim()} · ${problema.trim()}`,
    });
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'agendamento.ics' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const mesRotulo = new Date(ano, mesNum - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  return (
    <div className="min-h-dvh w-full bg-canvas text-ink">
      <main id="conteudo-principal" className="relative flex min-h-dvh flex-col px-4 pb-10 pt-3 sm:px-8">
        <div className="mx-auto flex w-full max-w-md items-center justify-between pb-4">
          <Logo tamanho={28} />
          <ThemeToggle />
        </div>
        <div className="mx-auto w-full max-w-md space-y-5 rounded-2xl bg-surface p-5 sm:p-8">
          {erroLink ? (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{erroLink}</span>
            </p>
          ) : !oficina ? (
            <div className="flex items-center justify-center gap-3 py-10 text-ink-muted" role="status">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Carregando…
            </div>
          ) : (
            <>
              <header className="space-y-1">
                <h1 className="text-xl font-semibold text-balance">{oficina.nome}</h1>
                {oficina.endereco && <p className="text-sm text-ink-muted">{oficina.endereco}</p>}
              </header>

              {passo === 'pronto' && pronto && dia && hora ? (
                <section aria-label="Agendamento confirmado" className="space-y-4">
                  <p role="status" className="flex items-start gap-2 text-base font-semibold text-success">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Agendamento confirmado</span>
                  </p>
                  <p className="text-lg font-medium text-ink">
                    {rotuloLongo(dia)} às {horaBR(pronto.inicio)}
                  </p>
                  <p className="text-sm text-ink-muted text-pretty">{pronto.mensagem_confirmacao}</p>
                  <div className="flex flex-col gap-2">
                    <Button icone={CalendarPlus} onClick={baixarIcs}>
                      Adicionar ao calendário
                    </Button>
                    {pronto.oficina_whatsapp && (
                      <a
                        className={classesBotao('secundario')}
                        href={linkWhatsApp(pronto.oficina_whatsapp, `Olá! Acabei de agendar para ${rotuloLongo(dia)} às ${horaBR(pronto.inicio)} (${nome.trim()}).`)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                        Falar no WhatsApp da oficina
                      </a>
                    )}
                  </div>
                </section>
              ) : passo === 'dados' && dia && hora ? (
                <form onSubmit={enviar} className="space-y-4" noValidate>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3 py-2">
                    <p className="text-sm font-medium text-ink">
                      {rotuloLongo(dia)} às {hora}
                    </p>
                    <Button variante="fantasma" tamanho="sm" onClick={() => setPasso('dia')}>
                      Alterar
                    </Button>
                  </div>
                  <Field rotulo="Seu nome">
                    <input className={CLASSE_CAMPO} value={nome} maxLength={120} autoComplete="name" onChange={(e) => setNome(e.target.value)} />
                  </Field>
                  <Field rotulo="Seu WhatsApp (com DDD)">
                    <input className={CLASSE_CAMPO} value={telefone} maxLength={20} inputMode="tel" autoComplete="tel" onChange={(e) => setTelefone(e.target.value)} />
                  </Field>
                  <Field rotulo="Carro (modelo e ano)">
                    <input className={CLASSE_CAMPO} value={carro} maxLength={120} onChange={(e) => setCarro(e.target.value)} />
                  </Field>
                  <Field rotulo="O que o carro está apresentando?">
                    <textarea className={`${CLASSE_CAMPO} h-24 py-2`} value={problema} maxLength={500} onChange={(e) => setProblema(e.target.value)} />
                  </Field>
                  <Field rotulo="Placa (opcional)">
                    <input className={`${CLASSE_CAMPO} uppercase`} value={placa} maxLength={8} onChange={(e) => setPlaca(e.target.value)} />
                  </Field>
                  {erro && (
                    <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{erro}</span>
                    </p>
                  )}
                  <Button type="submit" carregando={enviando} className="w-full">
                    Confirmar agendamento
                  </Button>
                </form>
              ) : (
                <section aria-label="Escolher dia e horário" className="space-y-4">
                  {aviso && (
                    <p role="alert" className="rounded-lg bg-warning/15 px-3 py-2 text-sm font-medium text-ink">
                      {aviso}
                    </p>
                  )}
                  {oficina.tipos.length > 1 && (
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-medium text-ink">O que você precisa?</legend>
                      <div className="flex flex-wrap gap-2">
                        {oficina.tipos.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            aria-pressed={tipoId === t.id}
                            onClick={() => {
                              setTipoId(t.id);
                              setDia(null);
                              setHorarios(null);
                            }}
                            className={`min-h-11 rounded-lg px-3 text-sm font-medium ${tipoId === t.id ? 'bg-brand text-on-brand' : 'bg-muted text-ink hover:bg-line'}`}
                          >
                            {t.nome}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Button variante="fantasma" tamanho="sm" aria-label="Mês anterior" disabled={mes <= limites.min} onClick={() => trocarMes(-1)}>
                        <ChevronLeft size={18} aria-hidden="true" />
                      </Button>
                      <h2 className="text-sm font-semibold text-ink first-letter:uppercase">{mesRotulo}</h2>
                      <Button variante="fantasma" tamanho="sm" aria-label="Próximo mês" disabled={mes >= limites.max} onClick={() => trocarMes(1)}>
                        <ChevronRight size={18} aria-hidden="true" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-7 gap-1 text-center" role="group" aria-label={`Dias de ${mesRotulo}`}>
                      {DIAS_SEMANA.map((d, i) => (
                        <span key={i} aria-hidden="true" className="py-1 text-xs font-medium text-ink-subtle">
                          {d}
                        </span>
                      ))}
                      {Array.from({ length: primeiroDia }, (_, i) => (
                        <span key={`v${i}`} />
                      ))}
                      {Array.from({ length: diasNoMes }, (_, i) => {
                        const iso = diaISO(ano, mesNum, i + 1);
                        const status = dias?.[iso];
                        const livre = status === 'LIVRE';
                        return (
                          <button
                            key={iso}
                            type="button"
                            disabled={!livre}
                            aria-pressed={dia === iso}
                            aria-label={`${rotuloLongo(iso)}${status === 'LOTADO' ? ', lotado' : status === 'FERIADO' ? ', feriado' : livre ? '' : ', indisponível'}`}
                            onClick={() => escolherDia(iso)}
                            className={`min-h-11 rounded-lg text-sm tabular-nums ${
                              dia === iso ? 'bg-brand font-semibold text-on-brand' : livre ? 'bg-muted font-medium text-ink hover:bg-line' : 'cursor-not-allowed text-ink-subtle/60'
                            }`}
                          >
                            {i + 1}
                          </button>
                        );
                      })}
                    </div>
                    {!dias && !erro && (
                      <p className="text-xs text-ink-muted" role="status">
                        Carregando dias disponíveis…
                      </p>
                    )}
                  </div>

                  {dia && (
                    <div className="space-y-2" aria-live="polite">
                      <h2 className="text-sm font-semibold text-ink">Horários em {rotuloLongo(dia)}</h2>
                      {horarios === null ? (
                        <p className="text-xs text-ink-muted">Carregando horários…</p>
                      ) : horarios.length === 0 ? (
                        <p className="text-sm text-ink-muted">Sem horários livres neste dia. Escolha outro.</p>
                      ) : (
                        <div className="grid grid-cols-4 gap-2">
                          {horarios.map((h) => (
                            <button
                              key={h}
                              type="button"
                              onClick={() => {
                                setHora(h);
                                setAviso(null);
                                setErro(null);
                                setPasso('dados');
                              }}
                              className="min-h-11 rounded-lg bg-muted text-sm font-medium tabular-nums text-ink hover:bg-line"
                            >
                              {h}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {erro && (
                    <p role="alert" className="text-sm font-medium text-danger">
                      {erro}
                    </p>
                  )}
                  <p className="text-xs text-ink-muted">
                    Agendamentos abertos até {oficina.janela_max_dias} dias à frente.
                  </p>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
