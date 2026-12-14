import { expect, test, type Page } from '@playwright/test';
import {
  EMPRESA_ID,
  OS_BANCADA_ID,
  abrirTela,
  configuracoesEmpresa,
  dossie,
  entrarComo,
  exigirRedeCompleta,
  simularBackend,
} from './mocks';
import { contextoDoProjeto } from './contexto';

type Escrita = { metodo: string; caminho: string; corpo: unknown } | undefined;
const ultimaEscrita = (page: Page) =>
  page.evaluate(() => (window as unknown as { __ultimaEscrita?: unknown }).__ultimaEscrita as Escrita);

test.describe('Pacote 1 — OS, Bancada, PIX e travas financeiras', () => {
  test('pré-lista em lote com atalho Enter, QR Code PIX (Pague por PIX) e observações fixas na impressão A4', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancada');

    // Chave PIX no link de WhatsApp e QR Code + observações fixas na folha A4 impressa (sem enum cru de status)
    const zap = page.getByRole('link', { name: 'Mandar orçamento no WhatsApp' }).filter({ visible: true }).first();
    await expect
      .poll(async () => decodeURIComponent((await zap.getAttribute('href')) || ''))
      .toContain(configuracoesEmpresa.chave_pix);

    await page.emulateMedia({ media: 'print' });
    const textoImpresso = await page.locator('.area-impressao').innerText();
    expect(textoImpresso).toContain('Etapa: Em execução');
    expect(textoImpresso).not.toContain('EXECUCAO');
    expect(textoImpresso.toUpperCase()).toContain('PAGUE POR PIX');
    expect(textoImpresso).toContain(configuracoesEmpresa.chave_pix);
    expect(textoImpresso).toContain('Sem garantia para peças trazidas pelo cliente.');
    await expect(page.locator('.area-impressao').getByRole('img', { name: 'QR Code PIX para pagamento' })).toBeVisible();
    await page.emulateMedia({ media: 'screen' });

    // Montar pré-lista com Enter sem disparar request a cada item e lançar em lote
    await page.locator('#input-item-nome').fill('Troca de fluido DOT4');
    await page.locator('#input-item-custo').fill('35');
    await page.locator('#input-item-venda').fill('90');
    await page.locator('#input-item-venda').press('Enter');
    await expect(page.locator('#input-item-nome')).toHaveValue('');
    expect(await ultimaEscrita(page)).toBeUndefined();
    await expect(page.getByText('Pré-lista (1 item)')).toBeVisible();

    await page.locator('#input-item-nome').fill('Filtro de óleo');
    await page.locator('#input-item-custo').fill('20');
    await page.locator('#input-item-venda').fill('55');
    await page.getByRole('button', { name: /Adicionar à pré-lista/ }).click();
    await expect(page.getByText('Pré-lista (2 itens)')).toBeVisible();
    expect(await ultimaEscrita(page)).toBeUndefined();

    await page.getByRole('button', { name: 'Lançar todos na OS (2)' }).click();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    const escrita = (await ultimaEscrita(page))!;
    expect(escrita.metodo).toBe('POST');
    expect(escrita.caminho).toBe(`/os/${EMPRESA_ID}/${OS_BANCADA_ID}/itens/lote`);
    expect(escrita.corpo).toEqual([
      {
        estoque_id: null,
        tipo: 'PECA',
        nome_item: 'Troca de fluido DOT4',
        quantidade: 1,
        custo_unitario: 35,
        venda_unitario: 90,
      },
      {
        estoque_id: null,
        tipo: 'PECA',
        nome_item: 'Filtro de óleo',
        quantidade: 1,
        custo_unitario: 20,
        venda_unitario: 55,
      },
    ]);
    await expect(page.getByText(/Pré-lista \(/)).toHaveCount(0);
    exigirRedeCompleta(page);
  });

  test('excluir item exige confirmação; PIX na folha de pagamento exibe e copia a chave da oficina', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
  await page.route(`**/os/*/${OS_BANCADA_ID}/imprimir`, async (route) => {
    const base = dossie('cheio', OS_BANCADA_ID);
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ...base, ordem: { ...base.ordem, status: 'FINALIZADO' } }) });
  }); // Pago só vem depois de Finalizado (matriz de transições)
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancada');

    const btnRemover = page.getByRole('button', { name: /^Remover / }).first();
    await btnRemover.click();
    const dlgRemover = page.getByRole('dialog', { name: 'Remover item da ordem?' });
    await expect(dlgRemover).toBeVisible();
    await dlgRemover.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dlgRemover).toHaveCount(0);
    expect(await ultimaEscrita(page)).toBeUndefined();

    // Baixa com PIX mostra a chave PIX da oficina
    await page.getByRole('list', { name: 'Etapas da ordem de serviço' }).getByRole('button', { name: 'Pago / entregue', exact: true }).click();
    const dlgPag = page.getByRole('dialog', { name: 'Confirmar pagamento' });
    await dlgPag.getByRole('radio', { name: 'PIX', exact: true }).check();
    await expect(dlgPag).toContainText(configuracoesEmpresa.chave_pix);
    await expect(dlgPag.getByRole('img', { name: 'QR Code PIX para pagamento' })).toBeVisible();
    await expect(dlgPag.getByRole('button', { name: 'Copiar chave' })).toBeVisible();
    await expect(dlgPag.getByRole('button', { name: 'Copiar código PIX' })).toBeVisible();
    await dlgPag.getByRole('button', { name: 'Cancelar' }).click();
    expect(await ultimaEscrita(page)).toBeUndefined();
  });

  test('OS paga bloqueia edição de itens e pede confirmação antes de mudar a forma de pagamento', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route(`**/os/*/${OS_BANCADA_ID}/imprimir`, async (route) => {
      const base = dossie('cheio', OS_BANCADA_ID);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ...base, ordem: { ...base.ordem, status: 'PAGO', forma_pagamento: 'PIX' } }),
      });
    });
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancada');

    await expect(page.getByText(/Ordem paga e encerrada/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Adicionar à pré-lista/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Remover / })).toHaveCount(0);

    await page.getByRole('button', { name: 'Dinheiro', exact: true }).click();
    const dlgForma = page.getByRole('dialog', { name: 'Alterar forma de pagamento?' });
    await expect(dlgForma).toBeVisible();
    expect(await ultimaEscrita(page)).toBeUndefined();
    await dlgForma.getByRole('button', { name: 'Confirmar alteração' }).click();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'PAGO', forma_pagamento: 'Dinheiro' });
  });

  test('no celular, a Ficha técnica & diagnóstico aparece antes da lista de itens para o mecânico', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'só celular');
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'MECANICO', tema);
    await abrirTela(page, 'bancada');

    const ficha = (await page.getByRole('region', { name: 'Ficha técnica & diagnóstico' }).boundingBox())!;
    const itens = (await page.getByRole('region', { name: 'Itens da ordem de serviço' }).boundingBox())!;
    expect(ficha.y).toBeLessThan(itens.y);
  });
});

