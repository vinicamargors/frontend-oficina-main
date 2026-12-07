import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './ui';
import { Folha } from './Folha';

/* codemod:ignore-start */
const STRIPE_APPEARANCE = {
  theme: 'stripe',
  labels: 'auto',
  inputs: 'spaced',
  variables: {
    borderRadius: '4px',
    colorBackground: '#ffffff',
    colorDanger: '#df1b41',
    colorPrimary: '#e13105',
    colorSuccess: '#00c853',
    colorText: '#30313d',
    fontFamily: 'Hahmlet',
    fontSizeBase: '16px',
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

export function ModalCheckoutStripe({
  aberto,
  clientSecret,
  titulo,
  aoFechar,
}: {
  aberto: boolean;
  clientSecret: string | null;
  titulo: string;
  aoFechar: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [montando, setMontando] = useState(false);

  useEffect(() => {
    if (!aberto || !clientSecret || !containerRef.current) return;

    const publishableKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
    if (!publishableKey) {
      setErro('Chave pública da Stripe não configurada (VITE_STRIPE_PUBLISHABLE_KEY ausente no .env.local).');
      return;
    }

    const stripeFn = (window as StripeWindow).Stripe;
    if (!stripeFn) {
      setErro('Não foi possível carregar o Stripe.js. Verifique a conexão e tente novamente.');
      return;
    }

    let cancelado = false;
    let formInstancia: StripeFormInstance | null = null;
    setErro(null);
    setMontando(true);

    (async () => {
      try {
        const stripe = stripeFn(publishableKey);
        const checkout = stripe.initCheckoutFormSdk({
          clientSecret: Promise.resolve(clientSecret),
          appearance: STRIPE_APPEARANCE,
        });
        const form = checkout.createForm({ layout: 'expanded' });
        formInstancia = form;
        if (cancelado || !containerRef.current) return;
        form.mount('#checkout-form');

        const loadActionsResult = await checkout.loadActions();
        if (cancelado) return;
        if (loadActionsResult.type === 'success') {
          form.on('confirm', async (event) => {
            try {
              await loadActionsResult.actions.confirm({ formConfirmEvent: event });
            } catch (err) {
              setErro((err as Error).message || 'Não foi possível confirmar o pagamento.');
            }
          });
        } else {
          setErro(loadActionsResult.error?.message || 'Não foi possível inicializar o formulário de pagamento.');
        }
      } catch (err) {
        if (!cancelado) {
          setErro((err as Error).message || 'Erro ao inicializar checkout da Stripe.');
        }
      } finally {
        if (!cancelado) setMontando(false);
      }
    })();

    return () => {
      cancelado = true;
      try {
        formInstancia?.unmount?.();
        formInstancia?.destroy?.();
      } catch {}
    };
  }, [aberto, clientSecret]);

  return (
    <Folha
      aberto={aberto}
      titulo={titulo}
      aoCancelar={aoFechar}
      tamanho="lg"
      fecharNoFundo={false}
    >
      <div className="space-y-4">
        {erro && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/15 px-4 py-3 text-sm font-medium text-danger">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erro}</span>
          </p>
        )}

        {montando && !erro && (
          <p className="text-sm text-ink-muted">Carregando formulário seguro de pagamento…</p>
        )}

        <div id="checkout-form" ref={containerRef} className="min-h-[240px]" />

        <div className="flex justify-end">
          <Button variante="secundario" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </Folha>
  );
}
