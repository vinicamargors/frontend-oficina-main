import { carregarStripeJs } from '../lib/stripeJs';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Lock,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import { formatBRL, formatData, linkWhatsApp } from '../lib/format';
import { useTema, type Tema } from '../theme/TemaContext';
import {
  AssinaturaDetalhadaResponse,
  CicloAssinatura,
  ConfirmarSessaoCheckoutResponse,
  Empresa,
  FormaCheckoutAssinatura,
  PlanoCatalogo,
} from '../types';
import {
  Badge,
  Button,
  Logo,
  PageHeader,
  Panel,
  Skeleton,
  Tabs,
  ThemeToggle,
  classesBotao,
  type TabItem,
} from '../components/ui';

/* codemod:ignore-start */
function obterStripeAppearance(tema: Tema) {
  if (tema === 'escuro') {
    return {
      theme: 'night',
      labels: 'above',
      variables: {
        borderRadius: '10px',
        colorBackground: '#1a1b1e',
        colorDanger: '#f97066',
        colorPrimary: '#f5a524',
        colorSuccess: '#4ade80',
        colorText: '#f2f0eb',
        colorTextSecondary: '#b4b0a8',
        fontFamily: '"Geist Variable", system-ui, -apple-system, sans-serif',
        fontSizeBase: '15px',
        spacingUnit: '4px',
      },
    } as const;
  }

  return {
    theme: 'stripe',
    labels: 'above',
    variables: {
      borderRadius: '10px',
      colorBackground: '#ffffff',
      colorDanger: '#b42318',
      colorPrimary: '#d98e00',
      colorSuccess: '#166534',
      colorText: '#1f1d1a',
      colorTextSecondary: '#5c564c',
      fontFamily: '"Geist Variable", system-ui, -apple-system, sans-serif',
      fontSizeBase: '15px',
      spacingUnit: '4px',
    },
  } as const;
}
/* codemod:ignore-end */

interface StripePaymentElement {
  mount: (selectorOrElement: string | HTMLElement) => void;
  on: (event: 'ready', handler: () => void) => void;
  unmount?: () => void;
  destroy?: () => void;
}

interface StripeElementsInstance {
  create: (type: 'payment', options: { layout: 'tabs' | 'accordion' }) => StripePaymentElement;
  submit: () => Promise<{ error?: { message?: string } }>;
}

interface StripeClient {
  elements: (options: {
    clientSecret: string;
    appearance: ReturnType<typeof obterStripeAppearance>;
  }) => StripeElementsInstance;
  createConfirmationToken: (options: {
    elements: StripeElementsInstance;
  }) => Promise<{ error?: { message?: string }; confirmationToken?: { id: string } }>;
  handleNextAction: (options: {
    clientSecret: string;
  }) => Promise<{ error?: { message?: string }; paymentIntent?: { id: string; status: string } }>;
}

interface StripeWindow extends Window {
  Stripe?: (publishableKey: string) => StripeClient;
}

const WHATSAPP_SUPORTE = (import.meta.env.VITE_WHATSAPP_SUPORTE || '5551999999999').trim();

const ROTULO_FORMA: Record<string, string> = {
  CARTAO: 'Cartão de crédito',
  PIX: 'Pix',
  BOLETO: 'Boleto bancário',
};

const ABAS_MODALIDADE: TabItem[] = [
  { id: 'CARTAO', rotulo: 'Assinatura (Cartão / Boleto)', icone: CreditCard },
  { id: 'PIX', rotulo: 'À vista (Pix, Boleto ou Cartão)', icone: QrCode },
];

const ABAS_CICLO: TabItem[] = [
  { id: 'MENSAL', rotulo: 'Mensal' },
  { id: 'ANUAL', rotulo: 'Anual (2 meses grátis)' },
];

const ETIQUETA_RECURSO: Array<[string, string]> = [
  ['ponto_gps', 'Ponto por GPS e escalas da equipe'],
  ['bi_financeiro', 'Caixa, DRE e inteligência financeira'],
  ['emissao_nfe', 'Emissão automática de NF-e / NFS-e'],
  ['bot_whatsapp', 'Bot de atendimento no WhatsApp'],
  ['ia_audio', 'IA de voz na bancada da OS'],
];

