import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { AppProvider, useAppState, type AppRoute } from './hooks/useAppState';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { RelayBarOverlayPage } from './pages/RelayBarOverlayPage';
import { DictionaryPage } from './pages/DictionaryPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { NotetakerPage } from './pages/NotetakerPage';
import { OnboardingFlow } from './pages/OnboardingFlow';
import { ScratchpadPage } from './pages/ScratchpadPage';
import { SettingsPage } from './pages/SettingsPage';
import { SnippetsPage } from './pages/SnippetsPage';
import { StylesPage } from './pages/StylesPage';
import type { ScreenId } from './types/domain';

const SCREEN_TO_ROUTE: Partial<Record<ScreenId, AppRoute>> = {
  S06: 'home',
  S07: 'history',
  S08: 'dictionary',
  S09: 'snippets',
  S10: 'styles',
  S11: 'scratchpad',
  S12: 'notetaker',
  S13: 'settings-general',
  S14: 'settings-privacy',
};

function MainRouter() {
  const { data, loading, route, setRoute } = useAppState();
  const params = new URLSearchParams(window.location.search);
  const screenParam = params.get('screen') as ScreenId | null;

  useEffect(() => {
    if (screenParam && SCREEN_TO_ROUTE[screenParam]) {
      setRoute(SCREEN_TO_ROUTE[screenParam]!);
    }
  }, [screenParam, setRoute]);

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-sm text-muted">
        Loading workspace...
      </div>
    );
  }

  if (screenParam === 'S02') return <OnboardingFlow forcedStep="mic" />;
  if (screenParam === 'S03') return <OnboardingFlow forcedStep="hotkey" />;
  if (screenParam === 'S05') return <RelayBarOverlayPage />;

  if (data.onboardingStep !== 'complete' && !screenParam) {
    return <OnboardingFlow />;
  }

  return (
    <AppShell trayDefaultOpen={screenParam === 'S04'}>
      {route === 'home' && <HomePage />}
      {route === 'history' && <HistoryPage />}
      {route === 'dictionary' && <DictionaryPage />}
      {route === 'snippets' && <SnippetsPage />}
      {route === 'styles' && <StylesPage />}
      {route === 'scratchpad' && <ScratchpadPage />}
      {route === 'notetaker' && <NotetakerPage />}
      {route === 'settings-general' && <SettingsPage section="general" />}
      {route === 'settings-privacy' && <SettingsPage section="privacy" />}
    </AppShell>
  );
}

export function App() {
  const path = window.location.pathname;
  const hash = window.location.hash;

  if (path === '/design' || hash === '#design') {
    return <DesignSystemPage />;
  }
  if (path === '/overlay' || hash === '#overlay') {
    return <RelayBarOverlayPage />;
  }

  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}

export default App;
