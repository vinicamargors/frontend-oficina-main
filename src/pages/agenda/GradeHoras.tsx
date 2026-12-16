import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as PEvent, type ReactNode } from 'react';
import { Ban } from 'lucide-react';
import type { AgendaConfig, EventoAgenda, FeriadoAgenda } from '../../types';
import { ocupacaoMaxDoDia } from './datas';
import { CartaoEvento } from './CartaoEvento';
import { SLOT_MIN, SLOT_REM, eFundo, eTrilho, empacotarFaixas, encerrado, eventosDoDia, expedienteDoDia, faixaDeHoras, hhmm, minutosAgoraBR, rotuloCurto, rotuloLongo } from './grade';

/** Largura do trilho da reserva de vários dias e o espaço que ele tira dos carros ao lado. */
const TRILHO_PX = 14;
const COLUNA_MIN_REM = 9;
const rem = (min: number) => `${(min / SLOT_MIN) * SLOT_REM}rem`;
const LINHAS: CSSProperties = {
  backgroundImage: `repeating-linear-gradient(to bottom, rgb(var(--c-line) / 0.6) 0 1px, transparent 1px ${SLOT_REM}rem)`,
};
const HACHURA: CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(135deg, rgb(var(--c-line-strong) / 0.35) 0 1px, transparent 1px 7px)',
};

/** "Seg 15 · 3/4": dia, ocupação máxima de vagas (âmbar ao lotar, vermelho acima) e marca de bloqueio. */
export function RotuloDia({ dia, eventos, config, hoje, feriado }: { dia: string; eventos: EventoAgenda[]; config: AgendaConfig | null; hoje: string; feriado?: FeriadoAgenda }) {
  const ocup = ocupacaoMaxDoDia(eventos, dia);
  const vagas = config?.vagas ?? null;
  const cor = vagas == null ? 'text-ink-muted' : ocup > vagas ? 'text-danger' : ocup === vagas ? 'text-warning' : 'text-ink-muted';
  const bloqueado = eventos.some((e) => e.tipo === 'BLOQUEIO' && !encerrado(e) && eventosDoDia([e], dia).length > 0);
  return (
    <span className="inline-flex max-w-full flex-col items-start">
    <span className="inline-flex items-center gap-1.5">
      <span className={dia === hoje ? 'font-semibold text-brand-ink' : 'font-medium text-ink'} aria-current={dia === hoje ? 'date' : undefined}>
        {rotuloCurto(dia)}
      </span>
      <span className={`tabular-nums ${cor}`}>
        {' · '}
        {ocup}
        {vagas != null && `/${vagas}`}
      </span>
      {bloqueado && <Ban size={14} className="text-ink-muted" role="img" aria-label="Tem bloqueio" />}
    </span>
      {feriado && (
        <span title={feriado.nome} className="max-w-full truncate text-xs font-medium text-brand-ink">
          <span className="sr-only">Feriado: </span>
          {feriado.nome}
        </span>
      )}
    </span>
  );
}

