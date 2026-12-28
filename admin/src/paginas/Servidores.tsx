import { useEffect, useState } from 'react';
import { api, useDados, type AcaoVm, type Container, type Servidor } from '../api';
import { NOME_SERVICO, problemas, SEM_SINAL_S } from '../pendencias';
import { Aviso, Badge, Button, dataHora, Field, Folha, Linha, Lista, Panel, Skeleton, Tabs, tamanho, Titulo } from '../ui';
import { Cofre } from './Cofre';

type Pedido = { vm: string; acao: 'reiniciar' | 'atualizar' | 'backup'; alvo: string | null };
const ALVOS_LOG: [string, string][] = [...Object.entries(NOME_SERVICO), ['deploy', 'Atualizações'], ['backup', 'Backup'], ['agente', 'Agente do painel']];
const EFEITO: Record<string, string> = {
  api: 'As oficinas atendidas por este servidor podem ver erro por até 1 minuto. Quem estiver salvando algo pode precisar repetir.',
  web: 'O app pode não abrir por alguns segundos para quem estiver neste servidor.',
  'whatsapp-bot': 'O bot fica sem responder por cerca de 1 minuto. O pareamento do chip continua.',
  cloudflared: 'As conexões deste servidor com a internet caem por alguns segundos.',
  atualizar: 'Busca a versão mais nova publicada na main. Isso já acontece sozinho a cada 2 minutos. Se houver versão nova, os serviços reiniciam.',
  backup: 'Copia o banco e os arquivos para o armazenamento da Oracle. O backup de hoje é substituído pelo novo.',
};
const nomeAcao = (a: { acao: string; alvo: string | null }) =>
  a.acao === 'reiniciar' ? `Reiniciar ${NOME_SERVICO[a.alvo ?? ''] ?? a.alvo}` : a.acao === 'backup' ? 'Fazer backup agora' : 'Buscar atualização';
const STATUS_ACAO = { PENDENTE: ['Na fila', 'alerta'], EXECUTANDO: ['Em andamento', 'alerta'], OK: ['Concluída', 'sucesso'], FALHOU: ['Falhou', 'perigo'] } as const;

function duracao(s: number) {
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  return s < 172_800 ? `${Math.round(s / 3600)} horas` : `${Math.floor(s / 86_400)} dias`;
}

export function Servidor() {
  const [aba, setAba] = useState('servidores');
  return (
    <>
      <Titulo>Servidor</Titulo>
      <Tabs rotuloGrupo="Servidor" ativo={aba} aoMudar={setAba} idPainel="painel-servidor" itens={[{ id: 'servidores', rotulo: 'Servidores' }, { id: 'cofre', rotulo: 'Cofre de senhas' }]} />
      <div id="painel-servidor" role="tabpanel" aria-labelledby={`aba-${aba}`} className="mt-5">{aba === 'servidores' ? <Servidores /> : <Cofre />}</div>
    </>
  );
}

