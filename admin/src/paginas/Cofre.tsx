import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, useDados, type Servidor } from '../api';
import { SEM_SINAL_S } from '../pendencias';
import { Aviso, Badge, Button, CLASSE_CAMPO, dataHora, Field, Folha, Linha, Lista, Skeleton } from '../ui';
import { Formulario } from './Oficina';

interface Variavel { nome: string; mascara: string; vazia: boolean; grupo: string; aberta?: boolean; essencial?: boolean; aviso?: string }
interface DadosCofre { versao: number; variaveis: Variavel[]; disponiveis: string[] }
interface Versao { numero: number; em: string; atual: boolean }

const GRUPOS = ['Banco', 'Servidor', 'Backup', 'IA e bot', 'Cobrança', 'Notas fiscais', 'E-mail', 'Outros'];
const SEGUNDOS = 30;

export function Cofre() {
  const { dados, erro, recarregar } = useDados<DadosCofre>('/cofre');
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState<Variavel | 'nova' | null>(null);
  const [verVersoes, setVerVersoes] = useState(false);
  const [salvo, setSalvo] = useState('');

  if (!dados) return erro ? <Aviso aoRepetir={recarregar}>{erro}</Aviso> : <Skeleton linhas={6} />;
  const t = busca.trim().toLowerCase();
  const lista = dados.variaveis.filter((v) => v.nome.toLowerCase().includes(t));
  const pronto = (m: string) => { setAberta(null); setVerVersoes(false); setSalvo(m); void recarregar(); };

  // As folhas ficam fora do space-y: a margem dele as tiraria do rodapé no celular.
  return (
    <>
    <div className="space-y-5">
      {erro && <Aviso aoRepetir={recarregar}>{erro}</Aviso>}
      {salvo && <Aplicar texto={salvo} fechar={() => setSalvo('')} />}
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Buscar no cofre" placeholder="Buscar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} className={`${CLASSE_CAMPO} sm:w-64`} />
        <Button icone={Plus} onClick={() => setAberta('nova')} disabled={!dados.disponiveis.length}>Adicionar</Button>
        <Button variante="secundario" onClick={() => setVerVersoes(true)}>Versões anteriores</Button>
      </div>
      {!lista.length && <p className="text-sm text-ink-muted">Nada no cofre com esse nome.</p>}
      {GRUPOS.map((g) => {
        const itens = lista.filter((v) => v.grupo === g);
        return itens.length ? (
          <section key={g}>
            <h2 className="mb-2 font-semibold">{g}</h2>
            <Lista>{itens.map((v) => (
              <Linha key={v.nome} aoClicar={() => setAberta(v)}>
                <span className="block break-all font-mono text-sm">{v.nome}</span>
                <span className="block truncate text-sm text-ink-muted">{v.vazia ? 'Vazia' : v.mascara}</span>
              </Linha>))}</Lista>
          </section>
        ) : null;
      })}
    </div>
      {aberta === 'nova' && <Nova d={dados} fechar={() => setAberta(null)} pronto={pronto} />}
      {aberta && aberta !== 'nova' && <Detalhe v={aberta} versao={dados.versao} fechar={() => setAberta(null)} pronto={pronto} />}
      {verVersoes && <Versoes fechar={() => setVerVersoes(false)} pronto={pronto} />}
    </>
  );
}

