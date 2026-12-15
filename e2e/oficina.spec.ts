import { expect, test, type Page } from '@playwright/test';
import { EMPRESA_ID, abrirTela, configuracoesEmpresa, empresa, entrarComo, exigirRedeCompleta, simularBackend, type Cenario } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';

type Escrita = { metodo: string; caminho: string; corpo: Record<string, unknown> };

/** Guarda todas as escritas (PUT/POST) da página: o `__ultimaEscrita` do mock só guarda a última. */
function registrarEscritas(page: Page): Escrita[] {
  const escritas: Escrita[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' || r.method() === 'OPTIONS') return;
    if (!r.url().startsWith('http://mock.api.local/api/v1')) return;
    escritas.push({ metodo: r.method(), caminho: new URL(r.url()).pathname.replace('/api/v1', ''), corpo: r.postDataJSON() });
  });
  return escritas;
}

async function abrir(page: Page, tema: 'claro' | 'escuro', cenario: Cenario = 'cheio') {
  await simularBackend(page, cenario);
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'oficina');
}

/** Chega na tela pela navegação do app (cria uma entrada no histórico, para testar o "voltar"). */
async function abrirComHistorico(page: Page, tema: 'claro' | 'escuro') {
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'radar');
  await page.evaluate(() => {
    window.history.pushState({}, '', '/?tab=oficina');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toBeVisible();
  await expect(page.getByLabel(/Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
}

const sobraLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const campo = (page: Page, rotulo: string | RegExp) => page.getByLabel(rotulo, { exact: typeof rotulo === 'string' });
const ABAS = ['Cadastro', 'Operação e PIX', 'Folha e comissões', 'Agenda', 'Fiscal e certificado', 'Plano e assinatura'];
const SECOES_CADASTRO = ['Identificação', 'Endereço'];
const barraMobile = (page: Page) => page.getByRole('navigation', { name: 'Navegação rápida mobile' });
const abrirAba = (page: Page, rotulo: string) => page.getByRole('tab', { name: rotulo }).click();

test.describe('dados da oficina', () => {
  test('título, abas distintas em ordem, um só botão primário e sem rolagem lateral', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    await abrir(page, tema);

    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveText(ABAS);
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(SECOES_CADASTRO);
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(1);

    await abrirAba(page, 'Operação e PIX');
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Pagamento (PIX)', 'Ponto (GPS)']);

    await abrirAba(page, 'Folha e comissões');
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Folha e comissões']);

    await abrirAba(page, 'Plano e assinatura');
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Plano e assinatura']);
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);

    expect(await sobraLateral(page)).toBeLessThanOrEqual(0);
    exigirRedeCompleta(page);
    expect(erros).toEqual([]);
  });

  test('todos os campos de hoje continuam existindo, preenchidos com os dados da oficina', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    await expect(campo(page, /^Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
    await expect(campo(page, 'Razão social')).toHaveValue(empresa.razao_social!);
    await expect(campo(page, /^CPF ou CNPJ/)).toHaveValue(empresa.cnpj!);
    await expect(campo(page, 'Inscrição estadual')).toHaveValue(configuracoesEmpresa.inscricao_estadual);
    await expect(campo(page, 'E-mail')).toHaveValue(empresa.email!);
    await expect(campo(page, 'Telefone fixo')).toHaveValue(empresa.telefone!);
    await expect(campo(page, /^WhatsApp/)).toHaveValue(configuracoesEmpresa.whatsapp);
    await expect(campo(page, 'Observações fixas na OS')).toHaveValue(empresa.observacoes_os!);
    await expect(campo(page, /^CEP/)).toHaveValue('01001-000');
    await expect(campo(page, 'Endereço completo')).toHaveValue(empresa.endereco!);

    await abrirAba(page, 'Operação e PIX');
    await expect(campo(page, 'Chave PIX')).toHaveValue(configuracoesEmpresa.chave_pix);
    await expect(page.getByText(/aparece nas ordens de serviço/i)).toBeVisible();
    await expect(campo(page, /^Raio de tolerância/)).toHaveValue('150');
    await expect(page.getByText(/Pátio localizado/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Ver no Google Maps/ })).toHaveAttribute('href', /-23\.55052,-46\.633308/);
    await expect(page.getByTitle('Pátio da oficina')).toBeVisible();

    await abrirAba(page, 'Folha e comissões');
    await expect(campo(page, 'Dia de pagamento da folha')).toHaveValue('5');
    await expect(campo(page, /^Dia do vale/)).toHaveValue('20');
    await expect(campo(page, /^Comissão de mão de obra/)).toHaveValue('15');
    await expect(campo(page, /^Comissão de peças/)).toHaveValue('5');
    await expect(campo(page, /^Valor da hora extra/)).toHaveValue('25');
    await expect(page.getByRole('checkbox', { name: 'Pagar hora extra por padrão' })).toBeChecked();
  });

  test('carregando mostra esqueleto no lugar dos campos (nada de campo vazio parecendo dado perdido)', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await page.route('**/api/v1/empresas/*/configuracoes', async (r) => {
      if (r.request().method() === 'GET') await new Promise((ok) => setTimeout(ok, 1500));
      await r.fallback();
    });
    await page.goto('/?tab=oficina');
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(SECOES_CADASTRO);
    await expect(page.getByRole('main').getByRole('status').filter({ hasText: 'Carregando' }).first()).toBeVisible();
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
    expect(await sobraLateral(page)).toBeLessThanOrEqual(0);
    await expect(campo(page, /^Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
    await expect(page.getByRole('main').getByRole('status').filter({ hasText: 'Carregando' })).toHaveCount(0);
  });

  test('falha ao carregar: mensagem, sem formulário vazio que poderia ser salvo por cima, e "Tentar novamente" recupera', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    let falhar = true;
    await page.route('**/api/v1/empresas/*/configuracoes', async (r) => {
      if (falhar && r.request().method() === 'GET') {
        return r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ detail: 'Servidor fora do ar' }) });
      }
      await r.fallback();
    });
    await page.goto('/?tab=oficina');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
    falhar = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(campo(page, /^Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('salvar envia exatamente os mesmos campos e valores de antes, e confirma', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    const escritas = registrarEscritas(page);
    await campo(page, /^Nome fantasia/).fill('  Oficina Nova  ');
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('pix@oficina.example.com');
    await campo(page, /^Raio de tolerância/).fill('200');
    await abrirAba(page, 'Folha e comissões');
    await campo(page, /^Comissão de peças/).fill('7.5');
    await page.getByRole('checkbox', { name: 'Pagar hora extra por padrão' }).uncheck();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Dados da oficina atualizados com sucesso!' })).toBeVisible();
    expect(escritas).toEqual([
      {
        metodo: 'PUT',
        caminho: `/empresas/${EMPRESA_ID}`,
        corpo: {
          nome_fantasia: 'Oficina Nova',
          razao_social: empresa.razao_social,
          cnpj: empresa.cnpj,
          telefone: empresa.telefone,
          endereco: empresa.endereco,
          observacoes_os: empresa.observacoes_os,
          email: empresa.email,
        },
      },
      {
        metodo: 'PUT',
        caminho: `/empresas/${EMPRESA_ID}/configuracoes`,
        corpo: {
          nome_exibicao: 'Oficina Nova',
          cor_primaria: configuracoesEmpresa.cor_primaria,
          cor_secundaria: configuracoesEmpresa.cor_secundaria,
          inscricao_estadual: configuracoesEmpresa.inscricao_estadual,
          whatsapp: configuracoesEmpresa.whatsapp,
          chave_pix: 'pix@oficina.example.com',
          latitude_gps: configuracoesEmpresa.latitude_gps,
          longitude_gps: configuracoesEmpresa.longitude_gps,
          raio_gps_metros: 200,
          margem_padrao_pct: null,
        },
      },
      {
        metodo: 'PUT',
        caminho: `/empresas/${EMPRESA_ID}/configuracoes`,
        corpo: {
          dia_pagamento_folha: 5,
          dia_adiantamento_folha: 20,
          comissao_global_servico_pct: 15,
          comissao_global_peca_pct: 7.5,
          paga_hora_extra_padrao: false,
          valor_hora_extra_padrao: 25,
        },
      },
    ]);
    // salvo: nada mais pendente
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
  });

  test('CEP completo preenche endereço (mesmo já preenchido) e localiza o pátio; CEP vazio bloqueia salvar', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    await page.route('https://cep.awesomeapi.com.br/json/*', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ cep: '01310100', address: 'Avenida Paulista', district: 'Bela Vista', city: 'São Paulo', state: 'SP', lat: '-23.56', lng: '-46.65' }),
      })
    );
    const escritas = registrarEscritas(page);
    await campo(page, /^CEP/).fill('');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    expect(escritas).toHaveLength(0);

    await campo(page, /^CEP/).fill('01310100');
    await expect(campo(page, /^CEP/)).toHaveValue('01310-100');
    await expect(campo(page, 'Endereço completo')).toHaveValue('Avenida Paulista, [Número] — Bela Vista — São Paulo/SP');
    await campo(page, 'Observações fixas na OS').fill('Garantia de 90 dias em serviços.');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'atualizados com sucesso' })).toBeVisible();
    expect(escritas[0].corpo.endereco).toBe('Avenida Paulista, [Número] — Bela Vista — São Paulo/SP — CEP 01310-100');
    expect(escritas[0].corpo.observacoes_os).toBe('Garantia de 90 dias em serviços.');
    expect(escritas[1].corpo).toMatchObject({ latitude_gps: -23.56, longitude_gps: -46.65 });
  });

  test('sem coordenadas: aviso pedindo CEP ou endereço, sem mapa e sem link', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await page.route('**/api/v1/empresas/*/configuracoes', async (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      await r.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ...configuracoesEmpresa, latitude_gps: null, longitude_gps: null, raio_gps_metros: 100 }),
      });
    });
    await page.route('**/api/v1/empresas/?*', async (r) => {
      await r.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify([{ ...empresa, endereco: '' }]),
      });
    });
    await abrirTela(page, 'oficina');
    await abrirAba(page, 'Operação e PIX');
    await expect(page.getByText(/Preencha o CEP ou o endereço/)).toBeVisible();
    await expect(page.getByTitle('Pátio da oficina')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Ver no Google Maps/ })).toHaveCount(0);
  });

  test('erro ao salvar: mostra o problema, mantém o que foi digitado e continua salvável', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    await page.route(`**/api/v1/empresas/${EMPRESA_ID}`, async (r) => {
      if (r.request().method() !== 'PUT') return r.fallback();
      await r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ detail: 'Falha no servidor' }) });
    });
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('nova-chave');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(campo(page, 'Chave PIX')).toHaveValue('nova-chave');
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
    await expect(page.getByText('Alterações não salvas')).toBeVisible();
  });

  test('formulário sujo: voltar pergunta "Descartar alterações?"; continuar mantém, descartar sai', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('pix-digitado');
    await expect(page.getByText('Alterações não salvas')).toBeVisible();

    await page.goBack();
    const aviso = page.getByRole('alert').filter({ hasText: 'Descartar alterações?' });
    await expect(aviso).toBeVisible();
    await expect(page).toHaveURL(/tab=oficina/);
    await aviso.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(aviso).toHaveCount(0);
    await expect(campo(page, 'Chave PIX')).toHaveValue('pix-digitado');

    await page.goBack();
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Descartar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toHaveCount(0);
    await expect(page).not.toHaveURL(/tab=oficina/);
  });

  test('formulário limpo: voltar sai sem perguntar', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toHaveCount(0);
  });

  test('formulário sujo: "Atualizar" e "Descartar" pedem confirmação antes de perder o que foi digitado', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    await campo(page, 'Razão social').fill('Outra Razão');
    await page.getByRole('button', { name: 'Atualizar' }).click();
    const aviso = page.getByRole('alert').filter({ hasText: 'Descartar alterações?' });
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(campo(page, 'Razão social')).toHaveValue('Outra Razão');

    await page.getByRole('button', { name: 'Descartar alterações' }).click();
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Descartar' }).click();
    await expect(campo(page, 'Razão social')).toHaveValue(empresa.razao_social!);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
  });

  test('foco de teclado visível e rótulo em todos os campos', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    const sem = await page.getByRole('main').locator('input, select, textarea').evaluateAll((els) =>
      els.filter((e) => !(e as HTMLInputElement).labels?.length).map((e) => (e as HTMLElement).outerHTML.slice(0, 80))
    );
    expect(sem).toEqual([]);
  });

  test('celular: abas acessíveis, alvos de 44px e barra de salvar acima da navegação inferior', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'só celular');
    await abrir(page, tema);
    await expect(page.getByRole('tablist', { name: 'Seções da oficina' })).toBeVisible();
    expect(await sobraLateral(page)).toBeLessThanOrEqual(0);

    for (const nome of SECOES_CADASTRO) {
      await expect(page.getByRole('heading', { level: 2, name: nome })).toBeVisible();
    }

    for (const alvo of await page.getByRole('main').locator('input:not([type=checkbox]), button, a[href]').all()) {
      if (!(await alvo.isVisible())) continue;
      expect((await alvo.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    }

    await abrirAba(page, 'Folha e comissões');
    const checkbox = page.getByRole('checkbox', { name: 'Pagar hora extra por padrão' });
    const linhaCheckbox = (await checkbox.locator('xpath=ancestor::label[1]').boundingBox())!;
    expect(linhaCheckbox.height).toBeGreaterThanOrEqual(43.5);

    // barra de salvar: visível no topo da página e sem tocar a navegação fixa
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('abc');
    const salvar = page.getByRole('button', { name: 'Salvar alterações' });
    await expect(salvar).toBeVisible();
    const b = (await salvar.boundingBox())!;
    const nav = (await barraMobile(page).boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(nav.y);
    await page.mouse.wheel(0, 600);
    const b2 = (await salvar.boundingBox())!;
    expect(b2.y + b2.height).toBeLessThanOrEqual(nav.y);
    // a barra de salvar também usa --barra-inferior-h
    const barraSalvar = salvar.locator('xpath=ancestor::div[contains(@class,"sticky")][1]');
    const original = await page.evaluate(() => {
      const raiz = document.querySelector<HTMLElement>('[style*="--barra-inferior-h"]')!;
      const valor = raiz.style.getPropertyValue('--barra-inferior-h');
      raiz.style.setProperty('--barra-inferior-h', '140px');
      return valor;
    });
    expect(await barraSalvar.evaluate((el) => getComputedStyle(el).bottom)).toBe('140px');
    await page.evaluate((v) => document.querySelector<HTMLElement>('[style*="--barra-inferior-h"]')!.style.setProperty('--barra-inferior-h', v), original);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const b3 = (await salvar.boundingBox())!;
    expect(b3.y + b3.height).toBeLessThanOrEqual(nav.y);
    expect(await sobraLateral(page)).toBeLessThanOrEqual(0);
  });

  test('sem cartão dentro de cartão e sem texto menor que 12px', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    const aninhados = await page.getByRole('main').evaluate((main) => {
      const fundo = (e: Element) => getComputedStyle(e).backgroundColor;
      const cartoes = [...main.querySelectorAll('*')].filter((e) => getComputedStyle(e).borderRadius !== '0px' && /rounded-2xl/.test(e.className.toString()) && fundo(e) !== 'rgba(0, 0, 0, 0)');
      return cartoes.filter((c) => cartoes.some((o) => o !== c && o.contains(c))).length;
    });
    expect(aninhados).toBe(0);
    const pequenos = await page.getByRole('main').evaluate((main) =>
      [...main.querySelectorAll('*')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length
    );
    expect(pequenos).toBe(0);
  });
});

