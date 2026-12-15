import { expect, test, type Page, type Route } from '@playwright/test';
import { AGORA_AGENDA, abrirTela, agendaConfig, calendarioAgenda, entrarComo, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';
import type { EventoAgenda } from '../src/types';

// Mesmo relógio da agenda.spec: quarta 16/12/2026 12:00 em Brasília. A API da agenda fica com estado aqui, por cima dos mocks
// gerais (a rota registrada por último vence), para o calendário refletir o que a tela gravou.
const TIPOS = [{ id: 'tipo-1', empresa_id: agendaConfig.empresa_id, nome: 'Atendimento', duracao_min: 60, ativo: true, ordem: 0 }];
type Escrita = { metodo: string; caminho: string; corpo: Record<string, unknown> };

async function abrir(page: Page, tema: 'claro' | 'escuro', opcoes: { lotarSabado?: boolean } = {}) {
  await page.clock.setFixedTime(AGORA_AGENDA);
  await simularBackend(page, 'cheio');
  const base = calendarioAgenda('cheio');
  const eventos: EventoAgenda[] = [...base.eventos];
  const escritas: Escrita[] = [];
  let seq = 100;

  await page.route(/mock\.api\.local\/api\/v1\/agenda\//, async (route: Route) => {
    const req = route.request();
    const caminho = new URL(req.url()).pathname.replace('/api/v1/agenda/', '').replace(/^[^/]+/, '');
    const json = (corpo: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fallback();
    if (caminho === '/config') return json({ config: agendaConfig, tipos: TIPOS });
    if (caminho.startsWith('/calendario')) return json({ ...base, eventos });
    const corpo = (req.postDataJSON() ?? {}) as Record<string, unknown>;
    escritas.push({ metodo: req.method(), caminho, corpo });

    if (req.method() === 'POST' && caminho === '/eventos') {
      if (opcoes.lotarSabado && !corpo.forcar && String(corpo.inicio).startsWith('2026-12-19')) {
        return json({ detail: { avisos: ['LOTADO'], mensagem: 'Este horário já tem 4 carros. Agendar mesmo assim?' } }, 409);
      }
      const novo = { ...eventos[0], id: `novo-${++seq}`, status: 'CONFIRMADO', os_id: null, os_numero: null, mecanico_id: null, motivo: null, placa: null, telefone: null, ...corpo } as unknown as EventoAgenda;
      eventos.push(novo);
      return json(novo);
    }
    const chegou = caminho.match(/^\/eventos\/([^/]+)\/chegou$/);
    if (req.method() === 'POST' && chegou) {
      const ev = eventos.find((e) => e.id === chegou[1])!;
      Object.assign(ev, { status: 'CHEGOU', os_id: 'os-nova-1500', os_numero: 1500, telefone: corpo.telefone, placa: corpo.placa });
      if (corpo.ocupar_vaga !== 'NAO') {
        eventos.push({ ...ev, id: `res-${++seq}`, tipo: 'RESERVA', status: 'CONFIRMADO', inicio: '2026-12-16T12:00:00-03:00', fim: '2026-12-16T18:00:00-03:00' });
      }
      return json({ os_id: 'os-nova-1500', numero: 1500, reaproveitada: false, aviso: null });
    }
    const alvo = caminho.match(/^\/eventos\/([^/]+)$/);
    if (req.method() === 'PUT' && alvo) {
      const ev = eventos.find((e) => e.id === alvo[1])!;
      if (corpo.liberar_agora) ev.fim = '2026-12-16T12:00:00-03:00';
      else Object.assign(ev, corpo);
      return json(ev);
    }
    return json({ detail: `sem fixture da agenda: ${req.method()} ${caminho}` }, 599);
  });

  await entrarComo(page, 'DONO', tema);
  await abrirTela(page, 'agenda');
  await expect(page.getByRole('heading', { level: 2, name: '14–18 de dezembro' })).toBeVisible();
  return { escritas, eventos };
}

const dia = (page: Page, iso: string) => page.getByTestId(`dia-${iso}`);
const folha = (page: Page, nome: string) => page.getByRole('dialog', { name: nome });

test.describe('agenda: agendar, chegou e bloqueio', () => {
  test('agendar com 4 campos cria a chegada', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    const { escritas } = await abrir(page, tema);

    await page.getByRole('button', { name: '+ Agendar' }).click();
    const f = folha(page, 'Agendar');
    await expect(f).toBeVisible();
    await expect(f.getByLabel('Dia')).toHaveValue('2026-12-16');
    // obrigatórios: nome, carro, problema (dia e hora já vêm preenchidos)
    await f.getByLabel('Nome').fill('Zeca Teste');
    await f.getByLabel('Carro').fill('Fiat Mobi');
    await f.getByLabel('Problema').fill('Luz da injeção acesa');
    await f.getByLabel('Hora').fill('15:30');
    await f.getByRole('button', { name: 'Agendar', exact: true }).click();

    await expect(f).toBeHidden();
    const post = escritas.find((e) => e.metodo === 'POST' && e.caminho === '/eventos')!;
    expect(post.corpo).toMatchObject({ tipo: 'CHEGADA', cliente_nome: 'Zeca Teste', carro: 'Fiat Mobi', problema: 'Luz da injeção acesa', inicio: '2026-12-16T15:30:00-03:00', tipo_atendimento_id: 'tipo-1' });
    // a duração do tipo "Atendimento" (60 min) vira o fim
    expect(new Date(String(post.corpo.fim)).getTime() - new Date(String(post.corpo.inicio)).getTime()).toBe(60 * 60_000);
    await expect(dia(page, '2026-12-16').getByRole('button', { name: /Zeca Teste/ })).toBeVisible();
    if (erros.length) expect(erros).toEqual([]);
  });

  test('horário lotado pede confirmação e grava com forçar', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema, { lotarSabado: true });

    await page.getByRole('button', { name: '+ Agendar' }).click();
    const f = folha(page, 'Agendar');
    await f.getByLabel('Nome').fill('Yara Teste');
    await f.getByLabel('Carro').fill('Kia Rio');
    await f.getByLabel('Problema').fill('Revisão');
    await f.getByLabel('Dia').fill('2026-12-19');
    await f.getByLabel('Hora').fill('09:00');
    await f.getByRole('button', { name: 'Agendar', exact: true }).click();

    // o aviso aparece e a folha continua aberta; nada foi gravado ainda
    await expect(f.getByRole('alert')).toContainText('Este horário já tem 4 carros');
    await expect(f).toBeVisible();
    await f.getByRole('button', { name: 'Agendar mesmo assim' }).click();
    await expect(f).toBeHidden();

    const posts = escritas.filter((e) => e.metodo === 'POST' && e.caminho === '/eventos');
    expect(posts).toHaveLength(2);
    expect(posts[0].corpo.forcar).toBe(false);
    expect(posts[1].corpo.forcar).toBe(true);
  });

  test('chegou pede placa, cria reserva até o fim do dia e abre a OS', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema);

    await dia(page, '2026-12-16').getByRole('button', { name: /Diego Teste/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Chegou/ }).click();
    const f = folha(page, 'Chegou: abrir OS');
    await expect(f).toBeVisible();
    // WhatsApp e placa são obrigatórios: sem eles o navegador barra o envio
    await f.getByRole('button', { name: 'Abrir OS' }).click();
    await expect(f.getByLabel('WhatsApp')).toBeFocused();
    expect(escritas.filter((e) => e.caminho.endsWith('/chegou'))).toHaveLength(0);

    await f.getByLabel('WhatsApp').fill('(11) 98888-7777');
    await f.getByLabel('Placa').fill('kwd1a23');
    await expect(f.getByRole('radio', { name: 'Até o fim do dia' })).toHaveAttribute('aria-checked', 'true');
    await f.getByRole('button', { name: 'Abrir OS' }).click();

    const chegou = escritas.find((e) => e.caminho.endsWith('/chegou'))!;
    expect(chegou.corpo).toMatchObject({ telefone: '(11) 98888-7777', placa: 'kwd1a23', ocupar_vaga: 'FIM_DO_DIA' });
    // segue para a tela de ordens de serviço
    await expect(page).toHaveURL(/tab=os/);
  });

  test('liberar reserva agora some da ocupação', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema);

    await expect(page.getByText('Qua 16 · 2/4')).toBeVisible();
    await dia(page, '2026-12-16').getByRole('button', { name: /^Reserva/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Liberar agora' }).click();

    expect(escritas.find((e) => e.metodo === 'PUT')!.corpo).toEqual({ liberar_agora: true });
    // a reserva termina ao meio-dia e não divide mais a tarde com o carro das 14h
    await expect(page.getByText('Qua 16 · 1/4')).toBeVisible();
  });

  test('bloquear faixa aparece na semana', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema);

    await page.getByRole('button', { name: 'Bloquear' }).click();
    const f = folha(page, 'Bloquear');
    await f.getByLabel('Das').fill('14:00');
    await f.getByLabel('Às').fill('16:00');
    await f.getByLabel('Motivo').fill('Curso de alinhamento');
    await f.getByRole('button', { name: 'Bloquear', exact: true }).click();

    await expect(f).toBeHidden();
    expect(escritas.find((e) => e.metodo === 'POST')!.corpo).toMatchObject({ tipo: 'BLOQUEIO', inicio: '2026-12-16T14:00:00-03:00', fim: '2026-12-16T16:00:00-03:00', motivo: 'Curso de alinhamento' });
    await expect(dia(page, '2026-12-16').getByRole('button', { name: /Bloqueio: Curso de alinhamento/ })).toBeVisible();
  });
});
