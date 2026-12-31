import { FocusBanner, focusedRows } from '../../components/medmini/VoiceTools';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Circle,
  FastForward,
  FileText,
  FlaskConical,
  Sparkles,
  Stethoscope,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { translate } from '../../constants/i18n';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useToast } from '../../contexts/ToastContext';
import { useOptionalMedmini } from '../../contexts/MedminiContext';
import { isRemoteEnabled } from '../../services/apiClient';
import { toLocalDateString } from '../../utils/dateUtils';
import AppHeader from '../../components/common/AppHeader';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import EmptyState from '../../components/common/EmptyState';
import PrimaryButton from '../../components/common/PrimaryButton';
import {
  CENTRE_SCANS,
  DIAGNOSTIC_LABS,
  DIAGNOSTIC_STATUS_LABELS,
  DIAGNOSTIC_STATUS_SEQUENCE,
  DOCTOR_ORDERED_DEMO,
  formatDiagInr,
  HOME_COLLECTION_TESTS,
} from '../../features/diagnostics/diagnosticsCatalog';
import {
  diagnosticsService,
  isActiveLabBooking,
} from '../../features/diagnostics/diagnosticsService';

const TABS = [
  { key: 'book', label: 'Book Tests & Scans' },
  { key: 'track', label: 'Track & Reports' },
  { key: 'orders', label: 'Doctor Orders' },
];

const QUICK_SLOTS = ['07:00 AM', '08:30 AM', '10:00 AM', '04:00 PM'];

function getQuickDates() {
  const now = new Date();
  return [
    { label: 'Today', offset: 0 },
    { label: 'Tomorrow', offset: 1 },
    { label: '+2 Days', offset: 2 },
  ].map(({ label, offset }) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return { label, value: toLocalDateString(d) };
  });
}

