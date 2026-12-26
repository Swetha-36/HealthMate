import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Activity, AlertTriangle, CheckCircle2, Clock, RotateCcw } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { pregnancyService } from '../../services/pregnancyService';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';
import StatusBadge from '../common/StatusBadge';

function formatElapsed(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function PregnancyKickCounter({
  gestationalWeek,
  sessions = [],
  onSessionSaved,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();

  const [running, setRunning] = useState(false);
  const [kickCount, setKickCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [saving, setSaving] = useState(false);
  const startedAtRef = useRef(null);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const startSession = () => {
    startedAtRef.current = new Date().toISOString();
    setKickCount(0);
    setElapsedSec(0);
    setRunning(true);
  };

  const resetSession = () => {
    setRunning(false);
    setKickCount(0);
    setElapsedSec(0);
    startedAtRef.current = null;
  };

  const recordKick = () => {
    if (!running) {
      startedAtRef.current = new Date().toISOString();
      setRunning(true);
    }
    setKickCount((c) => c + 1);
  };

  const saveSession = async (reducedFlag = null) => {
    setSaving(true);
    try {
      const reduced =
        reducedFlag !== null
          ? reducedFlag
          : kickCount < 10 && elapsedSec >= 7200;
      await pregnancyService.saveKickSession({
        gestationalWeek,
        kickCount,
        durationSeconds: elapsedSec,
        reducedMovementFlag: reduced,
        startedAt: startedAtRef.current || new Date().toISOString(),
        completedAt: new Date().toISOString(),
      });
      setRunning(false);
      setKickCount(0);
      setElapsedSec(0);
      startedAtRef.current = null;
      if (onSessionSaved) await onSessionSaved();
    } catch (err) {
      Alert.alert('Save Failed', err.message || 'Could not save kick session.');
    } finally {
      setSaving(false);
    }
  };

  const goalReached = kickCount >= 10;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Activity size={17} color={COLORS.primary} />
          <Text style={TYPOGRAPHY.h3}>Kick Counter (Weeks 28+)</Text>
        </View>
        {gestationalWeek < 28 ? (
          <StatusBadge label="Preview (< Wk 28)" tone="sage" />
        ) : goalReached ? (
          <StatusBadge label="Goal 10/10" tone="success" />
        ) : running ? (
          <StatusBadge label="Counting" tone="mint" showDot />
        ) : null}
      </View>

      <Text style={styles.helper}>
        Count 10 distinct movements (kicks, flutters, rolls) within 2 hours after a meal or rest.
      </Text>

      <View style={styles.counterRow}>
        <View style={styles.statCell}>
          <Text style={styles.bigCount}>{kickCount}</Text>
          <Text style={styles.statLabel}>of 10 kicks</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statCell}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Clock size={15} color={COLORS.primary} />
            <Text style={styles.timer}>{formatElapsed(elapsedSec)}</Text>
          </View>
          <Text style={styles.statLabel}>Elapsed time</Text>
        </View>
      </View>

      {goalReached ? (
        <View style={styles.okBanner}>
          <CheckCircle2 size={15} color={COLORS.successText} />
          <Text style={styles.okText}>10 movements recorded! Save your session below.</Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        {!running ? (
          <PrimaryButton
            title="Start Kick Session"
            onPress={startSession}
            style={{ flex: 1 }}
          />
        ) : (
          <>
            <PrimaryButton
              title="Tap Kick (+1)"
              onPress={recordKick}
              style={{ flex: 1.3 }}
            />
            <SecondaryButton
              title="Save"
              onPress={() => saveSession(null)}
              loading={saving}
              style={{ flex: 0.9 }}
            />
            <TouchableOpacity
              onPress={resetSession}
              style={styles.resetBtn}
              accessibilityRole="button"
              accessibilityLabel="Reset kick session"
            >
              <RotateCcw size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </>
        )}
      </View>

      <TouchableOpacity
        onPress={() => saveSession(true)}
        disabled={saving}
        style={styles.reducedLink}
        accessibilityRole="button"
      >
        <AlertTriangle size={14} color={COLORS.danger} />
        <Text style={styles.reducedLinkText}>
          Movements feel noticeably slowed or stopped — flag & contact OB-GYN now
        </Text>
      </TouchableOpacity>

      {sessions.length > 0 ? (
        <View style={styles.historyBlock}>
          <Text style={styles.historyTitle}>Recent Sessions</Text>
          {sessions.slice(0, 4).map((s) => (
            <View key={s.id} style={styles.historyRow}>
              <Text style={styles.historyMain}>
                Wk {s.gestationalWeek}: {s.kickCount} kicks in {formatElapsed(s.durationSeconds)}
              </Text>
              <StatusBadge
                label={s.reducedMovementFlag ? 'Check OB-GYN' : 'Recorded'}
                tone={s.reducedMovementFlag ? 'danger' : 'success'}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  helper: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    paddingVertical: SPACING.md,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 36,
    backgroundColor: COLORS.mintBorder,
  },
  bigCount: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.navyPrimary,
  },
  timer: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.navyPrimary,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 2,
  },
  okBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  okText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.successText,
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resetBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reducedLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADIUS.sm,
    padding: 9,
  },
  reducedLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.danger,
    flex: 1,
    lineHeight: 16,
  },
  historyBlock: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 6,
  },
  historyTitle: {
    ...TYPOGRAPHY.label,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyMain: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
}));