function Faixa({ de, ate, iniMin, fimMin, className, style, children }: { de: number; ate: number; iniMin: number; fimMin: number; className: string; style?: CSSProperties; children?: ReactNode }) {
  const a = Math.max(de, iniMin);
  const b = Math.min(ate, fimMin);
  if (b <= a) return null;
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 ${className}`} style={{ top: rem(a - iniMin), height: rem(b - a), ...style }}>
      {children}
    </div>
  );
}

/**
 * Grade de 30 min no horário de funcionamento, uma coluna por dia. Rola na vertical dentro da página (cabeçalho fixo),
 * nunca na horizontal. Eventos de vários dias viram uma barra contínua em cada dia coberto.
 */
export function GradeHoras({
  dias,
  eventos,
  config,
  hoje,
  agoraMin = null,
  feriados = {},
  onAbrir,
  onVazio,
}: {
  dias: string[];
  feriados?: Record<string, FeriadoAgenda>;
  eventos: EventoAgenda[];
  config: AgendaConfig | null;
  hoje: string;
  /** Minutos desde 00:00 de Brasília: desenha a linha do "agora" no dia de hoje. */
  agoraMin?: number | null;
  onAbrir?: (e: EventoAgenda) => void;
  /** Clique (ou arrasto, com `fim`) num horário livre da coluna: dia e `HH:MM` arredondados para a faixa de 30 min. */
  onVazio?: (dia: string, hora: string, fim?: string) => void;
}) {
  const { iniMin, fimMin } = faixaDeHoras(dias, config, eventos);
  const alturaRem = ((fimMin - iniMin) / SLOT_MIN) * SLOT_REM;
  // Semana: colunas com no mínimo 9rem; se não couberem (641 a ~1100px), a grade rola na horizontal só dentro do seu quadro.
  const largura = dias.length > 1 ? COLUNA_MIN_REM : 0;
  const colunas: CSSProperties = { gridTemplateColumns: `3rem repeat(${dias.length}, minmax(${largura}rem, 1fr))`, minWidth: `calc(3rem + ${dias.length * largura}rem)` };
  const rolagem = useRef<HTMLDivElement>(null);
  // Arrastar num horário livre seleciona uma faixa (como no Teams): índices das faixas de 30 min em `dia`.
  const [sel, setSel] = useState<{ dia: string; a: number; b: number } | null>(null);
  const arrastou = useRef(false);
  const nFaixas = (fimMin - iniMin) / SLOT_MIN;
  const faixaDoPonteiro = (ev: PEvent<HTMLDivElement>) => {
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const i = Math.floor((ev.clientY - ev.currentTarget.getBoundingClientRect().top) / (SLOT_REM * remPx));
    return Math.min(Math.max(i, 0), nFaixas - 1);
  };
  useEffect(() => {
    if (!sel) return;
    const sair = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      arrastou.current = true; // o clique que vem ao soltar o botão não pode abrir o agendar
      setSel(null);
    };
    window.addEventListener('keydown', sair);
    return () => window.removeEventListener('keydown', sair);
  }, [sel]);
  // Ao abrir: leva a hora de agora (hoje) ou o primeiro carro do período para a vista, sem animação.
  const chave = dias.join(',');
  useEffect(() => {
    const alvo =
      dias.includes(hoje)
        ? minutosAgoraBR()
        : Math.min(...dias.flatMap((d) => eventosDoDia(eventos, d).filter((x) => !eFundo(x.evento) && !encerrado(x.evento)).map((x) => x.seg.topoMin)), Infinity);
    if (!rolagem.current || alvo === Infinity) return;
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    rolagem.current.scrollTo({ top: Math.max(0, ((alvo - iniMin) / SLOT_MIN - 2) * SLOT_REM * remPx), behavior: 'auto' });
    // só ao mudar de período: recarregar os dados não pode tirar a pessoa de onde estava
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  const horas: number[] = [];
  for (let m = iniMin; m < fimMin; m += SLOT_MIN) if (m % 60 === 0) horas.push(m);

  return (
    <div
      ref={rolagem}
      data-grade-rolagem
      role="region"
      aria-label="Grade da agenda"
      tabIndex={0}
      className="max-h-[max(26rem,calc(100dvh-17rem))] overflow-auto rounded-2xl bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
    >
      <div className="sticky top-0 z-20 grid bg-surface text-sm" style={colunas}>
        <div />
        {dias.map((d) => (
          <div key={d} className="min-w-0 truncate border-l border-line px-2 py-2.5">
            <RotuloDia dia={d} eventos={eventos} config={config} hoje={hoje} feriado={feriados[d]} />
          </div>
        ))}
      </div>
      <div className="grid" style={colunas}>
        <div className="relative" style={{ height: `${alturaRem}rem` }} aria-hidden="true">
          {horas.map((m) => (
            <span key={m} className="absolute right-2 pt-1 text-xs leading-none tabular-nums text-ink-subtle" style={{ top: rem(m - iniMin) }}>
              {hhmm(m)}
            </span>
          ))}
        </div>
        {dias.map((d) => {
          const exp = expedienteDoDia(d, config, feriados[d]);
          // Evento de 1 minuto (chegou antes da hora, reserva liberada na hora) vira uma linha invisível: desenha com 1 faixa (30 min).
          const itens = eventosDoDia(eventos, d).map(({ evento, seg }) => {
            const topoReal = Math.max(seg.topoMin, iniMin);
            const fimReal = Math.min(seg.topoMin + seg.alturaMin, fimMin);
            if (fimReal <= topoReal) return { evento, seg, topo: topoReal, fim: fimReal };
            const topo = Math.min(topoReal, fimMin - SLOT_MIN);
            return { evento, seg, topo, fim: Math.min(fimMin, Math.max(fimReal, topo + SLOT_MIN)) };
          });
          const validos = itens.filter((i) => i.fim > i.topo);
          const fundos = validos.filter((i) => eFundo(i.evento));
          const longos = validos.filter((i) => !eFundo(i.evento) && eTrilho(i.evento, i.seg));
          const curtos = validos.filter((i) => !eFundo(i.evento) && !eTrilho(i.evento, i.seg));
          // reserva longa só vira trilho estreito se dividir o horário com outro carro; sozinha, é um cartão normal e legível
          const cruza = (a: { topo: number; fim: number }) => curtos.some((b) => b.topo < a.fim && a.topo < b.fim);
          const trilhos = longos.filter(cruza);
          const carros = empacotarFaixas([...curtos, ...longos.filter((i) => !cruza(i))]);
          const recuo = trilhos.length ? TRILHO_PX + 2 : 0; // os carros ficam à direita do trilho
          return (
            <div
              key={d}
              data-testid={`dia-${d}`}
              role="group"
              aria-label={rotuloLongo(d)}
              className="relative select-none border-l border-line"
              style={{ height: `${alturaRem}rem`, ...LINHAS }}
              onPointerDown={(ev) => {
                arrastou.current = false;
                // toque segue só o clique: arrastar com o dedo é rolar a grade
                if (!onVazio || ev.target !== ev.currentTarget || ev.button !== 0 || ev.pointerType === 'touch') return;
                ev.currentTarget.setPointerCapture(ev.pointerId);
                const i = faixaDoPonteiro(ev);
                setSel({ dia: d, a: i, b: i });
              }}
              onPointerMove={(ev) => {
                if (sel?.dia !== d) return;
                const i = faixaDoPonteiro(ev);
                if (i !== sel.b) setSel({ ...sel, b: i });
              }}
              onPointerUp={() => {
                if (sel?.dia !== d) return;
                arrastou.current = true;
                const lo = Math.min(sel.a, sel.b);
                const hi = Math.max(sel.a, sel.b);
                setSel(null);
                onVazio?.(d, hhmm(iniMin + lo * SLOT_MIN), lo === hi ? undefined : hhmm(iniMin + (hi + 1) * SLOT_MIN));
              }}
              onPointerCancel={() => setSel(null)}
              onClick={(ev) => {
                if (arrastou.current) {
                  arrastou.current = false;
                  return;
                }
                if (!onVazio || ev.target !== ev.currentTarget) return;
                const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
                const faixa = Math.floor((ev.clientY - ev.currentTarget.getBoundingClientRect().top) / (SLOT_REM * remPx));
                onVazio(d, hhmm(iniMin + faixa * SLOT_MIN));
              }}
            >
              {sel?.dia === d && (
                <div
                  aria-hidden="true"
                  data-testid="selecao-faixa"
                  className="pointer-events-none absolute inset-x-0.5 z-[12] rounded-md bg-brand/15 px-1.5 py-0.5 text-xs font-medium text-brand-ink ring-2 ring-inset ring-brand"
                  style={{ top: rem(Math.min(sel.a, sel.b) * SLOT_MIN), height: rem((Math.abs(sel.a - sel.b) + 1) * SLOT_MIN) }}
                >
                  {hhmm(iniMin + Math.min(sel.a, sel.b) * SLOT_MIN)}–{hhmm(iniMin + (Math.max(sel.a, sel.b) + 1) * SLOT_MIN)}
                </div>
              )}
              {exp && !exp.aberto && (
                <Faixa de={iniMin} ate={fimMin} iniMin={iniMin} fimMin={fimMin} className="bg-muted/60">
                  <span className="block p-2 text-xs text-ink-subtle">{feriados[d] ? `Fechado: ${feriados[d].nome}` : 'Fechado'}</span>
                </Faixa>
              )}
              {exp?.aberto && (
                <>
                  <Faixa de={iniMin} ate={exp.inicio} iniMin={iniMin} fimMin={fimMin} className="bg-muted/60" />
                  <Faixa de={exp.fim} ate={fimMin} iniMin={iniMin} fimMin={fimMin} className="bg-muted/60" />
                  {exp.almoco && <Faixa de={exp.almoco[0]} ate={exp.almoco[1]} iniMin={iniMin} fimMin={fimMin} className="bg-muted/40" style={HACHURA} />}
                </>
              )}
              {fundos.map(({ evento, seg, topo, fim }) => (
                <CartaoEvento
                  key={evento.id}
                  evento={evento}
                  onAbrir={onAbrir}
                  continuaAntes={seg.continuaAntes}
                  continuaDepois={seg.continuaDepois}
                  className="absolute left-0.5 z-[1]"
                  style={{ top: rem(topo - iniMin), height: rem(fim - topo), width: 'calc(100% - 4px)' }}
                />
              ))}
              {trilhos.map(({ evento, seg, topo, fim }) => (
                <CartaoEvento
                  key={evento.id}
                  evento={evento}
                  onAbrir={onAbrir}
                  densidade="trilho"
                  continuaAntes={seg.continuaAntes}
                  continuaDepois={seg.continuaDepois}
                  className="absolute left-0.5 z-10"
                  style={{ top: rem(topo - iniMin), height: rem(fim - topo) }}
                />
              ))}
              {carros.map(({ evento, seg, topo, fim, faixa, faixas }) => (
                <CartaoEvento
                  key={evento.id}
                  evento={evento}
                  onAbrir={onAbrir}
                  continuaAntes={seg.continuaAntes}
                  continuaDepois={seg.continuaDepois}
                  estreito={faixas > 1}
                  className="absolute z-10"
                  style={{
                    top: `calc(${rem(topo - iniMin)} + 1px)`,
                    height: `calc(${rem(fim - topo)} - 2px)`,
                    left: `calc(${recuo}px + ${faixa} / ${faixas} * (100% - ${recuo}px) + 2px)`,
                    width: `calc((100% - ${recuo}px) / ${faixas} - 4px)`,
                  }}
                />
              ))}
              {agoraMin != null && d === hoje && agoraMin >= iniMin && agoraMin <= fimMin && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-[15] h-0.5 bg-brand" style={{ top: rem(agoraMin - iniMin) }}>
                  <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-brand" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
