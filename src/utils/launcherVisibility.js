import { useEffect, useId, useSyncExternalStore } from 'react';

const activeBlockers = new Set();
const listeners = new Set();

function notifyListeners() {
  const blocked = activeBlockers.size > 0;
  listeners.forEach((listener) => {
    try {
      listener(blocked);
    } catch {
      // Ignore subscriber errors
    }
  });
}

/**
 * Registers or clears an active modal/sheet blocker that hides the floating Medmini launcher.
 * @param {string} id
 * @param {boolean} active
 */
export function setOverlayBlocker(id, active) {
  if (!id) return;
  const had = activeBlockers.has(id);
  if (active && !had) {
    activeBlockers.add(id);
    notifyListeners();
  } else if (!active && had) {
    activeBlockers.delete(id);
    notifyListeners();
  }
}

/**
 * Hook used by modals, pickers, dialogs, and previews to automatically suppress
 * the floating launcher while they are open.
 * @param {boolean} isOpen
 * @param {string} [prefix]
 */
export function useRegisterOverlayBlocker(isOpen, prefix = 'overlay') {
  const uid = useId();
  const key = `${prefix}:${uid}`;

  useEffect(() => {
    setOverlayBlocker(key, Boolean(isOpen));
    return () => {
      setOverlayBlocker(key, false);
    };
  }, [key, isOpen]);
}

/**
 * Subscribes to whether any blocking modal/sheet/picker is currently visible.
 * @returns {boolean}
 */
export function useHasActiveOverlayBlocker() {
  return useSyncExternalStore(subscribe, getBlocked, getBlocked);
}

function subscribe(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getBlocked() {
  return activeBlockers.size > 0;
}

/**
 * Clears all tracked blockers (primarily for automated regression tests).
 */
export function __resetOverlayBlockersForTest() {
  activeBlockers.clear();
  notifyListeners();
}
