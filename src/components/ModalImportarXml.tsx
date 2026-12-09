import { useState } from 'react';
import { CheckCircle2, FileCode2, Upload } from 'lucide-react';
import { api } from '../api/client';
import { formatBRL } from '../lib/format';
import type { XmlPreviewItem, XmlPreviewResponse } from '../types';
import { Badge, Button, CLASSE_CAMPO } from './ui';
import { Folha } from './Folha';

export function ModalImportarXml({
  aberto,
  empresaId,
  osId,
  aoFechar,
  aoConcluir,
}: {
  aberto: boolean;
  empresaId: string;
  osId?: string;
  aoFechar: () => void;
  aoConcluir: (resumo: string) => void;
}) {
  const [preview, setPreview] = useState<XmlPreviewResponse | null>(null);
  const [itens, setItens] = useState<XmlPreviewItem[]>([]);
  const [carregandoXml, setCarregandoXml] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const resetar = () => {
    setPreview(null);
    setItens([]);
    setErro(null);
    setCarregandoXml(false);
    setConfirmando(false);
  };

  const fechar = () => {
    resetar();
    aoFechar();
  };

  const lerArquivo = async (file: File | null) => {
    if (!file) return;
    setCarregandoXml(true);
    setErro(null);
    try {
      const res = await api.previewXmlEstoque(empresaId, file);
      setPreview(res);
      setItens(res.itens);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível ler o XML da NF-e.');
    } finally {
      setCarregandoXml(false);
    }
  };

  const toggleItem = (idx: number, selecionado: boolean) => {
    setItens((prev) => prev.map((it, i) => (i === idx ? { ...it, selecionado } : it)));
  };

  const alterarVenda = (idx: number, venda: number) => {
    setItens((prev) => prev.map((it, i) => (i === idx ? { ...it, venda_unitario: Math.max(0, venda) } : it)));
  };

  const confirmar = async () => {
    if (!preview) return;
    if (!itens.some((i) => i.selecionado)) {
      setErro('Marque ao menos um item da nota para importar.');
      return;
    }
    setConfirmando(true);
    setErro(null);
    try {
      const payload = {
        chave_acesso: preview.chave_acesso,
        numero: preview.numero,
        serie: preview.serie,
        fornecedor_cnpj: preview.fornecedor_cnpj,
        fornecedor_nome: preview.fornecedor_nome,
        data_emissao: preview.data_emissao,
        valor_total: preview.valor_total,
        xml_conteudo: preview.xml_conteudo,
        itens,
      };
      const res = osId
        ? await api.importarXmlNaOS(empresaId, osId, payload)
        : await api.importarXmlEstoque(empresaId, payload);
      const msg = osId
        ? `NF-e #${preview.numero} importada na OS (${res.itens_processados} peça(s) com lastro fiscal).`
        : `NF-e #${preview.numero} importada no estoque (${res.itens_processados} item(ns)).`;
      resetar();
      aoConcluir(msg);
    } catch (e) {
      setErro((e as Error).message || 'Falha ao confirmar importação do XML.');
    } finally {
      setConfirmando(false);
    }
  };

  return (
    <Folha
      aberto={aberto}
      titulo={osId ? 'Importar XML da peça direto na OS' : 'Importar XML de entrada no estoque'}
      aoCancelar={fechar}
      tamanho="lg"
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-muted text-pretty">
          {osId
            ? 'Selecione o XML da nota do fornecedor. As peças marcadas entram no Kardex e já são lançadas nesta OS (os itens desmarcados não entram na OS).'
            : 'Suba o XML da NF-e de compra para dar entrada automática nas peças com NCM, custo real e lastro fiscal.'}
        </p>

        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-sunken px-4 py-3 text-sm font-medium text-ink hover:bg-muted">
          <Upload size={18} className="text-brand-ink" aria-hidden="true" />
          <span>{carregandoXml ? 'Lendo XML…' : preview ? `NF-e #${preview.numero} — trocar arquivo .xml` : 'Selecionar arquivo .xml da NF-e'}</span>
          <input
            type="file"
            accept=".xml,text/xml,application/xml"
            className="sr-only"
            onChange={(e) => void lerArquivo(e.target.files?.[0] || null)}
          />
        </label>

        {erro && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
            {erro}
          </p>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sunken px-4 py-3 text-sm">
              <div className="flex items-center gap-2">
                <FileCode2 size={16} className="text-brand-ink" aria-hidden="true" />
                <span className="font-medium text-ink">{preview.fornecedor_nome}</span>
                <span className="text-ink-muted">· NF #{preview.numero}</span>
              </div>
              <span className="font-semibold tabular-nums text-ink">{formatBRL(preview.valor_total)}</span>
            </div>

            {preview.ja_importada && (
              <p role="alert" className="rounded-xl bg-warning/15 px-3 py-2 text-xs font-medium text-warning">
                Atenção: esta chave de NF-e já foi importada anteriormente nesta oficina.
              </p>
            )}

            <ul className="divide-y divide-line rounded-xl bg-sunken">
              {itens.map((it, idx) => (
                <li key={`${it.codigo || it.nome}-${idx}`} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={it.selecionado}
                      onChange={(e) => toggleItem(idx, e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {it.quantidade}x {it.nome}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        Custo: {formatBRL(it.custo_unitario)} · NCM: {it.ncm || '—'} ·{' '}
                        {it.estoque_id_vinculado ? (
                          <Badge tom="sucesso">Vinculada ao catálogo</Badge>
                        ) : (
                          <Badge tom="neutro">Nova peça</Badge>
                        )}
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center gap-2 sm:w-44">
                    <span className="text-xs text-ink-muted whitespace-nowrap">Venda (R$)</span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={it.venda_unitario}
                      onChange={(e) => alterarVenda(idx, parseFloat(e.target.value) || 0)}
                      className={`${CLASSE_CAMPO} !py-1.5 text-right tabular-nums`}
                    />
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variante="secundario" onClick={fechar}>
                Cancelar
              </Button>
              <Button icone={CheckCircle2} carregando={confirmando} disabled={preview.ja_importada} onClick={confirmar}>
                {osId ? 'Importar e lançar na OS' : 'Confirmar entrada no estoque'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Folha>
  );
}
