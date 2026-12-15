import { expect, test, type Page, type Route } from '@playwright/test';
import { abrirTela, entrarComo, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

const agora = new Date();
const em = (min: number) => new Date(agora.getTime() + min * 60_000).toISOString();
const DIA = (n: number) => new Date(agora.getTime() + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

const PAYLOAD = {
  oficina: { nome: 'Oficina Modelo Mecanify' },
  agora: agora.toISOString(),
  vagas: { ocupadas: 3, total: 4 },
  patio: {
    ORCAMENTO: [{ numero: 1050, placa: 'QWE4R56', modelo: 'Onix', cliente_primeiro_nome: 'Paulo', mecanico_nome: null, desde: em(-90) }],
    AGUARDANDO_PECA: [],
    EXECUCAO: [{ numero: 1042, placa: 'ABC1D23', modelo: 'Gol', cliente_primeiro_nome: 'Maria', mecanico_nome: 'Carlos', desde: em(-180) }],
    FINALIZADO: [],
  },
  hoje: [{ inicio: em(60), cliente_primeiro_nome: 'João', carro: 'HB20', problema: 'Freio', placa: null, status: 'CONFIRMADO', origem: 'OFICINA' }],
  semana: [1, 2, 3, 4, 5, 6].map((n) => ({
    dia: DIA(n),
    chegadas: n === 2 ? [{ inicio: em(2 * 1440), cliente_primeiro_nome: 'Ana', carro: 'Kwid', problema: 'Revisão', placa: null, status: 'CONFIRMADO', origem: 'LINK_PUBLICO' }] : [],
  })),
  novos: [{ inicio: em(2 * 1440), cliente_primeiro_nome: 'Ana', carro: 'Kwid', problema: 'Revisão', placa: null, status: 'CONFIRMADO', origem: 'LINK_PUBLICO' }],
};

async function abrirTV(page: Page, token: string) {
  await simularBackend(page, 'cheio');
  await page.route(/mock\.api\.local\/api\/v1\/tv\//, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    return route.request().url().endsWith('/tok-ok') ? json(route, PAYLOAD) : json(route, { detail: 'Link da TV expirado. Gere um novo na Agenda.' }, 404);
  });
  await page.goto(`/?modo=tv&token=${token}`);
}

test.describe('modo TV', () => {
  test('TV mostra placa e primeiro nome, nenhum "R$" na página', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'a TV é uma tela grande');
    contextoDoProjeto(info);
    const erros = coletarErros(page);
    await abrirTV(page, 'tok-ok');

    await expect(page.getByRole('heading', { level: 1, name: 'Oficina Modelo Mecanify' })).toBeVisible();
    await expect(page.getByText('ABC1D23')).toBeVisible();
    await expect(page.getByText('Gol · Maria')).toBeVisible();
    await expect(page.getByLabel('Vagas ocupadas: 3 de 4')).toHaveText('Vagas 3/4');
    await expect(page.getByRole('heading', { name: 'Chegando hoje' })).toBeVisible();
    await expect(page.getByText('João')).toBeVisible();
    await expect(page.getByText(/Ana \(novo\)/)).toBeVisible();
    // tema escuro sempre, sem navegação do app e sem nenhum valor
    await expect(page.getByRole('main')).toHaveClass(/\bdark\b/);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toContain('R$');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    if (erros.length) expect(erros).toEqual([]);
  });

  test('token inválido mostra "Link da TV expirado" sem tela de erro técnica', async ({ page }, info) => {
    contextoDoProjeto(info);
    await abrirTV(page, 'tok-velho');
    await expect(page.getByRole('heading', { level: 1, name: 'Link da TV expirado' })).toBeVisible();
    const texto = await page.locator('body').innerText();
    expect(texto).not.toMatch(/404|error|erro inesperado/i);
  });

  test('botão Modo TV na Agenda gera o link da TV', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const pedidos: unknown[] = [];
    await simularBackend(page, 'cheio');
    await page.route(/mock\.api\.local\/api\/v1\/agenda\/[^/]+\/tv-token$/, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      const corpo = route.request().postDataJSON() as { acao: string };
      pedidos.push(corpo);
      return json(route, corpo.acao === 'gerar' ? { url: 'http://localhost:5173/?modo=tv&token=novo123' } : { ok: true });
    });
    await entrarComo(page, 'MECANICO', tema);
    await abrirTela(page, 'agenda');

    await page.getByRole('button', { name: 'Modo TV' }).click();
    const f = page.getByRole('dialog', { name: 'Modo TV' });
    await f.getByRole('button', { name: 'Gerar link da TV' }).click();
    await expect(f.getByLabel('Link da TV')).toHaveValue('http://localhost:5173/?modo=tv&token=novo123');
    await f.getByRole('button', { name: 'Desligar link da TV' }).click();
    await expect(f.getByRole('status')).toContainText('desligado');
    expect(pedidos).toEqual([{ acao: 'gerar' }, { acao: 'revogar' }]);
  });
});
