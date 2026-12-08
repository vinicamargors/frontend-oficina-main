import { expect, test } from '@playwright/test';
import {
  EMPRESA_ID,
  abrirTela,
  assinaturaDetalhada,
  entrarComo,
  exigirRedeCompleta,
  simularBackend,
} from './mocks';
import { contextoDoProjeto } from './contexto';

test.describe('módulo de assinaturas, planos e cobrança', () => {
  test('DONO vê seção Plano e assinatura, alterna Mensal/Anual e gera checkout', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'oficina');

    await page.getByRole('tab', { name: 'Plano e assinatura' }).click();
    const secao = page.getByRole('region', { name: 'Plano e assinatura' });
    await expect(secao).toBeVisible();
    await expect(secao.getByText('Plano Básico')).toBeVisible();
    await expect(secao.getByText(/Período de teste grátis/)).toBeVisible();
    await expect(secao.getByText(/4 \/ 5 vagas/)).toBeVisible();

    await secao.getByRole('button', { name: 'Anual (2 meses grátis)' }).click();
    await expect(secao.getByText(/1\.299,90/)).toBeVisible();

    const reqCheckout = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().includes(`/assinaturas/${EMPRESA_ID}/checkout`)
    );
    await secao.getByRole('button', { name: 'Assinar PRO' }).click();
    const req = await reqCheckout;
    expect(req.postDataJSON()).toEqual({
      plano_slug: 'pro',
      ciclo: 'ANUAL',
      forma_pagamento: 'CARTAO',
    });

    await expect(page).toHaveURL(/tab=checkout/);
    await expect(page).toHaveURL(/plano=pro/);
    await expect(page).toHaveURL(/ciclo=ANUAL/);
    await expect(page.getByRole('link', { name: 'Pagamento seguro Stripe' })).toHaveAttribute(
      'href',
      'https://stripe.com/br'
    );
    const resumo = page.getByRole('complementary', { name: 'Resumo do plano' });
    await expect(resumo.getByText(/1\.299,90/).first()).toBeVisible();

    if (largura < 1024) {
      await expect(page.getByRole('list', { name: 'Etapas do checkout' })).toBeVisible();
      await expect(page.getByRole('heading', { name: '1. Forma de pagamento' })).toBeHidden();
      await resumo.getByRole('button', { name: 'Continuar' }).click();
    }

    await expect(page.getByRole('heading', { name: '1. Forma de pagamento' })).toBeVisible();

    const reqPix = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().includes(`/assinaturas/${EMPRESA_ID}/checkout`)
    );
    await page.getByRole('tab', { name: /Pix na hora/ }).click();
    expect((await reqPix).postDataJSON()).toEqual({
      plano_slug: 'pro',
      ciclo: 'ANUAL',
      forma_pagamento: 'PIX',
    });

    if (largura < 1024) {
      await page.getByRole('region', { name: 'Pagamento seguro via Stripe' }).getByRole('button', { name: 'Continuar' }).click();
    }

    await expect(page.getByRole('link', { name: 'Powered by Stripe' })).toHaveAttribute(
      'href',
      'https://stripe.com/br'
    );
    await expect(page.locator('#checkout-form')).toBeAttached();

    await page.getByRole('banner').getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByRole('heading', { name: 'Dados da oficina' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Plano e assinatura' })).toHaveAttribute('aria-selected', 'true');
    exigirRedeCompleta(page);
  });

  test('fluxo completo de cancelamento exige motivo, pesquisa e palavra CANCELAR', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'oficina');
    await page.getByRole('tab', { name: 'Plano e assinatura' }).click();

    await page.getByRole('button', { name: 'Cancelar assinatura' }).click();
    const dlg = page.getByRole('dialog', { name: /Cancelar assinatura/ });
    await expect(dlg).toBeVisible();

    await dlg.getByRole('radio', { name: 'Preço alto para o momento da oficina' }).check();
    await dlg.getByRole('button', { name: 'Continuar' }).click();

    await dlg.locator('select').selectOption('Orçamento apertado este mês');
    await dlg.getByLabel(/O que faria você continuar/).fill('Desconto no plano anual');
    await dlg.getByRole('button', { name: 'Avançar' }).click();

    await expect(dlg.getByRole('link', { name: /Falar no WhatsApp agora/ })).toBeVisible();
    await dlg.getByRole('button', { name: 'Continuar mesmo assim' }).click();

    const btnConfirmar = dlg.getByRole('button', { name: 'Confirmar cancelamento definitivo' });
    await expect(btnConfirmar).toBeDisabled();
    await dlg.getByLabel(/Digite CANCELAR/).fill('CANCELAR');
    await expect(btnConfirmar).toBeEnabled();

    const reqCanc = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().includes(`/assinaturas/${EMPRESA_ID}/cancelar`)
    );
    await btnConfirmar.click();
    const corpo = (await reqCanc).postDataJSON();
    expect(corpo.motivo_principal).toBe('Preço alto para o momento da oficina');
    expect(corpo.aceita_contato).toBe(true);
    exigirRedeCompleta(page);
  });

  test('teste expirado mostra banner âmbar para FINANCEIRO sem bloquear o sistema', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    const base = assinaturaDetalhada('cheio');
    await page.route(`**/api/v1/assinaturas/${EMPRESA_ID}`, async (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      await r.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          ...base,
          assinatura: {
            ...base.assinatura,
            status_efetivo: 'ATRASADA',
            teste_expirado: true,
            aviso_inadimplencia: true,
          },
        }),
      });
    });

    await entrarComo(page, 'FINANCEIRO', tema);
    await abrirTela(page, 'radar');

    const banner = page.getByRole('status').filter({ hasText: /Seu período de teste de 30 dias encerrou/ });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Assinar / Regularizar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Plano e assinatura' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Plano e assinatura' })).toBeVisible();
    exigirRedeCompleta(page);
  });

  test('master acessa tela exclusiva Assinaturas e ajusta plano/cortesia', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'master', tema);
    await page.goto('/?tab=assinaturas');

    await expect(page.getByRole('heading', { level: 1, name: /Assinaturas e Planos/ })).toBeVisible();
    await page.getByRole('button', { name: 'Ajustar plano / cortesia' }).first().click();

    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    await dlg.getByLabel(/Conceder dias de cortesia/).fill('15');
    const reqPatch = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().includes(`/admin/assinaturas/${EMPRESA_ID}`)
    );
    await dlg.getByRole('button', { name: 'Salvar ajustes' }).click();
    expect((await reqPatch).postDataJSON().dias_cortesia).toBe(15);
    exigirRedeCompleta(page);
  });

  test('retorno do checkout exibe tela de sucesso (cartão) e tela de boleto com aviso de 2 dias úteis e WhatsApp', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);

    await page.goto('/?tab=checkout&checkout=sucesso&session_id=cs_test_pago_1');
    await expect(page.getByRole('heading', { level: 1, name: 'Assinatura ativada!' })).toBeVisible();
    await expect(page.getByText(/Cartão de crédito/)).toBeVisible();

    await page.goto('/?tab=checkout&checkout=sucesso&session_id=cs_test_boleto_1');
    await expect(page.getByRole('heading', { level: 1, name: 'Boleto gerado' })).toBeVisible();
    await expect(page.getByText(/2 dias úteis/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Enviar comprovante no WhatsApp/ })).toHaveAttribute('href', /wa\.me/);
    exigirRedeCompleta(page);
  });
});
