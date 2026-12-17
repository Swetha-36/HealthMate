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

const STATIC_PORTRAIT = require('../../../assets/medmini/medmini.png');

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
export default function MedminiSprite({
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

  const [frameIndex, setFrameIndex] = useState(0);
  const [decodeFailed, setDecodeFailed] = useState(false);

  const [floatY] = useState(() => new Animated.Value(0));
  const onPoseCompleteRef = useRef(onPoseComplete);
  useEffect(() => { onPoseCompleteRef.current = onPoseComplete; }, [onPoseComplete]);

  const columns = Number(spriteManifest?.columns) || 6;
  const frameW = Number(spriteManifest?.frameWidth) || 288;
  const frameH = Number(spriteManifest?.frameHeight) || 320;
  const fps = Number(spriteManifest?.framesPerSecond) || 12;
  const cellHeight = Math.round((width * frameH) / frameW);

  const shouldAnimateSheet = Boolean(
    active &&
      !reduceMotion &&
      !decodeFailed &&
      sheetSpec &&
      sheetSource &&
      normalizedPose !== MEDMINI_STATES.IDLE &&
      normalizedPose !== MEDMINI_STATES.ERROR
  );

  // Never display the previous sheet's frame index on a pose change.
  const playbackKey = active ? normalizedPose : 'inactive';
  const [previousKey, setPreviousKey] = useState(playbackKey);
  if (previousKey !== playbackKey) {
    setPreviousKey(playbackKey);
    setFrameIndex(0);
    setDecodeFailed(false);
  }

  // Sprite frame playback timer (cleaned up on blur, background, unmount, or pose switch)
  useEffect(() => {
    if (!shouldAnimateSheet || !sheetSpec) {
      return undefined;
    }

    const totalFrames = Math.max(1, Number(sheetSpec.frameCount) || 1);
    const intervalMs = Math.max(40, Math.round(1000 / fps));
    let current = 0;

    const timer = setInterval(() => {
      current += 1;
      if (current >= totalFrames) {
        if (isOneShotMedminiState(normalizedPose)) {
          clearInterval(timer);
          onPoseCompleteRef.current?.(normalizedPose);
          return;
        }
        current = 0;
      }
      setFrameIndex(current);
    }, intervalMs);

    return () => {
      clearInterval(timer);
    };
  }, [fps, normalizedPose, sheetSpec, shouldAnimateSheet]);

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
      ])
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [floatEnabled, floatY]);

  const frameStyle = useMemo(() => {
    if (!shouldAnimateSheet || !sheetSpec) return null;
    const rows = Math.max(1, Number(sheetSpec.rows) || 1);
    const pos = getSpriteFramePosition(frameIndex, {
      columns,
      frameCount: sheetSpec.frameCount,
    });
    return {
      width: width * columns,
      height: cellHeight * rows,
      transform: [
        { translateX: -pos.col * width },
        { translateY: -pos.row * cellHeight },
      ],
    };
  }, [cellHeight, columns, frameIndex, sheetSpec, shouldAnimateSheet, width]);

  const motionStyle = reduceMotion
    ? undefined
    : /** @type {any} */ ({ transform: [{ translateY: floatY }] });

  return (
    <Animated.View
      style={[
        styles.viewport,
        { width, height: cellHeight },
        motionStyle,
      ]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      pointerEvents="none"
    >
      {shouldAnimateSheet && frameStyle && sheetSource ? (
        <Image
          source={sheetSource}
          style={[styles.sheetImage, frameStyle]}
          resizeMode="stretch"
          fadeDuration={0}
          onError={() => setDecodeFailed(true)}
        />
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

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetImage: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
