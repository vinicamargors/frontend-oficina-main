import { useState } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { api, useDados, type Oficina } from '../api';
import { useDebouncedValue } from '../../../src/lib/useDebouncedValue';
import { Aviso, Button, CLASSE_CAMPO, Field, Medidor, Panel, Skeleton, Tabs, tamanho, Titulo } from '../ui';

type LinhaBanco = Record<string, unknown>;
const texto = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function Banco() {
  const [aba, setAba] = useState('saude');
  return (
    <>
      <Titulo>Banco de dados</Titulo>
      <Tabs rotuloGrupo="Banco de dados" ativo={aba} aoMudar={setAba} idPainel="painel-banco" itens={[{ id: 'saude', rotulo: 'Saúde' }, { id: 'tabelas', rotulo: 'Tabelas' }, { id: 'sql', rotulo: 'SQL' }]} />
      <div id="painel-banco" role="tabpanel" aria-labelledby={`aba-${aba}`} className="mt-5">
        {aba === 'saude' ? <Saude /> : aba === 'tabelas' ? <Tabelas /> : <Sql />}
      </div>
    </>
  );
}

interface Telemetria {
  tamanho_bytes: number; conexoes_ativas: number; conexoes_ociosas: number; conexoes_max: number; cache_hit_pct: number | null;
  tabelas: { tabela: string; bytes: number; linhas: number }[] | null; lentas: { query: string; chamadas: number; media_ms: number; total_ms: number }[] | null;
}

