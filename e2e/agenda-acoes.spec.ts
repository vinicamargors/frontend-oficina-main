import { expect, test, type Page, type Route } from '@playwright/test';
import { AGORA_AGENDA, abrirTela, agendaConfig, calendarioAgenda, entrarComo, simularBackend } from './mocks';
import { coletarErros, contextoDoProjeto } from './contexto';
import type { EventoAgenda } from '../src/types';

// Mesmo relógio da agenda.spec: quarta 16/12/2026 12:00 em Brasília. A API da agenda fica com estado aqui, por cima dos mocks
// gerais (a rota registrada por último vence), para o calendário refletir o que a tela gravou.
const TIPOS = [{ id: 'tipo-1', empresa_id: agendaConfig.empresa_id, nome: 'Atendimento', duracao_min: 60, ativo: true, ordem: 0 }];
type Escrita = { metodo: string; caminho: string; corpo: Record<string, unknown> };

async function abrir(page: Page, tema: 'claro' | 'escuro', opcoes: { lotarSabado?: boolean; vagas?: number; tela?: 'agenda' | 'bancada' | 'oficina'; cargo?: 'DONO' | 'MECANICO'; eventos?: EventoAgenda[]; novos?: number } = {}) {
  await page.clock.setFixedTime(AGORA_AGENDA);
  await simularBackend(page, 'cheio');
  const base = calendarioAgenda('cheio');
  const eventos: EventoAgenda[] = opcoes.eventos ?? [...base.eventos];
  const escritas: Escrita[] = [];
  const cfg = { ...agendaConfig, vagas: opcoes.vagas ?? agendaConfig.vagas };
  let seq = 100;
  let novos = opcoes.novos ?? 0;

  await page.route(/mock\.api\.local\/api\/v1\/agenda\//, async (route: Route) => {
    const req = route.request();
    const caminho = new URL(req.url()).pathname.replace('/api/v1/agenda/', '').replace(/^[^/]+/, '');
    const json = (corpo: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fallback();
    if (req.method() === 'GET' && caminho === '/config') return json({ config: cfg, tipos: TIPOS });
    if (caminho.startsWith('/calendario')) return json({ ...base, eventos });
    if (req.method() === 'GET' && caminho === '/novos') return json({ total: novos, eventos: [] });
    const corpo = (req.postDataJSON() ?? {}) as Record<string, unknown>;
    escritas.push({ metodo: req.method(), caminho, corpo });
    if (req.method() === 'PUT' && caminho === '/config') return json(Object.assign(cfg, corpo));
    if (req.method() === 'POST' && caminho === '/novos/visto') {
      novos = 0;
      return json({ total: 0, eventos: [] });
    }

    if (req.method() === 'POST' && caminho === '/eventos') {
      if (opcoes.lotarSabado && !corpo.forcar && String(corpo.inicio).startsWith('2026-12-19')) {
        return json({ detail: { avisos: ['LOTADO'], mensagem: 'Este horário já tem 4 carros. Agendar mesmo assim?' } }, 409);
      }
      const novo = { ...eventos[0], id: `novo-${++seq}`, status: 'CONFIRMADO', os_id: null, os_numero: null, mecanico_id: null, motivo: null, placa: null, telefone: null, ...corpo } as unknown as EventoAgenda;
      eventos.push(novo);
      return json(novo);
    }
    if (req.method() === 'POST' && caminho === '/tipos') return json({ id: `tipo-${++seq}`, empresa_id: cfg.empresa_id, ativo: true, ...corpo });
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

  await entrarComo(page, opcoes.cargo ?? 'DONO', tema);
  await abrirTela(page, opcoes.tela ?? 'agenda');
  if (!opcoes.tela || opcoes.tela === 'agenda') await expect(page.getByRole('heading', { level: 2, name: '14–18 de dezembro' })).toBeVisible();
  return { escritas, eventos };
}

const fundoDaGrade = async (page: Page) => {
  await page.locator('[data-grade-rolagem]').evaluate((el) => {
    el.scrollIntoView({ block: 'start' });
    el.scrollTop = el.scrollHeight;
  });
};
const topoDaGrade = async (page: Page) => {
  await page.locator('[data-grade-rolagem]').evaluate((el) => {
    el.scrollIntoView({ block: 'start' });
    el.scrollTop = 0;
  });
};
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

  test('arrastar num horário livre seleciona a faixa e agenda com essa duração', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'no celular a semana é uma lista; o arrasto é do mouse');
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema);

    await fundoDaGrade(page);
    const col = dia(page, '2026-12-18');
    const box = (await col.boundingBox())!;
    const faixaPx = 2.5 * (await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)));
    // contando do fim do dia (18:00), livre na sexta: das 16:00 às 18:00 = 4 faixas de 30 min
    const y = (iDoFim: number) => box.y + box.height - faixaPx * (iDoFim + 0.5);
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y(3));
    await page.mouse.down();
    await page.mouse.move(x, y(1), { steps: 4 });
    await page.mouse.move(x, y(0), { steps: 4 });
    const sel = page.getByTestId('selecao-faixa');
    await expect(sel).toBeVisible();
    const faixa = (await sel.textContent())!.trim();
    await page.mouse.up();
    await expect(sel).toHaveCount(0);

    const f = folha(page, 'Agendar');
    await expect(f).toBeVisible();
    await expect(f.getByLabel('Dia')).toHaveValue('2026-12-18');
    await expect(f.getByTestId('faixa-escolhida')).toContainText(`${faixa.replace('–', '–')} (120 min)`);
    await f.getByLabel('Nome').fill('Arrasto Teste');
    await f.getByLabel('Carro').fill('Gol');
    await f.getByLabel('Problema').fill('Revisão');
    await f.getByRole('button', { name: 'Agendar', exact: true }).click();
    await expect(f).toBeHidden();

    const post = escritas.find((e) => e.metodo === 'POST' && e.caminho === '/eventos')!;
    expect(new Date(String(post.corpo.fim)).getTime() - new Date(String(post.corpo.inicio)).getTime()).toBe(120 * 60_000);
  });

  test('Esc cancela a seleção sem abrir o agendar', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'no celular a semana é uma lista');
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema);
    await topoDaGrade(page);
    const box = (await dia(page, '2026-12-18').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 70);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 190, { steps: 4 });
    await expect(page.getByTestId('selecao-faixa')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('selecao-faixa')).toHaveCount(0);
    await page.mouse.up();
    await expect(folha(page, 'Agendar')).toBeHidden();
    expect(escritas).toHaveLength(0);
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

  test('reservar vaga na OS aparece na agenda como barra', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema, { tela: 'bancada' });

    await page.getByRole('button', { name: 'Reservar vaga' }).click();
    const f = folha(page, 'Reservar vaga');
    await f.getByRole('button', { name: 'Até o fim do dia' }).click();
    await expect(f.getByRole('status')).toContainText('Vaga reservada');

    const post = escritas.find((e) => e.metodo === 'POST' && e.caminho === '/eventos')!;
    // início agora (meio-dia em Brasília), fim no fechamento de quarta (18:00), ligada à OS da bancada
    expect(post.corpo).toMatchObject({ tipo: 'RESERVA', fim: '2026-12-16T18:00:00-03:00', forcar: false });
    expect(post.corpo.os_id).toBeTruthy();
    expect(new Date(String(post.corpo.inicio)).toISOString()).toBe('2026-12-16T15:00:00.000Z');

    await f.getByRole('button', { name: 'Fechar' }).click();
    await abrirTela(page, 'agenda');
    await expect(page.getByText('Qua 16 · 3/4')).toBeVisible();
    await expect(dia(page, '2026-12-16').getByRole('button', { name: /^Reserva/ })).toHaveCount(2);
  });
});

