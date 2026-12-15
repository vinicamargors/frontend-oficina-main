import { expect, test } from '@playwright/test';
import { AGORA_AGENDA, abrirTela, entrarComo, exigirRedeCompleta, simularBackend } from './mocks';
import { contextoDoProjeto } from './contexto';

const ETAPAS = ['Orçamento', 'Aguardando peça', 'Em execução', 'Finalizado'];

test.describe('radar do pátio', () => {
  test('quadro com 4 colunas; cards com placa e dias em aberto; atrasado tem texto', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    // o padrão é 7 dias; 30 dias traz também o orçamento de 9 dias (atrasado)
    await page.addInitScript(() => localStorage.setItem('mecanify_radar_periodo', '30'));
    await abrirTela(page, 'radar');

    for (const etapa of ETAPAS) {
      await expect(page.getByRole('region', { name: etapa, exact: true })).toBeVisible();
    }
    const orcamento = page.getByRole('region', { name: 'Orçamento', exact: true });
    const cards = orcamento.getByRole('button').filter({ has: page.getByRole('img', { name: /^Placa / }) });
    expect(await cards.count()).toBeGreaterThanOrEqual(2);
    await expect(cards.first().getByRole('img', { name: /^Placa / })).toBeVisible();
    await expect(cards.first()).toContainText(/parada (há \d+ dias?|hoje)/);
    // o card do desktop diz também em que etapa a OS está parada; a linha do celular já está sob o título da etapa
    if (info.project.name.includes('1440')) await expect(cards.first()).toContainText(/em Orçamento/);

    // o orçamento de 9 dias está atrasado e o texto diz isso (não só a cor)
    await expect(orcamento.getByText('Atrasado')).toHaveCount(1);
    await expect(orcamento.getByRole('button', { name: /Atrasado/ })).toHaveCount(1);
    // o aguardando peça de 6 dias pede atenção
    const aguardando = page.getByRole('region', { name: 'Aguardando peça', exact: true });
    await expect(aguardando.getByText('Atenção')).toHaveCount(1);
    // ...e o outro foi aberto há 2 dias mas entrou na etapa há 2 horas: o card conta o tempo na etapa
    if (info.project.name.includes('1440')) await expect(aguardando).toContainText('parada hoje em Aguardando peça');
    exigirRedeCompleta(page);
  });

  test('falha ao carregar: frase amigável na tela, sem repetir a mensagem técnica do servidor', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route('**/api/v1/dashboards/*', (r) =>
      r.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ detail: 'psycopg2.OperationalError: connection refused' }),
      }),
    );
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');
    await expect(page.getByText('Não foi possível carregar o Radar. Tente novamente.')).toBeVisible();
    await expect(page.getByText(/psycopg2|connection refused/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  });

  test('coluna com contagem mas sem cards entre os 10 mais recentes não diz "Nenhum veículo"', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    // Finalizado tem 5 ordens no período, mas a leitura não devolveu nenhuma (ex.: limite de cards)
    await page.route(/\/os\/\?.*status=FINALIZADO/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ items: [], total: 5, skip: 0, limit: 20 }),
      });
    });
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    const finalizado = page.getByRole('region', { name: 'Finalizado', exact: true });
    await expect(finalizado.getByText('Nenhum veículo')).toHaveCount(0);
    await expect(finalizado.getByRole('button', { name: /5 veículos, ver todas/ })).toBeVisible();
    // as outras colunas continuam com cards e o aviso de "mais recentes" só aparece onde falta card
    await expect(page.getByRole('region', { name: 'Orçamento', exact: true }).getByText(/Mostrando as/)).toHaveCount(0);
  });

  test('topo com exatamente 3 números e sem rolagem horizontal da página', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    const resumo = page.getByRole('group', { name: 'Resumo do pátio' });
    await expect(resumo.getByRole('button')).toHaveCount(3);
    for (const caixa of await resumo.getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(caixa).toBeGreaterThanOrEqual(44);
    }
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    exigirRedeCompleta(page);
  });

  test('no celular as 4 etapas aparecem empilhadas, sem rolagem lateral nem troca de etapa', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura >= 1024, 'só celular');
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    await expect(page.getByTestId('quadro-patio')).toBeHidden();
    const lista = page.getByTestId('patio-lista');
    await expect(lista).toBeVisible();

    const caixas: Array<{ x: number; y: number; w: number }> = [];
    for (const etapa of ETAPAS) {
      const regiao = page.getByRole('region', { name: etapa, exact: true });
      await expect(regiao).toBeVisible();
      const c = await regiao.boundingBox();
      // y relativo à lista: a posição na janela muda a cada rolagem
      const y = await regiao.evaluate((el) => el.getBoundingClientRect().top - el.closest('[data-testid="patio-lista"]')!.getBoundingClientRect().top);
      caixas.push({ x: c!.x, y, w: c!.width });
      // primeira linha da etapa alcançável só por rolagem vertical
      const linha = regiao.getByRole('button').first();
      await linha.scrollIntoViewIfNeeded();
      await expect(linha).toBeInViewport();
      // linhas compactas
      const alt = (await linha.boundingBox())!.height;
      expect(alt).toBeLessThanOrEqual(80);
    }
    for (let i = 1; i < caixas.length; i++) expect(caixas[i].y).toBeGreaterThan(caixas[i - 1].y);
    for (const c of caixas) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(largura);
    }

    const { estouros, sobraPagina } = await lista.evaluate((el) => ({
      estouros: Array.from(el.querySelectorAll('*')).filter((e) => e.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length,
      sobraPagina: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(estouros).toBe(0);
    expect(sobraPagina).toBeLessThanOrEqual(0);
    exigirRedeCompleta(page);
  });

  test('no desktop as 4 colunas ficam lado a lado', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    test.skip(largura < 1024, 'só desktop');
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');
    await expect(page.getByTestId('patio-lista')).toBeHidden();
    const ys = new Set<number>();
    for (const etapa of ETAPAS) {
      ys.add(Math.round((await page.getByRole('region', { name: etapa, exact: true }).boundingBox())!.y));
    }
    expect(ys.size).toBe(1);
  });

  test('clicar no card abre a ordem de serviço', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');
    await page.getByRole('region', { name: 'Em execução', exact: true }).getByRole('button').filter({ has: page.getByRole('img', { name: /^Placa / }) }).first().click();
    await expect(page).toHaveURL(/tab=os/);
    await expect(page).toHaveURL(/osId=/);
    exigirRedeCompleta(page);
  });

  test('pátio vazio: texto curto e a ação principal', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'vazio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    await expect(page.getByText('Nenhuma ordem no período')).toBeVisible();
    const acao = page.getByRole('button', { name: 'Nova ordem de serviço' });
    await expect(acao).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Orçamento', exact: true })).toHaveCount(0);
    await acao.click();
    await expect(page).toHaveURL(/tab=os/);
    exigirRedeCompleta(page);
  });

  test('alternar para Por mecânico mostra Sem mecânico e folga', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    await expect(page.getByRole('button', { name: 'Por etapa' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Por mecânico' }).click();
    await expect(page.getByRole('button', { name: 'Por mecânico' })).toHaveAttribute('aria-pressed', 'true');

    const tiago = page.getByRole('region', { name: 'Tiago Ferreira', exact: true });
    await expect(tiago).toBeVisible();
    await expect(tiago.getByText('De folga hoje')).toBeVisible();
    await expect(tiago.getByTestId('contagem-mecanico')).toHaveText('3');

    // "Sem mecânico" vem por último e traz os carros sem responsável (cada card diz em que etapa está)
    const sem = page.getByRole('region', { name: 'Sem mecânico', exact: true });
    await expect(sem).toBeVisible();
    await expect(sem.getByTestId('contagem-mecanico')).toHaveText('4');
    await expect(sem.getByText('De folga hoje')).toHaveCount(0);
    const nomes = await page.getByRole('region').evaluateAll((els) =>
      els.map((e) => e.getAttribute('aria-label')).filter((n) => n === 'Tiago Ferreira' || n === 'Sem mecânico'));
    expect(nomes).toEqual(['Tiago Ferreira', 'Sem mecânico']);

    // voltar: as quatro etapas de novo
    await page.getByRole('button', { name: 'Por etapa' }).click();
    await expect(page.getByRole('region', { name: 'Em execução', exact: true })).toBeVisible();
    exigirRedeCompleta(page);
  });

  test('na visão por mecânico o card não arrasta, e o filtro vale também ali', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'no celular não há arrasto');
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');
    await expect(page.locator('[data-os-id][draggable="true"]').first()).toBeVisible();

    await page.getByRole('button', { name: 'Por mecânico' }).click();
    await expect(page.getByRole('region', { name: 'Sem mecânico', exact: true })).toBeVisible();
    await expect(page.locator('[data-os-id][draggable="true"]')).toHaveCount(0);

    await page.getByRole('searchbox', { name: /Filtrar veículos/ }).fill('zzzz-nada');
    await expect(page.getByRole('region', { name: 'Sem mecânico', exact: true })).toHaveCount(0);
  });

  test('faixa de lotação no topo', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    const faixa = page.getByTestId('faixa-lotacao');
    await expect(faixa).toBeVisible();
    await expect(faixa).toContainText('No pátio 7');
    await expect(faixa).toContainText('Agendados hoje 3 (1 chegou)');
    await expect(faixa).toContainText('Vagas 1/2');
    exigirRedeCompleta(page);
  });

  test('prévia da agenda: hoje ~70% e amanhã ~30%; no celular hoje em cima e amanhã recolhido; clique abre a Agenda no dia', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await page.clock.setFixedTime(AGORA_AGENDA); // quarta 16/12/2026
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    const previa = page.getByTestId('previa-agenda');
    const hoje = previa.getByRole('region', { name: 'Agenda: hoje' });
    const amanha = previa.getByRole('region', { name: 'Agenda: amanhã' });
    await expect(hoje).toContainText('Hoje');
    await expect(hoje).toContainText('Qua 16');
    await expect(hoje).toContainText('Diego'); // chegada de hoje 14:00
    await expect(hoje).toContainText('OS #1042'); // reserva que atravessa a semana
    await expect(hoje).toContainText('2 carros');
    if (largura >= 1024) {
      await expect(amanha).toContainText('Ana');
      await expect(amanha).toContainText('Bruno');
      const h = (await hoje.boundingBox())!;
      const a = (await amanha.boundingBox())!;
      expect(Math.abs(h.y - a.y)).toBeLessThan(2); // lado a lado
      expect(h.width / (h.width + a.width)).toBeGreaterThan(0.64);
      expect(h.width / (h.width + a.width)).toBeLessThan(0.76);
    } else {
      await expect(amanha).toBeHidden();
      await previa.getByRole('button', { name: /Amanhã/ }).click();
      await expect(amanha).toBeVisible();
      expect((await amanha.boundingBox())!.y).toBeGreaterThan((await hoje.boundingBox())!.y); // pilha
    }

    await hoje.getByRole('button', { name: /Diego/ }).click();
    await expect(page.getByRole('heading', { name: 'Agenda', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Dia' })).toHaveAttribute('aria-selected', 'true');
    exigirRedeCompleta(page);
  });
});
