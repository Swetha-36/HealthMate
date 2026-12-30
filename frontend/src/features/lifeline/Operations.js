import { WorkspaceVoice } from '../../components/medmini/VoiceTools';
import React, { useState, useEffect, useRef } from 'react';
import { Text, View, Alert, Linking, Platform, Modal, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { MapPin, PhoneCall, ShieldCheck, X } from 'lucide-react-native';
import HospitalMapCanvas from '../../components/hospitals/HospitalMapCanvas';
import {
  Badge,
  Btn,
  Choice,
  Field,
  KpiStrip,
  Page,
  Scanner,
  TwoCol,
  dateText,
  gps,
  timeAgo,
  useJob,
  useLayout,
  useStyles,
} from './ui';
import {
  FLEET_OPTIONS,
  STOCK_TABS,
  buildShiftConfirmPayload,
  classifyStockLot,
  computeStockCounts,
  formatDistance,
  isFreshTimestamp,
  isValidDistance,
  matchesStockTab,
  reconcileHoldConfirmation,
} from './helpers';
import { life, nonce, remote } from './service';

function distanceKm(pos, coords) {
  if (!pos || !Array.isArray(coords) || coords.length !== 2) return null;
  const [lat, lon] = coords;
  if (
    typeof lat !== 'number' ||
    typeof lon !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon)
  ) {
    return null;
  }
  const rad = Math.PI / 180;
  const a =
    Math.sin(((pos.lat - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(pos.lat * rad) * Math.sin(((pos.lon - lon) * rad) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(Math.min(1, a))) * 10) / 10;
}

function formatExpiryNote(value) {
  if (!value) return '—';
  const rel = timeAgo(value);
  if (rel.startsWith('Scheduled · ') || rel === 'Unknown') {
    return dateText(value);
  }
  return `${dateText(value)} (${rel})`;
}

function stockBadgeMeta(lot) {
  const cls = classifyStockLot(lot);
  if (cls === 'blocked') return { label: 'Blocked · Quarantined', tone: 'danger' };
  if (lot.stale) return { label: 'Stale (>15 min)', tone: 'warning' };
  if (cls === 'out') return { label: 'Out of stock', tone: 'danger' };
  if (cls === 'low') return { label: 'Low stock', tone: 'warning' };
  return { label: 'In stock', tone: 'success' };
}

export function Pharmacy({ navigation, route }) {
  const staff = route.name === 'StockPortal';
  const job = useJob(staff ? 'stock?staff=true' : 'stock');
  const s = useStyles();
  const { isWide, isLargeText } = useLayout();
  const [term, setTerm] = useState('');
  const [filters, filter] = useState([]);
  const [stockTab, setStockTab] = useState('All');
  const [pos, locate] = useState(null);
  const [edits, edit] = useState({});
  const [add, show] = useState(false);
  const [med, setMed] = useState({});
  const [selected, select] = useState(null);
  const [units, setUnits] = useState('1');
  const [holdConfirm, setHoldConfirm] = useState(null);

  const items = Array.isArray(job.data?.items) ? job.data.items : null;
  const holds = Array.isArray(job.data?.holds) ? job.data.holds : [];
  const masked = Boolean(job.data?.masked);
  const stockCounts = computeStockCounts(items);
  const wideRows = staff && isWide && !isLargeText;

  const matches = (items || [])
    .map((l) => ({ ...l, km: distanceKm(pos, l.coordinates) }))
    .filter((l) => {
      const textHit = [l.name, l.salt, l.store, l.strength, staff ? l.batch : '']
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase());
      if (!textHit) return false;
      if (staff) {
        return matchesStockTab(l, stockTab);
      }
      return filters.every(
        (f) =>
          ({
            '24/7': Boolean(l.always),
            'Within 5 km': isValidDistance(l.km) && l.km <= 5,
            'In stock': classifyStockLot(l) !== 'out' && classifyStockLot(l) !== 'blocked',
            'Under 15 min': !l.stale,
          })[f],
      );
    })
    .sort((a, b) => (isValidDistance(a.km) ? a.km : Infinity) - (isValidDistance(b.km) ? b.km : Infinity));

  function adjust(l, count) {
    edit((old) => ({
      ...old,
      [l.id]: { id: l.id, version: old[l.id]?.version ?? l.version, count: Math.max(0, count) },
    }));
  }

  const save = () =>
    job.run(async () => {
      const payload = Object.values(edits);
      if (!payload.length) return;
      await life('stock/count', payload);
      edit({});
    });

  const confirmAllShift = () =>
    job.run(async () => {
      const payload = buildShiftConfirmPayload(items || [], edits);
      if (!payload.length) return;
      await life('stock/count', payload);
      edit({});
    });

  const closeModal = () => {
    select(null);
    show(false);
    setHoldConfirm(null);
  };

  const reconciledConfirm = holdConfirm ? reconcileHoldConfirmation(holdConfirm, holds) : null;
  const tabOptions = stockCounts
    ? Object.fromEntries(STOCK_TABS.map((t) => [t, `${t} (${stockCounts[t]})`]))
    : Object.fromEntries(STOCK_TABS.map((t) => [t, t]));
  const parsedHoldUnits = Number(units);
  const canConfirmHold =
    !job.busy &&
    selected &&
    Number.isInteger(parsedHoldUnits) &&
    parsedHoldUnits >= 1 &&
    parsedHoldUnits <= selected.available;

  const confirmHoldAction = () =>
    job.run(async () => {
      const target = selected;
      const qty = parsedHoldUnits;
      const res = await life('holds', {
        id: target.id,
        version: target.version,
        units: qty,
        nonce: target.nonce,
      });
      setHoldConfirm({
        id: res.id,
        expires: res.expires,
        units: qty,
        lotName: target.name,
        strength: target.strength,
        store: target.store,
      });
    });

  const activeHoldsBlock = holds.length > 0 ? (
    <View style={s.stack}>
      <Text style={s.title}>Active holds ({holds.length})</Text>
      {holds.map((h) => {
        const item = (items || []).find((l) => l.id === h.lot);
        return (
          <View style={s.panelMint} key={h.id}>
            <View style={s.rowBetween}>
              <Badge label={`HELD · ${h.units} unit${h.units === 1 ? '' : 's'}`} tone="primary" />
              <Text style={s.subtle}>ID {h.id.slice(-8)}</Text>
            </View>
            <Text style={s.textStrong}>
              {item ? `${item.name} ${item.strength || ''} · ${item.store}` : 'Reserved medicine lot'}
            </Text>
            <Text style={s.muted}>
              Until {formatExpiryNote(h.expires)}
            </Text>
            {!item || item.blocked ? (
              <Text style={s.warn}>Stock needs reconciliation. Contact the pharmacy.</Text>
            ) : null}
            <View style={s.row}>
              {!staff ? (
                masked ? (
                  <Btn
                    light
                    compact
                    icon={PhoneCall}
                    title="Request masked call"
                    onPress={() =>
                      job.run(async () => {
                        await life(`bridge/pharmacy/${h.id}`, {});
                        Alert.alert(
                          'Call requested',
                          'A masked call request does not confirm connection.',
                        );
                      })
                    }
                  />
                ) : (
                  <Text style={s.muted}>Masked calling unavailable — contact pharmacy directly.</Text>
                )
              ) : null}
              <Btn
                light
                compact
                title="Release hold"
                onPress={() => job.run(() => life(`holds/${h.id}/release`, {}))}
              />
            </View>
          </View>
        );
      })}
    </View>
  ) : null;

  const renderStaffRow = (l) => {
    const edited = edits[l.id];
    const physical = edited?.count ?? l.count;
    const isDirty = Boolean(edited);
    const meta = stockBadgeMeta(l);
    const heldQty = Math.max(0, (l.count ?? 0) - (l.available ?? 0));

    return (
      <View key={l.id} style={s.panel}>
        <View style={wideRows ? s.tableRowWide : s.stack}>
          <View style={wideRows ? s.tableColMed : s.stackSm}>
            <Text style={s.textStrong}>
              {l.name} {l.strength}
            </Text>
            <Text style={s.muted}>
              {l.salt} · Batch {l.batch || '—'} · Exp {l.expiry}
            </Text>
            <Text style={s.subtle}>
              {[l.store, l.area, l.always ? '24/7' : null].filter(Boolean).join(' · ')}
            </Text>
          </View>

          <View style={wideRows ? s.tableColQty : s.stackSm}>
            {!wideRows ? <Text style={s.subtle}>Physical count</Text> : null}
            <View style={s.rowNoWrap}>
              <Btn
                light
                compact
                title="−"
                accessibilityLabel={`Decrease physical count for ${l.name}`}
                onPress={() => adjust(l, physical - 1)}
              />
              <Text style={s.textStrong}>{physical}</Text>
              <Btn
                light
                compact
                title="+"
                accessibilityLabel={`Increase physical count for ${l.name}`}
                onPress={() => adjust(l, physical + 1)}
              />
              <Btn
                neutral
                compact
                title="Set 0"
                accessibilityLabel={`Mark ${l.name} out of stock`}
                onPress={() => adjust(l, 0)}
              />
            </View>
            {isDirty ? (
              <Text style={s.warnAmber}>
                Unsaved: {l.count} → {physical}
              </Text>
            ) : null}
          </View>

          <View style={wideRows ? s.tableColStatus : s.stackSm}>
            <Badge label={meta.label} tone={meta.tone} />
            <Text style={s.muted}>
              {l.blocked
                ? 'Blocked from holds'
                : `${l.available} available${heldQty > 0 ? ` (${heldQty} held)` : ''}`}
            </Text>
          </View>

          <View style={wideRows ? s.tableColFresh : s.stackSm}>
            <Text style={s.text}>{timeAgo(l.observed)}</Text>
            <Text style={s.subtle}>{dateText(l.observed)}</Text>
          </View>

          <View style={wideRows ? s.tableColAct : s.stackSm}>
            <Btn
              light={!isDirty}
              selected={isDirty}
              compact
              title={isDirty ? '✓ Queued' : 'Verify lot'}
              onPress={() => adjust(l, physical)}
            />
          </View>
        </View>
      </View>
    );
  };

  const renderPatientCard = (l) => {
    const meta = stockBadgeMeta(l);
    const distLabel = formatDistance(l.km);
    const canReserve = !l.blocked && !l.stale && l.available > 0;
    return (
      <View key={l.id} style={s.panel}>
        <View style={s.rowBetween}>
          <View style={s.grow}>
            <Text style={s.over}>
              {l.store}
              {l.always ? ' · 24/7' : ''}
              {distLabel ? ` · ${distLabel}` : ''}
            </Text>
            <Text style={s.title}>
              {l.name} {l.strength}
            </Text>
          </View>
          <Badge label={meta.label} tone={meta.tone} />
        </View>
        <Text style={s.text}>
          {[l.salt, l.area].filter(Boolean).join(' · ')}
        </Text>
        <Text style={s.muted}>
          {l.blocked
            ? 'Blocked — unavailable for holds'
            : `${l.available} unit${l.available === 1 ? '' : 's'} available`}{' '}
          · Checked {timeAgo(l.observed)} ({dateText(l.observed)}) · Exp {l.expiry}
        </Text>
        {!distLabel ? (
          <Text style={s.subtle}>Distance unknown — tap Use my location to sort nearby.</Text>
        ) : null}
        <View style={s.row}>
          <Btn
            title="Reserve units"
            disabled={!canReserve}
            stretch
            onPress={() => {
              setHoldConfirm(null);
              select({ ...l, nonce: nonce() });
              setUnits('1');
            }}
          />
          {l.coordinates ? (
            <Btn
              light
              icon={MapPin}
              title="Directions"
              onPress={() =>
                Linking.openURL(
                  `https://www.google.com/maps/dir/?api=1&destination=${l.coordinates.join(',')}`,
                )
              }
            />
          ) : null}
        </View>
      </View>
    );
  };

  const patientMain = (
    <View style={s.stack}>
      <View style={s.panel}>
        <Text style={s.over}>CRITICAL CARE / LOCAL STOCK</Text>
        <Field
          label="Search medicine, salt or pharmacy"
          value={term}
          set={setTerm}
          placeholder="Enter a medicine or salt"
        />
        <View style={s.row}>
          <Btn
            light
            compact
            icon={MapPin}
            title={pos ? 'Update location' : 'Use my location'}
            onPress={() => job.run(async () => locate(await gps()))}
          />
          {job.lastUpdated ? (
            <Text style={s.subtle}>Updated {timeAgo(job.lastUpdated)}</Text>
          ) : null}
        </View>
        <View style={s.chipRow}>
          {['24/7', 'Within 5 km', 'In stock', 'Under 15 min'].map((f) => {
            const active = filters.includes(f);
            return (
              <Btn
                key={f}
                light={!active}
                selected={active}
                compact
                title={f}
                onPress={() =>
                  job.run(async () => {
                    if (f === 'Within 5 km' && !pos) locate(await gps());
                    filter(active ? filters.filter((x) => x !== f) : [...filters, f]);
                  })
                }
              />
            );
          })}
        </View>
      </View>

      {activeHoldsBlock}

      {job.loading ? (
        <View style={s.panel}>
          <Text style={s.muted}>Loading pharmacy stock…</Text>
        </View>
      ) : job.error && !items ? (
        <View style={s.panel}>
          <Text style={s.muted}>Stock unavailable until refresh succeeds.</Text>
        </View>
      ) : !matches.length ? (
        <View style={s.panel}>
          <Text style={s.muted}>
            No matching lots. Try fewer filters or contact a hospital pharmacy directly.
          </Text>
        </View>
      ) : (
        matches.map(renderPatientCard)
      )}
    </View>
  );

  const patientAside = (
    <View style={s.panel}>
      <Text style={s.over}>HOLD & VERIFICATION POLICY</Text>
      <View style={s.panelMuted}>
        <Text style={s.textStrong}>Freshness cutoff</Text>
        <Text style={s.muted}>
          Lots older than 15 minutes are marked stale and cannot be held until the pharmacy
          re-verifies stock.
        </Text>
      </View>
      <View style={s.panelMuted}>
        <Text style={s.textStrong}>10-minute hold</Text>
        <Text style={s.muted}>
          A hold temporarily sets aside units. It is neither payment nor authorization to dispense;
          a pharmacist checks the prescription.
        </Text>
      </View>
      <View style={s.panelMint}>
        <Text style={s.textStrong}>Low-stock threshold</Text>
        <Text style={s.muted}>
          Lots with 1–3 available units show Low stock. Call ahead or reserve before traveling.
        </Text>
      </View>
    </View>
  );

  return (
    <Page
      title={staff ? 'Stock portal' : 'ICU medicines'}
      overline={staff ? 'PHARMACY PORTAL' : 'LIFELINE'}
      navigation={navigation}
      job={job}
    >
      {staff ? (
        <>
          <WorkspaceVoice enabled={!!items} navigation={navigation} scope="stock" rows={items||[]}
            grants={{pharmacy:!!items}} hint="Batch number or medicine name"
            onPick={row=>{filter([]);setTerm(row.batch||row.name);setStockTab('All');}}/>
          <KpiStrip
            items={[
              { label: 'All lots', value: stockCounts?.All ?? null, tone: 'neutral' },
              { label: 'In stock', value: stockCounts?.['In stock'] ?? null, tone: 'success', hint: '>3 units' },
              { label: 'Low stock', value: stockCounts?.['Low stock'] ?? null, tone: 'warning', hint: '1–3 units' },
              { label: 'Out of stock', value: stockCounts?.['Out of stock'] ?? null, tone: 'danger', hint: '0 units' },
              ...(stockCounts && stockCounts.blocked > 0
                ? [{ label: 'Blocked', value: stockCounts.blocked, tone: 'danger' }]
                : []),
            ]}
          />
          <View style={s.panel}>
            <View style={s.rowBetween}>
              <Text style={s.over}>PARTNER INVENTORY</Text>
              {job.lastUpdated ? (
                <Text style={s.subtle}>Synced {timeAgo(job.lastUpdated)}</Text>
              ) : null}
            </View>
            <Field
              label="Search medicine, salt or batch"
              value={term}
              set={setTerm}
              placeholder="Filter lots without losing unsaved edits"
            />
            <Choice values={tabOptions} value={stockTab} set={setStockTab} />
            <View style={isWide ? s.row : s.stack}>
              <Btn title="+ Add medicine lot" onPress={() => { setHoldConfirm(null); show(true); }} />
              <Btn
                navy
                title="Confirm all shift stock"
                disabled={!items?.some((l) => !l.blocked) || job.busy}
                onPress={confirmAllShift}
              />
              <Btn
                title={`Confirm verified lots (${Object.keys(edits).length})`}
                disabled={!Object.keys(edits).length || job.busy}
                onPress={save}
              />
              <Btn
                light
                title="Discard changes"
                disabled={!Object.keys(edits).length || job.busy}
                onPress={() => edit({})}
              />
            </View>
            <Text style={s.subtle}>
              Physical count and available units can differ due to active 10-minute holds.
              Blocked lots remain visible under All for inspection.
            </Text>
          </View>

          {activeHoldsBlock}

          {wideRows && matches.length > 0 ? (
            <View style={s.tableHeader}>
              <Text style={[s.over, s.tableColMed]}>MEDICINE / SALT / BATCH</Text>
              <Text style={[s.over, s.tableColQty]}>PHYSICAL COUNT</Text>
              <Text style={[s.over, s.tableColStatus]}>AVAILABLE / STATUS</Text>
              <Text style={[s.over, s.tableColFresh]}>FRESHNESS</Text>
              <Text style={[s.over, s.tableColAct, s.textRight]}>ACTION</Text>
            </View>
          ) : null}

          {job.loading ? (
            <View style={s.panel}>
              <Text style={s.muted}>Loading partner inventory…</Text>
            </View>
          ) : job.error && !items ? (
            <View style={s.panel}>
              <Text style={s.muted}>Inventory unavailable until refresh succeeds.</Text>
            </View>
          ) : !matches.length ? (
            <View style={s.panel}>
              <Text style={s.muted}>No matching lots in this tab.</Text>
            </View>
          ) : (
            matches.map(renderStaffRow)
          )}
        </>
      ) : (
        <TwoCol left={patientMain} right={patientAside} ratio={1.35} />
      )}

      <Modal visible={Boolean(selected || add)} animationType="fade" onRequestClose={closeModal}>
        <SafeAreaView style={s.safeRoot} edges={['top']}>
          <View style={s.top}>
            <View style={s.topInnerModal}>
              <Text style={[s.title, s.grow]}>
                {add
                  ? 'New inventory lot'
                  : reconciledConfirm
                    ? 'Hold confirmed'
                    : `${selected?.name || ''} · ${selected?.store || ''}`}
              </Text>
              <Btn compact neutral icon={X} title="Close" onPress={closeModal} />
            </View>
          </View>
          <ScrollView style={s.pageScroll} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
            <View style={s.panel}>
              {add ? (
                <>
                  {Object.entries({
                    name: 'Medicine',
                    salt: 'Salt / generic name',
                    strength: 'Strength and form',
                    batch: 'Batch',
                    expiry: 'Expiry (YYYY-MM-DD)',
                    count: 'Units counted',
                  }).map(([k, label]) => (
                    <Field
                      key={k}
                      label={label}
                      numeric={k === 'count'}
                      value={med[k]}
                      set={(v) => setMed({ ...med, [k]: v })}
                    />
                  ))}
                  <Btn
                    title="Save verified stock"
                    disabled={
                      job.busy ||
                      Object.values(med).filter((v) => String(v || '').trim()).length !== 6
                    }
                    onPress={() =>
                      job.run(async () => {
                        await life('stock', { ...med, count: Number(med.count) });
                        show(false);
                        setMed({});
                      })
                    }
                  />
                  <Btn light title="Cancel" onPress={closeModal} />
                </>
              ) : reconciledConfirm ? (
                <>
                  <Badge
                    label={reconciledConfirm.reconciled ? 'Confirmed & synced' : 'Confirmed'}
                    tone="success"
                    icon={ShieldCheck}
                  />
                  <Text style={s.title}>
                    {reconciledConfirm.units} unit{reconciledConfirm.units === 1 ? '' : 's'} held ·{' '}
                    {reconciledConfirm.lotName} {reconciledConfirm.strength || ''}
                  </Text>
                  <Text style={s.text}>{reconciledConfirm.store}</Text>
                  <Text selectable style={s.muted}>
                    Hold ID: {reconciledConfirm.id}
                  </Text>
                  <Text style={s.muted}>
                    Expires {formatExpiryNote(reconciledConfirm.expires)}
                  </Text>
                  <View style={s.panelWarn}>
                    <Text style={s.warnAmber}>
                      This hold is neither payment nor authorization to dispense. Bring a valid
                      prescription for pharmacist verification.
                    </Text>
                  </View>
                  {masked ? (
                    <Btn
                      light
                      icon={PhoneCall}
                      title="Request masked call"
                      onPress={() =>
                        job.run(async () => {
                          await life(`bridge/pharmacy/${reconciledConfirm.id}`, {});
                          Alert.alert(
                            'Call requested',
                            'A masked call request does not confirm connection.',
                          );
                        })
                      }
                    />
                  ) : (
                    <Text style={s.muted}>
                      Masked calling unavailable — contact pharmacy directly.
                    </Text>
                  )}
                  <Btn title="Done" onPress={closeModal} />
                </>
              ) : (
                <>
                  <Text style={s.muted}>
                    Available now: {selected?.available ?? 0} units · Checked{' '}
                    {timeAgo(selected?.observed)}
                  </Text>
                  <Field label="Quantity" value={units} set={setUnits} numeric />
                  <Text style={s.subtle}>
                    A 10-minute hold does not charge you or authorize dispensing.
                  </Text>
                  <Btn
                    title="Confirm 10-minute hold"
                    disabled={!canConfirmHold}
                    onPress={confirmHoldAction}
                  />
                  <Btn light title="Cancel" onPress={closeModal} />
                </>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </Page>
  );
}

const storeKey = 'hm.transport.receipt';
async function receipt(value) {
  if (!remote()) return 'training';
  if (Platform.OS === 'web') {
    if (value === null) sessionStorage.removeItem(storeKey);
    else if (value) sessionStorage.setItem(storeKey, value);
    return sessionStorage.getItem(storeKey);
  }
  if (value === null) await SecureStore.deleteItemAsync(storeKey);
  else if (value) await SecureStore.setItemAsync(storeKey, value);
  return SecureStore.getItemAsync(storeKey);
}

export function Transport({ navigation }) {
  const s = useStyles();
  const job = useJob(null);
  const [r, set] = useState(null);
  const [fleet, choose] = useState('BLS');
  const [landmark, mark] = useState('');
  const [pos, locate] = useState(null);
  const [warning, warn] = useState('');
  const [ready, enable] = useState(false);
  const tracking = useRef(false);

  useEffect(() => {
    let alive = true;
    async function sync() {
      if (tracking.current) return;
      tracking.current = true;
      try {
        const key = await receipt();
        if (!key) return;
        const data = await life('track', { receipt: key });
        if (alive) {
          set(data ? { ...data, received: Date.now() } : null);
          warn('');
        }
      } catch {
        if (alive) {
          warn(
            'Tracking unavailable. Call 112 if you need urgent help. Retrying uses the same incident receipt.',
          );
        }
      } finally {
        tracking.current = false;
        if (alive) enable(true);
      }
    }
    sync();
    const timer = setInterval(sync, 7500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const submit = () =>
    job.run(async () => {
      const location = pos || (remote() ? await gps() : { lat: 0, lon: 0 });
      locate(location);
      let key = await receipt();
      if (!key) {
        key = (await life('receipt', {})).receipt;
        await receipt(key);
      }
      const data = await life('transport', { ...location, fleet, landmark, receipt: key });
      set(data ? { ...data, received: Date.now() } : null);
      warn('');
    });

  const reset = async () => {
    await receipt(null);
    set(null);
    warn('');
  };

  const fresh = !warning && r?.received != null && isFreshTimestamp(r?.last, 120000, r.received);
  const stateLabel = r?.state ? r.state.replaceAll('_', ' ') : '';
  const terminal = r && ['CANCELLED', 'PATIENT_ARRIVED'].includes(r.state);

  const preLeft = (
    <View style={s.panel}>
      <Text style={s.over}>1 / SELECT FLEET CLASS</Text>
      <Text style={s.muted}>Dispatch confirms actual equipment and crew availability.</Text>
      <View style={s.stack}>
        {FLEET_OPTIONS.map((opt) => {
          const selected = fleet === opt.key;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${opt.title}. ${opt.detail}`}
              onPress={() => choose(opt.key)}
              style={({ pressed }) => [
                s.fleetCard,
                selected && s.fleetCardSelected,
                pressed && s.btnDim,
              ]}
            >
              <View style={s.rowBetween}>
                <Text style={s.textStrong}>{opt.title}</Text>
                {selected ? <Badge label="Selected" tone="primary" /> : null}
              </View>
              <Text style={s.muted}>{opt.detail}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const preRight = (
    <View style={s.panel}>
      <Text style={s.over}>2 / PICKUP & CONFIRMATION</Text>
      <Field
        label="Pickup landmark and entrance"
        value={landmark}
        set={mark}
        placeholder="e.g., Main gate near pharmacy"
      />
      <Btn
        light
        icon={MapPin}
        title={pos ? 'Refresh GPS location' : 'Locate pickup'}
        onPress={() => job.run(async () => locate(await gps()))}
      />
      {pos ? (
        <Text style={s.muted}>
          GPS captured: {pos.lat.toFixed(5)}, {pos.lon.toFixed(5)}
        </Text>
      ) : (
        <Text style={s.subtle}>
          Location permission is requested when locating pickup or confirming dispatch.
        </Text>
      )}
      <View style={s.panelMuted}>
        <Text style={s.textStrong}>Before dispatch</Text>
        <Text style={s.muted}>
          Stay visible near the landmark, keep your phone line free, and call 112 for any
          immediate life-threatening emergency.
        </Text>
      </View>
      <Btn
        red
        title="Confirm ambulance request"
        disabled={!ready || job.busy || landmark.trim().length < 2}
        onPress={submit}
      />
      {warning ? (
        <Btn
          light
          title="Forget expired tracking receipt"
          onPress={() =>
            Platform.OS === 'web'
              ? window.confirm('Forget tracking? This does not cancel transport.') && reset()
              : Alert.alert(
                  'Forget tracking?',
                  'This does not cancel a request. Confirm with the desk before starting another.',
                  [{ text: 'Keep' }, { text: 'Forget', onPress: reset }],
                )
          }
        />
      ) : null}
    </View>
  );

  const liveLeft = r ? (
    <View style={s.panel}>
      <View style={s.rowBetween}>
        <Text style={s.over}>LIVE STATUS</Text>
        <Badge
          label={stateLabel}
          tone={
            r.state === 'CANCELLED'
              ? 'danger'
              : r.state === 'PATIENT_ARRIVED'
                ? 'success'
                : 'primary'
          }
        />
      </View>
      {r.lat != null && r.lon != null ? (
        <HospitalMapCanvas
          userCoordinates={r.pickup}
          ambulanceCoordinates={{ latitude: r.lat, longitude: r.lon }}
        />
      ) : (
        <View style={s.panelMuted}>
          <Text style={s.textStrong}>Waiting for ambulance GPS report</Text>
          <Text style={s.muted}>
            Live map appears once the assigned crew shares coordinates.
          </Text>
        </View>
      )}
    </View>
  ) : null;

  const liveRight = r ? (
    <View style={s.panel}>
      <Text selectable style={s.subtle}>
        Incident {r.id}
      </Text>
      <Text style={s.title}>{r.site || 'Awaiting hospital response'}</Text>
      <Text style={s.text}>
        {r.fleet} requested · {r.actualClass || (r.vehicle ? r.vehicle : 'Pending vehicle assignment')}
      </Text>
      {r.vehicle ? (
        <View style={s.panelMuted}>
          <Text style={s.textStrong}>
            {r.vehicle} · {r.crew || 'Crew assigned'}
          </Text>
          <Text style={s.muted}>
            {fresh && r.eta ? `Estimated ${r.eta} min` : 'No current ETA'} · Last GPS:{' '}
            {r.last ? `${timeAgo(r.last)} (${dateText(r.last)})` : 'Not yet reported'}
          </Text>
        </View>
      ) : null}

      {r.bed ? (
        <View style={s.panelMint}>
          <Text style={s.textStrong}>
            Provisional ER hold until {formatExpiryNote(r.bed)}
          </Text>
          {r.handoverCode ? (
            <Text selectable style={s.textStrong}>
              Handover code: {r.handoverCode}
            </Text>
          ) : null}
          <Text style={s.subtle}>
            Provisional hold only — does not guarantee hospital admission.
          </Text>
        </View>
      ) : (
        <Text style={s.muted}>No confirmed ER bed hold.</Text>
      )}

      {r.vehicle && r.masked ? (
        <Btn
          icon={PhoneCall}
          title="Request masked call"
          onPress={() =>
            job.run(async () => {
              const key = await receipt();
              if (!key) throw Error('Tracking receipt unavailable');
              await life('bridge/ambulance', { receipt: key });
              Alert.alert('Call requested', 'A masked call request does not confirm connection.');
            })
          }
        />
      ) : r.vehicle ? (
        <Text style={s.muted}>Masked calling unavailable for this ambulance.</Text>
      ) : null}

      {terminal ? <Btn title="Finish tracking" onPress={reset} /> : null}
    </View>
  ) : null;

  return (
    <Page title="Ambulance" navigation={navigation} job={job}>
      <View style={s.hero}>
        <Text style={s.heroKicker}>GUEST & SIGNED-IN EMERGENCY TRANSPORT</Text>
        <Text style={s.heroText}>
          {r
            ? r.state === 'SIMULATION ONLY'
              ? 'Training dispatch active'
              : stateLabel
            : 'Request emergency transport'}
        </Text>
        <Text style={s.heroSub}>
          No sign-in required. For urgent danger, call 112. A request depends on a responding
          service.
        </Text>
      </View>

      {warning ? (
        <View style={s.panelWarn}>
          <Text accessibilityRole="alert" style={s.warnAmber}>
            {warning}
          </Text>
        </View>
      ) : null}

      {!r ? (
        <TwoCol left={preLeft} right={preRight} ratio={1.15} />
      ) : (
        <TwoCol left={liveLeft} right={liveRight} ratio={1.25} />
      )}
    </Page>
  );
}

export function StaffTools({ navigation, voice, crew = false }) {
  const s = useStyles();
  const job = useJob('board');
  return (
    <View style={s.row}>
      {voice && <WorkspaceVoice {...voice} navigation={navigation} grants={job.data || {}}/>}
      {!crew && job.data?.desk ? (
        <Btn title="Blood desk" light onPress={() => navigation.navigate('BloodDesk')} />
      ) : null}
      {job.data?.pharmacy ? (
        <Btn light title="Stock portal" onPress={() => navigation.navigate('StockPortal')} />
      ) : null}
      <Scanner
        onCode={(token) =>
          job.run(async () => {
            const data = await life('card', { token });
            const details =
              Object.entries(data)
                .filter(([, v]) => (Array.isArray(v) ? v.length : v))
                .map(([k, v]) => `${k} · ${v}`)
                .join('\n') || 'No shared details';
            if (Platform.OS === 'web') window.alert(details);
            else Alert.alert('Emergency ID', details);
          })
        }
      />
    </View>
  );
}

export function HoldBed({ id }) {
  const job = useJob(null);
  return (
    <Btn
      title="Hold ER bed for 10 minutes"
      light
      onPress={() =>
        job.run(async () => {
          const r = await life(`beds/${id}`, {});
          Alert.alert(
            'Provisional ER hold',
            (r.handoverCode ? `${r.handoverCode} · ` : '') + dateText(r.expires),
          );
        })
      }
    />
  );
}
