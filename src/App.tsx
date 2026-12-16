import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TourProvider } from './tour/TourProvider';
import { AjudaPage } from './ajuda/AjudaPage';
import { Login } from './pages/Login';
import { DashboardOperacional } from './pages/DashboardOperacional';
import { OrdensServico } from './pages/OrdensServico';
import { ClientesVeiculos } from './pages/ClientesVeiculos';
import { Estoque } from './pages/Estoque';
import { Financeiro } from './pages/Financeiro';
import { Equipe } from './pages/Equipe';
import { Oficina } from './pages/Oficina';
import { Agenda } from './pages/Agenda';
import { Onboarding } from './pages/Onboarding';
import { AssinaturasAdmin } from './pages/AssinaturasAdmin';
import { CheckoutAssinatura } from './pages/CheckoutAssinatura';
import { AvaliacaoPublicaOS } from './pages/AvaliacaoPublicaOS';
import { ContadorNovos, useNovosAgenda } from './components/AvisoAgenda';
import { AgendamentoPublico } from './pages/AgendamentoPublico';
import { ModoTV } from './pages/ModoTV';
import { ContadorPublico } from './pages/ContadorPublico';
import { ConviteEquipe } from './pages/ConviteEquipe';
import { NotasFiscais } from './pages/NotasFiscais';
import { api } from './api/client';
import { AssinaturaResumo, CicloAssinatura, Empresa, FiltroOSInicial, RegistroPonto, StatusOS } from './types';
import { Button, Logo, ThemeToggle } from './components/ui';
import { Folha } from './components/Folha';
import { FolhaPonto } from './components/FolhaPonto';
import { LembretePontoToast, usuarioBatePonto } from './components/LembretePontoToast';
import {
  AlertTriangle,
  CreditCard,
  Ellipsis,
  LayoutDashboard,
  ClipboardList,
  Users,
  Package,
  DollarSign,
  LogOut,
  Building2,
  UserCheck,
  CircleHelp,
  Clock,
  Receipt,
} from 'lucide-react';

type NavTab =
  | 'patio'
  | 'agenda'
  | 'os'
  | 'veiculos'
  | 'clientes'
  | 'estoque'
  | 'financeiro'
  | 'fiscal'
  | 'equipe'
  | 'oficina'
  | 'assinaturas'
  | 'checkout'
  | 'ajuda';

const ROTULO_CARGO: Record<string, string> = {
  DONO: 'Dono',
  ATENDENTE: 'Atendente',
  MECANICO: 'Mecânico',
  FINANCEIRO: 'Financeiro',
  master: 'Master',
};

