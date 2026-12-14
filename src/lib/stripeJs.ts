// Stripe.js só é baixado no checkout: a assinatura é conferida pelo nosso backend, não pelo Stripe.
let promessa: Promise<void> | null = null;

export function carregarStripeJs(): Promise<void> {
  if ((window as { Stripe?: unknown }).Stripe) return Promise.resolve();
  if (!promessa) {
    promessa = new Promise<void>((ok, falha) => {
      const s = document.createElement('script');
      s.src = 'https://js.stripe.com/v3/';
      s.async = true;
      s.onload = () => ok();
      s.onerror = () => {
        s.remove();
        promessa = null; // permite nova tentativa
        falha(new Error('Stripe.js não foi carregado. Verifique sua conexão e recarregue a página.'));
      };
      document.head.appendChild(s);
    });
  }
  return promessa;
}
