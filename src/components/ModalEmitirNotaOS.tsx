import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { digitosCep, extrairCepDeTexto, formatarCep, useBuscaCepAutomatica } from '../lib/cep';
import { formatBRL } from '../lib/format';
import type { NotaFiscalItem, PrecheckEmissaoOS } from '../types';
import { CampoContribuinteIcms } from './CampoContribuinteIcms';
import { Badge, Button, CLASSE_CAMPO, Field, Skeleton } from './ui';
import { Folha } from './Folha';

export async function abrirOuBaixarBlobNota(empresaId: string, nota: NotaFiscalItem, formato: 'pdf' | 'xml') {
  const blob = await api.baixarNotaFiscalBlob(empresaId, nota.id, formato);
  const url = URL.createObjectURL(blob);
  // Download direto com nome: abrir o blob numa aba e salvar depois falha ("problema de rede") porque o URL é revogado.
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nota.tipo}_${nota.numero || nota.id}.${formato}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export function ModalEmitirNotaOS({
  aberto,
  empresaId,
  osId,
  aoFechar,
  aoPedirXml,
  aoAbrirConfigFiscal,
  aoEmitir,
}: {
  aberto: boolean;
  empresaId: string;
  osId: string | null;
  aoFechar: () => void;
  aoPedirXml?: () => void;
  aoAbrirConfigFiscal?: () => void;
  aoEmitir?: (notas: NotaFiscalItem[]) => void;
}) {
  const { user } = useAuth();
  const ehMaster = user?.cargo === 'master';

  const [pre, setPre] = useState<PrecheckEmissaoOS | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [emitindo, setEmitindo] = useState(false);
  const [emitirNfe, setEmitirNfe] = useState(true);
  const [emitirNfse, setEmitirNfse] = useState(true);
  const [confirmarSemLastro, setConfirmarSemLastro] = useState(false);
  const [emitidas, setEmitidas] = useState<NotaFiscalItem[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Passo rápido inline para completar dados fiscais do cliente
  const [cliCpfCnpj, setCliCpfCnpj] = useState('');
  const [cliIndicadorIe, setCliIndicadorIe] = useState<1 | 9>(9);
  const [cliIe, setCliIe] = useState('');
  const [cliCep, setCliCep] = useState('');
  const [cliLogradouro, setCliLogradouro] = useState('');
  const [cliNumero, setCliNumero] = useState('');
  const [cliBairro, setCliBairro] = useState('');
  const [cliIbge, setCliIbge] = useState('');
  const [cliUf, setCliUf] = useState('');
  const [salvandoCli, setSalvandoCli] = useState(false);
  const { buscandoCep, buscarSeCompleto, marcarCepResolvido } = useBuscaCepAutomatica();

  const preencherCepCliente = useCallback(
    (cepValor: string) => {
      void buscarSeCompleto(
        cepValor,
        (d) => {
          setCliLogradouro((prev) => d.logradouro || prev);
          setCliBairro((prev) => d.bairro || prev);
          setCliUf((d.uf || '').toUpperCase());
          setCliIbge(d.ibge || '');
        },
        (msg) => setErro(msg)
      );
    },
    [buscarSeCompleto]
  );

  const carregar = useCallback(async () => {
    if (!aberto || !osId) return;
    setCarregando(true);
    setErro(null);
    setEmitidas(null);
    setConfirmarSemLastro(false);
    try {
      const res = await api.precheckEmissaoOS(empresaId, osId);
      setPre(res);
      setEmitirNfe(res.tem_pecas);
      setEmitirNfse(res.tem_servicos);
      const cepFmt = formatarCep(res.cliente?.cep || extrairCepDeTexto(res.cliente?.endereco));
      setCliCpfCnpj(res.cliente?.cpf_cnpj || '');
      setCliIndicadorIe(res.cliente?.indicador_ie === 1 ? 1 : 9);
      setCliIe(res.cliente?.inscricao_estadual || '');
      setCliCep(cepFmt);
      setCliLogradouro(res.cliente?.logradouro || '');
      setCliNumero(res.cliente?.numero_endereco || '');
      setCliBairro(res.cliente?.bairro || '');
      setCliIbge(res.cliente?.cidade_ibge || '');
      setCliUf(res.cliente?.uf || '');

      if (
        digitosCep(cepFmt).length === 8 &&
        (!res.cliente?.logradouro || !res.cliente?.bairro || !res.cliente?.cidade_ibge || !res.cliente?.uf)
      ) {
        preencherCepCliente(cepFmt);
      } else {
        marcarCepResolvido(cepFmt);
      }
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível validar os dados da OS.');
    } finally {
      setCarregando(false);
    }
  }, [aberto, empresaId, osId, marcarCepResolvido, preencherCepCliente]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const handleCepClienteChange = (valor: string) => {
    const formatado = formatarCep(valor);
    setCliCep(formatado);
    setErro(null);
    if (digitosCep(formatado).length === 8) {
      preencherCepCliente(formatado);
    }
  };

  const salvarClienteRapido = async (e: FormEvent) => {
    e.preventDefault();
    if (!pre?.cliente?.id) return;
    setSalvandoCli(true);
    setErro(null);
    const ehCnpj = cliCpfCnpj.replace(/\D/g, '').length === 14;
    const indIe = ehCnpj ? cliIndicadorIe : 9;
    try {
      await api.atualizarCliente(empresaId, pre.cliente.id, {
        cpf_cnpj: cliCpfCnpj.trim(),
        indicador_ie: indIe,
        inscricao_estadual: indIe === 1 ? cliIe.trim() : null,
        cep: cliCep.replace(/\D/g, ''),
        logradouro: cliLogradouro.trim(),
        numero_endereco: cliNumero.trim(),
        bairro: cliBairro.trim(),
        cidade_ibge: cliIbge.replace(/\D/g, ''),
        uf: cliUf.trim().toUpperCase(),
      });
      await carregar();
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível salvar os dados do cliente.');
    } finally {
      setSalvandoCli(false);
    }
  };

  const handleEmitir = async () => {
    if (!osId) return;
    setEmitindo(true);
    setErro(null);
    try {
      const res = await api.emitirNotasOS(empresaId, osId, {
        emitir_nfe: emitirNfe,
        emitir_nfse: emitirNfse,
        confirmar_sem_lastro: confirmarSemLastro,
      });
      setEmitidas(res.notas);
      aoEmitir?.(res.notas);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível emitir a nota fiscal.');
    } finally {
      setEmitindo(false);
    }
  };

  const sincronizarNotaEmitida = useCallback(
    async (notaId: string) => {
      try {
        const atualizada = await api.sincronizarNotaFiscal(empresaId, notaId);
        setEmitidas((prev) => (prev ? prev.map((x) => (x.id === atualizada.id ? atualizada : x)) : prev));
      } catch {
        // segue silencioso no poll
      }
    },
    [empresaId]
  );

  useEffect(() => {
    if (!aberto || !emitidas || !emitidas.some((n) => n.status === 'PROCESSANDO')) return;
    let tentativas = 0;
    const timer = window.setInterval(() => {
      tentativas += 1;
      emitidas.filter((n) => n.status === 'PROCESSANDO').forEach((n) => void sincronizarNotaEmitida(n.id));
      if (tentativas >= 6) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [aberto, emitidas, sincronizarNotaEmitida]);

  const bloqueioNfe =
    emitirNfe &&
    pre &&
    (pre.itens_sem_ncm.length > 0 || (pre.itens_sem_lastro_xml.length > 0 && !confirmarSemLastro));

  return (
    <Folha aberto={aberto} titulo="Emitir Nota Fiscal da OS" aoCancelar={aoFechar} tamanho="lg">
      {carregando ? (
        <div className="space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : emitidas ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-success/10 p-4">
            <CheckCircle2 size={22} className="shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ink">Nota(s) fiscal(is) processada(s)</p>
              <p className="text-xs text-ink-muted">Os XMLs e PDFs já estão salvos na aba Notas Fiscais.</p>
            </div>
          </div>

          <ul className="divide-y divide-line rounded-xl bg-sunken">
            {emitidas.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {n.tipo === 'NFE' ? 'NF-e (Peças)' : 'NFS-e (Serviços)'} · nº {n.numero || '—'}
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {formatBRL(n.valor_total)} ·{' '}
                    <Badge tom={n.status === 'AUTORIZADA' ? 'sucesso' : n.status === 'REJEITADA' ? 'perigo' : 'alerta'}>
                      {n.status}
                    </Badge>
                    {n.motivo_rejeicao ? ` · ${n.motivo_rejeicao}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {n.status === 'PROCESSANDO' && (
                    <Button variante="secundario" tamanho="sm" icone={RefreshCw} onClick={() => void sincronizarNotaEmitida(n.id)}>
                      Atualizar
                    </Button>
                  )}
                  {n.tem_pdf && (
                    <Button variante="secundario" tamanho="sm" icone={FileText} onClick={() => void abrirOuBaixarBlobNota(empresaId, n, 'pdf')}>
                      Abrir PDF
                    </Button>
                  )}
                  {n.tem_xml && (
                    <Button variante="secundario" tamanho="sm" icone={Download} onClick={() => void abrirOuBaixarBlobNota(empresaId, n, 'xml')}>
                      XML
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <div className="flex justify-end">
            <Button onClick={aoFechar}>Concluir</Button>
          </div>
        </div>
      ) : pre ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              Cliente: <strong className="text-ink">{pre.cliente?.nome || 'Consumidor'}</strong>
            </p>
            {ehMaster && (
              <Badge tom={pre.ambiente === 'PRODUCAO' ? 'sucesso' : 'alerta'}>
                {pre.ambiente === 'PRODUCAO' ? 'Produção' : 'Homologação'}
              </Badge>
            )}
          </div>

          {pre.plano_bloqueado_motivo && (
            <div role="alert" className="rounded-xl bg-danger/10 p-3.5 text-sm font-medium text-danger">
              {pre.plano_bloqueado_motivo}
            </div>
          )}

          {pre.oficina_pendencias.length > 0 && (
            <div className="space-y-2 rounded-xl bg-warning/15 p-3.5 text-sm text-ink">
              <p className="font-medium">Faltam configurações fiscais da oficina:</p>
              <p className="text-xs text-ink-muted">{pre.oficina_pendencias.join(' · ')}</p>
              {aoAbrirConfigFiscal && (
                <Button tamanho="sm" variante="secundario" onClick={aoAbrirConfigFiscal}>
                  Configurar certificado e dados fiscais
                </Button>
              )}
            </div>
          )}

          {pre.cliente_pendencias.length > 0 && (
            <form onSubmit={salvarClienteRapido} className="space-y-3 rounded-xl bg-sunken p-4">
              <div className="flex items-start gap-2">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-ink">Complete os dados do cliente para emitir</p>
                  <p className="text-xs text-ink-muted">Preencha uma única vez; já fica salvo na ficha do cliente.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field rotulo="CPF ou CNPJ *">
                  <input
                    type="text"
                    required
                    value={cliCpfCnpj}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCliCpfCnpj(v);
                      if (v.replace(/\D/g, '').length !== 14) {
                        setCliIndicadorIe(9);
                      }
                    }}
                    placeholder="000.000.000-00"
                    className={CLASSE_CAMPO}
                  />
                </Field>
                <Field rotulo="CEP *" dica={buscandoCep ? 'Consultando CEP…' : 'Busca automática ao completar 8 dígitos.'}>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={9}
                      required
                      value={cliCep}
                      onChange={(e) => handleCepClienteChange(e.target.value)}
                      placeholder="00000-000"
                      className={CLASSE_CAMPO}
                    />
                    {buscandoCep && (
                      <Loader2
                        size={16}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-muted"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </Field>
                <CampoContribuinteIcms
                  cpfCnpj={cliCpfCnpj}
                  indicadorIe={cliIndicadorIe}
                  onChangeIndicadorIe={setCliIndicadorIe}
                  inscricaoEstadual={cliIe}
                  onChangeInscricaoEstadual={setCliIe}
                  ieObrigatoria
                />
                {(digitosCep(cliCep).length === 8 || Boolean(cliLogradouro.trim() || cliBairro.trim() || cliUf.trim() || cliNumero.trim())) && (
                  <>
                    <Field rotulo="Logradouro *">
                      <input type="text" required value={cliLogradouro} onChange={(e) => setCliLogradouro(e.target.value)} className={CLASSE_CAMPO} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field rotulo="Número *">
                        <input type="text" required value={cliNumero} onChange={(e) => setCliNumero(e.target.value)} className={CLASSE_CAMPO} />
                      </Field>
                      <Field rotulo="UF *">
                        <input type="text" maxLength={2} required value={cliUf} onChange={(e) => setCliUf(e.target.value.toUpperCase())} className={CLASSE_CAMPO} />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field rotulo="Bairro *">
                        <input type="text" required value={cliBairro} onChange={(e) => setCliBairro(e.target.value)} className={CLASSE_CAMPO} />
                      </Field>
                    </div>
                  </>
                )}
              </div>
              <Button type="submit" tamanho="sm" carregando={salvandoCli}>
                Salvar dados do cliente e continuar
              </Button>
            </form>
          )}

          <div className="space-y-2 rounded-xl bg-sunken p-4">
            <p className="text-sm font-semibold text-ink">Split automático de notas nesta OS</p>
            {pre.tem_pecas && (
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-muted">
                <span className="flex items-center gap-2.5 text-sm text-ink">
                  <input type="checkbox" checked={emitirNfe} onChange={(e) => setEmitirNfe(e.target.checked)} className="h-5 w-5 accent-brand" />
                  <span>
                    <strong>NF-e (Peças)</strong> · SEFAZ
                  </span>
                </span>
                <span className="font-semibold tabular-nums text-ink">{formatBRL(pre.total_pecas)}</span>
              </label>
            )}
            {pre.tem_servicos && (
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-muted">
                <span className="flex items-center gap-2.5 text-sm text-ink">
                  <input type="checkbox" checked={emitirNfse} onChange={(e) => setEmitirNfse(e.target.checked)} className="h-5 w-5 accent-brand" />
                  <span>
                    <strong>NFS-e (Mão de obra / Serviços)</strong> · 14.01
                  </span>
                </span>
                <span className="font-semibold tabular-nums text-ink">{formatBRL(pre.total_servicos)}</span>
              </label>
            )}
            {!pre.tem_pecas && !pre.tem_servicos && (
              <p className="text-sm text-ink-muted">Esta OS ainda não possui peças nem serviços lançados.</p>
            )}
          </div>

          {emitirNfe && pre.itens_sem_ncm.length > 0 && (
            <div role="alert" className="space-y-2 rounded-xl bg-danger/10 p-3.5 text-sm text-danger">
              <p className="font-medium">
                Peça(s) sem NCM impedem a emissão de NF-e: {pre.itens_sem_ncm.slice(0, 3).join(', ')}.
              </p>
              {aoPedirXml && (
                <Button tamanho="sm" variante="secundario" icone={FileCode2} onClick={aoPedirXml}>
                  Importar XML de entrada
                </Button>
              )}
            </div>
          )}

          {emitirNfe && pre.pode_confirmar_sem_lastro && (
            <div className="space-y-2 rounded-xl bg-warning/15 p-3.5 text-sm text-ink">
              <p className="font-medium">
                Peça(s) sem XML de entrada no Kardex: {pre.itens_sem_lastro_xml.slice(0, 3).join(', ')}.
              </p>
              <p className="text-xs text-ink-muted">
                O recomendado fiscalmente é importar o XML de compra do fornecedor antes de emitir a saída. Caso seja estoque antigo já regularizado com NCM, você pode confirmar abaixo.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={confirmarSemLastro}
                    onChange={(e) => setConfirmarSemLastro(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />
                  Confirmar e emitir mesmo sem XML de entrada no Kardex
                </label>
                {aoPedirXml && (
                  <Button tamanho="sm" variante="secundario" icone={FileCode2} onClick={aoPedirXml}>
                    Importar XML
                  </Button>
                )}
              </div>
            </div>
          )}

          {erro && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
              {erro}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button
              icone={Receipt}
              carregando={emitindo}
              disabled={
                Boolean(pre.plano_bloqueado_motivo) ||
                pre.oficina_pendencias.length > 0 ||
                pre.cliente_pendencias.length > 0 ||
                (!emitirNfe && !emitirNfse) ||
                Boolean(bloqueioNfe)
              }
              onClick={handleEmitir}
            >
              Emitir nota fiscal
            </Button>
          </div>
        </div>
      ) : (
        erro && (
          <p role="alert" className="text-sm font-medium text-danger">
            {erro}
          </p>
        )
      )}
    </Folha>
  );
}
