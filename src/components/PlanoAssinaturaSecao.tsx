import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, ExternalLink, QrCode, Users } from 'lucide-react';
import { api } from '../api/client';
import { formatBRL, formatData } from '../lib/format';
import {
  AssinaturaDetalhadaResponse,
  CancelarAssinaturaPayload,
  CicloAssinatura,
  FormaCheckoutAssinatura,
  PlanoCatalogo,
} from '../types';
import { Badge, Button, Panel, Skeleton } from './ui';
import { ModalCancelamentoAssinatura } from './ModalCancelamentoAssinatura';

const ROTULO_STATUS: Record<string, { texto: string; tom: 'sucesso' | 'alerta' | 'perigo' | 'neutro' }> = {
  TESTE: { texto: 'Período de teste grátis', tom: 'alerta' },
  ATIVA: { texto: 'Ativa', tom: 'sucesso' },
  ATRASADA: { texto: 'Pagamento pendente', tom: 'perigo' },
  CANCELADA: { texto: 'Cancelada', tom: 'neutro' },
};

const ETIQUETA_RECURSO: Array<[string, string]> = [
  ['ponto_gps', 'Ponto por GPS'],
  ['bi_financeiro', 'DRE e BI financeiro'],
  ['emissao_nfe', 'Emissão de NF-e / NFS-e'],
  ['bot_whatsapp', 'Bot WhatsApp'],
  ['ia_audio', 'IA de áudio na bancada'],
];