/** Depois de gravar: a VM pega sozinha em até 3 minutos, ou agora por este botão. */
function Aplicar({ texto, fechar }: { texto: string; fechar: () => void }) {
  const servidores = useDados<{ vms: Servidor[] }>('/servidores');
  const [estado, setEstado] = useState<'parado' | 'indo' | 'foi'>('parado');
  const [erro, setErro] = useState('');
  const vivos = (servidores.dados?.vms ?? []).filter((v) => v.sinal_s <= SEM_SINAL_S);
  const aplicar = async () => {
    setEstado('indo');
    setErro('');
    try {
      await api(`/servidores/${encodeURIComponent(vivos[0].nome)}/pedidos`, 'POST', { acao: 'atualizar', alvo: null });
      setEstado('foi');
    } catch (e) {
      setErro((e as Error).message);
      setEstado('parado');
    }
  };
  return (
    <div role="status" className="space-y-3 rounded-lg bg-surface p-4 text-sm">
      <p><span className="font-medium">{texto}</span> {estado === 'foi' ? 'O servidor está aplicando. Acompanhe na aba Servidores.' : 'O servidor aplica sozinho em até 3 minutos e reinicia a API, que fica fora do ar por alguns segundos.'}</p>
      {erro && <Aviso>{erro}</Aviso>}
      <div className="flex gap-2">
        {estado !== 'foi' && vivos.length === 1 && <Button tamanho="sm" variante="secundario" carregando={estado === 'indo'} onClick={() => void aplicar()}>Aplicar agora</Button>}
        <Button tamanho="sm" variante="fantasma" onClick={fechar}>Fechar aviso</Button>
      </div>
    </div>
  );
}

function Detalhe({ v, versao, fechar, pronto }: { v: Variavel; versao: number; fechar: () => void; pronto: (m: string) => void }) {
  const [valor, setValor] = useState<string | null>(null);
  const [resta, setResta] = useState(0);
  const [modo, setModo] = useState<'ver' | 'trocar' | 'remover'>('ver');
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const visivel = valor !== null;

  // Some sozinho depois de 30 s, ou assim que a tela sai da frente.
  useEffect(() => {
    if (!visivel) return;
    const fim = Date.now() + SEGUNDOS * 1000;
    const esconder = () => { setValor(null); setCopiado(false); };
    const t = setInterval(() => { const s = Math.ceil((fim - Date.now()) / 1000); if (s <= 0) esconder(); else setResta(s); }, 500);
    const saiu = () => { if (document.hidden) esconder(); };
    setResta(SEGUNDOS);
    document.addEventListener('visibilitychange', saiu);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', saiu); };
  }, [visivel]);

  const revelar = async () => {
    setIndo(true);
    setErro('');
    try { setValor((await api<{ valor: string }>(`/cofre/${v.nome}/revelar`, 'POST', {})).valor); } catch (e) { setErro((e as Error).message); } finally { setIndo(false); }
  };

  if (modo === 'trocar') return (
    <Formulario titulo={`Trocar ${v.nome}`} botao="Trocar valor" perigo={v.essencial} fechar={() => setModo('ver')} enviar={async (f) => {
      await api(`/cofre/${v.nome}`, 'PUT', { valor: f.valor, versao });
      pronto(`${v.nome} trocada.`);
    }}>
      {v.aviso && <Aviso>{v.aviso}</Aviso>}
      <Field rotulo="Valor novo" dica="O valor antigo continua em Versões anteriores"><input name="valor" required autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} defaultValue={v.aberta ? v.mascara : ''} className="font-mono" /></Field>
    </Formulario>
  );
  if (modo === 'remover') return (
    <Formulario titulo={`Remover ${v.nome}?`} botao="Remover do cofre" perigo fechar={() => setModo('ver')} enviar={async () => {
      await api(`/cofre/${v.nome}`, 'PUT', { valor: null, versao });
      pronto(`${v.nome} removida.`);
    }}>
      <p className="text-sm text-ink-muted">{/_TAG$/.test(v.nome) ? 'O servidor volta a usar a versão mais nova da main.' : 'O que depende dela para de funcionar. O valor continua em Versões anteriores.'}</p>
    </Formulario>
  );
  return (
    <Folha aberto titulo={v.nome} aoCancelar={fechar}>
      <p className="max-h-60 select-all overflow-y-auto break-all rounded-lg bg-muted p-3 font-mono text-sm">{v.vazia ? 'Vazia' : valor ?? v.mascara}</p>
      {visivel && <p className="text-sm text-ink-muted" aria-live="off">Some em {resta} segundos</p>}
      {v.aviso && <p className="text-sm text-ink-muted">{v.aviso}</p>}
      {erro && <Aviso>{erro}</Aviso>}
      <div className="flex flex-wrap gap-2">
        {!v.aberta && !v.vazia && (visivel
          ? <Button variante="secundario" onClick={() => void navigator.clipboard.writeText(valor).then(() => setCopiado(true))}>{copiado ? 'Copiado' : 'Copiar'}</Button>
          : <Button variante="secundario" carregando={indo} onClick={() => void revelar()}>Mostrar valor</Button>)}
        <Button onClick={() => { setValor(null); setModo('trocar'); }}>Trocar</Button>
        {!v.essencial && <Button variante="fantasma" onClick={() => { setValor(null); setModo('remover'); }}>Remover</Button>}
        <Button variante="fantasma" onClick={fechar}>Fechar</Button>
      </div>
      {!v.aberta && <p className="text-sm text-ink-muted">Mostrar o valor fica registrado no Histórico.</p>}
    </Folha>
  );
}

