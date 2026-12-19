import { useContext, useEffect, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { GuideContext } from '../contexts/MedminiContext';
import { useAppTheme } from '../constants/theme';
import { useReducedMotion } from './useReducedMotion';

export function useGuidedSections(screen) {
  const { COLORS } = useAppTheme();
  const guide = useContext(GuideContext);
  const focused = useIsFocused();
  const reduce = useReducedMotion();
  const scroll = useRef(null);
  const offsets = useRef([]);
  const index = focused && !guide?.pinned && guide?.route === screen ? guide.index : -1;
  useEffect(() => {
    if (index < 0) return;
    const frame = requestAnimationFrame(() => {
      if (offsets.current[index] != null)
        scroll.current?.scrollTo({ y: offsets.current[index], animated: !reduce });
    });
    return () => cancelAnimationFrame(frame);
  }, [index, reduce]);
  function target(step, style) {
    return {
      onLayout: (event) => {
        const y = Math.max(0, event.nativeEvent.layout.y - 10);
        offsets.current[step] = y;
        if (index === step) scroll.current?.scrollTo({ y, animated: false });
      },
      style: [
        style,
        index === step &&
          (style
            ? {
                backgroundColor: COLORS.primaryLight,
                color: COLORS.primary,
                borderRadius: 6,
                paddingLeft: 6,
              }
            : {
                outlineStyle: 'solid',
                outlineWidth: 2,
                outlineColor: COLORS.primary,
                outlineOffset: 3,
                borderRadius: 16,
              }),
      ],
    };
  }
  return { scroll, target, index };
}

// An outline marks the real target without moving it or intercepting taps.
export function useGuideHighlight(screen) {
  const { COLORS } = useAppTheme();
  const guide = useContext(GuideContext);
  const focused = useIsFocused();
  return (index, dark = false, section = '') =>
    focused &&
    !guide?.pinned &&
    guide?.route === screen &&
    guide.index === index &&
    (!section || guide.section === section)
      ? {
          outlineStyle: /** @type {const} */ ('solid'),
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: dark ? COLORS.tealProgress : COLORS.primary,
        }
      : undefined;
}
