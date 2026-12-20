import { AppProvider, useApp } from './context/AppContext';
import { CloudSyncProvider } from './context/CloudSyncContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { ConfirmModal, Footer, Sidebar, StopwatchWidget, ToastContainer, TopBar } from './components/Shell';
import { DashboardView } from './components/views/DashboardView';
import { MasterView } from './components/views/MasterView';
import { PerangkatView } from './components/views/PerangkatView';
import { JurnalView } from './components/views/JurnalView';
import { PenilaianView } from './components/views/PenilaianView';
import { PengaturanView } from './components/views/PengaturanView';

function Workspace() {
  const { isAuthenticated, route } = useApp();

  if (!isAuthenticated) {
    return (
      <>
        <AuthScreen />
        <ToastContainer />
        <div id="print-root" />
      </>
    );
  }

  return (
    <>
      <div id="app-shell" className="min-h-screen flex bg-[var(--canvas)] text-[var(--text-primary)]">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 lg:pl-[248px]">
          <TopBar />
          <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1440px] w-full mx-auto">
            {route === 'dashboard' && <DashboardView />}
            {route === 'master' && <MasterView />}
            {route === 'perangkat' && <PerangkatView />}
            {route === 'jurnal' && <JurnalView />}
            {route === 'penilaian' && <PenilaianView />}
            {route === 'pengaturan' && <PengaturanView />}
          </main>
          <Footer />
        </div>
      </div>
      <StopwatchWidget />
      <ConfirmModal />
      <ToastContainer />
      <div id="print-root" />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <CloudSyncProvider>
          <Workspace />
        </CloudSyncProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
