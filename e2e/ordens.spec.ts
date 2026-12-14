import { expect, test, type Page } from '@playwright/test';
import { EMPRESA_ID, OS_BANCADA_ID, OS_FINALIZADA_ID, TOKEN_AVALIACAO, abrirTela, dossie, entrarComo, exigirRedeCompleta, ordens, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';

// As opções da folha são exatamente as strings de FORMAS_PAGAMENTO (src/pages/OrdensServico.tsx).
const FORMAS = ['PIX', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro', 'Boleto / Faturado', 'TED / Transferência'];
const ROTULOS = ['Orçamento', 'Aguardando peça', 'Em execução', 'Finalizado', 'Pago / entregue'];

type Escrita = { metodo: string; caminho: string; corpo: Record<string, unknown> } | undefined;
const ultimaEscrita = (page: Page) =>
  page.evaluate(() => (window as unknown as { __ultimaEscrita?: unknown }).__ultimaEscrita as Escrita);

// Total da OS da bancada no cenário cheio: peças 169,90 + 2×289 + mão de obra 320 + terceirizado 150.
const TOTAL_BANCADA = /R\$\s1\.217,90/;

/** A OS da bancada do cenário "cheio" está em execução; `status` a abre em outra etapa (as regras de transição valem na tela). */
async function abrirBancada(page: Page, tema: 'claro' | 'escuro', status?: string) {
  await simularBackend(page, 'cheio');
  if (status) {
    await page.route(`**/os/*/${OS_BANCADA_ID}/imprimir`, async (route) => {
      const base = dossie('cheio', OS_BANCADA_ID);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ...base, ordem: { ...base.ordem, status } }),
      });
    });
  }
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'bancada');
}