export function CheckoutAssinatura({
  empresaId,
  empresa,
  planoInicial = 'pro',
  cicloInicial = 'ANUAL',
  aoVoltar,
  aoIrPainel,
  aoAtualizarAssinatura,
}: {
  empresaId: string;
  empresa?: Empresa | null;
  planoInicial?: string;
  cicloInicial?: CicloAssinatura;
  aoVoltar: () => void;
  aoIrPainel?: () => void;
  aoAtualizarAssinatura?: (dados: AssinaturaDetalhadaResponse) => void;
}) {
  const { tema } = useTema();
  const [sessionIdRetorno] = useState<string | null>(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('checkout') !== 'sucesso') return null;
    return p.get('payment_intent') || p.get('session_id');
  });
  const [detalhes, setDetalhes] = useState<AssinaturaDetalhadaResponse | null>(null);
  const [planoSlug, setPlanoSlug] = useState(planoInicial || 'pro');
  const [ciclo, setCiclo] = useState<CicloAssinatura>(cicloInicial === 'MENSAL' ? 'MENSAL' : 'ANUAL');
  const [formaPagamento, setFormaPagamento] = useState<FormaCheckoutAssinatura>('CARTAO');
  const [sessionIdAtual, setSessionIdAtual] = useState<string | null>(sessionIdRetorno);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [checkoutUrlFallback, setCheckoutUrlFallback] = useState<string | null>(null);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [carregandoSessao, setCarregandoSessao] = useState(false);
  const [elementoPronto, setElementoPronto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [verificandoPagamento, setVerificandoPagamento] = useState(Boolean(sessionIdRetorno));
  const [resultado, setResultado] = useState<ConfirmarSessaoCheckoutResponse | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Celular: checkout em passos (1 plano → 2 modalidade → 3 confirmação). No desktop tudo aparece junto.
  const [passo, setPassoBruto] = useState<1 | 2 | 3>(1);
  const setPasso = (p: 1 | 2 | 3) => {
    setPassoBruto(p);
    window.scrollTo({ top: 0 });
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const stripeRef = useRef<StripeClient | null>(null);
  const elementsRef = useRef<StripeElementsInstance | null>(null);
  const aoAtualizarRef = useRef(aoAtualizarAssinatura);
  aoAtualizarRef.current = aoAtualizarAssinatura;

  const consultarConfirmacao = useCallback(
    async (sid: string, silencioso = false) => {
      if (!silencioso) setVerificandoPagamento(true);
      try {
        const res = await api.confirmarSessaoCheckout(empresaId, sid);
        setResultado(res);
        if (res.detalhes) {
          setDetalhes(res.detalhes);
          aoAtualizarRef.current?.(res.detalhes);
        }
        setErro(null);
      } catch (e) {
        if (!silencioso) {
          setErro((e as Error).message || 'Não foi possível confirmar o status do pagamento.');
        }
      } finally {
        if (!silencioso) setVerificandoPagamento(false);
      }
    },
    [empresaId]
  );

  useEffect(() => {
    if (!sessionIdRetorno) return;
    void consultarConfirmacao(sessionIdRetorno);
  }, [sessionIdRetorno, consultarConfirmacao]);

  useEffect(() => {
    if (resultado?.status !== 'AGUARDANDO_PIX' || !sessionIdAtual) return;
    const id = window.setInterval(() => {
      void consultarConfirmacao(sessionIdAtual, true);
    }, 4000);
    return () => window.clearInterval(id);
  }, [resultado?.status, sessionIdAtual, consultarConfirmacao]);

  const copiarTexto = (texto: string) => {
    if (!texto) return;
    navigator.clipboard?.writeText(texto).catch(() => {});
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2500);
  };

  const carregarResumo = useCallback(async () => {
    try {
      setCarregandoDados(true);
      const res = await api.obterAssinatura(empresaId);
      setDetalhes(res);
      if (
        res.planos_disponiveis.length > 0 &&
        !res.planos_disponiveis.some((p) => p.slug === planoSlug)
      ) {
        setPlanoSlug(res.planos_disponiveis[0].slug);
      }
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível carregar os planos disponíveis.');
    } finally {
      setCarregandoDados(false);
    }
  }, [empresaId, planoSlug]);

  useEffect(() => {
    void carregarResumo();
  }, [carregarResumo]);

  const planos: PlanoCatalogo[] = detalhes?.planos_disponiveis || [];
  const planoAtual = planos.find((p) => p.slug === planoSlug) || planos[0] || null;

  useEffect(() => {
    if (!planoAtual) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') !== 'checkout') return;
    url.searchParams.set('plano', planoAtual.slug);
    url.searchParams.set('ciclo', ciclo);
    window.history.replaceState({}, '', url.toString());
  }, [planoAtual?.slug, ciclo]);

  // Debounce leve (120ms) evita disparo duplo de StrictMode e troca rápida sem deixar pagamentos duplicados
  useEffect(() => {
    if (carregandoDados || !planoAtual || sessionIdRetorno || resultado) return;
    let cancelado = false;
    setErro(null);
    setClientSecret(null);
    setCheckoutUrlFallback(null);
    setElementoPronto(false);
    setCarregandoSessao(true);

    const timer = window.setTimeout(() => {
      api
        .iniciarCheckoutAssinatura(empresaId, {
          plano_slug: planoAtual.slug,
          ciclo,
          forma_pagamento: formaPagamento,
        })
        .then((res) => {
          if (cancelado) return;
          if (res.payment_id) setSessionIdAtual(res.payment_id);
          if (res.client_secret) {
            setClientSecret(res.client_secret);
          } else if (res.checkout_url) {
            setCheckoutUrlFallback(res.checkout_url);
          } else {
            setErro('A Stripe não retornou os dados de pagamento. Tente novamente.');
          }
        })
        .catch((err) => {
          if (!cancelado) {
            setErro((err as Error).message || 'Não foi possível iniciar o checkout seguro.');
          }
        })
        .finally(() => {
          if (!cancelado) setCarregandoSessao(false);
        });
    }, 120);

    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [empresaId, planoAtual?.slug, ciclo, formaPagamento, carregandoDados, sessionIdRetorno, resultado]);

  // Monta o Stripe PaymentElement (ZERO modal branco externo da Stripe — confirmação via ConfirmationToken + backend)
  useEffect(() => {
    if (!clientSecret || !containerRef.current) return;

    const publishableKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
    if (!publishableKey) {
      setErro('Chave pública da Stripe ausente (configure VITE_STRIPE_PUBLISHABLE_KEY no frontend).');
      return;
    }

    let cancelado = false;
    let instancia: StripePaymentElement | null = null;
    containerRef.current.innerHTML = '';
    setElementoPronto(false);

    carregarStripeJs()
      .then(() => {
        if (cancelado || !containerRef.current) return;
        const stripeFn = (window as StripeWindow).Stripe;
        if (!stripeFn) throw new Error('Stripe.js não foi carregado. Verifique sua conexão e recarregue a página.');
        const stripe = stripeFn(publishableKey);
        const elements = stripe.elements({
          clientSecret,
          appearance: obterStripeAppearance(tema),
        });
        const paymentElement = elements.create('payment', { layout: 'tabs' });
        instancia = paymentElement;
        stripeRef.current = stripe;
        elementsRef.current = elements;
        paymentElement.on('ready', () => {
          if (!cancelado) setElementoPronto(true);
        });
        paymentElement.mount('#checkout-form');
      })
      .catch((err) => {
        if (!cancelado) setErro((err as Error).message || 'Erro ao inicializar formulário Stripe.');
      });

    return () => {
      cancelado = true;
      try {
        instancia?.unmount?.();
        instancia?.destroy?.();
      } catch {}
      stripeRef.current = null;
      elementsRef.current = null;
      if (containerRef.current) containerRef.current.innerHTML = '';
    };
  }, [clientSecret, tema]);

  const handlePagar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripeRef.current || !elementsRef.current || !sessionIdAtual || !clientSecret) return;

    setErro(null);
    setConfirmando(true);
    try {
      const { error: errSubmit } = await elementsRef.current.submit();
      if (errSubmit?.message) {
        setErro(errSubmit.message);
        return;
      }

      const { error: errTok, confirmationToken } = await stripeRef.current.createConfirmationToken({
        elements: elementsRef.current,
      });
      if (errTok?.message || !confirmationToken?.id) {
        setErro(errTok?.message || 'Não foi possível validar os dados de pagamento.');
        return;
      }

      const res = await api.confirmarPagamentoCheckout(empresaId, {
        payment_id: sessionIdAtual,
        confirmation_token: confirmationToken.id,
      });

      if (res.status === 'REQUER_ACAO_3DS') {
        const { error: err3ds } = await stripeRef.current.handleNextAction({ clientSecret });
        if (err3ds?.message) {
          setErro(err3ds.message);
          return;
        }
        await consultarConfirmacao(sessionIdAtual);
        return;
      }

      setResultado(res);
      if (res.detalhes) {
        setDetalhes(res.detalhes);
        aoAtualizarRef.current?.(res.detalhes);
      }
    } catch (err) {
      setErro((err as Error).message || 'Não foi possível concluir o pagamento.');
    } finally {
      setConfirmando(false);
    }
  };

  const anual = ciclo === 'ANUAL';
  const precoFinal = planoAtual
    ? anual && planoAtual.valor_anual != null
      ? planoAtual.valor_anual
      : planoAtual.valor_mensal
    : 0;
  const equivalenteMensal = planoAtual
    ? anual && planoAtual.valor_anual != null
      ? planoAtual.valor_anual / 12
      : planoAtual.valor_mensal
    : 0;
  const precoCheioAnual = planoAtual ? planoAtual.valor_mensal * 12 : 0;
  const descontoAnual = anual && planoAtual?.valor_anual != null ? precoCheioAnual - planoAtual.valor_anual : 0;
  const modoAvista = formaPagamento === 'PIX';

  return (
    <div className="min-h-dvh w-full bg-canvas text-ink">
      {/* BARRA SUPERIOR PADRONIZADA (SEM MENU LATERAL) */}
      <header className="sticky top-0 z-20 bg-canvas/95 backdrop-blur-sm border-b border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Button variante="fantasma" tamanho="sm" icone={ArrowLeft} onClick={aoVoltar}>
              Voltar
            </Button>
            <span className="h-5 w-px bg-line" aria-hidden="true" />
            <Logo tamanho={26} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <Badge tom="sucesso" className="hidden sm:inline-flex">
              <Lock size={12} aria-hidden="true" />
              Ambiente seguro
            </Badge>
            <a
              href="https://stripe.com/br"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-info/15 px-3 py-1 text-xs font-medium text-info transition-opacity hover:opacity-85"
            >
              <ShieldCheck size={13} aria-hidden="true" />
              Pagamento seguro Stripe
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      <main id="conteudo-principal" className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
        {verificandoPagamento && !resultado ? (
          <Panel espaco="lg" className="mx-auto max-w-xl space-y-4 text-center">
            <h1 className="text-lg font-semibold text-ink">Confirmando seu pagamento…</h1>
            <p className="text-sm text-ink-muted">
              Aguarde um instante enquanto validamos a transação junto à Stripe.
            </p>
            <Skeleton linhas={3} />
          </Panel>
        ) : resultado ? (
          <Panel espaco="lg" className="mx-auto max-w-xl space-y-6">
            {resultado.status === 'PAGO' && (
              <>
                <div className="flex flex-col items-center gap-3 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
                    <CheckCircle2 size={32} aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <h1 className="text-xl font-semibold text-ink">Assinatura ativada!</h1>
                    <p className="text-sm text-ink-muted">
                      Pagamento confirmado com sucesso. Todos os recursos do plano{' '}
                      <strong className="text-ink">{resultado.plano_nome}</strong> já estão liberados.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl bg-muted/50 p-4 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Plano</span>
                    <span className="font-semibold text-ink">
                      {resultado.plano_nome} ({resultado.ciclo === 'ANUAL' ? 'Anual' : 'Mensal'})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Forma de pagamento</span>
                    <span className="font-medium text-ink">
                      {ROTULO_FORMA[resultado.forma_pagamento] || resultado.forma_pagamento}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">Valor pago</span>
                    <span className="font-mono font-semibold tabular-nums text-ink">
                      {formatBRL(resultado.valor)}
                    </span>
                  </div>
                  {resultado.fim && (
                    <div className="flex justify-between gap-2">
                      <span className="text-ink-muted">Acesso garantido até</span>
                      <span className="font-medium text-ink">{formatData(resultado.fim)}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variante="secundario" onClick={aoVoltar}>
                    Ver meu plano
                  </Button>
                  <Button onClick={aoIrPainel || aoVoltar}>Ir para o painel</Button>
                </div>
              </>
            )}

            {resultado.status === 'AGUARDANDO_BOLETO' && (
              <>
                <div className="flex flex-col items-center gap-3 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand/15 text-brand-ink">
                    <FileText size={30} aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <h1 className="text-xl font-semibold text-ink">Boleto gerado</h1>
                    <p className="text-sm text-ink-muted">
                      Plano <strong className="text-ink">{resultado.plano_nome}</strong> ·{' '}
                      <span className="font-mono font-semibold tabular-nums text-ink">
                        {formatBRL(resultado.valor)}
                      </span>
                    </p>
                  </div>
                </div>

                {resultado.boleto?.linha_digitavel && (
                  <div className="space-y-2 rounded-xl bg-muted/50 p-4">
                    <span className="text-xs font-medium text-ink-muted">Código de barras</span>
                    <p className="break-all font-mono text-sm font-semibold text-ink">
                      {resultado.boleto.linha_digitavel}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        variante="secundario"
                        tamanho="sm"
                        icone={copiado ? Check : Copy}
                        onClick={() => copiarTexto(resultado.boleto?.linha_digitavel || '')}
                      >
                        {copiado ? 'Código copiado!' : 'Copiar código de barras'}
                      </Button>
                      {(resultado.boleto.pdf_url || resultado.boleto.hosted_url) && (
                        <a
                          href={resultado.boleto.pdf_url || resultado.boleto.hosted_url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={classesBotao('secundario', 'sm')}
                        >
                          Baixar PDF do boleto
                          <ExternalLink size={14} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-3 rounded-xl bg-warning/15 p-4 text-sm text-ink">
                  <p>
                    Pagamentos com boletos podem levar até <strong>2 dias úteis</strong> para serem confirmados. Para agilizar a liberação do serviço, entre em contato com o nosso suporte com a imagem do comprovante bancário.
                  </p>
                  <a
                    href={linkWhatsApp(
                      WHATSAPP_SUPORTE,
                      `Olá! Acabei de gerar e pagar o boleto do plano ${resultado.plano_nome} da oficina ${empresa?.nome_fantasia || ''}. Segue o comprovante para agilizar a liberação.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={classesBotao('primario', 'sm')}
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                    Enviar comprovante no WhatsApp
                  </a>
                </div>

                <div className="flex justify-end">
                  <Button variante="secundario" onClick={aoVoltar}>
                    Voltar para Plano e assinatura
                  </Button>
                </div>
              </>
            )}

            {resultado.status === 'AGUARDANDO_PIX' && (
              <>
                <div className="flex flex-col items-center gap-3 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand/15 text-brand-ink">
                    <QrCode size={30} aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <h1 className="text-xl font-semibold text-ink">Pague com Pix</h1>
                    <p className="text-sm text-ink-muted">
                      Escaneie o QR Code ou copie o código abaixo. A tela atualiza automaticamente assim que o banco confirmar.
                    </p>
                  </div>
                </div>

                {resultado.pix?.qr_code_url && (
                  <div className="flex justify-center">
                    <div className="rounded-xl bg-on-solid p-3">
                      <img
                        src={resultado.pix.qr_code_url}
                        alt="QR Code Pix para pagamento do plano"
                        className="h-52 w-52 object-contain"
                      />
                    </div>
                  </div>
                )}

                {resultado.pix?.copia_cola && (
                  <div className="space-y-2 rounded-xl bg-muted/50 p-4">
                    <span className="text-xs font-medium text-ink-muted">Pix Copia e Cola</span>
                    <p className="break-all font-mono text-xs text-ink">{resultado.pix.copia_cola}</p>
                    <Button
                      tamanho="sm"
                      icone={copiado ? Check : Copy}
                      onClick={() => copiarTexto(resultado.pix?.copia_cola || '')}
                    >
                      {copiado ? 'Código Pix copiado!' : 'Copiar código Pix'}
                    </Button>
                  </div>
                )}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                  <Button variante="secundario" onClick={aoVoltar}>
                    Voltar para Plano e assinatura
                  </Button>
                  {sessionIdAtual && (
                    <Button
                      variante="secundario"
                      icone={RefreshCw}
                      carregando={verificandoPagamento}
                      onClick={() => void consultarConfirmacao(sessionIdAtual)}
                    >
                      Já paguei, verificar agora
                    </Button>
                  )}
                </div>
              </>
            )}

            {resultado.status === 'PENDENTE' && (
              <>
                <div className="space-y-2 text-center">
                  <h1 className="text-xl font-semibold text-ink">Pagamento em processamento</h1>
                  <p className="text-sm text-ink-muted">
                    Ainda estamos aguardando a confirmação do banco. Assim que aprovado, o plano{' '}
                    <strong className="text-ink">{resultado.plano_nome}</strong> será ativado automaticamente.
                  </p>
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variante="secundario" onClick={aoVoltar}>
                    Ver meu plano
                  </Button>
                  {sessionIdAtual && (
                    <Button
                      icone={RefreshCw}
                      carregando={verificandoPagamento}
                      onClick={() => void consultarConfirmacao(sessionIdAtual)}
                    >
                      Verificar novamente
                    </Button>
                  )}
                </div>
              </>
            )}
          </Panel>
        ) : (
        <>
        <PageHeader
          titulo={planoAtual ? `Assinar plano ${planoAtual.nome}` : 'Assinar plano'}
          abaixo="Escolha a modalidade de pagamento e finalize com criptografia de ponta a ponta via Stripe."
        />

        {/* PASSOS (CELULAR) */}
        <ol aria-label="Etapas do checkout" className="mb-5 grid grid-cols-3 gap-2 lg:hidden">
          {(['Plano', 'Pagamento', 'Confirmação'] as const).map((rotulo, i) => {
            const n = (i + 1) as 1 | 2 | 3;
            const feito = n < passo;
            const atual = n === passo;
            return (
              <li key={rotulo}>
                <button
                  type="button"
                  disabled={n > passo}
                  onClick={() => setPasso(n)}
                  aria-current={atual ? 'step' : undefined}
                  className={`flex min-h-11 w-full flex-col items-center gap-1 border-b-2 pb-1 text-xs font-medium ${
                    atual ? 'border-brand text-ink' : feito ? 'border-brand/40 text-ink-muted' : 'border-line text-ink-subtle'
                  }`}
                >
                  <span>{n}. {rotulo}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* COLUNA ESQUERDA: PAGAMENTO STRIPE */}
          <Panel
            as="section"
            aria-label="Pagamento seguro via Stripe"
            espaco="lg"
            className={`space-y-5 lg:order-1 lg:col-span-7 ${passo === 1 ? 'hidden lg:block' : ''}`}
          >
            <div className={`space-y-5 ${passo === 3 ? 'hidden lg:block' : ''}`}>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-ink">1. Forma de pagamento</h2>
                <p className="text-sm text-ink-muted">
                  {modoAvista
                    ? 'Pagamento único deste ciclo via Pix, Boleto ou Cartão, sem cobrança automática.'
                    : 'Renovação automática no Cartão de crédito ou Boleto. Cancele quando quiser.'}
                </p>
              </div>

              <Tabs
                itens={ABAS_MODALIDADE}
                ativo={formaPagamento}
                aoMudar={(id) => setFormaPagamento(id as FormaCheckoutAssinatura)}
                rotuloGrupo="Modalidade de cobrança na Stripe"
                idPainel="painel-stripe-checkout"
                quebrar
              />

              <div className="flex gap-2 lg:hidden">
                <Button variante="secundario" className="flex-1" onClick={() => setPasso(1)}>
                  Voltar
                </Button>
                <Button className="flex-1" onClick={() => setPasso(3)}>
                  Continuar
                </Button>
              </div>
            </div>

            {passo === 3 && planoAtual && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3 text-sm lg:hidden">
                <div className="min-w-0">
                  <div className="font-semibold text-ink">Plano {planoAtual.nome}</div>
                  <div className="text-xs text-ink-muted">
                    {modoAvista ? 'À vista (Pix, Boleto ou Cartão)' : 'Assinatura automática'} · {anual ? 'Anual' : 'Mensal'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-semibold tabular-nums text-ink">{formatBRL(precoFinal)}</div>
                  <button type="button" onClick={() => setPasso(2)} className="min-h-11 text-xs font-medium text-brand-ink underline">
                    Alterar
                  </button>
                </div>
              </div>
            )}

            <form
              id="painel-stripe-checkout"
              role="tabpanel"
              onSubmit={handlePagar}
              className={`rounded-xl bg-muted/50 p-4 sm:p-5 space-y-4 ${passo === 2 ? 'hidden lg:block' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 text-xs text-ink-muted">
                <span>
                  Processado com segurança pela <strong className="text-ink">Stripe</strong>
                </span>
                <a
                  href="https://stripe.com/br/payments/checkout"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-info hover:underline"
                >
                  Sobre a Stripe ↗
                </a>
              </div>

              {erro && (
                <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{erro}</span>
                </p>
              )}

              {(carregandoDados || carregandoSessao) && !erro && (
                <div role="status" className="space-y-3 py-2">
                  <Skeleton linhas={5} />
                  <p className="text-xs text-ink-muted">Conectando ao ambiente seguro da Stripe…</p>
                </div>
              )}

              <div id="checkout-form" ref={containerRef} className={carregandoSessao ? 'hidden' : 'min-h-[220px]'} />

              {clientSecret && !carregandoSessao && (
                <Button
                  type="submit"
                  className="w-full"
                  carregando={confirmando}
                  disabled={!elementoPronto || confirmando || !sessionIdAtual}
                >
                  {confirmando
                    ? 'Processando…'
                    : modoAvista
                    ? `Continuar · ${formatBRL(precoFinal)}`
                    : `Assinar · ${formatBRL(precoFinal)}`}
                </Button>
              )}

              {checkoutUrlFallback && !clientSecret && (
                <div className="pt-2 text-center">
                  <a
                    href={checkoutUrlFallback}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={classesBotao('primario')}
                  >
                    Continuar pagamento na Stripe
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                </div>
              )}
            </form>

            {/* SELOS + RODAPÉ POWERED BY STRIPE */}
            <div className={`space-y-4 pt-1 ${passo === 2 ? 'hidden lg:block' : ''}`}>
              <div className="grid gap-3 sm:grid-cols-3 text-xs text-ink-muted">
                <div className="flex items-start gap-2 rounded-xl bg-muted/40 p-3">
                  <Lock size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                  <div>
                    <strong className="block text-ink">TLS 256-bit</strong>
                    Conexão criptografada.
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-muted/40 p-3">
                  <ShieldCheck size={15} className="mt-0.5 shrink-0 text-info" aria-hidden="true" />
                  <div>
                    <strong className="block text-ink">PCI-DSS Nível 1</strong>
                    Dados protegidos na Stripe.
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-muted/40 p-3">
                  <Check size={15} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
                  <div>
                    <strong className="block text-ink">Sem fidelidade</strong>
                    Cancele quando quiser.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-muted">
                <a
                  href="https://stripe.com/br"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Powered by Stripe"
                  className="inline-flex items-center gap-2 rounded-lg px-2 py-1 font-semibold text-ink-muted transition-colors hover:bg-muted hover:text-ink"
                >
                  <span>Powered by</span>
                  <svg width="48" height="20" viewBox="0 0 60 25" fill="currentColor" aria-hidden="true">
                    <path d="M59.64 14.28h-8.06c.19 1.93 1.6 2.55 3.2 2.55 1.64 0 2.96-.37 4.05-.95v3.32a8.33 8.33 0 0 1-4.56 1.1c-4.01 0-6.83-2.5-6.83-7.48 0-4.19 2.39-7.52 6.3-7.52 3.92 0 5.96 3.28 5.96 7.5 0 .4-.04 1.26-.06 1.48zm-5.92-5.62c-1.03 0-2.17.73-2.17 2.58h4.25c0-1.85-1.07-2.58-2.08-2.58zM40.95 20.3c-1.44 0-2.32-.6-2.9-1.04l-.02 4.63-4.12.87V5.57h3.76l.08 1.02a4.7 4.7 0 0 1 3.23-1.29c2.9 0 5.62 2.6 5.62 7.4 0 5.23-2.7 7.6-5.65 7.6zM40 8.95c-.95 0-1.54.34-1.97.81l.02 6.12c.4.44.98.78 1.95.78 1.52 0 2.54-1.65 2.54-3.87 0-2.15-1.04-3.84-2.54-3.84zM28.24 5.57h4.13v14.44h-4.13V5.57zm0-4.7L32.37 0v3.36l-4.13.88V.88zm-4.32 9.35v9.79H19.8V5.57h3.7l.12 1.22c1-1.77 3.07-1.41 3.62-1.22v3.79c-.52-.17-2.29-.43-3.32.86zm-8.55 4.72c0 2.43 2.6 1.68 3.12 1.46v3.36c-.55.3-1.54.54-2.89.54a4.15 4.15 0 0 1-4.27-4.24l.01-13.17 4.02-.86v3.54h3.14V9.1h-3.13v5.85zm-4.91.7c0 2.97-2.31 4.66-5.73 4.66a11.2 11.2 0 0 1-4.46-.93v-3.93c1.38.75 3.1 1.31 4.46 1.31.92 0 1.53-.24 1.53-1C6.26 13.77 0 14.51 0 9.95 0 7.04 2.28 5.3 5.62 5.3c1.36 0 2.72.2 4.09.75v3.88a9.23 9.23 0 0 0-4.1-1.06c-.86 0-1.44.25-1.44.9 0 1.85 6.29.97 6.29 5.88z" />
                  </svg>
                </a>
                <div className="flex items-center gap-4">
                  <a
                    href="https://stripe.com/br/legal/end-users"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-ink hover:underline"
                  >
                    Termos da Stripe
                  </a>
                  <a
                    href="https://stripe.com/br/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-ink hover:underline"
                  >
                    Privacidade
                  </a>
                </div>
              </div>
            </div>
          </Panel>

          {/* COLUNA DIREITA: RESUMO DO PLANO */}
          <Panel
            as="aside"
            aria-label="Resumo do plano"
            espaco="lg"
            className={`order-first space-y-5 lg:order-2 lg:sticky lg:top-20 lg:col-span-5 ${passo !== 1 ? 'hidden lg:block' : ''}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Resumo do plano</h2>
              {descontoAnual > 0 && <Badge tom="sucesso">Economize {formatBRL(descontoAnual)}</Badge>}
            </div>

            {/* TITULAR */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-ink">
                  <Building2 size={15} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <strong className="block truncate text-sm font-semibold text-ink">
                    {empresa?.nome_fantasia || 'Sua Oficina'}
                  </strong>
                  <span className="text-ink-muted">
                    {empresa?.cnpj ? `CPF/CNPJ: ${empresa.cnpj}` : 'Titular da assinatura'}
                  </span>
                </div>
              </div>
              <Badge tom="marca">Titular</Badge>
            </div>

            {/* CICLO */}
            <Tabs
              itens={ABAS_CICLO}
              ativo={ciclo}
              aoMudar={(id) => setCiclo(id as CicloAssinatura)}
              rotuloGrupo="Ciclo de cobrança"
              quebrar
            />

            {/* TROCA RÁPIDA DE PLANO */}
            {planos.length > 0 && (
              <div
                className={`grid gap-2 ${planos.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}
                role="group"
                aria-label="Escolher plano"
              >
                {planos.map((p) => {
                  const ativo = p.slug === planoAtual?.slug;
                  const valPlano = anual && p.valor_anual != null ? p.valor_anual / 12 : p.valor_mensal;
                  return (
                    <button
                      key={p.slug}
                      type="button"
                      onClick={() => setPlanoSlug(p.slug)}
                      className={`min-h-12 rounded-xl px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                        ativo
                          ? 'bg-brand/15 text-ink ring-1 ring-brand'
                          : 'bg-muted/50 text-ink-muted hover:bg-muted hover:text-ink'
                      }`}
                    >
                      <span className="block text-xs font-semibold">{p.nome}</span>
                      <span className="mt-0.5 block font-mono text-xs tabular-nums text-ink-muted">
                        {formatBRL(valPlano)}/mês
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {planoAtual && (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold text-ink">Plano {planoAtual.nome}</div>
                    {anual && (
                      <div className="text-xs text-ink-muted tabular-nums">
                        Equivale a {formatBRL(equivalenteMensal)}/mês
                      </div>
                    )}
                  </div>
                  <div className="text-right font-mono text-2xl font-semibold tabular-nums text-ink">
                    {formatBRL(precoFinal)}
                    <span className="text-xs font-normal text-ink-muted">/{anual ? 'ano' : 'mês'}</span>
                  </div>
                </div>

                {planoAtual.descricao && (
                  <p className="text-sm text-ink-muted">{planoAtual.descricao}</p>
                )}

                <ul className="space-y-2 text-sm text-ink">
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-success" aria-hidden="true" />
                    <span>
                      {planoAtual.max_funcionarios != null
                        ? `Até ${planoAtual.max_funcionarios} usuários ativos na oficina`
                        : 'Usuários ativos ilimitados'}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-success" aria-hidden="true" />
                    <span>
                      {planoAtual.max_notas_mes === 0
                        ? 'Gestão completa sem módulo fiscal'
                        : planoAtual.max_notas_mes != null
                        ? `Até ${planoAtual.max_notas_mes} NF-e / NFS-e por mês`
                        : 'Notas fiscais ilimitadas'}
                    </span>
                  </li>
                  {ETIQUETA_RECURSO.filter(([k]) => planoAtual.recursos?.[k]).map(([k, nome]) => (
                    <li key={k} className="flex items-center gap-2">
                      <Check size={15} className="shrink-0 text-success" aria-hidden="true" />
                      <span>{nome}</span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-2 border-t border-line pt-4 text-sm">
                  <div className="flex justify-between text-ink-muted">
                    <span>Plano {planoAtual.nome} ({anual ? '12 meses' : 'mensal'})</span>
                    <span className="tabular-nums">
                      {formatBRL(anual ? precoCheioAnual : planoAtual.valor_mensal)}
                    </span>
                  </div>
                  {descontoAnual > 0 && (
                    <div className="flex justify-between font-medium text-success">
                      <span>Desconto anual (2 meses grátis)</span>
                      <span className="tabular-nums">- {formatBRL(descontoAnual)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-line pt-3 text-base font-semibold text-ink">
                    <span>Total a pagar hoje</span>
                    <span className="font-mono tabular-nums">{formatBRL(precoFinal)}</span>
                  </div>
                </div>

                <p className="rounded-xl bg-muted/50 p-3 text-xs text-ink-muted">
                  {modoAvista ? (
                    <>
                      Pagamento único referente a <strong>{anual ? '12 meses' : '30 dias'}</strong> de acesso via Pix, Boleto ou Cartão. Sem cobrança automática futura.
                    </>
                  ) : (
                    <>
                      Renovação automática de <strong>{formatBRL(precoFinal)}/{anual ? 'ano' : 'mês'}</strong>. Sem fidelidade — cancele quando quiser antes do próximo vencimento.
                    </>
                  )}
                </p>
              </>
            )}

            <Button className="w-full lg:hidden" disabled={!planoAtual} onClick={() => setPasso(2)}>
              Continuar
            </Button>
          </Panel>
        </div>
        </>
        )}
      </main>
    </div>
  );
}
