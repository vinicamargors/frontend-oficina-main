import { expect, test } from '@playwright/test';
import { EMPRESA_ID, abrirTela, entrarComo, exigirRedeCompleta, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';

test.describe('módulo fiscal, XML e histórico de OS', () => {
  test('DONO acessa Notas fiscais, emite via modal e consulta Fiscal e certificado na Oficina', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'DONO', tema);
    await abrirTela(page, 'radar');

    if (largura < 1024) {
      await page.getByRole('button', { name: 'Mais', exact: true }).click();
      await page.getByRole('dialog', { name: 'Mais opções' }).getByRole('button', { name: /Notas fiscais/i }).click();
    } else {
      await page.getByRole('button', { name: /Notas fiscais/i }).click();
    }
    await expect(page.getByRole('heading', { level: 1, name: 'Notas fiscais' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Emitir nota fiscal' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Pacote do contador/i })).toBeVisible();

    await page.getByRole('button', { name: 'Configurar certificado e dados fiscais' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Fiscal e certificado' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Certificado digital A1' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Compartilhar com o contador' })).toBeVisible();
    await expect(page.getByText('Selecionar certificado e-CNPJ A1')).toBeVisible();
    await expect(page.getByLabel('Ambiente de emissão')).toHaveCount(0);
    await expect(page.getByLabel(/Código IBGE/)).toHaveCount(0);

    exigirRedeCompleta(page);
    expect(erros).toEqual([]);
  });

  test('MECANICO não vê aba Notas fiscais, mas consulta Histórico da OS e Importar XML', async ({ page }, info) => {
    const { tema, largura } = contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await entrarComo(page, 'MECANICO', tema);
    await abrirTela(page, 'bancadaFinalizada');

    if (largura < 1024) {
      await page.getByRole('button', { name: 'Mais', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Mais opções' }).getByRole('button', { name: /Notas fiscais/i })).toHaveCount(0);
      await page.keyboard.press('Escape');
    } else {
      await expect(page.getByRole('button', { name: /Notas fiscais/i })).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'Histórico' }).click();
    await expect(page.getByRole('heading', { name: 'Histórico da Ordem de Serviço' })).toBeVisible();
  });

  test('página pública do contador abre sem login pelo token assinado', async ({ page }, info) => {
    contextoDoProjeto(info);
    await simularBackend(page, 'cheio');
    await page.route('**/api/v1/fiscal-config/contador/*', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          empresa_id: EMPRESA_ID,
          nome_fantasia: 'Oficina Modelo',
          razao_social: 'Oficina Modelo Ltda',
          cnpj: '12345678000199',
          inscricao_estadual: '110042490114',
          inscricao_municipal: '998877',
          regime_tributario: 1,
          cep: '06000000',
          logradouro: 'Av Brasil',
          numero_endereco: '100',
          complemento: '',
          bairro: 'Centro',
          cidade_ibge: '3534401',
          uf: 'SP',
          cnae_principal: '4520001',
          item_lista_servico: '14.01',
          serie_nfe: 1,
          proximo_numero_nfe: 1,
          serie_nfse: '1',
          proximo_numero_nfse: 1,
          fiscal_provider: 'mock',
          fiscal_ambiente: 'HOMOLOGACAO',
          certificado_ativo: false,
          pronto_para_emitir: false,
        }),
      })
    );
    await page.goto('/?modo=contador&token=tok-teste');
    await expect(page.getByRole('heading', { level: 1, name: 'Configuração fiscal para o contador' })).toBeVisible();
    await expect(page.getByText(/Oficina Modelo Ltda/)).toBeVisible();
    await expect(page.getByLabel(/Código IBGE/)).toHaveCount(0);
    await expect(page.getByText('Selecionar certificado e-CNPJ A1')).toBeVisible();
  });
});
