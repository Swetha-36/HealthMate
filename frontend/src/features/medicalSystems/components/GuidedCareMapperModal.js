import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { ArrowLeft, ChevronRight, ShieldAlert, Sparkles, X } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { useRegisterOverlayBlocker } from '../../../utils/launcherVisibility';
import { GUIDED_CARE_GOALS, getRoleMeta, getSystemMeta } from '../medicalSystemsCatalog';
import { getSystemIconComponent } from './SystemSelectorStrip';
import PrimaryButton from '../../../components/common/PrimaryButton';

export default function GuidedCareMapperModal({
  visible,
  onClose,
  onSelectRecommendation,
  onOpenEmergencySos,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const isTwoCol = width >= 520;
  const [selectedGoalKey, setSelectedGoalKey] = useState(null);

  useRegisterOverlayBlocker(visible, 'guided_care_mapper_modal');

  const selectedGoal = GUIDED_CARE_GOALS.find((g) => g.key === selectedGoalKey) || null;

  const handleClose = () => {
    setSelectedGoalKey(null);
    onClose?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            {selectedGoal ? (
              <TouchableOpacity
                onPress={() => setSelectedGoalKey(null)}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Back to care goals"
              >
                <ArrowLeft size={18} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ) : (
              <View style={styles.sparkWell}>
                <Sparkles size={18} color={COLORS.tealOnDark} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.overline}>
                {selectedGoal ? 'Step 2 of 2 · Matched Care' : 'Step 1 of 2 · Guided Mapper'}
              </Text>
              <Text style={TYPOGRAPHY.h2}>
                {selectedGoal ? selectedGoal.label : 'Help Me Choose a Doctor'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close care mapper"
            >
              <X size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {!selectedGoal ? (
              <>
                <Text style={styles.intro}>
                  Choose what you need help with today and HealthMate will map the best medical systems and exact specialist roles.
                </Text>
                <View style={styles.goalsGrid}>
                  {GUIDED_CARE_GOALS.map((goal) => (
                    <TouchableOpacity
                      key={goal.key}
                      onPress={() => setSelectedGoalKey(goal.key)}
                      accessibilityRole="button"
                      style={[
                        styles.goalCard,
                        isTwoCol && styles.goalCardHalf,
                        goal.emergencyFirst && styles.goalCardEmergency,
                      ]}
                    >
                      <View style={styles.goalTop}>
                        <Text
                          style={[
                            styles.goalTitle,
                            goal.emergencyFirst && styles.goalTitleEmergency,
                          ]}
                        >
                          {goal.label}
                        </Text>
                        <ChevronRight
                          size={16}
                          color={goal.emergencyFirst ? COLORS.dangerText : COLORS.primary}
                        />
                      </View>
                      <Text style={styles.goalSub}>{goal.subtitle}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : (
              <>
                {selectedGoal.emergencyFirst ? (
                  <View style={styles.emergencyBanner}>
                    <View style={styles.emergencyHead}>
                      <ShieldAlert size={18} color={COLORS.dangerText} />
                      <Text style={styles.emergencyTitle}>Acute Emergency Priority</Text>
                    </View>
                    <Text style={styles.emergencyBody}>
                      For chest pain, stroke symptoms, breathing difficulty, trauma, or severe bleeding, always use Emergency SOS and 24/7 Allopathy ER immediately.
                    </Text>
                    <PrimaryButton
                      title="Open Emergency SOS"
                      danger
                      size="sm"
                      icon={<ShieldAlert size={14} color={COLORS.textInverse} />}
                      onPress={() => {
                        handleClose();
                        onOpenEmergencySos?.();
                      }}
                    />
                  </View>
                ) : null}

                <Text style={styles.intro}>
                  Recommended practitioner paths for {selectedGoal.label.toLowerCase()}:
                </Text>

                {selectedGoal.recommendations.map((rec) => {
                  const sys = getSystemMeta(rec.systemKey);
                  const role = getRoleMeta(rec.roleKey);
                  const IconComp = getSystemIconComponent(sys.icon || sys.key);
                  return (
                    <View key={`${rec.systemKey}_${rec.roleKey}`} style={styles.recCard}>
                      <View style={styles.recTop}>
                        <View style={styles.recIconWell}>
                          <IconComp size={18} color={COLORS.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.recSystem}>
                            {sys.shortLabel} · {sys.councilName.split('—')[0].trim()}
                          </Text>
                          <Text style={styles.recRole}>{role?.title || sys.name}</Text>
                        </View>
                      </View>
                      <Text style={styles.recWhy}>{rec.why}</Text>
                      <PrimaryButton
                        title={`View ${role?.shortTitle || sys.shortLabel} Doctors`}
                        size="sm"
                        onPress={() => {
                          handleClose();
                          onSelectRecommendation?.(rec.systemKey, rec.roleKey);
                        }}
                      />
                    </View>
                  );
                })}
              </>
            )}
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
      maxWidth: 600,
      maxHeight: '86%',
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
      gap: SPACING.sm + 2,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md + 2,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    sparkWell: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.navyPrimary,
      alignItems: 'center',
      justifyContent: 'center',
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
    scroll: {
      flexShrink: 1,
    },
    scrollContent: {
      padding: SPACING.lg,
      gap: SPACING.md,
    },
    intro: {
      fontSize: 13.5,
      lineHeight: 20,
      color: COLORS.textSecondary,
    },
    goalsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm + 2,
    },
    goalCard: {
      width: '100%',
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: SPACING.md,
      gap: 4,
    },
    goalCardHalf: {
      width: '48.2%',
    },
    goalCardEmergency: {
      backgroundColor: COLORS.dangerBg,
      borderColor: COLORS.pinkBorder,
    },
    goalTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    goalTitle: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    goalTitleEmergency: {
      color: COLORS.dangerText,
    },
    goalSub: {
      fontSize: 12,
      lineHeight: 17,
      color: COLORS.textSecondary,
    },
    emergencyBanner: {
      backgroundColor: COLORS.dangerBg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    emergencyHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    emergencyTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.dangerText,
    },
    emergencyBody: {
      fontSize: 12.5,
      lineHeight: 18,
      color: COLORS.dangerText,
    },
    recCard: {
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    recTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    recIconWell: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recSystem: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    recRole: {
      fontSize: 15,
      fontWeight: '700',
      color: COLORS.textPrimary,
      marginTop: 1,
    },
    recWhy: {
      fontSize: 13,
      lineHeight: 19,
      color: COLORS.textSecondary,
    },
  })
);
