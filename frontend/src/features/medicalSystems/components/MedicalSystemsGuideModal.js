import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Building2, Search, ShieldAlert, ShieldCheck, X } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { useRegisterOverlayBlocker } from '../../../utils/launcherVisibility';
import { MEDICAL_SYSTEMS_CATALOG } from '../medicalSystemsCatalog';
import { getSystemIconComponent } from './SystemSelectorStrip';
import PrimaryButton from '../../../components/common/PrimaryButton';
import SecondaryButton from '../../../components/common/SecondaryButton';

export default function MedicalSystemsGuideModal({
  visible,
  systems = MEDICAL_SYSTEMS_CATALOG,
  onClose,
  onSelectSystem,
  onSelectRole,
  onViewHospitals,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const [query, setQuery] = useState('');

  useRegisterOverlayBlocker(visible, 'medical_systems_guide_modal');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return systems;
    return systems.filter((sys) => {
      const roleText = (sys.roles || [])
        .map((r) => `${r.title} ${r.subtitle} ${(r.treatsKeywords || []).join(' ')}`)
        .join(' ');
      const hay =
        `${sys.name} ${sys.shortLabel} ${sys.degrees} ${sys.councilName} ${sys.bestSuitedFor} ${roleText}`.toLowerCase();
      return hay.includes(q);
    });
  }, [systems, query]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.overline}>Authoritative Indian Taxonomy</Text>
              <Text style={TYPOGRAPHY.h2}>Compare 8 Medical Systems</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close medical systems guide"
            >
              <X size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <Search size={16} color={COLORS.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search system, degree (BAMS, BDS, BHMS), council, or role..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="Clear search">
                <X size={16} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {filtered.map((sys) => {
              const IconComp = getSystemIconComponent(sys.icon || sys.key);
              const isAllopathy = sys.key === 'allopathy';
              return (
                <View key={sys.key} style={styles.systemCard}>
                  <View style={styles.sysHeader}>
                    <View style={[styles.iconWell, isAllopathy && styles.iconWellNavy]}>
                      <IconComp
                        size={18}
                        color={isAllopathy ? COLORS.tealOnDark : COLORS.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sysName}>{sys.name}</Text>
                      <Text style={styles.sysDegrees}>{sys.degrees}</Text>
                    </View>
                    <View style={styles.councilBadge}>
                      <ShieldCheck size={11} color={COLORS.secondaryDark} />
                      <Text style={styles.councilText} numberOfLines={1}>
                        {sys.councilName.split('—')[0].trim()}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.bestForLabel}>Best suited for</Text>
                  <Text style={styles.bestForText}>{sys.bestSuitedFor}</Text>

                  <View
                    style={[
                      styles.scopeBox,
                      isAllopathy ? styles.scopeEmergency : styles.scopeRespectful,
                    ]}
                  >
                    {isAllopathy ? (
                      <ShieldAlert size={13} color={COLORS.dangerText} />
                    ) : (
                      <ShieldCheck size={13} color={COLORS.infoText} />
                    )}
                    <Text
                      style={[
                        styles.scopeText,
                        isAllopathy ? styles.scopeEmergencyText : styles.scopeInfoText,
                      ]}
                    >
                      {sys.scopeDisclaimer}
                    </Text>
                  </View>

                  <Text style={styles.rolesHeading}>
                    Core Doctor Roles ({sys.roles?.length || 0})
                  </Text>
                  <View style={styles.rolesWrap}>
                    {(sys.roles || []).map((role) => (
                      <TouchableOpacity
                        key={role.roleKey}
                        onPress={() => {
                          onSelectRole?.(sys.key, role.roleKey);
                          onClose?.();
                        }}
                        accessibilityRole="button"
                        style={styles.roleChip}
                      >
                        <Text style={styles.roleChipText}>{role.shortTitle || role.title}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.cardActions}>
                    <SecondaryButton
                      title="Nearest Hospitals"
                      size="sm"
                      icon={<Building2 size={14} color={COLORS.primary} />}
                      onPress={() => {
                        onViewHospitals?.(sys.key);
                        onClose?.();
                      }}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      title="View Doctors"
                      size="sm"
                      onPress={() => {
                        onSelectSystem?.(sys.key);
                        onClose?.();
                      }}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              );
            })}
            {filtered.length === 0 ? (
              <Text style={styles.emptyText}>No medical systems match &ldquo;{query}&rdquo;.</Text>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    sheet: {
      width: '100%',
      maxWidth: 640,
      maxHeight: '88%',
      alignSelf: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: COLORS.border,
      overflow: 'hidden',
      ...SHADOWS.elevated,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
      paddingBottom: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    overline: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      color: COLORS.primary,
      marginBottom: 2,
    },
    closeBtn: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginHorizontal: SPACING.lg,
      marginVertical: SPACING.md,
      paddingHorizontal: SPACING.md,
      minHeight: 42,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    searchInput: {
      flex: 1,
      fontSize: 13.5,
      color: COLORS.textPrimary,
      paddingVertical: 8,
    },
    scroll: {
      flexShrink: 1,
    },
    scrollContent: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.xl,
      gap: SPACING.md,
    },
    systemCard: {
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    sysHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    iconWell: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWellNavy: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navyPrimary,
    },
    sysName: {
      fontSize: 15,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    sysDegrees: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.primary,
      marginTop: 1,
    },
    councilBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
      maxWidth: 120,
    },
    councilText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.secondaryDark,
    },
    bestForLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    bestForText: {
      fontSize: 13,
      lineHeight: 19,
      color: COLORS.textSecondary,
    },
    scopeBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: RADIUS.md,
      borderWidth: 1,
    },
    scopeEmergency: {
      backgroundColor: COLORS.dangerBg,
      borderColor: COLORS.pinkBorder,
    },
    scopeRespectful: {
      backgroundColor: COLORS.infoBg,
      borderColor: COLORS.border,
    },
    scopeText: {
      flex: 1,
      fontSize: 11.5,
      lineHeight: 16,
      fontWeight: '600',
    },
    scopeEmergencyText: {
      color: COLORS.dangerText,
    },
    scopeInfoText: {
      color: COLORS.infoText,
    },
    rolesHeading: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    rolesWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    roleChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    roleChipText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.secondaryDark,
    },
    cardActions: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: 4,
    },
    emptyText: {
      fontSize: 13.5,
      color: COLORS.textMuted,
      textAlign: 'center',
      paddingVertical: SPACING.xl,
    },
  })
);