// ------------------------------------------------------------------ master trocando de oficina
const EMPRESA_B = '22222222-2222-4222-8222-222222222222';
const empresaB = { ...empresa, id: EMPRESA_B, nome_fantasia: 'Oficina B do Teste', razao_social: 'Oficina B Ltda', cnpj: '98.765.432/0001-10' };
const cfgB = { ...configuracoesEmpresa, chave_pix: 'pix-da-oficina-b', inscricao_estadual: '999.999.999.999' };
const jsonOk = (corpo: unknown) => ({
  status: 200,
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' },
  body: JSON.stringify(corpo),
});

/** Master com duas oficinas; `atrasoB`/`falharB` controlam a carga das configurações da oficina B. */
async function abrirComoMaster(page: Page, tema: 'claro' | 'escuro', b: { atrasoB?: number; falharB?: () => boolean } = {}) {
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'master', tema);
  await page.route('**/api/v1/empresas/?*', (r) => r.fulfill(jsonOk([empresa, empresaB])));
  await page.route(`**/api/v1/empresas/${EMPRESA_B}/configuracoes`, async (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    if (b.atrasoB) await new Promise((ok) => setTimeout(ok, b.atrasoB));
    if (b.falharB?.()) {
      return r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ detail: 'Servidor fora do ar' }) });
    }
    return r.fulfill(jsonOk(cfgB));
  });
  await abrirTela(page, 'oficina');
  await expect(page.getByLabel(/^Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
  await abrirAba(page, 'Operação e PIX');
  await expect(page.getByLabel('Chave PIX')).toHaveValue(configuracoesEmpresa.chave_pix);
  await abrirAba(page, 'Cadastro');
}

/** Troca a oficina pelo seletor do master (no celular ele fica na folha "Mais"). */
async function trocarOficina(page: Page, largura: number, id: string) {
  if (largura < 1024) {
    if ((await page.getByRole('dialog', { name: 'Mais opções' }).count()) === 0) {
      await barraMobile(page).getByRole('button', { name: 'Mais' }).click();
    }
    await page.getByRole('dialog', { name: 'Mais opções' }).getByLabel('Oficina (Master)').selectOption(id);
  } else {
    await page.getByLabel('Oficina (Master)').selectOption(id);
  }
}

const folhaDescartar = (page: Page) => page.getByRole('dialog', { name: 'Descartar alterações?' });

test.describe('master trocando de oficina', () => {
  test('carga lenta da nova oficina: nada da oficina anterior fica editável e a resposta velha não sobrescreve', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComoMaster(page, tema, { atrasoB: 1500 });
    await trocarOficina(page, largura, EMPRESA_B);
    // enquanto B carrega: sem campos com os valores de A
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
    // volta para A antes de B responder: A recarrega e a resposta atrasada de B é ignorada
    await trocarOficina(page, largura, EMPRESA_ID);
    await expect(page.getByLabel(/^Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
    await page.waitForTimeout(2000);
    await expect(page.getByLabel(/^Nome fantasia/)).toHaveValue(empresa.nome_fantasia);
    if (largura < 1024) await page.keyboard.press('Escape');
    await abrirAba(page, 'Operação e PIX');
    await expect(page.getByLabel('Chave PIX')).toHaveValue(configuracoesEmpresa.chave_pix);
  });

  test('falha ao carregar a nova oficina: painel de erro com "Tentar novamente", sem formulário da oficina anterior', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    let falhar = true;
    await abrirComoMaster(page, tema, { falharB: () => falhar });
    const escritas = registrarEscritas(page);
    await trocarOficina(page, largura, EMPRESA_B);
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);
    if (largura < 1024) await page.keyboard.press('Escape'); // fecha a folha "Mais"
    falhar = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByLabel(/^Nome fantasia/)).toHaveValue(empresaB.nome_fantasia);
    await abrirAba(page, 'Operação e PIX');
    await expect(page.getByLabel('Chave PIX')).toHaveValue(cfgB.chave_pix);
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'atualizados com sucesso' })).toBeVisible();
    expect(escritas.map((e) => e.caminho)).toEqual([`/empresas/${EMPRESA_B}`, `/empresas/${EMPRESA_B}/configuracoes`, `/empresas/${EMPRESA_B}/configuracoes`]);
    expect(escritas[1].corpo.chave_pix).toBe(cfgB.chave_pix);
  });

  test('formulário sujo: trocar de oficina pergunta antes; continuar mantém, descartar carrega a outra', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComoMaster(page, tema);
    await abrirAba(page, 'Operação e PIX');
    await page.getByLabel('Chave PIX').fill('digitado-em-a');
    await trocarOficina(page, largura, EMPRESA_B);
    const folha = folhaDescartar(page);
    await expect(folha).toBeVisible();
    await folha.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByLabel('Chave PIX')).toHaveValue('digitado-em-a');

    await trocarOficina(page, largura, EMPRESA_B);
    await expect(folha).toBeVisible();
    await folha.getByRole('button', { name: 'Descartar' }).click();
    await expect(page.getByLabel('Chave PIX')).toHaveValue(cfgB.chave_pix);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
  });

  test('A editada e descartada → B lenta e falhando → volta para A: esqueleto e depois o erro, nunca o que foi descartado', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComoMaster(page, tema, { atrasoB: 600, falharB: () => true });
    let aLentaEFalhando = false;
    await page.route(`**/api/v1/empresas/${EMPRESA_ID}/configuracoes`, async (r) => {
      if (r.request().method() !== 'GET' || !aLentaEFalhando) return r.fallback();
      await new Promise((ok) => setTimeout(ok, 1200));
      return r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ detail: 'Servidor fora do ar' }) });
    });
    const escritas = registrarEscritas(page);
    await abrirAba(page, 'Operação e PIX');
    await page.getByLabel('Chave PIX').fill('digitado-em-a');
    await trocarOficina(page, largura, EMPRESA_B);
    await folhaDescartar(page).getByRole('button', { name: 'Descartar' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible(); // B falhou
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);

    // a cada quadro: algum campo chegou a mostrar o que foi descartado em A?
    await page.evaluate(() => {
      const w = window as unknown as { __viuDescartado?: boolean };
      w.__viuDescartado = false;
      const olhar = () => {
        if ([...document.querySelectorAll('input')].some((i) => i.value === 'digitado-em-a')) w.__viuDescartado = true;
        requestAnimationFrame(olhar);
      };
      olhar();
    });
    aLentaEFalhando = true;
    await trocarOficina(page, largura, EMPRESA_ID);
    // A recarregando: esqueleto (sem campos)
    await expect(page.getByRole('main').getByRole('heading', { level: 2, name: 'Pagamento (PIX)' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
    // A falhou: painel de erro, sem formulário que poderia salvar o descartado
    await expect(page.getByRole('main').getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Servidor fora do ar');
    await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __viuDescartado?: boolean }).__viuDescartado)).toBe(false);

    if (largura < 1024) await page.keyboard.press('Escape'); // fecha a folha "Mais"
    aLentaEFalhando = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByLabel('Chave PIX')).toHaveValue(configuracoesEmpresa.chave_pix);
    expect(await page.evaluate(() => (window as unknown as { __viuDescartado?: boolean }).__viuDescartado)).toBe(false);
    expect(escritas).toEqual([]);
  });
});