function AppShell() {
  const { user, loading, isAuthenticated, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'sucesso' && params.get('session_id')) return 'checkout';
    const t = params.get('tab') as NavTab;
    return t || 'patio';
  });

  const [filtroOS, setFiltroOS] = useState<FiltroOSInicial | undefined>();
  const [statusFilter, setStatusFilter] = useState<StatusOS | undefined>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('status') as StatusOS) || undefined;
  });

  // Dia clicado na prévia do Radar; vale só até sair da Agenda.
  const [agendaDia, setAgendaDia] = useState<string | undefined>();
  const [onboardingFeito, setOnboardingFeito] = useState(false);
  useEffect(() => {
    if (activeTab !== 'agenda') setAgendaDia(undefined);
  }, [activeTab]);
  const [selectedOsId, setSelectedOsId] = useState<string | undefined>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('osId') || undefined;
  });

  const [estoqueCriticoInicial, setEstoqueCriticoInicial] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('critico') === '1';
  });

  const [checkoutPlano, setCheckoutPlano] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('plano') || 'pro';
  });

  const [checkoutCiclo, setCheckoutCiclo] = useState<CicloAssinatura>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('ciclo') === 'MENSAL' ? 'MENSAL' : 'ANUAL';
  });

  const [maisAberto, setMaisAberto] = useState(false);
  const [pontoAberto, setPontoAberto] = useState(false);
  const [tipoPontoInicial, setTipoPontoInicial] = useState<RegistroPonto['tipo']>('ENTRADA');
  const [barra, setBarra] = useState<HTMLElement | null>(null);
  const folhaRef = useRef<HTMLDivElement>(null);
  const maisBtnRef = useRef<HTMLButtonElement>(null);
  const [alturaBarra, setAlturaBarra] = useState(0);

  // Mede a barra inferior (varia com a área segura do aparelho e ao girar/redimensionar): a folha "Mais" e as barras de ação das
  // telas se encaixam logo acima dela pela variável --barra-inferior-h (0 no desktop, onde a barra some).
  useLayoutEffect(() => {
    if (!barra) return;
    const medir = () => setAlturaBarra(barra.offsetHeight);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(medir);
    obs.observe(barra, { box: 'border-box' });
    return () => obs.disconnect();
  }, [barra]);

  // Foco entra na folha ao abrir e volta para o botão "Mais" ao fechar.
  useEffect(() => {
    if (!maisAberto) return;
    const botao = maisBtnRef.current;
    folhaRef.current?.querySelector<HTMLElement>('button, select')?.focus();
    return () => botao?.focus();
  }, [maisAberto]);

  useEffect(() => {
    if (!maisAberto) return;
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMaisAberto(false);
    };
    window.addEventListener('keydown', aoTecla);
    return () => window.removeEventListener('keydown', aoTecla);
  }, [maisAberto]);

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [selectedEmpresaId, setSelectedEmpresaId] = useState<string>(
    () => localStorage.getItem('autotec_tenant_id') || ''
  );

  const isMaster = user?.cargo === 'master';
  const canSeeFinanceiro =
    user?.cargo === 'DONO' || user?.cargo === 'FINANCEIRO' || isMaster;
  const canSeeConfig = user?.cargo === 'DONO' || isMaster;

  const effectiveEmpresaId = isMaster
    ? selectedEmpresaId || user?.empresa_id || ''
    : user?.empresa_id || '';
  const novosAgenda = useNovosAgenda(isAuthenticated ? effectiveEmpresaId : '', activeTab === 'agenda');
  const canSeePlano = canSeeFinanceiro;
  const [resumoAssinatura, setResumoAssinatura] = useState<AssinaturaResumo | null>(null);

  // Depende do id, não do objeto: o refresh de token troca `user` por outro igual e refaria tudo
  const userId = user?.id;
  const userEmpresaId = user?.empresa_id;
  // Só no login (userId/empresa mudam): trocar de aba ou de oficina não rebusca a lista
  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    api
      .getEmpresas(userEmpresaId || undefined)
      .then((lista) => {
        setEmpresas(lista);
        if (lista.length > 0 && !localStorage.getItem('autotec_tenant_id')) {
          const idInicial = userEmpresaId || lista[0].id;
          setSelectedEmpresaId((atual) => atual || idInicial);
          localStorage.setItem('autotec_tenant_id', idInicial);
        }
      })
      .catch(console.error);
  }, [isAuthenticated, userId, userEmpresaId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    document.title = 'Mecanify — Gestão de oficina';
    const url = new URL(window.location.href);
    const modo = url.searchParams.get('modo');
    if (modo === 'login' || modo === 'cadastro' || modo === 'recuperar' || modo === 'nova-senha') {
      url.searchParams.delete('modo');
      window.history.replaceState({}, '', url.toString());
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) return;

    // Trava de segurança: redireciona para pátio se o cargo não puder acessar a aba atual
    if (activeTab === 'equipe' && !canSeeConfig) {
      setActiveTab('patio');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'patio');
      window.history.replaceState({}, '', url.toString());
    } else if (activeTab === 'oficina' && !canSeeConfig && !canSeePlano) {
      setActiveTab('patio');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'patio');
      window.history.replaceState({}, '', url.toString());
    } else if (activeTab === 'financeiro' && !canSeeFinanceiro) {
      setActiveTab('patio');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'patio');
      window.history.replaceState({}, '', url.toString());
    } else if (activeTab === 'fiscal' && user?.cargo === 'MECANICO') {
      setActiveTab('patio');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'patio');
      window.history.replaceState({}, '', url.toString());
    } else if (activeTab === 'assinaturas' && !isMaster) {
      setActiveTab('patio');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'patio');
      window.history.replaceState({}, '', url.toString());
    } else if (activeTab === 'checkout' && !canSeePlano && !isMaster) {
      setActiveTab('patio');
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'patio');
      url.searchParams.delete('plano');
      url.searchParams.delete('ciclo');
      window.history.replaceState({}, '', url.toString());
    }
  }, [isAuthenticated, userId, activeTab, canSeeConfig, canSeePlano, canSeeFinanceiro, isMaster]);

  useEffect(() => {
    if (!isAuthenticated || !effectiveEmpresaId || !canSeePlano || isMaster) {
      setResumoAssinatura(null);
      return;
    }
    api
      .obterAssinatura(effectiveEmpresaId)
      .then((res) => setResumoAssinatura(res.assinatura))
      .catch(() => {});
  }, [isAuthenticated, effectiveEmpresaId, canSeePlano, isMaster]);

  // Dados da Oficina com alterações não salvas: trocar de tela ou de oficina pergunta antes de descartar
  const oficinaSuja = useRef(false);
  // Pedidos de navegação vindos de componentes fundos (botão "?" do cabeçalho)
  const navegarRef = useRef<((id: NavTab, guia?: string) => void) | null>(null);
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<{ tab: NavTab; guia?: string }>).detail;
      navegarRef.current?.(d.tab, d.guia);
    };
    window.addEventListener('mecanify:navegar', f);
    return () => window.removeEventListener('mecanify:navegar', f);
  }, []);
  const aoMudarSujoOficina = useCallback((sujo: boolean) => {
    oficinaSuja.current = sujo;
  }, []);
  const [saidaPendente, setSaidaPendente] = useState<(() => void) | null>(null);
  const protegerSaida = (acao: () => void) => {
    if (oficinaSuja.current) setSaidaPendente(() => acao);
    else acao();
  };

  const handleNavigateTab = (
    tab: string,
    status?: StatusOS,
    osId?: string,
    substituir = false,
    guia?: string,
    critico?: boolean,
    filtroOS?: FiltroOSInicial
  ) => {
    let nextTab = (tab as NavTab) || 'patio';

    // Impede navegação indevida por perfil
    if (nextTab === 'equipe' && !canSeeConfig) {
      nextTab = 'patio';
    }
    if (nextTab === 'oficina' && !canSeeConfig && !canSeePlano) {
      nextTab = 'patio';
    }
    if (nextTab === 'financeiro' && !canSeeFinanceiro) {
      nextTab = 'patio';
    }
    if (nextTab === 'assinaturas' && !isMaster) {
      nextTab = 'patio';
    }
    if (nextTab === 'checkout' && !canSeePlano && !isMaster) {
      nextTab = 'patio';
    }

    setActiveTab(nextTab);
    setStatusFilter(status);
    setFiltroOS(nextTab === 'os' ? filtroOS : undefined);
    setSelectedOsId(osId);
    setEstoqueCriticoInicial(Boolean(critico && nextTab === 'estoque'));

    const url = new URL(window.location.href);
    url.searchParams.delete('modo');
    url.searchParams.delete('guia');
    if (nextTab !== 'checkout') {
      url.searchParams.delete('plano');
      url.searchParams.delete('ciclo');
      url.searchParams.delete('checkout');
      url.searchParams.delete('session_id');
    }
    if (guia && nextTab === 'oficina') {
      url.searchParams.set('secao', guia);
    } else {
      url.searchParams.delete('secao');
    }
    if (guia && nextTab === 'ajuda') url.searchParams.set('guia', guia);
    url.searchParams.set('tab', nextTab);
    if (status) {
      url.searchParams.set('status', status);
    } else {
      url.searchParams.delete('status');
    }
    if (osId) {
      url.searchParams.set('osId', osId);
    } else {
      url.searchParams.delete('osId');
    }
    if (critico && nextTab === 'estoque') {
      url.searchParams.set('critico', '1');
    } else {
      url.searchParams.delete('critico');
    }
    // `substituir`: a tela que sai deixou uma entrada extra no histórico (formulário sujo); a nova tela fica no lugar dela
    if (substituir) window.history.replaceState({}, '', url.toString());
    else window.history.pushState({}, '', url.toString());
    // a Ajuda guarda o guia aberto em estado próprio: avisa que a URL mudou
    if (nextTab === 'ajuda') window.dispatchEvent(new PopStateEvent('popstate'));
  };

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveTab((params.get('tab') as NavTab) || 'patio');
      setStatusFilter((params.get('status') as StatusOS) || undefined);
      setSelectedOsId(params.get('osId') || undefined);
      setEstoqueCriticoInicial(params.get('critico') === '1');
      setCheckoutPlano(params.get('plano') || 'pro');
      setCheckoutCiclo(params.get('ciclo') === 'MENSAL' ? 'MENSAL' : 'ANUAL');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Saiu da conta descartando a Oficina suja: já desmontada (sem o "voltar" dela), tira a entrada extra do histórico
  const desfazerEntradaExtraAoSair = useRef(false);
  useEffect(() => {
    if (isAuthenticated || !desfazerEntradaExtraAoSair.current) return;
    desfazerEntradaExtraAoSair.current = false;
    window.history.go(-1);
  }, [isAuthenticated]);

  const searchParams = new URLSearchParams(window.location.search);
  const modoPublico = searchParams.get('modo');
  const tokenPublico = searchParams.get('token');

  // a TV abre app.mecanify.com.br/tv (sem login) e pareia por código
  if (window.location.pathname.replace(/\/+$/, '') === '/tv') {
    return <ModoTV />;
  }
  if (modoPublico === 'agendar' && searchParams.get('oficina')) {
    return <AgendamentoPublico slug={searchParams.get('oficina')!} />;
  }
  if (modoPublico === 'avaliar' && tokenPublico) {
    return <AvaliacaoPublicaOS token={tokenPublico} />;
  }
  if (modoPublico === 'convite' && tokenPublico) {
    return <ConviteEquipe token={tokenPublico} />;
  }
  if (modoPublico === 'contador' && tokenPublico) {
    return <ContadorPublico token={tokenPublico} />;
  }

  if (loading) {
    return (
      <div className="min-h-dvh w-full bg-canvas text-ink flex flex-col items-center justify-center p-6 gap-4">
        <Logo tamanho={40} />
        <div className="flex items-center gap-3 text-lg font-semibold">
          <progress aria-label="Carregando" className="loading-spinner" />
          <span>Abrindo Mecanify…</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Login />;
  }

  const navItems: {
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    visible: boolean;
  }[] = [
    {
      id: 'patio',
      label: 'Radar do pátio',
      shortLabel: 'Pátio',
      icon: LayoutDashboard,
      visible: true,
    },
    {
      id: 'os',
      label: 'Ordens de serviço',
      shortLabel: 'Ordens',
      icon: ClipboardList,
      visible: true,
    },
    {
      id: 'clientes',
      label: 'Clientes & veículos',
      shortLabel: 'Clientes',
      icon: Users,
      visible: true,
    },
    {
      id: 'estoque',
      label: 'Estoque de peças',
      shortLabel: 'Estoque',
      icon: Package,
      visible: true,
    },
    {
      id: 'financeiro',
      label: 'Caixa & financeiro',
      shortLabel: 'Caixa',
      icon: DollarSign,
      visible: canSeeFinanceiro,
    },
    {
      id: 'fiscal',
      label: 'Notas fiscais',
      shortLabel: 'Notas',
      icon: Receipt,
      visible: user.cargo !== 'MECANICO',
    },
    {
      id: 'equipe',
      label: 'Equipe & RH',
      shortLabel: 'Equipe',
      icon: UserCheck,
      visible: canSeeConfig,
    },
    {
      id: 'oficina',
      label: user.cargo === 'FINANCEIRO' ? 'Plano e assinatura' : 'Dados da oficina',
      shortLabel: user.cargo === 'FINANCEIRO' ? 'Plano' : 'Oficina',
      icon: Building2,
      visible: canSeeConfig || canSeePlano,
    },
    {
      id: 'assinaturas',
      label: 'Assinaturas',
      shortLabel: 'Planos',
      icon: CreditCard,
      visible: isMaster,
    },
    {
      id: 'ajuda',
      label: 'Ajuda',
      shortLabel: 'Ajuda',
      icon: CircleHelp,
      visible: true,
    },
  ];

  const visibleNav = navItems.filter((item) => item.visible);
  const empresaAtual = empresas.find((e) => e.id === effectiveEmpresaId);
  const cargoLegivel = ROTULO_CARGO[user.cargo] ?? user.cargo;
  const principaisMobile = visibleNav.slice(0, 4);
  const extrasMobile = visibleNav.slice(4);
  const abaNoExtra = extrasMobile.some((i) => i.id === activeTab);

  const irPara = (id: NavTab, guia?: string) => {
    setMaisAberto(false);
    if (oficinaSuja.current && id === activeTab) return;
    // Descartar com o formulário sujo: a entrada extra que a Oficina deixou no histórico vira a da nova tela
    protegerSaida(() => handleNavigateTab(id, undefined, undefined, oficinaSuja.current, guia));
  };
  navegarRef.current = irPara;

  const sair = () => {
    setMaisAberto(false);
    protegerSaida(() => {
      desfazerEntradaExtraAoSair.current = oficinaSuja.current;
      logout().catch(() => {
        desfazerEntradaExtraAoSair.current = false;
      });
    });
  };

  const seletorMaster = (idSeletor: string) =>
    isMaster && empresas.length > 0 ? (
      <div className="space-y-1.5">
        <label htmlFor={idSeletor} className="flex items-center gap-2 text-xs font-medium text-ink-muted">
          <Building2 size={14} aria-hidden="true" />
          <span>Oficina (Master)</span>
        </label>
        <select
          id={idSeletor}
          value={effectiveEmpresaId}
          onChange={(e) => {
            const id = e.target.value;
            protegerSaida(() => {
              setSelectedEmpresaId(id);
              localStorage.setItem('autotec_tenant_id', id);
            });
          }}
          className="w-full h-10 min-h-11 md:min-h-10 px-3 rounded-lg bg-surface border border-line-strong text-ink text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {empresas.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.nome_fantasia}
            </option>
          ))}
        </select>
      </div>
    ) : null;

  const irParaCheckout = (planoSlug: string, ciclo: CicloAssinatura) => {
    protegerSaida(() => {
      setCheckoutPlano(planoSlug);
      setCheckoutCiclo(ciclo);
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'checkout');
      url.searchParams.set('plano', planoSlug);
      url.searchParams.set('ciclo', ciclo);
      url.searchParams.delete('status');
      url.searchParams.delete('osId');
      url.searchParams.delete('critico');
      url.searchParams.delete('guia');
      url.searchParams.delete('secao');
      if (oficinaSuja.current) window.history.replaceState({}, '', url.toString());
      else window.history.pushState({}, '', url.toString());
      setActiveTab('checkout');
    });
  };

  // Oficina recém-cadastrada: o dono responde o onboarding antes de ver o sistema (oficinas existentes nunca passam por aqui).
  if (user.cargo === 'DONO' && user.onboarding_pendente && !onboardingFeito && user.empresa_id) {
    return (
      <Onboarding
        empresaId={user.empresa_id}
        aoConcluir={(destino) => {
          setOnboardingFeito(true);
          handleNavigateTab(destino ?? 'patio');
        }}
      />
    );
  }

  if (activeTab === 'checkout' && (canSeePlano || isMaster) && effectiveEmpresaId) {
    return (
      <CheckoutAssinatura
        empresaId={effectiveEmpresaId}
        empresa={empresaAtual || null}
        planoInicial={checkoutPlano}
        cicloInicial={checkoutCiclo}
        aoVoltar={() => handleNavigateTab('oficina', undefined, undefined, false, 'plano')}
        aoIrPainel={() => handleNavigateTab('patio')}
        aoAtualizarAssinatura={(res) => setResumoAssinatura(res.assinatura)}
      />
    );
  }

  return (
    <div
      className="min-h-dvh w-full bg-canvas text-ink flex flex-col lg:flex-row print:bg-white print:text-black"
      style={{ '--barra-inferior-h': `${alturaBarra}px` } as CSSProperties}
    >
      {/* MENU LATERAL (DESKTOP) */}
      <aside
        aria-label="Menu principal da oficina"
        className="print:hidden hidden lg:flex w-60 shrink-0 bg-canvas flex-col justify-between px-3 py-6 sticky top-0 h-dvh"
      >
        <div className="space-y-8 min-h-0 overflow-y-auto">
          <div className="px-3 space-y-1.5">
            <Logo tamanho={28} />
            <span className="text-xs text-ink-muted truncate block">
              {empresaAtual?.nome_fantasia || 'Painel operacional'}
            </span>
          </div>

          {seletorMaster('seletor-oficina-desktop')}

          <nav aria-label="Seções">
            <ul className="space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id || (item.id === 'patio' && activeTab === 'agenda'); // a Agenda abre pelo Radar
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => irPara(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full h-10 px-3 rounded-lg text-sm font-medium flex items-center gap-3 text-left cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                        active ? 'bg-muted text-ink' : 'text-ink-muted hover:bg-muted/60 hover:text-ink'
                      }`}
                    >
                      <Icon size={20} strokeWidth={1.75} className={`shrink-0 ${active ? 'text-brand-ink' : ''}`} aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                      {item.id === 'patio' && <ContadorNovos total={novosAgenda} className="ml-auto" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="pt-4 mt-4 border-t border-line space-y-2">
          {effectiveEmpresaId && usuarioBatePonto(user) && (
            <Button
              variante="secundario"
              tamanho="sm"
              icone={Clock}
              onClick={() => {
                setTipoPontoInicial('ENTRADA');
                setPontoAberto(true);
              }}
              className="w-full !justify-start"
            >
              Bater ponto
            </Button>
          )}
          <div className="flex items-center gap-2 px-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink truncate">{user.nome}</div>
              <div className="text-xs text-ink-muted truncate">{cargoLegivel}</div>
            </div>
            <ThemeToggle />
          </div>
          <Button variante="fantasma" icone={LogOut} onClick={sair} className="w-full !justify-start">
            Sair
          </Button>
        </div>
      </aside>

      {/* ÁREA CENTRAL */}
      <div className="flex-1 flex flex-col min-w-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0 print:pb-0">
        <header className="print:hidden lg:hidden bg-canvas px-4 h-14 flex items-center gap-3 sticky top-0 z-30">
          <Logo tamanho={26} />
          <span className="text-xs text-ink-muted truncate flex-1">{empresaAtual?.nome_fantasia}</span>
          {effectiveEmpresaId && usuarioBatePonto(user) && (
            <Button
              variante="secundario"
              tamanho="sm"
              icone={Clock}
              onClick={() => {
                setTipoPontoInicial('ENTRADA');
                setPontoAberto(true);
              }}
              className="shrink-0"
            >
              Ponto
            </Button>
          )}
        </header>

        <main id="conteudo-principal" className="flex-1 w-full p-4 md:p-8 print:p-0">
          {!isMaster && canSeePlano && resumoAssinatura?.aviso_inadimplencia && activeTab !== 'oficina' && (
            <div
              role="status"
              className="print:hidden mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/15 px-4 py-3 text-sm text-ink"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                {resumoAssinatura.teste_expirado
                  ? 'Seu período de teste de 30 dias encerrou. Assine um plano para manter sua oficina regularizada.'
                  : 'Sua assinatura está com pagamento pendente. Regularize em 1 clique para evitar restrições futuras.'}
              </span>
              <Button tamanho="sm" onClick={() => irPara('oficina')}>
                Assinar / Regularizar
              </Button>
            </div>
          )}
          {activeTab === 'ajuda' ? (
            <AjudaPage cargo={user.cargo} />
          ) : activeTab === 'assinaturas' && isMaster ? (
            <AssinaturasAdmin />
          ) : !effectiveEmpresaId ? (
            <div className="bg-surface rounded-2xl p-8 space-y-2">
              <h2 className="text-xl font-semibold text-ink text-balance">Selecione uma oficina para ver o pátio</h2>
              <p className="text-sm text-ink-muted text-pretty">
                Sua conta Master está autenticada. Escolha uma oficina no seletor para carregar os dados.
              </p>
            </div>
          ) : activeTab === 'agenda' ? (
            <Agenda empresaId={effectiveEmpresaId} oficinaNome={empresaAtual?.nome_fantasia} diaInicial={agendaDia} onNavigateTab={handleNavigateTab} />
          ) : activeTab === 'os' ? (
            <OrdensServico
              empresaId={effectiveEmpresaId}
              initialStatusFilter={statusFilter}
              initialFiltro={filtroOS}
              initialOsId={selectedOsId}
            />
          ) : activeTab === 'clientes' || activeTab === 'veiculos' ? (
            <ClientesVeiculos
              empresaId={effectiveEmpresaId}
              initialViewMode={activeTab === 'veiculos' ? 'veiculos' : 'clientes'}
              onNavigateTab={handleNavigateTab}
            />
          ) : activeTab === 'estoque' ? (
            <Estoque empresaId={effectiveEmpresaId} initialApenasCritico={estoqueCriticoInicial} />
          ) : activeTab === 'financeiro' && canSeeFinanceiro ? (
            <Financeiro empresaId={effectiveEmpresaId} />
          ) : activeTab === 'fiscal' && user.cargo !== 'MECANICO' ? (
            <NotasFiscais
              empresaId={effectiveEmpresaId}
              aoAbrirConfigFiscal={() => irPara('oficina', 'fiscal')}
            />
          ) : activeTab === 'equipe' && canSeeConfig ? (
            <Equipe empresaId={effectiveEmpresaId} />
          ) : activeTab === 'oficina' && (canSeeConfig || canSeePlano) ? (
            <Oficina
              empresaId={effectiveEmpresaId}
              onSujoChange={aoMudarSujoOficina}
              somentePlano={!canSeeConfig && canSeePlano}
              onAtualizarAssinatura={(res) => setResumoAssinatura(res.assinatura)}
              onAbrirCheckout={irParaCheckout}
            />
          ) : (
            <DashboardOperacional
              empresaId={effectiveEmpresaId}
              onNavigateTab={handleNavigateTab}
              onAbrirAgenda={(dia) => {
                setAgendaDia(dia);
                handleNavigateTab('agenda');
              }}
            />
          )}
        </main>
      </div>

      {/* "MAIS" (MOBILE) */}
      {maisAberto && (
        <div className="print:hidden lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Fechar"
            onClick={() => setMaisAberto(false)}
            className="fixed inset-0 z-40 bg-ink/40 dark:bg-black/60 cursor-default"
          />
          <div
            role="dialog"
            aria-label="Mais opções"
            aria-modal="true"
            ref={folhaRef}
            className="fixed left-0 right-0 z-40 bg-surface rounded-t-2xl p-3 space-y-3 max-h-[70dvh] overflow-y-auto"
            style={{ bottom: alturaBarra }}
          >
            {extrasMobile.length > 0 && (
              <ul className="space-y-0.5">
                {extrasMobile.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => irPara(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full min-h-12 px-3 rounded-lg text-sm font-medium flex items-center gap-3 text-left cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                          active ? 'bg-muted text-ink' : 'text-ink-muted hover:bg-muted/60 hover:text-ink'
                        }`}
                      >
                        <Icon size={20} strokeWidth={1.75} className={`shrink-0 ${active ? 'text-brand-ink' : ''}`} aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {effectiveEmpresaId && usuarioBatePonto(user) && (
              <button
                type="button"
                onClick={() => {
                  setMaisAberto(false);
                  setTipoPontoInicial('ENTRADA');
                  setPontoAberto(true);
                }}
                className="w-full min-h-12 px-3 rounded-lg text-sm font-medium flex items-center gap-3 text-left cursor-pointer text-ink-muted hover:bg-muted/60 hover:text-ink transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Clock size={20} strokeWidth={1.75} className="shrink-0 text-brand-ink" aria-hidden="true" />
                <span className="truncate">Bater ponto</span>
              </button>
            )}
            {seletorMaster('seletor-oficina-mobile')}
            <div className="pt-3 border-t border-line flex items-center gap-2 px-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-ink truncate">{user.nome}</div>
                <div className="text-xs text-ink-muted truncate">{cargoLegivel}</div>
              </div>
              <ThemeToggle />
              <Button variante="fantasma" icone={LogOut} onClick={sair}>
                Sair
              </Button>
            </div>
          </div>
        </div>
      )}

      <FolhaPonto
        aberto={pontoAberto}
        empresaId={effectiveEmpresaId}
        nomeUsuario={user.nome}
        tipoInicial={tipoPontoInicial}
        aoFechar={() => setPontoAberto(false)}
      />

      <LembretePontoToast
        user={user}
        empresaId={effectiveEmpresaId}
        onBaterPonto={(tipo) => {
          setTipoPontoInicial(tipo);
          setPontoAberto(true);
        }}
      />

      <Folha aberto={saidaPendente !== null} titulo="Descartar alterações?" aoCancelar={() => setSaidaPendente(null)}>
        <p className="text-sm text-ink-muted">O que você digitou nos dados da oficina será perdido.</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={() => setSaidaPendente(null)}>
            Continuar editando
          </Button>
          <Button
            variante="perigo"
            onClick={() => {
              const sair = saidaPendente;
              setSaidaPendente(null);
              sair?.();
            }}
          >
            Descartar
          </Button>
        </div>
      </Folha>

      {/* BARRA INFERIOR (MOBILE) */}
      <nav
        ref={setBarra}
        aria-label="Navegação rápida mobile"
        className="print:hidden lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface px-1 pt-1 flex items-stretch"
        style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
      >
        {[
          ...principaisMobile.map((item) => ({
            chave: item.id as string,
            rotulo: item.shortLabel,
            Icon: item.icon,
            ativo: activeTab === item.id || (item.id === 'patio' && activeTab === 'agenda'),
            aoClicar: () => irPara(item.id),
          })),
        ].map(({ chave, rotulo, Icon, ativo, aoClicar }) => (
          <button
            key={chave}
            type="button"
            onClick={aoClicar}
            aria-current={ativo ? 'page' : undefined}
            className={`min-h-14 min-w-11 flex-1 rounded-lg flex flex-col items-center justify-center gap-1 px-1 text-xs font-medium cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              ativo ? 'text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span className="relative">
              <Icon size={20} strokeWidth={1.75} className={ativo ? 'text-brand-ink' : ''} aria-hidden="true" />
              {chave === 'patio' && <ContadorNovos total={novosAgenda} className="absolute -right-3 -top-2 !h-4 !min-w-4 !px-1 !text-[0.625rem]" />}
            </span>
            <span className="truncate max-w-full leading-none">{rotulo}</span>
          </button>
        ))}
        <button
          ref={maisBtnRef}
          type="button"
          onClick={() => setMaisAberto((v) => !v)}
          aria-expanded={maisAberto}
          aria-haspopup="dialog"
          aria-current={abaNoExtra && !maisAberto ? 'page' : undefined}
          className={`min-h-14 min-w-11 flex-1 rounded-lg flex flex-col items-center justify-center gap-1 px-1 text-xs font-medium cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
            abaNoExtra || maisAberto ? 'text-ink' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Ellipsis size={20} strokeWidth={1.75} className={abaNoExtra ? 'text-brand-ink' : ''} aria-hidden="true" />
          <span className="leading-none">Mais</span>
        </button>
      </nav>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <TourProvider>
        <AppShell />
      </TourProvider>
    </AuthProvider>
  );
}

export default App;