export default function DiagnosticsScreen({ navigation, route }) {
  const focusId = route?.params?.focusId;
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { showToast } = useToast();
  const medmini = useOptionalMedmini();
  const {
    profile,
    preferences,
    familySnapshot,
    diagnosticBookings,
    refreshAll,
  } = useAppData();
  const remoteMode = isRemoteEnabled();
  const lang = preferences?.language || 'en';
  const [labLoadError, setLabLoadError] = useState(null);
  const [loadingLabs, setLoadingLabs] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
  const [downloadingDocId, setDownloadingDocId] = useState(null);

  const params = route?.params || {};
  const [lastParams, setLastParams] = useState(route?.params);
  const [activeTab, setActiveTab] = useState(
    params.initialTab && TABS.some((t) => t.key === params.initialTab)
      ? params.initialTab
      : 'book'
  );
  // A spoken shortcut can switch sections without remounting this screen or losing drafts.
  if (lastParams !== route?.params) {
    setLastParams(route?.params);
    if (TABS.some(tab => tab.key === params.initialTab)) setActiveTab(params.initialTab);
  }
  const [bookingType, setBookingType] = useState('home_collection');
  const [selectedTests, setSelectedTests] = useState([]);
  const [labs, setLabs] = useState(remoteMode ? [] : DIAGNOSTIC_LABS);
  const [selectedLabId, setSelectedLabId] = useState(remoteMode ? '' : DIAGNOSTIC_LABS[0].id);
  const [scheduledDate, setScheduledDate] = useState(toLocalDateString(new Date()));
  const [slotTime, setSlotTime] = useState('07:30 AM');
  const [address, setAddress] = useState(
    profile?.address || 'Plot 42, Jubilee Hills, Road No. 36, Hyderabad'
  );
  const [orderedByDoctor, setOrderedByDoctor] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [advancingId, setAdvancingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const recipients = useMemo(() => {
    const self = {
      key: 'self',
      familyMemberId: null,
      label: 'For Me',
      name: profile?.fullName || 'Patient',
    };
    const fam = (familySnapshot?.members || [])
      .filter((m) => m && m.patientId !== 'patient_primary')
      .map((m) => ({
        key: m.id,
        familyMemberId: m.id,
        label: m.relationship || m.profile?.fullName?.split(/\s+/)[0] || 'Family',
        name: m.profile?.fullName || m.relationship || 'Family Member',
      }));
    return [self, ...fam];
  }, [familySnapshot, profile]);
  const [recipientKey, setRecipientKey] = useState('self');
  const currentRecipient = recipients.find((r) => r.key === recipientKey) || recipients[0];

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingLabs(true);
      setLabLoadError(null);
      try {
        const list = await diagnosticsService.getLabs({ bookingType });
        if (!active) return;
        setLabs(list);
        if (list.length > 0 && !list.some((l) => l.id === selectedLabId)) {
          setSelectedLabId(list[0].id);
        }
      } catch (err) {
        if (!active) return;
        if (remoteMode) setLabs([]);
        setLabLoadError(err?.message || translate(lang, 'workflow.offlineBanner'));
      } finally {
        if (active) setLoadingLabs(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [bookingType, lang, remoteMode, selectedLabId]);

  const hasActiveBookings = useMemo(
    () => (diagnosticBookings || []).some(isActiveLabBooking),
    [diagnosticBookings]
  );

  // Bounded foreground polling on track tab in REMOTE mode (stops on unmount, auth failure, or terminal state).
  useEffect(() => {
    if (!remoteMode || activeTab !== 'track' || !hasActiveBookings) return undefined;
    let cancelled = false;
    let timer = null;
    let attempts = 0;
    const scheduleNext = (delayMs) => {
      if (cancelled || attempts >= 6) return;
      timer = setTimeout(async () => {
        attempts += 1;
        try {
          await refreshAll();
          if (!cancelled) {
            setLastRefreshedAt(new Date().toISOString());
            setLabLoadError(null);
          }
          scheduleNext(Math.min(120000, 30000 * attempts));
        } catch (err) {
          if (cancelled) return;
          setLabLoadError(err?.message || translate(lang, 'workflow.offlineBanner'));
          if (err?.statusCode !== 401 && err?.statusCode !== 403) {
            scheduleNext(Math.min(120000, 30000 * (attempts + 1)));
          }
        }
      }, delayMs);
    };
    scheduleNext(30000);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeTab, hasActiveBookings, lang, refreshAll, remoteMode]);

  const handleManualRefresh = async () => {
    setLabLoadError(null);
    try {
      await refreshAll();
      setLastRefreshedAt(new Date().toISOString());
    } catch (err) {
      setLabLoadError(err?.message || translate(lang, 'workflow.offlineBanner'));
    }
  };

  const handleDownloadReport = async (downloadPath, docId) => {
    if (!downloadPath) return;
    setDownloadingDocId(docId);
    try {
      const { blob, fileName } = await diagnosticsService.downloadReport(downloadPath);
      if (typeof window !== 'undefined' && blob && typeof URL !== 'undefined' && URL.createObjectURL) {
        const objUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objUrl;
        anchor.download = fileName || 'lab_report.pdf';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
        showToast({ type: 'success', title: 'Report downloaded', message: fileName || 'Verified artifact' });
      } else {
        showToast({
          type: 'info',
          title: 'Verified report ready',
          message: 'Open Health Records → Lab Report to view this document.',
        });
      }
    } catch (err) {
      showToast({ type: 'danger', title: 'Download failed', message: err?.message || 'Try again.' });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const catalogue = bookingType === 'home_collection' ? HOME_COLLECTION_TESTS : CENTRE_SCANS;
  const selectedLab = labs.find((l) => l.id === selectedLabId) || labs[0] || null;
  const requiresFasting = selectedTests.some((t) => t.fastingRequired);
  const subtotal = selectedTests.reduce((s, t) => s + Number(t.priceInr || 0), 0);
  const fee = bookingType === 'home_collection' ? Number(selectedLab?.homeCollectionFeeInr || 0) : 0;
  const total = subtotal + fee;

  const toggleTest = (test) => {
    setSelectedTests((prev) =>
      prev.some((t) => t.code === test.code)
        ? prev.filter((t) => t.code !== test.code)
        : [...prev, test]
    );
  };

  const handleBook = async () => {
    if (selectedTests.length === 0) {
      showToast({ type: 'warning', title: 'Select a test', message: 'Pick at least one lab test or scan.' });
      return;
    }
    if (!selectedLab) {
      showToast({ type: 'warning', title: 'No laboratory loaded', message: 'Retry loading laboratories first.' });
      return;
    }
    setSubmitting(true);
    try {
      const created = await diagnosticsService.createBooking({
        familyMemberId: currentRecipient.familyMemberId,
        patientName: currentRecipient.name,
        labId: selectedLab.id,
        bookingType,
        orderedByDoctor: orderedByDoctor || undefined,
        scheduledDate: scheduledDate.trim() || toLocalDateString(new Date()),
        slotTime: slotTime.trim() || '07:30 AM',
        collectionAddress: bookingType === 'home_collection' ? address.trim() : null,
        tests: selectedTests,
      });
      setSelectedTests([]);
      setOrderedByDoctor('');
      await refreshAll();
      setActiveTab('track');
      showToast({
        type: 'success',
        title: `Lab booking ${created.bookingCode} confirmed`,
        message: `Technician OTP: ${created.verificationOtp}`,
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Booking failed', message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvance = async (booking) => {
    setAdvancingId(booking.id);
    try {
      const updated = await diagnosticsService.advanceStatus(booking.id);
      await refreshAll();
      showToast({
        type: updated.status === 'report_ready' ? 'success' : 'info',
        title: DIAGNOSTIC_STATUS_LABELS[updated.status] || 'Updated',
        message:
          updated.status === 'report_ready'
            ? 'Synced automatically to Health Records → Lab Report.'
            : `${booking.bookingCode} updated.`,
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Update failed', message: err.message });
    } finally {
      setAdvancingId(null);
    }
  };

  const handleExplainWithMedmini = (booking) => {
    const prompt = booking?.bookingCode
      ? `Explain my lab report ${booking.bookingCode}`
      : 'Explain my lab report';
    if (medmini?.openChatWithPrompt) {
      medmini.openChatWithPrompt(prompt);
      return;
    }
    if (!medmini?.openChat) {
      showToast({ type: 'info', title: 'Open Medmini', message: `Ask Medmini: “${prompt}”.` });
      return;
    }
    medmini.openChat();
    medmini.sendMessage?.(prompt);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancelTarget(null);
    try {
      await diagnosticsService.cancelBooking(target.id);
      await refreshAll();
      showToast({
        type: 'info',
        title: 'Lab booking cancelled',
        message: target.bookingCode,
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Cannot cancel booking',
        message: err.message || 'Booking is already in progress.',
      });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Connected Diagnostics"
        subtitle="NABL home collection, scans & smart reports"
        onBack={() => navigation.goBack()}
      />

      {/* Tabs */}
      <View style={styles.tabWrap}>
        <View style={[styles.segmentBar, depthEnabled && LAYER_STYLES.cardSubtle]}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          {activeTab === 'book' ? (
            <>
              <Text style={styles.sectionLabel}>Patient</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {recipients.map((rec) => {
                  const selected = rec.key === currentRecipient.key;
                  return (
                    <TouchableOpacity
                      key={rec.key}
                      onPress={() => setRecipientKey(rec.key)}
                      style={[styles.chip, selected && styles.chipNavy]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextInverse]}>{rec.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Mode Toggle */}
              <View style={styles.modeToggle}>
                {[
                  { key: 'home_collection', label: 'Home Sample Collection' },
                  { key: 'centre_scan', label: 'Diagnostic Centre Scans' },
                ].map((m) => {
                  const active = bookingType === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      onPress={() => {
                        setBookingType(m.key);
                        setSelectedTests([]);
                      }}
                      style={[styles.modeBtn, active && styles.modeBtnActive]}
                    >
                      <Text style={[styles.modeBtnText, active && styles.modeBtnTextActive]}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Fasting Prep Callout */}
              {requiresFasting ? (
                <View style={styles.fastingCard}>
                  <AlertTriangle size={15} color={COLORS.warningText} />
                  <Text style={styles.fastingText}>
                    8–10 hours overnight fasting required for selected test(s) — plain water is allowed.
                  </Text>
                </View>
              ) : null}

              {/* Test Selection */}
              <Text style={styles.sectionLabel}>
                Select {bookingType === 'home_collection' ? 'Lab Tests' : 'Imaging Scans'}
              </Text>
              <View style={styles.testList}>
                {catalogue.map((t) => {
                  const checked = selectedTests.some((x) => x.code === t.code);
                  return (
                    <TouchableOpacity
                      key={t.code}
                      onPress={() => toggleTest(t)}
                      style={[styles.testCard, checked && styles.testCardActive]}
                    >
                      {checked ? (
                        <CheckCircle2 size={18} color={COLORS.primary} />
                      ) : (
                        <Circle size={18} color={COLORS.border} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.testName}>{t.name}</Text>
                        <Text style={styles.testMeta}>
                          {t.category}
                          {t.fastingRequired ? ' · Fasting required' : ''}
                        </Text>
                      </View>
                      <Text style={styles.testPrice}>{formatDiagInr(t.priceInr)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* NABL Labs */}
              <Text style={styles.sectionLabel}>Compare NABL-Accredited Labs ({labs.length})</Text>
              {loadingLabs ? (
                <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 12 }} />
              ) : null}
              {labLoadError ? (
                <View style={styles.fastingCard}>
                  <AlertTriangle size={15} color={COLORS.warningText} />
                  <Text style={styles.fastingText}>{labLoadError}</Text>
                </View>
              ) : null}
              {!loadingLabs && labs.length === 0 ? (
                <EmptyState
                  icon={<FlaskConical size={22} color={COLORS.primary} />}
                  title="No laboratories available"
                  message="Check your server connection and try again."
                />
              ) : null}
              {labs.map((lab) => {
                const active = selectedLab && lab.id === selectedLab.id;
                return (
                  <TouchableOpacity
                    key={lab.id}
                    onPress={() => setSelectedLabId(lab.id)}
                    style={[styles.labCard, active && styles.labCardActive]}
                  >
                    <View style={styles.labTop}>
                      <Text style={styles.labName} numberOfLines={1}>{lab.name}</Text>
                      {active ? <CheckCircle2 size={18} color={COLORS.primary} /> : null}
                    </View>
                    <View style={styles.labMetaRow}>
                      <BadgeCheck size={12} color={COLORS.primary} />
                      <Text style={styles.labMeta}>
                        {lab.nablCertNumber} · {lab.distanceKm} km · Reports ~{lab.reportTurnaroundHours}h
                      </Text>
                    </View>
                    <Text style={styles.labFee}>
                      {bookingType === 'home_collection'
                        ? `Home collection fee: ${formatDiagInr(lab.homeCollectionFeeInr)}`
                        : 'Centre visit slot available'}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {/* Slot & Address */}
              <View style={styles.card}>
                <Text style={styles.slotLabel}>Quick Pick Date</Text>
                <View style={styles.quickChipRow}>
                  {getQuickDates().map((qd) => {
                    const active = scheduledDate === qd.value;
                    return (
                      <TouchableOpacity
                        key={qd.value}
                        onPress={() => setScheduledDate(qd.value)}
                        style={[styles.quickChip, active && styles.quickChipActive]}
                      >
                        <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                          {qd.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.slotLabel}>Quick Pick Slot</Text>
                <View style={styles.quickChipRow}>
                  {QUICK_SLOTS.map((slot) => {
                    const active = slotTime === slot;
                    return (
                      <TouchableOpacity
                        key={slot}
                        onPress={() => setSlotTime(slot)}
                        style={[styles.quickChip, active && styles.quickChipActive]}
                      >
                        <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                          {slot}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.row}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={scheduledDate}
                    onChangeText={setScheduledDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={COLORS.textMuted}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={slotTime}
                    onChangeText={setSlotTime}
                    placeholder="07:30 AM"
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>
                {bookingType === 'home_collection' ? (
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    value={address}
                    onChangeText={setAddress}
                    placeholder="Collection address"
                    placeholderTextColor={COLORS.textMuted}
                  />
                ) : null}

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>
                    Total ({selectedTests.length} selected)
                  </Text>
                  <Text style={styles.totalVal}>{formatDiagInr(total)}</Text>
                </View>
                <PrimaryButton
                  title={submitting ? 'Booking...' : `Confirm Booking · ${formatDiagInr(total)}`}
                  disabled={submitting}
                  onPress={handleBook}
                  icon={submitting ? <ActivityIndicator size="small" color={COLORS.textInverse} /> : null}
                />
              </View>
            </>
          ) : null}

          {activeTab === 'track' ? (
            (diagnosticBookings || []).length === 0 ? (
              <EmptyState
                icon={<FlaskConical size={26} color={COLORS.primary} />}
                title="No lab bookings yet"
                message="Book a home blood sample or centre scan to track technician arrival OTPs and synced reports."
                actionTitle="Book Tests"
                onAction={() => setActiveTab('book')}
              />
            ) : (
              <>
              <View style={styles.refreshRow}>
                <Text style={styles.refreshMeta}>
                  {remoteMode
                    ? `${translate(lang, 'workflow.lastUpdated')}: ${lastRefreshedAt ? new Date(lastRefreshedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Live load'}`
                    : translate(lang, 'workflow.simulationOnly')}
                </Text>
                <TouchableOpacity onPress={handleManualRefresh} style={styles.refreshBtn} accessibilityRole="button">
                  <Text style={styles.refreshBtnText}>{translate(lang, 'workflow.refresh')}</Text>
                </TouchableOpacity>
              </View>
              {labLoadError ? (
                <View style={styles.fastingCard}>
                  <AlertTriangle size={15} color={COLORS.warningText} />
                  <Text style={styles.fastingText}>{labLoadError}</Text>
                </View>
              ) : null}
              <FocusBanner navigation={navigation} id={focusId} rows={diagnosticBookings}/>
              {focusedRows(diagnosticBookings,focusId).map((b) => {
                const stepIdx = Math.max(0, DIAGNOSTIC_STATUS_SEQUENCE.indexOf(b.status));
                const isReady = b.status === 'report_ready';
                const isTerminal = isReady || b.status === 'cancelled' || b.status === 'rejected';
                const reportVersions = Array.isArray(b.reportVersions) ? b.reportVersions : [];
                return (
                  <View key={b.id} style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                    <View style={styles.trackHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.trackCode}>{b.bookingCode}</Text>
                        <Text style={styles.trackLab}>{b.labName}</Text>
                        <Text style={styles.trackSub}>
                          For {b.patientName} · {b.scheduledDate} · {b.slotTime}
                        </Text>
                        <Text style={styles.trackSub}>
                          {translate(lang, 'workflow.nextOwner')}: {b.nextOwner || b.labName}
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: isReady ? COLORS.primaryLight : (b.status === 'cancelled' || b.status === 'rejected' || b.status === 'sample_rejected') ? COLORS.dangerBg : COLORS.navySoft }]}>
                        <Text style={[styles.statusText, { color: isReady ? COLORS.primary : (b.status === 'cancelled' || b.status === 'rejected' || b.status === 'sample_rejected') ? COLORS.danger : COLORS.infoText }]}>
                          {DIAGNOSTIC_STATUS_LABELS[b.status] || b.status}
                        </Text>
                      </View>
                    </View>

                    {b.legacyUnverified ? (
                      <View style={styles.fastingCard}>
                        <AlertTriangle size={14} color={COLORS.warningText} />
                        <Text style={styles.fastingText}>{translate(lang, 'workflow.legacyUnverified')}</Text>
                      </View>
                    ) : null}

                    {b.rejectionReason ? (
                      <View style={styles.fastingCard}>
                        <AlertTriangle size={14} color={COLORS.warningText} />
                        <Text style={styles.fastingText}>Note: {b.rejectionReason}</Text>
                      </View>
                    ) : null}

                    {/* 5-step horizontal bar */}
                    {b.status !== 'cancelled' && b.status !== 'rejected' ? (
                      <View style={styles.barRow}>
                        {DIAGNOSTIC_STATUS_SEQUENCE.map((s, idx) => (
                          <View
                            key={s}
                            style={[
                              styles.barSeg,
                              idx <= stepIdx && { backgroundColor: isReady ? COLORS.primary : COLORS.info },
                            ]}
                          />
                        ))}
                      </View>
                    ) : null}

                    {!isTerminal && b.verificationOtp ? (
                      <View style={styles.otpStrip}>
                        <Text style={styles.otpInfo}>
                          {b.technicianName ? `${b.technicianName} · ` : 'Awaiting technician assignment · '}
                          Share OTP only on arrival
                        </Text>
                        <Text style={styles.otpVal}>{b.verificationOtp}</Text>
                      </View>
                    ) : null}

                    {b.specimenRef || b.accessionNumber ? (
                      <Text style={styles.trackSub}>
                        Specimen: {b.specimenRef || '—'} · Accession: {b.accessionNumber || '—'}
                      </Text>
                    ) : null}

                    {/* Verified Report Versions & Provenance */}
                    {isReady && reportVersions.length > 0 ? (
                      <View style={styles.reportBox}>
                        <View style={styles.savedBadge}>
                          <CheckCircle2 size={13} color={COLORS.primary} />
                          <Text style={styles.savedText}>
                            {translate(lang, 'workflow.reportVersion')} {b.currentReportVersion || 1} · {translate(lang, 'workflow.openRecords')}
                          </Text>
                        </View>
                        {reportVersions.map((ver) => (
                          <View key={ver.id} style={styles.markerRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.markerName}>
                                v{ver.versionNumber} · {ver.isCurrent ? 'Current' : 'Superseded'}
                              </Text>
                              <Text style={styles.markerRef}>
                                {ver.correctionReason ? `${translate(lang, 'workflow.correctedReport')}: ${ver.correctionReason}` : `SHA-256: ${String(ver.checksumSha256 || '').slice(0, 12)}…`}
                              </Text>
                            </View>
                            {remoteMode && ver.downloadPath ? (
                              <TouchableOpacity
                                disabled={downloadingDocId === ver.documentId}
                                onPress={() => handleDownloadReport(ver.downloadPath, ver.documentId)}
                                style={styles.followUpBtn}
                              >
                                <Text style={styles.followUpBtnText}>
                                  {downloadingDocId === ver.documentId ? 'Opening…' : 'Download'}
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ))}
                        <Text style={styles.markerRef}>{translate(lang, 'workflow.notClinicalSignature')}</Text>
                        <View style={styles.reportActions}>
                          <TouchableOpacity
                            onPress={() => navigation.navigate('MainTabs', { screen: 'Records' })}
                            style={styles.followUpBtn}
                          >
                            <FileText size={14} color={COLORS.primary} />
                            <Text style={styles.followUpBtnText}>{translate(lang, 'workflow.openRecords')}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => navigation.navigate('MainTabs', { screen: 'Appointments', params: { initialSection: 'discover' } })}
                            style={styles.followUpBtn}
                          >
                            <Stethoscope size={14} color={COLORS.primary} />
                            <Text style={styles.followUpBtnText}>Book Follow-Up</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : null}

                    {/* Structured Biomarker Table when explicitly provided (or LOCAL sim) */}
                    {isReady && (b.reportSummary || []).length > 0 ? (
                      <View style={styles.reportBox}>
                        <View style={styles.savedBadge}>
                          <CheckCircle2 size={13} color={COLORS.primary} />
                          <Text style={styles.savedText}>
                            {remoteMode ? 'Structured lab markers' : 'LOCAL simulation summary (not verified)'}
                          </Text>
                        </View>
                        {b.reportSummary.map((m) => {
                          const isNormal = m.flag === 'normal';
                          return (
                            <View key={m.name} style={styles.markerRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.markerName}>{m.name}</Text>
                                <Text style={styles.markerRef}>{m.refRange}</Text>
                              </View>
                              <Text style={styles.markerVal}>
                                {m.value} {m.unit}
                              </Text>
                              <View
                                style={[
                                  styles.flagPill,
                                  { backgroundColor: isNormal ? COLORS.primarySoft : COLORS.warningBg },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.flagText,
                                    { color: isNormal ? COLORS.primary : COLORS.warningText },
                                  ]}
                                >
                                  {isNormal ? 'Normal' : m.flag}
                                </Text>
                              </View>
                            </View>
                          );
                        })}
                        <View style={styles.reportActions}>
                          <TouchableOpacity onPress={() => handleExplainWithMedmini(b)} style={styles.medminiBtn}>
                            <Sparkles size={14} color={COLORS.navyDark} />
                            <Text style={styles.medminiBtnText}>Explain with Medmini</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => navigation.navigate('MainTabs', { screen: 'Appointments', params: { initialSection: 'discover' } })}
                            style={styles.followUpBtn}
                          >
                            <Stethoscope size={14} color={COLORS.primary} />
                            <Text style={styles.followUpBtnText}>Book Follow-Up</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : null}

                    {!isTerminal ? (
                      <View style={styles.trackActionsWrap}>
                        {!remoteMode ? (
                          <TouchableOpacity
                            disabled={advancingId === b.id}
                            onPress={() => handleAdvance(b)}
                            style={styles.simBtn}
                          >
                            <FastForward size={14} color={COLORS.primary} />
                            <Text style={styles.simText}>
                              {advancingId === b.id ? 'Updating...' : 'Simulate Next Lab Step (LOCAL only)'}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={styles.markerRef}>{translate(lang, 'workflow.awaitingLab')}</Text>
                        )}
                        {b.status === 'booked' || b.status === 'technician_assigned' ? (
                          <TouchableOpacity
                            onPress={() => setCancelTarget(b)}
                            style={styles.cancelLink}
                            accessibilityRole="button"
                          >
                            <Text style={styles.cancelLinkText}>Cancel Booking</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              </>
            )
          ) : null}

          {activeTab === 'orders' ? (
            remoteMode ? (
              <EmptyState
                icon={<FileText size={26} color={COLORS.primary} />}
                title="No clinician-ordered requisitions"
                message="Sample demo doctor orders are hidden when connected to the live HealthMate server."
                actionTitle="Book Tests"
                onAction={() => setActiveTab('book')}
              />
            ) : (
              DOCTOR_ORDERED_DEMO.map((ord) => (
                <View key={ord.id} style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}>
                  <View style={styles.ordTop}>
                    <FileText size={16} color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ordDoc}>{ord.doctorName} · {ord.specialty}</Text>
                      <Text style={styles.ordDate}>Ordered {ord.orderedDate}</Text>
                    </View>
                  </View>
                  <Text style={styles.ordTests}>
                    {ord.tests.map((t) => t.name).join(' · ')}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setBookingType(ord.bookingType);
                      setSelectedTests(ord.tests);
                      setOrderedByDoctor(ord.doctorName);
                      setActiveTab('book');
                      showToast({ type: 'info', title: 'Tests pre-loaded', message: 'Compare NABL labs and confirm slot.' });
                    }}
                    style={styles.compareBtn}
                  >
                    <Text style={styles.compareText}>Compare Labs & Book</Text>
                  </TouchableOpacity>
                </View>
              ))
            )
          ) : null}
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={Boolean(cancelTarget)}
        title="Cancel Lab Booking?"
        message={`Cancel ${cancelTarget?.bookingCode || ''} at ${cancelTarget?.labName || ''}? You can rebook anytime from Book Tests & Scans.`}
        confirmLabel="Cancel Booking"
        cancelLabel="Keep"
        confirmVariant="danger"
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl },
    inner: { width: '100%', maxWidth: 780, alignSelf: 'center' },
    tabWrap: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, paddingBottom: SPACING.xs },
    segmentBar: {
      flexDirection: 'row',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 4,
    },
    segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: RADIUS.sm, alignItems: 'center', paddingHorizontal: 4 },
    segmentBtnActive: { backgroundColor: COLORS.primaryFill },
    segmentText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
    segmentTextActive: { color: COLORS.textInverse },
    sectionLabel: {
      fontSize: 11.5,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      color: COLORS.textSecondary,
      marginBottom: 7,
      marginTop: 10,
    },
    chipsRow: { gap: 8, paddingBottom: 6 },
    chip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    chipNavy: { backgroundColor: COLORS.navyPrimary, borderColor: COLORS.navyPrimary },
    chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
    chipTextInverse: { color: COLORS.textOnDark },
    modeToggle: { flexDirection: 'row', gap: 8, marginTop: 8 },
    modeBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface,
      alignItems: 'center',
    },
    modeBtnActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
    modeBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
    modeBtnTextActive: { color: COLORS.primary },
    fastingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.md,
      padding: 10,
      marginTop: 10,
    },
    fastingText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.warningText, lineHeight: 17 },
    testList: { gap: 7 },
    testCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 11,
    },
    testCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
    testName: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
    testMeta: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 1 },
    testPrice: { fontSize: 13.5, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    labCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 12,
      marginBottom: 8,
    },
    labCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
    labTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    labName: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
    labMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
    labMeta: { fontSize: 11.5, color: COLORS.textSecondary, fontVariant: ['tabular-nums'] },
    labFee: { fontSize: 12, fontWeight: '600', color: COLORS.primary, marginTop: 5, fontVariant: ['tabular-nums'] },
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      marginTop: 10,
      gap: 10,
    },
    row: { flexDirection: 'row', gap: 8 },
    slotLabel: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
    quickChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    quickChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    quickChipActive: {
      backgroundColor: COLORS.navySoft,
      borderColor: COLORS.info,
    },
    quickChipText: { fontSize: 11.5, fontWeight: '600', color: COLORS.textSecondary, fontVariant: ['tabular-nums'] },
    quickChipTextActive: { color: COLORS.infoText, fontWeight: '700' },
    trackActionsWrap: { gap: 6 },
    cancelLink: { alignSelf: 'center', paddingVertical: 4 },
    cancelLinkText: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
    input: {
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 11,
      paddingVertical: 9,
      fontSize: 13.5,
      color: COLORS.textPrimary,
    },
    totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    totalLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
    totalVal: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    trackHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    trackCode: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    trackLab: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginTop: 2 },
    trackSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
    statusText: { fontSize: 11, fontWeight: '700' },
    barRow: { flexDirection: 'row', gap: 4 },
    barSeg: { flex: 1, height: 5, borderRadius: 99, backgroundColor: COLORS.borderLight },
    otpStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.sm,
      padding: 9,
    },
    otpInfo: { fontSize: 12, fontWeight: '600', color: COLORS.primary, flex: 1 },
    otpVal: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: 2, fontVariant: ['tabular-nums'] },
    reportBox: { backgroundColor: COLORS.background, borderRadius: RADIUS.md, padding: 11, gap: 8 },
    savedBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    savedText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    markerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingTop: 7,
    },
    markerName: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
    markerRef: { fontSize: 11, color: COLORS.textMuted },
    markerVal: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    flagPill: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: RADIUS.full },
    flagText: { fontSize: 10.5, fontWeight: '700', textTransform: 'capitalize' },
    reportActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
    medminiBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: COLORS.tealProgress,
      borderRadius: RADIUS.md,
      paddingVertical: 9,
    },
    medminiBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.navyDark },
    followUpBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      paddingVertical: 9,
    },
    followUpBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    simBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      paddingVertical: 9,
    },
    simText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    ordTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    ordDoc: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
    ordDate: { fontSize: 11.5, color: COLORS.textSecondary },
    ordTests: { fontSize: 13, color: COLORS.textPrimary },
    compareBtn: {
      backgroundColor: COLORS.primaryFill,
      borderRadius: RADIUS.md,
      paddingVertical: 10,
      alignItems: 'center',
    },
    compareText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textInverse },
    refreshRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
      gap: 8,
    },
    refreshMeta: { fontSize: 11.5, color: COLORS.textMuted, flex: 1 },
    refreshBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    refreshBtnText: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  })
);
