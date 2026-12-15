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

async function abrirTV(page: Page, respostas: ('PENDENTE' | 'CONECTADA' | 404)[]) {
  await simularBackend(page, 'cheio');
  let n = 0;
  const pedidos = { pareamento: 0, tokens: [] as (string | null)[] };
  await page.route(/mock\.api\.local\/api\/v1\/tv\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fallback();
    if (req.url().endsWith('/tv/pareamento')) {
      pedidos.pareamento++;
      return json(route, { codigo: '4821', token: `tok-${pedidos.pareamento}`, expira_em: em(10) });
    }
    pedidos.tokens.push(req.headers()['x-tv-token'] ?? null);
    const r = respostas[Math.min(n++, respostas.length - 1)];
    if (r === 404) return json(route, { detail: 'Esta TV foi desconectada.' }, 404);
    if (r === 'PENDENTE') return json(route, { estado: 'PENDENTE', codigo: '4821', expira_em: em(10) });
    return json(route, { estado: 'CONECTADA', dados: PAYLOAD });
  });
  await page.goto('/tv');
  return pedidos;
}

test.describe('modo TV', () => {
  test('TV nova mostra "Conecte-se com o seu sistema", o código e o QR', async ({ page }, info) => {
    contextoDoProjeto(info);
    const pedidos = await abrirTV(page, ['PENDENTE']);
    await expect(page.getByRole('heading', { level: 1, name: 'Conecte-se com o seu sistema' })).toBeVisible();
    await expect(page.getByText('4821', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'QR para conectar esta TV pelo celular' })).toBeVisible();
    // primeira tecla do controle pede tela cheia e a dica some
    await expect(page.getByText('Aperte OK no controle (ou F11) para tela cheia')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await expect(page.getByText('Aperte OK no controle (ou F11) para tela cheia')).toHaveCount(0);
    // a TV guarda o token que recebeu e é com ele que consulta o servidor
    const guardado = await page.evaluate(() => localStorage.getItem('mecanify_tv_token'));
    expect(guardado).toMatch(/^tok-\d$/);
    expect(pedidos.tokens.at(-1)).toBe(guardado);
  });

  test('depois de parear a TV mostra placa e primeiro nome, a rodinha e nenhum "R$"', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'a TV é uma tela grande');
    contextoDoProjeto(info);
    const erros = coletarErros(page);
    await abrirTV(page, ['PENDENTE', 'CONECTADA']);
    await expect(page.getByRole('heading', { level: 1, name: 'Conecte-se com o seu sistema' })).toBeVisible();

    await expect(page.getByRole('heading', { level: 1, name: 'Oficina Modelo Mecanify' })).toBeVisible({ timeout: 8000 });
    await expect(page.getByText('ABC1D23')).toBeVisible();
    await expect(page.getByText('Carlos · parada há 3 h')).toBeVisible(); // desde a entrada na etapa
    await expect(page.getByText('Gol · Maria')).toBeVisible();
    await expect(page.getByLabel('Vagas ocupadas: 3 de 4')).toHaveText('Vagas 3/4');
    await expect(page.getByText(/Ana \(novo\)/)).toBeVisible();
    await expect(page.getByRole('status', { name: /Atualiza em \d+ segundos/ })).toBeVisible();
    await expect(page.getByRole('main')).toHaveClass(/\bdark\b/);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toContain('R$');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    if (erros.length) expect(erros).toEqual([]);
  });

  test('TV desconectada volta para a tela do código, com código novo', async ({ page }, info) => {
    contextoDoProjeto(info);
    await page.addInitScript(() => localStorage.setItem('mecanify_tv_token', 'tok-velho'));
    const pedidos = await abrirTV(page, [404, 'PENDENTE']);
    await expect(page.getByRole('heading', { level: 1, name: 'Conecte-se com o seu sistema' })).toBeVisible();
    await expect(page.getByText('4821', { exact: true })).toBeVisible();
    expect(pedidos.tokens[0]).toBe('tok-velho');
    expect(pedidos.tokens.at(-1)).toMatch(/^tok-\d$/);
    expect(await page.locator('body').innerText()).not.toMatch(/404|error/i);
  });

  test('Modo TV no Radar conecta pelo código, lista as TVs e desconecta todas', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const pedidos: { caminho: string; corpo: unknown }[] = [];
    let sessoes = [{ id: 's1', pareado_em: em(-600), ultimo_acesso: em(-1) }];
    await simularBackend(page, 'cheio');
    await page.route(/mock\.api\.local\/api\/v1\/agenda\/[^/]+\/tv\//, async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fallback();
      const caminho = new URL(req.url()).pathname.split('/tv/')[1];
      if (req.method() === 'GET') return json(route, { sessoes });
      pedidos.push({ caminho, corpo: req.postDataJSON() });
      if (caminho === 'parear') {
        sessoes = [...sessoes, { id: 's2', pareado_em: em(0), ultimo_acesso: null }];
        return json(route, { id: 's2' });
      }
      sessoes = [];
      return json(route, { sessoes });
    });
    await entrarComo(page, 'MECANICO', tema);
    await abrirTela(page, 'radar');

    await page.getByRole('button', { name: 'Modo TV' }).click();
    const f = page.getByRole('dialog', { name: 'Modo TV' });
    await expect(f.getByText('1 TV conectada')).toBeVisible();
    await f.getByLabel('Código da TV').fill('4821');
    await expect(f.getByLabel('Código da TV')).toHaveValue('4821');
    await f.getByRole('button', { name: 'Conectar', exact: true }).click();
    await expect(f.getByRole('status')).toContainText('TV conectada');
    await expect(f.getByText('2 TVs conectadas')).toBeVisible();
    await f.getByRole('button', { name: 'Desconectar todas' }).click();
    await expect(f.getByText('0 TVs conectadas')).toBeVisible();
    expect(pedidos).toEqual([{ caminho: 'parear', corpo: { codigo: '4821' } }, { caminho: 'revogar', corpo: {} }]);
  });

  test('o QR abre o Radar com o Modo TV e o código preenchidos', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route(/mock\.api\.local\/api\/v1\/agenda\/[^/]+\/tv\/sessoes$/, (route) =>
      route.request().method() === 'OPTIONS' ? route.fallback() : json(route, { sessoes: [] }));
    await entrarComo(page, 'DONO', tema);
    await page.goto('/?parear_tv=4821');
    const f = page.getByRole('dialog', { name: 'Modo TV' });
    await expect(f.getByLabel('Código da TV')).toHaveValue('4821');
    await expect.poll(() => page.evaluate(() => window.location.search)).not.toContain('parear_tv');
  });

  test('atendente não vê o botão Modo TV', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'ATENDENTE', tema);
    await abrirTela(page, 'radar');
    await expect(page.getByRole('heading', { level: 1, name: 'Radar do pátio' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Modo TV' })).toHaveCount(0);
  });
});