async function irParaOS(page: Page, osId: string) {
  await page.evaluate((id) => {
    window.history.pushState({}, '', `/?tab=os&osId=${id}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, osId);
  await expect(page.getByText(`OS #0${ordens.find((o) => o.id === osId)!.numero}`)).toBeVisible();
}

const etapas = (page: Page) => page.getByRole('list', { name: 'Etapas da ordem de serviço' });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Confirmar pagamento' });
const folhaEtapa = (page: Page) => page.getByRole('dialog', { name: /^Mover para / });

test.describe('bancada: confirmação do Pago', () => {
  test('o número da OS (#0N) aparece na bancada e o UUID não', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema);
    const os = ordens.find((o) => o.id === OS_BANCADA_ID)!;
    await expect(page.getByText(`OS #0${os.numero}`)).toBeVisible();
    await expect(page.getByText(OS_BANCADA_ID.slice(0, 8), { exact: false })).toHaveCount(0);
  });

  test('folha de pagamento: o foco inicial é o título e nenhuma forma vem marcada', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema, 'FINALIZADO');
    await etapas(page).getByRole('button', { name: 'Pago / entregue', exact: true }).click();
    const dialogo = folha(page);
    await expect(dialogo.getByRole('heading', { name: 'Confirmar pagamento' })).toBeFocused();
    await expect(dialogo.getByRole('radio', { checked: true })).toHaveCount(0);
  });

  test('clicar em Pago abre a folha com o total; confirmar envia a forma escolhida', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    await abrirBancada(page, tema, 'FINALIZADO');

    await etapas(page).getByRole('button', { name: 'Pago / entregue', exact: true }).click();
    const dialogo = folha(page);
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText(TOTAL_BANCADA);
    await expect(folhaEtapa(page)).toHaveCount(0); // Pago usa só a folha de pagamento, nunca as duas

    const confirmar = dialogo.getByRole('button', { name: 'Confirmar pagamento' });
    await expect(confirmar).toBeDisabled();

    const radios = dialogo.getByRole('radio');
    await expect(radios).toHaveCount(FORMAS.length);
    for (const forma of FORMAS) {
      const r = dialogo.getByRole('radio', { name: forma, exact: true });
      await expect(r).not.toBeChecked();
      const alt = (await r.locator('xpath=ancestor::label').boundingBox())!.height;
      expect(alt).toBeGreaterThanOrEqual(44);
    }
    expect(await ultimaEscrita(page)).toBeUndefined();

    await dialogo.getByRole('radio', { name: 'Dinheiro', exact: true }).check();
    await expect(confirmar).toBeEnabled();
    await confirmar.click();
    await expect(dialogo).toBeHidden();

    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    const escrita = (await ultimaEscrita(page))!;
    // A API do app usa PUT em /os/<empresa>/<os> (atualizarOS); o corpo é o que importa.
    expect(escrita.metodo).toMatch(/^(PUT|PATCH)$/);
    expect(escrita.caminho).toContain(`/os/`);
    expect(escrita.caminho).toContain(OS_BANCADA_ID);
    expect(escrita.corpo).toEqual({ status: 'PAGO', forma_pagamento: 'Dinheiro' });

    const aviso = page.getByRole('status').filter({ hasText: 'Ordem marcada como paga' });
    await expect(aviso).toBeVisible();
    await expect(aviso).not.toContainText('PAGO');
    exigirRedeCompleta(page);
    expect(erros).toEqual([]);
  });

  test('Cancelar, Escape e clique fora fecham sem escrever nada', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema, 'FINALIZADO');
    const pago = etapas(page).getByRole('button', { name: 'Pago / entregue', exact: true });

    await pago.click();
    await folha(page).getByRole('radio', { name: 'PIX', exact: true }).check();
    await folha(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(folha(page)).toBeHidden();
    expect(await ultimaEscrita(page)).toBeUndefined();

    await pago.click();
    await expect(folha(page)).toBeVisible();
    // reabre sem a escolha anterior
    await expect(folha(page).getByRole('radio', { name: 'PIX', exact: true })).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(folha(page)).toBeHidden();
    expect(await ultimaEscrita(page)).toBeUndefined();

    await pago.click();
    await expect(folha(page)).toBeVisible();
    await page.mouse.click(4, 4); // fundo (backdrop)
    await expect(folha(page)).toBeHidden();
    expect(await ultimaEscrita(page)).toBeUndefined();

    // a etapa atual continua "Finalizado"
    await expect(etapas(page).locator('[aria-current="step"]')).toHaveAccessibleName('Finalizado');
  });

  test('OS que já tem forma de pagamento: a folha abre sem nenhuma opção marcada', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route(`**/os/*/${OS_BANCADA_ID}/imprimir`, async (route) => {
      const base = dossie('cheio', OS_BANCADA_ID);
      const corpo = { ...base, ordem: { ...base.ordem, status: 'FINALIZADO', forma_pagamento: 'Cartão de Crédito' } };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(corpo),
      });
    });
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancada');

    await expect(etapas(page).locator('[aria-current="step"]')).toHaveAccessibleName('Finalizado');
    await etapas(page).getByRole('button', { name: 'Pago / entregue', exact: true }).click();
    await expect(folha(page)).toBeVisible();
    for (const forma of FORMAS) {
      await expect(folha(page).getByRole('radio', { name: forma, exact: true })).not.toBeChecked();
    }
    await expect(folha(page).getByRole('button', { name: 'Confirmar pagamento' })).toBeDisabled();
  });

  test('etapas legíveis com aria-current; outras etapas mantêm a escrita direta com rótulo legível', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema);

    const botoes = etapas(page).getByRole('button');
    await expect(botoes).toHaveCount(5);
    for (let i = 0; i < ROTULOS.length; i++) await expect(botoes.nth(i)).toHaveAccessibleName(ROTULOS[i]);
    await expect(etapas(page).locator('[aria-current="step"]')).toHaveAccessibleName('Em execução');

    await etapas(page).getByRole('button', { name: 'Finalizado', exact: true }).click();
    await expect(folha(page)).toHaveCount(0);
    if (contextoDoProjeto(info).largura < 1024) {
      // no celular toda troca de etapa pede confirmação
      await folhaEtapa(page).getByRole('button', { name: 'Confirmar' }).click();
    } else {
      await expect(folhaEtapa(page)).toHaveCount(0);
    }
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'FINALIZADO' });
    const aviso = page.getByRole('status').filter({ hasText: 'Finalizado' });
    await expect(aviso).toBeVisible();
    await expect(aviso).not.toContainText('FINALIZADO');
  });

  test('no celular, WhatsApp e Imprimir ficam numa barra acima da navegação', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'só celular');
    await abrirBancada(page, tema);

    const barra = page.getByRole('region', { name: 'Ações da ordem de serviço' });
    await expect(barra).toBeVisible();
    const whats = barra.getByRole('link', { name: /WhatsApp/ });
    const imprimir = barra.getByRole('button', { name: /Imprimir/ });
    await expect(whats).toBeVisible();
    await expect(imprimir).toBeVisible();
    for (const alvo of [whats, imprimir]) expect((await alvo.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    const nav = (await page.getByRole('navigation', { name: 'Navegação rápida mobile' }).boundingBox())!;
    const caixa = (await barra.boundingBox())!;
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(nav.y + 1);
    expect(caixa.y + caixa.height).toBeGreaterThanOrEqual(nav.y - 2);

    // a posição vem da variável --barra-inferior-h publicada pelo shell (não de um número fixo)
    const original = await page.evaluate(() => {
      const raiz = document.querySelector<HTMLElement>('[style*="--barra-inferior-h"]')!;
      const valor = raiz.style.getPropertyValue('--barra-inferior-h');
      raiz.style.setProperty('--barra-inferior-h', '140px');
      return valor;
    });
    const alterada = (await barra.boundingBox())!;
    expect(Math.round(844 - (alterada.y + alterada.height))).toBe(140);
    await page.evaluate((v) => document.querySelector<HTMLElement>('[style*="--barra-inferior-h"]')!.style.setProperty('--barra-inferior-h', v), original);

    // o fim da página não fica escondido atrás da barra
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const ultimo = page.getByLabel('Relato do problema / diagnóstico');
    const c = (await ultimo.boundingBox())!;
    expect(c.y + c.height).toBeLessThanOrEqual(caixa.y);
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
  });
});

