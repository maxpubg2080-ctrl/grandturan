import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './lib/context';
import { Layout } from './components/Layout';
import { AuthPage } from './pages/AuthPage';
import { canAccessRoute } from './shared/scope';

// Lazy-load inner pages so heavy modules (recharts, pdf-lib, pdfjs-dist) never block initial boot.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const DealsPage = lazy(() => import('./pages/DealsPage').then((m) => ({ default: m.DealsPage })));
const DealDetailPage = lazy(() => import('./pages/DealDetailPage').then((m) => ({ default: m.DealDetailPage })));
const ClientsPage = lazy(() => import('./pages/ClientsPage').then((m) => ({ default: m.ClientsPage })));
const InboxPage = lazy(() => import('./pages/InboxPage').then((m) => ({ default: m.InboxPage })));
const BotWorkbenchPage = lazy(() => import('./pages/BotWorkbenchPage').then((m) => ({ default: m.BotWorkbenchPage })));
const KpiPage = lazy(() => import('./pages/KpiPage').then((m) => ({ default: m.KpiPage })));
const CashPage = lazy(() => import('./pages/OpsPages').then((m) => ({ default: m.CashPage })));
const DebtsPage = lazy(() => import('./pages/OpsPages').then((m) => ({ default: m.DebtsPage })));
const HealthPage = lazy(() => import('./pages/OpsPages').then((m) => ({ default: m.HealthPage })));
const RemindersPage = lazy(() => import('./pages/OpsPages').then((m) => ({ default: m.RemindersPage })));
const ReportsPage = lazy(() => import('./pages/OpsPages').then((m) => ({ default: m.ReportsPage })));
const TasksPage = lazy(() => import('./pages/OpsPages').then((m) => ({ default: m.TasksPage })));
const AuditPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.AuditPage })));
const EmployeesPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.EmployeesPage })));
const FirmsPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.FirmsPage })));
const ImportPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.ImportPage })));
const TariffsPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.TariffsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const PublicPortalPage = lazy(() => import('./pages/PublicPortalPage').then((m) => ({ default: m.PublicPortalPage })));
const PdfEditorPage = lazy(() => import('./pages/PdfEditorPage').then((m) => ({ default: m.PdfEditorPage })));
const TrainingCoursePage = lazy(() => import('./pages/TrainingCoursePage').then((m) => ({ default: m.TrainingCoursePage })));
const MailPage = lazy(() => import('./pages/MailPage').then((m) => ({ default: m.MailPage })));
const TicketsPage = lazy(() => import('./pages/TicketsPage').then((m) => ({ default: m.TicketsPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })));
const ArchivePage = lazy(() => import('./pages/ArchivePage').then((m) => ({ default: m.ArchivePage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const ToursPage = lazy(() => import('./pages/ToursPage').then((m) => ({ default: m.ToursPage })));
const SupportPage = lazy(() => import('./pages/SupportPage').then((m) => ({ default: m.SupportPage })));
const BotGuidePage = lazy(() => import('./pages/BotGuidePage').then((m) => ({ default: m.BotGuidePage })));

function RouteFallback() {
  return (
    <div className="min-h-[240px] flex items-center justify-center text-xs text-[var(--text-muted)]">
      GrandTuran CRM...
    </div>
  );
}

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
    return (
      <Suspense fallback={<RouteFallback />}>
        <PublicPortalPage token={decodeURIComponent(portalMatch[1])} />
      </Suspense>
    );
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
      <Suspense fallback={<RouteFallback />}>{content}</Suspense>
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
