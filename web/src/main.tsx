import '@fontsource-variable/manrope/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAudioEngine, createDemoTrack, isAudioSupported } from './dsp/index.ts';
import { I18nProvider } from './i18n/I18nProvider.tsx';
import { createPresetStore, loadSession, saveSession } from './presets/index.ts';
import { App } from './ui/App.tsx';
import { ServicesContext, type Services } from './ui/services.ts';
import './ui/styles.css';

function canPersist(): boolean {
  try {
    const key = 'soundpreset-studio.probe';
    localStorage.setItem(key, '1');
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const services: Services = {
  createEngine: createAudioEngine,
  isAudioSupported,
  createDemoTrack,
  store: createPresetStore(),
  loadSession: () => loadSession(),
  saveSession: (state) => saveSession(state),
  canPersist,
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ServicesContext.Provider value={services}>
      <I18nProvider>
        <App />
      </I18nProvider>
    </ServicesContext.Provider>
  </StrictMode>,
);
