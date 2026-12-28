import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, NOME_PERFIL, useDados, type Eu, type Perfil } from '../api';
import { Aviso, Badge, Button, dataHora, Field, Linha, Lista, Skeleton, Tabs, Titulo } from '../ui';
import { Formulario } from './Oficina';

interface Membro { user_id: string; email: string; nome: string; perfil: Perfil; ativo: boolean }
interface Registro { id: string; admin_email: string; acao: string; alvo_tipo: string | null; alvo_id: string | null; detalhes: Record<string, unknown>; created_at: string }

const PODE: Record<Perfil, string> = {
  SUPER_ADMIN: 'Tudo, inclusive servidores, cofre, banco e equipe',
  FINANCEIRO: 'Assinaturas, cobranças e planos. Vê as oficinas',
  SUPORTE: 'Oficinas e usuários. Não vê valores',
  COMERCIAL: 'Cria oficinas. Vê planos e uso',
};
const ACAO: Record<string, string> = {
  EMPRESA_CRIAR: 'Criou oficina', EMPRESA_EDITAR: 'Editou oficina', USUARIO_CRIAR: 'Criou usuário', USUARIO_EDITAR: 'Editou usuário', ASSINATURA_EDITAR: 'Alterou assinatura', COBRANCA_EMITIR: 'Gerou cobrança',
  PLANO_CRIAR: 'Criou plano', PLANO_EDITAR: 'Editou plano', EQUIPE_CRIAR: 'Adicionou à equipe', EQUIPE_EDITAR: 'Mudou acesso da equipe', SQL_LEITURA: 'Consultou o banco',
  VM_REINICIAR: 'Reiniciou serviço', VM_ATUALIZAR: 'Buscou atualização no servidor', VM_BACKUP: 'Pediu backup', VM_LOGS: 'Leu logs do servidor',
  COFRE_REVELAR: 'Viu um segredo', COFRE_TROCAR: 'Trocou um segredo', COFRE_CRIAR: 'Criou um segredo', COFRE_REMOVER: 'Removeu um segredo', COFRE_VOLTAR: 'Voltou a versão do cofre',
};

export function Equipe({ eu }: { eu: Eu }) {
  const [aba, setAba] = useState('equipe');
  return (
    <>
      <Titulo>Equipe</Titulo>
      <Tabs rotuloGrupo="Equipe" ativo={aba} aoMudar={setAba} idPainel="painel-equipe" itens={[{ id: 'equipe', rotulo: 'Pessoas' }, { id: 'historico', rotulo: 'Histórico' }]} />
      <div id="painel-equipe" role="tabpanel" aria-labelledby={`aba-${aba}`} className="mt-5">{aba === 'equipe' ? <Pessoas eu={eu} /> : <Historico />}</div>
    </>
  );
}

function Pessoas({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar } = useDados<Membro[]>('/equipe');
  const [aberto, setAberto] = useState<Membro | 'novo' | null>(null);
  const m = aberto === 'novo' ? null : aberto;
  return (
    <>
    <div className="space-y-4">
      <Button icone={Plus} onClick={() => setAberto('novo')}>Adicionar pessoa</Button>
      {erro && <Aviso aoRepetir={recarregar}>{erro}</Aviso>}
      {!dados && !erro && <Skeleton linhas={3} />}
      {dados && <Lista>{dados.map((x) => (
        <Linha key={x.user_id}>
          <span className="flex items-center justify-between gap-3">
            <span className="min-w-0"><span className="block truncate font-medium">{x.nome}</span><span className="block truncate text-sm text-ink-muted">{x.email}</span></span>
            <span className="flex items-center gap-2"><Badge tom={x.ativo ? 'marca' : 'neutro'}>{x.ativo ? NOME_PERFIL[x.perfil] : 'Sem acesso'}</Badge>
              {x.email !== eu.email && <Button variante="fantasma" tamanho="sm" onClick={() => setAberto(x)} aria-label={`Editar ${x.nome}`}>Editar</Button>}</span>
          </span>
        </Linha>))}</Lista>}
    </div>
      {aberto && (
        <Formulario titulo={m ? `Acesso de ${m.nome}` : 'Adicionar pessoa'} botao={m ? 'Salvar acesso' : 'Adicionar pessoa'} fechar={() => setAberto(null)} enviar={async (f) => {
          await api(m ? `/equipe/${m.user_id}` : '/equipe', m ? 'PUT' : 'POST', m ? { perfil: f.perfil, ativo: f.ativo === 'sim' } : f);
          setAberto(null);
          void recarregar();
        }}>
          {!m && <>
            <Field rotulo="Nome"><input name="nome" required maxLength={100} /></Field>
            <Field rotulo="E-mail" dica="Libere o mesmo e-mail no Cloudflare Access"><input name="email" type="email" required /></Field>
            <Field rotulo="Senha inicial" dica="Pelo menos 12 caracteres"><input name="senha" type="text" autoComplete="off" required minLength={12} maxLength={72} /></Field>
          </>}
          <Field rotulo="Perfil"><select name="perfil" defaultValue={m?.perfil ?? 'SUPORTE'}>{(Object.keys(PODE) as Perfil[]).map((p) => <option key={p} value={p}>{NOME_PERFIL[p]}: {PODE[p]}</option>)}</select></Field>
          {m && <Field rotulo="Acesso ao painel"><select name="ativo" defaultValue={m.ativo ? 'sim' : 'nao'}><option value="sim">Liberado</option><option value="nao">Bloqueado</option></select></Field>}
        </Formulario>
      )}
    </>
  );
}

function Historico() {
  const [itens, setItens] = useState<Registro[]>([]);
  const [antes, setAntes] = useState('');
  const { dados, erro, carregando, recarregar } = useDados<Registro[]>(`/historico${antes ? `?antes=${encodeURIComponent(antes)}` : ''}`);
  useEffect(() => { if (dados) setItens((a) => [...a, ...dados.filter((d) => !a.some((x) => x.id === d.id))]); }, [dados]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">Cada linha é gravada antes da ação e não pode ser apagada. Se a ação falhar depois, a linha continua aqui.</p>
      {erro && <Aviso aoRepetir={recarregar}>{erro}</Aviso>}
      {!itens.length && !erro && (carregando ? <Skeleton linhas={5} /> : <p className="text-sm text-ink-muted">Nenhuma ação registrada ainda.</p>)}
      {itens.length > 0 && <Lista>{itens.map((r) => (
        <Linha key={r.id}>
          <span className="flex flex-wrap justify-between gap-x-3"><span className="font-medium">{ACAO[r.acao] ?? r.acao}</span><span className="text-sm tabular-nums text-ink-muted">{dataHora(r.created_at)}</span></span>
          <span className="block truncate text-sm text-ink-muted">{r.admin_email}</span>
          <details className="mt-1 text-sm"><summary className="flex min-h-11 cursor-pointer items-center text-ink-muted md:min-h-8">Detalhes</summary><pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-3 font-mono text-xs">{JSON.stringify({ ...(r.alvo_id ? { alvo: r.alvo_id } : {}), ...r.detalhes }, null, 2)}</pre></details>
        </Linha>))}</Lista>}
      {dados?.length === 50 && <Button variante="secundario" carregando={carregando} onClick={() => setAntes(itens[itens.length - 1].created_at)}>Mostrar mais antigas</Button>}
    </div>
  );
}
