import { useEffect, useRef, useState } from 'react';
import { TEST_IDS } from '../../testIds.ts';
import type { ToastData } from '../toast.ts';

export function Toast({ toast, onClose, closeLabel }: { toast: ToastData | null; onClose(): void; closeLabel: string }) {
  const [held, setHeld] = useState(false);
  const actionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(onClose, toast.action ? 10_000 : 5000);
    return () => clearTimeout(timer);
  }, [toast, held, onClose]);

  // When the control that triggered the toast is gone (delete), offer undo right away.
  useEffect(() => {
    if (toast?.action && document.activeElement === document.body) actionRef.current?.focus();
  }, [toast]);

  return (
    <div className="toast-region" role="status" data-testid={TEST_IDS.toast}>
      {toast && (
        <div
          key={toast.id}
          className="toast"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <span>{toast.message}</span>
          {toast.action && (
            <button
              ref={actionRef}
              type="button"
              className="button small"
              data-testid={TEST_IDS.toastAction}
              onClick={() => {
                toast.action!.run();
                setHeld(false);
                onClose();
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            className="toast-close"
            aria-label={closeLabel}
            onClick={() => {
              setHeld(false);
              onClose();
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
