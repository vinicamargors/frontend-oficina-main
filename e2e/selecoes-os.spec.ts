import { expect, test, type Page } from '@playwright/test';
import { API_URL, entrarComo, simularBackend, abrirTela, clientes, veiculos, estoque } from './mocks';
import { contextoDoProjeto } from './contexto';

/** Seletores da OS (cliente/veículo e peça) usam a busca paginada do servidor, nunca a lista inteira. */
function registrarGets(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' && r.url().startsWith(API_URL)) urls.push(r.url().slice(API_URL.length));
  });
  return urls;
}
const listaInteira = (u: string) => /^\/(clientes|veiculos|estoque)\/[^/?]+(\?.*)?$/.test(u) && !u.includes('/paginado') && !u.includes('/categorias');

test.describe('nova OS: escolher cliente e veículo', () => {
  test('busca por nome e por placa no servidor; escolher traz só os veículos do cliente', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    const gets = registrarGets(page);
    await page.goto('/?tab=os&osId=NOVA_OS');
    const campo = page.getByRole('searchbox', { name: /Pesquisar cliente/ });
    await expect(campo).toBeVisible();

    // por nome
    const cli = clientes[0];
    await campo.pressSequentially(cli.nome.split(' ')[0], { delay: 30 });
    const caixa = page.getByRole('listbox', { name: 'Clientes encontrados' });
    await expect(caixa.getByRole('option').filter({ hasText: cli.nome })).toBeVisible();

    // por placa: o dono do veículo aparece
    const v = veiculos.find((x) => x.cliente_id === clientes[2].id)!;
    await campo.fill(v.placa);
    await expect(caixa.getByRole('option').filter({ hasText: clientes[2].nome })).toBeVisible();
    await expect(caixa.getByRole('option').filter({ hasText: v.placa })).toBeVisible();

    await caixa.getByRole('option').filter({ hasText: clientes[2].nome }).first().click();
    await expect(page.getByText('Cliente selecionado')).toBeVisible();
    const doCliente = veiculos.filter((x) => x.cliente_id === clientes[2].id);
    await expect(page.getByText(doCliente[0].modelo).first()).toBeVisible();

    expect(gets.filter(listaInteira)).toEqual([]);
    expect(gets.some((u) => u.includes('/veiculos/') && u.includes('cliente_id=' + clientes[2].id))).toBe(true);
  });

  test('busca sem resultado oferece cadastrar novo cliente', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await page.goto('/?tab=os&osId=NOVA_OS');
    await page.getByRole('searchbox', { name: /Pesquisar cliente/ }).fill('zzzz-ninguem');
    await expect(page.getByRole('button', { name: '+ Cadastrar novo cliente' })).toBeVisible();
  });
});

test.describe('bancada: peça do estoque', () => {
  test('busca a peça no servidor, só com saldo, e nunca baixa o estoque inteiro', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    const gets = registrarGets(page);
    await abrirTela(page, 'bancada');
    await page.getByRole('tab', { name: 'Peça do estoque' }).or(page.getByRole('button', { name: 'Peça do estoque' })).first().click();
    const campo = page.getByRole('searchbox', { name: /Pesquisar peça no estoque/ });
    const peca = estoque.find((e) => e.quantidade > 0 && e.categoria !== 'MAO_OBRA')!;
    await campo.fill(peca.nome.split(' ')[0]);
    const caixa = page.getByRole('listbox', { name: 'Peças encontradas no estoque' });
    await expect(caixa.getByRole('option').first()).toBeVisible();
    for (const o of await caixa.getByRole('option').all()) await expect(o).not.toContainText('0 un');
    expect(gets.some((u) => /\/estoque\/[^/]+\/paginado\?.*busca=/.test(u))).toBe(true);
    expect(gets.filter(listaInteira)).toEqual([]);
  });
});
