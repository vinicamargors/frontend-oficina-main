import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Info,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import { formatBRL } from '../lib/format';
import { useTema, type Tema } from '../theme/TemaContext';
import {
  AssinaturaDetalhadaResponse,
  CicloAssinatura,
  Empresa,
  FormaCheckoutAssinatura,
  PlanoCatalogo,
} from '../types';
import { Logo, ThemeToggle } from '../components/ui';

/* codemod:ignore-start */
function obterStripeAppearance(tema: Tema) {
  if (tema === 'escuro') {
    return {
      theme: 'night',
      labels: 'above',
      inputs: 'spaced',
      variables: {
        borderRadius: '10px',
        colorBackground: '#1a1b1e',
        colorDanger: '#f97066',
        colorPrimary: '#f5a524',
        colorSuccess: '#4ade80',
        colorText: '#f2f0eb',
        colorTextSecondary: '#b4b0a8',
        colorTextPlaceholder: '#8e8a82',
        fontFamily: '"Geist Variable", system-ui, -apple-system, sans-serif',
        fontSizeBase: '15px',
        spacingUnit: '4px',
      },
      rules: {
        '.Input': {
          backgroundColor: '#0e0f11',
          border: '1px solid #2b2d31',
          color: '#f2f0eb',
        },
        '.Input:focus': {
          borderColor: '#f5a524',
          boxShadow: '0 0 0 2px rgba(245, 165, 36, 0.25)',
        },
        '.Tab': {
          backgroundColor: '#232428',
          border: '1px solid #2b2d31',
          color: '#b4b0a8',
        },
        '.Tab--selected': {
          backgroundColor: '#1a1b1e',
          borderColor: '#f5a524',
          color: '#f2f0eb',
        },
      },
    } as const;
  }

  return {
    theme: 'stripe',
    labels: 'above',
    inputs: 'spaced',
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
    rules: {
      '.Input': {
        backgroundColor: '#ffffff',
        border: '1px solid #e2dcd0',
      },
      '.Input:focus': {
        borderColor: '#f2a007',
        boxShadow: '0 0 0 2px rgba(242, 160, 7, 0.22)',
      },
      '.Tab': {
        backgroundColor: '#f1ede4',
        border: '1px solid #e2dcd0',
      },
      '.Tab--selected': {
        backgroundColor: '#ffffff',
        borderColor: '#d98e00',
      },
    },
  } as const;
}
/* codemod:ignore-end */

interface StripeFormInstance {
  mount: (selectorOrElement: string | HTMLElement) => void;
  on: (event: 'confirm', handler: (event: unknown) => void | Promise<void>) => void;
  unmount?: () => void;
  destroy?: () => void;
}

interface StripeCheckoutSdk {
  createForm: (options: { layout: 'expanded' | 'compact' }) => StripeFormInstance;
  loadActions: () => Promise<
    | { type: 'success'; actions: { confirm: (params: { formConfirmEvent: unknown }) => Promise<unknown> } }
    | { type: 'error'; error?: { message?: string } }
  >;
}

