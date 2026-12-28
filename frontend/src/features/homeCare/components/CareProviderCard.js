import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  BadgeCheck,
  Languages,
  ShieldCheck,
  Star,
  Stethoscope,
  UserCheck,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { CATEGORY_LABELS, formatCareInr } from '../careProvidersCatalog';

export default function CareProviderCard({ provider, onPress }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const isClinical = provider.clinicalTier === 'clinical';
  const initials = String(provider.fullName || 'CP')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View and book ${provider.fullName}, ${CATEGORY_LABELS[provider.category] || provider.category}`}
      style={[styles.card, depthEnabled && LAYER_STYLES.card]}
    >
      <View style={styles.topRow}>
        <View style={[styles.avatar, isClinical ? styles.avatarClinical : styles.avatarSupport]}>
          <Text style={styles.avatarText}>{initials}</Text>
          {provider.govIdVerified ? (
            <View style={styles.verifyDot}>
              <BadgeCheck size={13} color={COLORS.primary} />
            </View>
          ) : null}
        </View>

        <View style={styles.meta}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {provider.fullName}
            </Text>
            <View style={styles.ratingBox}>
              <Star size={11} color={COLORS.warningText} />
              <Text style={styles.ratingText}>{provider.rating}</Text>
            </View>
          </View>
          <Text style={styles.qual} numberOfLines={1}>
            {provider.qualification}
          </Text>
          <View style={styles.badgesRow}>
            <View style={[styles.tierPill, isClinical ? styles.tierClinical : styles.tierNonClinical]}>
              {isClinical ? (
                <Stethoscope size={11} color={COLORS.primary} />
              ) : (
                <UserCheck size={11} color={COLORS.infoText} />
              )}
              <Text style={[styles.tierText, isClinical ? styles.tierTextClinical : styles.tierTextNonClinical]}>
                {isClinical ? 'Clinical' : 'Non-Clinical Support'}
              </Text>
            </View>
            <View style={styles.bgcPill}>
              <ShieldCheck size={11} color={COLORS.primary} />
              <Text style={styles.bgcText}>ID & BG Checked</Text>
            </View>
          </View>
        </View>
      </View>

      {!isClinical ? (
        <Text style={styles.scopeNote} numberOfLines={2}>
          {provider.scopeNotice}
        </Text>
      ) : null}

      <View style={styles.langsRow}>
        <Languages size={12} color={COLORS.textMuted} />
        {(provider.languages || []).map((lang) => (
          <View key={lang} style={styles.langChip}>
            <Text style={styles.langText}>{lang}</Text>
          </View>
        ))}
        <Text style={styles.expText}>{provider.experienceYears}y exp</Text>
      </View>

      <View style={styles.footer}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.agency} numberOfLines={1}>
            {provider.agencyName} · {provider.replacementPolicy}
          </Text>
        </View>
        <View style={styles.priceWrap}>
          <Text style={styles.price}>
            {formatCareInr(provider.category === 'physiotherapist' ? provider.hourlyRateInr : provider.shiftRateInr)}
          </Text>
          <Text style={styles.priceUnit}>
            {provider.category === 'physiotherapist'
              ? '/session'
              : provider.category === 'hospital_companion'
                ? '/trip'
                : '/shift'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      marginBottom: SPACING.sm + 4,
    },
    topRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    avatar: {
      width: 50,
      height: 50,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    avatarClinical: { backgroundColor: COLORS.primaryLight },
    avatarSupport: { backgroundColor: COLORS.navySoft },
    avatarText: { fontSize: 16, fontWeight: '800', color: COLORS.infoText },
    verifyDot: {
      position: 'absolute',
      right: -3,
      bottom: -3,
      backgroundColor: COLORS.surface,
      borderRadius: 10,
      padding: 1,
    },
    meta: { flex: 1, minWidth: 0 },
    nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    name: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
    ratingBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.warningBg,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: RADIUS.full,
    },
    ratingText: {
      fontSize: 11,
      fontWeight: '800',
      color: COLORS.warningText,
      fontVariant: ['tabular-nums'],
    },
    qual: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    tierPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    tierClinical: { backgroundColor: COLORS.primarySoft },
    tierNonClinical: { backgroundColor: COLORS.navySoft },
    tierText: { fontSize: 10.5, fontWeight: '700' },
    tierTextClinical: { color: COLORS.primary },
    tierTextNonClinical: { color: COLORS.infoText },
    bgcPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    bgcText: { fontSize: 10.5, fontWeight: '700', color: COLORS.primary },
    scopeNote: {
      marginTop: 9,
      fontSize: 11.5,
      lineHeight: 16,
      color: COLORS.textSecondary,
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    langsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 5,
      marginTop: 10,
    },
    langChip: {
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    langText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
    expText: {
      marginLeft: 'auto',
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.textMuted,
      fontVariant: ['tabular-nums'],
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    agency: { fontSize: 11, color: COLORS.textSecondary },
    priceWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
    price: {
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    priceUnit: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  })
);