function Servidores() {
  const { dados, erro, recarregar } = useDados<{ vms: Servidor[]; acoes: AcaoVm[] }>('/servidores');
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [logs, setLogs] = useState<{ vm: string; alvo: string } | null>(null);
  const andando = dados?.acoes.some((a) => a.status === 'PENDENTE' || a.status === 'EXECUTANDO') ?? false;

  // Com a tela aberta e visível, acompanha sozinho; mais rápido enquanto há ação em andamento.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) void recarregar(); }, andando ? 4000 : 15_000);
    return () => clearInterval(t);
  }, [andando, recarregar]);

  return (
    <>
      {erro && <div className="mb-4"><Aviso aoRepetir={recarregar}>{erro}</Aviso></div>}
      {!dados && !erro && <Skeleton linhas={6} />}
      {dados && !dados.vms.length && (
        <Panel>
          <p className="font-medium">Nenhum servidor deu sinal ainda</p>
          <p className="mt-1 text-sm text-ink-muted">O agente é instalado pelo próprio deploy, cerca de 5 minutos depois que o backend com ele chega à main.</p>
        </Panel>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {dados?.vms.map((v) => <Cartao key={v.nome} v={v} ocupado={andando} pedir={(acao, alvo) => setPedido({ vm: v.nome, acao, alvo: alvo ?? null })} verLogs={(alvo) => setLogs({ vm: v.nome, alvo })} />)}
      </div>
      {!!dados?.acoes.length && (
        <section className="mt-8">
          <h2 className="mb-3 font-semibold">Últimas ações</h2>
          <Lista>{dados.acoes.map((a) => (
            <Linha key={a.id}>
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0"><span className="block font-medium">{nomeAcao(a)}</span><span className="block text-sm text-ink-muted">{a.vm}, {dataHora(a.criado_em)}</span></span>
                <Badge tom={STATUS_ACAO[a.status][1]}>{STATUS_ACAO[a.status][0]}</Badge>
              </span>
              {a.resultado && <span className={`mt-1 block break-words text-sm ${a.status === 'FALHOU' ? 'text-danger' : 'text-ink-muted'}`}>{a.resultado}</span>}
            </Linha>))}</Lista>
        </section>
      )}
      {pedido && <Confirmar p={pedido} vms={dados?.vms ?? []} fechar={() => setPedido(null)} feito={() => { setPedido(null); void recarregar(); }} />}
      {logs && <Logs {...logs} fechar={() => setLogs(null)} />}
    </>
  );
}

function Medida({ rotulo, valor, pct, alerta }: { rotulo: string; valor: string; pct: number; alerta: number }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="text-ink-muted">{rotulo}</span><span className="tabular-nums">{valor}</span></div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className={`h-full rounded-full ${pct >= Math.min(alerta + 10, 97) ? 'bg-danger' : pct >= alerta ? 'bg-warning' : 'bg-brand'}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

function Cartao({ v, ocupado, pedir, verLogs }: { v: Servidor; ocupado: boolean; pedir: (acao: Pedido['acao'], alvo?: string) => void; verLogs: (alvo: string) => void }) {
  const d = v.dados;
  const mudo = v.sinal_s > SEM_SINAL_S;
  const lista = problemas(v);
  return (
    <Panel as="section" aria-label={`Servidor ${v.nome}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{v.nome}</h2>
          <p className="text-sm text-ink-muted">{mudo ? 'Os números abaixo são do último sinal' : `Ligado há ${duracao(d.ligada_s)}`}</p>
        </div>
        <Badge tom={mudo ? 'perigo' : lista.length ? 'alerta' : 'sucesso'}>{mudo ? 'Sem sinal' : lista.length ? 'Atenção' : 'Tudo certo'}</Badge>
      </div>
      {lista.length > 0 && <ul className="mt-3 space-y-1 text-sm">{lista.map((p) => <li key={p.texto} className={p.grave ? 'text-danger' : 'text-warning'}>{p.texto}</li>)}</ul>}

      <div className={`mt-5 grid gap-4 ${mudo ? 'opacity-60' : ''}`}>
        <Medida rotulo="Processador" valor={`${Math.round(d.cpu_pct)}%`} pct={d.cpu_pct} alerta={85} />
        <Medida rotulo="Memória" valor={`${tamanho(d.ram_usada)} de ${tamanho(d.ram_total)}`} pct={d.ram_pct} alerta={85} />
        <Medida rotulo="Disco" valor={`${tamanho(d.disco_livre)} livres de ${tamanho(d.disco_total)}`} pct={d.disco_pct} alerta={85} />
        <Historico vm={v.nome} />
      </div>

      <h3 className="mb-1 mt-6 text-sm font-semibold">Serviços</h3>
      <ul className="divide-y divide-line">{d.containers.map((c) => <Servico key={c.servico} c={c} travado={mudo || ocupado} mudo={mudo} reiniciar={() => pedir('reiniciar', c.servico)} verLogs={() => verLogs(c.servico)} />)}</ul>

      <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
        <div className="flex justify-between gap-3 py-3"><dt>Último backup</dt><dd className="text-right text-ink-muted">{d.backup.rodando ? 'Rodando agora' : d.backup.ultimo_ok ? dataHora(new Date(d.backup.ultimo_ok * 1000).toISOString()) : 'Nenhum'}</dd></div>
        <div className="flex justify-between gap-3 py-3"><dt>Versão do servidor</dt><dd className="text-right font-mono text-ink-muted">{d.commit}</dd></div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variante="secundario" tamanho="sm" disabled={mudo || ocupado} onClick={() => pedir('backup')}>Fazer backup agora</Button>
        <Button variante="secundario" tamanho="sm" disabled={mudo || ocupado} onClick={() => pedir('atualizar')}>Buscar atualização</Button>
      </div>
    </Panel>
  );
}

function Servico({ c, travado, mudo, reiniciar, verLogs }: { c: Container; travado: boolean; mudo: boolean; reiniciar: () => void; verLogs: () => void }) {
  const nome = NOME_SERVICO[c.servico] ?? c.servico;
  const bem = c.estado === 'running' && c.saude !== 'unhealthy';
  const texto = c.estado === 'ausente' ? 'Não encontrado' : c.estado !== 'running' ? 'Parado' : c.saude === 'unhealthy' ? 'Sem responder' : c.saude === 'starting' ? 'Iniciando' : 'No ar';
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{nome}</span>
        <span className="block text-sm tabular-nums text-ink-muted"><span className={bem ? 'text-success' : 'text-danger'}>{texto}</span>{c.ram ? `, ${c.ram.replace(/(\d+)(\.\d+)?MiB/, '$1 MB').replace('.', ',').replace('GiB', ' GB')}` : ''}</span>
      </span>
      <span className="flex">
        <Button variante="fantasma" tamanho="sm" disabled={mudo || c.estado === 'ausente'} onClick={verLogs} aria-label={`Logs: ${nome}`}>Logs</Button>
        <Button variante="fantasma" tamanho="sm" disabled={travado || c.estado === 'ausente'} onClick={reiniciar} aria-label={`Reiniciar: ${nome}`}>Reiniciar</Button>
      </span>
    </li>
  );
}

