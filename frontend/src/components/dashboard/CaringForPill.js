import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, ChevronDown, ChevronRight, Users, X } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';

/**
 * Compact family-first "Caring for" switcher on HomeScreen.
 * Lets caregivers immediately see or switch context between Self and parents/family
 * without mutating backend records or breaking active queries.
 */
export default function CaringForPill({
  familyMembers = [],
  selectedMemberId = 'self',
  onSelectMember,
  onOpenFamilyHub,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const [sheetVisible, setSheetVisible] = useState(false);

  useRegisterOverlayBlocker(sheetVisible, 'caring_for_sheet');

  const extraMembers = Array.isArray(familyMembers)
    ? familyMembers.filter(
        (m) => String(m.relationship || m.relation || '').trim().toLowerCase() !== 'self'
      )
    : [];
  const hasMembers = extraMembers.length > 0;
  const selectedMember = hasMembers
    ? extraMembers.find((m) => m.id === selectedMemberId) || null
    : null;

  const displayTarget = selectedMember
    ? selectedMember.fullName || selectedMember.name || 'Family member'
    : 'Self';
  const relationLabel = selectedMember
    ? selectedMember.relationship || selectedMember.relation || 'Family'
    : null;

  const handlePressPill = () => {
    if (!hasMembers) {
      onOpenFamilyHub?.();
      return;
    }
    setSheetVisible(true);
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={handlePressPill}
        accessibilityRole="button"
        accessibilityLabel={
          hasMembers
            ? `Caring for ${displayTarget}. Tap to switch family member`
            : 'Caring for Self. Tap to add parents or family'
        }
        style={styles.pill}
      >
        <View style={styles.iconWell}>
          <Users size={15} color={COLORS.primary} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.label} numberOfLines={1}>
            Caring for: <Text style={styles.target}>{displayTarget}</Text>
            {relationLabel ? (
              <Text style={styles.relation}> · {relationLabel}</Text>
            ) : null}
          </Text>
          {!hasMembers ? (
            <Text style={styles.subLabel} numberOfLines={1}>
              Add parents or family
            </Text>
          ) : null}
        </View>
        <ChevronDown size={15} color={COLORS.primary} />
      </TouchableOpacity>

      <Modal
        visible={sheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSheetVisible(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSheetVisible(false)}
            accessibilityLabel="Close caring for selector"
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleWrap}>
                <Text style={styles.sheetTitle}>Who are you caring for?</Text>
                <Text style={styles.sheetSub}>
                  Keep focus on yourself, parents, or family members
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSheetVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close selector"
                style={styles.closeBtn}
              >
                <X size={18} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                onPress={() => {
                  onSelectMember?.('self');
                  setSheetVisible(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: !selectedMember }}
                style={[styles.row, !selectedMember && styles.rowActive]}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowName}>Self</Text>
                  <Text style={styles.rowMeta}>Your personal health dashboard</Text>
                </View>
                {!selectedMember ? (
                  <Check size={18} color={COLORS.primary} />
                ) : null}
              </TouchableOpacity>

              {extraMembers.map((member) => {
                const active = selectedMember?.id === member.id;
                const memberName = member.fullName || member.name || 'Family member';
                const memberRel = member.relationship || member.relation || 'Family';
                return (
                  <TouchableOpacity
                    key={member.id}
                    onPress={() => {
                      onSelectMember?.(member.id);
                      setSheetVisible(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.row, active && styles.rowActive]}
                  >
                    <View style={styles.rowText}>
                      <Text style={styles.rowName}>{memberName}</Text>
                      <Text style={styles.rowMeta}>
                        {memberRel}
                        {member.city ? ` · ${member.city}` : ''}
                      </Text>
                    </View>
                    {active ? <Check size={18} color={COLORS.primary} /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              onPress={() => {
                setSheetVisible(false);
                onOpenFamilyHub?.();
              }}
              accessibilityRole="button"
              style={styles.hubLink}
            >
              <Users size={16} color={COLORS.primary} />
              <Text style={styles.hubLinkText}>Manage Family Hub</Text>
              <ChevronRight size={16} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      alignSelf: 'flex-start',
      maxWidth: '100%',
    },
    iconWell: {
      width: 26,
      height: 26,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: {
      flexShrink: 1,
      minWidth: 0,
    },
    label: {
      fontSize: 12.5,
      fontWeight: '600',
      color: COLORS.secondaryDark,
    },
    target: {
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    relation: {
      fontWeight: '600',
      color: COLORS.primary,
    },
    subLabel: {
      fontSize: 11,
      color: COLORS.textMuted,
      marginTop: 1,
    },
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      justifyContent: 'flex-end',
      padding: SPACING.md,
    },
    sheet: {
      width: '100%',
      maxWidth: 520,
      maxHeight: '72%',
      alignSelf: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: SPACING.lg,
      paddingTop: SPACING.sm,
      ...SHADOWS.elevated,
    },
    sheetHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: COLORS.border,
      alignSelf: 'center',
      marginBottom: SPACING.md,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    sheetTitleWrap: {
      flex: 1,
    },
    sheetTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    sheetSub: {
      fontSize: 12.5,
      color: COLORS.textSecondary,
      marginTop: 2,
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    list: {
      flexShrink: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 52,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      backgroundColor: COLORS.background,
      marginBottom: SPACING.xs + 2,
    },
    rowActive: {
      backgroundColor: COLORS.primarySoft,
      borderColor: COLORS.primary,
    },
    rowText: {
      flex: 1,
      paddingRight: SPACING.sm,
    },
    rowName: {
      fontSize: 14.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    rowMeta: {
      fontSize: 12,
      color: COLORS.textSecondary,
      marginTop: 1,
    },
    hubLink: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 44,
      marginTop: SPACING.sm,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    hubLinkText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: COLORS.secondaryDark,
    },
  })
);
