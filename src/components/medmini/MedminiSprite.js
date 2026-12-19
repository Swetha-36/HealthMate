import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet } from 'react-native';
import spriteManifest from '../../../assets/medmini/manifest.json';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import {
  getSpriteFramePosition,
  isOneShotMedminiState,
  MEDMINI_STATES,
  normalizeMedminiState,
} from '../../services/medminiStateMachine';
import { MOTION } from '../../utils/motion';

export const STATIC_PORTRAIT = require('../../../assets/medmini/medmini.png');

const SHEET_SOURCES = {
  [MEDMINI_STATES.GREETING]: require('../../../assets/medmini/greeting.png'),
  [MEDMINI_STATES.LISTENING]: require('../../../assets/medmini/listening.png'),
  [MEDMINI_STATES.THINKING]: require('../../../assets/medmini/thinking.png'),
  [MEDMINI_STATES.SPEAKING]: require('../../../assets/medmini/speaking.png'),
  [MEDMINI_STATES.ACKNOWLEDGING]: require('../../../assets/medmini/acknowledging.png'),
};

/**
 * Renders the Medmini character using a single decoded sprite sheet (6 columns,
 * 288x320 cells, row-major, 12 fps) clipped to one cell, falling back cleanly
 * to the static portrait on idle, error, reduced motion, or decode failure.
 *
 * @param {{
 *   pose?: string,
 *   width?: number,
 *   active?: boolean,
 *   onPoseComplete?: (completedPose: string) => void,
 *   accessibilityLabel?: string,
 * }} props
 */
function MedminiSprite({
  pose = MEDMINI_STATES.IDLE,
  width = 144,
  active = true,
  onPoseComplete = undefined,
  accessibilityLabel = undefined,
}) {
  const reduceMotion = useReducedMotion();
  const normalizedPose = normalizeMedminiState(pose);
  const sheetSpec = spriteManifest?.states?.[normalizedPose] || null;
  const sheetSource = SHEET_SOURCES[normalizedPose] || null;

  const [floatY] = useState(() => new Animated.Value(0));
  const onPoseCompleteRef = useRef(onPoseComplete);
  useEffect(() => {
    onPoseCompleteRef.current = onPoseComplete;
  }, [onPoseComplete]);

  const cellHeight = Math.round((width * spriteManifest.frameHeight) / spriteManifest.frameWidth);
  const floatEnabled = active && !reduceMotion && normalizedPose !== MEDMINI_STATES.ERROR;

  // Gentle 2-3 dp idle float (~2.8s loop) only when active and reduced motion is off
  useEffect(() => {
    if (!floatEnabled) {
      floatY.setValue(0);
      return undefined;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, {
          toValue: -3,
          duration: MOTION.floatHalfCycleMs,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatY, {
          toValue: 0,
          duration: MOTION.floatHalfCycleMs,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [floatEnabled, floatY]);

  const motionStyle = reduceMotion
    ? undefined
    : /** @type {any} */ ({ transform: [{ translateY: floatY }] });

  return (
    <Animated.View
      style={[styles.viewport, { width, height: cellHeight }, motionStyle]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      pointerEvents="none"
    >
      {active && !reduceMotion && sheetSpec && sheetSource ? (
        <React.Fragment key={normalizedPose}>
          <Sheet
            normalizedPose={normalizedPose}
            sheetSource={sheetSource}
            sheetSpec={sheetSpec}
            width={width}
            cellHeight={cellHeight}
            onPoseCompleteRef={onPoseCompleteRef}
          />
        </React.Fragment>
      ) : (
        <Image
          source={STATIC_PORTRAIT}
          style={{ width, height: cellHeight }}
          resizeMode="contain"
          fadeDuration={0}
        />
      )}
    </Animated.View>
  );
}

function Sheet({ normalizedPose, sheetSource, sheetSpec, width, cellHeight, onPoseCompleteRef }) {
  const [clock] = useState(() => new Animated.Value(0));
  const [readyMask, setReadyMask] = useState(0);
  const loaded = readyMask === 3;
  const [decodeFailed, setDecodeFailed] = useState(false);

  const columns = spriteManifest.columns;
  const fps = spriteManifest.framesPerSecond;
  const shouldAnimateSheet = !decodeFailed && sheetSpec.frameCount > 1;
  // Alternate two sheets. Move a layer to its next cell only while fully transparent.
  // Reverse at the end of speech so the tilted last pose never snaps back to upright.
  const speaking = normalizedPose === MEDMINI_STATES.SPEAKING;
  const count = sheetSpec.frameCount;
  const length = speaking ? (count - 1) * 2 : count;
  useEffect(() => {
    if (!loaded || !shouldAnimateSheet) return;
    const once = isOneShotMedminiState(normalizedPose);
    clock.setValue(0);
    const cycle = Animated.timing(clock, {
      toValue: 1,
      duration: Math.round((1000 * length) / fps),
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    const playback = once ? cycle : Animated.loop(cycle);
    playback.start(({ finished }) => {
      if (finished && once) onPoseCompleteRef.current?.(normalizedPose);
    });
    return () => playback.stop();
  }, [clock, loaded, fps, normalizedPose, length, shouldAnimateSheet, onPoseCompleteRef]);

  const layers = useMemo(() => {
    if (!shouldAnimateSheet) return [];
    const frame = (i) => (speaking && i >= count ? length - i : Math.min(i, count - 1));
    return [0, 1].map((parity) => {
      const times = [],
        x = [],
        y = [],
        alpha = [];
      function sample(i, cell, opacity) {
        const pos = getSpriteFramePosition(frame(cell), { columns, frameCount: count });
        times.push(i / length);
        x.push(-pos.col * width);
        y.push(-pos.row * cellHeight);
        alpha.push(opacity);
      }
      for (let i = 0; i <= length; i++) {
        if (i % 2 === parity) {
          // Keep the base opaque through the blend so brightness does not pulse.
          if (parity === 0 && i > 0) sample(i - 0.96, i, 1);
          sample(i, i, 1);
          if (parity === 0 && i < length) sample(i + 0.96, i, 1);
        } else if (i === 0) sample(i, 1, 0);
        else if (i === length) sample(i, i - 1, 0);
        else {
          sample(i - 0.01, i - 1, 0);
          sample(i + 0.01, i + 1, 0);
        }
      }
      const interpolate = (outputRange) => clock.interpolate({ inputRange: times, outputRange });
      return {
        width: width * columns,
        height: cellHeight * sheetSpec.rows,
        opacity: interpolate(alpha),
        transform: [{ translateX: interpolate(x) }, { translateY: interpolate(y) }],
      };
    });
  }, [cellHeight, columns, clock, sheetSpec, shouldAnimateSheet, width, speaking, count, length]);

  return (
    <>
      {(!loaded || !shouldAnimateSheet) && (
        <Image
          source={STATIC_PORTRAIT}
          style={{ width, height: cellHeight }}
          resizeMode="contain"
          fadeDuration={0}
        />
      )}
      {layers.map((layer, i) => (
        <React.Fragment key={i}>
          <Animated.Image
            source={sheetSource}
            style={[styles.sheetImage, layer, !loaded && styles.hidden]}
            resizeMode="stretch"
            fadeDuration={0}
            onLoad={() => setReadyMask((mask) => mask | (1 << i))}
            onError={() => setDecodeFailed(true)}
          />
        </React.Fragment>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { opacity: 0 },
  sheetImage: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});

export default React.memo(MedminiSprite);
