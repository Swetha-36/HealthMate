import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, Compass, Stethoscope, X } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { findDirectServiceShortcut } from '../../constants/servicesConfig';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useServiceSearch } from '../../hooks/useServiceSearch';
import ServiceSearch from './ServiceSearch';
import ServiceDrawerRow from './ServiceDrawerRow';
import ServiceEmptyState from './ServiceEmptyState';

/**
 * Full-height left overlay Healthcare Services sidebar.
 * Keeps underlying screen mounted, supports swipe-to-close, backdrop tap,
 * Android hardware back, local search, keyboard safety, and reduced motion.
 */
export default function ServicesDrawer({
  visible,
  onClose,
  onSelectCategory,
  onOpenMedmini,
  onOpenStaffPortal,
  onReplayTour,
}) {
  const { COLORS, SHADOWS } = useAppTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { query, setQuery, clear, hasQuery, results } = useServiceSearch();

  const drawerWidth = Math.min(Math.round(width * 0.86), 380);
  const [rendered, setRendered] = useState(visible);
  const [progress] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [dragX] = useState(() => new Animated.Value(0));
  if (visible && !rendered) setRendered(true);
  if (!visible && rendered && reduceMotion) setRendered(false);

  useEffect(() => {
    if (visible) {
      dragX.setValue(0);
      if (reduceMotion) {
        progress.setValue(1);
        return undefined;
      }
      const anim = Animated.timing(progress, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      });
      anim.start();
      return () => anim.stop();
    }

    if (reduceMotion) {
      progress.setValue(0);
      clear();
      return undefined;
    }
    if (!rendered) return undefined;
    const anim = Animated.timing(progress, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    anim.start(({ finished }) => {
      if (finished) {
        setRendered(false);
        clear();
      }
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduceMotion]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dx < -10 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderMove: (_, gesture) => {
          if (gesture.dx < 0) {
            dragX.setValue(gesture.dx);
          }
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -drawerWidth * 0.25 || gesture.vx < -0.6) {
            onClose?.();
          } else {
            Animated.spring(dragX, {
              toValue: 0,
              useNativeDriver: Platform.OS !== 'web',
              bounciness: 0,
              speed: 22,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          dragX.setValue(0);
        },
      }),
    [drawerWidth, dragX, onClose],
  );

  if (!rendered) return null;

  const primaryResults = results.filter((item) => item.group === 'primary');
  const priorityResults = results.filter((item) => item.group === 'priority');

  const handleRowPress = (item) => {
    if (item.action === 'OPEN_MEDMINI') {
      onOpenMedmini?.();
      return;
    }
    const shortcut = findDirectServiceShortcut(query, item);
    if (shortcut) {
      onSelectCategory?.(item, shortcut);
      return;
    }
    onSelectCategory?.(item, null);
  };

  const backdropStyle = {
    opacity: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
    }),
  };

  const translateX = Animated.add(
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [-drawerWidth, 0],
    }),
    dragX,
  );

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <View style={styles.root}>
          <Animated.View style={[styles.backdrop, backdropStyle]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close services menu"
            />
          </Animated.View>

          <Animated.View
            {...panResponder.panHandlers}
            accessibilityViewIsModal
            style={[
              styles.drawer,
              SHADOWS.elevated,
              { width: drawerWidth, transform: [{ translateX }] },
            ]}
          >
            <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left']}>
              <KeyboardAvoidingView
                style={styles.flexOne}
                enabled={Platform.OS === 'ios'}
                behavior="padding"
              >
                <View style={styles.header}>
                  <Text style={styles.heading} accessibilityRole="header">
                    Services
                  </Text>
                  <TouchableOpacity
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="Close services sidebar"
                    style={styles.closeBtn}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <X size={20} color={COLORS.textPrimary} strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>

                <View style={styles.searchWrap}>
                  <ServiceSearch value={query} onChangeText={setQuery} onClear={clear} />
                </View>

                <ScrollView
                  style={styles.scroll}
                  contentContainerStyle={styles.scrollContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {results.length === 0 ? (
                    <ServiceEmptyState query={query} onClear={clear} />
                  ) : (
                    <>
                      <View style={styles.group}>
                        {primaryResults.map((item) => (
                          <ServiceDrawerRow
                            key={item.id}
                            item={item}
                            onPress={() => handleRowPress(item)}
                          />
                        ))}
                      </View>

                      {primaryResults.length > 0 && priorityResults.length > 0 ? (
                        <View style={styles.divider} />
                      ) : null}

                      {priorityResults.length > 0 ? (
                        <View style={styles.group}>
                          {priorityResults.map((item) => (
                            <ServiceDrawerRow
                              key={item.id}
                              item={item}
                              onPress={() => handleRowPress(item)}
                            />
                          ))}
                        </View>
                      ) : null}
                    </>
                  )}

                  {hasQuery && results.length > 0 ? (
                    <Text style={styles.searchHint}>
                      Showing {results.length} matching{' '}
                      {results.length === 1 ? 'category' : 'categories'}
                    </Text>
                  ) : null}
                </ScrollView>

                {onReplayTour || onOpenStaffPortal ? (
                  <View style={styles.footerWrap}>
                    {onReplayTour ? (
                      <TouchableOpacity
                        onPress={onReplayTour}
                        accessibilityRole="button"
                        accessibilityLabel="Replay interactive spotlight tour"
                        style={[styles.staffPortalRow, styles.tourRowSpacing]}
                      >
                        <View style={styles.tourIcon}>
                          <Compass size={17} color={COLORS.primary} />
                        </View>
                        <View style={styles.staffPortalCopy}>
                          <Text style={styles.staffPortalTitle}>
                            Interactive App Tour
                          </Text>
                          <Text style={styles.staffPortalSub}>
                            Guided spotlight walkthrough with voice
                          </Text>
                        </View>
                        <ChevronRight size={17} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    ) : null}
                    {onOpenStaffPortal ? (
                      <TouchableOpacity
                        onPress={onOpenStaffPortal}
                        accessibilityRole="button"
                        accessibilityLabel="Open Doctor and Hospital Staff Portal"
                        style={styles.staffPortalRow}
                      >
                        <View style={styles.staffPortalIcon}>
                          <Stethoscope size={17} color={COLORS.primary} />
                        </View>
                        <View style={styles.staffPortalCopy}>
                          <Text style={styles.staffPortalTitle}>
                            Doctor &amp; Hospital Staff Portal
                          </Text>
                          <Text style={styles.staffPortalSub}>
                            Clinician, hospital admin &amp; ambulance login
                          </Text>
                        </View>
                        <ChevronRight size={17} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </KeyboardAvoidingView>
            </SafeAreaView>
          </Animated.View>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    root: {
      flex: 1,
      flexDirection: 'row',
    },
    flexOne: {
      flex: 1,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: COLORS.overlayNavyStrong,
    },
    drawer: {
      height: '100%',
      backgroundColor: COLORS.surface,
      borderTopRightRadius: 26,
      borderBottomRightRadius: 26,
      borderRightWidth: 1,
      borderRightColor: COLORS.borderLight,
      overflow: 'hidden',
    },
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.surface,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.sm,
    },
    heading: {
      fontSize: 22,
      fontWeight: '700',
      color: COLORS.textPrimary,
      letterSpacing: -0.3,
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    searchWrap: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.xs,
      paddingBottom: SPACING.md,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.xl,
      flexGrow: 1,
    },
    group: {
      gap: 4,
    },
    divider: {
      height: 1,
      backgroundColor: COLORS.borderLight,
      marginVertical: SPACING.sm,
      marginHorizontal: SPACING.sm,
    },
    searchHint: {
      fontSize: 12,
      color: COLORS.textMuted,
      textAlign: 'center',
      marginTop: SPACING.md,
    },
    footerWrap: {
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
      backgroundColor: COLORS.surface,
    },
    staffPortalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 2,
      minHeight: 46,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: 6,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    staffPortalIcon: {
      width: 34,
      height: 34,
      borderRadius: RADIUS.sm,
      backgroundColor: COLORS.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tourIcon: {
      width: 34,
      height: 34,
      borderRadius: RADIUS.sm,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tourRowSpacing: {
      marginBottom: SPACING.xs + 2,
    },
    staffPortalCopy: {
      flex: 1,
      minWidth: 0,
    },
    staffPortalTitle: {
      fontSize: 13.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    staffPortalSub: {
      fontSize: 11.5,
      color: COLORS.textMuted,
      marginTop: 1,
    },
  }),
);
