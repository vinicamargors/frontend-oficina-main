import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Database, House, LogOut, Server, Tag, Users, type LucideIcon } from 'lucide-react';
import { Logo } from '../../src/components/ui/Logo';
import { ThemeToggle } from '../../src/components/ui/ThemeToggle';
import { api, ErroApi, iniciar, NOME_PERFIL, type Eu, type Perfil } from './api';
import { Aviso, Button, Field, Skeleton } from './ui';
import { Inicio } from './paginas/Inicio';
import { Oficinas } from './paginas/Oficinas';
import { Oficina } from './paginas/Oficina';
import { Planos } from './paginas/Planos';
import { Banco } from './paginas/Banco';
import { Servidores } from './paginas/Servidores';
import { Equipe } from './paginas/Equipe';

const MENU: { id: string; rotulo: string; icone: LucideIcon; so?: Perfil[] }[] = [
  { id: 'inicio', rotulo: 'Início', icone: House },
  { id: 'oficinas', rotulo: 'Oficinas', icone: Building2 },
  { id: 'planos', rotulo: 'Planos', icone: Tag },
  { id: 'servidor', rotulo: 'Servidor', icone: Server, so: ['SUPER_ADMIN'] },
  { id: 'banco', rotulo: 'Banco', icone: Database, so: ['SUPER_ADMIN'] },
  { id: 'equipe', rotulo: 'Equipe', icone: Users, so: ['SUPER_ADMIN'] },
];

const lerRota = () => window.location.hash.replace(/^#\/?/, '').split('/');

export function App() {
  const [eu, setEu] = useState<Eu | null>(null);
  const [fase, setFase] = useState<'carregando' | 'login' | 'dentro' | 'erro'>('carregando');
  const [erro, setErro] = useState('');

  const entrar = useCallback(async () => {
    try {
      const sb = await iniciar();
      if (!(await sb.auth.getSession()).data.session) return setFase('login');
      setEu(await api<Eu>('/me'));
      setFase('dentro');
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return setFase('login');
      setErro((e as Error).message);
      setFase('erro');
    }
  }, []);
  useEffect(() => { void entrar(); }, [entrar]);

  const sair = async () => {
    await (await iniciar()).auth.signOut({ scope: 'local' }).catch(() => undefined);
    setEu(null);
    setFase('login');
  };

  if (fase === 'dentro' && eu) return <Casca eu={eu} sair={sair} />;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-5 py-10">
      <Logo tamanho={36} />
      {fase === 'carregando' && <Skeleton linhas={3} />}
      {fase === 'erro' && (
        <>
          <Aviso aoRepetir={() => { setFase('carregando'); void entrar(); }}>{erro}</Aviso>
          <Button variante="secundario" onClick={sair}>Entrar com outra conta</Button>
        </>
      )}
      {fase === 'login' && <Login aoEntrar={entrar} />}
    </main>
  );
}

function Login({ aoEntrar }: { aoEntrar: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setIndo(true);
    setErro('');
    try {
      const { error } = await (await iniciar()).auth.signInWithPassword({ email, password: senha });
      if (error) setErro(error.status === 400 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar agora. Tente de novo.');
      else await aoEntrar();
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setIndo(false);
    }
  };
  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <div>
        <h1 className="text-[1.375rem] font-semibold">Painel da equipe</h1>
        <p className="mt-1 text-sm text-ink-muted">Entre com sua conta do Mecanify.</p>
      </div>
      <Field rotulo="E-mail"><input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field rotulo="Senha"><input type="password" required autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Field>
      {erro && <Aviso>{erro}</Aviso>}
      <Button type="submit" carregando={indo}>Entrar</Button>
    </form>
  );
}

function Casca({ eu, sair }: { eu: Eu; sair: () => void }) {
  const [rota, setRota] = useState(lerRota);
  useEffect(() => {
    const mudou = () => { setRota(lerRota()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', mudou);
    return () => window.removeEventListener('hashchange', mudou);
  }, []);
  const menu = MENU.filter((i) => !i.so || i.so.includes(eu.perfil));
  const aba = menu.find((i) => i.id === rota[0])?.id ?? 'inicio';
  const rotulo = MENU.find((i) => i.id === aba)!.rotulo;
  useEffect(() => { document.title = `${rotulo} · Mecanify Admin`; }, [rotulo]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col md:flex-row">
      <header className="flex items-center justify-between px-4 pt-4 md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:gap-8 md:py-6">
        <Logo tamanho={26} className="md:px-3" />
        <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:static md:flex-col md:gap-1 md:border-0 md:bg-transparent md:p-0">
          {menu.map(({ id, rotulo: r, icone: Icone }) => (
            <a
              key={id}
              href={`#/${id}`}
              aria-current={aba === id ? 'page' : undefined}
              className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand md:min-h-10 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-sm ${aba === id ? 'text-brand-ink md:bg-surface md:text-ink' : 'text-ink-muted hover:text-ink'}`}
            >
              <Icone size={19} aria-hidden="true" className={aba === id ? 'text-brand-ink' : ''} />
              {r}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1 md:mt-auto md:px-3">
          <div className="hidden min-w-0 flex-1 md:block">
            <p className="truncate text-sm font-medium">{eu.nome}</p>
            <p className="text-xs text-ink-muted">{NOME_PERFIL[eu.perfil]}</p>
          </div>
          <ThemeToggle />
          <button type="button" onClick={sair} aria-label="Sair" className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-muted hover:text-ink"><LogOut size={18} aria-hidden="true" /></button>
        </div>
      </header>
      <main className="min-w-0 flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-12">
        {aba === 'inicio' && <Inicio eu={eu} />}
        {aba === 'oficinas' && (rota[1] ? <Oficina key={rota[1]} id={rota[1]} eu={eu} /> : <Oficinas eu={eu} />)}
        {aba === 'planos' && <Planos eu={eu} />}
        {aba === 'servidor' && <Servidores />}
        {aba === 'banco' && <Banco />}
        {aba === 'equipe' && <Equipe eu={eu} />}
      </main>
    </div>
  );
}
