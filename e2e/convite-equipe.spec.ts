import { expect, test } from '@playwright/test';
import { API_URL } from './mocks';
import { contextoDoProjeto } from './contexto';

const CONVITE = { oficina: 'Oficina Modelo', cargo: 'MECANICO', nome: 'Carlos Silva', email: 'carlos@oficina.com.br', telefone: '11999998888', expira_em: '2030-01-01T00:00:00Z' };
const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };

test.describe('convite de equipe por link', () => {
  test('mostra cargo, oficina e telefone fixos, e nome e e-mail editáveis', async ({ page }, info) => {
    contextoDoProjeto(info);
    await page.route(`${API_URL}/usuarios/convites/tok-ok`, (r) => r.fulfill({ status: 200, headers: cors, body: JSON.stringify(CONVITE) }));
    await page.goto('/?modo=convite&token=tok-ok');
    await expect(page.getByRole('heading', { level: 1, name: 'Você foi convidado para a equipe' })).toBeVisible();
    await expect(page.getByLabel('Oficina')).toHaveValue('Oficina Modelo');
    await expect(page.getByLabel('Oficina')).not.toBeEditable();
    await expect(page.getByLabel('Cargo')).toHaveValue('Mecânico');
    await expect(page.getByLabel('Telefone')).toHaveValue('(11) 99999-8888');
    await expect(page.getByLabel('Telefone')).not.toBeEditable();
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Carlos Silva');
    await expect(page.getByLabel('Nome', { exact: true })).toBeEditable();
    await expect(page.getByLabel(/E-mail/)).toBeEditable();
    await page.screenshot({ path: `../scratch_prints/convite-${info.project.name}.png`, fullPage: true });
  });

  test('link vencido ou já usado mostra mensagem única', async ({ page }, info) => {
    contextoDoProjeto(info);
    await page.route(`${API_URL}/usuarios/convites/tok-ruim`, (r) => r.fulfill({ status: 404, headers: cors, body: JSON.stringify({ detail: 'Convite inválido, vencido ou já utilizado. Peça um novo link à gestão da oficina.' }) }));
    await page.goto('/?modo=convite&token=tok-ruim');
    await expect(page.getByRole('heading', { level: 1, name: 'Convite indisponível' })).toBeVisible();
    await expect(page.getByText(/vencido ou já utilizado/)).toBeVisible();
    await page.screenshot({ path: `../scratch_prints/convite-invalido-${info.project.name}.png` });
  });

  test('senhas diferentes não enviam o cadastro', async ({ page }, info) => {
    contextoDoProjeto(info);
    let enviou = false;
    await page.route(`${API_URL}/usuarios/convites/tok-ok`, (r) => r.fulfill({ status: 200, headers: cors, body: JSON.stringify(CONVITE) }));
    await page.route(`${API_URL}/usuarios/convites/tok-ok/aceitar`, (r) => { enviou = true; r.fulfill({ status: 200, headers: cors, body: '{}' }); });
    await page.goto('/?modo=convite&token=tok-ok');
    await page.getByPlaceholder('Mínimo de 6 caracteres').fill('segredo123');
    await page.getByLabel('Repita a senha').fill('outra123');
    await page.getByRole('button', { name: 'Entrar na equipe' }).click();
    await expect(page.getByText('As senhas não são iguais.')).toBeVisible();
    expect(enviou).toBe(false);
  });
});
