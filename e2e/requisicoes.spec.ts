import { expect, test, type Page } from '@playwright/test';
import { abrirTela, entrarComo, estoque, simularBackend, API_URL, type Tela } from './mocks';

/** Conta GETs à API por caminho (com query) durante a abertura de uma tela. Base do cenário F12. */
async function contarGets(page: Page, tela: Tela): Promise<Record<string, number>> {
  const contagem: Record<string, number> = {};
  page.on('request', (r) => {
    if (r.method() !== 'GET' || !r.url().startsWith(API_URL)) return;
    const caminho = r.url().slice(API_URL.length);
    contagem[caminho] = (contagem[caminho] ?? 0) + 1;
  });
  await abrirTela(page, tela);
  await page.waitForLoadState('networkidle');
  return contagem;
}

for (const tela of ['radar', 'equipe', 'oficina'] as const) {
  test(`${tela}: nenhum GET idêntico repetido ao abrir`, async ({ page }) => {
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', 'claro');
    const gets = await contarGets(page, tela);
    const repetidos = Object.entries(gets).filter(([, n]) => n > 1);
    expect(repetidos, `GET repetido em ${tela}`).toEqual([]);
  });
}

test('trocar de tela dentro do app não rebusca a lista de oficinas', async ({ page }) => {
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'DONO', 'claro');
  const gets = await contarGets(page, 'radar');
  const n = () => Object.entries(gets).filter(([c]) => c.startsWith('/empresas/?') || c === '/empresas/').reduce((s, [, v]) => s + v, 0);
  const antes = n();
  for (const tab of ['clientes', 'estoque', 'financeiro', 'patio']) {
    await page.evaluate((t) => window.dispatchEvent(new CustomEvent('mecanify:navegar', { detail: { tab: t } })), tab);
    await page.waitForLoadState('networkidle');
  }
  expect(n()).toBe(antes);
  expect(antes).toBe(1);
});

// ---- Fase 7 (T-005): listas paginadas no servidor, sem baixar a lista inteira
const listaInteira = (c: string) => /^\/(clientes|veiculos|estoque)\/[^/?]+(\?.*)?$/.test(c);

for (const tela of ['clientes', 'estoque', 'financeiro'] as const) {
  test(`${tela}: só rotas paginadas/resumo, nunca a lista inteira`, async ({ page }) => {
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', 'claro');
    const gets = await contarGets(page, tela);
    expect(Object.keys(gets).filter(listaInteira), `lista inteira em ${tela}`).toEqual([]);
    for (const [c, n] of Object.entries(gets)) {
      if (c.includes('/paginado')) {
        expect(c).toMatch(/skip=\d+&limit=\d+/);
        expect(Number(/limit=(\d+)/.exec(c)![1])).toBeLessThanOrEqual(200); // teto do backend em /paginado
        expect(n).toBeLessThanOrEqual(2); // StrictMode do dev duplica no máximo 1x: o dedup junta
      }
    }
    for (const c of Object.keys(gets)) {
      if (c.startsWith('/os/')) expect(Number(/limit=(\d+)/.exec(c)?.[1] ?? 50)).toBeLessThanOrEqual(500); // teto do backend em /os/
    }
    if (tela === 'financeiro') {
      expect(Object.keys(gets).some((c) => /\/estoque\/[^/]+\/resumo$/.test(c))).toBe(true);
      expect(Object.keys(gets).some((c) => c.includes('/estoque/') && c.includes('/paginado'))).toBe(false);
    }
  });
}

test.describe('estoque paginado', () => {
  const TOTAL = 120;
  async function comMuitos(page: Page, pedidos: string[]) {
    const todos = Array.from({ length: TOTAL }, (_, i) => ({ ...estoque[i % estoque.length], id: `e-${i}`, nome: `Peça ${String(i + 1).padStart(3, '0')}` }));
    await page.route(/\/api\/v1\/estoque\/[^/]+\/paginado/, async (route) => {
      pedidos.push(route.request().url());
      const q = new URL(route.request().url()).searchParams;
      const busca = (q.get('busca') ?? '').toLowerCase();
      const lista = todos.filter((i) => i.nome.toLowerCase().includes(busca));
      const skip = Number(q.get('skip') ?? 0);
      const limit = Number(q.get('limit') ?? 50);
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ items: lista.slice(skip, skip + limit), total: lista.length, skip, limit }) });
    });
  }

  test('50 por página, "Mostrando A–B de TOTAL" e Próxima', async ({ page }) => {
    const pedidos: string[] = [];
    await simularBackend(page, 'cheio');
    await comMuitos(page, pedidos);
    await entrarComo(page, 'DONO', 'claro');
    await abrirTela(page, 'estoque');
    const lista = page.getByRole('list', { name: 'Peças em estoque' });
    await expect(lista.getByRole('listitem')).toHaveCount(50);
    const nav = page.getByRole('navigation', { name: 'Paginação do estoque' });
    await expect(nav).toContainText(/Mostrando 1–50 de 120/);
    await nav.getByRole('button', { name: 'Próxima página' }).click();
    await expect(nav).toContainText(/Mostrando 51–100 de 120/);
    expect(pedidos.some((u) => /skip=50&limit=50/.test(u))).toBe(true);
  });

  test('busca digitada rápido faz 1 pedido ao servidor e volta à página 1', async ({ page }) => {
    const pedidos: string[] = [];
    await simularBackend(page, 'cheio');
    await comMuitos(page, pedidos);
    await entrarComo(page, 'DONO', 'claro');
    await abrirTela(page, 'estoque');
    pedidos.length = 0;
    await page.getByRole('searchbox', { name: /Buscar peça/ }).pressSequentially('Peça 07', { delay: 40 });
    await expect(page.getByRole('list', { name: 'Peças em estoque' }).getByRole('listitem')).toHaveCount(10);
    expect(pedidos.filter((u) => u.includes('busca='))).toHaveLength(1);
    expect(pedidos[0]).toMatch(/skip=0&limit=50/);
  });
});
