import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, UserCheck } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ConviteEquipeInfo } from '../types';
import { Button, CLASSE_CAMPO, Field, Logo, MedidorSenha, ThemeToggle } from '../components/ui';
import { rotuloCargo } from './equipe/auxiliares';

const SOMENTE_LEITURA = `${CLASSE_CAMPO} cursor-default bg-canvas text-ink-muted`;

function formatarTelefone(t: string): string {
  const d = t.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t;
}

// Tela pública aberta pelo link do convite: login com cargo, oficina e telefone fixos; nome e e-mail editáveis.
export function ConviteEquipe({ token }: { token: string }) {
  const { login } = useAuth();
  const [info, setInfo] = useState<ConviteEquipeInfo | null>(null);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Aceitar convite — Mecanify';
    api
      .obterConviteEquipe(token)
      .then((c) => {
        setInfo(c);
        setNome(c.nome);
        setEmail(c.email);
      })
      .catch((e: Error) => setErroLink(e.message || 'Convite inválido, vencido ou já utilizado.'));
  }, [token]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (nome.trim().length < 2) return setErro('Informe seu nome.');
    if (!email.includes('@')) return setErro('Informe um e-mail válido.');
    if (senha.length < 6) return setErro('A senha deve ter no mínimo 6 caracteres.');
    if (senha !== confirmar) return setErro('As senhas não são iguais.');
    setEnviando(true);
    try {
      const r = await api.aceitarConviteEquipe(token, { nome: nome.trim(), email: email.trim(), senha });
      await login(r.email, senha);
      window.location.replace('/'); // limpa o token da URL e abre o app já logado
    } catch (err) {
      setErro((err as Error).message || 'Não foi possível concluir o cadastro.');
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-canvas text-ink">
      <main id="conteudo-principal" className="relative flex min-h-dvh flex-col px-4 pb-8 pt-3 sm:px-8">
        <div className="mx-auto flex w-full max-w-md items-center justify-between pb-4">
          <Logo tamanho={32} legenda />
          <ThemeToggle />
        </div>
        <div className="mx-auto w-full max-w-md rounded-2xl bg-surface p-6 sm:p-8">
          {erroLink ? (
            <div className="flex flex-col gap-4" role="alert">
              <AlertTriangle className="h-8 w-8 text-warning" aria-hidden="true" />
              <h1 className="text-2xl font-semibold tracking-tight">Convite indisponível</h1>
              <p className="text-sm text-ink-muted">{erroLink}</p>
              <Button className="h-12 w-full text-base" onClick={() => window.location.replace('/')}>
                Ir para o login
              </Button>
            </div>
          ) : !info ? (
            <div className="flex items-center justify-center gap-3 py-10 text-ink-muted" aria-live="polite">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Abrindo convite…
            </div>
          ) : (
            <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl font-semibold leading-tight tracking-tight text-balance">
                  Você foi convidado para a equipe
                </h1>
                <p className="text-sm text-ink-muted">
                  Confira seus dados e crie uma senha para entrar no Mecanify.
                </p>
              </div>

              {erro && (
                <div role="alert" aria-live="polite" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
                  {erro}
                </div>
              )}

              <Field rotulo="Oficina">
                <input type="text" readOnly value={info.oficina} className={SOMENTE_LEITURA} />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field rotulo="Cargo">
                  <input type="text" readOnly value={rotuloCargo(info.cargo)} className={SOMENTE_LEITURA} />
                </Field>
                <Field rotulo="Telefone">
                  <input
                    type="text"
                    readOnly
                    value={info.telefone ? formatarTelefone(info.telefone) : '—'}
                    className={`${SOMENTE_LEITURA} tabular-nums`}
                  />
                </Field>
              </div>
              <Field rotulo="Nome">
                <input
                  type="text"
                  autoComplete="name"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className={CLASSE_CAMPO}
                />
              </Field>
              <Field rotulo="E-mail (será seu acesso)">
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com.br"
                  className={CLASSE_CAMPO}
                />
              </Field>
              <Field rotulo="Crie uma senha">
                <div className="relative">
                  <input
                    type={mostrar ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="Mínimo de 6 caracteres"
                    className={`${CLASSE_CAMPO} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrar((v) => !v)}
                    aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-muted"
                  >
                    {mostrar ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </Field>
              <MedidorSenha id="medidor-senha" senha={senha} contexto={{ oficina: info.oficina, nome, email }} />
              <Field rotulo="Repita a senha">
                <input
                  type={mostrar ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmar}
                  onChange={(e) => setConfirmar(e.target.value)}
                  className={CLASSE_CAMPO}
                />
              </Field>
              <Button type="submit" className="h-12 w-full text-base" icone={UserCheck} carregando={enviando}>
                {enviando ? 'Criando acesso…' : 'Entrar na equipe'}
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