function Nova({ d, fechar, pronto }: { d: DadosCofre; fechar: () => void; pronto: (m: string) => void }) {
  return (
    <Formulario titulo="Adicionar ao cofre" botao="Adicionar ao cofre" fechar={fechar} enviar={async (f) => {
      await api(`/cofre/${f.nome}`, 'PUT', { valor: f.valor, versao: d.versao });
      pronto(`${f.nome} adicionada.`);
    }}>
      <Field rotulo="Variável" dica="Só as que o Mecanify usa"><select name="nome">{d.disponiveis.map((n) => <option key={n}>{n}</option>)}</select></Field>
      <Field rotulo="Valor"><input name="valor" required autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono" /></Field>
    </Formulario>
  );
}

const MUDANCA = { muda: 'volta ao valor antigo', volta: 'reaparece', some: 'é removida' };

function Versoes({ fechar, pronto }: { fechar: () => void; pronto: (m: string) => void }) {
  const { dados, erro, recarregar } = useDados<Versao[]>('/cofre/versoes');
  const [n, setN] = useState<number | null>(null);
  const dif = useDados<{ versao: number; mudancas: { nome: string; tipo: keyof typeof MUDANCA }[] }>(n === null ? null : `/cofre/versoes/${n}`);
  if (n !== null && dif.dados) return (
    <Formulario titulo={`Voltar para a versão ${n}?`} botao="Voltar para esta versão" perigo fechar={() => setN(null)} enviar={async () => {
      await api(`/cofre/versoes/${n}/voltar`, 'POST', { versao: dif.dados!.versao });
      pronto(`Cofre de volta à versão ${n}.`);
    }}>
      {dif.dados.mudancas.length ? (
        <><p className="text-sm text-ink-muted">O cofre inteiro volta. Em relação a hoje:</p>
          <ul className="space-y-1 text-sm">{dif.dados.mudancas.map((m) => <li key={m.nome}><span className="break-all font-mono">{m.nome}</span> {MUDANCA[m.tipo]}</li>)}</ul></>
      ) : <p className="text-sm text-ink-muted">Os valores são iguais aos de hoje.</p>}
    </Formulario>
  );
  return (
    <Folha aberto titulo="Versões do cofre" aoCancelar={fechar} tamanho="lg">
      {(erro || dif.erro) && <Aviso aoRepetir={dif.erro ? () => { setN(null); } : recarregar}>{dif.erro ?? erro}</Aviso>}
      {!dados && !erro && <Skeleton linhas={4} />}
      {dados && <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto">{dados.map((v) => (
        <li key={v.numero} className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm">
          <span>Versão {v.numero} <span className="text-ink-muted">de {dataHora(v.em)}</span></span>
          {v.atual ? <Badge tom="sucesso">Em uso</Badge> : <Button variante="secundario" tamanho="sm" carregando={n === v.numero && !dif.erro} onClick={() => setN(v.numero)} aria-label={`Comparar versão ${v.numero}`}>Comparar</Button>}
        </li>))}</ul>}
      <div className="flex justify-end"><Button variante="fantasma" onClick={fechar}>Fechar</Button></div>
    </Folha>
  );
}
