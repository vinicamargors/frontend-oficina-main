import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Lock, LockOpen, MessageCircle } from 'lucide-react';
import { classesBotao } from '../../../src/components/ui/Button';
import { api, RECURSOS, useDados, type Eu, type Oficina as TOficina, type Pagamento, type Plano, type Usuario } from '../api';
import { Aviso, Badge, Button, Field, Folha, formatBRL, formatData, Linha, linkWhatsApp, Lista, Medidor, numero, Panel, SeloStatus, Skeleton } from '../ui';

const CARGOS: Record<string, string> = { DONO: 'Dono', ATENDENTE: 'Atendente', MECANICO: 'Mecânico', FINANCEIRO: 'Financeiro' };
const PAGAMENTO: Record<string, string> = { PAGO: 'Pago', PENDENTE: 'Aguardando', ESTORNADO: 'Estornado', CANCELADO: 'Cancelado', VENCIDO: 'Vencido' };
type Folhas = { tipo: 'dados' } | { tipo: 'assinatura' } | { tipo: 'cobranca' } | { tipo: 'usuario'; usuario: Usuario | null } | { tipo: 'desativar' } | null;

export function Oficina({ id, eu }: { id: string; eu: Eu }) {
  const lista = useDados<TOficina[]>('/oficinas');
  const det = useDados<{ usuarios: Usuario[]; pagamentos: Pagamento[] | null }>(`/oficinas/${encodeURIComponent(id)}`);
  const [folha, setFolha] = useState<Folhas>(null);
  const [destravada, setDestravada] = useState(false);
  const [feito, setFeito] = useState('');
  const o = lista.dados?.find((x) => x.empresa_id === id);

  const voltar = <a href="#/oficinas" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={16} aria-hidden="true" />Oficinas</a>;
  if (!o) return <>{voltar}{lista.erro ? <Aviso aoRepetir={lista.recarregar}>{lista.erro}</Aviso> : lista.dados ? <p className="text-sm text-ink-muted">Esta oficina não existe mais.</p> : <Skeleton linhas={6} />}</>;

  const gestao = eu.perfil === 'SUPER_ADMIN' || eu.perfil === 'SUPORTE';
  const cobra = eu.perfil === 'SUPER_ADMIN' || eu.perfil === 'FINANCEIRO';
  const real = !o.empresa_teste;
  const trava = real && !destravada;
  const chave = real && destravada ? id : undefined;
  const pronto = (m: string) => { setFolha(null); setFeito(m); void lista.recarregar(); void det.recarregar(); };
  const fechar = () => setFolha(null);

  return (
    <>
      {voltar}
      {real && (gestao || cobra) && (
        <div className={`mb-5 flex flex-wrap items-center gap-3 rounded-lg px-4 py-2 text-sm ${destravada ? 'bg-danger-solid text-on-solid' : 'bg-muted'}`}>
          {destravada ? <LockOpen size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
          <span className="flex-1">{destravada ? 'Edição liberada. O que você mudar vale na hora para o cliente.' : 'Cliente real: só leitura até você destravar.'}</span>
          <Button variante="secundario" tamanho="sm" onClick={() => setDestravada(!destravada)}>{destravada ? 'Travar' : 'Destravar edição'}</Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[1.375rem] font-semibold text-balance">{o.nome}</h1>
        {o.ativo ? <SeloStatus status={o.status_efetivo} /> : <Badge>Desativada</Badge>}
      </div>
      <p className="mt-1 break-words text-sm text-ink-muted">{[o.cnpj, o.email, o.telefone].filter(Boolean).join(', ') || 'Sem CNPJ, e-mail ou telefone cadastrados'}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {o.telefone && <a className={classesBotao('secundario', 'sm')} href={linkWhatsApp(o.telefone)} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden="true" />WhatsApp</a>}
        {gestao && <Button variante="secundario" tamanho="sm" disabled={trava} onClick={() => setFolha({ tipo: 'dados' })}>Editar dados</Button>}
        {gestao && <Button variante="fantasma" tamanho="sm" disabled={trava} onClick={() => setFolha({ tipo: 'desativar' })}>{o.ativo ? 'Desativar oficina' : 'Reativar oficina'}</Button>}
      </div>
      <p role="status" className="mt-3 min-h-5 text-sm text-success">{feito}</p>

      <Secao titulo="Uso neste mês">
        <Panel className="grid gap-5 sm:grid-cols-3">
          <Medidor rotulo="Ordens de serviço" uso={o.os_mes} max={o.max_os_mes} />
          <Medidor rotulo="Notas fiscais" uso={o.notas_mes} max={o.max_notas_mes} />
          <Medidor rotulo="Usuários ativos" uso={o.funcionarios} max={o.max_funcionarios} />
          <p className="text-sm text-ink-muted sm:col-span-3">IA do WhatsApp: {o.ia_chamadas} {o.ia_chamadas === 1 ? 'mensagem processada' : 'mensagens processadas'}, {o.ia_tokens.toLocaleString('pt-BR')} tokens.</p>
        </Panel>
      </Secao>

      <Secao titulo="Assinatura" acoes={cobra && <>
        <Button variante="secundario" tamanho="sm" disabled={trava} onClick={() => setFolha({ tipo: 'assinatura' })}>Alterar</Button>
        <Button variante="secundario" tamanho="sm" disabled={trava} onClick={() => setFolha({ tipo: 'cobranca' })}>Gerar cobrança</Button>
      </>}>
        <Panel>
          <p className="font-medium">{o.plano_nome ?? 'Sem plano'}{o.valor !== undefined && `, ${formatBRL(o.valor)} por ${o.ciclo === 'ANUAL' ? 'ano' : 'mês'}`}</p>
          <p className="mt-1 text-sm text-ink-muted">{o.fim ? `Válida até ${formatData(o.fim)}` : 'Sem data de término'}{o.cancelamento_agendado ? '. Cancela no fim do período' : ''}</p>
        </Panel>
        {det.dados?.pagamentos && (det.dados.pagamentos.length ? (
          <div className="mt-3"><Lista>{det.dados.pagamentos.map((p) => (
            <Linha key={p.id}>
              <span className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="tabular-nums">{formatBRL(p.valor)} <span className="text-ink-muted">em {formatData(p.created_at)}</span></span>
                <span className="flex items-center gap-2">
                  {p.status === 'PENDENTE' && p.checkout_url && <a className={classesBotao('fantasma', 'sm')} href={linkWhatsApp(o.telefone, `Olá! Segue o link para pagar ${formatBRL(p.valor)} do Mecanify: ${p.checkout_url}`)} target="_blank" rel="noreferrer">Enviar 2ª via</a>}
                  <Badge tom={p.status === 'PAGO' ? 'sucesso' : p.status === 'PENDENTE' ? 'alerta' : 'neutro'}>{PAGAMENTO[p.status] ?? p.status}</Badge>
                </span>
              </span>
            </Linha>))}</Lista></div>
        ) : <p className="mt-3 text-sm text-ink-muted">Nenhum pagamento registrado.</p>)}
      </Secao>

      <Secao titulo="Usuários" acoes={gestao && <Button variante="secundario" tamanho="sm" disabled={trava} onClick={() => setFolha({ tipo: 'usuario', usuario: null })}>Novo usuário</Button>}>
        {det.erro ? <Aviso aoRepetir={det.recarregar}>{det.erro}</Aviso> : !det.dados ? <Skeleton linhas={3} /> : !det.dados.usuarios.length ? <p className="text-sm text-ink-muted">Nenhum usuário cadastrado.</p> : (
          <Lista>{det.dados.usuarios.map((u) => (
            <Linha key={u.id}>
              <span className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className={`block truncate font-medium ${u.ativo ? '' : 'text-ink-subtle'}`}>{u.nome}</span>
                  <span className="block truncate text-sm text-ink-muted">{CARGOS[u.cargo] ?? 'Master'}{u.ativo ? '' : ' (bloqueado)'}, {u.email}</span>
                </span>
                {gestao && u.cargo !== 'master' && <Button variante="fantasma" tamanho="sm" disabled={trava} onClick={() => setFolha({ tipo: 'usuario', usuario: u })} aria-label={`Editar ${u.nome}`}>Editar</Button>}
              </span>
            </Linha>))}</Lista>
        )}
      </Secao>

      {folha?.tipo === 'dados' && <Dados o={o} chave={chave} fechar={fechar} pronto={pronto} />}
      {folha?.tipo === 'desativar' && <Desativar o={o} chave={chave} fechar={fechar} pronto={pronto} />}
      {folha?.tipo === 'assinatura' && <Assinatura o={o} chave={chave} fechar={fechar} pronto={pronto} />}
      {folha?.tipo === 'cobranca' && <Cobranca o={o} chave={chave} fechar={fechar} aoGerar={det.recarregar} />}
      {folha?.tipo === 'usuario' && <EditarUsuario o={o} u={folha.usuario} chave={chave} fechar={fechar} pronto={pronto} />}
    </>
  );
}

function Secao({ titulo, acoes, children }: { titulo: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2 md:min-h-8"><h2 className="font-semibold">{titulo}</h2><div className="flex gap-2">{acoes}</div></div>
      {children}
    </section>
  );
}

interface PropsFolha { o: TOficina; chave?: string; fechar: () => void; pronto: (m: string) => void }

/** Casca comum: envia, mostra o erro e trava a folha enquanto grava. */
export function Formulario({ titulo, fechar, enviar, botao, perigo, children }: { titulo: string; fechar: () => void; enviar: (f: Record<string, string>) => Promise<void>; botao: string; perigo?: boolean; children: ReactNode }) {
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const aoEnviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIndo(true);
    setErro('');
    try {
      await enviar(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setIndo(false);
    }
  };
  return (
    <Folha aberto titulo={titulo} aoCancelar={fechar} tamanho="lg" fecharNoFundo={false} bloquearFechar={indo}>
      <form onSubmit={aoEnviar} className="space-y-4">
        {children}
        {erro && <Aviso>{erro}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="fantasma" onClick={fechar} disabled={indo}>Cancelar</Button>
          <Button type="submit" variante={perigo ? 'perigo' : 'primario'} carregando={indo}>{botao}</Button>
        </div>
      </form>
    </Folha>
  );
}

function Dados({ o, chave, fechar, pronto }: PropsFolha) {
  return (
    <Formulario titulo="Editar dados da oficina" botao="Salvar dados" fechar={fechar} enviar={async (f) => {
      await api(`/oficinas/${o.empresa_id}`, 'PUT', { nome_fantasia: f.nome_fantasia, cnpj: f.cnpj || null, email: f.email || null, telefone: f.telefone || null }, chave);
      pronto('Dados salvos.');
    }}>
      <Field rotulo="Nome da oficina"><input name="nome_fantasia" required defaultValue={o.nome} maxLength={150} /></Field>
      <Field rotulo="CNPJ"><input name="cnpj" defaultValue={o.cnpj ?? ''} maxLength={20} /></Field>
      <Field rotulo="E-mail"><input name="email" type="email" defaultValue={o.email ?? ''} /></Field>
      <Field rotulo="Telefone"><input name="telefone" type="tel" defaultValue={o.telefone ?? ''} maxLength={30} /></Field>
    </Formulario>
  );
}

function Desativar({ o, chave, fechar, pronto }: PropsFolha) {
  return (
    <Formulario titulo={o.ativo ? `Desativar ${o.nome}?` : `Reativar ${o.nome}?`} botao={o.ativo ? 'Desativar oficina' : 'Reativar oficina'} perigo={o.ativo} fechar={fechar} enviar={async () => {
      await api(`/oficinas/${o.empresa_id}`, 'PUT', { ativo: !o.ativo }, chave);
      pronto(o.ativo ? 'Oficina desativada.' : 'Oficina reativada.');
    }}>
      <p className="text-sm text-ink-muted">{o.ativo ? 'Ninguém dessa oficina consegue mais entrar. Os dados ficam guardados. A cobrança no cartão não para sozinha: cancele a assinatura também.' : 'A equipe da oficina volta a entrar com os mesmos logins.'}</p>
    </Formulario>
  );
}

function Assinatura({ o, chave, fechar, pronto }: PropsFolha) {
  const planos = useDados<Plano[]>('/planos');
  const plano = planos.dados?.find((p) => p.slug === o.plano_slug);
  const ov = o.limites_override ?? {};
  const ovRec = (ov.recursos ?? {}) as Record<string, boolean>;
  if (!planos.dados) return <Folha aberto titulo="Alterar assinatura" aoCancelar={fechar}>{planos.erro ? <Aviso aoRepetir={planos.recarregar}>{planos.erro}</Aviso> : <Skeleton linhas={4} />}</Folha>;
  return (
    <Formulario titulo="Alterar assinatura" botao="Salvar assinatura" fechar={fechar} enviar={async (f) => {
      const d: Record<string, unknown> = {};
      if (f.plano !== o.plano_slug || f.ciclo !== o.ciclo) { d.plano_slug = f.plano; d.ciclo = f.ciclo; }
      if (f.status !== o.status) d.status = f.status;
      if (f.dias) d.dias_cortesia = Number(f.dias);
      const recursos = Object.fromEntries(Object.keys(RECURSOS).filter((k) => f[`rec_${k}`] !== '').map((k) => [k, f[`rec_${k}`] === 'sim']));
      const { recursos: _antes, ...resto } = ov;
      const novo = { ...resto, ...(Object.keys(recursos).length ? { recursos } : {}) };
      const igual = Object.keys(RECURSOS).every((k) => recursos[k] === ovRec[k]);
      if (!igual) d.limites_override = novo;
      if (!Object.keys(d).length) return fechar();
      await api(`/oficinas/${o.empresa_id}/assinatura`, 'PATCH', d, chave);
      pronto('Assinatura salva.');
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field rotulo="Plano"><select name="plano" defaultValue={o.plano_slug ?? ''}>{planos.dados.filter((p) => p.ativo || p.slug === o.plano_slug).map((p) => <option key={p.id} value={p.slug}>{p.nome}</option>)}</select></Field>
        <Field rotulo="Cobrança"><select name="ciclo" defaultValue={o.ciclo ?? 'MENSAL'}><option value="MENSAL">Mensal</option><option value="ANUAL">Anual</option></select></Field>
        <Field rotulo="Situação"><select name="status" defaultValue={o.status ?? 'ATIVA'}><option value="ATIVA">Ativa</option><option value="TESTE">Teste grátis</option><option value="ATRASADA">Atrasada</option><option value="CANCELADA">Cancelada</option></select></Field>
        <Field rotulo="Dias de cortesia" dica="Somados à data de término"><input name="dias" type="number" min={1} max={365} inputMode="numeric" /></Field>
      </div>
      <p className="text-sm text-ink-muted">Isso muda o acesso no Mecanify. Quem já paga por cartão recorrente continua com o valor antigo no Stripe ou Asaas até trocar por lá.</p>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Recursos só desta oficina</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(RECURSOS).map(([k, nome]) => (
            <Field key={k} rotulo={nome}>
              <select name={`rec_${k}`} defaultValue={k in ovRec ? (ovRec[k] ? 'sim' : 'nao') : ''}>
                <option value="">Como no plano{plano ? ` (${plano.recursos[k] ? 'liberado' : 'bloqueado'})` : ''}</option><option value="sim">Liberar</option><option value="nao">Bloquear</option>
              </select>
            </Field>
          ))}
        </div>
      </fieldset>
    </Formulario>
  );
}

function Cobranca({ o, chave, fechar, aoGerar }: { o: TOficina; chave?: string; fechar: () => void; aoGerar: () => void }) {
  const [link, setLink] = useState<{ url: string; valor: number } | null>(null);
  const [copiado, setCopiado] = useState(false);
  if (link) return (
    <Folha aberto titulo="Cobrança gerada" aoCancelar={fechar}>
      <p className="break-all rounded-lg bg-muted p-3 text-sm">{link.url}</p>
      <div className="flex flex-wrap gap-2">
        <a className={classesBotao()} href={linkWhatsApp(o.telefone, `Olá! Segue o link para pagar ${formatBRL(link.valor)} do Mecanify: ${link.url}`)} target="_blank" rel="noreferrer">Enviar no WhatsApp</a>
        <Button variante="secundario" onClick={() => void navigator.clipboard.writeText(link.url).then(() => setCopiado(true))}>{copiado ? 'Link copiado' : 'Copiar link'}</Button>
        <Button variante="fantasma" onClick={fechar}>Fechar</Button>
      </div>
    </Folha>
  );
  return (
    <Formulario titulo={`Cobrar ${o.nome}`} botao="Gerar cobrança" fechar={fechar} enviar={async (f) => {
      const valor = numero(f.valor);
      if (!valor || !(valor > 0)) throw new Error('Informe um valor maior que zero.');
      const r = await api<{ checkout_url: string | null }>(`/oficinas/${o.empresa_id}/cobranca`, 'POST', { valor, descricao: f.descricao, forma_pagamento: f.forma }, chave);
      aoGerar();
      if (!r.checkout_url) throw new Error('A cobrança foi criada, mas o provedor não devolveu o link. Veja em Assinatura.');
      setLink({ url: r.checkout_url, valor });
    }}>
      <Field rotulo="Valor em reais"><input name="valor" inputMode="decimal" required defaultValue={o.valor ? String(o.valor).replace('.', ',') : ''} /></Field>
      <Field rotulo="Descrição"><input name="descricao" required minLength={3} maxLength={200} defaultValue={`Mecanify ${o.plano_nome ?? ''}`.trim()} /></Field>
      <Field rotulo="Forma de pagamento"><select name="forma"><option value="PIX">Pix</option><option value="CARTAO">Cartão</option></select></Field>
    </Formulario>
  );
}

function EditarUsuario({ o, u, chave, fechar, pronto }: PropsFolha & { u: Usuario | null }) {
  return (
    <Formulario titulo={u ? `Editar ${u.nome}` : 'Novo usuário'} botao={u ? 'Salvar usuário' : 'Criar usuário'} fechar={fechar} enviar={async (f) => {
      const d: Record<string, unknown> = { nome: f.nome, email: f.email, cargo: f.cargo, telefone: f.telefone || null, ativo: f.ativo !== 'nao' };
      if (f.senha) d.senha = f.senha;
      await api(`/oficinas/${o.empresa_id}/usuarios${u ? `/${u.id}` : ''}`, u ? 'PUT' : 'POST', d, chave);
      pronto(u ? 'Usuário salvo.' : 'Usuário criado.');
    }}>
      <Field rotulo="Nome"><input name="nome" required maxLength={100} defaultValue={u?.nome} /></Field>
      <Field rotulo="E-mail"><input name="email" type="email" required defaultValue={u?.email} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field rotulo="Cargo"><select name="cargo" defaultValue={u?.cargo ?? 'ATENDENTE'}>{Object.entries(CARGOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field rotulo="Telefone"><input name="telefone" type="tel" defaultValue={u?.telefone ?? ''} /></Field>
        <Field rotulo={u ? 'Nova senha' : 'Senha inicial'} dica={u ? 'Deixe vazio para manter a atual' : 'Pelo menos 8 caracteres'}><input name="senha" type="text" autoComplete="off" required={!u} minLength={8} maxLength={72} /></Field>
        {u && <Field rotulo="Acesso"><select name="ativo" defaultValue={u.ativo ? 'sim' : 'nao'}><option value="sim">Liberado</option><option value="nao">Bloqueado</option></select></Field>}
      </div>
    </Formulario>
  );
}
