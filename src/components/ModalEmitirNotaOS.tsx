import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Receipt,
  Search,
} from 'lucide-react';
import { api } from '../api/client';
import { formatBRL } from '../lib/format';
import type { NotaFiscalItem, PrecheckEmissaoOS } from '../types';
import { Badge, Button, CLASSE_CAMPO, Field, Skeleton } from './ui';
import { Folha } from './Folha';

export async function abrirOuBaixarBlobNota(empresaId: string, nota: NotaFiscalItem, formato: 'pdf' | 'xml') {
  const blob = await api.baixarNotaFiscalBlob(empresaId, nota.id, formato);
  const url = URL.createObjectURL(blob);
  if (formato === 'pdf') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${nota.tipo}_${nota.numero || nota.id}.xml`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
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
  const [cliCep, setCliCep] = useState('');
  const [cliLogradouro, setCliLogradouro] = useState('');
  const [cliNumero, setCliNumero] = useState('');
  const [cliBairro, setCliBairro] = useState('');
  const [cliIbge, setCliIbge] = useState('');
  const [cliUf, setCliUf] = useState('');
  const [salvandoCli, setSalvandoCli] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);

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
      setCliCpfCnpj(res.cliente?.cpf_cnpj || '');
      setCliCep(res.cliente?.cep || '');
      setCliLogradouro(res.cliente?.logradouro || '');
      setCliNumero(res.cliente?.numero_endereco || '');
      setCliBairro(res.cliente?.bairro || '');
      setCliIbge(res.cliente?.cidade_ibge || '');
      setCliUf(res.cliente?.uf || '');
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível validar os dados da OS.');
    } finally {
      setCarregando(false);
    }
  }, [aberto, empresaId, osId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const consultarCepCliente = async () => {
    setBuscandoCep(true);
    setErro(null);
    try {
      const d = await api.buscarViaCep(cliCep);
      setCliLogradouro(d.logradouro || cliLogradouro);
      setCliBairro(d.bairro || cliBairro);
      setCliUf((d.uf || '').toUpperCase());
      setCliIbge(d.ibge || '');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBuscandoCep(false);
    }
  };

  const salvarClienteRapido = async (e: FormEvent) => {
    e.preventDefault();
    if (!pre?.cliente?.id) return;
    setSalvandoCli(true);
    setErro(null);
    try {
      await api.atualizarCliente(empresaId, pre.cliente.id, {
        cpf_cnpj: cliCpfCnpj.trim(),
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
                    {formatBRL(n.valor_total)} · <Badge tom={n.status === 'AUTORIZADA' ? 'sucesso' : 'alerta'}>{n.status}</Badge>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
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
            <Badge tom={pre.ambiente === 'PRODUCAO' ? 'sucesso' : 'alerta'}>
              {pre.ambiente === 'PRODUCAO' ? 'Produção' : 'Homologação'}
            </Badge>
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
                  <input type="text" required value={cliCpfCnpj} onChange={(e) => setCliCpfCnpj(e.target.value)} placeholder="000.000.000-00" className={CLASSE_CAMPO} />
                </Field>
                <Field rotulo="CEP *">
                  <div className="flex gap-2">
                    <input type="text" required value={cliCep} onChange={(e) => setCliCep(e.target.value)} placeholder="00000-000" className={CLASSE_CAMPO} />
                    <Button type="button" variante="secundario" icone={Search} carregando={buscandoCep} onClick={consultarCepCliente}>
                      CEP
                    </Button>
                  </div>
                </Field>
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
                <Field rotulo="Bairro *">
                  <input type="text" required value={cliBairro} onChange={(e) => setCliBairro(e.target.value)} className={CLASSE_CAMPO} />
                </Field>
                <Field rotulo="Código IBGE *">
                  <input type="text" required value={cliIbge} onChange={(e) => setCliIbge(e.target.value)} placeholder="Preenchido pelo CEP" className={CLASSE_CAMPO} />
                </Field>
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
