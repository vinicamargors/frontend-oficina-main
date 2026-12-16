import { expect, test, type Page, type Route } from '@playwright/test';
import { abrirTela, entrarComo, perfilDoCargo, simularBackend } from './mocks';
import { contextoDoProjeto } from './contexto';

type Envio = Record<string, unknown>;

/** Dono cuja oficina acabou de se cadastrar: /usuarios/me manda onboarding_pendente e a API do onboarding guarda o que recebe. */
async function abrirPendente(page: Page, tema: 'claro' | 'escuro', pendente = true) {
  await simularBackend(page, 'cheio');
  const envios: Envio[] = [];
  if (pendente) {
    const json = (corpo: unknown, status = 200) =>
      ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    await page.route(/mock\.api\.local\/api\/v1\/usuarios\/me$/, (route: Route) =>
      route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill(json({ ...perfilDoCargo('DONO'), onboarding_pendente: true }))
    );
    await page.route(/mock\.api\.local\/api\/v1\/empresas\/[^/]+\/onboarding$/, (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      envios.push(route.request().postDataJSON() as Envio);
      return route.fulfill(json({ concluido: true }));
    });
  }
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'radar');
  return envios;
}

const opcao = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome });
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('onboarding', () => {
  test('dono novo vê o onboarding, responde e cai no Radar', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const envios = await abrirPendente(page, tema);

    await expect(page.getByRole('heading', { level: 1, name: 'Que tipo de oficina é a sua?' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBeLessThanOrEqual(0);
    await opcao(page, 'Funilaria e pintura').click();
    await opcao(page, '3').click();
    await opcao(page, 'Segunda a sábado').click();
    await opcao(page, '8h às 18h').click();
    await opcao(page, /Sim, das 12h às 13h/).click();
    await opcao(page, 'Sim').click(); // trabalha em feriado
    await opcao(page, 'Sim, quero o link').click();
    await opcao(page, '2 a 5').click();

    await expect(page.getByRole('heading', { level: 1, name: 'Tudo pronto' })).toBeVisible();
    await expect(opcao(page, 'Convidar equipe')).toBeVisible();
    expect(await semRolagemLateral(page)).toBeLessThanOrEqual(0);
    await opcao(page, 'Começar').click();

    await expect(page.getByTestId('onboarding')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: /Radar/ })).toBeVisible();
    expect(envios).toEqual([
      { tipo_oficina: 'FUNILARIA', vagas: 3, dias: 'SEG_SAB', horario: { inicio: '08:00', fim: '18:00' }, almoco: { inicio: '12:00', fim: '13:00' }, trabalhar_feriados: true, link_publico: true },
    ]);
  });

  test('pular tudo conclui com padrões', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const envios = await abrirPendente(page, tema);
    for (let i = 0; i < 8; i++) await opcao(page, 'Pular').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tudo pronto' })).toBeVisible();
    await expect(opcao(page, 'Convidar equipe')).toHaveCount(0);
    await opcao(page, 'Começar').click();
    await expect(page.getByRole('heading', { level: 1, name: /Radar/ })).toBeVisible();
    expect(envios).toEqual([{}]);
  });

  test('"Outro" abre as horas e o sem almoço vai como null', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const envios = await abrirPendente(page, tema);
    for (let i = 0; i < 3; i++) await opcao(page, 'Pular').click();
    await opcao(page, 'Outro horário').click();
    await page.getByLabel('Início do expediente').fill('07:30');
    await page.getByLabel('Fim do expediente').fill('16:30');
    await opcao(page, 'Confirmar').click();
    await opcao(page, 'Não fecha').click();
    for (let i = 0; i < 2; i++) await opcao(page, 'Pular').click();
    await opcao(page, 'Só eu').click();
    await opcao(page, 'Começar').click();
    await expect(page.getByRole('heading', { level: 1, name: /Radar/ })).toBeVisible();
    expect(envios).toEqual([{ horario: { inicio: '07:30', fim: '16:30' }, almoco: null }]);
  });

  test('dono de oficina existente (não pendente) nunca vê', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirPendente(page, tema, false);
    await expect(page.getByRole('heading', { level: 1, name: /Radar/ })).toBeVisible();
    await expect(page.getByTestId('onboarding')).toHaveCount(0);
  });
});