export function PlanoAssinaturaSecao({
  empresaId,
  nomeOficina,
  cnpjAtual,
  aoAtualizarResumo,
}: {
  empresaId: string;
  nomeOficina?: string;
  cnpjAtual?: string;
  aoAtualizarResumo?: (dados: AssinaturaDetalhadaResponse) => void;
}) {
  const [dados, setDados] = useState<AssinaturaDetalhadaResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [cicloSelecionado, setCicloSelecionado] = useState<CicloAssinatura>('MENSAL');
  const [formaCheckout, setFormaCheckout] = useState<FormaCheckoutAssinatura>('PIX');
  const [processandoSlug, setProcessandoSlug] = useState<string | null>(null);
  const [urlCheckoutGerada, setUrlCheckoutGerada] = useState<string | null>(null);
  const [modalCancelarAberto, setModalCancelarAberto] = useState(false);
  const aoAtualizarRef = useRef(aoAtualizarResumo);
  aoAtualizarRef.current = aoAtualizarResumo;

  const carregar = useCallback(async () => {
    try {
      setCarregando(true);
      setErro(null);
      const res = await api.obterAssinatura(empresaId);
      setDados(res);
      setCicloSelecionado(res.assinatura.ciclo || 'MENSAL');
      aoAtualizarRef.current?.(res);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível carregar os dados do plano.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const ass = dados?.assinatura;
  const planos = dados?.planos_disponiveis || [];
  const pagamentos = dados?.pagamentos || [];

  const handleAssinarOuTrocar = async (plano: PlanoCatalogo) => {
    if (!ass) return;
    setErro(null);
    setFeedback(null);
    setUrlCheckoutGerada(null);

    const estaAtiva = ass.status === 'ATIVA' && ass.plano_slug !== 'fundador' && !ass.cancelamento_agendado;
    const docDigitos = (cnpjAtual || '').replace(/\D/g, '');
    if (!estaAtiva && docDigitos.length !== 11 && docDigitos.length !== 14) {
      setErro('Preencha e salve o CPF ou CNPJ da oficina acima antes de gerar a assinatura.');
      return;
    }

    setProcessandoSlug(plano.slug);
    try {
      if (estaAtiva) {
        const res = await api.trocarPlanoAssinatura(empresaId, {
          plano_slug: plano.slug,
          ciclo: cicloSelecionado,
        });
        setDados(res.detalhes);
        aoAtualizarResumo?.(res.detalhes);
        setFeedback(res.mensagem);
      } else {
        const res = await api.iniciarCheckoutAssinatura(empresaId, {
          plano_slug: plano.slug,
          ciclo: cicloSelecionado,
          forma_pagamento: formaCheckout,
        });
        if (res.checkout_url) {
          setUrlCheckoutGerada(res.checkout_url);
          window.open(res.checkout_url, '_blank', 'noopener,noreferrer');
          setFeedback('Fatura gerada no Asaas. Conclua o pagamento na nova aba para ativar.');
        } else {
          setFeedback('Assinatura criada! Aguardando confirmação de pagamento.');
        }
        await carregar();
      }
    } catch (e) {
      setErro((e as Error).message || 'Erro ao processar assinatura.');
    } finally {
      setProcessandoSlug(null);
    }
  };

  const handleCancelarConfirmado = async (payload: CancelarAssinaturaPayload) => {
    const res = await api.cancelarAssinatura(empresaId, payload);
    setDados(res.detalhes);
    aoAtualizarResumo?.(res.detalhes);
    setFeedback(
      res.alerta_enviado
        ? 'Assinatura cancelada. Nossa equipe recebeu seu relato para acompanhamento.'
        : 'Assinatura cancelada com sucesso.'
    );
  };

  const stInfo = ass ? ROTULO_STATUS[ass.status_efetivo] ?? { texto: ass.status_efetivo, tom: 'neutro' as const } : null;

  return (
    <>
      <Panel
        as="section"
        aria-label="Plano e assinatura"
        espaco="lg"
        className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10"
      >
      <div className="mb-5 lg:mb-0">
        <h2 className="text-base font-semibold text-ink text-balance">Plano e assinatura</h2>
        <p className="mt-1 text-sm text-ink-muted text-pretty">
          Acompanhe seu plano, limite de usuários, forma de pagamento (Cartão ou PIX) e histórico de faturas.
        </p>
      </div>

      <div className="space-y-4">
        {carregando ? (
          <Skeleton linhas={4} />
        ) : !ass ? (
          <p className="text-sm text-danger">{erro || 'Assinatura indisponível.'}</p>
        ) : (
          <>
            <div className="space-y-4 rounded-xl bg-muted/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold text-ink">Plano {ass.plano_nome}</span>
                    {stInfo && <Badge tom={stInfo.tom}>{stInfo.texto}</Badge>}
                    {ass.cancelamento_agendado && <Badge tom="perigo">Cancelamento agendado</Badge>}
                  </div>
                  <p className="text-sm text-ink-muted">
                    {ass.plano_slug === 'fundador'
                      ? 'Plano interno de parceiro sem cobrança automática.'
                      : ass.status_efetivo === 'TESTE' && ass.dias_restantes != null
                      ? `Restam ${ass.dias_restantes} ${ass.dias_restantes === 1 ? 'dia' : 'dias'} no período gratuito.`
                      : ass.teste_expirado
                      ? 'Período de teste encerrado. Escolha um plano abaixo para regularizar.'
                      : ass.fim
                      ? `Vencimento / validade atual: ${formatData(ass.fim)} (${ass.ciclo === 'ANUAL' ? 'ciclo anual' : 'ciclo mensal'}).`
                      : `Ciclo ${ass.ciclo.toLowerCase()}.`}
                  </p>
                  {ass.plano_proximo && (
                    <p className="text-xs font-medium text-warning">
                      Troca agendada para o plano {ass.plano_proximo.nome} no próximo vencimento.
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <div className="text-xl font-bold tabular-nums text-ink">
                    {ass.valor_atual > 0 ? formatBRL(ass.valor_atual) : 'Cortesia'}
                  </div>
                  {ass.valor_atual > 0 && (
                    <div className="text-xs text-ink-muted">
                      /{ass.ciclo === 'ANUAL' ? 'ano' : 'mês'}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3 text-sm">
                <span className="flex items-center gap-2 font-medium text-ink">
                  <Users size={16} className="text-brand-ink" aria-hidden="true" />
                  Usuários ativos na oficina
                </span>
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {ass.consumo.max_funcionarios != null
                    ? `${ass.consumo.funcionarios_ativos} / ${ass.consumo.max_funcionarios} vagas`
                    : `${ass.consumo.funcionarios_ativos} (ilimitado)`}
                </span>
              </div>
            </div>

            {erro && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{erro}</span>
              </p>
            )}

            {feedback && (
              <p role="status" className="flex items-start gap-2 rounded-xl bg-success/15 px-4 py-3 text-sm font-medium text-success">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{feedback}</span>
              </p>
            )}

            {urlCheckoutGerada && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand/10 px-4 py-3 text-sm">
                <span className="font-medium text-ink">Link de pagamento gerado no Asaas:</span>
                <a
                  href={urlCheckoutGerada}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-ink underline"
                >
                  Abrir fatura agora
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            )}

            {/* Seleção de ciclo, forma de pagamento e planos */}
            {planos.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex rounded-xl bg-muted p-1" role="group" aria-label="Ciclo de cobrança">
                    <button
                      type="button"
                      onClick={() => setCicloSelecionado('MENSAL')}
                      className={`min-h-11 md:min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        cicloSelecionado === 'MENSAL' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      Mensal
                    </button>
                    <button
                      type="button"
                      onClick={() => setCicloSelecionado('ANUAL')}
                      className={`min-h-11 md:min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        cicloSelecionado === 'ANUAL' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      Anual (2 meses grátis)
                    </button>
                  </div>

                  {(ass.status !== 'ATIVA' || ass.plano_slug === 'fundador' || ass.cancelamento_agendado) && (
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-ink-muted">
                      <span>Pagar com:</span>
                      <button
                        type="button"
                        onClick={() => setFormaCheckout('PIX')}
                        className={`inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 transition-colors ${
                          formaCheckout === 'PIX'
                            ? 'border-brand bg-brand/15 text-ink font-semibold'
                            : 'border-line bg-sunken text-ink-muted hover:text-ink'
                        }`}
                      >
                        <QrCode size={14} aria-hidden="true" />
                        PIX
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormaCheckout('CARTAO')}
                        className={`inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 transition-colors ${
                          formaCheckout === 'CARTAO'
                            ? 'border-brand bg-brand/15 text-ink font-semibold'
                            : 'border-line bg-sunken text-ink-muted hover:text-ink'
                        }`}
                      >
                        <CreditCard size={14} aria-hidden="true" />
                        Cartão
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  {planos.map((plano) => {
                    const preco =
                      cicloSelecionado === 'ANUAL' && plano.valor_anual != null
                        ? plano.valor_anual
                        : plano.valor_mensal;
                    const eAtual = ass.plano_slug === plano.slug && ass.ciclo === cicloSelecionado && ass.status === 'ATIVA' && !ass.cancelamento_agendado;
                    const eProximo = ass.plano_proximo?.slug === plano.slug;
                    const bloqueadoAtivo = ass.status === 'ATIVA' && !ass.cancelamento_agendado && ass.plano_slug !== 'fundador';

                    return (
                      <div
                        key={plano.slug}
                        className={`flex flex-col justify-between rounded-xl border p-4 space-y-3 ${
                          eAtual ? 'border-brand bg-brand/5' : 'border-line bg-sunken'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-ink">{plano.nome}</span>
                            {eAtual && <Badge tom="sucesso">Atual</Badge>}
                            {eProximo && <Badge tom="alerta">Agendado</Badge>}
                          </div>
                          <div>
                            <span className="text-xl font-bold tabular-nums text-ink">{formatBRL(preco)}</span>
                            <span className="text-xs text-ink-muted">
                              /{cicloSelecionado === 'ANUAL' ? 'ano' : 'mês'}
                            </span>
                          </div>
                          {plano.descricao && (
                            <p className="text-xs text-ink-muted leading-relaxed">{plano.descricao}</p>
                          )}
                          <ul className="space-y-1 pt-1 text-xs text-ink-muted">
                            <li>
                              {plano.max_funcionarios != null
                                ? `Até ${plano.max_funcionarios} usuários ativos`
                                : 'Usuários ilimitados'}
                            </li>
                            <li>
                              {plano.max_notas_mes === 0
                                ? 'Sem emissão fiscal'
                                : plano.max_notas_mes != null
                                ? `Até ${plano.max_notas_mes} notas/mês`
                                : 'Notas ilimitadas'}
                            </li>
                            {ETIQUETA_RECURSO.filter(([k]) => plano.recursos?.[k]).map(([k, nomeRec]) => (
                              <li key={k} className="text-ink">
                                ✓ {nomeRec}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <Button
                          variante={eAtual ? 'secundario' : 'primario'}
                          tamanho="sm"
                          disabled={eAtual || eProximo || processandoSlug !== null}
                          carregando={processandoSlug === plano.slug}
                          onClick={() => handleAssinarOuTrocar(plano)}
                          className="w-full"
                        >
                          {eAtual
                            ? 'Plano ativo'
                            : eProximo
                            ? 'Troca agendada'
                            : bloqueadoAtivo
                            ? preco >= ass.valor_atual
                              ? 'Fazer upgrade'
                              : 'Agendar troca'
                            : `Assinar ${plano.nome}`}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Histórico de pagamentos */}
            {pagamentos.length > 0 && (
              <div className="space-y-3 rounded-xl bg-muted/40 p-4">
                <h3 className="text-sm font-semibold text-ink">Histórico de cobranças</h3>
                <ul className="divide-y divide-line text-sm">
                  {pagamentos.map((pg) => (
                    <li key={pg.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-medium tabular-nums text-ink">{formatBRL(pg.valor)}</span>{' '}
                        <span className="text-xs text-ink-muted">
                          · {pg.forma_pagamento || 'Asaas'} · {pg.ciclo === 'ANUAL' ? 'Anual' : 'Mensal'} · {formatData(pg.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          tom={
                            pg.status === 'PAGO'
                              ? 'sucesso'
                              : pg.status === 'PENDENTE'
                              ? 'alerta'
                              : 'perigo'
                          }
                        >
                          {pg.status === 'PAGO' ? 'Pago' : pg.status === 'PENDENTE' ? 'Pendente' : pg.status}
                        </Badge>
                        {pg.checkout_url && pg.status === 'PENDENTE' && (
                          <a
                            href={pg.checkout_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-medium text-brand-ink underline"
                          >
                            Pagar fatura
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {ass.plano_slug !== 'fundador' &&
              ass.status !== 'CANCELADA' &&
              !ass.cancelamento_agendado && (
                <div className="flex justify-end">
                  <Button variante="fantasma" tamanho="sm" onClick={() => setModalCancelarAberto(true)}>
                    Cancelar assinatura
                  </Button>
                </div>
              )}
          </>
        )}
      </div>
    </Panel>

    {ass && (
      <ModalCancelamentoAssinatura
        aberto={modalCancelarAberto}
        nomePlano={ass.plano_nome}
        acessoAte={ass.fim ? formatData(ass.fim) : null}
        nomeOficina={nomeOficina}
        aoFechar={() => setModalCancelarAberto(false)}
        aoConfirmar={handleCancelarConfirmado}
      />
    )}
    </>
  );
}