test.describe('datas no calendário local (22h em São Paulo)', () => {
  test('período rápido às 22h: "Hoje" e "Últimos 7 dias" terminam hoje, não amanhã', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await page.clock.setFixedTime(new Date('2026-11-11T01:00:00Z')); // 10/11 22:00 local
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');
    const filtros = page.getByRole('button', { name: /^Filtros/ });
    if ((await filtros.getAttribute('aria-expanded')) !== 'true') await filtros.click();
    await page.getByRole('button', { name: 'Hoje', exact: true }).click();
    await expect(page.getByLabel('Data inicial')).toHaveValue('2026-11-10');
    await expect(page.getByLabel('Data final')).toHaveValue('2026-11-10');
    await page.getByRole('button', { name: 'Últimos 7 dias', exact: true }).click();
    await expect(page.getByLabel('Data inicial')).toHaveValue('2026-11-03');
    await expect(page.getByLabel('Data final')).toHaveValue('2026-11-10');
  });
});

test.describe('lista de ordens de serviço', () => {
  const lista = (page: Page) => page.getByRole('list', { name: 'Ordens de serviço' });

  test('todas as linhas e chips visíveis, sem rolagem lateral; nome da linha tem placa e etapa', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    await expect(page.getByRole('heading', { level: 1, name: /ordens de serviço/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova ordem de serviço' })).toHaveCount(1);

    const chips = page.getByRole('group', { name: 'Filtrar por etapa' }).getByRole('button');
    await expect(chips).toHaveCount(7);
    await expect(chips.first()).toHaveAccessibleName(/Todas.*12/);
    await expect(chips.nth(1)).toHaveAccessibleName(/Orçamento.*3/);
    // no celular a faixa rola na horizontal (teste próprio abaixo); aqui só o desktop
    for (const chip of info.project.use.viewport!.width >= 1024 ? await chips.all() : []) {
      await expect(chip).toBeVisible();
      const c = (await chip.boundingBox())!;
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(info.project.use.viewport!.width);
    }

    const linhas = lista(page).getByRole('listitem');
    await expect(linhas).toHaveCount(ordens.length);
    for (const linha of await linhas.all()) {
      const abrir = linha.getByRole('button').first();
      await expect(abrir).toHaveAccessibleName(/Placa [A-Z0-9-]+/);
      await expect(abrir).toHaveAccessibleName(new RegExp(ROTULOS.join('|')));
    }
    await expect(lista(page)).not.toContainText('EXECUCAO');

    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    exigirRedeCompleta(page);
    expect(erros).toEqual([]);
  });

  test('desktop: cada linha tem o botão de avançar etapa e WhatsApp com 44px', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura < 1024, 'só desktop');
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    const aprovar = lista(page).getByRole('button', { name: 'Aprovar → Execução' });
    await expect(aprovar).toHaveCount(3);
    await expect(aprovar.first()).toBeVisible();
    // OS pagas não têm próxima etapa
    const pagas = ordens.filter((o) => o.status === 'PAGO').length;
    const avancar = lista(page).getByRole('button', { name: /→ Execução|Concluir serviço|Receber \/ dar baixa/ });
    await expect(avancar).toHaveCount(ordens.length - pagas);

    const whats = lista(page).getByRole('link', { name: /WhatsApp/ }).first();
    const w = (await whats.boundingBox())!;
    expect(w.height).toBeGreaterThanOrEqual(44);
    expect(w.width).toBeGreaterThanOrEqual(44);

    // Orçamento → Execução continua escrevendo direto, sem folha
    await aprovar.first().click();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'EXECUCAO' });
    await expect(folha(page)).toHaveCount(0);
  });

  test('celular: linhas sem botão de avançar etapa (toque acidental); tocar abre a bancada', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'só celular');
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    await expect(lista(page).getByRole('listitem')).toHaveCount(ordens.length);
    await expect(lista(page).getByRole('button', { name: /→ Execução|Concluir serviço|Receber \/ dar baixa/ })).toHaveCount(0);
    const whats = lista(page).getByRole('link', { name: /WhatsApp/ }).first();
    const w = (await whats.boundingBox())!;
    expect(w.height).toBeGreaterThanOrEqual(44);
    expect(w.width).toBeGreaterThanOrEqual(44);
    for (const linha of (await lista(page).getByRole('listitem').all()).slice(0, 4)) {
      expect((await linha.boundingBox())!.height).toBeLessThanOrEqual(80);
    }
    await lista(page).getByRole('listitem').first().getByRole('button').first().click();
    await expect(etapas(page)).toBeVisible();
    expect(await ultimaEscrita(page)).toBeUndefined();
  });

  test('"Receber / dar baixa" na lista também passa pela folha de pagamento', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura < 1024, 'o avanço pela lista é só no desktop');
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    // a primeira finalizada da lista (mais recente) tem total 1.740,00
    await lista(page).getByRole('button', { name: 'Receber / dar baixa' }).first().click();
    await expect(folha(page)).toBeVisible();
    await expect(folha(page)).toContainText(/R\$\s1\.740,00/);
    await expect(folha(page).getByRole('button', { name: 'Confirmar pagamento' })).toBeDisabled();
    await folha(page).getByRole('radio', { name: 'Cartão de Débito', exact: true }).check();
    await folha(page).getByRole('button', { name: 'Confirmar pagamento' }).click();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'PAGO', forma_pagamento: 'Cartão de Débito' });
    await expect(page.getByRole('status').filter({ hasText: 'Ordem marcada como paga' })).toBeVisible();
  });

  test('clicar na linha abre a bancada', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');
    await lista(page).getByRole('listitem').nth(1).getByRole('button').first().click();
    await expect(etapas(page)).toBeVisible();
    exigirRedeCompleta(page);
  });
});

