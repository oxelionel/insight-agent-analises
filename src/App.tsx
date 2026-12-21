import { useEffect, useState } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { useRoute } from './utils/router';
import { useApp } from './store/AppContext';
import Dashboard from './pages/Dashboard';
import CompanyPage from './pages/CompanyPage';
import Monitoring from './pages/Monitoring';
import Analysis from './pages/Analysis';
import Competitors from './pages/Competitors';
import Opportunities from './pages/Opportunities';
import Solutions from './pages/Solutions';
import Plans from './pages/Plans';
import Reports from './pages/Reports';
import Presentations from './pages/Presentations';
import History from './pages/History';
import SettingsPage from './pages/SettingsPage';
import AuthPage from './pages/AuthPage';

export default function App() {
  const route = useRoute();
  const { data, mode, session, logout } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route.page]);

  const pages = {
    dashboard: Dashboard,
    empresa: CompanyPage,
    monitoramento: Monitoring,
    analise: Analysis,
    concorrentes: Competitors,
    oportunidades: Opportunities,
    solucoes: Solutions,
    planos: Plans,
    relatorios: Reports,
    apresentacoes: Presentations,
    historico: History,
    configuracoes: SettingsPage,
  } as const;
  const Page = pages[route.page];

  if (mode === 'carregando') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-500">
        Abrindo o Insight Agent…
      </div>
    );
  }
  if (mode === 'servidor' && !session) return <AuthPage />;

  return (
    <div className={data.settings.animations ? '' : 'no-anim'}>
      <Sidebar current={route.page} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="min-h-screen lg:pl-[260px]">
        <Topbar page={route.page} onMenu={() => setMenuOpen(true)} />
        <div className={`no-print flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs md:px-8 ${mode === 'servidor' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`} role="status">
          {mode === 'servidor' && session ? (
            <>
              <span><strong>Conta da empresa:</strong> {session.company.name} · {session.user.email}{session.user.isDemo ? ' (demonstração, dados fictícios)' : ''} · dados guardados no servidor, separados por empresa.</span>
              <button type="button" onClick={() => void logout()} className="ml-auto font-semibold underline">Sair</button>
            </>
          ) : (
            <span><strong>Demonstração pública:</strong> dados fictícios, guardados só neste navegador. Para usar com os dados da sua empresa, rode o servidor e faça login.</span>
          )}
        </div>
        <main className="print-shell mx-auto max-w-[1440px] px-4 py-6 md:px-8 md:py-8">
          <div key={route.page} className="page-enter">
            <Page params={route.params} />
          </div>
        </main>
        <footer className="no-print px-8 pb-6 text-center text-[11px] text-slate-400">
          {mode === 'servidor' ? 'Insight Agent · Conta com login e separação por empresa · Coleta automática aguardando autorização das plataformas' : 'Insight Agent · Demonstração pública — dados fictícios · Nenhuma integração externa ativa'}
        </footer>
      </div>
    </div>
  );
}
