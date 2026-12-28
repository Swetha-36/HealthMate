import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Platform, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const MEDMINI_TOURS_STORAGE_KEY = '@healthmate/medmini_tours_seen_v1';

export const SPOTLIGHT_TOURS = {
  Home: {
    id: 'Home',
    title: 'Home Quick Tour',
    steps: [
      {
        id: 'home.caring_for',
        title: 'Care for Yourself & Parents',
        body: 'Switch between your own health and your parents’ care anytime right from here.',
        voiceScript: 'Welcome to HealthMate! Tap Caring for at the top to switch between your own health and your parents’ care anytime.',
      },
      {
        id: 'home.dose_overview',
        title: 'Today’s Medicines Card',
        body: 'Tap any time slot here to review or log today’s medicines in one tap.',
        voiceScript: 'This navy card shows today’s medicine schedule. Tap any time slot to preview or review a dose without changing your log.',
      },
      {
        id: 'home.quick_services',
        title: '1-Tap Healthcare Services',
        body: 'Order pharmacy refills, verified home caretakers, NABL lab tests, or recovery plans right here.',
        voiceScript: 'Use Quick Services to order pharmacy refills, book verified home caretakers, schedule NABL lab tests, or open recovery plans.',
      },
      {
        id: 'home.care_modules',
        title: 'Family, Vitals & Emergency',
        body: 'Access Family Hub, Vitals Trends, Nearby Hospitals, and 24x7 Emergency SOS anytime.',
        voiceScript: 'And here in Care Modules, open Family Hub, Vitals trends, Nearby Hospitals, or 24 by 7 Emergency SOS anytime you need urgent help.',
      },
    ],
  },
  Appointments: {
    id: 'Appointments',
    title: 'Multi-System Doctor Tour',
    steps: [
      {
        id: 'appointments.search',
        title: 'Smart Symptom Search',
        body: 'Search by symptom, doctor name, or specialty—or open MedMini anytime to ask by voice or text.',
        voiceScript: 'Type any symptom like panchakarma, root canal, or slip disc, or search directly by doctor name or specialty.',
      },
      {
        id: 'appointments.systems',
        title: '8 Verified Medical Systems',
        body: 'Explore verified doctors across Allopathy, Ayurveda, Homeopathy, Unani, Siddha, Naturopathy, Dental & Physiotherapy.',
        voiceScript: 'Filter across eight verified medical systems including Allopathy, Ayurveda, Homeopathy, Unani, Siddha, Naturopathy, Dental, and Physiotherapy.',
      },
      {
        id: 'appointments.results',
        title: 'Compare & Book Visits',
        body: 'Compare fees, council verification, and next available slots—then tap to book In-Person or Video.',
        voiceScript: 'Compare consultation fees, statutory council verification, and available slots right here, then tap to book an in-person or video visit.',
      },
    ],
  },
};

const SpotlightContext = createContext(null);

function measureNodeRect(node) {
  return new Promise((resolve) => {
    if (!node) {
      resolve(null);
      return;
    }
    if (Platform.OS === 'web' && typeof node.getBoundingClientRect === 'function') {
      const r = node.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0) {
        resolve({ x: r.left, y: r.top, width: r.width, height: r.height });
        return;
      }
    }
    if (typeof node.measureInWindow === 'function') {
      try {
        node.measureInWindow((x, y, width, height) => {
          if (width > 0 && height > 0) {
            resolve({ x, y, width, height });
          } else {
            resolve(null);
          }
        });
        return;
      } catch {
        // fall through
      }
    }
    resolve(null);
  });
}

function scrollContainerTo(entry, nextY, animated) {
  const ref = entry?.ref;
  if (!ref) return false;
  const target = Math.max(0, nextY);
  try {
    if (typeof ref.scrollTo === 'function') {
      ref.scrollTo({ y: target, animated });
      return true;
    }
    if (typeof ref.scrollToOffset === 'function') {
      ref.scrollToOffset({ offset: target, animated });
      return true;
    }
    if (typeof ref.getScrollResponder === 'function') {
      const resp = ref.getScrollResponder();
      if (resp && typeof resp.scrollTo === 'function') {
        resp.scrollTo({ y: target, animated });
        return true;
      }
    }
    if (Platform.OS === 'web' && typeof ref.scrollTop === 'number') {
      ref.scrollTop = target;
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function waitForScrollSettle(node, maxWaitMs = 950) {
  let prev = await measureNodeRect(node);
  const deadline = Date.now() + maxWaitMs;
  let stableCount = 0;

  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 90));
    const curr = await measureNodeRect(node);
    if (!curr) return prev;
    if (
      prev &&
      Math.abs(curr.y - prev.y) < 1 &&
      Math.abs(curr.x - prev.x) < 1 &&
      Math.abs(curr.height - prev.height) < 1
    ) {
      stableCount += 1;
      if (stableCount >= 2) return curr;
    } else {
      stableCount = 0;
    }
    prev = curr;
  }
  return prev;
}