test.describe('busca da lista: debounce e respostas fora de ordem', () => {
  const lista = (page: Page) => page.getByRole('list', { name: 'Ordens de serviço' });
  const ehLeituraOS = (url: string) => /\/api\/v1\/os\/\?/.test(url);

  test('digitar 5 letras rápido gera uma só rodada de leituras', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    const leituras: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'GET' && ehLeituraOS(r.url())) leituras.push(r.url());
    });
    await page.getByRole('searchbox', { name: /Buscar ordem de serviço/ }).pressSequentially('QWE4R', { delay: 40 });
    await expect(lista(page).getByRole('listitem')).toHaveCount(2);
    await page.waitForTimeout(800);
    // 1 lista + 7 contagens, não 5 × 8
    expect(leituras.length).toBeLessThanOrEqual(8);
    expect(leituras.every((u) => new URL(u).searchParams.get('search') === 'QWE4R')).toBe(true);
  });

  test('resposta lenta de uma busca anterior não sobrescreve a mais nova', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route('**/api/v1/os/?*', async (route) => {
      const busca = new URL(route.request().url()).searchParams.get('search');
      if (busca === 'Q') await new Promise((r) => setTimeout(r, 1500));
      await route.fallback();
    });
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    const campo = page.getByRole('searchbox', { name: /Buscar ordem de serviço/ });
    await campo.pressSequentially('Q');
    await page.waitForTimeout(450); // dispara a busca "Q" (lenta)
    await campo.pressSequentially('WE');
    await expect(lista(page).getByRole('listitem')).toHaveCount(2);
    await page.waitForTimeout(1800); // a resposta de "Q" (12 linhas) chega depois
    await expect(lista(page).getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('group', { name: 'Filtrar por etapa' }).getByRole('button').first()).toHaveAccessibleName(/Todas\s*2$/);
  });
});

