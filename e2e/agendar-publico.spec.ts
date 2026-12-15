import { expect, test, type Page, type Route } from '@playwright/test';
import { AGORA_AGENDA, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';

// Quarta 16/12/2026 12:00 em Brasília. A API pública fica simulada aqui; o app abre sem login em /?modo=agendar&oficina=...
const OFICINA = {
  nome: 'Oficina do Teste',
  endereco: 'Rua das Flores, 100',
  whatsapp: '11999990000',
  tipos: [
    { id: 'tipo-1', nome: 'Revisão', duracao_min: 60 },
    { id: 'tipo-2', nome: 'Troca de óleo', duracao_min: 30 },
  ],
  janela_max_dias: 45,
};
const LIVRES = new Set(['2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22']);
const dias = Object.fromEntries(Array.from({ length: 31 }, (_, i) => {
  const iso = `2026-12-${String(i + 1).padStart(2, '0')}`;
  return [iso, LIVRES.has(iso) ? 'LIVRE' : 'FECHADO'];
}));

type Pedido = { metodo: string; caminho: string; corpo: Record<string, unknown> };

async function abrir(page: Page, opcoes: { horarios?: string[][]; agendar?: { status: number; corpo: unknown }; oficina404?: boolean } = {}) {
  await page.clock.setFixedTime(AGORA_AGENDA);
  await simularBackend(page, 'cheio');
  const pedidos: Pedido[] = [];
  let leituras = 0;
  await page.route(/mock\.api\.local\/api\/v1\/agenda\/publico\//, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fallback();
    const json = (corpo: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    const caminho = new URL(req.url()).pathname.replace('/api/v1/agenda/publico/', '');
    pedidos.push({ metodo: req.method(), caminho, corpo: (req.postDataJSON() ?? {}) as Record<string, unknown> });
    if (caminho === 'oficina-teste') return opcoes.oficina404 ? json({ detail: 'Link de agendamento não encontrado.' }, 404) : json(OFICINA);
    if (caminho === 'oficina-teste/dias') return json(dias);
    if (caminho === 'oficina-teste/horarios') {
      const lista = opcoes.horarios ?? [['09:00', '09:30', '14:00']];
      return json(lista[Math.min(leituras++, lista.length - 1)]);
    }
    if (caminho === 'oficina-teste/agendar') {
      const r = opcoes.agendar ?? {
        status: 200,
        corpo: { id: 'ag-1', inicio: '2026-12-17T09:00:00-03:00', fim: '2026-12-17T10:00:00-03:00', oficina_whatsapp: '11999990000', mensagem_confirmacao: 'Traga o documento do carro.' },
      };
      return json(r.corpo, r.status);
    }
    return json({ detail: `sem fixture: ${caminho}` }, 599);
  });
  await page.goto('/?modo=agendar&oficina=oficina-teste');
  return pedidos;
}

const preencher = async (page: Page) => {
  await page.getByLabel('Seu nome').fill('Maria Souza');
  await page.getByLabel(/Seu WhatsApp/).fill('(11) 98888-7777');
  await page.getByLabel(/Carro/).fill('Gol 2015');
  await page.getByLabel(/O que o carro está apresentando/).fill('Barulho na roda');
};

test.describe('link público de agendamento', () => {
  test('cliente agenda em 3 passos e vê a confirmação', async ({ page }, info) => {
    contextoDoProjeto(info);
    const erros = coletarErros(page);
    const pedidos = await abrir(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Oficina do Teste' })).toBeVisible();
    await expect(page.getByText('Rua das Flores, 100')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Revisão' })).toHaveAttribute('aria-pressed', 'true');
    // só os dias LIVRE são clicáveis
    await expect(page.getByRole('button', { name: /17 de dezembro/ })).toBeEnabled();
    await expect(page.getByRole('button', { name: /19 de dezembro/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: /^Domingo, 20/ })).toBeDisabled();

    await page.getByRole('button', { name: /17 de dezembro/ }).click();
    await page.getByRole('button', { name: '09:00', exact: true }).click();
    await expect(page.getByText(/17 de dezembro às 09:00/)).toBeVisible();
    await preencher(page);
    await page.getByRole('button', { name: 'Confirmar agendamento' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Agendamento confirmado' })).toBeVisible();
    await expect(page.getByText('Traga o documento do carro.')).toBeVisible();
    const post = pedidos.find((p) => p.metodo === 'POST')!;
    expect(post.corpo).toEqual({ tipo_id: 'tipo-1', data: '2026-12-17', hora: '09:00', cliente_nome: 'Maria Souza', telefone: '11988887777', carro: 'Gol 2015', problema: 'Barulho na roda' });

    const wa = page.getByRole('link', { name: 'Falar no WhatsApp da oficina' });
    expect(await wa.getAttribute('href')).toContain('https://wa.me/5511999990000');
    const [baixou] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Adicionar ao calendário' }).click()]);
    const ics = await (await import('node:fs/promises')).readFile((await baixou.path())!, 'utf8');
    expect(ics).toContain('DTSTART:20261217T120000Z');
    expect(ics).toContain('LOCATION:Rua das Flores\\, 100');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    if (erros.length) expect(erros).toEqual([]);
  });

  test('horário preenchido no meio volta para escolher outro, com a lista nova', async ({ page }, info) => {
    contextoDoProjeto(info);
    await abrir(page, {
      horarios: [['09:00', '09:30', '14:00'], ['09:30', '14:00']],
      agendar: { status: 409, corpo: { detail: 'Esse horário acabou de ser preenchido. Escolha outro.' } },
    });

    await page.getByRole('button', { name: /17 de dezembro/ }).click();
    await page.getByRole('button', { name: '09:00', exact: true }).click();
    await preencher(page);
    await page.getByRole('button', { name: 'Confirmar agendamento' }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Esse horário acabou de ser preenchido' })).toBeVisible();
    await expect(page.getByRole('button', { name: '09:30', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '09:00', exact: true })).toHaveCount(0);
  });

  test('validações do formulário não chamam a API', async ({ page }, info) => {
    contextoDoProjeto(info);
    const pedidos = await abrir(page);
    await page.getByRole('button', { name: /17 de dezembro/ }).click();
    await page.getByRole('button', { name: '14:00', exact: true }).click();
    await page.getByLabel('Seu nome').fill('Maria');
    await page.getByRole('button', { name: 'Confirmar agendamento' }).click();
    await expect(page.getByRole('alert')).toContainText('WhatsApp');
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false);
  });

  test('link desligado ou inexistente mostra aviso, sem dados da oficina', async ({ page }, info) => {
    contextoDoProjeto(info);
    await abrir(page, { oficina404: true });
    await expect(page.getByRole('alert')).toContainText('não está disponível');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
  });
});
