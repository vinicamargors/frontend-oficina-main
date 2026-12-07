import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import { formatBRL } from '../lib/format';
import {
  AssinaturaDetalhadaResponse,
  CicloAssinatura,
  Empresa,
  PlanoCatalogo,
} from '../types';
import { BrandMark } from '../components/ui/BrandMark';

/* codemod:ignore-start */
const STRIPE_APPEARANCE = {
  theme: 'stripe',
  labels: 'above',
  inputs: 'spaced',
  variables: {
    borderRadius: '8px',
    colorBackground: '#ffffff',
    colorDanger: '#dc2626',
    colorPrimary: '#b45309',
    colorSuccess: '#15803d',
    colorText: '#18181b',
    colorTextSecondary: '#52525b',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSizeBase: '15px',
    spacingUnit: '4px',
  },
} as const;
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
      appearance: typeof STRIPE_APPEARANCE;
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
  const [detalhes, setDetalhes] = useState<AssinaturaDetalhadaResponse | null>(null);
  const [planoSlug, setPlanoSlug] = useState(planoInicial || 'pro');
  const [ciclo, setCiclo] = useState<CicloAssinatura>(cicloInicial === 'MENSAL' ? 'MENSAL' : 'ANUAL');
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

  // Sempre que plano ou ciclo mudar (e dados estiverem prontos), cria sessão limpa na Stripe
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
        forma_pagamento: 'CARTAO',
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
  }, [empresaId, planoAtual?.slug, ciclo, carregandoDados]);

  // Monta o Embedded Form oficial da Stripe dentro de #checkout-form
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

    (async () => {
      try {
        const stripe = stripeFn(publishableKey);
        const checkout = stripe.initCheckoutFormSdk({
          clientSecret: Promise.resolve(clientSecret),
          appearance: STRIPE_APPEARANCE,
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
    };
  }, [clientSecret]);

  const anual = ciclo === 'ANUAL';
  const precoFinal = planoAtual
    ? anual && planoAtual.valor_anual != null
      ? planoAtual.valor_anual
      : planoAtual.valor_mensal
    : 0;
  const precoCheioAnual = planoAtual ? planoAtual.valor_mensal * 12 : 0;
  const descontoAnual = anual && planoAtual?.valor_anual != null ? precoCheioAnual - planoAtual.valor_anual : 0;

  return (
    <div className="min-h-dvh bg-stone-100 text-zinc-900 antialiased">
      {/* CABEÇALHO DEDICADO DE CHECKOUT (SEM MENU LATERAL) */}
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={aoVoltar}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-stone-100 hover:text-zinc-900"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Voltar
            </button>
            <span className="h-5 w-px bg-zinc-200" aria-hidden="true" />
            <span className="inline-flex items-center gap-2.5" aria-label="Mecanify">
              <BrandMark tamanho={26} className="text-amber-500" decorativo />
              <span translate="no" className="text-lg font-bold tracking-tight text-zinc-900">
                mecan<span className="text-amber-700">ify</span>
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              <Lock size={13} aria-hidden="true" />
              Ambiente 100% seguro
            </span>
            <a
              href="https://stripe.com/br"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-opacity hover:opacity-85"
            >
              <ShieldCheck size={14} aria-hidden="true" />
              Pagamento seguro Stripe
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {/* CORPO EM 2 COLUNAS: PAGAMENTO À ESQUERDA + RESUMO DO PLANO À DIREITA */}
      <main id="conteudo-principal" className="mx-auto grid max-w-6xl gap-6 px-4 py-7 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* COLUNA ESQUERDA: STRIPE EMBEDDED FORM */}
        <section
          aria-label="Pagamento seguro via Stripe"
          className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-7 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-lg font-bold text-zinc-900">1. Forma de pagamento</h1>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Bandeiras e carteiras aceitas">
              {['VISA', 'MASTERCARD', 'ELO', 'AMEX', 'LINK'].map((b) => (
                <span
                  key={b}
                  className="rounded border border-zinc-200 bg-stone-50 px-2 py-0.5 text-[10px] font-bold tracking-wide text-zinc-600"
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            Selecione abaixo a forma de pagamento habilitada pela <strong className="text-zinc-900">Stripe</strong>. A liberação do plano é automática após a confirmação.
          </p>

          <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 text-xs text-zinc-600">
              <span>
                <strong className="text-zinc-900">Pagamento seguro via Stripe</strong> · Criptografia ponta a ponta
              </span>
              <a
                href="https://stripe.com/br/payments/checkout"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-indigo-700 hover:underline"
              >
                Sobre a Stripe ↗
              </a>
            </div>

            {erro && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{erro}</span>
              </div>
            )}

            {(carregandoDados || carregandoSessao) && !erro && (
              <div className="space-y-3 py-6" role="status">
                <div className="h-10 w-full animate-pulse rounded-lg bg-stone-100" />
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-10 animate-pulse rounded-lg bg-stone-100" />
                  <div className="h-10 animate-pulse rounded-lg bg-stone-100" />
                </div>
                <div className="h-11 w-full animate-pulse rounded-lg bg-stone-200" />
                <p className="text-center text-xs text-zinc-500">Conectando ao ambiente seguro da Stripe…</p>
              </div>
            )}

            <div id="checkout-form" ref={containerRef} className={carregandoSessao ? 'hidden' : 'min-h-[220px]'} />

            {checkoutUrlFallback && !clientSecret && (
              <div className="py-4 text-center">
                <a
                  href={checkoutUrlFallback}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 text-sm font-semibold text-on-solid hover:bg-zinc-800"
                >
                  Continuar pagamento na Stripe
                  <ExternalLink size={15} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {/* SELOS DE CONFIANÇA */}
          <div className="mt-6 grid gap-3 border-t border-zinc-200 pt-5 sm:grid-cols-3">
            <div className="flex items-start gap-2 text-xs text-zinc-600">
              <Lock size={15} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <strong className="block text-zinc-900">TLS 256-bit</strong>
                Conexão criptografada do navegador ao banco.
              </div>
            </div>
            <div className="flex items-start gap-2 text-xs text-zinc-600">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-indigo-700" aria-hidden="true" />
              <div>
                <strong className="block text-zinc-900">PCI-DSS Nível 1</strong>
                O Mecanify nunca armazena dados do cartão.
              </div>
            </div>
            <div className="flex items-start gap-2 text-xs text-zinc-600">
              <Check size={15} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <strong className="block text-zinc-900">Sem fidelidade</strong>
                Cancele ou mude de plano quando quiser.
              </div>
            </div>
          </div>

          {/* RODAPÉ POWERED BY STRIPE */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-zinc-200 pt-4 text-xs text-zinc-500">
            <a
              href="https://stripe.com/br"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Powered by Stripe"
              className="inline-flex items-center gap-2 rounded-lg px-2 py-1 font-semibold text-zinc-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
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
                className="hover:text-zinc-800 hover:underline"
              >
                Termos da Stripe
              </a>
              <a
                href="https://stripe.com/br/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-zinc-800 hover:underline"
              >
                Privacidade
              </a>
            </div>
          </div>
        </section>

        {/* COLUNA DIREITA: RESUMO DA ASSINATURA */}
        <aside
          aria-label="Resumo do plano"
          className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6 lg:sticky lg:top-24 lg:col-span-5"
        >
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-stone-50 px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <strong className="block truncate text-sm text-zinc-900">
                {empresa?.nome_fantasia || 'Sua Oficina'}
              </strong>
              <span className="text-zinc-600">
                {empresa?.cnpj ? `CPF/CNPJ: ${empresa.cnpj}` : 'Titular da assinatura'}
              </span>
            </div>
            <span className="shrink-0 rounded-md bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-800">
              Titular
            </span>
          </div>

          {/* ALTERNÂNCIA DE CICLO */}
          <div
            className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1"
            role="group"
            aria-label="Ciclo de cobrança"
          >
            <button
              type="button"
              onClick={() => setCiclo('MENSAL')}
              className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-all ${
                !anual ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setCiclo('ANUAL')}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
                anual ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Anual
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                -2 meses
              </span>
            </button>
          </div>

          {/* TROCA RÁPIDA ENTRE PLANOS */}
          {planos.length > 0 && (
            <div className="mb-5 grid grid-cols-3 gap-2" role="group" aria-label="Escolher plano">
              {planos.map((p) => {
                const ativo = p.slug === planoAtual?.slug;
                return (
                  <button
                    key={p.slug}
                    type="button"
                    onClick={() => setPlanoSlug(p.slug)}
                    className={`min-h-11 rounded-lg border px-2 text-xs font-semibold transition-colors ${
                      ativo
                        ? 'border-amber-600 bg-amber-50 text-zinc-900'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
                    }`}
                  >
                    {p.nome}
                  </button>
                );
              })}
            </div>
          )}

          {planoAtual ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold text-zinc-900">Plano {planoAtual.nome}</h2>
                <div className="text-right font-mono text-2xl font-extrabold tabular-nums text-zinc-900">
                  {formatBRL(precoFinal)}
                  <span className="text-xs font-normal text-zinc-500">/{anual ? 'ano' : 'mês'}</span>
                </div>
              </div>
              {planoAtual.descricao && (
                <p className="mt-1 text-sm text-zinc-600">{planoAtual.descricao}</p>
              )}

              <ul className="my-4 space-y-2 text-sm text-zinc-700">
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    {planoAtual.max_funcionarios != null
                      ? `Até ${planoAtual.max_funcionarios} usuários ativos na oficina`
                      : 'Usuários ativos ilimitados'}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-emerald-700" aria-hidden="true" />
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
                    <Check size={15} className="shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>{nome}</span>
                  </li>
                ))}
              </ul>

              <div className="space-y-2 border-t border-zinc-200 pt-4 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Plano {planoAtual.nome}</span>
                  <span className="tabular-nums">
                    {formatBRL(anual ? precoCheioAnual : planoAtual.valor_mensal)}
                  </span>
                </div>
                {descontoAnual > 0 && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Desconto anual (2 meses grátis)</span>
                    <span className="tabular-nums">- {formatBRL(descontoAnual)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-extrabold text-zinc-900">
                  <span>Total a pagar hoje</span>
                  <span className="tabular-nums">{formatBRL(precoFinal)}</span>
                </div>
              </div>

              <p className="mt-4 rounded-xl border border-zinc-200 bg-stone-50 px-3.5 py-2.5 text-xs text-zinc-600">
                Renovação automática de <strong>{formatBRL(precoFinal)}/{anual ? 'ano' : 'mês'}</strong>. Sem fidelidade — cancele quando quiser antes do próximo vencimento.
              </p>
            </>
          ) : null}
        </aside>
      </main>
    </div>
  );
}
