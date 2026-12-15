import { expect, test, type Page } from '@playwright/test';
import { AGORA_AGENDA, abrirTela, entrarComo, exigirRedeCompleta, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';

// Relógio congelado em quarta 16/12/2026 12:00 (Brasília): a semana mostrada é 14 a 18/12 (sábado só com +Sáb).
async function abrir(page: Page, tema: 'claro' | 'escuro') {
  await page.clock.setFixedTime(AGORA_AGENDA);
  await simularBackend(page, 'cheio');
  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'agenda');
  await expect(page.getByRole('heading', { level: 2, name: '14–18 de dezembro' })).toBeVisible();
}

const titulo = (page: Page, nome: string) => page.getByRole('heading', { level: 2, name: nome });
const visao = (page: Page, nome: 'Dia' | 'Semana' | 'Mês') => page.getByRole('tab', { name: nome });
const dia = (page: Page, iso: string) => page.getByTestId(`dia-${iso}`);
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('agenda: visões', () => {
  test('semana mostra chegada, reserva de vários dias e ocupação 3/4', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    await abrir(page, tema);

    // cabeçalhos "Seg 14 · 1/4": a reserva ocupa vaga seg, ter e qua; quinta tem três carros juntos
    await expect(page.getByText('Qui 17 · 3/4')).toBeVisible();
    await expect(page.getByText('Seg 14 · 1/4')).toBeVisible();
    await expect(page.getByText('Ter 15 · 1/4')).toBeVisible();
    await expect(page.getByText('Qua 16 · 2/4')).toBeVisible();

    // chegada com cliente, carro, problema e placa
    const chegada = dia(page, '2026-12-17').getByRole('button', { name: /Ana Teste/ });
    await expect(chegada).toBeVisible();
    await expect(chegada).toContainText('VW Gol 1.0');
    await expect(chegada).toContainText('BRA2E19');
    await expect(chegada).toContainText('Barulho na suspensão');

    // a reserva aparece uma vez em cada dia que cobre, e só nesses
    const reservas = page.getByRole('button', { name: /^Reserva/ });
    await expect(reservas).toHaveCount(3);
    for (const d of ['2026-12-14', '2026-12-15', '2026-12-16']) await expect(dia(page, d).getByRole('button', { name: /^Reserva/ })).toHaveCount(1);
    await expect(dia(page, '2026-12-17').getByRole('button', { name: /^Reserva/ })).toHaveCount(0);

    // a reserva traz o número da OS; nos dias do meio ela avisa que continua antes e depois
    await expect(reservas.first()).toContainText('OS #1042');
    const reservaDo = (d: string) => dia(page, d).getByRole('button', { name: /^Reserva/ });
    await expect(reservaDo('2026-12-14')).not.toHaveAttribute('data-continua-antes');
    await expect(reservaDo('2026-12-14')).toHaveAttribute('data-continua-depois');
    await expect(reservaDo('2026-12-15')).toHaveAttribute('data-continua-antes');
    await expect(reservaDo('2026-12-15')).toHaveAttribute('data-continua-depois');
    await expect(reservaDo('2026-12-16')).toHaveAttribute('data-continua-antes');
    await expect(reservaDo('2026-12-16')).not.toHaveAttribute('data-continua-depois');
    // só hoje (quarta) leva aria-current="date"
    await expect(page.locator('[aria-current="date"]')).toHaveCount(1);
    await expect(page.locator('[aria-current="date"]')).toHaveText('Qua 16');

    // no desktop a barra é contínua: em cada dia coberto ela ocupa a altura toda da coluna
    if (largura > 640) {
      for (const d of ['2026-12-14', '2026-12-15', '2026-12-16']) {
        const coluna = (await dia(page, d).boundingBox())!;
        const barra = (await dia(page, d).getByRole('button', { name: /^Reserva/ }).boundingBox())!;
        expect(Math.abs(barra.height - coluna.height)).toBeLessThanOrEqual(3);
        // sozinha no dia vira cartão largo e legível; só é trilho estreito quando divide o horário com outro carro (quarta, Diego)
        if (d === '2026-12-16') expect(barra.width, 'divide o dia com outro carro: trilho').toBeLessThanOrEqual(16);
        else expect(barra.width, 'sozinha: cartão largo').toBeGreaterThan(coluna.width * 0.8);
      }
      // o trilho não divide a coluna: o carro de quarta às 14h segue com quase a largura toda
      const col = (await dia(page, '2026-12-16').boundingBox())!;
      const carro = (await dia(page, '2026-12-16').getByRole('button', { name: /Diego Teste/ }).boundingBox())!;
      expect(carro.width).toBeGreaterThan(col.width * 0.8);
    }

    // bloqueio e não comparecimento
    await expect(dia(page, '2026-12-18').getByRole('button', { name: /Manutenção do elevador 2/ })).toBeVisible();
    await expect(dia(page, '2026-12-18').getByRole('button', { name: /Elisa Teste/ })).toHaveClass(/line-through|riscad/);
    expect(await semRolagemLateral(page)).toBeLessThanOrEqual(0);
    exigirRedeCompleta(page);
    expect(erros).toEqual([]);
  });

  test('trocar para Dia e Mês e voltar a Hoje', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);

    await visao(page, 'Dia').click();
    await expect(titulo(page, 'Quarta, 16 de dezembro')).toBeVisible();
    // lista das OS abertas no dia sem chegada vinculada
    const lista = page.getByRole('region', { name: 'Chegaram sem agendar' });
    await expect(lista).toContainText('1234');
    await expect(lista).toContainText('Marcos Teste');
    await expect(page.getByRole('button', { name: /Diego Teste/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Ana Teste/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Próximo período' }).click();
    await expect(titulo(page, 'Quinta, 17 de dezembro')).toBeVisible();
    await expect(page.getByRole('button', { name: /Ana Teste/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Chegaram sem agendar' })).toHaveCount(0);

    await visao(page, 'Mês').click();
    await expect(titulo(page, 'Dezembro de 2026')).toBeVisible();
    const celula = page.getByRole('button', { name: /^17 de dezembro/ });
    await expect(celula).toHaveAccessibleName(/3 eventos/);
    // clicar no dia abre o Dia daquela data
    await celula.click();
    await expect(visao(page, 'Dia')).toHaveAttribute('aria-selected', 'true');
    await expect(titulo(page, 'Quinta, 17 de dezembro')).toBeVisible();

    await page.getByRole('button', { name: 'Hoje', exact: true }).click();
    await expect(titulo(page, 'Quarta, 16 de dezembro')).toBeVisible();
    await visao(page, 'Semana').click();
    await expect(titulo(page, '14–18 de dezembro')).toBeVisible();
    await expect(page.getByText('Qui 17 · 3/4')).toBeVisible();
  });

  test('+Sáb mostra sábado', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);

    const sab = page.getByRole('button', { name: '+Sáb' });
    await expect(sab).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText(/^Sáb 19/)).toHaveCount(0);
    await sab.click();
    await expect(sab).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/^Sáb 19/)).toBeVisible();
    await expect(titulo(page, '14–19 de dezembro')).toBeVisible();
    // sábado lotado (4/4): contagem em `warning`
    await expect(page.getByText(/^\s*·\s*4\/4$/)).toHaveClass(/text-warning/);
    await expect(page.getByRole('button', { name: '+Dom' })).toHaveAttribute('aria-pressed', 'false');
    // os toggles só existem na Semana
    await visao(page, 'Dia').click();
    await expect(page.getByRole('button', { name: '+Sáb' })).toHaveCount(0);
  });

  test('sem rolagem lateral em 390px', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await abrir(page, tema);

    await page.getByRole('button', { name: '+Sáb' }).click();
    await page.getByRole('button', { name: '+Dom' }).click();
    for (const nome of ['Semana', 'Dia', 'Mês'] as const) {
      await visao(page, nome).click();
      await expect(visao(page, nome)).toHaveAttribute('aria-selected', 'true');
      await page.waitForLoadState('networkidle');
      expect(await semRolagemLateral(page), `visão ${nome}`).toBeLessThanOrEqual(0);
      // a grade rola na vertical dentro da página, nunca na horizontal; no celular a Semana é a lista de dias, cada seção também
      const sobras = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-grade-rolagem], [data-testid^="dia-"]')].map((e) => [e.getAttribute('data-testid') ?? 'grade', e.scrollWidth - e.clientWidth] as const)
      );
      if (nome !== 'Mês') expect(sobras.length, `elementos medidos em ${nome}`).toBeGreaterThan(0);
      for (const [quem, sobra] of sobras) expect(sobra, `${quem} em ${nome}`).toBeLessThanOrEqual(0);
    }
    if (largura <= 640) {
      await visao(page, 'Semana').click();
      await expect(page.locator('section[data-testid^="dia-"]')).toHaveCount(7);
    } else {
      // entre 641 e ~1100px as colunas não cabem: a grade rola dentro do próprio quadro, a página não
      await page.setViewportSize({ width: 800, height: 900 });
      await visao(page, 'Semana').click();
      await expect(page.getByTestId('dia-2026-12-14')).toBeVisible();
      expect(await semRolagemLateral(page)).toBeLessThanOrEqual(0);
    }
  });
});

// Navegador em Tóquio, onde já é quinta 17/12 00:00: a agenda continua no dia de Brasília (quarta 16).
test.describe('agenda: fuso do navegador', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });
  test('semana mostra os dias de Brasília com o navegador em Tóquio', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    await expect(page.locator('[aria-current="date"]')).toHaveText('Qua 16');
    await expect(page.getByText('Qui 17 · 3/4')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Reserva/ })).toHaveCount(3);
    await visao(page, 'Dia').click();
    await expect(titulo(page, 'Quarta, 16 de dezembro')).toBeVisible();
    await expect(page.getByRole('button', { name: /Diego Teste/ })).toBeVisible();
  });
});