test('linha mostra o defeito relatado (truncado, com title) e fica compacta no celular', async ({ page }, info) => {
  const { tema, largura } = contextoDoProjeto(info);
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'ordens');
  const primeira = page.getByRole('list', { name: 'Ordens de serviço' }).getByRole('listitem').first();
  const defeito = primeira.getByText(ordens[0].descricao_problema!, { exact: true });
  // no desktop aparece; no celular ocupa só a sobra da linha (pode ficar sem espaço), mas está lá com o title
  if (largura >= 1024) await expect(defeito).toBeVisible();
  else await expect(defeito).toBeAttached();
  await expect(defeito).toHaveAttribute('title', ordens[0].descricao_problema!);
  const alt = (await primeira.boundingBox())!.height;
  expect(alt).toBeLessThanOrEqual(largura >= 1024 ? 96 : 80);
});

test('OS paga antiga sem forma de pagamento não destaca nenhuma forma', async ({ page }, info) => {
  const { tema } = contextoDoProjeto(info);
  await simularBackend(page, 'cheio');
  await page.route(`**/os/*/${OS_BANCADA_ID}/imprimir`, async (route) => {
    const base = dossie('cheio', OS_BANCADA_ID);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ...base, ordem: { ...base.ordem, status: 'PAGO', forma_pagamento: null } }),
    });
  });
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'bancada');
  for (const forma of FORMAS) {
    await expect(page.getByRole('button', { name: forma, exact: true })).toHaveAttribute('aria-pressed', 'false');
  }
});