test.describe('agenda: configurações dentro da Agenda', () => {
  test('dono muda vagas para 4 e a ocupação passa a x/4', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema, { vagas: 2 });

    await page.getByRole('button', { name: 'Configurar agenda' }).click();
    await expect(page.getByLabel('Vagas')).toHaveValue('2');
    await page.getByLabel('Vagas').fill('4');
    await page.getByRole('button', { name: 'Adicionar tipo' }).click();
    await page.getByLabel('Nome do tipo').last().fill('Troca de óleo');
    await page.getByLabel('Duração em minutos').last().fill('30');
    await page.getByRole('button', { name: 'Salvar agenda' }).click();
    await expect(page.getByRole('status')).toContainText('salvas');

    const put = escritas.find((e) => e.metodo === 'PUT' && e.caminho === '/config')!;
    expect(put.corpo).toMatchObject({ vagas: 4, exibir_sabado: false, exibir_domingo: false });
    // o tipo novo vai para a API; o existente, que não mudou, não é regravado
    expect(escritas.filter((e) => e.caminho.startsWith('/tipos')).map((e) => [e.metodo, e.corpo])).toEqual([['POST', { nome: 'Troca de óleo', duracao_min: 30, ordem: 1 }]]);
    expect(Object.keys(put.corpo.grade_semanal as object).sort()).toEqual(['0', '1', '2', '3', '4', '5', '6']);

    await page.getByRole('button', { name: 'Voltar à agenda' }).click();
    await expect(page.getByText('Qui 17 · 3/4')).toBeVisible();
  });

  test('mecânico não vê o botão de configurar nem a aba Agenda na Oficina', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await abrir(page, tema, { cargo: 'MECANICO' });
    await expect(page.getByRole('button', { name: 'Configurar agenda' })).toHaveCount(0);
    await abrirTela(page, 'oficina');

    // sem acesso à Oficina o app devolve ao pátio; a aba Agenda da Oficina não existe mais
    await expect(page.getByRole('tab', { name: 'Agenda' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Dados da oficina' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Dados da oficina' })).toHaveCount(0);
  });
});