export function SpotlightProvider({ children }) {
  const targetsRef = useRef(new Map());
  const scrollContainersRef = useRef(new Map());
  const [seenTours, setSeenTours] = useState({});
  const [toursLoaded, setToursLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(MEDMINI_TOURS_STORAGE_KEY)
      .then((raw) => {
        if (!active) return;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            setSeenTours(parsed);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setToursLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const registerTarget = useCallback((id, node) => {
    if (!id) return;
    if (node) {
      targetsRef.current.set(id, node);
    } else {
      targetsRef.current.delete(id);
    }
  }, []);

  const registerScrollContainer = useCallback((screenKey, ref) => {
    if (!screenKey) return;
    if (ref) {
      const prev = scrollContainersRef.current.get(screenKey);
      scrollContainersRef.current.set(screenKey, { ref, offsetY: prev?.offsetY || 0 });
    } else {
      scrollContainersRef.current.delete(screenKey);
    }
  }, []);

  const reportScrollOffset = useCallback((screenKey, offsetY) => {
    const entry = scrollContainersRef.current.get(screenKey);
    if (entry) {
      entry.offsetY = Number(offsetY) || 0;
    }
  }, []);

  const measureTarget = useCallback(async (id, screenKey, { autoScroll = true, reduceMotion = false } = {}) => {
    const node = targetsRef.current.get(id);
    if (!node) return null;

    let rect = await measureNodeRect(node);
    if (!rect || !autoScroll) return rect;

    const scrollEntry = scrollContainersRef.current.get(screenKey);
    const containerRect = scrollEntry?.ref ? await measureNodeRect(scrollEntry.ref) : null;
    const winHeight = Dimensions.get('window').height || 800;
    const minVisibleY = containerRect
      ? Math.round(containerRect.y + 12)
      : screenKey === 'Appointments'
        ? 280
        : 120;
    const maxVisibleBottom = winHeight - 120;
    const needsScroll = rect.y < minVisibleY || rect.y + rect.height > maxVisibleBottom;

    if (needsScroll) {
      const currentScrollY = scrollEntry?.offsetY || 0;
      const desiredScreenY = containerRect
        ? Math.round(containerRect.y + 16)
        : screenKey === 'Appointments'
          ? 295
          : Math.max(130, Math.round(winHeight * 0.22));
      const targetScrollY = currentScrollY + (rect.y - desiredScreenY);
      const didScroll = scrollContainerTo(scrollEntry, targetScrollY, !reduceMotion);
      if (didScroll) {
        rect = await waitForScrollSettle(node, reduceMotion ? 160 : 950);
      } else if (Platform.OS === 'web' && typeof node.scrollIntoView === 'function') {
        try {
          node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
          rect = await waitForScrollSettle(node, reduceMotion ? 160 : 950);
        } catch {
          // ignore
        }
      }
    }

    return rect;
  }, []);

  const markTourSeen = useCallback((tourId) => {
    if (!tourId) return;
    setSeenTours((prev) => {
      if (prev[tourId]) return prev;
      const next = { ...prev, [tourId]: new Date().toISOString() };
      AsyncStorage.setItem(MEDMINI_TOURS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const hasSeenTour = useCallback(
    (tourId) => Boolean(seenTours && seenTours[tourId]),
    [seenTours],
  );

  const value = useMemo(
    () => ({
      toursLoaded,
      registerTarget,
      registerScrollContainer,
      reportScrollOffset,
      measureTarget,
      markTourSeen,
      hasSeenTour,
    }),
    [
      toursLoaded,
      registerTarget,
      registerScrollContainer,
      reportScrollOffset,
      measureTarget,
      markTourSeen,
      hasSeenTour,
    ],
  );

  return <SpotlightContext.Provider value={value}>{children}</SpotlightContext.Provider>;
}

export function useSpotlightRegistry() {
  return useContext(SpotlightContext);
}

/**
 * Lightweight, non-invasive wrapper that registers any live UI element's
 * window rectangle so MedminiSpotlightOverlay can cut out a glowing ring around it.
 */
export function SpotlightTarget({ id, children, style }) {
  const registry = useSpotlightRegistry();
  const viewRef = useRef(null);

  useEffect(() => {
    if (!registry || !id) return undefined;
    registry.registerTarget(id, viewRef.current);
    return () => {
      registry.registerTarget(id, null);
    };
  }, [registry, id]);

  return (
    <View
      ref={viewRef}
      collapsable={false}
      style={style}
    >
      {children}
    </View>
  );
}