test.describe('celular: troca de etapa na bancada pede confirmação', () => {
  test('tocar numa etapa abre "Mover para…"; nada é escrito até Confirmar', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'só celular');
    await abrirBancada(page, tema);
    const finalizado = etapas(page).getByRole('button', { name: 'Finalizado', exact: true });

    await finalizado.click();
    const f = page.getByRole('dialog', { name: 'Mover para Finalizado?' });
    await expect(f).toBeVisible();
    expect(await ultimaEscrita(page)).toBeUndefined();
    await f.getByRole('button', { name: 'Cancelar' }).click();
    await expect(f).toBeHidden();
    expect(await ultimaEscrita(page)).toBeUndefined();

    await finalizado.click();
    await expect(f).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(f).toBeHidden();
    expect(await ultimaEscrita(page)).toBeUndefined();
    await expect(etapas(page).locator('[aria-current="step"]')).toHaveAccessibleName('Em execução');

    await etapas(page).getByRole('button', { name: 'Aguardando peça', exact: true }).click();
    const o = page.getByRole('dialog', { name: 'Mover para Aguardando peça?' });
    await o.getByRole('button', { name: 'Confirmar' }).click();
    await expect(o).toBeHidden();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'AGUARDANDO_PECA' });
    await expect(page.getByRole('status').filter({ hasText: 'Etapa atualizada para Aguardando peça' })).toBeVisible();
  });
});

test.describe('bancada: etapa atual e confirmações pendentes', () => {
  test('tocar na etapa que já está ativa não abre confirmação nem grava', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema);
    const atual = etapas(page).locator('[aria-current="step"]');
    await expect(atual).toHaveAccessibleName('Em execução');
    await atual.click();
    await page.waitForTimeout(300);
    await expect(folhaEtapa(page)).toHaveCount(0);
    await expect(folha(page)).toHaveCount(0);
    expect(await ultimaEscrita(page)).toBeUndefined();
  });

  test('trocar de OS com "Mover para…" aberto (celular): a confirmação não reaparece na outra OS', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'no desktop a troca de etapa não pede confirmação');
    await abrirBancada(page, tema);
    const outra = ordens.find((o) => o.id !== OS_BANCADA_ID)!;
    await etapas(page).getByRole('button', { name: 'Finalizado', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Mover para Finalizado?' })).toBeVisible();
    await irParaOS(page, outra.id);
    await expect(folhaEtapa(page)).toHaveCount(0);
    expect(await ultimaEscrita(page)).toBeUndefined();
  });

  test('trocar de OS com "Confirmar pagamento" aberto: a confirmação não reaparece na outra OS', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema, 'FINALIZADO');
    const outra = ordens.find((o) => o.id !== OS_BANCADA_ID)!;
    await etapas(page).getByRole('button', { name: 'Pago / entregue', exact: true }).click();
    await expect(folha(page)).toBeVisible();
    await irParaOS(page, outra.id);
    await expect(folha(page)).toHaveCount(0);
    expect(await ultimaEscrita(page)).toBeUndefined();
  });
});

test('celular: chips de etapa numa linha só, com rolagem só dentro da faixa', async ({ page }, info) => {
  const { tema, largura } = contextoDoProjeto(info);
  test.skip(largura >= 1024, 'só celular');
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'ordens');

  const faixa = page.getByRole('group', { name: 'Filtrar por etapa' });
  const caixa = (await faixa.boundingBox())!;
  expect(caixa.height).toBeLessThanOrEqual(56);
  const chips = faixa.getByRole('button');
  await expect(chips.first()).toHaveAccessibleName(/Todas\s*12/);
  const ys = new Set<number>();
  for (const c of await chips.all()) {
    const b = (await c.boundingBox())!;
    ys.add(Math.round(b.y));
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  expect(ys.size).toBe(1);
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(sobra).toBeLessThanOrEqual(0);

  const main = (await page.locator('#conteudo-principal').boundingBox())!;
  const primeira = (await page.getByRole('list', { name: 'Ordens de serviço' }).getByRole('listitem').first().boundingBox())!;
  expect(primeira.y - main.y).toBeLessThanOrEqual(320);

  // o chip ativo fica visível dentro da faixa
  await chips.last().click();
  await expect(chips.last()).toHaveAttribute('aria-pressed', 'true');
  const ult = (await chips.last().boundingBox())!;
  expect(ult.x + ult.width).toBeLessThanOrEqual(largura + 1);
  expect(ult.x).toBeGreaterThanOrEqual(-1);
});

