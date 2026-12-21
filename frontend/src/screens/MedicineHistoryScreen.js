import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Clock, History, XCircle } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { medicineService } from '../services/medicineService';
import { useAppData } from '../hooks/useAppData';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import SkeletonLoader from '../components/common/SkeletonLoader';
import AdherenceChart from '../components/medicines/AdherenceChart';

const PERIODS = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];

export default function MedicineHistoryScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { medicines, todaySchedule } = useAppData();
  const patientId = route?.params?.patientId || 'patient_primary';
  const patientName = route?.params?.patientName || null;
  const [period, setPeriod] = useState('weekly');
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);

  useEffect(() => {
    let active = true;
    medicineService.getAdherenceReport(period, { patientId }).then((data) => {
      if (active) {
        setReport(data);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [period, patientId, medicines, todaySchedule]);

  const summary = report?.summary || {
    taken: 0,
    skipped: 0,
    missed: 0,
    unconfirmed: 0,
    totalDue: 0,
    adherencePercentage: 0,
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Medicine History"
        subtitle={patientName ? `${patientName} • Adherence & intake log` : 'Adherence & intake log'}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.container}>
        <View style={styles.segmentWrap}>
          {PERIODS.map((p) => {
            const active = p.key === period;
            return (
              <TouchableOpacity
                key={p.key}
                onPress={() => setPeriod(p.key)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    active && styles.segmentTextActive,
                  ]}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading && !report ? (
          <View style={styles.loaderWrap}>
            <SkeletonLoader rows={3} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <AdherenceChart
              summary={summary}
              dailyBreakdown={report?.dailyBreakdown || []}
              period={period}
            />

            <View style={styles.metricsGrid}>
              <Card style={styles.metricCard} padding={SPACING.md}>
                <CheckCircle2 size={17} color={COLORS.primary} />
                <Text style={[styles.metricValue, { color: COLORS.primary }]}>
                  {summary.taken}
                </Text>
                <Text style={styles.metricLabel}>Taken</Text>
              </Card>
              <Card style={styles.metricCard} padding={SPACING.md}>
                <XCircle size={17} color={COLORS.neutral} />
                <Text style={[styles.metricValue, { color: COLORS.neutral }]}>
                  {summary.skipped}
                </Text>
                <Text style={styles.metricLabel}>Skipped</Text>
              </Card>
              <Card style={styles.metricCard} padding={SPACING.md}>
                <AlertCircle size={17} color={COLORS.danger} />
                <Text style={[styles.metricValue, { color: COLORS.danger }]}>
                  {summary.missed}
                </Text>
                <Text style={styles.metricLabel}>Missed</Text>
              </Card>
              <Card style={styles.metricCard} padding={SPACING.md}>
                <Clock size={17} color={COLORS.warningText} />
                <Text style={[styles.metricValue, { color: COLORS.warningText }]}>
                  {summary.unconfirmed}
                </Text>
                <Text style={styles.metricLabel}>Unconfirmed</Text>
              </Card>
            </View>

            <Text style={styles.sectionTitle}>Dose Log</Text>

            {!report?.logs || report.logs.length === 0 ? (
              <EmptyState
                icon={<History size={22} color={COLORS.primary} />}
                title="No history in this period"
                message="Your confirmed, skipped, and missed doses will appear here."
              />
            ) : (
              report.logs.slice(0, 60).map((item) => (
                <Card key={item.doseKey} style={styles.logCard} padding={SPACING.md}>
                  <View style={styles.logRow}>
                    <View style={styles.logInfo}>
                      <Text style={TYPOGRAPHY.h3}>{item.medicineName}</Text>
                      <Text style={styles.logMeta}>
                        {item.dosage} • {formatDisplayDate(item.date)} at{' '}
                        {formatTime12h(item.scheduledTime)}
                      </Text>
                      {item.note ? (
                        <Text style={styles.logNote}>{item.note}</Text>
                      ) : null}
                    </View>
                    <StatusBadge
                      label={
                        item.status === 'Scheduled' ? 'Upcoming' : item.status
                      }
                      showDot
                    />
                  </View>
                </Card>
              ))
            )}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  segmentWrap: {
    flexDirection: 'row',
    margin: SPACING.lg,
    marginBottom: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.textInverse,
  },
  loaderWrap: {
    padding: SPACING.lg,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.xl,
  },
  metricCard: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: SPACING.md,
  },
  logCard: {
    marginBottom: SPACING.sm,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  logInfo: {
    flex: 1,
  },
  logMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  logNote: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
  },
}));