test.describe('agenda: reservas sobrepostas', () => {
  test('duas reservas no mesmo dia dividem a coluna, cada uma no seu horário e dentro da grade', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'no celular a semana é uma lista');
    const { tema } = contextoDoProjeto(info);
    const base = calendarioAgenda('cheio').eventos[0];
    const reserva = (id: string, nome: string, inicio: string) =>
      ({ ...base, id, tipo: 'RESERVA', status: 'CONFIRMADO', cliente_nome: nome, carro: 'Fit', placa: null, os_id: `os-${id}`, os_numero: null,
         inicio, fim: '2026-12-17T18:00:00-03:00', tipo_atendimento_id: null }) as EventoAgenda;
    await abrir(page, tema, { eventos: [reserva('r1', 'Gustavo', '2026-12-17T08:00:22-03:00'), reserva('r2', 'Tavares', '2026-12-17T08:38:37-03:00')] });

    const col = dia(page, '2026-12-17');
    const box = (await col.boundingBox())!;
    const g = (await col.getByRole('button', { name: /Gustavo/ }).boundingBox())!;
    const t = (await col.getByRole('button', { name: /Tavares/ }).boundingBox())!;
    // lado a lado (metade da coluna cada), começando no próprio horário e terminando às 18h, sem sair da coluna
    expect(g.width).toBeLessThan(box.width * 0.6);
    expect(t.x).toBeGreaterThan(g.x + g.width - 4);
    expect(t.y).toBeGreaterThan(g.y);
    expect(t.y - g.y).toBeLessThan(80);
    expect(Math.abs(t.y + t.height - (g.y + g.height))).toBeLessThanOrEqual(3);
    expect(t.y + t.height).toBeLessThanOrEqual(box.y + box.height + 1);
  });
});