test.describe('paginação da lista', () => {
  const TOTAL = 120;
  async function comMuitas(page: Page) {
    await page.route('**/api/v1/os/?*', async (route) => {
      const q = new URL(route.request().url()).searchParams;
      if (q.get('status') || q.get('search')) return route.fallback();
      const skip = Number(q.get('skip') || 0);
      const limit = Number(q.get('limit') || 50);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ items: limit === 1 ? ordens.slice(0, 1) : ordens, total: TOTAL, skip, limit }),
      });
    });
  }

  test('total maior que a página: controles visíveis, Próxima pede skip=50, Anterior desabilitado na 1ª', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await comMuitas(page);
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');

    const nav = page.getByRole('navigation', { name: 'Paginação de ordens de serviço' });
    await expect(nav).toBeVisible();
    await expect(nav).toContainText(/Mostrando 1–12 de 120/);
    const anterior = nav.getByRole('button', { name: 'Página anterior' });
    const proxima = nav.getByRole('button', { name: 'Próxima página' });
    await expect(anterior).toBeDisabled();
    await expect(proxima).toBeEnabled();
    for (const b of [anterior, proxima]) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    const pedido = page.waitForRequest((r) => /\/os\/\?/.test(r.url()) && new URL(r.url()).searchParams.get('skip') === '50' && new URL(r.url()).searchParams.get('limit') === '50');
    await proxima.click();
    await pedido;
    await expect(nav).toContainText(/Mostrando 51–62 de 120/);
    await expect(anterior).toBeEnabled();
  });

  test('total que cabe numa página: sem controles de paginação', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'ordens');
    await expect(page.getByRole('list', { name: 'Ordens de serviço' }).getByRole('listitem')).toHaveCount(ordens.length);
    await expect(page.getByRole('navigation', { name: 'Paginação de ordens de serviço' })).toHaveCount(0);
  });
});

test.describe('bancada: pedir avaliação (fase 5)', () => {
  const botao = (page: Page) => page.getByRole('button', { name: 'Pedir avaliação' }).filter({ visible: true });

  test('OS em execução não oferece o pedido de avaliação', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirBancada(page, tema);
    await expect(page.getByRole('button', { name: 'Pedir avaliação' })).toHaveCount(0);
  });

  test('OS finalizada: pede o link ao servidor e o botão vira o WhatsApp com o link assinado', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancadaFinalizada');
    const pedidos: string[] = [];
    page.on('request', (r) => r.url().includes('/link/') && pedidos.push(r.method() + ' ' + new URL(r.url()).pathname));

    await botao(page).click();
    const enviar = page.getByRole('link', { name: 'Enviar avaliação' }).filter({ visible: true });
    await expect(enviar).toBeVisible();
    expect(pedidos).toEqual([`GET /api/v1/equipe/avaliacoes/${EMPRESA_ID}/link/${OS_FINALIZADA_ID}`]);
    const href = (await enviar.getAttribute('href'))!;
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    expect(decodeURIComponent(href)).toContain(`/?modo=avaliar&token=${TOKEN_AVALIACAO}`);
    expect(await page.getByRole('alert').count()).toBe(0);
  });

  test('erro do servidor aparece na tela e o botão continua disponível', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await page.route('**/api/v1/equipe/avaliacoes/*/link/*', (r) =>
      r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ detail: 'A avaliação só fica disponível depois que a OS é finalizada.' }) })
    );
    await abrirTela(page, 'bancadaFinalizada');
    await botao(page).click();
    await expect(page.getByRole('alert').filter({ visible: true })).toContainText('só fica disponível depois que a OS é finalizada');
    await expect(botao(page)).toBeEnabled();
  });
});

