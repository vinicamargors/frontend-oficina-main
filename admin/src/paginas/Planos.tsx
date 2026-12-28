import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api, RECURSOS, useDados, type Eu, type Plano } from '../api';
import { Aviso, Badge, Button, Field, formatBRL, numero, Panel, Skeleton, Titulo } from '../ui';
import { Formulario } from './Oficina';

const limite = (n: number | null, nome: string) => (n === null ? `${nome} sem limite` : n === 0 ? `sem ${nome}` : `até ${n} ${nome}`);

export function Planos({ eu }: { eu: Eu }) {
  const { dados, erro, recarregar } = useDados<Plano[]>('/planos');
  const [aberto, setAberto] = useState<Plano | 'novo' | null>(null);
  const edita = eu.perfil === 'SUPER_ADMIN' || eu.perfil === 'FINANCEIRO';
  return (
    <>
      <Titulo acoes={edita && <Button icone={Plus} onClick={() => setAberto('novo')}>Novo plano</Button>}>Planos</Titulo>
      {erro && <Aviso aoRepetir={recarregar}>{erro}</Aviso>}
      {!dados && !erro && <Skeleton linhas={5} />}
      <div className="space-y-3">
        {dados?.map((p) => (
          <Panel key={p.id} as="article" className={p.ativo ? '' : 'opacity-70'}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex flex-wrap items-center gap-2 font-semibold">{p.nome}
                  {!p.ativo && <Badge>Desativado</Badge>}{p.ativo && !p.visivel_publico && <Badge>Interno</Badge>}{p.padrao_onboarding && <Badge tom="marca">Padrão no cadastro</Badge>}
                </h2>
                <p className="mt-1 tabular-nums">{formatBRL(p.valor_mensal)} por mês{p.valor_anual !== null && <span className="text-ink-muted"> ou {formatBRL(p.valor_anual)} por ano</span>}</p>
              </div>
              {edita && <Button variante="secundario" tamanho="sm" onClick={() => setAberto(p)} aria-label={`Editar plano ${p.nome}`}>Editar</Button>}
            </div>
            <p className="mt-2 text-sm text-ink-muted">
              {[limite(p.max_os_mes, 'OS por mês'), limite(p.max_notas_mes, 'notas por mês'), limite(p.max_funcionarios, 'usuários'), `${p.dias_gratis} dias grátis`].join(', ')}.
            </p>
            <p className="mt-1 text-sm text-ink-muted">Inclui: {Object.entries(RECURSOS).filter(([k]) => p.recursos[k]).map(([, n]) => n[0].toLowerCase() + n.slice(1)).join(', ') || 'nenhum recurso extra'}.</p>
          </Panel>
        ))}
      </div>
      {aberto && <EditarPlano p={aberto === 'novo' ? null : aberto} fechar={() => setAberto(null)} pronto={() => { setAberto(null); void recarregar(); }} />}
    </>
  );
}

function EditarPlano({ p, fechar, pronto }: { p: Plano | null; fechar: () => void; pronto: () => void }) {
  const v = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
  return (
    <Formulario titulo={p ? `Editar plano ${p.nome}` : 'Novo plano'} botao={p ? 'Salvar plano' : 'Criar plano'} fechar={fechar} enviar={async (f) => {
      const valores = { valor_mensal: numero(f.valor_mensal), valor_anual: numero(f.valor_anual), dias_gratis: numero(f.dias_gratis), dias_carencia: numero(f.dias_carencia), max_os_mes: numero(f.max_os_mes), max_notas_mes: numero(f.max_notas_mes), max_funcionarios: numero(f.max_funcionarios) };
      if (Object.values(valores).some((n) => Number.isNaN(n))) throw new Error('Use só números nos valores e limites.');
      const d = {
        ...valores, nome: f.nome, descricao: f.descricao || null, ativo: f.ativo === 'sim', visivel_publico: f.publico === 'sim',
        recursos: { ...p?.recursos, ...Object.fromEntries(Object.keys(RECURSOS).map((k) => [k, f[`rec_${k}`] === 'on'])) },
        ...(p ? {} : { slug: f.slug }),
      };
      await api(p ? `/planos/${p.id}` : '/planos', p ? 'PUT' : 'POST', d);
      pronto();
    }}>
      <p className="text-sm text-ink-muted">Limites e recursos valem na hora para quem está no plano. O preço novo vale só para novas assinaturas.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field rotulo="Nome"><input name="nome" required defaultValue={p?.nome} /></Field>
        {!p && <Field rotulo="Código" dica="Letras minúsculas, números e hífen"><input name="slug" required pattern="[a-z0-9\-]{2,50}" /></Field>}
        <Field rotulo="Preço por mês"><input name="valor_mensal" required inputMode="decimal" defaultValue={v(p?.valor_mensal)} /></Field>
        <Field rotulo="Preço por ano"><input name="valor_anual" inputMode="decimal" defaultValue={v(p?.valor_anual)} /></Field>
        <Field rotulo="Dias grátis"><input name="dias_gratis" type="number" min={0} required defaultValue={p?.dias_gratis ?? 30} /></Field>
        <Field rotulo="Dias de carência"><input name="dias_carencia" type="number" min={0} required defaultValue={p?.dias_carencia ?? 5} /></Field>
        <Field rotulo="OS por mês" dica="Vazio = sem limite"><input name="max_os_mes" type="number" min={1} defaultValue={v(p?.max_os_mes)} /></Field>
        <Field rotulo="Notas por mês" dica="Vazio = sem limite, 0 = não inclui"><input name="max_notas_mes" type="number" min={0} defaultValue={p ? v(p.max_notas_mes) : '0'} /></Field>
        <Field rotulo="Usuários" dica="Vazio = sem limite"><input name="max_funcionarios" type="number" min={1} defaultValue={v(p?.max_funcionarios)} /></Field>
        <Field rotulo="Situação"><select name="ativo" defaultValue={p?.ativo === false ? 'nao' : 'sim'}><option value="sim">Ativo</option><option value="nao">Desativado</option></select></Field>
        <Field rotulo="Quem vê"><select name="publico" defaultValue={p?.visivel_publico === false ? 'nao' : 'sim'}><option value="sim">Todas as oficinas</option><option value="nao">Só a equipe</option></select></Field>
      </div>
      <Field rotulo="Descrição"><input name="descricao" defaultValue={p?.descricao ?? ''} /></Field>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Recursos incluídos</legend>
        {Object.entries(RECURSOS).map(([k, n]) => <label key={k} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name={`rec_${k}`} defaultChecked={p?.recursos[k]} className="h-5 w-5" />{n}</label>)}
      </fieldset>
    </Formulario>
  );
}
