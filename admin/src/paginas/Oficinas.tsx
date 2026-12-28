import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { api, useDados, type Eu, type Oficina, type Plano } from '../api';
import { Aviso, Badge, Button, CLASSE_CAMPO, dataBr, Field, Folha, formatBRL, Linha, Lista, SeloStatus, Skeleton, Tabs, Titulo } from '../ui';

export function Oficinas({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar } = useDados<Oficina[]>('/oficinas');
  const [grupo, setGrupo] = useState('reais');
  const [busca, setBusca] = useState('');
  const [criando, setCriando] = useState(false);
  const t = busca.trim().toLowerCase();
  const lista = (dados ?? []).filter((o) => o.empresa_teste === (grupo === 'teste') && (!t || `${o.nome} ${o.cnpj ?? ''} ${o.email ?? ''}`.toLowerCase().includes(t)));

  return (
    <>
      <Titulo acoes={eu.perfil !== 'FINANCEIRO' && <Button icone={Plus} onClick={() => setCriando(true)}>Nova oficina</Button>}>Oficinas</Titulo>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs rotuloGrupo="Tipo de oficina" ativo={grupo} aoMudar={setGrupo} idPainel="lista-oficinas" itens={[{ id: 'reais', rotulo: 'Clientes' }, { id: 'teste', rotulo: 'Teste e demonstração' }]} />
        <input type="search" aria-label="Buscar oficina" placeholder="Buscar por nome, CNPJ ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} className={`${CLASSE_CAMPO} sm:w-72`} />
      </div>
      <div id="lista-oficinas" role="tabpanel" aria-label="Oficinas">
        {erro && <Aviso aoRepetir={recarregar}>{erro}</Aviso>}
        {!dados && !erro && <Skeleton linhas={5} />}
        {dados && !lista.length && <p className="py-8 text-sm text-ink-muted">{t ? 'Nenhuma oficina com essa busca.' : 'Nenhuma oficina aqui ainda.'}</p>}
        {lista.length > 0 && (
          <Lista>
            {lista.map((o) => (
              <Linha key={o.empresa_id} aoClicar={() => { window.location.hash = `/oficinas/${o.empresa_id}`; }}>
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{o.nome}</span>
                    <span className="block text-sm text-ink-muted">
                      {o.plano_nome ?? 'Sem plano'}{o.valor ? `, ${formatBRL(o.valor)} por ${o.ciclo === 'ANUAL' ? 'ano' : 'mês'}` : ''}
                    </span>
                  </span>
                  {o.ativo ? <SeloStatus status={o.status_efetivo} /> : <Badge>Desativada</Badge>}
                </span>
                <span className="mt-1 block text-sm tabular-nums text-ink-subtle">
                  {o.os_mes} OS no mês{o.ultima_os ? `, última em ${dataBr(o.ultima_os)}` : ', nenhuma até hoje'}
                </span>
              </Linha>
            ))}
          </Lista>
        )}
      </div>
      <NovaOficina aberta={criando} fechar={() => setCriando(false)} pronta={(id) => { setCriando(false); window.location.hash = `/oficinas/${id}`; }} />
    </>
  );
}

function NovaOficina({ aberta, fechar, pronta }: { aberta: boolean; fechar: () => void; pronta: (id: string) => void }) {
  const planos = useDados<Plano[]>(aberta ? '/planos' : null);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v !== ''));
    setIndo(true);
    setErro('');
    try {
      pronta((await api<{ id: string }>('/oficinas', 'POST', f)).id);
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setIndo(false);
    }
  };
  return (
    <Folha aberto={aberta} titulo="Nova oficina" aoCancelar={fechar} tamanho="lg" fecharNoFundo={false} focoInicial="primeiro-campo" bloquearFechar={indo}>
      <form onSubmit={enviar} className="grid gap-4 sm:grid-cols-2">
        <Field rotulo="Nome da oficina"><input name="nome_fantasia" required maxLength={150} /></Field>
        <Field rotulo="CNPJ" dica="Necessário para gerar cobrança"><input name="cnpj" inputMode="numeric" maxLength={20} /></Field>
        <Field rotulo="Telefone"><input name="telefone" type="tel" maxLength={30} /></Field>
        <Field rotulo="Plano">
          <select name="plano" defaultValue="basico">{(planos.dados ?? []).filter((p) => p.ativo).map((p) => <option key={p.id} value={p.slug}>{p.nome}</option>)}</select>
        </Field>
        <Field rotulo="Nome do dono"><input name="nome_dono" required maxLength={100} /></Field>
        <Field rotulo="E-mail do dono"><input name="email_dono" type="email" required /></Field>
        <Field rotulo="Senha inicial do dono" dica="Pelo menos 8 caracteres"><input name="senha_dono" type="text" autoComplete="off" required minLength={8} maxLength={72} /></Field>
        <div className="space-y-4 sm:col-span-2">
          {erro && <Aviso>{erro}</Aviso>}
          <div className="flex justify-end gap-2">
            <Button variante="fantasma" onClick={fechar} disabled={indo}>Cancelar</Button>
            <Button type="submit" carregando={indo}>Criar oficina</Button>
          </div>
        </div>
      </form>
    </Folha>
  );
}
