import { ChevronRight, CircleCheck } from 'lucide-react';
import { useDados, type Eu, type Oficina, type Servidor } from '../api';
import { pendencias, problemas } from '../pendencias';
import { Aviso, formatBRL, Linha, Lista, Skeleton } from '../ui';

interface Saude { api: { ok: boolean; ms: number }; banco: { ok: boolean; ms: number } }

export function Inicio({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar } = useDados<Oficina[]>('/oficinas');
  const saude = useDados<Saude>('/saude');
  const servidores = useDados<{ vms: Servidor[] }>(eu.perfil === 'SUPER_ADMIN' ? '/servidores' : null);

  if (!dados) return erro ? <Aviso aoRepetir={recarregar}>{erro}</Aviso> : <Skeleton linhas={6} />;
  const lista = [
    ...(servidores.dados?.vms ?? []).flatMap((v) => problemas(v).map((p) => ({ ...p, titulo: `Servidor ${v.nome}`, destino: '/servidor' }))),
    ...pendencias(dados).map((p) => ({ texto: p.texto, grave: p.grave, titulo: p.oficina.nome, destino: `/oficinas/${p.oficina.empresa_id}` })),
  ];
  const reais = dados.filter((o) => !o.empresa_teste && o.ativo);
  const pagantes = reais.filter((o) => (o.mrr ?? 0) > 0);
  const n = lista.length;

  const numeros: [string, string][] = [
    ...(reais.some((o) => o.mrr !== undefined)
      ? [['Receita por mês', formatBRL(reais.reduce((s, o) => s + (o.mrr ?? 0), 0))], ['Oficinas pagando', String(pagantes.length)]] as [string, string][]
      : []),
    ['Em teste grátis', String(reais.filter((o) => o.status_efetivo === 'TESTE').length)],
    ['Oficinas ativas', String(reais.length)],
    ['OS abertas no mês', String(reais.reduce((s, o) => s + o.os_mes, 0))],
  ];

  return (
    <>
      <p className="text-sm text-ink-muted">Olá, {eu.nome.split(' ')[0]}</p>
      <h1 className="mb-5 mt-1 text-2xl font-semibold leading-tight text-balance md:text-[1.75rem]">
        {n === 0 ? 'Nada pede atenção hoje' : n === 1 ? '1 ponto pede atenção hoje' : `${n} pontos pedem atenção hoje`}
      </h1>
      {erro && <div className="mb-4"><Aviso aoRepetir={recarregar}>{erro}</Aviso></div>}

      {n > 0 ? (
        <Lista>
          {lista.map((p, i) => (
            <Linha key={i} aoClicar={() => { window.location.hash = p.destino; }}>
              <span className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.titulo}</span>
                  <span className={`block text-sm ${p.grave ? 'text-danger' : 'text-ink-muted'}`}>{p.texto}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-ink-subtle" aria-hidden="true" />
              </span>
            </Linha>
          ))}
        </Lista>
      ) : (
        <p className="flex items-center gap-2 text-sm text-ink-muted"><CircleCheck size={18} className="text-success" aria-hidden="true" />Pagamentos em dia, sem limite estourado e todas abrindo OS.</p>
      )}

      <h2 className="mb-2 mt-9 font-semibold">O negócio agora</h2>
      <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
        {numeros.map(([r, v]) => (
          <div key={r} className="flex flex-col-reverse justify-end border-t border-line py-3">
            <dt className="text-sm text-ink-muted">{r}</dt>
            <dd className="text-xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mb-2 mt-9 font-semibold">Sistema</h2>
      <dl className="divide-y divide-line border-y border-line text-sm">
        {([['API das oficinas (Oracle)', saude.dados?.api], ['Banco de dados (Supabase)', saude.dados?.banco]] as const).map(([r, s]) => (
          <div key={r} className="flex justify-between gap-3 py-3">
            <dt>{r}</dt>
            <dd className={s ? (s.ok ? 'text-success' : 'font-medium text-danger') : 'text-ink-subtle'}>
              {s ? (s.ok ? `No ar, ${s.ms} ms` : 'Fora do ar') : saude.erro ? 'Não foi possível checar' : 'Checando…'}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
