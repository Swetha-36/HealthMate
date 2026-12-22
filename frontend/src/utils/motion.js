import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

/**
 * Micro-interaction timing constants aligned with the layered UI motion budget.
 * Only GPU-composited properties (transform and opacity) are animated.
 */
export const MOTION = {
  pressInMs: 78,
  pressOutMs: 155,
  selectionMs: 200,
  chatEntryMs: 230,
  floatHalfCycleMs: 1400,
};

/**
 * Lightweight pressable transform driver that respects reduced-motion preferences
 * and avoids double animations or frame loops.
 * @param {{ reduceMotion?: boolean, disabled?: boolean, pressScale?: number, pressTranslateY?: number }} [options]
 */
export function usePressMotion(options = {}) {
  const {
    reduceMotion = false,
    disabled = false,
    pressScale = 0.982,
    pressTranslateY = 1.5,
  } = options;

  const [progress] = useState(() => new Animated.Value(0));
  const activeAnimRef = useRef(null);

  useEffect(() => {
    return () => {
      activeAnimRef.current?.stop?.();
    };
  }, []);

  const stopActive = useCallback(() => {
    if (activeAnimRef.current) {
      activeAnimRef.current.stop();
      activeAnimRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (disabled || reduceMotion) {
      stopActive();
      progress.setValue(0);
    }
  }, [disabled, reduceMotion, progress, stopActive]);

  const onPressIn = useCallback(() => {
    if (disabled || reduceMotion) return;
    stopActive();
    activeAnimRef.current = Animated.timing(progress, {
      toValue: 1,
      duration: MOTION.pressInMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
      isInteraction: false,
    });
    activeAnimRef.current.start();
  }, [disabled, progress, reduceMotion, stopActive]);

  const onPressOut = useCallback(() => {
    if (reduceMotion) {
      progress.setValue(0);
      return;
    }
    stopActive();
    activeAnimRef.current = Animated.timing(progress, {
      toValue: 0,
      duration: MOTION.pressOutMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    activeAnimRef.current.start();
  }, [progress, reduceMotion, stopActive]);

  const animatedStyle = reduceMotion
    ? undefined
    : /** @type {any} */ ({
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0, pressTranslateY],
            }),
          },
          {
            scale: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [1, pressScale],
            }),
          },
        ],
      });

  return { animatedStyle, onPressIn, onPressOut };
}