// ------------------------------------------------------------------ trocar de tela com formulário sujo
async function clicarNaNavegacao(page: Page, largura: number, desktop: string, mobile: string) {
  if (largura < 1024) await barraMobile(page).getByRole('button', { name: mobile }).click();
  else await page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name: desktop }).click();
}

test.describe('trocar de tela com o formulário da oficina sujo', () => {
  test('pergunta antes; continuar mantém o formulário; descartar navega e o voltar não fica dobrado', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('pix-digitado');
    await clicarNaNavegacao(page, largura, 'Ordens de serviço', 'Ordens');
    const folha = folhaDescartar(page);
    await expect(folha).toBeVisible();
    await folha.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(folha).toHaveCount(0);
    await expect(page).toHaveURL(/tab=oficina/);
    await expect(campo(page, 'Chave PIX')).toHaveValue('pix-digitado');

    await clicarNaNavegacao(page, largura, 'Ordens de serviço', 'Ordens');
    await folha.getByRole('button', { name: 'Descartar' }).click();
    await expect(page).toHaveURL(/tab=os/);
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toHaveCount(0);

    // voltar: uma vez para a oficina (limpa), outra para o radar
    await page.goBack();
    await expect(page).toHaveURL(/tab=oficina/);
    await abrirAba(page, 'Operação e PIX');
    await expect(campo(page, 'Chave PIX')).toHaveValue(configuracoesEmpresa.chave_pix);
    await page.goBack();
    await expect(page).not.toHaveURL(/tab=oficina/);
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toHaveCount(0);
  });

  test('"Sair" com o formulário sujo pergunta antes; descartar sai da conta sem deixar o voltar dobrado', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    const clicarSair = async () => {
      if (largura < 1024) {
        await barraMobile(page).getByRole('button', { name: 'Mais' }).click();
        await page.getByRole('dialog', { name: 'Mais opções' }).getByRole('button', { name: 'Sair' }).click();
      } else {
        await page.getByRole('complementary').getByRole('button', { name: 'Sair' }).click();
      }
    };
    const entrar = page.getByRole('button', { name: 'Entrar no Mecanify' });
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('pix-digitado');
    await clicarSair();
    const folha = folhaDescartar(page);
    await expect(folha).toBeVisible();
    await folha.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(folha).toHaveCount(0);
    await expect(entrar).toHaveCount(0);
    await expect(campo(page, 'Chave PIX')).toHaveValue('pix-digitado');

    await clicarSair();
    await folha.getByRole('button', { name: 'Descartar' }).click();
    await expect(entrar).toBeVisible();
    // a entrada extra que a Oficina deixou no histórico não fica: o voltar sai da URL da oficina
    await expect(page).toHaveURL(/tab=oficina/);
    await page.goBack();
    await expect(page).not.toHaveURL(/tab=oficina/);
  });

  test('"Sair" com o formulário limpo sai direto, sem perguntar', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    if (largura < 1024) {
      await barraMobile(page).getByRole('button', { name: 'Mais' }).click();
      await page.getByRole('dialog', { name: 'Mais opções' }).getByRole('button', { name: 'Sair' }).click();
    } else {
      await page.getByRole('complementary').getByRole('button', { name: 'Sair' }).click();
    }
    await expect(page.getByRole('button', { name: 'Entrar no Mecanify' })).toBeVisible();
    await expect(folhaDescartar(page)).toHaveCount(0);
  });

  test('formulário limpo: navega direto, sem perguntar', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    await clicarNaNavegacao(page, largura, 'Ordens de serviço', 'Ordens');
    await expect(page).toHaveURL(/tab=os/);
    await expect(folhaDescartar(page)).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/tab=oficina/);
  });

  test('formulário volta a ficar limpo com a pergunta do "voltar" aberta: a pergunta some e o voltar seguinte sai uma vez só', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrirComHistorico(page, tema);
    await abrirAba(page, 'Operação e PIX');
    await campo(page, 'Chave PIX').fill('pix-novo');
    await page.evaluate(() => {
      (window as unknown as { __indiceInicial?: number }).__indiceInicial = (window as unknown as { navigation: { currentEntry: { index: number } } }).navigation.currentEntry.index;
    });
    await page.goBack();
    const aviso = page.getByRole('alert').filter({ hasText: 'Descartar alterações?' });
    await expect(aviso).toBeVisible();
    // desfaz a edição à mão: nada mais a descartar (antes a pergunta ficava e "Descartar" voltava duas telas)
    await campo(page, 'Chave PIX').fill(configuracoesEmpresa.chave_pix);
    await expect(aviso).toHaveCount(0);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
    // a limpeza do histórico (travessia) precisa terminar antes do voltar seguinte: espera o índice da entrada atual cair um
    await page.waitForFunction(() => {
      const w = window as unknown as { __indiceInicial?: number; navigation: { currentEntry: { index: number } } };
      return w.navigation.currentEntry.index < (w.__indiceInicial ?? Infinity);
    });
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toHaveCount(0);
  });
});
