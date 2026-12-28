import { useEffect, useRef } from 'react';
import type { SessionState } from '../contracts.ts';
import { useServices } from './services.ts';

const DEBOUNCE_MS = 300;

export function useSessionSave({ slots, presetIds, activeSlot, volume, loop }: SessionState) {
  const { saveSession } = useServices();
  const pending = useRef<SessionState | null>(null);

  useEffect(() => {
    pending.current = { slots, presetIds, activeSlot, volume, loop };
    const timer = setTimeout(() => {
      if (pending.current) saveSession(pending.current);
      pending.current = null;
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [slots, presetIds, activeSlot, volume, loop, saveSession]);

  useEffect(() => {
    const flush = () => {
      if (pending.current) saveSession(pending.current);
      pending.current = null;
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [saveSession]);
}
