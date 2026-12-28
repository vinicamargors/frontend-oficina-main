import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Skeleton } from '../../src/components/ui/Skeleton';

export { Badge, Button, Skeleton };
export { Field } from '../../src/components/ui/Field';
export { Panel } from '../../src/components/ui/Panel';
export { Tabs } from '../../src/components/ui/Tabs';
export { Folha } from '../../src/components/Folha';
export { CLASSE_CAMPO } from '../../src/components/ui/campo';
export { formatBRL, formatData, linkWhatsApp } from '../../src/lib/format';

export const STATUS: Record<string, { texto: string; tom: 'sucesso' | 'alerta' | 'perigo' | 'neutro' }> = {
  ATIVA: { texto: 'Ativa', tom: 'sucesso' }, TESTE: { texto: 'Teste grátis', tom: 'alerta' }, ATRASADA: { texto: 'Atrasada', tom: 'perigo' }, CANCELADA: { texto: 'Cancelada', tom: 'neutro' },
};
export const SeloStatus = ({ status }: { status: string | null }) => {
  const s = STATUS[status ?? ''] ?? { texto: 'Sem assinatura', tom: 'neutro' as const };
  return <Badge tom={s.tom}>{s.texto}</Badge>;
};

export function Titulo({ children, acoes }: { children: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[1.375rem] font-semibold text-balance">{children}</h1>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Aviso({ children, aoRepetir }: { children: ReactNode; aoRepetir?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger">
      <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {aoRepetir && <Button variante="secundario" tamanho="sm" onClick={aoRepetir}>Tentar de novo</Button>}
    </div>
  );
}

/** Uso contra o limite do plano, como o marcador de combustível: enche até o limite e muda de cor perto do fim. */
export function Medidor({ rotulo, uso, max }: { rotulo: string; uso: number; max: number | null }) {
  const pct = max ? Math.min(100, (uso / max) * 100) : 0;
  const cor = max === 0 ? 'bg-line-strong' : pct >= 100 ? 'bg-danger' : pct >= 90 ? 'bg-warning' : 'bg-brand';
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-ink-muted">{rotulo}</span>
        <span className="tabular-nums">
          {uso} <span className="text-ink-subtle">{max === null ? 'sem limite' : max === 0 ? 'não incluído' : `de ${max}`}</span>
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {max !== null && <div className={`h-full rounded-full ${cor}`} style={{ width: `${pct}%` }} />}
      </div>
    </div>
  );
}

export const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const dataBr = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
export const tamanho = (b: number) => (b >= 1 << 30 ? `${(b / (1 << 30)).toFixed(1)} GB` : b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`).replace('.', ',');
/** Campo numérico do formulário: vazio = null (sem limite). */
export const numero = (v: string): number | null => (v.trim() === '' ? null : Number(v.replace(',', '.')));

export function Linha({ children, aoClicar }: { children: ReactNode; aoClicar?: () => void }) {
  const c = 'block w-full px-4 py-3 text-left first:rounded-t-2xl last:rounded-b-2xl';
  return aoClicar ? (
    <li><button type="button" onClick={aoClicar} className={`${c} min-h-11 rounded-lg hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand`}>{children}</button></li>
  ) : <li className={c}>{children}</li>;
}
export const Lista = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-line rounded-2xl bg-surface">{children}</ul>;