/** Picos de processador nas últimas 24 horas (o maior valor de cada 5 minutos). */
function Historico({ vm }: { vm: string }) {
  const { dados } = useDados<{ em: string; cpu_pct: number | null }[]>(`/servidores/${encodeURIComponent(vm)}/historico`);
  if (!dados || dados.length < 3) return null;
  const agora = Date.now();
  const pontos = dados.map((p) => ({ x: 100 - ((agora - Date.parse(p.em)) / 86_400_000) * 100, y: p.cpu_pct ?? 0 })).filter((p) => p.x >= 0).reverse();
  if (!pontos.length) return null;
  const pico = Math.round(Math.max(...pontos.map((p) => p.y)));
  return (
    <figure>
      <figcaption className="flex justify-between text-sm text-ink-muted"><span>Processador em 24 horas</span><span className="tabular-nums">pico de {pico}%</span></figcaption>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-1.5 h-12 w-full border-b border-line" role="img" aria-label={`Uso do processador nas últimas 24 horas, pico de ${pico}%`}>
        <polyline points={pontos.map((p) => `${p.x.toFixed(2)},${(100 - p.y).toFixed(1)}`).join(' ')} fill="none" className="stroke-brand" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
    </figure>
  );
}

function Confirmar({ p, vms, fechar, feito }: { p: Pedido; vms: Servidor[]; fechar: () => void; feito: () => void }) {
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const outroNoAr = vms.some((v) => v.nome !== p.vm && !problemas(v).some((x) => x.grave));
  const derruba = p.acao === 'reiniciar' && p.alvo !== 'whatsapp-bot';
  const enviar = async () => {
    setIndo(true);
    setErro('');
    try {
      await api(`/servidores/${encodeURIComponent(p.vm)}/pedidos`, 'POST', { acao: p.acao, alvo: p.alvo });
      feito();
    } catch (e) {
      setErro((e as Error).message);
      setIndo(false);
    }
  };
  return (
    <Folha aberto titulo={`${nomeAcao(p)} em ${p.vm}?`} aoCancelar={fechar} fecharNoFundo={false} bloquearFechar={indo}>
      <p className="text-sm text-ink-muted">{EFEITO[p.alvo ?? p.acao]}</p>
      {derruba && !outroNoAr && <Aviso>{vms.length > 1 ? 'O outro servidor não está saudável.' : 'Este é o único servidor.'} O app sai do ar para todas as oficinas até o serviço voltar.</Aviso>}
      {erro && <Aviso>{erro}</Aviso>}
      <div className="flex justify-end gap-2">
        <Button variante="fantasma" onClick={fechar} disabled={indo}>Cancelar</Button>
        <Button variante={p.acao === 'reiniciar' ? 'perigo' : 'primario'} carregando={indo} onClick={() => void enviar()}>{nomeAcao(p)}</Button>
      </div>
    </Folha>
  );
}

