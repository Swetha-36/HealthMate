import { useCallback, useRef, useState } from 'react';
import { useRegisterOverlayBlocker } from '../utils/launcherVisibility';

/**
 * Controls ServicesDrawer visibility, suppresses the floating Medmini launcher
 * while open, and prevents duplicate navigation from rapid taps.
 */
export function useServicesDrawer() {
  const [visible, setVisible] = useState(false);
  const navigatingRef = useRef(false);
  const releaseTimerRef = useRef(null);

  useRegisterOverlayBlocker(visible, 'services-drawer');

  const open = useCallback(() => {
    setVisible(true);
  }, []);

  const close = useCallback(() => {
    setVisible(false);
  }, []);

  const runActionAfterClose = useCallback((action) => {
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    setVisible(false);

    if (releaseTimerRef.current) {
      clearTimeout(releaseTimerRef.current);
    }

    // Run immediately on the next tick so navigation feels responsive and
    // is never blocked behind a decorative animation.
    setTimeout(() => {
      try {
        action?.();
      } finally {
        releaseTimerRef.current = setTimeout(() => {
          navigatingRef.current = false;
        }, 350);
      }
    }, 60);
  }, []);

  return {
    visible,
    open,
    close,
    runActionAfterClose,
  };
}
