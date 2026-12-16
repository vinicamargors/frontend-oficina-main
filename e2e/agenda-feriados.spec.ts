import { expect, test, type Page, type Route } from '@playwright/test';
import { AGORA_AGENDA, abrirTela, agendaConfig, calendarioAgenda, entrarComo, simularBackend } from './mocks';
import { contextoDoProjeto } from './contexto';
import type { FeriadoAgenda } from '../src/types';

// Relógio: quarta 16/12/2026. Feriado de teste na sexta 18 ("Feriado de teste").
async function abrir(page: Page, tema: 'claro' | 'escuro', opcoes: { cargo?: 'DONO' | 'MECANICO'; semCidade?: boolean; trabalharFeriados?: boolean } = {}) {
  await page.clock.setFixedTime(AGORA_AGENDA);
  await simularBackend(page, 'cheio');
  const feriado: FeriadoAgenda = { data: '2026-12-18', nome: 'Feriado de teste', aberto: false };
  const escritas: string[] = [];
  await page.route(/mock\.api\.local\/api\/v1\/agenda\//, async (route: Route) => {
    const req = route.request();
    const caminho = new URL(req.url()).pathname.replace('/api/v1/agenda/', '').replace(/^[^/]+/, '');
    const json = (corpo: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fallback();
    if (caminho === '/config') return json({ config: { ...agendaConfig, trabalhar_feriados: !!opcoes.trabalharFeriados }, tipos: [] });
    if (caminho.startsWith('/calendario')) return json({ ...calendarioAgenda('cheio'), feriados: [feriado], sem_cidade: !!opcoes.semCidade });
    if (caminho === '/novos') return json({ total: 0, eventos: [] });
    const trabalhar = caminho.match(/^\/feriados\/([^/]+)\/trabalhar$/);
    if (trabalhar) {
      escritas.push(`${req.method()} ${trabalhar[1]}`);
      feriado.aberto = req.method() === 'POST';
      return json({ data: trabalhar[1], nome: feriado.nome, aberto: feriado.aberto });
    }
    return route.fallback();
  });
  await entrarComo(page, opcoes.cargo ?? 'DONO', tema);
  await abrirTela(page, 'agenda');
  await expect(page.getByRole('heading', { level: 2, name: '14–18 de dezembro' })).toBeVisible();
  return escritas;
}

const dia_ = (page: Page) => page.getByTestId('dia-2026-12-18');

test.describe('agenda: feriados', () => {
  test('cabeçalho do dia mostra o feriado e o botão trabalhar neste feriado', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    const escritas = await abrir(page, tema);

    // semana: o cabeçalho de sexta leva a marca com o nome (celular: lista de dias)
    const sexta = largura >= 641 ? page.getByText(/^Sex 18/) : page.getByRole('button', { name: /Sex 18/ });
    await expect(sexta).toBeVisible();
    // o nome fica visível no cabeçalho do dia (celular: no cabeçalho da seção) e o dia sai fechado
    await expect(page.getByText('Feriado de teste').first()).toBeVisible();
    if (largura >= 641) await expect(dia_(page).getByText('Fechado: Feriado de teste')).toBeVisible();

    await page.getByRole('tab', { name: 'Dia' }).click();
    // vai até sexta 18 (hoje é quarta 16)
    const avancar = page.getByRole('button', { name: 'Próximo período' });
    await avancar.click();
    await avancar.click();
    const aviso = page.getByTestId('aviso-feriado');
    await expect(aviso).toContainText('Feriado: Feriado de teste');
    await expect(aviso).toContainText('A oficina está fechada neste dia');

    await aviso.getByRole('button', { name: 'Trabalhar neste feriado' }).click();
    await expect(aviso).toContainText('A oficina vai trabalhar neste dia');
    await aviso.getByRole('button', { name: 'Fechar de novo' }).click();
    await expect(aviso).toContainText('A oficina está fechada neste dia');
    expect(escritas).toEqual(['POST 2026-12-18', 'DELETE 2026-12-18']);
  });

  test('mecânico vê o feriado mas não o botão', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema, { cargo: 'MECANICO' });
    await page.getByRole('tab', { name: 'Dia' }).click();
    const avancar = page.getByRole('button', { name: 'Próximo período' });
    await avancar.click();
    await avancar.click();
    await expect(page.getByTestId('aviso-feriado')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trabalhar neste feriado' })).toHaveCount(0);
  });

  test('oficina configurada para trabalhar em feriados não mostra o botão', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema, { trabalharFeriados: true });
    await page.getByRole('tab', { name: 'Dia' }).click();
    const avancar = page.getByRole('button', { name: 'Próximo período' });
    await avancar.click();
    await avancar.click();
    await expect(page.getByTestId('aviso-feriado')).toContainText('configurada para trabalhar em feriados');
    await expect(page.getByRole('button', { name: 'Trabalhar neste feriado' })).toHaveCount(0);
  });

  test('aviso para completar o endereço quando falta cidade', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema, { semCidade: true });
    await expect(page.getByTestId('aviso-sem-cidade')).toContainText('cidade da oficina');
    await expect(page.getByTestId('aviso-sem-cidade').getByRole('button', { name: 'Abrir Dados da oficina' })).toBeVisible();
  });

  test('sem esse aviso quando a cidade está cadastrada', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema);
    await expect(page.getByTestId('aviso-sem-cidade')).toHaveCount(0);
  });
});
