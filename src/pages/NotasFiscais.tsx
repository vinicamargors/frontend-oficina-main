import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { formatBRL, formatData } from '../lib/format';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { useAuth } from '../context/AuthContext';
import type { NotaFiscalItem, NotasFiscaisListResponse, UltimaOS } from '../types';
import { Badge, Button, CLASSE_CAMPO, Field, PageHeader, Panel, Skeleton } from '../components/ui';
import { Folha } from '../components/Folha';
import { ModalEmitirNotaOS, abrirOuBaixarBlobNota } from '../components/ModalEmitirNotaOS';

const TOM_STATUS: Record<string, 'sucesso' | 'alerta' | 'perigo' | 'neutro'> = {
  AUTORIZADA: 'sucesso',
  PROCESSANDO: 'alerta',
  REJEITADA: 'perigo',
  CANCELADA: 'neutro',
  RASCUNHO: 'neutro',
};

function mesAtualISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function NotasFiscais({
  empresaId,
  aoAbrirConfigFiscal,
}: {
  empresaId: string;
  aoAbrirConfigFiscal: () => void;
}) {
  const { user } = useAuth();
  const ehMaster = user?.cargo === 'master';
  const podeCancelar = user?.cargo === 'DONO' || user?.cargo === 'FINANCEIRO' || ehMaster;

  const [dados, setDados] = useState<NotasFiscaisListResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [mes, setMes] = useState(mesAtualISO);
  const [tipo, setTipo] = useState('');
  const [busca, setBusca] = useState('');
  const buscaDebounced = useDebouncedValue(busca, 250);
  const [erro, setErro] = useState<string | null>(null);
  const [exportandoZip, setExportandoZip] = useState(false);

  // Selecionar OS para emitir nova nota
  const [modalEscolherOs, setModalEscolherOs] = useState(false);
  const [osElegiveis, setOsElegiveis] = useState<UltimaOS[]>([]);
  const [carregandoOs, setCarregandoOs] = useState(false);
  const [osSelecionada, setOsSelecionada] = useState<string | null>(null);

  // Cancelamento
  const [notaCancelar, setNotaCancelar] = useState<NotaFiscalItem | null>(null);
  const [motivoCancelamento, setMotivoCancelamento] = useState('');
  const [cancelando, setCancelando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await api.listarNotasFiscais(empresaId, {
        mes,
        tipo: tipo || undefined,
        busca: buscaDebounced || undefined,
      });
      setDados(res);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível carregar as notas fiscais.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId, mes, tipo, buscaDebounced]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const abrirSelecaoOS = async () => {
    setModalEscolherOs(true);
    setCarregandoOs(true);
    try {
      const [fin, pag] = await Promise.all([
        api.listarOS({ empresaId, status: 'FINALIZADO', limit: 25 }),
        api.listarOS({ empresaId, status: 'PAGO', limit: 25 }),
      ]);
      setOsElegiveis([...pag.items, ...fin.items]);
    } catch {
      setOsElegiveis([]);
    } finally {
      setCarregandoOs(false);
    }
  };

  const baixarZip = async () => {
    setExportandoZip(true);
    setErro(null);
    try {
      const blob = await api.exportarZipNotas(empresaId, mes);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `notas-fiscais-${mes}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível gerar o pacote do contador.');
    } finally {
      setExportandoZip(false);
    }
  };

  const confirmarCancelamento = async () => {
    if (!notaCancelar) return;
    setCancelando(true);
    setErro(null);
    try {
      await api.cancelarNotaFiscal(empresaId, notaCancelar.id, motivoCancelamento.trim());
      setNotaCancelar(null);
      setMotivoCancelamento('');
      await carregar();
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível cancelar a nota.');
    } finally {
      setCancelando(false);
    }
  };

  const resumo = dados?.resumo;

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Notas fiscais"
        abaixo="Emissão automática de NF-e (peças) e NFS-e (serviços) a partir das Ordens de Serviço."
        acoes={
          <div className="flex flex-wrap gap-2">
            <Button variante="secundario" icone={Archive} carregando={exportandoZip} onClick={baixarZip}>
              Pacote do contador (.zip)
            </Button>
            <Button icone={Plus} onClick={abrirSelecaoOS}>
              Emitir nota fiscal
            </Button>
          </div>
        }
      />

      {erro && (
        <div role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          {erro}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel>
          <p className="text-xs font-medium text-ink-muted">Peças faturadas (NF-e)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{formatBRL(resumo?.total_pecas_nfe || 0)}</p>
        </Panel>
        <Panel>
          <p className="text-xs font-medium text-ink-muted">Serviços faturados (NFS-e)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{formatBRL(resumo?.total_servicos_nfse || 0)}</p>
        </Panel>
        <Panel>
          <p className="text-xs font-medium text-ink-muted">Notas autorizadas no mês</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-success">{resumo?.autorizadas ?? 0}</p>
        </Panel>
        <Panel>
          <p className="text-xs font-medium text-ink-muted">Pendentes / rejeitadas</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-warning">{resumo?.pendentes_ou_rejeitadas ?? 0}</p>
        </Panel>
      </div>

      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_11rem_10rem]">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por cliente, placa ou número…"
              className={`${CLASSE_CAMPO} pl-9`}
            />
          </div>
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={CLASSE_CAMPO}>
            <option value="">Todos os tipos</option>
            <option value="NFE">NF-e (Peças)</option>
            <option value="NFSE">NFS-e (Serviços)</option>
          </select>
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className={CLASSE_CAMPO} />
        </div>
      </Panel>

      {carregando ? (
        <Panel className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Panel>
      ) : !dados || dados.items.length === 0 ? (
        <Panel espaco="lg" className="flex flex-col items-center gap-3 text-center">
          <Receipt className="h-10 w-10 text-ink-subtle" strokeWidth={1.5} aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink">Nenhuma nota emitida neste período</h2>
          <p className="max-w-md text-sm text-ink-muted text-pretty">
            Finalize ou receba uma OS e clique em “Emitir nota fiscal” para gerar NF-e das peças e NFS-e dos serviços.
          </p>
          <Button variante="secundario" onClick={aoAbrirConfigFiscal}>
            Configurar certificado e dados fiscais
          </Button>
        </Panel>
      ) : (
        <Panel espaco="nenhum">
          <ul className="divide-y divide-line">
            {dados.items.map((n) => (
              <li key={n.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between lg:px-5">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tom={n.tipo === 'NFE' ? 'marca' : 'neutro'}>{n.tipo === 'NFE' ? 'NF-e' : 'NFS-e'}</Badge>
                    <span className="text-sm font-semibold text-ink tabular-nums">nº {n.numero || '—'}</span>
                    <Badge tom={TOM_STATUS[n.status] || 'neutro'}>{n.status}</Badge>
                    {ehMaster && n.ambiente === 'HOMOLOGACAO' && <Badge tom="alerta">Homologação</Badge>}
                  </div>
                  <p className="truncate text-sm text-ink">
                    {n.cliente_nome || 'Cliente'} {n.veiculo_placa ? `· ${n.veiculo_placa}` : ''}
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    Emitida em {formatData(n.created_at)} · <strong className="text-ink">{formatBRL(n.valor_total)}</strong>
                    {n.motivo_rejeicao ? ` · Motivo: ${n.motivo_rejeicao}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {n.status === 'PROCESSANDO' && (
                    <Button
                      variante="secundario"
                      tamanho="sm"
                      icone={RefreshCw}
                      onClick={() => void api.sincronizarNotaFiscal(empresaId, n.id).then(() => carregar())}
                    >
                      Atualizar
                    </Button>
                  )}
                  {(n.tem_pdf || n.status === 'AUTORIZADA') && (
                    <Button variante="secundario" tamanho="sm" icone={FileText} onClick={() => void abrirOuBaixarBlobNota(empresaId, n, 'pdf').catch((e) => setErro((e as Error).message || 'Não foi possível baixar o arquivo da nota.'))}>
                      PDF
                    </Button>
                  )}
                  {(n.tem_xml || n.status === 'AUTORIZADA') && (
                    <Button variante="secundario" tamanho="sm" icone={Download} onClick={() => void abrirOuBaixarBlobNota(empresaId, n, 'xml').catch((e) => setErro((e as Error).message || 'Não foi possível baixar o arquivo da nota.'))}>
                      XML
                    </Button>
                  )}
                  {podeCancelar && n.status === 'AUTORIZADA' && (
                    <Button variante="fantasma" tamanho="sm" icone={XCircle} onClick={() => setNotaCancelar(n)}>
                      Cancelar
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Folha aberto={modalEscolherOs} titulo="Escolher OS finalizada para emitir" aoCancelar={() => setModalEscolherOs(false)}>
        {carregandoOs ? (
          <Skeleton className="h-24 w-full" />
        ) : osElegiveis.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhuma OS finalizada ou paga encontrada recentemente.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl bg-sunken">
            {osElegiveis.map((os) => (
              <li key={os.id}>
                <button
                  type="button"
                  onClick={() => {
                    setModalEscolherOs(false);
                    setOsSelecionada(os.id);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{os.clientes?.nome || 'Cliente'}</p>
                    <p className="text-xs text-ink-muted">
                      {[os.veiculos?.modelo, os.veiculos?.placa].filter(Boolean).join(' · ')} · {os.status}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-ink">{formatBRL(os.total_geral)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Folha>

      <ModalEmitirNotaOS
        aberto={Boolean(osSelecionada)}
        empresaId={empresaId}
        osId={osSelecionada}
        aoFechar={() => setOsSelecionada(null)}
        aoAbrirConfigFiscal={() => {
          setOsSelecionada(null);
          aoAbrirConfigFiscal();
        }}
        aoEmitir={() => {
          void carregar();
        }}
      />

      <Folha aberto={Boolean(notaCancelar)} titulo="Cancelar nota fiscal" aoCancelar={() => setNotaCancelar(null)}>
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Informe o motivo do cancelamento da {notaCancelar?.tipo} nº {notaCancelar?.numero || '—'} (mínimo 15 caracteres).
          </p>
          <Field rotulo="Justificativa *">
            <textarea
              rows={3}
              value={motivoCancelamento}
              onChange={(e) => setMotivoCancelamento(e.target.value)}
              placeholder="Ex: Ordem de serviço cancelada em comum acordo com o cliente."
              className={CLASSE_CAMPO}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={() => setNotaCancelar(null)}>
              Voltar
            </Button>
            <Button
              variante="perigo"
              icone={CheckCircle2}
              carregando={cancelando}
              disabled={motivoCancelamento.trim().length < 15}
              onClick={confirmarCancelamento}
            >
              Confirmar cancelamento
            </Button>
          </div>
        </div>
      </Folha>
    </div>
  );
}