test.describe('agenda: link público (lado da oficina)', () => {
  const doLink = (): EventoAgenda =>
    ({ ...calendarioAgenda('cheio').eventos[2], id: 'link-1', tipo: 'CHEGADA', status: 'CONFIRMADO', origem: 'LINK_PUBLICO', cliente_nome: 'Joana Link',
       carro: 'Gol 2015', problema: 'Freio', telefone: '11988887777', placa: null, os_id: null, os_numero: null,
       inicio: '2026-12-17T14:00:00-03:00', fim: '2026-12-17T15:00:00-03:00' }) as EventoAgenda;

  test('badge aparece e some ao abrir a agenda', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const erros = coletarErros(page);
    const { escritas } = await abrir(page, tema, { tela: 'bancada', novos: 2 });

    await expect(page.getByRole('status', { name: '2 novos agendamentos pelo link' })).toBeVisible();
    await abrirTela(page, 'agenda');
    await expect(page.getByRole('heading', { level: 2, name: '14–18 de dezembro' })).toBeVisible();
    await expect(page.getByRole('status', { name: /novos? agendamentos? pelo link/ })).toHaveCount(0);
    expect(escritas.some((e) => e.metodo === 'POST' && e.caminho === '/novos/visto')).toBe(true);
    if (erros.length) expect(erros).toEqual([]);
  });

  test('revogar libera a vaga e abre o WhatsApp com a mensagem', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    await page.addInitScript(() => {
      (window as unknown as { __abertas: string[] }).__abertas = [];
      window.open = ((url?: string | URL) => {
        (window as unknown as { __abertas: string[] }).__abertas.push(String(url));
        return null;
      }) as typeof window.open;
    });
    const base = calendarioAgenda('cheio').eventos;
    const { escritas } = await abrir(page, tema, { eventos: [...base, doLink()] });

    await dia(page, '2026-12-17').getByRole('button', { name: /Joana Link/ }).click();
    const f = folha(page, 'Agendamento');
    await expect(f).toContainText('Link de agendamento');
    await f.getByRole('button', { name: 'Revogar agendamento' }).click();
    await f.getByRole('button', { name: /Confirmar: liberar a vaga e avisar no WhatsApp/ }).click();
    await expect(f).toBeHidden();

    expect(escritas.find((e) => e.metodo === 'PUT' && e.caminho === '/eventos/link-1')!.corpo).toEqual({ status: 'REVOGADO' });
    const abertas = await page.evaluate(() => (window as unknown as { __abertas: string[] }).__abertas);
    expect(abertas).toHaveLength(1);
    const url = new URL(abertas[0]);
    expect(url.origin + url.pathname).toBe('https://wa.me/5511988887777');
    expect(url.searchParams.get('text')).toBe('Olá Joana Link, aqui é da Oficina Modelo Mecanify. Não vamos conseguir te atender dia 17/12 às 14:00. Podemos combinar outro horário?');
  });

  test('dono liga o link, o endereço sai do nome da oficina e a configuração vai para a API', async ({ page }, info) => {
    const { tema } = contextoDoProjeto(info);
    const { escritas } = await abrir(page, tema);

    await page.getByRole('button', { name: 'Configurar agenda' }).click();
    await page.getByLabel('Ligar o link de agendamento').check();
    const endereco = page.getByLabel('Endereço do link');
    await expect(endereco).toHaveValue(/^[a-z0-9-]{3,60}$/);
    await endereco.fill('oficina-teste');
    await expect(page.getByText(/\/\?modo=agendar&oficina=oficina-teste$/)).toBeVisible();
    await page.getByLabel(/Mensagem de confirmação/).fill('Traga o documento do carro.');
    await page.getByRole('button', { name: 'Salvar agenda' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'salvas' })).toBeVisible();

    const put = escritas.find((e) => e.metodo === 'PUT' && e.caminho === '/config')!;
    expect(put.corpo).toMatchObject({ link_publico_ativo: true, slug_publico: 'oficina-teste', mensagem_confirmacao: 'Traga o documento do carro.' });
  });
});

test.describe('agenda: eventos muito curtos', () => {
  test('uma chegada de 1 minuto aparece como cartão legível, não como uma linha', async ({ page }, info) => {
    test.skip(info.project.name.includes('390'), 'no celular a semana é uma lista');
    const { tema } = contextoDoProjeto(info);
    const base = calendarioAgenda('cheio').eventos;
    const fina = { ...base[4], id: 'fina-1', tipo: 'CHEGADA', status: 'CONFIRMADO', cliente_nome: 'Fina Teste', carro: 'Fiat Uno', problema: 'Revisão',
                   inicio: '2026-12-18T13:20:00-03:00', fim: '2026-12-18T13:21:00-03:00' } as EventoAgenda;
    await abrir(page, tema, { eventos: [...base, fina] });

    const cartao = dia(page, '2026-12-18').getByRole('button', { name: /Fina Teste/ });
    await cartao.scrollIntoViewIfNeeded();
    const caixa = (await cartao.boundingBox())!;
    const faixaPx = 2.5 * (await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)));
    expect(caixa.height).toBeGreaterThanOrEqual(faixaPx - 4);
    await expect(cartao).toContainText('Fina Teste');
  });
});
