import { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './lib/context';
import { Layout } from './components/Layout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DealsPage } from './pages/DealsPage';
import { DealDetailPage } from './pages/DealDetailPage';
import { ClientsPage } from './pages/ClientsPage';
import { InboxPage } from './pages/InboxPage';
import { BotWorkbenchPage } from './pages/BotWorkbenchPage';
import { KpiPage } from './pages/KpiPage';
import { CashPage, DebtsPage, HealthPage, RemindersPage, ReportsPage, TasksPage } from './pages/OpsPages';
import { AuditPage, EmployeesPage, FirmsPage, ImportPage, TariffsPage } from './pages/AdminPages';
import { SettingsPage } from './pages/SettingsPage';
import { PublicPortalPage } from './pages/PublicPortalPage';
import { PdfEditorPage } from './pages/PdfEditorPage';
import { TrainingCoursePage } from './pages/TrainingCoursePage';
import { MailPage } from './pages/MailPage';
import { TicketsPage } from './pages/TicketsPage';
import { ProfilePage } from './pages/ProfilePage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { ArchivePage } from './pages/ArchivePage';
import { CalendarPage } from './pages/CalendarPage';
import { ToursPage } from './pages/ToursPage';
import { SupportPage } from './pages/SupportPage';
import { BotGuidePage } from './pages/BotGuidePage';
import { canAccessRoute } from './shared/scope';

function Router() {
  const { ready, authenticated, user, t } = useApp();
  const [fullPath, setFullPath] = useState(() => (window.location.pathname || '/') + (window.location.search || ''));
  const pathname = fullPath.split('?')[0] || '/';
  const searchStr = fullPath.includes('?') ? fullPath.slice(fullPath.indexOf('?')) : '';

  useEffect(() => {
    const onPop = () => setFullPath((window.location.pathname || '/') + (window.location.search || ''));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const current = (window.location.pathname || '/') + (window.location.search || '');
    if (current !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setFullPath(nextPath);
    window.scrollTo({ top: 0 });
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-muted)]">
        GrandTuran CRM...
      </div>
    );
  }

  // Public tokenized Client Portal route (/portal/:token)
  const portalMatch = pathname.match(/^\/portal\/([^/]+)/);
  if (portalMatch) {
    return <PublicPortalPage token={decodeURIComponent(portalMatch[1])} />;
  }

  // Auth gate
  if (!authenticated || !user) {
    return <AuthPage onSuccess={() => navigate('/')} />;
  }

  // Telegram Mini App compact mode (/webapp)
  const isWebApp = pathname === '/webapp' || pathname.startsWith('/webapp/');

  // Route resolution + role guards (§5)
  const dealDetailMatch = pathname.match(/^\/savdolar\/(\d+)/);

  let pageTitle = t('dash.title');
  let content = <DashboardPage onNavigate={navigate} />;

  const deny = (
    <div className="gt-card p-8 text-center space-y-3">
      <div className="text-sm font-semibold text-[var(--danger)]">{t('errors.forbidden')}</div>
      <button type="button" onClick={() => navigate('/')} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
        {t('nav.dashboard')}
      </button>
    </div>
  );

  if (dealDetailMatch) {
    const id = Number(dealDetailMatch[1]);
    pageTitle = `${t('deals.detail_title')} #${id}`;
    content = <DealDetailPage dealId={id} onNavigate={navigate} />;
  } else if (pathname === '/savdolar') {
    pageTitle = t('deals.title');
    content = <DealsPage onNavigate={navigate} initialQuery={new URLSearchParams(searchStr).get('q') || ''} />;
  } else if (pathname === '/mijozlar') {
    pageTitle = t('clients.title');
    content = <ClientsPage onNavigate={navigate} />;
  } else if (pathname === '/suhbatlar') {
    pageTitle = t('inbox.title');
    content = <InboxPage onNavigate={navigate} />;
  } else if (pathname === '/vazifalar') {
    pageTitle = t('tasks.title');
    content = <TasksPage />;
  } else if (pathname === '/bot') {
    pageTitle = t('bot.title');
    content = canAccessRoute(user.rol, 'bot') ? <BotWorkbenchPage onNavigate={navigate} /> : deny;
  } else if (pathname === '/reyting') {
    pageTitle = t('kpi.title');
    content = <KpiPage />;
  } else if (pathname === '/kassa') {
    pageTitle = t('cash.title');
    content = canAccessRoute(user.rol, 'kassa') ? <CashPage /> : deny;
  } else if (pathname === '/qarzlar') {
    pageTitle = t('debts.title');
    content = canAccessRoute(user.rol, 'qarzlar') ? <DebtsPage onNavigate={navigate} /> : deny;
  } else if (pathname === '/hisobot') {
    pageTitle = t('reports.title');
    content = canAccessRoute(user.rol, 'hisobot') ? <ReportsPage onNavigate={navigate} /> : deny;
  } else if (pathname === '/eslatmalar') {
    pageTitle = t('reminders.title');
    content = canAccessRoute(user.rol, 'eslatmalar') ? <RemindersPage /> : deny;
  } else if (pathname === '/tekshiruv') {
    pageTitle = t('health.title');
    content = <HealthPage />;
  } else if (pathname === '/xodimlar') {
    pageTitle = t('employees.title');
    content = canAccessRoute(user.rol, 'xodimlar') ? <EmployeesPage /> : deny;
  } else if (pathname === '/firmalar') {
    pageTitle = t('firms.title');
    content = canAccessRoute(user.rol, 'firmalar') ? <FirmsPage /> : deny;
  } else if (pathname === '/tariflar') {
    pageTitle = t('tariffs.title');
    content = canAccessRoute(user.rol, 'tariflar') ? <TariffsPage /> : deny;
  } else if (pathname === '/audit') {
    pageTitle = t('audit.title');
    content = canAccessRoute(user.rol, 'audit') ? <AuditPage /> : deny;
  } else if (pathname === '/import') {
    pageTitle = t('import.title');
    content = canAccessRoute(user.rol, 'import') ? <ImportPage /> : deny;
  } else if (pathname === '/sozlama') {
    pageTitle = t('settings.title');
    content = canAccessRoute(user.rol, 'sozlama') ? <SettingsPage /> : deny;
  } else if (pathname === '/pdf-tahrir') {
    pageTitle = t('pdf.title');
    content = <PdfEditorPage />;
  } else if (pathname === '/oquv' || pathname === '/qollanma') {
    pageTitle = t('nav.training');
    content = <TrainingCoursePage />;
  } else if (pathname === '/pochta') {
    pageTitle = t('mail.title');
    content = <MailPage />;
  } else if (pathname === '/aviabilet') {
    pageTitle = t('tickets.title');
    content = <TicketsPage onNavigate={navigate} />;
  } else if (pathname === '/profilim') {
    pageTitle = t('profile.title');
    content = <ProfilePage />;
  } else if (pathname === '/ulanishlar') {
    pageTitle = t('integ.title');
    content = <IntegrationsPage onNavigate={navigate} />;
  } else if (pathname === '/kalendar') {
    pageTitle = t('nav.calendar');
    content = <CalendarPage onNavigate={navigate} />;
  } else if (pathname === '/turlar') {
    pageTitle = t('nav.tours');
    content = <ToursPage onNavigate={navigate} />;
  } else if (pathname === '/arxiv') {
    pageTitle = t('nav.archive');
    content = canAccessRoute(user.rol, 'arxiv') ? <ArchivePage /> : deny;
  } else if (pathname === '/support') {
    pageTitle = t('support.title');
    content = <SupportPage />;
  } else if (pathname === '/bot-qollanma') {
    pageTitle = t('nav.bot_guide');
    content = canAccessRoute(user.rol, 'bot-qollanma') ? <BotGuidePage /> : deny;
  }

  return (
    <Layout currentPath={pathname} onNavigate={navigate} pageTitle={pageTitle} compactMobile={isWebApp}>
      {content}
    </Layout>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Router />
    </AppProvider>
  );
}
