import { expect, test, type Page } from '@playwright/test';
import { TELAS, abrirTela, entrarComo, simularBackend } from './mocks';

/**
 * No celular o navegador dá zoom sozinho ao focar um campo com letra menor que 16px (e não volta), ou com toque duplo.
 * Os projetos do config usam `isMobile: false`, que não segue o viewport do celular; aqui ele é ligado de propósito.
 */
const LARGURA = 390;
test.use({ viewport: { width: LARGURA, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.endsWith('-390'), 'só no celular');
});

async function exigirSemZoom(page: Page) {
  const r = await page.evaluate(() => ({
    pequenos: [...document.querySelectorAll<HTMLInputElement>('input, select, textarea')]
      .filter((e) => !['checkbox', 'radio', 'hidden', 'file', 'range', 'color'].includes(e.type))
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
      .map((e) => `${e.tagName} ${e.id} ${getComputedStyle(e).fontSize}`),
    toque: getComputedStyle(document.documentElement).touchAction,
    larguraConteudo: document.documentElement.scrollWidth,
  }));
  expect(r.pequenos, 'campos com letra menor que 16px').toEqual([]);
  expect(r.toque, 'sem zoom de toque duplo fora dos botões').toBe('manipulation');
  expect(r.larguraConteudo, 'conteúdo mais largo que a tela').toBeLessThanOrEqual(LARGURA);
}

for (const tela of TELAS) {
  test(`${tela} não dispara zoom automático`, async ({ page }) => {
    await simularBackend(page, 'cheio');
    if (tela !== 'login' && tela !== 'avaliacao') await entrarComo(page, 'DONO', 'claro');
    await abrirTela(page, tela);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await exigirSemZoom(page);
  });
}

for (const aba of ['agenda', 'fiscal', 'checkout', 'ajuda']) {
  test(`aba ${aba} não dispara zoom automático`, async ({ page }) => {
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', 'claro');
    await page.goto(`/?tab=${aba}`);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await exigirSemZoom(page);
  });
}

test('folha que foca o primeiro campo ao abrir não dispara zoom', async ({ page }) => {
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'DONO', 'claro');
  await page.goto('/?tab=clientes');
  await page.getByRole('button', { name: /novo cliente/i }).first().click();
  await expect(page.locator('dialog[open] input:focus')).toBeVisible();
  await exigirSemZoom(page);
});
