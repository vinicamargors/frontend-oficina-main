import { formatBRL } from '../lib/format';
import { useEffect, useId, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from './ui';
import { Folha } from './Folha';
import { QrCodePix } from './QrCodePix';
import { gerarPayloadPix } from '../lib/pix';
import { useFormasPagamento } from '../pages/ordens/formasPagamento';


/**
 * Folha obrigatória antes de marcar a OS como paga. Abre sempre sem forma marcada, mesmo que a OS já tenha uma;
 * "Confirmar pagamento" só libera depois da escolha. Cancelar, Esc e clique no fundo não escrevem nada.
 */
export function ConfirmarPagamento({
  aberto,
  total,
  chavePix,
  nomeOficina,
  cidadeOficina,
  osId,
  taxasCredito = {},
  parcelasSemJuros = 12,
  aoConfirmar,
  aoCancelar,
}: {
  aberto: boolean;
  total: number;
  chavePix?: string;
  nomeOficina?: string;
  cidadeOficina?: string;
  osId?: string;
  taxasCredito?: Record<string, number>;
  parcelasSemJuros?: number;
  aoConfirmar: (forma: string, parcelas?: number) => void;
  aoCancelar: () => void;
}) {
  const [forma, setForma] = useState<string | null>(null);
  const [parcelas, setParcelas] = useState(1);
  const credito = forma === 'Cartão de Crédito';
  // Acima do limite sem juros o cliente paga a taxa: total / (1 - taxa), para a oficina receber o total (igual ao backend).
  const valorCliente = (n: number) => {
    const pct = Number(taxasCredito[String(n)] || 0);
    return n > parcelasSemJuros && pct > 0 && pct < 100 ? Math.round((total / (1 - pct / 100)) * 100) / 100 : total;
  };
  const [pixCopiado, setPixCopiado] = useState<'chave' | 'codigo' | null>(null);
  const formasPagamento = useFormasPagamento();
  const nomeGrupo = useId();
  const pixConfigurado = chavePix?.trim() || '';

  const payloadPix = useMemo(() => {
    if (!pixConfigurado) return '';
    return gerarPayloadPix({
      chavePix: pixConfigurado,
      nomeRecebedor: nomeOficina,
      cidadeRecebedor: cidadeOficina,
      valor: total,
      txid: osId ? `OS${osId.replace(/-/g, '').slice(0, 12)}` : undefined,
    });
  }, [pixConfigurado, nomeOficina, cidadeOficina, total, osId]);

  // Ao fechar, esquece a escolha: a próxima abertura começa sem nada marcado.
  useEffect(() => {
    if (!aberto) {
      setForma(null);
      setParcelas(1);
      setPixCopiado(null);
    }
  }, [aberto]);

  useEffect(() => {
    setPixCopiado(null);
  }, [forma]);

  const copiarTexto = async (texto: string, tipo: 'chave' | 'codigo') => {
    if (!texto || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(texto);
      setPixCopiado(tipo);
    } catch {
      // Sem permissão de área de transferência: o texto continua selecionável na tela
    }
  };

  return (
    <Folha aberto={aberto} titulo="Confirmar pagamento" aoCancelar={aoCancelar}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (forma) aoConfirmar(forma, credito ? parcelas : undefined);
        }}
        className="space-y-5"
      >
        <div>
          <p className="text-sm text-ink-muted">Total da ordem</p>
          <p className="text-[2rem] font-semibold leading-tight tabular-nums text-ink">{formatBRL(total)}</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium text-ink">Forma de pagamento</legend>
          {formasPagamento.map((fp) => {
            const marcada = forma === fp;
            return (
              <label
                key={fp}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-4 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                  marcada ? 'bg-brand/15 text-ink' : 'bg-muted text-ink hover:bg-line'
                }`}
              >
                <input
                  type="radio"
                  name={nomeGrupo}
                  value={fp}
                  checked={marcada}
                  onChange={() => setForma(fp)}
                  className="h-5 w-5 shrink-0 accent-brand focus-visible:outline-none"
                />
                {fp}
              </label>
            );
          })}
        </fieldset>

        {credito && (
          <label className="flex items-center gap-3 text-sm font-medium text-ink">
            Parcelas
            <select
              value={parcelas}
              onChange={(e) => setParcelas(Number(e.target.value))}
              className="h-11 rounded-lg border border-line-strong bg-sunken px-3 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                const cliente = valorCliente(n);
                const juros = cliente > total;
                return (
                  <option key={n} value={n}>
                    {`${n}x de ${formatBRL(cliente / n)}${juros ? ` (com juros, total ${formatBRL(cliente)})` : ' sem juros'}`}
                  </option>
                );
              })}
            </select>
          </label>
        )}
        {credito && valorCliente(parcelas) > total && (
          <p className="text-sm text-ink">
            Cobrar do cliente <strong className="tabular-nums">{formatBRL(valorCliente(parcelas))}</strong> na maquininha. A oficina recebe {formatBRL(total)}.
          </p>
        )}

        {forma === 'PIX' && pixConfigurado && (
          <div className="flex flex-wrap items-center gap-4 rounded-xl bg-muted p-4">
            {payloadPix && <QrCodePix payload={payloadPix} tamanho={116} />}
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-xs font-medium text-ink-muted">Chave PIX da oficina</p>
                <p className="break-all font-mono text-sm font-semibold text-ink select-all">{pixConfigurado}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variante="secundario"
                  tamanho="sm"
                  icone={pixCopiado === 'chave' ? Check : Copy}
                  onClick={() => copiarTexto(pixConfigurado, 'chave')}
                >
                  {pixCopiado === 'chave' ? 'Chave copiada' : 'Copiar chave'}
                </Button>
                {payloadPix && (
                  <Button
                    variante="secundario"
                    tamanho="sm"
                    icone={pixCopiado === 'codigo' ? Check : Copy}
                    onClick={() => copiarTexto(payloadPix, 'codigo')}
                  >
                    {pixCopiado === 'codigo' ? 'Código copiado' : 'Copiar código PIX'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={aoCancelar}>
            Cancelar
          </Button>
          <Button type="submit" data-tour="pagamento-confirmar" disabled={!forma}>
            Confirmar pagamento
          </Button>
        </div>
      </form>
    </Folha>
  );
}
