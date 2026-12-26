import React, { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { MicOff, VideoOff } from 'lucide-react-native';
import { RADIUS, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

function WebVideoElement({ stream, muted = false, mirror = false }) {
  const videoRef = React.useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return undefined;
    if (el.srcObject !== stream) {
      el.srcObject = stream || null;
    }
    if (stream && typeof el.play === 'function') {
      el.play().catch(() => {});
    }
    return () => {
      if (el && el.srcObject === stream) {
        el.srcObject = null;
      }
    };
  }, [stream]);

  return React.createElement('video', {
    ref: videoRef,
    autoPlay: true,
    playsInline: true,
    muted,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      transform: mirror ? 'scaleX(-1)' : 'none',
      borderRadius: 14,
      display: 'block',
    },
  });
}

function getInitials(name = 'User') {
  return (
    String(name || 'U')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'U'
  );
}

export default function VideoStreamView({
  stream = null,
  name = 'Participant',
  subtitle = '',
  isLocal = false,
  mirror = false,
  videoEnabled = true,
  audioEnabled = true,
  activePulse = false,
  compact = false,
  style = null,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(0));

  const hasLiveVideoTrack =
    Boolean(stream) &&
    videoEnabled &&
    typeof stream.getVideoTracks === 'function' &&
    stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled !== false);

  useEffect(() => {
    if (!activePulse || reducedMotion) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [activePulse, reducedMotion, pulse]);

  const showWebVideo = Platform.OS === 'web' && hasLiveVideoTrack;

  return (
    <View style={[styles.container, style]}>
      {showWebVideo ? (
        <WebVideoElement stream={stream} muted={isLocal} mirror={mirror} />
      ) : (
        <View style={styles.avatarStage}>
          {activePulse && !reducedMotion ? (
            <Animated.View
              style={[
                compact ? styles.pulseRingCompact : styles.pulseRing,
                {
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.05] }),
                  transform: [
                    {
                      scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.38] }),
                    },
                  ],
                },
              ]}
            />
          ) : null}
          <View style={[styles.avatarCircle, compact && styles.avatarCircleCompact]}>
            <Text style={[styles.initials, compact && styles.initialsCompact]}>
              {getInitials(name)}
            </Text>
          </View>
          {!compact ? (
            <>
              <Text style={styles.nameText} numberOfLines={1}>
                {name}
              </Text>
              {subtitle ? (
                <Text style={styles.subText} numberOfLines={2}>
                  {subtitle}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
      )}

      {/* Subtle corner media status badges */}
      {(!audioEnabled || !videoEnabled) ? (
        <View style={[styles.statusCorner, compact && styles.statusCornerCompact]}>
          {!audioEnabled ? (
            <View style={styles.badgeOff}>
              <MicOff size={compact ? 10 : 12} color={COLORS.pinkOnDark} />
            </View>
          ) : null}
          {!videoEnabled ? (
            <View style={styles.badgeOff}>
              <VideoOff size={compact ? 10 : 12} color={COLORS.pinkOnDark} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: COLORS.navyDark,
      borderRadius: RADIUS.lg,
      overflow: 'hidden',
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarStage: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    pulseRing: {
      position: 'absolute',
      width: 112,
      height: 112,
      borderRadius: 56,
      borderWidth: 2,
      borderColor: COLORS.tealProgress,
    },
    pulseRingCompact: {
      position: 'absolute',
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 2,
      borderColor: COLORS.tealProgress,
    },
    avatarCircle: {
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: COLORS.navyPrimary,
      borderWidth: 2,
      borderColor: COLORS.tealProgress,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarCircleCompact: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1.5,
    },
    initials: {
      fontSize: 28,
      fontWeight: '800',
      color: COLORS.textOnDark,
    },
    initialsCompact: {
      fontSize: 15,
    },
    nameText: {
      marginTop: 12,
      fontSize: 17,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
    subText: {
      marginTop: 4,
      fontSize: 12.5,
      color: COLORS.textMutedOnDark,
      textAlign: 'center',
      maxWidth: 280,
    },
    statusCorner: {
      position: 'absolute',
      top: 10,
      right: 10,
      flexDirection: 'row',
      gap: 6,
    },
    statusCornerCompact: {
      top: 6,
      right: 6,
      gap: 4,
    },
    badgeOff: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: COLORS.overlayNavyStrong,
      borderWidth: 1,
      borderColor: COLORS.pinkOnDark,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