function Saude() {
  const { dados: d, erro, carregando, recarregar } = useDados<Telemetria>('/banco');
  if (!d) return erro ? <Aviso aoRepetir={recarregar}>{erro}</Aviso> : <Skeleton linhas={6} />;
  const maior = Math.max(1, ...(d.tabelas ?? []).map((t) => t.bytes));
  return (
    <div className="space-y-8">
      {erro && <Aviso aoRepetir={recarregar}>{erro}</Aviso>}
      <Panel className="space-y-4">
        <p><span className="text-xl font-semibold tabular-nums">{tamanho(d.tamanho_bytes)}</span> <span className="text-sm text-ink-muted">em disco. {d.cache_hit_pct?.toLocaleString('pt-BR') ?? '—'}% das leituras saem da memória.</span></p>
        <Medidor rotulo={`Conexões abertas (${d.conexoes_ativas} trabalhando)`} uso={d.conexoes_ativas + d.conexoes_ociosas} max={d.conexoes_max} />
        <Button variante="secundario" tamanho="sm" carregando={carregando} onClick={recarregar}>Atualizar</Button>
      </Panel>
      <section>
        <h2 className="mb-3 font-semibold">Maiores tabelas</h2>
        <ul className="space-y-3">
          {d.tabelas?.map((t) => (
            <li key={t.tabela}>
              <div className="flex justify-between gap-3 text-sm"><span className="truncate">{t.tabela}</span><span className="shrink-0 tabular-nums text-ink-muted">{t.linhas.toLocaleString('pt-BR')} linhas, {tamanho(t.bytes)}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(1, (t.bytes / maior) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-3 font-semibold">Consultas mais lentas</h2>
        <ul className="divide-y divide-line border-y border-line">
          {d.lentas?.map((q, i) => (
            <li key={i} className="py-3">
              <p className="text-sm tabular-nums">{q.media_ms.toLocaleString('pt-BR')} ms em média, {q.chamadas.toLocaleString('pt-BR')} vezes</p>
              <code className="mt-1 line-clamp-3 break-all font-mono text-xs text-ink-muted">{q.query}</code>
            </li>
          )) ?? <li className="py-3 text-sm text-ink-muted">Nada registrado ainda.</li>}
        </ul>
      </section>
    </div>
  );
}

function Registros({ linhas }: { linhas: LinhaBanco[] }) {
  if (!linhas.length) return <p className="py-6 text-sm text-ink-muted">Nenhum registro.</p>;
  const todas = [...new Set(linhas.flatMap(Object.keys))];
  const ehId = (c: string) => c === 'id' || c.endsWith('_id');
  const colunas = [...todas.filter((c) => !ehId(c)), ...todas.filter(ehId)]; // no celular, o que se lê vem antes dos ids
  return (
    <div tabIndex={0} role="region" aria-label="Registros, role para o lado" className="max-h-[70dvh] overflow-auto rounded-lg bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
      <table className="w-max min-w-full text-left text-sm">
        <thead className="sticky top-0 bg-surface"><tr>{colunas.map((c) => <th key={c} scope="col" className="whitespace-nowrap border-b border-line px-3 py-2 font-medium text-ink-muted">{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i} className="border-b border-line last:border-0">{colunas.map((c) => <td key={c} title={texto(l[c])} className="max-w-64 truncate whitespace-nowrap px-3 py-2 tabular-nums">{texto(l[c])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Tabelas() {
  const tabelas = useDados<{ nome: string; empresa: boolean }[]>('/banco/tabelas');
  const oficinas = useDados<Oficina[]>('/oficinas');
  const [nome, setNome] = useState('ordens_servico');
  const [empresa, setEmpresa] = useState('');
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const termo = useDebouncedValue(busca, 350);
  const porEmpresa = tabelas.dados?.find((t) => t.nome === nome)?.empresa ?? false;
  const q = new URLSearchParams({ pagina: String(pagina), busca: termo, ...(porEmpresa && empresa ? { empresa } : {}) });
  const r = useDados<{ linhas: LinhaBanco[]; temMais: boolean }>(`/banco/tabelas/${nome}?${q}`);
  const real = oficinas.dados?.find((o) => o.empresa_id === empresa && !o.empresa_teste);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field rotulo="Tabela"><select value={nome} onChange={(e) => { setNome(e.target.value); setPagina(0); }}>{(tabelas.dados ?? [{ nome, empresa: true }]).map((t) => <option key={t.nome}>{t.nome}</option>)}</select></Field>
        <Field rotulo="Oficina"><select value={porEmpresa ? empresa : ''} disabled={!porEmpresa} onChange={(e) => { setEmpresa(e.target.value); setPagina(0); }}><option value="">Todas</option>{oficinas.dados?.map((o) => <option key={o.empresa_id} value={o.empresa_id}>{o.nome}</option>)}</select></Field>
        <Field rotulo="Buscar"><input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(0); }} /></Field>
      </div>
      {porEmpresa && real && <p className="rounded-lg bg-muted px-4 py-2 text-sm">Dados reais de {real.nome}. Aqui é só leitura.</p>}
      {r.erro ? <Aviso aoRepetir={r.recarregar}>{r.erro}</Aviso> : !r.dados ? <Skeleton linhas={6} /> : <div aria-busy={r.carregando} className={r.carregando ? 'opacity-60' : ''}><Registros linhas={r.dados.linhas} /></div>}
      <div className="flex items-center justify-between">
        <Button variante="secundario" tamanho="sm" icone={ChevronLeft} disabled={!pagina || r.carregando} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
        <span className="text-sm text-ink-muted">Página {pagina + 1}</span>
        <Button variante="secundario" tamanho="sm" icone={ChevronRight} disabled={!r.dados?.temMais || r.carregando} onClick={() => setPagina(pagina + 1)}>Próxima</Button>
      </div>
    </div>
  );
}

const PRONTAS: [string, string][] = [
  ['Últimas 20 OS', "select e.nome_fantasia as oficina, o.numero, o.status, o.total_geral, o.data_abertura\nfrom ordens_servico o join empresas e on e.id = o.empresa_id\norder by o.data_abertura desc limit 20"],
  ['Atrasadas ou vencendo em 5 dias', "select e.nome_fantasia as oficina, a.plano, a.status, a.fim\nfrom assinaturas a join empresas e on e.id = a.empresa_id\nwhere a.status = 'ATRASADA' or a.fim <= current_date + 5\norder by a.fim"],
  ['Exclusões de OS hoje', "select e.nome_fantasia as oficina, l.registro_id, l.criado_em, l.dados_antes->>'numero' as numero\nfrom audit_logs l left join empresas e on e.id = l.empresa_id\nwhere l.tabela = 'ordens_servico' and l.operacao = 'DELETE'\n  and l.criado_em >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'\norder by l.criado_em desc"],
  ['Notas rejeitadas', "select e.nome_fantasia as oficina, n.tipo, n.motivo_rejeicao, n.created_at\nfrom notas_fiscais n join empresas e on e.id = n.empresa_id\nwhere n.status = 'REJEITADA' order by n.created_at desc"],
  ['Certificados A1 vencendo', "select e.nome_fantasia as oficina, c.certificado_titular, c.certificado_validade\nfrom configuracoes_empresa c join empresas e on e.id = c.empresa_id\nwhere c.certificado_validade <= current_date + 30 order by c.certificado_validade"],
];

function Sql() {
  const [sql, setSql] = useState('');
  const [res, setRes] = useState<{ linhas: LinhaBanco[]; cortado: boolean } | null>(null);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const rodar = async (q = sql) => {
    setIndo(true);
    setErro('');
    try { setRes(await api('/banco/sql', 'POST', { sql: q })); } catch (e) { setRes(null); setErro((e as Error).message); } finally { setIndo(false); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">{PRONTAS.map(([n, q]) => <Button key={n} variante="secundario" tamanho="sm" disabled={indo} onClick={() => { setSql(q); void rodar(q); }}>{n}</Button>)}</div>
      <Field rotulo="Consulta" dica="Só leitura, até 100 linhas e 5 segundos. Fica registrada no histórico.">
        <textarea value={sql} onChange={(e) => setSql(e.target.value)} rows={6} spellCheck={false} autoCapitalize="off" autoCorrect="off" className={`${CLASSE_CAMPO} h-auto py-2 font-mono`} />
      </Field>
      <Button icone={Play} carregando={indo} disabled={!sql.trim()} onClick={() => void rodar()}>Rodar consulta</Button>
      {erro && <Aviso>{erro}</Aviso>}
      {res && <><Registros linhas={res.linhas} />{res.cortado && <p className="text-sm text-ink-muted">Mostrando as 100 primeiras linhas.</p>}</>}
    </div>
  );
}