interface StripeWindow extends Window {
  Stripe?: (publishableKey: string) => {
    initCheckoutFormSdk: (options: {
      clientSecret: Promise<string>;
      appearance: ReturnType<typeof obterStripeAppearance>;
    }) => StripeCheckoutSdk;
  };
}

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
}: {
  empresaId: string;
  empresa?: Empresa | null;
  planoInicial?: string;
  cicloInicial?: CicloAssinatura;
  aoVoltar: () => void;
}) {
  const { tema } = useTema();
  const [detalhes, setDetalhes] = useState<AssinaturaDetalhadaResponse | null>(null);
  const [planoSlug, setPlanoSlug] = useState(planoInicial || 'pro');
  const [ciclo, setCiclo] = useState<CicloAssinatura>(cicloInicial === 'MENSAL' ? 'MENSAL' : 'ANUAL');
  const [formaPagamento, setFormaPagamento] = useState<FormaCheckoutAssinatura>('CARTAO');
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [checkoutUrlFallback, setCheckoutUrlFallback] = useState<string | null>(null);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [carregandoSessao, setCarregandoSessao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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

  // Atualiza URL sem empurrar histórico a cada troca de ciclo/plano
  useEffect(() => {
    if (!planoAtual) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') !== 'checkout') return;
    url.searchParams.set('plano', planoAtual.slug);
    url.searchParams.set('ciclo', ciclo);
    window.history.replaceState({}, '', url.toString());
  }, [planoAtual?.slug, ciclo]);

  // Cria nova Checkout Session sempre que plano, ciclo ou modalidade mudar
  useEffect(() => {
    if (carregandoDados || !planoAtual) return;
    let cancelado = false;
    setErro(null);
    setClientSecret(null);
    setCheckoutUrlFallback(null);
    setCarregandoSessao(true);

    api
      .iniciarCheckoutAssinatura(empresaId, {
        plano_slug: planoAtual.slug,
        ciclo,
        forma_pagamento: formaPagamento,
      })
      .then((res) => {
        if (cancelado) return;
        if (res.client_secret) {
          setClientSecret(res.client_secret);
        } else if (res.checkout_url) {
          setCheckoutUrlFallback(res.checkout_url);
        } else {
          setErro('A Stripe não retornou a sessão de pagamento. Tente novamente.');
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

    return () => {
      cancelado = true;
    };
  }, [empresaId, planoAtual?.slug, ciclo, formaPagamento, carregandoDados]);

  // Monta o Embedded Form da Stripe seguindo o tema claro/escuro atual do usuário
  useEffect(() => {
    if (!clientSecret || !containerRef.current) return;

    const publishableKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
    if (!publishableKey) {
      setErro('Chave pública da Stripe ausente (configure VITE_STRIPE_PUBLISHABLE_KEY no frontend).');
      return;
    }

    const stripeFn = (window as StripeWindow).Stripe;
    if (!stripeFn) {
      setErro('Stripe.js não foi carregado. Verifique sua conexão e recarregue a página.');
      return;
    }

    let cancelado = false;
    let instancia: StripeFormInstance | null = null;
    containerRef.current.innerHTML = '';

    (async () => {
      try {
        const stripe = stripeFn(publishableKey);
        const checkout = stripe.initCheckoutFormSdk({
          clientSecret: Promise.resolve(clientSecret),
          appearance: obterStripeAppearance(tema),
        });
        const form = checkout.createForm({ layout: 'expanded' });
        instancia = form;
        if (cancelado || !containerRef.current) return;
        form.mount('#checkout-form');

        const resActions = await checkout.loadActions();
        if (cancelado) return;
        if (resActions.type === 'success') {
          form.on('confirm', async (event) => {
            try {
              await resActions.actions.confirm({ formConfirmEvent: event });
            } catch (err) {
              setErro((err as Error).message || 'Não foi possível confirmar o pagamento.');
            }
          });
        } else {
          setErro(resActions.error?.message || 'Erro ao carregar os controles de pagamento.');
        }
      } catch (err) {
        if (!cancelado) {
          setErro((err as Error).message || 'Erro ao inicializar formulário Stripe.');
        }
      }
    })();

    return () => {
      cancelado = true;
      try {
        instancia?.unmount?.();
        instancia?.destroy?.();
      } catch {}
      if (containerRef.current) containerRef.current.innerHTML = '';
    };
  }, [clientSecret, tema]);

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
  const modoPix = formaPagamento === 'PIX';

  return (
    <div className="min-h-dvh bg-canvas text-ink antialiased">
      {/* CABEÇALHO DEDICADO DE CHECKOUT (SEM MENU LATERAL) */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={aoVoltar}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-muted hover:text-ink"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Voltar
            </button>
            <span className="h-5 w-px bg-line" aria-hidden="true" />
            <Logo tamanho={28} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
              <Lock size={13} aria-hidden="true" />
              Ambiente 100% seguro
            </span>
            <a
              href="https://stripe.com/br"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-3 py-1.5 text-xs font-semibold text-info transition-opacity hover:opacity-85"
            >
              <ShieldCheck size={14} aria-hidden="true" />
              Pagamento seguro Stripe
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* BARRA DE ETAPAS */}
        <div className="border-t border-line bg-muted/50">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 overflow-x-auto px-4 py-2 text-xs sm:px-6">
            <div className="flex items-center gap-2 font-medium text-success whitespace-nowrap">
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>1. Plano e titular conferidos</span>
            </div>
            <span className="h-px flex-1 min-w-4 bg-line" aria-hidden="true" />
            <div className="flex items-center gap-2 font-semibold text-ink whitespace-nowrap">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                2
              </span>
              <span>Pagamento seguro</span>
            </div>
            <span className="h-px flex-1 min-w-4 bg-line" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-ink-muted whitespace-nowrap">
              <Zap size={13} aria-hidden="true" />
              <span>3. Liberação automática</span>
            </div>
          </div>
        </div>
      </header>

      {/* CORPO EM 2 COLUNAS: PAGAMENTO À ESQUERDA + RESUMO DO PLANO À DIREITA */}
      <main id="conteudo-principal" className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* COLUNA ESQUERDA: MODALIDADE + STRIPE EMBEDDED FORM */}
        <section
          aria-label="Pagamento seguro via Stripe"
          className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-brand-ink">
                <Lock size={12} aria-hidden="true" />
                Checkout verificado
              </span>
              <h1 className="mt-0.5 text-xl font-bold tracking-tight text-ink">
                1. Forma de pagamento
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Bandeiras e métodos aceitos">
              {['PIX', 'VISA', 'MASTERCARD', 'ELO', 'BOLETO', 'LINK'].map((b) => (
                <span
                  key={b}
                  className="rounded-md border border-line bg-muted px-2 py-1 text-[10px] font-bold tracking-wide text-ink-muted"
                >
                  {b}
                </span>
              ))}
            </div>
          </div>

          {/* SELETOR DE MODALIDADE: ASSINATURA RECORRENTE VS PIX À VISTA */}
          <div
            className="mt-5 grid gap-3 sm:grid-cols-2"
            role="group"
            aria-label="Modalidade de cobrança na Stripe"
          >
            <button
              type="button"
              onClick={() => setFormaPagamento('CARTAO')}
              aria-pressed={!modoPix}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                !modoPix
                  ? 'border-brand bg-brand/10 shadow-sm'
                  : 'border-line bg-canvas/50 hover:border-line-strong'
              }`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  !modoPix ? 'bg-brand text-on-brand' : 'bg-muted text-ink-muted'
                }`}
              >
                <CreditCard size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-ink">Assinatura automática</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Cartão, Link ou Boleto com renovação automática.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFormaPagamento('PIX')}
              aria-pressed={modoPix}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                modoPix
                  ? 'border-brand bg-brand/10 shadow-sm'
                  : 'border-line bg-canvas/50 hover:border-line-strong'
              }`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  modoPix ? 'bg-brand text-on-brand' : 'bg-muted text-ink-muted'
                }`}
              >
                <QrCode size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-ink">Pix na hora (à vista)</span>
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                    Libera Pix
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Pague este ciclo com Pix, Cartão ou Boleto sem débito automático.
                </p>
              </div>
            </button>
          </div>

          {/* MOLDURA DO FORMULÁRIO OFICIAL DA STRIPE */}
          <div className="mt-5 rounded-2xl border border-line bg-sunken/70 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 text-xs text-ink-muted">
              <span className="flex items-center gap-2">
                <ShieldCheck size={15} className="text-info shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-ink">Checkout criptografado Stripe</strong> ·{' '}
                  {modoPix ? 'Pix, Cartão ou Boleto à vista' : 'Assinatura recorrente'}
                </span>
              </span>
              <a
                href="https://stripe.com/br/payments/checkout"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-info hover:underline"
              >
                Sobre a Stripe ↗
              </a>
            </div>

            {erro && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/15 px-4 py-3 text-sm font-medium text-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{erro}</span>
              </div>
            )}

            {(carregandoDados || carregandoSessao) && !erro && (
              <div className="space-y-3 py-6" role="status">
                <div className="h-11 w-full animate-pulse rounded-xl bg-muted" />
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-11 animate-pulse rounded-xl bg-muted" />
                  <div className="h-11 animate-pulse rounded-xl bg-muted" />
                </div>
                <div className="h-12 w-full animate-pulse rounded-xl bg-muted" />
                <p className="text-center text-xs text-ink-muted">
                  Conectando ao ambiente seguro da Stripe…
                </p>
              </div>
            )}

            <div id="checkout-form" ref={containerRef} className={carregandoSessao ? 'hidden' : 'min-h-[240px]'} />

            {checkoutUrlFallback && !clientSecret && (
              <div className="py-4 text-center">
                <a
                  href={checkoutUrlFallback}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-on-brand hover:bg-brand-hover"
                >
                  Continuar pagamento na Stripe
                  <ExternalLink size={15} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          <p className="mt-3 flex items-start gap-2 rounded-xl bg-muted/70 px-3.5 py-2.5 text-xs text-ink-muted">
            <Info size={14} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
            <span>
              No <strong>Boleto</strong>, informe o CPF ou CNPJ da oficina compradora (por regra bancária, não é permitido gerar boleto para o mesmo CPF/CNPJ titular da conta Stripe recebedora).
            </span>
          </p>

          {/* SELOS DE CONFIANÇA */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-muted/40 p-3 text-xs text-ink-muted">
              <Lock size={16} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
              <div>
                <strong className="block text-ink">TLS 256-bit</strong>
                Conexão criptografada ponta a ponta.
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-muted/40 p-3 text-xs text-ink-muted">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-info" aria-hidden="true" />
              <div>
                <strong className="block text-ink">PCI-DSS Nível 1</strong>
                Seus dados ficam protegidos na Stripe.
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-muted/40 p-3 text-xs text-ink-muted">
              <Check size={16} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
              <div>
                <strong className="block text-ink">Sem fidelidade</strong>
                Cancele ou mude de plano quando quiser.
              </div>
            </div>
          </div>

          {/* RODAPÉ POWERED BY STRIPE */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line pt-4 text-xs text-ink-muted">
            <a
              href="https://stripe.com/br"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Powered by Stripe"
              className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-ink-muted transition-colors hover:bg-muted hover:text-ink"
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
        </section>

        {/* COLUNA DIREITA: RESUMO DO PEDIDO E PLANOS */}
        <aside
          aria-label="Resumo do plano"
          className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:sticky lg:top-28 lg:col-span-5"
        >
          {/* FAIXA SUPERIOR COM IDENTIDADE MECANIFY */}
          <div className="border-b border-line bg-brand/15 px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-ink">
                <Sparkles size={13} aria-hidden="true" />
                Resumo do pedido
              </span>
              {descontoAnual > 0 && (
                <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-bold text-success">
                  Economize {formatBRL(descontoAnual)}
                </span>
              )}
            </div>
            {planoAtual && (
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <h2 className="text-xl font-bold tracking-tight text-ink">Plano {planoAtual.nome}</h2>
                <div className="text-right">
                  <div className="font-mono text-2xl font-extrabold tabular-nums text-ink">
                    {formatBRL(precoFinal)}
                    <span className="text-xs font-normal text-ink-muted">/{anual ? 'ano' : 'mês'}</span>
                  </div>
                  {anual && (
                    <div className="text-xs font-medium text-ink-muted tabular-nums">
                      Equivale a {formatBRL(equivalenteMensal)}/mês
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="p-5 sm:p-6">
            {/* TITULAR */}
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-muted/60 px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-ink border border-line">
                  <Building2 size={15} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <strong className="block truncate text-sm text-ink">
                    {empresa?.nome_fantasia || 'Sua Oficina'}
                  </strong>
                  <span className="text-ink-muted">
                    {empresa?.cnpj ? `CPF/CNPJ: ${empresa.cnpj}` : 'Titular da assinatura'}
                  </span>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-brand/20 px-2 py-1 text-[11px] font-bold text-brand-ink">
                Titular
              </span>
            </div>

            {/* ALTERNÂNCIA DE CICLO */}
            <div
              className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
              role="group"
              aria-label="Ciclo de cobrança"
            >
              <button
                type="button"
                onClick={() => setCiclo('MENSAL')}
                className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-all ${
                  !anual ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setCiclo('ANUAL')}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                  anual ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Anual
                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-on-brand">
                  -2 meses
                </span>
              </button>
            </div>

            {/* TROCA RÁPIDA ENTRE PLANOS */}
            {planos.length > 0 && (
              <div className="mb-5 grid grid-cols-3 gap-2" role="group" aria-label="Escolher plano">
                {planos.map((p) => {
                  const ativo = p.slug === planoAtual?.slug;
                  const valPlano =
                    anual && p.valor_anual != null ? p.valor_anual / 12 : p.valor_mensal;
                  return (
                    <button
                      key={p.slug}
                      type="button"
                      onClick={() => setPlanoSlug(p.slug)}
                      className={`min-h-12 rounded-xl border px-2 py-2 text-center transition-all ${
                        ativo
                          ? 'border-brand bg-brand/15 text-ink shadow-sm'
                          : 'border-line bg-canvas/40 text-ink-muted hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      <span className="block text-xs font-bold">{p.nome}</span>
                      <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-ink-muted">
                        {formatBRL(valPlano)}/mês
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {planoAtual ? (
              <>
                {planoAtual.descricao && (
                  <p className="text-sm text-ink-muted">{planoAtual.descricao}</p>
                )}

                <ul className="my-4 space-y-2 text-sm text-ink">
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
                    <div className="flex justify-between font-semibold text-success">
                      <span>Desconto anual (2 meses grátis)</span>
                      <span className="tabular-nums">- {formatBRL(descontoAnual)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-line pt-3 text-base font-extrabold text-ink">
                    <span>Total a pagar hoje</span>
                    <span className="font-mono tabular-nums">{formatBRL(precoFinal)}</span>
                  </div>
                </div>

                <p className="mt-4 rounded-xl border border-line bg-muted/60 px-3.5 py-2.5 text-xs text-ink-muted">
                  {modoPix ? (
                    <>
                      Pagamento único referente a <strong>{anual ? '12 meses' : '30 dias'}</strong> de acesso via Pix, Cartão ou Boleto. Sem cobrança automática futura.
                    </>
                  ) : (
                    <>
                      Renovação automática de <strong>{formatBRL(precoFinal)}/{anual ? 'ano' : 'mês'}</strong>. Sem fidelidade — cancele quando quiser antes do próximo vencimento.
                    </>
                  )}
                </p>
              </>
            ) : null}
          </div>
        </aside>
      </main>
    </div>
  );
}