function Logs({ vm, alvo: inicial, fechar }: { vm: string; alvo: string; fechar: () => void }) {
  const [alvo, setAlvo] = useState(inicial);
  const [vez, setVez] = useState(0);
  const [texto, setTexto] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState('');

  useEffect(() => {
    let vivo = true;
    setTexto(null);
    setErro('');
    void (async () => {
      try {
        const { id } = await api<{ id: string }>(`/servidores/${encodeURIComponent(vm)}/pedidos`, 'POST', { acao: 'logs', alvo });
        // O agente busca pedidos a cada 15 s.
        for (let i = 0; i < 30 && vivo; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          if (!vivo) return;
          const c = await api<AcaoVm>(`/servidores/pedidos/${id}`);
          if (c.status === 'OK' || c.status === 'FALHOU') {
            if (!vivo) return;
            return c.status === 'OK' ? setTexto(c.resultado ?? '') : setErro(c.resultado ?? 'O servidor não conseguiu ler os logs.');
          }
        }
        if (vivo) setErro('O servidor demorou para responder. Tente de novo.');
      } catch (e) {
        if (vivo) setErro((e as Error).message);
      }
    })();
    return () => { vivo = false; };
  }, [vm, alvo, vez]);

  const t = filtro.trim().toLowerCase();
  const linhas = (texto ?? '').split('\n').filter((l) => !t || l.toLowerCase().includes(t)).reverse();
  return (
    <Folha aberto titulo={`Logs de ${vm}`} aoCancelar={fechar} tamanho="lg">
      <div className="grid grid-cols-2 gap-3">
        <Field rotulo="Serviço"><select value={alvo} onChange={(e) => setAlvo(e.target.value)}>{ALVOS_LOG.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
        <Field rotulo="Filtrar"><input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Ex.: 500, Traceback" /></Field>
      </div>
      {erro ? <Aviso aoRepetir={() => setVez(vez + 1)}>{erro}</Aviso> : texto === null ? (
        <div role="status"><p className="mb-3 text-sm text-ink-muted">Buscando no servidor. Leva até 20 segundos.</p><Skeleton linhas={5} /></div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Linhas do log, mais novas primeiro" className="max-h-[50dvh] overflow-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          {linhas.length ? linhas.map((l, i) => <p key={i} className={`break-all ${/error|erro\b|traceback|critical|" 5\d\d/i.test(l) ? 'text-danger' : ''}`}>{l}</p>) : <p>Nenhuma linha com esse filtro.</p>}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button variante="secundario" disabled={texto === null && !erro} onClick={() => setVez(vez + 1)}>Atualizar logs</Button>
        <Button variante="fantasma" onClick={fechar}>Fechar</Button>
      </div>
    </Folha>
  );
}