test.describe('bancada: peça avulsa, custo e margem padrão (fase 10)', () => {
  test('abre em Peça avulsa, exibe aviso vermelho sem custo e calcula venda pela margem padrão', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route(/\/api\/v1\/empresas\/[^/]+\/configuracoes$/, (r) => {
      if (r.request().method() === 'GET') {
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ margem_padrao_pct: 50 }),
        });
      }
      return r.continue();
    });
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancada');

    await expect(page.getByRole('tab', { name: 'Peça avulsa' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/Não informar o custo unitário de peça e serviço impossibilita o cálculo financeiro/i)).toBeVisible();
    await expect(page.getByText(/Margem padrão .* \(50%\)/)).toBeVisible();

    await page.locator('#input-item-custo').fill('100');
    await expect(page.locator('#input-item-venda')).toHaveValue('150.00');
    await expect(page.getByText(/Não informar o custo unitário/)).toHaveCount(0);
  });
});

test.describe('orçamento recusado e regras de transição', () => {
  const comStatus = async (page: Page, tema: 'claro' | 'escuro', status: string) => {
    await simularBackend(page, 'cheio');
    await page.route(`**/os/*/${OS_BANCADA_ID}/imprimir`, async (route) => {
      const base = dossie('cheio', OS_BANCADA_ID);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ...base, ordem: { ...base.ordem, status } }),
      });
    });
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'bancada');
  };
  const confirmar = (page: Page, titulo: RegExp) => page.getByRole('dialog', { name: titulo });

  test('em execução: só Aguardando peça e Finalizado ficam habilitados; Orçamento e Pago, não', async ({ page }, info) => {
    await abrirBancada(page, contextoDoProjeto(info).tema);
    const botao = (nome: string) => etapas(page).getByRole('button', { name: nome, exact: true });
    await expect(botao('Orçamento')).toBeDisabled();
    await expect(botao('Pago / entregue')).toBeDisabled();
    await expect(botao('Aguardando peça')).toBeEnabled();
    await expect(botao('Finalizado')).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Recusar orçamento' })).toHaveCount(0);
  });

  test('orçamento: Recusar pede confirmação e grava ORCAMENTO_RECUSADO', async ({ page }, info) => {
    await comStatus(page, contextoDoProjeto(info).tema, 'ORCAMENTO');
    await page.getByRole('button', { name: 'Recusar orçamento' }).click();
    const c = confirmar(page, /^Recusar este orçamento/);
    await expect(c).toContainText('O que veio do estoque volta para o estoque');
    await expect.poll(() => ultimaEscrita(page)).toBeFalsy();
    await c.getByRole('button', { name: 'Confirmar' }).click();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'ORCAMENTO_RECUSADO' });
  });

  test('orçamento recusado: sem passo a passo, itens travados e Reabrir grava ORCAMENTO', async ({ page }, info) => {
    await comStatus(page, contextoDoProjeto(info).tema, 'ORCAMENTO_RECUSADO');
    await expect(etapas(page)).toHaveCount(0);
    await expect(page.getByText('Orçamento recusado. Para incluir, editar ou remover')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Editar / })).toHaveCount(0);
    await page.getByRole('button', { name: 'Reabrir orçamento' }).click();
    await confirmar(page, /^Reabrir este orçamento/).getByRole('button', { name: 'Confirmar' }).click();
    await expect.poll(() => ultimaEscrita(page)).toBeTruthy();
    expect((await ultimaEscrita(page))!.corpo).toEqual({ status: 'ORCAMENTO' });
  });

  test('a lista tem o chip "Orçamento recusado"', async ({ page }, info) => {
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', contextoDoProjeto(info).tema);
    await abrirTela(page, 'ordens');
    await expect(page.getByRole('group', { name: 'Filtrar por etapa' }).getByRole('button', { name: /^Orçamento recusado/ })).toBeVisible();
  });
});
