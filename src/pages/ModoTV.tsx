import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '../components/ui';
import { STATUS_OS } from '../components/ui/status';
import type { CartaoTV, ChegadaTV, EtapaTV } from '../types';
import { horaBR, rotuloCurto } from './agenda/grade';
import { QrCodePix } from '../components/QrCodePix';
import { INTERVALO_TV_MS, useSessaoTV } from './tv/useSessaoTV';

const ETAPAS: EtapaTV[] = ['ORCAMENTO', 'AGUARDANDO_PECA', 'EXECUCAO', 'FINALIZADO'];
const STATUS_CHEGADA: Record<string, string> = { CONFIRMADO: 'Confirmado', CHEGOU: 'Chegou', NAO_COMPARECEU: 'Não veio' };

function haQuanto(iso: string | null, agora: number): string | null {
  if (!iso) return null;
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.floor(h / 24)} dias`;
}

/** Rola devagar só quando o conteúdo não cabe; para no fim, volta ao topo. Sem animação se a pessoa pediu menos movimento. */
function AutoRolagem({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let quadro = 0;
    let pausaAte = performance.now() + 4000;
    let pos = 0;
    const passo = (t: number) => {
      if (el.scrollHeight > el.clientHeight + 4 && t >= pausaAte) {
        pos += 0.4; // ~24 px/s
        if (pos >= el.scrollHeight - el.clientHeight) {
          pos = 0;
          pausaAte = t + 6000;
          window.setTimeout(() => el.scrollTo({ top: 0 }), 4000);
        } else el.scrollTop = pos;
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, []);
  return (
    <div ref={ref} className={`min-h-0 overflow-hidden ${className}`}>
      {children}
    </div>
  );
}

function Cartao({ c, agora }: { c: CartaoTV; agora: number }) {
  return (
    <li className="rounded-xl bg-surface px-4 py-3 ring-1 ring-line">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-mono text-3xl font-bold tracking-wider text-ink">{c.placa ?? '—'}</span>
        {c.numero != null && <span className="text-lg tabular-nums text-ink-muted">#{c.numero}</span>}
      </div>
      <p className="truncate text-xl text-ink">{[c.modelo, c.cliente_primeiro_nome].filter(Boolean).join(' · ') || '—'}</p>
      <p className="truncate text-lg text-ink-muted">
        {[c.mecanico_nome, c.desde && `parada ${haQuanto(c.desde, agora)}`].filter(Boolean).join(' · ')}
      </p>
    </li>
  );
}

function Chegada({ e, novo }: { e: ChegadaTV; novo: boolean }) {
  return (
    <li className={`rounded-xl px-4 py-3 ring-1 ${novo ? 'bg-brand/15 ring-brand' : 'bg-surface ring-line'}`}>
      <div className="flex items-baseline gap-3">
        <span className="text-2xl font-bold tabular-nums text-ink">{horaBR(e.inicio)}</span>
        <span className="min-w-0 flex-1 truncate text-2xl text-ink">{e.cliente_primeiro_nome ?? '—'}</span>
        {novo && <span className="rounded-full bg-brand px-2.5 py-0.5 text-base font-semibold text-on-brand">Novo</span>}
      </div>
      <p className="truncate text-lg text-ink-muted">
        {[e.carro, e.placa, e.problema].filter(Boolean).join(' · ')}
        {STATUS_CHEGADA[e.status] && <span className="ml-2 font-medium text-ink">· {STATUS_CHEGADA[e.status]}</span>}
      </p>
    </li>
  );
}

/** Rodinha no canto: quanto falta para a próxima atualização (45 s). */
function Contagem({ proximaEm, reconectando }: { proximaEm: number | null; reconectando: boolean }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const resta = proximaEm ? Math.max(0, Math.ceil((proximaEm - agora) / 1000)) : 0;
  const frac = Math.min(1, resta / (INTERVALO_TV_MS / 1000));
  const r = 16;
  const volta = 2 * Math.PI * r;
  return (
    <div className="fixed bottom-4 right-4 flex items-center gap-2 text-base text-ink-subtle" role="status" aria-label={reconectando ? 'Reconectando' : `Atualiza em ${resta} segundos`}>
      {reconectando && <span>Reconectando…</span>}
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="size-10 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="3" className="stroke-line" />
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="3" strokeLinecap="round" className={reconectando ? 'stroke-warning' : 'stroke-brand'}
          strokeDasharray={volta} strokeDashoffset={volta * (1 - frac)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
      </svg>
      <span className="w-6 tabular-nums">{resta}</span>
    </div>
  );
}

/** Antes de parear: código grande e QR que abre o Mecanify no celular já com o código. */
function TelaDeCodigo({ codigo, logo }: { codigo: string | null; logo: number }) {
  const link = codigo ? `${window.location.origin}/?parear_tv=${codigo}` : '';
  return (
    <main className="dark flex min-h-dvh flex-col items-center justify-center gap-8 bg-canvas p-10 text-center text-ink">
      <Logo tamanho={logo} />
      <h1 className="text-5xl font-semibold text-balance">Conecte-se com o seu sistema</h1>
      {codigo ? (
        <div className="flex flex-wrap items-center justify-center gap-12">
          <div className="rounded-2xl bg-white p-4">
            <QrCodePix payload={link} rotulo="QR para conectar esta TV pelo celular" tamanho={240} className="[&_svg]:size-[15rem]" />
          </div>
          <div className="space-y-3">
            <p className="text-2xl text-ink-muted">Código</p>
            <p className="font-mono text-8xl font-bold tracking-[0.3em] tabular-nums">
              {codigo}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-2xl text-ink-muted">Gerando o código…</p>
      )}
      <p className="max-w-2xl text-2xl text-ink-muted text-pretty">
        No Mecanify, abra <strong className="text-ink">Radar do pátio › Modo TV</strong> e digite o código, ou leia o QR com o celular.
      </p>
    </main>
  );
}

function Relogio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="tabular-nums">{horaBR(agora.toISOString())}</span>;
}

/** Tela da TV da oficina (sem login): pátio por etapa à esquerda, chegadas de hoje e da semana à direita. Tema escuro sempre. */
/**
 * O navegador só entra em tela cheia depois de um gesto (regra de todos os navegadores, inclusive TV e Fire Stick):
 * o primeiro OK do controle, tecla ou toque já pede a tela cheia. Enquanto não estiver, mostra a dica.
 */
function useTelaCheia() {
  const suporta = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  const [cheia, setCheia] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    if (!suporta) return;
    const pedir = () => {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
    };
    const mudou = () => setCheia(!!document.fullscreenElement);
    window.addEventListener('keydown', pedir);
    window.addEventListener('pointerdown', pedir);
    document.addEventListener('fullscreenchange', mudou);
    return () => {
      window.removeEventListener('keydown', pedir);
      window.removeEventListener('pointerdown', pedir);
      document.removeEventListener('fullscreenchange', mudou);
    };
  }, [suporta]);
  return suporta && !cheia;
}

function DicaTelaCheia() {
  return (
    <p className="fixed bottom-4 left-4 rounded-lg bg-muted/80 px-3 py-1.5 text-base text-ink-muted">
      Aperte OK no controle (ou F11) para tela cheia
    </p>
  );
}

/**
 * TVs mostram o site numa tela "virtual" que varia (960×540 numa de 55", 1920×1080 noutra, 4:3 nas antigas). Todo o
 * painel é medido em rem, então basta a fonte da raiz acompanhar a tela: o mesmo desenho, maior ou menor, sem quebrar.
 * 16px em 1440×900, a referência do layout.
 */
function useEscalaDaTela() {
  const [rem, setRem] = useState(16);
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    const antes = raiz.style.fontSize;
    raiz.style.fontSize = 'min(1.11vw, 1.78vh)';
    const medir = () => setRem(parseFloat(getComputedStyle(raiz).fontSize) || 16);
    medir();
    window.addEventListener('resize', medir);
    return () => {
      window.removeEventListener('resize', medir);
      raiz.style.fontSize = antes;
    };
  }, []);
  return rem; // px de 1rem, para o que é medido em px (logo)
}

export function ModoTV() {
  const rem = useEscalaDaTela();
  const dicaTelaCheia = useTelaCheia();
  const { codigo, dados, reconectando, proximaEm } = useSessaoTV();

  // escuro sempre: a classe vai no <main> (os tokens de .dark valem por escopo), sem mexer no tema salvo da pessoa
  useEffect(() => {
    document.title = 'Mecanify · TV';
  }, []);

  if (!dados)
    return (
      <>
        <TelaDeCodigo codigo={codigo} logo={rem * 3.5} />
        {dicaTelaCheia && <DicaTelaCheia />}
      </>
    );

  const agora = Date.now();
  const chaveNovo = (e: ChegadaTV) => `${e.inicio}|${e.cliente_primeiro_nome}`;
  const novos = new Set(dados.novos.map(chaveNovo));
  const { ocupadas, total } = dados.vagas;
  const corVagas = ocupadas > total ? 'text-danger' : ocupadas === total ? 'text-warning' : 'text-ink';

  return (
    <main className="dark flex h-dvh flex-col gap-5 overflow-hidden bg-canvas p-6 text-ink">
      <header className="flex items-center justify-between gap-6">
        <div className="flex min-w-0 items-center gap-4">
          <Logo tamanho={rem * 2.5} />
          <h1 className="truncate text-3xl font-semibold">{dados.oficina.nome}</h1>
        </div>
        <div className="flex items-center gap-8 text-3xl font-semibold">
          <span className={`tabular-nums ${corVagas}`} aria-label={`Vagas ocupadas: ${ocupadas} de ${total}`}>
            Vagas {ocupadas}/{total}
          </span>
          <Relogio />
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[65fr_35fr] gap-6">
        <section aria-label="Pátio" className="grid min-h-0 grid-cols-4 gap-4">
          {ETAPAS.map((etapa) => (
            <div key={etapa} className="flex min-h-0 flex-col gap-3 rounded-2xl bg-muted/40 p-3">
              <h2 className="flex items-baseline justify-between px-1 text-2xl font-semibold">
                {STATUS_OS[etapa].rotulo}
                <span className="tabular-nums text-ink-muted">{dados.patio[etapa].length}</span>
              </h2>
              <AutoRolagem>
                <ul className="space-y-3">
                  {dados.patio[etapa].map((c, i) => (
                    <Cartao key={`${c.numero}-${i}`} c={c} agora={agora} />
                  ))}
                </ul>
              </AutoRolagem>
            </div>
          ))}
        </section>

        <section aria-label="Agenda" className="flex min-h-0 flex-col gap-4">
          <h2 className="text-2xl font-semibold">Chegando hoje</h2>
          <AutoRolagem className="flex-[3]">
            {dados.hoje.length ? (
              <ul className="space-y-3">
                {dados.hoje.map((e, i) => (
                  <Chegada key={`${chaveNovo(e)}-${i}`} e={e} novo={novos.has(chaveNovo(e))} />
                ))}
              </ul>
            ) : (
              <p className="text-xl text-ink-muted">Nenhum agendamento para hoje.</p>
            )}
          </AutoRolagem>
          <h2 className="text-2xl font-semibold">Próximos dias</h2>
          <AutoRolagem className="flex-[2]">
            <ul className="space-y-2">
              {dados.semana.map(({ dia, chegadas }) => (
                <li key={dia} className="flex items-baseline gap-3 text-xl">
                  <span className="w-24 shrink-0 font-semibold">{rotuloCurto(dia)}</span>
                  <span className="min-w-0 truncate text-ink-muted">
                    {chegadas.length
                      ? chegadas.map((e) => `${horaBR(e.inicio)} ${e.cliente_primeiro_nome ?? ''}${novos.has(chaveNovo(e)) ? ' (novo)' : ''}`).join(' · ')
                      : '—'}
                  </span>
                </li>
              ))}
            </ul>
          </AutoRolagem>
        </section>
      </div>
      <Contagem proximaEm={proximaEm} reconectando={reconectando} />
      {dicaTelaCheia && <DicaTelaCheia />}
    </main>
  );
}
