import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Baby, CheckCircle2, HeartPulse, ShieldCheck } from 'lucide-react-native';
import { DEMO_PERSONAS, applyDemoPersona } from '../../constants/demoPersonas';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useToast } from '../../contexts/ToastContext';
import { profileService } from '../../services/profileService';
import { pregnancyService } from '../../services/pregnancyService';

export default function DemoPersonaSwitcher() {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { profile, pregnancyProfile, refreshAll } = useAppData();
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState(null);

  const activeId =
    profile?.fullName === 'Ananya Rao'
      ? 'ananya'
      : profile?.fullName === 'Arjun Mehta'
        ? 'arjun'
        : profile?.fullName === 'Eleanor Vance'
          ? 'eleanor'
          : pregnancyProfile?.isActive
            ? 'ananya'
            : String(profile?.gender || '').toLowerCase() === 'male'
              ? 'arjun'
              : 'eleanor';

  const handleSelect = async (persona) => {
    if (busyId) return;
    setBusyId(persona.id);
    try {
      const result = await applyDemoPersona(persona.id, {
        profileService,
        pregnancyService,
        refreshAll,
      });
      showToast({
        type: 'success',
        title: `Switched to ${persona.fullName}`,
        message:
          result.mode === 'REMOTE'
            ? `Updated live profile (${persona.shortLabel.split('•')[1]?.trim() || persona.gender}).`
            : persona.tagline,
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Could not switch persona',
        message: err.message || 'Try again.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const getIcon = (id) => {
    if (id === 'ananya') return Baby;
    if (id === 'arjun') return ShieldCheck;
    return HeartPulse;
  };

  return (
    <View style={styles.list}>
      {DEMO_PERSONAS.map((persona) => {
        const selected = activeId === persona.id;
        const Icon = getIcon(persona.id);
        const loading = busyId === persona.id;
        return (
          <TouchableOpacity
            key={persona.id}
            activeOpacity={0.82}
            disabled={Boolean(busyId)}
            onPress={() => handleSelect(persona)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Switch demo persona to ${persona.fullName}`}
            style={[styles.card, selected && styles.cardActive]}
          >
            <View style={[styles.iconWell, selected && styles.iconWellActive]}>
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Icon
                  size={16}
                  color={persona.id === 'arjun' && !selected ? COLORS.danger : COLORS.primary}
                />
              )}
            </View>
            <View style={styles.copy}>
              <Text style={[styles.title, selected && styles.titleActive]} numberOfLines={1}>
                {persona.shortLabel}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {persona.tagline}
              </Text>
            </View>
            {selected ? <CheckCircle2 size={18} color={COLORS.primary} /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    list: {
      gap: 8,
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.md,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 2,
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      borderWidth: 1.25,
      borderColor: COLORS.borderLight,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm + 2,
    },
    cardActive: {
      backgroundColor: COLORS.primarySoft,
      borderColor: COLORS.primary,
    },
    iconWell: {
      width: 34,
      height: 34,
      borderRadius: RADIUS.sm,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWellActive: {
      backgroundColor: COLORS.surface,
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
    },
    titleActive: {
      color: COLORS.primary,
    },
    sub: {
      ...TYPOGRAPHY.caption,
      marginTop: 1,
    },
  })
);