test.describe('Pacote 2 — Ponto geral por turno e convite real', () => {
  test('MECÂNICO consegue bater ponto por GPS escolhendo o turno sem acessar salários', async ({ page, context }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -23.55052, longitude: -46.633308 });
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'MECANICO', tema);
    await abrirTela(page, 'radar');

    if (largura < 1024) {
      await page.getByRole('banner').getByRole('button', { name: 'Ponto' }).click();
    } else {
      await page.getByRole('complementary', { name: 'Menu principal da oficina' }).getByRole('button', { name: 'Bater ponto' }).click();
    }

    const dlg = page.getByRole('dialog', { name: 'Bater ponto' });
    await expect(dlg).toBeVisible();
    await dlg.getByRole('radio', { name: 'Saída para almoço' }).check();
    await dlg.getByRole('button', { name: 'Confirmar batida de ponto' }).click();

    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({
      tipo: 'ALMOCO_SAIDA',
      latitude: -23.55052,
      longitude: -46.633308,
    });
    await expect(dlg.getByRole('status')).toContainText('saída para almoço');
    exigirRedeCompleta(page);
  });

  test('convite no WhatsApp envia URL real de login e cargo legível (sem token fictício)', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'equipe');

    await page.evaluate(() => {
      (window as unknown as { __ultimoWindowOpen?: string }).__ultimoWindowOpen = '';
      window.open = ((url?: string | URL) => {
        (window as unknown as { __ultimoWindowOpen?: string }).__ultimoWindowOpen = String(url || '');
        return null;
      }) as typeof window.open;
    });

    await page.getByRole('button', { name: /Convidar/ }).click();
    const dlg = page.getByRole('dialog', { name: 'Convidar por WhatsApp' });
    await dlg.getByLabel('Nome do colaborador').fill('Carlos Lima');
    await dlg.getByLabel('WhatsApp (DDD + número)').fill('11988887777');
    await dlg.getByRole('button', { name: /Enviar convite no WhatsApp/ }).click();

    const urlAberta = await page.evaluate(() => (window as unknown as { __ultimoWindowOpen?: string }).__ultimoWindowOpen || '');
    const decodificada = decodeURIComponent(urlAberta);
    expect(decodificada).toContain('/?modo=login');
    expect(decodificada).toContain('Mecânico');
    expect(decodificada).not.toContain('convite=inv-');
    expect(decodificada).not.toContain('MECANICO');
  });
});

test.describe('Pacote 3 — Radar, Estoque crítico e Auditoria', () => {
  test('Radar mostra categoria com acento, filtra placa no quadro e abre Estoque já no filtro Crítico', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    const reposicao = page.getByRole('region', { name: 'Reposição de peças' });
    await expect(reposicao).not.toContainText('FILTROS');
    await expect(reposicao).toContainText('Filtros');

    const quadroVisivel = page.getByTestId(largura >= 1024 ? 'quadro-patio' : 'patio-lista');
    const filtro = page.getByRole('searchbox', { name: /Filtrar veículos no quadro/ });
    await filtro.fill('zzzz-inexistente');
    await expect(quadroVisivel.getByRole('img', { name: /^Placa / })).toHaveCount(0);
    await filtro.fill('');

    await page.getByRole('group', { name: 'Resumo do pátio' }).getByRole('button', { name: /Estoque crítico/ }).click();
    await expect(page).toHaveURL(/tab=estoque/);
    await expect(page).toHaveURL(/critico=1/);
    await expect(page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: /^Crítico/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('Auditoria em Dados da oficina exibe registros sem enums crus e exporta relatório TXT', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'oficina');

    await page.getByRole('button', { name: 'Auditoria' }).click();
    const dlg = page.getByRole('dialog', { name: 'Auditoria do sistema' });
    await expect(dlg).toBeVisible();
    const lista = dlg.getByRole('list', { name: 'Registros de auditoria' });
    await expect(lista.getByRole('listitem')).toHaveCount(3);
    await expect(lista).toContainText('Edição');
    await expect(lista).toContainText('Exclusão');
    await expect(lista).toContainText('Cliente desistiu do orçamento');
    const textoLista = await lista.innerText();
    expect(textoLista).not.toMatch(/INSERT|UPDATE|DELETE|ordens_servico|EXECUCAO/);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dlg.getByRole('button', { name: 'Exportar' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^auditoria_mecanify_\d{4}-\d{2}-\d{2}\.txt$/);
    exigirRedeCompleta(page);
  });
});
