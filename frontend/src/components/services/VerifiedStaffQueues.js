import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { AlertTriangle, FlaskConical, PackageCheck, RefreshCw, Upload } from 'lucide-react-native';
import Card from '../common/Card';
import EmptyState from '../common/EmptyState';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';
import StatusBadge from '../common/StatusBadge';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { diagnosticsService } from '../../features/diagnostics/diagnosticsService';
import { pharmacyService } from '../../features/pharmacy/pharmacyService';
import { createUuid } from '../../services/apiClient';

function useStableRetryKeys() {
  const [keys, setKeys] = useState({});
  const getKey = (slot) => {
    if (keys[slot]) return keys[slot];
    const fresh = createUuid();
    setKeys((prev) => ({ ...prev, [slot]: fresh }));
    return fresh;
  };
  const clearKey = (slot) => {
    setKeys((prev) => {
      if (!prev[slot]) return prev;
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };
  return { getKey, clearKey };
}

export function LabVerifiedQueuePanel() {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { getKey, clearKey } = useStableRetryKeys();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [assignedLabs, setAssignedLabs] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [drafts, setDrafts] = useState({});

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await diagnosticsService.getStaffQueue('all');
      setAssignedLabs(res?.assignedLabs || []);
      setBookings(res?.bookings || []);
    } catch (err) {
      setError(err?.message || 'Unable to load assigned lab queue.');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    diagnosticsService
      .getStaffQueue('all')
      .then((res) => {
        if (!active) return;
        setAssignedLabs(res?.assignedLabs || []);
        setBookings(res?.bookings || []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Unable to load assigned lab queue.');
        setBookings([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setDraft = (id, patch) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));

  const runAction = async (booking, actionName, fn) => {
    const slot = `${booking.id}:${actionName}`;
    setBusyId(booking.id);
    setError(null);
    setNotice(null);
    try {
      await fn(getKey(slot));
      clearKey(slot);
      setNotice(`${booking.bookingCode}: ${actionName} recorded.`);
      await loadQueue();
    } catch (err) {
      setError(err?.message || `Action ${actionName} failed.`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePickArtifact = async (bookingId) => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (!picked.canceled && picked.assets?.[0]) {
        setDraft(bookingId, { fileAsset: picked.assets[0] });
      }
    } catch (err) {
      setError(err?.message || 'Could not pick lab artifact file.');
    }
  };

  const buildReportFormData = (booking, draft, isCorrection) => {
    const form = new FormData();
    form.append('expectedVersion', String(booking.version || 1));
    form.append('specimenRef', (draft.specimenRef || booking.specimenRef || '').trim());
    form.append('accessionNumber', (draft.accessionNumber || booking.accessionNumber || '').trim());
    form.append('evidenceRef', (draft.evidenceRef || 'ui:lab-release').trim());
    if (isCorrection) {
      form.append('correctionReason', (draft.correctionReason || '').trim());
    }
    const asset = draft.fileAsset;
    if (Platform.OS === 'web' && asset.file) {
      form.append('file', asset.file, asset.name || 'report.pdf');
    } else {
      form.append('file', {
        uri: asset.uri,
        name: asset.name || 'report.pdf',
        type: asset.mimeType || 'application/pdf',
      });
    }
    return form;
  };

  return (
    <View style={styles.section}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={TYPOGRAPHY.h3}>Verified Lab Diagnostics Queue</Text>
          {assignedLabs.map((l) => (
            <Text key={l.facilityId} style={TYPOGRAPHY.caption}>
              Lab: {l.facilityId} · Caps: {(l.capabilities || []).join(', ')}
            </Text>
          ))}
        </View>
        <TouchableOpacity onPress={loadQueue} style={styles.refreshBtn} accessibilityRole="button">
          <RefreshCw size={14} color={COLORS.primary} />
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={COLORS.warningText} />
          <Text style={styles.warnText}>{error}</Text>
        </View>
      ) : null}
      {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}

      {loading ? (
        <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 16 }} />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={<FlaskConical size={22} color={COLORS.primary} />}
          title="No lab bookings in assigned queue"
          message="Bookings for your operator-assigned NABL laboratory will appear here."
        />
      ) : (
        bookings.map((b) => {
          const d = drafts[b.id] || {};
          const tenantId = b.tenantId || assignedLabs[0]?.tenantId;
          const busy = busyId === b.id;
          return (
            <Card key={b.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <Text style={TYPOGRAPHY.overline}>{b.bookingCode} · v{b.version}</Text>
                <StatusBadge label={b.status} showDot />
              </View>
              <Text style={TYPOGRAPHY.bodyMedium}>
                {b.patientName} · {b.scheduledDate} {b.slotTime}
              </Text>
              <Text style={TYPOGRAPHY.caption}>
                Tests: {(b.tests || []).map((t) => t.name).join(', ')}
              </Text>
              {b.specimenRef || b.accessionNumber ? (
                <Text style={TYPOGRAPHY.caption}>
                  Specimen: {b.specimenRef || '—'} · Accession: {b.accessionNumber || '—'}
                </Text>
              ) : null}

              {(b.status === 'booked' || b.status === 'sample_rejected') ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Technician name"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.technicianName || ''}
                    onChangeText={(v) => setDraft(b.id, { technicianName: v })}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Evidence reference (e.g. ev:assign-01)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(b.id, { evidenceRef: v })}
                  />
                  <View style={styles.btnRow}>
                    <PrimaryButton
                      title={busy ? 'Saving...' : 'Accept & Assign'}
                      size="sm"
                      disabled={busy}
                      onPress={() =>
                        runAction(b, 'accept-assign', (ik) =>
                          diagnosticsService.staffAcceptAssign(
                            b.id,
                            {
                              expectedVersion: b.version,
                              technicianName: (d.technicianName || '').trim(),
                              evidenceRef: (d.evidenceRef || '').trim(),
                            },
                            { tenantId, idempotencyKey: ik }
                          )
                        )
                      }
                    />
                    {b.status === 'booked' ? (
                      <SecondaryButton
                        title="Reject"
                        size="sm"
                        variant="outlineDanger"
                        disabled={busy}
                        onPress={() =>
                          runAction(b, 'reject', (ik) =>
                            diagnosticsService.staffRejectBooking(
                              b.id,
                              {
                                expectedVersion: b.version,
                                reason: (d.reason || 'Slot unavailable').trim(),
                              },
                              { tenantId, idempotencyKey: ik }
                            )
                          )
                        }
                      />
                    ) : null}
                  </View>
                </View>
              ) : null}

              {b.status === 'technician_assigned' ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Patient OTP (from arrival)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.verificationOtp || ''}
                    onChangeText={(v) => setDraft(b.id, { verificationOtp: v })}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Specimen ref (e.g. SPC-101)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.specimenRef || ''}
                    onChangeText={(v) => setDraft(b.id, { specimenRef: v })}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Accession number (e.g. ACC-101)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.accessionNumber || ''}
                    onChangeText={(v) => setDraft(b.id, { accessionNumber: v })}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Evidence reference / rejection reason"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(b.id, { evidenceRef: v })}
                  />
                  <View style={styles.btnRow}>
                    <PrimaryButton
                      title={busy ? 'Saving...' : 'Record Collection'}
                      size="sm"
                      disabled={busy}
                      onPress={() =>
                        runAction(b, 'collect', (ik) =>
                          diagnosticsService.staffCollectSample(
                            b.id,
                            {
                              expectedVersion: b.version,
                              verificationOtp: (d.verificationOtp || '').trim(),
                              specimenRef: (d.specimenRef || '').trim(),
                              accessionNumber: (d.accessionNumber || '').trim(),
                              evidenceRef: (d.evidenceRef || '').trim(),
                            },
                            { tenantId, idempotencyKey: ik }
                          )
                        )
                      }
                    />
                    <SecondaryButton
                      title="Reject Sample"
                      size="sm"
                      variant="outlineDanger"
                      disabled={busy}
                      onPress={() =>
                        runAction(b, 'reject-sample', (ik) =>
                          diagnosticsService.staffRejectSample(
                            b.id,
                            {
                              expectedVersion: b.version,
                              reason: (d.reason || 'Sample rejected — recollect required').trim(),
                              evidenceRef: (d.evidenceRef || 'ev:sample-reject').trim(),
                            },
                            { tenantId, idempotencyKey: ik }
                          )
                        )
                      }
                    />
                  </View>
                </View>
              ) : null}

              {b.status === 'sample_collected' ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Processing evidence ref (e.g. ev:proc-01)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(b.id, { evidenceRef: v })}
                  />
                  <PrimaryButton
                    title={busy ? 'Starting...' : 'Start Processing'}
                    size="sm"
                    disabled={busy}
                    onPress={() =>
                      runAction(b, 'process', (ik) =>
                        diagnosticsService.staffStartProcessing(
                          b.id,
                          {
                            expectedVersion: b.version,
                            evidenceRef: (d.evidenceRef || '').trim(),
                          },
                          { tenantId, idempotencyKey: ik }
                        )
                      )
                    }
                  />
                </View>
              ) : null}

              {(b.status === 'processing' || b.status === 'report_ready') ? (
                <View style={styles.actionBox}>
                  <TouchableOpacity
                    onPress={() => handlePickArtifact(b.id)}
                    style={styles.uploadBtn}
                    accessibilityRole="button"
                  >
                    <Upload size={14} color={COLORS.primary} />
                    <Text style={styles.uploadText}>
                      {d.fileAsset?.name || 'Attach PDF / PNG / JPG Lab Artifact'}
                    </Text>
                  </TouchableOpacity>
                  <TextInput
                    style={styles.input}
                    placeholder="Evidence reference (e.g. ev:release-v1)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(b.id, { evidenceRef: v })}
                  />
                  {b.status === 'report_ready' ? (
                    <TextInput
                      style={styles.input}
                      placeholder="Correction reason (required for v+1)"
                      placeholderTextColor={COLORS.textMuted}
                      value={d.correctionReason || ''}
                      onChangeText={(v) => setDraft(b.id, { correctionReason: v })}
                    />
                  ) : null}
                  <PrimaryButton
                    title={
                      busy
                        ? 'Uploading...'
                        : b.status === 'report_ready'
                          ? `Release Correction (v${(b.currentReportVersion || 1) + 1})`
                          : 'Release Verified Report'
                    }
                    size="sm"
                    disabled={busy || !d.fileAsset}
                    onPress={() => {
                      const isCorrection = b.status === 'report_ready';
                      const form = buildReportFormData(b, d, isCorrection);
                      runAction(b, isCorrection ? 'correct' : 'release', (ik) =>
                        diagnosticsService.staffReleaseReport(b.id, form, {
                          tenantId,
                          idempotencyKey: ik,
                          isCorrection,
                        })
                      );
                    }}
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}

export function PharmacyVerifiedQueuePanel() {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { getKey, clearKey } = useStableRetryKeys();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [assignedPharmacies, setAssignedPharmacies] = useState([]);
  const [orders, setOrders] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [invDraft, setInvDraft] = useState({ medicineName: '', dosage: '', onHand: '10' });

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await pharmacyService.getStaffQueue('all');
      setAssignedPharmacies(res?.assignedPharmacies || []);
      setOrders(res?.orders || []);
    } catch (err) {
      setError(err?.message || 'Unable to load assigned pharmacy queue.');
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    pharmacyService
      .getStaffQueue('all')
      .then((res) => {
        if (!active) return;
        setAssignedPharmacies(res?.assignedPharmacies || []);
        setOrders(res?.orders || []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Unable to load assigned pharmacy queue.');
        setOrders([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setDraft = (id, patch) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));

  const runAction = async (order, actionName, fn) => {
    const slot = `${order.id}:${actionName}`;
    setBusyId(order.id);
    setError(null);
    setNotice(null);
    try {
      await fn(getKey(slot));
      clearKey(slot);
      setNotice(`${order.orderNumber}: ${actionName} recorded.`);
      await loadQueue();
    } catch (err) {
      setError(err?.message || `Action ${actionName} failed.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSetInventory = async () => {
    const ph = assignedPharmacies[0];
    if (!ph) return;
    setError(null);
    setNotice(null);
    try {
      await pharmacyService.staffSetInventory(
        {
          pharmacyId: ph.facilityId,
          medicineName: invDraft.medicineName.trim(),
          dosage: invDraft.dosage.trim() || null,
          onHand: Number.parseInt(invDraft.onHand, 10) || 0,
        },
        { tenantId: ph.tenantId }
      );
      setNotice('Inventory ledger updated.');
      setInvDraft({ medicineName: '', dosage: '', onHand: '10' });
    } catch (err) {
      setError(err?.message || 'Failed to update inventory ledger.');
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={TYPOGRAPHY.h3}>Verified Pharmacy Fulfillment Queue</Text>
          {assignedPharmacies.map((p) => (
            <Text key={p.facilityId} style={TYPOGRAPHY.caption}>
              Pharmacy: {p.facilityId} · Caps: {(p.capabilities || []).join(', ')}
            </Text>
          ))}
        </View>
        <TouchableOpacity onPress={loadQueue} style={styles.refreshBtn} accessibilityRole="button">
          <RefreshCw size={14} color={COLORS.primary} />
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {assignedPharmacies.length > 0 ? (
        <Card style={styles.itemCard}>
          <Text style={TYPOGRAPHY.bodyMedium}>Inventory Ledger On-Hand (Sole Writer)</Text>
          <View style={styles.btnRow}>
            <TextInput
              style={[styles.input, { flex: 2 }]}
              placeholder="Medicine name"
              placeholderTextColor={COLORS.textMuted}
              value={invDraft.medicineName}
              onChangeText={(v) => setInvDraft((p) => ({ ...p, medicineName: v }))}
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Dosage"
              placeholderTextColor={COLORS.textMuted}
              value={invDraft.dosage}
              onChangeText={(v) => setInvDraft((p) => ({ ...p, dosage: v }))}
            />
            <TextInput
              style={[styles.input, { width: 70 }]}
              placeholder="Qty"
              keyboardType="number-pad"
              placeholderTextColor={COLORS.textMuted}
              value={invDraft.onHand}
              onChangeText={(v) => setInvDraft((p) => ({ ...p, onHand: v }))}
            />
          </View>
          <SecondaryButton title="Update On-Hand Stock" size="sm" onPress={handleSetInventory} />
        </Card>
      ) : null}

      {error ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={COLORS.warningText} />
          <Text style={styles.warnText}>{error}</Text>
        </View>
      ) : null}
      {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}

      {loading ? (
        <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 16 }} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<PackageCheck size={22} color={COLORS.primary} />}
          title="No pharmacy orders in assigned queue"
          message="Orders placed with your operator-assigned licensed pharmacy will appear here."
        />
      ) : (
        orders.map((o) => {
          const d = drafts[o.id] || {};
          const tenantId = o.tenantId || assignedPharmacies[0]?.tenantId;
          const busy = busyId === o.id;
          return (
            <Card key={o.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <Text style={TYPOGRAPHY.overline}>{o.orderNumber} · v{o.version}</Text>
                <StatusBadge label={o.status} showDot />
              </View>
              <Text style={TYPOGRAPHY.bodyMedium}>
                {o.recipientName} · {o.deliveryCity} · ₹{o.totalInr}
              </Text>
              {(o.fulfillmentLines || []).map((ln) => {
                const it = (o.items || []).find((x) => x.id === ln.orderItemId);
                return (
                  <Text key={ln.id} style={TYPOGRAPHY.caption}>
                    {it?.medicineName || 'Item'}: ord {ln.orderedPacks} / ver {ln.verifiedPacks} / pack {ln.packedPacks} / dlv {ln.deliveredPacks} ({ln.discrepancyStatus})
                  </Text>
                );
              })}

              {o.status === 'placed' ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Verification evidence ref (e.g. ev:rx-ok)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(o.id, { evidenceRef: v })}
                  />
                  <View style={styles.btnRow}>
                    <PrimaryButton
                      title={busy ? 'Verifying...' : 'Verify Order'}
                      size="sm"
                      disabled={busy}
                      onPress={() =>
                        runAction(o, 'verify', (ik) =>
                          pharmacyService.staffVerifyOrder(
                            o.id,
                            { expectedVersion: o.version, evidenceRef: (d.evidenceRef || '').trim() },
                            { tenantId, idempotencyKey: ik }
                          )
                        )
                      }
                    />
                    <SecondaryButton
                      title="Reject"
                      size="sm"
                      variant="outlineDanger"
                      disabled={busy}
                      onPress={() =>
                        runAction(o, 'reject', (ik) =>
                          pharmacyService.staffRejectOrder(
                            o.id,
                            { expectedVersion: o.version, reason: (d.reason || 'Unavailable').trim() },
                            { tenantId, idempotencyKey: ik }
                          )
                        )
                      }
                    />
                  </View>
                </View>
              ) : null}

              {o.status === 'pharmacist_verified' ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Pack evidence ref (e.g. ev:pack-01)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(o.id, { evidenceRef: v })}
                  />
                  <PrimaryButton
                    title={busy ? 'Packing...' : 'Confirm Packed'}
                    size="sm"
                    disabled={busy}
                    onPress={() =>
                      runAction(o, 'pack', (ik) =>
                        pharmacyService.staffPackOrder(
                          o.id,
                          { expectedVersion: o.version, evidenceRef: (d.evidenceRef || '').trim() },
                          { tenantId, idempotencyKey: ik }
                        )
                      )
                    }
                  />
                </View>
              ) : null}

              {o.status === 'packed' ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Courier name"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.courierName || ''}
                    onChangeText={(v) => setDraft(o.id, { courierName: v })}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Dispatch evidence ref (e.g. ev:disp-01)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(o.id, { evidenceRef: v })}
                  />
                  <PrimaryButton
                    title={busy ? 'Dispatching...' : 'Dispatch Order'}
                    size="sm"
                    disabled={busy}
                    onPress={() =>
                      runAction(o, 'dispatch', (ik) =>
                        pharmacyService.staffDispatchOrder(
                          o.id,
                          {
                            expectedVersion: o.version,
                            courierName: (d.courierName || '').trim(),
                            evidenceRef: (d.evidenceRef || '').trim(),
                          },
                          { tenantId, idempotencyKey: ik }
                        )
                      )
                    }
                  />
                </View>
              ) : null}

              {o.status === 'out_for_delivery' ? (
                <View style={styles.actionBox}>
                  <TextInput
                    style={styles.input}
                    placeholder="Delivery event ID (e.g. dlv-1001)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.deliveryEventId || ''}
                    onChangeText={(v) => setDraft(o.id, { deliveryEventId: v })}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Delivery evidence ref (e.g. ev:pod-1001)"
                    placeholderTextColor={COLORS.textMuted}
                    value={d.evidenceRef || ''}
                    onChangeText={(v) => setDraft(o.id, { evidenceRef: v })}
                  />
                  <View style={styles.rowBetween}>
                    <Text style={TYPOGRAPHY.caption}>Uncertain receipt (await patient confirmation)</Text>
                    <Switch
                      value={Boolean(d.uncertainReceipt)}
                      onValueChange={(v) => setDraft(o.id, { uncertainReceipt: v })}
                    />
                  </View>
                  <PrimaryButton
                    title={busy ? 'Recording...' : 'Record Verified Delivery'}
                    size="sm"
                    disabled={busy}
                    onPress={() =>
                      runAction(o, 'deliver', (ik) =>
                        pharmacyService.staffDeliverOrder(
                          o.id,
                          {
                            expectedVersion: o.version,
                            deliveryEventId: (d.deliveryEventId || '').trim(),
                            evidenceRef: (d.evidenceRef || '').trim(),
                            uncertainReceipt: Boolean(d.uncertainReceipt),
                          },
                          { tenantId, idempotencyKey: ik }
                        )
                      )
                    }
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    section: { gap: SPACING.sm, marginBottom: SPACING.md },
    itemCard: { gap: 6 },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    refreshBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
    },
    refreshText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.sm,
      padding: 8,
    },
    warnText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.warningText },
    noticeText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    actionBox: { gap: 6, marginTop: 4 },
    input: {
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 10,
      paddingVertical: 8,
      fontSize: 13,
      color: COLORS.textPrimary,
    },
    btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    uploadBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.sm,
      padding: 9,
    },
    uploadText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.primary },
  })
);
