import { useCallback, useEffect, useState } from 'react';
import { decodeShareFragment } from '../presets/index.ts';

/** A preset carried by the address. It is offered, never applied on its own. */
export function useSharedLink() {
  const [shared, setShared] = useState(() => decodeShareFragment(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      const next = decodeShareFragment(window.location.hash);
      // Other fragments, such as the skip link, leave a pending offer alone.
      if (next) setShared(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const clear = useCallback(() => {
    setShared(null);
    if (decodeShareFragment(window.location.hash)) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, []);

  return { shared, clear };
}
