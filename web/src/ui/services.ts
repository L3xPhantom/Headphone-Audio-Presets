import { createContext, useContext } from 'react';
import type { AudioEngine, PresetStore, SessionState } from '../contracts.ts';

/** Everything with side effects that the tests replace with fakes. */
export interface Services {
  createEngine(): AudioEngine;
  isAudioSupported(): boolean;
  createDemoTrack(): Promise<File>;
  store: PresetStore;
  loadSession(): SessionState | null;
  saveSession(state: SessionState): void;
  canPersist(): boolean;
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices needs a ServicesContext provider');
  return services;
}
